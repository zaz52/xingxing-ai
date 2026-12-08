export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
}

export type ChatSession = {
  id: string
  title: string
  createdAt: number
  messages: ChatMessage[]
}

export type ServerModelInfo = {
  id: string
  label: string
  /** 上游模型名（如下拉面板第二行显示的 copilot/auto），仅作展示用。 */
  model?: string
}

export type ServerStatus = {
  configured: boolean
  models: ServerModelInfo[]
}

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function titleFor(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length > 18 ? `${t.slice(0, 18)}…` : t || '新的对话'
}

type ApiMessage = { role: 'user' | 'assistant'; content: string }

/**
 * 问服务端站长已接入哪些模型。任何异常都当作未配置。
 * 返回的只有模型 id、名称与上游模型名，没有地址和 Key。
 */
export async function fetchServerStatus(): Promise<ServerStatus> {
  try {
    const res = await fetch('/api/chat', { method: 'GET' })
    if (!res.ok) return { configured: false, models: [] }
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
    return { configured: data.configured === true && models.length > 0, models }
  } catch {
    return { configured: false, models: [] }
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
 * onToken 收到增量文本；返回完整文本。
 */
export async function streamServerChat(
  history: ApiMessage[],
  modelId: string,
  onToken: (delta: string) => void,
  signal: AbortSignal,
): Promise<string> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: history, model: modelId }),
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
