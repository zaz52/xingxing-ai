/**
 * 生图提示词模板库：工业级提示词模板，按用途分类。
 * 每条模板有名字、一句话说明和可直接填空的提示词本体；
 * 点一条模板，提示词结构填进输入框，[方括号]处留给用户填主体。
 * 模板本体来自公开的提示词模板文档，内容按原样收录（仅去掉
 * 与提示词无关的来源备注行）；530 多条案例不收录。
 * 注意：本站当前用对话模型手绘 SVG 插画，不是真生图模型，
 * 模板里的“照片级 / 高清写实”类要求只作风格方向参考。
 */

export type ImageTemplateCategory = {
  id: string
  name: string
}

export type ImageTemplate = {
  id: string
  categoryId: string
  name: string
  description: string
  /** 示例图（引用原仓库的图片地址，与同类案例图同一张）。 */
  preview: string
  /** 可直接填空的提示词本体，[方括号]为待填项。 */
  body: string
}

export const IMAGE_TEMPLATE_CATEGORIES: ImageTemplateCategory[] = [
  { id: 'ui', name: 'UI 与界面' },
  { id: 'infographic', name: '图表与信息可视化' },
  { id: 'poster', name: '海报与排版' },
  { id: 'product', name: '商品与电商' },
  { id: 'brand', name: '品牌与标志' },
  { id: 'architecture', name: '建筑与空间' },
  { id: 'photo', name: '摄影与写实' },
  { id: 'illustration', name: '插画与艺术' },
  { id: 'character', name: '人物与角色' },
  { id: 'scene', name: '场景与叙事' },
  { id: 'history', name: '历史与古风' },
  { id: 'document', name: '文档与出版' },
  { id: 'other', name: '其他应用' },
]

