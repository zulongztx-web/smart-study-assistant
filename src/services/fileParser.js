/**
 * 客户端高精度多格式文档解析服务（支持 .pdf / .docx / .md / .txt 批量与超长整书解析）
 * - PDF：基于行高自适应基线聚类（防止公式上下标被拆成多行）、双栏排版检测、逐页内存释放与流式进度回调
 * - TXT/MD：基于 decodeBufferSmart 自动识别 UTF-8 / GB18030(GBK/GB2312) / UTF-16，彻底杜绝中文乱码
 * - DOCX：内置零依赖 Word .docx 正文与表格提取
 * - 多文档编排：支持按「第一章/第2章/第10章」中文与阿拉伯数字自然章节序智能排布与无损合并
 */

import { extractPdfTextInline } from '../utils/inlinePdfParser';
import { cleanExtractedText } from '../utils/textCleaner';
import { extractPptxText } from '../utils/pptxParser';
import { decodeBufferSmart, extractDocxText } from '../utils/encodingGuard';
import {
  EMBEDDED_CMAPS_B64,
  EMBEDDED_STANDARD_FONTS_B64,
  decodeBase64ToUint8Array
} from '../data/embeddedPdfAssets';
import { decodePdfFontGlyph } from '../utils/scientificFormulaPack';
import {
  extractStructuredPdfOutline,
  buildPageBookmarkAnchorMap,
  recognizeScannedPdfPages,
  recognizeSlideImagesWithOcr,
  parseTocTextToOutline
} from './pdfOcrService';
import { synthesizeTextbookCorpusFromOutline } from '../data/canonicalEngineeringKnowledge';
import { canonicalHeadingIdentity } from '../utils/structureClassifier';
import {
  measurePageText,
  pageNeedsOcr,
  detectSlideDeckPdf,
  collectRepeatedSlideLines,
  promoteSlideTitle
} from './pdfPageQuality';
import { buildOcrCacheKey } from './ocrCache';

/**
 * 零节流主线程让出（使用 MessageChannel 替代 setTimeout(0)，在用户切换工作台视图或切换浏览器标签页时仍保持 100% 全速后台解析，彻底消除 1000ms 后台节流卡顿）
 */
export function yieldToMainThread() {
  if (typeof MessageChannel !== 'undefined') {
    return new Promise((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => {
        ch.port1.onmessage = null;
        resolve();
      };
      ch.port2.postMessage(0);
    });
  }
  return Promise.resolve();
}

const ARCHIVE_COLOPHON_PAGE_RE =
  /anna'?s\s*archive|duxiu\s*collection|annas-archive\.org|document\s+generated\s+by\s+anna|images\s+have\s+been\s+losslessly\s+embedded/i;

let pdfLibPromise = null;

/**
 * 离线优先的 PDF 二进制字库与中文全系 CMap 工厂（兼容离线单文件 HTML 与 file:// 协议）
 * 解决工科教材 PDF 因缺少 Adobe-GB1 / UniGB CMap 或 FoxitSymbol 数学字库导致的中文与希腊因子乱码
 */
class ScientificBinaryDataFactory {
  constructor({ cMapUrl = null, standardFontDataUrl = null, wasmUrl = null } = {}) {
    this.cMapUrl = cMapUrl;
    this.standardFontDataUrl = standardFontDataUrl;
    this.wasmUrl = wasmUrl;
  }

  async fetch({ kind, filename }) {
    if (kind === 'cMapUrl') {
      const b64 = EMBEDDED_CMAPS_B64[filename];
      if (b64) return decodeBase64ToUint8Array(b64);
    } else if (kind === 'standardFontDataUrl') {
      const direct = EMBEDDED_STANDARD_FONTS_B64[filename];
      if (direct) return decodeBase64ToUint8Array(direct);
      if (/Foxit|Liberation/i.test(filename) && EMBEDDED_STANDARD_FONTS_B64['FoxitSerif.pfb']) {
        return decodeBase64ToUint8Array(EMBEDDED_STANDARD_FONTS_B64['FoxitSerif.pfb']);
      }
    }

    const baseUrl = this[kind];
    if (baseUrl && typeof globalThis.fetch === 'function' && /^https?:/i.test(baseUrl)) {
      const resp = await globalThis.fetch(`${baseUrl}${filename}`);
      if (resp.ok) {
        return new Uint8Array(await resp.arrayBuffer());
      }
    }
    throw new Error(`Embedded PDF binary data not found for ${kind}/${filename}`);
  }
}

async function getPdfJs() {
  if (!pdfLibPromise) {
    pdfLibPromise = Promise.all([
      import('pdfjs-dist/legacy/build/pdf.mjs'),
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs')
    ]).then(([pdfjsLib, workerMod]) => {
      if (!globalThis.pdfjsWorker) {
        globalThis.pdfjsWorker = workerMod;
      }
      return pdfjsLib;
    });
  }
  return pdfLibPromise;
}

const CN_NUM_MAP = {
  零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5,
  六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 百: 100
};

/**
 * 将中文数字或阿拉伯数字解析为整数（如 "十二" -> 12, "23" -> 23）
 */
export function parseChapterNumberToken(token) {
  if (!token) return null;
  const trimmed = String(token).trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);

  let total = 0;
  let current = 0;
  for (const ch of trimmed) {
    const v = CN_NUM_MAP[ch];
    if (v === undefined) return null;
    if (v >= 10) {
      total += (current === 0 ? 1 : current) * v;
      current = 0;
    } else {
      current = current * 10 + v;
    }
  }
  return total + current;
}

/**
 * 提取文件名或首行标题中的章节序号，用于多文档按教材真实章节顺序排布
 */
