/**
 * 文档编码自适应解码、乱码净化与零依赖 DOCX 提取工具
 * - 自动识别 UTF-8 / GB18030(GBK/GB2312) / UTF-16LE / UTF-16BE，杜绝中文 TXT/MD 乱码
 * - 精准清除 PDF 私有造字区（PUA）、康熙部首异体字、孤立代理对、控制字符及伪乱码行
 * - 保护 m³、km²、10⁻³ 等科学上标与全部数学物理符号不失真
 */

import { decodeMathAlphanumerics, isBrokenSymbolSoupOrNoise } from './scientificFormulaPack';

// 需要执行 NFKC 规范化的字符区间：全角字母数字、连字（ﬁ/ﬂ）、康熙部首、中日韩兼容表意文字
const SELECTIVE_NFKC_RE =
  /[\u2E80-\u2EFF\u2F00-\u2FD5\uF900-\uFAFF\uFB00-\uFB06\uFF01-\uFF5E]/g;

// PDF 私有造字区（PUA，如方正书版/CAJ 导出乱码字形）与替换符 
const PUA_AND_REPLACEMENT_RE =
  /[\uE000-\uF8FF\uFFFD\uFFFE\uFFFF]|[\u{F0000}-\u{FFFFD}\u{100000}-\u{10FFFD}]/gu;

// 孤立未配对的 UTF-16 代理项（半个宽字符导致的乱码方块）
const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

// 零宽与不可见控制字符（保留 \n \r \t）
const CONTROL_AND_ZERO_WIDTH_RE =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

// 典型 GBK 被误按 Latin-1 解码产生的高位扩展拉丁乱码串（连续 >=4 个 À-ÿ）
const LATIN1_MOJIBAKE_RUN_RE = /[\u00C0-\u00FF]{4,}/g;

