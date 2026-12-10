/**
 * 画图页生图任务与历史的共享定义。
 *
 * 生图任务状态放在 App 级（见 App.tsx）：切到聊天 / 做卡片 / 提示词
 * 会卸载 ImagePage，任务放组件里就跟着丢了；放 App 级请求继续跑，
 * 出图后自动记进历史，回到画图页能看到进度或结果。
 * 尺寸与清晰度的映射也放这里，App（发请求）和 ImagePage（选单）共用。
 */

/** 提示词为空但有参考图时发给服务端的默认提示词（按参考图改图）。 */
export const DEFAULT_REFERENCE_PROMPT = '根据参考图重新生成这张图'
export const ASPECTS = ['1:1', '9:16', '16:9'] as const
export type Aspect = (typeof ASPECTS)[number]
/** 清晰度选单：3 档。 */
export const QUALITIES = ['标准', '2K', '4K'] as const
export type Quality = (typeof QUALITIES)[number]

/** 比例＋清晰度 → 提供方 size 写法（与服务端 IMAGE_SIZES 一致）。
 *  注意：提供方没有比 2160*3840 更高的竖版尺寸，2160*3840 本身就是
 *  4K 竖版，所以 9:16＋4K 与 9:16＋2K 共用 2160*3840。 */
export function resolveImageSize(aspect: Aspect, quality: Quality): string {
  const map: Record<Aspect, Record<Quality, string>> = {
    '1:1': { '标准': '1*1', '2K': '2048*2048', '4K': '4096*4096' },
    '9:16': { '标准': '9*16', '2K': '2160*3840', '4K': '2160*3840' },
    '16:9': { '标准': '16*9', '2K': '1920*1080', '4K': '3840*2160' },
  }
  return map[aspect][quality]
}

/** 生图模型 id 去掉提供方前缀再显示，如 ai01-teleapi/agnes-image-2.5-flash → agnes-image-2.5-flash。 */
export function shortImageModel(id: string): string {
  const slash = id.indexOf('/')
  return slash >= 0 ? id.slice(slash + 1) : id
}

/** 一次生图任务的状态。取消后回到 idle（不记历史、不留报错），
 *  “已取消”的提示是画图页自己的瞬时状态，不存在这里。 */
export type ImageGenPhase = 'idle' | 'generating' | 'done' | 'error'

export type ImageGenTask = {
  phase: ImageGenPhase
  /** 发起这次生成的提示词（再画一张、历史打开都用它）。 */
  prompt: string
  aspect: Aspect
  quality: Quality
  /** 发给 /api/image 的 size（提供方 11 种写法之一）。 */
  size: string
  /** 这次生成用的参考图（压缩后的 base64 data URL）；没有参考图时为 null。
   *  存在任务里：切视图后台跑时不丢，回来能看到、再画一张沿用同一张。 */
  referenceImage: string | null
  imageUrl: string | null
  /** 出图的模型（短名）；生成中显示“用 X 出图中…” */
  model: string
  error: string
  startedAt: number
}

export const idleImageGenTask: ImageGenTask = {
  phase: 'idle',
  prompt: '',
  aspect: '1:1',
  quality: '标准',
  size: '1*1',
  referenceImage: null,
  imageUrl: null,
  model: '',
  error: '',
  startedAt: 0,
}

/** 生成的图和卡片进同一份历史（localStorage，最多 20 条）。 */
export type HistoryItem =
  | { id: string; kind: 'generated'; prompt: string; dataUrl: string; createdAt: number }
  | {
      id: string
      kind: 'card'
      templateId: string
      templateName: string
      values: import('../data/card-templates').CardValues
      themeId: string
      size: import('../data/card-templates').CardSizeId | 'pair'
      createdAt: number
    }

export const IMAGE_HISTORY_KEY = 'xingxing-ai:image-history:v1'
/** 做图页画图 / 做卡片 mode：刷新后回到刷新前那个 mode。 */
export const IMAGE_MODE_KEY = 'xingxing-ai:image-mode:v1'
export const MAX_IMAGE_HISTORY = 20

export function loadImageHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(IMAGE_HISTORY_KEY)
    if (!raw) return []
    const arr = JSON.parse(raw) as HistoryItem[]
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}