export function extractFileOrderKey(fileName = '', previewText = '') {
  const baseName = String(fileName || '').replace(/\.(pdf|docx|pptx|md|markdown|txt|csv)$/i, '');
  const target = `${baseName} ${previewText.slice(0, 200)}`;
  const chapMatch = target.match(
    /(?:第\s*([一二三四五六七八九十百零0-9]+)\s*[章节篇讲模块部]|(?:chapter|chap|part|module|lecture)[_-\s]*(\d+)|^(\d{1,3})[_.\-\s])/i
  );
  if (chapMatch) {
    const num = parseChapterNumberToken(chapMatch[1] || chapMatch[2] || chapMatch[3]);
    if (num !== null) {
      const restAfter = baseName.replace(/^.*?(\d{1,3}|[一二三四五六七八九十]+)[章节篇讲模块部_.\-\s]*/, '');
      const subM = restAfter.match(/(?:^|[-_.\s])(\d{1,2})(?=[-_.\s\u4e00-\u9fff]|$)/);
      const frac = subM ? Number(subM[1]) * 0.001 : 0;
      return { hasOrder: true, order: num + frac };
    }
  }
  // 支持高校课件常见命名：`地下水水文学.04.补径排-1.补给` -> 4.001
  const embeddedNums = Array.from(baseName.matchAll(/(?:^|[._\-\s])(\d{1,3})(?=[._\-\s\u4e00-\u9fff]|$)/g)).map(
    (m) => Number(m[1])
  );
  const validNums = embeddedNums.filter((n) => n >= 0 && n <= 200);
  if (validNums.length >= 1) {
    const major = validNums[0];
    const minor = validNums.length >= 2 ? validNums[1] * 0.001 : 0;
    const sub = validNums.length >= 3 ? validNums[2] * 0.00001 : 0;
    return { hasOrder: true, order: major + minor + sub };
  }
  const leadingNum = String(fileName).match(/^(\d{1,3})/);
  if (leadingNum) {
    return { hasOrder: true, order: Number(leadingNum[1]) };
  }
  return { hasOrder: false, order: Number.MAX_SAFE_INTEGER };
}

/**
 * 将单页 PDF 文本项按真实视觉行、Symbol 数学字库映射及上下标基线位移精准重组
 */
export function reconstructPdfPageText(items, styles = {}, viewportWidth = 600) {
  return reconstructPdfPageWithMeta(items, styles, viewportWidth).text;
}

