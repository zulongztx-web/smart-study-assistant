/**
 * 智能文档层级识别与语义切分分类器
 * 核心职责：
 * 1. 严格区分「章（Level 1）→ 节（Level 2）→ 小节/条目（Level 3）→ 正文/课后习题」，彻底根治把“第X节”误判为“章”、把“一、/(一)/1.1.1/3.5倍/1-3月/课后习题2.1”误判为独立小节的碎片化失真问题。
 * 2. 自适应识别不同文档体裁（标准教材、无章号数字编号讲义、中文“一、二、”提纲、无标题长文、PPTX 演示文稿），按体裁自动选用最佳切分粒度。
 * 3. 提供跨“第一章 / 第1章 / OCR尾噪”的规范化标题指纹（canonicalHeadingIdentity），彻底拦截奇偶页重复页眉导致的章节反复横跳与词条重复。
 */

import { cleanHeadingTitle, ensureCleanReadableText } from './encodingGuard';
import { isValidSlideTopicTitle } from '../services/pdfPageQuality';

export const BOOKMARK_CHAP_MARKER_RE = /^===\s*书签章[：:]\s*(.+?)\s*===$/;
export const BOOKMARK_SEC_MARKER_RE = /^===\s*书签节[：:]\s*(.+?)\s*===$/;
export const DOC_BOUNDARY_MARKER_RE = /^===\s*文档[：:]\s*(.+?)\s*===$/;
export const PAGE_BOUNDARY_MARKER_RE = /^---\s*第\s*(\d+)\s*页\s*---$/;

/** 书前辅文（封面/版权/前言/序/目录/符号表等）独立标题 */
export const FRONT_MATTER_HEADING_RE =
  /^(?:封\s*面|书\s*名\s*页|扉\s*页|版\s*权\s*页?|版\s*权\s*信\s*息|图\s*书\s*在\s*版\s*编\s*目.*|内\s*容\s*提\s*要|内\s*容\s*简\s*介|本\s*书\s*简\s*介|作\s*者\s*简\s*介|前\s*言|序|序\s*言|自\s*序|再\s*版\s*前\s*言|第\s*.\s*版\s*前\s*言|编\s*写\s*说\s*明|出\s*版\s*说\s*明|主\s*要\s*符\s*号\s*表|符\s*号\s*说\s*明|[目日]\s*[录汞錄]|总\s*目\s*录|contents|table\s+of\s+contents|preface|foreword)$/i;

/** 书后辅文（参考文献/索引/后记/致谢） */
export const BACK_MATTER_HEADING_RE =
  /^(?:主\s*要\s*)?(?:参\s*考\s*文\s*献|参\s*考\s*书\s*目|references|bibliography|索\s*引|名\s*词\s*索\s*引|index|后\s*记|致\s*谢|acknowledg(?:e)?ments?)$/i;

/** 前言、目录、参考文献、附录等非正文前后辅文标题（允许字间空格） */
export const FRONT_BACK_MATTER_TITLE_RE =
  /^(?:封\s*面|书\s*名\s*页|扉\s*页|版\s*权\s*页?|内\s*容\s*提\s*要|内\s*容\s*简\s*介|前\s*言|序\s*言?|再\s*版\s*前\s*言|第\s*.\s*版\s*前\s*言|编\s*写\s*说\s*明|目\s*录|总\s*目\s*录|contents|table\s+of\s+contents|主\s*要\s*符\s*号\s*表|参\s*考\s*文\s*献|索\s*引|附\s*录(?:\s*[A-Z0-9一二三四五六七八九十])?|后\s*记|致\s*谢)$/i;

/** 章末习题/思考题/选择题/填空题/计算题区标题（进入该区域后不单独拆成知识点小节，防止裸习题污染正文） */
export const END_OF_CHAPTER_EXERCISE_RE =
  /^(?:(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章节]\s*|[一二三四五六七八九十]+[、.．]\s*|[(（][一二三四五六七八九十0-9]+[)）]\s*|\d{1,2}(?:[.-]\d{1,2})?\s*))?(?:习\s*题|思\s*考\s*题|复\s*习\s*思\s*考\s*题|思\s*考\s*与\s*练\s*习|习\s*题\s*与\s*思\s*考\s*题?|课\s*后\s*习\s*题|练\s*习\s*题|复\s*习\s*题|自\s*测\s*题|(?:单\s*项\s*|多\s*项\s*)?选\s*择\s*题|填\s*空\s*题|判\s*断\s*题|是\s*非\s*题|名\s*词\s*解\s*释\s*题|简\s*答\s*题|问\s*答\s*题|论\s*述\s*题|计\s*算\s*题|分\s*析\s*计\s*算\s*题|综\s*合\s*练\s*习\s*题?)(?:\s*[一二三四五六七八九十0-9.-]+)?$/i;

