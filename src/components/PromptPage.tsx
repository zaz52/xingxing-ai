import { useEffect, useMemo, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  ArrowUp02Icon,
  Cancel01Icon,
  Copy01Icon,
  Search01Icon,
} from '@hugeicons/core-free-icons'
import { loadTextPrompts, reloadTextPrompts } from '../lib/text-prompts-loader'
import type { TextPrompt, TextPromptGroup } from '../data/text-prompts'

/** 三组提示词的来源名：只放这里，不从数据文件静态 import，
// 否则 3MB 的数据文件会被打进主包，动态 import 就失效了。 */
const TEXT_PROMPT_GROUPS: Array<{ id: TextPromptGroup; name: string }> = [
  { id: 'yao', name: '姚金刚中文' },
  { id: 'qiaomu', name: '乔木精选' },
  { id: 'ai-boost', name: '英文工程' },
]

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white/70 px-3 py-2 text-sm text-neutral-900 outline-none placeholder:text-neutral-400 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:border-white/10 dark:bg-white/10 dark:text-white'
const chipCls = (active: boolean) =>
  `shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs ${
    active
      ? 'bg-violet-600 font-medium text-white'
      : 'bg-black/5 text-neutral-700 hover:bg-black/10 dark:bg-white/10 dark:text-neutral-200 dark:hover:bg-white/15'
  }`

/** 卡片上的正文摘要：压成一行，截 80 字。 */
function snippet(content: string): string {
  const one = content.replace(/\s+/g, ' ').trim()
  return one.length > 80 ? `${one.slice(0, 80)}…` : one
}

