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
 *                                 resetsAt, unlimited }],
 *                     searchConfigured: boolean }
 *   每次先拿配置里每个模型的 Key 去调一次上游 `${baseUrl}/models`，
 *   把上游模型展开成可选项（见 expandModels）；展开项的 label 就是
 *   上游模型 id 本身，不再用配置里的 label。拉取失败时回落到
 *   环境变量里写死的那一项，label 用配置里的模型名。
 *   生图模型不进这个列表（只留给画图页 /api/image）：见
 *   isImageUpstreamModel——优先看上游给的 kind，没有 kind 时
 *   按 id 关键词兜底。
 *   同时用同一把 Key 调一次 `${baseUrl}/magpie/quotas?kept=1`
 *   （baseUrl 本身已含 /v1；kept=1 读上次额度读数，不每次问厂商），
 *   每个 provider 只取第一个可用 window 的 remaining / display /
 *   resetsAt / unlimited；额度拿不到时 quotas 为空数组，不影响模型列表。
 *   searchConfigured 恒为 true：联网检索免费免 Key，不用配任何东西。
 * POST /api/chat  → { messages: [{ role, content }], model: "<id>",
 *                     search?: boolean, effort?: "low"|"medium"|"high" }，
 *   流式转发到该模型对应的上游 SSE。
 *   effort 是思考等级：以 reasoning_effort 发给上游
 *   /chat/completions；有些模型不支持这个参数，上游报 400 时
 *   去掉参数自动重试一次，不带 effort 的老请求照常工作。
 *   content 可以是字符串，也可以是 OpenAI 格式的数组
 *   ([{type:"text",text},{type:"image_url",image_url:{url:"data:image/..."}}])，
 *   数组原样转发给上游。图片只在请求里转发，不存服务端、不写数据库。
 *   单张图片 data URL 超过 10MB、或非 data:image/ 地址时整条请求报 400。
 *   search=true 时：先用最新一条用户消息并行调六路免费免 Key
 *   接口检索（Google 新闻 RSS、维基百科摘要、DuckDuckGo 即时答案，
 *   再加 Bing 新闻 RSS 作新闻兜底，以及 Bing 网页抓取、DuckDuckGo
 *   lite 抓取两路免费爬虫，让一般网页内容也能搜到）；问句是“今天有
 *   什么新闻”这类通用新闻问法时，Google 改调新闻头条 RSS（不是按
 *   “今天”关键词搜，否则会命中标题里带“今天”二字的旧文章），Bing
 *   仍走关键词搜索兜底。新闻按 pubDate 倒序取最新 5 条；网页类结果
 *   进 sources 前过相关性检查（标题/摘要/链接里至少出现一个问题
 *   内容关键词），因为 Bing 的 SERP 随出口 IP/市场变化很大，同一查
 *   询可能返回词典/日历等无关块（2026-12-09 线上曾把 appreciate
 *   词典块混进来源）；DDG lite 的 //duckduckgo.com/l/?uddg= 跳转
 *   链接要解出真实地址再用。检索到候选 URL 后再并行抓其中最多
 *   3 篇的整页正文（只抓网页类和新闻类，维基摘要已够用、DDG 即时
 *   答案不抓；单篇 5 秒超时、每篇截断约 4000 字、总计封顶 12000 字，
 *   单篇失败不影响其他路），正文作为单独的【原文正文】段喂给模型，
 *   回答细节问题时优先用正文里的具体内容，不只复述标题和摘要。
 *   拼上下文时每条带发布日期，并写明当天
 *   日期、只引用当天发布的条目当“今天的新闻”，没有当天条目时如实
 *   说最新可查到的是哪一天的。Google 8 秒、其余各 5 秒超时，单路
 *   失败不影响其他路；把标题 / 链接 / 摘要拼成上下文，以 system 消
 *   息插进发给上游的对话里，并要求模型优先用检索内容、过时信息以
 *   检索结果为准；来源列表（title + url）在流结束前以
 *   `data: {"sources":[...]}` 事件发给前端。六路都查不到时对话照常
 *   进行，流开头先发一句“联网检索失败，以下回答可能不是最新信息”
 *   作为回答前缀，不编假结果。search 关着时行为和现在完全一样，
 *   不检索、不插上下文、不发 sources 事件。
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

/** 上游 /models 的一项：OpenAI 兼容格式是 { data: [{ id }] }，
 *  喜鹊还可能给每项打一个 kind 分类（'image' / 'chat' 这类）。
 *  kind 有就留着、没有也不影响解析，由调用方按 id 关键词兜底。 */
type UpstreamModel = {
  id: string
  kind?: string
}

/**
 * 是不是生图模型（聊天列表要过滤掉、POST 要挡掉，只留给画图页）。
 * 口径：优先看上游 /models 给的 kind（kind==='image' 就是生图）；
 * 没有 kind 时按 id 关键词兜底（id 里含 image，如
 * ai01-teleapi/agnes-image-2.5-flash）。不写死单个模型 id，
 * 以后喜鹊里再加别的生图模型也能自动过滤。
 */
const IMAGE_MODEL_ID_KEYWORDS = ['image', 'agnes-image']

function isImageModelId(id: string): boolean {
  const lower = id.toLowerCase()
  return IMAGE_MODEL_ID_KEYWORDS.some((k) => lower.includes(k))
}

function isImageUpstreamModel(m: UpstreamModel): boolean {
  if (typeof m.kind === 'string' && m.kind.trim()) {
    return m.kind.trim().toLowerCase() === 'image'
  }
  return isImageModelId(m.id)
}

/** 上游 /models 的 OpenAI 兼容格式：{ data: [{ id, kind? }] }。格式不对返回空数组。 */
function parseUpstreamModels(data: unknown): UpstreamModel[] {
  if (typeof data !== 'object' || data === null) return []
  const list = (data as { data?: unknown }).data
  if (!Array.isArray(list)) return []
  const out: UpstreamModel[] = []
  const seen = new Set<string>()
  for (const item of list) {
    if (typeof item !== 'object' || item === null) continue
    const entry = item as Record<string, unknown>
    const id = entry.id
    if (typeof id !== 'string' || !id.trim()) continue
    const cleanId = id.trim()
    if (seen.has(cleanId)) continue
    seen.add(cleanId)
    const kind = entry.kind
    out.push({
      id: cleanId,
      ...(typeof kind === 'string' && kind.trim()
        ? { kind: kind.trim() }
        : {}),
    })
  }
  return out
}

