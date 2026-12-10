/**
 * 学习区的数据层：单词卡片、刷题、笔记、学习计划、学习助手对话。
 * 全部存在访客浏览器 localStorage（与主聊天、做图历史同一个做法，
 * 没有服务端数据库）。读失败返回默认值，写失败静默（只留内存）。
 */
import { titleFor, uid } from './chat'
import type { ChatMessage, ChatSession } from './chat'

export const STUDY_SESSIONS_KEY = 'xingxing-ai:study-sessions:v1'
export const STUDY_DECKS_KEY = 'xingxing-ai:study-decks:v1'
export const STUDY_NOTES_KEY = 'xingxing-ai:study-notes:v1'
export const STUDY_PLANS_KEY = 'xingxing-ai:study-plans:v1'
export const STUDY_QUIZ_HISTORY_KEY = 'xingxing-ai:study-quiz-history:v1'
/** 学习助手输入框的草稿：切走、刷新、版本自更新重载都不丢字。 */
export const STUDY_DRAFT_KEY = 'xingxing-ai:study-draft:v1'
/** 学习页当前子页签：刷新后回到刷新前那个子页签。 */
export const STUDY_TAB_KEY = 'xingxing-ai:study-tab:v1'

export type StudyAssistantSession = ChatSession

export type FlashCard = { id: string; front: string; back: string }
export type FlashDeck = {
  id: string
  title: string
  createdAt: number
  cards: FlashCard[]
}

export type QuizQuestion = {
  question: string
  options: string[]
  /** 正确选项的下标（0–3）。 */
  answer: number
  explanation: string
}
export type QuizResultItem = QuizQuestion & { userAnswer: number }
export type QuizAttempt = {
  id: string
  topic: string
  createdAt: number
  score: number
  total: number
  results: QuizResultItem[]
}

export type StudyNote = {
  id: string
  title: string
  subject: string
  content: string
  /** AI 整理版：只在用户点“替换为整理版”后才写回 content，之前原内容不动。 */
  organized?: string
  createdAt: number
  updatedAt: number
}

export type PlanTask = { id: string; text: string; done: boolean }
export type StudyPlan = {
  id: string
  title: string
  goal: string
  /** 截止日期，'YYYY-MM-DD'，可为空。 */
  deadline: string
  tasks: PlanTask[]
  createdAt: number
}

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as T
    return parsed ?? fallback
  } catch {
    return fallback
  }
}

export function saveJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* 存不下只留内存，不报错 */
  }
}

export function newFlashCard(front: string, back: string): FlashCard {
  return { id: uid(), front, back }
}

export function newFlashDeck(title: string, cards: FlashCard[] = []): FlashDeck {
  return { id: uid(), title, createdAt: Date.now(), cards }
}

/** 首次打开的示例卡组：中性学习内容（英语单词）。 */
export function defaultDecks(): FlashDeck[] {
  return [
    newFlashDeck('英语单词', [
      newFlashCard('apple', '苹果'),
      newFlashCard('book', '书'),
      newFlashCard('water', '水'),
      newFlashCard('sun', '太阳'),
      newFlashCard('friend', '朋友'),
      newFlashCard('happy', '开心的'),
    ]),
  ]
}

export function newStudyNote(
  title: string,
  subject: string,
  content: string,
): StudyNote {
  const now = Date.now()
  return { id: uid(), title, subject, content, createdAt: now, updatedAt: now }
}

/** 首次打开的示例笔记：中性学习内容（数学、历史）。 */
export function defaultNotes(): StudyNote[] {
  const now = Date.now()
  return [
    {
      id: uid(),
      title: '二次函数',
      subject: '数学',
      content:
        '一般式：y = ax² + bx + c（a ≠ 0）。\n顶点式：y = a(x - h)² + k，顶点是 (h, k)。\n对称轴：x = -b / 2a。\na > 0 时开口向上，有最小值；a < 0 时开口向下，有最大值。',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uid(),
      title: '秦朝统一',
      subject: '历史',
      content:
        '公元前 221 年，秦始皇统一六国，建立秦朝。\n统一措施：统一文字、货币、度量衡，修驰道、长城。\n郡县制：地方设郡、县，官员由中央任免。',
      createdAt: now,
      updatedAt: now,
    },
  ]
}