/** 教材内嵌例题/定理/证明/解答起始行（必须保留在所属小节内部，绝不拆成碎节） */
export const INLINE_THEOREM_EXAMPLE_RE =
  /^(?:【?(?:例\s*题?|定\s*理|引\s*理|推\s*论|定\s*义|命\s*题|证\s*明|解\s*答?|推\s*导|注\s*意?|思\s*考)\s*[\d.-]*】?[：:.\s])/;

/**
 * 紧跟在“3.5 / 1-3 / 2.1”之后的量词、单位、时间、图表引用或习题题干引导词黑名单
 * 彻底杜绝将“3.5 倍均值”、“1-3 月份”、“2-5 小时”、“1-2 式”、“2.1 某流域面积为...”误判为小节标题！
 */
const FALSE_NUMERIC_HEADING_PREFIX_RE =
  /^(?:月|日|年|时|小时|分|分钟|秒|天|周|旬|季|世纪|倍|次|个|种|类|项|条|点|处|米|厘米|毫米|微米|纳米|千米|公里|平方米|立方米|公顷|亩|吨|万吨|克|千克|公斤|毫克|升|毫升|度|摄氏度|弧度|元|万元|亿元|万|亿|成|层|级|阶|步|期|批|组|套|台|件|根|片|张|本|页|行|列|式|方程|公式|图|附图|表|附表|章|节|篇|讲|题|小题|例|某|设|已知|求|试求|试证|试述|试分析|试推导|试计算|计算|简述|证明|判断|若|当|在|从|由|按|据|达|占|约|近|超|至|到|为|是|有|将|把|对|随|比)/;

/** 明显属于正文叙述句而非标题的内部语法特征 */
const SENTENCE_PROSE_CLAUSE_RE =
  /[。！？；!?]|，.{0,18}(?:因此|所以|可知|可得|表明|说明|则有|即有|当|若|如果|因为|由于|其中|式中|如图|如表|可得|等于|大于|小于)/;

const CN_DIGIT_MAP = {
  零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4,
  五: 5, 六: 6, 七: 7, 八: 8, 九: 9
};

/**
 * 将中文数字或阿拉伯数字解析为正整数（如 "十二" -> 12, "二十三" -> 23, "04" -> 4）
 */
export function parseChineseOrArabicInt(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  let total = 0;
  let current = 0;
  for (const ch of s) {
    if (ch in CN_DIGIT_MAP) {
      current = CN_DIGIT_MAP[ch];
    } else if (ch === '十') {
      total += (current === 0 ? 1 : current) * 10;
      current = 0;
    } else if (ch === '百') {
      total += (current === 0 ? 1 : current) * 100;
      current = 0;
    } else {
      return null;
    }
  }
  const res = total + current;
  return res > 0 ? res : s === '零' ? 0 : null;
}

/**
 * 严格校验章级标题（绝不匹配“第X节”！）
 */
