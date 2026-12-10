/** 思考等级（低/中/高），服务端以 reasoning_effort 发给上游。 */
export type EffortLevel = 'low' | 'medium' | 'high'

export const EFFORT_LEVELS: EffortLevel[] = ['low', 'medium', 'high']

export function isEffortLevel(v: unknown): v is EffortLevel {
  return v === 'low' || v === 'medium' || v === 'high'
}

export type ChatImage = {
  name: string
  /** 展示用缩略图 data URL；发给模型时用压缩后的全尺寸图（见 Attachment.dataUrl）。 */
  dataUrl: string
}

export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  /** 用户消息里的图片（缩略图），发出去后在对话里展示。 */
  images?: ChatImage[]
  /** 用户消息里带的文本文件，只记文件名，内容只发给模型那一次。 */
  files?: { name: string }[]
  /** 联网检索回答的来源（title + url），只在回答下方展示。 */
  sources?: { title: string; url: string }[]
}

export type ChatSession = {
  id: string
  title: string
  createdAt: number
  messages: ChatMessage[]
  /** 这个对话自己记的模型 id（服务端模型 id，如 magpie:copilot/auto）。
      旧历史没有这个字段时沿用当前全局选的模型并补存，不丢记录。 */
  modelId?: string
}

export type ServerModelInfo = {
  id: string
  /** 直接显示的上游模型名（如 copilot/auto），不再用配置 label。 */
  label: string
  /** 上游模型名（与 label 相同，仅作展示用）。 */
  model?: string
}

/** 服务端返回的某 provider 额度（喜鹊 /v1/magpie/quotas?kept=1 的安全字段）。 */
export type QuotaInfo = {
  /** provider 名，也是模型 id 里 "/" 前面的那段（如 copilot）。 */
  provider: string
  plan?: string
  /** 剩余百分比 0–100；不限量或拿不到时为 null。 */
  remaining: number | null
  /** 上游给的额度文本，如 "1.2k / 3k"。 */
  display?: string
  resetsAt?: string
  unlimited: boolean
}

export type ServerStatus = {
  configured: boolean
  models: ServerModelInfo[]
  /** 额度数据；拿不到时为空数组，前端不显示假数字。 */
  quotas: QuotaInfo[]
  /** 联网检索免费免 Key，服务端恒返回 true；开关直接可用。 */
  searchConfigured: boolean
}

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function titleFor(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length > 18 ? `${t.slice(0, 18)}…` : t || '新的对话'
}

export type ApiContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } }

export type ApiMessage = {
  role: 'user' | 'assistant'
  /** 纯文字用字符串；带图片时用 OpenAI 格式的 content 数组。 */
  content: string | ApiContentPart[]
}

/**
 * 把一条本地消息转成发给服务端的格式：有图片时用 content 数组
 * （文字 part + 每张图一个 image_url part），没有图片时用字符串。
 * fullImages 不为空时用它代替消息里存的缩略图（刚发的那条消息
 * 用压缩后的全尺寸图，历史消息用缩略图即可）。
 */
export function messageToApi(
  m: ChatMessage,
  fullImages?: ChatImage[],
): ApiMessage {
  const images = fullImages ?? m.images ?? []
  if (images.length === 0) {
    return { role: m.role, content: m.content }
  }
  const parts: ApiContentPart[] = []
  if (m.content.trim() !== '') {
    parts.push({ type: 'text', text: m.content })
  }
  for (const img of images) {
    parts.push({ type: 'image_url', image_url: { url: img.dataUrl } })
  }
  return { role: m.role, content: parts }
}

/**
 * 问服务端站长已接入哪些模型、额度还剩多少。任何异常都当作未配置。
 * 返回的只有模型 id、名称、上游模型名和额度安全字段，没有地址和 Key。
 */
export async function fetchServerStatus(): Promise<ServerStatus> {
  try {
    const res = await fetch('/api/chat', { method: 'GET' })
    if (!res.ok) return { configured: false, models: [], quotas: [], searchConfigured: false }
    const data = (await res.json()) as Partial<ServerStatus>
    const models = Array.isArray(data.models)
      ? data.models.filter(
          (m): m is ServerModelInfo =>
            typeof m === 'object' &&
            m !== null &&
            typeof (m as { id?: unknown }).id === 'string' &&
            typeof (m as { label?: unknown }).label === 'string' &&
            (typeof (m as { model?: unknown }).model === 'undefined' ||
              typeof (m as { model?: unknown }).model === 'string'),
        )
      : []
    const quotas = Array.isArray(data.quotas)
      ? data.quotas.filter(
          (q): q is QuotaInfo =>
            typeof q === 'object' &&
            q !== null &&
            typeof (q as { provider?: unknown }).provider === 'string' &&
            ((q as { remaining?: unknown }).remaining === null ||
              typeof (q as { remaining?: unknown }).remaining === 'number') &&
            typeof (q as { unlimited?: unknown }).unlimited === 'boolean' &&
            (typeof (q as { plan?: unknown }).plan === 'undefined' ||
              typeof (q as { plan?: unknown }).plan === 'string') &&
            (typeof (q as { display?: unknown }).display === 'undefined' ||
              typeof (q as { display?: unknown }).display === 'string') &&
            (typeof (q as { resetsAt?: unknown }).resetsAt === 'undefined' ||
              typeof (q as { resetsAt?: unknown }).resetsAt === 'string'),
        )
      : []
    return {
      configured: data.configured === true && models.length > 0,
      models,
      quotas,
      searchConfigured: data.searchConfigured === true,
    }
  } catch {
    return { configured: false, models: [], quotas: [], searchConfigured: false }
  }
}

