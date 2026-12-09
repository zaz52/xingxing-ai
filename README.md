# 星星 AI

网页版智能对话助手：ChatGPT / Gemini 式聊天界面，桌面与手机两套布局，
界面使用真正的 Liquid Glass 库（WebGL 折射玻璃）。

## 访客怎么用

打开网站就能直接聊天，不用填 Key、不用登录。
点顶部的模型名会拉出下拉面板，在站长已接入的模型之间切换；
模型背后的连接配置只能由站长在服务端配置，访客看不到 Key、
改不了配置、不能自己接模型。

## 功能

- 新建对话、历史记录（localStorage 持久化）、搜索历史、删除对话
- 点模型名拉出下拉面板切换模型：只列站长在服务端配置的模型
  （访客切换模型时只把模型名传给服务端代理）；面板顶部是当前
  模型行（⚡ + 模型名 + 思考等级），点一下展开/收起模型列表，
  下面是一条思考等级三档滑块（轻度/中度/深度，默认中度，存在
  localStorage，换模型不重置），发消息时以 `reasoning_effort`
  发给上游；有些模型不支持这个参数时服务端自动去掉参数重试一次
- 服务端代理 `functions/api/chat.ts`：请求只调本站 `/api/chat`，
  由 Cloudflare Pages Functions 按模型名转发到对应上游
  OpenAI 兼容 `/v1/chat/completions` 流式接口；
  Key 只存在 Cloudflare 环境变量里，不进浏览器、localStorage、代码和仓库
- 网站模型列表是服务端每次从上游 `/models` 拉取展开的，喜鹊里加模型后
  网站下次打开就自动出现，不用再改环境变量；拉取失败时回落到
  环境变量里写死的那一项；切换器、顶部按钮和底部状态直接显示
  上游模型名（如 `copilot/auto`），不再显示配置里的 label
- 下拉面板每行和顶部当前模型按钮下方有一条额度进度条，显示该模型
  对应 provider 的真实剩余额度（服务端调喜鹊
  `/v1/magpie/quotas?kept=1` 拿的，`kept=1` 只读上次读数）；
  不限量显示“不限量”，拿不到额度数据时不显示假数字；
  发完一条消息后刷新一次额度
- 未配置模型时不提供演示回复，直接提示“管理员尚未接入模型”
- 发文件：输入框旁的 + 号选文件、相机按钮拍照、拖文件进对话区、粘贴剪贴板图片；
  图片（png/jpg/webp/gif）先压缩再发（最长边 ≤1568px、JPEG 0.85，
  原文件 ≤10MB），文本文件（.txt/.md）最多取前 20000 字拼进消息；
  一次最多 3 个附件；文件内容只随请求转发给模型，不存服务端
- 联网搜索：免费免 Key，不用注册、不用配任何东西；输入框旁的地球
  图标开关（默认关闭），开着发消息时服务端并行调 Google 新闻 RSS、
  维基百科摘要、DuckDuckGo 即时答案、Bing 新闻 RSS 作新闻兜底，
  再加 Bing 网页抓取、DuckDuckGo lite 抓取两路免费爬虫搜一般网页
  内容（新闻共取最多 5 条，Google 优先、不足时 Bing 补齐），把标题/链接/
  摘要拼进 system 提示让模型优先用检索结果回答，回答下方显示可
  点击的“来源”链接；检索到候选后还会并行抓其中最多 3 篇的整页正文
  （只抓网页类和新闻类，维基摘要已够用不抓；单篇 5 秒超时、每篇截断
  约 4000 字、合计封顶 12000 字，单篇失败不影响其他路），正文作为
  单独的段喂给模型，回答细节问题时优先用正文里的具体内容；网页类结果进来源前过相关性检查（标题/摘要/
  链接里至少出现一个问题内容关键词，通用新闻问法网页结果不进来源，
  由新闻 RSS 覆盖——Bing 的搜索页随出口变化会返回词典/日历等无关块）；
  六路都查不到时正常回答，回答前加一句
  “联网检索失败，以下回答可能不是最新信息”；开关关着时不做任何检索。
- 消息用 Markdown 渲染（加粗、斜体、列表、标题、链接、行内代码、
  代码块、表格，react-markdown + remark-gfm，不用 innerHTML，链接新窗口
  打开）；消息文字可选中复制，每条助手消息右下角还有一个“复制”按钮，
  点一下复制整条回答纯文本，成功显示“已复制”
