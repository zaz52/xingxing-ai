/**
 * 卡片渲染器：把卡片模板 + 字段值渲染成一张固定尺寸的图。
 * 全部用内联样式（不用 Tailwind），这样导出 PNG 时
 * outerHTML 可以直接塞进 SVG foreignObject 独立渲染。
 * 渲染尺寸 = 设计尺寸（小红书 1080×1440 / 21:9 2100×900 /
 * 1:1 1080×1080 / 文字卡 600×800），预览时由父级用 CSS
 * transform 缩放显示，导出时用同一份 DOM。
 */
import type { RefObject } from 'react'
import type { CardSize, CardTemplate, CardTheme, CardValues } from '../data/card-templates'

const SERIF = "'Songti SC', 'Noto Serif SC', Georgia, 'Times New Roman', serif"
const SANS = "-apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif"
const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, monospace"

function lines(text: string | undefined): React.ReactNode {
  if (!text) return null
  const parts = String(text).split('\n')
  return parts.map((p, i) => (
    <span key={i}>
      {i > 0 && <br />}
      {p}
    </span>
  ))
}

function rowsOf(text: string | undefined): string[] {
  return String(text ?? '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
}

type Ctx = {
  t: CardTemplate
  v: CardValues
  th: CardTheme
  size: CardSize
  serif: boolean
}

function f(ctx: Ctx, key: string): string {
  return ctx.v.fields[key] ?? ctx.t.defaults[key] ?? ''
}

function kickerStyle(ctx: Ctx, size: number, color?: string): React.CSSProperties {
  return {
    fontFamily: ctx.serif ? SERIF : SANS,
    fontSize: size,
    letterSpacing: '0.22em',
    textTransform: 'uppercase',
    color: color ?? ctx.th.inkFaint,
    margin: 0,
  }
}

function hairline(ctx: Ctx): React.CSSProperties {
  return { height: 1, background: ctx.th.hairline, width: '100%' }
}

/** 封面类：杂志封面 / 强调色封面 / 全幅主图 / 图片主角 / 证据特写 / 田野笔记 / 章节分隔 */
function CoverCard(ctx: Ctx) {
  const { t, th, size } = ctx
  const o = t.options ?? {}
  const W = size.width
  const H = size.height
  const wide = size.id === 'wide'
  const square = size.id === 'square'
  const accentBg = o.accentBg === true
  const bg = accentBg ? th.accent : th.bg
  const ink = accentBg ? th.accentInk : th.ink
  const inkSoft = accentBg ? th.accentInk : th.inkSoft
  const inkFaint = accentBg ? th.accentInk : th.inkFaint
  const hair = accentBg ? 'rgba(255,255,255,0.35)' : th.hairline
  const u = W / 1080
  const pad = Math.round((wide ? 96 : 80) * (wide ? 1 : u))
  const titleSize = Math.round((wide ? 120 : square ? 92 : 96) * (wide ? 1 : u))
  const image = (o.image as string) ?? 'block'
  const showStrip = o.strip === true
  const showCaption = o.caption === true
  const showStats = o.stats === true
  const title = f(ctx, 'title')
  const kicker = f(ctx, 'kicker')
  const subtitle = f(ctx, 'subtitle')
  const strip = f(ctx, 'strip')
  const caption = f(ctx, 'caption')

  const titleEl = (
    <h1
      style={{
        fontFamily: ctx.serif ? SERIF : SANS,
        fontWeight: ctx.serif ? 500 : 300,
        fontSize: titleSize,
        lineHeight: 1.12,
        letterSpacing: '0.08em',
        color: ink,
        margin: 0,
      }}
    >
      {lines(title)}
    </h1>
  )

  // 主图区：无配图时用色块占位
  const imageBlock = (
    <div
      style={{
        background: accentBg ? 'rgba(255,255,255,0.16)' : th.paperDeep,
        border: `1px solid ${hair}`,
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'flex-start',
        padding: Math.round(28 * u),
        boxSizing: 'border-box',
      }}
    >
      <span
        style={{
          fontFamily: MONO,
          fontSize: Math.round(20 * u),
          letterSpacing: '0.2em',
          color: accentBg ? th.accentInk : th.inkFaint,
          textTransform: 'uppercase',
        }}
      >
        {caption || '配图区'}
      </span>
    </div>
  )

  if (image === 'bleed') {
    // 全幅色块底，标题压在上下留白处
    return (
      <div
        style={{
          width: W,
          height: H,
          background: th.ink,
          color: th.bg,
          position: 'relative',
          overflow: 'hidden',
          boxSizing: 'border-box',
          padding: pad,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: th.paperDeep,
            opacity: 0.18,
          }}
        />
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', height: '100%' }}>
          <p style={kickerStyle(ctx, Math.round(22 * u), th.bg)}>{kicker}</p>
          <div style={{ flex: 1 }} />
          <h1
            style={{
              fontFamily: SERIF,
              fontWeight: 500,
              fontSize: titleSize,
              lineHeight: 1.12,
              letterSpacing: '0.12em',
              color: th.bg,
              margin: `0 0 ${Math.round(18 * u)}px 0`,
            }}
          >
            {lines(title)}
          </h1>
          {showStrip && strip && (
            <div
              style={{
                borderTop: `1px solid rgba(245,241,232,0.35)`,
                paddingTop: Math.round(14 * u),
                fontFamily: MONO,
                fontSize: Math.round(19 * u),
                letterSpacing: '0.22em',
                textTransform: 'uppercase',
                color: th.bg,
                opacity: 0.85,
              }}
            >
              {strip}
            </div>
          )}
        </div>
      </div>
    )
  }

  if (wide) {
    // 21:9 横版：左文右图
    return (
      <div
        style={{
          width: W,
          height: H,
          background: bg,
          color: ink,
          position: 'relative',
          overflow: 'hidden',
          boxSizing: 'border-box',
          padding: `${Math.round(H * 0.12)}px ${Math.round(W * 0.045)}px`,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div style={{ display: 'flex', gap: Math.round(W * 0.04), flex: 1, minHeight: 0 }}>
          <div style={{ flex: '0 0 52%', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            {kicker && <p style={{ ...kickerStyle(ctx, 22, inkFaint), marginBottom: 24 }}>{kicker}</p>}
            {titleEl}
            {subtitle && (
              <p style={{ fontFamily: ctx.serif ? SERIF : SANS, fontSize: 34, lineHeight: 1.5, color: inkSoft, margin: '28px 0 0 0' }}>
                {lines(subtitle)}
              </p>
            )}
          </div>
          <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
            <div style={{ flex: 1 }}>{imageBlock}</div>
          </div>
        </div>
        {showStrip && strip && (
          <div style={{ borderTop: `1px solid ${hair}`, paddingTop: 18, fontFamily: MONO, fontSize: 20, letterSpacing: '0.22em', color: inkFaint, textTransform: 'uppercase' }}>
            {strip}
          </div>
        )}
      </div>
    )
  }

  // 3:4 / 1:1 纵版
  const blockH = Math.round(H * (image === 'none' ? 0 : square ? 0.38 : 0.42))
  return (
    <div
      style={{
        width: W,
        height: H,
        background: bg,
        color: ink,
        position: 'relative',
        overflow: 'hidden',
        boxSizing: 'border-box',
        padding: `${Math.round(H * 0.055)}px ${pad}px ${Math.round(H * 0.045)}px`,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {kicker && <p style={{ ...kickerStyle(ctx, Math.round(20 * u), inkFaint), marginBottom: Math.round(28 * u) }}>{kicker}</p>}
      {titleEl}
      {subtitle && (
        <p style={{ fontFamily: ctx.serif ? SERIF : SANS, fontSize: Math.round(30 * u), lineHeight: 1.5, color: inkSoft, margin: `${Math.round(24 * u)}px 0 0 0` }}>
          {lines(subtitle)}
        </p>
      )}
      {image !== 'none' && (
        <div style={{ height: blockH, marginTop: Math.round(36 * u), display: 'flex' }}>
          <div style={{ flex: 1 }}>{imageBlock}</div>
        </div>
      )}
      {showCaption && caption && (
        <p style={{ fontFamily: SANS, fontSize: Math.round(22 * u), lineHeight: 1.6, color: inkSoft, margin: `${Math.round(20 * u)}px 0 0 0` }}>
          {caption}
        </p>
      )}
      {showStats && (
        <div style={{ display: 'flex', gap: Math.round(32 * u), marginTop: 'auto', paddingTop: Math.round(32 * u) }}>
          {ctx.v.items.slice(0, 3).map((it, i) => (
            <div key={i} style={{ flex: 1 }}>
              <p style={{ fontFamily: SANS, fontWeight: 700, fontSize: Math.round(56 * u), margin: 0, color: ink }}>{it.title}</p>
              <p style={{ fontFamily: MONO, fontSize: Math.round(18 * u), letterSpacing: '0.15em', color: inkFaint, margin: `${Math.round(8 * u)}px 0 0 0`, textTransform: 'uppercase' }}>
                {it.detail}
              </p>
            </div>
          ))}
        </div>
      )}
      {showStrip && strip && (
        <div style={{ marginTop: showStats ? Math.round(28 * u) : 'auto', borderTop: `1px solid ${hair}`, paddingTop: Math.round(16 * u), fontFamily: MONO, fontSize: Math.round(18 * u), letterSpacing: '0.2em', color: inkFaint, textTransform: 'uppercase' }}>
          {strip}
        </div>
      )}
    </div>
  )
}

/** 金句 / 论点 / 提问页 */
function QuoteCard(ctx: Ctx) {
  const { th, size } = ctx
  const W = size.width
  const H = size.height
  const u = W / 1080
  return (
    <div
      style={{
        width: W,
        height: H,
        background: th.bg,
        color: th.ink,
        boxSizing: 'border-box',
        padding: `${Math.round(H * 0.07)}px ${Math.round(80 * u)}px`,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <p style={{ ...kickerStyle(ctx, Math.round(20 * u)), position: 'absolute', top: Math.round(H * 0.06), left: Math.round(80 * u) }}>
        {f(ctx, 'kicker')}
      </p>
      <h1
        style={{
          fontFamily: SERIF,
          fontWeight: 400,
          fontSize: Math.round(96 * u),
          lineHeight: 1.18,
          letterSpacing: '0.06em',
          color: th.ink,
          margin: 0,
        }}
      >
        {lines(f(ctx, 'quote'))}
      </h1>
      <div style={{ ...hairline(ctx), marginTop: Math.round(48 * u) }} />
      <p
        style={{
          fontFamily: MONO,
          fontSize: Math.round(20 * u),
          letterSpacing: '0.18em',
          color: th.inkFaint,
          margin: `${Math.round(20 * u)}px 0 0 0`,
          textTransform: 'uppercase',
        }}
      >
        {f(ctx, 'source')}
      </p>
    </div>
  )
}

/** 行列表：清单 / 长清单 / 步骤 / 避坑 / 结论 / 花销 / 层级 */
function RowsCard(ctx: Ctx) {
  const { t, th, size } = ctx
  const o = t.options ?? {}
  const W = size.width
  const H = size.height
  const rain = size.id === 'rain'
  const u = rain ? W / 600 : W / 1080
  const pad = Math.round((rain ? 48 : 80) * u)
  const rowStyle = (o.rowStyle as string) ?? 'numbered'
  const items = ctx.v.items
  const titleSize = Math.round((rain ? 42 : 84) * u)
  const showNote = o.note === true
  const showClosing = o.closing === true

  const rowNum = (i: number, it: { title: string; detail: string }) => {
    if (rowStyle === 'layer') {
      return (
        <span style={{ fontFamily: MONO, fontSize: Math.round((rain ? 18 : 26) * u), color: th.accent, width: Math.round(64 * u), flexShrink: 0 }}>
          {it.title}
        </span>
      )
    }
    if (rowStyle === 'stacked') {
      return (
        <span style={{ fontFamily: SANS, fontWeight: 700, fontSize: Math.round(56 * u), color: th.ink, width: Math.round(300 * u), flexShrink: 0 }}>
          {it.title}
        </span>
      )
    }
    return (
      <span
        style={{
          fontFamily: MONO,
          fontSize: Math.round((rain ? 18 : 28) * u),
          color: th.accent,
          width: Math.round(64 * u),
          flexShrink: 0,
        }}
      >
        {String(i + 1).padStart(2, '0')}
      </span>
    )
  }

  const rowTitleSize = Math.round((rain ? 21 : rowStyle === 'stacked' ? 34 : 36) * u)
  const rowDetailSize = Math.round((rain ? 15 : 26) * u)

  return (
    <div
      style={{
        width: W,
        height: H,
        background: th.bg,
        color: th.ink,
        boxSizing: 'border-box',
        padding: `${Math.round((rain ? 42 : H * 0.055))}px ${pad}px ${Math.round((rain ? 44 : H * 0.045))}px`,
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {rain && <RainFrame ctx={ctx} />}
      {rain && f(ctx, 'stamp') && (
        <div
          style={{
            position: 'absolute',
            top: Math.round(28 * u),
            right: Math.round(28 * u),
            fontFamily: SERIF,
            fontSize: Math.round(20 * u),
            lineHeight: 1.4,
            color: th.seal,
            textAlign: 'center',
            writingMode: 'vertical-rl',
          }}
        >
          {f(ctx, 'stamp')}
        </div>
      )}
      <p style={{ ...kickerStyle(ctx, Math.round((rain ? 12 : 20) * u)), marginBottom: Math.round((rain ? 14 : 24) * u) }}>
        {f(ctx, 'kicker')}
      </p>
      <h2
        style={{
          fontFamily: rain || ctx.serif ? SERIF : SANS,
          fontWeight: rain ? 300 : ctx.serif ? 500 : 300,
          fontSize: titleSize,
          lineHeight: 1.24,
          letterSpacing: '0.04em',
          color: th.ink,
          margin: 0,
        }}
      >
        {lines(f(ctx, 'title'))}
      </h2>
      {f(ctx, 'lead') && (
        <p style={{ fontFamily: SERIF, fontWeight: 300, fontSize: Math.round((rain ? 20 : 28) * u), lineHeight: 1.68, color: th.inkSoft, margin: `${Math.round((rain ? 10 : 20) * u)}px 0 0 0` }}>
          {f(ctx, 'lead')}
        </p>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: Math.round((rain ? 24 : 40) * u), flex: 1 }}>
        {items.map((it, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: Math.round(20 * u),
              padding: `${Math.round((rain ? 14 : 26) * u)}px 0`,
              borderTop: i === 0 ? `1px solid ${th.hairline}` : undefined,
              borderBottom: `1px solid ${th.hairline}`,
            }}
          >
            {rowNum(i, it)}
            <div style={{ flex: 1, minWidth: 0 }}>
              {rowStyle !== 'layer' && rowStyle !== 'stacked' && (
                <p style={{ fontFamily: ctx.serif ? SERIF : SANS, fontWeight: 500, fontSize: rowTitleSize, lineHeight: 1.36, color: th.ink, margin: 0 }}>
                  {it.title}
                </p>
              )}
              {it.detail && (
                <p
                  style={{
                    fontFamily: SANS,
                    fontSize: rowDetailSize,
                    lineHeight: 1.5,
                    color: rowStyle === 'stacked' ? th.ink : th.inkSoft,
                    margin: rowStyle === 'layer' || rowStyle === 'stacked' ? 0 : `${Math.round(8 * u)}px 0 0 0`,
                  }}
                >
                  {it.detail}
                </p>
              )}
            </div>
            {rowStyle === 'warning' && (
              <span style={{ width: Math.round(10 * u), alignSelf: 'stretch', background: th.accent, flexShrink: 0 }} />
            )}
          </div>
        ))}
      </div>
      {(showNote || showClosing) && (
        <div
          style={{
            marginTop: Math.round(28 * u),
            borderLeft: showNote ? `3px solid ${th.accent}` : undefined,
            paddingLeft: showNote ? Math.round(16 * u) : 0,
          }}
        >
          <p style={{ fontFamily: SERIF, fontWeight: 300, fontSize: Math.round((rain ? 23 : 32) * u), lineHeight: 1.5, color: th.ink, margin: 0 }}>
            {f(ctx, showNote ? 'note' : 'closing')}
          </p>
        </div>
      )}
    </div>
  )
}

/** 双栏：观点对谈 / 旁注随笔 / 二选一对比 / 前后对比 */
function SplitCard(ctx: Ctx) {
  const { t, th, size } = ctx
  const o = t.options ?? {}
  const variant = (o.variant as string) ?? 'essay'
  const W = size.width
  const H = size.height
  const u = W / 1080
  const pad = Math.round(80 * u)
  const kicker = f(ctx, 'kicker')
  const title = f(ctx, 'title')
  const aTitle = f(ctx, 'colA_title')
  const aBody = f(ctx, 'colA_body')
  const bTitle = f(ctx, 'colB_title')
  const bBody = f(ctx, 'colB_body')

  const block = (bt: string, bb: string, dimmed: boolean) => (
    <div style={{ opacity: dimmed ? 0.68 : 1 }}>
      <p style={{ fontFamily: MONO, fontSize: Math.round(20 * u), letterSpacing: '0.2em', color: th.accent, margin: 0, textTransform: 'uppercase' }}>
        {bt}
      </p>
      <div style={{ marginTop: Math.round(14 * u), fontFamily: SANS, fontSize: Math.round(26 * u), lineHeight: 1.7, color: th.inkSoft }}>
        {rowsOf(bb).map((r, i) => (
          <p key={i} style={{ margin: i === 0 ? 0 : `${Math.round(10 * u)}px 0 0 0` }}>
            {r}
          </p>
        ))}
      </div>
    </div>
  )

  return (
    <div
      style={{
        width: W,
        height: H,
        background: th.bg,
        color: th.ink,
        boxSizing: 'border-box',
        padding: `${Math.round(H * 0.055)}px ${pad}px ${Math.round(H * 0.045)}px`,
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {kicker && <p style={{ ...kickerStyle(ctx, Math.round(20 * u)), marginBottom: Math.round(24 * u) }}>{kicker}</p>}
      <h2
        style={{
          fontFamily: ctx.serif ? SERIF : SANS,
          fontWeight: ctx.serif ? 500 : 300,
          fontSize: Math.round(80 * u),
          lineHeight: 1.2,
          letterSpacing: '0.04em',
          color: th.ink,
          margin: 0,
        }}
      >
        {lines(title)}
      </h2>
      {variant === 'essay' && (
        <div style={{ display: 'flex', gap: Math.round(48 * u), marginTop: Math.round(44 * u), flex: 1 }}>
          <div style={{ flex: 1 }}>{block(aTitle, aBody, false)}</div>
          <div style={{ width: 1, background: th.hairline, flexShrink: 0 }} />
          <div style={{ flex: 1 }}>{block(bTitle, bBody, false)}</div>
        </div>
      )}
      {variant === 'margin' && (
        <div style={{ display: 'flex', gap: Math.round(48 * u), marginTop: Math.round(44 * u), flex: 1 }}>
          <div style={{ flex: '0 0 62%' }}>{block(aTitle, aBody, false)}</div>
          <div style={{ width: 1, background: th.hairline, flexShrink: 0 }} />
          <div style={{ flex: 1 }}>{block(bTitle, bBody, false)}</div>
        </div>
      )}
      {variant === 'compare' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: Math.round(28 * u), marginTop: Math.round(44 * u), flex: 1 }}>
          <div style={{ flex: 1, background: th.ink, color: th.bg, padding: Math.round(36 * u), boxSizing: 'border-box' }}>
            <p style={{ fontFamily: MONO, fontSize: Math.round(20 * u), letterSpacing: '0.2em', margin: 0, textTransform: 'uppercase' }}>{aTitle}</p>
            <div style={{ marginTop: Math.round(14 * u), fontFamily: SANS, fontSize: Math.round(26 * u), lineHeight: 1.7 }}>
              {rowsOf(aBody).map((r, i) => (
                <p key={i} style={{ margin: i === 0 ? 0 : `${Math.round(10 * u)}px 0 0 0` }}>{r}</p>
              ))}
            </div>
          </div>
          <div style={{ flex: 1, border: `1px solid ${th.ink}`, padding: Math.round(36 * u), boxSizing: 'border-box' }}>
            {block(bTitle, bBody, false)}
          </div>
        </div>
      )}
      {variant === 'before-after' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: Math.round(28 * u), marginTop: Math.round(44 * u), flex: 1 }}>
          <div style={{ flex: 1, borderTop: `1px solid ${th.hairline}`, paddingTop: Math.round(28 * u) }}>{block(aTitle, aBody, true)}</div>
          <div style={{ flex: 1, borderTop: `1px solid ${th.hairline}`, paddingTop: Math.round(28 * u) }}>{block(bTitle, bBody, false)}</div>
        </div>
      )}
    </div>
  )
}

/** 网格：证据墙 / 能力矩阵 / 六格封面 */
function GridCard(ctx: Ctx) {
  const { t, th, size } = ctx
  const o = t.options ?? {}
  const W = size.width
  const H = size.height
  const rain = size.id === 'rain'
  const u = rain ? W / 600 : W / 1080
  const pad = Math.round((rain ? 48 : 80) * u)
  const cols = (o.cols as number) ?? 2
  const cell = (o.cell as string) ?? 'image'
  const items = ctx.v.items
  const titleSize = Math.round((rain ? 55 : 84) * u)

  return (
    <div
      style={{
        width: W,
        height: H,
        background: th.bg,
        color: th.ink,
        boxSizing: 'border-box',
        padding: `${Math.round((rain ? 42 : H * 0.055))}px ${pad}px ${Math.round((rain ? 44 : H * 0.045))}px`,
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {rain && <RainFrame ctx={ctx} />}
      {rain && f(ctx, 'stamp') && (
        <div
          style={{
            position: 'absolute',
            top: Math.round(28 * u),
            right: Math.round(28 * u),
            fontFamily: SERIF,
            fontSize: Math.round(20 * u),
            lineHeight: 1.4,
            color: th.seal,
            writingMode: 'vertical-rl',
          }}
        >
          {f(ctx, 'stamp')}
        </div>
      )}
      <p style={{ ...kickerStyle(ctx, Math.round((rain ? 12 : 20) * u)), marginBottom: Math.round((rain ? 14 : 24) * u) }}>
        {f(ctx, 'kicker')}
      </p>
      <h2
        style={{
          fontFamily: rain || ctx.serif ? SERIF : SANS,
          fontWeight: rain ? 500 : ctx.serif ? 500 : 300,
          fontSize: titleSize,
          lineHeight: 1.2,
          letterSpacing: '0.04em',
          color: th.ink,
          margin: 0,
        }}
      >
        {lines(f(ctx, 'title'))}
      </h2>
      {f(ctx, 'lead') && (
        <p style={{ fontFamily: SERIF, fontWeight: 300, fontSize: Math.round((rain ? 20 : 28) * u), lineHeight: 1.68, color: th.inkSoft, margin: `${Math.round((rain ? 10 : 20) * u)}px 0 0 0` }}>
          {f(ctx, 'lead')}
        </p>
      )}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${cols}, 1fr)`,
          gap: Math.round((rain ? 16 : 28) * u),
          marginTop: 'auto',
          paddingTop: Math.round(32 * u),
        }}
      >
        {items.map((it, i) => (
          <div
            key={i}
            style={{
              background: cell === 'matrix' && i === 2 ? th.accent : th.paperDeep,
              color: cell === 'matrix' && i === 2 ? th.accentInk : th.ink,
              border: cell === 'cell' ? `1px solid ${th.hairline}` : undefined,
              padding: Math.round((rain ? 18 : 28) * u),
              boxSizing: 'border-box',
              minHeight: Math.round((rain ? 120 : 220) * u),
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            {cell === 'matrix' && (
              <span style={{ fontFamily: MONO, fontSize: Math.round(20 * u), letterSpacing: '0.15em', opacity: 0.7 }}>
                {String(i + 1).padStart(2, '0')}
              </span>
            )}
            <p style={{ fontFamily: ctx.serif ? SERIF : SANS, fontWeight: 500, fontSize: Math.round((rain ? 21 : 30) * u), lineHeight: 1.36, margin: 0 }}>
              {it.title}
            </p>
            {it.detail && (
              <p style={{ fontFamily: SANS, fontSize: Math.round((rain ? 15 : 22) * u), lineHeight: 1.5, color: cell === 'matrix' && i === 2 ? th.accentInk : th.inkSoft, margin: `${Math.round(8 * u)}px 0 0 0` }}>
                {it.detail}
              </p>
            )}
          </div>
        ))}
      </div>
      {cell === 'matrix' && f(ctx, 'hero') && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            borderTop: `1px solid ${th.hairline}`,
            marginTop: Math.round(32 * u),
            paddingTop: Math.round(24 * u),
          }}
        >
          <p style={{ fontFamily: MONO, fontSize: Math.round(18 * u), letterSpacing: '0.2em', color: th.inkFaint, margin: 0, textTransform: 'uppercase' }}>
            累计 · 全部能力
          </p>
          <p style={{ fontFamily: SANS, fontWeight: 700, fontSize: Math.round(120 * u), lineHeight: 1, margin: 0, color: th.ink }}>
            {f(ctx, 'hero')}
          </p>
        </div>
      )}
    </div>
  )
}

/** 条形：数据塔 / 横向排行 */
function BarsCard(ctx: Ctx) {
  const { t, th, size } = ctx
  const o = t.options ?? {}
  const type = (o.type as string) ?? 'hbar'
  const W = size.width
  const H = size.height
  const u = W / 1080
  const pad = Math.round(80 * u)
  const items = ctx.v.items
  const maxBarH = Math.round(H * 0.42)

  return (
    <div
      style={{
        width: W,
        height: H,
        background: th.bg,
        color: th.ink,
        boxSizing: 'border-box',
        padding: `${Math.round(H * 0.055)}px ${pad}px ${Math.round(H * 0.045)}px`,
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <p style={{ ...kickerStyle(ctx, Math.round(20 * u)), marginBottom: Math.round(24 * u) }}>{f(ctx, 'kicker')}</p>
      <h2 style={{ fontFamily: SANS, fontWeight: 300, fontSize: Math.round(80 * u), lineHeight: 1.2, color: th.ink, margin: 0 }}>
        {lines(f(ctx, 'title'))}
      </h2>
      {type === 'tower' && (
        <div style={{ display: 'flex', gap: Math.round(28 * u), marginTop: 'auto', alignItems: 'flex-end', flex: 1 }}>
          {items.map((it, i) => {
            const h = Math.round(maxBarH * [1, 0.72, 0.52, 0.36][i % 4])
            return (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                <p style={{ fontFamily: SANS, fontWeight: 700, fontSize: Math.round(52 * u), margin: 0, color: th.ink }}>{it.title}</p>
                <p style={{ fontFamily: MONO, fontSize: Math.round(18 * u), letterSpacing: '0.15em', color: th.inkFaint, margin: `${Math.round(8 * u)}px 0 ${Math.round(16 * u)}px 0`, textTransform: 'uppercase' }}>
                  {it.detail}
                </p>
                <div style={{ width: '100%', height: h, background: i === items.length - 1 ? th.paperDeep : th.accent }} />
              </div>
            )
          })}
        </div>
      )}
      {type === 'hbar' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: Math.round(26 * u), marginTop: Math.round(48 * u), flex: 1 }}>
          {items.map((it, i) => {
            const pct = Math.max(0, Math.min(100, parseFloat(it.detail) || 0))
            return (
              <div key={i}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: Math.round(10 * u) }}>
                  <span style={{ fontFamily: SANS, fontWeight: 500, fontSize: Math.round(28 * u), color: th.ink }}>{it.title}</span>
                  <span style={{ fontFamily: MONO, fontSize: Math.round(24 * u), color: th.ink }}>{it.detail}%</span>
                </div>
                <div style={{ height: Math.round(22 * u), background: th.paperDeep, width: '100%' }}>
                  <div style={{ height: '100%', width: `${pct}%`, background: th.accent }} />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** 数据卡片：大文件块 + 属性列表 */
function FileCard(ctx: Ctx) {
  const { th, size } = ctx
  const W = size.width
  const H = size.height
  const u = W / 1080
  const pad = Math.round(80 * u)
  const items = ctx.v.items
  return (
    <div
      style={{
        width: W,
        height: H,
        background: th.bg,
        color: th.ink,
        boxSizing: 'border-box',
        padding: `${Math.round(H * 0.055)}px ${pad}px ${Math.round(H * 0.045)}px`,
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <p style={{ ...kickerStyle(ctx, Math.round(20 * u)), marginBottom: Math.round(24 * u) }}>{f(ctx, 'kicker')}</p>
      <h2 style={{ fontFamily: SANS, fontWeight: 300, fontSize: Math.round(80 * u), lineHeight: 1.2, color: th.ink, margin: 0 }}>
        {lines(f(ctx, 'title'))}
      </h2>
      <div
        style={{
          marginTop: Math.round(44 * u),
          border: `2px solid ${th.ink}`,
          padding: `${Math.round(32 * u)}px ${Math.round(36 * u)}px`,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: th.paperDeep,
        }}
      >
        <span style={{ fontFamily: MONO, fontSize: Math.round(40 * u), color: th.ink }}>{f(ctx, 'fileName')}</span>
        <span style={{ fontFamily: MONO, fontSize: Math.round(20 * u), letterSpacing: '0.15em', color: th.accent, textTransform: 'uppercase' }}>
          纯文本
        </span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: Math.round(36 * u) }}>
        {items.map((it, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: Math.round(24 * u),
              padding: `${Math.round(22 * u)}px 0`,
              borderTop: i === 0 ? `1px solid ${th.hairline}` : undefined,
              borderBottom: `1px solid ${th.hairline}`,
            }}
          >
            <span style={{ fontFamily: MONO, fontSize: Math.round(24 * u), letterSpacing: '0.12em', color: th.inkFaint, textTransform: 'uppercase' }}>
              {it.title}
            </span>
            <span style={{ fontFamily: SANS, fontSize: Math.round(28 * u), color: th.ink, textAlign: 'right' }}>{it.detail}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** 界面示意：浏览器窗口框 */
function BrowserCard(ctx: Ctx) {
  const { th, size } = ctx
  const W = size.width
  const H = size.height
  const u = W / 1080
  const pad = Math.round(80 * u)
  const items = ctx.v.items
  return (
    <div
      style={{
        width: W,
        height: H,
        background: th.bg,
        color: th.ink,
        boxSizing: 'border-box',
        padding: `${Math.round(H * 0.055)}px ${pad}px ${Math.round(H * 0.045)}px`,
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <p style={{ ...kickerStyle(ctx, Math.round(20 * u)), marginBottom: Math.round(24 * u) }}>{f(ctx, 'kicker')}</p>
      <h2 style={{ fontFamily: SANS, fontWeight: 300, fontSize: Math.round(80 * u), lineHeight: 1.2, color: th.ink, margin: 0 }}>
        {lines(f(ctx, 'title'))}
      </h2>
      <div
        style={{
          marginTop: Math.round(44 * u),
          border: `2px solid ${th.ink}`,
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          background: th.bg,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: Math.round(12 * u), padding: `${Math.round(18 * u)}px ${Math.round(24 * u)}px`, borderBottom: `1px solid ${th.hairline}` }}>
          <span style={{ width: Math.round(18 * u), height: Math.round(18 * u), borderRadius: '50%', background: th.ink, display: 'inline-block' }} />
          <span style={{ width: Math.round(18 * u), height: Math.round(18 * u), borderRadius: '50%', background: th.ink, display: 'inline-block', opacity: 0.4 }} />
          <span style={{ width: Math.round(18 * u), height: Math.round(18 * u), borderRadius: '50%', background: th.ink, display: 'inline-block', opacity: 0.4 }} />
          <span style={{ fontFamily: MONO, fontSize: Math.round(22 * u), color: th.inkFaint, marginLeft: Math.round(16 * u) }}>{f(ctx, 'url')}</span>
        </div>
        <div style={{ padding: Math.round(36 * u), flex: 1, display: 'flex', flexDirection: 'column' }}>
          <p style={{ fontFamily: SERIF, fontSize: Math.round(40 * u), lineHeight: 1.4, color: th.ink, margin: 0 }}>{f(ctx, 'subtitle')}</p>
          <div style={{ display: 'flex', gap: Math.round(24 * u), marginTop: 'auto' }}>
            {items.map((it, i) => (
              <div key={i} style={{ flex: 1, border: `1px solid ${th.hairline}`, padding: Math.round(24 * u), background: th.paperDeep }}>
                <p style={{ fontFamily: SANS, fontWeight: 500, fontSize: Math.round(28 * u), color: th.ink, margin: 0 }}>{it.title}</p>
                <p style={{ fontFamily: SANS, fontSize: Math.round(22 * u), lineHeight: 1.5, color: th.inkSoft, margin: `${Math.round(8 * u)}px 0 0 0` }}>{it.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

/** 文字卡的内框线（inset 22px） */
function RainFrame({ ctx }: { ctx: Ctx }) {
  const { size } = ctx
  const u = size.width / 600
  return (
    <div
      style={{
        position: 'absolute',
        inset: Math.round(22 * u),
        border: `1px solid ${ctx.th.hairline}`,
        pointerEvents: 'none',
      }}
    />
  )
}

/** 文字卡 · 数据封面 */
function RainCoverCard(ctx: Ctx) {
  const { th, size } = ctx
  const W = size.width
  const H = size.height
  const u = W / 600
  const pad = Math.round(48 * u)
  const items = ctx.v.items
  return (
    <div
      style={{
        width: W,
        height: H,
        background: th.bg,
        color: th.ink,
        boxSizing: 'border-box',
        padding: `${Math.round(42 * u)}px ${pad}px ${Math.round(44 * u)}px`,
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <RainFrame ctx={ctx} />
      {f(ctx, 'stamp') && (
        <div style={{ position: 'absolute', top: Math.round(28 * u), right: Math.round(28 * u), fontFamily: SERIF, fontSize: Math.round(20 * u), lineHeight: 1.4, color: th.seal, writingMode: 'vertical-rl' }}>
          {f(ctx, 'stamp')}
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', maxWidth: Math.round(385 * u), fontFamily: MONO, fontSize: Math.round(11 * u), letterSpacing: '0.2em', color: th.inkFaint, textTransform: 'uppercase' }}>
        <span>{f(ctx, 'kicker')}</span>
        <span>01 / 01</span>
      </div>
      <div style={{ borderTop: `1px solid ${th.hairline}`, marginTop: Math.round(12 * u), paddingTop: Math.round(20 * u) }} />
      <p style={{ fontFamily: SANS, fontSize: Math.round(12 * u), letterSpacing: '0.3em', color: th.accent, margin: 0, textTransform: 'uppercase' }}>
        {f(ctx, 'kicker')}
      </p>
      <h1 style={{ fontFamily: SERIF, fontWeight: 500, fontSize: Math.round(62 * u), lineHeight: 1.12, color: th.ink, margin: `${Math.round(16 * u)}px 0 0 0` }}>
        {lines(f(ctx, 'title'))}
      </h1>
      <p style={{ fontFamily: SERIF, fontWeight: 300, fontSize: Math.round(20 * u), lineHeight: 1.68, color: th.inkSoft, margin: `${Math.round(18 * u)}px 0 0 0` }}>
        {f(ctx, 'lead')}
      </p>
      <div style={{ display: 'flex', gap: Math.round(20 * u), marginTop: 'auto' }}>
        {items.slice(0, 3).map((it, i) => (
          <div key={i} style={{ flex: 1, borderTop: `1px solid ${th.hairline}`, paddingTop: Math.round(14 * u) }}>
            <p style={{ fontFamily: SERIF, fontWeight: 500, fontSize: Math.round(30 * u), lineHeight: 1, color: th.ink, margin: 0 }}>{it.detail}</p>
            <p style={{ fontFamily: SANS, fontSize: Math.round(13 * u), color: th.inkFaint, margin: `${Math.round(8 * u)}px 0 0 0` }}>{it.title}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

/** 文字卡 · 对比表 */
function RainCompareCard(ctx: Ctx) {
  const { th, size } = ctx
  const W = size.width
  const H = size.height
  const u = W / 600
  const pad = Math.round(48 * u)
  const items = ctx.v.items
  return (
    <div
      style={{
        width: W,
        height: H,
        background: th.bg,
        color: th.ink,
        boxSizing: 'border-box',
        padding: `${Math.round(42 * u)}px ${pad}px ${Math.round(44 * u)}px`,
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <RainFrame ctx={ctx} />
      {f(ctx, 'stamp') && (
        <div style={{ position: 'absolute', top: Math.round(28 * u), right: Math.round(28 * u), fontFamily: SERIF, fontSize: Math.round(20 * u), lineHeight: 1.4, color: th.seal, writingMode: 'vertical-rl' }}>
          {f(ctx, 'stamp')}
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', maxWidth: Math.round(385 * u), fontFamily: MONO, fontSize: Math.round(11 * u), letterSpacing: '0.2em', color: th.inkFaint, textTransform: 'uppercase' }}>
        <span>{f(ctx, 'kicker')}</span>
        <span>01 / 01</span>
      </div>
      <div style={{ borderTop: `1px solid ${th.hairline}`, marginTop: Math.round(12 * u), paddingTop: Math.round(20 * u) }} />
      <p style={{ fontFamily: SANS, fontSize: Math.round(12 * u), letterSpacing: '0.3em', color: th.accent, margin: 0, textTransform: 'uppercase' }}>
        {f(ctx, 'kicker')}
      </p>
      <h1 style={{ fontFamily: SERIF, fontWeight: 300, fontSize: Math.round(42 * u), lineHeight: 1.24, color: th.ink, margin: `${Math.round(14 * u)}px 0 0 0` }}>
        {lines(f(ctx, 'title'))}
      </h1>
      <p style={{ fontFamily: SERIF, fontWeight: 300, fontSize: Math.round(20 * u), lineHeight: 1.68, color: th.inkSoft, margin: `${Math.round(12 * u)}px 0 0 0` }}>
        {f(ctx, 'lead')}
      </p>
      <div style={{ marginTop: Math.round(28 * u), flex: 1 }}>
        <div style={{ display: 'flex', borderBottom: `2px solid ${th.ink}`, paddingBottom: Math.round(10 * u) }}>
          <span style={{ flex: 1, fontFamily: MONO, fontSize: Math.round(12 * u), letterSpacing: '0.2em', color: th.inkFaint }}>之前</span>
          <span style={{ flex: 1, fontFamily: MONO, fontSize: Math.round(12 * u), letterSpacing: '0.2em', color: th.accent }}>之后</span>
        </div>
        {items.map((it, i) => (
          <div key={i} style={{ display: 'flex', gap: Math.round(16 * u), padding: `${Math.round(16 * u)}px 0`, borderBottom: `1px solid ${th.hairline}` }}>
            <span style={{ flex: 1, fontFamily: SANS, fontSize: Math.round(19 * u), lineHeight: 1.5, color: th.inkSoft }}>{it.title}</span>
            <span style={{ flex: 1, fontFamily: SANS, fontWeight: 500, fontSize: Math.round(19 * u), lineHeight: 1.5, color: th.ink }}>
              <strong style={{ color: th.accent, fontWeight: 500 }}>{it.detail}</strong>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** 文字卡 · 命令清单 */
function RainMonoCard(ctx: Ctx) {
  const { th, size } = ctx
  const W = size.width
  const H = size.height
  const u = W / 600
  const pad = Math.round(48 * u)
  const items = ctx.v.items
  return (
    <div
      style={{
        width: W,
        height: H,
        background: th.bg,
        color: th.ink,
        boxSizing: 'border-box',
        padding: `${Math.round(42 * u)}px ${pad}px ${Math.round(44 * u)}px`,
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <RainFrame ctx={ctx} />
      {f(ctx, 'stamp') && (
        <div style={{ position: 'absolute', top: Math.round(28 * u), right: Math.round(28 * u), fontFamily: SERIF, fontSize: Math.round(20 * u), lineHeight: 1.4, color: th.seal, writingMode: 'vertical-rl' }}>
          {f(ctx, 'stamp')}
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', maxWidth: Math.round(385 * u), fontFamily: MONO, fontSize: Math.round(11 * u), letterSpacing: '0.2em', color: th.inkFaint, textTransform: 'uppercase' }}>
        <span>{f(ctx, 'kicker')}</span>
        <span>01 / 01</span>
      </div>
      <div style={{ borderTop: `1px solid ${th.hairline}`, marginTop: Math.round(12 * u), paddingTop: Math.round(20 * u) }} />
      <p style={{ fontFamily: SANS, fontSize: Math.round(12 * u), letterSpacing: '0.3em', color: th.accent, margin: 0, textTransform: 'uppercase' }}>
        {f(ctx, 'kicker')}
      </p>
      <h1 style={{ fontFamily: SERIF, fontWeight: 300, fontSize: Math.round(42 * u), lineHeight: 1.24, color: th.ink, margin: `${Math.round(14 * u)}px 0 0 0` }}>
        {lines(f(ctx, 'title'))}
      </h1>
      <p style={{ fontFamily: SERIF, fontWeight: 300, fontSize: Math.round(20 * u), lineHeight: 1.68, color: th.inkSoft, margin: `${Math.round(12 * u)}px 0 0 0` }}>
        {f(ctx, 'lead')}
      </p>
      {f(ctx, 'ghost') && (
        <p style={{ fontFamily: SERIF, fontWeight: 500, fontSize: Math.round(120 * u), lineHeight: 1, color: th.paperDeep, margin: `${Math.round(8 * u)}px 0 0 0` }}>
          {f(ctx, 'ghost')}
        </p>
      )}
      <pre
        style={{
          fontFamily: MONO,
          fontSize: Math.round(13 * u),
          lineHeight: 1.7,
          color: th.ink,
          background: th.paperDeep,
          padding: Math.round(16 * u),
          margin: `${Math.round(16 * u)}px 0 0 0`,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all',
        }}
      >
        {f(ctx, 'mono')}
      </pre>
      <div style={{ marginTop: Math.round(20 * u) }}>
        {items.map((it, i) => (
          <div key={i} style={{ display: 'flex', gap: Math.round(12 * u), padding: `${Math.round(8 * u)}px 0`, borderBottom: `1px solid ${th.hairline}` }}>
            <span style={{ fontFamily: MONO, fontSize: Math.round(14 * u), color: th.accent }}>{it.title}</span>
            <span style={{ fontFamily: SANS, fontSize: Math.round(16 * u), color: th.inkSoft }}>{it.detail}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function CardRender({
  template,
  values,
  theme,
  size,
  cardRef,
}: {
  template: CardTemplate
  values: CardValues
  theme: CardTheme
  size: CardSize
  cardRef?: RefObject<HTMLDivElement | null>
}) {
  const ctx: Ctx = {
    t: template,
    v: values,
    th: theme,
    size,
    serif: template.themeFamily === 'editorial',
  }
  let body: React.ReactNode
  switch (template.kind) {
    case 'cover':
      body = CoverCard(ctx)
      break
    case 'quote':
      body = QuoteCard(ctx)
      break
    case 'rows':
      body = RowsCard(ctx)
      break
    case 'split':
      body = SplitCard(ctx)
      break
    case 'grid':
      body = GridCard(ctx)
      break
    case 'bars':
      body = BarsCard(ctx)
      break
    case 'file':
      body = FileCard(ctx)
      break
    case 'browser':
      body = BrowserCard(ctx)
      break
    case 'rain-cover':
      body = RainCoverCard(ctx)
      break
    case 'rain-compare':
      body = RainCompareCard(ctx)
      break
    case 'rain-mono':
      body = RainMonoCard(ctx)
      break
    default:
      body = null
  }
  return <div ref={cardRef}>{body}</div>
}