export class NotConfiguredError extends Error {
  constructor() {
    super('管理员尚未接入模型')
    this.name = 'NotConfiguredError'
  }
}

/**
 * 只调本站 /api/chat，并把访客选的模型 id 传给服务端代理，
 * 由服务端按 id 转发到对应上游。前端不持有 Key、不直连上游。
 * onToken 收到增量文本；opts.search 开着时把开关状态发给服务端，
 * 服务端在流结束前发 sources 事件，onSources 收到来源列表。
 * 返回完整文本。
 */
export async function streamServerChat(
  history: ApiMessage[],
  modelId: string,
  onToken: (delta: string) => void,
  signal: AbortSignal,
  opts?: {
    search?: boolean
    effort?: EffortLevel
    onSources?: (sources: { title: string; url: string }[]) => void
  },
): Promise<string> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: history,
      model: modelId,
      search: opts?.search === true,
      ...(opts?.effort ? { effort: opts.effort } : {}),
    }),
    signal,
  })
  if (res.status === 503) {
    const data = (await res.json().catch(() => null)) as {
      error?: string
    } | null
    if (data?.error === 'not_configured') throw new NotConfiguredError()
    throw new Error('管理员尚未接入模型')
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as {
      message?: string
    } | null
    throw new Error(data?.message || `请求失败（${res.status}），请稍后再试`)
  }
  if (!res.body) throw new Error('没有返回数据流，请稍后再试')
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let full = ''
  let buf = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += decoder.decode(value, { stream: true })
    const lines = buf.split('\n')
    buf = lines.pop() ?? ''
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:')) continue
      const data = trimmed.slice(5).trim()
      if (data === '[DONE]') continue
      try {
        const json = JSON.parse(data) as {
          choices?: Array<{ delta?: { content?: string } }>
          sources?: unknown
        }
        // 服务端在流尾发的来源列表：只认字符串 title + url，不进正文。
        if (Array.isArray(json.sources)) {
          const sources = json.sources
            .filter(
              (s): s is { title: string; url: string } =>
                typeof s === 'object' &&
                s !== null &&
                typeof (s as { title?: unknown }).title === 'string' &&
                typeof (s as { url?: unknown }).url === 'string',
            )
            .map((s) => ({ title: s.title, url: s.url }))
          opts?.onSources?.(sources)
          continue
        }
        const delta = json.choices?.[0]?.delta?.content ?? ''
        if (delta) {
          full += delta
          onToken(delta)
        }
      } catch {
        // 忽略无法解析的流式片段
      }
    }
  }
  if (!full) throw new Error('没有返回内容，请稍后再试')
  return full
}

export type ImageGenResult = {
  imageUrl: string
  /** 服务端实际用的生图模型 id（如 ai01-teleapi/agnes-image-2.5-flash）。 */
  model: string
  size: string
}

/**
 * 只调本站 /api/image 出真图：服务端经喜鹊网关调上游
 * /v1/images/generations。前端不持有 Key、不直连上游。
 * 服务端最长等 150 秒，这里不另设超时（调用方用 AbortController
 * 兜底）；失败时抛服务端给的中文原因，不回落 SVG。
 */
export async function generateServerImage(
  prompt: string,
  size: string,
  signal: AbortSignal,
  /** 图生图参考图（压缩后的 base64 data URL）；没有时不发 image 字段。 */
  image?: string,
): Promise<ImageGenResult> {
  const body: Record<string, unknown> = { prompt, size }
  if (image) body.image = image
  const res = await fetch('/api/image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  const data = (await res.json().catch(() => null)) as {
    ok?: unknown
    imageUrl?: unknown
    model?: unknown
    size?: unknown
    error?: unknown
  } | null
  if (
    !res.ok ||
    !data ||
    data.ok !== true ||
    typeof data.imageUrl !== 'string' ||
    !data.imageUrl
  ) {
    const msg =
      data && typeof data.error === 'string' && data.error
        ? data.error
        : `生图失败（HTTP ${res.status}），请稍后再试`
    throw new Error(msg)
  }
  return {
    imageUrl: data.imageUrl,
    model: typeof data.model === 'string' ? data.model : '',
    size: typeof data.size === 'string' ? data.size : size,
  }
}