const EXPLICIT_CHAPTER_LINE_RE =
  /^(?:第\s*([一二三四五六七八九十百零0-9]+)\s*([章篇讲部])|模块\s*([一二三四五六七八九十0-9]+)[：:.\s]|专题\s*([一二三四五六七八九十0-9]+)[：:.\s]|Chapter\s+([IVX0-9]+)\b|Part\s+([IVX0-9]+)\b|#\s+([^#\s].*))/i;

/**
 * 严格校验显式文字节标题（第X节 / §X.Y / Section X / ## H2）
 */
const EXPLICIT_TEXT_SECTION_LINE_RE =
  /^(?:第\s*([一二三四五六七八九十百零0-9]+)\s*节|§\s*(\d{1,2}(?:[.-]\d{1,2})?)\s*[\u4e00-\u9fffA-Za-z《（(【]\S*|Section\s+(\d{1,2})\b|##\s+([^#\s].*))/i;

/**
 * 三级及以下子标题（1.1.1 / 一、 / （一） / ### H3），默认归入所属“节”内部作为结构化要点，不单独拆碎
 */
export const SUB_SECTION_LINE_RE =
  /^(?:###+\s+\S.*|[1-9]\d?\.\d{1,2}\.\d{1,2}(?!\.\d)\s*[\u4e00-\u9fffA-Za-z《（(【].*|[一二三四五六七八九十]+、\s*[\u4e00-\u9fffA-Za-zχ²《（(【].*|[(（][一二三四五六七八九十]+[)）]\s*[\u4e00-\u9fffA-Za-zχ²《（(【].*)/;

export const AGENDA_HEADER_RE =
  /^(?:本章(?:主要)?内容|本讲(?:主要)?内容|主要内容|课程大纲|教学内容|学习目标|内容提要|学习提纲|提纲|纲要|outline|agenda|contents)$/i;

const CN_TOP_NUMERAL_LINE_RE = /^([一二三四五六七八九十]+)、\s*([\u4e00-\u9fffA-Za-zχ²《（(【][^\n。！？；=]{1,38})$/;
const PAREN_CN_NUMERAL_LINE_RE =
  /^[(（]([一二三四五六七八九十]+)[)）]\s*([\u4e00-\u9fffA-Za-zχ²《（(【][^\n。！？；=]{1,36})$/;
const NUMERIC_TOP_CHAPTER_RE = /^([1-9]\d?)\s+([\u4e00-\u9fff]{2,20})$/;

function isStandaloneArabicTopicHeading(line) {
  const s = String(line || '').trim();
  if (!s || s.length > 28 || /[。！？；，,：:=≈≤≥<>]/.test(s)) return false;
  const m = s.match(/^([1-9]\d?)[.、]\s*([\u4e00-\u9fffA-Za-zχ²《（(【][^\n]{1,24})$/);
  if (!m) return false;
  const num = Number(m[1]);
  if (num < 1 || num > 15) return false;
  const body = m[2].trim();
  const cjk = (body.match(/[\u4e00-\u9fff]/g) || []).length;
  if (cjk < 2) return false;
  const firstCjk = body.replace(/^[^A-Za-z\u4e00-\u9fff]+/, '');
  if (FALSE_NUMERIC_HEADING_PREFIX_RE.test(firstCjk)) return false;
  return !/[的了着个为是和与及或]$/.test(body);
}

/**
 * 节/小节标题去掉编号后的“内文”质量校验：
 * 拦截 OCR 页眉残片（方 ◎ / FX 差 / 怎 / 上上 / 离势票数…的密度为）与半截句子
 */
export function isCleanSectionInnerTitle(rawInner) {
  const inner = String(rawInner || '').trim();
  if (!inner) return false;
  const isEnglish = /^[A-Za-z]/.test(inner) && !/[\u4e00-\u9fff]/.test(inner);
  if (isEnglish) return inner.length >= 4;
  const cjk = (inner.match(/[\u4e00-\u9fff]/g) || []).length;
  if (cjk < 2) return false;
  if (/[◎○●□■◇◆¤※★☆▲△▼▽]/.test(inner)) return false;
  if (/^(.)\1+$/.test(inner.replace(/\s+/g, ''))) return false;
  if (/[的了着为是和与及或把将对由从在而但]$/.test(inner)) return false;
  // 中文标题内夹杂未知全大写乱码词（FX / PBR / BREMNER）
  const caps = inner.match(/[A-Z]{2,}/g) || [];
  if (caps.some((c) => c.length >= 2 && !/^(?:PID|PLC|GIS|GPS|RS|SCS|COD|BOD|AI|CPU|FFT|DFT|PWM|DC|AC|ARMA|AR|MA|SVM|CNN|RNN|LSTM|SQL|UML|BIM|FEM|CFD|MATLAB|TOPMODEL|SWAT|HEC|IGBT|MOS|LED|USB|RAM|ROM)$/.test(c))) return false;
  return true;
}

/**
 * 严格校验两级数字编号节标题（如 `1.1 系统数学模型`、`2-2 包气带土层作用`）
 * 拦截小数+单位（`3.5 倍`）、区间（`1-3 月`）、多项式（`1-0.3 z`）、三级编号（`1.1.1`）与习题题干（`2.1 某流域...`）
 */
export function isValidTwoLevelNumericSection(line, allowTightDot = true, allowHyphen = true) {
  const s = String(line || '').trim();
  if (!s || s.length > 120) return false;
  if (/[=≈≤≥<>]/.test(s) || SENTENCE_PROSE_CLAUSE_RE.test(s)) return false;

  // 绝不匹配 1.1.1 三级编号或 1-0.3 小数区间
  const dotMatch = allowTightDot
    ? s.match(/^([1-9]\d?)\.([1-9]\d?)(?!\.\d)(?:\s+|(?=[\u4e00-\u9fff《（(【]))(.+)$/)
    : s.match(/^([1-9]\d?)\.([1-9]\d?)(?!\.\d)\s+(.+)$/);

  const hyphenMatch =
    !dotMatch && allowHyphen
      ? s.match(/^([1-9]\d?)-([1-9]\d?)(?![.\-\d])\s+(.+)$/)
      : null;

  const m = dotMatch || hyphenMatch;
  if (!m) return false;

  const major = Number(m[1]);
  const minor = Number(m[2]);
  if (major < 1 || major > 30 || minor < 1 || minor > 24) return false;

  const restRaw = cleanHeadingTitle(m[3]).trim();
  // 中英双语标题（如 `2-2 The redistribution role ... 包气带土层作用`）：前置英文释义不计入标题长度
  const rest = restRaw.replace(/^[A-Za-z][A-Za-z\s,'’.:\-/&]*?(?=[\u4e00-\u9fff])/, '').trim() || restRaw;
  if (rest.length < 2 || rest.length > 52) return false;
  const cjkCount = (rest.match(/[\u4e00-\u9fff]/g) || []).length;
  if (cjkCount < 2) return false;
  if (!isCleanSectionInnerTitle(rest)) return false;

  // 提取首个汉字起始片段，校验是否以量词/单位/时间/习题引导词开头
  const firstCjkPart = rest.replace(/^[^A-Za-z\u4e00-\u9fff]+/, '');
  if (FALSE_NUMERIC_HEADING_PREFIX_RE.test(firstCjkPart)) return false;

  // 若包含中文逗号，通常为长句而非节标题（除非括号内注释）
  const outsideParens = rest.replace(/[(（][^()（）]*[)）]/g, '');
  if (/[，；。！？]/.test(outsideParens)) return false;

  return true;
}

/**
 * 扫描全文一次（O(L)），自动诊断文档标题层级体系与体裁特征
 */
export function detectDocumentHeadingProfile(text) {
  const lines = String(text || '').split('\n');
  let explicitChapCount = 0;
  let bookmarkChapCount = 0;
  let numberedChapCount = 0;
  let textSecCount = 0;
  let dotSecCount = 0;
  let hyphenSecCount = 0;
  let slideH2Count = 0;
  let cnNumCount = 0;
  let parenCnCount = 0;
  let arabicTopCount = 0;
  const dotMajors = new Set();
  const numericTopCandidates = new Set();
  let inExZone = false;

  for (const raw of lines) {
    const t = raw.trim();
    if (!t || t.length > 120) continue;
    if (PAGE_BOUNDARY_MARKER_RE.test(t) || DOC_BOUNDARY_MARKER_RE.test(t)) continue;

    if (BOOKMARK_CHAP_MARKER_RE.test(t)) {
      bookmarkChapCount += 1;
      explicitChapCount += 1;
      numberedChapCount += 1;
      inExZone = false;
      continue;
    }
    if (BOOKMARK_SEC_MARKER_RE.test(t)) {
      textSecCount += 1;
      continue;
    }
    if (END_OF_CHAPTER_EXERCISE_RE.test(t.replace(/\s+/g, ''))) {
      inExZone = true;
      continue;
    }
    if (INLINE_THEOREM_EXAMPLE_RE.test(t)) continue;

    if (isExplicitChapterLineRaw(t)) {
      explicitChapCount += 1;
      if (!/^#\s/.test(t)) numberedChapCount += 1;
      inExZone = false;
      continue;
    }
    if (inExZone) continue;

    if (/^##\s+[^#\s]/.test(t) && isValidSlideTopicTitle(t, 28)) {
      slideH2Count += 1;
      continue;
    }
    if (EXPLICIT_TEXT_SECTION_LINE_RE.test(t) && !SENTENCE_PROSE_CLAUSE_RE.test(t)) {
      textSecCount += 1;
      continue;
    }
    if (isValidTwoLevelNumericSection(t, true, false)) {
      dotSecCount += 1;
      const m = t.match(/^([1-9]\d?)\./);
      if (m) dotMajors.add(Number(m[1]));
      continue;
    }
    if (isValidTwoLevelNumericSection(t, false, true)) {
      hyphenSecCount += 1;
      continue;
    }
    const numTop = t.match(NUMERIC_TOP_CHAPTER_RE);
    if (numTop) {
      numericTopCandidates.add(Number(numTop[1]));
      continue;
    }
    if (CN_TOP_NUMERAL_LINE_RE.test(t) && isValidSlideTopicTitle(t.replace(/^[一二三四五六七八九十]+、\s*/, ''), 28)) {
      cnNumCount += 1;
      continue;
    }
    if (PAREN_CN_NUMERAL_LINE_RE.test(t)) {
      parenCnCount += 1;
      continue;
    }
    if (isStandaloneArabicTopicHeading(t)) {
      arabicTopCount += 1;
    }
  }

  const totalTextLen = String(text || '').length;
  // 仅当文中确实存在多个连贯连字符节（如 2-1 与 2-2，或已有章标题配合 1-1）时才启用 X-Y 节识别
  const allowHyphenSection = hyphenSecCount >= 2 || (explicitChapCount >= 1 && hyphenSecCount >= 1);
  const structuralSecCount = textSecCount + dotSecCount + (allowHyphenSection ? hyphenSecCount : 0);
  const primarySecCount = structuralSecCount + slideH2Count;

  const hasNumericTopChapters =
    explicitChapCount === 0 &&
    dotMajors.size >= 2 &&
    numericTopCandidates.size >= 2 &&
    Array.from(dotMajors).some((m) => numericTopCandidates.has(m));

  // 体裁自适应晋升策略：
  // 绝不允许幻灯片 ## 标题压制文档真实的“一、二、三、”或“1. / 2. / 3.”专题体系！
  const noExplicitChapAndStructuralSec =
    explicitChapCount === 0 && !hasNumericTopChapters && structuralSecCount === 0;
  const promoteCnNumeralsToChapters =
    noExplicitChapAndStructuralSec &&
    cnNumCount >= 2 &&
    (parenCnCount >= 2 || arabicTopCount >= 2 || slideH2Count >= 3 || totalTextLen >= 4200);
  const promoteCnNumeralsToSections =
    structuralSecCount === 0 && cnNumCount >= 2 && !promoteCnNumeralsToChapters;
  const promoteArabicTopToSections =
    structuralSecCount === 0 &&
    !promoteCnNumeralsToSections &&
    arabicTopCount >= 2 &&
    (promoteCnNumeralsToChapters ? parenCnCount < 2 : true);

  return {
    explicitChapCount,
    numberedChapCount,
    bookmarkChapCount,
    structuralSecCount,
    primarySecCount,
    slideH2Count,
    cnNumCount,
    parenCnCount,
    arabicTopCount,
    allowHyphenSection,
    hasNumericTopChapters,
    promoteCnNumeralsToChapters,
    promoteCnNumeralsToSections,
    promoteArabicTopToSections,
    isSlideDeck: slideH2Count >= 2 && explicitChapCount === 0 && dotSecCount === 0 && textSecCount === 0
  };
}

const CHAPTER_NARRATIVE_PREDICATE_RE =
  /讨论了|介绍了|讲述了|阐述了|研究了|推导了|证明了|给出了|说明了|叙述了|指出|可知|可得|可以看到|这些|某些|我们|已经|主要介绍|主要讨论|本章将|下面|如下/;

function isExplicitChapterLineRaw(trimmed, profile = null) {
  if (!trimmed || trimmed.length > 62) return false;
  if (/[=≈≤≥]/.test(trimmed) || SENTENCE_PROSE_CLAUSE_RE.test(trimmed)) return false;
  if (!EXPLICIT_CHAPTER_LINE_RE.test(trimmed)) return false;

  // Markdown H1：仅在文档本身没有“第X章”体系时才作为章，且标题必须是实质中文短标题（拦截 OCR 残片 `# it`）
  if (/^#\s+[^#\s]/.test(trimmed)) {
    if (profile && profile.numberedChapCount > 0) return false;
    const h1Body = trimmed.replace(/^#\s+/, '').trim();
    const isEnglishTitle = /^[A-Za-z][A-Za-z\s,'’:&-]{5,60}$/.test(h1Body) && h1Body.split(/\s+/).length >= 2;
    if (!isEnglishTitle && !isValidSlideTopicTitle(h1Body, 32)) return false;
  }

  const cleaned = cleanHeadingTitle(ensureCleanReadableText(trimmed.replace(/^#+\s*/, '')));
  if (FRONT_BACK_MATTER_TITLE_RE.test(cleaned.replace(/\s+/g, ''))) return false;
  if (END_OF_CHAPTER_EXERCISE_RE.test(cleaned.replace(/\s+/g, ''))) return false;

  // 剔除仅剩“第1章 5 ——”或“第3章 Lem B / Ld ~ / : A”无实质中文标题的残片
  const rawAfterPrefix = ensureCleanReadableText(trimmed.replace(/^#+\s*/, ''))
    .replace(
      /^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章篇讲部]|模块\s*[一二三四五六七八九十0-9]+|专题\s*[一二三四五六七八九十0-9]+|Chapter\s+[IVX0-9]+|Part\s+[IVX0-9]+)[，,、：:.\s—-]*/i,
      ''
    )
    .trim();
  const bodyAfterPrefix = cleaned
    .replace(
      /^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章篇讲部]|模块\s*[一二三四五六七八九十0-9]+|专题\s*[一二三四五六七八九十0-9]+|Chapter\s+[IVX0-9]+|Part\s+[IVX0-9]+)[，,、：:.\s—-]*/i,
      ''
    )
    .trim();

  const isCnChapterPrefix = /^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章篇讲部]|模块|专题)/.test(
    trimmed
  );

  // 若原行是纯“第3章”或原行后缀为“Lem B / Ld ~ / : A”已被 cleanHeadingTitle 净空，仅当原行本身干净无数字破折号（或属于扫描章首页横幅噪点）时拒绝作为脏名，交由章号归组与主题合成！
  if (!bodyAfterPrefix) {
    // 纯“第X章”（无残损数字破折号）允许作为章边界锚点，后续由目录/页眉/节主题自动补全章名
    if (isCnChapterPrefix && !rawAfterPrefix) return true;
    if (
      isCnChapterPrefix &&
      rawAfterPrefix.length <= 12 &&
      !/[\d—–\-_.·]{2,}/.test(rawAfterPrefix) &&
      /^[A-Za-z:：~～\s]{1,10}$/.test(rawAfterPrefix)
    ) {
      return true;
    }
    return false;
  }
  if (/^[\d\s—–\-_.·~～:：]+$/.test(bodyAfterPrefix)) return false;

  // 仅英文前缀（Chapter / Part / # Title）或合法纯大写专业缩写（如 FFT / DFT / PID）才允许无汉字标题体；严禁“第3章 Lem B”漏过！
  const isValidAcronymOnly = /^(?:FFT|DFT|IIR|FIR|PID|PLC|GIS|GPS|ARMA|SVM|CNN|RNN|LSTM|MATLAB|CFD|FEM)$/.test(
    bodyAfterPrefix
  );
  const isEnglishBody =
    !isCnChapterPrefix &&
    /^[A-Za-z][A-Za-z0-9\s,'’:&\-/]{4,60}$/.test(bodyAfterPrefix) &&
    !/[~|]/.test(bodyAfterPrefix);

  if (!isEnglishBody && !isValidAcronymOnly) {
    const outside = bodyAfterPrefix.replace(/[(（][^()（）]*[)）]/g, '');
    if (/[，,；;~～]/.test(outside)) return false;
    if (CHAPTER_NARRATIVE_PREDICATE_RE.test(outside)) return false;
    if (bodyAfterPrefix.replace(/[A-Za-z][A-Za-z\s,'’.:\-/&]*/g, '').length > 30) return false;
    const cjk = (bodyAfterPrefix.match(/[\u4e00-\u9fff]/g) || []).length;
    if (cjk < 2) return false;
    if (/^[中里内所的在]/.test(bodyAfterPrefix)) return false;
    if (/[的了着为是和与及或把将对由从在而但]$/.test(bodyAfterPrefix)) return false;
  }
  return true;
}

/**
 * 判断单行是否为「章级标题（Level 1）」
 */
export function isChapterHeadingLine(line, profile = null) {
  const t = String(line || '').trim();
  if (!t || t.length > 76) return false;
  if (BOOKMARK_CHAP_MARKER_RE.test(t)) return true;
  if (INLINE_THEOREM_EXAMPLE_RE.test(t)) return false;
  if (isExplicitChapterLineRaw(t, profile)) return true;
  if (profile?.hasNumericTopChapters && NUMERIC_TOP_CHAPTER_RE.test(t)) return true;
  if (
    profile?.promoteCnNumeralsToChapters &&
    CN_TOP_NUMERAL_LINE_RE.test(t) &&
    isValidSlideTopicTitle(t.replace(/^[一二三四五六七八九十]+、\s*/, ''), 28)
  ) {
    return true;
  }
  return false;
}

/**
 * 判断单行是否为「节级主标题（Level 2）」
 */
export function isPrimarySectionHeadingLine(line, profile = null) {
  const t = String(line || '').trim();
  if (!t || t.length > 120) return false;
  if (BOOKMARK_SEC_MARKER_RE.test(t)) return true;
  // 非数字编号的节标题仍限制在 76 字以内；双语数字节标题允许稍长
  if (t.length > 76) return isValidTwoLevelNumericSection(t, true, profile ? Boolean(profile.allowHyphenSection) : true);
  if (isChapterHeadingLine(t, profile)) return false;
  if (INLINE_THEOREM_EXAMPLE_RE.test(t)) return false;
  if (END_OF_CHAPTER_EXERCISE_RE.test(t.replace(/\s+/g, ''))) return false;
  if (FRONT_BACK_MATTER_TITLE_RE.test(t.replace(/\s+/g, ''))) return false;

  if (/^##\s+[^#\s]/.test(t) && !SENTENCE_PROSE_CLAUSE_RE.test(t) && isValidSlideTopicTitle(t, 28)) {
    return true;
  }

  if (!/^##\s/.test(t) && EXPLICIT_TEXT_SECTION_LINE_RE.test(t) && !SENTENCE_PROSE_CLAUSE_RE.test(t) && !/[=≈≤≥]/.test(t)) {
    const cleaned = cleanHeadingTitle(ensureCleanReadableText(t));
    const afterSec = cleaned
      .replace(/^(?:第\s*[一二三四五六七八九十百零0-9]+\s*节|§\s*\d+(?:[.-]\d+)?|Section\s+\d+)[：:.\s—-]*/i, '')
      .trim();
    if (afterSec.length >= 2 && !/^[\d\s—–\-_.·]+$/.test(afterSec) && isCleanSectionInnerTitle(afterSec)) {
      return true;
    }
  }

  const allowHyphen = profile ? Boolean(profile.allowHyphenSection) : true;
  if (isValidTwoLevelNumericSection(t, true, allowHyphen)) {
    return true;
  }

  if (
    profile?.promoteCnNumeralsToSections &&
    CN_TOP_NUMERAL_LINE_RE.test(t) &&
    isValidSlideTopicTitle(t.replace(/^[一二三四五六七八九十]+、\s*/, ''), 28)
  ) {
    return true;
  }
  if (profile?.promoteCnNumeralsToChapters && PAREN_CN_NUMERAL_LINE_RE.test(t)) {
    return true;
  }
  if (profile?.promoteArabicTopToSections && isStandaloneArabicTopicHeading(t)) {
    return true;
  }

  return false;
}

/**
 * 判断单行是否为小节内部的「三级子标题 / 结构化条目」（如 1.1.1、一、、（一）、1. 短标题、### ）
 */
export function isInternalSubHeadingLine(line, profile = null) {
  const t = String(line || '').trim();
  if (!t || t.length > 64) return false;
  if (isChapterHeadingLine(t, profile) || isPrimarySectionHeadingLine(t, profile)) return false;
  if (SENTENCE_PROSE_CLAUSE_RE.test(t) || /[=≈≤≥]/.test(t)) return false;
  if (SUB_SECTION_LINE_RE.test(t)) {
    const inner = t
      .replace(/^###+\s+/, '')
      .replace(/^[1-9]\d?\.\d{1,2}\.\d{1,2}\s*/, '')
      .replace(/^[一二三四五六七八九十]+、\s*/, '')
      .replace(/^[(（][一二三四五六七八九十]+[)）]\s*/, '')
      .trim();
    return isCleanSectionInnerTitle(inner);
  }
  return isStandaloneArabicTopicHeading(t);
}

/**
 * 提取跨“第一章/第1章”与跨 OCR 尾噪的规范化标题指纹，用于精准识别重复页眉与同名章节合并
 */
export function canonicalHeadingIdentity(rawTitle) {
  const unwrapped = String(rawTitle || '')
    .replace(BOOKMARK_CHAP_MARKER_RE, '$1')
    .replace(BOOKMARK_SEC_MARKER_RE, '$1')
    .replace(/^#+\s*/, '')
    .trim();
  const cleaned = cleanHeadingTitle(ensureCleanReadableText(unwrapped))
    // 剥离页眉可能前置或后置的孤立页码（如 "12 第二章 流域产流" 或 "第二节 地球水圈 7"）
    .replace(/^\d{1,4}\s+(?=第[一二三四五六七八九十百零0-9]+[章节篇讲部])/, '')
    .replace(/([\u4e00-\u9fff）)》])\s+\d{1,4}$/, '$1')
    .trim();

  // 1. 章标题指纹：chap:{num}:{pureCjk}
  const chapM = cleaned.match(/^第\s*([一二三四五六七八九十百零0-9]+)\s*([章篇讲部])[，,、：:.\s—-]*(.*)$/);
  if (chapM) {
    const num = parseChineseOrArabicInt(chapM[1]) ?? chapM[1];
    const cjk = chapM[3].replace(/[^\u4e00-\u9fffA-Za-z]/g, '').toLowerCase();
    return {
      kind: 'chap',
      order: typeof num === 'number' ? num : null,
      key: `chap:${num}:${cjk || chapM[2]}`,
      numKey: `chap:${num}`,
      cleanBody: chapM[3].trim()
    };
  }

  // 2. 汉字“第X节”标题指纹：cnsec:{num}:{pureCjk}
  const cnSecM = cleaned.match(/^第\s*([一二三四五六七八九十百零0-9]+)\s*节[，,、：:.\s—-]*(.*)$/);
  if (cnSecM) {
    const num = parseChineseOrArabicInt(cnSecM[1]) ?? cnSecM[1];
    const cjk = cnSecM[2].replace(/[^\u4e00-\u9fffA-Za-z]/g, '').toLowerCase();
    return {
      kind: 'cnsec',
      order: typeof num === 'number' ? num : null,
      key: `cnsec:${num}:${cjk}`,
      numKey: `cnsec:${num}`,
      cleanBody: cnSecM[2].trim()
    };
  }

  // 3. 两级数字节标题指纹：numsec:{maj}.{min}:{pureCjk}（保留 1.1 vs 2.1 区分度！）
  const numSecM = cleaned.match(/^§?\s*(\d{1,2})[.-](\d{1,2})\s*(.*)$/);
  if (numSecM) {
    const maj = Number(numSecM[1]);
    const min = Number(numSecM[2]);
    const cjk = numSecM[3].replace(/[^\u4e00-\u9fffA-Za-z]/g, '').toLowerCase();
    return {
      kind: 'numsec',
      major: maj,
      order: min,
      key: `numsec:${maj}.${min}:${cjk}`,
      numKey: `numsec:${maj}.${min}`,
      cleanBody: numSecM[3].trim()
    };
  }

  const fallback = cleaned.replace(/[^\u4e00-\u9fffA-Za-z0-9]/g, '').toLowerCase();
  return { kind: 'generic', order: null, key: `gen:${fallback}`, numKey: null, cleanBody: cleaned };
}
