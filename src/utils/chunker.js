/**
 * 长文档智能切片（Chunking）+ 相邻切片重叠去重 + 中英双语 BM25 检索 + 原文溯源高亮工具
 */

import {
  detectDocumentHeadingProfile,
  isChapterHeadingLine,
  isPrimarySectionHeadingLine
} from './structureClassifier';

const PAGE_MARKER_RE = /^---\s*第\s*(\d+)\s*页\s*---$/;
const DOC_MARKER_RE = /^===\s*文档[：:]\s*(.+?)\s*===$/;

/**
 * 将文档按真实章/节边界与段落边界切分为语义连贯的切片数组，同时记录每个切片覆盖的精确页码集合 pageNumbers
 * @param {string} rawText
 * @param {{ chunkSize?: number, overlap?: number, headingProfile?: object }} [options]
 */
export function chunkDocument(rawText, options = {}) {
  const chunkSize = options.chunkSize ?? 1200;
  const overlap = options.overlap ?? 110;

  if (!rawText || typeof rawText !== 'string') return [];
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const profile = options.headingProfile || detectDocumentHeadingProfile(normalized);
  const lines = normalized.split('\n');
  const blocks = [];
  let currentDoc = null;
  let currentPage = null;
  let currentPageNum = null;
  let currentHeading = '';
  let buffer = [];
  let bufferStart = 0;
  let cursor = 0;

  const formatPageLabel = (docName, pageLabel) => {
    if (docName && pageLabel) return `${docName} · ${pageLabel}`;
    if (docName) return docName;
    return pageLabel;
  };

  const flushBuffer = () => {
    const text = buffer.join('\n').trim();
    if (text) {
      blocks.push({
        text,
        docName: currentDoc,
        pageNum: currentPageNum,
        pageHint: formatPageLabel(currentDoc, currentPage),
        headingHint: currentHeading,
        startOffset: bufferStart,
        endOffset: bufferStart + text.length
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const docMatch = trimmed.match(DOC_MARKER_RE);
    if (docMatch) {
      flushBuffer();
      currentDoc = docMatch[1].trim();
      currentPage = null;
      currentPageNum = null;
      cursor += line.length + 1;
      bufferStart = cursor;
      continue;
    }

    const pageMatch = trimmed.match(PAGE_MARKER_RE);
    if (pageMatch) {
      flushBuffer();
      currentPageNum = Number(pageMatch[1]);
      currentPage = `第 ${currentPageNum} 页`;
      cursor += line.length + 1;
      bufferStart = cursor;
      continue;
    }

    if (
      trimmed.length <= 120 &&
      (isChapterHeadingLine(trimmed, profile) || isPrimarySectionHeadingLine(trimmed, profile))
    ) {
      flushBuffer();
      currentHeading = trimmed.replace(/^#+\s*/, '');
      bufferStart = cursor;
      buffer.push(trimmed);
      cursor += line.length + 1;
      continue;
    }

    if (trimmed === '') {
      flushBuffer();
      cursor += line.length + 1;
      bufferStart = cursor;
      continue;
    }

    if (buffer.length === 0) {
      bufferStart = cursor;
    }
    buffer.push(line);
    cursor += line.length + 1;
  }
  flushBuffer();

  const chunks = [];
  let currentText = '';
  let currentOverlapLen = 0;
  let chunkPage = null;
  let chunkDoc = null;
  let chunkPageNums = new Set();
  let chunkHeading = '';
  let chunkStart = 0;

  const buildSpanHint = (docName, fallbackHint, pageSet) => {
    const sorted = Array.from(pageSet).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
    if (sorted.length > 0) {
      const span =
        sorted.length === 1 || sorted[0] === sorted[sorted.length - 1]
          ? `第 ${sorted[0]} 页`
          : `第 ${sorted[0]}–${sorted[sorted.length - 1]} 页`;
      return docName ? `${docName} · ${span}` : span;
    }
    return fallbackHint || null;
  };

  const pushChunk = (text, pageHint, docName, pageSet, headingHint, startOffset, overlapPrefixLen = 0) => {
    const clean = text.trim();
    if (!clean) return;
    const pageNumbers = Array.from(pageSet).filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
    chunks.push({
      chunkId: `chk_${chunks.length}`,
      index: chunks.length,
      pageHint: buildSpanHint(docName, pageHint, pageSet),
      pageNumbers,
      headingHint: headingHint || '',
      docName: docName || '',
      startOffset,
      endOffset: startOffset + clean.length,
      overlapPrefixLen: Math.min(overlapPrefixLen, Math.max(0, clean.length - 20)),
      text: clean
    });
  };

  // 提取句首对齐且不劈裂 $...$ 数学公式的干净重叠尾巴（彻底杜绝切片首部出现半截断词或未闭合 LaTeX！）
  const extractCleanOverlapTail = (srcText, targetOverlap) => {
    if (!srcText || targetOverlap <= 0) return '';
    const windowLen = Math.min(srcText.length, Math.round(targetOverlap * 1.65));
    if (windowLen === srcText.length) return '';
    const startSearch = srcText.length - windowLen;
    const windowStr = srcText.slice(startSearch);
    // 在窗口前半段寻找第一个句末标点或换行后的干净起点
    let cleanRelStart = -1;
    for (let i = 0; i < windowStr.length - 16; i++) {
      const ch = windowStr[i];
      if (ch === '。' || ch === '；' || ch === '！' || ch === '？' || ch === '\n') {
        cleanRelStart = i + 1;
        break;
      }
    }
    if (cleanRelStart === -1) return '';
    const candidate = windowStr.slice(cleanRelStart).trim();
    if (candidate.length < 16) return '';
    const dollarCount = (candidate.match(/(?<!\\)\$/g) || []).length;
    if (dollarCount % 2 !== 0) return '';
    return candidate;
  };

  for (const blk of blocks) {
    if (blk.text.length > chunkSize) {
      if (currentText) {
        pushChunk(currentText, chunkPage, chunkDoc, chunkPageNums, chunkHeading, chunkStart, currentOverlapLen);
        currentText = '';
        currentOverlapLen = 0;
        chunkPageNums = new Set();
      }
      const singlePageSet = blk.pageNum !== null ? new Set([blk.pageNum]) : new Set();
      let pos = 0;
      while (pos < blk.text.length) {
        let end = Math.min(pos + chunkSize, blk.text.length);
        if (end < blk.text.length) {
          const slice = blk.text.slice(pos, end);
          // 从后向前寻找句末标点或段落边界，且保证前缀内 $...$ 公式成对闭合、不以悬空冒号结尾
          let bestBreak = -1;
          for (let k = slice.length - 1; k >= Math.floor(chunkSize * 0.45); k--) {
            const ch = slice[k];
            if (ch === '。' || ch === '；' || ch === '！' || ch === '？' || ch === '\n') {
              const prefixCandidate = slice.slice(0, k + 1);
              if (/[：:]\s*$/.test(prefixCandidate)) continue;
              const dCnt = (prefixCandidate.match(/(?<!\\)\$/g) || []).length;
              if (dCnt % 2 === 0) {
                bestBreak = k;
                break;
              }
            }
          }
          if (bestBreak > 0) {
            end = pos + bestBreak + 1;
          }
        }
        const corePiece = blk.text.slice(pos, end);
        const prevSlice = pos > 0 ? blk.text.slice(Math.max(0, pos - Math.round(overlap * 1.8)), pos) : '';
        const ovTail = prevSlice ? extractCleanOverlapTail(`。${prevSlice}`, overlap) : '';
        const finalPiece = ovTail ? `${ovTail}\n${corePiece}` : corePiece;
        const ovLen = ovTail ? ovTail.length + 1 : 0;
        pushChunk(
          finalPiece,
          blk.pageHint,
          blk.docName,
          singlePageSet,
          blk.headingHint,
          blk.startOffset + pos,
          ovLen
        );
        if (end >= blk.text.length) break;
        pos = end;
      }
      continue;
    }

    const headingChanged =
      currentText && blk.headingHint && chunkHeading && blk.headingHint !== chunkHeading;
    if (currentText && (currentText.length + blk.text.length + 1 > chunkSize || headingChanged)) {
      pushChunk(currentText, chunkPage, chunkDoc, chunkPageNums, chunkHeading, chunkStart, currentOverlapLen);
      const tail = !headingChanged && overlap > 0 ? extractCleanOverlapTail(currentText, overlap) : '';
      currentText = tail ? `${tail}\n${blk.text}` : blk.text;
      currentOverlapLen = tail ? tail.length + 1 : 0;
      chunkPage = blk.pageHint || chunkPage;
      chunkDoc = blk.docName || chunkDoc;
      chunkPageNums = blk.pageNum !== null ? new Set([blk.pageNum]) : new Set();
      chunkHeading = blk.headingHint || chunkHeading;
      chunkStart = blk.startOffset;
    } else {
      if (!currentText) {
        chunkPage = blk.pageHint;
        chunkDoc = blk.docName;
        chunkPageNums = blk.pageNum !== null ? new Set([blk.pageNum]) : new Set();
        chunkHeading = blk.headingHint;
        chunkStart = blk.startOffset;
        currentText = blk.text;
        currentOverlapLen = 0;
      } else {
        currentText = `${currentText}\n${blk.text}`;
        if (!chunkPage && blk.pageHint) chunkPage = blk.pageHint;
        if (!chunkDoc && blk.docName) chunkDoc = blk.docName;
        if (blk.pageNum !== null) chunkPageNums.add(blk.pageNum);
        if (!chunkHeading && blk.headingHint) chunkHeading = blk.headingHint;
      }
    }
  }

  if (currentText) {
    pushChunk(currentText, chunkPage, chunkDoc, chunkPageNums, chunkHeading, chunkStart, currentOverlapLen);
  }

  return chunks;
}

/**
 * 展示或拼接相邻切片时，自动剥离后一个切片中与前一个切片完全重叠的头部文本，避免重复阅读与重复消耗 Token
 */
export function deduplicateAdjacentChunks(chunks) {
  if (!Array.isArray(chunks) || chunks.length <= 1) return chunks || [];
  const sorted = [...chunks].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const result = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const prev = result[result.length - 1];
    const cur = sorted[i];
    let displayText = cur.text;

    if (typeof prev.index === 'number' && cur.index === prev.index + 1) {
      if (cur.overlapPrefixLen > 0 && cur.overlapPrefixLen < cur.text.length) {
        const candidate = cur.text.slice(cur.overlapPrefixLen).trim();
        if (candidate.length >= 20) {
          displayText = candidate;
        }
      } else {
        // 兜底：检测尾部与头部的最长重叠子串
        const maxCheck = Math.min(220, prev.text.length, cur.text.length);
        for (let len = maxCheck; len >= 24; len--) {
          if (prev.text.endsWith(cur.text.slice(0, len))) {
            const candidate = cur.text.slice(len).trim();
            if (candidate.length >= 20) displayText = candidate;
            break;
          }
        }
      }
    }

    result.push({ ...cur, text: displayText });
  }
  return result;
}

/**
 * 中英双语轻量分词器：英文/数字词元 + 中文 unigram & bigram
 */
export function tokenize(text) {
  if (!text) return [];
  const lower = String(text).toLowerCase();
  const tokens = [];

  const latinMatches = lower.match(/[a-z0-9_]+/g);
  if (latinMatches) {
    for (const w of latinMatches) {
      if (w.length >= 1) tokens.push(w);
    }
  }

  const cjkRuns = lower.match(/[\u4e00-\u9fff]+/g);
  if (cjkRuns) {
    for (const run of cjkRuns) {
      for (let i = 0; i < run.length; i++) {
        tokens.push(run[i]);
        if (i + 1 < run.length) {
          tokens.push(run.slice(i, i + 2));
        }
      }
    }
  }

  return tokens;
}

const BM25_CORPUS_INDEX_CACHE = new WeakMap();

function getOrBuildBm25CorpusIndex(chunks) {
  const cached = BM25_CORPUS_INDEX_CACHE.get(chunks);
  if (cached && cached.length === chunks.length) return cached;

  const N = chunks.length;
  const docTokenCounts = new Array(N);
  const df = new Map();
  let totalLen = 0;

  for (let i = 0; i < N; i++) {
    const ch = chunks[i];
    const hay = `${ch.headingHint || ''}\n${ch.text}`.toLowerCase();
    const toks = tokenize(hay);
    totalLen += toks.length;
    const tf = new Map();
    for (const t of toks) {
      tf.set(t, (tf.get(t) || 0) + 1);
    }
    docTokenCounts[i] = { tf, len: toks.length, hay };
    for (const term of tf.keys()) {
      df.set(term, (df.get(term) || 0) + 1);
    }
  }

  const built = {
    length: N,
    docTokenCounts,
    df,
    avgdl: totalLen / Math.max(1, N)
  };
  BM25_CORPUS_INDEX_CACHE.set(chunks, built);
  return built;
}

/**
 * 使用 BM25 + 关键词精确命中加权检索与指定知识点最相关的原文切片
 * 支持相邻同节切片补全（防止跨页推导/公式被拦腰截断）与相邻重叠去重
 */
export function retrieveRelevantChunks(chunks, nodeMeta, options = {}) {
  const topK = options.topK ?? 5;
  const maxChars = options.maxChars ?? 8500;
  const expandNeighbors = options.expandNeighbors ?? true;

  if (!Array.isArray(chunks) || chunks.length === 0) {
    return { chunks: [], matchedTerms: [], scores: {} };
  }

  const keywords = (nodeMeta?.sourceKeywords || []).filter(Boolean);
  const queryParts = [
    nodeMeta?.title || '',
    nodeMeta?.title || '',
    keywords.join(' '),
    keywords.join(' '),
    nodeMeta?.chapterTitle || '',
    nodeMeta?.brief || ''
  ];
  const queryTokens = tokenize(queryParts.join(' '));

  const N = chunks.length;
  const { docTokenCounts, df, avgdl } = getOrBuildBm25CorpusIndex(chunks);
  const k1 = 1.5;
  const b = 0.75;

  const queryTermSet = Array.from(new Set(queryTokens));
  const titleLower = (nodeMeta?.title || '').toLowerCase();
  const chapterLower = (nodeMeta?.chapterTitle || '').toLowerCase();

  const scored = chunks.map((ch, idx) => {
    const { tf, len, hay } = docTokenCounts[idx];
    let score = 0;

    for (const q of queryTermSet) {
      const f = tf.get(q) || 0;
      if (f === 0) continue;
      const nq = df.get(q) || 0;
      const idf = Math.log((N - nq + 0.5) / (nq + 0.5) + 1);
      const lenBoost = q.length >= 2 ? 1.5 : 0.7;
      score +=
        idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * len) / Math.max(1, avgdl)))) * lenBoost;
    }

    const matched = [];
    for (const kw of keywords) {
      const kwLow = kw.toLowerCase().trim();
      if (kwLow && hay.includes(kwLow)) {
        score += 4.5;
        matched.push(kw);
      }
    }
    if (titleLower.length >= 2 && hay.includes(titleLower)) {
      score += 5.5;
      matched.push(nodeMeta.title);
    }
    if (
      chapterLower &&
      ch.headingHint &&
      ch.headingHint.toLowerCase().includes(chapterLower.slice(0, 6))
    ) {
      score += 2.0;
    }

    return { chunk: ch, score, matched };
  });

  scored.sort((a, bItem) => bItem.score - a.score || a.chunk.index - bItem.chunk.index);

  const selected = [];
  const selectedIds = new Set();
  let charBudget = 0;
  const matchedTermsSet = new Set();
  const scores = {};

  for (const item of scored) {
    if (selected.length >= topK) break;
    if (item.score <= 0 && selected.length > 0) break;
    if (selected.length > 0 && charBudget + item.chunk.text.length > maxChars) continue;

    selected.push({ ...item.chunk, score: Number(item.score.toFixed(2)) });
    selectedIds.add(item.chunk.chunkId);
    scores[item.chunk.chunkId] = Number(item.score.toFixed(2));
    charBudget += item.chunk.text.length;
    item.matched.forEach((m) => matchedTermsSet.add(m));
  }

  // 若最高分切片与紧随其后的切片同属一个小节，自动补全后续切片防止跨页公式/推导被截断
  if (expandNeighbors && selected.length > 0 && selected.length < topK) {
    const primary = selected[0];
    const nextChunk = chunks[primary.index + 1];
    if (
      nextChunk &&
      !selectedIds.has(nextChunk.chunkId) &&
      primary.headingHint &&
      nextChunk.headingHint === primary.headingHint &&
      charBudget + nextChunk.text.length <= maxChars
    ) {
      selected.push({ ...nextChunk, score: scores[nextChunk.chunkId] ?? 0 });
      selectedIds.add(nextChunk.chunkId);
    }
  }

  selected.sort((a, bItem) => a.index - bItem.index);

  return {
    chunks: deduplicateAdjacentChunks(selected),
    matchedTerms: Array.from(matchedTermsSet),
    scores
  };
}

