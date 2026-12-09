// 版本自更新：构建时注入的当前版本号 + 拉服务器 version.json 对比。
// version.json 由 scripts/write-version.mjs 在 prebuild 时生成，
// vite.config.ts 把它的 version 读出来 define 进包里；应用拿自己
// 的版本号和服务器上的比，不同就是有新版。检查失败（离线、404、
// 格式不对）返回 null，调用方一律静默，不报错不打扰。
const VERSION_URL = '/version.json'

export interface AppVersionInfo {
  version: string
  builtAt: string
}

// 构建时注入；开发模式或注入缺失时回退为 'dev'。typeof 守卫保证
// 即使 define 没生效（别的打包器）也不会抛错。
declare const __APP_VERSION__: string | undefined
export const APP_VERSION: string =
  typeof __APP_VERSION__ === 'string' && __APP_VERSION__
    ? __APP_VERSION__
    : 'dev'

/** 拉服务器上的 version.json（不走缓存）；失败/格式不对返回 null。 */
export async function fetchServerVersion(): Promise<string | null> {
  try {
    const res = await fetch(VERSION_URL, { cache: 'no-store' })
    if (!res.ok) return null
    const data = (await res.json()) as Partial<AppVersionInfo>
    return typeof data.version === 'string' && data.version
      ? data.version
      : null
  } catch {
    return null
  }
}