const CLEAN_LINE_FAST_RE =
  /^[\u4e00-\u9fffA-Za-z0-9\s，。！？；：、（）()[\]【】《》“”‘’"'.,;:!?+\-*/=<>≤≥≈≠±×÷·∑∏∫∇∆∂√∞∝°℃%‰′″→←⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉α-ωΑ-ΩΔΣΦΨΩ^_{}|\\~`@#&$—–-]+$/;

/**
 * 判断单行是否为无意义的 PDF 字体映射损坏乱码行
 */
export function isLikelyGarbledLine(line, alreadyDecoded = false) {
  const str = String(line || '');
  const raw = (alreadyDecoded ? str : decodeMathAlphanumerics(str)).trim();
  if (!raw || raw.length <= 2) return false;
  if (CLEAN_LINE_FAST_RE.test(raw)) return false;

  // 若含连续扩展拉丁乱码（如 ÌØÕ÷·½³Ì）且几乎无正常英文元音结构
  if (/[\u00C0-\u00FF]/.test(raw)) {
    const latinMojibake = (raw.match(/[\u00C0-\u00FF]/g) || []).length;
    if (latinMojibake >= 4 && latinMojibake / raw.length > 0.25) {
      return true;
    }
  }

  // 统计可读有效字符（中文、英文字母、数字、常规标点、全系希腊与高等工科数学算子）
  const validMatches =
    raw.match(
      /[\u4e00-\u9fffA-Za-z0-9\s，。！？；：、（）()[\]【】《》“”‘’"'.,;:!?+\-*/=<>≤≥⩽⩾≈≠≡≢±∓×÷·⋅∑∏∫∬∭∮∯∇∆∂√∞∝°℃‰′″⊥∥∠△∼≅∈∉⊂⊃⊆⊇∪∩∧∨∀∃⇒⇔↔→←↑↓⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉α-ωΑ-ΩΔΣΦΨΩμλρστζηθφψω^_{}|\\~`@#&$]/gu
    ) || [];
  const validRatio = validMatches.length / raw.length;

  // 有效字符占比过低（大量方框 □、特殊怪异符号簇）判定为乱码噪声行
  if (raw.length >= 6 && validRatio < 0.42) {
    return true;
  }

  return false;
}

/**
 * 净化文本中的一切潜在乱码字符，同时百分百保留公式、上下标单位与正常中英文
 * @param {string} raw
 * @returns {{ text: string, garbledCharsRemoved: number, garbledLinesRemoved: number }}
 */
export function sanitizeGarbledText(raw) {
  if (!raw || typeof raw !== 'string') {
    return { text: '', garbledCharsRemoved: 0, garbledLinesRemoved: 0 };
  }

  let garbledCharsRemoved = 0;

  // 1. 优先调用科学公式包解码器：必须在清除 PUA 之前执行，确保 Microsoft Symbol 私有区（U+F020–U+F0FF，如 - = ≤ ≥ Δ α）及 U+1D400–U+1D7FF 被精准还原而非误删！
  let s = decodeMathAlphanumerics(raw);

  s = s
    .replace(LONE_SURROGATE_RE, () => {
      garbledCharsRemoved += 1;
      return '';
    })
    .replace(PUA_AND_REPLACEMENT_RE, () => {
      garbledCharsRemoved += 1;
      return '';
    })
    .replace(CONTROL_AND_ZERO_WIDTH_RE, () => {
      garbledCharsRemoved += 1;
      return '';
    });

  // 选择性 NFKC：修复康熙部首（⼀->一、⽔->水、⼒->力）、PDF 连字（ﬁ->fi）与全角数字字母，同时保留 m³、km² 上标
  s = s.replace(SELECTIVE_NFKC_RE, (ch) => {
    // 全角中文标点保持中文形态，不转为英文标点以免破坏排版
    if ('，。！？；：（）【】《》“”‘’、'.includes(ch)) return ch;
    return ch.normalize('NFKC');
  });

  // 清理连续乱码方框（□□□）与 Latin-1 乱码簇（保留 °±·×÷ 正常数学符号）
  s = s
    .replace(/[□■◇◆¤§¨]{3,}/g, (m) => {
      garbledCharsRemoved += m.length;
      return '';
    })
    .replace(LATIN1_MOJIBAKE_RUN_RE, (m) => {
      garbledCharsRemoved += m.length;
      return '';
    });

  const lines = s.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const cleanLines = [];
  let garbledLinesRemoved = 0;

  for (const line of lines) {
    if (isLikelyGarbledLine(line, true)) {
      garbledLinesRemoved += 1;
      continue;
    }
    cleanLines.push(line);
  }

  return {
    text: cleanLines.join('\n'),
    garbledCharsRemoved,
    garbledLinesRemoved
  };
}

// 快速检测是否包含任何需要重度编码清洗的异常字符（排除正常中文全角标点 ！（），：；？ 以避免冗余重度扫描）
const DIRTY_ENCODING_FAST_RE =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00C0-\u00FF\u200B-\u200F\u202A-\u202E\u2060-\u206F\u2E80-\u2FD5\uD800-\uDFFF\uE000-\uFAFF\uFB00-\uFB06\uFEFF\uFF02-\uFF07\uFF0A\uFF0B\uFF0D-\uFF19\uFF1C-\uFF1E\uFF20-\uFF5E\uFFFD-\uFFFF□■◇◆¤§¨]/;

/**
 * 确保讲解句子或题目文本干净可读、无残缺乱码与悬挂符号
 */
export function ensureCleanReadableText(str) {
  if (!str || typeof str !== 'string') return '';
  const text = DIRTY_ENCODING_FAST_RE.test(str) ? sanitizeGarbledText(str).text : str;
  return scrubOcrNoise(text)
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/([，。；：、])[ \t]*\1+/g, '$1')
    .replace(/^[，。；：、,.!?;:]+\s*/, '')
    .trim();
}

/**
 * 自动识别字节流字符编码并无损解码（支持 UTF-8 / GB18030 / GBK / UTF-16LE / UTF-16BE）
 * @param {ArrayBuffer | Uint8Array} input
 * @returns {{ text: string, encoding: string }}
 */
export function decodeBufferSmart(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || 0);
  if (bytes.length === 0) return { text: '', encoding: 'utf-8' };

  // 1. BOM 精确检测
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return {
      text: new TextDecoder('utf-8').decode(bytes.subarray(3)),
      encoding: 'utf-8-bom'
    };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return {
      text: new TextDecoder('utf-16le').decode(bytes.subarray(2)),
      encoding: 'utf-16le'
    };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return {
      text: new TextDecoder('utf-16be').decode(bytes.subarray(2)),
      encoding: 'utf-16be'
    };
  }

  // 2. 无 BOM 的 UTF-16 启发式检测
  if (bytes.length >= 16) {
    let evenZeros = 0;
    let oddZeros = 0;
    const sampleLen = Math.min(bytes.length, 512);
    for (let i = 0; i < sampleLen; i++) {
      if (bytes[i] === 0) {
        if (i % 2 === 0) evenZeros += 1;
        else oddZeros += 1;
      }
    }
    if (oddZeros > sampleLen * 0.3 && evenZeros < sampleLen * 0.05) {
      return { text: new TextDecoder('utf-16le').decode(bytes), encoding: 'utf-16le' };
    }
    if (evenZeros > sampleLen * 0.3 && oddZeros < sampleLen * 0.05) {
      return { text: new TextDecoder('utf-16be').decode(bytes), encoding: 'utf-16be' };
    }
  }

  // 3. 严格模式尝试 UTF-8；一旦遇到非法字节序列立即自动切换为国家标准 GB18030（兼容 GBK / GB2312）
  try {
    const utf8Text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text: utf8Text, encoding: 'utf-8' };
  } catch {
    try {
      const gbText = new TextDecoder('gb18030', { fatal: false }).decode(bytes);
      return { text: gbText, encoding: 'gb18030' };
    } catch {
      const fallback = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      return { text: fallback, encoding: 'utf-8-fallback' };
    }
  }
}

