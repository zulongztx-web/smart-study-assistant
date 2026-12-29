/**
 * 零依赖 PowerPoint (.pptx) 全量解析器
 * - 读取 ZIP 中央目录，逐页抽取 ppt/slides/slideN.xml（占位符标题 / 自由文本框视觉标题 / 正文 / 表格 / 公式 OMML / 组合形状）
 * - 解析 ppt/slides/_rels/slideN.xml.rels，自动提取关联的 SmartArt 流程图（ppt/diagrams/data*.xml）与图表（ppt/charts/chart*.xml）文字
 * - 对纯图片幻灯片（如整页截图课件）收集关联的 ppt/media/image* 二进制图像，供外层多核 OCR 识图补全，杜绝漏页
 * - 按幻灯片顺序输出带「--- 第 N 页 ---」页码标记的结构化文本：页标题作为小节标题（## ），要点以「• 」列出
 */

import { decodeMathAlphanumerics } from './scientificFormulaPack';

async function inflateRaw(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(bytes);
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
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

/** 读取 ZIP 中央目录，返回 name -> { method, compSize, localHeaderOffset } */
function listZipEntries(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  const minSearch = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minSearch; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) {
    throw new Error('无法识别该演示文稿结构（请确认为标准 .pptx 格式，而非旧版二进制 .ppt；旧版请在 PowerPoint 中另存为 .pptx 或导出 PDF）');
  }
  const total = view.getUint16(eocd + 10, true);
  let ptr = view.getUint32(eocd + 16, true);
  const entries = new Map();
  for (let i = 0; i < total && ptr + 46 <= bytes.length; i++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break;
    const method = view.getUint16(ptr + 10, true);
    const compSize = view.getUint32(ptr + 20, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);
    const name = new TextDecoder('utf-8').decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    entries.set(name, { method, compSize, localHeaderOffset });
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return { entries, view };
}

async function readEntryBytes(bytes, view, entry) {
  const lh = entry.localHeaderOffset;
  if (view.getUint32(lh, true) !== 0x04034b50) throw new Error('演示文稿内部压缩头损坏');
  const nameLen = view.getUint16(lh + 26, true);
  const extraLen = view.getUint16(lh + 28, true);
  const start = lh + 30 + nameLen + extraLen;
  const slice = bytes.subarray(start, start + entry.compSize);
  const raw = entry.method === 0 ? slice : entry.method === 8 ? await inflateRaw(slice) : null;
  if (!raw) throw new Error(`暂不支持该演示文稿压缩算法（method=${entry.method}）`);
  return raw;
}

async function readEntryText(bytes, view, entry) {
  const raw = await readEntryBytes(bytes, view, entry);
  return new TextDecoder('utf-8').decode(raw);
}

const decodeXmlEntities = (s) =>
  String(s || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, c) => String.fromCodePoint(Number(c)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, '&');

const stripTags = (frag) => decodeXmlEntities(String(frag || '').replace(/<[^>]+>/g, '')).trim();

/** Office MathML -> 线性公式文本（上下标、分式、根式、求和积分） */
function restoreOmml(xml) {
  let s = xml;
  for (let pass = 0; pass < 3; pass++) {
    s = s
      .replace(
        /<m:sSubSup>[\s\S]*?<m:e>([\s\S]*?)<\/m:e>[\s\S]*?<m:sub>([\s\S]*?)<\/m:sub>[\s\S]*?<m:sup>([\s\S]*?)<\/m:sup>[\s\S]*?<\/m:sSubSup>/g,
        (_, b, sub, sup) => `${stripTags(b)}_{${stripTags(sub)}}^{${stripTags(sup)}}`
      )
      .replace(
        /<m:sSup>[\s\S]*?<m:e>([\s\S]*?)<\/m:e>[\s\S]*?<m:sup>([\s\S]*?)<\/m:sup>[\s\S]*?<\/m:sSup>/g,
        (_, b, sup) => `${stripTags(b)}^{${stripTags(sup)}}`
      )
      .replace(
        /<m:sSub>[\s\S]*?<m:e>([\s\S]*?)<\/m:e>[\s\S]*?<m:sub>([\s\S]*?)<\/m:sub>[\s\S]*?<\/m:sSub>/g,
        (_, b, sub) => `${stripTags(b)}_{${stripTags(sub)}}`
      )
      .replace(
        /<m:f>[\s\S]*?<m:num>([\s\S]*?)<\/m:num>[\s\S]*?<m:den>([\s\S]*?)<\/m:den>[\s\S]*?<\/m:f>/g,
        (_, n, d) => `(${stripTags(n)})/(${stripTags(d)})`
      )
      .replace(/<m:rad>[\s\S]*?<m:e>([\s\S]*?)<\/m:e>[\s\S]*?<\/m:rad>/g, (_, e) => `√(${stripTags(e)})`);
  }
  return s;
}

/** 从一个 <a:p> 段落提取文本（含公式、换行） */
function paragraphText(pXml) {
  const p = restoreOmml(pXml)
    .replace(/<a:br[^>]*\/>/g, ' ')
    .replace(/<a:fld[\s\S]*?<\/a:fld>/g, '');
  return stripTags(p).replace(/\s+/g, ' ').trim();
}

function ensureSentenceEnd(line) {
  const t = line.trim();
  if (t.length >= 10 && /[\u4e00-\u9fff]$/.test(t)) return `${t}。`;
  return t;
}

function resolveSlideRelTarget(target) {
  const clean = String(target || '').replace(/^\/+/, '');
  if (!clean) return '';
  if (clean.startsWith('ppt/')) return clean;
  const parts = ['ppt', 'slides', ...clean.split('/')];
  const stack = [];
  for (const seg of parts) {
    if (!seg || seg === '.') continue;
    if (seg === '..') stack.pop();
    else stack.push(seg);
  }
  return stack.join('/');
}

const IMAGE_MIME_BY_EXT = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  bmp: 'image/bmp',
  gif: 'image/gif'
};

