/**
 * 从模型回复里解析出图片 data URL。
 * 容错三种情况：
 * ① Markdown 图片 `![...](data:image/svg+xml,...)`
 * ② ```svg 代码块
 * ③ 正文里裸露的 `<svg ...>...</svg>`
 * 三种都解析不到时返回 null，由调用方如实显示原文。
 */

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`
}

/** 从 Markdown 图片语法里按括号配对取出 data URL（SVG 里可能含括号）。 */
function extractMarkdownDataUrl(text: string): string | null {
  const start = text.search(/!\[[^\]]*\]\(data:image\/svg\+xml/i)
  if (start < 0) return null
  const open = text.indexOf('(', start)
  if (open < 0) return null
  let depth = 0
  for (let i = open; i < text.length; i++) {
    const ch = text[i]
    if (ch === '(') depth++
    else if (ch === ')') {
      depth--
      if (depth === 0) {
        const url = text.slice(open + 1, i).trim()
        return url.startsWith('data:image/svg+xml') ? url : null
      }
    }
  }
  return null
}

export function extractImageDataUrl(text: string): string | null {
  if (!text) return null
  const md = extractMarkdownDataUrl(text)
  if (md) return md
  const fenced = text.match(/```svg\s*([\s\S]*?)```/i)
  if (fenced && fenced[1].trim().startsWith('<svg')) return svgToDataUrl(fenced[1])
  const bare = text.match(/<svg[\s\S]*?<\/svg>/i)
  if (bare) return svgToDataUrl(bare[0])
  return null
}
