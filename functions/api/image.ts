/**
 * Cloudflare Pages Functions：/api/image
 *
 * 画图页的真生图接口：经喜鹊网关调 /v1/images/generations。
 * Key 只存在 Cloudflare 环境变量 AI_MODELS 里（与 /api/chat 同一套
 * 配置），绝不经过浏览器、localStorage、代码或仓库。
 *
 * POST /api/image → { prompt, size?, image? }
 *   prompt：生图描述，1–2000 字。
 *   size：提供方 11 种写法之一（默认 '1*1'）：
 *     1*1、9*16、16*9、2K、2048*2048、2048*1080、1920*1080、4K、
 *     4096*4096、3840*2160、2160*3840。
 *   image：图生图参考图（base64 data URL，单张）。画图页上传参考图
 *     后先按站内图片管线压缩（最长边 1568px、JPEG 0.85）再发；
 *     提示词为空但有参考图时允许生成，默认按参考图改图。
 *   成功：{ ok: true, imageUrl, model, size }，imageUrl 是
 *     上游 data[0].url（远程地址）或 data[0].b64_json 转成的 data URL，
 *     前端直接当 <img src> 显示。
 *   失败：{ ok: false, error }，中文原因，不回落 sol 的 SVG。
 *
 * 模型：优先用上游 /models?kind=image（再试 ?kind=all）查到的、
 *   id 里含 agnes-image-2.5-flash 的那一项；查不到也不停，
 *   直接用字面量 agnes-image-2.5-flash 调一次，行不行以实测为准。
 *   注意：喜鹊认生图模型靠名字关键词，这个模型未必被它标成
 *   kind=image，所以先查、再调，discovered 字段如实记录查没查到。
 *
 * 出图一般几十秒、偶尔 502：上游 502/5xx 自动重试一次；
 *   单次调用超时放宽到 150 秒；超时、网关不通、无图都如实报错。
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

/** 从环境变量读站长配置的模型列表；一个都没配好时返回空数组。
 *  与 /api/chat 完全同一套读取方式。 */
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

/** 生图模型：用户在喜鹊里加的提供方模型（见页首注释）。 */
const IMAGE_MODEL_HINT = 'agnes-image-2.5-flash'

/** 提示词为空但有参考图时发给上游的默认提示词（按参考图改图）。 */
const DEFAULT_IMAGE_PROMPT = '根据参考图重新生成这张图'

/** 提供方 11 种尺寸写法（见页首注释），默认 1*1。 */
const IMAGE_SIZES = [
  '1*1',
  '9*16',
  '16*9',
  '2K',
  '2048*2048',
  '2048*1080',
  '1920*1080',
  '4K',
  '4096*4096',
  '3840*2160',
  '2160*3840',
] as const

const MODELS_TIMEOUT_MS = 5000
/** 出图一般几十秒：单次上游调用给 150 秒。 */
const IMAGE_TIMEOUT_MS = 150_000
/** prompt 上限 2000 字；参考图 data URL 单张上限 10MB。 */
const PROMPT_MAX_CHARS = 2000
const MAX_IMAGE_DATA_URL_BYTES = 10 * 1024 * 1024
const MAX_REFERENCE_IMAGES = 4

function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',')
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding)
}

/** 带超时的 fetch：超时用“竞速拒绝 + abort”双保险。
 *  externalSignal 是调用方传进来的取消信号（这里是客户端请求的
 *  signal）：用户点取消、断开连接时上游调用也跟着断，不让它在
 *  服务端空跑完 150 秒。 */
async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<Response> {
  const controller = new AbortController()
  let timeoutId: ReturnType<typeof setTimeout> | undefined
  let timedOut = false
  const onExternalAbort = () => controller.abort()
  if (externalSignal?.aborted) {
    controller.abort()
  } else {
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true })
  }
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      timedOut = true
      controller.abort()
      reject(new Error('timeout'))
    }, timeoutMs)
  })
  try {
    const res = await Promise.race([
      fetch(url, { ...init, signal: controller.signal }),
      timeout,
    ])
    return res
  } catch (err) {
    if (timedOut) throw new Error('timeout')
    throw err
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId)
    externalSignal?.removeEventListener('abort', onExternalAbort)
  }
}