- 语音对话（浏览器内置 Web Speech API，全程免费、不用 Key、不用注册）：
  输入框旁的麦克风按钮点一下开始录音，按钮变红色呼吸态，识别中的
  文字实时显示进输入框，识别出最终结果后留 1.5 秒给用户看文字、纠正，
  时间到了自动发送，点一下麦克风可随时停；喇叭开关（默认关闭）开着时
  每条回答生成完读出来，播报前去掉 Markdown 标记、链接和代码块只读
  纯文字，读的时候喇叭按钮变停止按钮，点一下停，发新消息或切对话时
  自动停；语言 zh-CN，优先挑中文嗓音。iPhone 自带 Safari 不支持语音
  输入，点麦克风会提示换 Chrome；语音只是多一路输入输出，聊天记录、
  历史、联网开关、文件上传都不动
  覆盖范围：最新新闻、百科事实和一般网页都能查；爬虫路可能被对方
  反爬挡住（单路失败不影响其他路）。问“今天有什么新闻”这类
  通用新闻问法时 Google 改调新闻头条 RSS，新闻按发布时间倒序取最
  新 5 条，上下文里写明当天日期、只引用当天发布的条目。
- 深色模式、装到桌面说明（PWA manifest 已内置）

## 站长接入模型（只写变量名，不写值）

Cloudflare Dashboard → Pages 项目 xingxing-ai → Settings →
Environment variables（Production），二选一：

**方式一（多模型，推荐）：`AI_MODELS`，JSON 数组**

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

`id` 是前端传给代理的模型标识（访客可见）；切换器、顶部按钮和底部
状态直接显示上游模型名，配置里的 `label` 不再展示（拉取失败回落时
显示配置里的模型名）；`baseUrl`、`apiKey`、`model` 只在服务端使用。
也可以接喜鹊等 OpenAI 兼容网关：`baseUrl` 填网关地址，
但必须是访客浏览器能直接连到的公网地址，本机 `127.0.0.1` 不行。

**方式二（单模型）：`AI_BASE_URL`、`AI_API_KEY`、`AI_MODEL` 三个变量。**

改完环境变量后重新部署一次生效（改变量后点 Deployments → 重新部署，
或推一次代码触发自动部署）。不要把 Key 写进代码、提交记录或聊天里。

## 技术栈

- React 19 + Vite + Tailwind CSS v4
- Liquid Glass（`src/components/liquid-glass/`，原样复制自
  https://github.com/bilalgursen/liquid-glass ，commit `54339a3`，
  `diff -r` 校验与上游一致；按其 skill 要求不得改动该目录文件，
  只通过公开 props / className / `--glass-tint` 定制）
- `@ui-sdk/core` + `@ui-sdk/react` 固定 `0.1.0-beta.13`（与原库要求一致）
- `@hugeicons/react` + `@hugeicons/core-free-icons`（图标）

## 本地开发

```bash
pnpm install
pnpm dev      # 开发服务器（本地没有 Functions，/api/chat 不可用）
pnpm build    # tsc + vite build，产物在 dist/
pnpm preview  # 本地预览 dist/
```

注意：项目目录的 gid 问题——pnpm 会对 `package.json` 做 chown，
若目录带有 setgid 且文件属 `0:65534` 会报 EPERM。已修为 `0:0`；
新建文件时若复发，执行 `chown -R 0:0 . && chmod g-s .`。

## 目录

- `src/App.tsx` — 全部界面：桌面双栏 / 手机顶栏+抽屉两套布局
- `src/lib/chat.ts` — 服务端状态查询、本站 `/api/chat` 流式调用
- `functions/api/chat.ts` — Cloudflare Pages Functions 模型代理
  （GET 返回已配置模型列表；POST 按模型 id 转发上游）
- `src/components/liquid-glass/` — 原库组件（勿改）
- `public/manifest.webmanifest`、`public/icon.svg` — PWA 安装

## 部署

见 [DEPLOY.md](DEPLOY.md)：目标子域名 `ai.weiyiai.top`，
推荐 Cloudflare Pages 新项目（主站不受影响，见 DEPLOY.md 说明）。

## 验证

- `pnpm build` 通过
- Playwright 实测（脚本见 `../.verify/verify.mjs`，截图同目录）：
  桌面 1440×900 与手机 390×844 均无横向溢出；新对话、模型下拉切换、
  输入框、发送、手机抽屉均可用；未配置模型时显示未接入提示；访客界面无配置入口；
  控制台与页面零报错。
- 服务端代理逻辑用 Node 直接测 `functions/api/chat.ts`：
  未配置时 GET 返回未配置、POST 返回 503；配好后按模型 id 转发，
  模型名不对返回 400；上游 SSE 原样透传。