/** 解析单张幻灯片 XML => { title, bullets[], tables[], mathBlocks[] } */
function parseSlideXml(rawXml) {
  // 剔除 mc:Fallback 重复兼容块，防止同一文本框或公式被提取两遍
  const xml = String(rawXml || '').replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '');
  const shapes = xml.match(/<p:sp\b[^>]*>[\s\S]*?<\/p:sp>/g) || [];
  let title = '';
  const shapeBlocks = [];

  for (let idx = 0; idx < shapes.length; idx++) {
    const sp = shapes[idx];
    const phType = (sp.match(/<p:ph\b[^>]*\btype="([^"]+)"/) || [])[1] || '';
    if (/^(sldNum|dt|ftr|hdr)$/.test(phType)) continue;
    const paras = sp.match(/<a:p>[\s\S]*?<\/a:p>|<a:p\s[\s\S]*?<\/a:p>/g) || [];
    const lines = paras.map(paragraphText).filter(Boolean);
    if (lines.length === 0) continue;

    // 读取形状纵坐标 y（EMU 单位）与最大字号 sz，以便在无 title 占位符时精准识别页顶自由标题框
    const yMatch = sp.match(/<a:off\b[^>]*\by="(-?\d+)"/);
    const yPos = yMatch ? Number(yMatch[1]) : 900000000 + idx * 1000;
    const xMatch = sp.match(/<a:off\b[^>]*\bx="(-?\d+)"/);
    const xPos = xMatch ? Number(xMatch[1]) : 0;
    const szMatches = Array.from(sp.matchAll(/\bsz="(\d+)"/g)).map((m) => Number(m[1]));
    const maxFontSz = szMatches.length > 0 ? Math.max(...szMatches) : 1800;

    if (/^(title|ctrTitle)$/.test(phType) && !title) {
      title = lines.join(' ');
    } else {
      shapeBlocks.push({ lines, yPos, xPos, maxFontSz, idx });
    }
  }

  // 按视觉阅读顺序（从上到下、从左到右）排列文本框
  shapeBlocks.sort((a, b) => a.yPos - b.yPos || a.xPos - b.xPos || a.idx - b.idx);

  // 若高校课件未使用 PowerPoint 默认标题占位符，自动将页顶首个简短独立文本框识别为本页标题
  if (!title && shapeBlocks.length > 0) {
    const top = shapeBlocks[0];
    const firstLine = top.lines[0] || '';
    const cjkOrWord = (firstLine.match(/[\u4e00-\u9fffA-Za-z]/g) || []).length;
    if (
      top.lines.length <= 2 &&
      firstLine.length >= 2 &&
      firstLine.length <= 38 &&
      cjkOrWord >= 2 &&
      !/[。！？；=]/.test(firstLine) &&
      !/^\d+$/.test(firstLine)
    ) {
      title = top.lines.join(' ');
      shapeBlocks.shift();
    }
  }

  const bullets = [];
  for (const blk of shapeBlocks) {
    for (const ln of blk.lines) {
      if (!/^\d{1,3}$/.test(ln.trim())) bullets.push(ln);
    }
  }

  // 表格：按行输出「单元格 ｜ 单元格」
  const tables = [];
  for (const tbl of xml.match(/<a:tbl\b[^>]*>[\s\S]*?<\/a:tbl>/g) || []) {
    for (const tr of tbl.match(/<a:tr\b[\s\S]*?<\/a:tr>/g) || []) {
      const cells = (tr.match(/<a:tc\b[\s\S]*?<\/a:tc>/g) || [])
        .map((tc) => paragraphText(tc))
        .filter((c) => c !== '');
      if (cells.length) tables.push(cells.join(' ｜ '));
    }
  }

  // 独立公式块
  const mathBlocks = (xml.match(/<m:oMathPara>[\s\S]*?<\/m:oMathPara>/g) || [])
    .map((b) => stripTags(restoreOmml(b)))
    .filter((t) => t.length >= 3);

  return { title, bullets, tables, mathBlocks };
}