/** 带超时的上游 GET（Bearer 鉴权），任何失败都返回 null。 */
async function fetchJsonWithTimeout(
  url: string,
  apiKey: string,
  timeoutMs: number,
  externalSignal?: AbortSignal,
): Promise<unknown | null> {
  try {
    const res = await fetchWithTimeout(
      url,
      { headers: { Authorization: `Bearer ${apiKey}` } },
      timeoutMs,
      externalSignal,
    )
    if (!res.ok) return null
    return await res.json().catch(() => null)
  } catch {
    return null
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

/**
 * 找生图模型 id：先 ?kind=image，再 ?kind=all，各取 id 里含
 * agnes-image-2.5-flash 的那一项（返回上游给的完整 id，如
 * ai01-teleapi/agnes-image-2.5-flash）。两处都查不到时返回字面量，
 * discovered=false，由调用方直接调一次、行不行以实测为准。
 */
async function resolveImageModel(
  base: ServerModel,
  externalSignal?: AbortSignal,
): Promise<{ model: string; discovered: boolean }> {
  for (const q of ['kind=image', 'kind=all']) {
    const data = await fetchJsonWithTimeout(
      `${base.baseUrl}/models?${q}`,
      base.apiKey,
      MODELS_TIMEOUT_MS,
      externalSignal,
    )
    const hit = parseUpstreamModelIds(data).find((id) =>
      id.toLowerCase().includes(IMAGE_MODEL_HINT),
    )
    if (hit) return { model: hit, discovered: true }
  }
  return { model: IMAGE_MODEL_HINT, discovered: false }
}

/** 从 base64 前缀认图片格式：PNG iVBOR、JPEG /9j/、WebP UklGR、GIF R0lGOD。 */
function sniffImageMime(b64: string): string {
  if (b64.startsWith('iVBOR')) return 'image/png'
  if (b64.startsWith('/9j/')) return 'image/jpeg'
  if (b64.startsWith('UklGR')) return 'image/webp'
  if (b64.startsWith('R0lGOD')) return 'image/gif'
  return 'image/png'
}

/**
 * 上游生图响应：{ data: [{ url?, b64_json? }] }。
 * url 和 b64_json 都接，统一成一张前端能直接显示的图；
 * 两者都没有返回 null。
 */
function extractImageUrl(data: unknown): string | null {
  if (typeof data !== 'object' || data === null) return null
  const list = (data as { data?: unknown }).data
  if (!Array.isArray(list) || list.length === 0) return null
  const first = list[0]
  if (typeof first !== 'object' || first === null) return null
  const entry = first as Record<string, unknown>
  if (typeof entry.url === 'string' && entry.url.trim()) {
    return entry.url.trim()
  }
  if (typeof entry.b64_json === 'string' && entry.b64_json.trim()) {
    const b64 = entry.b64_json.trim()
    return `data:${sniffImageMime(b64)};base64,${b64}`
  }
  return null
}

/** 参考图字段透传校验：单个 URL/data URL 或最多 4 个的数组；
 *  data URL 超 10MB 时整条请求报 400。非法时返回 null。 */
function cleanImageField(value: unknown): string | string[] | null {
  if (value === undefined) return null
  const one = (v: unknown): string | null => {
    if (typeof v !== 'string' || !v.trim()) return null
    const s = v.trim()
    if (s.startsWith('data:image/') && dataUrlBytes(s) > MAX_IMAGE_DATA_URL_BYTES) {
      return null
    }
    return s
  }
  if (typeof value === 'string') return one(value)
  if (Array.isArray(value)) {
    if (value.length === 0 || value.length > MAX_REFERENCE_IMAGES) return null
    const out: string[] = []
    for (const v of value) {
      const s = one(v)
      if (!s) return null
      out.push(s)
    }
    return out
  }
  return null
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const configured = readModels(context.env)
  if (configured.length === 0) {
    return json({ ok: false, error: '管理员尚未接入模型' }, 503)
  }
  // 与 /api/chat 一样：第一项配置就是喜鹊网关。
  const base = configured[0]

  let body: unknown
  try {
    body = await context.request.json()
  } catch {
    return json({ ok: false, error: '请求体不是合法 JSON' }, 400)
  }
  if (typeof body !== 'object' || body === null) {
    return json({ ok: false, error: '请求体格式不对' }, 400)
  }
  const req = body as Record<string, unknown>
  const promptRaw = typeof req.prompt === 'string' ? req.prompt.trim() : ''
  const size =
    typeof req.size === 'string' && (IMAGE_SIZES as readonly string[]).includes(req.size)
      ? req.size
      : '1*1'
  const image = cleanImageField(req.image)
  if (req.image !== undefined && image === null) {
    return json({ ok: false, error: '参考图格式不对' }, 400)
  }
  // 提示词和参考图至少要有一个：都没给就报 400；只给了参考图时
  // 用默认提示词按参考图改图，不拦。
  if (!promptRaw && image === null) {
    return json({ ok: false, error: '请先写一段生图描述或上传参考图' }, 400)
  }
  if (promptRaw.length > PROMPT_MAX_CHARS) {
    return json(
      { ok: false, error: `描述太长了，最多 ${PROMPT_MAX_CHARS} 字` },
      400,
    )
  }
  const prompt = promptRaw || DEFAULT_IMAGE_PROMPT

  // 客户端的取消信号一路传给上游：用户点取消或断开时，
  // 模型查找和生图调用都尽量跟着停，不空跑。
  const clientSignal = context.request.signal
  const { model, discovered } = await resolveImageModel(base, clientSignal)

  const upstreamBody: Record<string, unknown> = { model, prompt, size }
  if (image !== null) upstreamBody.image = image

  // 502/5xx 自动重试一次；超时、网关不通都如实报错，不回落 SVG。
  let lastStatus: number | null = null
  let lastDetail = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    let res: Response
    try {
      res = await fetchWithTimeout(
        `${base.baseUrl}/images/generations`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${base.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(upstreamBody),
        },
        IMAGE_TIMEOUT_MS,
        clientSignal,
      )
    } catch (err) {
      if (err instanceof Error && err.message === 'timeout') {
        return json(
          { ok: false, error: '生图超时：150 秒还没出图，请重试' },
          504,
        )
      }
      return json(
        {
          ok: false,
          error: '上游网关不通：请确认电脑和喜鹊开着，再重试',
        },
        503,
      )
    }
    if (res.status === 502 || res.status >= 500) {
      lastStatus = res.status
      lastDetail = (await res.text().catch(() => '')).slice(0, 200)
      continue
    }
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 200)
      return json(
        {
          ok: false,
          error: `生图接口返回 ${res.status}${detail ? `：${detail}` : ''}`,
        },
        502,
      )
    }
    const data: unknown = await res.json().catch(() => null)
    const imageUrl = extractImageUrl(data)
    if (!imageUrl) {
      return json({ ok: false, error: '上游没有返回图片' }, 502)
    }
    return json({ ok: true, imageUrl, model, size, discovered })
  }
  return json(
    {
      ok: false,
      error: `生图接口返回 ${lastStatus ?? 502}${lastDetail ? `：${lastDetail}` : ''}，已重试一次还是失败，请稍后再试`,
    },
    502,
  )
}
