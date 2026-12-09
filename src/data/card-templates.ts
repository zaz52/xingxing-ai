/**
 * 卡片模板库：按用途分类的图文卡片版式。
 * - 小红书图文：28 个版式（杂志风 16 个 + 瑞士风 12 个），3:4。
 * - 公众号封面：4 个封面版式，每套同时出 21:9 头图 + 1:1 分享卡。
 * - 文字卡片：6 个版式（克制编辑感），3:4，5 套配色。
 * 每条模板只有名字、一句话说明和可填的字段；卡片在浏览器里
 * 直接渲染成图，可下载 PNG。无配图时用色块占位。
 */

export type CardSizeId = 'xhs' | 'wide' | 'square' | 'rain'

export type CardSize = {
  id: CardSizeId
  label: string
  width: number
  height: number
}

export const CARD_SIZES: Record<CardSizeId, CardSize> = {
  xhs: { id: 'xhs', label: '小红书 3:4', width: 1080, height: 1440 },
  wide: { id: 'wide', label: '公众号头图 21:9', width: 2100, height: 900 },
  square: { id: 'square', label: '公众号分享卡 1:1', width: 1080, height: 1080 },
  rain: { id: 'rain', label: '文字卡 3:4', width: 600, height: 800 },
}

export type CardGroupId = 'xhs' | 'cover' | 'rain'

export const CARD_GROUPS: Array<{ id: CardGroupId; name: string; hint: string }> = [
  { id: 'xhs', name: '小红书图文', hint: '28 个版式 · 3:4' },
  { id: 'cover', name: '公众号封面', hint: '4 套 · 21:9 + 1:1 一次出两张' },
  { id: 'rain', name: '文字卡片', hint: '6 个版式 · 克制编辑感' },
]

export type CardTheme = {
  id: string
  name: string
  bg: string
  ink: string
  inkSoft: string
  inkFaint: string
  accent: string
  accentInk: string
  paperDeep: string
  seal: string
  hairline: string
}

export const EDITORIAL_THEMES: CardTheme[] = [
  { id: 'ink-classic', name: '墨水经典', bg: '#f1efea', ink: '#0a0a0b', inkSoft: '#3a3a3c', inkFaint: '#8a867e', accent: '#0a0a0b', accentInk: '#f1efea', paperDeep: '#ddd6c8', seal: '#8b4d45', hairline: 'rgba(10,10,11,0.28)' },
  { id: 'indigo', name: '靛蓝瓷', bg: '#f1f3f5', ink: '#0a1f3d', inkSoft: '#33475f', inkFaint: '#7d8b9c', accent: '#0a1f3d', accentInk: '#f1f3f5', paperDeep: '#d7dde2', seal: '#8b4d45', hairline: 'rgba(10,31,61,0.28)' },
  { id: 'forest', name: '森林墨', bg: '#f5f1e8', ink: '#1a2e1f', inkSoft: '#3d4a3c', inkFaint: '#8a9384', accent: '#1a2e1f', accentInk: '#f5f1e8', paperDeep: '#ddd5bf', seal: '#8b4d45', hairline: 'rgba(26,46,31,0.28)' },
  { id: 'kraft', name: '牛皮纸', bg: '#eedfc7', ink: '#2a1e13', inkSoft: '#4a3d2c', inkFaint: '#96876f', accent: '#2a1e13', accentInk: '#eedfc7', paperDeep: '#d9c6a4', seal: '#8b4d45', hairline: 'rgba(42,30,19,0.28)' },
  { id: 'dune', name: '沙丘', bg: '#f0e6d2', ink: '#1f1a14', inkSoft: '#463d30', inkFaint: '#97897a', accent: '#1f1a14', accentInk: '#f0e6d2', paperDeep: '#d8cbb0', seal: '#8b4d45', hairline: 'rgba(31,26,20,0.28)' },
  { id: 'midnight', name: '午夜墨', bg: '#0e0d0c', ink: '#ece2cf', inkSoft: '#c9bfa9', inkFaint: '#8a8172', accent: '#d4a04a', accentInk: '#0e0d0c', paperDeep: '#1d1b18', seal: '#d4a04a', hairline: 'rgba(236,226,207,0.28)' },
]

export const SWISS_THEMES: CardTheme[] = [
  { id: 'ikb', name: '克莱因蓝', bg: '#fafaf8', ink: '#111111', inkSoft: '#3d3d3d', inkFaint: '#8a8a8a', accent: '#002fa7', accentInk: '#ffffff', paperDeep: '#e8e8e4', seal: '#002fa7', hairline: 'rgba(17,17,17,0.25)' },
  { id: 'lemon', name: '柠檬黄', bg: '#fafaf8', ink: '#111111', inkSoft: '#3d3d3d', inkFaint: '#8a8a8a', accent: '#ffd500', accentInk: '#111111', paperDeep: '#e8e8e4', seal: '#111111', hairline: 'rgba(17,17,17,0.25)' },
  { id: 'lemon-green', name: '柠檬绿', bg: '#fafaf8', ink: '#111111', inkSoft: '#3d3d3d', inkFaint: '#8a8a8a', accent: '#c5e803', accentInk: '#111111', paperDeep: '#e8e8e4', seal: '#111111', hairline: 'rgba(17,17,17,0.25)' },
  { id: 'safety-orange', name: '安全橙', bg: '#fafaf8', ink: '#111111', inkSoft: '#3d3d3d', inkFaint: '#8a8a8a', accent: '#ff6b35', accentInk: '#ffffff', paperDeep: '#e8e8e4', seal: '#ff6b35', hairline: 'rgba(17,17,17,0.25)' },
]

