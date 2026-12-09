import type { TextPrompt } from '../data/text-prompts'

const DATA_URL = '/text-prompts.json'

let cached: Promise<TextPrompt[]> | null = null

function fetchPrompts(cache: RequestCache): Promise<TextPrompt[]> {
  return fetch(DATA_URL, { cache }).then((res) => {
    if (!res.ok) throw new Error(`提示词库请求失败：${res.status}`)
    return res.json() as Promise<TextPrompt[]>
  })
}

/**
 * 提示词库加载器：数据是 public/text-prompts.json（3MB），走 fetch，不进主包。
 * 同一份 promise 全站共用（预热和点开共用一次下载）；加载失败后清掉，
 * 下次调用重新拉取。fetch 失败不像模块失败那样被浏览器缓存，
 * 所以失败后重试真的会重新请求。
 */
export function loadTextPrompts(): Promise<TextPrompt[]> {
  if (!cached) {
    cached = fetchPrompts('default').catch((err: unknown) => {
      cached = null
      throw err
    })
  }
  return cached
}

/** 手动重试：清掉失败缓存并强制重新拉取（绕过 HTTP 缓存）。 */
export function reloadTextPrompts(): Promise<TextPrompt[]> {
  cached = fetchPrompts('reload').catch((err: unknown) => {
    cached = null
    throw err
  })
  return cached
}

/**
 * 空闲预热：主页加载完、浏览器空闲时先把数据下好，用户点进提示词页
 * 就不用现等。省流量模式 / 2G 网络不预热；预热失败静默处理，
 * 等用户点开时加载逻辑自己会重试。
 */
export function prefetchTextPrompts(): void {
  const conn = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string }
    }
  ).connection
  if (conn?.saveData || conn?.effectiveType === '2g') return
  const run = () => {
    void loadTextPrompts().catch(() => {})
  }
  const ric = (
    window as Window & {
      requestIdleCallback?: (
        cb: () => void,
        opts?: { timeout: number },
      ) => number
    }
  ).requestIdleCallback
  if (ric) ric(run, { timeout: 8000 })
  else window.setTimeout(run, 3000)
}