/** 用配置里的 Key 调一次上游 /models；任何失败都返回空数组，由调用方回落。 */
async function fetchUpstreamModels(
  base: ServerModel,
): Promise<UpstreamModel[]> {
  const data = await fetchJsonWithTimeout(`${base.baseUrl}/models`, base.apiKey)
  return parseUpstreamModels(data)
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
 * 生图模型不展开（见 isImageUpstreamModel）：只留给画图页。
 */
async function expandModels(
  configured: ServerModel[],
): Promise<ResolvedModel[]> {
  const out: ResolvedModel[] = []
  for (const base of configured) {
    const upstream = await fetchUpstreamModels(base)
    if (upstream.length === 0) {
      // 回落：配置项本身是生图模型时也不进聊天列表。
      if (!isImageModelId(base.model)) {
        out.push({ ...base, label: base.model })
      }
      continue
    }
    // 生图模型不展开：kind 优先、没 kind 按 id 关键词兜底
    // （见 isImageUpstreamModel），以后加新模型也自动过滤。
    const kindById = new Map<string, string>()
    for (const m of upstream) {
      if (typeof m.kind === 'string' && m.kind.trim()) {
        kindById.set(m.id, m.kind.trim().toLowerCase())
      }
    }
    const isChatModel = (uid: string): boolean => {
      const kind = kindById.get(uid)
      if (kind !== undefined) return kind !== 'image'
      return !isImageModelId(uid)
    }
    const ordered = [
      base.model,
      ...upstream.map((m) => m.id).filter((id) => id !== base.model),
    ].filter(isChatModel)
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

/** 单张图片 data URL 上限 10MB（按 base64 实际字节算）。 */
const MAX_IMAGE_DATA_URL_BYTES = 10 * 1024 * 1024

function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',')
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding)
}

type ApiContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

/**
 * 校验一条消息的 content：字符串要求非空；数组只保留合法的 part
 * （text 必须带字符串 text；image_url 的 url 必须是 data:image/ 开头
 * 且不超过 10MB），非法 part 直接丢掉；一个合法 part 都没有返回 null。
 * 超大图片整条请求返回 null，由调用方报 400（不把超大内容发给上游）。
 */
function cleanContent(content: unknown): string | ApiContentPart[] | null {
  if (typeof content === 'string') {
    return content.trim() !== '' ? content : null
  }
  if (Array.isArray(content)) {
    const parts: ApiContentPart[] = []
    for (const p of content) {
      if (typeof p !== 'object' || p === null) continue
      const part = p as Record<string, unknown>
      if (part.type === 'text' && typeof part.text === 'string') {
        parts.push({ type: 'text', text: part.text })
      } else if (part.type === 'image_url') {
        const imageUrl = part.image_url
        if (typeof imageUrl !== 'object' || imageUrl === null) continue
        const url = (imageUrl as Record<string, unknown>).url
        if (typeof url !== 'string' || !url.startsWith('data:image/')) continue
        if (dataUrlBytes(url) > MAX_IMAGE_DATA_URL_BYTES) return null
        parts.push({ type: 'image_url', image_url: { url } })
      }
    }
    return parts.length > 0 ? parts : null
  }
  return null
}

/** 联网检索到的一条结果：只保留展示和注入上下文需要的字段。 */
type SearchResult = {
  title: string
  url: string
  description?: string
  /** 新闻的发布时间（Google 新闻 RSS 的 pubDate）；没有时不填。 */
  age?: string
  /** 结果来源：news=Google 新闻、wiki=维基百科、web=DuckDuckGo。 */
  kind: 'news' | 'wiki' | 'web'
  /** 网页类结果的来源标注（如“Bing 网页”“DuckDuckGo Lite”），
   *  拼上下文时标在标题后面；新闻和百科不填。 */
  source?: string
}

const SEARCH_TIMEOUT_MS = 5000
/** Google 新闻 RSS 从 Cloudflare 边缘常 5 秒无响应，单独放宽到 8 秒。 */
const GOOGLE_NEWS_TIMEOUT_MS = 8000

/** 某一路免费检索接口的诊断结果：状态码 / 失败原因 / 拿到条数。 */
type SourceDiag = {
  source: 'google' | 'bing' | 'wiki' | 'ddg' | 'bingweb' | 'ddglite'
  url: string
  /** HTTP 状态码；超时或网络错误时为 null。 */
  status: number | null
  /** 失败原因：'timeout'、'http 403'、网络错误信息；成功时为 null。 */
  error: string | null
  /** 解析到的结果条数。 */
  count: number
  /** 首条结果标题，仅用于区分“被挡”和“查无结果”；没有结果时不填。 */
  sample?: string
  /** 响应正文前 300 个字符（失败/超时/无正文时为空串），
   *  用来亲眼看 Bing 这类“200 但 0 条”到底回了什么；不含任何密钥
   *  （六路本来就免 Key）。 */
  rawSample: string
}

type FetchTextOutcome = {
  status: number | null
  error: string | null
  /** 成功时返回正文；失败时为 null。 */
  text: string | null
  /** 响应的 Content-Type（整页读取用它判断是不是 HTML）；失败时为 null。 */
  contentType: string | null
}

function truncateError(msg: string): string {
  return msg.length > 120 ? `${msg.slice(0, 120)}…` : msg
}

/** 带超时的免 Key GET，返回状态码 / 错误信息 / 正文（供诊断用）。
 *  timeoutMs 默认 SEARCH_TIMEOUT_MS（5 秒）；Google 新闻 RSS 单独
 *  传 8 秒。headers 可选：维基百科用它带浏览器级 UA + Accept，
 *  不带 UA 的数据中心请求常被维基回 403。 */
async function fetchTextDetailed(
  url: string,
  opts?: { timeoutMs?: number; headers?: Record<string, string> },
): Promise<FetchTextOutcome> {
  const timeoutMs = opts?.timeoutMs ?? SEARCH_TIMEOUT_MS
  const controller = new AbortController()
  let timeoutId: ReturnType<typeof setTimeout> | undefined
  // 超时回调里先 abort 再拒绝：fetch 被 abort 后会以 AbortError 拒绝，
  // 可能比超时分支的拒绝先落到 race 里，所以用 timedOut 旗标裁决，
  // 不只凭 catch 到的 Error 是哪一个。
  let timedOut = false
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      timedOut = true
      controller.abort()
      reject(new Error('timeout'))
    }, timeoutMs)
  })
  try {
    const res = await Promise.race([
      fetch(url, { signal: controller.signal, headers: opts?.headers }),
      timeout,
    ])
    if (!res.ok) {
      return {
        status: res.status,
        error: `http ${res.status}`,
        text: null,
        contentType: null,
      }
    }
    const text = await res.text().catch(() => null)
    if (text === null) {
      return {
        status: res.status,
        error: 'read failed',
        text: null,
        contentType: null,
      }
    }
    return {
      status: res.status,
      error: null,
      text,
      contentType: res.headers.get('content-type'),
    }
  } catch (err) {
    if (timedOut) {
      return { status: null, error: 'timeout', text: null, contentType: null }
    }
    return {
      status: null,
      error:
        err instanceof Error ? truncateError(err.message) : 'fetch failed',
      text: null,
      contentType: null,
    }
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId)
  }
}

/** 去 CDATA 包裹、解 XML/HTML 实体（RSS 里常见）。 */
function decodeXml(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim()
}