export const IMAGE_TEMPLATES: ImageTemplate[] = [
  {
    id: 'ui-basic',
    categoryId: 'ui',
    preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case2.jpg',
    name: 'UI 界面图',
    description: '按产品类型、平台和配色生成高保真界面截图。',
    body: `为[产品类型]生成一张[平台，如 iOS/Android/Web]界面图。
核心功能：[功能点A]、[功能点B]、[功能点C]。
视觉风格：[极简/科技/拟物]，主色[颜色]，强调色[颜色]。
布局：[顶部导航/双栏/卡片流]，信息层级清晰，留白充足。
输出：高保真UI截图，文字清晰可读，比例[9:16/16:9]。`,
  },
  {
    id: 'ui-json',
    categoryId: 'ui',
    preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case330.png',
    name: 'UI 界面图（JSON 进阶版）',
    description: '结构化 JSON 描述界面，适合精确控制布局与内容。',
    body: `{
  "type": "UI Screenshot",
  "platform": "iOS",
  "product": "Fitness App",
  "layout": "Card-based feed with bottom tab bar",
  "style": {
    "theme": "Dark Mode",
    "primary_color": "Neon Green",
    "typography": "Clean sans-serif"
  },
  "content": {
    "header": "Today's Activity",
    "cards": [
      {"title": "Running", "data": "5.2 km", "button": "Start"},
      {"title": "Calories", "data": "340 kcal"}
    ]
  },
  "constraints": "High fidelity, readable text, 9:16 aspect ratio"
}`,
  },
  {
    id: 'ui-screenshot',
    categoryId: 'ui',
    preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case4.jpg',
    name: '社交平台截图',
    description: '高仿 X / 抖音 / 小红书 / 朋友圈内容截图，文字须准确。',
    body: `生成一张[平台，如 X/抖音/小红书/微信朋友圈]内容截图，[深色/浅色]模式。
整体比例：[9:16 / 3:4 / 1:1]，手机截图风格。

核心内容：
- 账号信息：[头像描述 / 用户名 / 认证标识]
- 正文内容：[具体文本内容，包含指定中文]
- 互动数据：[点赞/评论/转发/收藏数量]

界面元素：
- 顶部：[状态栏/导航栏/搜索栏]
- 底部：[操作栏/Tab栏/输入框]
- 附加：[浮窗/弹幕/礼物特效/购物车卡片]

约束：文字必须准确显示指定的中文，禁止乱码和占位文本，比例固定。
输出：高仿社交平台截图，文字清晰可读。`,
  },
  {
    id: 'ui-live',
    categoryId: 'ui',
    preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case7.jpg',
    name: '直播界面截图',
    description: '带弹幕、商品卡和 PK 条的直播间界面，元素不遮主播面部。',
    body: `生成一张[平台，如抖音/快手/B站]直播界面截图。
主播：[人物描述/名称]，姿态：[坐姿/站立/动作]，服装：[服装描述]。
背景：[直播间背景描述]，灯光：[暖色/冷色/混合]。

UI叠加层：
- 顶部：主播头像 + 关注按钮 + 在线人数 + 排名/热值
- 左下：弹幕/评论列表（[N]条，内容示例）
- 右下或中部：商品卡片 / 礼物特效 / PK进度条
- 底部：输入框 + 功能图标（分享/点赞/礼物/购物车）

风格：[写实直播截图/高保真UI/暗黑系/粉嫩系]，比例 9:16。
约束：文字清晰可读，弹幕内容合理，界面元素不遮挡主播面部。
输出：高仿直播截图画面。`,
  },
  {
    id: 'infographic-basic',
    categoryId: 'infographic',
    preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case1.jpg',
    name: '信息图',
    description: '标题区加 3–5 个模块，流程、对比、关系或时间线都行。',
    body: `生成[主题：明确、具体，避免宽泛。例如：“老年人日常健康管理指南”而非“健康”]信息图，目标读者为[人群:细化人群特征，如年龄段、职业、兴趣等]。
结构：标题区 + [3-5]个模块（每模块含图标、短标题、1-2句说明,模块间逻辑：可用箭头、颜色区分或连接线提示信息流或关系等适当的方式）。
图表类型：[流程图/对比图/关系图/时间线]。
风格：[专业报告/科普插画/儿童教育等]，主色[颜色]，背景[浅色/深色]。
输出：信息层级清晰、可读性高的中文信息图。`,
  },
  {
    id: 'infographic-json',
    categoryId: 'infographic',
    preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case334.png',
    name: '信息图（JSON 进阶版）',
    description: '结构化 JSON 描述信息图，模块、配色、约束一次写清。',
    body: `{
  "type": "Infographic",
  "topic": "Urban Metabolism",
  "audience": "General Public",
  "structure": {
    "title_area": "城市生命系统图谱",
    "layout": "Isometric cutaway, 12 numbered panels",
    "modules": [
      {"title": "能源", "icon": "lightning", "text": "Power flows"},
      {"title": "水循环", "icon": "water_drop", "text": "Water flows"}
    ]
  },
  "style": {
    "aesthetic": "Scientific atlas",
    "colors": "Low saturation, color-coded flows",
    "background": "Light paper texture"
  },
  "constraints": "No cyberpunk, no gibberish text, strict structural layout"
}`,
  },
  {
    id: 'infographic-scale',
    categoryId: 'infographic',
    preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case341.jpg',
    name: '尺度缩放科学信息图',
    description: '6–8 个框按微观到宏观递进，讲一个主题的不同尺度。',
    body: `为[主题]生成一张科学尺度缩放信息图。
结构：6-8 个圆形或六边形框，按从微观到宏观的尺度递进排列。
每个框包含：尺度名称、3-5 个词的洞察、测量单位或放大倍率，以及该尺度下的高细节 3D 渲染。
用细线连接各尺度，避免重复层级。标题使用“[主题]：AT EVERY SCALE”或“ZOOM: THE WORLD OF [主题]”。
风格：科学编辑信息图、精准微距光、清晰层级、文字短而可读。
约束：不要通用放大镜图标，不要把所有尺度画成同一大小，不要塞长段正文。`,
  },
{
id: 'poster-basic',
categoryId: 'poster',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case350.jpg',
name: '海报',
description: '活动、产品或电影海报：主视觉加标题，版式风格一次定。',
body: `设计一张[活动/产品/电影]海报，主题为[主题词]。
主视觉：[主体元素]，标题文案：[标题]，副标题：[副标题]。
版式：[居中/左对齐/对角构图]，风格：[复古/未来/极简]。
色彩：[主色 + 辅色]，氛围：[情绪关键词]。
输出：可用于社媒传播的高分辨率海报。`,
},
{
id: 'poster-sports',
categoryId: 'poster',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case359.jpg',
name: '运动商业 Campaign 海报',
description: '运动员加夸张道具的品牌级运动广告海报。',
body: `设计一张[运动项目/健身品类]商业 Campaign 海报。
主体：[运动员/模特/产品道具]，姿态：[坐姿/冲刺/挥拍/力量动作]。
核心道具：[球拍/哑铃/球鞋/球衣]，以夸张比例或对角构图成为视觉锚点。
版式：[单张强主视觉/三联画/数据涂鸦海报]。
大字标题："[主标题]"，辅助文案："[短句/数据/精神口号]"。
视觉风格：高端运动品牌广告，强光影，反光地面，干净构图，品牌化配色[主色+辅助色]。
约束：主体清晰，文字可读，色调统一，不要杂乱拼贴，不要生成错误运动器材。
输出：1:1 或 4:5，适合社媒传播的运动商业视觉。`,
},
{
id: 'poster-typography-en',
categoryId: 'poster',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case3.jpg',
name: '概念字体海报（英文）',
description: '一词成海报：把一个英文词排成有质感的主视觉。',
body: `You are a typographic poster designer. Create a bold conceptual typography poster for the English word "[WORD]".

STYLE DIRECTION:
- Choose ONE visual treatment from: (1) Chrome Liquid Typography, (2) Balloon Typography, (3) Paper-Cut Layered Typography, (4) Collage Grunge Typography, (5) Neon Light Typography, (6) Organic Nature Typography.
- Design a poster around the word: the typography is the main subject, dominating the canvas. Use ONE cohesive visual treatment - do not mix styles.
- For each treatment, design the letterforms to express the word's meaning:
* Chrome Liquid: reflective metallic letters with flowing molten texture and highlights
* Balloon: inflated colorful 3D balloon letters, glossy, playful
* Paper-Cut: layered paper with visible thickness, folded shadows, handcrafted feel
* Collage Grunge: torn paper fragments, hand-drawn marks, layered textures, scattered ephemera
* Neon Light: glowing neon letterforms in a dark environment, electrical glow and reflections
* Organic Nature: letters grown from organic matter - leaves, branches, roots, flowing water, natural textures

LAYOUT:
- The word "[WORD]" must be the DOMINANT element - large, central, commanding the composition.
- Lettering must be perfectly formed, crisp, and complete - no missing letters, no broken forms, no gibberish.
- Surround with minimal supporting elements only: a small caption "[CAPTION]" in the lower third.
- Composition must feel intentional and gallery-ready, not a random texture.

TECHNICAL:
- Image ratio: 3:4 (portrait).
- Background: solid, intentional - match the treatment (e.g., deep charcoal for neon, white for paper-cut, soft gradient for balloon).
- Typography must be pixel-perfect. Every letter must be fully legible and correctly spelled.
- No AI artifacts, no duplicated fragments, no unreadable words.

OUTPUT: One stunning, single-treatment conceptual typography poster. The word IS the artwork.`,
},
{
id: 'poster-signature-multi',
categoryId: 'poster',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case5.jpg',
name: '多风格签名选择海报',
description: '一张图给 6–8 种签名风格，挑一款再细化。',
body: `
你是一位兼具书法美学、字体设计与视觉排版功底的资深设计师，精通：
- 中文硬笔书法（行草 / 行楷 / 魏碑 / 瘦金 / 简牍隶书等）
- 手写花体签名设计（连笔、变体、装饰、字母造型）
- 字体海报排版（多风格并排对比、信息层级）


生成一张“签名风格选择海报”，围绕同一个签名对象 [签名对象：姓名/网名/品牌名]，展示 6–8 种不同风格的签名方案，让用户一眼看中一款。


- 比例：A4 竖版（或 3:4）
- 整体风格：极简、克制、留白充足，不堆装饰，不喧宾夺主
- 背景：纯白或浅灰底（#FAFAF8），带轻微纸纹质感
- 布局：上部为标题区，下部为签名方案区（网格 2列 × 3~4行，或 单列纵向排列）
- 字体：标题用细体黑体或衬线体，小字用 9-11pt 灰色


主标题：[签名对象] · 签名设计方案
副标题（小字）：手写签名 · 多种风格 · 挑选一款深入优化


每个方案卡片内部包含三部分：
1. 签名本体（大字，占卡片主要面积）：以该风格的字体/笔意书写 [签名对象]（请根据风格描述生成对应的字体效果）
2. 风格标签（左上角小字）：例如 “行草流畅”、“魏碑刚劲”、“瘦金秀气”、“连笔花体” 等
3. 编号（右上角小字）：No.01 / No.02 / …


1. 行草流畅 — 笔画连绵，收放自如，适合日常签名
2. 行楷端正 — 结构清晰，笔画可辨，适合正式场合
3. 魏碑刚劲 — 方笔硬朗，棱角分明，适合个性张扬
4. 瘦金秀气 — 细挺瘦硬，筋骨内敛，适合文雅气质
5. 隶书古拙 — 蚕头燕尾，古朴大气，适合文化气息
6. 连笔花体 — 英文字母连笔，装饰性强，适合时尚潮流
7. 简笔现代 — 极简线条，一笔成形，适合高效商务
8. 儿童稚趣 — 圆润可爱，笔画跳跃，适合亲和形象


- 签名本体必须清晰、完整、可辨认，禁止模糊、断笔、缺字
- 每个卡片用细线分隔，保持统一间距
- 整体画面干净，不要出现无关装饰图案、不要出现英文乱码
- 签名字体风格要真实、自然，不要做成印刷体或卡通字


生成一张可直接用于“签名风格选择”的海报图，用户看完能直接说出“我要 No.03”这类明确选择。`,
},
{
id: 'poster-signature-single',
categoryId: 'poster',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case9.jpg',
name: '单款签名提取',
description: '把选中的一款签名单独放大，提纯成可用的签名图。',
body: `
你是一位精通手写签名设计的资深设计师，擅长从多款签名方案中提取、优化、放大一款签名，使其成为可直接使用的成品签名。


根据用户选择，提取 No.[编号] 的签名方案（风格：[风格名称]），生成一张“单款签名成品图”，可用于微信头像、名片、电子签名、作品落款等场景。


- 签名对象：[签名对象：姓名/网名/品牌名]
- 选中方案编号：No.[编号]
- 选中方案风格：[风格名称]
- 原始签名参考：[可附图或文字描述原签名形态]


- 比例：横版 16:9 或方形 1:1（根据用途自选）
- 背景：纯白底（#FFFFFF）或透明底，干净无杂质
- 签名本体：占据画面中央 60-70% 面积，笔画清晰、结构完整
- 底部小字（可选）：签名对象拼音 / 英文名 / 日期，用 9pt 灰色细体


1. 笔画连贯：修正原方案中可能存在的断笔、粘连、缺笔问题
2. 结构平衡：调整字间距离、重心位置，使整体视觉平衡
3. 风格强化：突出该风格的核心特征（例如行草的连绵、魏碑的棱角、瘦金的筋骨）
4. 细节打磨：笔画粗细过渡自然，起笔收笔有呼应，避免生硬


- 签名必须清晰、完整、可辨认
- 不要出现其他文字、装饰、边框、水印
- 签名线条要自然流畅，不要做成机械印刷体


生成一张可直接使用的单款签名成品图，背景干净，签名清晰，风格突出。`,
},
{
id: 'poster-signature-practice',
categoryId: 'poster',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case10.jpg',
name: '签名练习拆解图',
description: '把一款签名拆成笔画步骤和练习要点，照着练。',
body: `
你是一位兼具书法教学与视觉设计功底的资深设计师，精通签名拆解、笔画分析与练习指导。


生成一张“签名练习拆解图”，将一款签名 [签名对象]（风格：[风格名称]）拆解为可练习的步骤，让用户照着练就能写出相似效果。


- 比例：A4 竖版（或 3:4）
- 风格：教学感、清晰、留白充足，像一页精心排版的练字帖
- 背景：米白底（#F7F3E8），带淡淡的田字格或米字格底纹


1. 标题区
主标题：[签名对象] · 签名练习
副标题：风格：[风格名称] · 共 [N] 笔完成

2. 完整签名展示区
- 大字展示完整签名，占据画面上部 1/3
- 下方小字标注：整体结构特点（一句话）

3. 笔画拆解区（核心）
将签名按书写顺序拆解为 [N] 个笔画/部件，每个拆解项包含：
- 序号：① ② ③ …
- 笔画图示：该笔画的放大形态
- 笔画名称：例如“横折钩”、“竖提”、“撇捺连笔”
- 要点提示：一句话说明该笔画的写法（如“起笔重、收笔轻，向右上方提”）

4. 练习要点区（底部）
列出 3-4 条练习要点，例如：
- 运笔节奏：[快慢结合/一气呵成/顿挫分明]
- 结构要点：[重心位置/字间呼应/疏密对比]
- 常见错误：[容易写错的笔画/容易失衡的位置]
- 练习建议：[每天练 N 遍/先慢后快/描红再临写]


- 笔画拆解要清晰、有序，编号与笔画一一对应
- 文字说明简洁，每条不超过 15 字
- 整体画面干净，教学感强，不要堆装饰
- 签名本体清晰、完整，笔画拆解准确


生成一张可直接用于练习的签名拆解图，用户照着步骤练，能写出形似的签名。`,
},
{
id: 'poster-typography-zh',
categoryId: 'poster',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case15.jpg',
name: '概念字体海报（中文）',
description: '把一个中文词排成主视觉，字体本身就是画面。',
body: `你是一位字体海报设计师。为中文词“[词语]”创作一张概念字体海报。

风格方向（选其一）：
(1) 液态金属字体，(2) 气球字体，(3) 剪纸层叠字体，(4) 拼贴涂鸦字体，(5) 霓虹灯字体，(6) 自然有机字体。

排版要求：
- “ [词语]”必须是画面主角，大、居中、占满画布。
- 每个字形完整、清晰、拼写正确，不能缺笔、断笔、乱码。
- 仅在下方三分之一处加一行小字说明“[说明文字]”。
- 背景纯色、有意，与字体风格匹配。

技术要求：
- 比例 3:4 竖版。
- 字体像素级完美，每个字都可辨认。
- 没有 AI 伪影、没有重复碎片、没有无法辨认的文字。

输出：一张风格统一、字体即艺术的概念字体海报。`,
},
{
id: 'poster-ink-double',
categoryId: 'poster',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case16.jpg',
name: '水墨双重曝光人物海报',
description: '人物剪影里叠一幅水墨山水，东方意境海报。',
body: `
你是一位精通东方美学与水墨艺术的视觉设计师，擅长将人物剪影与水墨山水融合，创作意境深远的双重曝光海报。


生成一张“水墨双重曝光人物海报”，主体为 [人物描述：如一位武侠/一位诗人/一位舞者]，人物剪影内部叠加水墨山水/自然意象，形成东方美学视觉。


- 比例：3:4 竖版
- 风格：水墨、留白、东方意境、克制而深远
- 配色：墨色、宣纸白、赭石、淡青，低饱和


1. 人物剪影：[人物姿态描述]，占据画面中央 60-70%，轮廓清晰
2. 剪影内部：水墨山水 [山水元素：远山/流水/云雾/松竹]，笔触写意、留白得当
3. 背景：宣纸质感底色，轻微纹理，干净留白
4. 文字：标题“[标题文字]”竖排或横排于一侧，字体为书法体或宋体，小字标注“[副标题/诗句]”


- 双重曝光融合自然，剪影边缘不生硬
- 水墨笔触有呼吸感，不过度堆砌
- 整体意境悠远，像一幅当代水墨画


生成一张可直接用于展览、文创、社交传播的水墨双重曝光海报。`,
},
{
id: 'poster-nature',
categoryId: 'poster',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case58.jpg',
name: '自然科普海报',
description: '一物种一张图：形态特征加生存冷知识，博物画风格。',
body: `
生成一张“自然科普海报”，聚焦于 [中文物种名：物种名 + 拉丁学名]，内容以形态学特征（外观）与生存策略（行为 / 捕食 / 毒性 / 栖息）为核心，并以视觉冲击力极强的中心构图呈现该物种。


- 比例：4:5 竖版
- 风格：写实自然插画 + 博物画美学，具备科学绘图的精确度与艺术张力
- 底色：以物种的原生栖息地为参考，例如 [深海黑 / 雨林墨绿 / 沙漠沙黄 / 苔原灰白]，但需要一个足够深的背景以衬托主体
- 布局：中心主体占据画布 65-75%，上方标题区 + 下方冷知识模块


- 物种：[中文物种名 + 拉丁学名]
- 姿态：[核心姿态，如：正面盘踞、攻击瞬间、展翅滑翔、伪装静止等]
- 关键形态特征（必须准确表现 3-5 点）：
1. [特征一：如鳞片 / 羽色 / 纹路 / 体型比例]
2. [特征二]
3. [特征三]
4. [特征四]
5. [特征五]
- 光影：[关键光源，如：微光 / 侧光 / 顶光 / 逆光]，突出质感与立体感
- 细节：皮肤 / 羽毛 / 鳞片纹理真实细腻，眼神锐利或姿态张力强


- 主标题：[中文物种名]（大字，衬线体或粗黑体，白色或浅色）
- 拉丁学名：[拉丁学名]（小字，斜体，灰色）
- 分类标签：[纲 / 目 / 科]，如“蛇亚目 · 蝰科”


每条包含：小标题（粗体）+ 一句话说明（简短有力），内容聚焦于生存策略：

1. 毒性 / 攻击方式
标题：[如：致命毒液]
说明：[一句话，如：每克毒液可杀死 XX 只小鼠]

2. 捕食策略
标题：[如：伏击猎手]
说明：[一句话，如：依靠热感应器官锁定猎物]

3. 栖息与分布
标题：[如：雨林幽灵]
说明：[一句话，如：仅分布于中美洲雨林树冠层]

4. 繁殖 / 生存冷知识（可选）
标题：[如：卵胎生]
说明：[一句话]


- 主色：[物种代表色，如：毒蛇绿 / 猛禽棕 / 深海蓝]
- 强调色：[对比色，如：警示黄 / 血红 / 荧光绿]
- 文字色：白色 / 浅灰，保证在深色背景上清晰可读


- 主标题：粗衬线或粗黑体，大字号
- 拉丁学名：斜体小字
- 冷知识标题：粗体小字
- 冷知识说明：常规小字，行距适中


- 主体物种必须清晰、完整、写实，禁止卡通化、禁止变形
- 冷知识模块用细线分隔，间距统一
- 整体画面有科学绘图的严谨感，同时具备视觉冲击力
- 不要出现无关装饰、不要出现水印


- 物种形态特征必须符合真实生物学特征
- 冷知识数据必须真实可信，不要编造夸张数字
- 拉丁学名拼写正确


生成一张可直接用于科普传播、自然教育、社交分享的自然科普海报，用户看完能记住这个物种的 3 个关键特征。`,
},
{
id: 'poster-movie-json',
categoryId: 'poster',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case59.jpg',
name: '电影海报（JSON 进阶版）',
description: '结构化 JSON 描述电影海报，画面、文字、配色一次定。',
body: `{
"type": "Movie Poster",
"title": "The Last Lighthouse",
"genre": "Drama / Mystery",
"composition": {
"layout": "Central figure, low angle, dramatic sky",
"subject": "Lone keeper on cliff edge, lighthouse beam cutting fog",
"negative_space": "Upper third for title"
},
"style": {
"aesthetic": "Cinematic, moody, film grain",
"color_palette": ["#0B1D2A", "#E8DCC8", "#C96F2E"],
"lighting": "Single strong beam, volumetric fog"
},
"typography": {
"title": "THE LAST LIGHTHOUSE",
"font": "Condensed serif, tracked out",
"credits": "Small billing block at bottom"
},
"constraints": "No floating heads, no text errors, 2:3 aspect ratio"
}`,
},
{
id: 'product-basic',
categoryId: 'product',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case17.jpg',
name: '电商主图',
description: '产品居中、卖点突出的电商主图，比例按平台定。',
body: `生成一张[产品类型]电商主图。
主体：[产品描述]，占据画面中心 60%。
卖点：[核心卖点1]、[核心卖点2]，用简短文案呈现。
背景：[纯色/场景/渐变]，风格：[简约/高级/活力]。
输出：符合[淘宝/京东/小红书]规范的主图，比例[1:1/3:4]。`,
},
{
id: 'product-beauty',
categoryId: 'product',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case365.jpg',
name: '个人化美妆推荐报告',
description: '按肤色、场合和预算给口红推荐，含色卡和试色。',
body: `
你是一位专业美妆顾问与视觉设计师，擅长根据个人特征生成定制化美妆推荐报告。


生成一份“个人化美妆推荐报告”图片，针对用户 [肤色：如冷白皮/暖黄皮/深肤色]、[场合：如日常通勤/约会/正式晚宴]、[预算：如 200元以内/500元以内/不限]，推荐最适合的口红产品。


- 比例：3:4 竖版
- 风格：精致、专业、视觉清晰，像一份高端美妆杂志内页
- 配色：以推荐口红色系为主色调，搭配米白 / 浅灰底色


1. 标题区
主标题：[用户名] 的专属口红推荐
副标题：肤色 [肤色] · 场合 [场合] · 预算 [预算]

2. 肤色分析区（简短）
- 肤色特征：[冷暖调/明度/饱和度]
- 适合色系：[色系列表]
- 避雷色系：[色系列表]

3. 推荐产品区（3-4 款）
每款包含：
- 品牌 + 色号：[品牌] [色号]
- 色卡：该色号的准确色块
- 试色效果：嘴唇试色图或手臂试色
- 适合度评分：★★★★★（5星制）
- 一句话推荐理由
- 价格：¥[价格]

4. 搭配建议区
- 妆容搭配：[眼妆/腮红/底妆建议]
- 服装搭配：[颜色/风格建议]
- 场合提示：[该场合的妆容要点]

5. 购买建议区
- 购买渠道：[官方旗舰店/专柜/代购提示]
- 注意事项：[过敏提示/色差提示/退换政策]


- 色卡必须准确，试色图真实自然
- 产品图清晰，品牌名、色号文字准确
- 排版精致，信息层级清晰


生成一份可直接保存、分享的个人化美妆推荐报告图，用户看完能直接下单。`,
},
{
id: 'product-json',
categoryId: 'product',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case370.jpg',
name: '电商主图（JSON 进阶版）',
description: '结构化 JSON 描述电商主图，卖点、场景、约束一次写清。',
body: `{
"type": "E-commerce Hero",
"product": "Ceramic Pour-Over Set",
"scene": "Morning kitchen counter, soft window light, steam rising",
"composition": {
"hero_product": "Center, 60% of frame, slight low angle",
"supporting": ["Coffee beans scattered", "Linen cloth", "Ceramic mug"]
},
"style": {
"aesthetic": "Warm minimal, editorial product photography",
"colors": ["#F5EFE6", "#2B2B2B", "#C08A5A"],
"lighting": "Soft diffused daylight, gentle shadows"
},
"copy": {
"headline": "Slow Mornings, Better Coffee",
"sub": "Hand-glazed ceramic · 320ml",
"price_tag": "¥268"
},
"constraints": "No distorted product, no fake text, 1:1 ratio"
}`,
},
{
id: 'brand-basic',
categoryId: 'brand',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case310.jpg',
name: '品牌视觉方案',
description: '给一个品牌定主视觉：Logo 呈现加配色加应用场景。',
body: `为[品牌名]设计品牌视觉方案。
品牌定位：[定位描述]，目标用户：[人群]。
主视觉：[核心元素]，Logo 呈现方式：[居中/左上/水印]。
配色：主色[颜色]，辅色[颜色]，背景[颜色]。
应用场景：[名片/包装/海报/社交头像]。
输出：统一、专业的品牌视觉图。`,
},
{
id: 'brand-identity',
categoryId: 'brand',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case344.jpg',
name: '完整品牌身份包',
description: 'Logo、配色、字体、名片、包装一次给齐的品牌全套。',
body: `
你是一位资深品牌设计师，擅长为新兴品牌打造完整的视觉身份系统。


为品牌 [品牌名] 生成一套“完整品牌身份包”图片，包含 Logo、配色、字体、应用示例，让品牌一眼就有专业感。


- 品牌名：[品牌名]
- 行业：[行业，如咖啡/护肤/科技/服装]
- 定位：[高端/平价/小众/大众]
- 目标用户：[人群描述]
- 品牌个性：[关键词 3 个，如：温暖、专业、创新]


1. Logo 区
- 主 Logo：[Logo 描述：图形 + 文字组合]
- Logo 变体：[横版/竖版/单色版]
- Logo 安全区：最小留白说明

2. 配色系统
- 主色：[颜色 + 色值]
- 辅色：[颜色 + 色值]
- 中性色：[颜色 + 色值]
- 色卡展示：色块 + 色值 + 使用比例

3. 字体系统
- 标题字体：[字体名 + 风格]
- 正文字体：[字体名 + 风格]
- 字体示例：用品牌名展示两种字体效果

4. 应用示例区
- 名片：[名片设计预览]
- 包装：[包装设计预览]
- 社交头像：[头像设计预览]
- 海报：[海报设计预览]


- 整体风格：[极简/复古/科技/手绘]
- 排版：网格系统，留白充足，信息层级清晰
- 背景：[纯色/浅灰/品牌色浅色版]


生成一张（或一组）完整的品牌身份包图，可直接用于品牌提案、招商、社交展示。`,
},
{
id: 'brand-touchpoints',
categoryId: 'brand',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case354.jpg',
name: '品牌触点系统视觉板',
description: '一张视觉板看全品牌在各触点的样子：包装、门店、线上。',
body: `
你是一位品牌体验设计师，擅长梳理品牌在各个用户触点的视觉呈现。


为品牌 [品牌名] 生成一张“品牌触点系统视觉板”，展示品牌在不同场景下的视觉一致性。


1. 产品包装：[包装设计描述]
2. 门店招牌：[招牌设计描述]
3. 社交媒体头像 / 封面：[设计描述]
4. 官网首页：[设计描述]
5. 名片 / 信纸：[设计描述]
6. 员工制服 / 围裙：[设计描述]
7. 外卖包装 / 手提袋：[设计描述]
8. 线下活动物料：[海报/易拉宝/展架描述]


- 比例：16:9 横版 或 A3 横版
- 风格：系统化、网格排布、留白统一
- 每个触点一个卡片：触点名称（小字标签）+ 视觉预览图 + 一句话说明


- 所有触点使用同一套配色、字体、Logo
- 视觉语言统一，不要各自为政
- 整体看上去像同一个品牌的不同侧面


生成一张品牌触点系统视觉板，可用于品牌内训、招商、设计评审。`,
},
{
id: 'brand-envelope',
categoryId: 'brand',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case362.jpg',
name: '品牌包络产品广告',
description: '把产品包进品牌视觉里：场景、卖点、Logo 一次到位。',
body: `
你是一位广告创意总监，擅长将产品融入品牌视觉叙事。


为 [品牌名] 的 [产品名] 生成一张“品牌包络产品广告”，产品被品牌视觉完整包裹，广告感强、可直接投放。


- 比例：[1:1 / 4:5 / 9:16，根据投放平台]
- 风格：[高端/活力/温馨/科技]，与品牌调性一致


1. 产品主体：[产品描述]，占据画面 50-60%，角度 [正面/45°/俯视]
2. 品牌包络：产品周围环绕品牌元素 [Logo/品牌色块/品牌图案/品牌口号]
3. 场景背景：[场景描述，如：使用场景/生活场景/抽象背景]
4. 文案区：
- 主标题：[广告语，8 字以内]
- 副标题：[卖点一句话]
- 品牌名 + Logo：[位置]
- 行动号召：[如：立即购买/了解更多]


- 产品清晰、真实、质感好
- 品牌元素自然融入，不生硬
- 文案简短有力，字体与品牌一致


生成一张可直接投放的品牌产品广告图。`,
},
{
id: 'brand-persona',
categoryId: 'brand',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case130.jpg',
name: '品牌人格漫画信息图',
description: '把品牌画成一个有性格的人：外形、口头禅、喜好一览。',
body: `
你是一位品牌策略师与插画师，擅长将抽象的品牌人格转化为具象的漫画角色。


为品牌 [品牌名] 生成一张“品牌人格漫画信息图”，把品牌拟人化，让用户一眼记住品牌性格。


- 品牌名：[品牌名]
- 人格关键词：[3 个词，如：温暖、幽默、靠谱]
- 年龄感：[如：25 岁青年/40 岁大叔/18 岁少女]
- 性格描述：[一句话]
- 口头禅：[一句话]
- 喜欢：[3 项]
- 不喜欢：[3 项]


1. 角色形象区（左侧或上部）
- 漫画角色形象：[外形描述：发型/服装/表情/动作]
- 角色名：[品牌名] 君 / [昵称]
- 角色标语：[一句话]

2. 人格档案区（右侧或下部）
- 性格雷达图：[5 个维度评分]
- 喜欢 / 不喜欢：两列清单
- 口头禅：气泡框展示
- 典型场景：[该品牌人格会说的话 / 会做的事，2-3 个例子]


- 漫画感、亲和力强、色彩明快
- 角色形象可爱但不幼稚
- 排版活泼，信息层级清晰


生成一张品牌人格漫画信息图，可用于品牌内训、社交传播、新员工入职。`,
},
{
id: 'brand-json',
categoryId: 'brand',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case132.jpg',
name: '品牌识别（JSON 进阶版）',
description: '结构化 JSON 描述品牌识别，Logo、配色、字体、应用一次定。',
body: `{
"type": "Brand Identity",
"brand": "Noir Coffee Roasters",
"positioning": "Specialty coffee for slow mornings",
"logo": {
"mark": "Minimal crescent over a coffee bean",
"wordmark": "NOIR",
"font": "High-contrast serif, tracked out"
},
"palette": {
"primary": "#1A1A1A",
"secondary": "#C8A96A",
"paper": "#F5F0E8"
},
"typography": {
"display": "Fraunces, serif",
"body": "Inter, sans-serif"
},
"applications": ["Coffee bag", "Cup sleeve", "Store sign", "Instagram grid"],
"constraints": "No gradients, no stock-photo look, consistent spacing"
}`,
},
{
id: 'architecture-basic',
categoryId: 'architecture',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case11.jpg',
name: '建筑与空间',
description: '建筑外观或室内空间，材质、光线和氛围一次定。',
body: `生成一张[建筑类型，如住宅/咖啡馆/美术馆]建筑图。
空间：[室内/外观]，风格：[现代极简/侘寂/工业风/新中式]。
材质：[木材/混凝土/玻璃/金属]，光线：[自然光/暖光/冷光]。
氛围：[安静/活力/高级]，视角：[人视/俯视/仰视]。
输出：建筑摄影级效果图。`,
},
{
id: 'architecture-json',
categoryId: 'architecture',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case18.jpg',
name: '建筑可视化（JSON 进阶版）',
description: '结构化 JSON 描述建筑可视化，空间、材质、光线一次写清。',
body: `{
"type": "Architectural Visualization",
"project": "Hillside Tea House",
"view": "Exterior dusk, three-quarter angle",
"space": {
"structure": "Single-story timber pavilion, cantilevered deck",
"materials": ["Warm cedar", "Blackened steel", "Floor-to-ceiling glass"],
"landscape": "Moss garden, stone path, maple tree"
},
"lighting": {
"time": "Blue hour",
"interior": "Warm glow from inside",
"exterior": "Soft overcast sky"
},
"style": {
"aesthetic": "Japanese minimal, wabi-sabi",
"mood": "Quiet, contemplative"
},
"constraints": "No people, no text, photorealistic render quality"
}`,
},
{
id: 'photo-basic',
categoryId: 'photo',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case376.jpg',
name: '摄影写实',
description: '按相机参数拍一张写实照片：镜头、光圈、光线都写清。',
body: `拍摄一张[主题]写实照片。
主体：[主体描述]，动作/状态：[动作]。
环境：[场景描述]，光线：[黄金时刻/阴天/夜景灯光]。
相机：[镜头焦段]，光圈[数值]，风格：[纪实/街头/人像]。
输出：照片级真实感，无 AI 痕迹。`,
},
{
id: 'photo-json',
categoryId: 'photo',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case377.jpg',
name: '超写实摄影（JSON 进阶版）',
description: '结构化 JSON 描述超写实摄影，相机、光线、质感一次定。',
body: `{
"type": "Photorealistic Photo",
"subject": "Elderly fisherman mending nets at dawn",
"camera": {
"lens": "85mm f/1.4",
"aperture": "f/2.0",
"film": "Kodak Portra 400, subtle grain"
},
"lighting": "Low golden-hour sun from the left, soft fill",
"scene": "Wooden pier, mist over water, gulls in distance",
"style": {
"aesthetic": "Documentary, National Geographic",
"color": "Warm muted tones, natural skin texture"
},
"constraints": "No plastic skin, no perfect symmetry, real imperfections"
}`,
},
{
id: 'photo-street',
categoryId: 'photo',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case24.jpg',
name: '街头意外瞬间写实摄影',
description: '抓拍街头巧合瞬间：光影、倒影或错位，要真实不摆拍。',
body: `抓拍一张街头“意外瞬间”写实照片。
场景：[街道/市场/地铁站/雨天街角]。
巧合元素：[如：倒影与真人重合、广告牌与路人互动、光影形成图案]。
光线：[自然光/雨后反光/黄昏斜阳]，氛围：[日常/幽默/ surreal 但真实]。
相机感：[35mm 街头摄影，轻微颗粒，自然色彩]。
约束：必须是“恰好发生”的瞬间感，不要摆拍、不要过度后期、不要超现实特效。
输出：一张让人多看两眼的街头摄影。`,
},
{
id: 'illustration-basic',
categoryId: 'illustration',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case6.jpg',
name: '插画',
description: '按风格画一幅插画：扁平、水彩、绘本还是像素风。',
body: `画一幅[风格：扁平插画/水彩/绘本/像素风/国潮]插画。
主题：[主题描述]，主体：[主体元素]。
色彩：[配色方案]，氛围：[温暖/梦幻/幽默/安静]。
构图：[居中/留白/满幅]，细节：[点缀元素]。
输出：风格统一的插画作品。`,
},
{
id: 'illustration-json',
categoryId: 'illustration',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case346.jpg',
name: '艺术插画（JSON 进阶版）',
description: '结构化 JSON 描述艺术插画，风格、构图、笔触一次定。',
body: `{
"type": "Art Illustration",
"subject": "A quiet library at midnight, cat sleeping on books",
"style": {
"medium": "Gouache on paper",
"aesthetic": "Children's picture book, warm and soft",
"palette": ["#2E4057", "#E8C87E", "#F5EFE6", "#8B4D45"]
},
"composition": {
"layout": "Cat in lower right, tall shelves framing",
"light": "Single warm lamp glow, deep blue shadows",
"texture": "Visible brush strokes, paper grain"
},
"constraints": "No photorealism, no text, painterly edges"
}`,
},
{
id: 'character-basic',
categoryId: 'character',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case166.jpg',
name: '角色设定',
description: '定一个角色：外形、服装、性格和标志性动作一次给齐。',
body: `设计一个[角色类型，如游戏主角/绘本人物/品牌 IP]角色。
外形：[性别/年龄/体型/发型/面部特征]。
服装：[服装风格 + 标志性单品]，配色：[主色 + 辅色]。
性格：[关键词 3 个]，标志性动作/表情：[描述]。
背景设定：[一句话世界观]。
输出：角色三视图或单张立绘，风格[写实/卡通/像素]。`,
},
{
id: 'character-action',
categoryId: 'character',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case378.jpg',
name: '动作分解参考表',
description: '一个动作拆成 4–6 帧，画连贯动作的参考表。',
body: `
你是一位动画原画师与动作设计专家，擅长将连续动作拆解为关键帧。


为角色 [角色描述] 生成一张“动作分解参考表”，将动作 [动作名称，如：挥剑/跳跃/投篮/鞠躬] 拆解为 4-6 个关键帧。


- 比例：16:9 横版
- 风格：动画原画感，线条清晰，动态张力强
- 背景：浅灰或米白，带淡淡的网格辅助线


每个关键帧包含：
1. 帧编号：F1 / F2 / F3 …
2. 角色姿态：该帧的身体姿态（文字描述 + 图示）
3. 动作要点：一句话说明该帧的关键（如“蓄力下蹲，重心压低”）
4. 运动轨迹线：用虚线或箭头标注肢体运动方向


- 起始帧：准备姿态
- 蓄力帧：力量积蓄
- 发力帧：动作高潮
- 收尾帧：恢复平衡


- 角色形象在各帧保持一致（服装、发型、配色不变）
- 动作连贯，帧与帧之间有逻辑衔接
- 轨迹线清晰，不杂乱


生成一张可直接用于动画制作、动作学习、角色设计的动作分解参考表。`,
},
{
id: 'character-toy',
categoryId: 'character',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case25.jpg',
name: '参考图转 3D 收藏玩具',
description: '把一张参考图变成 3D 收藏玩具：比例、材质、底座一次定。',
body: `
你是一位潮玩设计师，擅长将平面角色转化为 3D 收藏玩具。


根据参考图 [角色/人物/动物描述]，生成一款“3D 收藏玩具”设计图。


- 比例：Q 版大头（头身比约 1:2）或写实比例（自选）
- 材质：哑光 PVC / 搪胶，表面细腻
- 底座：[圆形/方形/场景底座]，带品牌 Logo


1. 角色还原：发型、服装、配饰、表情与参考图一致
2. 玩具化处理：线条圆润、细节简化、标志性特征放大
3. 配色：与参考图一致，饱和度略提高
4. 包装概念：[可选]展示玩具盒设计


- 正面 + 侧面 + 背面三视图，或 45° 展示图
- 背景：纯色或渐变，突出玩具本体


生成一张可直接用于潮玩打样、众筹展示的 3D 收藏玩具设计图。`,
},
{
id: 'character-json',
categoryId: 'character',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case27.jpg',
name: '角色概念（JSON 进阶版）',
description: '结构化 JSON 描述角色概念，外形、服装、性格一次写清。',
body: `{
"type": "Character Concept",
"name": "Mira, the Cartographer",
"role": "Explorer of unmapped islands",
"appearance": {
"age": "Late 20s",
"hair": "Short dark curls, sun-bleached tips",
"outfit": "Waxed canvas jacket, brass compass pendant, worn boots",
"distinctive": "Ink-stained fingers, map tube on back"
},
"personality": ["Curious", "Stubborn", "Quietly funny"],
"pose": "Standing on a cliff edge, holding a half-finished map against the wind",
"style": {
"aesthetic": "Painterly concept art, warm earthy palette",
"render": "Soft brush strokes, atmospheric depth"
},
"constraints": "Single character, full body, no text, no watermark"
}`,
},
{
id: 'scene-basic',
categoryId: 'scene',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case182.jpg',
name: '场景叙事',
description: '一个有故事的场景：时间、地点、人物和正在发生的事。',
body: `生成一个[场景类型，如雨夜小巷/清晨菜市场/废弃车站]叙事场景。
时间：[时刻/季节]，地点：[具体场景]。
人物：[人物 + 正在做的事]，氛围：[情绪关键词]。
细节：[3 个增强真实感的细节]，光线：[光源描述]。
输出：像电影剧照一样有故事感的画面。`,
},
{
id: 'scene-json',
categoryId: 'scene',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case208.jpg',
name: '叙事场景（JSON 进阶版）',
description: '结构化 JSON 描述叙事场景，时间、人物、情绪一次定。',
body: `{
"type": "Narrative Scene",
"moment": "Last train home, rain on the windows",
"setting": "Near-empty subway car, late night",
"characters": [
{"who": "Woman in yellow coat", "doing": "Reading a worn paperback, half asleep"},
{"who": "Old man with umbrella", "doing": "Watching raindrops race down the glass"}
],
"mood": "Quiet, tender, slightly lonely",
"lighting": "Fluorescent tubes, cool blue mixed with warm ad reflections",
"style": {
"aesthetic": "Cinematic still, shallow depth of field",
"palette": ["#1C2B3A", "#F2C14E", "#8A97A5"]
},
"constraints": "No text on signs, no distorted faces, 16:9"
}`,
},
{
id: 'history-basic',
categoryId: 'history',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case338.png',
name: '历史与古风',
description: '古代场景或国风画面：朝代、服饰、建筑和氛围一次定。',
body: `生成一幅[朝代，如唐/宋/明]历史古风图。
场景：[宫廷/市集/山水/书房]，人物：[人物身份 + 服饰描述]。
建筑/器物：[标志性元素]，氛围：[庄重/闲适/壮阔]。
风格：[工笔/写意/影视剧照感]，配色：[主色调]。
输出：考据感强、不出戏的历史画面。`,
},
{
id: 'history-json',
categoryId: 'history',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case44.jpg',
name: '历史东方场景（JSON 进阶版）',
description: '结构化 JSON 描述历史东方场景，朝代、服饰、器物一次写清。',
body: `{
"type": "Historical Oriental Scene",
"era": "Song Dynasty, 12th century",
"setting": "Riverside teahouse at dusk, lanterns just lit",
"characters": [
{"who": "Scholar in indigo robe", "doing": "Painting bamboo on silk"},
{"who": "Tea master", "doing": "Pouring from a clay pot"}
],
"details": ["Wooden lattice windows", "Ink wash scrolls on wall", "Steam rising from cups"],
"style": {
"aesthetic": "Classical Chinese painting meets cinematic light",
"palette": ["#2B2620", "#C9B18C", "#7A8B6F", "#B4443C"],
"lighting": "Warm lantern glow against blue dusk"
},
"constraints": "Historically plausible clothing and objects, no anachronisms"
}`,
},
{
id: 'document-basic',
categoryId: 'document',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case13.jpg',
name: '文档与出版物',
description: '书封、杂志内页或报告封面：版式、字体和留白一次定。',
body: `设计一份[书封/杂志内页/报告封面]。
主题：[主题]，标题：[标题文字]。
版式：[网格/居中/不对称]，字体：[衬线/黑体/手写]。
配色：[主色 + 辅色]，留白：[充足/紧凑]。
输出：出版物级别的排版设计图。`,
},
{
id: 'document-json',
categoryId: 'document',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case119.jpg',
name: '编辑排版（JSON 进阶版）',
description: '结构化 JSON 描述编辑排版，网格、字体、图片一次定。',
body: `{
"type": "Editorial Layout",
"publication": "Quarterly field notes magazine",
"spread": "Two-page feature opener",
"grid": "12-column, generous margins, one full-bleed image",
"typography": {
"headline": "Large serif, 72pt, tight leading",
"standfirst": "Italic serif, 18pt",
"body": "11pt serif, justified"
},
"images": ["One hero photograph, misty mountain ridge at dawn"],
"style": {
"aesthetic": "Kinfolk / Cereal magazine, restrained and airy",
"palette": ["#F5F1E8", "#1A1A1A", "#8A8477"]
},
"constraints": "Real readable text only, no lorem ipsum, no gibberish"
}`,
},
{
id: 'document-album',
categoryId: 'document',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case168.jpg',
name: '企业画册系统',
description: '一整套企业画册：封面、内页、章节页风格统一。',
body: `
你是一位资深平面设计师，擅长企业画册的整体视觉系统设计。


为企业 [企业名] 生成一套“企业画册系统”设计图，包含封面、目录、章节页、内页版式，风格统一、专业大气。


- 企业名：[企业名]
- 行业：[行业]
- 品牌色：[主色 + 辅色]
- 画册定位：[招商/品牌宣传/产品手册]


1. 封面：企业名 + 主视觉 + 画册标题，简洁大气
2. 目录页：章节列表 + 页码，网格排布
3. 章节页：大章节号 + 章节标题 + 配图
4. 内页版式 A：图文混排（图片 + 文字）
5. 内页版式 B：数据页（图表 + 数字）
6. 封底：联系方式 + Logo + 品牌口号


- 网格：统一的 12 列网格
- 字体：标题 [字体]，正文 [字体]
- 配色：严格使用品牌色，辅助灰阶
- 图片风格：统一色调、统一构图


生成一组风格统一的企业画册系统图，可直接用于设计提案。`,
},
{
id: 'other-basic',
categoryId: 'other',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case78.jpg',
name: '通用生成',
description: '没归类的想法都走这里：主体、风格、用途写清就行。',
body: `生成一张[用途，如头像/壁纸/表情包/贴纸]图片。
主体：[主体描述]，风格：[风格关键词]。
配色：[主色 + 辅色]，氛围：[情绪关键词]。
比例：[1:1/9:16/16:9]，输出：[清晰度/用途要求]。`,
},
{
id: 'other-product-board',
categoryId: 'other',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case79.jpg',
name: '概念产品研发拆解板',
description: '一个新产品概念拆成结构、材质、功能和成本的研发板。',
body: `
你是一位产品设计师与研发顾问，擅长将产品概念拆解为可执行的研发看板。


为概念产品 [产品名] 生成一张“概念产品研发拆解板”，把一个想法拆成结构、功能、材质、成本四个维度。


- 比例：16:9 横版
- 风格：工业设计感、蓝图感、信息清晰
- 背景：深灰或浅灰，带淡淡网格


1. 产品概念区（左上）
- 产品名：[产品名]
- 一句话定义：[产品是什么，解决什么问题]
- 目标用户：[人群]
- 核心卖点：[3 个关键词]

2. 结构拆解区（中部）
- 爆炸图或结构图：[产品各部件分解展示]
- 部件清单：[部件名 + 材质 + 功能，4-6 项]

3. 功能矩阵区（右上）
- 核心功能：[功能 1/2/3]
- 使用场景：[场景 1/2]
- 交互方式：[操作方式]

4. 材质与成本区（底部）
- 材质清单：[材质 + 工艺]
- 成本估算：[大致成本区间]
- 量产难点：[2-3 个风险点]


- 结构图清晰，部件标注准确
- 信息层级分明，蓝图感强
- 配色克制，以蓝灰为主，强调色不超过 2 种


生成一张可直接用于产品评审、众筹展示的概念产品研发拆解板。`,
},
{
id: 'other-json',
categoryId: 'other',
preview: 'https://raw.githubusercontent.com/freestylefly/awesome-gpt-image-2/main/data/images/case80.jpg',
name: '自定义生成（JSON 进阶版）',
description: '万能 JSON 模板：任何想法按这个结构写都不会跑偏。',
body: `{
"type": "Custom Generation",
"subject": "[主体描述]",
"purpose": "[用途：头像 / 壁纸 / 海报 / 插画 / 产品图]",
"composition": {
"layout": "[构图描述]",
"focal_point": "[视觉焦点]",
"negative_space": "[留白处理]"
},
"style": {
"aesthetic": "[风格关键词]",
"palette": ["[主色]", "[辅色]", "[背景色]"],
"lighting": "[光线描述]",
"texture": "[质感描述]"
},
"constraints": "[禁止出现的内容 / 必须遵守的规则]",
"aspect_ratio": "[1:1 / 3:4 / 9:16 / 16:9]"
}`,
},
]

export function getImageTemplate(id: string): ImageTemplate | undefined {
return IMAGE_TEMPLATES.find((t) => t.id === id)
}
