# 部署方案：ai.weiyiai.top

目标：把 `~/workspace/projects/xingxing-ai/` 上线到 `ai.weiyiai.top`，
手机版与网页版同时可用。**主站不受影响**：主站是 Cloudflare Worker
`weiyiai-portfolio` + GitHub Actions 自动部署 main，本项目是独立仓库、
独立部署项目，不动主站任何东西。

## 现状：已上线

- GitHub 仓库：`zaz52/xingxing-ai`（main 分支）
- Cloudflare Pages 项目：`xingxing-ai`
- 自定义域名：`ai.weiyiai.top`（活动，SSL 已启用）
- 备用地址：`https://xingxing-ai.pages.dev/`
- 每次推到 main 分支，Pages 自动重新部署。

## 推荐方案：Cloudflare Pages（首选）

理由：域名 `weiyiai.top` 的 DNS 已在 Cloudflare，Pages 加自定义域
时 DNS 自动配好，不用手动加解析；构建免费额度够用。

1. **用户在 GitHub 网页上新建一个空仓库**（不要用连接器建个人仓库，
已知会 403）：建议名 `xingxing-ai`，公开、不初始化
（不要勾 README /.gitignore / license）。
2. 把本项目代码推到该仓库（main 分支）。
3. Cloudflare Dashboard（GitHub 登录，账号 `zaz52`）→ Workers & Pages
→ Create → Pages → Connect to Git → 选 `xingxing-ai` 仓库。
- Framework preset：`React (Vite)`
- Build command：`pnpm install && pnpm build`
（如 Pages 默认没有 pnpm，可改 `npm install && npm run build`；
或在环境变量里设 `NODE_VERSION=24`）
- Build output directory：`dist`
- 部署后会得到 `xingxing-ai.pages.dev`，先确认能打开。
4. Pages 项目 → Custom domains → Set up a custom domain →
填 `ai.weiyiai.top` → Continue → Activate domain。
Cloudflare 会自动在 `weiyiai.top` 区域加解析，无需手动操作。
若提示该子域名已被占用，改用备用名 `ai2.weiyiai.top` 或
`chat.weiyiai.top`，同样流程。
5. 部署后在手机和电脑上各打开一次 `https://ai.weiyiai.top` 核对。

## 站长接入模型（必须做，否则访客无法对话）

模型只能由站长在服务端配置，访客看不到 Key、改不了配置、
不能自己填 Key 接模型。访客只能在站长配好的模型之间切换。

Cloudflare Dashboard → Pages 项目 xingxing-ai → Settings →
Environment variables → Production → Add variable，二选一：

**方式一（多模型，推荐）：变量名 `AI_MODELS`，值是 JSON 数组**

```json
[
{
"id": "gemini",
"label": "Gemini",
"baseUrl": "https://generativelanguage.googleapis.com/v1beta/openai/",
"apiKey": "……",
"model": "gemini-2.5-flash"
},
{
"id": "deepseek",
"label": "DeepSeek",
"baseUrl": "https://api.deepseek.com/v1",
"apiKey": "……",
"model": "deepseek-chat"
}
]
```

**方式二（单模型）：三个变量 `AI_BASE_URL`、`AI_API_KEY`、`AI_MODEL`。**

注意：

- 值只填在 Cloudflare 网页里，不要写进代码、不要发给助理。
- 喜鹊等本地网关的本机地址（`127.0.0.1:3425`）访客连不上，
要给别人用，需把网关部署到有公网地址的服务器，
或改用 Gemini / DeepSeek 等公网接口。
- 加好变量后要重新部署一次才生效：Deployments → 右上角
Create deployment，或推一次代码触发自动部署。
- 网站模型列表是服务端每次从上游 `/models` 拉取展开的，喜鹊里加模型后
网站下次打开就自动出现，不用再改环境变量；拉取失败时回落到
环境变量里写死的那一项。切换器直接显示上游模型名，不显示配置 label。
- 下拉面板每行和顶部当前模型按钮下方有一条额度进度条，显示该模型
对应 provider 的真实剩余额度（服务端调喜鹊 `/v1/magpie/quotas?kept=1`
拿的，`kept=1` 只读上次读数）；拿不到额度数据时不显示假数字；
发完一条消息后刷新一次额度。
- 没配任何变量时，网站不提供演示回复，
并提示“管理员尚未接入模型”。
- 发文件：输入框旁的 + 号、拖拽进对话区、粘贴剪贴板图片；图片先压缩
再发（最长边 ≤1568px、JPEG 0.85），文本文件（.txt/.md）最多取前
20000 字拼进消息；一次最多 3 个附件；文件内容只随请求转发，不存服务端。
- 联网搜索：免费免 Key，不用注册、不用配任何东西；输入框旁的地球
  图标开关，默认关闭；开着发消息时服务端并行调 Google 新闻 RSS、
  维基百科摘要、DuckDuckGo 即时答案，再加 Bing 新闻 RSS 作新闻兜底
  （新闻共取最多 5 条，Google 优先、不足时 Bing 补齐），拼进 system
  提示让模型优先用检索结果回答，回答下方显示可点击的“来源”链接；
  四路都查不到时正常回答，回答前加一句失败提示；开关关着时不做
  任何检索。