/** 从一小段 XML 里取某个标签的文本；没有返回 undefined。 */
function xmlTag(xml: string, tag: string): string | undefined {
  const m = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))
  return m ? decodeXml(m[1]) : undefined
}

const GOOGLE_NEWS_URL = 'https://news.google.com/rss/search'
const GOOGLE_NEWS_HEADLINE_URL = 'https://news.google.com/rss'
const BING_NEWS_URL = 'https://www.bing.com/news/search'
const NEWS_COUNT = 5

function googleNewsUrl(query: string): string {
  // 更轻的请求：只留 q/hl/gl，去掉 ceid（2026-12-09 诊断：带 ceid 的
  // 请求从 Cloudflare 边缘 5 秒无响应，改轻量参数 + 8 秒超时再测）。
  return `${GOOGLE_NEWS_URL}?q=${encodeURIComponent(query)}&hl=zh-CN&gl=CN`
}

/** Google 新闻头条 RSS：当日头条，不带关键词、不带 ceid。
 *  2026-12-09 线上实测：带 ceid 的头条地址从 Cloudflare 边缘超时挂了
 *  （此前带 ceid 的关键词搜索请求也 5 秒无响应），所以头条也不带 ceid；
 *  头条 0 条时 googleNewsSearch 会回落到关键词搜索 RSS。 */
function googleNewsHeadlineUrl(): string {
  return `${GOOGLE_NEWS_HEADLINE_URL}?hl=zh-CN&gl=CN`
}

/** “今天有什么新闻”类通用新闻问法：问句里同时出现时间词
 *  （今天/最新/最近/刚才）和新闻词（新闻/热点/大事/发生了什么），
 *  且去掉这些词和填充词（有/什么/吗/请问……）后不剩任何实质内容。
 *  带具体主题的问法（“今天苹果公司有什么新闻”剩“苹果公司”）不算，
 *  仍走关键词搜索。 */
const TODAY_NEWS_TIME_WORDS = [
  '今天',
  '今日',
  '最新',
  '最近',
  '刚才',
  '刚刚',
  '现在',
  '目前',
]
const TODAY_NEWS_NEWS_WORDS = [
  '新闻',
  '热点',
  '大事',
  '发生了什么',
  '发生什么',
  '头条',
  '资讯',
  '新鲜事',
]
const TODAY_NEWS_FILLER_WORDS = [
  '请问',
  '帮我',
  '告诉我',
  '说说',
  '讲讲',
  '给我',
  '看一下',
  '一下',
  '什么事',
  '事情',
  '什么',
  '哪些',
  '有',
  '吗',
  '了',
  '的',
  '呢',
  '啊',
  '吧',
  '是',
  '发生',
]

function isTodayNewsQuery(query: string): boolean {
  const q = query.trim()
  if (!TODAY_NEWS_TIME_WORDS.some((w) => q.includes(w))) return false
  if (!TODAY_NEWS_NEWS_WORDS.some((w) => q.includes(w))) return false
  let rest = q
  for (const w of [
    ...TODAY_NEWS_TIME_WORDS,
    ...TODAY_NEWS_NEWS_WORDS,
    ...TODAY_NEWS_FILLER_WORDS,
  ]) {
    rest = rest.split(w).join('')
  }
  rest = rest.replace(/[\s，。？！、；：,.?!:;~～]+/g, '')
  return rest.length === 0
}

function bingNewsUrl(query: string): string {
  return `${BING_NEWS_URL}?q=${encodeURIComponent(query)}&format=rss`
}

/** 解析新闻 RSS（Google / Bing 共用格式）：取最多 limit 条 title/link/pubDate。 */
function parseNewsRss(xml: string, limit: number): SearchResult[] {
  const results: SearchResult[] = []
  const items = xml.match(/<item>([\s\S]*?)<\/item>/g) ?? []
  for (const item of items) {
    if (results.length >= limit) break
    const title = xmlTag(item, 'title')
    const link = xmlTag(item, 'link')
    if (!title || !link) continue
    results.push({
      title,
      url: link,
      age: xmlTag(item, 'pubDate'),
      kind: 'news',
    })
  }
  return results
}

type SourceRun = { results: SearchResult[]; diag: SourceDiag }

/** 响应正文前 300 个字符；失败/超时/无正文时为空串。 */
function rawSampleOf(text: string | null): string {
  return text ? text.slice(0, 300) : ''
}

/** Google 新闻 RSS：取最多 5 条（title、link、pubDate），8 秒超时。
 *  通用新闻问法（“今天有什么新闻”）调头条 RSS，不带关键词；
 *  其余问法走关键词搜索。头条 0 条时（超时、失败或确实没条目）
 *  回落到关键词搜索 RSS：2026-12-09 线上实测带 ceid 的头条从边缘
 *  超时挂了，只剩 Bing 兜底 1 条旧闻；回落的关键词搜索结果与 Bing
 *  关键词搜索在 runSearchSources 里合并、按 pubDate 倒序取最新 5 条。 */
async function googleNewsSearch(
  query: string,
  headline = false,
): Promise<SourceRun> {
  const url = headline ? googleNewsHeadlineUrl() : googleNewsUrl(query)
  const out = await fetchTextDetailed(url, {
    timeoutMs: GOOGLE_NEWS_TIMEOUT_MS,
  })
  const base = {
    source: 'google' as const,
    url,
    status: out.status,
    error: out.error,
    rawSample: rawSampleOf(out.text),
  }
  if (!out.text) {
    // 头条没拿到正文（超时/失败）时回落到关键词搜索；关键词搜索
    // 本身失败时不再递归，直接返回空（由调用方按降级处理）。
    if (headline) return googleNewsSearch(query, false)
    return { results: [], diag: { ...base, count: 0 } }
  }
  const results = parseNewsRss(out.text, NEWS_COUNT)
  if (headline && results.length === 0) {
    // 头条 200 但 0 条时同样回落到关键词搜索。
    return googleNewsSearch(query, false)
  }
  return {
    results,
    diag: { ...base, count: results.length, sample: results[0]?.title },
  }
}

/** Bing 新闻 RSS：Google 的新闻兜底，格式与 Google 相同。 */
async function bingNewsSearch(query: string): Promise<SourceRun> {
  const url = bingNewsUrl(query)
  const out = await fetchTextDetailed(url)
  const base = {
    source: 'bing' as const,
    url,
    status: out.status,
    error: out.error,
    rawSample: rawSampleOf(out.text),
  }
  if (!out.text) return { results: [], diag: { ...base, count: 0 } }
  const results = parseNewsRss(out.text, NEWS_COUNT)
  return {
    results,
    diag: { ...base, count: results.length, sample: results[0]?.title },
  }
}

const WIKI_EXTRACT_MAX = 800

/** 维基百科请求头：浏览器级 UA + Accept: application/json。
 *  2026-12-09 诊断：不带 UA 的请求从 Cloudflare 边缘被维基回 403。 */
const WIKI_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'application/json',
}

