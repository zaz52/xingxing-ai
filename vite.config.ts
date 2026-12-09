import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'vite'

// 当前构建的版本号：prebuild 生成的 public/version.json；开发模式
// 下文件可能不存在或过期，读不到就回退为 'dev'，自更新检查会跳过。
function readAppVersion(): string {
  try {
    const raw = fs.readFileSync(
      path.resolve(import.meta.dirname, 'public/version.json'),
      'utf8',
    )
    const parsed = JSON.parse(raw) as { version?: unknown }
    return typeof parsed.version === 'string' && parsed.version
      ? parsed.version
      : 'dev'
  } catch {
    return 'dev'
  }
}

// https://vite.dev/config/
export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(readAppVersion()),
  },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
})
