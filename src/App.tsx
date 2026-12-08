import { useEffect, useMemo, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  ArrowUp02Icon,
  Cancel01Icon,
  Delete02Icon,
  Download02Icon,
  Menu01Icon,
  PlusSignIcon,
  Search01Icon,
  Settings02Icon,
  SparklesIcon,
  StarIcon,
} from '@hugeicons/core-free-icons'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import {
  GlassBadge,
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassCard,
  GlassTabs,
} from '@/components/liquid-glass'
import { GlassDialog } from '@/components/liquid-glass/glass-dialog'
import {
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { Switch } from '@/components/liquid-glass/controls/Switch'
import {
  PROVIDERS,
  defaultConfig,
  demoReply,
  streamChatCompletion,
  titleFor,
  uid,
} from '@/lib/chat'
import type {
  AppConfig,
  ChatMessage,
  ChatSession,
  ProviderConfig,
  ProviderId,
} from '@/lib/chat'

const LS_SESSIONS = 'xingxing-ai:sessions:v1'
const LS_CONFIG = 'xingxing-ai:config:v1'
const LS_PROVIDER = 'xingxing-ai:provider:v1'
const LS_DARK = 'xingxing-ai:dark:v1'

const QUICK_PROMPTS = [
  { title: '帮我写邮件', desc: '主题、开头、结尾一次写好' },
  { title: '做一份学习计划', desc: '每天 1 小时，7 天可执行' },
  { title: '周末放松计划', desc: '两天安排，留出休息时间' },
  { title: '润色会议通知', desc: '时间地点准备事项写清楚' },
]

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

function loadConfig(): AppConfig {
  try {
    const raw = localStorage.getItem(LS_CONFIG)
    if (!raw) return defaultConfig()
    return { ...defaultConfig(), ...(JSON.parse(raw) as Partial<AppConfig>) }
  } catch {
    return defaultConfig()
  }
}

function loadProvider(): ProviderId {
  const raw = localStorage.getItem(LS_PROVIDER)
  return raw === 'magpie' || raw === 'gemini' || raw === 'openai' || raw === 'deepseek'
    ? raw
    : 'demo'
}

function newSession(): ChatSession {
  return { id: uid(), title: '新的对话', createdAt: Date.now(), messages: [] }
}

export default function App() {
  const [sessions, setSessions] = useState<ChatSession[]>(loadSessions)
  const [activeId, setActiveId] = useState<string | null>(
    () => loadSessions()[0]?.id ?? null,
  )
  const [provider, setProvider] = useState<ProviderId>(loadProvider)
  const [config, setConfig] = useState<AppConfig>(loadConfig)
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
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [installOpen, setInstallOpen] = useState(false)
  const [editProvider, setEditProvider] = useState<ProviderId>('magpie')
  const [draft, setDraft] = useState<ProviderConfig>(() => loadConfig().magpie)

  const scrollRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const timerRef = useRef<number | null>(null)

  const active = sessions.find((s) => s.id === activeId) ?? null
  const messages: ChatMessage[] = active?.messages ?? []
  const currentCfg = config[provider]
  const connected = provider !== 'demo' && currentCfg.apiKey.trim() !== ''

  useEffect(() => {
    localStorage.setItem(LS_SESSIONS, JSON.stringify(sessions))
  }, [sessions])

  useEffect(() => {
    localStorage.setItem(LS_CONFIG, JSON.stringify(config))
  }, [config])

  useEffect(() => {
    localStorage.setItem(LS_PROVIDER, provider)
  }, [provider])

  useEffect(() => {
    localStorage.setItem(LS_DARK, dark ? '1' : '0')
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, sending])

  useEffect(
    () => () => {
      abortRef.current?.abort()
      if (timerRef.current !== null) window.clearInterval(timerRef.current)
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
    const s = newSession()
    setSessions((prev) => [s, ...prev])
    setActiveId(s.id)
    setDrawerOpen(false)
    setError('')
  }

  function stopGenerating() {
    abortRef.current?.abort()
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
    setSending(false)
  }

  async function send(text: string) {
    const q = text.trim()
    if (!q || sending) return
    let session = active
    if (!session) {
      session = newSession()
      setSessions((prev) => [session as ChatSession, ...prev])
      setActiveId(session.id)
    }
    const sessionId = session.id
    const userMsg: ChatMessage = { id: uid(), role: 'user', content: q }
    const assistantMsg: ChatMessage = { id: uid(), role: 'assistant', content: '' }
    updateSession(sessionId, (s) => ({
      ...s,
      title: s.messages.length === 0 ? titleFor(q) : s.title,
      messages: [...s.messages, userMsg, assistantMsg],
    }))
    setInput('')
    setError('')
    setSending(true)

    if (provider === 'demo' || !connected) {
      const full = demoReply(q)
      let i = 0
      // 每次多吐几个字、间隔放宽：每 tick 都重渲染整页玻璃，
      // 低端设备上小步快跑反而更卡。
      timerRef.current = window.setInterval(() => {
        i = Math.min(full.length, i + 6)
        const part = full.slice(0, i)
        updateSession(sessionId, (s) => ({
          ...s,
          messages: s.messages.map((m) =>
            m.id === assistantMsg.id ? { ...m, content: part } : m,
          ),
        }))
        if (i >= full.length) {
          if (timerRef.current !== null) window.clearInterval(timerRef.current)
          timerRef.current = null
          setSending(false)
        }
      }, 28)
      return
    }

    const history = [
      ...session.messages,
      userMsg,
    ].map((m) => ({ role: m.role, content: m.content }))
    const controller = new AbortController()
    abortRef.current = controller
    try {
      await streamChatCompletion(
        currentCfg,
        history,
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
      )
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
      const msg = (e as Error).message || '调用失败，请检查连接设置'
      setError(msg)
      updateSession(sessionId, (s) => ({
        ...s,
        messages: s.messages.map((m) =>
          m.id === assistantMsg.id
            ? { ...m, content: `调用失败：${msg}。可以检查右上角「连接模型」里的地址、Key 与模型名，或先切回演示模式。` }
            : m,
        ),
      }))
    } finally {
      setSending(false)
    }
  }

  function openSettings(forProvider?: ProviderId) {
    const p = forProvider ?? provider
    setEditProvider(p)
    setDraft({ ...config[p] })
    setSettingsOpen(true)
  }

  function saveSettings() {
    setConfig((prev) => ({ ...prev, [editProvider]: { ...draft } }))
    setSettingsOpen(false)
  }

  const providerOptions = PROVIDERS.map((p) => ({ value: p.id, label: p.label }))
  const editPreset = PROVIDERS.find((p) => p.id === editProvider) ?? PROVIDERS[0]

  const sidebar = (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3">
      <div className="flex items-center gap-2 px-1 pt-1">
        <span className="flex size-9 items-center justify-center rounded-full bg-violet-600 text-white">
          <HugeiconsIcon icon={StarIcon} />
        </span>
        <span className="text-base font-semibold text-neutral-900 dark:text-white">
          星星 AI
        </span>
        <GlassBadge>Beta</GlassBadge>
      </div>

      <GlassButton
        size="md"
        material="tinted"
        className="w-full bg-violet-600 text-white"
        icon={<HugeiconsIcon icon={PlusSignIcon} />}
        iconPosition="start"
        onClick={startNewChat}
      >
        新对话
      </GlassButton>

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
                      setActiveId(s.id)
                      setDrawerOpen(false)
                    }}
                  >
                    {s.title}
                  </button>
                  <button
                    type="button"
                    aria-label={`删除对话 ${s.title}`}
                    className="shrink-0 cursor-pointer rounded-full p-1 text-neutral-400 opacity-0 hover:bg-black/10 hover:text-red-500 focus-visible:opacity-100 group-hover:opacity-100 dark:hover:bg-white/10"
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
        <GlassButtonGroup aria-label="设置与安装" className="w-full">
          <GlassButtonGroupItem
            aria-label="连接模型"
            onClick={() => openSettings()}
          >
            <HugeiconsIcon icon={Settings02Icon} />
            连接模型
          </GlassButtonGroupItem>
          <GlassButtonGroupItem
            aria-label="装到桌面"
            onClick={() => setInstallOpen(true)}
          >
            <HugeiconsIcon icon={Download02Icon} />
            装到桌面
          </GlassButtonGroupItem>
        </GlassButtonGroup>
      </div>
    </div>
  )

  const chatArea = (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        className="nice-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6"
      >
        {messages.length === 0 ? (
          <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center gap-5 py-8">
            <GlassCard live className="flex flex-col items-center gap-2 p-6 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-violet-600 text-white">
                <HugeiconsIcon icon={SparklesIcon} />
              </span>
              <h1 className="text-xl font-semibold text-neutral-900 dark:text-white">
                你好，今天想聊点什么？
              </h1>
              <p className="max-w-md text-sm leading-6 text-neutral-600 dark:text-neutral-300">
                写邮件、排学习计划、做周末安排、润色通知都可以直接问。
                {connected
                  ? '已连接模型，可以直接对话。'
                  : '当前是演示模式，连接模型后可以获得真实回答。'}
              </p>
            </GlassCard>
            <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
              {QUICK_PROMPTS.map((q) => (
                <GlassCard
                  key={q.title}
                  className="cursor-pointer p-4 text-left"
                  onClick={() => void send(q.title)}
                >
                  <p className="text-sm font-medium text-neutral-900 dark:text-white">
                    {q.title}
                  </p>
                  <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                    {q.desc}
                  </p>
                </GlassCard>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
            {messages.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="flex justify-end">
                  <GlassCard
                    material="tinted"
                    className="max-w-[85%] bg-violet-600 px-4 py-3 text-white"
                  >
                    <p className="whitespace-pre-wrap break-words text-[15px] leading-7">
                      {m.content}
                    </p>
                  </GlassCard>
                </div>
              ) : (
                <div key={m.id} className="flex gap-2">
                  <span className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-full bg-violet-600/15 text-violet-700 dark:bg-white/15 dark:text-violet-200">
                    <HugeiconsIcon icon={SparklesIcon} />
                  </span>
                  <div className="min-w-0 flex-1 rounded-2xl bg-white/55 px-4 py-3 dark:bg-black/30">
                    <p className="whitespace-pre-wrap break-words text-[15px] leading-7 text-neutral-800 dark:text-neutral-100">
                      {m.content || (sending ? '正在思考…' : '')}
                    </p>
                  </div>
                </div>
              ),
            )}
          </div>
        )}
      </div>

      <div className="safe-bottom px-3 pb-3 sm:px-6">
        <div className="mx-auto w-full max-w-3xl">
          <GlassCard live className="p-2">
            <div className="flex items-end gap-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void send(input)
                  }
                }}
                placeholder="输入消息，Enter 发送，Shift+Enter 换行"
                aria-label="输入消息"
                rows={2}
                className="nice-scroll min-w-0 flex-1 resize-none bg-transparent px-3 py-2 text-[15px] text-neutral-900 outline-none placeholder:text-neutral-400 dark:text-white"
              />
              {sending ? (
                <GlassButton
                  size="md"
                  material="tinted"
                  className="shrink-0 bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                  icon={<HugeiconsIcon icon={Cancel01Icon} />}
                  onClick={stopGenerating}
                >
                  停止
                </GlassButton>
              ) : (
                <GlassButton
                  size="md"
                  material="tinted"
                  className="shrink-0 bg-violet-600 text-white"
                  icon={<HugeiconsIcon icon={ArrowUp02Icon} />}
                  aria-label="发送"
                  disabled={!input.trim()}
                  onClick={() => void send(input)}
                >
                  发送
                </GlassButton>
              )}
            </div>
          </GlassCard>
          <p className="mt-2 text-center text-xs text-neutral-500 dark:text-neutral-400">
            {provider === 'demo'
              ? '演示模式 · 不会产生费用'
              : connected
                ? `已连接 ${PROVIDERS.find((p) => p.id === provider)?.label} · ${currentCfg.model}`
                : `${PROVIDERS.find((p) => p.id === provider)?.label} 未填 Key · 先走演示回答，请在连接模型里填写`}
            {error ? ` · ${error}` : ''}
          </p>
        </div>
      </div>
    </div>
  )

  return (
    <div className="relative h-dvh w-full overflow-hidden text-neutral-900 dark:text-white">
      <div className="backdrop-scene" aria-hidden>
        <div className="blob left-[8%] top-[6%] size-72 bg-violet-400/50 dark:bg-violet-600/40" />
        <div className="blob blob-b right-[10%] top-[12%] size-80 bg-pink-300/50 dark:bg-pink-600/30" />
        <div className="blob blob-c bottom-[8%] left-[30%] size-96 bg-sky-300/50 dark:bg-sky-600/30" />
      </div>

      {/* 桌面版：左栏历史 + 顶栏换模型 + 中间对话 */}
      <div className="relative hidden h-full grid-cols-[280px_minmax(0,1fr)] md:grid">
        <aside className="min-h-0 border-r border-white/40 bg-white/45 dark:border-white/10 dark:bg-black/25">
          {sidebar}
        </aside>
        <div className="flex min-h-0 min-w-0 flex-col">
          <header className="safe-top flex h-14 shrink-0 items-center gap-2 px-4">
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-neutral-800 dark:text-neutral-100">
              {active?.title ?? '星星 AI'}
            </span>
            <GlassTabs
              aria-label="选择模型"
              size="md"
              options={providerOptions}
              value={provider}
              onValueChange={setProvider}
            />
            <GlassButton
              size="md"
              icon={<HugeiconsIcon icon={Settings02Icon} />}
              iconPosition="start"
              onClick={() => openSettings()}
            >
              连接模型
            </GlassButton>
          </header>
          {chatArea}
        </div>
      </div>

      {/* 手机版：顶栏 + 底部输入 + 侧边栏抽屉 */}
      <div className="relative flex h-full flex-col md:hidden">
        <header className="safe-top flex h-14 shrink-0 items-center gap-2 px-3">
          <GlassButton
            size="md"
            className="w-10 !px-0"
            icon={<HugeiconsIcon icon={Menu01Icon} />}
            aria-label="打开历史记录"
            onClick={() => setDrawerOpen(true)}
          />
          <span className="min-w-0 flex-1 truncate text-base font-semibold">
            星星 AI
          </span>
          <GlassButton
            size="md"
            className="w-10 !px-0"
            icon={<HugeiconsIcon icon={Settings02Icon} />}
            aria-label="连接模型"
            onClick={() => openSettings()}
          />
        </header>
        <div className="nice-scroll shrink-0 overflow-x-auto px-3 pb-1">
          <GlassTabs
            aria-label="选择模型"
            size="sm"
            options={providerOptions}
            value={provider}
            onValueChange={setProvider}
          />
        </div>
        {chatArea}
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

      {/* 连接模型弹窗 */}
      <GlassDialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <GlassDialogContent>
          <GlassDialogTitle>连接模型</GlassDialogTitle>
          <GlassDialogDescription>
            Key 只保存在当前浏览器本地，不会上传。选一个提供方，填好地址、Key 与模型名后保存即可使用。
          </GlassDialogDescription>
          <div className="mt-4 flex flex-col gap-4">
            <GlassTabs
              aria-label="选择提供方"
              size="md"
              options={providerOptions}
              value={editProvider}
              onValueChange={(v) => {
                setEditProvider(v)
                setDraft({ ...config[v] })
              }}
            />
            <p className="text-sm text-neutral-600 dark:text-neutral-300">
              {editPreset.hint}
            </p>
            <div className="flex min-h-0 flex-col gap-4 overflow-y-auto">
              <Field name="baseUrl">
                <FieldLabel>接口地址</FieldLabel>
                <GlassInput
                  size="lg"
                  className="w-full"
                  defaultValue={draft.baseUrl}
                  placeholder={editPreset.defaults.baseUrl}
                  onValueChange={(v) => setDraft((d) => ({ ...d, baseUrl: v }))}
                />
              </Field>
              <Field name="apiKey">
                <FieldLabel>Key</FieldLabel>
                <GlassInput
                  size="lg"
                  type="password"
                  className="w-full"
                  defaultValue={draft.apiKey}
                  placeholder="粘贴 Key，保存在本地浏览器"
                  onValueChange={(v) => setDraft((d) => ({ ...d, apiKey: v }))}
                />
              </Field>
              <Field name="model">
                <FieldLabel>模型名</FieldLabel>
                <GlassInput
                  size="lg"
                  className="w-full"
                  defaultValue={draft.model}
                  placeholder={editPreset.defaults.model}
                  onValueChange={(v) => setDraft((d) => ({ ...d, model: v }))}
                />
              </Field>
            </div>
          </div>
          <GlassDialogFooter>
            <GlassDialogClose>取消</GlassDialogClose>
            <GlassButton
              size="md"
              material="tinted"
              className="bg-violet-600 text-white"
              onClick={saveSettings}
            >
              保存
            </GlassButton>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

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