/** 提取 SmartArt (ppt/diagrams/data*.xml) 与图表 (ppt/charts/chart*.xml) 中的节点文字 */
function extractDiagramOrChartLines(rawXml) {
  const xml = String(rawXml || '').replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '');
  const paras = xml.match(/<a:p>[\s\S]*?<\/a:p>|<a:p\s[\s\S]*?<\/a:p>/g) || [];
  const lines = [];
  const seen = new Set();
  for (const p of paras) {
    const t = paragraphText(p);
    if (t && !seen.has(t)) {
      seen.add(t);
      lines.push(t);
    }
  }
  // 图表系列标题/分类标签（<c:v>）
  if (lines.length === 0) {
    for (const m of xml.matchAll(/<c:t>([\s\S]*?)<\/c:t>/g)) {
      const v = stripTags(m[1]);
      if (v && !/^\d+(?:\.\d+)?$/.test(v) && !seen.has(v)) {
        seen.add(v);
        lines.push(v);
      }
    }
  }
  return lines;
}

/**
 * 解析 .pptx 为带页码标记的结构化文本，并收集纯图片幻灯片供 OCR 补全
 * @param {ArrayBuffer} arrayBuffer
 * @returns {Promise<{ text: string, slideCount: number, imageOnlySlides: number, slideImagesToOcr: Array<{ slideNo: number, images: Array<{ name: string, mime: string, bytes: Uint8Array }> }> }>}
 */
