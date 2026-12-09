/**
 * 把卡片 DOM 节点导出成 PNG 并下载。
 * 卡片用全内联样式渲染，所以 outerHTML 是自包含的：
 * 塞进 SVG foreignObject → 画到 canvas → 导出 PNG。
 * 不依赖任何外部图片和样式表，浏览器内就能完成。
 */

/**
 * outerHTML 是 HTML 序列化，空元素写成 <br> 这种形式；
 * 塞进 SVG（XML）前必须补成自闭合，否则 XML 解析失败、图片加载不到。
 * 触发条件：卡片文字里有换行（渲染成 <br />，序列化后是 <br>）。
 */
function xmlSafeHtml(html: string): string {
  return html.replace(
    /<(br|hr|img|input|meta|link|col|base|area|embed|source|track|wbr)(\s[^>]*)?>/gi,
    (m) => (m.endsWith('/>') ? m : `${m.slice(0, -1)}/>`)
  )
}

export async function downloadCardPng(node: HTMLElement, width: number, height: number, filename: string): Promise<void> {
  const html = xmlSafeHtml(node.outerHTML)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml">${html}</div></foreignObject></svg>`
  // 注意：含 foreignObject 的 SVG 必须走 data: URL 喂给 Image；
  // 走 blob: URL 时 Chrome 会把画布判成跨域污染，toBlob 拿不到图。
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  const img = new Image()
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('图片渲染失败'))
    img.src = url
  })
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 不可用')
  ctx.drawImage(img, 0, 0, width, height)
  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!png) throw new Error('导出失败')
  const pngUrl = URL.createObjectURL(png)
  const a = document.createElement('a')
  a.href = pngUrl
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(pngUrl), 1000)
}

/** 把 data URL（SVG 图片）存成文件下载。 */
export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement('a')
  a.href = dataUrl
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
}