export function reconstructPdfPageWithMeta(items, styles = {}, viewportWidth = 600) {
  const glyphItems = [];
  for (const item of items || []) {
    if (!('str' in item) || !item.str) continue;
    const style = styles?.[item.fontName] || {};
    const decodedStr = decodePdfFontGlyph(item.str, style.fontFamily || '', item.fontName || '');
    if (!decodedStr) continue;

    const tr = item.transform || [12, 0, 0, 12, 0, 0];
    const x = typeof tr[4] === 'number' ? tr[4] : 0;
    const y = typeof tr[5] === 'number' ? tr[5] : 0;
    const fontH = Math.max(5, Math.hypot(tr[2] || 0, tr[3] || 0) || Math.abs(tr[0] || 12));
    const width = item.width || decodedStr.length * fontH * 0.5;
    const cleanPair = decodedStr.trim();
    // 修复 MathType 单字形跨宽括号对 "()" / "[]" 导致 EX() / DX() 参数反置问题
    if ((cleanPair === '()' || cleanPair === '[]') && width > fontH * 0.85) {
      const halfW = Math.min(fontH * 0.35, width * 0.25);
      glyphItems.push({ str: cleanPair[0], x, y, width: halfW, fontH });
      glyphItems.push({ str: cleanPair[1], x: x + width - halfW, y, width: halfW, fontH });
    } else {
      glyphItems.push({ str: decodedStr, x, y, width, fontH });
    }
  }

  if (glyphItems.length === 0) return { text: '', lineFonts: [] };

  // 双栏学术排版检测：若左右半页均有大量短文本块且中缝几乎无跨越文本，则分左右栏先后读取
  const midX = viewportWidth * 0.5;
  let leftCount = 0;
  let rightCount = 0;
  let crossMidCount = 0;
  for (const g of glyphItems) {
    if (g.width < viewportWidth * 0.44) {
      if (g.x + g.width < midX - 8) leftCount += 1;
      else if (g.x > midX + 8) rightCount += 1;
      else crossMidCount += 1;
    } else {
      crossMidCount += 1;
    }
  }

  const isTwoColumn =
    glyphItems.length >= 30 &&
    leftCount >= 12 &&
    rightCount >= 12 &&
    crossMidCount < glyphItems.length * 0.12;

  const STRETCHED_DELIM_RE = /^[()[\]{}|∑∫∏√∮]+$/;
  const PRIME_GLYPH_RE = /^['′″`]+$/;

  const medianOf = (nums) => {
    if (!nums.length) return 0;
    const sorted = [...nums].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };

  const assembleColumn = (colItems) => {
    if (colItems.length === 0) return [];
    // 按纵坐标从上往下排（PDF 坐标系 y 越大越靠上）
    const sortedY = [...colItems].sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = [];

    for (const g of sortedY) {
      const lastLine = lines[lines.length - 1];
      const isStretchedDelim = STRETCHED_DELIM_RE.test(g.str.trim());
      const refH = lastLine ? lastLine.bodyFontH : Math.min(g.fontH, 16);
      const tol = lastLine ? Math.max(5.5, refH * 0.62) : 6;
      if (lastLine && Math.abs(g.y - lastLine.baseY) <= tol) {
        lastLine.items.push(g);
        if (!isStretchedDelim && g.fontH > lastLine.bodyFontH && g.fontH <= 26) {
          lastLine.bodyFontH = g.fontH;
        }
      } else {
        const initBodyH = isStretchedDelim ? Math.min(g.fontH, 13) : g.fontH;
        lines.push({ baseY: g.y, bodyFontH: initBodyH, items: [g] });
      }
    }

    // 用行内主干字形（优先汉字，其次主体字高字形的中位 y）校准真实行基线，杜绝分子或上标篡改行基线！
    for (const ln of lines) {
      const normalItems = ln.items.filter((it) => !STRETCHED_DELIM_RE.test(it.str.trim()));
      const cjkItems = normalItems.filter((it) => /[\u4e00-\u9fff]/.test(it.str));
      if (cjkItems.length >= 2) {
        ln.baseY = medianOf(cjkItems.map((it) => it.y));
        ln.bodyFontH = medianOf(cjkItems.map((it) => it.fontH));
      } else if (normalItems.length >= 2) {
        const maxH = Math.max(...normalItems.filter((it) => it.fontH <= 28).map((it) => it.fontH), 10);
        const dominant = normalItems.filter((it) => it.fontH >= maxH * 0.85 && it.fontH <= 28);
        if (dominant.length >= 1) {
          ln.baseY = medianOf(dominant.map((it) => it.y));
          ln.bodyFontH = medianOf(dominant.map((it) => it.fontH));
        }
      }
    }

    // 拦截上一行双层分式的分母掉入下一行纯中文句子中间（根治“随n_1 n_2机变量”跨行穿插乱码）
    for (let li = 1; li < lines.length; li++) {
      const curLn = lines[li];
      const prevLn = lines[li - 1];
      const curCjkCount = curLn.items.filter((it) => /[\u4e00-\u9fff]/.test(it.str)).length;
      if (curCjkCount < 3 || prevLn.baseY - curLn.baseY > curLn.bodyFontH * 2.8) continue;
      const kept = [];
      for (const it of curLn.items) {
        const tk = it.str.trim();
        const isFloatingDenom =
          tk.length >= 1 &&
          tk.length <= 6 &&
          !/[\u4e00-\u9fff]/.test(tk) &&
          it.y - curLn.baseY > curLn.bodyFontH * 0.24 &&
          prevLn.items.some((p) => !/[\u4e00-\u9fff]/.test(p.str) && Math.abs(p.x - it.x) <= curLn.bodyFontH * 1.8);
        if (isFloatingDenom) {
          prevLn.items.push(it);
        } else {
          kept.push(it);
        }
      }
      curLn.items = kept;
    }

    const renderedLines = [];
    for (const ln of lines) {
      if (!ln.items.length) continue;
      ln.items.sort((a, b) => a.x - b.x);
      const parts = [];
      let lastEndX = null;
      let lastBaseToken = '';
      let lastBaseY = ln.baseY;
      let lastBaseFontH = ln.bodyFontH || 12;
      let activeScript = null; // { kind: 'sub' | 'sup', y: number, partIdx: number, content: string }
      const refFontH = ln.bodyFontH || 12;
      const lineHasCjkProse = ln.items.filter((it) => /[\u4e00-\u9fff]/.test(it.str)).length >= 3;

      for (const it of ln.items) {
        const trimmedToken = it.str.trim();
        if (!trimmedToken) continue;
        const gap = lastEndX !== null ? it.x - lastEndX : 0;

        // 数学导数/转置撇号（' 或 ′）绝不加 ^，直接紧贴输出为 '（彻底杜绝 w_2^'(n-1) 双重上标报错！）
        if (parts.length > 0 && PRIME_GLYPH_RE.test(trimmedToken) && Math.abs(gap) < refFontH * 0.7) {
          parts.push(trimmedToken.includes('″') ? "''" : "'");
          lastEndX = it.x + it.width;
          lastBaseToken = "'";
          activeScript = null;
          continue;
        }

        // 若当前已处于上标或下标层，且紧邻后续小字号符号位于同一角标高度（如 ^{\alpha - 1} 或 _{n - 1}），合并入同一花括号！
        if (
          activeScript &&
          it.fontH < lastBaseFontH * 0.91 &&
          Math.abs(gap) < refFontH * 0.48 &&
          Math.abs(it.y - activeScript.y) <= lastBaseFontH * 0.18 &&
          /^[A-Za-z0-9+\-(),α-ω]+$/.test(trimmedToken)
        ) {
          activeScript.content += trimmedToken;
          const prefix = activeScript.kind === 'sub' ? '_' : '^';
          parts[activeScript.partIdx] = `${prefix}{${activeScript.content}}`;
          lastEndX = it.x + it.width;
          continue;
        }

        // 相对于紧邻母符号（lastBaseY / lastBaseFontH）严格判定角标，且强制要求角标字号明显小于母符号（绝不把同字号正文字母误标为 _e！）
        const localDy = it.y - lastBaseY;
        const isSmallerScriptGlyph = it.fontH < lastBaseFontH * 0.91;
        const isSubOrSupCandidate =
          parts.length > 0 &&
          isSmallerScriptGlyph &&
          trimmedToken.length >= 1 &&
          trimmedToken.length <= 5 &&
          !STRETCHED_DELIM_RE.test(trimmedToken) &&
          Math.abs(gap) < refFontH * 0.58 &&
          /[A-Za-zα-ωΑ-ΩΔΦΨΩ0-9)'\]]$/.test(lastBaseToken) &&
          /^[A-Za-z0-9+\-(),α-ω]+$/.test(trimmedToken);

        if (isSubOrSupCandidate && localDy <= -lastBaseFontH * 0.08) {
          const formatted = trimmedToken.length === 1 ? `_${trimmedToken}` : `_{${trimmedToken}}`;
          activeScript = { kind: 'sub', y: it.y, partIdx: parts.length, content: trimmedToken };
          parts.push(formatted);
          lastEndX = it.x + it.width;
          continue;
        }

        if (isSubOrSupCandidate && localDy >= lastBaseFontH * 0.14) {
          if (/^(?:mm|cm|dm|km|m|s|h)$/i.test(lastBaseToken) && (trimmedToken === '2' || trimmedToken === '3')) {
            parts.push(trimmedToken === '2' ? '²' : '³');
            activeScript = null;
          } else {
            const formatted = trimmedToken.length === 1 ? `^${trimmedToken}` : `^{${trimmedToken}}`;
            activeScript = { kind: 'sup', y: it.y, partIdx: parts.length, content: trimmedToken };
            parts.push(formatted);
          }
          lastEndX = it.x + it.width;
          continue;
        }

        activeScript = null;
        if (parts.length > 0) {
          const prev = parts[parts.length - 1];
          const bothLatin = /[A-Za-z0-9}]$/.test(prev) && /^[A-Za-z0-9]/.test(it.str);
          const touchesMathOp = /^[=+≤≥≈~]$/.test(trimmedToken) || /[=+≤≥≈~]$/.test(prev);
          // 课件同行并列多组公式（间隔宽达 2.5 倍字高且前段已含等号）：插入全角「 ｜ 」清晰分列，杜绝多式粘连成伪等式！
          const currentSeg = parts.join('').split('｜').pop() || '';
          if (!lineHasCjkProse && gap > refFontH * 2.5 && /[=~≤≥]/.test(currentSeg)) {
            parts.push(' ｜ ');
          } else if (gap > it.fontH * 0.42 || (bothLatin && gap > 1.2) || (touchesMathOp && gap > 2.5)) {
            parts.push(' ');
          }
        }
        parts.push(it.str);
        lastEndX = it.x + it.width;
        lastBaseToken = trimmedToken;
        if (!STRETCHED_DELIM_RE.test(trimmedToken)) {
          lastBaseY = it.y;
          lastBaseFontH = it.fontH;
        }
      }
      const lineStr = parts.join('').trim();
      if (lineStr) {
        renderedLines.push({ text: lineStr, fontH: refFontH });
      }
    }
    return renderedLines;
  };

  if (!isTwoColumn) {
    const assembled = assembleColumn(glyphItems);
    return {
      text: assembled.map((l) => l.text).join('\n'),
      lineFonts: assembled.map((l) => l.fontH)
    };
  }

  const headerSpanning = glyphItems.filter(
    (g) => g.x < midX - 10 && g.x + g.width > midX + 10
  );
  const colLeft = glyphItems.filter(
    (g) => !headerSpanning.includes(g) && g.x + g.width * 0.5 <= midX
  );
  const colRight = glyphItems.filter(
    (g) => !headerSpanning.includes(g) && g.x + g.width * 0.5 > midX
  );

  const groups = [
    assembleColumn(headerSpanning),
    assembleColumn(colLeft),
    assembleColumn(colRight)
  ].filter((g) => g.length > 0);

  const flatLines = [];
  const flatFonts = [];
  groups.forEach((grp, gIdx) => {
    if (gIdx > 0) {
      flatLines.push('');
      flatFonts.push(0);
    }
    for (const row of grp) {
      flatLines.push(row.text);
      flatFonts.push(row.fontH);
    }
  });
  return {
    text: flatLines.join('\n'),
    lineFonts: flatFonts
  };
}

