# 部署方案：ai.weiyiai.top

目标：把 `~/workspace/projects/xingxing-ai/` 上线到 `ai.weiyiai.top`，
手机版与网页版同时可用。**主站不受影响**：主站是 Cloudflare Worker
`weiyiai-portfolio` + GitHub Actions 自动部署 main，本项目是独立仓库、
独立部署项目，不动主站任何东西。

## 推荐方案：Cloudflare Pages（首选）

理由：域名 `weiyiai.top` 的 DNS 已在 Cloudflare，Pages 加自定义域
时 DNS 自动配好，不用手动加解析；构建免费额度够用。

1. **用户在 GitHub 网页上新建一个空仓库**（不要用连接器建个人仓库，
   已知会 403）：建议名 `xingxing-ai`，公开、不初始化
   （不要勾 README / .gitignore / license）。
2. 把本项目代码推到该仓库（main 分支）。
3. Cloudflare Dashboard（GitHub 登录，账号 `zaz52`）→ Workers & Pages
   → Create → Pages → Connect to Git → 选 `xingxing-ai` 仓库。
   - Framework preset：`Vite`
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

## 备选方案：Vercel

1. 同样先建空仓库并推送代码。
2. Vercel Dashboard → Add New → Project → Import 该仓库，
   Framework Preset 选 `Vite`，Build Command `pnpm build`，
   Output Directory `dist`。
3. Project → Settings → Domains → 加 `ai.weiyiai.top`，
   Vercel 会给出一条 CNAME 记录（指向 `cname.vercel-dns.com`），
   再到 Cloudflare DNS 里手工加这条 CNAME。
4. 等 DNS 生效后访问核对。

备选比首选多一步手工 DNS，且域名解析不在同一家，优先走 Pages。

## 需要用户做的事（按顺序）

1. 在 GitHub 网页新建空仓库 `xingxing-ai`（公开、不初始化），
   把仓库地址告诉助理。
2. 确认子域名就用 `ai.weiyiai.top`（如已被占用，助理会改用备用名）。
3. 不需要提供任何密码或 Token 明文：
   - Pages 走 GitHub 授权连接，在 Cloudflare 网页上点几下即可，
     不用 API Token。
   - 之前部署用的 Token 已删，如后续改走 Wrangler 命令行部署，
     再在 Cloudflare 网页上新建 Token（Pages:Edit + Zone:DNS:Edit），
     由用户自己在终端里用，不发给助理。

## 上线后仍需验证的事（不要当成已上线）

- 真实模型调用未在线上验证：本地只验证了演示模式。
  上线后在「连接模型」里填 Gemini 免费 Key 先测一次；
  喜鹊 `127.0.0.1:3425` 是本机地址，别人浏览器连不上——
  要给别人用，需把喜鹊部署到有公网地址的服务器，
  或改用 Gemini / DeepSeek 的公网接口。
- 浏览器直连各家接口可能遇到 CORS 限制（各家策略不同）：
  如某家调用报跨域错误，再加一个 Cloudflare Worker 做转发代理。
- 首次部署后如看到旧页面，先清 Cloudflare 缓存再刷新
  （主站之前踩过这个坑）。
