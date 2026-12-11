/**
 * 学习页：侧边栏“学习”入口的主内容区。
 * 5 个子页签：助手 / 卡片 / 刷题 / 笔记 / 计划，默认进助手。
 * 数据全部存在浏览器 localStorage（与主聊天、做图历史同一个做法）。
 * 文案和示例内容只用中性学习内容，不出现情侣相关内容。
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  ArrowUp02Icon,
  BookOpen01Icon,
  Camera01Icon,
  Cancel01Icon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  Copy01Icon,
  Delete02Icon,
  Edit02Icon,
  File01Icon,
  Image01Icon,
  Note01Icon,
  PlusSignIcon,
  Quiz01Icon,
  Search01Icon,
  SparklesIcon,
  Target01Icon,
  ZapIcon,
} from '@hugeicons/core-free-icons'
import { GlassButton, GlassCard } from './liquid-glass'
import { Markdown } from './Markdown'
import {
  EFFORT_LEVELS,
  NotConfiguredError,
  messageToApi,
  streamServerChat,
  uid,
} from '../lib/chat'
import type {
  ApiMessage,
  ChatImage,
  ChatMessage,
  EffortLevel,
  QuotaInfo,
  ServerModelInfo,
} from '../lib/chat'
import { filesToAttachments, MAX_ATTACHMENTS } from '../lib/attachments'
import type { Attachment } from '../lib/attachments'
import {
  STUDY_DECKS_KEY,
  STUDY_DRAFT_KEY,
  STUDY_NOTES_KEY,
  STUDY_PLANS_KEY,
  STUDY_QUIZ_HISTORY_KEY,
  STUDY_SESSIONS_KEY,
  STUDY_TAB_KEY,
  STUDY_TUTOR_INSTRUCTION,
  assistantTitleFor,
  cardsPrompt,
  defaultDecks,
  defaultNotes,
  extractJsonArray,
  isValidCard,
  isValidQuizQuestion,
  loadJson,
  newAssistantSession,
  newFlashCard,
  newFlashDeck,
  newPlanTask,
  newStudyNote,
  newStudyPlan,
  organizePrompt,
  planProgress,
  quizPrompt,
  saveJson,
} from '../lib/study'
import type {
  FlashDeck,
  PlanTask,
  QuizAttempt,
  QuizQuestion,
  QuizResultItem,
  StudyAssistantSession,
  StudyNote,
  StudyPlan,
} from '../lib/study'

const inputCls =
  'w-full rounded-xl border border-black/10 bg-white/70 px-3 py-2 text-sm text-neutral-900 outline-none placeholder:text-neutral-400 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:border-white/10 dark:bg-white/10 dark:text-white'
const chipCls = (active: boolean) =>
  `shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs ${
    active
      ? 'bg-violet-600 font-medium text-white'
      : 'bg-black/5 text-neutral-700 hover:bg-black/10 dark:bg-white/10 dark:text-neutral-200 dark:hover:bg-white/15'
  }`
const cardCls =
  'rounded-2xl bg-white/55 px-4 py-3 dark:bg-black/30'

/** 思考等级三档文案：与主聊天同一套（低/中/高 → 轻度/中度/深度）。 */
const STUDY_EFFORT_LABELS: Record<EffortLevel, string> = {
  low: '轻度',
  medium: '中度',
  high: '深度',
}

/** 学习助手模型面板里的额度细条：与主聊天 QuotaBar 同一口径
 *  （真实数据，没有数据不显示），只做展示。 */
function StudyQuotaBar({ quota }: { quota: QuotaInfo | undefined }) {
  if (!quota) return null
  if (!quota.unlimited && (quota.remaining === null || quota.remaining === undefined)) {
    return null
  }
  const pct = quota.unlimited
    ? 100
    : Math.max(0, Math.min(100, quota.remaining ?? 0))
  const text = quota.unlimited
    ? '不限量'
    : `剩 ${Math.round(pct)}%${quota.display ? ` · ${quota.display}` : ''}`
  return (
    <span className="block w-full" title={text}>
      <span className="block h-1 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
        <span
          className="block h-full rounded-full bg-violet-500"
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="mt-1 block text-[11px] leading-4 text-neutral-500 dark:text-neutral-400">
        {text}
      </span>
    </span>
  )
}

/** 复制纯文本：剪贴板 API 不可用时用隐藏 textarea 兜底。 */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
      return true
    } catch {
      return false
    }
  }
}

/**
 * 单次 AI 调用（生成卡片 / 出题 / 整理笔记）：只发一条用户消息，
 * 用流式接口拿完整文本回来；失败时抛错，调用方显示“生成失败，
 * 请重试”。不新建服务端接口，复用 /api/chat。
 */
async function askAiOnce(
  modelId: string,
  prompt: string,
  signal: AbortSignal,
): Promise<string> {
  return streamServerChat(
    [{ role: 'user', content: prompt }],
    modelId,
    () => {},
    signal,
    {},
  )
}

/** 学习助手的人设只发给模型：拼在本次对话第一条用户消息前面，
 *  不写进本地对话记录，用户看不到这段设定。带图片时那条消息的
 *  content 是数组，就在最前面加一段文字 part。 */
function tutorHistory(api: ApiMessage[]): ApiMessage[] {
  const firstUser = api.findIndex((m) => m.role === 'user')
  if (firstUser < 0) return api
  const first = api[firstUser]
  if (typeof first.content === 'string') {
    api[firstUser] = {
      ...first,
      content: `${STUDY_TUTOR_INSTRUCTION}\n\n${first.content}`,
    }
  } else {
    api[firstUser] = {
      ...first,
      content: [{ type: 'text', text: STUDY_TUTOR_INSTRUCTION }, ...first.content],
    }
  }
  return api
}