/**
 * 解析单个学习文件（支持文字版整本专业课本、读秀/超星扫描版教材多核并行预处理 OCR 与书签精准拆解）
 * @param {File} file
 * @param {{ enableOcr?: boolean, ocrMaxPages?: number, onProgress?: (info: { fileName: string, page?: number, totalPages?: number, stage: string }) => void }} [options]
 */
export async function parseStudyFile(file, options = {}) {
  if (!file) throw new Error('未选择文件');
  // 默认对全部扫描页执行 OCR（不再只抽样 48 页）；如需限速可显式传入 ocrMaxPages
  const { onProgress, ocrMaxPages = Infinity } = options;
  // 浏览器环境下对扫描版 PDF 默认自动启用书签制导多核并行 OCR（除非显式传入 enableOcr: false）
  const shouldRunOcrOnScanned =
    options.enableOcr !== false &&
    typeof document !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined';
  const ext = file.name.split('.').pop()?.toLowerCase();

  if (ext === 'pdf') {
    onProgress?.({ fileName: file.name, stage: `正在加载科学公式字库并读取 PDF：${file.name}...` });
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    try {
      const pdfjsLib = await getPdfJs();
      const loadingTask = pdfjsLib.getDocument({
        data: bytes.slice(),
        useWorkerFetch: false,
        isEvalSupported: false,
        cMapPacked: true,
        fontExtraProperties: true,
        cMapUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.624/cmaps/',
        standardFontDataUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@5.4.624/standard_fonts/',
        BinaryDataFactory: ScientificBinaryDataFactory
      });
      const pdf = await loadingTask.promise;

      // 1. 提取层次化 PDF 原生书签大纲（精确解析每个章节的起始页码）
      let outlineTree = await extractStructuredPdfOutline(pdf);
      const bookmarkAnchorMap = buildPageBookmarkAnchorMap(outlineTree);
      const outlineTitles = outlineTree.flatMap((ch) => [
        ch.title,
        ...(ch.children || []).map((s) => s.title)
      ]);

      // 2. 逐页读取文字层，并记录版式（横版 = 课件幻灯片）
      const pageInfos = [];
      let totalCjk = 0;
      for (let i = 1; i <= pdf.numPages; i++) {
        if (i === 1 || i % 8 === 0 || i === pdf.numPages) {
          onProgress?.({
            fileName: file.name,
            page: i,
            totalPages: pdf.numPages,
            stage: `逐页读取《${file.name}》文字层 第 ${i} / ${pdf.numPages} 页...`
          });
        }
        if (i % 12 === 0) {
          await yieldToMainThread();
        }

        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 1.0 });
        const content = await page.getTextContent();
        const { text: pageText, lineFonts } = reconstructPdfPageWithMeta(
          content.items,
          content.styles || {},
          viewport.width || 600
        );
        if (typeof page.cleanup === 'function') {
          page.cleanup();
        }

        const cjkChars = (pageText.match(/[\u4e00-\u9fff]/g) || []).length;
        totalCjk += cjkChars;
        const isArchiveColophon = ARCHIVE_COLOPHON_PAGE_RE.test(pageText) && cjkChars < 10;
        pageInfos.push({
          num: i,
          text: isArchiveColophon ? '' : pageText,
          lineFonts: isArchiveColophon ? [] : lineFonts,
          skip: isArchiveColophon,
          landscape: (viewport.width || 0) > (viewport.height || 1) * 1.1
        });
      }

      // 3. 逐页判定：文字层缺失 / 只有页眉页码 / 读秀低质量隐藏层 => 该页需要 OCR（文字页与扫描页混排也能逐页兼顾）
      const docIsCjk = totalCjk >= 60 || /[\u4e00-\u9fff]/.test(file.name);
      const livePages = pageInfos.filter((p) => !p.skip);
      const needOcrPages = livePages
        .filter((p) => pageNeedsOcr(p.text, { docIsCjk }))
        .map((p) => p.num);
      const needOcrSet = new Set(needOcrPages);
      const isScannedBook = livePages.length > 0 && needOcrPages.length >= livePages.length * 0.5;

      let ocrResult = null;
      if (needOcrPages.length > 0 && shouldRunOcrOnScanned) {
        onProgress?.({
          fileName: file.name,
          stage: `检测到 ${needOcrPages.length} 页为扫描图片页，正在逐页 OCR 识图（共 ${pdf.numPages} 页）...`
        });
        try {
          ocrResult = await recognizeScannedPdfPages(pdf, {
            outlineTree,
            pageNumbers: needOcrPages,
            maxPages: ocrMaxPages,
            cacheKey: buildOcrCacheKey(file),
            onProgress: (msg) => onProgress?.({ fileName: file.name, stage: msg })
          });
        } catch {
          // 离线无法加载 OCR 语言包时降级（下方按书签合成章节骨架）
          ocrResult = null;
        }
      }
      const ocrMap = ocrResult?.pageMap || new Map();
      const ocrFailedSet = new Set(ocrResult?.failedPages || []);

      // 4. 合成逐页正文：优先使用信息量更大的一方（文字层 or OCR）
      const finalTexts = new Map();
      const unreadablePages = [];
      for (const info of livePages) {
        let body = info.text;
        if (needOcrSet.has(info.num)) {
          const ocrTxt = ocrMap.get(info.num);
          if (ocrTxt && measurePageText(ocrTxt).meaningful > measurePageText(body).meaningful) {
            body = ocrTxt;
          } else if (!ocrTxt && (!ocrResult || ocrFailedSet.has(info.num))) {
            unreadablePages.push(info.num);
          }
        }
        finalTexts.set(info.num, body);
      }

      // 5. 课件 PDF（PPT 导出）与视觉大字号讲义：利用字号基准提升真实页标题，避免整份文档糊成一整块
      const bodyFontSamples = [];
      for (const info of livePages) {
        const linesArr = String(info.text || '').split('\n');
        for (let li = 0; li < linesArr.length; li++) {
          if (linesArr[li].trim().length >= 12 && info.lineFonts?.[li] > 0) {
            bodyFontSamples.push(info.lineFonts[li]);
          }
        }
      }
      bodyFontSamples.sort((a, b) => a - b);
      const docBodyFontH = bodyFontSamples.length
        ? bodyFontSamples[Math.floor(bodyFontSamples.length * 0.5)]
        : 0;

      const isSlideDeck = detectSlideDeckPdf(
        livePages.map((p) => ({ landscape: p.landscape, text: finalTexts.get(p.num) }))
      );
      const repeatedSlideLines = isSlideDeck
        ? collectRepeatedSlideLines(Array.from(finalTexts.values()))
        : new Set();

      const pages = [];
      for (const info of livePages) {
        let body = finalTexts.get(info.num) || '';
        if (isSlideDeck) {
          const usedTextLayer = body === info.text;
          body = promoteSlideTitle(
            body,
            repeatedSlideLines,
            usedTextLayer && docBodyFontH > 0
              ? { lineFonts: info.lineFonts, docBodyFontH }
              : null
          );
        }
        const pageAnchors = bookmarkAnchorMap.get(info.num) || [];
        if (body.trim() || pageAnchors.length > 0) {
          const positionedBody = injectPageBookmarksAtExactLines(body, pageAnchors);
          pages.push(`--- 第 ${info.num} 页 ---\n${positionedBody}`.trim());
        }
      }

      const pageStats = {
        totalPages: pdf.numPages,
        textLayerPageCount: livePages.length - needOcrPages.length,
        ocrPageCount: ocrMap.size,
        unreadablePages,
        isSlideDeck
      };

      // 6. 纯扫描版且 OCR 完全不可用（离线）：按书签 / 印刷目录合成章节骨架，并叠加已识别的少量页面
      if (isScannedBook && ocrMap.size < needOcrPages.length * 0.3) {
        if (outlineTree.length === 0 && ocrResult?.recognizedText) {
          outlineTree = parseTocTextToOutline(ocrResult.recognizedText, pdf.numPages);
        }
        const synthesizedWithOcr = synthesizeTextbookCorpusFromOutline({
          outlineNodes: outlineTree,
          ocrPageMap: ocrMap.size > 0 ? ocrMap : null,
          fileName: file.name,
          totalPages: pdf.numPages
        });

        const mergedScanned = synthesizedWithOcr || pages.join('\n\n');
        if (mergedScanned.trim().length >= 30) {
          const cleaned = cleanExtractedText(mergedScanned);
          return {
            text: cleaned.text,
            pageCount: pdf.numPages,
            outlineTitles,
            outlineChapterCount: outlineTree.length,
            isScannedBook: true,
            ocrApplied: ocrMap.size > 0,
            ...pageStats,
            rawFile: file,
            fileName: file.name,
            encoding: ocrMap.size ? 'pdf-parallel-ocr+outline' : 'pdf-outline-synthesized',
            cleanStats: cleaned.stats
          };
        }

        throw new Error(
          `《${file.name}》（共 ${pdf.numPages} 页）为纯扫描图片版 PDF 且未检测到目录或联网 OCR 语言包，请在联网环境下导入以自动执行多核 OCR 识图。`
        );
      }

      const rawJoined = pages.join('\n\n').trim();
      if (rawJoined.length < 20 && pdf.numPages > 0) {
        throw new Error(
          `《${file.name}》（共 ${pdf.numPages} 页）未检测到可提取文本层，可能为纯扫描图片版 PDF。`
        );
      }

      const cleaned = cleanExtractedText(rawJoined);
      return {
        text: cleaned.text,
        pageCount: pdf.numPages,
        outlineTitles,
        outlineChapterCount: outlineTree.length,
        isScannedBook,
        ocrApplied: ocrMap.size > 0,
        ...pageStats,
        rawFile: file,
        fileName: file.name,
        encoding: ocrMap.size > 0 ? 'pdf-text+ocr-hybrid' : 'pdf-cjk-math',
        cleanStats: cleaned.stats
      };
    } catch (pdfjsErr) {
      if (String(pdfjsErr?.message || '').includes('扫描图片')) {
        throw pdfjsErr;
      }
      const fallback = await extractPdfTextInline(bytes);
      if (fallback.isLikelyScanned || fallback.text.length < 20) {
        throw new Error(
          `《${file.name}》（共 ${fallback.pageCount} 页）未提取到有效正文，可能为纯扫描件或受密码保护文档。`
        );
      }
      const cleaned = cleanExtractedText(fallback.text);
      return {
        text: cleaned.text,
        pageCount: fallback.pageCount,
        rawFile: file,
        fileName: file.name,
        encoding: 'pdf-cmap',
        cleanStats: cleaned.stats
      };
    }
  }

  if (ext === 'docx') {
    onProgress?.({ fileName: file.name, stage: `正在解析 Word 文档《${file.name}》...` });
    const arrayBuffer = await file.arrayBuffer();
    const raw = await extractDocxText(arrayBuffer);
    const cleaned = cleanExtractedText(raw);
    if (cleaned.text.length < 15) {
      throw new Error(`《${file.name}》中未检测到足够正文文字`);
    }
    return {
      text: cleaned.text,
      pageCount: null,
      rawFile: file,
      fileName: file.name,
      encoding: 'docx-xml',
      cleanStats: cleaned.stats
    };
  }

  if (ext === 'pptx') {
    onProgress?.({ fileName: file.name, stage: `正在逐页解析演示文稿《${file.name}》...` });
    const arrayBuffer = await file.arrayBuffer();
    const {
      text: rawSlides,
      slideCount,
      imageOnlySlides,
      slideImagesToOcr = []
    } = await extractPptxText(arrayBuffer);

    let mergedSlides = rawSlides;
    let ocrSlideCount = 0;
    if (slideImagesToOcr.length > 0 && shouldRunOcrOnScanned) {
      onProgress?.({
        fileName: file.name,
        stage: `检测到 ${slideImagesToOcr.length} 页图片型幻灯片，正在多核 OCR 补全文字...`
      });
      try {
        const ocrSlideMap = await recognizeSlideImagesWithOcr(slideImagesToOcr, {
          cacheKey: buildOcrCacheKey(file),
          onProgress: (msg) => onProgress?.({ fileName: file.name, stage: msg })
        });
        ocrSlideCount = ocrSlideMap.size;
        if (ocrSlideMap.size > 0) {
          // 将已有文字幻灯片与 OCR 图片幻灯片按真实页码重新排序合并
          const bySlide = new Map();
          const curBlocks = String(rawSlides || '').split(/(?=^---\s*第\s*\d+\s*页\s*---$)/m);
          for (const blk of curBlocks) {
            const m = blk.trim().match(/^---\s*第\s*(\d+)\s*页\s*---/);
            if (m) bySlide.set(Number(m[1]), blk.trim());
          }
          for (const [sNo, ocrTxt] of ocrSlideMap.entries()) {
            const promoted = promoteSlideTitle(ocrTxt, new Set());
            const existing = bySlide.get(sNo);
            bySlide.set(sNo, existing ? `${existing}\n${promoted}` : `--- 第 ${sNo} 页 ---\n${promoted}`);
          }
          mergedSlides = Array.from(bySlide.keys())
            .sort((a, b) => a - b)
            .map((k) => bySlide.get(k))
            .join('\n\n');
        }
      } catch {
        // 离线无法加载 OCR 语言包时保留已提取的文字幻灯片
      }
    }

    const cleaned = cleanExtractedText(mergedSlides);
    if (cleaned.text.length < 15) {
      throw new Error(
        `《${file.name}》中未检测到足够文字（共 ${slideCount} 页幻灯片多为图片且当前离线无法拉取 OCR 语言包），请联网后重新导入以自动执行图片幻灯片 OCR 识图`
      );
    }
    const remainingImageOnly = Math.max(0, imageOnlySlides - ocrSlideCount);
    return {
      text: cleaned.text,
      pageCount: slideCount,
      totalPages: slideCount,
      ocrApplied: ocrSlideCount > 0,
      ocrPageCount: ocrSlideCount,
      unreadablePages: remainingImageOnly > 0 ? Array.from({ length: remainingImageOnly }, (_, i) => i + 1) : [],
      rawFile: file,
      fileName: file.name,
      encoding: ocrSlideCount > 0 ? 'pptx-xml+ocr' : 'pptx-xml',
      imageOnlySlides: remainingImageOnly,
      cleanStats: cleaned.stats
    };
  }

  if (ext === 'ppt') {
    throw new Error('旧版 .ppt（二进制）暂无法直接解析，请在 PowerPoint/WPS 中另存为 .pptx 或导出为 PDF 后再上传');
  }

  if (ext === 'md' || ext === 'txt' || ext === 'markdown' || ext === 'csv') {
    onProgress?.({ fileName: file.name, stage: `正在智能识别编码并读取《${file.name}》...` });
    const arrayBuffer = await file.arrayBuffer();
    const { text: decoded, encoding } = decodeBufferSmart(arrayBuffer);
    const cleaned = cleanExtractedText(decoded);
    return {
      text: cleaned.text,
      pageCount: null,
      rawFile: file,
      fileName: file.name,
      encoding,
      cleanStats: cleaned.stats
    };
  }

  if (
    ['png', 'jpg', 'jpeg', 'webp', 'bmp'].includes(ext) ||
    String(file.type || '').startsWith('image/')
  ) {
    const imgName = file.name || `粘贴截图_${Date.now()}.png`;
    onProgress?.({ fileName: imgName, stage: `正在对图片《${imgName}》执行本地 OCR 识图...` });
    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    const cacheKey = buildOcrCacheKey({
      name: imgName,
      size: file.size || bytes.byteLength,
      lastModified: file.lastModified || 0
    });
    const ocrMap = await recognizeSlideImagesWithOcr(
      [
        {
          slideNo: 1,
          title: '',
          images: [{ name: imgName, mime: file.type || 'image/png', bytes }]
        }
      ],
      {
        cacheKey,
        onProgress: (stage) => onProgress?.({ fileName: imgName, stage })
      }
    );
    const rawOcrText = ocrMap.get(1) || '';
    const cleaned = cleanExtractedText(`--- 第 1 页 ---\n${rawOcrText}`);
    if (cleaned.text.replace(/^---\s*第\s*\d+\s*页\s*---$/gm, '').trim().length < 8) {
      throw new Error(`图片《${imgName}》未识别出足够清晰的文字，请上传更清晰的讲义截图或直接粘贴文本`);
    }
    return {
      text: cleaned.text,
      pageCount: 1,
      totalPages: 1,
      ocrApplied: true,
      ocrPageCount: 1,
      rawFile: file,
      fileName: imgName,
      encoding: 'image-ocr',
      cleanStats: cleaned.stats
    };
  }

  throw new Error(`暂不支持 .${ext || '未知'} 格式，请上传或粘贴 .pdf、.docx、.pptx、.md、.txt 或讲义截图图片`);
}

