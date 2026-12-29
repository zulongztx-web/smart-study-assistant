/**
 * PDF 逐页文字层质量评估（纯函数，可单元测试）
 *  - 判定每一页是「可用文字层」还是「需 OCR 的扫描图片页 / 垃圾隐藏文字层」
 *  - 识别版权页 / CIP 数据页（定价、ISBN、印张等），避免其进入讲义正文
 *  - 识别由 PPT 导出的课件 PDF，并提升每页幻灯片标题为专题标题
 */

const CJK_RE = /[\u4e00-\u9fff]/g;
const LATIN_WORD_RE = /[A-Za-z]{3,}/g;

/**
 * 统计一页文本的有效信息量
 * @param {string} text
 */
export function measurePageText(text) {
  const s = String(text || '');
  const compact = s.replace(/\s+/g, '');
  const cjk = (s.match(CJK_RE) || []).length;
  const latinWords = s.match(LATIN_WORD_RE) || [];
  // 只把含元音、长度 ≥3 的英文单词计入有效字符，排除 OCR 隐藏层常见的 "TrC PPO" "LT EE" 之类碎片
  const latinChars = latinWords
    .filter((w) => /[aeiouAEIOU]/.test(w) && !/^[A-Z]{2,4}$/.test(w))
    .reduce((n, w) => n + w.length, 0);
  const digits = (s.match(/\d/g) || []).length;
  return {
    totalChars: compact.length,
    cjk,
    latinChars,
    meaningful: cjk + latinChars + Math.min(digits, 30) * 0.3,
    cjkRatio: compact.length ? cjk / compact.length : 0
  };
}

/**
 * 判断该页文字层是否不足以代表页面内容，需要 OCR
 * @param {string} text 文字层文本
 * @param {{ docIsCjk?: boolean }} [ctx]
 */
export function pageNeedsOcr(text, ctx = {}) {
  const m = measurePageText(text);
  // 1. 几乎没有文字层（典型扫描页，或只有一行页眉/页码）
  if (m.meaningful < 40) return true;
  // 2. 中文教材却只有极少汉字且大量无意义拉丁碎片（读秀/超星低质量隐藏 OCR 层）
  if (ctx.docIsCjk && m.cjk < 30 && m.cjkRatio < 0.25 && m.totalChars < 600) return true;
  return false;
}

const COLOPHON_MARKERS = [
  /ISBN\s*[\d-]{4,}|ISBN|\b9\s*[I1l7][8g0-9][-\s0-9A-Za-z]{8,}/i,
  /定\s*价[：:\s]*\d+(?:[.\s]\d{2})?\s*元?/,
  /印\s*张/,
  /字\s*数[：:\s]*\d/,
  /开\s*本/,
  /版\s*次|本书第\s*\d+\s*版于\s*\d{4}\s*年出版|\d{4}\s*年\s*\d{1,2}\s*月\s*第\s*\d+\s*版/,
  /印\s*次|次\s*印\s*刷/,
  /出\s*版\s*发\s*行|出版社出版|高等教育出版社|科学出版社|水利水电出版社|机械工业出版社|清华大学出版社/,
  /图书在版编目|CIP\s*数据|\bCIP\b/,
  /责任编辑|封面设计|责任校对|责任印制/,
  /网\s*址[：:]|https?:\/\/[.\w-]*hep\.com|https?:\/\/|www\./i,
  /邮政编码|邮\s*编[：:]|社\s*址[：:]/,
  /经\s*销|印\s*刷[：:]|印刷厂|印刷有限/,
  /版权所有|侵权必究|盗版必究|反盗版/
];

const STANDALONE_CIP_LINE_RE =
  /(?:图书在版编目|CIP\s*数据|ISBN\s*[\d-]{5,}|定\s*价[：:\s]*\d+(?:[.\s]\d{2})?\s*元|网\s*址[：:]\s*https?:\/\/|hep\.com\.cn\/\d+|责任编辑[：:]|封面设计[：:]|版权所有[,，\s]*侵权必究)/i;

export function isColophonLine(line) {
  const s = String(line || '').trim();
  if (!s || s.length > 140) return false;
  return STANDALONE_CIP_LINE_RE.test(s);
}

/**
 * 是否为版权页 / CIP 数据页（≥3 个出版信息特征且正文句子很少）
 * @param {string} text
 */
export function isColophonPage(text) {
  const s = String(text || '');
  if (!s.trim()) return false;
  let hits = 0;
  for (const re of COLOPHON_MARKERS) {
    if (re.test(s)) hits += 1;
  }
  if (hits < 3) return false;
  // 正文页偶尔也会提到“出版社”“网址”，要求句号型知识句很少才判定
  const sentenceCount = (s.match(/[。！？]/g) || []).length;
  return sentenceCount <= 6 || hits >= 5;
}

