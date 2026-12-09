/**
 * 做图页：侧边栏「做图」入口打开的页面。
 * 两类能力：
 * ① 画图：输描述（或点模板填提示词），调本站 /api/image 经喜鹊
 *    网关走 agnes-image-2.5-flash 出真图，可选 11 种尺寸，
 *    可下载、可再画一张。
 * ② 做卡片：输文字、选卡片模板，在浏览器里把卡片渲染出来，
 *    导出 PNG。卡片模板按用途分：小红书图文 / 公众号封面 / 文字卡片。
 * 生成的图和卡片都进同一份历史（localStorage，最多 20 条）。
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  AiImage01Icon,
  Cancel01Icon,
  Copy01Icon,
  Delete02Icon,
  Download02Icon,
  Search01Icon,
  SparklesIcon,
} from '@hugeicons/core-free-icons'
import {
  IMAGE_TEMPLATE_CATEGORIES,
  IMAGE_TEMPLATES,
} from '../data/image-templates'
import {
  IMAGE_CASE_CATEGORIES,
  IMAGE_CASES,
} from '../data/image-cases'
import {
  CARD_GROUPS,
  CARD_SIZES,
  CARD_TEMPLATES,
  EDITORIAL_THEMES,
  RAIN_THEMES,
  SWISS_THEMES,
  cardTemplatesByGroup,
  defaultCardValues,
  getCardTemplate,
  themesFor,
  type CardGroupId,
  type CardSize,
  type CardSizeId,
  type CardTemplate,
  type CardTheme,
  type CardValues,
} from '../data/card-templates'
import { downloadCardPng, downloadDataUrl } from '../lib/card-export'
import { generateServerImage, uid } from '../lib/chat'
import { CardRender } from './CardRender'

type HistoryItem =
  | { id: string; kind: 'generated'; prompt: string; dataUrl: string; createdAt: number }
  | {
      id: string
      kind: 'card'
      templateId: string
      templateName: string
      values: CardValues
      themeId: string
      size: CardSizeId | 'pair'
      createdAt: number
    }

const HISTORY_KEY = 'xingxing-ai:image-history:v1'
const MAX_HISTORY = 20

function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    const arr = JSON.parse(raw) as HistoryItem[]
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

/** 提供方 11 种尺寸写法（与服务端 IMAGE_SIZES 一致），默认 1*1。 */
const IMAGE_SIZES = [
  '1*1',
  '9*16',
  '16*9',
  '2K',
  '2048*2048',
  '2048*1080',
  '1920*1080',
  '4K',
  '4096*4096',
  '3840*2160',
  '2160*3840',
]

/** 生图模型 id 去掉提供方前缀再显示，如 ai01-teleapi/agnes-image-2.5-flash → agnes-image-2.5-flash。 */
function shortImageModel(id: string): string {
  const slash = id.indexOf('/')
  return slash >= 0 ? id.slice(slash + 1) : id
}

function findTheme(id: string): CardTheme {
  return (
    [...EDITORIAL_THEMES, ...SWISS_THEMES, ...RAIN_THEMES].find((t) => t.id === id) ??
    EDITORIAL_THEMES[0]
  )
}

