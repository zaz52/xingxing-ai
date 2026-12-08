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
 * GET  /api/chat  → { configured: boolean, models: [{ id, label }] }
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

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const models = readModels(context.env)
  return json(
    {
      configured: models.length > 0,
      models: models.map((m) => ({ id: m.id, label: m.label })),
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
    models.find((m) => m.id === wantedId) ??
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
