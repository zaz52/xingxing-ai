import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  AiImage01Icon,
  ArrowUp02Icon,
  Book01Icon,
  Camera01Icon,
  Cancel01Icon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  Copy01Icon,
  Delete02Icon,
  Download02Icon,
  Edit02Icon,
  File01Icon,
  Globe02Icon,
  GraduationCapIcon,
  Image01Icon,
  Menu01Icon,
  Mic01Icon,
  PlusSignIcon,
  Search01Icon,
  SparklesIcon,
  VolumeHighIcon,
  VolumeMute01Icon,
  ZapIcon,
} from '@hugeicons/core-free-icons'
import {
  GlassButton,
  GlassCard,
} from '@/components/liquid-glass'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import {
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from '@/components/liquid-glass/glass-dialog'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import { Markdown } from '@/components/Markdown'
import { ImagePage } from '@/components/ImagePage'
import { PromptPage } from '@/components/PromptPage'
import { StudyPage } from '@/components/StudyPage'
import {
  EFFORT_LEVELS,
  NotConfiguredError,
  fetchServerStatus,
  generateServerImage,
  isEffortLevel,
  messageToApi,
  streamServerChat,
  titleFor,
  uid,
} from '@/lib/chat'
import {
  IMAGE_HISTORY_KEY,
  IMAGE_MODE_KEY,
  MAX_IMAGE_HISTORY,
  idleImageGenTask,
  loadImageHistory,
  resolveImageSize,
  shortImageModel,
  type Aspect,
  type HistoryItem,
  type ImageGenTask,
  type Quality,
} from '@/lib/image-gen'
import {
  MAX_ATTACHMENTS,
  filesToAttachments,
} from '@/lib/attachments'
import {
  VOICE_AUTOSEND_DELAY_MS,
  isSpeechSupported,
  isVoiceInputSupported,
  speakText,
  startListening,
  stopSpeakingNow,
} from '@/lib/voice'
import { prefetchTextPrompts } from '@/lib/text-prompts-loader'
import { APP_VERSION, fetchServerVersion } from '@/lib/app-version'
import type { Attachment } from '@/lib/attachments'
import type {
  ChatMessage,
  ChatSession,
  EffortLevel,
  QuotaInfo,
  ServerModelInfo,
  ServerStatus,
} from '@/lib/chat'

const LS_SESSIONS = 'xingxing-ai:sessions:v1'
const LS_MODE = 'xingxing-ai:mode:v1'
const LS_DARK = 'xingxing-ai:dark:v1'
const LS_VOICE = 'xingxing-ai:voice:v1'
const LS_EFFORT = 'xingxing-ai:effort:v1'
/** 当前视图：刷新后留住当前页面。 */
const LS_VIEW = 'xingxing-ai:view:v1'
/** 上次打开的对话：刷新后回到同一条对话。 */
const LS_ACTIVE = 'xingxing-ai:active-session:v1'

type View = 'chat' | 'image' | 'prompts' | 'study'
function isView(v: unknown): v is View {
  return v === 'chat' || v === 'image' || v === 'prompts' || v === 'study'
}

/** 思考等级三档文案：低/中/高 → 轻度/中度/深度。 */
const EFFORT_LABELS: Record<EffortLevel, string> = {
  low: '轻度',
  medium: '中度',
  high: '深度',
}

type Selection = string // 服务端模型的 id；'' 表示还没选过

// 默认模型：没有存过选择时优先用 codex 6.2 sol；列表里没有它时
// 才回落到第一个模型。
const DEFAULT_MODEL_ID = 'magpie:codex/gpt-6.2-sol'
function preferredDefaultModel(models: ServerModelInfo[]): string {
  return models.some((m) => m.id === DEFAULT_MODEL_ID)
    ? DEFAULT_MODEL_ID
    : models[0].id
}

function loadSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(LS_SESSIONS)
    if (!raw) return []
    const parsed = JSON.parse(raw) as ChatSession[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function loadSelection(): Selection {
  const raw = localStorage.getItem(LS_MODE)
  return raw ? raw : ''
}

function newSession(modelId?: string): ChatSession {
  return {
    id: uid(),
    title: '新的对话',
    createdAt: Date.now(),
    messages: [],
    ...(modelId ? { modelId } : {}),
  }
}

/**
 * 某模型对应 provider 的额度细进度条（真实数据）。
 * 没有额度数据、或既不是不限量又没有剩余数字时不渲染，
 * 绝不显示假数字。compact 只画细条不带文字（放触发器下方），
 * 默认带“剩 X% · display”文字（放下拉面板每行下面）。
 */
function QuotaBar({
  quota,
  compact = false,
}: {
  quota: QuotaInfo | undefined
  compact?: boolean
}) {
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
      {!compact && (
        <span className="mt-1 block text-[11px] leading-4 text-neutral-500 dark:text-neutral-400">
          {text}
        </span>
      )}
    </span>
  )
}

export default function App() {
  const [sessions, setSessions] = useState<ChatSession[]>(loadSessions)
  // 刷新后留在上次打开的对话：activeId 存 localStorage，存的 id 不在
  // 了（被删了）才回落到第一条对话；新访客没有记录时也是第一条。
  const [activeId, setActiveId] = useState<string | null>(() => {
    const list = loadSessions()
    const stored = localStorage.getItem(LS_ACTIVE)
    if (stored && list.some((s) => s.id === stored)) return stored
    return list[0]?.id ?? null
  })
  useEffect(() => {
    if (activeId) localStorage.setItem(LS_ACTIVE, activeId)
    else localStorage.removeItem(LS_ACTIVE)
  }, [activeId])
  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null)
  const [selection, setSelection] = useState<Selection>(loadSelection)
  // 思考等级：低/中/高三档，默认中度；存 localStorage，换模型不重置。
  const [effort, setEffort] = useState<EffortLevel>(() => {
    const raw = localStorage.getItem(LS_EFFORT)
    return isEffortLevel(raw) ? raw : 'medium'
  })
  useEffect(() => {
    localStorage.setItem(LS_EFFORT, effort)
  }, [effort])
  const [dark, setDark] = useState<boolean>(() => {
    const raw = localStorage.getItem(LS_DARK)
    if (raw !== null) return raw === '1'
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  })
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  // 主内容区当前视图：聊天 / 做图 / 提示词 / 学习（侧边栏入口切换）。
  // 刷新后留住当前页面：view 存 localStorage，加载时读回来恢复。
  const [view, setView] = useState<View>(() => {
    const raw = localStorage.getItem(LS_VIEW)
    return isView(raw) ? raw : 'chat'
  })
  useEffect(() => {
    localStorage.setItem(LS_VIEW, view)
  }, [view])
  // 侧边栏“做图”点一次就加一：做图页内部的画图/做卡片 mode 状态
  // 在 ImagePage 里，view 已经是 image 时再点不会重挂载，必须靠这个
  // 信号把 mode 重置回画图页，否则在做卡片页点它没反应。
  const [imageResetNonce, setImageResetNonce] = useState(0)
  // 生图任务与历史提升到 App 级：切到聊天 / 做卡片 / 提示词会卸载
  // ImagePage，任务状态放组件里就跟着丢了；放这里请求继续跑，出图后
  // 自动记进历史，回到画图页能看到进度或结果。浏览器切后台、手机
  // 锁屏这类系统级挂起不在本次范围。
  const [imageHistory, setImageHistory] = useState<HistoryItem[]>(loadImageHistory)
  const [genTask, setGenTask] = useState<ImageGenTask>(idleImageGenTask)
  const genAbortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(IMAGE_HISTORY_KEY, JSON.stringify(imageHistory))
    } catch {
      // 存满了就丢最旧的一半再试一次
      try {
        localStorage.setItem(IMAGE_HISTORY_KEY, JSON.stringify(imageHistory.slice(0, 10)))
      } catch {
        /* 忽略 */
      }
    }
  }, [imageHistory])

  function pushImageHistory(item: HistoryItem) {
    setImageHistory((prev) => [item, ...prev].slice(0, MAX_IMAGE_HISTORY))
  }

  function removeImageHistory(id: string) {
    setImageHistory((prev) => prev.filter((x) => x.id !== id))
  }

  /** 开始一次生图：请求挂在 App 级，ImagePage 卸载了也不停。
   *  参考图（压缩后的 data URL）存在任务里：后台跑时不丢，回来能
   *  看到、再画一张沿用同一张。 */
  async function startImageGeneration(
    prompt: string,
    aspect: Aspect,
    quality: Quality,
    referenceImage?: string | null,
  ) {
    if (genTask.phase === 'generating') return
    const size = resolveImageSize(aspect, quality)
    const ref = referenceImage ?? null
    const ctrl = new AbortController()
    genAbortRef.current = ctrl
    setGenTask({
      phase: 'generating',
      prompt,
      aspect,
      quality,
      size,
      referenceImage: ref,
      imageUrl: null,
      model: 'agnes-image-2.5-flash',
      error: '',
      startedAt: Date.now(),
    })
    // 服务端最长等 150 秒；这里 180 秒兜底，避免请求无限挂着。
    const timer = window.setTimeout(() => ctrl.abort(), 180_000)
    try {
      const r = await generateServerImage(prompt, size, ctrl.signal, ref ?? undefined)
      setGenTask({
        phase: 'done',
        prompt,
        aspect,
        quality,
        size,
        referenceImage: ref,
        imageUrl: r.imageUrl,
        model: shortImageModel(r.model) || 'agnes-image-2.5-flash',
        error: '',
        startedAt: Date.now(),
      })
      pushImageHistory({ id: uid(), kind: 'generated', prompt, dataUrl: r.imageUrl, createdAt: Date.now() })
    } catch (e) {
      // 取消就是用户点的：回到空闲，不记历史、不留报错。
      if (ctrl.signal.aborted) {
        setGenTask(idleImageGenTask)
      } else {
        setGenTask({
          phase: 'error',
          prompt,
          aspect,
          quality,
          size,
          referenceImage: ref,
          imageUrl: null,
          model: '',
          error: e instanceof Error ? e.message : '生成失败',
          startedAt: Date.now(),
        })
      }
    } finally {
      window.clearTimeout(timer)
      genAbortRef.current = null
    }
  }

  /** 取消正在跑的生图：中断请求；回到空闲由 start 里的 catch 负责。 */
  function cancelImageGeneration() {
    if (genTask.phase !== 'generating') return
    genAbortRef.current?.abort()
  }

  /** 历史里点“打开”一条已生成的图：回到画图页直接看这张图。
   *  历史只存了结果图，没存参考图，所以打开时参考图为空。 */
  function showHistoryGenerated(item: Extract<HistoryItem, { kind: 'generated' }>) {
    setGenTask({
      phase: 'done',
      prompt: item.prompt,
      aspect: '1:1',
      quality: '标准',
      size: '1*1',
      referenceImage: null,
      imageUrl: item.dataUrl,
      model: '',
      error: '',
      startedAt: item.createdAt,
    })
  }
  // 桌面侧边栏是否收起（默认展开常驻）；手机上汉堡打开的是抽屉。
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [installOpen, setInstallOpen] = useState(false)
  const [modelPanelOpen, setModelPanelOpen] = useState(false)
  // ＋号上传选择菜单：点＋号先给两个入口——“图片”走 image-only 的
  // input（手机上出相册入口），“文件”走原来那个图片+文本混合 input。
  // 混合 accept 里有 .txt/.md，iOS 见到就直接走文件选择器（文件夹），
  // 不给相册入口，这就是之前“传图片打开的是文件夹”的根因。
  const [plusMenuOpen, setPlusMenuOpen] = useState(false)
  const [plusMenuPos, setPlusMenuPos] = useState<{
    bottom: number
    left: number
  } | null>(null)
  // 面板里的模型列表是否展开：默认只显示当前模型行 + 思考等级滑块，
  // 点当前模型行才展开列表（见图一/图二）。
  const [listExpanded, setListExpanded] = useState(false)
  // 下拉面板相对触发器的位置（fixed 定位，打开时量出来）。
  // 触发器在输入卡片工具栏里、靠近屏幕底部，面板往上弹，所以位置用
  // bottom（面板底边到视口底边的距离）+ maxHeight 记；上方实在太窄
  // 时才用 top 往下弹。
  const [panelPos, setPanelPos] = useState<{
    top?: number
    bottom?: number
    left: number
    width: number
    maxHeight?: number
  } | null>(null)
  // 待发送的附件（图片已压缩、文本已读好），发出去后清空。
  const [attachments, setAttachments] = useState<Attachment[]>([])
  // 版本自更新：有新版时输入框空、无附件、没在生成就直接刷新；否则
  // 只在输入框上方显示一条提示，点它才刷新，绝不悄悄丢掉用户正在
  // 打的字或附件。pending/dismissed 记的是服务器版本号，× 掉后同
  // 一个版本不再弹，等更新的版本来了再弹。
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const updateAvailableRef = useRef(false)
  const pendingVersionRef = useRef('')
  const dismissedVersionRef = useRef('')
  const sendingRef = useRef(false)
  const attachmentsRef = useRef<Attachment[]>([])
  useEffect(() => {
    sendingRef.current = sending
  }, [sending])
  useEffect(() => {
    attachmentsRef.current = attachments
  }, [attachments])
  const [dragOver, setDragOver] = useState(false)
  // 联网检索开关：默认关闭；免费免 Key，点开直接用。
  const [searchOn, setSearchOn] = useState(false)
  // 刚点了复制的助手消息 id：按钮显示“已复制”反馈，1.5 秒后恢复。
  const [copiedId, setCopiedId] = useState('')
  const copiedTimerRef = useRef<number | null>(null)
  // 语音对话（浏览器内置 Web Speech API，免费免 Key）：
  // voiceOn 是喇叭开关（默认关闭），开着时每条回答生成完读出来；
  // listening 是正在录音，speaking 是正在播报回答。
  const [voiceOn, setVoiceOn] = useState(
    () => localStorage.getItem(LS_VOICE) === '1',
  )
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const recognitionRef = useRef<{ stop: () => void } | null>(null)
  const speakHandleRef = useRef<{ stop: () => void } | null>(null)
  // 语音识别出最终结果后自动发送前留给用户纠正的等待定时器。
  const voiceSendTimerRef = useRef<number | null>(null)
  // 定时器触发时要读最新的输入框内容（用户可能在等待时改了文字），
  // 不能用闭包里旧的 input。
  const inputRef = useRef('')
  const voiceOnRef = useRef(voiceOn)
  useEffect(() => {
    inputRef.current = input
  }, [input])
  // 聊天输入框自适应高度：字一多自动长高，到 200px 封顶后框内滚动；
  // 内容清空/发送后缩回一行。桌面和手机各挂载一份对话区（chatArea
  // 用了两次），两个 textarea 都要量；藏起来的那份量不到，跳过，
  // 窗口尺寸变化时 resize 事件再量。
  const INPUT_MAX_HEIGHT = 200
  const inputElsRef = useRef<Set<HTMLTextAreaElement>>(new Set())
  // 根容器 ref：键盘弹开时 visualViewport 回退逻辑往上面写 --kb-offset。
  const rootRef = useRef<HTMLDivElement>(null)
  const resizeChatInput = useCallback(() => {
    for (const el of [...inputElsRef.current]) {
      if (!el.isConnected) {
        inputElsRef.current.delete(el)
        continue
      }
      if (!el.offsetParent) continue
      el.style.height = 'auto'
      const capped = Math.min(el.scrollHeight, INPUT_MAX_HEIGHT)
      el.style.height = `${capped}px`
      el.style.overflowY = el.scrollHeight > INPUT_MAX_HEIGHT ? 'auto' : 'hidden'
    }
  }, [])
  const registerChatInputEl = useCallback((el: HTMLTextAreaElement | null) => {
    if (el) inputElsRef.current.add(el)
  }, [])
  useLayoutEffect(() => {
    resizeChatInput()
  }, [input, resizeChatInput])
  useEffect(() => {
    window.addEventListener('resize', resizeChatInput)
    return () => window.removeEventListener('resize', resizeChatInput)
  }, [resizeChatInput])
  // 手机键盘弹开时输入框不能被盖住。根因：根容器是 100dvh + overflow-hidden，
  // 输入卡片钉在 flex 列底部；Android Chrome 默认键盘是浮层，布局视口不缩，
  // 键盘直接盖住整个输入卡片，根容器又不可滚，浏览器也没法把输入框滚进可视区。
  // 两层防护（不会重复扣）：
  // ① index.html 的 viewport 加 interactive-widget=resizes-content，Chrome
  //    键盘弹开时直接缩小布局视口，100dvh 跟着缩；
  // ② 这里监听 visualViewport：键盘占掉的高度从根容器高度里扣掉，覆盖 iOS
  //    和不支持 interactive-widget 的浏览器。① 生效时 innerHeight 本身已缩，
  //    visualViewport 高度与之相等，算出的偏移是 0，不会扣两次。
  // 桌面没有虚拟键盘，visualViewport 高度等于 innerHeight，偏移恒为 0，
  // 桌面行为不变；键盘收起后偏移回到 0，布局恢复。
  useEffect(() => {
    const vv = window.visualViewport
    const root = rootRef.current
    if (!vv || !root) return
    const update = () => {
      const offset = Math.max(0, window.innerHeight - vv.height)
      root.style.setProperty('--kb-offset', `${offset}px`)
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])
  // 提示词库 3MB：主页加载完、浏览器空闲时先预热，点进提示词页就不用现等。
  useEffect(() => {
    prefetchTextPrompts()
  }, [])
  // 版本自更新：启动后检查一次，之后每 5 分钟一次，回到前台时再检查
  // （桌面快捷方式从后台恢复、旧页面被重新翻出来时就靠这一项）。
  // 服务器版本与当前运行的构建版本不同 → 有新版。检查失败（离线、
  // 404、解析失败）一律静默，不报错不打扰；版本没变什么都不做，
  // 不会每次打开都刷新。
  const checkForUpdate = useCallback(async () => {
    if (document.hidden) return
    const serverVersion = await fetchServerVersion()
    if (!serverVersion || serverVersion === APP_VERSION) return
    if (serverVersion === dismissedVersionRef.current) return
    if (updateAvailableRef.current) return
    const idle =
      inputRef.current.trim() === '' &&
      attachmentsRef.current.length === 0 &&
      !sendingRef.current
    if (idle) {
      window.location.reload()
      return
    }
    pendingVersionRef.current = serverVersion
    updateAvailableRef.current = true
    setUpdateAvailable(true)
  }, [])
  useEffect(() => {
    void checkForUpdate()
    const timer = window.setInterval(
      () => void checkForUpdate(),
      5 * 60 * 1000,
    )
    const onVisible = () => {
      if (document.visibilityState === 'visible') void checkForUpdate()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [checkForUpdate])
  useEffect(() => {
    voiceOnRef.current = voiceOn
  }, [voiceOn])
  useEffect(() => {
    localStorage.setItem(LS_VOICE, voiceOn ? '1' : '0')
  }, [voiceOn])

  // 复制整条回答纯文本：剪贴板 API 不可用时用隐藏 textarea 兜底。
  async function copyMessage(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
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
      } catch {
        return
      }
    }
    setCopiedId(id)
    if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current)
    copiedTimerRef.current = window.setTimeout(() => setCopiedId(''), 1500)
  }
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  // 传图片的 input：只接受图片，手机上点它会出相册入口；＋号菜单里
  // 的“图片”点它。原来的混合 input 留给菜单里的“文件”。
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  // 拍照的 input：capture="environment" 让手机点开就是后置摄像头；
  // 电脑上 capture 会被忽略，退回普通文件选择，这是正常行为。
  const cameraInputRef = useRef<HTMLInputElement | null>(null)
  // dragenter/dragleave 会在子元素之间反复触发，用计数器防闪烁。
  const dragCounterRef = useRef(0)

  // 对话区在桌面版和手机版各渲染了一次（另一版用 CSS 藏起来），共用一个
  // scrollRef 时 ref 只会指到后挂载的那一个，桌面可见的那个永远滚不动，
  // 这就是发完问题不跳到最新消息的原因。改成登记两个容器，滚动时两个
  // 一起滚（藏起来的那个滚了也没影响）。
  const scrollElsRef = useRef<Set<HTMLDivElement>>(new Set())
  // 是否贴底跟随：用户自己往上划看历史时就不硬拽下来，划回底部附近再恢复。
  const stickToBottomRef = useRef(true)
  const prevActiveIdRef = useRef<string | null>(null)
  const registerScrollEl = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    scrollElsRef.current.add(el)
    return () => {
      scrollElsRef.current.delete(el)
    }
  }, [])
  function scrollChatToBottom() {
    for (const el of scrollElsRef.current) {
      el.scrollTop = el.scrollHeight
    }
  }
  function onChatScroll(e: React.UIEvent<HTMLDivElement>) {
    const el = e.currentTarget
    stickToBottomRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }
  const abortRef = useRef<AbortController | null>(null)
  const timerRef = useRef<number | null>(null)

  const active = sessions.find((s) => s.id === activeId) ?? null
  const messages: ChatMessage[] = active?.messages ?? []
  // 服务端已接入模型时，访客在站长配好的模型之间切换；
  // 没配模型时不提供演示回复，直接提示未接入。
  const serverModels = serverStatus?.models ?? []
  const serverReady = serverStatus?.configured === true && serverModels.length > 0
  // 当前对话真正要记的模型：优先用用户存过的选择——即使它暂时不在
  // 服务端列表里（拉取回落时），也要原样记下来，列表拉全后自动恢复；
  // 没存过（空串/旧版 demo 残留）时才用 pill 上临时显示的那个。
  // 新建对话、发消息自动建对话都用它，绝不能把临时回落的第一个模型
  // 当成用户的选择永久存下来，否则存过的选择就被顶掉了。
  const storedSelection: Selection | undefined =
    selection && selection !== 'demo' ? selection : undefined

  // 没存过选择时默认优先 codex 6.2 sol；存过的选择暂时不在列表里
  // 时仍按原逻辑临时走第一个模型，列表拉全后自动恢复。
  const effectiveSelection: Selection | null =
    serverReady
      ? (serverModels.some((m) => m.id === selection)
        ? selection
        : storedSelection
          ? serverModels[0].id
          : preferredDefaultModel(serverModels))
      : null
  const selectedLabel =
    effectiveSelection
      ? (serverModels.find((m) => m.id === effectiveSelection)?.label ?? '')
      : ''

  // 模型 id 里 "/" 前面那段就是额度归属的 provider（如 copilot/auto → copilot）。
  const quotas = serverStatus?.quotas ?? []
  function quotaFor(modelId: string): QuotaInfo | undefined {
    const provider = modelId.split('/')[0]
    if (!provider) return undefined
    return quotas.find((q) => q.provider === provider)
  }

  // 发完一条消息后刷新一次额度和模型列表；拉取失败不覆盖已有状态。
  function refreshStatus() {
    void fetchServerStatus().then((status) => {
      if (status.configured && status.models.length > 0) {
        setServerStatus(status)
      }
    })
  }

  // 每个对话自己记一个模型：当前对话的 modelId 是选择来源。
  // 切对话时 selection 跟着换（侧边栏点击处同步改，见下），这里是兜底——
  // 挂载、或 activeId 经其他路径变化时也同步。selection 不变时 setState
  // 是空操作，不会多渲染。
  useEffect(() => {
    if (active?.modelId) setSelection(active.modelId)
  }, [activeId, active?.modelId])

  // 旧对话没有 modelId：第一次打开沿用当前全局选的模型，并顺手存上，
  // 之后按自己存的走。selection 还是空串时先不动，等服务端列表回来、
  // selection 落到第一个模型后再补存。
  useEffect(() => {
    if (!active || active.modelId) return
    if (!selection || selection === 'demo') return
    updateSession(active.id, (s) => ({ ...s, modelId: selection }))
  }, [activeId, active?.modelId, selection])

  useEffect(() => {
    let alive = true
    void fetchServerStatus().then((status) => {
      if (!alive) return
      setServerStatus(status)
      if (status.configured && status.models.length > 0) {
        // 站长已接入模型：没存过选择时默认优先 codex 6.2 sol。
        // 只在没存过、存的是空串或演示（旧版残留）时才切到默认；
        // 当前对话自己已存了 modelId 时不动它（上面的同步 effect 会把
        // selection 换成那个对话的模型），否则刚打开就把对话的模型
        // 顶回默认去了。
        // 存的是正常模型 id 但当前列表里没有时保留它不动——服务端
        // 拉取上游 /models 超时/失败会回落到只有配置项的那一条，
        // 此时若把存过的选择清掉，列表恢复后选择也回不来了。
        // effectiveSelection 会在这种情况下临时用第一个模型显示和
        // 发送，等下次列表拉全了，存的选择自动恢复生效。
        // 列表里没有 codex 6.2 sol 时先不存——可能只是回落的临时
        // 列表，让 effectiveSelection 临时走第一个模型；绝不能把
        // 回落的临时第一个模型当成选择永久存下来，否则列表拉全后
        // sol 出现了也回不到默认。
        const stored = localStorage.getItem(LS_MODE)
        if (
          (stored === null || stored === '' || stored === 'demo') &&
          !active?.modelId &&
          status.models.some((m) => m.id === DEFAULT_MODEL_ID)
        ) {
          setSelection(DEFAULT_MODEL_ID)
        }
      }
    })
    return () => {
      alive = false
    }
  }, [])

  /**
   * 对话记录存在访客自己浏览器里。图片缩略图占地方，浏览器存满时
   * 先去掉旧对话里的图片再存，实在存不下就去掉全部图片只存文字，
   * 再不行就只留内存里，绝不因为存不下就把页面弄崩。
   */
  useEffect(() => {
    const save = (list: ChatSession[]) => {
      localStorage.setItem(LS_SESSIONS, JSON.stringify(list))
    }
    try {
      save(sessions)
      return
    } catch {
      // fall through
    }
    const stripImages = (list: ChatSession[], keepNewest: boolean) =>
      list.map((s, i) => ({
        ...s,
        messages:
          keepNewest && i === 0
            ? s.messages
            : s.messages.map((m) => ({ ...m, images: undefined })),
      }))
    try {
      save(stripImages(sessions, true))
      return
    } catch {
      // fall through
    }
    try {
      save(stripImages(sessions, false))
    } catch {
      // 只留内存，不再报错
    }
  }, [sessions])

  useEffect(() => {
    localStorage.setItem(LS_MODE, selection)
  }, [selection])

  useEffect(() => {
    localStorage.setItem(LS_DARK, dark ? '1' : '0')
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  useEffect(() => {
    if (!modelPanelOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModelPanelOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modelPanelOpen])

  // 模型下拉面板：打开时量可见触发器的位置，面板贴着触发器往上弹出
  // （触发器在输入卡片工具栏里、靠近屏幕底部，往下弹会盖住输入框、
  // 甚至出屏幕）。桌面和手机各渲染一个触发器（另一个 display:none），
  // 只量可见的那个；量按钮本身的矩形，不量父容器。
  const measurePanel = () => {
    const btn = Array.from(
      document.querySelectorAll('button[aria-label="选择模型"]'),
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
    // 上方空间够就往上弹（面板底边贴在触发器顶边上方 8px）；上方太窄
    // （理论上不会，输入卡片在底部）才往下弹。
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
  // 不会先在左上角闪一下再跳过去（之前是先渲染、下一帧才量位置）。
  const toggleModelPanel = () => {
    if (!modelPanelOpen) {
      const pos = measurePanel()
      if (pos) setPanelPos(pos)
    }
    setModelPanelOpen((v) => !v)
  }

  // ＋号上传选择菜单：量可见的＋号按钮位置，菜单贴着它往上弹（和模型
  // 面板同一套 fixed 定位做法）；菜单宽 192px，左缘贴按钮、右缘出屏
  // 时往左收。桌面和手机各渲染一个＋号（另一个 display:none），只量
  // 可见的那个。
  const measurePlusMenu = () => {
    const btn = Array.from(
      document.querySelectorAll('button[aria-label="添加附件"]'),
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
  const togglePlusMenu = () => {
    if (!plusMenuOpen) {
      const pos = measurePlusMenu()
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
    const pos = measurePanel()
    if (pos) setPanelPos(pos)
    const onResize = () => {
      const p = measurePanel()
      if (p) setPanelPos(p)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [modelPanelOpen])

  // 新消息 / 流式输出时贴底跟随；用户划上去看历史时不硬拽下来，等他
  // 划回底部附近（onChatScroll 恢复跟随）再跟；切对话时回到最新消息。
  // useLayoutEffect 在绘制前跑，滚动不会先闪一下旧位置再跳。
  useLayoutEffect(() => {
    if (prevActiveIdRef.current !== activeId) {
      prevActiveIdRef.current = activeId
      stickToBottomRef.current = true
    }
    if (stickToBottomRef.current) scrollChatToBottom()
  }, [messages, sending, activeId])

  useEffect(
    () => () => {
      abortRef.current?.abort()
      if (timerRef.current !== null) window.clearInterval(timerRef.current)
      recognitionRef.current?.stop()
      if (voiceSendTimerRef.current !== null) {
        window.clearTimeout(voiceSendTimerRef.current)
      }
      stopSpeakingNow()
    },
    [],
  )

  const filtered = useMemo(() => {
    const q = filter.trim()
    if (!q) return sessions
    return sessions.filter(
      (s) =>
        s.title.includes(q) ||
        s.messages.some((m) => m.content.includes(q)),
    )
  }, [sessions, filter])

  function updateSession(id: string, fn: (s: ChatSession) => ChatSession) {
    setSessions((prev) => prev.map((s) => (s.id === id ? fn(s) : s)))
  }

  function startNewChat() {
    stopSpeaking()
    setView('chat')
    // 新对话沿用当前正选的模型（存过的选择优先，见 storedSelection）；
    // 还没拉到列表时先不记，补存 effect 会在 selection 落定后给它存上。
    const s = newSession(storedSelection ?? (effectiveSelection || undefined))
    setSessions((prev) => [s, ...prev])
    setActiveId(s.id)
    setDrawerOpen(false)
    setError('')
  }

  /** 提示词详情弹窗「发送到聊天」：完整提示词填进聊天输入框、切回聊天页。 */
  function sendPromptToChat(text: string) {
    stopSpeaking()
    setInput(text)
    setView('chat')
    setDrawerOpen(false)
    setError('')
  }

  // 顶栏汉堡：桌面收起/展开常驻侧边栏，手机打开抽屉。
  function toggleSidebar() {
    if (window.matchMedia('(min-width: 768px)').matches) {
      setSidebarCollapsed((v) => !v)
    } else {
      setDrawerOpen(true)
    }
  }

  function stopGenerating() {
    abortRef.current?.abort()
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    setSending(false)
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

  /** 联网开关：免费免 Key，直接开/关，不用配任何东西。 */
  function toggleSearch() {
    setError('')
    setSearchOn((v) => !v)
  }

  /** 停掉正在播报的回答（发新消息、切对话、关喇叭开关时用）。 */
  function stopSpeaking() {
    speakHandleRef.current?.stop()
    speakHandleRef.current = null
    stopSpeakingNow()
    setSpeaking(false)
  }

  /** 播报一条刚生成的回答：先去掉 Markdown 标记只读纯文字。 */
  function speakReply(text: string) {
    stopSpeaking()
    const handle = speakText(text, {
      onStart: () => setSpeaking(true),
      onEnd: () => {
        speakHandleRef.current = null
        setSpeaking(false)
      },
    })
    if (!handle) return
    speakHandleRef.current = handle
  }

  /**
   * 语音输入：点麦克风开始录音，按钮变红色呼吸态，识别中的文字实时
   * 显示进输入框；识别出最终结果后留 1.5 秒给用户看文字、纠正，
   * 时间到了自动发送。点一下麦克风可随时停。
   * iPhone 自带 Safari 不支持 SpeechRecognition，点一下提示换 Chrome，
   * 不要静默没反应。
   */
  function toggleListening() {
    if (sending) return
    if (listening) {
      recognitionRef.current?.stop()
      return
    }
    if (voiceSendTimerRef.current) {
      window.clearTimeout(voiceSendTimerRef.current)
      voiceSendTimerRef.current = null
    }
    if (!isVoiceInputSupported()) {
      setError('当前浏览器不支持语音输入，请用 Chrome 试试')
      return
    }
    setError('')
    const handle = startListening({
      onInterim: (text) => setInput(text),
      onFinal: (text) => {
        setInput(text)
        if (voiceSendTimerRef.current) {
          window.clearTimeout(voiceSendTimerRef.current)
        }
        voiceSendTimerRef.current = window.setTimeout(() => {
          voiceSendTimerRef.current = null
          const q = inputRef.current.trim()
          if (q) void send(q)
        }, VOICE_AUTOSEND_DELAY_MS)
      },
      onError: (msg) => {
        setListening(false)
        setError(msg)
      },
      onEnd: () => {
        recognitionRef.current = null
        setListening(false)
      },
    })
    if (!handle) {
      setError('当前浏览器不支持语音输入，请用 Chrome 试试')
      return
    }
    recognitionRef.current = handle
    setListening(true)
  }

  /**
   * 喇叭开关：默认关闭。开着时每条回答生成完读出来；正在读的时候
   * 这个按钮变成停止按钮，点一下停，开关本身保持开启。
   */
  function toggleVoice() {
    if (speaking) {
      stopSpeaking()
      return
    }
    if (voiceOn) {
      setVoiceOn(false)
      stopSpeaking()
      return
    }
    if (!isSpeechSupported()) {
      setError('当前浏览器不支持语音播报')
      return
    }
    setError('')
    setVoiceOn(true)
  }

  function onDragEnter(e: React.DragEvent) {
    e.preventDefault()
    if (!e.dataTransfer.types.includes('Files')) return
    dragCounterRef.current += 1
    setDragOver(true)
  }

  function onDragOver(e: React.DragEvent) {
    e.preventDefault()
    if (e.dataTransfer.types.includes('Files')) {
      e.dataTransfer.dropEffect = 'copy'
    }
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

  async function send(text: string) {
    const q = text.trim()
    const atts = attachments
    if ((!q && atts.length === 0) || sending) return
    // 发新消息：停掉正在读的回答；语音识别的自动发送定时器也清掉，
    // 避免同一句话发两次。
    stopSpeaking()
    if (voiceSendTimerRef.current) {
      window.clearTimeout(voiceSendTimerRef.current)
      voiceSendTimerRef.current = null
    }
    // 没有可用真模型时不发演示回复，直接提示未接入。
    if (!serverReady || !effectiveSelection) {
      setError('管理员尚未接入模型')
      return
    }
    // 发新问题：恢复贴底跟随，回答生成过程一直跟到最新一行。
    stickToBottomRef.current = true
    let session = active
    if (!session) {
      // 没有对话时发消息自动建一个，模型记用户存过的选择（见
      // storedSelection），不要记临时回落的第一个模型；这次发出去
      // 用的还是 effectiveSelection（回落时临时走第一个模型）。
      session = newSession(storedSelection ?? effectiveSelection)
      setSessions((prev) => [session as ChatSession, ...prev])
      setActiveId(session.id)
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
          ? titleFor(q || atts[0]?.name || '')
          : s.title,
      messages: [...s.messages, userMsg, assistantMsg],
    }))
    setInput('')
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
    const fullImages = imageAtts
      .filter((a) => a.dataUrl)
      .map((a) => ({ name: a.name, dataUrl: a.dataUrl as string }))
    const history = [...session.messages, userMsg].map((m) =>
      m.id === userMsg.id
        ? messageToApi({ ...m, content: apiText }, fullImages)
        : messageToApi(m),
    )
    const controller = new AbortController()
    abortRef.current = controller
    let full = ''
    try {
      full = await streamServerChat(
        history,
        effectiveSelection,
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
        {
          search: searchOn,
          effort,
          onSources: (sources) => {
            updateSession(sessionId, (s) => ({
              ...s,
              messages: s.messages.map((m) =>
                m.id === assistantMsg.id ? { ...m, sources } : m,
              ),
            }))
          },
        },
      )
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      if (e instanceof NotConfiguredError) {
        // 服务端尚未接入模型：不回落演示，直接提示。
        setError('管理员尚未接入模型')
        updateSession(sessionId, (s) => ({
          ...s,
          messages: s.messages.map((m) =>
            m.id === assistantMsg.id
              ? { ...m, content: '调用失败：管理员尚未接入模型。' }
              : m,
          ),
        }))
        setSending(false)
        return
      }
      const msg = (e as Error).message || '调用失败，请稍后再试'
      setError(msg)
      updateSession(sessionId, (s) => ({
        ...s,
        messages: s.messages.map((m) =>
          m.id === assistantMsg.id
            ? { ...m, content: `调用失败：${msg}。请稍后再试。` }
            : m,
        ),
      }))
      setSending(false)
      refreshStatus()
      return
    }
    setSending(false)
    refreshStatus()
    // 喇叭开关开着时，回答生成完读出来（Markdown 标记已在播报前去掉）。
    if (voiceOnRef.current && full.trim()) speakReply(full)
  }

  // 下拉面板只列服务端配好的模型，不再列演示。
  const modelOptions = serverModels.map((m) => ({
    value: m.id,
    label: m.label,
    model: m.model ?? m.id,
  }))

  // 触发器：输入卡片工具栏最左边的模型 pill，显示当前模型名 + 思考等级
  // + 下箭头，点开拉出模型面板；没配模型时只显示未接入，不可点。
  // 模型名很长时截断显示，不把右边的按钮顶出屏幕（窄屏上最多 224px）。
  const modelTrigger =
    serverReady && effectiveSelection ? (
      <GlassButton
        size="sm"
        className="min-w-0 max-w-56 !shrink overflow-hidden !px-3 [&_[data-glass-in]]:min-w-0"
        aria-label="选择模型"
        aria-expanded={modelPanelOpen}
        aria-haspopup="dialog"
        icon={<HugeiconsIcon icon={ChevronDownIcon} />}
        iconPosition="end"
        onClick={toggleModelPanel}
      >
        <span className="min-w-0 truncate">{`${selectedLabel} ${EFFORT_LABELS[effort]}`}</span>
      </GlassButton>
    ) : (
      <span className="min-w-0 max-w-56 shrink-0 truncate px-1 text-[13px] text-neutral-500 dark:text-neutral-400">
        {serverStatus === null ? '正在确认…' : '尚未接入模型'}
      </span>
    )

  // 顶栏（Gemini 式，桌面和手机共用同一结构）：左边汉堡，中间静态站名
  // “星星 AI”（不是按钮、点不开，模型选择在输入卡片工具栏里），
  // 右边发起新对话。桌面汉堡收起/展开侧边栏，手机汉堡打开抽屉。
  const topBar = (
    <header className="safe-top flex h-14 shrink-0 items-center gap-2 px-3">
      <GlassButton
        size="md"
        className="w-10 shrink-0 !px-0"
        icon={<HugeiconsIcon icon={Menu01Icon} />}
        aria-label="打开或收起侧边栏"
        onClick={toggleSidebar}
      />
      <div className="flex min-w-0 flex-1 justify-center">
        <span className="truncate text-[15px] font-semibold text-neutral-900 dark:text-white">
          星星 AI
        </span>
      </div>
      <GlassButton
        size="md"
        className="w-10 shrink-0 !px-0"
        icon={<HugeiconsIcon icon={Edit02Icon} />}
        aria-label="发起新对话"
        onClick={startNewChat}
      />
    </header>
  )

  const sidebar = (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3">
      <button
        type="button"
        className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left text-sm font-medium text-neutral-900 outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:text-white dark:hover:bg-white/10"
        onClick={startNewChat}
      >
        <span className="flex shrink-0 text-neutral-700 dark:text-neutral-200">
          <HugeiconsIcon icon={Edit02Icon} />
        </span>
        发起新对话
      </button>
      <button
        type="button"
        className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left text-sm font-medium outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:hover:bg-white/10 ${
          view === 'image'
            ? 'bg-violet-600/15 text-neutral-900 dark:bg-white/15 dark:text-white'
            : 'text-neutral-900 dark:text-white'
        }`}
        onClick={() => {
          stopSpeaking()
          setImageResetNonce((n) => n + 1)
          // 点侧边栏“做图”永远回到画图页：ImagePage 挂载时从
          // localStorage 读 mode，先把这里写成 draw，刷新恢复的
          // 做卡片才不会把这次点击也带偏。
          localStorage.setItem(IMAGE_MODE_KEY, 'draw')
          setView('image')
          setDrawerOpen(false)
        }}
      >
        <span className="flex shrink-0 text-neutral-700 dark:text-neutral-200">
          <HugeiconsIcon icon={AiImage01Icon} />
        </span>
        做图
        {genTask.phase === 'generating' && (
          <span
            data-testid="image-gen-indicator"
            aria-label="正在生成图片"
            className="ml-auto size-2 shrink-0 animate-pulse rounded-full bg-violet-600"
          />
        )}
      </button>
      <button
        type="button"
        className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left text-sm font-medium outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:hover:bg-white/10 ${
          view === 'prompts'
            ? 'bg-violet-600/15 text-neutral-900 dark:bg-white/15 dark:text-white'
            : 'text-neutral-900 dark:text-white'
        }`}
        onClick={() => {
          stopSpeaking()
          setView('prompts')
          setDrawerOpen(false)
        }}
      >
        <span className="flex shrink-0 text-neutral-700 dark:text-neutral-200">
          <HugeiconsIcon icon={Book01Icon} />
        </span>
        提示词
      </button>
      <button
        type="button"
        className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-2 text-left text-sm font-medium outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:hover:bg-white/10 ${
          view === 'study'
            ? 'bg-violet-600/15 text-neutral-900 dark:bg-white/15 dark:text-white'
            : 'text-neutral-900 dark:text-white'
        }`}
        onClick={() => {
          stopSpeaking()
          setView('study')
          setDrawerOpen(false)
        }}
      >
        <span className="flex shrink-0 text-neutral-700 dark:text-neutral-200">
          <HugeiconsIcon icon={GraduationCapIcon} />
        </span>
        学习
      </button>

      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400">
          <HugeiconsIcon icon={Search01Icon} />
        </span>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="搜索历史对话"
          aria-label="搜索历史对话"
          className="h-10 w-full rounded-full border border-black/10 bg-white/60 pl-9 pr-3 text-sm text-neutral-900 outline-none placeholder:text-neutral-400 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:border-white/10 dark:bg-white/10 dark:text-white"
        />
      </div>

      <p className="px-2 pt-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
        全部
      </p>

      <div className="nice-scroll min-h-0 flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <p className="px-2 py-4 text-sm text-neutral-500 dark:text-neutral-400">
            还没有对话，点「新对话」开始吧。
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {filtered.map((s) => (
              <li key={s.id}>
                <div
                  className={`group flex w-full items-center gap-1 rounded-xl px-2 py-2 text-left text-sm ${
                    s.id === activeId
                      ? 'bg-violet-600/15 font-medium text-neutral-900 dark:bg-white/15 dark:text-white'
                      : 'text-neutral-700 hover:bg-black/5 dark:text-neutral-200 dark:hover:bg-white/10'
                  }`}
                >
                  <button
                    type="button"
                    className="min-w-0 flex-1 cursor-pointer truncate bg-transparent text-left outline-none"
                    onClick={() => {
                      stopSpeaking()
                      setView('chat')
                      // 切对话时模型跟着换：这个对话存了哪个模型，
                      // pill 和发送就用哪个；没存过的不动，补存 effect
                      // 会把当前全局选的模型存给它。
                      if (s.modelId) setSelection(s.modelId)
                      setActiveId(s.id)
                      setDrawerOpen(false)
                    }}
                  >
                    {s.title}
                  </button>
                  <button
                    type="button"
                    aria-label={`删除对话 ${s.title}`}
                    data-testid={`delete-session-${s.id}`}
                    // 触屏没有 hover，hover 才显示的删除按钮在手机上永远看不见：
                    // 粗指针设备上始终显示，并把点击区放大到 40px，桌面细指针保持
                    // hover 才显示的原行为。
                    className="shrink-0 cursor-pointer rounded-full p-1 text-neutral-400 opacity-0 hover:bg-black/10 hover:text-red-500 focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:p-2 pointer-coarse:opacity-100 dark:hover:bg-white/10"
                    onClick={() => {
                      setSessions((prev) => prev.filter((x) => x.id !== s.id))
                      if (s.id === activeId) setActiveId(null)
                    }}
                  >
                    <HugeiconsIcon icon={Delete02Icon} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-black/10 pt-3 dark:border-white/10">
        <div className="flex items-center px-1">
          <Switch
            checked={dark}
            onChange={setDark}
            label="深色模式"
            labelSide="left"
            size="md"
          />
        </div>
        <GlassButton
          size="md"
          className="w-full"
          icon={<HugeiconsIcon icon={Download02Icon} />}
          iconPosition="start"
          onClick={() => setInstallOpen(true)}
        >
          装到桌面
        </GlassButton>
      </div>
    </div>
  )

  // 手机（触屏设备）回车换行不发送：手机键盘没有 Shift，Enter 发送就打不出
  // 换行，发送只走紫色发送箭头按钮。桌面保持 Enter 发送、Shift+Enter 换行。
  // pointer: coarse 只认主指针是触屏的设备，带触屏的笔记本（主指针是鼠标）
  // 不受影响。每次渲染都现算，换设备/接鼠标后下次渲染自动跟上。
  const isCoarsePointer =
    typeof window !== 'undefined' &&
    window.matchMedia('(pointer: coarse)').matches

  const chatArea = (
    <div
      className="relative flex min-h-0 min-w-0 flex-1 flex-col"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div
        ref={registerScrollEl}
        onScroll={onChatScroll}
        className="nice-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6"
      >
        {messages.length === 0 ? (
          <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center gap-6 py-8">
            <span className="flex items-center justify-center text-violet-500 dark:text-violet-400">
              <HugeiconsIcon icon={SparklesIcon} size={64} />
            </span>
            <h1 className="text-center text-[28px] font-semibold leading-snug text-neutral-900 dark:text-white">
              随时准备好，只等你需要
            </h1>
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
            {messages.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[80%] rounded-2xl bg-violet-600 px-3.5 py-2.5 text-white">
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
                    {m.content !== '' && (
                      <Markdown content={m.content} compact />
                    )}
                  </div>
                </div>
              ) : (
                <div key={m.id} className="flex gap-3">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-violet-600/15 text-violet-700 dark:bg-white/15 dark:text-violet-200">
                    <HugeiconsIcon icon={SparklesIcon} />
                  </span>
                  <div className="min-w-0 flex-1">
                    {m.content !== '' ? (
                      <Markdown content={m.content} compact />
                    ) : (
                      <p className="whitespace-pre-wrap break-words text-[15px] leading-[1.7] text-neutral-800 dark:text-neutral-100">
                        {sending ? '正在思考…' : ''}
                      </p>
                    )}
                    {m.content !== '' &&
                      !(sending && m.id === messages[messages.length - 1]?.id) && (
                        <div className="mt-1 flex">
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
                    {m.sources && m.sources.length > 0 && (
                      <div className="mt-2 border-t border-black/10 pt-2 dark:border-white/10">
                        <p className="mb-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                          来源
                        </p>
                        <ul className="flex flex-col gap-1">
                          {m.sources.map((s) => (
                            <li key={s.url}>
                              <a
                                href={s.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs break-all text-violet-600 underline hover:text-violet-800 dark:text-violet-300"
                              >
                                {s.title || s.url}
                              </a>
                            </li>
                          ))}
                        </ul>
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
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center border-2 border-dashed border-violet-500 bg-violet-500/10">
          <p className="rounded-full bg-violet-600 px-4 py-2 text-base font-medium text-white">
            松手上传文件
          </p>
        </div>
      )}

      <div className="safe-bottom px-3 pb-3 sm:px-6">
        <div className="mx-auto w-full max-w-3xl">
          {attachments.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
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
          {/* 发现新版本：输入框里有字或正在生成时不悄悄刷新，只显示这条
              提示，点它才刷新；× 是暂不更新，同一个版本不再弹。 */}
          {updateAvailable && (
            <div
              data-testid="update-banner"
              className="mb-2 flex items-center gap-2 rounded-full bg-violet-600/90 px-3 py-2 text-sm text-white shadow-lg"
            >
              <button
                type="button"
                data-testid="update-now"
                onClick={() => window.location.reload()}
                className="min-w-0 flex-1 cursor-pointer truncate bg-transparent text-left outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                发现新版本，点这里更新
              </button>
              <button
                type="button"
                data-testid="update-dismiss"
                aria-label="暂不更新"
                onClick={() => {
                  dismissedVersionRef.current = pendingVersionRef.current
                  updateAvailableRef.current = false
                  setUpdateAvailable(false)
                }}
                className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/20 outline-none hover:bg-white/30 focus-visible:ring-2 focus-visible:ring-white"
              >
                <HugeiconsIcon icon={Cancel01Icon} />
              </button>
            </div>
          )}
          <GlassCard live className="p-2">
            {/* Muse 式输入框：输入在上、工具行在下；源码里两行保持
                工具行在前、输入行在后，用 order 调换视觉顺序，少挪代码 */}
            <div className="flex flex-col">
            {/* 底部工具行：左边 ＋号 + 模型 pill + 联网 + 拍照 + 播报，
                右边麦克风 + 发送 */}
            <div className="order-2 mt-1 flex items-center gap-1 px-1">
              <GlassButton
                size="sm"
                className="shrink-0 !px-0 w-8"
                icon={<HugeiconsIcon icon={PlusSignIcon} />}
                aria-label="添加附件"
                aria-expanded={plusMenuOpen}
                aria-haspopup="menu"
                title="添加附件"
                disabled={sending}
                onClick={togglePlusMenu}
              >
                <span className="sr-only">添加附件</span>
              </GlassButton>
              {modelTrigger}
              <GlassButton
                size="sm"
                material={searchOn ? 'tinted' : 'clear'}
                className={`shrink-0 !px-0 w-8 ${searchOn ? 'bg-[#7c3aed] text-white' : ''}`}
                icon={<HugeiconsIcon icon={Globe02Icon} />}
                aria-label="联网搜索"
                aria-pressed={searchOn}
                title={searchOn ? '联网搜索已开启' : '联网搜索'}
                disabled={sending}
                onClick={toggleSearch}
              >
                <span className="sr-only">联网搜索</span>
              </GlassButton>
              <GlassButton
                size="sm"
                className="shrink-0 !px-0 w-8"
                icon={<HugeiconsIcon icon={Camera01Icon} />}
                aria-label="拍照上传"
                title="拍照上传"
                disabled={sending}
                onClick={() => cameraInputRef.current?.click()}
              >
                <span className="sr-only">拍照上传</span>
              </GlassButton>
              <GlassButton
                size="sm"
                material={speaking || voiceOn ? 'tinted' : 'clear'}
                className={`shrink-0 !px-0 w-8 ${speaking ? 'bg-[#dc2626] text-white' : voiceOn ? 'bg-[#7c3aed] text-white' : ''}`}
                icon={
                  <HugeiconsIcon
                    icon={
                      speaking
                        ? Cancel01Icon
                        : voiceOn
                          ? VolumeHighIcon
                          : VolumeMute01Icon
                    }
                  />
                }
                aria-label={speaking ? '停止播报' : '语音播报'}
                aria-pressed={voiceOn}
                title={
                  speaking
                    ? '正在播报，点一下停止'
                    : voiceOn
                      ? '语音播报已开启'
                      : '语音播报'
                }
                onClick={toggleVoice}
              >
                <span className="sr-only">语音播报</span>
              </GlassButton>
              <span className="ml-auto flex items-center gap-1.5">
                <GlassButton
                  size="md"
                  material={listening ? 'tinted' : 'clear'}
                  className={`shrink-0 !px-0 w-10 ${listening ? 'bg-[#dc2626] text-white animate-pulse' : ''}`}
                  icon={<HugeiconsIcon icon={Mic01Icon} />}
                  aria-label="语音输入"
                  aria-pressed={listening}
                  title={listening ? '正在聆听，点一下停止' : '语音输入'}
                  disabled={sending}
                  onClick={toggleListening}
                >
                  <span className="sr-only">语音输入</span>
                </GlassButton>
                {sending ? (
                  <GlassButton
                    size="md"
                    material="tinted"
                    className="shrink-0 !px-0 w-10 bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                    icon={<HugeiconsIcon icon={Cancel01Icon} />}
                    aria-label="停止"
                    title="停止"
                    onClick={stopGenerating}
                  >
                    <span className="sr-only">停止</span>
                  </GlassButton>
                ) : (
                  <GlassButton
                    size="md"
                    material="tinted"
                    className="shrink-0 !px-0 w-10 bg-violet-600 text-white"
                    icon={<HugeiconsIcon icon={ArrowUp02Icon} />}
                    aria-label="发送"
                    title="发送"
                    disabled={!input.trim() && attachments.length === 0}
                    onClick={() => void send(input)}
                  >
                    <span className="sr-only">发送</span>
                  </GlassButton>
                )}
              </span>
            </div>
            {/* 输入行：输入框（默认一行），字多自动长高；按钮都在下面工具行 */}
            <div className="order-1 px-1 pb-1">
              <textarea
                ref={registerChatInputEl}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onPaste={onPaste}
                onFocus={(e) => {
                  // iOS 兜底：键盘弹开后如果输入框仍在可视区外，把它滚进来。
                  // 桌面没有虚拟键盘时 visualViewport 高度等于 innerHeight，
                  // 条件不成立，不做任何事。
                  const el = e.currentTarget
                  window.setTimeout(() => {
                    const vv = window.visualViewport
                    if (vv && vv.height < window.innerHeight - 10) {
                      el.scrollIntoView({ block: 'nearest' })
                    }
                  }, 300)
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return
                  // 手机：回车只换行，不拦截默认行为（浏览器在 textarea 里
                  // 插入换行），不发送；发送只走紫色箭头按钮。
                  if (isCoarsePointer) return
                  // 桌面：Enter 发送，Shift+Enter 换行（默认行为）。
                  if (!e.shiftKey) {
                    e.preventDefault()
                    void send(input)
                  }
                }}
                placeholder={
                  isCoarsePointer
                    ? '输入消息，回车换行，点右侧箭头发送'
                    : '输入消息，Enter 发送，Shift+Enter 换行'
                }
                aria-label="输入消息"
                rows={1}
                className="nice-scroll block w-full resize-none bg-transparent px-3 py-2 text-[15px] text-neutral-900 outline-none placeholder:text-neutral-400 dark:text-white"
              />
            </div>
            </div>
          </GlassCard>
          <p className="mt-2 text-center text-xs text-neutral-500 dark:text-neutral-400">
            {listening
              ? '正在聆听，说完会自动发送，发送前有 1.5 秒可以改文字'
              : speaking
                ? '正在朗读回答，点喇叭可停止'
                : effectiveSelection
                  ? `已连接 ${selectedLabel}`
                  : serverStatus === null
                    ? '正在确认模型状态…'
                    : '管理员尚未接入模型'}
            {error ? ` · ${error}` : ''}
          </p>
        </div>
      </div>
    </div>
  )

  return (
    <div
      ref={rootRef}
      style={{ height: 'calc(100dvh - var(--kb-offset, 0px))' }}
      className="relative w-full overflow-hidden bg-white text-neutral-900 dark:bg-transparent dark:text-white"
    >
      <div className="backdrop-scene" aria-hidden>
        <div className="blob left-[8%] top-[6%] hidden size-72 bg-violet-400/50 dark:block dark:bg-violet-600/40" />
        <div className="blob blob-b right-[10%] top-[12%] hidden size-80 bg-pink-300/50 dark:block dark:bg-pink-600/30" />
        <div className="blob blob-c bottom-[8%] left-[30%] hidden size-96 bg-sky-300/50 dark:block dark:bg-sky-600/30" />
      </div>

      {/* 附件的文件选择框只渲染一次（桌面和手机共用同一份对话区，
          放对话区里会出现两个）；附件按钮点它打开系统文件选择。 */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif,.txt,.md"
        aria-label="选择要上传的文件"
        className="hidden"
        onChange={(e) => {
          void addFiles(e.target.files ?? [])
          // 同一个文件下次还能再选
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
        onChange={(e) => {
          void addFiles(e.target.files ?? [])
          // 同一张图片下次还能再选
          e.target.value = ''
        }}
      />
      {/* 拍照的 input：只渲染一次，和上面文件选择框放一起。 */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="拍照上传"
        className="hidden"
        onChange={(e) => {
          void addFiles(e.target.files ?? [])
          // 同一张照片下次还能再拍
          e.target.value = ''
        }}
      />

      {/* 桌面版：左栏历史（汉堡可收起）+ 顶栏 + 中间对话 */}
      <div
        className={`relative hidden h-full md:grid ${
          sidebarCollapsed
            ? 'md:grid-cols-[minmax(0,1fr)]'
            : 'md:grid-cols-[280px_minmax(0,1fr)]'
        }`}
      >
        {!sidebarCollapsed && (
          <aside className="min-h-0 border-r border-white/40 bg-white/45 dark:border-white/10 dark:bg-black/25">
            {sidebar}
          </aside>
        )}
        <div className="flex min-h-0 min-w-0 flex-col">
          {topBar}
          {view === 'image' ? (
            <ImagePage
              resetNonce={imageResetNonce}
              genTask={genTask}
              imageHistory={imageHistory}
              onStartImageGeneration={(prompt, aspect, quality, referenceImage) =>
                void startImageGeneration(prompt, aspect, quality, referenceImage)
              }
              onCancelImageGeneration={cancelImageGeneration}
              onPushImageHistory={pushImageHistory}
              onRemoveImageHistory={removeImageHistory}
              onShowHistoryGenerated={showHistoryGenerated}
            />
          ) : view === 'prompts' ? (
            <PromptPage onSendToChat={sendPromptToChat} />
          ) : view === 'study' ? (
            <StudyPage
              modelId={effectiveSelection}
              serverReady={serverReady}
              serverModels={serverModels}
              quotas={quotas}
              effort={effort}
              onEffortChange={setEffort}
              onSelectModel={setSelection}
            />
          ) : (
            chatArea
          )}
        </div>
      </div>

      {/* 手机版：顶栏 + 中间对话 + 侧边栏抽屉 */}
      <div className="relative flex h-full flex-col md:hidden">
        {topBar}
        {view === 'image' ? (
          <ImagePage
            resetNonce={imageResetNonce}
            genTask={genTask}
            imageHistory={imageHistory}
            onStartImageGeneration={(prompt, aspect, quality, referenceImage) =>
              void startImageGeneration(prompt, aspect, quality, referenceImage)
            }
            onCancelImageGeneration={cancelImageGeneration}
            onPushImageHistory={pushImageHistory}
            onRemoveImageHistory={removeImageHistory}
            onShowHistoryGenerated={showHistoryGenerated}
          />
        ) : view === 'prompts' ? (
          <PromptPage onSendToChat={sendPromptToChat} />
        ) : view === 'study' ? (
          <StudyPage
            modelId={effectiveSelection}
            serverReady={serverReady}
            serverModels={serverModels}
            quotas={quotas}
            effort={effort}
            onEffortChange={setEffort}
            onSelectModel={setSelection}
          />
        ) : (
          chatArea
        )}
      </div>

      {/* 手机抽屉 */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="关闭历史记录"
            className="absolute inset-0 cursor-pointer bg-black/40"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-[85%] max-w-80 overflow-hidden border-r border-white/40 bg-white/80 backdrop-blur-xl dark:bg-neutral-900/90">
            {sidebar}
          </aside>
        </div>
      )}

      {/* 模型下拉面板：点输入卡片工具栏里的模型 pill 拉出，往上弹，
          列服务端配好的模型 */}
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

      {modelPanelOpen && serverReady && effectiveSelection && (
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
              {/* 面板内容放内层滚动：GlassCard 自己不能滚——它的 WebGL 玻璃
                  canvas 钉在滚动内容顶部、高度只等于可见高，列表往下滚时
                  canvas 跟着滚走，玻璃画上第一帧后 host 的 CSS 白底又被
                  [data-glass-ready] 拿掉，面板底部就全透明露底。外层卡片
                  不滚、只内层滚，玻璃永远盖满整张卡片。 */}
              <div className="nice-scroll min-h-0 overflow-y-auto">
              {/* 当前模型行：带 ⚡ 图标、思考等级和 > 箭头，点一下展开/收起
                  下面的模型列表（见图一/图二）。 */}
              <button
                type="button"
                aria-label="展开或收起模型列表"
                aria-expanded={listExpanded}
                onClick={() => setListExpanded((v) => !v)}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-2xl px-3 py-3 text-left outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-[#3291FF] dark:hover:bg-white/10"
              >
                <span className="flex size-6 shrink-0 items-center justify-center text-violet-600 dark:text-violet-300">
                  <HugeiconsIcon icon={ZapIcon} />
                </span>
                <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-neutral-900 dark:text-white">
                  {selectedLabel}
                </span>
                <span className="shrink-0 rounded-lg bg-black/5 px-2 py-1 text-[13px] leading-4 text-neutral-600 dark:bg-white/10 dark:text-neutral-300">
                  {EFFORT_LABELS[effort]}
                </span>
                <span
                  className={`flex shrink-0 text-neutral-400 transition-transform ${listExpanded ? 'rotate-90' : ''}`}
                >
                  <HugeiconsIcon icon={ChevronRightIcon} />
                </span>
              </button>

              {/* 思考等级三档滑块：带圆点刻度、已选部分填充色、圆钮；
                  拖动或点下面的档位名切换轻度/中度/深度。 */}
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
                      if (next) setEffort(next)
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
                      aria-label={`思考等级${EFFORT_LABELS[lv]}`}
                      aria-pressed={effort === lv}
                      onClick={() => setEffort(lv)}
                      className={`text-[11px] leading-4 ${effort === lv ? 'font-medium text-neutral-900 dark:text-white' : 'text-neutral-500 dark:text-neutral-400'}`}
                    >
                      {EFFORT_LABELS[lv]}
                    </button>
                  ))}
                </div>
              </div>

              {/* 模型列表：默认收起，点上面当前模型行展开；
                  第一项就是默认第一个模型，不另造“推荐模型集”概念。 */}
              {listExpanded && (
                <div className="mt-1 border-t border-black/5 pt-1 dark:border-white/10">
                  {modelOptions.map((m) => {
                    const selected = m.value === effectiveSelection
                    return (
                      <button
                        key={m.value}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        onClick={() => {
                          // 在这个对话里换模型，只改这个对话的：全局
                          // selection 和当前对话存的 modelId 一起换，
                          // 其他对话不动；没有对话时只换全局选择，
                          // 下个新对话会沿用它。
                          setSelection(m.value)
                          if (activeId) {
                            updateSession(activeId, (s) => ({
                              ...s,
                              modelId: m.value,
                            }))
                          }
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
                            <QuotaBar quota={quotaFor(m.model)} />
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

      {/* 装到桌面弹窗 */}
      <GlassDialog open={installOpen} onOpenChange={setInstallOpen}>
        <GlassDialogContent>
          <GlassDialogTitle>装到桌面</GlassDialogTitle>
          <GlassDialogDescription>
            把星星 AI 装成一个应用，打开就像原生应用一样。
          </GlassDialogDescription>
          <div className="mt-4 flex flex-col gap-3 text-sm leading-6 text-neutral-700 dark:text-neutral-200">
            <p>
              <strong>电脑 Chrome / Edge：</strong>
              打开网站后，点地址栏右侧的「安装」图标，或点浏览器菜单 →「安装星星 AI」。
            </p>
            <p>
              <strong>iPhone Safari：</strong>
              点底部分享按钮 →「添加到主屏幕」。
            </p>
            <p>
              <strong>安卓 Chrome：</strong>
              点右上角菜单 →「安装应用」或「添加到主屏幕」。
            </p>
          </div>
          <GlassDialogFooter>
            <GlassDialogClose>知道了</GlassDialogClose>
            <GlassDialogClose variant="solid">完成</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  )
}
