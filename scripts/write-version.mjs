// 构建前生成 public/version.json：当前提交 hash（没有 git 时用时间戳），
// 供应用启动后定时对比、自动同步新版。prebuild 钩子会在
// `pnpm build` / `npm run build` 时自动跑，Cloudflare Pages 构建
// 同样会跑它；vite build 会把 public/ 原样拷进 dist。
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

let version = ''
try {
  version = execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim()
} catch {
  version = ''
}
if (!version) version = `ts-${Date.now()}`

const info = { version, builtAt: new Date().toISOString() }
mkdirSync(resolve(root, 'public'), { recursive: true })
writeFileSync(
  resolve(root, 'public', 'version.json'),
  `${JSON.stringify(info, null, 2)}\n`,
  'utf8',
)
console.log(`version.json: ${info.version} (${info.builtAt})`)