/**
 * 批量解析多个文档并记录各文档页数、字数、编码与去噪统计
 * @param {File[] | FileList} files
 * @param {{ enableOcr?: boolean, onProgress?: (info: { currentFile: number, totalFiles: number, fileName: string, stage: string }) => void }} [options]
 */
export async function parseMultipleStudyFiles(files, options = {}) {
  const list = Array.from(files || []);
  if (list.length === 0) return [];

  const results = [];
  for (let idx = 0; idx < list.length; idx++) {
    const file = list[idx];
    const parsed = await parseStudyFile(file, {
      enableOcr: options.enableOcr,
      onProgress: (sub) => {
        options.onProgress?.({
          currentFile: idx + 1,
          totalFiles: list.length,
          fileName: file.name,
          stage:
            list.length > 1
              ? `[${idx + 1}/${list.length}] ${sub.stage}`
              : sub.stage
        });
      }
    });
    results.push({
      ...parsed,
      charCount: parsed.text.length,
      orderMeta: extractFileOrderKey(parsed.fileName, parsed.text)
    });
  }
  return results;
}

/**
 * 将多份关联课程文档按章节自然顺序无损融合为统一长文本语料（保留文档来源锚点与章节结构）
 * @param {Array<{ fileName: string, text: string, pageCount?: number | null, orderMeta?: { hasOrder: boolean, order: number } }>} parsedDocs
 */
