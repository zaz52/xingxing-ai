/**
 * 语音对话：浏览器内置 Web Speech API，全程免费、不用 Key、不用注册。
 * - 语音输入：SpeechRecognition / webkitSpeechRecognition，zh-CN。
 * - 语音播报：speechSynthesis，zh-CN，优先挑中文嗓音。
 * iPhone 自带 Safari 不支持 SpeechRecognition，调用前先用
 * isVoiceInputSupported() 判断，不支持时由界面提示，不要静默没反应。
 */

// 识别到最终结果后，自动发送前留给用户看文字、纠正的等待时间。
export const VOICE_AUTOSEND_DELAY_MS = 1500
// 播报截断：回答太长只读前这么多字，避免读个没完。
export const MAX_SPEAK_CHARS = 5000

type RecognitionResultLike = {
  isFinal: boolean
  0?: { transcript?: string }
  length: number
}

type RecognitionEventLike = {
  resultIndex: number
  results: ArrayLike<RecognitionResultLike>
}

type RecognitionLike = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: RecognitionEventLike) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

type RecognitionCtor = new () => RecognitionLike

declare global {
  interface Window {
    SpeechRecognition?: RecognitionCtor
    webkitSpeechRecognition?: RecognitionCtor
  }
}

export function isVoiceInputSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    (typeof window.SpeechRecognition === 'function' ||
      typeof window.webkitSpeechRecognition === 'function')
  )
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.speechSynthesis !== 'undefined'
  )
}

/**
 * 语音输入：开始一次识别（continuous=false，识别到一句、静音后自动结束）。
 * onInterim 实时给显示文字（最终结果 + 进行中的识别），onFinal 在拿到
 * 最终结果时给完整文字，onEnd 在识别真正结束时调用（用户点停、
 * 静音自动停、出错都会走到这里）。返回 { stop }，点麦克风可随时停。
 */
export function startListening(cbs: {
  onInterim: (text: string) => void
  onFinal: (text: string) => void
  onError: (message: string) => void
  onEnd: () => void
}): { stop: () => void } | null {
  const Ctor =
    window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null
  if (!Ctor) return null
  let rec: RecognitionLike
  try {
    rec = new Ctor()
  } catch {
    return null
  }
  rec.lang = 'zh-CN'
  rec.interimResults = true
  rec.continuous = false
  let finalText = ''
  let lastInterim = ''
  let finished = false
  // 出错或用户点停后 onend 还会再触发一次，finished 防重复上报。
  const finishFinal = () => {
    if (finished) return
    finished = true
    const text = finalText || lastInterim
    if (text.trim()) cbs.onFinal(text)
  }
  rec.onresult = (e) => {
    let interim = ''
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i]
      const transcript = r[0]?.transcript ?? ''
      if (r.isFinal) finalText += transcript
      else interim += transcript
    }
    if (finalText) {
      lastInterim = ''
      cbs.onInterim(finalText + interim)
      // 有最终结果就先给界面一份完整文字（onEnd 时不再重复发）。
      if (!finished) {
        finished = true
        cbs.onFinal(finalText + interim)
      }
    } else if (interim) {
      lastInterim = interim
      cbs.onInterim(interim)
    }
  }
  rec.onerror = (e) => {
    finished = true
    const msg =
      e.error === 'not-allowed' || e.error === 'service-not-allowed'
        ? '麦克风权限被拒绝，请在浏览器设置里允许后重试'
        : e.error === 'no-speech'
          ? '没听到声音，请再试一次'
          : e.error === 'audio-capture'
            ? '找不到麦克风，请检查设备'
            : e.error === 'network'
              ? '语音服务网络异常，请再试一次'
              : '语音识别失败，请再试一次'
    cbs.onError(msg)
  }
  rec.onend = () => {
    finishFinal()
    cbs.onEnd()
  }
  try {
    rec.start()
  } catch {
    return null
  }
  return {
    stop: () => {
      try {
        rec.stop()
      } catch {
        // 已经停了就不用管
      }
    },
  }
}

/**
 * 把 Markdown 回答转成只读的纯文字：代码块整段去掉（读代码没意义），
 * 链接和图片只留文字，加粗/斜体/标题/列表标记全部去掉，残留 HTML
 * 标签也去掉，最后压掉多余空白。
 */
export function stripForSpeech(md: string): string {
  let t = md
  t = t.replace(/```[\s\S]*?```/g, ' ')
  t = t.replace(/`([^`]+)`/g, '$1')
  t = t.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
  t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  t = t.replace(/^#{1,6}\s+/gm, '')
  t = t.replace(/^>\s?/gm, '')
  t = t.replace(/^[-*+]\s+/gm, '')
  t = t.replace(/^\d+[.)]\s+/gm, '')
  t = t.replace(/(\*\*|__)(.*?)\1/g, '$2')
  t = t.replace(/(\*|_)(.*?)\1/g, '$2')
  t = t.replace(/<[^>]+>/g, ' ')
  t = t.replace(/\|/g, ' ')
  t = t.replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim()
  return t
}

/** 优先挑中文嗓音：名字里带常见中文嗓音的先，其次任意 zh 开头的。 */
export function pickChineseVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null
  const voices = window.speechSynthesis.getVoices()
  if (voices.length === 0) return null
  const preferred = voices.find((v) =>
    /xiao|yun|ting|yao|mei|jing|chen|han/i.test(v.name) &&
    v.lang.toLowerCase().startsWith('zh'),
  )
  if (preferred) return preferred
  return (
    voices.find((v) => v.lang.toLowerCase() === 'zh-cn') ??
    voices.find((v) => v.lang.toLowerCase().startsWith('zh')) ??
    null
  )
}

/**
 * 播报一段回答：先停掉正在读的，再读这一段。读完或出错调 onEnd。
 * 返回 { stop }，点停止时调用；stop 后 onEnd 不再回调（避免状态抖动）。
 */
export function speakText(
  text: string,
  cbs: { onStart?: () => void; onEnd: () => void },
): { stop: () => void } | null {
  if (!isSpeechSupported()) return null
  const plain = stripForSpeech(text).slice(0, MAX_SPEAK_CHARS)
  if (!plain) return null
  window.speechSynthesis.cancel()
  const utter = new SpeechSynthesisUtterance(plain)
  utter.lang = 'zh-CN'
  utter.rate = 1
  const voice = pickChineseVoice()
  if (voice) utter.voice = voice
  let stopped = false
  utter.onstart = () => {
    if (!stopped) cbs.onStart?.()
  }
  utter.onend = () => {
    if (!stopped) cbs.onEnd()
  }
  utter.onerror = () => {
    if (!stopped) cbs.onEnd()
  }
  window.speechSynthesis.speak(utter)
  return {
    stop: () => {
      stopped = true
      window.speechSynthesis.cancel()
    },
  }
}

/** 停掉任何正在进行的播报（发新消息、切对话、关开关时用）。 */
export function stopSpeakingNow() {
  if (isSpeechSupported()) window.speechSynthesis.cancel()
}
