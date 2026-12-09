// 把 src/data/text-prompts.ts 里 407 条提示词静态提取成 public/text-prompts.json。
// 只做纯文本解析（手写分词 + 递归下降），不执行文件、不 import、不 eval
// （数据来自乔木插件 seed 文件，用户 2026-12-09 21:31 已点头确认搬运；
// 提取方式同样是静态文本解析）。
// 用法：node scripts/build-text-prompts-json.mjs
// 为什么用 JSON 而不用 JS 模块：浏览器会缓存失败的模块请求，模块加载失败后
// 同页重试发不出新请求；fetch 失败不缓存，重试能恢复。
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const srcPath = join(root, 'src/data/text-prompts.ts')
const outPath = join(root, 'public/text-prompts.json')

const source = readFileSync(srcPath, 'utf8')

// 1) 定位 TEXT_PROMPTS 数组字面量（括号匹配，字符串里的括号不算）。
const anchor = source.indexOf('TEXT_PROMPTS')
const eq = source.indexOf('=', anchor)
const start = source.indexOf('[', eq)
if (start < 0) throw new Error('没找到 TEXT_PROMPTS 数组')
let depth = 0
let end = -1
let i = start
let str = null
while (i < source.length) {
  const ch = source[i]
  if (str) {
    if (ch === '\\') i += 2
    else if (ch === str) { str = null; i += 1 }
    else i += 1
  } else if (ch === '"' || ch === "'" || ch === '`') {
    str = ch
    i += 1
  } else if (ch === '[' || ch === '{') {
    depth += 1
    i += 1
  } else if (ch === ']' || ch === '}') {
    depth -= 1
    i += 1
    if (depth === 0) { end = i; break }
  } else {
    i += 1
  }
}
if (end < 0) throw new Error('数组括号不匹配')
const literal = source.slice(start, end)

// 2) 分词：字符串（双引号/单引号/反引号，含转义）、数字、标识符、标点。
// 反引号字符串里出现 ${} 插值直接报错（数据里不该有，出现了要人工看）。
function tokenize(s) {
  const tokens = []
  let j = 0
  while (j < s.length) {
    const ch = s[j]
    if (/\s/.test(ch)) { j += 1; continue }
    if (ch === '"' || ch === "'" || ch === '`') {
      const q = ch
      let k = j + 1
      let val = ''
      while (k < s.length) {
        const c = s[k]
        if (c === '\\' && k + 1 < s.length) { val += c + s[k + 1]; k += 2; continue }
        if (c === q) break
        if (q === '`' && c === '$' && s[k + 1] === '{') throw new Error('反引号字符串里有 ${} 插值，无法静态提取')
        val += c
        k += 1
      }
      if (k >= s.length) throw new Error('字符串未闭合')
      // 用 JSON 解析双引号字符串的转义；单引号/反引号先转成双引号形式再解析。
      const jsonText = q === '"' ? `"${val}"` : JSON.stringify(val)
      tokens.push({ type: 'string', value: JSON.parse(jsonText) })
      j = k + 1
      continue
    }
    if (/[0-9-]/.test(ch) && /[0-9]/.test(s[j + 1] ?? '') || /[0-9]/.test(ch)) {
      const m = /^[+-]?[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/.exec(s.slice(j))
      tokens.push({ type: 'number', value: Number(m[0]) })
      j += m[0].length
      continue
    }
    if (/[A-Za-z_$]/.test(ch)) {
      const m = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(s.slice(j))
      tokens.push({ type: 'ident', value: m[0] })
      j += m[0].length
      continue
    }
    if ('{}[]:,'.includes(ch)) {
      tokens.push({ type: 'punct', value: ch })
      j += 1
      continue
    }
    throw new Error(`无法分词的字符 ${JSON.stringify(ch)}（位置 ${j}）`)
  }
  return tokens
}

// 3) 递归下降解析：值 = 数组 / 对象 / 字符串 / 数字 / true / false / null。
function parse(tokens) {
  let p = 0
  function peek() { return tokens[p] }
  function next() { return tokens[p++] }
  function parseValue() {
    const t = next()
    if (!t) throw new Error('意外结束')
    if (t.type === 'string') return t.value
    if (t.type === 'number') return t.value
    if (t.type === 'ident') {
      if (t.value === 'true') return true
      if (t.value === 'false') return false
      if (t.value === 'null') return null
      throw new Error(`不支持的标识符值 ${t.value}`)
    }
    if (t.type === 'punct' && t.value === '[') {
      const arr = []
      if (peek()?.value === ']') { next(); return arr }
      for (;;) {
        arr.push(parseValue())
        const d = next()
        if (d?.value === ']') break
        if (d?.value !== ',') throw new Error('数组里应为 , 或 ]')
        if (peek()?.value === ']') { next(); break } // 尾随逗号
      }
      return arr
    }
    if (t.type === 'punct' && t.value === '{') {
      const obj = {}
      if (peek()?.value === '}') { next(); return obj }
      for (;;) {
        const k = next()
        if (!k || (k.type !== 'ident' && k.type !== 'string')) throw new Error('对象键应为标识符或字符串')
        const colon = next()
        if (colon?.value !== ':') throw new Error('对象键后应为 :')
        obj[k.value] = parseValue()
        const d = next()
        if (d?.value === '}') break
        if (d?.value !== ',') throw new Error('对象里应为 , 或 }')
        if (peek()?.value === '}') { next(); break } // 尾随逗号
      }
      return obj
    }
    throw new Error(`不支持的 token ${JSON.stringify(t)}`)
  }
  const value = parseValue()
  if (p !== tokens.length) throw new Error(`解析后还剩 ${tokens.length - p} 个 token`)
  return value
}

const prompts = parse(tokenize(literal))
if (!Array.isArray(prompts) || prompts.length !== 407) {
  throw new Error(`条数不对：${Array.isArray(prompts) ? prompts.length : typeof prompts}，应为 407`)
}
const counts = {}
for (const p of prompts) counts[p.group] = (counts[p.group] ?? 0) + 1
if (counts.yao !== 117 || counts.qiaomu !== 50 || counts['ai-boost'] !== 240) {
  throw new Error(`分组条数不对：${JSON.stringify(counts)}，应为 117/50/240`)
}
for (const p of prompts) {
  if (!p.id || !p.title || !p.content || !p.category || !p.sourceLabel) {
    throw new Error(`条目缺字段：${JSON.stringify(p).slice(0, 120)}`)
  }
}
writeFileSync(outPath, JSON.stringify(prompts))
console.log(`写出 ${outPath}：${prompts.length} 条（yao ${counts.yao} / qiaomu ${counts.qiaomu} / ai-boost ${counts['ai-boost']}），${readFileSync(outPath).length} 字节`)
