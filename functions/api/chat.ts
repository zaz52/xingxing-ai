/**
 * Cloudflare Pages Functions：/api/chat
 *
 * 访客只调这个接口，Key 只存在 Cloudflare 环境变量里，
 * 绝不经过浏览器、localStorage、代码或仓库。
 *
 * 站长配置模型（Pages Dashboard → Settings → Environment variables，
 * Production，二选一）：
 *
 * 方式一（多模型）：AI_MODELS，JSON 数组，每项一组 Base URL + Key + 模型名：
 *   [{"id":"gemini","label":"Gemini",
 *     "baseUrl":"https://generativelanguage.googleapis.com/v1beta/openai/",
 *     "apiKey":"...","model":"gemini-2.5-flash"},
 *    {"id":"deepseek","label":"DeepSeek",
 *     "baseUrl":"https://api.deepseek.com/v1",
 *     "apiKey":"...","model":"deepseek-chat"}]
 *
 * 方式二（单模型）：AI_BASE_URL、AI_API_KEY、AI_MODEL 三个变量。
 *
 * GET  /api/chat  → { configured: boolean, models: [{ id, label, model }],
 *                     quotas: [{ provider, plan, remaining, display,
 *                                 resetsAt, unlimited }] }
 *   每次先拿配置里每个模型的 Key 去调一次上游 `${baseUrl}/models`，
 *   把上游模型展开成可选项（见 expandModels）；展开项的 label 就是
 *   上游模型 id 本身，不再用配置里的 label。拉取失败时回落到
 *   环境变量里写死的那一项，label 用配置里的模型名。
 *   同时用同一把 Key 调一次 `${baseUrl}/magpie/quotas?kept=1`
 *   （baseUrl 本身已含 /v1；kept=1 读上次额度读数，不每次问厂商），
 *   每个 provider 只取第一个可用 window 的 remaining / display /
 *   resetsAt / unlimited；额度拿不到时 quotas 为空数组，不影响模型列表。
 * POST /api/chat  → { messages: [{ role, content }], model: "<id>" }，
 *                   流式转发到该模型对应的上游 SSE
 */

type ServerModel = {
  id: string
  label: string
  baseUrl: string
  apiKey: string
  model: string
}

type Env = {
  AI_MODELS?: string
  AI_BASE_URL?: string
  AI_API_KEY?: string
  AI_MODEL?: string
}

type PagesContext = {
  request: Request
  env: Env
}

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

function cleanModel(raw: unknown): ServerModel | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const id = typeof r.id === 'string' ? r.id.trim() : ''
  const label = typeof r.label === 'string' ? r.label.trim() : ''
  const baseUrl =
    typeof r.baseUrl === 'string' ? r.baseUrl.trim().replace(/\/+$/, '') : ''
  const apiKey = typeof r.apiKey === 'string' ? r.apiKey.trim() : ''
  const model = typeof r.model === 'string' ? r.model.trim() : ''
  if (!id || !label || !baseUrl || !apiKey || !model) return null
  return { id, label, baseUrl, apiKey, model }
}

/** 从环境变量读站长配置的模型列表；一个都没配好时返回空数组。 */
function readModels(env: Env): ServerModel[] {
  const list: ServerModel[] = []
  const seen = new Set<string>()
  const push = (m: ServerModel | null) => {
    if (m && !seen.has(m.id)) {
      seen.add(m.id)
      list.push(m)
    }
  }
  if (env.AI_MODELS) {
    try {
      const parsed: unknown = JSON.parse(env.AI_MODELS)
      if (Array.isArray(parsed)) {
        for (const item of parsed) push(cleanModel(item))
      }
    } catch {
      // AI_MODELS 写坏了就当没配，不让整个接口挂掉
    }
  }
  if (list.length === 0) {
    push(
      cleanModel({
        id: 'default',
        label: (env.AI_MODEL ?? '').trim() || '智能模型',
        baseUrl: env.AI_BASE_URL,
        apiKey: env.AI_API_KEY,
        model: env.AI_MODEL,
      }),
    )
  }
  return list
}

const MODELS_TIMEOUT_MS = 5000

/** 带 5 秒超时的上游 GET（Bearer 鉴权），任何失败都返回 null。
 *  超时用“竞速拒绝 + abort”双保险：即使上游实现忽略 AbortSignal，
 *  竞速的超时分支也会在 5 秒时拒绝，不让 GET 无限等下去。 */