/**
 * 零依赖解析 Word (.docx) 文档正文与表格文本
 * @param {ArrayBuffer} arrayBuffer
 * @returns {Promise<string>}
 */
export async function extractDocxText(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // 查找 ZIP End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  const minSearch = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minSearch; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('无法识别该 .docx 文件结构（请确认为标准 Word .docx 格式，而非旧版二进制 .doc）');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  let ptr = cdOffset;
  let docEntry = null;

  for (let i = 0; i < totalEntries && ptr + 46 <= bytes.length; i++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const name = new TextDecoder('utf-8').decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    if (name === 'word/document.xml') {
      docEntry = { method, compSize, localHeaderOffset };
      break;
    }
    ptr += 46 + nameLen + extraLen + commentLen;
  }

  if (!docEntry) {
    throw new Error('该 .docx 文件未包含正文内容（word/document.xml）');
  }

  const lh = docEntry.localHeaderOffset;
  if (view.getUint32(lh, true) !== 0x04034b50) {
    throw new Error('.docx 内部压缩头损坏');
  }
  const lNameLen = view.getUint16(lh + 26, true);
  const lExtraLen = view.getUint16(lh + 28, true);
  const dataStart = lh + 30 + lNameLen + lExtraLen;
  const compSlice = bytes.subarray(dataStart, dataStart + docEntry.compSize);

  let xmlBytes;
  if (docEntry.method === 0) {
    xmlBytes = compSlice;
  } else if (docEntry.method === 8) {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(compSlice);
    writer.close();
    const reader = ds.readable.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
    xmlBytes = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      xmlBytes.set(c, off);
      off += c.length;
    }
  } else {
    throw new Error(`暂不支持该 .docx 压缩算法（method=${docEntry.method}）`);
  }

  const xml = new TextDecoder('utf-8').decode(xmlBytes);

  const stripTags = (frag) => String(frag || '').replace(/<[^>]+>/g, '').trim();

  // 剔除 mc:Fallback 兼容副本（防止 Word/WPS 文本框与公式在同一处重复出现两次）
  let preXml = xml.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '');

  // 还原 Word 分页符为标准页码锚点，保障长篇 Word 讲义/教材也能逐页追踪覆盖率
  let docxPage = 1;
  preXml = `--- 第 1 页 ---\n` + preXml.replace(
    /<w:br[^>]*w:type="page"[^>]*\/>|<w:lastRenderedPageBreak[^>]*\/>/g,
    () => `\n--- 第 ${++docxPage} 页 ---\n`
  );

  // 保留 Word 自动编号标题样式（Heading 1 / 标题 1 / outlineLvl=0 -> # ；Heading 2 / 标题 2 / outlineLvl=1 -> ## ）
  preXml = preXml.replace(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g, (full, inner) => {
    const pPr = (inner.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || [''])[0];
    if (!pPr) return full;
    const styleVal = (pPr.match(/<w:pStyle[^>]*w:val="([^"]+)"/) || [])[1] || '';
    const outLvl = (pPr.match(/<w:outlineLvl[^>]*w:val="(\d+)"/) || [])[1];
    if (/^(?:Heading1|1|标题\s*1|heading\s*1)$/i.test(styleVal) || outLvl === '0') {
      return full.replace(/<w:p\b[^>]*>/, '<w:p># ');
    }
    if (/^(?:Heading2|2|标题\s*2|heading\s*2)$/i.test(styleVal) || outLvl === '1') {
      return full.replace(/<w:p\b[^>]*>/, '<w:p>## ');
    }
    return full;
  });

  // 先将 Word Office MathML (OMML) 上下标、分式与根式还原为标准科学公式表达
  const ommlRestored = preXml
    .replace(
      /<m:sSubSup>[\s\S]*?<m:e>([\s\S]*?)<\/m:e>[\s\S]*?<m:sub>([\s\S]*?)<\/m:sub>[\s\S]*?<m:sup>([\s\S]*?)<\/m:sup>[\s\S]*?<\/m:sSubSup>/g,
      (_, base, sub, sup) => `${stripTags(base)}_{${stripTags(sub)}}^{${stripTags(sup)}}`
    )
    .replace(
      /<m:sSup>[\s\S]*?<m:e>([\s\S]*?)<\/m:e>[\s\S]*?<m:sup>([\s\S]*?)<\/m:sup>[\s\S]*?<\/m:sSup>/g,
      (_, base, sup) => `${stripTags(base)}^{${stripTags(sup)}}`
    )
    .replace(
      /<m:sSub>[\s\S]*?<m:e>([\s\S]*?)<\/m:e>[\s\S]*?<m:sub>([\s\S]*?)<\/m:sub>[\s\S]*?<\/m:sSub>/g,
      (_, base, sub) => `${stripTags(base)}_{${stripTags(sub)}}`
    )
    .replace(
      /<m:f>[\s\S]*?<m:num>([\s\S]*?)<\/m:num>[\s\S]*?<m:den>([\s\S]*?)<\/m:den>[\s\S]*?<\/m:f>/g,
      (_, num, den) => `(${stripTags(num)})/(${stripTags(den)})`
    )
    .replace(
      /<m:rad>[\s\S]*?<m:e>([\s\S]*?)<\/m:e>[\s\S]*?<\/m:rad>/g,
      (_, expr) => `√(${stripTags(expr)})`
    );

  // 将 Word 段落、换行、制表符与表格单元格还原为结构化纯文本
  const text = ommlRestored
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<w:tab[^>]*\/>/g, '  ')
    .replace(/<\/w:tc>/g, ' ｜ ')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)));

  return decodeMathAlphanumerics(text);
}