/**
 * 超长文档分段器（用于阶段一大纲抽取 Map-Reduce，避免硬截断丢失后半章节）
 */
export function splitForMacroOutline(rawText, maxSegmentChars = 35000) {
  if (!rawText) return [];
  if (rawText.length <= maxSegmentChars) return [rawText];

  const chunks = chunkDocument(rawText, { chunkSize: 1600, overlap: 0 });
  const segments = [];
  let current = '';

  for (const ch of chunks) {
    const piece = `${ch.pageHint ? `\n--- ${ch.pageHint} ---\n` : ''}${ch.text}`;
    if (current.length + piece.length > maxSegmentChars && current.length > 0) {
      segments.push(current.trim());
      current = piece;
    } else {
      current += `\n\n${piece}`;
    }
  }
  if (current.trim()) segments.push(current.trim());
  return segments;
}

/**
 * 在原文纯文本中高亮关键词并返回安全 HTML（用于原文溯源卡片）
 */
export function highlightSourceHtml(plainText, terms = []) {
  const escaped = String(plainText || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const uniqueTerms = Array.from(
    new Set(
      terms
        .map((t) => String(t || '').trim())
        .filter((t) => t.length >= 2)
    )
  ).sort((a, b) => b.length - a.length);

  if (uniqueTerms.length === 0) return escaped;

  const escapedTerms = uniqueTerms.map((t) =>
    t
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  );
  const regex = new RegExp(`(${escapedTerms.join('|')})`, 'gi');
  return escaped.replace(regex, '<mark class="source-hl">$1</mark>');
}
