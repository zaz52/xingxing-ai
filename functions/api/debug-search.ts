/**
 * 临时诊断端点 GET /api/debug-search?q=<问题>
 *
 * 线上实测联网检索失败时，用它从浏览器看清是哪一路在 Cloudflare
 * 边缘被挡：并行调四路免费接口（Google 新闻 RSS、维基百科摘要、
 * DuckDuckGo 即时答案、Bing 新闻 RSS），返回每路的 HTTP 状态码 /
 * 错误信息 / 拿到条数 / 首条标题 / 响应正文前 300 个字符（rawSample）。
 *
 * 不返回任何密钥（四个接口本来就免 Key），也不调模型、不花额度。
 * 只用来诊断，诊断完就删掉这个文件（及 README / DEPLOY 里的说明）。
 */

import { diagnoseSearch } from './chat.ts'

function json(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  })
}

export async function onRequestGet(context: {
  request: Request
}): Promise<Response> {
  const q = new URL(context.request.url).searchParams
    .get('q')
    ?.trim()
  if (!q) {
    return json(
      {
        error: 'bad_request',
        message: '缺少 q 参数，例如 /api/debug-search?q=今天有什么新闻',
      },
      400,
    )
  }
  return json(await diagnoseSearch(q), 200)
}