function findCommonCoursePrefix(baseNames) {
  if (!Array.isArray(baseNames) || baseNames.length < 2) return '';
  const first = String(baseNames[0] || '');
  let prefixLen = first.length;
  for (let i = 1; i < baseNames.length; i++) {
    const cur = String(baseNames[i] || '');
    let k = 0;
    while (k < prefixLen && k < cur.length && first[k] === cur[k]) k++;
    prefixLen = k;
  }
  const rawPrefix = first.slice(0, prefixLen);
  // 仅在分隔符（. _ - 空格）处截断公共前缀，如 `地下水水文学.04.补径排-1.` -> 取课程主干名 `地下水水文学`
  const firstSeg = rawPrefix.match(/^([\u4e00-\u9fffA-Za-z]{2,18})[._\-\s]+/);
  return firstSeg ? firstSeg[1] : '';
}

export function mergeParsedDocuments(parsedDocs) {
  if (!Array.isArray(parsedDocs) || parsedDocs.length === 0) {
    return { mergedText: '', totalPages: 0, unreadablePages: [], commonCoursePrefix: '', sortedDocs: [] };
  }
  if (parsedDocs.length === 1) {
    const single = parsedDocs[0];
    const markerPages = Array.from(String(single.text || '').matchAll(/^---\s*第\s*(\d+)\s*页\s*---$/gm)).map((m) =>
      Number(m[1])
    );
    const inferredPages = single.pageCount || (markerPages.length ? Math.max(...markerPages) : 0);
    return {
      mergedText: single.text,
      totalPages: inferredPages,
      unreadablePages: single.unreadablePages || [],
      commonCoursePrefix: '',
      sortedDocs: parsedDocs
    };
  }

  // 若多份文档带有明确章节/讲次序号，自动按层级数值序排列；无章节号的补充提纲排在后面
  const withIndex = parsedDocs.map((d, idx) => ({
    ...d,
    origIdx: idx,
    orderInfo: d.orderMeta || extractFileOrderKey(d.fileName, d.text)
  }));

  const anyOrdered = withIndex.filter((d) => d.orderInfo.hasOrder).length >= 2;
  if (anyOrdered) {
    withIndex.sort((a, b) => {
      if (a.orderInfo.order !== b.orderInfo.order) {
        return a.orderInfo.order - b.orderInfo.order;
      }
      return a.origIdx - b.origIdx;
    });
  }

  const baseNames = withIndex.map((doc, idx) =>
    String(doc.fileName || `文档 ${idx + 1}`).replace(/\.(pdf|docx|pptx|md|markdown|txt|csv)$/i, '')
  );
  const commonCoursePrefix = findCommonCoursePrefix(baseNames);

  let pageOffset = 0;
  const globalUnreadable = [];
  const usedChapKeys = new Set();

  const blocks = withIndex.map((doc, idx) => {
    const cleanBaseName = baseNames[idx];
    const shortTopicName =
      commonCoursePrefix && cleanBaseName.startsWith(commonCoursePrefix)
        ? cleanBaseName.slice(commonCoursePrefix.length).replace(/^[._\-\s]+/, '').trim() || cleanBaseName
        : cleanBaseName;

    // 统计本子文档页数并将 `--- 第 p 页 ---` 平移为全局连续页码 `pageOffset + p`，彻底消除多 PDF 第 1 页互相覆盖！
    const rawDocText = String(doc.text || '').trim();
    const localPageNums = Array.from(rawDocText.matchAll(/^---\s*第\s*(\d+)\s*页\s*---$/gm)).map((m) =>
      Number(m[1])
    );
    const localMaxPage = Math.max(
      doc.pageCount || 0,
      localPageNums.length > 0 ? Math.max(...localPageNums) : rawDocText ? 1 : 0
    );

    if (Array.isArray(doc.unreadablePages)) {
      for (const up of doc.unreadablePages) {
        globalUnreadable.push(pageOffset + up);
      }
    }

    let renumberedText =
      localPageNums.length > 0
        ? rawDocText.replace(/^---\s*第\s*(\d+)\s*页\s*---$/gm, (_, n) => `--- 第 ${pageOffset + Number(n)} 页 ---`)
        : rawDocText
        ? `--- 第 ${pageOffset + 1} 页 ---\n${rawDocText}`
        : '';

    const firstNonMarkerLine =
      renumberedText
        .split('\n')
        .map((l) => l.trim())
        .find((l) => l && !/^---\s*第\s*\d+\s*页\s*---$/.test(l)) || '';

    const startsWithChapter =
      /^(?:===\s*书签章[：:]|第\s*[一二三四五六七八九十百零0-9]+\s*[章篇讲部]|模块\s*[一二三四五六七八九十0-9]+|专题\s*[一二三四五六七八九十0-9]+|Chapter\s+[IVX0-9]+|#\s+)/i.test(
        firstNonMarkerLine
      );

    let chapAnchor = '';
    if (startsWithChapter) {
      const firstChapKey = canonicalHeadingIdentity(firstNonMarkerLine).key;
      if (usedChapKeys.has(firstChapKey)) {
        // 同一章拆成多份子课件（如 04-1 补给、04-2 排泄）且首页都写了“第四章”时，用子文件名区分，防止多份课件被吞并！
        chapAnchor = `=== 书签章：第${idx + 1}讲 ${shortTopicName} ===`;
        usedChapKeys.add(canonicalHeadingIdentity(chapAnchor).key);
      } else {
        usedChapKeys.add(firstChapKey);
      }
    } else {
      const chapTitle = /^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章篇讲部]|模块\s*[一二三四五六七八九十0-9]+|专题\s*[一二三四五六七八九十0-9]+)/.test(
        shortTopicName
      )
        ? shortTopicName
        : `模块${idx + 1}：${shortTopicName}`;
      chapAnchor = `=== 书签章：${chapTitle} ===`;
      usedChapKeys.add(canonicalHeadingIdentity(chapAnchor).key);
    }

    // 将合成的书签章锚点注入到本文件首个 `--- 第 G 页 ---` 内部，避免产生孤立空章块
    if (chapAnchor) {
      if (/^---\s*第\s*\d+\s*页\s*---/m.test(renumberedText)) {
        renumberedText = renumberedText.replace(
          /^(---\s*第\s*\d+\s*页\s*---)/m,
          `$1\n${chapAnchor}`
        );
      } else {
        renumberedText = `${chapAnchor}\n${renumberedText}`;
      }
    }

    pageOffset += localMaxPage;
    return `=== 文档：${doc.fileName} ===\n${renumberedText}`;
  });

  const explicitTotalPages = withIndex.reduce((s, d) => s + (d.pageCount || 0), 0);
  return {
    mergedText: blocks.join('\n\n'),
    totalPages: explicitTotalPages || pageOffset,
    unreadablePages: globalUnreadable,
    commonCoursePrefix,
    sortedDocs: withIndex
  };
}