export function PromptPage({
  onSendToChat,
}: {
  onSendToChat: (text: string) => void
}) {
  // 提示词库 3MB：不随主包一起加载，点进提示词页时才 fetch JSON，
  // 主包 stays 1.63MB 不变。主页空闲时还会预热（见 App.tsx），
  // 点进来时数据可能已经下好了。第一次失败自动重试一次（部署刚铺开、
  // 文件还没到边缘节点时常见），还不行才显示可点的重试按钮；
  // 手动重试走 reloadTextPrompts，强制绕过 HTTP 缓存重新拉取。
  const [prompts, setPrompts] = useState<TextPrompt[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [retryNonce, setRetryNonce] = useState(0)
  useEffect(() => {
    let alive = true
    let timer: number | undefined
    setLoadFailed(false)
    const first = retryNonce > 0 ? reloadTextPrompts() : loadTextPrompts()
    first
      .then((list) => {
        if (alive) setPrompts(list)
      })
      .catch(() => {
        timer = window.setTimeout(() => {
          loadTextPrompts()
            .then((list) => {
              if (alive) setPrompts(list)
            })
            .catch(() => {
              if (alive) setLoadFailed(true)
            })
        }, 1500)
      })
    return () => {
      alive = false
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [retryNonce])

  const [query, setQuery] = useState('')
  const [group, setGroup] = useState<'all' | TextPromptGroup>('all')
  const [cat, setCat] = useState<string>('all')

  // 分类 chips：只列当前来源筛选下实际有的分类，按条数从多到少。
  const categories = useMemo(() => {
    if (!prompts) return []
    const counts = new Map<string, number>()
    for (const p of prompts) {
      if (group !== 'all' && p.group !== group) continue
      counts.set(p.category, (counts.get(p.category) ?? 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }))
  }, [prompts, group])

  const list = useMemo(() => {
    if (!prompts) return []
    const q = query.trim().toLowerCase()
    return prompts.filter((p) => {
      if (group !== 'all' && p.group !== group) return false
      if (cat !== 'all' && p.category !== cat) return false
      if (!q) return true
      return (
        p.title.toLowerCase().includes(q) ||
        p.content.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      )
    })
  }, [prompts, query, group, cat])

  // ---------- 详情弹窗（复用做图详情弹窗的样式） ----------
  const [detail, setDetail] = useState<TextPrompt | null>(null)
  const [detailCopied, setDetailCopied] = useState(false)
  const detailCopiedTimer = useRef<number | null>(null)

  function openDetail(p: TextPrompt) {
    setDetailCopied(false)
    setDetail(p)
  }
  function closeDetail() {
    setDetail(null)
  }

  useEffect(() => {
    if (!detail) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDetail()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [detail])

  useEffect(() => {
    return () => {
      if (detailCopiedTimer.current) window.clearTimeout(detailCopiedTimer.current)
    }
  }, [])

  /** 「发送到聊天」：把完整提示词填进聊天输入框、切回聊天页。 */
  function sendDetailToChat() {
    if (!detail) return
    const text = detail.content
    setDetail(null)
    onSendToChat(text)
  }

  /** 「复制提示词」：剪贴板 API 不可用时用隐藏 textarea 兜底。 */
  async function copyDetail() {
    if (!detail) return
    try {
      await navigator.clipboard.writeText(detail.content)
    } catch {
      try {
        const ta = document.createElement('textarea')
        ta.value = detail.content
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      } catch {
        return
      }
    }
    setDetailCopied(true)
    if (detailCopiedTimer.current) window.clearTimeout(detailCopiedTimer.current)
    detailCopiedTimer.current = window.setTimeout(() => setDetailCopied(false), 1500)
  }

  return (
    <div
      className={`nice-scroll min-h-0 flex-1 px-3 py-4 sm:px-6 ${
        detail ? 'overflow-hidden' : 'overflow-y-auto'
      }`}
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 pb-10">
        <div className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
            提示词
            {prompts && (
              <span className="font-normal text-neutral-500 dark:text-neutral-400">
                （{list.length} 条）
              </span>
            )}
          </h2>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400">
              <HugeiconsIcon icon={Search01Icon} />
            </span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜提示词，比如：标题、写作、GEO、编程"
              aria-label="搜索提示词"
              data-testid="prompt-search"
              className={`${inputCls} pl-9`}
            />
          </div>
          {/* 来源筛选：三组提示词的来源不同，英文工程那组是英文正文 */}
          <div className="flex gap-2 overflow-x-auto pb-1" data-testid="prompt-group-chips">
            <button type="button" className={chipCls(group === 'all')} onClick={() => { setGroup('all'); setCat('all') }}>
              全部
            </button>
            {TEXT_PROMPT_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                className={chipCls(group === g.id)}
                onClick={() => { setGroup(g.id); setCat('all') }}
              >
                {g.name}
              </button>
            ))}
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1" data-testid="prompt-category-chips">
            <button type="button" className={chipCls(cat === 'all')} onClick={() => setCat('all')}>
              全部分类
            </button>
            {categories.map((c) => (
              <button
                key={c.name}
                type="button"
                className={chipCls(cat === c.name)}
                onClick={() => setCat(c.name)}
              >
                {c.name} {c.count}
              </button>
            ))}
          </div>
        </div>

        {loadFailed ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-red-600 dark:text-red-400">
              提示词库加载失败，可能是网络不太好。
            </p>
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              data-testid="prompt-retry"
              className="cursor-pointer rounded-full bg-violet-600 px-4 py-2 text-sm font-medium text-white"
            >
              点这里重试
            </button>
          </div>
        ) : !prompts ? (
          <p className="text-sm text-neutral-500 dark:text-neutral-400">正在加载提示词库…</p>
        ) : list.length === 0 ? (
          <p className="text-sm text-neutral-500 dark:text-neutral-400">没有匹配的提示词，换个关键词试试。</p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2" data-testid="text-prompt-list">
            {list.map((p) => (
              <li
                key={p.id}
                // 407 条卡片一次全渲染，首屏要算 800 多个节点（桌面手机各挂载一份）；
                // 屏外的先不渲染，滚到再算，点开更快。DOM 还在，搜索计数不受影响。
                style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 120px' }}
              >
                <button
                  type="button"
                  onClick={() => openDetail(p)}
                  className="flex w-full cursor-pointer flex-col gap-1 overflow-hidden rounded-2xl bg-white/55 px-4 py-3 text-left hover:bg-white/80 dark:bg-black/30 dark:hover:bg-black/40"
                >
                  <span className="block text-sm font-medium text-neutral-900 dark:text-white">
                    {p.title}
                  </span>
                  <span className="block text-xs leading-5 text-neutral-500 dark:text-neutral-400">
                    {snippet(p.content)}
                  </span>
                  <span className="mt-1 block text-[11px] text-neutral-400 dark:text-neutral-500">
                    {p.category} · 来源：{p.sourceLabel}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-neutral-400 dark:text-neutral-500">
          点一条提示词，看完整内容，复制或直接发给星星 AI 用。
        </p>
      </div>

      {/* 提示词详情弹窗：全文 + 来源 + 复制 / 发送到聊天 */}
      {detail && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={detail.title}
          data-testid="prompt-detail-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
        >
          <div className="absolute inset-0 bg-black/50" onClick={closeDetail} aria-hidden="true" />
          <div className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl dark:bg-neutral-900">
            <div className="flex shrink-0 items-center gap-2 px-4 pt-4">
              <h3 className="min-w-0 flex-1 truncate text-base font-semibold text-neutral-900 dark:text-white">
                {detail.title}
              </h3>
              <button
                type="button"
                onClick={closeDetail}
                aria-label="关闭"
                data-testid="prompt-detail-close"
                className="shrink-0 cursor-pointer rounded-full p-2 text-neutral-500 hover:bg-black/10 dark:text-neutral-300 dark:hover:bg-white/10"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={20} />
              </button>
            </div>
            <div className="nice-scroll min-h-0 flex-1 overflow-y-auto px-4 py-3">
              <p
                data-testid="prompt-detail-content"
                className="whitespace-pre-wrap break-words text-sm leading-6 text-neutral-800 select-text dark:text-neutral-100"
              >
                {detail.content}
              </p>
            </div>
            {/* 来源行放在固定底部、不跟着正文滚动 */}
            <div className="shrink-0 border-t border-black/10 px-4 py-3 dark:border-white/10">
              <p data-testid="prompt-detail-source" className="pb-2 text-xs text-neutral-400 dark:text-neutral-500">
                来源：{detail.sourceLabel}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={sendDetailToChat}
                  data-testid="prompt-detail-send"
                  className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-violet-600 px-4 py-2.5 text-sm font-medium text-white"
                >
                  <HugeiconsIcon icon={ArrowUp02Icon} size={16} />
                  发送到聊天
                </button>
                <button
                  type="button"
                  onClick={copyDetail}
                  data-testid="prompt-detail-copy"
                  className="flex cursor-pointer items-center gap-1.5 rounded-full bg-black/5 px-4 py-2.5 text-sm font-medium text-neutral-700 hover:bg-black/10 dark:bg-white/10 dark:text-neutral-200"
                >
                  <HugeiconsIcon icon={Copy01Icon} size={16} />
                  {detailCopied ? '已复制' : '复制提示词'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
