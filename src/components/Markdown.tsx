import type { Components } from 'react-markdown'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

/**
 * 渲染消息里的 Markdown（加粗、斜体、列表、标题、链接、行内代码、代码块、表格）。
 * react-markdown 把内容解析成 AST 再生成 React 元素，不用 innerHTML，
 * 模型返回的 HTML 标签不会被当成 HTML 执行，防 XSS。
 * 链接新窗口打开，加 rel="noopener noreferrer"。
 * 外层带 select-text：消息文字必须能选中复制。
 */
const components: Components = {
  p: ({ children }) => (
    <p className="whitespace-pre-wrap break-words">{children}</p>
  ),
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  em: ({ children }) => <em>{children}</em>,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="underline underline-offset-2"
    >
      {children}
    </a>
  ),
  ul: ({ children }) => (
    <ul className="my-1 list-disc space-y-0.5 pl-5">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="my-1 list-decimal space-y-0.5 pl-5">{children}</ol>
  ),
  li: ({ children }) => <li className="break-words">{children}</li>,
  h1: ({ children }) => (
    <h1 className="mt-2 text-lg font-semibold">{children}</h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-2 text-base font-semibold">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-1 text-[15px] font-semibold">{children}</h3>
  ),
  h4: ({ children }) => (
    <h4 className="mt-1 text-[15px] font-semibold">{children}</h4>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-1 border-l-2 border-current/30 pl-3 opacity-80">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-2 border-black/10 dark:border-white/15" />,
  pre: ({ children }) => (
    <pre className="my-2 overflow-x-auto rounded-xl bg-black/5 p-3 text-[13px] leading-6 dark:bg-white/10">
      {children}
    </pre>
  ),
  code: ({ className, children }) => {
    const text = String(children)
    const block = (className ?? '').includes('language-') || text.includes('\n')
    if (block) {
      return (
        <code className="bg-transparent p-0 font-mono text-[13px] leading-6">
          {children}
        </code>
      )
    }
    return (
      <code className="rounded bg-black/10 px-1 py-0.5 font-mono text-[13px] dark:bg-white/15">
        {children}
      </code>
    )
  },
  table: ({ children }) => (
    <div className="my-2 overflow-x-auto">
      <table className="w-full border-collapse text-[14px]">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border border-black/10 px-2 py-1 text-left font-semibold dark:border-white/15">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="border border-black/10 px-2 py-1 break-words dark:border-white/15">
      {children}
    </td>
  ),
}

/**
 * 渲染消息里的 Markdown（加粗、斜体、列表、标题、链接、行内代码、代码块、表格）。
 * react-markdown 把内容解析成 AST 再生成 React 元素，不用 innerHTML，
 * 模型返回的 HTML 标签不会被当成 HTML 执行，防 XSS。
 * 链接新窗口打开，加 rel="noopener noreferrer"。
 * 外层带 select-text：消息文字必须能选中复制。
 * compact：主聊天消息区的紧凑排版（Muse 风格：15px、行高 1.7、块间 12px）；
 * 不传时保持原来的 leading-7 排版（学习助手等页沿用）。
 */
export function Markdown({
  content,
  compact = false,
}: {
  content: string
  compact?: boolean
}) {
  return (
    <div
      className={
        compact
          ? 'select-text break-words space-y-3 text-[15px] leading-[1.7]'
          : 'select-text break-words text-[15px] leading-7'
      }
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {content}
      </ReactMarkdown>
    </div>
  )
}