/** 维基百科摘要：查不到（404）或没摘要都返回空，不拖垮整路检索。 */
async function wikipediaSearch(query: string): Promise<SourceRun> {
  const url = `https://zh.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`
  const base = {
    source: 'wiki' as const,
    url,
    status: null as number | null,
    error: null as string | null,
  }
  const out = await fetchTextDetailed(url, { headers: WIKI_HEADERS })
  base.status = out.status
  base.error = out.error
  if (!out.text) {
    return { results: [], diag: { ...base, count: 0, rawSample: '' } }
  }
  const rawSample = rawSampleOf(out.text)
  let data: unknown
  try {
    data = JSON.parse(out.text)
  } catch {
    return {
      results: [],
      diag: { ...base, count: 0, error: 'invalid json', rawSample },
    }
  }
  if (typeof data !== 'object' || data === null) {
    return {
      results: [],
      diag: { ...base, count: 0, error: 'invalid json', rawSample },
    }
  }
  const page = data as Record<string, unknown>
  const extract = typeof page.extract === 'string' ? page.extract.trim() : ''
  if (!extract) return { results: [], diag: { ...base, count: 0, rawSample } }
  const title = asSafeString(page.title) ?? query
  const urls = page.content_urls
  const desktop =
    typeof urls === 'object' && urls !== null
      ? (urls as { desktop?: unknown }).desktop
      : undefined
  const url2 =
    typeof desktop === 'object' && desktop !== null
      ? asSafeString((desktop as { page?: unknown }).page)
      : undefined
  const results: SearchResult[] = [
    {
      title,
      url:
        url2 ?? `https://zh.wikipedia.org/wiki/${encodeURIComponent(query)}`,
      description:
        extract.length > WIKI_EXTRACT_MAX
          ? `${extract.slice(0, WIKI_EXTRACT_MAX)}…`
          : extract,
      kind: 'wiki',
    },
  ]
  return {
    results,
    diag: { ...base, count: 1, sample: title, rawSample },
  }
}

const DDG_TOPICS_COUNT = 3

/** DuckDuckGo 即时答案：摘要 + 最多 3 条相关主题；摘要常为空，要容错。 */
async function duckDuckGoSearch(query: string): Promise<SourceRun> {
  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1`
  const base = {
    source: 'ddg' as const,
    url,
    status: null as number | null,
    error: null as string | null,
  }
  const out = await fetchTextDetailed(url)
  base.status = out.status
  base.error = out.error
  if (!out.text) {
    return { results: [], diag: { ...base, count: 0, rawSample: '' } }
  }
  const rawSample = rawSampleOf(out.text)
  let data: unknown
  try {
    data = JSON.parse(out.text)
  } catch {
    return {
      results: [],
      diag: { ...base, count: 0, error: 'invalid json', rawSample },
    }
  }
  if (typeof data !== 'object' || data === null) {
    return {
      results: [],
      diag: { ...base, count: 0, error: 'invalid json', rawSample },
    }
  }
  const d = data as Record<string, unknown>
  const results: SearchResult[] = []
  const abstract =
    typeof d.AbstractText === 'string' ? d.AbstractText.trim() : ''
  const abstractUrl = asSafeString(d.AbstractURL)
  if (abstract && abstractUrl) {
    results.push({
      title: asSafeString(d.Heading) ?? query,
      url: abstractUrl,
      description: abstract,
      kind: 'web',
    })
  }
  const topics = Array.isArray(d.RelatedTopics) ? d.RelatedTopics : []
  const flat: Record<string, unknown>[] = []
  for (const t of topics) {
    if (typeof t !== 'object' || t === null) continue
    const entry = t as Record<string, unknown>
    // 相关主题可能是分组 { Name, Topics: [...] }，展开一层。
    if (Array.isArray(entry.Topics)) {
      for (const sub of entry.Topics) {
        if (typeof sub === 'object' && sub !== null) {
          flat.push(sub as Record<string, unknown>)
        }
      }
    } else {
      flat.push(entry)
    }
  }
  for (const t of flat) {
    if (results.length >= 1 + DDG_TOPICS_COUNT) break
    const url2 = asSafeString(t.FirstURL)
    const textPart = typeof t.Text === 'string' ? t.Text.trim() : ''
    if (!url2 || !textPart) continue
    // 相关主题的 Text 形如“标题 - 摘要”，取横杠前一段作标题。
    const title = textPart.split(' - ')[0]?.trim() || textPart.slice(0, 60)
    results.push({ title, url: url2, description: textPart, kind: 'web' })
  }
  return {
    results,
    diag: {
      ...base,
      count: results.length,
      sample: results[0]?.title,
      rawSample,
    },
  }
}

const SEARCH_WEB_COUNT = 5

/** 免费爬虫用的桌面浏览器请求头：Bing 网页和 DDG lite 不带 UA 时
 *  常回反爬页面（DDG lite 从本机实测会回 202 挑战页，解析不到结果
 *  时当作 0 条，不拖垮整路检索）。 */
const SCRAPE_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
}

/** 去 HTML 标签、解实体、压空白；标题和摘要清洗共用。 */
function stripHtml(s: string): string {
  return decodeXml(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
}

function bingWebUrl(query: string): string {
  return `https://www.bing.com/search?q=${encodeURIComponent(query)}`
}

/** 解 Bing 跳转链接 /ck/a?...&u=a1<base64url>：u= 后是 base64url 编码
 *  的真实地址（a1 是版本前缀，解码前去掉）；解码失败或解出的不是
 *  http(s) 地址时返回原链接本身当来源链接。 */
function decodeBingRedirect(href: string): string {
  try {
    const url = new URL(href, 'https://www.bing.com')
    if (!url.pathname.startsWith('/ck/a')) return href
    const u = url.searchParams.get('u')
    if (!u) return href
    const body = u.startsWith('a1') ? u.slice(2) : u
    const b64 = body.replace(/-/g, '+').replace(/_/g, '/')
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const decoded = atob(padded)
    return /^https?:\/\//.test(decoded) ? decoded : href
  } catch {
    return href
  }
}

/** 解析 Bing 网页搜索 HTML：每条结果是 <li class="b_algo"> 块，
 *  里面 <h2><a href="..."> 是标题和链接，<div class="b_caption"> 里
 *  的 <p> 是摘要。取最多 limit 条；没有 b_algo 块（反爬页）时返回空。 */
function parseBingWebHtml(html: string, limit: number): SearchResult[] {
  const results: SearchResult[] = []
  const blocks =
    html.match(/<li class="b_algo(?=["\s>])[^>]*>([\s\S]*?)<\/li>/g) ?? []
  for (const block of blocks) {
    if (results.length >= limit) break
    const a = block.match(
      /<h2[^>]*>\s*<a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/,
    )
    if (!a) continue
    const title = stripHtml(a[2])
    if (!title) continue
    const href = decodeBingRedirect(decodeXml(a[1]))
    if (!/^https?:\/\//.test(href)) continue
    const cap = block.match(
      /<div class="b_caption"[^>]*>([\s\S]*?)<\/div>/,
    )
    let description: string | undefined
    if (cap) {
      const p = cap[1].match(/<p[^>]*>([\s\S]*?)<\/p>/)
      const text = stripHtml(p ? p[1] : cap[1])
      if (text) description = text
    }
    results.push({ title, url: href, description, kind: 'web', source: 'Bing 网页' })
  }
  return results
}