// ---------- 1. 学习助手 ----------
function StudyAssistant({
  modelId,
  serverReady,
  serverModels,
  quotas,
  effort,
  onEffortChange,
  onSelectModel,
}: {
  modelId: string | null
  serverReady: boolean
  /** 服务端模型列表（模型面板用，与主聊天同一份）。 */
  serverModels: ServerModelInfo[]
  quotas: QuotaInfo[]
  /** 思考等级是全局的：与主聊天同一个值，面板里改完两边同步。 */
  effort: EffortLevel
  onEffortChange: (lv: EffortLevel) => void
  /** 切模型只改全局选择，主聊天同步用同一个选择。 */
  onSelectModel: (id: string) => void
}) {
  const [sessions, setSessions] = useState<StudyAssistantSession[]>(() =>
    loadJson<StudyAssistantSession[]>(STUDY_SESSIONS_KEY, []),
  )
  const [activeId, setActiveId] = useState<string | null>(
    () => loadJson<StudyAssistantSession[]>(STUDY_SESSIONS_KEY, [])[0]?.id ?? null,
  )
  const [input, setInput] = useState(
    () => loadJson<string>(STUDY_DRAFT_KEY, ''),
  )
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [copiedId, setCopiedId] = useState('')
  const copiedTimerRef = useRef<number | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  // 附件：复用主聊天同一条管线（filesToAttachments：图片压缩 1568px、
  // 文本 .txt/.md 拼入、一次最多 3 个）。只随请求转发，不存服务端。
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [dragOver, setDragOver] = useState(false)
  const dragCounterRef = useRef(0)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  // 传图片的 input：只接受图片，手机上点它会出相册入口；＋号菜单里
  // 的“图片”点它。原来的混合 input 留给菜单里的“文件”。
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const cameraInputRef = useRef<HTMLInputElement | null>(null)
  // ＋号上传选择菜单：和主聊天同一套做法（图片走相册、文件走混合入口）。
  const [plusMenuOpen, setPlusMenuOpen] = useState(false)
  const [plusMenuPos, setPlusMenuPos] = useState<{
    bottom: number
    left: number
  } | null>(null)
  // 模型面板：复用主聊天面板的做法——贴着触发器往上弹、不盖输入框、
  // 不出屏幕，点外面/Esc 收起。
  const [modelPanelOpen, setModelPanelOpen] = useState(false)
  const [listExpanded, setListExpanded] = useState(false)
  const [panelPos, setPanelPos] = useState<{
    top?: number
    bottom?: number
    left: number
    width: number
    maxHeight?: number
  } | null>(null)

  useEffect(() => {
    saveJson(STUDY_SESSIONS_KEY, sessions)
  }, [sessions])
  useEffect(() => {
    saveJson(STUDY_DRAFT_KEY, input)
  }, [input])
  useEffect(
    () => () => {
      abortRef.current?.abort()
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current)
    },
    [],
  )

  const activeSession = sessions.find((s) => s.id === activeId) ?? null
  const messages: ChatMessage[] = activeSession?.messages ?? []

  // 输入框随内容长高，160px 封顶再框内滚动。
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    const capped = Math.min(el.scrollHeight, 160)
    el.style.height = `${capped}px`
    el.style.overflowY = el.scrollHeight > 160 ? 'auto' : 'hidden'
  }, [input])

  // 新消息 / 流式输出时滚到最新一行。
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, sending, activeId])

  function updateSession(
    id: string,
    fn: (s: StudyAssistantSession) => StudyAssistantSession,
  ) {
    setSessions((prev) => prev.map((s) => (s.id === id ? fn(s) : s)))
  }

  function startNewSession() {
    const s = newAssistantSession()
    setSessions((prev) => [s, ...prev])
    setActiveId(s.id)
    setError('')
  }

  function deleteSession(id: string) {
    setSessions((prev) => {
      const rest = prev.filter((s) => s.id !== id)
      if (id === activeId) setActiveId(rest[0]?.id ?? null)
      return rest
    })
  }

  async function copyMessage(id: string, text: string) {
    if (!(await copyText(text))) return
    setCopiedId(id)
    if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current)
    copiedTimerRef.current = window.setTimeout(() => setCopiedId(''), 1500)
  }

  function stopGenerating() {
    abortRef.current?.abort()
  }

  /** 把一批文件转成待发附件；不支持、超大只报原因，不弹假成功。 */
  async function addFiles(list: FileList | File[]) {
    if (sending) return
    const files = Array.from(list)
    if (files.length === 0) return
    const { added, errors } = await filesToAttachments(files, attachments.length)
    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added])
    }
    setError(errors.length > 0 ? errors[0] : '')
  }

  function removeAttachment(id: string) {
    setAttachments((prev) => prev.filter((a) => a.id !== id))
  }

  function onDragEnter(e: React.DragEvent) {
    e.preventDefault()
    dragCounterRef.current += 1
    setDragOver(true)
  }

  function onDragOver(e: React.DragEvent) {
    e.preventDefault()
  }

  function onDragLeave(e: React.DragEvent) {
    e.preventDefault()
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1)
    if (dragCounterRef.current === 0) setDragOver(false)
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault()
    dragCounterRef.current = 0
    setDragOver(false)
    if (sending) return
    void addFiles(e.dataTransfer.files)
  }

  /** 剪贴板粘贴：有图片就当附件收下，文字照常粘贴进输入框。 */
  function onPaste(e: React.ClipboardEvent) {
    const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
      f.type.startsWith('image/'),
    )
    if (files.length === 0) return
    e.preventDefault()
    void addFiles(files)
  }

  const selectedLabel = modelId
    ? (serverModels.find((m) => m.id === modelId)?.label ?? '')
    : ''

  function quotaFor(model: string): QuotaInfo | undefined {
    const provider = model.split('/')[0]
    if (!provider) return undefined
    return quotas.find((q) => q.provider === provider)
  }

  // 模型下拉面板：打开时量可见触发器的位置，面板贴着触发器往上弹出
  // （触发器在输入卡片工具栏里、靠近屏幕底部，往下弹会盖住输入框、
  // 甚至出屏幕）。桌面和手机各渲染一个触发器（另一个 display:none），
  // 只量可见的那个；量按钮本身的矩形，不量父容器。
  const measureStudyPanel = () => {
    const btn = Array.from(
      document.querySelectorAll('button[data-testid="study-model-trigger"]'),
    ).find((b) => {
      const r = (b as HTMLElement).getBoundingClientRect()
      return r.width > 0 && r.height > 0
    }) as HTMLElement | undefined
    if (!btn) return null
    const rect = btn.getBoundingClientRect()
    let width = Math.min(416, window.innerWidth - 16)
    let left = Math.max(8, rect.left)
    // 右缘出屏时优先收窄面板宽度、左缘仍贴触发器；旧写法是左移面板
    // 保宽度，窄屏上（手机）面板左缘被夹到 8px、比触发器左偏 17px，
    // 看着就是歪的。触发器本身贴右缘、实在收无可收时才左移保宽度。
    if (left + width > window.innerWidth - 8) {
      const shrunk = window.innerWidth - left - 8
      if (shrunk >= 280) width = shrunk
      else left = Math.max(8, window.innerWidth - width - 8)
    }
    const above = rect.top - 16
    const below = window.innerHeight - rect.bottom - 16
    if (above >= 240 || above >= below) {
      return {
        bottom: window.innerHeight - rect.top + 8,
        left,
        width,
        maxHeight: Math.min(window.innerHeight * 0.7, above),
      }
    }
    return {
      top: rect.bottom + 8,
      left,
      width,
      maxHeight: Math.min(window.innerHeight * 0.7, below),
    }
  }

  // 打开面板前先量好位置再打开：面板第一帧就落在触发器上方，
  // 不会先在左上角闪一下再跳过去。
  const toggleStudyModelPanel = () => {
    if (!modelPanelOpen) {
      const pos = measureStudyPanel()
      if (pos) setPanelPos(pos)
    }
    setModelPanelOpen((v) => !v)
  }

  useEffect(() => {
    if (!modelPanelOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModelPanelOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modelPanelOpen])

  // ＋号上传选择菜单：量可见的＋号按钮位置，菜单贴着它往上弹（和模型
  // 面板同一套 fixed 定位做法）；桌面和手机各渲染一个＋号（另一个
  // display:none），只量可见的那个。
  const measureStudyPlusMenu = () => {
    const btn = Array.from(
      document.querySelectorAll('button[data-testid="study-attach-add"]'),
    ).find((b) => {
      const r = (b as HTMLElement).getBoundingClientRect()
      return r.width > 0 && r.height > 0
    }) as HTMLElement | undefined
    if (!btn) return null
    const rect = btn.getBoundingClientRect()
    return {
      bottom: window.innerHeight - rect.top + 8,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 200)),
    }
  }
  const toggleStudyPlusMenu = () => {
    if (!plusMenuOpen) {
      const pos = measureStudyPlusMenu()
      if (pos) setPlusMenuPos(pos)
    }
    setPlusMenuOpen((v) => !v)
  }

  useEffect(() => {
    if (!plusMenuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPlusMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [plusMenuOpen])

  // 面板打开期间跟随窗口大小变化重算位置。useLayoutEffect 在绘制前跑，
  // 面板不会先出现在错误位置再跳过去；量好位置之前面板不显示。
  useLayoutEffect(() => {
    if (!modelPanelOpen) {
      setPanelPos(null)
      return
    }
    const pos = measureStudyPanel()
    if (pos) setPanelPos(pos)
    const onResize = () => {
      const p = measureStudyPanel()
      if (p) setPanelPos(p)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [modelPanelOpen])

  async function send(text: string) {
    const q = text.trim()
    const atts = attachments
    if ((!q && atts.length === 0) || sending) return
    if (!serverReady || !modelId) {
      setError('管理员尚未接入模型')
      return
    }
    let session = activeSession
    if (!session) {
      session = newAssistantSession()
      const s0 = session
      setSessions((prev) => [s0, ...prev])
      setActiveId(s0.id)
    }
    const sessionId = session.id
    // 图片存缩略图进对话记录展示；文本文件只记文件名，内容只发这一次。
    const imageAtts = atts.filter(
      (a) => a.kind === 'image' && a.thumbUrl,
    )
    const textAtts = atts.filter((a) => a.kind === 'text')
    const userMsg: ChatMessage = {
      id: uid(),
      role: 'user',
      content: q,
      images:
        imageAtts.length > 0
          ? imageAtts.map((a) => ({ name: a.name, dataUrl: a.thumbUrl as string }))
          : undefined,
      files:
        textAtts.length > 0
          ? textAtts.map((a) => ({ name: a.name }))
          : undefined,
    }
    const assistantMsg: ChatMessage = { id: uid(), role: 'assistant', content: '' }
    updateSession(sessionId, (s) => ({
      ...s,
      title:
        s.messages.length === 0
          ? assistantTitleFor(q || atts[0]?.name || '')
          : s.title,
      messages: [...s.messages, userMsg, assistantMsg],
    }))
    setInput('')
    saveJson(STUDY_DRAFT_KEY, '')
    setAttachments([])
    setError('')
    setSending(true)
    // 发给模型的那条消息：文字后面拼上文本文件内容（标注文件名），
    // 图片用压缩后的全尺寸图；历史消息里的图片只用缩略图。
    const apiTextParts = [q]
    for (const a of textAtts) {
      apiTextParts.push(`\n\n[文件：${a.name}]\n${a.text ?? ''}`)
    }
    const apiText = apiTextParts.join('').trim()
    const fullImages: ChatImage[] = imageAtts
      .filter((a) => a.dataUrl)
      .map((a) => ({ name: a.name, dataUrl: a.dataUrl as string }))
    const apiHistory = tutorHistory(
      [...session.messages, userMsg].map((m) =>
        m.id === userMsg.id
          ? messageToApi({ ...m, content: apiText }, fullImages)
          : messageToApi(m),
      ),
    )
    const controller = new AbortController()
    abortRef.current = controller
    try {
      await streamServerChat(
        apiHistory,
        modelId,
        (delta) => {
          updateSession(sessionId, (s) => ({
            ...s,
            messages: s.messages.map((m) =>
              m.id === assistantMsg.id
                ? { ...m, content: m.content + delta }
                : m,
            ),
          }))
        },
        controller.signal,
        { effort },
      )
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      const msg =
        e instanceof NotConfiguredError
          ? '管理员尚未接入模型'
          : (e as Error).message || '调用失败，请稍后再试'
      setError(msg)
      updateSession(sessionId, (s) => ({
        ...s,
        messages: s.messages.map((m) =>
          m.id === assistantMsg.id
            ? { ...m, content: `调用失败：${msg}。请稍后再试。` }
            : m,
        ),
      }))
    } finally {
      setSending(false)
      abortRef.current = null
    }
  }

  const canSend = serverReady && modelId !== null

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col gap-3"
      data-testid="study-assistant"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* 对话切换：下拉选对话 + 新对话 + 删除当前对话 */}
      <div className="flex items-center gap-2">
        <select
          value={activeId ?? ''}
          onChange={(e) => setActiveId(e.target.value || null)}
          aria-label="选择学习对话"
          data-testid="study-session-select"
          className="min-w-0 flex-1 cursor-pointer rounded-xl border border-black/10 bg-white/70 px-3 py-2 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:border-white/10 dark:bg-white/10 dark:text-white"
        >
          {sessions.length === 0 && <option value="">新的学习对话</option>}
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
        <GlassButton
          size="sm"
          icon={<HugeiconsIcon icon={PlusSignIcon} />}
          onClick={startNewSession}
          aria-label="新建学习对话"
          data-testid="study-session-new"
        >
          新对话
        </GlassButton>
        <GlassButton
          size="sm"
          icon={<HugeiconsIcon icon={Delete02Icon} />}
          onClick={() => activeId && deleteSession(activeId)}
          disabled={!activeId}
          aria-label="删除当前学习对话"
          data-testid="study-session-delete"
        >
          删除
        </GlassButton>
      </div>

      <div
        ref={scrollRef}
        data-testid="study-assistant-messages"
        className="nice-scroll min-h-0 flex-1 overflow-y-auto rounded-2xl bg-white/40 p-3 dark:bg-black/20"
      >
        {messages.length === 0 ? (
          <div className="flex min-h-full flex-col items-center justify-center gap-4 py-8 text-center">
            <span className="flex items-center justify-center text-violet-500 dark:text-violet-400">
              <HugeiconsIcon icon={SparklesIcon} size={48} />
            </span>
            <p className="text-[15px] font-medium text-neutral-900 dark:text-white">
              我是你的学习助手，有不会的题、想弄懂的概念，直接问我
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {['讲讲二次函数', '怎么背英语单词更牢', '帮我出 5 道数学题'].map(
                (s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setInput(s)}
                    className="cursor-pointer rounded-full bg-black/5 px-3 py-1.5 text-xs text-neutral-700 hover:bg-black/10 dark:bg-white/10 dark:text-neutral-200"
                  >
                    {s}
                  </button>
                ),
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {messages.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="flex justify-end">
                  <GlassCard
                    material="tinted"
                    className="max-w-[85%] bg-violet-600 px-4 py-3 text-white"
                  >
                    {m.images && m.images.length > 0 && (
                      <span className="mb-2 flex flex-wrap gap-2">
                        {m.images.map((img) => (
                          <img
                            key={img.name}
                            src={img.dataUrl}
                            alt={img.name}
                            className="max-h-40 max-w-full rounded-xl object-cover"
                          />
                        ))}
                      </span>
                    )}
                    {m.files && m.files.length > 0 && (
                      <span className="mb-2 flex flex-wrap gap-2">
                        {m.files.map((f) => (
                          <span
                            key={f.name}
                            className="rounded-full bg-white/20 px-2 py-0.5 text-xs text-white"
                          >
                            {f.name}
                          </span>
                        ))}
                      </span>
                    )}
                    {m.content !== '' && <Markdown content={m.content} />}
                  </GlassCard>
                </div>
              ) : (
                <div key={m.id} className="flex gap-2">
                  <span className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-full bg-violet-600/15 text-violet-700 dark:bg-white/15 dark:text-violet-200">
                    <HugeiconsIcon icon={SparklesIcon} />
                  </span>
                  <div className="min-w-0 flex-1 rounded-2xl bg-white/55 px-4 py-3 dark:bg-black/30">
                    {m.content !== '' ? (
                      <Markdown content={m.content} />
                    ) : (
                      <p className="whitespace-pre-wrap break-words text-[15px] leading-7 text-neutral-800 dark:text-neutral-100">
                        {sending ? '正在思考…' : ''}
                      </p>
                    )}
                    {m.content !== '' &&
                      !(sending && m.id === messages[messages.length - 1]?.id) && (
                        <div className="mt-1 flex justify-end">
                          <button
                            type="button"
                            aria-label="复制这条回答"
                            onClick={() => void copyMessage(m.id, m.content)}
                            className="flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-xs text-neutral-500 outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:text-neutral-400 dark:hover:bg-white/10"
                          >
                            <HugeiconsIcon
                              icon={copiedId === m.id ? CheckIcon : Copy01Icon}
                            />
                            {copiedId === m.id ? '已复制' : '复制'}
                          </button>
                        </div>
                      )}
                  </div>
                </div>
              ),
            )}
          </div>
        )}
      </div>

      {dragOver && !sending && (
        <div
          data-testid="study-drag-overlay"
          className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center border-2 border-dashed border-violet-500 bg-violet-500/10"
        >
          <p className="rounded-full bg-violet-600 px-4 py-2 text-base font-medium text-white">
            松手上传文件
          </p>
        </div>
      )}

      <GlassCard live className="p-2">
        {attachments.length > 0 && (
          <div
            className="mb-2 flex flex-wrap gap-2 px-1 pt-1"
            data-testid="study-attachments"
          >
            {attachments.map((a) => (
              <span
                key={a.id}
                className="relative flex items-center gap-1.5 rounded-xl border border-black/10 bg-white/70 py-1 pl-1.5 pr-1 text-xs text-neutral-800 dark:border-white/10 dark:bg-white/10 dark:text-neutral-100"
              >
                {a.kind === 'image' && a.thumbUrl ? (
                  <img
                    src={a.thumbUrl}
                    alt={a.name}
                    className="h-11 w-11 rounded-lg object-cover"
                  />
                ) : (
                  <span className="max-w-40 truncate px-1">{a.name}</span>
                )}
                {a.kind === 'image' && (
                  <span className="max-w-24 truncate">{a.name}</span>
                )}
                <button
                  type="button"
                  aria-label={`去掉附件 ${a.name}`}
                  onClick={() => removeAttachment(a.id)}
                  className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full bg-black/10 text-neutral-600 outline-none hover:bg-black/20 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:bg-white/15 dark:text-neutral-200"
                >
                  <HugeiconsIcon icon={Cancel01Icon} />
                </button>
              </span>
            ))}
            <span className="self-center text-xs text-neutral-500 dark:text-neutral-400">
              {attachments.length}/{MAX_ATTACHMENTS}
            </span>
          </div>
        )}
        {/* 工具栏：模型 pill + 上传 + 拍照（与主聊天同一套做法）。 */}
        <div className="flex items-center gap-2 px-1 pb-1 pt-1">
          {serverReady && modelId ? (
            <GlassButton
              size="sm"
              className="min-w-0 max-w-56 !shrink overflow-hidden !px-3 [&_[data-glass-in]]:min-w-0"
              aria-label="学习助手选择模型"
              aria-expanded={modelPanelOpen}
              aria-haspopup="dialog"
              icon={<HugeiconsIcon icon={ChevronDownIcon} />}
              iconPosition="end"
              onClick={toggleStudyModelPanel}
              data-testid="study-model-trigger"
            >
              <span className="min-w-0 truncate">{`${selectedLabel} ${STUDY_EFFORT_LABELS[effort]}`}</span>
            </GlassButton>
          ) : (
            <span className="min-w-0 max-w-56 shrink-0 truncate px-1 text-[13px] text-neutral-500 dark:text-neutral-400">
              {serverReady ? '尚未接入模型' : '正在确认…'}
            </span>
          )}
          <span className="flex-1" />
          <GlassButton
            size="sm"
            className="shrink-0 !px-0 w-8"
            icon={<HugeiconsIcon icon={PlusSignIcon} />}
            aria-label="添加附件"
            aria-expanded={plusMenuOpen}
            aria-haspopup="menu"
            title="添加附件"
            disabled={sending}
            onClick={toggleStudyPlusMenu}
            data-testid="study-attach-add"
          >
            <span className="sr-only">添加附件</span>
          </GlassButton>
          <GlassButton
            size="sm"
            className="shrink-0 !px-0 w-8"
            icon={<HugeiconsIcon icon={Camera01Icon} />}
            aria-label="拍照上传"
            title="拍照上传"
            disabled={sending}
            onClick={() => cameraInputRef.current?.click()}
            data-testid="study-camera-add"
          >
            <span className="sr-only">拍照上传</span>
          </GlassButton>
        </div>
        <div className="flex items-end gap-3 px-1 pb-1 pt-1">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.shiftKey) return
              e.preventDefault()
              void send(input)
            }}
            placeholder={
              canSend ? '问学习助手…' : '管理员尚未接入模型'
            }
            aria-label="问学习助手"
            onPaste={onPaste}
            data-testid="study-assistant-input"
            rows={2}
            disabled={!canSend}
            className="nice-scroll min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-[15px] text-neutral-900 outline-none placeholder:text-neutral-400 disabled:opacity-50 dark:text-white"
          />
          {sending ? (
            <GlassButton
              size="lg"
              material="tinted"
              className="shrink-0 !px-0 w-12 bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
              icon={<HugeiconsIcon icon={Cancel01Icon} />}
              aria-label="停止"
              title="停止"
              onClick={stopGenerating}
            >
              <span className="sr-only">停止</span>
            </GlassButton>
          ) : (
            <GlassButton
              size="lg"
              material="tinted"
              className="shrink-0 !px-0 w-12 bg-violet-600 text-white"
              icon={<HugeiconsIcon icon={ArrowUp02Icon} />}
              aria-label="发送"
              title="发送"
              disabled={!canSend || (!input.trim() && attachments.length === 0)}
              onClick={() => void send(input)}
              data-testid="study-assistant-send"
            >
              <span className="sr-only">发送</span>
            </GlassButton>
          )}
        </div>
      </GlassCard>
      {/* 附件的文件选择框（＋号）与拍照框：桌面和手机各一份实例，
          各自的按钮点各自的框；同一个文件/同一张照片下次还能再选。 */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif,.txt,.md"
        aria-label="选择要上传的文件"
        className="hidden"
        data-testid="study-file-input"
        onChange={(e) => {
          void addFiles(e.target.files ?? [])
          e.target.value = ''
        }}
      />
      {/* 传图片的 input：只接受图片，手机上点它会出相册入口；＋号菜单里
          的“图片”点它。原来的混合 input 留给菜单里的“文件”。 */}
      <input
        ref={imageInputRef}
        type="file"
        multiple
        accept="image/*"
        aria-label="选择要上传的图片"
        className="hidden"
        data-testid="study-image-input"
        onChange={(e) => {
          void addFiles(e.target.files ?? [])
          e.target.value = ''
        }}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="拍照上传"
        className="hidden"
        data-testid="study-camera-input"
        onChange={(e) => {
          void addFiles(e.target.files ?? [])
          e.target.value = ''
        }}
      />

      {/* ＋号上传选择菜单：贴着＋号往上弹（和模型面板同一套 fixed 定位），
          点外面/Esc 收起；“图片”走 image-only input（手机出相册），
          “文件”走原来那个图片+文本混合 input。 */}
      {plusMenuOpen && (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            aria-label="关闭上传选择"
            className="absolute inset-0 cursor-pointer"
            onClick={() => setPlusMenuOpen(false)}
          />
          <div
            role="menu"
            aria-label="选择上传内容"
            className="absolute"
            style={
              plusMenuPos
                ? { bottom: plusMenuPos.bottom, left: plusMenuPos.left, width: 192 }
                : { bottom: 120, left: 8, width: 192 }
            }
          >
            <GlassCard live className="p-1.5">
              <button
                type="button"
                role="menuitem"
                aria-label="上传图片"
                onClick={() => {
                  setPlusMenuOpen(false)
                  imageInputRef.current?.click()
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:hover:bg-white/10"
              >
                <span className="flex size-6 shrink-0 items-center justify-center text-violet-600 dark:text-violet-300">
                  <HugeiconsIcon icon={Image01Icon} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium text-neutral-900 dark:text-white">
                    图片
                  </span>
                  <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                    从相册选择
                  </span>
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                aria-label="上传文件"
                onClick={() => {
                  setPlusMenuOpen(false)
                  fileInputRef.current?.click()
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:hover:bg-white/10"
              >
                <span className="flex size-6 shrink-0 items-center justify-center text-violet-600 dark:text-violet-300">
                  <HugeiconsIcon icon={File01Icon} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium text-neutral-900 dark:text-white">
                    文件
                  </span>
                  <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                    图片、.txt、.md 文档
                  </span>
                </span>
              </button>
            </GlassCard>
          </div>
        </div>
      )}

      {/* 模型下拉面板：点输入卡片工具栏里的模型 pill 拉出，往上弹，
          列服务端配好的模型；切模型只改全局选择，主聊天同步用。 */}
      {modelPanelOpen && serverReady && modelId && (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            aria-label="关闭模型选择"
            className="absolute inset-0 cursor-pointer"
            onClick={() => setModelPanelOpen(false)}
          />
          <div
            role="dialog"
            aria-label="选择模型"
            data-testid="study-model-panel"
            className={panelPos ? 'absolute' : 'invisible absolute'}
            style={
              panelPos
                ? {
                    ...(panelPos.top !== undefined
                      ? { top: panelPos.top }
                      : { bottom: panelPos.bottom }),
                    left: panelPos.left,
                    width: panelPos.width,
                    ...(panelPos.maxHeight
                      ? { maxHeight: panelPos.maxHeight }
                      : {}),
                  }
                : {
                    bottom: 120,
                    left: 8,
                    width: 'min(26rem, calc(100vw - 2rem))',
                  }
            }
          >
            <GlassCard live className="flex max-h-[70vh] flex-col p-2">
              <div className="nice-scroll min-h-0 overflow-y-auto">
                <button
                  type="button"
                  aria-label="展开或收起模型列表"
                  aria-expanded={listExpanded}
                  onClick={() => setListExpanded((v) => !v)}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-2xl px-3 py-3 text-left outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:hover:bg-white/10"
                  data-testid="study-model-current"
                >
                  <span className="flex size-6 shrink-0 items-center justify-center text-violet-600 dark:text-violet-300">
                    <HugeiconsIcon icon={ZapIcon} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-neutral-900 dark:text-white">
                    {selectedLabel}
                  </span>
                  <span className="shrink-0 rounded-lg bg-black/5 px-2 py-1 text-[13px] leading-4 text-neutral-600 dark:bg-white/10 dark:text-neutral-300">
                    {STUDY_EFFORT_LABELS[effort]}
                  </span>
                  <span
                    className={`flex shrink-0 text-neutral-400 transition-transform ${listExpanded ? 'rotate-90' : ''}`}
                  >
                    <HugeiconsIcon icon={ChevronRightIcon} />
                  </span>
                </button>

                <div className="px-3 pb-1 pt-2">
                  <div className="relative">
                    <span
                      aria-hidden
                      className="pointer-events-none absolute left-[10px] top-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-neutral-400/80"
                    />
                    <span
                      aria-hidden
                      className="pointer-events-none absolute left-1/2 top-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-neutral-400/80"
                    />
                    <span
                      aria-hidden
                      className="pointer-events-none absolute right-[10px] top-1/2 size-1 translate-x-1/2 -translate-y-1/2 rounded-full bg-neutral-400/80"
                    />
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={1}
                      value={EFFORT_LEVELS.indexOf(effort)}
                      onChange={(e) => {
                        const next = EFFORT_LEVELS[Number(e.target.value)]
                        if (next) onEffortChange(next)
                      }}
                      aria-label="思考等级"
                      className="effort-slider relative w-full"
                      style={
                        {
                          '--effort-pct': `${(EFFORT_LEVELS.indexOf(effort) / 2) * 100}%`,
                        } as CSSProperties
                      }
                    />
                  </div>
                  <div className="mt-1 flex justify-between">
                    {EFFORT_LEVELS.map((lv) => (
                      <button
                        key={lv}
                        type="button"
                        aria-label={`思考等级${STUDY_EFFORT_LABELS[lv]}`}
                        aria-pressed={effort === lv}
                        onClick={() => onEffortChange(lv)}
                        className={`text-[11px] leading-4 ${effort === lv ? 'font-medium text-neutral-900 dark:text-white' : 'text-neutral-500 dark:text-neutral-400'}`}
                      >
                        {STUDY_EFFORT_LABELS[lv]}
                      </button>
                    ))}
                  </div>
                </div>

                {listExpanded && (
                  <div className="mt-1 border-t border-black/5 pt-1 dark:border-white/10">
                    {serverModels.map((m) => {
                      const selected = m.id === modelId
                      return (
                        <button
                          key={m.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={selected}
                          data-testid="study-model-option"
                          onClick={() => {
                            onSelectModel(m.id)
                            setModelPanelOpen(false)
                          }}
                          className="flex w-full cursor-pointer items-center gap-3 rounded-2xl px-3 py-3 text-left outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:hover:bg-white/10"
                        >
                          <span className="flex w-5 shrink-0 justify-center text-violet-600 dark:text-violet-300">
                            {selected ? <HugeiconsIcon icon={CheckIcon} /> : null}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-medium text-neutral-900 dark:text-white">
                              {m.label}
                            </span>
                            <span className="mt-1.5 block">
                              <StudyQuotaBar quota={quotaFor(m.model ?? m.id)} />
                            </span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </GlassCard>
          </div>
        </div>
      )}
      {error && (
        <p className="text-center text-xs text-red-600 dark:text-red-400">{error}</p>
      )}
      {!canSend && (
        <p className="text-center text-xs text-neutral-500 dark:text-neutral-400">
          学习助手需要先接入模型
        </p>
      )}
    </div>
  )
}

// ---------- 2. 单词卡片 ----------
function FlashCards({
  modelId,
  serverReady,
}: {
  modelId: string | null
  serverReady: boolean
}) {
  const [decks, setDecks] = useState<FlashDeck[]>(() => {
    try {
      const raw = localStorage.getItem(STUDY_DECKS_KEY)
      if (raw === null) {
        const d = defaultDecks()
        saveJson(STUDY_DECKS_KEY, d)
        return d
      }
      const parsed = JSON.parse(raw) as FlashDeck[]
      return Array.isArray(parsed) ? parsed : defaultDecks()
    } catch {
      return defaultDecks()
    }
  })
  const [activeDeckId, setActiveDeckId] = useState<string | null>(
    () => decks[0]?.id ?? null,
  )
  const [newDeckTitle, setNewDeckTitle] = useState('')
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editFront, setEditFront] = useState('')
  const [editBack, setEditBack] = useState('')
  const [genTopic, setGenTopic] = useState('')
  const [genCount, setGenCount] = useState(5)
  const [generating, setGenerating] = useState(false)
  const [genError, setGenError] = useState('')
  const genAbortRef = useRef<AbortController | null>(null)
  // 复习状态：按顺序一张一张过，认识/不认识记进度。
  const [review, setReview] = useState<{
    deckId: string
    index: number
    flipped: boolean
    known: number
    unknown: number
  } | null>(null)

  useEffect(() => {
    saveJson(STUDY_DECKS_KEY, decks)
  }, [decks])
  useEffect(
    () => () => {
      genAbortRef.current?.abort()
    },
    [],
  )

  const activeDeck = decks.find((d) => d.id === activeDeckId) ?? null

  function addDeck() {
    const title = newDeckTitle.trim()
    if (!title) return
    const d = newFlashDeck(title)
    setDecks((prev) => [...prev, d])
    setActiveDeckId(d.id)
    setNewDeckTitle('')
  }

  function deleteDeck(id: string) {
    setDecks((prev) => {
      const rest = prev.filter((d) => d.id !== id)
      if (id === activeDeckId) setActiveDeckId(rest[0]?.id ?? null)
      return rest
    })
    if (review?.deckId === id) setReview(null)
  }

  function addCard() {
    const f = front.trim()
    const b = back.trim()
    if (!f || !b || !activeDeck) return
    const card = newFlashCard(f, b)
    setDecks((prev) =>
      prev.map((d) =>
        d.id === activeDeck.id ? { ...d, cards: [...d.cards, card] } : d,
      ),
    )
    setFront('')
    setBack('')
  }

  function deleteCard(cardId: string) {
    if (!activeDeck) return
    setDecks((prev) =>
      prev.map((d) =>
        d.id === activeDeck.id
          ? { ...d, cards: d.cards.filter((c) => c.id !== cardId) }
          : d,
      ),
    )
  }

  function saveEditCard(cardId: string) {
    const f = editFront.trim()
    const b = editBack.trim()
    if (!f || !b || !activeDeck) return
    setDecks((prev) =>
      prev.map((d) =>
        d.id === activeDeck.id
          ? {
              ...d,
              cards: d.cards.map((c) =>
                c.id === cardId ? { ...c, front: f, back: b } : c,
              ),
            }
          : d,
      ),
    )
    setEditingId(null)
  }

  async function generateCards() {
    const topic = genTopic.trim()
    if (!topic || generating || !modelId || !serverReady) return
    setGenerating(true)
    setGenError('')
    const controller = new AbortController()
    genAbortRef.current = controller
    try {
      const text = await askAiOnce(
        modelId,
        cardsPrompt(topic, genCount),
        controller.signal,
      )
      const parsed = extractJsonArray(text)
      const valid = Array.isArray(parsed)
        ? parsed.filter(isValidCard)
        : []
      if (valid.length === 0) {
        setGenError('生成失败，请重试')
        return
      }
      const deck = newFlashDeck(
        `AI 生成：${topic}`,
        valid.map((c) => newFlashCard(c.front, c.back)),
      )
      setDecks((prev) => [...prev, deck])
      setActiveDeckId(deck.id)
      setGenTopic('')
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      setGenError('生成失败，请重试')
    } finally {
      setGenerating(false)
      genAbortRef.current = null
    }
  }

  // 复习进行中
  if (review) {
    const deck = decks.find((d) => d.id === review.deckId)
    const total = deck?.cards.length ?? 0
    const finished = review.index >= total
    const card = !finished && deck ? deck.cards[review.index] : null
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-4" data-testid="flash-review">
        <div className="flex items-center gap-2">
          <h3 className="min-w-0 flex-1 truncate text-base font-semibold text-neutral-900 dark:text-white">
            复习：{deck?.title ?? ''}
          </h3>
          <GlassButton
            size="sm"
            onClick={() => setReview(null)}
            data-testid="flash-review-exit"
          >
            退出复习
          </GlassButton>
        </div>
        {finished ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-lg font-semibold text-neutral-900 dark:text-white">
              本轮复习完成
            </p>
            <p className="text-sm text-neutral-600 dark:text-neutral-300" data-testid="flash-review-summary">
              已掌握 {review.known} 张 · 不认识 {review.unknown} 张 · 共 {total} 张
            </p>
            <div className="flex gap-2">
              <GlassButton
                size="md"
                material="tinted"
                className="bg-violet-600 text-white"
                onClick={() =>
                  setReview({
                    deckId: review.deckId,
                    index: 0,
                    flipped: false,
                    known: 0,
                    unknown: 0,
                  })
                }
                data-testid="flash-review-again"
              >
                再来一次
              </GlassButton>
              <GlassButton size="md" onClick={() => setReview(null)}>
                回卡组
              </GlassButton>
            </div>
          </div>
        ) : (
          <>
            <p className="text-sm text-neutral-500 dark:text-neutral-400" data-testid="flash-review-progress">
              第 {review.index + 1} / {total} 张 · 已掌握 {review.known} 张
            </p>
            <button
              type="button"
              onClick={() => setReview((r) => (r ? { ...r, flipped: !r.flipped } : r))}
              data-testid="flash-review-card"
              className="flex min-h-48 cursor-pointer flex-col items-center justify-center gap-2 rounded-3xl bg-white/55 px-6 py-10 text-center outline-none hover:bg-white/80 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:bg-black/30"
            >
              <span className="break-words text-2xl font-semibold text-neutral-900 dark:text-white">
                {review.flipped ? card?.back : card?.front}
              </span>
              <span className="text-xs text-neutral-500 dark:text-neutral-400">
                {review.flipped ? '背面 · 点一下看正面' : '正面 · 点一下看背面'}
              </span>
            </button>
            <div className="flex gap-2">
              <GlassButton
                size="md"
                material="tinted"
                className="flex-1 bg-violet-600 text-white"
                onClick={() =>
                  setReview((r) =>
                    r ? { ...r, index: r.index + 1, flipped: false, known: r.known + 1 } : r,
                  )
                }
                data-testid="flash-review-known"
              >
                认识
              </GlassButton>
              <GlassButton
                size="md"
                className="flex-1"
                onClick={() =>
                  setReview((r) =>
                    r ? { ...r, index: r.index + 1, flipped: false, unknown: r.unknown + 1 } : r,
                  )
                }
                data-testid="flash-review-unknown"
              >
                不认识
              </GlassButton>
            </div>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4" data-testid="flash-cards">
      {/* 卡组切换 */}
      <div className="flex gap-2 overflow-x-auto pb-1" data-testid="flash-deck-chips">
        {decks.map((d) => (
          <button
            key={d.id}
            type="button"
            className={chipCls(d.id === activeDeckId)}
            onClick={() => setActiveDeckId(d.id)}
          >
            {d.title} {d.cards.length}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          value={newDeckTitle}
          onChange={(e) => setNewDeckTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') addDeck()
          }}
          placeholder="新建卡组名字，比如：数学公式"
          aria-label="新建卡组名字"
          data-testid="flash-new-deck-input"
          className={inputCls}
        />
        <GlassButton
          size="md"
          material="tinted"
          className="shrink-0 bg-violet-600 text-white"
          onClick={addDeck}
          disabled={!newDeckTitle.trim()}
          data-testid="flash-new-deck-add"
        >
          新建卡组
        </GlassButton>
      </div>

      {/* AI 生成卡片 */}
      <div className={cardCls}>
        <p className="mb-2 text-sm font-medium text-neutral-900 dark:text-white">
          AI 生成卡片
        </p>
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            <input
              value={genTopic}
              onChange={(e) => setGenTopic(e.target.value)}
              placeholder="输入一个主题或一串词，比如：动物、过去式动词"
              aria-label="生成卡片的主题"
              data-testid="flash-gen-topic"
              className={inputCls}
            />
            <select
              value={genCount}
              onChange={(e) => setGenCount(Number(e.target.value))}
              aria-label="生成卡片数量"
              data-testid="flash-gen-count"
              className="shrink-0 cursor-pointer rounded-xl border border-black/10 bg-white/70 px-2 py-2 text-sm text-neutral-900 outline-none dark:border-white/10 dark:bg-white/10 dark:text-white"
            >
              {[3, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {n} 张
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <GlassButton
              size="md"
              material="tinted"
              className="bg-violet-600 text-white"
              onClick={() => void generateCards()}
              disabled={!genTopic.trim() || generating || !serverReady || !modelId}
              data-testid="flash-gen-start"
            >
              {generating ? '生成中…' : '生成卡片'}
            </GlassButton>
            {!serverReady && (
              <span className="text-xs text-neutral-500 dark:text-neutral-400">
                需要先接入模型
              </span>
            )}
            {genError && (
              <span className="text-xs text-red-600 dark:text-red-400">{genError}</span>
            )}
          </div>
        </div>
      </div>

      {/* 当前卡组 */}
      {activeDeck ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="flex items-center gap-2">
            <h3 className="min-w-0 flex-1 truncate text-base font-semibold text-neutral-900 dark:text-white">
              {activeDeck.title}
              <span className="font-normal text-neutral-500 dark:text-neutral-400">
                （{activeDeck.cards.length} 张）
              </span>
            </h3>
            <GlassButton
              size="sm"
              material="tinted"
              className="shrink-0 bg-violet-600 text-white"
              onClick={() =>
                setReview({
                  deckId: activeDeck.id,
                  index: 0,
                  flipped: false,
                  known: 0,
                  unknown: 0,
                })
              }
              disabled={activeDeck.cards.length === 0}
              data-testid="flash-start-review"
            >
              开始复习
            </GlassButton>
            <GlassButton
              size="sm"
              icon={<HugeiconsIcon icon={Delete02Icon} />}
              onClick={() => deleteDeck(activeDeck.id)}
              aria-label={`删除卡组 ${activeDeck.title}`}
              data-testid="flash-delete-deck"
            >
              删除卡组
            </GlassButton>
          </div>
          <div className="flex gap-2">
            <input
              value={front}
              onChange={(e) => setFront(e.target.value)}
              placeholder="正面（词或短语）"
              aria-label="卡片正面"
              data-testid="flash-new-front"
              className={inputCls}
            />
            <input
              value={back}
              onChange={(e) => setBack(e.target.value)}
              placeholder="背面（意思）"
              aria-label="卡片背面"
              data-testid="flash-new-back"
              className={inputCls}
            />
            <GlassButton
              size="md"
              material="tinted"
              className="shrink-0 bg-violet-600 text-white"
              onClick={addCard}
              disabled={!front.trim() || !back.trim()}
              data-testid="flash-add-card"
            >
              添加
            </GlassButton>
          </div>
          {activeDeck.cards.length === 0 ? (
            <p className="text-sm text-neutral-500 dark:text-neutral-400">
              这个卡组还是空的，先加一张卡片吧。
            </p>
          ) : (
            <ul className="flex flex-col gap-2" data-testid="flash-card-list">
              {activeDeck.cards.map((c) => (
                <li key={c.id} className={cardCls}>
                  {editingId === c.id ? (
                    <div className="flex flex-col gap-2">
                      <input
                        value={editFront}
                        onChange={(e) => setEditFront(e.target.value)}
                        aria-label="编辑卡片正面"
                        className={inputCls}
                      />
                      <input
                        value={editBack}
                        onChange={(e) => setEditBack(e.target.value)}
                        aria-label="编辑卡片背面"
                        className={inputCls}
                      />
                      <div className="flex gap-2">
                        <GlassButton
                          size="sm"
                          material="tinted"
                          className="bg-violet-600 text-white"
                          onClick={() => saveEditCard(c.id)}
                        >
                          保存
                        </GlassButton>
                        <GlassButton size="sm" onClick={() => setEditingId(null)}>
                          取消
                        </GlassButton>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-neutral-900 dark:text-white">
                          {c.front}
                        </span>
                        <span className="block truncate text-sm text-neutral-500 dark:text-neutral-400">
                          {c.back}
                        </span>
                      </span>
                      <button
                        type="button"
                        aria-label={`编辑卡片 ${c.front}`}
                        onClick={() => {
                          setEditingId(c.id)
                          setEditFront(c.front)
                          setEditBack(c.back)
                        }}
                        className="shrink-0 cursor-pointer rounded-full p-2 text-neutral-400 hover:bg-black/10 hover:text-neutral-700 dark:hover:bg-white/10 dark:hover:text-neutral-200"
                      >
                        <HugeiconsIcon icon={Edit02Icon} />
                      </button>
                      <button
                        type="button"
                        aria-label={`删除卡片 ${c.front}`}
                        data-testid={`flash-delete-card-${c.id}`}
                        onClick={() => deleteCard(c.id)}
                        className="shrink-0 cursor-pointer rounded-full p-2 text-neutral-400 hover:bg-black/10 hover:text-red-500 dark:hover:bg-white/10"
                      >
                        <HugeiconsIcon icon={Delete02Icon} />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className="text-sm text-neutral-500 dark:text-neutral-400">
          还没有卡组，先新建一个吧。
        </p>
      )}
    </div>
  )
}

// ---------- 3. 刷题 ----------
function QuizPractice({
  modelId,
  serverReady,
}: {
  modelId: string | null
  serverReady: boolean
}) {
  const [topic, setTopic] = useState('')
  const [count, setCount] = useState(5)
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null)
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<number | null>(null)
  const [answers, setAnswers] = useState<number[]>([])
  const [phase, setPhase] = useState<'setup' | 'doing' | 'done'>('setup')
  const [generating, setGenerating] = useState(false)
  const [genError, setGenError] = useState('')
  const genAbortRef = useRef<AbortController | null>(null)
  const [history, setHistory] = useState<QuizAttempt[]>(() =>
    loadJson<QuizAttempt[]>(STUDY_QUIZ_HISTORY_KEY, []),
  )

  useEffect(() => {
    saveJson(STUDY_QUIZ_HISTORY_KEY, history)
  }, [history])
  useEffect(
    () => () => {
      genAbortRef.current?.abort()
    },
    [],
  )

  async function generateQuiz() {
    const t = topic.trim()
    const n = Math.max(1, Math.min(10, count || 5))
    if (!t || generating || !modelId || !serverReady) return
    setGenerating(true)
    setGenError('')
    setQuestions(null)
    const controller = new AbortController()
    genAbortRef.current = controller
    try {
      const text = await askAiOnce(modelId, quizPrompt(t, n), controller.signal)
      const parsed = extractJsonArray(text)
      const valid = Array.isArray(parsed)
        ? (parsed.filter(isValidQuizQuestion) as QuizQuestion[])
        : []
      if (valid.length === 0) {
        setGenError('生成失败，请重试')
        return
      }
      setQuestions(valid)
      setIndex(0)
      setSelected(null)
      setAnswers([])
      setPhase('doing')
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      setGenError('生成失败，请重试')
    } finally {
      setGenerating(false)
      genAbortRef.current = null
    }
  }

  function chooseOption(opt: number) {
    if (selected !== null || !questions) return
    setSelected(opt)
    setAnswers((prev) => {
      const next = [...prev]
      next[index] = opt
      return next
    })
  }

  function nextQuestion() {
    if (!questions) return
    if (index + 1 >= questions.length) {
      finishQuiz()
      return
    }
    setIndex((i) => i + 1)
    setSelected(null)
  }

  function finishQuiz() {
    if (!questions) return
    const results: QuizResultItem[] = questions.map((q, i) => ({
      ...q,
      userAnswer: answers[i] ?? -1,
    }))
    const score = results.filter((r) => r.userAnswer === r.answer).length
    const attempt: QuizAttempt = {
      id: uid(),
      topic: topic.trim(),
      createdAt: Date.now(),
      score,
      total: questions.length,
      results,
    }
    setHistory((prev) => [attempt, ...prev].slice(0, 5))
    setPhase('done')
  }

  const current = questions?.[index] ?? null
  const score =
    phase === 'done' && questions
      ? questions.filter((q, i) => answers[i] === q.answer).length
      : 0
  const wrongList =
    phase === 'done' && questions
      ? questions
          .map((q, i) => ({ ...q, userAnswer: answers[i] ?? -1 }))
          .filter((r) => r.userAnswer !== r.answer)
      : []

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4" data-testid="quiz-practice">
      {phase === 'setup' && (
        <>
          <div className={cardCls}>
            <p className="mb-2 text-sm font-medium text-neutral-900 dark:text-white">
              出题
            </p>
            <div className="flex flex-col gap-2">
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="输入主题，比如：二次函数、英语过去式"
                aria-label="刷题主题"
                data-testid="quiz-topic"
                className={inputCls}
              />
              <div className="flex items-center gap-2">
                <label
                  htmlFor="quiz-count"
                  className="shrink-0 text-sm text-neutral-600 dark:text-neutral-300"
                >
                  题目数量
                </label>
                <input
                  id="quiz-count"
                  type="number"
                  min={1}
                  max={10}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  aria-label="题目数量"
                  data-testid="quiz-count"
                  className={`${inputCls} w-20`}
                />
                <GlassButton
                  size="md"
                  material="tinted"
                  className="bg-violet-600 text-white"
                  onClick={() => void generateQuiz()}
                  disabled={!topic.trim() || generating || !serverReady || !modelId}
                  data-testid="quiz-generate"
                >
                  {generating ? '出题中…' : '开始出题'}
                </GlassButton>
              </div>
              {!serverReady && (
                <span className="text-xs text-neutral-500 dark:text-neutral-400">
                  需要先接入模型
                </span>
              )}
              {genError && (
                <span className="text-xs text-red-600 dark:text-red-400">{genError}</span>
              )}
            </div>
          </div>
          {history.length > 0 && (
            <div className={cardCls}>
              <p className="mb-2 text-sm font-medium text-neutral-900 dark:text-white">
                最近成绩
              </p>
              <ul className="flex flex-col gap-1" data-testid="quiz-history">
                {history.map((h) => (
                  <li
                    key={h.id}
                    className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-200"
                  >
                    <span className="min-w-0 flex-1 truncate">{h.topic}</span>
                    <span className="shrink-0 font-medium">
                      {h.score}/{h.total}
                    </span>
                    <span className="shrink-0 text-xs text-neutral-400">
                      {new Date(h.createdAt).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {phase !== 'setup' && current && (
        <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="quiz-doing">
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            第 {index + 1} / {questions?.length ?? 0} 题
          </p>
          <div className={cardCls}>
            <p className="text-[15px] font-medium leading-7 text-neutral-900 dark:text-white">
              {current.question}
            </p>
          </div>
          <div className="flex flex-col gap-2" data-testid="quiz-options">
            {current.options.map((opt, i) => {
              const isCorrect = i === current.answer
              const isChosen = i === selected
              const revealed = selected !== null
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => chooseOption(i)}
                  disabled={revealed}
                  data-testid={`quiz-option-${i}`}
                  className={`w-full cursor-pointer rounded-2xl px-4 py-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] disabled:cursor-default ${
                    revealed && isCorrect
                      ? 'bg-green-500/15 font-medium text-green-700 dark:text-green-300'
                      : revealed && isChosen
                        ? 'bg-red-500/15 font-medium text-red-700 dark:text-red-300'
                        : 'bg-white/55 text-neutral-900 hover:bg-white/80 dark:bg-black/30 dark:text-white dark:hover:bg-black/40'
                  }`}
                >
                  {opt}
                </button>
              )
            })}
          </div>
          {selected !== null && (
            <div className={cardCls} data-testid="quiz-explanation">
              <p className="text-sm font-medium text-neutral-900 dark:text-white">
                {selected === current.answer ? '答对了' : '答错了，正确答案是：' + current.options[current.answer]}
              </p>
              <p className="mt-1 text-sm leading-6 text-neutral-600 dark:text-neutral-300">
                {current.explanation}
              </p>
              <div className="mt-3">
                <GlassButton
                  size="md"
                  material="tinted"
                  className="bg-violet-600 text-white"
                  onClick={nextQuestion}
                  data-testid="quiz-next"
                >
                  {index + 1 >= (questions?.length ?? 0) ? '查看成绩' : '下一题'}
                </GlassButton>
              </div>
            </div>
          )}
        </div>
      )}

      {phase === 'done' && questions && (
        <div className="flex min-h-0 flex-1 flex-col gap-4" data-testid="quiz-result">
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <p className="text-lg font-semibold text-neutral-900 dark:text-white">
              本次得分
            </p>
            <p className="text-3xl font-bold text-violet-600 dark:text-violet-300" data-testid="quiz-score">
              {score} / {questions.length}
            </p>
          </div>
          {wrongList.length > 0 ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm font-medium text-neutral-900 dark:text-white">
                错题回顾（{wrongList.length} 道）
              </p>
              <ul className="flex flex-col gap-2" data-testid="quiz-wrong-list">
                {wrongList.map((w, i) => (
                  <li key={i} className={cardCls}>
                    <p className="text-sm font-medium leading-6 text-neutral-900 dark:text-white">
                      {w.question}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-neutral-600 dark:text-neutral-300">
                      你的答案：{w.userAnswer >= 0 ? w.options[w.userAnswer] : '未作答'}
                      <br />
                      正确答案：{w.options[w.answer]}
                      <br />
                      {w.explanation}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-center text-sm text-neutral-600 dark:text-neutral-300">
              全对，太棒了
            </p>
          )}
          <div className="flex gap-2">
            <GlassButton
              size="md"
              material="tinted"
              className="bg-violet-600 text-white"
              onClick={() => {
                setPhase('setup')
                setQuestions(null)
                setSelected(null)
                setAnswers([])
              }}
              data-testid="quiz-again"
            >
              再来一套
            </GlassButton>
            <GlassButton
              size="md"
              onClick={() => {
                setPhase('setup')
                setQuestions(null)
                setSelected(null)
                setAnswers([])
                setTopic('')
              }}
            >
              换个主题
            </GlassButton>
          </div>
        </div>
      )}
    </div>
  )
}

// ---------- 4. 记笔记 ----------
function StudyNotes({
  modelId,
  serverReady,
}: {
  modelId: string | null
  serverReady: boolean
}) {
  const [notes, setNotes] = useState<StudyNote[]>(() => {
    try {
      const raw = localStorage.getItem(STUDY_NOTES_KEY)
      if (raw === null) {
        const d = defaultNotes()
        saveJson(STUDY_NOTES_KEY, d)
        return d
      }
      const parsed = JSON.parse(raw) as StudyNote[]
      return Array.isArray(parsed) ? parsed : defaultNotes()
    } catch {
      return defaultNotes()
    }
  })
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState('all')
  // editingId 为 'new' 是新建，为 id 是编辑某条，为 null 是列表。
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editSubject, setEditSubject] = useState('')
  const [editContent, setEditContent] = useState('')
  const [organized, setOrganized] = useState<string | null>(null)
  const [organizing, setOrganizing] = useState(false)
  const [organizeError, setOrganizeError] = useState('')
  const organizeAbortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    saveJson(STUDY_NOTES_KEY, notes)
  }, [notes])
  useEffect(
    () => () => {
      organizeAbortRef.current?.abort()
    },
    [],
  )

  const subjects = useMemo(() => {
    const set = new Set<string>()
    for (const n of notes) {
      if (n.subject.trim()) set.add(n.subject.trim())
    }
    return [...set].sort()
  }, [notes])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return notes
      .filter((n) => {
        if (subject !== 'all' && n.subject !== subject) return false
        if (!q) return true
        return (
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.subject.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => b.updatedAt - a.updatedAt)
  }, [notes, query, subject])

  const editingNote =
    editingId && editingId !== 'new'
      ? notes.find((n) => n.id === editingId) ?? null
      : null

  function openNew() {
    setEditingId('new')
    setEditTitle('')
    setEditSubject('')
    setEditContent('')
    setOrganized(null)
    setOrganizeError('')
  }

  function openEdit(note: StudyNote) {
    setEditingId(note.id)
    setEditTitle(note.title)
    setEditSubject(note.subject)
    setEditContent(note.content)
    setOrganized(note.organized ?? null)
    setOrganizeError('')
  }

  function saveNote() {
    const title = editTitle.trim()
    if (!title) return
    const now = Date.now()
    if (editingId === 'new') {
      const note = newStudyNote(title, editSubject.trim() || '未分类', editContent)
      setNotes((prev) => [note, ...prev])
      setEditingId(note.id)
    } else if (editingNote) {
      setNotes((prev) =>
        prev.map((n) =>
          n.id === editingNote.id
            ? {
                ...n,
                title,
                subject: editSubject.trim() || '未分类',
                content: editContent,
                updatedAt: now,
              }
            : n,
        ),
      )
    }
  }

  function deleteNote(id: string) {
    setNotes((prev) => prev.filter((n) => n.id !== id))
    if (editingId === id) setEditingId(null)
  }

  async function organizeNote() {
    const content = editContent.trim()
    if (!content || organizing || !modelId || !serverReady) return
    setOrganizing(true)
    setOrganizeError('')
    const controller = new AbortController()
    organizeAbortRef.current = controller
    try {
      const text = await askAiOnce(
        modelId,
        organizePrompt(content),
        controller.signal,
      )
      setOrganized(text.trim())
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      setOrganizeError('整理失败，请重试')
    } finally {
      setOrganizing(false)
      organizeAbortRef.current = null
    }
  }

  /** 用户点确认才把整理版写回正文：原内容在点之前一直保留。 */
  function applyOrganized() {
    if (!organized || !editingNote) return
    setEditContent(organized)
    setNotes((prev) =>
      prev.map((n) =>
        n.id === editingNote.id
          ? { ...n, content: organized, organized: undefined, updatedAt: Date.now() }
          : n,
      ),
    )
    setOrganized(null)
  }

  if (editingId !== null) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="note-editor">
        <div className="flex items-center gap-2">
          <GlassButton size="sm" onClick={() => setEditingId(null)} data-testid="note-back">
            返回列表
          </GlassButton>
          <h3 className="min-w-0 flex-1 truncate text-base font-semibold text-neutral-900 dark:text-white">
            {editingId === 'new' ? '新建笔记' : editTitle || '编辑笔记'}
          </h3>
          <GlassButton
            size="sm"
            material="tinted"
            className="shrink-0 bg-violet-600 text-white"
            onClick={saveNote}
            disabled={!editTitle.trim()}
            data-testid="note-save"
          >
            保存
          </GlassButton>
          {editingNote && (
            <GlassButton
              size="sm"
              icon={<HugeiconsIcon icon={Delete02Icon} />}
              onClick={() => deleteNote(editingNote.id)}
              aria-label="删除这条笔记"
              data-testid="note-delete"
            >
              删除
            </GlassButton>
          )}
        </div>
        <input
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          placeholder="笔记标题"
          aria-label="笔记标题"
          data-testid="note-title-input"
          className={inputCls}
        />
        <input
          value={editSubject}
          onChange={(e) => setEditSubject(e.target.value)}
          placeholder="学科，比如：数学、英语、历史"
          aria-label="笔记学科"
          data-testid="note-subject-input"
          className={inputCls}
        />
        <textarea
          value={editContent}
          onChange={(e) => setEditContent(e.target.value)}
          placeholder="在这里记笔记…"
          aria-label="笔记内容"
          data-testid="note-content-input"
          rows={10}
          className={`${inputCls} nice-scroll min-h-48 resize-y leading-6`}
        />
        <div className="flex items-center gap-2">
          <GlassButton
            size="md"
            material="tinted"
            className="bg-violet-600 text-white"
            onClick={() => void organizeNote()}
            disabled={!editContent.trim() || organizing || !serverReady || !modelId}
            data-testid="note-organize"
          >
            {organizing ? '整理中…' : 'AI 整理'}
          </GlassButton>
          {!serverReady && (
            <span className="text-xs text-neutral-500 dark:text-neutral-400">
              需要先接入模型
            </span>
          )}
          {organizeError && (
            <span className="text-xs text-red-600 dark:text-red-400">{organizeError}</span>
          )}
        </div>
        {organized !== null && (
          <div className={cardCls} data-testid="note-organized">
            <p className="mb-2 text-sm font-medium text-neutral-900 dark:text-white">
              整理版（原文还留着，确认后才替换）
            </p>
            <p className="whitespace-pre-wrap break-words text-sm leading-6 text-neutral-700 select-text dark:text-neutral-200">
              {organized}
            </p>
            <div className="mt-3 flex gap-2">
              <GlassButton
                size="sm"
                material="tinted"
                className="bg-violet-600 text-white"
                onClick={applyOrganized}
                data-testid="note-organized-apply"
              >
                替换为整理版
              </GlassButton>
              <GlassButton size="sm" onClick={() => setOrganized(null)}>
                放弃
              </GlassButton>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4" data-testid="study-notes">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400">
            <HugeiconsIcon icon={Search01Icon} />
          </span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜笔记，比如：标题、学科、内容"
            aria-label="搜索笔记"
            data-testid="note-search"
            className={`${inputCls} pl-9`}
          />
        </div>
        <GlassButton
          size="md"
          material="tinted"
          className="shrink-0 bg-violet-600 text-white"
          icon={<HugeiconsIcon icon={PlusSignIcon} />}
          onClick={openNew}
          data-testid="note-new"
        >
          新建笔记
        </GlassButton>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1" data-testid="note-subject-chips">
        <button
          type="button"
          className={chipCls(subject === 'all')}
          onClick={() => setSubject('all')}
        >
          全部
        </button>
        {subjects.map((s) => (
          <button
            key={s}
            type="button"
            className={chipCls(subject === s)}
            onClick={() => setSubject(s)}
          >
            {s}
          </button>
        ))}
      </div>
      {filtered.length === 0 ? (
        <p className="text-sm text-neutral-500 dark:text-neutral-400">
          没有匹配的笔记，换个关键词试试。
        </p>
      ) : (
        <ul className="flex flex-col gap-2" data-testid="note-list">
          {filtered.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => openEdit(n)}
                className="flex w-full cursor-pointer flex-col gap-1 rounded-2xl bg-white/55 px-4 py-3 text-left hover:bg-white/80 dark:bg-black/30 dark:hover:bg-black/40"
              >
                <span className="block text-sm font-medium text-neutral-900 dark:text-white">
                  {n.title}
                </span>
                <span className="block truncate text-xs leading-5 text-neutral-500 dark:text-neutral-400">
                  {n.content.replace(/\s+/g, ' ').slice(0, 80)}
                </span>
                <span className="mt-1 block text-[11px] text-neutral-400 dark:text-neutral-500">
                  {n.subject} · {new Date(n.updatedAt).toLocaleDateString()}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ---------- 5. 学习计划 ----------
function StudyPlans() {
  const [plans, setPlans] = useState<StudyPlan[]>(() =>
    loadJson<StudyPlan[]>(STUDY_PLANS_KEY, []),
  )
  const [title, setTitle] = useState('')
  const [goal, setGoal] = useState('')
  const [deadline, setDeadline] = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [newTaskText, setNewTaskText] = useState('')

  useEffect(() => {
    saveJson(STUDY_PLANS_KEY, plans)
  }, [plans])

  function addPlan() {
    const t = title.trim()
    if (!t) return
    const plan = newStudyPlan(t, goal.trim(), deadline)
    setPlans((prev) => [plan, ...prev])
    setExpandedId(plan.id)
    setTitle('')
    setGoal('')
    setDeadline('')
  }

  function deletePlan(id: string) {
    setPlans((prev) => prev.filter((p) => p.id !== id))
    if (expandedId === id) setExpandedId(null)
  }

  function toggleTask(planId: string, task: PlanTask) {
    setPlans((prev) =>
      prev.map((p) =>
        p.id === planId
          ? {
              ...p,
              tasks: p.tasks.map((t) =>
                t.id === task.id ? { ...t, done: !t.done } : t,
              ),
            }
          : p,
      ),
    )
  }

  function addTask(planId: string) {
    const text = newTaskText.trim()
    if (!text) return
    setPlans((prev) =>
      prev.map((p) =>
        p.id === planId ? { ...p, tasks: [...p.tasks, newPlanTask(text)] } : p,
      ),
    )
    setNewTaskText('')
  }

  function deleteTask(planId: string, taskId: string) {
    setPlans((prev) =>
      prev.map((p) =>
        p.id === planId
          ? { ...p, tasks: p.tasks.filter((t) => t.id !== taskId) }
          : p,
      ),
    )
  }

  const today = new Date().toISOString().slice(0, 10)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4" data-testid="study-plans">
      <div className={cardCls}>
        <p className="mb-2 text-sm font-medium text-neutral-900 dark:text-white">
          新建计划
        </p>
        <div className="flex flex-col gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="计划名称，比如：期末复习"
            aria-label="计划名称"
            data-testid="plan-title-input"
            className={inputCls}
          />
          <input
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="目标，比如：数学考到 90 分"
            aria-label="计划目标"
            data-testid="plan-goal-input"
            className={inputCls}
          />
          <div className="flex items-center gap-2">
            <label
              htmlFor="plan-deadline"
              className="shrink-0 text-sm text-neutral-600 dark:text-neutral-300"
            >
              截止日期
            </label>
            <input
              id="plan-deadline"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              aria-label="截止日期"
              data-testid="plan-deadline-input"
              className={inputCls}
            />
            <GlassButton
              size="md"
              material="tinted"
              className="shrink-0 bg-violet-600 text-white"
              onClick={addPlan}
              disabled={!title.trim()}
              data-testid="plan-add"
            >
              添加计划
            </GlassButton>
          </div>
        </div>
      </div>

      {plans.length === 0 ? (
        <p className="text-sm text-neutral-500 dark:text-neutral-400">
          还没有学习计划，先新建一个吧。
        </p>
      ) : (
        <ul className="flex flex-col gap-3" data-testid="plan-list">
          {plans.map((plan) => {
            const { done, total } = planProgress(plan)
            const pct = total === 0 ? 0 : Math.round((done / total) * 100)
            const overdue =
              plan.deadline !== '' && plan.deadline < today && done < total
            const expanded = expandedId === plan.id
            return (
              <li key={plan.id} className={cardCls} data-testid={`plan-item-${plan.id}`}>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : plan.id)}
                    className="min-w-0 flex-1 cursor-pointer text-left outline-none"
                    aria-expanded={expanded}
                  >
                    <span className="block truncate text-sm font-medium text-neutral-900 dark:text-white">
                      {plan.title}
                    </span>
                    <span className="block truncate text-xs text-neutral-500 dark:text-neutral-400">
                      {plan.goal ? `${plan.goal} · ` : ''}
                      {plan.deadline ? `截止 ${plan.deadline}` : '未设截止'}
                      {overdue ? ' · 已过期' : ''}
                    </span>
                  </button>
                  <span className="shrink-0 text-sm font-medium text-violet-600 dark:text-violet-300" data-testid="plan-progress-text">
                    {done}/{total}
                  </span>
                  <button
                    type="button"
                    aria-label={`删除计划 ${plan.title}`}
                    data-testid={`plan-delete-${plan.id}`}
                    onClick={() => deletePlan(plan.id)}
                    className="shrink-0 cursor-pointer rounded-full p-2 text-neutral-400 hover:bg-black/10 hover:text-red-500 dark:hover:bg-white/10"
                  >
                    <HugeiconsIcon icon={Delete02Icon} />
                  </button>
                </div>
                <div className="mt-2 block h-1.5 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
                  <div
                    className="block h-full rounded-full bg-violet-500 transition-all"
                    style={{ width: `${pct}%` }}
                    data-testid="plan-progress-bar"
                  />
                </div>
                {expanded && (
                  <div className="mt-3 flex flex-col gap-2">
                    {plan.tasks.length === 0 ? (
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        还没有任务，先加一个吧。
                      </p>
                    ) : (
                      <ul className="flex flex-col gap-1">
                        {plan.tasks.map((task) => (
                          <li key={task.id} className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={task.done}
                              onChange={() => toggleTask(plan.id, task)}
                              aria-label={`完成任务 ${task.text}`}
                              data-testid={`plan-task-check-${task.id}`}
                              className="size-4 shrink-0 cursor-pointer accent-violet-600"
                            />
                            <span
                              className={`min-w-0 flex-1 truncate text-sm ${
                                task.done
                                  ? 'text-neutral-400 line-through dark:text-neutral-500'
                                  : 'text-neutral-800 dark:text-neutral-100'
                              }`}
                            >
                              {task.text}
                            </span>
                            <button
                              type="button"
                              aria-label={`删除任务 ${task.text}`}
                              onClick={() => deleteTask(plan.id, task.id)}
                              className="shrink-0 cursor-pointer rounded-full p-1.5 text-neutral-400 hover:bg-black/10 hover:text-red-500 dark:hover:bg-white/10"
                            >
                              <HugeiconsIcon icon={Delete02Icon} />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="flex gap-2">
                      <input
                        value={newTaskText}
                        onChange={(e) => setNewTaskText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') addTask(plan.id)
                        }}
                        placeholder="加一个任务，比如：背 20 个单词"
                        aria-label="新任务"
                        data-testid="plan-new-task-input"
                        className={inputCls}
                      />
                      <GlassButton
                        size="md"
                        material="tinted"
                        className="shrink-0 bg-violet-600 text-white"
                        onClick={() => addTask(plan.id)}
                        disabled={!newTaskText.trim()}
                        data-testid="plan-add-task"
                      >
                        添加任务
                      </GlassButton>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

// ---------- 学习页主组件 ----------
type StudyTab = 'assistant' | 'cards' | 'quiz' | 'notes' | 'plans'

const STUDY_TABS: Array<{
  id: StudyTab
  label: string
  icon: typeof SparklesIcon
  testId: string
}> = [
  { id: 'assistant', label: '助手', icon: SparklesIcon, testId: 'study-tab-assistant' },
  { id: 'cards', label: '卡片', icon: BookOpen01Icon, testId: 'study-tab-cards' },
  { id: 'quiz', label: '刷题', icon: Quiz01Icon, testId: 'study-tab-quiz' },
  { id: 'notes', label: '笔记', icon: Note01Icon, testId: 'study-tab-notes' },
  { id: 'plans', label: '计划', icon: Target01Icon, testId: 'study-tab-plans' },
]

function isStudyTab(v: unknown): v is StudyTab {
  return (
    v === 'assistant' ||
    v === 'cards' ||
    v === 'quiz' ||
    v === 'notes' ||
    v === 'plans'
  )
}

export function StudyPage({
  modelId,
  serverReady,
  serverModels,
  quotas,
  effort,
  onEffortChange,
  onSelectModel,
}: {
  modelId: string | null
  serverReady: boolean
  serverModels: ServerModelInfo[]
  quotas: QuotaInfo[]
  effort: EffortLevel
  onEffortChange: (lv: EffortLevel) => void
  onSelectModel: (id: string) => void
}) {
  // 刷新后回到刷新前那个子页签：tab 存 localStorage，加载时读回来恢复。
  const [tab, setTab] = useState<StudyTab>(() => {
    const raw = localStorage.getItem(STUDY_TAB_KEY)
    return isStudyTab(raw) ? raw : 'assistant'
  })
  useEffect(() => {
    localStorage.setItem(STUDY_TAB_KEY, tab)
  }, [tab])

  return (
    <div className="nice-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 pb-10">
        <div>
          <h2 className="text-base font-semibold text-neutral-900 dark:text-white">
            学习
          </h2>
          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
            学习助手、单词卡片、刷题、笔记、学习计划，都在这里。
          </p>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1" data-testid="study-tabs">
          {STUDY_TABS.map((t) => (
            <GlassButton
              key={t.id}
              size="sm"
              material={tab === t.id ? 'tinted' : 'clear'}
              className={tab === t.id ? 'shrink-0 bg-violet-600 text-white' : 'shrink-0'}
              icon={<HugeiconsIcon icon={t.icon} />}
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              data-testid={t.testId}
            >
              {t.label}
            </GlassButton>
          ))}
        </div>
        {tab === 'assistant' && (
          <StudyAssistant
            modelId={modelId}
            serverReady={serverReady}
            serverModels={serverModels}
            quotas={quotas}
            effort={effort}
            onEffortChange={onEffortChange}
            onSelectModel={onSelectModel}
          />
        )}
        {tab === 'cards' && (
          <FlashCards modelId={modelId} serverReady={serverReady} />
        )}
        {tab === 'quiz' && (
          <QuizPractice modelId={modelId} serverReady={serverReady} />
        )}
        {tab === 'notes' && (
          <StudyNotes modelId={modelId} serverReady={serverReady} />
        )}
        {tab === 'plans' && <StudyPlans />}
      </div>
    </div>
  )
}