export function newStudyPlan(
  title: string,
  goal: string,
  deadline: string,
): StudyPlan {
  return { id: uid(), title, goal, deadline, tasks: [], createdAt: Date.now() }
}

export function newPlanTask(text: string): PlanTask {
  return { id: uid(), text, done: false }
}

export function newAssistantSession(): StudyAssistantSession {
  return { id: uid(), title: '新的学习对话', createdAt: Date.now(), messages: [] }
}

/** 助手对话标题：取第一条用户消息，和主聊天同一个做法。 */
export function assistantTitleFor(text: string): string {
  return titleFor(text)
}

/**
 * 从模型返回的文本里抠出 JSON 数组：先去掉 markdown 代码围栏，
 * 再按首尾方括号截取。解析失败返回 null，调用方显示“生成失败，
 * 请重试”，不崩页面。
 */
export function extractJsonArray(text: string): unknown | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  const body = (fenced ? fenced[1] : text).trim()
  const start = body.indexOf('[')
  const end = body.lastIndexOf(']')
  const slice = start >= 0 && end > start ? body.slice(start, end + 1) : body
  try {
    return JSON.parse(slice)
  } catch {
    return null
  }
}

export function isValidCard(v: unknown): v is { front: string; back: string } {
  return (
    typeof v === 'object' &&
    v !== null &&
    typeof (v as { front?: unknown }).front === 'string' &&
    (v as { front: string }).front.trim() !== '' &&
    typeof (v as { back?: unknown }).back === 'string' &&
    (v as { back: string }).back.trim() !== ''
  )
}

export function isValidQuizQuestion(v: unknown): v is QuizQuestion {
  if (typeof v !== 'object' || v === null) return false
  const q = v as {
    question?: unknown
    options?: unknown
    answer?: unknown
    explanation?: unknown
  }
  return (
    typeof q.question === 'string' &&
    q.question.trim() !== '' &&
    Array.isArray(q.options) &&
    q.options.length === 4 &&
    q.options.every((o) => typeof o === 'string' && o.trim() !== '') &&
    typeof q.answer === 'number' &&
    Number.isInteger(q.answer) &&
    q.answer >= 0 &&
    q.answer <= 3 &&
    typeof q.explanation === 'string'
  )
}

/** 学习助手的人设：只发给模型，不存在对话记录里。 */
export const STUDY_TUTOR_INSTRUCTION =
  '你是星星 AI 的学习助手，一位耐心细致的老师。讲题时一步一步来，先讲清原理和思路，再给答案；遇到关键概念多打一个比方；讲完适当反问一句，确认对方是不是真的理解了；不要用术语堆砌，语言简单直接。请用中文回答。'

/** AI 生成单词卡片的提示词：只返回 JSON，不要解释。 */
export function cardsPrompt(topic: string, count: number): string {
  return `请生成单词卡片：围绕「${topic}」出 ${count} 张卡片，每张正面是一个词或短语，背面是中文意思或简短解释。只返回 JSON 数组，不要任何解释，不要用 markdown 代码围栏包裹之外的文字，格式如下：[{"front":"apple","back":"苹果"}]。`
}

/** AI 生成选择题的提示词：只返回 JSON，不要解释。 */
export function quizPrompt(topic: string, count: number): string {
  return `请生成选择题：围绕「${topic}」出 ${count} 道单项选择题，每道题 4 个选项，answer 是正确选项的下标（0-3），explanation 是简短解析。只返回 JSON 数组，不要任何解释，格式如下：[{"question":"题干","options":["选项1","选项2","选项3","选项4"],"answer":0,"explanation":"解析"}]。`
}

/** AI 整理笔记的提示词：返回整理后的全文，不要解释。 */
export function organizePrompt(content: string): string {
  return `请整理下面的笔记：把内容按要点分段，加小标题，拎出关键概念和结论，语言保持简洁，不要删掉原有的知识点。只返回整理后的笔记全文，不要任何解释。\n\n${content}`
}

/** 计划进度：已完成任务数 / 总任务数。 */
export function planProgress(plan: StudyPlan): { done: number; total: number } {
  const total = plan.tasks.length
  const done = plan.tasks.filter((t) => t.done).length
  return { done, total }
}

export type { ChatMessage }