/** Bing 网页抓取：带桌面浏览器 UA 请求 www.bing.com/search，解析
 *  b_algo 结果块，取标题、链接、摘要，最多 5 条。 */
async function bingWebSearch(query: string): Promise<SourceRun> {
  const url = bingWebUrl(query)
  const out = await fetchTextDetailed(url, { headers: SCRAPE_HEADERS })
  const base = {
    source: 'bingweb' as const,
    url,
    status: out.status,
    error: out.error,
    rawSample: rawSampleOf(out.text),
  }
  if (!out.text) return { results: [], diag: { ...base, count: 0 } }
  const results = parseBingWebHtml(out.text, SEARCH_WEB_COUNT)
  return {
    results,
    diag: { ...base, count: results.length, sample: results[0]?.title },
  }
}

function ddgLiteUrl(query: string): string {
  return `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`
}

/** 解 DDG lite 的跳转链接 //duckduckgo.com/l/?uddg=<目标>&rut=...：
 *  uddg 里是 urlencoded 的真实地址，解出来才是来源链接（与 Bing 的
 *  /ck/a 跳转同理）；不是跳转链接时只补 https:。真实 lite 页面的
 *  链接全是这种形式，旧代码因 href 不是 http(s) 开头整条丢掉，
 *  该路实际一直是死的（2026-12-09 线上两次 0 来源即此原因之一）。 */