export const RAIN_THEMES: CardTheme[] = [
  { id: 'rain-default', name: '默认雨蓝', bg: '#f5efe4', ink: '#282824', inkSoft: '#57544d', inkFaint: '#8a8477', accent: '#52768e', accentInk: '#ffffff', paperDeep: '#ded0b3', seal: '#8b4d45', hairline: 'rgba(40,40,36,0.25)' },
  { id: 'rain-red', name: '正红', bg: '#faf8f5', ink: '#26221f', inkSoft: '#55504a', inkFaint: '#8a847c', accent: '#b3271e', accentInk: '#ffffff', paperDeep: '#e3d9d2', seal: '#b3271e', hairline: 'rgba(38,34,31,0.25)' },
  { id: 'rain-blue', name: '冷蓝', bg: '#f2f3f4', ink: '#23282c', inkSoft: '#4d565e', inkFaint: '#8a939c', accent: '#3a6ea5', accentInk: '#ffffff', paperDeep: '#d5d9dd', seal: '#8b4d45', hairline: 'rgba(35,40,44,0.25)' },
  { id: 'rain-sage', name: '低饱和绿', bg: '#efede8', ink: '#2a2d26', inkSoft: '#52564b', inkFaint: '#8a8d80', accent: '#6f7f5e', accentInk: '#ffffff', paperDeep: '#d5d2c4', seal: '#8b4d45', hairline: 'rgba(42,45,38,0.25)' },
  { id: 'rain-ink', name: '深底', bg: '#1d1f1e', ink: '#e8e4da', inkSoft: '#b8b4a8', inkFaint: '#7d7a70', accent: '#7fa3b8', accentInk: '#1d1f1e', paperDeep: '#141514', seal: '#c07a6a', hairline: 'rgba(232,228,218,0.25)' },
]

export function themesFor(family: 'editorial' | 'swiss' | 'rain'): CardTheme[] {
  if (family === 'swiss') return SWISS_THEMES
  if (family === 'rain') return RAIN_THEMES
  return EDITORIAL_THEMES
}

export type CardKind =
  | 'cover'
  | 'quote'
  | 'rows'
  | 'split'
  | 'grid'
  | 'bars'
  | 'file'
  | 'browser'
  | 'rain-cover'
  | 'rain-compare'
  | 'rain-mono'

export type CardFieldDef = {
  key: string
  label: string
  placeholder?: string
  multiline?: boolean
}

export type CardItemsDef = {
  key: string
  label: string
  titleLabel: string
  detailLabel: string
  min: number
  max: number
}

export type CardValues = {
  fields: Record<string, string>
  items: Array<{ title: string; detail: string }>
}

export type CardTemplate = {
  id: string
  group: CardGroupId
  kind: CardKind
  name: string
  description: string
  /** 'pair' = 同时出 21:9 + 1:1 两张 */
  size: CardSizeId | 'pair'
  themeFamily: 'editorial' | 'swiss' | 'rain'
  defaultTheme: string
  fields: CardFieldDef[]
  items?: CardItemsDef
  defaults: Record<string, string>
  defaultItems?: Array<{ title: string; detail: string }>
  options?: Record<string, string | boolean | number>
}