/**
 * 将单页书签锚点精确插入到页内印刷标题所在行（彻底消除页首上一节尾段或“习题”被误归入下一节导论的问题）
 */
export function injectPageBookmarksAtExactLines(pageText, pageAnchors = []) {
  if (!pageAnchors || pageAnchors.length === 0) return pageText || '';
  if (!pageText || !pageText.trim()) return pageAnchors.join('\n');

  const lines = pageText.split('\n');
  const unmatchedTopAnchors = [];
  const usedLineIndices = new Set();

  const extractCoreCjk = (str) =>
    String(str || '')
      .replace(/^===\s*书签[章节][：:]\s*|\s*===$/g, '')
      .replace(/^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章节篇讲部]|§?\s*\d{1,2}(?:[.-]\d{1,2})?)\s*/, '')
      .replace(/[^\u4e00-\u9fff]/g, '');

  for (const anchor of pageAnchors) {
    const anchorId = canonicalHeadingIdentity(anchor);
    const anchorCoreCjk = extractCoreCjk(anchor);
    let matchedIdx = -1;

    // 扫描全页候选标题行（若第 0 行为页眉且正文中部另有真正标题行，优先命中正文中部行！）
    for (let idx = lines.length - 1; idx >= 0; idx--) {
      if (usedLineIndices.has(idx)) continue;
      const ln = lines[idx].trim();
      if (!ln || ln.length > 72 || /[。！？；=]/.test(ln)) continue;
      const lnId = canonicalHeadingIdentity(ln);
      if (lnId.key === anchorId.key && lnId.key.length > 6) {
        matchedIdx = idx;
        break;
      }
      const lnCoreCjk = extractCoreCjk(ln);
      if (
        anchorCoreCjk.length >= 3 &&
        lnCoreCjk.length >= 3 &&
        lnCoreCjk.length <= anchorCoreCjk.length + 8 &&
        (lnCoreCjk.includes(anchorCoreCjk) || anchorCoreCjk.includes(lnCoreCjk))
      ) {
        matchedIdx = idx;
        break;
      }
    }

    if (matchedIdx >= 0) {
      usedLineIndices.add(matchedIdx);
      lines[matchedIdx] = anchor;
    } else {
      unmatchedTopAnchors.push(anchor);
    }
  }

  return unmatchedTopAnchors.length > 0
    ? `${unmatchedTopAnchors.join('\n')}\n${lines.join('\n')}`
    : lines.join('\n');
}