/**
 * 判断整份 PDF 是否为 PPT 导出的课件（横版页面占多数且每页字数较少）
 * @param {Array<{ landscape: boolean, text: string }>} pageInfos
 */
export function detectSlideDeckPdf(pageInfos = []) {
  if (!Array.isArray(pageInfos) || pageInfos.length < 4) return false;
  const landscapeCount = pageInfos.filter((p) => p.landscape).length;
  if (landscapeCount / pageInfos.length < 0.7) return false;
  const sizes = pageInfos
    .map((p) => String(p.text || '').replace(/\s+/g, '').length)
    .sort((a, b) => a - b);
  const median = sizes[Math.floor(sizes.length / 2)] || 0;
  return median <= 900;
}

const STRUCTURED_HEADING_RE =
  /^(?:#{1,6}\s|===|第\s*[一二三四五六七八九十百零0-9]+\s*[章节篇讲部]|§\s*\d|[1-9]\d?(?:[.-]\d{1,2}){1,2}\s*[\u4e00-\u9fff]|[一二三四五六七八九十]+、|[(（][一二三四五六七八九十0-9]+[)）]|[1-9]\d?[.、]\s*[\u4e00-\u9fff])/;

const SUBSTANTIVE_TITLE_CJK_RE = /(?![一二丨口十])[\u4e00-\u9fff]/g;

const SLIDE_PROSE_PREDICATE_RE =
  /(?:称作|称为|叫做|简称|是指|定义为|属于|分为|包括|具有|可以|如果|因为|所以|由于|因此|通过|根据|按照|依据|随着|越浅|越深|越强|越大|越小|越高|越低|失去|流向|进入|变成|产生|引起|导致|达到|满足|表明|说明|其中|式中|两者的区别|作用过程|可表示为|等于|大于|小于)/;

/**
 * 校验单行文本是否具备作为“幻灯片/视觉专题标题”的纯净名词短语特征
 * （严禁把定义长句“含水层失去水量的作用过程称作排泄”、冒号句“根据泉的出露原因 := ...”或 OCR 破折号“一——一”当成标题！）
 */
export function isValidSlideTopicTitle(rawTitle, maxLen = 22) {
  const t = String(rawTitle || '').replace(/^#{1,6}\s+/, '').trim();
  if (!t || t.length < 2 || t.length > maxLen) return false;
  const substantiveCjk = (t.match(SUBSTANTIVE_TITLE_CJK_RE) || []).length;
  if (substantiveCjk < 2) return false;
  if (/[。！？；，,：:;=?≈≤≥<>~\\{}|¦"“”Øø»«›‹]/.test(t)) return false;
  if (/—{2,}|-{2,}|:=|https?:\/\//i.test(t)) return false;
  if (SLIDE_PROSE_PREDICATE_RE.test(t)) return false;
  if (/^[的了和与及或但而若则因由从把被在当于]/.test(t)) return false;
  if (/[的了着个为是和与及或把将对由从在而但]$/.test(t)) return false;
  // OCR 叠字噪声（上上 / 一一）与几何符号残片（方 ◎）绝不可能是标题
  const compact = t.replace(/\s+/g, '');
  if (/^(.)\1+$/.test(compact)) return false;
  if (/[◎○●□■◇◆¤※★☆▲△▼▽◀▶♦♣♠♥]/.test(t)) return false;
  // 中文标题中夹杂 2 个以上大写字母的乱码碎片（FX 差 / 极 PBR 定理 / BREMNER）
  if (/[\u4e00-\u9fff]/.test(t) && /(?:^|[\s\u4e00-\u9fff])[A-Z]{2,}(?=$|[\s\u4e00-\u9fff])/.test(t)) {
    const caps = t.match(/[A-Z]{2,}/g) || [];
    const allowed = /^(?:PPT|CAD|PID|PLC|DNA|RNA|GIS|GPS|RS|SCS|TOC|COD|BOD|pH|AI|CPU|GPU|ROM|RAM|USB|LED|IGBT|MOS|FFT|DFT|PWM|SPWM|DC|AC|ARMA|AR|MA|SVM|CNN|RNN|LSTM|SQL|API|HTTP|TCP|IP|UML|BIM|FEM|CFD|MATLAB|EXCEL)$/i;
    if (caps.some((c) => !allowed.test(c))) return false;
  }
  return true;
}

/**
 * 计算跨页重复出现的行（课件页眉页脚 / 学校 LOGO 文字），用于排除幻灯片标题候选
 * @param {string[]} pageTexts
 */
const normalizeSlideEdgeKey = (line) =>
  String(line || '')
    .trim()
    .replace(/第\s*\d+\s*页|\b\d+\s*\/\s*\d+\b|\bPage\s*\d+\b/gi, '#');

export function collectRepeatedSlideLines(pageTexts = []) {
  const freq = new Map();
  for (const t of pageTexts) {
    const nonEmpty = String(t || '')
      .split('\n')
      .map((r) => r.trim())
      .filter(Boolean);
    if (!nonEmpty.length) continue;
    // 仅统计每页首尾边缘行（课件母版页眉/学校名/页脚），防止误伤正文内带序号的真标题
    const edges =
      nonEmpty.length === 1 ? [nonEmpty[0]] : [nonEmpty[0], nonEmpty[nonEmpty.length - 1]];
    const seen = new Set();
    for (const raw of edges) {
      const l = normalizeSlideEdgeKey(raw);
      if (l.length >= 2 && l.length <= 60) seen.add(l);
    }
    for (const l of seen) freq.set(l, (freq.get(l) || 0) + 1);
  }
  const threshold = Math.max(3, Math.ceil(pageTexts.length * 0.45));
  const repeated = new Set();
  for (const [l, c] of freq.entries()) {
    if (c >= threshold) repeated.add(l);
  }
  return repeated;
}

const SLIDE_AGENDA_TITLE_RE =
  /^(?:本章(?:主要)?内容|本讲(?:主要)?内容|主要内容|课程大纲|教学内容|内容提要|学习提纲|提纲|纲要|目录|outline|agenda|contents)$/i;
const SLIDE_NON_SECTION_TITLE_RE =
  /^(?:例\s*题?\s*\d*|解|证明|分析|注意|思考|练习|习题|课后作业|参考文献|致谢|谢谢|Thank\s+You)[：:.\s]*$/i;

/**
 * 把幻灯片页或视觉大字号标题行标记为 `## 标题`，让分析器按真实专题切分并聚合连续同主题幻灯片
 * @param {string} pageText
 * @param {Set<string>} repeatedLines
 * @param {{ lineFonts?: number[], docBodyFontH?: number }} [fontMeta]
 */
export function promoteSlideTitle(pageText, repeatedLines = new Set(), fontMeta = null) {
  const lines = String(pageText || '').split('\n');
  const nonEmpty = lines.map((l) => l.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return pageText;

  // 若本页为课件目录/提纲页（如“本章主要内容” + 多行标题条列），不提升为节标题，防止污染章节边界
  if (
    nonEmpty.slice(0, 2).some((l) => SLIDE_AGENDA_TITLE_RE.test(l.replace(/\s+/g, ''))) &&
    nonEmpty.filter((l) => /[。！？]/.test(l) && l.length >= 22).length <= 1
  ) {
    return pageText;
  }

  const lineFonts = fontMeta?.lineFonts;
  const docBodyFontH = fontMeta?.docBodyFontH || 0;
  let nonHeaderChecked = 0;

  for (let i = 0; i < Math.min(lines.length, 5); i++) {
    const t = lines[i].trim();
    if (!t) continue;
    if (repeatedLines.has(normalizeSlideEdgeKey(t))) continue;
    if (/^\d{1,4}$/.test(t)) continue;
    if (STRUCTURED_HEADING_RE.test(t)) return pageText; // 已自带显式层级编号（第X节 / 一、 / 1. / 1.1），交由层级分类器原样处理
    if (SLIDE_NON_SECTION_TITLE_RE.test(t) || /^(?:例\s*\d*[：:.]|解[：:]|证明[：:])/.test(t)) {
      return pageText;
    }

    const isVisuallyLarge =
      Array.isArray(lineFonts) &&
      docBodyFontH > 0 &&
      typeof lineFonts[i] === 'number' &&
      lineFonts[i] >= docBodyFontH * 1.22;

    // 要求候选标题下方确实存在正文内容（避免纯示意图孤立图注被误升为章节）
    const bodyBelowCjk = lines
      .slice(i + 1)
      .reduce((sum, ln) => sum + ((ln.match(SUBSTANTIVE_TITLE_CJK_RE) || []).length), 0);

    if (
      bodyBelowCjk >= 5 &&
      isValidSlideTopicTitle(t, isVisuallyLarge ? 28 : 20) &&
      (isVisuallyLarge || nonHeaderChecked === 0)
    ) {
      lines[i] = `## ${t}`;
      return lines.join('\n');
    }

    nonHeaderChecked += 1;
    // 无字号放大证据时（如纯 OCR 页），若首条非页眉行不是标题，绝不把后续正文行强提为 ## 标题
    if (!Array.isArray(lineFonts) || docBodyFontH <= 0 || t.length > 28 || /[。！？；：:]/.test(t)) {
      return pageText;
    }
  }
  return pageText;
}
