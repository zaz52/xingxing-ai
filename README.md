# 星星 AI

网页版智能对话助手：ChatGPT / Gemini 式聊天界面，桌面与手机两套布局，
界面使用真正的 Liquid Glass 库（WebGL 折射玻璃）。

## 功能

- 新建对话、历史记录（localStorage 持久化）、搜索历史、删除对话
- 顶部切换模型：演示 / 喜鹊 / Gemini / GPT / DeepSeek
- 连接模型设置：填接口地址 + Key + 模型名，走标准 OpenAI 兼容
  `/v1/chat/completions` 流式调用；未配置时走演示模式
- 深色模式、装到桌面说明（PWA manifest 已内置）
- Key 只保存在当前浏览器本地，不上传、不进代码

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
pnpm dev      # 开发服务器
pnpm build    # tsc + vite build，产物在 dist/
pnpm preview  # 本地预览 dist/
```

注意：项目目录的 gid 问题——pnpm 会对 `package.json` 做 chown，
若目录带有 setgid 且文件属 `0:65534` 会报 EPERM。已修为 `0:0`；
新建文件时若复发，执行 `chown -R 0:0 . && chmod g-s .`。

## 目录

- `src/App.tsx` — 全部界面：桌面双栏 / 手机顶栏+抽屉两套布局
- `src/lib/chat.ts` — 提供方预置、演示回复、流式调用
- `src/components/liquid-glass/` — 原库组件（勿改）
- `public/manifest.webmanifest`、`public/icon.svg` — PWA 安装

## 部署

见 [DEPLOY.md](DEPLOY.md)：目标子域名 `ai.weiyiai.top`，
推荐 Cloudflare Pages 新项目（主站不受影响，见 DEPLOY.md 说明）。

## 验证

- `pnpm build` 通过
- Playwright 实测（脚本见 `../.verify/verify.mjs`，截图同目录）：
  桌面 1440×900 与手机 390×844 均无横向溢出；新对话、换模型、
  输入框、发送、演示回复、连接模型弹窗、手机抽屉均可用；
  控制台与页面零报错。