## 联网搜索（免费免 Key）

输入框旁的地球图标开关开着发消息时，服务端并行调四路免费免 Key
接口检索再让模型回答，不用注册、不用 Key、不用配环境变量：

- Google 新闻 RSS（`news.google.com/rss/search`）：最新新闻；
- Bing 新闻 RSS（`bing.com/news/search?format=rss`）：新闻兜底，
  新闻共取最多 5 条，Google 优先、不足时 Bing 补齐；
- 维基百科摘要（`zh.wikipedia.org/api/rest_v1/page/summary`）：事实类问题；
- DuckDuckGo 即时答案（`api.duckduckgo.com`）：摘要 + 相关主题。

临时诊断端点 `GET /api/debug-search?q=<问题>`（`functions/api/debug-search.ts`）：
直接在浏览器打开就能看清是哪一路在 Cloudflare 边缘被挡——返回每路的
HTTP 状态码（`status`）、错误信息（`error`，如 `timeout` / `http 403`）、
拿到条数（`count`）和首条标题（`sample`），外加响应正文前 300 个字符
（`rawSample`，失败/超时时为空），以及 `failed` / `total`。
例如：`https://ai.weiyiai.top/api/debug-search?q=%E4%BB%8A%E5%A4%A9%E6%9C%89%E4%BB%80%E4%B9%88%E6%96%B0%E9%97%BB`
诊断完就删掉这个端点文件及本节说明，不要留在生产环境。

注意：

- 四路都查不到时按“检索失败”处理（正常回答 + 一句失败提示），
  不让对话失败，不编假结果。
- 覆盖范围：最新新闻和百科事实类查得好；一般网页内容（比如某个
  具体网站的页面）覆盖不如商业搜索引擎。
- Google 新闻 RSS 8 秒、其余每路 5 秒超时，单路失败不影响其他路；
  开关关着时不做任何检索。
- 维基百科请求带浏览器级 User-Agent + `Accept: application/json`
  （2026-12-09 诊断：不带 UA 的请求从 Cloudflare 边缘被维基回 403）。
- Google 新闻 RSS 请求只留 `q/hl/gl` 参数（去掉了 `ceid`），
  2026-12-09 诊断：带 `ceid` 的请求从 Cloudflare 边缘 5 秒无响应。

1. 同样先建空仓库并推送代码。
2. Vercel Dashboard → Add New → Project → Import 该仓库，
Framework Preset 选 `Vite`，Build Command `pnpm build`，
Output Directory `dist`。
3. Project → Settings → Domains → 加 `ai.weiyiai.top`，
Vercel 会给出一条 CNAME 记录（指向 `cname.vercel-dns.com`），
再到 Cloudflare DNS 里手工加这条 CNAME。
4. 等 DNS 生效后访问核对。

备选比首选多一步手工 DNS，且域名解析不在同一家，优先走 Pages。

## 上线后仍需验证的事（不要当成已上线）

- 真实模型调用未在线上验证：本地只验证了代理逻辑
（Node 直测 `functions/api/chat.ts`，见 README）。
上线并配好环境变量后，先在 `https://ai.weiyiai.top/` 上
切换到已配置的模型发一条消息，确认能收到真实回答。
- 浏览器不再直连各家接口，CORS 问题由服务端代理解决。
- 首次部署后如看到旧页面，先清 Cloudflare 缓存再刷新
（主站之前踩过这个坑）。