function resolveDdgLiteHref(href: string): string {
  try {
    let h = decodeXml(href)
    if (h.startsWith('//')) h = `https:${h}`
    const url = new URL(h)
    if (url.hostname === 'duckduckgo.com' && url.pathname.startsWith('/l/')) {
      const target = url.searchParams.get('uddg')
      if (target && /^https?:\/\//.test(target)) return target
    }
    return h
  } catch {
    return href
  }
}

/** 解析 DuckDuckGo lite HTML：每条结果是 <a class="result-link">，
 *  同条结果后跟 <td class="result-snippet"> 摘要（单双引号都认）。
 *  真实 lite 页面的 a 标签是 href 在前、class 在后
 *  （<a rel="nofollow" href="//..." class='result-link'>），所以
 *  先抓全部 <a> 再按 class 和 href 分开取，不写死属性顺序；
 *  摘要只在下一个 result-link 之前找，避免串到下一条；没有
 *  result-link（反爬页）时返回空。取最多 limit 条。 */
function parseDdgLiteHtml(html: string, limit: number): SearchResult[] {
  const results: SearchResult[] = []
  const anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/g
  const links: { href: string; title: string; start: number; end: number }[] =
    []
  let m: RegExpExecArray | null
  while ((m = anchorRe.exec(html)) !== null) {
    const attrs = m[1]
    if (!/class=["']result-link["']/.test(attrs)) continue
    const hrefM = attrs.match(/href=["']([^"']+)["']/)
    if (!hrefM) continue
    links.push({
      href: hrefM[1],
      title: stripHtml(m[2]),
      start: m.index,
      end: m.index + m[0].length,
    })
  }
  for (let i = 0; i < links.length && results.length < limit; i++) {
    const link = links[i]
    if (!link.title) continue
    const href = resolveDdgLiteHref(link.href)
    if (!/^https?:\/\//.test(href)) continue
    // 摘要只在“本条链接结束处 → 下一条链接开始处”这段里找，避免串到下一条。
    const segEnd = i + 1 < links.length ? links[i + 1].start : html.length
    const seg = html.slice(link.end, segEnd)
    const snip = seg.match(
      /<td[^>]*class=["']result-snippet["'][^>]*>([\s\S]*?)<\/td>/,
    )
    const description = snip ? stripHtml(snip[1]) : undefined
    results.push({
      title: link.title,
      url: href,
      description: description || undefined,
      kind: 'web',
      source: 'DuckDuckGo Lite',
    })
  }
  return results
}

/** DuckDuckGo lite 抓取：带 UA 请求 lite.duckduckgo.com/lite/，解析
 *  result-link 和 result-snippet，最多 5 条。 */
async function ddgLiteSearch(query: string): Promise<SourceRun> {
  const url = ddgLiteUrl(query)
  const out = await fetchTextDetailed(url, { headers: SCRAPE_HEADERS })
  const base = {
    source: 'ddglite' as const,
    url,
    status: out.status,
    error: out.error,
    rawSample: rawSampleOf(out.text),
  }
  if (!out.text) return { results: [], diag: { ...base, count: 0 } }
  const results = parseDdgLiteHtml(out.text, SEARCH_WEB_COUNT)
  return {
    results,
    diag: { ...base, count: results.length, sample: results[0]?.title },
  }
}

/** 网页类结果进 sources 前的相关性检查：Bing 的 SERP 随出口 IP/市场
 *  变化很大，同一查询可能返回词典/日历/完全无关的 b_algo 块——
 *  2026-12-09 实测：“今天有什么新闻”在本机返回关于“今天”一词的
 *  词典块（Wiktionary、“今天”维基、老黄历），mkt=en-US 返回弗吉
 *  尼亚州学费页，线上边缘返回 appreciate 词典块（WordReference +
 *  知乎翻译问答）。解析时只认 b_algo / result-link 块挡不住这类
 *  跑题结果，必须再看内容与问题有没有关系。
 *  从问题里提炼内容关键词：去掉时间词/填充词/通用词后剩下的中文
 *  2 字片段（滑动窗口）和拉丁/数字词（长度 ≥2）；结果的标题/摘要/
 *  链接里至少出现一个关键词才算相关。提炼不出关键词的通用问法
 *  （“今天有什么新闻”）网页结果一律不进来源，由新闻 RSS 覆盖。
 *  新闻和百科不走这道检查：新闻是按问题/头条取的 RSS，百科是按
 *  问题精确查的词条，本身已与问题绑定。 */
const RELEVANCE_STOPWORDS = [
  ...TODAY_NEWS_TIME_WORDS,
  ...TODAY_NEWS_NEWS_WORDS,
  ...TODAY_NEWS_FILLER_WORDS,
  '怎么样',
  '怎么',
  '如何',
  '是什么',
  '什么是',
  '介绍',
  '推荐',
  '评价',
  '好不好',
  '哪个好',
  '哪个',
  '多少',
  '为什么',
  '能否',
  '可以',
  '最新消息',
  '消息',
  '情况',
  '进展',
  '动态',
  '怎么看',
  '看法',
  '观点',
]

/** 从问题提炼内容关键词：中文 2 字滑动窗口 + 拉丁/数字词。
 *  通用问法提炼后为空数组（调用方据此丢掉全部网页结果）。 */
function queryContentKeywords(query: string): string[] {
  let rest = query.trim().toLowerCase()
  // 先去长词再去短词（“怎么样”要在“怎么”之前去掉，否则剩个“样”）。
  const stop = [...RELEVANCE_STOPWORDS].sort((a, b) => b.length - a.length)
  for (const w of stop) {
    rest = rest.split(w).join('')
  }
  rest = rest.replace(/[\s，。？！、；：,.?!:;~～·\-_/\\()（）【】《》“”‘’'"]+/g, '')
  const keywords: string[] = []
  const seen = new Set<string>()
  const push = (k: string) => {
    if (k.length >= 2 && !seen.has(k)) {
      seen.add(k)
      keywords.push(k)
    }
  }
  for (const run of rest.match(/[\u4e00-\u9fff]+/g) ?? []) {
    for (let i = 0; i + 1 < run.length; i++) push(run.slice(i, i + 2))
  }
  const latin = rest.match(/[a-z0-9]+/g) ?? []
  for (const w of latin) {
    if (/[a-z]/.test(w)) push(w)
  }
  // 纯数字词（“iPhone 17”里的 17）不单独作关键词；没有任何其他
  // 关键词时才保留（比如问题本身就是一个数字）。
  if (keywords.length === 0) {
    for (const w of latin) push(w)
  }
  return keywords
}

/** 网页类结果是否与问题相关：标题/摘要/链接（URL 先解码）里至少
 *  出现一个内容关键词；关键词为空（通用问法）时一律不相关。 */
function isWebResultRelevant(
  result: SearchResult,
  keywords: string[],
): boolean {
  if (keywords.length === 0) return false
  let url = result.url
  try {
    url = decodeURIComponent(url)
  } catch {
    // 解码失败就用原链接比对
  }
  const hay = `${result.title} ${result.description ?? ''} ${url}`.toLowerCase()
  return keywords.some((k) => hay.includes(k))
}

/**
 * 免费免 Key 联网检索：Google 新闻 RSS、维基百科摘要、DuckDuckGo
 * 即时答案、Bing 新闻 RSS、Bing 网页抓取、DuckDuckGo lite 抓取六路
 * 并行调，Google 8 秒、其余各 5 秒超时；单路失败不影响其他路。
 * 通用新闻问法（“今天有什么新闻”）时 Google 改调头条 RSS（不带
 * 关键词、不带 ceid），头条 0 条时回落到 Google 关键词搜索 RSS；
 * Bing 仍走关键词搜索兜底。新闻按 pubDate 倒序取最新 5 条（去重后），没有 pubDate 的
 * 排最后；网页类结果（DDG 即时答案、Bing 网页、DDG lite）先过
 * 相关性检查（标题/摘要/链接里至少出现一个问题内容关键词）再按
 * URL 去重，排在新闻、百科后面。六路都空时 failed=true，由调用方按
 * “检索失败”降级处理。diagnostics 是每路的状态码 / 错误信息 /
 * 条数 / 响应原文前 300 字（诊断用，诊断端点已删，字段保留供内部排障）；
 * 其中的 count 是解析到的条数（过滤前），来源数可能更少。
 */
async function runSearchSources(query: string): Promise<{
  results: SearchResult[]
  diagnostics: SourceDiag[]
  isTodayNews: boolean
}> {
  const empty = (source: SourceDiag['source'], url: string): SourceRun => ({
    results: [],
    diag: {
      source,
      url,
      status: null,
      error: 'internal error',
      count: 0,
      rawSample: '',
    },
  })
  const isTodayNews = isTodayNewsQuery(query)
  const googleUrl = isTodayNews
    ? googleNewsHeadlineUrl()
    : googleNewsUrl(query)
  const [google, bing, wiki, ddg, bingWeb, ddgLite] = await Promise.all([
    googleNewsSearch(query, isTodayNews).catch(() =>
      empty('google', googleUrl),
    ),
    bingNewsSearch(query).catch(() => empty('bing', bingNewsUrl(query))),
    wikipediaSearch(query).catch(() =>
      empty(
        'wiki',
        `https://zh.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`,
      ),
    ),
    duckDuckGoSearch(query).catch(() =>
      empty(
        'ddg',
        `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1`,
      ),
    ),
    bingWebSearch(query).catch(() => empty('bingweb', bingWebUrl(query))),
    ddgLiteSearch(query).catch(() => empty('ddglite', ddgLiteUrl(query))),
  ])
  const diagnostics = [
    google.diag,
    bing.diag,
    wiki.diag,
    ddg.diag,
    bingWeb.diag,
    ddgLite.diag,
  ]
  // 新闻：Google + Bing 合并、按 URL 去重、按 pubDate 倒序取最新 5 条。
  const seenNews = new Set<string>()
  const news = [...google.results, ...bing.results]
    .filter((r) => {
      if (seenNews.has(r.url)) return false
      seenNews.add(r.url)
      return true
    })
    .sort((a, b) => newsTime(b) - newsTime(a))
    .slice(0, NEWS_COUNT)
  const seen = new Set<string>()
  const results: SearchResult[] = []
  // 网页类结果先过相关性检查再进来源（见 isWebResultRelevant）；
  // 顺序仍是新闻、百科、网页（DDG 即时答案、Bing 网页、DDG lite）。
  const keywords = queryContentKeywords(query)
  const web = [...ddg.results, ...bingWeb.results, ...ddgLite.results].filter(
    (r) => isWebResultRelevant(r, keywords),
  )
  for (const r of [...news, ...wiki.results, ...web]) {
    if (seen.has(r.url)) continue
    seen.add(r.url)
    results.push(r)
  }
  return { results, diagnostics, isTodayNews }
}

/** 新闻发布时间戳（毫秒）：pubDate 解析不到时为 0，排序时排最后。 */
function newsTime(r: SearchResult): number {
  if (!r.age) return 0
  const t = Date.parse(r.age)
  return Number.isNaN(t) ? 0 : t
}

async function freeSearch(query: string): Promise<{
  failed: boolean
  results: SearchResult[]
  diagnostics: SourceDiag[]
  isTodayNews: boolean
}> {
  const run = await runSearchSources(query)
  return {
    failed: run.results.length === 0,
    results: run.results,
    diagnostics: run.diagnostics,
    isTodayNews: run.isTodayNews,
  }
}

/** 整页读取：搜索拿到候选 URL 后，并行抓其中最多 3 篇的正文喂给模型
 *  （借鉴 GPT / Gemini 的做法：不只看标题和摘要，还把排前面的原文
 *  读下来再回答）。只抓网页类和新闻类：维基摘要已够用不抓；DDG
 *  即时答案（kind 是 web 但无 source 标注）不抓。results 在调用前
 *  已过相关性检查和去重，这里直接按顺序取前 3 篇。3 篇并行、每篇
 *  5 秒超时，整页读取最多只给搜索多加 5 秒；单篇失败、超时、非 HTML、
 *  抽不到正文时只当 0 条，不影响其他路和整体回答。 */
const FULLPAGE_MAX_ARTICLES = 3
const FULLPAGE_TIMEOUT_MS = 5000
/** 每篇正文截断约 4000 字；3 篇合计封顶 12000 字，别把上下文撑爆。 */
const FULLPAGE_CHARS_PER_ARTICLE = 4000
const FULLPAGE_TOTAL_CHARS = 12000
/** 抽出的正文少于这个字数时当作 JS 空壳 / 拦截页，不喂给模型。 */
const FULLPAGE_MIN_CHARS = 120
/** 抓正文前先把超大响应截到这个长度再抽，避免超大页面拖垮提取。 */
const FULLPAGE_HTML_CAP = 1_000_000

type FullPageText = { url: string; text: string }

/** 解 HTML 实体：decodeXml 的基础上再处理 &nbsp; 和数字字符引用。 */
function decodeHtmlEntities(s: string): string {
  return decodeXml(s)
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, n: string) => {
      const c = Number(n)
      return Number.isFinite(c) ? String.fromCharCode(c) : ''
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, n: string) => {
      const c = parseInt(n, 16)
      return Number.isFinite(c) ? String.fromCharCode(c) : ''
    })
}

/**
 * 轻量抽正文：正则去标签。
 * 先整块去掉脚本、样式、head、导航、页眉页脚、侧栏、表单、弹窗等
 * 非正文，再把块级标签结尾换成换行保留段落结构，最后去剩余标签、
 * 解实体、逐行压空白。抽不到有效正文时返回空串，由调用方当 0 条。
 */
function extractArticleText(html: string): string {
  let s = html
  s = s.replace(/<head[\s\S]*?<\/head\s*>/gi, ' ')
  s = s.replace(/<script[\s\S]*?<\/script\s*>/gi, ' ')
  s = s.replace(/<style[\s\S]*?<\/style\s*>/gi, ' ')
  s = s.replace(/<noscript[\s\S]*?<\/noscript\s*>/gi, ' ')
  s = s.replace(/<svg[\s\S]*?<\/svg\s*>/gi, ' ')
  s = s.replace(
    /<(nav|header|footer|aside|form|iframe|button|select|textarea)[\s\S]*?<\/\1\s*>/gi,
    ' ',
  )
  s = s.replace(/<!--[\s\S]*?-->/g, ' ')
  s = s.replace(/<\/(p|div|li|h[1-6]|tr|section|article|blockquote|pre)>/gi, '\n')
  s = s.replace(/<br\s*\/?>/gi, '\n')
  s = s.replace(/<[^>]+>/g, ' ')
  s = decodeHtmlEntities(s)
  const lines = s
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  return lines.join('\n')
}

/** 抓一篇正文：带桌面 UA、5 秒超时；失败、非 HTML、太短时返回 null。 */
async function fetchFullPage(url: string): Promise<FullPageText | null> {
  try {
    const out = await fetchTextDetailed(url, {
      timeoutMs: FULLPAGE_TIMEOUT_MS,
      headers: SCRAPE_HEADERS,
    })
    if (!out.text) return null
    // Content-Type 明确不是 HTML/纯文本时不抽（PDF、图片等）。
    if (
      out.contentType &&
      !/text\/html|application\/xhtml\+xml|text\/plain/i.test(out.contentType)
    ) {
      return null
    }
    const text = extractArticleText(out.text.slice(0, FULLPAGE_HTML_CAP))
    if (text.length < FULLPAGE_MIN_CHARS) return null
    return {
      url,
      text:
        text.length > FULLPAGE_CHARS_PER_ARTICLE
          ? `${text.slice(0, FULLPAGE_CHARS_PER_ARTICLE)}…`
          : text,
    }
  } catch {
    return null
  }
}

/** 并行抓最多 3 篇正文；合计字数封顶 12000 字（超出的部分从末篇截掉）。 */
async function fetchFullPages(
  results: SearchResult[],
): Promise<FullPageText[]> {
  const candidates = results
    .filter((r) => r.kind === 'news' || (r.kind === 'web' && !!r.source))
    .slice(0, FULLPAGE_MAX_ARTICLES)
  const pages = await Promise.all(candidates.map((r) => fetchFullPage(r.url)))
  const out: FullPageText[] = []
  let total = 0
  for (const p of pages) {
    if (!p) continue
    const room = FULLPAGE_TOTAL_CHARS - total
    if (room <= 0) break
    const text = p.text.length > room ? p.text.slice(0, room) : p.text
    out.push({ url: p.url, text })
    total += text.length
  }
  return out
}

/** 北京时间今天的日期（服务端是 UTC，用 Asia/Shanghai 换算）：
 *  供检索上下文里写明“今天是哪一天”，让模型按发布日期判断新旧。 */
function todayBeijing(): { iso: string; zh: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .formatToParts(new Date())
    .reduce<Record<string, string>>((acc, p) => {
      acc[p.type] = p.value
      return acc
    }, {})
  const iso = `${parts.year}-${parts.month}-${parts.day}`
  return { iso, zh: `${parts.year}年${Number(parts.month)}月${Number(parts.day)}日` }
}

/** 把检索结果拼成插进 system 提示里的上下文，要求模型优先用它。
 *  每条新闻都带发布日期；通用新闻问法时明确要求只引用当天发布的
 *  条目当“今天的新闻”，没有当天条目时如实说最新可查到的是哪一天的，
 *  不要把旧新闻包装成今天的新闻。 */
function buildSearchContext(
  results: SearchResult[],
  opts: {
    today: { iso: string; zh: string }
    isTodayNews: boolean
    /** 整页读取到的正文（最多 3 篇）；没有时不拼这个段。 */
    fullPages?: FullPageText[]
  },
): string {
  const labels: Record<SearchResult['kind'], string> = {
    news: '最新新闻',
    wiki: '维基百科',
    web: '网页搜索',
  }
  const sections: string[] = []
  for (const kind of ['news', 'wiki', 'web'] as const) {
    const group = results.filter((r) => r.kind === kind)
    if (group.length === 0) continue
    const lines = group.map((r, i) => {
      const head = `${i + 1}. ${r.title}${r.source ? `（来源：${r.source}）` : ''}`
      const meta = r.age ? `${r.url}（${r.age}）` : r.url
      const desc = r.description ? `\n${r.description}` : ''
      return `${head}\n${meta}${desc}`
    })
    sections.push(`【${labels[kind]}】\n${lines.join('\n\n')}`)
  }
  if (opts.fullPages && opts.fullPages.length > 0) {
    const pages = opts.fullPages.map(
      (p, i) => `${i + 1}. ${p.url}\n${p.text}`,
    )
    sections.push(`【原文正文】\n${pages.join('\n\n')}`)
  }
  const dateGuard = opts.isTodayNews
    ? `今天是 ${opts.today.zh}（${opts.today.iso}，北京时间）。下面【最新新闻】每条都标了发布日期：只引用当天（${opts.today.iso}）发布的条目来回答“今天的新闻”；如果没有任何一条是今天发布的，如实说最新可查到的新闻是哪一天的，不要把旧新闻包装成今天的新闻。`
    : `今天是 ${opts.today.zh}（${opts.today.iso}，北京时间）。每条新闻都标了发布日期，回答时按实际发布日期说，不要把旧闻说成新消息。`
  return (
    dateGuard +
    '\n\n以下是联网检索到的最新信息，请优先使用这些内容回答用户的问题；' +
    '如果检索结果与你已有知识冲突，以检索结果为准；回答中不要编造检索结果里没有的信息。' +
    (opts.fullPages && opts.fullPages.length > 0
      ? '【原文正文】是排前面的几篇来源的完整正文，回答细节问题时优先用正文里的具体内容，不要只复述标题和摘要。'
      : '') +
    '\n\n' +
    sections.join('\n\n')
  )
}

/** 取最后一条用户消息的文字部分（数组 content 只拼 text part）。 */
function lastUserText(
  messages: { role: string; content: string | ApiContentPart[] }[],
): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.role !== 'user') continue
    if (typeof m.content === 'string') return m.content.trim()
    return m.content
      .filter((p) => p.type === 'text')
      .map((p) => p.text)
      .join('\n')
      .trim()
  }
  return ''
}

/** 检索失败时先发一句提示作为回答前缀；流结束前发 sources 事件。 */
const SEARCH_FAILED_NOTICE = '联网检索失败，以下回答可能不是最新信息\n\n'

function withSearchEvents(
  body: ReadableStream<Uint8Array>,
  opts: { failed: boolean; sources: SearchResult[] },
): ReadableStream<Uint8Array> {
  const enc = new TextEncoder()
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      start(controller) {
        if (opts.failed) {
          controller.enqueue(
            enc.encode(
              `data: ${JSON.stringify({
                choices: [{ delta: { content: SEARCH_FAILED_NOTICE } }],
              })}\n\n`,
            ),
          )
        }
      },
      transform(chunk, controller) {
        controller.enqueue(chunk)
      },
      flush(controller) {
        controller.enqueue(
          enc.encode(
            `data: ${JSON.stringify({
              sources: opts.sources.map((s) => ({
                title: s.title,
                url: s.url,
              })),
            })}\n\ndata: [DONE]\n\n`,
          ),
        )
      },
    }),
  )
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
      // 联网检索免费免 Key，恒为 true，开关直接可用。
      searchConfigured: true,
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

  const req = body as {
    messages?: unknown
    model?: unknown
    search?: unknown
    effort?: unknown
  }
  const wantedId = typeof req.model === 'string' ? req.model.trim() : ''
  // 思考等级（低/中/高）：只认 low/medium/high 三个值，其他值当作没传，
  // 老请求不带 effort 照常工作。
  const effortRaw = typeof req.effort === 'string' ? req.effort.trim() : ''
  const effort =
    effortRaw === 'low' || effortRaw === 'medium' || effortRaw === 'high'
      ? effortRaw
      : undefined
  const target =
    resolveTarget(models, wantedId) ??
    (models.length === 1 ? models[0] : undefined)
  if (!target) {
    return json({ error: 'bad_request', message: '没有这个模型' }, 400)
  }
  // 生图模型不接聊天：只留给画图页（/api/image）。用户浏览器里
  // 存过生图模型选择时，前端 effectiveSelection 会临时走第一个
  // 聊天模型、不会发到这里；这里是直接调接口的最后一道防线。
  if (isImageModelId(target.model)) {
    return json(
      { error: 'bad_request', message: '该模型是生图模型，请去画图页使用' },
      400,
    )
  }

  // 联网检索：开关开着才做；免费免 Key，六路（新闻/百科/DDG/爬虫）并行检索。
  const wantSearch = req.search === true

  const messages = req.messages
  if (!Array.isArray(messages) || messages.length === 0) {
    return json({ error: 'bad_request', message: '缺少对话内容' }, 400)
  }
  const clean = messages
    .filter(
      (m): m is { role: string; content: unknown } =>
        typeof m === 'object' &&
        m !== null &&
        (m as { role?: unknown }).role !== 'system' &&
        'content' in (m as Record<string, unknown>),
    )
    .map((m) => ({ role: m.role, content: cleanContent(m.content) }))
    .filter(
      (m): m is { role: string; content: string | ApiContentPart[] } =>
        m.content !== null,
    )
  if (clean.length === 0) {
    return json({ error: 'bad_request', message: '缺少对话内容' }, 400)
  }

  // 开了联网：先检索最新一条用户消息；六路都空时按检索失败降级，不让对话失败。
  let upstreamMessages: { role: string; content: string | ApiContentPart[] }[] =
    clean
  let searchFailed = false
  let searchSources: SearchResult[] = []
  if (wantSearch) {
    const query = lastUserText(clean)
    if (query) {
      const found = await freeSearch(query)
      searchFailed = found.failed
      searchSources = found.results
      if (!found.failed && found.results.length > 0) {
        // 检索到候选后，并行抓其中最多 3 篇的整页正文再一起喂给模型；
        // 单篇失败不影响其他路，正文拿不到时上下文里就没有【原文正文】段。
        const fullPages = await fetchFullPages(found.results)
        upstreamMessages = [
          {
            role: 'system',
            content: buildSearchContext(found.results, {
              today: todayBeijing(),
              isTodayNews: found.isTodayNews,
              fullPages,
            }),
          },
          ...clean,
        ]
      }
    }
  }

  // 调上游 /chat/completions：带上思考等级 reasoning_effort。
  // 有些模型不支持这个参数，上游报 400 时去掉参数重试一次，
  // 不要因为加了参数就把原来能用的模型调挂了。
  const buildUpstreamBody = (withEffort: boolean) => {
    const b: Record<string, unknown> = {
      model: target.model,
      messages: upstreamMessages,
      stream: true,
      temperature: 0.7,
    }
    if (withEffort && effort) b.reasoning_effort = effort
    return b
  }
  const callUpstream = (withEffort: boolean) =>
    fetch(`${target.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${target.apiKey}`,
      },
      body: JSON.stringify(buildUpstreamBody(withEffort)),
      signal: context.request.signal,
    })

  let upstream: Response
  try {
    upstream = await callUpstream(true)
    if (!upstream.ok && upstream.status === 400 && effort) {
      upstream = await callUpstream(false)
    }
  } catch {
    return json({ error: 'upstream_error', message: '上游接口暂时无法访问' }, 502)
  }

  if (!upstream.ok || !upstream.body) {
    return json(
      { error: 'upstream_error', message: `上游接口返回 ${upstream.status}` },
      502,
    )
  }

  // 开了联网：流开头补检索失败提示（如果有）、结尾发 sources 事件；
  // 没开联网时原样透传上游流，行为和以前完全一样。
  const bodyOut = wantSearch
    ? withSearchEvents(upstream.body, {
        failed: searchFailed,
        sources: searchSources,
      })
    : upstream.body
  return new Response(bodyOut, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  })
}