/** 常见合法大写缩写白名单（不当作 OCR 噪声剔除） */
const KEEP_ACRONYMS = new Set(
  (
    'DFT FFT IFFT IIR FIR DSP LTI ROC DEM GIS GPS PMP PMF IUH SCS CN API CPU GPU RAM ROM TCP UDP HTTP DNS SQL PID LQR LQG MIMO SISO ' +
    'PLC CAD CAE FEM FVM CFD NMR PCR DNA RNA ATP PH BOD COD DO TOC EDTA UV IR AC DC RC RL RLC LC PWM ADC DAC FPGA VHDL ' +
    'AI ML CNN RNN GAN BERT LSTM SVM KNN PCA SGD ReLU HEC HMS SWMM SWAT TOPMODEL VIC MIKE GB ISO IEEE OSI ASCII ' +
    'NPV IRR NAV NFV BCR MARR ROI ROE PVC CI CO'
  ).split(/\s+/)
);

/**
 * 剔除 OCR 误识别产生的英文字母噪声串（如 "EE EL EE RITE TRY Tre 156"、"IFVVTTC ITV RC"）、
 * 幻灯片项目符号伪影（"Ø 埋深越浅"、"» "）、断裂水印网址（"一 http://. org///"）与冒号误识（":="）。
 */