export async function extractPptxText(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const { entries, view } = listZipEntries(bytes);

  const slideNames = Array.from(entries.keys())
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]));

  if (slideNames.length === 0) {
    throw new Error('该演示文稿未包含幻灯片内容（ppt/slides）。若为旧版 .ppt，请先另存为 .pptx 或导出 PDF');
  }

  const out = [];
  let prevTitle = '';
  let imageOnlySlides = 0;
  const slideImagesToOcr = [];

  for (let i = 0; i < slideNames.length; i++) {
    const name = slideNames[i];
    const slideNo = Number(name.match(/(\d+)\.xml$/)[1]);
    const xml = await readEntryText(bytes, view, entries.get(name));
    const { title, bullets, tables, mathBlocks } = parseSlideXml(xml);

    // 解析 slideN.xml.rels：提取 SmartArt / Chart 文字，并记录本页内嵌图片以备纯图页 OCR
    const relEntry = entries.get(`ppt/slides/_rels/slide${slideNo}.xml.rels`);
    const diagramLines = [];
    const mediaPaths = [];
    if (relEntry) {
      const relXml = await readEntryText(bytes, view, relEntry);
      for (const rm of relXml.matchAll(/<Relationship\b[^>]*\bTarget="([^"]+)"[^>]*>/g)) {
        const resolved = resolveSlideRelTarget(rm[1]);
        if (/^ppt\/(?:diagrams\/data\d+|charts\/chart\d+)\.xml$/i.test(resolved) && entries.has(resolved)) {
          const dXml = await readEntryText(bytes, view, entries.get(resolved));
          for (const dl of extractDiagramOrChartLines(dXml)) {
            if (!bullets.includes(dl) && dl !== title) diagramLines.push(dl);
          }
        } else if (/^ppt\/media\/[^/]+\.(png|jpe?g|webp|bmp|gif)$/i.test(resolved) && entries.has(resolved)) {
          if (!mediaPaths.includes(resolved)) mediaPaths.push(resolved);
        }
      }
    }

    let notes = '';
    const noteEntry = entries.get(`ppt/notesSlides/notesSlide${slideNo}.xml`);
    if (noteEntry) {
      const nXml = await readEntryText(bytes, view, noteEntry);
      const nShapes = nXml.match(/<p:sp\b[^>]*>[\s\S]*?<\/p:sp>/g) || [];
      const nLines = [];
      for (const sp of nShapes) {
        const phType = (sp.match(/<p:ph\b[^>]*\btype="([^"]+)"/) || [])[1] || '';
        if (phType !== 'body') continue;
        for (const p of sp.match(/<a:p>[\s\S]*?<\/a:p>|<a:p\s[\s\S]*?<\/a:p>/g) || []) {
          const t = paragraphText(p);
          if (t) nLines.push(t);
        }
      }
      notes = nLines.join('');
    }

    const allBullets = [...bullets, ...diagramLines];
    const totalTextLen =
      (title?.length || 0) +
      allBullets.reduce((s, b) => s + b.length, 0) +
      tables.reduce((s, t) => s + t.length, 0) +
      mathBlocks.reduce((s, m) => s + m.length, 0) +
      notes.length;

    // 若本页文字极少但嵌有大型图片（常见于教师直接贴图制作课件），提取图片字节供并行 OCR
    if (totalTextLen < 16 && mediaPaths.length > 0) {
      const images = [];
      for (const mp of mediaPaths) {
        const ent = entries.get(mp);
        // 过滤极小图标装饰图（< 6KB 通常是校徽或箭头装饰）
        if (!ent || ent.compSize < 4500) continue;
        try {
          const imgBytes = await readEntryBytes(bytes, view, ent);
          if (imgBytes.byteLength >= 4500) {
            const ext = mp.split('.').pop().toLowerCase();
            images.push({
              name: mp,
              mime: IMAGE_MIME_BY_EXT[ext] || 'image/png',
              bytes: imgBytes
            });
          }
        } catch {
          // ignore unreadable media
        }
      }
      if (images.length > 0) {
        slideImagesToOcr.push({ slideNo, title: decodeMathAlphanumerics(title).trim(), images });
      }
    }

    const hasContent =
      title || allBullets.length || tables.length || mathBlocks.length || notes;
    if (!hasContent) {
      imageOnlySlides += 1;
      continue;
    }

    out.push(`--- 第 ${slideNo} 页 ---`);
    const cleanTitle = decodeMathAlphanumerics(title).trim();
    if (cleanTitle && cleanTitle !== prevTitle) {
      out.push(`## ${cleanTitle}`);
    }
    if (cleanTitle) prevTitle = cleanTitle;

    for (const b of allBullets) {
      const line = decodeMathAlphanumerics(b).trim();
      if (!line) continue;
      const isMath = /[=≈≤≥∑∫]|_\{|\^\{/.test(line);
      out.push(`• ${isMath ? line : ensureSentenceEnd(line)}`);
    }
    for (const t of tables) out.push(decodeMathAlphanumerics(t));
    for (const mb of mathBlocks) {
      if (!allBullets.some((b) => b.includes(mb))) out.push(`• ${decodeMathAlphanumerics(mb)}`);
    }
    if (notes) out.push(`讲稿备注：${ensureSentenceEnd(decodeMathAlphanumerics(notes))}`);
    out.push('');
  }

  return {
    text: out.join('\n').trim(),
    slideCount: slideNames.length,
    imageOnlySlides,
    slideImagesToOcr
  };
}
