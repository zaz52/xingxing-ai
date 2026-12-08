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
 * GET  /api/chat  → { configured: boolean, models: [{ id, label, model }] }
 *   每次先拿配置里每个模型的 Key 去调一次上游 `${baseUrl}/models`，
 *   把上游模型展开成可选项（见 expandModels）；拉取失败时回落到
 *   环境变量里写死的那一项，保证网站不断。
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

type ResolvedModel = ServerModel

const MODELS_TIMEOUT_MS = 5000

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

/** 用配置里的 Key 调一次上游 /models；任何失败都返回空数组，由调用方回落。
 *  5 秒超时用“竞速拒绝 + abort”双保险：即使上游实现忽略 AbortSignal，
 *  竞速的超时分支也会在 5 秒时拒绝，不让 GET 无限等下去。 */
async function fetchUpstreamModelIds(base: ServerModel): Promise<string[]> {
  const controller = new AbortController()
  let timeoutId: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort()
      reject(new Error('models timeout'))
    }, MODELS_TIMEOUT_MS)
  })
  try {
    const res = await Promise.race([
      fetch(`${base.baseUrl}/models`, {
        headers: { Authorization: `Bearer ${base.apiKey}` },
        signal: controller.signal,
      }),
      timeout,
    ])
    if (!res.ok) return []
    const data: unknown = await res.json().catch(() => null)
    return parseUpstreamModelIds(data)
  } catch {
    return []
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId)
  }
}

/**
 * 把一个配置项展开成前端可见的模型列表。
 * 上游拉取成功：配置里 model 对应的那一项排第一、label 保持配置 label，
 * 其余上游模型按返回顺序排在其后，id 为 `配置id:上游模型id`、
 * label 为上游模型 id。
 * 拉取失败、超时、格式不对、没返回模型：一律回落到原来那一条配置项。
 */
async function expandModels(env: Env): Promise<ResolvedModel[]> {
  const configured = readModels(env)
  const out: ResolvedModel[] = []
  for (const base of configured) {
    const upstreamIds = await fetchUpstreamModelIds(base)
    if (upstreamIds.length === 0) {
      out.push(base)
      continue
    }
    const ordered = [
      base.model,
      ...upstreamIds.filter((id) => id !== base.model),
    ]
    for (const uid of ordered) {
      out.push({
        id: `${base.id}:${uid}`,
        label: uid === base.model ? base.label : uid,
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
  return configured.find((m) => m.id === wantedId)
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const models = await expandModels(context.env)
  return json(
    {
      configured: models.length > 0,
      models: models.map((m) => ({ id: m.id, label: m.label, model: m.model })),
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