const stripTokenPunct = (tk) =>
  String(tk || '').replace(/^[|"“”'‘’([{/\\—–-]+|[|"“”'‘’.,;:!?\])}/\\—–-]+$/g, '');

const isNoisyMixedCapWord = (core) =>
  /^[A-Za-z]{2,10}$/.test(core) &&
  !KEEP_ACRONYMS.has(core) &&
  !KEEP_ACRONYMS.has(core.toUpperCase()) &&
  // 全大写词（PPO, TAN, IFVVTTC, ITV, ESTS）或无规律大小写混杂词（TrC, CooNAN）
  (/^[A-Z]{2,10}$/.test(core) || /[a-z][A-Z]/.test(core));

const WINGDINGS_BULLET_CHAR_RE = /[Øø»«›‹¤¨¬®©]/;
const OCR_TAIL_SUSPECT_CHAR_RE = /[A-Za-z=~\\{}"—]/;

function scrubSingleLineOcrNoise(line) {
  if (!line) return '';
  let base = line;

  // 1. 剥离扫描版权页常见的乱码 ISBN 串（如 "9 I7g7040Ie217230>"）
  if (base.includes('9') && /[0-9A-Za-z]{8}/.test(base)) {
    base = base.replace(/\b[A-Z]?[ \t]*9[ \t]*[I1l7][0-9A-Za-z]{8,}>?/g, ' ');
  }

  // 2. 剥离 OCR 断裂水印网址（如 "一 http://. org///地下水..."、"http://www. xxx. com/"）— 仅含 http 时触发，杜绝可选前缀全局回溯
  if (base.includes('http') || base.includes('HTTP')) {
    base = base.replace(
      /(?:(?:^|[ \t，。；])[一—–\-• \t]*)?https?:\/\/(?:[ \t]*[A-Za-z0-9._-]+)*[ \t]*(?:\.(?:org|com|cn|net|edu|gov))?[ \t]*\/+/gi,
      (m) => (/^[ \t，。；]/.test(m) && !/^[ \t]/.test(m) ? m[0] : '')
    );
  }

  // 3. 剥离行首或选项前缀后的 Wingdings 项目符号误识字符（如 "Ø 埋深越浅"、"C. Ø 埋深越浅"、"» "）
  if (WINGDINGS_BULLET_CHAR_RE.test(base)) {
    base = base.replace(
      /^([A-D]\.[ \t]+|\d+[.、][ \t]+)?[Øø»«›‹¤¨¬®©]+[ \t.、]*/g,
      (_, prefix) => prefix || ''
    );
  }

  // 4. 修复中文冒号被 OCR 误识为 ":=" 或 ": ="（如 "根据泉的出露原因 := 接触带泉" -> "根据泉的出露原因：接触带泉"）
  if (base.includes(':') && base.includes('=')) {
    base = base.replace(/([\u4e00-\u9fff）)])[ \t]*:[ \t]*=[ \t]*(?=[\u4e00-\u9fff（(])/g, '$1：');
  }

  // 4.2 修复扫描教材典型行内乱码、单位角标失真与插图坐标串入失真
  if (
    /[#$%&*|?]|[Ss]00|[<>≤≥=][ \t]*O|[一二三上丨]{4}|外|[Pp][ \t]*[:：][ \t]*[一—–-]|净[ \t]*\d{3,6}/.test(
      base
    )
  ) {
    base = base
      // 修复物理单位中上标 ² / ³ 被 OCR 误识为 ?（如 "15.0 kN/m?" -> "15.0 kN/m²", "kg/m?" -> "kg/m³"）
      .replace(
        /\b((?:kN|MN|N|Pa|kPa|MPa|W|kW|J|kJ)\s*\/\s*(?:m|cm|mm))\?(?![A-Za-z0-9])/g,
        '$1²'
      )
      .replace(/\b((?:kg|g|t)\s*\/\s*(?:m|cm))\?(?![A-Za-z0-9])/g, '$1³')
      .replace(/(\d[ \t]*(?:m|cm|mm|km))\?(?=[ \t，,。；;）)/]|$)/g, '$1²')
      // 剔除夹在中文与数字之间的 #% / %# / & 乱码噪点（如 "第一年#% P1000 万元"，严禁误删 LaTeX 公式定界符 $ 与 Markdown 星号 *！）
      .replace(/([\u4e00-\u9fff])[ \t]*[#%&]{1,3}[ \t]*(?:[A-Za-z][ \t]*)?(?=\d)/g, '$1 ')
      // 修复扫描插图箭头标签串入投资金额（如 "第二年投资 P: 一 600 Te 万元" -> "第二年投资 600 万元"）
      .replace(
        /[Pp][ \t]*[:：][ \t]*[一—–-]+[ \t]*(\d+(?:\.\d+)?)[ \t]*(?:[Tt][Ee][ \t]*)?(?=万元|元)/g,
        '$1 '
      )
      // 修复扫描插图数值插入专有名词中间（如 "净10007 元现值" -> "净现值"）
      .replace(/净[ \t]*\d{3,6}[ \t]*元?[ \t]*现值/g, '净现值')
      // 剔除夹在两个汉字中间的孤立竖线（如 "忽略不| 计" -> "忽略不计"）
      .replace(/([\u4e00-\u9fff])[ \t]*\|[ \t]*(?=[\u4e00-\u9fff])/g, '$1')
      // 剔除表格虚线/扫描折线被误识成的连续“一二二一上一了”伪汉字串（如 "正常运行期为一二二一上一了 25 年" -> "正常运行期为 25 年"）
      .replace(/([为是共达约至])[ \t]*[一二三上丨]{4,}了?[ \t]*(?=\d)/g, '$1 ')
      // 修复金额/物理量旁串入的 S00 噪点或单独 500 误识为 S00（如 "40 S00 万元" -> "40 万元"；单独 "S00 万元" -> "500 万元"）
      .replace(/(?:(\d+)[ \t]+)?[Ss]00(?=[ \t]*(?:万元|元|km|m|kg|g|t|h|s|年|%))/g, (_, lead) =>
        lead ? lead : '500'
      )
      // 修复比较式中数字 0 被误识为大写字母 O（如 "NPV<O" / "D(X)>O" -> "NPV < 0"）
      .replace(/\b([A-Za-z][A-Za-z0-9_()]*)[ \t]*([<>≤≥=])[ \t]*O(?![A-Za-z0-9])/g, '$1 $2 0')
      // 修复折现率/利率百分号 % 被误识为 "外" 且 "=" 被误识为 "m"（如 "基准折现率 im 8 外" -> "基准折现率 i = 8%"）
      .replace(
        /((?:折现率|收益率|利率|贴现率|税率|增长率)[^，。；\n]{0,8}?)\b([iIrR])[mM][ \t]*(\d+(?:\.\d+)?)[ \t]*外/g,
        '$1$2 = $3%'
      )
      .replace(
        /((?:折现率|收益率|利率|贴现率|税率|增长率)[^，。；\n]{0,12}?\d+(?:\.\d+)?)[ \t]*外(?=[，,。；;）)\s]|$)/g,
        '$1%'
      );
  }

  // 4.3 修复扫描工科教材高频形近错别字与希腊系数符号失真（动量校正系数 8->β、动能校正系数 a->α、局部阻力系数 ¢->ζ、代人->代入、率流->紊流、镇壤->镇墩）
  if (/[人率卉泡盖壤¢«]|因和|(?:校正|修正)系数/.test(base)) {
    base = base
      .replace(/代人(?=上式|下式|公式|方程|关系式|式|得|计算|求解|整理|其中)/g, '代入')
      .replace(/([可并需应再又故则])引人/g, '$1引入')
      .replace(/层流([和与及、])率流/g, '层流$1紊流')
      .replace(/纸形薄壁[卉堰]/g, '矩形薄壁堰')
      .replace(/薄壁卉/g, '薄壁堰')
      .replace(/泡没(?=系数|出流|水跃|度|条件)/g, '淹没')
      .replace(/高盖(?=为|是|[ \t]*[=A-Za-z0-9Δ])/g, '高差')
      .replace(/镇壤/g, '镇墩')
      .replace(/因和(?=孔口|管嘴|管道|渠道|水流|液体)/g, '因为')
      .replace(/(动量(?:校正|修正)系数)[ \t]*8(?=[ \t]*[(（，,。；=为是]|$)/g, '$1 β')
      .replace(/(动能(?:校正|修正)系数)[ \t]*[a4](?=[ \t]*[(（，,。；=为是]|$)/g, '$1 α')
      .replace(/¢(?=[ \t]*为[^，。；\n]{0,10}(?:水头损失|局部阻力)系数)/g, 'ζ')
      .replace(/((?:局部水头损失|局部阻力)系数)[ \t]*¢/g, '$1 ζ')
      .replace(/(流速)[ \t]*«(?=[ \t]*的)/g, '$1 u');
  }

  // 收紧中文标点前多余的 OCR 空格（如 "因为 ,总流的..." -> "因为，总流的..."）
  if (/[ \t][，。；：！？]|[ \t],[\u4e00-\u9fff]/.test(base)) {
    base = base
      .replace(/[ \t]+([，。；：！？])/g, '$1')
      .replace(/([\u4e00-\u9fff])[ \t]*,[ \t]*(?=[\u4e00-\u9fff])/g, '$1，');
  }

  // 4.5 修复 PDF 双层分式分母掉入下一行中文词中间的典型错位（如 "令 F = XY ，则称随n_1 n_2机变量F" -> "令 F = (X/n_1)/(Y/n_2)，则称随机变量 F"）及粘连页码（"性质 P87-88若" -> "性质：若"）
  if (base.includes('机变量') || base.includes('由度')) {
    base = base
      .replace(
        /令[ \t]*F[ \t]*=[ \t]*XY[ \t]*([，,][ \t]*则称)随[ \t]*n_?1[ \t]+n_?2[ \t]*机变量/g,
        '令 F = (X/n_1)/(Y/n_2)$1随机变量'
      )
      .replace(/随[ \t]*(?:[A-Za-z]_?\d+[ \t]*)+机变量/g, '随机变量')
      .replace(/自[ \t]*(?:[A-Za-z]_?\d+[ \t]*)+由度/g, '自由度');
  }
  if (/[Pp]\d{2,3}/.test(base)) {
    base = base.replace(/([\u4e00-\u9fff])[ \t]+[Pp]\d{1,3}(?:[-~～]\d{1,3})?[ \t]*(?=[\u4e00-\u9fff])/g, '$1：');
  }

  // 4.8 剥离句首混入的 OCR 图表竖线网格/伪公式前缀（如 "Ee \ los1,00e 办 hy 1\ [>c2 | ADDL A | || || | |4 ( | Faxrhox40xao < 0 适合水文变量吗？"）
  if (base.includes('|') && /(?:\|[ \t]*){2,}/.test(base)) {
    const cleanTailMatch = base.match(
      /^(?:.*(?:\|[ \t]*){2,}[^？。！\n]*?)(?:[A-Za-z]{2,}\d+[A-Za-z]+[ \t]*[<>≤≥=][ \t]*\d+[ \t]*)?([\u4e00-\u9fff][\u4e00-\u9fff0-9A-Za-z，、（）() -]{3,}[？。！]?)$/
    );
    if (cleanTailMatch && (cleanTailMatch[1].match(/[\u4e00-\u9fff]/g) || []).length >= 4) {
      base = cleanTailMatch[1].trim();
    }
  }

  // 5. 零回溯 O(N) 检测分号/逗号后的纯 OCR 示意图乱码尾巴（如 '露的泉；RS {Oly "3 =X_7 Nid和"NE' 或 '..., a ; —EN'）
  if (!/[。！？!?]$/.test(base) && OCR_TAIL_SUSPECT_CHAR_RE.test(base)) {
    const lastSep = Math.max(
      base.lastIndexOf('；'),
      base.lastIndexOf(';'),
      base.lastIndexOf('，'),
      base.lastIndexOf(',')
    );
    if (lastSep >= 2 && base.length - lastSep - 1 >= 4) {
      const tail = base.slice(lastSep + 1).trim();
      if (tail.length >= 4 && !/[。！？!?]/.test(tail)) {
        const tailCjk = (tail.match(/[\u4e00-\u9fff]/g) || []).length;
        if (tailCjk <= 2 && /[\u4e00-\u9fff]/.test(base.slice(0, lastSep)) && isBrokenSymbolSoupOrNoise(tail)) {
          base = base.slice(0, lastSep).trim();
        }
      }
    }
  }

  if (!/[A-Za-z]{2,10}[^\u4e00-\u9fff\n]{0,3}[ \t]+[A-Za-z0-9]/.test(base)) {
    return base.replace(/[ \t]{2,}/g, ' ').replace(/[，,；;]+[ \t]*$/, '').trim();
  }

  const tokens = base.split(
    /([ \t，。；：、（）()]+|(?<=[\u4e00-\u9fff])(?=[A-Za-z])|(?<=[A-Za-z])(?=[\u4e00-\u9fff]))/
  );
  const out = [];
  let i = 0;
  const isTitleWord = (tk) => {
    const core = stripTokenPunct(tk);
    return (
      /^[A-Z][A-Za-z]{1,9}$/.test(core) &&
      !KEEP_ACRONYMS.has(core) &&
      !KEEP_ACRONYMS.has(core.toUpperCase())
    );
  };

  while (i < tokens.length) {
    const t = tokens[i];
    if (!t) {
      i++;
      continue;
    }
    if (isTitleWord(t)) {
      let j = i;
      let count = 0;
      let noisyCapCount = 0;
      let allNoisyCap = true;
      while (j < tokens.length) {
        const tk = tokens[j];
        if (/^[ \t]+$/.test(tk)) {
          j++;
          continue;
        }
        const core = stripTokenPunct(tk);
        if (isTitleWord(tk) || isNoisyMixedCapWord(core)) {
          count++;
          if (isNoisyMixedCapWord(core)) noisyCapCount++;
          else allNoisyCap = false;
          j++;
        } else if (
          // 当已确认前面有 >=2 个全大写乱码词（如 "IFVVTTC ITV"）且紧跟句尾孤立 2-3 字母全大写词（如 "RC" / "EN"）时一并清除
          noisyCapCount >= 2 &&
          /^[A-Z]{2,3}$/.test(core) &&
          j >= tokens.length - 2
        ) {
          count++;
          noisyCapCount++;
          j++;
        } else {
          break;
        }
      }
      if (count >= 3 || (count >= 2 && allNoisyCap)) {
        let k = j;
        while (k < tokens.length && /^[ \t]+$/.test(tokens[k])) k++;
        if (k < tokens.length && /^\[?\d{1,4}\]?[.|]?$/.test(tokens[k])) j = k + 1;
        i = j;
        continue;
      }
    }
    out.push(t);
    i++;
  }
  return out
    .join('')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[，,；;]+[ \t]*$/, '')
    .trimEnd();
}

export function scrubOcrNoise(str) {
  if (!str || typeof str !== 'string') return '';
  if (!str.includes('\n')) return scrubSingleLineOcrNoise(str);
  return str
    .split('\n')
    .map((ln) => (ln.trim() ? scrubSingleLineOcrNoise(ln) : ''))
    .join('\n');
}

/**
 * 清洗章节/小节标题：去除 OCR 首尾噪声（"TrC PPO|"、"TAN. 1"、"第四章降水 30"、"一——一"、":="），保留合法缩写与公式符号
 */
export function cleanHeadingTitle(title) {
  let s = scrubOcrNoise(String(title || ''))
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[Øø»«›‹•●▪◆]+\s*/, '')
    .replace(/^(?:一\s*[—–-]{1,4}\s*一)+[、.\s]*/, '')
    .trim();

  // 清除章/节前缀（含 "3.6 “实际液体..."、"第十章““洪水波"）与标题词之间误识出的引号/竖线/波浪号噪点
  s = s.replace(
    /^((?:第\s*[一二三四五六七八九十百零0-9]+\s*[章节篇讲部]|§?\s*\d{1,2}(?:[.-]\d{1,2})+))\s*[“”"''‘’`|~～]+[\s“”"''‘’`|~～]*/,
    '$1 '
  );
  // 若首部存在未闭合的孤立引号/竖线/波浪号噪点（如 `“静水压强及其特性`、`”明渠水流`），安全剥离
  if (/^[“”"''‘’`|~～]+/.test(s)) {
    const rest = s.replace(/^[“”"''‘’`|~～\s]+/, '');
    if (!/[”"’']/.test(rest) || /^[”’]/.test(s)) {
      s = rest;
    }
  }

  for (let guard = 0; guard < 6; guard++) {
    const before = s;
    s = s
      // 尾部残缺括号页码或标点噪声（如 `ee， [59`、`[59`、`|`、`~`）
      .replace(/(?:[，,、；;：:\s]+)?\[[0-9A-Za-z\s]{1,6}\]?\s*$/, '')
      .replace(/\s*[|丨¦~～]+\s*$/, '')
      // 汉字之后残留的孤立 o/oo/e/ee/l/I 等 OCR 圆点噪声及其后的标点/数字
      .replace(/([\u4e00-\u9fff）)》])\s*(?:[oO0eEIl|·.,，~～]{1,4})(?:\s*\[?\d{1,4}\]?)?\s*$/, '$1')
      // 汉字（含“第X章”）之后残留的 1~2 个短拉丁噪声词（如 `Lem B`、`Ld ~`、`: A`、`TAN. 1`、`TrC`），保留合法大写缩写
      .replace(
        /([\u4e00-\u9fff）)》])[\s:：]+([A-Za-z]{1,6})(?:\s+([A-Za-z]{1,3}))?[.|,~～]?(?:\s+\d{1,4})?\s*$/,
        (m, c, w1, w2) => {
          const keep1 = KEEP_ACRONYMS.has(w1) || KEEP_ACRONYMS.has(w1.toUpperCase());
          const keep2 = !w2 || KEEP_ACRONYMS.has(w2) || KEEP_ACRONYMS.has(w2.toUpperCase());
          return keep1 && keep2 && !w2 ? m : c;
        }
      )
      // 汉字之后残留的尾部页码数字（如 `第四章降水 30`、`学习方法建议 1`，绝不影响 `专题1` 紧贴或 `第1章`）
      .replace(/([\u4e00-\u9fff）)》])\s+\d{1,5}(?:\s+\d{1,4})?\s*$/, '$1')
      .replace(/\s*[—–\-_.·]{2,}\s*\d*\s*$/, '')
      .replace(/[，,、；;：:=~～]+$/, '')
      .trim();
    if (s === before) break;
  }
  return s;
}