async function fetchJsonWithTimeout(
  url: string,
  apiKey: string,
): Promise<unknown | null> {
  const controller = new AbortController()
  let timeoutId: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort()
      reject(new Error('upstream timeout'))
    }, MODELS_TIMEOUT_MS)
  })
  try {
    const res = await Promise.race([
      fetch(url, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: controller.signal,
      }),
      timeout,
    ])
    if (!res.ok) return null
    return await res.json().catch(() => null)
  } catch {
    return null
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId)
  }
}

/** 上游 /models 的 OpenAI 兼容格式：{ data: [{ id }] }。格式不对返回空数组。 */
function parseUpstreamModelIds(data: unknown): string[] {
  if (typeof data !== 'object' || data === null) return []
  const list = (data as { data?: unknown }).data
  if (!Array.isArray(list)) return []
  const ids: string[] = []
  for (const item of list) {
    if (typeof item === 'object' && item !== null) {
      const id = (item as { id?: unknown }).id
      if (typeof id === 'string' && id.trim()) ids.push(id.trim())
    }
  }
  return [...new Set(ids)]
}

/** 用配置里的 Key 调一次上游 /models；任何失败都返回空数组，由调用方回落。 */
async function fetchUpstreamModelIds(base: ServerModel): Promise<string[]> {
  const data = await fetchJsonWithTimeout(`${base.baseUrl}/models`, base.apiKey)
  return parseUpstreamModelIds(data)
}

type ProviderQuota = {
  provider: string
  plan?: string
  /** 剩余百分比 0–100；不限量或拿不到时为 null。 */
  remaining: number | null
  /** 上游给的额度文本，如 "1.2k / 3k"。 */
  display?: string
  resetsAt?: string
  unlimited: boolean
}

function asSafeString(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined
}

/**
 * 解析喜鹊额度接口返回：{ object: "list", data: [{ provider, plan,
 *   windows: [{ remaining, display, resetsAt, unlimited }] }] }。
 * 每个 provider 只取第一个可用 window（有 remaining 数字或 unlimited），
 * 只保留 provider / plan / remaining / display / resetsAt / unlimited，
 * 不返回 Key、账号等其他字段。格式不对返回空数组。
 */
function parseQuotas(data: unknown): ProviderQuota[] {
  if (typeof data !== 'object' || data === null) return []
  const list = (data as { data?: unknown }).data
  if (!Array.isArray(list)) return []
  const out: ProviderQuota[] = []
  for (const item of list) {
    if (typeof item !== 'object' || item === null) continue
    const entry = item as Record<string, unknown>
    const provider = asSafeString(entry.provider)
    if (!provider) continue
    const windows = entry.windows
    if (!Array.isArray(windows) || windows.length === 0) continue
    const usable = windows.find(
      (w): w is Record<string, unknown> =>
        typeof w === 'object' &&
        w !== null &&
        (typeof (w as Record<string, unknown>).remaining === 'number' ||
          (w as Record<string, unknown>).unlimited === true),
    )
    const win = usable ?? (windows[0] as Record<string, unknown>)
    if (typeof win !== 'object' || win === null) continue
    const unlimited = win.unlimited === true
    const rawRemaining = win.remaining
    const remaining =
      typeof rawRemaining === 'number' && Number.isFinite(rawRemaining)
        ? Math.max(0, Math.min(100, rawRemaining))
        : null
    if (!unlimited && remaining === null) continue
    out.push({
      provider,
      plan: asSafeString(entry.plan),
      remaining,
      display: asSafeString(win.display),
      resetsAt: asSafeString(win.resetsAt),
      unlimited,
    })
  }
  return out
}

/**
 * 用配置里的 Key 调一次喜鹊额度接口。
 * kept=1 读上次额度读数，不每次问厂商。任何失败都返回空数组，
 * 由调用方当作“无额度数据”，不影响模型列表。
 */
async function fetchQuotas(base: ServerModel): Promise<ProviderQuota[]> {
  // baseUrl 本身已含 /v1，所以额度接口是 /v1/magpie/quotas。
  const data = await fetchJsonWithTimeout(
    `${base.baseUrl}/magpie/quotas?kept=1`,
    base.apiKey,
  )
  return parseQuotas(data)
}

/** 各配置项的额度并行拉取，失败的当作没有；同 provider 只保留第一条。 */
async function fetchAllQuotas(
  configured: ServerModel[],
): Promise<ProviderQuota[]> {
  const all = await Promise.all(configured.map((base) => fetchQuotas(base)))
  const out: ProviderQuota[] = []
  const seen = new Set<string>()
  for (const q of all.flat()) {
    if (!seen.has(q.provider)) {
      seen.add(q.provider)
      out.push(q)
    }
  }
  return out
}