function fmtTime(ts: number): string {
  return new Date(ts).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const STYLE_CHIPS: Array<{ label: string; suffix: string }> = [
  { label: '扁平插画', suffix: '，扁平插画风格，简洁色块，干净留白' },
  { label: '海报', suffix: '，海报风格，大字标题，版式感强' },
  { label: 'Logo', suffix: '，Logo 设计，简洁图形，单色背景' },
  { label: '信息图', suffix: '，信息图风格，结构清晰，图标加短文字' },
  { label: '产品图', suffix: '，产品图风格，主体居中，干净背景' },
  { label: '水彩', suffix: '，水彩风格，柔和笔触，淡雅配色' },
  { label: '摄影写实', suffix: '，写实风格，自然光线，真实质感' },
  { label: '像素风', suffix: '，像素风，16-bit 像素块，复古游戏感' },
]

export function ImagePage({
  resetNonce,
}: {
  // 侧边栏“做图”每点一次加一：不管当前在画图还是做卡片，
  // 都回到画图页（view 已是 image 时组件不重挂载，mode 不会自己复位）。
  resetNonce: number
}) {
  const [mode, setMode] = useState<'draw' | 'card'>('draw')
  useEffect(() => {
    setMode('draw')
  }, [resetNonce])
  const [history, setHistory] = useState<HistoryItem[]>(loadHistory)

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history))
    } catch {
      // 存满了就丢最旧的一半再试一次
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 10)))
      } catch {
        /* 忽略 */
      }
    }
  }, [history])

  function pushHistory(item: HistoryItem) {
    setHistory((prev) => [item, ...prev].slice(0, MAX_HISTORY))
  }

  function removeHistory(id: string) {
    setHistory((prev) => prev.filter((x) => x.id !== id))
  }

  // ---------- 画图 ----------
  const [prompt, setPrompt] = useState('')
  const [drawCat, setDrawCat] = useState<string>('all')
  const [drawQuery, setDrawQuery] = useState('')
  const [size, setSize] = useState<string>('1*1')
  const [generating, setGenerating] = useState(false)
  const [resultUrl, setResultUrl] = useState<string | null>(null)
  const [genError, setGenError] = useState('')
  const [genModel, setGenModel] = useState('')
  const abortRef = useRef<AbortController | null>(null)

  const drawTemplates = useMemo(() => {
    const q = drawQuery.trim()
    return IMAGE_TEMPLATES.filter((t) => {
      if (drawCat !== 'all' && t.categoryId !== drawCat) return false
      if (q && !(t.name.includes(q) || t.description.includes(q))) return false
      return true
    })
  }, [drawCat, drawQuery])

  // ---------- 案例 ----------
  const [caseCat, setCaseCat] = useState<string>('all')
  const [caseQuery, setCaseQuery] = useState('')

  // ---------- 详情弹窗 ----------
  // 点模板 / 案例卡片只填输入框的话，人在图库深处什么变化都看不见，
  // 所以点开一个居中弹窗：上面大图、下面完整提示词，底部两个操作按钮。
  type DetailItem = {
    kind: 'template' | 'case'
    title: string
    image: string
    prompt: string
  }
  const [detail, setDetail] = useState<DetailItem | null>(null)
  const [detailImgFailed, setDetailImgFailed] = useState(false)
  const [detailCopied, setDetailCopied] = useState(false)
  const detailCopiedTimer = useRef<number | null>(null)
  const promptInputRef = useRef<HTMLTextAreaElement | null>(null)

  function openDetail(item: DetailItem) {
    setDetailImgFailed(false)
    setDetailCopied(false)
    setDetail(item)
  }

  function closeDetail() {
    setDetail(null)
  }

  // 弹窗开着时：Esc 关弹窗。页面背后的滚动容器同时锁住（见外层容器 className）。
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

  /** 「用这个提示词」：填进顶部输入框、关弹窗、回到输入框位置。 */
  function useDetailPrompt() {
    if (!detail) return
    setPrompt(detail.prompt)
    setDetail(null)
    requestAnimationFrame(() => {
      // 从图库深处跳回顶部距离很长，平滑滚动要 1 秒多还测不准，
      // 直接瞬时跳到输入框位置。
      promptInputRef.current?.scrollIntoView({ behavior: 'auto', block: 'center' })
      promptInputRef.current?.focus({ preventScroll: true })
    })
  }

  /** 「复制提示词」：剪贴板 API 不可用时用隐藏 textarea 兜底。 */
  async function copyDetailPrompt() {
    if (!detail) return
    try {
      await navigator.clipboard.writeText(detail.prompt)
    } catch {
      try {
        const ta = document.createElement('textarea')
        ta.value = detail.prompt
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

  const caseList = useMemo(() => {
    const q = caseQuery.trim()
    return IMAGE_CASES.filter((c) => {
      if (caseCat !== 'all' && c.categoryId !== caseCat) return false
      if (q && !(c.title.includes(q) || c.prompt.includes(q))) return false
      return true
    })
  }, [caseCat, caseQuery])

  async function generate() {
    const p = prompt.trim()
    if (!p || generating) return
    setGenerating(true)
    setGenError('')
    setResultUrl(null)
    setGenModel('agnes-image-2.5-flash')
    const ctrl = new AbortController()
    abortRef.current = ctrl
    // 服务端最长等 150 秒；这里 180 秒兜底，避免请求无限挂着。
    const timer = window.setTimeout(() => ctrl.abort(), 180_000)
    try {
      const r = await generateServerImage(p, size, ctrl.signal)
      setResultUrl(r.imageUrl)
      setGenModel(shortImageModel(r.model) || 'agnes-image-2.5-flash')
      pushHistory({ id: uid(), kind: 'generated', prompt: p, dataUrl: r.imageUrl, createdAt: Date.now() })
    } catch (e) {
      setGenError(e instanceof Error ? e.message : '生成失败')
    } finally {
      window.clearTimeout(timer)
      setGenerating(false)
      abortRef.current = null
    }
  }

  /** 下载生成的真图：data URL 直接下；远程地址先抓成 blob 再下，
   *  抓不到（跨域）时新标签页打开原图。 */
  async function downloadResult() {
    if (!resultUrl) return
    const ext = resultUrl.startsWith('data:image/jpeg')
      ? 'jpg'
      : resultUrl.startsWith('data:image/webp')
        ? 'webp'
        : 'png'
    const filename = `xingxing-${Date.now()}.${ext}`
    if (resultUrl.startsWith('data:')) {
      downloadDataUrl(resultUrl, filename)
      return
    }
    try {
      const res = await fetch(resultUrl)
      if (!res.ok) throw new Error('下载失败')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      window.open(resultUrl, '_blank', 'noopener')
    }
  }

  function addChip(suffix: string) {
    setPrompt((prev) => {
      const base = prev.trim()
      if (base.endsWith(suffix)) return prev
      return base ? `${base}${suffix}` : prev
    })
  }

  // ---------- 做卡片 ----------
  const [cardGroup, setCardGroup] = useState<CardGroupId>('xhs')
  const [cardTemplateId, setCardTemplateId] = useState('m01')
  const cardTemplate: CardTemplate = getCardTemplate(cardTemplateId) ?? CARD_TEMPLATES[0]
  const [cardValues, setCardValues] = useState<CardValues>(() => defaultCardValues(cardTemplate))
  const [themeId, setThemeId] = useState(cardTemplate.defaultTheme)
  const [cardError, setCardError] = useState('')
  const [cardDownloading, setCardDownloading] = useState(false)
  const exportRef = useRef<HTMLDivElement | null>(null)
  const exportRefWide = useRef<HTMLDivElement | null>(null)
  const exportRefSquare = useRef<HTMLDivElement | null>(null)

  const cardThemes = themesFor(cardTemplate.themeFamily)
  const cardTheme = cardThemes.find((t) => t.id === themeId) ?? cardThemes[0]

  function selectCardTemplate(t: CardTemplate) {
    setCardTemplateId(t.id)
    setCardValues(defaultCardValues(t))
    setThemeId(t.defaultTheme)
    setCardError('')
  }

  function setField(key: string, value: string) {
    setCardValues((prev) => ({ ...prev, fields: { ...prev.fields, [key]: value } }))
  }

  function setItem(index: number, patch: Partial<{ title: string; detail: string }>) {
    setCardValues((prev) => ({
      ...prev,
      items: prev.items.map((it, i) => (i === index ? { ...it, ...patch } : it)),
    }))
  }

  function addItem() {
    const def = cardTemplate.items
    if (!def) return
    setCardValues((prev) => {
      if (prev.items.length >= def.max) return prev
      return { ...prev, items: [...prev.items, { title: '', detail: '' }] }
    })
  }

  function removeItem(index: number) {
    const def = cardTemplate.items
    if (!def) return
    setCardValues((prev) => {
      if (prev.items.length <= def.min) return prev
      return { ...prev, items: prev.items.filter((_, i) => i !== index) }
    })
  }

  function pushCardHistory() {
    pushHistory({
      id: uid(),
      kind: 'card',
      templateId: cardTemplate.id,
      templateName: cardTemplate.name,
      values: cardValues,
      themeId: cardTheme.id,
      size: cardTemplate.size,
      createdAt: Date.now(),
    })
  }

  async function downloadCard() {
    if (cardDownloading) return
    setCardDownloading(true)
    setCardError('')
    try {
      if (cardTemplate.size === 'pair') {
        if (exportRefWide.current) {
          await downloadCardPng(
            exportRefWide.current,
            CARD_SIZES.wide.width,
            CARD_SIZES.wide.height,
            `${cardTemplate.id}-21x9.png`,
          )
        }
        if (exportRefSquare.current) {
          await downloadCardPng(
            exportRefSquare.current,
            CARD_SIZES.square.width,
            CARD_SIZES.square.height,
            `${cardTemplate.id}-1x1.png`,
          )
        }
      } else {
        const size = CARD_SIZES[cardTemplate.size as CardSizeId]
        if (exportRef.current) {
          await downloadCardPng(exportRef.current, size.width, size.height, `${cardTemplate.id}.png`)
        }
      }
      pushCardHistory()
    } catch (e) {
      setCardError(e instanceof Error ? e.message : '导出失败，请重试')
    } finally {
      setCardDownloading(false)
    }
  }

  function restoreCardHistory(item: Extract<HistoryItem, { kind: 'card' }>) {
    const t = getCardTemplate(item.templateId)
    if (!t) return
    setCardGroup(t.group)
    setCardTemplateId(t.id)
    setCardValues(item.values)
    setThemeId(item.themeId)
    setCardError('')
    setMode('card')
  }

  const cardList = cardTemplatesByGroup(cardGroup)

  /** 预览框：设计尺寸渲染 + CSS 缩放显示。 */
  function cardPreview(size: CardSize, previewWidth: number, cardRef: React.RefObject<HTMLDivElement | null>) {
    const scale = previewWidth / size.width
    const previewHeight = Math.round(size.height * scale)
    return (
      <div
        style={{ width: previewWidth, height: previewHeight, overflow: 'hidden' }}
        className="shrink-0 rounded-lg shadow-md ring-1 ring-black/10 dark:ring-white/15"
      >
        <div style={{ width: size.width, height: size.height, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          <CardRender template={cardTemplate} values={cardValues} theme={cardTheme} size={size} cardRef={cardRef} />
        </div>
      </div>
    )
  }

  const inputCls =
    'w-full rounded-xl border border-black/10 bg-white/70 px-3 py-2 text-sm text-neutral-900 outline-none placeholder:text-neutral-400 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:border-white/10 dark:bg-white/10 dark:text-white'
  const chipCls = (active: boolean) =>
    `shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs ${
      active
        ? 'bg-violet-600 font-medium text-white'
        : 'bg-black/5 text-neutral-700 hover:bg-black/10 dark:bg-white/10 dark:text-neutral-200 dark:hover:bg-white/15'
    }`

  return (
    <div
      className={`nice-scroll min-h-0 flex-1 px-3 py-4 sm:px-6 ${
        detail ? 'overflow-hidden' : 'overflow-y-auto'
      }`}
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 pb-10">
        {/* 模式切换 */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('draw')}
            className={`flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${
              mode === 'draw'
                ? 'bg-violet-600 text-white'
                : 'bg-black/5 text-neutral-700 hover:bg-black/10 dark:bg-white/10 dark:text-neutral-200'
            }`}
          >
            <HugeiconsIcon icon={AiImage01Icon} size={18} />
            画图
          </button>
          <button
            type="button"
            onClick={() => setMode('card')}
            className={`flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-sm font-medium ${
              mode === 'card'
                ? 'bg-violet-600 text-white'
                : 'bg-black/5 text-neutral-700 hover:bg-black/10 dark:bg-white/10 dark:text-neutral-200'
            }`}
          >
            <HugeiconsIcon icon={SparklesIcon} size={18} />
            做卡片
          </button>
        </div>

        {mode === 'draw' ? (
          <>
            <div className="flex flex-col gap-3">
              <textarea
                ref={promptInputRef}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="写一段描述，比如：一只橘猫坐在窗台上晒太阳"
                aria-label="画图描述"
                rows={3}
                className={`${inputCls} resize-y leading-6`}
              />
              <div className="flex flex-wrap gap-2">
                {STYLE_CHIPS.map((c) => (
                  <button key={c.label} type="button" className={chipCls(false)} onClick={() => addChip(c.suffix)}>
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">尺寸</span>
                <div className="flex gap-2 overflow-x-auto pb-1" data-testid="image-size-picker">
                  {IMAGE_SIZES.map((s) => (
                    <button key={s} type="button" className={chipCls(size === s)} onClick={() => setSize(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-xs leading-5 text-neutral-500 dark:text-neutral-400">
                用 agnes-image-2.5-flash 真生图；出图一般要几十秒，请稍等。
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={generate}
                  disabled={generating || !prompt.trim()}
                  className="flex cursor-pointer items-center gap-2 rounded-full bg-violet-600 px-5 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <HugeiconsIcon icon={SparklesIcon} size={18} />
                  {generating ? '正在出图…' : '生成图片'}
                </button>
                {generating && genModel && <span className="text-xs text-neutral-500 dark:text-neutral-400">用 {genModel} 出图中…</span>}
              </div>
              {genError && <p className="text-sm text-red-600 dark:text-red-400">{genError}</p>}
            </div>

            {/* 生成结果 */}
            {(generating || resultUrl) && (
              <div className="flex flex-col gap-3 rounded-2xl bg-white/55 p-4 dark:bg-black/30">
                {generating && !resultUrl && (
                  <p className="text-sm text-neutral-500 dark:text-neutral-400">
                    正在出图，一般要几十秒，请稍等…
                  </p>
                )}
                {resultUrl && (
                  <>
                    <img
                      src={resultUrl}
                      alt={prompt}
                      data-testid="generated-image"
                      className="max-h-96 w-full rounded-xl bg-white object-contain"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void downloadResult()}
                        className="flex cursor-pointer items-center gap-1.5 rounded-full bg-violet-600 px-4 py-2 text-sm font-medium text-white"
                      >
                        <HugeiconsIcon icon={Download02Icon} size={16} />
                        下载图片
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResultUrl(null)
                          void generate()
                        }}
                        disabled={generating}
                        className="flex cursor-pointer items-center gap-1.5 rounded-full bg-black/5 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-black/10 disabled:opacity-50 dark:bg-white/10 dark:text-neutral-200"
                      >
                        <HugeiconsIcon icon={SparklesIcon} size={16} />
                        再画一张
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* 模板库 */}
            <div className="flex flex-col gap-3">
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">模板库</h2>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400">
                  <HugeiconsIcon icon={Search01Icon} />
                </span>
                <input
                  value={drawQuery}
                  onChange={(e) => setDrawQuery(e.target.value)}
                  placeholder="搜模板，比如：海报、品牌、签名"
                  aria-label="搜索模板"
                  className={`${inputCls} pl-9`}
                />
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                <button type="button" className={chipCls(drawCat === 'all')} onClick={() => setDrawCat('all')}>
                  全部
                </button>
                {IMAGE_TEMPLATE_CATEGORIES.map((c) => (
                  <button key={c.id} type="button" className={chipCls(drawCat === c.id)} onClick={() => setDrawCat(c.id)}>
                    {c.name}
                  </button>
                ))}
              </div>
              {drawTemplates.length === 0 ? (
                <p className="text-sm text-neutral-500 dark:text-neutral-400">没有匹配的模板，换个关键词试试。</p>
              ) : (
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="image-template-list">
                  {drawTemplates.map((t) => (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() =>
                          openDetail({ kind: 'template', title: t.name, image: t.preview, prompt: t.body })
                        }
                        className="flex w-full cursor-pointer flex-col overflow-hidden rounded-2xl bg-white/55 text-left hover:bg-white/80 dark:bg-black/30 dark:hover:bg-black/40"
                      >
                        <img
                          src={t.preview}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="aspect-[4/3] w-full bg-black/5 object-cover dark:bg-white/10"
                        />
                        <span className="block px-3 pt-2 text-sm font-medium text-neutral-900 dark:text-white">
                          {t.name}
                        </span>
                        <span className="mt-0.5 block px-3 pb-3 text-xs leading-5 text-neutral-500 dark:text-neutral-400">
                          {t.description}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-neutral-400 dark:text-neutral-500">
                点一条模板，看大图和完整提示词，[方括号]处改成你的内容再点生成。
              </p>
            </div>

            {/* 案例库 */}
            <div className="flex flex-col gap-3">
              <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
                案例 <span className="font-normal text-neutral-500 dark:text-neutral-400">（{caseList.length} 条）</span>
              </h2>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400">
                  <HugeiconsIcon icon={Search01Icon} />
                </span>
                <input
                  value={caseQuery}
                  onChange={(e) => setCaseQuery(e.target.value)}
                  placeholder="搜案例，比如：海报、猫、赛博朋克"
                  aria-label="搜索案例"
                  className={`${inputCls} pl-9`}
                />
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                <button type="button" className={chipCls(caseCat === 'all')} onClick={() => setCaseCat('all')}>
                  全部
                </button>
                {IMAGE_CASE_CATEGORIES.map((c) => (
                  <button key={c.id} type="button" className={chipCls(caseCat === c.id)} onClick={() => setCaseCat(c.id)}>
                    {c.name}
                  </button>
                ))}
              </div>
              {caseList.length === 0 ? (
                <p className="text-sm text-neutral-500 dark:text-neutral-400">没有匹配的案例，换个关键词试试。</p>
              ) : (
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="image-case-list">
                  {caseList.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() =>
                          openDetail({ kind: 'case', title: c.title, image: c.image, prompt: c.prompt })
                        }
                        className="flex w-full cursor-pointer flex-col overflow-hidden rounded-2xl bg-white/55 text-left hover:bg-white/80 dark:bg-black/30 dark:hover:bg-black/40"
                      >
                        <img
                          src={c.image}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="aspect-[4/3] w-full bg-black/5 object-cover dark:bg-white/10"
                        />
                        <span className="block px-3 pt-2 text-sm font-medium leading-5 text-neutral-900 dark:text-white">
                          {c.title}
                        </span>
                        <span className="mt-0.5 block truncate px-3 pb-3 text-xs leading-5 text-neutral-500 dark:text-neutral-400">
                          {c.prompt.slice(0, 60)}
                          {c.prompt.length > 60 ? '…' : ''}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-neutral-400 dark:text-neutral-500">
                点一条案例，看大图和完整提示词，改改就能直接生成。
              </p>
            </div>
          </>
        ) : (
          <>
            {/* 卡片分类 */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {CARD_GROUPS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={chipCls(cardGroup === g.id)}
                  onClick={() => {
                    setCardGroup(g.id)
                    const first = cardTemplatesByGroup(g.id)[0]
                    if (first) selectCardTemplate(first)
                  }}
                >
                  {g.name} · {g.hint}
                </button>
              ))}
            </div>

            {/* 模板列表 */}
            <ul className="grid grid-cols-2 gap-2" data-testid="card-template-list">
              {cardList.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => selectCardTemplate(t)}
                    className={`flex w-full cursor-pointer flex-col overflow-hidden rounded-2xl text-left ${
                      t.id === cardTemplate.id
                        ? 'bg-violet-600/15 ring-2 ring-violet-600 dark:bg-white/15'
                        : 'bg-white/55 hover:bg-white/80 dark:bg-black/30 dark:hover:bg-black/40'
                    }`}
                  >
                    <CardListThumb template={t} />
                    <span className="block px-3 pt-2 text-sm font-medium text-neutral-900 dark:text-white">
                      {t.name}
                    </span>
                    <span className="mt-0.5 block px-3 pb-3 text-xs leading-5 text-neutral-500 dark:text-neutral-400">
                      {t.description}
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {/* 编辑器 + 预览 */}
            <div className="flex flex-col gap-3 rounded-2xl bg-white/55 p-4 dark:bg-black/30">
              <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
                {cardTemplate.name}
                <span className="ml-2 font-normal text-neutral-500 dark:text-neutral-400">
                  {cardTemplate.size === 'pair'
                    ? '21:9 头图 + 1:1 分享卡'
                    : CARD_SIZES[cardTemplate.size as CardSizeId].label}
                </span>
              </h3>
              {cardTemplate.fields.map((fd) => (
                <label key={fd.key} className="block">
                  <span className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-300">
                    {fd.label}
                  </span>
                  {fd.multiline ? (
                    <textarea
                      value={cardValues.fields[fd.key] ?? ''}
                      onChange={(e) => setField(fd.key, e.target.value)}
                      placeholder={fd.placeholder}
                      rows={2}
                      className={`${inputCls} resize-y leading-6`}
                    />
                  ) : (
                    <input
                      value={cardValues.fields[fd.key] ?? ''}
                      onChange={(e) => setField(fd.key, e.target.value)}
                      placeholder={fd.placeholder}
                      className={inputCls}
                    />
                  )}
                </label>
              ))}
              {cardTemplate.items && (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                    {cardTemplate.items.label}（{cardValues.items.length} / {cardTemplate.items.max}）
                  </span>
                  {cardValues.items.map((it, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <div className="flex min-w-0 flex-1 flex-col gap-2">
                        <input
                          value={it.title}
                          onChange={(e) => setItem(i, { title: e.target.value })}
                          placeholder={cardTemplate.items?.titleLabel}
                          aria-label={`${cardTemplate.items?.label} ${i + 1} 标题`}
                          className={inputCls}
                        />
                        <input
                          value={it.detail}
                          onChange={(e) => setItem(i, { detail: e.target.value })}
                          placeholder={cardTemplate.items?.detailLabel}
                          aria-label={`${cardTemplate.items?.label} ${i + 1} 说明`}
                          className={inputCls}
                        />
                      </div>
                      <button
                        type="button"
                        aria-label={`删除第 ${i + 1} 条`}
                        onClick={() => removeItem(i)}
                        disabled={cardValues.items.length <= (cardTemplate.items?.min ?? 0)}
                        className="shrink-0 cursor-pointer rounded-full p-2 text-neutral-400 hover:bg-black/10 hover:text-red-500 disabled:opacity-30 dark:hover:bg-white/10"
                      >
                        <HugeiconsIcon icon={Delete02Icon} />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={addItem}
                    disabled={cardValues.items.length >= (cardTemplate.items?.max ?? 99)}
                    className="w-fit cursor-pointer rounded-full bg-black/5 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-black/10 disabled:opacity-40 dark:bg-white/10 dark:text-neutral-200"
                  >
                    + 加一条
                  </button>
                </div>
              )}
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">配色</span>
                <div className="flex flex-wrap gap-2">
                  {cardThemes.map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setThemeId(th.id)}
                      className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs ${
                        th.id === cardTheme.id
                          ? 'border-violet-600 bg-violet-600/10 font-medium text-neutral-900 dark:text-white'
                          : 'border-black/10 text-neutral-600 hover:bg-black/5 dark:border-white/10 dark:text-neutral-300'
                      }`}
                    >
                      <span
                        className="inline-block size-4 rounded-full ring-1 ring-black/15"
                        style={{ background: th.accent }}
                      />
                      {th.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* 预览 */}
              <div className="flex flex-col items-center gap-4 overflow-x-auto py-2" data-testid="card-preview">
                {cardTemplate.size === 'pair' ? (
                  <>
                    {cardPreview(CARD_SIZES.wide, 420, exportRefWide)}
                    {cardPreview(CARD_SIZES.square, 320, exportRefSquare)}
                  </>
                ) : (
                  cardPreview(
                    CARD_SIZES[cardTemplate.size as CardSizeId],
                    cardTemplate.size === 'rain' ? 300 : 320,
                    exportRef,
                  )
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={downloadCard}
                  disabled={cardDownloading}
                  className="flex cursor-pointer items-center gap-1.5 rounded-full bg-violet-600 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50"
                >
                  <HugeiconsIcon icon={Download02Icon} size={16} />
                  {cardDownloading ? '导出中…' : cardTemplate.size === 'pair' ? '下载封面对（两张 PNG）' : '下载 PNG'}
                </button>
              </div>
              {cardError && <p className="text-sm text-red-600 dark:text-red-400">{cardError}</p>}
            </div>
          </>
        )}

        {/* 历史 */}
        <div className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
            历史 <span className="font-normal text-neutral-500 dark:text-neutral-400">（最多 {MAX_HISTORY} 条，存在本机浏览器里）</span>
          </h2>
          {history.length === 0 ? (
            <p className="text-sm text-neutral-500 dark:text-neutral-400">还没有生成记录，画一张图或做一张卡片就会出现在这里。</p>
          ) : (
            <ul className="flex flex-col gap-2" data-testid="history-list">
              {history.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-3 rounded-2xl bg-white/55 px-3 py-2.5 dark:bg-black/30"
                >
                  {item.kind === 'generated' ? (
                    <img src={item.dataUrl} alt="" className="h-16 w-16 shrink-0 rounded-lg bg-white object-contain ring-1 ring-black/10" />
                  ) : (
                    <HistoryCardThumb item={item} />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-neutral-900 dark:text-white">
                      {item.kind === 'generated' ? item.prompt : `${item.templateName}卡片`}
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {item.kind === 'generated' ? '画图' : '做卡片'} · {fmtTime(item.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (item.kind === 'generated') {
                        setMode('draw')
                        setPrompt(item.prompt)
                        setResultUrl(item.dataUrl)
                      } else {
                        restoreCardHistory(item)
                      }
                    }}
                    className="shrink-0 cursor-pointer rounded-full bg-black/5 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-black/10 dark:bg-white/10 dark:text-neutral-200"
                  >
                    打开
                  </button>
                  <button
                    type="button"
                    aria-label="删除这条历史"
                    onClick={() => removeHistory(item.id)}
                    className="shrink-0 cursor-pointer rounded-full p-2 text-neutral-400 hover:bg-black/10 hover:text-red-500 dark:hover:bg-white/10"
                  >
                    <HugeiconsIcon icon={Delete02Icon} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* 模板 / 案例详情弹窗：居中弹窗，点外面 / × / Esc 都能关 */}
      {detail && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={detail.title}
          data-testid="detail-dialog"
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
                data-testid="detail-close"
                className="shrink-0 cursor-pointer rounded-full p-2 text-neutral-500 hover:bg-black/10 dark:text-neutral-300 dark:hover:bg-white/10"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={20} />
              </button>
            </div>
            <div className="nice-scroll min-h-0 flex-1 overflow-y-auto px-4 py-3">
              {detailImgFailed ? (
                <div className="flex aspect-[4/3] w-full items-center justify-center rounded-xl bg-black/5 text-sm text-neutral-500 dark:bg-white/10 dark:text-neutral-400">
                  图片加载失败
                </div>
              ) : (
                <img
                  src={detail.image}
                  alt={detail.title}
                  data-testid="detail-image"
                  onError={() => setDetailImgFailed(true)}
                  className="max-h-[46dvh] w-full rounded-xl bg-black/5 object-contain dark:bg-white/10"
                />
              )}
              <p
                data-testid="detail-prompt"
                className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-neutral-800 select-text dark:text-neutral-100"
              >
                {detail.prompt}
              </p>
            </div>
            {/* 来源行放在固定底部、不跟着提示词滚动：提示词再长也始终可见 */}
            <div className="shrink-0 border-t border-black/10 px-4 py-3 dark:border-white/10">
              <p data-testid="detail-source" className="pb-2 text-xs text-neutral-400 dark:text-neutral-500">
                来源：awesome-gpt-image-2
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={useDetailPrompt}
                  data-testid="detail-use"
                  className="flex-1 cursor-pointer rounded-full bg-violet-600 px-4 py-2.5 text-sm font-medium text-white"
                >
                  用这个提示词
                </button>
                <button
                  type="button"
                  onClick={copyDetailPrompt}
                  data-testid="detail-copy"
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

/**
 * 卡片列表缩略图：没有静态预览图了，直接用站内渲染器
 * 以默认值现场渲染一张小图，按 object-cover 的方式裁进 4:3 的框。
 * pair（公众号封面）取 1:1 那张，和以前静态预览图一致。
 */
function CardListThumb({ template }: { template: CardTemplate }) {
  const boxRef = useRef<HTMLDivElement | null>(null)
  const [boxW, setBoxW] = useState(0)
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    const update = () => setBoxW(el.clientWidth)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const size: CardSize =
    template.size === 'pair' ? CARD_SIZES.square : CARD_SIZES[template.size as CardSizeId]
  const values = useMemo(() => defaultCardValues(template), [template])
  const theme = findTheme(template.defaultTheme)
  const boxH = Math.round((boxW * 3) / 4)
  const scale = boxW > 0 ? Math.max(boxW / size.width, boxH / size.height) : 0
  const w = Math.round(size.width * scale)
  const h = Math.round(size.height * scale)
  return (
    <div
      ref={boxRef}
      data-testid="card-template-thumb"
      className="aspect-[4/3] w-full overflow-hidden bg-black/5 dark:bg-white/10"
    >
      {boxW > 0 && (
        <div
          style={{
            width: w,
            height: h,
            marginLeft: Math.round((boxW - w) / 2),
            marginTop: Math.round((boxH - h) / 2),
          }}
        >
          <div
            style={{
              width: size.width,
              height: size.height,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
          >
            <CardRender template={template} values={values} theme={theme} size={size} />
          </div>
        </div>
      )}
    </div>
  )
}

function HistoryCardThumb({ item }: { item: Extract<HistoryItem, { kind: 'card' }> }) {
  const t = getCardTemplate(item.templateId)
  const size: CardSize =
    !t || item.size === 'pair'
      ? CARD_SIZES.wide
      : CARD_SIZES[item.size as CardSizeId]
  const thumbW = 64
  const scale = thumbW / size.width
  const thumbH = Math.round(size.height * scale)
  if (!t) return <span className="h-16 w-16 shrink-0 rounded-lg bg-black/5" />
  return (
    <div
      style={{ width: thumbW, height: thumbH, overflow: 'hidden' }}
      className="shrink-0 rounded-lg ring-1 ring-black/10"
    >
      <div style={{ width: size.width, height: size.height, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
        <CardRender template={t} values={item.values} theme={findTheme(item.themeId)} size={size} />
      </div>
    </div>
  )
}
