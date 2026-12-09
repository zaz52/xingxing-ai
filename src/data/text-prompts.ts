/**
 * 文本提示词库的类型定义。数据本身在 public/text-prompts.json
 * （由 scripts/build-text-prompts-json.mjs 从本文件旧版静态提取生成，
 * 只做纯文本解析、不执行；来源：开源仓库 joeseesun/Qiaomu-QuickPrompt
 * 的三个 seed 文件，姚金刚中文 117 条 CC BY 4.0、乔木精选 50 条、
 * ai-boost 英文工程 240 条 GPL-3.0；用户 2026-12-09 21:31 已点头确认搬运。
 * 插件里 442 条生图提示词不在这里，网站 546 条案例已覆盖。
 * 每条保留来源元数据；UI 上显示来源是用户 2026-12-09 20:43 明确同意的）。
 *
 * 数据不用 JS 模块、改用 JSON + fetch：浏览器会缓存失败的模块请求，
 * 模块加载失败后同页重试发不出新请求；fetch 失败不缓存，重试能恢复。
 * 改数据请改 public/text-prompts.json（或改脚本重生成）。
 */

export type TextPromptGroup = 'yao' | 'qiaomu' | 'ai-boost'

export type TextPrompt = {
  id: string
  group: TextPromptGroup
  title: string
  content: string
  category: string
  tags: string[]
  /** UI 上显示的来源小字，如 “Yao Open Prompts（姚金刚）”。 */
  sourceLabel: string
  sourceName: string
  sourceAuthor: string
  sourceLicense: string
  sourceUrl: string
}