type ResolvedModel = ServerModel

/**
 * 把配置项展开成前端可见的模型列表。
 * 上游拉取成功：配置里 model 对应的那一项排第一，其余上游模型按
 * 返回顺序排在其后；每一项的 label 都是上游模型 id 本身，
 * 不再用配置里的 label（配置 label 只作配置校验，不展示）。
 * 拉取失败、超时、格式不对、没返回模型：一律回落到原来那一条
 * 配置项，label 用配置里的模型名。
 */
async function expandModels(
  configured: ServerModel[],
): Promise<ResolvedModel[]> {
  const out: ResolvedModel[] = []
  for (const base of configured) {
    const upstreamIds = await fetchUpstreamModelIds(base)
    if (upstreamIds.length === 0) {
      out.push({ ...base, label: base.model })
      continue
    }
    const ordered = [
      base.model,
      ...upstreamIds.filter((id) => id !== base.model),
    ]
    for (const uid of ordered) {
      out.push({
        id: `${base.id}:${uid}`,
        label: uid,
        baseUrl: base.baseUrl,
        apiKey: base.apiKey,
        model: uid,
      })
    }
  }
  return out
}

/**
 * 按前端传来的 id 找到对应的上游调用目标。
 * `配置id:上游模型id`：用配置里的 baseUrl / apiKey、以上游模型 id 调上游；
 * 没有冒号的配置 id：用配置里写死的那一项。
 * 这样 GET 拉取失败回落到配置项时，前端传配置 id 也能正常调用，
 * 不用等 GET 再拉一次上游。
 */
function resolveTarget(
  configured: ServerModel[],
  wantedId: string,
): ResolvedModel | undefined {
  const colon = wantedId.indexOf(':')
  if (colon > 0) {
    const base = configured.find((m) => m.id === wantedId.slice(0, colon))
    if (!base) return undefined
    const upstreamModel = wantedId.slice(colon + 1)
    if (!upstreamModel) return undefined
    return {
      id: wantedId,
      label: upstreamModel,
      baseUrl: base.baseUrl,
      apiKey: base.apiKey,
      model: upstreamModel,
    }
  }
  const found = configured.find((m) => m.id === wantedId)
  return found ? { ...found, label: found.model } : undefined
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const configured = readModels(context.env)
  // 模型列表和额度并行拉取；额度失败不影响模型列表。
  const [models, quotas] = await Promise.all([
    expandModels(configured),
    fetchAllQuotas(configured),
  ])
  return json(
    {
      configured: models.length > 0,
      models: models.map((m) => ({ id: m.id, label: m.label, model: m.model })),
      quotas,
    },
    200,
  )
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const models = readModels(context.env)
  if (models.length === 0) {
    return json(
      { error: 'not_configured', message: '管理员尚未接入模型' },
      503,
    )
  }

  let body: unknown
  try {
    body = await context.request.json()
  } catch {
    return json({ error: 'bad_request', message: '请求格式不正确' }, 400)
  }

  const req = body as { messages?: unknown; model?: unknown }
  const wantedId = typeof req.model === 'string' ? req.model.trim() : ''
  const target =
    resolveTarget(models, wantedId) ??
    (models.length === 1 ? models[0] : undefined)
  if (!target) {
    return json({ error: 'bad_request', message: '没有这个模型' }, 400)
  }

  const messages = req.messages
  if (!Array.isArray(messages) || messages.length === 0) {
    return json({ error: 'bad_request', message: '缺少对话内容' }, 400)
  }
  const clean = messages
    .filter(
      (m): m is { role: string; content: string } =>
        typeof m === 'object' &&
        m !== null &&
        (m as { role?: unknown }).role !== 'system' &&
        typeof (m as { content?: unknown }).content === 'string',
    )
    .map((m) => ({ role: m.role, content: m.content }))
  if (clean.length === 0) {
    return json({ error: 'bad_request', message: '缺少对话内容' }, 400)
  }

  let upstream: Response
  try {
    upstream = await fetch(`${target.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${target.apiKey}`,
      },
      body: JSON.stringify({
        model: target.model,
        messages: clean,
        stream: true,
        temperature: 0.7,
      }),
      signal: context.request.signal,
    })
  } catch {
    return json({ error: 'upstream_error', message: '上游接口暂时无法访问' }, 502)
  }

  if (!upstream.ok || !upstream.body) {
    return json(
      { error: 'upstream_error', message: `上游接口返回 ${upstream.status}` },
      502,
    )
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  })
}
