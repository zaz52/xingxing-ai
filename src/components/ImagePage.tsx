/**
 * 做图页：侧边栏「做图」入口打开的页面。
 * 两类能力：
 * ① 画图：输描述（或点模板填提示词），调本站 /api/image 经喜鹊
 *    网关走 agnes-image-2.5-flash 出真图；尺寸（1:1/9:16/16:9）与
 *    清晰度（标准/2K/4K）分两个选单，组合映射到提供方 11 种 size 写法。
 *    可上传一张参考图做图生图（提示词为空时按参考图改图）；
 *    可下载、可再画一张。
 * ② 做卡片：输文字、选卡片模板，在浏览器里把卡片渲染出来，
 *    导出 PNG。卡片模板按用途分：小红书图文 / 公众号封面 / 文字卡片。
 * 生成的图和卡片都进同一份历史（localStorage，最多 20 条）。
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  AiImage01Icon,
  Cancel01Icon,
  CheckIcon,
  ChevronDownIcon,
  Copy01Icon,
  Delete02Icon,
  Download02Icon,
  ImageUpload01Icon,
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
import { compressImage } from '../lib/attachments'
import { uid } from '../lib/chat'
import {
  ASPECTS,
  DEFAULT_REFERENCE_PROMPT,
  IMAGE_MODE_KEY,
  MAX_IMAGE_HISTORY,
  QUALITIES,
  type Aspect,
  type HistoryItem,
  type ImageGenTask,
  type Quality,
} from '../lib/image-gen'
import { CardRender } from './CardRender'
import { GlassButton } from './liquid-glass/glass-button'
import { GlassCard } from './liquid-glass/glass-card'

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
  genTask,
  imageHistory,
  onStartImageGeneration,
  onCancelImageGeneration,
  onPushImageHistory,
  onRemoveImageHistory,
  onShowHistoryGenerated,
}: {
  // 侧边栏“做图”每点一次加一：不管当前在画图还是做卡片，
  // 都回到画图页（view 已经是 image 时再点不会重挂载，mode 不会自己复位）。
  resetNonce: number
  // 生图任务与历史都由 App 持有：切视图会卸载本组件，任务放这里
  // 才能在后台继续跑；出图后历史由 App 记，回来能看到结果。
  genTask: ImageGenTask
  imageHistory: HistoryItem[]
  onStartImageGeneration: (
    prompt: string,
    aspect: Aspect,
    quality: Quality,
    /** 图生图参考图（压缩后的 base64 data URL）；没有时为 null。 */
    referenceImage?: string | null,
  ) => void
  onCancelImageGeneration: () => void
  onPushImageHistory: (item: HistoryItem) => void
  onRemoveImageHistory: (id: string) => void
  onShowHistoryGenerated: (item: Extract<HistoryItem, { kind: 'generated' }>) => void
}) {
  // 画图 / 做卡片 mode 存 localStorage：刷新后回到刷新前那个 mode。
  // 侧边栏“做图”点一次的 resetNonce 信号照旧：只认 nonce 变没变——
  // 挂载时 nonce 和 ref 里记的初始值相等，不重置（否则刷新恢复的
  // 做卡片会被 mount effect 立刻顶回画图）；之后 nonce 再变（用户
  // 又点了侧边栏“做图”）才重置回画图。用值比较不用布尔首跑标记，
  // StrictMode 下 effect 跑两遍也不会误触发。
  const [mode, setMode] = useState<'draw' | 'card'>(() => {
    const raw = localStorage.getItem(IMAGE_MODE_KEY)
    return raw === 'card' ? 'card' : 'draw'
  })
  const lastModeNonceRef = useRef(resetNonce)
  useEffect(() => {
    if (lastModeNonceRef.current === resetNonce) return
    lastModeNonceRef.current = resetNonce
    setMode('draw')
  }, [resetNonce])
  useEffect(() => {
    localStorage.setItem(IMAGE_MODE_KEY, mode)
  }, [mode])

  // ---------- 画图 ----------
  const [prompt, setPrompt] = useState('')
  const [drawCat, setDrawCat] = useState<string>('all')
  const [drawQuery, setDrawQuery] = useState('')
  const [aspect, setAspect] = useState<Aspect>('1:1')
  const [quality, setQuality] = useState<Quality>('标准')
  // 尺寸 / 清晰度两个下拉菜单（Gemini 做法）：选单收进作图框里，提示词
  // 输入框下方、生成按钮同一行两个紧凑下拉按钮，点开才展开选项；
  // 尺寸 3 个、清晰度 3 个，不再是 11 项混在一起的单一下拉。
  // 同一时间只开一个菜单。
  const [openMenu, setOpenMenu] = useState<'aspect' | 'quality' | null>(null)
  const [menuPos, setMenuPos] = useState<{
    top?: number
    bottom?: number
    left: number
    width: number
    maxHeight?: number
  } | null>(null)
  // “已取消”提示是本页的瞬时状态：点取消后显示；新生成开始、或切走
  // 再回来（组件重挂载）就没了，回到干净的初始状态。
  const [cancelNotice, setCancelNotice] = useState(false)
  // 图生图参考图（单张）：dataUrl 是压缩后发给服务端的图（最长边
  // 1568px、JPEG 0.85，沿用聊天附件的 compressImage），thumbUrl 是
  // 框里预览用的小图。生成中禁用上传/移除，免得改动正在跑的任务。
  const [reference, setReference] = useState<{ dataUrl: string; thumbUrl: string } | null>(null)
  const [refError, setRefError] = useState('')
  const refInputRef = useRef<HTMLInputElement | null>(null)

  /** 选好参考图文件：按站内图片管线压缩，失败只报原因、不清空旧图。 */
  async function onReferenceFile(file: File | undefined) {
    if (!file) return
    setRefError('')
    try {
      const { dataUrl, thumbUrl } = await compressImage(file)
      setReference({ dataUrl, thumbUrl })
    } catch (e) {
      setRefError(e instanceof Error ? e.message : '图片处理失败')
    }
  }

  // 选单：打开前先量触发器的位置（复用 App.tsx 模型 pill 的做法），
  // 菜单贴着触发器弹：下方空间够就往下弹，不够往上弹；量好位置之前不显示。
  // 桌面和手机两套布局同时在 DOM 里，只量可见的那个触发器。
  function menuTriggerTestId(which: 'aspect' | 'quality') {
    return which === 'aspect' ? 'image-aspect-trigger' : 'image-quality-trigger'
  }

  function visibleMenuTrigger(which: 'aspect' | 'quality') {
    return Array.from(
      document.querySelectorAll(`button[data-testid="${menuTriggerTestId(which)}"]`),
    ).find((b) => {
      const r = (b as HTMLElement).getBoundingClientRect()
      return r.width > 0 && r.height > 0
    }) as HTMLElement | undefined
  }

  function measureMenu(which: 'aspect' | 'quality', itemCount: number) {
    const btn = visibleMenuTrigger(which)
    if (!btn) return null
    const rect = btn.getBoundingClientRect()
    const width = Math.min(180, window.innerWidth - 16)
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
    const above = rect.top - 16
    const below = window.innerHeight - rect.bottom - 16
    // 每项约 40px，空间够就一次全展开，不够才限高内滚。
    const want = itemCount * 40 + 16
    if (below >= want || below >= above) {
      return { top: rect.bottom + 8, left, width, maxHeight: Math.max(120, Math.min(want, below)) }
    }
    return { bottom: window.innerHeight - rect.top + 8, left, width, maxHeight: Math.max(120, Math.min(want, above)) }
  }

  function toggleMenu(which: 'aspect' | 'quality') {
    if (openMenu !== which) {
      const pos = measureMenu(which, 3)
      if (pos) setMenuPos(pos)
    }
    setOpenMenu((v) => (v === which ? null : which))
  }

  /** 尺寸 / 清晰度选单共用的菜单渲染：fixed 定位贴着触发器弹，点外面 / Esc 关。 */
  function renderSelectMenu<T extends string>(
    which: 'aspect' | 'quality',
    testid: string,
    label: string,
    options: readonly T[],
    selected: T,
    onSelect: (v: T) => void,
  ) {
    if (openMenu !== which) return null
    return (
      <div className="fixed inset-0 z-50">
        <button
          type="button"
          aria-label={`关闭${label}`}
          className="absolute inset-0 cursor-pointer"
          onClick={() => setOpenMenu(null)}
        />
        <div
          role="menu"
          aria-label={label}
          data-testid={testid}
          className={menuPos ? 'absolute' : 'invisible absolute'}
          style={
            menuPos
              ? {
                  ...(menuPos.top !== undefined
                    ? { top: menuPos.top }
                    : { bottom: menuPos.bottom }),
                  left: menuPos.left,
                  width: menuPos.width,
                }
              : { bottom: 120, left: 8, width: 180 }
          }
        >
          {/* 玻璃卡片同模型面板的做法：外层卡片不滚、内层滚，
              玻璃画布永远盖满整张卡，不会底部透底。 */}
          <GlassCard
            live
            className="flex min-h-0 flex-col p-1.5"
            style={menuPos?.maxHeight ? { maxHeight: menuPos.maxHeight } : undefined}
          >
            <div className="nice-scroll min-h-0 overflow-y-auto">
              {options.map((opt) => {
                const isSelected = opt === selected
                return (
                  <button
                    key={opt}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => {
                      onSelect(opt)
                      setOpenMenu(null)
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-sm outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:hover:bg-white/10"
                  >
                    <span className="flex w-5 shrink-0 justify-center text-violet-600 dark:text-violet-300">
                      {isSelected ? <HugeiconsIcon icon={CheckIcon} size={16} /> : null}
                    </span>
                    <span className="flex-1 font-medium text-neutral-900 dark:text-white">{opt}</span>
                  </button>
                )
              })}
            </div>
          </GlassCard>
        </div>
      </div>
    )
  }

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

  // 选单开着时：Esc 关。窗口变化或页面滚动时跟随触发器重算位置
  // （菜单是 fixed 定位，不跟页面一起滚）；触发器滚出视口时关掉。
  useEffect(() => {
    if (!openMenu) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openMenu])

  useLayoutEffect(() => {
    if (!openMenu) {
      setMenuPos(null)
      return
    }
    const update = () => {
      const btn = visibleMenuTrigger(openMenu)
      if (!btn) {
        setOpenMenu(null)
        return
      }
      const rect = btn.getBoundingClientRect()
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        setOpenMenu(null)
        return
      }
      const pos = measureMenu(openMenu, 3)
      if (pos) setMenuPos(pos)
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [openMenu])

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

  /** 点“生成图片”：任务交给 App 跑，本页卸载了也不停。
   *  提示词为空但有参考图时用默认提示词按参考图改图；
   *  两者都没有时按钮本身就是禁用的，这里再挡一道。 */
  function startGenerate() {
    if (genTask.phase === 'generating') return
    const p = prompt.trim()
    if (!p && !reference) return
    setCancelNotice(false)
    onStartImageGeneration(p || DEFAULT_REFERENCE_PROMPT, aspect, quality, reference?.dataUrl ?? null)
  }

  // 选单跟上当前任务的设置：切走回来（组件重挂载）或后台出图时，
  // 选单显示的就是出这张图的尺寸/清晰度，参考图缩略图也同步回来，
  // 再画一张沿用同一套；空闲时不同步，不动用户自己选好的值。
  useEffect(() => {
    if (genTask.phase === 'generating' || genTask.phase === 'done') {
      setAspect(genTask.aspect)
      setQuality(genTask.quality)
      setReference(
        genTask.referenceImage
          ? { dataUrl: genTask.referenceImage, thumbUrl: genTask.referenceImage }
          : null,
      )
    }
  }, [genTask])

  /** 下载生成的真图：data URL 直接下；远程地址先抓成 blob 再下，
   *  抓不到（跨域）时新标签页打开原图。 */
  async function downloadResult() {
    const resultUrl = genTask.imageUrl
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
    onPushImageHistory({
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
  // 玻璃 pill：与站内 GlassButton clear/tinted 同一套视觉（边框 + 半透
  // 明底 + 毛玻璃），给批量渲染的小标签用——分类/风格/主题标签一页几十个，
  // 每个都挂整块 GlassLayer（一个 canvas）太重；大按钮直接用 GlassButton。
  const chipCls = (active: boolean) =>
    `shrink-0 cursor-pointer rounded-full border px-3 py-1.5 text-xs ${
      active
        ? 'border-violet-600 bg-violet-600 font-medium text-white shadow-sm'
        : 'border-black/10 bg-white/60 text-neutral-700 shadow-sm backdrop-blur-md hover:bg-white/80 dark:border-white/15 dark:bg-white/10 dark:text-neutral-200 dark:hover:bg-white/15'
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
          <GlassButton
            size="md"
            material={mode === 'draw' ? 'tinted' : 'clear'}
            className={mode === 'draw' ? 'bg-violet-600 text-white' : ''}
            icon={<HugeiconsIcon icon={AiImage01Icon} />}
            iconPosition="start"
            aria-pressed={mode === 'draw'}
            data-testid="image-mode-draw"
            onClick={() => setMode('draw')}
          >
            画图
          </GlassButton>
          <GlassButton
            size="md"
            material={mode === 'card' ? 'tinted' : 'clear'}
            className={mode === 'card' ? 'bg-violet-600 text-white' : ''}
            icon={<HugeiconsIcon icon={SparklesIcon} />}
            iconPosition="start"
            aria-pressed={mode === 'card'}
            data-testid="image-mode-card"
            onClick={() => setMode('card')}
          >
            做卡片
          </GlassButton>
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
              {/* 图生图：上传一张参考图，模型按参考图改图。入口放在输入框
                  下方，不挤占尺寸/清晰度选单和生成按钮那一行。 */}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={refInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  aria-label="选择参考图"
                  data-testid="image-ref-input"
                  onChange={(e) => {
                    void onReferenceFile(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
                <GlassButton
                  size="sm"
                  icon={<HugeiconsIcon icon={ImageUpload01Icon} />}
                  iconPosition="start"
                  disabled={genTask.phase === 'generating'}
                  data-testid="image-ref-upload"
                  onClick={() => refInputRef.current?.click()}
                >
                  上传参考图
                </GlassButton>
                {reference && (
                  <div className="relative" data-testid="image-ref-thumb-wrap">
                    <img
                      src={reference.thumbUrl}
                      alt="参考图"
                      data-testid="image-ref-thumb"
                      className="h-14 w-14 rounded-lg object-cover ring-1 ring-black/10 dark:ring-white/15"
                    />
                    <button
                      type="button"
                      aria-label="移除参考图"
                      data-testid="image-ref-remove"
                      disabled={genTask.phase === 'generating'}
                      onClick={() => setReference(null)}
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <HugeiconsIcon icon={Cancel01Icon} size={12} />
                    </button>
                  </div>
                )}
                {reference && (
                  <span data-testid="image-ref-hint" className="text-xs text-neutral-500 dark:text-neutral-400">
                    将按参考图改图
                  </span>
                )}
              </div>
              {refError && <p className="text-sm text-red-600 dark:text-red-400">{refError}</p>}
              <div className="flex flex-wrap gap-2">
                {STYLE_CHIPS.map((c) => (
                  <button key={c.label} type="button" className={chipCls(false)} onClick={() => addChip(c.suffix)}>
                    {c.label}
                  </button>
                ))}
              </div>
              <p className="text-xs leading-5 text-neutral-500 dark:text-neutral-400">
                用 agnes-image-2.5-flash 真生图；出图一般要几十秒，请稍等。
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <GlassButton
                  size="sm"
                  className="min-w-0 !px-3"
                  aria-label="选择尺寸"
                  aria-expanded={openMenu === 'aspect'}
                  aria-haspopup="menu"
                  icon={<HugeiconsIcon icon={ChevronDownIcon} />}
                  iconPosition="end"
                  onClick={() => toggleMenu('aspect')}
                  data-testid="image-aspect-trigger"
                >
                  <span className="min-w-0 truncate">{aspect}</span>
                </GlassButton>
                <GlassButton
                  size="sm"
                  className="min-w-0 !px-3"
                  aria-label="选择清晰度"
                  aria-expanded={openMenu === 'quality'}
                  aria-haspopup="menu"
                  icon={<HugeiconsIcon icon={ChevronDownIcon} />}
                  iconPosition="end"
                  onClick={() => toggleMenu('quality')}
                  data-testid="image-quality-trigger"
                >
                  <span className="min-w-0 truncate">{quality}</span>
                </GlassButton>
                <GlassButton
                  size="md"
                  material="tinted"
                  className="bg-violet-600 text-white"
                  icon={<HugeiconsIcon icon={SparklesIcon} />}
                  iconPosition="start"
                  disabled={genTask.phase === 'generating' || (!prompt.trim() && !reference)}
                  data-testid="image-generate"
                  onClick={startGenerate}
                >
                  {genTask.phase === 'generating' ? '正在出图…' : '生成图片'}
                </GlassButton>
                {genTask.phase === 'generating' && (
                  <GlassButton
                    size="md"
                    icon={<HugeiconsIcon icon={Cancel01Icon} />}
                    iconPosition="start"
                    data-testid="image-cancel-gen"
                    onClick={() => {
                      onCancelImageGeneration()
                      setCancelNotice(true)
                    }}
                  >
                    取消
                  </GlassButton>
                )}
                {genTask.phase === 'generating' && genTask.model && <span className="text-xs text-neutral-500 dark:text-neutral-400">用 {genTask.model} 出图中…</span>}
              </div>
              {genTask.phase === 'error' && genTask.error && <p className="text-sm text-red-600 dark:text-red-400">{genTask.error}</p>}
              {cancelNotice && genTask.phase === 'idle' && (
                <p data-testid="image-gen-cancelled" className="text-sm text-neutral-500 dark:text-neutral-400">
                  已取消
                </p>
              )}
            </div>

            {/* 尺寸 / 清晰度下拉菜单：fixed 定位贴着各自触发器弹，点外面 / Esc 关 */}
            {renderSelectMenu('aspect', 'image-aspect-menu', '选择尺寸', ASPECTS, aspect, setAspect)}
            {renderSelectMenu('quality', 'image-quality-menu', '选择清晰度', QUALITIES, quality, setQuality)}

            {/* 生成结果：生成中显示进度；出图后显示结果。任务在 App 级，
                切走回来也能看到。 */}
            {(genTask.phase === 'generating' || genTask.phase === 'done') && (
              <div className="flex flex-col gap-3 rounded-2xl bg-white/55 p-4 dark:bg-black/30">
                {genTask.phase === 'generating' && !genTask.imageUrl && (
                  <p className="text-sm text-neutral-500 dark:text-neutral-400">
                    正在出图，一般要几十秒，请稍等…
                  </p>
                )}
                {genTask.phase === 'done' && genTask.imageUrl && (
                  <>
                    <img
                      src={genTask.imageUrl}
                      alt={genTask.prompt}
                      data-testid="generated-image"
                      className="max-h-96 w-full rounded-xl bg-white object-contain"
                    />
                    <div className="flex flex-wrap gap-2">
                      <GlassButton
                        size="md"
                        material="tinted"
                        className="bg-violet-600 text-white"
                        icon={<HugeiconsIcon icon={Download02Icon} />}
                        iconPosition="start"
                        onClick={() => void downloadResult()}
                      >
                        下载图片
                      </GlassButton>
                      <GlassButton
                        size="md"
                        icon={<HugeiconsIcon icon={SparklesIcon} />}
                        iconPosition="start"
                        onClick={() => {
                          // 再画一张用当前选单的尺寸/清晰度 + 出这张图的提示词 +
                          // 当前参考图（框里刚换的、或后台出图回来同步的同一张）。
                          // （后台出图回来时，选单与参考图已由上面的 effect 同步成
                          // 这张图的设置，所以沿用的还是同一套。）
                          setCancelNotice(false)
                          onStartImageGeneration(genTask.prompt, aspect, quality, reference?.dataUrl ?? null)
                        }}
                      >
                        再画一张
                      </GlassButton>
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
                      <GlassButton
                        size="sm"
                        className="shrink-0 !px-0 w-8 hover:text-red-500 dark:hover:text-red-400"
                        icon={<HugeiconsIcon icon={Delete02Icon} />}
                        aria-label={`删除第 ${i + 1} 条`}
                        disabled={cardValues.items.length <= (cardTemplate.items?.min ?? 0)}
                        onClick={() => removeItem(i)}
                      >
                        <span className="sr-only">删除</span>
                      </GlassButton>
                    </div>
                  ))}
                  <GlassButton
                    size="sm"
                    className="w-fit"
                    disabled={cardValues.items.length >= (cardTemplate.items?.max ?? 99)}
                    onClick={addItem}
                  >
                    + 加一条
                  </GlassButton>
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
                      className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs shadow-sm backdrop-blur-md ${
                        th.id === cardTheme.id
                          ? 'border-violet-600 bg-violet-600/10 font-medium text-neutral-900 dark:text-white'
                          : 'border-black/10 bg-white/60 text-neutral-600 hover:bg-white/80 dark:border-white/15 dark:bg-white/10 dark:text-neutral-300 dark:hover:bg-white/15'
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
                <GlassButton
                  size="md"
                  material="tinted"
                  className="bg-violet-600 text-white"
                  icon={<HugeiconsIcon icon={Download02Icon} />}
                  iconPosition="start"
                  disabled={cardDownloading}
                  onClick={downloadCard}
                >
                  {cardDownloading ? '导出中…' : cardTemplate.size === 'pair' ? '下载封面对（两张 PNG）' : '下载 PNG'}
                </GlassButton>
              </div>
              {cardError && <p className="text-sm text-red-600 dark:text-red-400">{cardError}</p>}
            </div>
          </>
        )}

        {/* 历史 */}
        <div className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
            历史 <span className="font-normal text-neutral-500 dark:text-neutral-400">（最多 {MAX_IMAGE_HISTORY} 条，存在本机浏览器里）</span>
          </h2>
          {imageHistory.length === 0 ? (
            <p className="text-sm text-neutral-500 dark:text-neutral-400">还没有生成记录，画一张图或做一张卡片就会出现在这里。</p>
          ) : (
            <ul className="flex flex-col gap-2" data-testid="history-list">
              {imageHistory.map((item) => (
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
                  <GlassButton
                    size="sm"
                    onClick={() => {
                      if (item.kind === 'generated') {
                        setMode('draw')
                        setPrompt(item.prompt)
                        onShowHistoryGenerated(item)
                      } else {
                        restoreCardHistory(item)
                      }
                    }}
                  >
                    打开
                  </GlassButton>
                  <GlassButton
                    size="sm"
                    className="!px-0 w-8 hover:text-red-500 dark:hover:text-red-400"
                    icon={<HugeiconsIcon icon={Delete02Icon} />}
                    aria-label="删除这条历史"
                    onClick={() => onRemoveImageHistory(item.id)}
                  >
                    <span className="sr-only">删除</span>
                  </GlassButton>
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
              <GlassButton
                size="sm"
                className="!px-0 w-8"
                icon={<HugeiconsIcon icon={Cancel01Icon} />}
                aria-label="关闭"
                data-testid="detail-close"
                onClick={closeDetail}
              >
                <span className="sr-only">关闭</span>
              </GlassButton>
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
                <GlassButton
                  size="md"
                  material="tinted"
                  className="min-w-0 flex-1 !shrink bg-violet-600 text-white"
                  data-testid="detail-use"
                  onClick={useDetailPrompt}
                >
                  用这个提示词
                </GlassButton>
                <GlassButton
                  size="md"
                  icon={<HugeiconsIcon icon={Copy01Icon} />}
                  iconPosition="start"
                  data-testid="detail-copy"
                  onClick={copyDetailPrompt}
                >
                  {detailCopied ? '已复制' : '复制提示词'}
                </GlassButton>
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
