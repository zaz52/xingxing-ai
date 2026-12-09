/**
 * 附件处理（纯浏览器端）：文件分类、图片压缩、文本读取。
 * 不含任何 Key、不调任何接口；压缩后的图片以 data URL 形式交给调用方。
 */

export type AttachmentKind = 'image' | 'text'

export type Attachment = {
  id: string
  kind: AttachmentKind
  name: string
  /** 原文件字节数。 */
  size: number
  /** 图片：最长边 ≤1568px 的 JPEG data URL，发给模型用。 */
  dataUrl?: string
  /** 图片：最长边 ≤480px 的 JPEG 缩略图 data URL，存在对话记录里展示用。 */
  thumbUrl?: string
  /** 文本文件：前 MAX_TEXT_CHARS 个字。 */
  text?: string
}

export const MAX_ATTACHMENTS = 3
/** 单个原文件上限 10MB。 */
export const MAX_FILE_BYTES = 10 * 1024 * 1024
/** 压缩后单张图片上限 6MB（按 data URL 实际字节算）。 */
export const MAX_COMPRESSED_BYTES = 6 * 1024 * 1024
/** 文本文件最多取前 20000 字。 */
export const MAX_TEXT_CHARS = 20000
/** 图片最长边上限。 */
export const MAX_IMAGE_SIDE = 1568
export const IMAGE_JPEG_QUALITY = 0.85
/** 缩略图最长边上限。 */
export const THUMB_SIDE = 480
export const THUMB_JPEG_QUALITY = 0.72

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif'])
const TEXT_EXTS = new Set(['txt', 'md'])

function extOf(name: string): string {
  const parts = name.toLowerCase().split('.')
  return parts.length > 1 ? (parts.pop() ?? '') : ''
}

/** 按 MIME + 后缀判定文件类型；图片与 .txt/.md 以外返回 null。 */
export function classifyFile(file: File): AttachmentKind | null {
  const ext = extOf(file.name)
  if (
    file.type === 'image/png' ||
    file.type === 'image/jpeg' ||
    file.type === 'image/webp' ||
    file.type === 'image/gif' ||
    IMAGE_EXTS.has(ext)
  ) {
    return 'image'
  }
  if (
    file.type === 'text/plain' ||
    file.type === 'text/markdown' ||
    TEXT_EXTS.has(ext)
  ) {
    return 'text'
  }
  return null
}

/** data URL 的实际字节数（去掉 data:…;base64, 头，按 base64 换算）。 */
export function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',')
  const b64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding)
}

function loadBitmap(file: File): Promise<ImageBitmap> {
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(file, { imageOrientation: 'from-image' })
  }
  // 兜底：老浏览器用 Image + object URL。
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      createImageBitmap(img).then(resolve, reject)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片读取失败'))
    }
    img.src = url
  })
}

function drawScaled(
  bitmap: ImageBitmap,
  maxSide: number,
  quality: number,
): Promise<string> {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('图片压缩失败')
  // JPEG 没有透明通道，先铺白底，避免透明 PNG 压出来变黑。
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(bitmap, 0, 0, w, h)
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('图片压缩失败'))
          return
        }
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('图片压缩失败'))
        reader.readAsDataURL(blob)
      },
      'image/jpeg',
      quality,
    )
  })
}

/**
 * 压缩一张图片：主图最长边 ≤1568px、JPEG 0.85；再出一张 ≤480px 的缩略图。
 * 原文件超过 10MB、或压缩后仍超过 6MB 时抛错（调用方只报原因）。
 */
export async function compressImage(file: File): Promise<{
  dataUrl: string
  thumbUrl: string
}> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('文件太大，单个文件不超过 10MB')
  }
  let bitmap: ImageBitmap
  try {
    bitmap = await loadBitmap(file)
  } catch {
    throw new Error('图片读取失败，请换一张图片再试')
  }
  try {
    const dataUrl = await drawScaled(bitmap, MAX_IMAGE_SIDE, IMAGE_JPEG_QUALITY)
    if (dataUrlBytes(dataUrl) > MAX_COMPRESSED_BYTES) {
      throw new Error('图片压缩后仍然超过 6MB，请换一张小一点的图片')
    }
    const thumbUrl = await drawScaled(bitmap, THUMB_SIDE, THUMB_JPEG_QUALITY)
    return { dataUrl, thumbUrl }
  } finally {
    bitmap.close()
  }
}

export function newAttachmentId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/**
 * 把一批文件转成附件。逐个处理：不支持的类型、超大文件只报原因、
 * 跳过该文件不影响其他文件；一次最多 MAX_ATTACHMENTS 个（含已有的）。
 */
export async function filesToAttachments(
  files: File[],
  existingCount: number,
): Promise<{ added: Attachment[]; errors: string[] }> {
  const added: Attachment[] = []
  const errors: string[] = []
  for (const file of files) {
    if (existingCount + added.length >= MAX_ATTACHMENTS) {
      errors.push(`一次最多发 ${MAX_ATTACHMENTS} 个附件`)
      break
    }
    const kind = classifyFile(file)
    if (kind === null) {
      errors.push(`暂不支持这种文件：${file.name}`)
      continue
    }
    try {
      if (kind === 'image') {
        const { dataUrl, thumbUrl } = await compressImage(file)
        added.push({
          id: newAttachmentId(),
          kind: 'image',
          name: file.name,
          size: file.size,
          dataUrl,
          thumbUrl,
        })
      } else {
        if (file.size > MAX_FILE_BYTES) {
          throw new Error('文件太大，单个文件不超过 10MB')
        }
        const raw = await file.text()
        added.push({
          id: newAttachmentId(),
          kind: 'text',
          name: file.name,
          size: file.size,
          text: raw.slice(0, MAX_TEXT_CHARS),
        })
      }
    } catch (e) {
      errors.push((e as Error).message || '文件处理失败')
    }
  }
  return { added, errors }
}
