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

/** 中性演示回复：写邮件、请假、周末计划、学习计划、会议通知润色。 */
export function demoReply(input: string): string {
  const q = input.trim()
  if (/请假|休假/.test(q)) {
    return `请假邮件可以这样写：\n\n主题：请假申请\n\n你好，我因个人原因，想申请请假一天，具体时间为本周五全天。手头的工作已提前交接，如有紧急事项可以随时联系我。\n\n请批准，谢谢。\n\n把时间和原因换成自己的就可以直接发。`
  }
  if (/邮件/.test(q)) {
    return `写邮件抓住三点就行：\n\n1. 主题先说事，比如「关于周五例会时间的确认」\n2. 开头一句话说明来意，不要绕圈子\n3. 结尾写清楚需要对方做什么、截止时间是什么时候\n\n告诉我收件人和要说的事，我可以直接帮你起草一封。`
  }
  if (/周末|放松|出游|休息/.test(q)) {
    return `周末放松计划参考：\n\n周六上午：睡到自然醒，慢悠悠吃个早饭，下午去公园散步或者看场电影\n周六晚上：做一顿喜欢吃的饭，或者约朋友一起吃顿好的\n周日：上午整理房间、准备下周要用的东西，下午留给自己，看看书或者追剧\n\n关键是留出一段什么都不安排的时间，好好休息。`
  }
  if (/会议|通知|润色|改写|改一改/.test(q)) {
    return `润色后的会议通知参考：\n\n主题：关于周一上午 10 点项目例会的通知\n\n各位好，周一上午 10 点在 3 楼会议室召开项目例会，请提前准备好各自负责部分的进展，会议预计 40 分钟。\n\n把时间、地点、要准备的内容写清楚，通知就不会被追问。`
  }
  if (/学习|计划|复习|备考/.test(q)) {
    return `一份可执行的学习计划：\n\n1. 先定一个小目标，比如每天学 1 小时，连续 7 天\n2. 把大任务拆成每天能完成的一小块，写在纸上打勾\n3. 学 25 分钟休息 5 分钟，效率比硬撑 2 小时高\n4. 每周日晚上花 10 分钟复盘，调整下周的安排\n\n告诉我学什么、每天有多少时间，我可以帮你排一张具体的表。`
  }
  return `这个问题我先用演示模式回答一下：\n\n「${q}」可以从三个角度想：先弄清目标是什么，再看手头有哪些办法，最后挑一个成本最低的先试试。\n\n如果想获得真实回答，请等管理员接入模型后，再问一次。也可以换个问法，比如让 AI 帮你写邮件、排学习计划、润色通知。`
}

type ApiMessage = { role: 'user' | 'assistant'; content: string }

/**
 * 问服务端站长已接入哪些模型。任何异常都当作未配置，落回演示模式。
 * 返回的只有模型 id 与名称，没有地址和 Key。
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
            typeof (m as { label?: unknown }).label === 'string',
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