export const CARD_TEMPLATES: CardTemplate[] = [
  // ---------- 小红书图文 · 杂志风 M01–M08 ----------
  {
    id: 'm01',
    group: 'xhs',
    kind: 'cover', name: '杂志封面', description: '期号 + 大标题 + 主图区 + 底部要点条，适合轮播第一页。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'ink-classic',
    fields: [
      { key: 'kicker', label: '期号 / 分类', placeholder: 'VOL.01 · 2026 · 阅读' },
      { key: 'title', label: '大标题', placeholder: '本期主题', multiline: true },
      { key: 'subtitle', label: '副标题', placeholder: '一句话说明' },
      { key: 'strip', label: '底部要点（用 / 分隔）', placeholder: '要点一 / 要点二 / 要点三' },
    ],
    defaults: {
      kicker: 'VOL.01 · 2026 · 阅读',
      title: '今年读到的\n最好的三本书',
      subtitle: '不是书单，是一次诚实的阅读复盘。',
      strip: '选书标准 / 读法 / 摘抄',
    },
    options: { image: 'block', strip: true },
  },
  {
    id: 'm02',
    group: 'xhs',
    kind: 'cover', name: '田野笔记', description: '大图为主、一句点睛，适合户外、实物或真实观察。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'forest',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '户外 · 实测' },
      { key: 'title', label: '点睛句', placeholder: '一句话结论', multiline: true },
      { key: 'caption', label: '图注', placeholder: '照片说明' },
    ],
    defaults: {
      kicker: '户外 · 实测',
      title: '山里的雾\n比天气预报准',
      caption: '早上六点，垭口的云刚漫过膝盖。',
    },
    options: { image: 'block', strip: false, caption: true },
  },
  {
    id: 'm03',
    group: 'xhs',
    kind: 'split', name: '观点对谈', description: '左大标题、右两三段短文，讲一个有 nuance 的想法。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'ink-classic',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '观点' },
      { key: 'title', label: '大标题', placeholder: '核心观点', multiline: true },
      { key: 'colA_title', label: '左栏小标题', placeholder: '角度一' },
      { key: 'colA_body', label: '左栏正文', placeholder: '一段短文', multiline: true },
      { key: 'colB_title', label: '右栏小标题', placeholder: '角度二' },
      { key: 'colB_body', label: '右栏正文', placeholder: '一段短文', multiline: true },
    ],
    defaults: {
      kicker: '观点',
      title: '好内容\n不是写出来的',
      colA_title: '先说清楚',
      colA_body: '写之前先想清楚要回答谁的问题。读者带着问题来，答案要比问题更具体。',
      colB_title: '再删干净',
      colB_body: '删掉所有“正确的废话”。剩下的每一句，都得是读者不知道、或者没想透的。',
    },
    options: { variant: 'essay' },
  },
  {
    id: 'm04',
    group: 'xhs',
    kind: 'quote', name: '金句页', description: '一句核心结论占满一页，适合在密集轮播里换气。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'dune',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '本期结论' },
      { key: 'quote', label: '金句', placeholder: '一句话', multiline: true },
      { key: 'source', label: '来源 / 出处', placeholder: '出自哪里' },
    ],
    defaults: {
      kicker: '本期结论',
      quote: '先完成，\n再完美。',
      source: '写给拖延的自己 · 2026',
    },
    options: {},
  },
  {
    id: 'm05',
    group: 'xhs',
    kind: 'rows', name: '清单 / 选购指南', description: '标题加 4–6 条编号行，每行一个要点加后果。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'ink-classic',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '清单' },
      { key: 'title', label: '标题', placeholder: '清单主题' },
    ],
    items: { key: 'items', label: '清单条目', titleLabel: '条目', detailLabel: '说明 / 后果', min: 4, max: 6 },
    defaults: { kicker: '清单 · 出门前看一眼', title: '第一次露营，\n别带错这 6 样' },
    defaultItems: [
      { title: '头灯', detail: '比手电好用，腾出双手搭帐篷。' },
      { title: '防潮垫', detail: '睡袋再厚，没有它也冷。' },
      { title: '水袋', detail: '两升起步，山上没地方补水。' },
      { title: '垃圾袋', detail: '带走所有垃圾，包括果皮。' },
      { title: '充电宝', detail: '手机是地图，也是求救工具。' },
      { title: '备用袜子', detail: '脚湿了整晚都难受。' },
    ],
    options: { rowStyle: 'numbered' },
  },
  {
    id: 'm06',
    group: 'xhs',
    kind: 'grid', name: '证据墙', description: '2×2 图片格加一句解读，适合多图对照。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'ink-classic',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '对照' },
      { key: 'title', label: '标题', placeholder: '解读标题' },
    ],
    items: { key: 'items', label: '格子', titleLabel: '图注', detailLabel: '说明', min: 4, max: 4 },
    defaults: { kicker: '对照 · 四个版本', title: '同一句话，\n四种写法' },
    defaultItems: [
      { title: '版本一', detail: '直说结论' },
      { title: '版本二', detail: '先讲故事' },
      { title: '版本三', detail: '先给数据' },
      { title: '版本四', detail: '先提问题' },
    ],
    options: { cols: 2, cell: 'image' },
  },
  {
    id: 'm07',
    group: 'xhs',
    kind: 'rows', name: '收尾总结', description: '大标题加 4–6 条总结，最后一页用。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'kraft',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '收尾' },
      { key: 'title', label: '标题', placeholder: '收尾标题' },
      { key: 'closing', label: '收尾句', placeholder: '一句话收束' },
    ],
    items: { key: 'items', label: '总结条目', titleLabel: '要点', detailLabel: '说明', min: 4, max: 6 },
    defaults: {
      kicker: '收尾 · 记住这几条',
      title: '这次的四个教训',
      closing: '下次出发前，先把这张图存下来。',
    },
    defaultItems: [
      { title: '轻装', detail: '多带一件不如少带一件。' },
      { title: '早出发', detail: '山里的天气只认早上。' },
      { title: '留余量', detail: '体力留三成给回程。' },
      { title: '记下来', detail: '当时不记，回来全忘。' },
    ],
    options: { rowStyle: 'ledger', closing: true },
  },
  {
    id: 'm08',
    group: 'xhs',
    kind: 'rows', name: '长清单', description: '高个子行距的列表，适合优缺点、装备、能力盘点。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'indigo',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '盘点' },
      { key: 'title', label: '标题', placeholder: '盘点主题' },
    ],
    items: { key: 'items', label: '清单条目', titleLabel: '条目', detailLabel: '说明', min: 4, max: 6 },
    defaults: { kicker: '盘点 · 工具箱', title: '写稿用到的\n六个工具' },
    defaultItems: [
      { title: '备忘录', detail: '灵感先记下来，别信脑子。' },
      { title: '语音输入', detail: '先说后改，比盯着空文档快。' },
      { title: '计时器', detail: '25 分钟一段，写完就停。' },
      { title: '大声读', detail: '读不顺的地方，读者也读不顺。' },
      { title: '冷藏一天', detail: '第二天再看，毛病自己跳出来。' },
      { title: '发出去', detail: '没发出去的稿子等于没写。' },
    ],
    options: { rowStyle: 'ledger' },
  },
  // ---------- 小红书图文 · 杂志风 M09–M16 ----------
  {
    id: 'm09',
    group: 'xhs',
    kind: 'quote', name: '氛围论点', description: '一句很重要的论点加一两条支撑，留白本身就是设计。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'midnight',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '论点' },
      { key: 'quote', label: '论点', placeholder: '一句话', multiline: true },
      { key: 'source', label: '支撑说明', placeholder: '一两条支撑' },
    ],
    defaults: {
      kicker: '论点',
      quote: '工具会过时，\n手艺不会。',
      source: '写给所有还在打磨基本功的人。',
    },
    options: {},
  },
  {
    id: 'm10',
    group: 'xhs',
    kind: 'cover', name: '证据特写', description: '一张大图占一半画面，标题在上、要点在下。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'ink-classic',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '证据' },
      { key: 'title', label: '标题', placeholder: '标题' },
      { key: 'subtitle', label: '导语', placeholder: '一句话导语' },
      { key: 'strip', label: '底部要点（用 / 分隔）', placeholder: '要点一 / 要点二 / 要点三' },
    ],
    defaults: {
      kicker: '证据 · 截图为证',
      title: '改版前后，\n点击率差了三倍',
      subtitle: '只改了一个地方：把按钮从底部挪到了拇指区。',
      strip: '改前 1.2% / 改后 3.8% / 样本 2 万次曝光',
    },
    options: { image: 'block', strip: true },
  },
  {
    id: 'm11',
    group: 'xhs',
    kind: 'split', name: '旁注随笔', description: '宽标题加正文栏，窄栏放关键词、引文或小图注。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'kraft',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '随笔' },
      { key: 'title', label: '标题', placeholder: '标题', multiline: true },
      { key: 'colA_title', label: '正文栏小标题', placeholder: '正文' },
      { key: 'colA_body', label: '正文', placeholder: '两三段短文', multiline: true },
      { key: 'colB_title', label: '旁注栏小标题', placeholder: '旁注' },
      { key: 'colB_body', label: '旁注', placeholder: '关键词或引文', multiline: true },
    ],
    defaults: {
      kicker: '随笔',
      title: '慢，是一种\n被低估的能力',
      colA_title: '正文',
      colA_body: '快的世界里，慢下来反而看得清。那些匆匆翻过的页面，第二天什么都想不起来。真正留下的，都是慢慢读过的东西。',
      colB_title: '旁注',
      colB_body: '关键词：留白、复读、停顿。\n引一句：慢工出细活。',
    },
    options: { variant: 'margin' },
  },
  {
    id: 'm12',
    group: 'xhs',
    kind: 'cover', name: '章节分隔', description: '上下半场之间的呼吸页：一个编号加一个章节名。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'midnight',
    fields: [
      { key: 'kicker', label: '章节编号', placeholder: '第二章 · PART 2' },
      { key: 'title', label: '章节名', placeholder: '3–6 个字', multiline: true },
      { key: 'subtitle', label: '英文副标题', placeholder: 'What actually happened.' },
      { key: 'strip', label: '底部提示', placeholder: '本章讲什么' },
    ],
    defaults: {
      kicker: '第二章 · PART 2',
      title: '实测结果',
      subtitle: 'What actually happened.',
      strip: '三页 · 全部是真实数据',
    },
    options: { image: 'none', strip: true },
  },
  {
    id: 'm13',
    group: 'xhs',
    kind: 'quote', name: '提问页', description: '一个问题占满一页，放在轮播末尾引评论。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'indigo',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '留给你的' },
      { key: 'quote', label: '问题', placeholder: '一个问题', multiline: true },
      { key: 'source', label: '引导语', placeholder: '在评论区告诉我' },
    ],
    defaults: {
      kicker: '留给你的',
      quote: '下一次，\n你会先问 AI，\n还是先问朋友？',
      source: '在评论区告诉我你的答案。',
    },
    options: {},
  },
  {
    id: 'm14',
    group: 'xhs',
    kind: 'rows', name: '步骤流程', description: '3–5 步纵向流程，每步编号加标题加一句话说明。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'ink-classic',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '流程 · 4 步' },
      { key: 'title', label: '标题', placeholder: '流程主题' },
    ],
    items: { key: 'items', label: '步骤', titleLabel: '步骤名', detailLabel: '一句话说明', min: 3, max: 5 },
    defaults: { kicker: '流程 · 4 步', title: '我的写作流水线' },
    defaultItems: [
      { title: '说出来', detail: '用语音备忘录把想法说出来。' },
      { title: '排顺序', detail: '用 AI 把段落顺序重新排一遍。' },
      { title: '逐句改', detail: '人工逐句去 AI 味。' },
      { title: '发出去', detail: '同时发小红书、推特、公众号。' },
    ],
    options: { rowStyle: 'step' },
  },
  {
    id: 'm15',
    group: 'xhs',
    kind: 'split', name: '前后对比', description: '旧做法在上、新做法在下，每边一个标题加三四条。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'forest',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: 'Before · After' },
      { key: 'title', label: '标题', placeholder: '对比主题' },
      { key: 'colA_title', label: '旧做法标题', placeholder: '旧' },
      { key: 'colA_body', label: '旧做法要点（一行一条）', placeholder: '开头改 20 遍', multiline: true },
      { key: 'colB_title', label: '新做法标题', placeholder: '新' },
      { key: 'colB_body', label: '新做法要点（一行一条）', placeholder: '20 分钟出初稿', multiline: true },
    ],
    defaults: {
      kicker: 'Before · After',
      title: '写作流的演变',
      colA_title: '旧 · 在文档里反复修',
      colA_body: '开头改了 20 遍\n每个段落都想精雕\n一周才发一条',
      colB_title: '新 · 先发版，再迭代',
      colB_body: '20 分钟出初稿\n评论区做精修\n一天发三条',
    },
    options: { variant: 'before-after' },
  },
  {
    id: 'm16',
    group: 'xhs',
    kind: 'cover', name: '全幅主图', description: '照片铺满整页，标题压在上下留白处，杂志封面感。',
    size: 'xhs', themeFamily: 'editorial', defaultTheme: 'midnight',
    fields: [
      { key: 'kicker', label: '顶部小字', placeholder: 'VOL.04 · 2026 · 户外' },
      { key: 'title', label: '标题', placeholder: '两行标题', multiline: true },
      { key: 'strip', label: '底部信息', placeholder: 'DAY 1–4 · 4,200 M' },
    ],
    defaults: {
      kicker: 'VOL.04 · 2026 · 户外',
      title: '在稻城\n看见冬天',
      strip: 'DAY 1–4 · 4,200 M · −18°C',
    },
    options: { image: 'bleed', strip: true },
  },
  // ---------- 小红书图文 · 瑞士风 S01–S12 ----------
  {
    id: 's01',
    group: 'xhs',
    kind: 'cover', name: '强调色封面', description: '锚点色打底、大字标题加一个概念图块，产品发布首选。',
    size: 'xhs', themeFamily: 'swiss', defaultTheme: 'ikb',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '发布 · v3.0' },
      { key: 'title', label: '大标题', placeholder: '标题', multiline: true },
      { key: 'subtitle', label: '副标题', placeholder: '一句话说明' },
      { key: 'strip', label: '底部信息', placeholder: '2026.05 · 更新日志' },
    ],
    defaults: {
      kicker: '发布 · v3.0',
      title: '下一代\n写作工作流',
      subtitle: '更快、更稳、更少打扰。',
      strip: '2026.05 · 更新日志',
    },
    options: { image: 'block', strip: true, accentBg: true },
  },
  {
    id: 's02',
    group: 'xhs',
    kind: 'split', name: '二选一对比', description: '两个大模块并列，一个填墨色、一个留白，讲两种选择。',
    size: 'xhs', themeFamily: 'swiss', defaultTheme: 'ikb',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '对比' },
      { key: 'title', label: '标题', placeholder: '对比主题' },
      { key: 'colA_title', label: '左侧标题', placeholder: '方案 A' },
      { key: 'colA_body', label: '左侧说明', placeholder: '优点与代价', multiline: true },
      { key: 'colB_title', label: '右侧标题', placeholder: '方案 B' },
      { key: 'colB_body', label: '右侧说明', placeholder: '优点与代价', multiline: true },
    ],
    defaults: {
      kicker: '对比 · 二选一',
      title: '自己搭，还是直接用？',
      colA_title: '自己搭',
      colA_body: '可控、便宜、随你改。\n代价：时间全花在维护上。',
      colB_title: '直接用',
      colB_body: '开箱即用、有人兜底。\n代价：按月付费、改动受限。',
    },
    options: { variant: 'compare' },
  },
  {
    id: 's03',
    group: 'xhs',
    kind: 'file', name: '数据卡片', description: '一个大文件块加 3–4 条属性，讲数据、记忆或状态。',
    size: 'xhs', themeFamily: 'swiss', defaultTheme: 'ikb',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '数据 · 来源' },
      { key: 'title', label: '标题', placeholder: '标题' },
      { key: 'fileName', label: '文件名', placeholder: 'notes.md' },
    ],
    items: { key: 'items', label: '属性', titleLabel: '属性名', detailLabel: '属性值', min: 3, max: 4 },
    defaults: {
      kicker: '数据 · 来源',
      title: '这份笔记，\n到底存在哪？',
      fileName: 'notes.md',
    },
    defaultItems: [
      { title: '位置', detail: '本地文件夹，不是云端' },
      { title: '格式', detail: '纯文本，十年后还能打开' },
      { title: '备份', detail: '每天一次，自动同步' },
      { title: '大小', detail: '2.4 MB，823 篇' },
    ],
    options: {},
  },
  {
    id: 's04',
    group: 'xhs',
    kind: 'browser', name: '界面示意', description: '浏览器窗口框加一个主内容块和两三个功能模块，讲界面或输出。',
    size: 'xhs', themeFamily: 'swiss', defaultTheme: 'ikb',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '界面' },
      { key: 'title', label: '标题', placeholder: '标题' },
      { key: 'url', label: '地址栏', placeholder: 'ai.weiyiai.top' },
      { key: 'subtitle', label: '主内容块文字', placeholder: '一句话' },
    ],
    items: { key: 'items', label: '功能模块', titleLabel: '模块名', detailLabel: '说明', min: 2, max: 3 },
    defaults: {
      kicker: '界面 · 一眼看懂',
      title: '打开就能用的\n三个入口',
      url: 'ai.weiyiai.top',
      subtitle: '不用注册，不用装，直接问。',
    },
    defaultItems: [
      { title: '问', detail: '打字或语音提问' },
      { title: '搜', detail: '开联网查最新消息' },
      { title: '做', detail: '画图、做卡片' },
    ],
    options: {},
  },
  {
    id: 's05',
    group: 'xhs',
    kind: 'rows', name: '避坑三行', description: '大标题加三行警告：左边标签、右边后果，专治踩坑。',
    size: 'xhs', themeFamily: 'swiss', defaultTheme: 'safety-orange',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '警告' },
      { key: 'title', label: '标题', placeholder: '别踩这三个坑' },
    ],
    items: { key: 'items', label: '坑', titleLabel: '坑名', detailLabel: '后果', min: 3, max: 3 },
    defaults: { kicker: '警告 · 新手必看', title: '第一次做卡片，\n别踩这三个坑' },
    defaultItems: [
      { title: '字太多', detail: '一页塞三段话，手机上根本读不完。' },
      { title: '图太糊', detail: '截图不放大，导出就糊成一片。' },
      { title: '没留白', detail: '顶天立地排满，看着就累。' },
    ],
    options: { rowStyle: 'warning' },
  },
  {
    id: 's06',
    group: 'xhs',
    kind: 'rows', name: '流程架构', description: '三段式流程：来源、渲染、分享，每段编号加动作加结果。',
    size: 'xhs', themeFamily: 'swiss', defaultTheme: 'ikb',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '架构' },
      { key: 'title', label: '标题', placeholder: '流程主题' },
    ],
    items: { key: 'items', label: '步骤', titleLabel: '环节名', detailLabel: '动作 + 结果', min: 3, max: 3 },
    defaults: { kicker: '架构 · 三步走', title: '一张卡片\n是怎么出来的' },
    defaultItems: [
      { title: '写', detail: '填字段、选版式 —— 内容先进来' },
      { title: '渲', detail: '浏览器里排好版、算好尺寸' },
      { title: '存', detail: '导出 PNG，直接发小红书' },
    ],
    options: { rowStyle: 'step' },
  },
  {
    id: 's07',
    group: 'xhs',
    kind: 'rows', name: '结论清单', description: '一个大结论加三条压缩过的要点，适合最后一页。',
    size: 'xhs', themeFamily: 'swiss', defaultTheme: 'lemon',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '结论' },
      { key: 'title', label: '标题', placeholder: '一句话结论', multiline: true },
    ],
    items: { key: 'items', label: '要点', titleLabel: '要点', detailLabel: '一句话解释', min: 3, max: 3 },
    defaults: { kicker: '结论 · 就三条', title: '做卡片这件事，\n版式比配色重要' },
    defaultItems: [
      { title: '先定版式', detail: '版式对了，内容放哪都顺。' },
      { title: '再定颜色', detail: '一套配色走到底，别换。' },
      { title: '最后删字', detail: '删到不能再删，再导出。' },
    ],
    options: { rowStyle: 'takeaway' },
  },
  {
    id: 's08',
    group: 'xhs',
    kind: 'cover', name: '图片主角', description: '大图加左上标题块，底部三个数字锚点，适合产品封面。',
    size: 'xhs', themeFamily: 'swiss', defaultTheme: 'ikb',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '封面 · 主推' },
      { key: 'title', label: '标题', placeholder: '标题', multiline: true },
      { key: 'subtitle', label: '副标题', placeholder: '一句话' },
    ],
    items: { key: 'items', label: '底部数字', titleLabel: '数字', detailLabel: '标签', min: 3, max: 3 },
    defaults: {
      kicker: '封面 · 主推',
      title: '下一代\n写作工作流',
      subtitle: '写、改、发，一站式。',
    },
    defaultItems: [
      { title: '132K', detail: '周活跃作者' },
      { title: '3.4×', detail: '出稿速度' },
      { title: '98%', detail: '按时交付率' },
    ],
    options: { image: 'block', stats: true },
  },
  {
    id: 's09',
    group: 'xhs',
    kind: 'bars', name: '数据塔', description: '四根柱子比高低，数字越大柱子越高，适合增长复盘。',
    size: 'xhs', themeFamily: 'swiss', defaultTheme: 'lemon',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '数据 · 半年增长' },
      { key: 'title', label: '标题', placeholder: '标题' },
    ],
    items: { key: 'items', label: '数据柱', titleLabel: '数字', detailLabel: '标签', min: 4, max: 4 },
    defaults: { kicker: '数据 · 半年增长', title: '六个月，四组数字' },
    defaultItems: [
      { title: '132K', detail: '订阅' },
      { title: '3.4M', detail: '阅读' },
      { title: '68%', detail: '回访' },
      { title: '8.2%', detail: '转化' },
    ],
    options: { type: 'tower' },
  },
  {
    id: 's10',
    group: 'xhs',
    kind: 'bars', name: '横向排行', description: '5–10 条横向条形，条越长数值越大，适合榜单。',
    size: 'xhs', themeFamily: 'swiss', defaultTheme: 'ikb',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '排行 · TOP 6' },
      { key: 'title', label: '标题', placeholder: '标题' },
    ],
    items: { key: 'items', label: '排行条目', titleLabel: '名称', detailLabel: '数值（0–100）', min: 5, max: 10 },
    defaults: { kicker: '排行 · TOP 6', title: '本月最受欢迎的工具' },
    defaultItems: [
      { title: '笔记应用', detail: '94' },
      { title: '浏览器', detail: '78' },
      { title: '待办清单', detail: '62' },
      { title: '启动器', detail: '48' },
      { title: '日历', detail: '36' },
      { title: '云盘', detail: '28' },
    ],
    options: { type: 'hbar' },
  },
  {
    id: 's11',
    group: 'xhs',
    kind: 'rows', name: '花销清单', description: '大数字加标签加副说明的行堆，适合账单、盘点。',
    size: 'xhs', themeFamily: 'swiss', defaultTheme: 'safety-orange',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '账单 · 五月' },
      { key: 'title', label: '标题', placeholder: '标题' },
    ],
    items: { key: 'items', label: '账目', titleLabel: '金额', detailLabel: '类别 + 说明', min: 4, max: 6 },
    defaults: { kicker: '账单 · 五月', title: '这个月我把钱\n花在哪' },
    defaultItems: [
      { title: '¥1,280', detail: '订阅 · 写作、笔记、同步' },
      { title: '¥860', detail: '书 · 6 本中文，2 本英文' },
      { title: '¥540', detail: '咖啡 · 主要是手冲豆子' },
      { title: '¥320', detail: '硬件 · 键盘配件和一根线' },
    ],
    options: { rowStyle: 'stacked' },
  },
  {
    id: 's12',
    group: 'xhs',
    kind: 'grid', name: '能力矩阵', description: '8 格能力清单加底部一个总数字，适合“我会什么”盘点。',
    size: 'xhs', themeFamily: 'swiss', defaultTheme: 'lemon-green',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '能力 · 清单' },
      { key: 'title', label: '标题', placeholder: '标题' },
      { key: 'hero', label: '底部总数字', placeholder: '12' },
    ],
    items: { key: 'items', label: '能力格', titleLabel: '能力', detailLabel: '（留空）', min: 8, max: 8 },
    defaults: { kicker: '能力 · 清单', title: '一个助手，\n十二件事', hero: '12' },
    defaultItems: [
      { title: '读项目结构', detail: '' },
      { title: '跑测试', detail: '' },
      { title: '写文档', detail: '' },
      { title: '回滚改动', detail: '' },
      { title: '迁移配置', detail: '' },
      { title: '检查类型', detail: '' },
      { title: '追踪问题', detail: '' },
      { title: '读日志', detail: '' },
    ],
    options: { cols: 2, cell: 'matrix' },
  },
  // ---------- 公众号封面 · 4 套（21:9 + 1:1 一次出两张） ----------
  {
    id: 'c-m01',
    group: 'cover',
    kind: 'cover', name: '杂志封面', description: '标题在左、主图在右，21:9 头图与 1:1 分享卡视觉一致。',
    size: 'pair', themeFamily: 'editorial', defaultTheme: 'ink-classic',
    fields: [
      { key: 'kicker', label: '期号 / 分类', placeholder: 'VOL.01 · 2026' },
      { key: 'title', label: '大标题', placeholder: '本期主题', multiline: true },
      { key: 'subtitle', label: '副标题', placeholder: '一句话说明' },
    ],
    defaults: {
      kicker: 'VOL.01 · 2026',
      title: '今年读到的\n最好的三本书',
      subtitle: '不是书单，是一次诚实的阅读复盘。',
    },
    options: { image: 'block', strip: false },
  },
  {
    id: 'c-m16',
    group: 'cover',
    kind: 'cover', name: '全幅主图', description: '主图铺满、标题压底，适合照片感强的封面。',
    size: 'pair', themeFamily: 'editorial', defaultTheme: 'midnight',
    fields: [
      { key: 'kicker', label: '顶部小字', placeholder: 'VOL.04 · 2026 · 户外' },
      { key: 'title', label: '标题', placeholder: '标题', multiline: true },
      { key: 'strip', label: '底部信息', placeholder: 'DAY 1–4 · 4,200 M' },
    ],
    defaults: {
      kicker: 'VOL.04 · 2026 · 户外',
      title: '在稻城看见冬天',
      strip: 'DAY 1–4 · 4,200 M · −18°C',
    },
    options: { image: 'bleed', strip: true },
  },
  {
    id: 'c-s01',
    group: 'cover',
    kind: 'cover', name: '强调色封面', description: '锚点色打底的大字封面，产品、发布类文章首选。',
    size: 'pair', themeFamily: 'swiss', defaultTheme: 'ikb',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '发布 · v3.0' },
      { key: 'title', label: '大标题', placeholder: '标题', multiline: true },
      { key: 'subtitle', label: '副标题', placeholder: '一句话说明' },
    ],
    defaults: {
      kicker: '发布 · v3.0',
      title: '下一代写作工作流',
      subtitle: '更快、更稳、更少打扰。',
    },
    options: { image: 'block', strip: false, accentBg: true },
  },
  {
    id: 'c-s08',
    group: 'cover',
    kind: 'cover', name: '图片主角', description: '大图加标题块，底部三个数字锚点，适合数据型封面。',
    size: 'pair', themeFamily: 'swiss', defaultTheme: 'ikb',
    fields: [
      { key: 'kicker', label: '小标签', placeholder: '封面 · 主推' },
      { key: 'title', label: '标题', placeholder: '标题', multiline: true },
      { key: 'subtitle', label: '副标题', placeholder: '一句话' },
    ],
    items: { key: 'items', label: '底部数字', titleLabel: '数字', detailLabel: '标签', min: 3, max: 3 },
    defaults: {
      kicker: '封面 · 主推',
      title: '下一代写作工作流',
      subtitle: '写、改、发，一站式。',
    },
    defaultItems: [
      { title: '132K', detail: '周活跃作者' },
      { title: '3.4×', detail: '出稿速度' },
      { title: '98%', detail: '按时交付率' },
    ],
    options: { image: 'block', stats: true },
  },
  // ---------- 文字卡片 · 6 个版式 ----------
  {
    id: 'r-cover',
    group: 'rain',
    kind: 'rain-cover', name: '数据封面', description: '大标题加导语，底部三个数字，适合一组卡片的封面。',
    size: 'rain', themeFamily: 'rain', defaultTheme: 'rain-default',
    fields: [
      { key: 'stamp', label: '印章字（1–2 字）', placeholder: '封面' },
      { key: 'kicker', label: '小标签', placeholder: '封面' },
      { key: 'title', label: '主标题（可两行）', placeholder: '主标题写两行', multiline: true },
      { key: 'lead', label: '导语', placeholder: '一到两句', multiline: true },
    ],
    items: { key: 'items', label: '数字', titleLabel: '标签', detailLabel: '数字', min: 3, max: 3 },
    defaults: {
      stamp: '封面',
      kicker: '封面',
      title: '主标题写两行，\n手动断在这里',
      lead: '导语一到两句，交代这组卡片讲什么。',
    },
    defaultItems: [
      { title: '默认尺寸', detail: '3:4' },
      { title: '卡片宽度', detail: '600' },
      { title: '导出倍率', detail: '2×' },
    ],
    options: {},
  },
  {
    id: 'r-cells',
    group: 'rain',
    kind: 'grid', name: '六格封面', description: '加大标题加底部六格，格子底部对齐，适合总览页。',
    size: 'rain', themeFamily: 'rain', defaultTheme: 'rain-default',
    fields: [
      { key: 'stamp', label: '印章字（1–2 字）', placeholder: '总览' },
      { key: 'kicker', label: '小标签', placeholder: '总览' },
      { key: 'title', label: '主标题', placeholder: '六格封面', multiline: true },
      { key: 'lead', label: '说明', placeholder: '格子绝对定位在底部', multiline: true },
    ],
    items: { key: 'items', label: '格子', titleLabel: '格标题', detailLabel: '格说明', min: 6, max: 6 },
    defaults: {
      stamp: '总览',
      kicker: '总览',
      title: '六格封面，\n底部对齐',
      lead: '下面的格子绝对定位在底部，正文短的时候中间会留白，这是有意的。',
    },
    defaultItems: [
      { title: '第一格', detail: '一句话' },
      { title: '第二格', detail: '一句话' },
      { title: '第三格', detail: '一句话' },
      { title: '第四格', detail: '一句话' },
      { title: '第五格', detail: '一句话' },
      { title: '第六格', detail: '一句话' },
    ],
    options: { cols: 3, cell: 'cell' },
  },
  {
    id: 'r-steps',
    group: 'rain',
    kind: 'rows', name: '步骤', description: '每页一个意思：编号步骤加一句结论，放不下就分两页。',
    size: 'rain', themeFamily: 'rain', defaultTheme: 'rain-default',
    fields: [
      { key: 'stamp', label: '印章字（1–2 字）', placeholder: '步骤' },
      { key: 'kicker', label: '小标签', placeholder: '步骤' },
      { key: 'title', label: '标题', placeholder: '每页一个意思', multiline: true },
      { key: 'lead', label: '导语', placeholder: '导语一句话收住。' },
      { key: 'note', label: '底部结论', placeholder: '一句结论' },
    ],
    items: { key: 'items', label: '步骤', titleLabel: '标题（十字内）', detailLabel: '注解（十字内）', min: 3, max: 5 },
    defaults: {
      stamp: '步骤',
      kicker: '步骤',
      title: '每页一个意思，\n放不下就分两页',
      lead: '导语一句话收住。',
      note: '结论放这里，衬线体。',
    },
    defaultItems: [
      { title: '先想清楚', detail: '标题十字内，注解十字内。' },
      { title: '再写下来', detail: '标题十字内，注解十字内。' },
      { title: '最后删干净', detail: '标题十字内，注解十字内。' },
    ],
    options: { rowStyle: 'step', note: true },
  },
  {
    id: 'r-layers',
    group: 'rain',
    kind: 'rows', name: '层级列表', description: '一行一层，比步骤更紧凑，适合五到六行。',
    size: 'rain', themeFamily: 'rain', defaultTheme: 'rain-default',
    fields: [
      { key: 'stamp', label: '印章字（1–2 字）', placeholder: '层次' },
      { key: 'kicker', label: '小标签', placeholder: '层次' },
      { key: 'title', label: '标题', placeholder: '层级列表', multiline: true },
      { key: 'lead', label: '导语', placeholder: '一行一层。' },
      { key: 'note', label: '收尾句', placeholder: '收尾，左侧一条竖线' },
    ],
    items: { key: 'items', label: '层级', titleLabel: '层级名', detailLabel: '注解', min: 5, max: 6 },
    defaults: {
      stamp: '层次',
      kicker: '层次',
      title: '层级列表，\n一行一层',
      lead: '比步骤更紧凑，适合五到六行。',
      note: '收尾句放这里，左侧一条竖线。',
    },
    defaultItems: [
      { title: 'L1', detail: '这一层讲什么，补一句注解。' },
      { title: 'L2', detail: '这一层讲什么，补一句注解。' },
      { title: 'L3', detail: '这一层讲什么，补一句注解。' },
      { title: 'L4', detail: '这一层讲什么，补一句注解。' },
      { title: 'L5', detail: '这一层讲什么，补一句注解。' },
    ],
    options: { rowStyle: 'layer', note: true },
  },
  {
    id: 'r-compare',
    group: 'rain',
    kind: 'rain-compare', name: '对比表', description: '左旧右新，四行以内，右列是要强调的一侧。',
    size: 'rain', themeFamily: 'rain', defaultTheme: 'rain-default',
    fields: [
      { key: 'stamp', label: '印章字（1–2 字）', placeholder: '对比' },
      { key: 'kicker', label: '小标签', placeholder: '对比' },
      { key: 'title', label: '标题', placeholder: '对比表', multiline: true },
      { key: 'lead', label: '导语', placeholder: '左旧右新。' },
    ],
    items: { key: 'items', label: '对比行', titleLabel: '旧做法', detailLabel: '新做法', min: 3, max: 4 },
    defaults: {
      stamp: '对比',
      kicker: '对比',
      title: '对比表，\n左旧右新',
      lead: '四行以内，右列是要强调的一侧。',
    },
    defaultItems: [
      { title: '旧做法一句话', detail: '新做法一句话' },
      { title: '旧做法一句话', detail: '新做法一句话' },
      { title: '旧做法一句话', detail: '新做法一句话' },
      { title: '旧做法一句话', detail: '新做法一句话' },
    ],
    options: {},
  },
  {
    id: 'r-mono',
    group: 'rain',
    kind: 'rain-mono', name: '命令清单', description: '等宽面板放命令，大号数字做底，检查项一行一条。',
    size: 'rain', themeFamily: 'rain', defaultTheme: 'rain-default',
    fields: [
      { key: 'stamp', label: '印章字（1–2 字）', placeholder: '命令' },
      { key: 'kicker', label: '小标签', placeholder: '命令' },
      { key: 'title', label: '标题', placeholder: '命令清单', multiline: true },
      { key: 'lead', label: '导语', placeholder: '等宽面板放命令。' },
      { key: 'ghost', label: '大号数字', placeholder: '06' },
      { key: 'mono', label: '命令（等宽面板）', placeholder: 'python3 scripts/render.py cards.html', multiline: true },
    ],
    items: { key: 'items', label: '检查项', titleLabel: '编号', detailLabel: '检查内容', min: 2, max: 4 },
    defaults: {
      stamp: '命令',
      kicker: '命令',
      title: '命令清单，\n大号数字做底',
      lead: '等宽面板放命令，大号数字做底。',
      ghost: '06',
      mono: 'python3 scripts/render.py cards.html\npython3 scripts/render.py cards.html --check',
    },
    defaultItems: [
      { title: '01', detail: '检查项放一句检查内容' },
      { title: '02', detail: '检查项放一句检查内容' },
    ],
    options: {},
  },
]

export function getCardTemplate(id: string): CardTemplate | undefined {
  return CARD_TEMPLATES.find((t) => t.id === id)
}

export function cardTemplatesByGroup(group: CardGroupId): CardTemplate[] {
  return CARD_TEMPLATES.filter((t) => t.group === group)
}

/** 由模板默认值生成一份初始值。 */
export function defaultCardValues(t: CardTemplate): CardValues {
  return {
    fields: { ...t.defaults },
    items: (t.defaultItems ?? []).map((i) => ({ ...i })),
  }
}
