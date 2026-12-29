/**
 * 文档与 PDF/DOCX 提取文本深度清洗器（支持整本教材与多文档合集）
 * - 接入 encodingGuard 彻底清除 PUA 乱码字形、康熙部首异体字、孤立代理项与控制字符
 * - 智能识别并剥离整本教材前部的「目录（TOC）」页码索引区，防止目录与正文重复建章
 * - 去除跨页重复页眉、页脚、孤立页码，修复中文多余空格与句中硬折行，保留真实标题与公式结构
 */

import { sanitizeGarbledText, scrubOcrNoise, cleanHeadingTitle } from './encodingGuard';
import {
  canonicalHeadingIdentity,
  isValidTwoLevelNumericSection,
  FRONT_MATTER_HEADING_RE,
  BACK_MATTER_HEADING_RE
} from './structureClassifier';
import { isColophonPage, isColophonLine, isValidSlideTopicTitle } from '../services/pdfPageQuality';
import { isHardOcrGarbageLine } from './scientificFormulaPack';

const PAGE_MARKER_RE = /^---\s*第\s*(\d+)\s*页\s*---$/;
const DOC_MARKER_RE = /^===\s*(?:文档|书签[章节])[：:].+?===$/;
const BARE_CHAPTER_PREFIX_RE = /^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章节篇讲部]|Chapter\s+[IVX0-9]+)$/i;
const LEADING_PAGENUM_HEADING_HEADER_RE =
  /^\d{1,4}\s+(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章节篇讲部]|Chapter\s+[IVX0-9]+|§\s*\d)/i;
const ARCHIVE_WATERMARK_RE =
  /anna'?s\s*archive|duxiu\s*collection|annas-archive\.org|z-library|libgen\.|document\s+generated\s+by\s+anna|images\s+have\s+been\s+losslessly\s+embedded/i;
const STANDALONE_PAGE_NUM_RE =
  /^(?:[-—–·\s]*\d{1,4}[-—–·\s]*|第\s*\d+\s*页(?:\s*[/共]\s*第?\s*\d+\s*页?)?|Page\s*\d+(?:\s*(?:of|\/)\s*\d+)?|\d+\s*\/\s*\d+)$/i;
const TOC_HEADER_RE = /^(?:[目日]\s*[录汞錄]|总\s*目\s*录|contents|table\s+of\s+contents)$/i;
const TOC_DOT_LEADER_RE = /^.{2,72}[.·…．_—-]{3,}\s*\(?\d{1,4}\)?\s*$/;
const TOC_SPACE_PAGE_RE =
  /^(?:第[一二三四五六七八九十百零0-9]+[章节篇讲部]|Chapter\s+\d+|§\s*\d+(?:[.-]\d+)*|\d+(?:[.-]\d+){1,3})\s+[^。！？；=]{2,46}?\s+\(?\d{1,4}\)?$/i;
const STRUCTURAL_LINE_RE =
  /^(?:#{1,6}\s+|===\s*(?:文档|书签[章节])|第[一二三四五六七八九十百零0-9]+[章节篇讲部]|模块[一二三四五六七八九十0-9]+|专题[一二三四五六七八九十0-9]+|Chapter\s+\d+|Section\s+\d+|§\s*\d+|(?:[1-9]\d?(?:\.\d{1,2}){1,2}|[1-9]\d?-[1-9]\d?)(?:[\s、.)）]|(?=[\u4e00-\u9fff《（(]))(?=[^\n=]*[\u4e00-\u9fff]{2})|[(（][一二三四五六七八九十0-9a-dA-D]+[)）]|[一二三四五六七八九十]+、|【[^】\n]{1,26}】|\*\*[^*\n]{2,26}\*\*[：:\s]*$|[-*•●▪◆▸]\s+|\$\$|```|---)/i;

/**
 * 判断某行是否像独立标题（短行、无句末标点、非公式等式）
 */
const PROSE_CLAUSE_HINT_RE =
  /(?:如果|因为|所以|我们|可以|对于|具有|通过|认为|抽取|测量|得到|以下|如下|其中|可知|称为|是指|则是|就是|不是|或者|并且|而且|虽然|但是|然而|因此|于是|显然|注意|假设|已知|求证|证明)/;
const DANGLING_LINE_END_RE =
  /[，,、的了着个一种简为是和与及或把将对由从在有下上其该此每各若当]$/;

function looksLikeHeading(line) {
  const t = line.trim();
  if (!t || t.length > 56) return false;
  if (/[a-zA-Z]-$/.test(t)) return false;
  if (STRUCTURAL_LINE_RE.test(t)) return true;
  if (/[。！？；，、.,;:!?=-]$/.test(t)) return false;
  if (DANGLING_LINE_END_RE.test(t) || PROSE_CLAUSE_HINT_RE.test(t)) return false;
  if (t.length >= 2 && t.length <= 18 && !/[，,；;。：:]/.test(t) && !/^\d+$/.test(t)) {
    return /^[\u4e00-\u9fffA-Za-z0-9\s—()（）《》·\-§]+$/.test(t);
  }
  return false;
}

const SLIDE_AGENDA_HEADER_RE =
  /^(?:本章(?:主要)?内容|本讲(?:主要)?内容|主要内容|课程大纲|教学内容|内容提要|学习提纲|提纲|纲要|outline|agenda|contents)$/i;

function isAgendaOrOutlineBucket(lines = []) {
  const nonEmpty = lines
    .map((l) => l.trim())
    .filter((l) => l && !DOC_MARKER_RE.test(l) && !STANDALONE_PAGE_NUM_RE.test(l));
  if (nonEmpty.length < 3) return false;
  const hasAgendaHeader = nonEmpty.slice(0, 3).some((l) => SLIDE_AGENDA_HEADER_RE.test(l.replace(/\s+/g, '')));
  const sentenceLines = nonEmpty.filter((l) => /[。！？]/.test(l) && l.length >= 22).length;
  if (hasAgendaHeader && sentenceLines <= 1) return true;
  const shortHeadingLike = nonEmpty.filter((l) => l.length <= 34 && !/[。！？；=]/.test(l)).length;
  return nonEmpty.length >= 4 && sentenceLines === 0 && shortHeadingLike / nonEmpty.length >= 0.8;
}

/**
 * 清理单行中的 PDF 字符间距噪声
 */
function cleanLineSpacing(line) {
  let s = line
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200b-\u200f\ufeff]/g, '')
    .replace(/\t+/g, ' ')
    .replace(/[ ]{2,}/g, ' ')
    .trim();

  // 修复 PDF 逐字输出导致的任意长度中文间多余空格（正向前瞻一次到位，同时保留“1.1 绪论”中的标题编号空格）
  s = s
    .replace(/([\u4e00-\u9fff])[ \t]+(?=[\u4e00-\u9fff])/g, '$1')
    .replace(/([\u4e00-\u9fff])[ \t]+([，。！？；：、（）《》【】“”‘’])/g, '$1$2')
    .replace(/([，。！？；：、（）《》【】“”‘’])[ \t]+([\u4e00-\u9fff])/g, '$1$2')
    // 修正 OCR/PDF 在纯中文分句间混入的英文半角标点（严控左右均为汉字，绝不触碰公式 f(x,y) 或比例 1:2）
    .replace(/([\u4e00-\u9fff]),[ \t]*(?=[\u4e00-\u9fff])/g, '$1，')
    .replace(/([\u4e00-\u9fff]);[ \t]*(?=[\u4e00-\u9fff])/g, '$1；')
    .replace(/([\u4e00-\u9fff]):[ \t]*(?=[\u4e00-\u9fff])/g, '$1：');

  return s;
}

/**
 * 检测跨页重复页眉/页脚（同时精准识别教材奇偶页重复出现的“第X章 ... / 第X节 ... 7”页眉！）
 * 严禁将包含句号/分号/等号的正文命题或公式误判为页眉页脚，且对章/节型页眉保留首次正文出现、仅剥离后续页首/页尾重复出现！
 */
function detectRunningHeadersFooters(pages) {
  const plainNoiseSet = new Set();
  const repeatedHeadingEdgeKeys = new Set();
  if (pages.length < 3) return { plainNoiseSet, repeatedHeadingEdgeKeys };

  const plainFreq = new Map();
  const headingFreq = new Map();

  for (const pageLines of pages) {
    const plainCandidates = new Set();
    const headingCandidates = new Set();
    const nonEmpty = pageLines.filter((l) => l.trim().length > 0 && !DOC_MARKER_RE.test(l.trim()));
    if (nonEmpty.length === 0) continue;
    const edgeLines =
      nonEmpty.length === 1 ? [nonEmpty[0]] : [nonEmpty[0], nonEmpty[nonEmpty.length - 1]];
    for (const l of edgeLines) {
      const cleaned = scrubOcrNoise(cleanLineSpacing(l));
      if (!cleaned || /[。！？；=≤≥≈]/.test(cleaned)) continue;
      if (/^===\s*(?:文档|书签[章节])/.test(cleaned)) continue;

      const idObj = canonicalHeadingIdentity(cleaned);
      if (idObj.kind !== 'generic' || STRUCTURAL_LINE_RE.test(cleaned)) {
        if (cleaned.length <= 52 && idObj.key.length > 5) {
          headingCandidates.add(idObj.key);
        }
        continue;
      }

      const norm = cleanHeadingTitle(cleaned).replace(/\d+/g, '#');
      if (norm.length >= 2 && norm.length <= 42) {
        plainCandidates.add(norm);
      }
    }
    for (const c of plainCandidates) {
      plainFreq.set(c, (plainFreq.get(c) || 0) + 1);
    }
    for (const hc of headingCandidates) {
      headingFreq.set(hc, (headingFreq.get(hc) || 0) + 1);
    }
  }

  const plainThreshold = Math.max(3, Math.ceil(pages.length * 0.35));
  for (const [norm, count] of plainFreq.entries()) {
    if (count >= plainThreshold) plainNoiseSet.add(norm);
  }
  // 同一章/节标题在 >= 2 个页面的首行/末行重复出现，即判定为奇偶页眉候选（保留首次出现，剥离后续重复页眉）
  for (const [hKey, count] of headingFreq.entries()) {
    if (count >= 2) repeatedHeadingEdgeKeys.add(hKey);
  }

  return { plainNoiseSet, repeatedHeadingEdgeKeys };
}


/* ------------------------------------------------------------------ */
/* 书前/书后辅文、目录页、重复页与 OCR 页眉错字的结构级识别             */
/* ------------------------------------------------------------------ */

const TOC_HEADING_LINE_RE =
  /^(?:第\s*([一二三四五六七八九十百零0-9]+)\s*[章篇]|第\s*[一二三四五六七八九十百零0-9]+\s*节|([1-9]\d?)(?:\.\d{1,2}){1,3}(?!\d)|§\s*(\d{1,2}))\s*\S/;
const CN_NUM_SIMPLE = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const BODY_START_RE =
  /^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章篇讲]|Chapter\s+[1IVX]|===\s*(?:书签章|文档)|绪\s*论|引\s*言|导\s*论|概\s*论|总\s*论|1\s*[.、]?\s*(?:绪论|概述|引言|导论))/i;
const CHAPTER_NARRATIVE_RE =
  /讨论了|介绍了|讲述了|阐述了|研究了|推导了|证明了|给出了|说明了|叙述了|指出|可知|可得|可以看到|这些|某些|我们|已经|主要介绍|主要讨论|本章将|下面|如下/;

function cnOrArabic(raw) {
  const s = String(raw || '');
  if (/^\d+$/.test(s)) return Number(s);
  if (s.length === 1 && CN_NUM_SIMPLE[s]) return CN_NUM_SIMPLE[s];
  if (s.startsWith('十')) return 10 + (CN_NUM_SIMPLE[s[1]] || 0);
  if (s.length >= 2 && s[1] === '十') return (CN_NUM_SIMPLE[s[0]] || 0) * 10 + (CN_NUM_SIMPLE[s[2]] || 0);
  return null;
}

function nonMarkerLines(lines) {
  return lines
    .map((l) => l.trim())
    .filter((l) => l && !DOC_MARKER_RE.test(l) && !PAGE_MARKER_RE.test(l) && !STANDALONE_PAGE_NUM_RE.test(l));
}

/**
 * 结构化识别教材目录页（即使 OCR 把“目录”识别成“日汞”、或把点线页码识别成“站”等乱码）
 */
export function isStructuralTocBucket(lines, { pIdx = 0, total = 1, pageNum = null } = {}) {
  const ne = nonMarkerLines(lines);
  if (ne.length < 3) return false;
  const inFront = (pageNum !== null && pageNum <= 35) || pIdx < Math.max(3, total * 0.22);
  const hasHeader = ne.slice(0, 3).some((l) => TOC_HEADER_RE.test(l.replace(/^#{1,6}\s*/, '').replace(/\s+/g, '')));
  const sentences = ne.reduce((acc, l) => acc + (l.match(/[。！？]/g) || []).length, 0);
  let headingCount = 0;
  let tocLike = 0;
  const majors = new Set();
  for (const l of ne) {
    if (l.length > 64) continue;
    if (TOC_DOT_LEADER_RE.test(l) || TOC_SPACE_PAGE_RE.test(l) || /[\u4e00-\u9fff）)]\s*[.·…]{2,}\s*\d{0,4}$/.test(l)) tocLike += 1;
    const m = l.match(TOC_HEADING_LINE_RE);
    if (!m || /[。！？；=]/.test(l)) continue;
    headingCount += 1;
    const maj = m[1] ? cnOrArabic(m[1]) : m[2] ? Number(m[2]) : m[3] ? Number(m[3]) : null;
    if (maj !== null) majors.add(maj);
  }
  if (hasHeader && sentences <= 3 && (inFront || headingCount >= 3)) return true;
  const headingRatio = headingCount / ne.length;
  if (inFront && headingCount >= 3 && majors.size >= 2 && sentences <= 2 && headingRatio >= 0.35) return true;
  if (headingCount >= 5 && majors.size >= 3 && sentences <= 1 && headingRatio >= 0.5) return true;
  if (inFront && tocLike >= 4 && sentences <= 2) return true;
  return false;
}

/** 规范化后的页内行集合，用于识别同一物理页被重复拼接（历史缓存中整章页面被多个小节重复领取） */
const normLineKey = (l) => l.replace(/\s+/g, '').slice(0, 80);

/** 标题候选打分：越像干净的规范标题得分越高（用于从 OCR 错字页眉中多数投票选出正确章节名） */
function scoreHeadingBody(body) {
  const b = String(body || '').trim();
  if (!b) return -20;
  let score = 0;
  const cjk = (b.match(/[\u4e00-\u9fff]/g) || []).length;
  if (cjk < 2) score -= 8;
  if (isValidSlideTopicTitle(b, 30)) score += 4;
  if (/[A-Z]{2,}/.test(b)) score -= 8;
  if (/[A-Za-z]/.test(b) && cjk > 0) score -= 2;
  if (/[◎○●□■◇◆¤※★☆▲△▼▽]/.test(b)) score -= 8;
  if (/[站]$/.test(b)) score -= 5;
  if (/[\d]{2,}$/.test(b)) score -= 3;
  if (/[，,。；;：:]/.test(b)) score -= 6;
  return score;
}

/**
 * 解析“结构化标题行”（第X章 / 第X节 / X.Y），支持剥离偶页/奇页页眉前后页码与目录点线页码。正文叙述句一律返回 null。
 */
function parseStructuralHeading(cleaned) {
  const rawT = String(cleaned || '').trim();
  if (!rawT || rawT.length > 60 || /[。！？；=≈≤≥]/.test(rawT)) return null;
  const t = rawT
    .replace(/^\d{1,4}\s+(?=第\s*[一二三四五六七八九十百零0-9]+\s*[章节篇讲部]|§?\s*\d{1,2}[.-]\d{1,2})/, '')
    .replace(/\s*(?:[.·…．_—-]{2,}\s*)?\(?\d{1,4}\)?\s*$/, '')
    .trim();
  if (!t || t.length > 46) return null;
  const id = canonicalHeadingIdentity(t);
  if (id.kind === 'chap' || id.kind === 'cnsec') {
    if (!Number.isFinite(id.order)) return null;
    const body = cleanHeadingTitle(String(id.cleanBody || '').replace(/^[，,、：:.\s—-]+/, '').trim());
    const outsideParens = body.replace(/[(（][^()（）]*[)）]/g, '');
    if (body.length > 26 || /[，,；;]/.test(outsideParens) || CHAPTER_NARRATIVE_RE.test(outsideParens)) return null;
    const prefixM = t.match(/^(第\s*[一二三四五六七八九十百零0-9]+\s*[章篇讲部节])/);
    if (!prefixM) return null;
    if (id.kind === 'chap' && /[篇部]$/.test(prefixM[1])) return null;
    return { kind: id.kind, order: id.order, major: null, body, prefix: prefixM[1].replace(/\s+/g, '') };
  }
  if (id.kind === 'numsec') {
    if (!isValidTwoLevelNumericSection(t, true, false)) return null;
    const body = cleanHeadingTitle(String(id.cleanBody || '').trim());
    return { kind: 'numsec', order: id.order, major: id.major, body, prefix: `${id.major}.${id.order}` };
  }
  return null;
}

function scopedHeadingKey(info, docSeg, curChap) {
  if (info.kind === 'chap') return `chap:${docSeg}:${info.order}`;
  if (info.kind === 'cnsec') return `cnsec:${docSeg}:${curChap}:${info.order}`;
  return `numsec:${docSeg}:${info.major}.${info.order}`;
}

/**
 * 清洗并重组 PDF/DOCX/MD/TXT 原文文本，彻底消除乱码、目录页干扰与跨页噪声，并记录全部有效正文页码
 * @param {string} rawText
 * @returns {{ text: string, stats: { removedLines: number, mergedWraps: number, garbledRemoved: number, substantivePages: number[] } }}
 */
export function cleanExtractedText(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    return {
      text: '',
      stats: { removedLines: 0, mergedWraps: 0, garbledRemoved: 0, substantivePages: [] }
    };
  }

  const sanitized = sanitizeGarbledText(rawText);
  const garbledRemoved = sanitized.garbledCharsRemoved + sanitized.garbledLinesRemoved;

  const normalized = sanitized.text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');

  // 按页分组以便识别跨页页眉页脚与教材目录页
  const pageBuckets = [];
  let curBucket = { marker: null, pageNum: null, lines: [] };
  for (const line of rawLines) {
    const trimmed = line.trim();
    const pm = trimmed.match(PAGE_MARKER_RE);
    if (pm) {
      if (curBucket.marker || curBucket.lines.length > 0) pageBuckets.push(curBucket);
      curBucket = { marker: trimmed, pageNum: Number(pm[1]), lines: [] };
    } else {
      curBucket.lines.push(line);
    }
  }
  if (curBucket.marker || curBucket.lines.length > 0) pageBuckets.push(curBucket);

  const isMultiPage = pageBuckets.filter((b) => b.pageNum !== null).length >= 3;

  // ① 同一文档内同一页码被重复拼接时，剔除已经输出过的行（保留新出现的书签/补充行）
  {
    let docSeg = 0;
    const seenPageLines = new Map();
    for (const b of pageBuckets) {
      if (b.lines.some((l) => /^===\s*文档[：:]/.test(l.trim()))) docSeg += 1;
      if (b.pageNum === null) continue;
      const key = `${docSeg}:${b.pageNum}`;
      const prevSet = seenPageLines.get(key);
      if (!prevSet) {
        seenPageLines.set(key, new Set(b.lines.map((l) => normLineKey(l)).filter((k) => k.length >= 2)));
        continue;
      }
      const kept = [];
      let dropped = 0;
      for (const l of b.lines) {
        const lt = l.trim();
        const k = normLineKey(l);
        if (lt && !DOC_MARKER_RE.test(lt) && k.length >= 2 && prevSet.has(k)) {
          dropped += 1;
          continue;
        }
        kept.push(l);
        if (k.length >= 2) prevSet.add(k);
      }
      if (dropped > 0) b.lines = kept;
    }
  }

  // ② 结构化目录页识别（多页文档 + 紧邻目录尾页延续识别）
  const tocBucketIdx = new Set();
  if (isMultiPage) {
    for (let i = 0; i < pageBuckets.length; i++) {
      const b = pageBuckets[i];
      if (isStructuralTocBucket(b.lines, { pIdx: i, total: pageBuckets.length, pageNum: b.pageNum })) {
        tocBucketIdx.add(i);
      } else if (
        i > 0 &&
        tocBucketIdx.has(i - 1) &&
        ((b.pageNum !== null && b.pageNum <= 35) || i < Math.max(4, pageBuckets.length * 0.24)) &&
        !b.lines.some((l) => /^===\s*(?:文档|书签[章节])[：:]/.test(l.trim()))
      ) {
        const ne = nonMarkerLines(b.lines);
        const periods = ne.reduce((acc, l) => acc + (l.match(/[。！？]/g) || []).length, 0);
        const hasTocEntry = ne.some(
          (l) => TOC_HEADING_LINE_RE.test(l) || TOC_DOT_LEADER_RE.test(l) || TOC_SPACE_PAGE_RE.test(l)
        );
        const startsChap1WithProse =
          periods >= 2 && ne.some((l) => /^第\s*[一1]\s*章/.test(l));
        if (hasTocEntry && periods <= 1 && !startsChap1WithProse) {
          tocBucketIdx.add(i);
        }
      }
    }
  }

  // ③ 预扫描全书（含目录页与奇偶页页眉）结构化标题多数投票：即使章首页大字艺术横幅被 OCR 毁损（如 "第3章 Lem B"），也能从目录与偶页眉精准找回真实章节名！
  const headingVotes = new Map();
  const docHasChap1 = new Set();
  {
    let docSeg = 0;
    let curChap = 0;
    for (let i = 0; i < pageBuckets.length; i++) {
      const isTocPage = tocBucketIdx.has(i);
      for (const raw of pageBuckets[i].lines) {
        const rt = raw.trim();
        if (!rt) continue;
        if (/^===\s*文档[：:]/.test(rt)) {
          docSeg += 1;
          curChap = 0;
          continue;
        }
        const bm = rt.match(/^===\s*书签[章节][：:]\s*(.+?)\s*===$/);
        const candidate = bm ? bm[1] : rt.length <= 68 ? scrubOcrNoise(cleanLineSpacing(rt)) : '';
        const info = candidate ? parseStructuralHeading(candidate) : null;
        if (!info) continue;
        if (info.kind === 'chap') {
          curChap = info.order;
          if (!isTocPage && info.order === 1) docHasChap1.add(docSeg);
        }
        if (!info.body || scoreHeadingBody(info.body) < -2) continue;
        // 目录页只接纳干净规范的中文标题（排除带“站”等 OCR 尾损的残行）
        if (isTocPage && scoreHeadingBody(info.body) < 2) continue;
        const key = scopedHeadingKey(info, docSeg, curChap);
        if (!headingVotes.has(key)) headingVotes.set(key, new Map());
        const m = headingVotes.get(key);
        const weight = bm ? 9 : isTocPage ? 5 : 3;
        m.set(info.body, (m.get(info.body) || 0) + weight);
      }
    }
  }
  const bestHeadingBody = (key) => {
    const m = headingVotes.get(key);
    if (!m) return null;
    let best = null;
    let bestScore = -Infinity;
    for (const [body, votes] of m.entries()) {
      const sc = votes + scoreHeadingBody(body);
      if (sc > bestScore) {
        bestScore = sc;
        best = body;
      }
    }
    return best && scoreHeadingBody(best) >= 0 ? best : null;
  };

  // 汇总首文档的权威章名与节名映射表，供章节树规整阶段补全缺失/横幅损毁的章节名
  const authoritativeChapterTitles = {};
  const authoritativeSectionTitles = {};
  for (const key of headingVotes.keys()) {
    const chapM = key.match(/^chap:0:(\d+)$/);
    if (chapM) {
      const best = bestHeadingBody(key);
      if (best) authoritativeChapterTitles[Number(chapM[1])] = best;
      continue;
    }
    const secM = key.match(/^numsec:0:(\d+\.\d+)$/);
    if (secM) {
      const best = bestHeadingBody(key);
      if (best) authoritativeSectionTitles[secM[1]] = best;
    }
  }

  const { plainNoiseSet, repeatedHeadingEdgeKeys } = detectRunningHeadersFooters(
    pageBuckets.filter((_, i) => !tocBucketIdx.has(i)).map((p) => p.lines)
  );
  const emittedStructuralKeys = new Set();
  let structDocSeg = 0;
  let structCurChap = 0;
  let inFrontMatterZone = false;
  let inBackMatterZone = false;
  let bodyStarted = false;
  const seenHeadingIdentities = new Set();

  let removedLines = sanitized.garbledLinesRemoved;
  let mergedWraps = 0;
  const cleanedPages = [];
  const substantivePages = [];
  let inTocZone = false;
  let nonTocStreak = 0;

  for (let pIdx = 0; pIdx < pageBuckets.length; pIdx++) {
    const bucket = pageBuckets[pIdx];
    if (tocBucketIdx.has(pIdx)) {
      const preservedMarkers = bucket.lines.map((l) => l.trim()).filter((l) => DOC_MARKER_RE.test(l));
      removedLines += bucket.lines.length - preservedMarkers.length;
      if (preservedMarkers.length > 0) cleanedPages.push(preservedMarkers.join('\n'));
      for (const mk of preservedMarkers) {
        if (/^===\s*文档[：:]/.test(mk)) {
          structDocSeg += 1;
          structCurChap = 0;
          inFrontMatterZone = false;
          inBackMatterZone = false;
          bodyStarted = false;
        }
      }
      continue;
    }
    const isFrontRegion =
      isMultiPage && !bodyStarted && ((bucket.pageNum !== null && bucket.pageNum <= 30) || pIdx < Math.max(3, pageBuckets.length * 0.18));
    const isBackRegion = isMultiPage && pageBuckets.length >= 12 && pIdx >= pageBuckets.length * 0.7;
    if (inFrontMatterZone && !isFrontRegion) inFrontMatterZone = false;
    // 剥离教材前几页或末页的版权页 / CIP 在版编目页（保留其中的文档/书签锚点行）
    if (
      pageBuckets.length >= 2 &&
      (bucket.pageNum === null || bucket.pageNum <= 8 || pIdx >= pageBuckets.length - 3)
    ) {
      const joinedBucket = bucket.lines.filter((l) => !DOC_MARKER_RE.test(l.trim())).join('\n');
      if (isColophonPage(joinedBucket)) {
        const preservedMarkers = bucket.lines
          .map((l) => l.trim())
          .filter((l) => DOC_MARKER_RE.test(l));
        removedLines += bucket.lines.length - preservedMarkers.length;
        if (preservedMarkers.length > 0) {
          cleanedPages.push(preservedMarkers.join('\n'));
        }
        continue;
      }
    }
    const bucketIsAgenda = isAgendaOrOutlineBucket(bucket.lines);
    const outLines = [];
    let prevNonEmpty = '';

    // 定位本页首条与末条实质非标记行索引，用于精准剥离页眉页脚而不误伤页中真实标题
    let firstEdgeIdx = -1;
    let lastEdgeIdx = -1;
    for (let li = 0; li < bucket.lines.length; li++) {
      const lt = bucket.lines[li].trim();
      if (lt && !DOC_MARKER_RE.test(lt)) {
        if (firstEdgeIdx === -1) firstEdgeIdx = li;
        lastEdgeIdx = li;
      }
    }

    const nearEdgeIdx = new Set();
    {
      const idxs = [];
      for (let li = 0; li < bucket.lines.length; li++) {
        const lt = bucket.lines[li].trim();
        if (lt && !DOC_MARKER_RE.test(lt) && !STANDALONE_PAGE_NUM_RE.test(lt)) idxs.push(li);
      }
      for (const v of idxs.slice(0, 3)) nearEdgeIdx.add(v);
      for (const v of idxs.slice(-2)) nearEdgeIdx.add(v);
    }

    const bucketProsePeriods = bucket.lines.reduce(
      (acc, l) => acc + (l.match(/[。！？]/g) || []).length,
      0
    );

    for (let li = 0; li < bucket.lines.length; li++) {
      const rawLine = bucket.lines[li];
      const rawTrim = rawLine.trim();
      const isPageEdgeLine = li === firstEdgeIdx || li === lastEdgeIdx;

      if (DOC_MARKER_RE.test(rawTrim)) {
        inTocZone = false;
        if (/^===\s*文档[：:]/.test(rawTrim)) {
          structDocSeg += 1;
          structCurChap = 0;
          inFrontMatterZone = false;
          inBackMatterZone = false;
          bodyStarted = false;
        } else {
          inFrontMatterZone = false;
          inBackMatterZone = false;
          bodyStarted = true;
        }
        outLines.push(rawTrim);
        prevNonEmpty = rawTrim;
        if (/^===\s*书签[章节][：:]/.test(rawTrim)) {
          seenHeadingIdentities.add(canonicalHeadingIdentity(rawTrim).key);
          const bmInfo = parseStructuralHeading(rawTrim.replace(/^===\s*书签[章节][：:]\s*|\s*===$/g, ''));
          if (bmInfo) {
            if (bmInfo.kind === 'chap') structCurChap = bmInfo.order;
            emittedStructuralKeys.add(scopedHeadingKey(bmInfo, structDocSeg, structCurChap));
          }
        }
        continue;
      }

      // 书前辅文区（封面/版权/前言/序/编写说明/内容提要/符号表）：直到正文第一章开始前全部剔除
      const compactRaw = rawTrim.replace(/^#{1,6}\s*/, '').replace(/\s+/g, '');
      if (isMultiPage && compactRaw) {
        if (!bodyStarted && isFrontRegion && FRONT_MATTER_HEADING_RE.test(compactRaw)) {
          inFrontMatterZone = true;
          removedLines += 1;
          continue;
        }
        if (inFrontMatterZone) {
          const bodyStartCand = scrubOcrNoise(cleanLineSpacing(rawTrim));
          const isBodyStart =
            BODY_START_RE.test(bodyStartCand) &&
            bodyStartCand.length <= 40 &&
            !/[。！？；，,]/.test(bodyStartCand) &&
            !CHAPTER_NARRATIVE_RE.test(bodyStartCand);
          if (!isBodyStart) {
            removedLines += 1;
            continue;
          }
          inFrontMatterZone = false;
        }
        if (isBackRegion && !inBackMatterZone && BACK_MATTER_HEADING_RE.test(compactRaw)) {
          inBackMatterZone = true;
          removedLines += 1;
          continue;
        }
        if (inBackMatterZone) {
          const cand = scrubOcrNoise(cleanLineSpacing(rawTrim));
          const reopen =
            /^(?:第\s*[一二三四五六七八九十百零0-9]+\s*章|附\s*录)/.test(cand) && cand.length <= 40 && !/[。！？；，,]/.test(cand);
          if (!reopen) {
            removedLines += 1;
            continue;
          }
          inBackMatterZone = false;
        }
      }

      // 直接剥离读秀 / Anna's Archive 尾页馆藏水印行与散落的版权定价/ISBN/出版社网址行
      if (ARCHIVE_WATERMARK_RE.test(rawTrim) || isColophonLine(rawTrim)) {
        removedLines += 1;
        continue;
      }

      // 在压缩空格前先判断「章节标题 + 空白 + 末尾页码」型目录行
      if (TOC_HEADER_RE.test(compactRaw)) {
        inTocZone = true;
        nonTocStreak = 0;
        removedLines += 1;
        continue;
      }

      if (TOC_DOT_LEADER_RE.test(rawTrim) || TOC_SPACE_PAGE_RE.test(rawTrim)) {
        removedLines += 1;
        nonTocStreak = 0;
        continue;
      }

      let cleaned = scrubOcrNoise(cleanLineSpacing(rawLine));

      // 修复历史缓存或粗放幻灯片提取留下的伪 ## 标题（如 "## 含水层失去水量的作用过程称作排泄"、"## 一——一"、"## 3.影响..."）
      const h2Match = cleaned.match(/^##\s+([^#].*)$/);
      if (h2Match) {
        const h2Body = h2Match[1].trim();
        const alreadyNumbered =
          /^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章节篇讲部]|§\s*\d|[1-9]\d?(?:[.-]\d{1,2}){1,2}\s*[\u4e00-\u9fff]|[一二三四五六七八九十]+、|[(（][一二三四五六七八九十0-9]+[)）]|[1-9]\d?[.、]\s*[\u4e00-\u9fff])/.test(
            h2Body
          );
        if (alreadyNumbered || !isValidSlideTopicTitle(h2Body, 28)) {
          cleaned = h2Body;
        }
      }

      // 直接丢弃确定无疑的 OCR 剖面图/坐标轴刻度/线条边框乱码行（如 "一——一"、"露的泉；RS {Oly..."、"1 21 41 61 al..."）
      if (cleaned && isHardOcrGarbageLine(cleaned)) {
        removedLines += 1;
        continue;
      }

      // 仅含章号与破折号/数字的 OCR 残片（如 "第1章 5 ——"）不是有效标题，直接丢弃
      if (
        /^第\s*[一二三四五六七八九十百零0-9]+\s*[章节篇讲部]\s*[\d\s—–\-_.·]*$/.test(cleaned) &&
        /[\d—–\-_.·]/.test(cleaned)
      ) {
        removedLines += 1;
        continue;
      }

      if (!cleaned) {
        if (outLines.length > 0 && outLines[outLines.length - 1] !== '') {
          outLines.push('');
        }
        continue;
      }

      // 页首偶页眉典型格式：“12 第二章 流域产流” -> 直接剥离
      if (isPageEdgeLine && LEADING_PAGENUM_HEADING_HEADER_RE.test(cleaned) && !/[。！？；=]/.test(cleaned)) {
        removedLines += 1;
        continue;
      }

      if (inTocZone) {
        // 目录区内若连续遇到无正文句号但末尾带页码的短行，一并剥离；一旦出现真实正文句则立即退出目录区
        if (/\s\d{1,4}$/.test(rawTrim) && cleaned.length <= 54 && !/[。！？；=]/.test(cleaned)) {
          removedLines += 1;
          continue;
        }
        if (cleaned.length >= 24 && /[。！？；，=]/.test(cleaned)) {
          nonTocStreak += 1;
          if (nonTocStreak >= 1) inTocZone = false;
        }
      }

      // OCR 错字免疫的页眉剥离：同一章号/节号已在正文出现过，则页首/页尾再次出现（无论 OCR 错了几个字）一律视为页眉
      const structInfo = cleaned.length <= 44 ? parseStructuralHeading(cleaned) : null;
      if (structInfo) {
        // 第一章正文尚未出现前，书前无正文句页上孤立残存的“第四章 …画数站”等乱序目录残行直接丢弃，防止提前占用章指纹
        if (
          !bodyStarted &&
          isFrontRegion &&
          structInfo.kind === 'chap' &&
          structInfo.order > 1 &&
          docHasChap1.has(structDocSeg) &&
          bucketProsePeriods <= 1
        ) {
          removedLines += 1;
          continue;
        }
        if (structInfo.kind === 'chap') {
          if (isMultiPage && !bodyStarted) bodyStarted = true;
          inFrontMatterZone = false;
        }
        const scopeChap = structInfo.kind === 'chap' ? structInfo.order : structCurChap;
        const sKey = scopedHeadingKey(structInfo, structDocSeg, scopeChap);
        if (structInfo.kind === 'chap') structCurChap = structInfo.order;
        if (emittedStructuralKeys.has(sKey) && (nearEdgeIdx.has(li) || isPageEdgeLine)) {
          removedLines += 1;
          continue;
        }
        if (!emittedStructuralKeys.has(sKey)) {
          emittedStructuralKeys.add(sKey);
          const best = bestHeadingBody(sKey);
          if (structInfo.body) {
            if (
              best &&
              best !== structInfo.body &&
              (scoreHeadingBody(best) > scoreHeadingBody(structInfo.body) ||
                (best.startsWith(structInfo.body) && best.length > structInfo.body.length))
            ) {
              cleaned = `${structInfo.prefix} ${best}`;
            }
          } else if (best) {
            // 原章首页标题体因艺术横幅被净空（如 "第3章 Lem B" -> "第3章"）：若紧邻下一非空行并非中文副标题行，则直接用目录/页眉权威章名回填！
            const nextRaw = bucket.lines.slice(li + 1).find((x) => x.trim().length > 0) || '';
            const nextCleaned = scrubOcrNoise(cleanLineSpacing(nextRaw));
            const nextIsCleanSecondLine =
              nextCleaned.length >= 2 &&
              nextCleaned.length <= 24 &&
              (nextCleaned.match(/[\u4e00-\u9fff]/g) || []).length >= 2 &&
              scoreHeadingBody(nextCleaned) >= 0 &&
              !STRUCTURAL_LINE_RE.test(nextCleaned) &&
              !/[。！？；=]$/.test(nextCleaned);
            if (!nextIsCleanSecondLine) {
              cleaned = `${structInfo.prefix} ${best}`;
            }
          }
        }
      } else if (isMultiPage && !bodyStarted && BODY_START_RE.test(cleaned) && cleaned.length <= 30 && !/[。！？；，,]/.test(cleaned)) {
        bodyStarted = true;
      }

      // 过滤孤立页码、目录点线、普通重复页眉页脚、以及奇偶页重复出现的章/节页眉
      const normForNoise = cleanHeadingTitle(cleaned).replace(/\d+/g, '#');
      const edgeHeadingId = isPageEdgeLine && cleaned.length <= 56 ? canonicalHeadingIdentity(cleaned) : null;
      const isRepeatedStructuralRunningHeader =
        edgeHeadingId &&
        repeatedHeadingEdgeKeys.has(edgeHeadingId.key) &&
        seenHeadingIdentities.has(edgeHeadingId.key);

      if (
        STANDALONE_PAGE_NUM_RE.test(cleaned) ||
        TOC_DOT_LEADER_RE.test(cleaned) ||
        plainNoiseSet.has(normForNoise) ||
        isRepeatedStructuralRunningHeader
      ) {
        removedLines += 1;
        continue;
      }

      // 若是结构化章/节标题行，顺手净化尾部 OCR 噪点（如 "oo"、"0 1150"），并登记指纹以拦截后续页眉复读
      if (cleaned.length <= 56 && !/[。！？；=]/.test(cleaned)) {
        const hid = canonicalHeadingIdentity(cleaned);
        if (hid.kind !== 'generic') {
          cleaned = cleanHeadingTitle(cleaned);
          // 提纲/目录页列出的章节标题绝不登记为“已正文出现”，防止误删后续真实节标题
          if (!bucketIsAgenda && hid.key.length > 5) seenHeadingIdentities.add(hid.key);
        }
      }

      // 过滤连续完全重复行（含合并折行后的 PDF 伪加粗重影）
      const lastEmitted = outLines.length > 0 ? outLines[outLines.length - 1] : '';
      if ((cleaned === prevNonEmpty || cleaned === lastEmitted) && cleaned.length >= 4) {
        removedLines += 1;
        continue;
      }

      // 智能合并教材常见的两行式章标题（如第一行“第一章”，第二行“绪论” -> “第一章 绪论”；严禁把 "Ld ~" 等非中文乱码并入章名！）
      const lastNonBlankIdx = (() => {
        for (let k = outLines.length - 1; k >= 0; k--) {
          if (outLines[k] !== '') return k;
        }
        return -1;
      })();
      if (
        lastNonBlankIdx >= 0 &&
        BARE_CHAPTER_PREFIX_RE.test(outLines[lastNonBlankIdx]) &&
        cleaned.length >= 2 &&
        cleaned.length <= 28 &&
        (cleaned.match(/[\u4e00-\u9fff]/g) || []).length >= 2 &&
        scoreHeadingBody(cleaned) >= 0 &&
        !/[。！？；=~～]$/.test(cleaned) &&
        !STRUCTURAL_LINE_RE.test(cleaned)
      ) {
        outLines[lastNonBlankIdx] = `${outLines[lastNonBlankIdx]} ${cleaned}`;
        if (outLines[outLines.length - 1] === '') outLines.pop();
        prevNonEmpty = outLines[lastNonBlankIdx];
        mergedWraps += 1;
        continue;
      }

      // 智能合并 PDF 句中硬换行、冒号引导句与折行公式（保留段落空行、标题、列表）
      const prevIdx = outLines.length - 1;
      if (prevIdx >= 0 && outLines[prevIdx] !== '' && !DOC_MARKER_RE.test(outLines[prevIdx])) {
        const prev = outLines[prevIdx];
        if (/[a-zA-Z]-$/.test(prev) && /^[a-zA-Z]/.test(cleaned)) {
          outLines[prevIdx] = prev.slice(0, -1) + cleaned;
          prevNonEmpty = outLines[prevIdx];
          mergedWraps += 1;
          continue;
        }

        // 合并冒号结尾的未完引导短句（如“...被分成两部分：”紧接下一行分项说明，防止产生半截残句）
        if (
          /[：:]$/.test(prev) &&
          prev.length <= 48 &&
          !DOC_MARKER_RE.test(cleaned) &&
          !/^(?:第[一二三四五六七八九十百零0-9]+[章节]|\d{1,2}[.-]\d{1,2})/.test(cleaned)
        ) {
          outLines[prevIdx] = `${prev}${cleaned}`;
          prevNonEmpty = outLines[prevIdx];
          mergedWraps += 1;
          continue;
        }

        // 合并因页面宽度折成两行的连续数学公式（如上一行以 = / + / - / × 结尾，下一行为右端表达式）
        const isDanglingMathOp =
          /[=+×·/]$/.test(prev) &&
          !/[。！？；]$/.test(prev) &&
          prev.length <= 72 &&
          /^[A-Za-z0-9(α-ωΑ-ΩΔΦΨΩ\\√∑∫∂\-+]/.test(cleaned) &&
          !STRUCTURAL_LINE_RE.test(cleaned);
        if (isDanglingMathOp) {
          outLines[prevIdx] = `${prev} ${cleaned}`;
          prevNonEmpty = outLines[prevIdx];
          mergedWraps += 1;
          continue;
        }

        const prevIsDanglingSentence =
          !looksLikeHeading(prev) &&
          !isValidTwoLevelNumericSection(prev) &&
          canonicalHeadingIdentity(prev).kind === 'generic' &&
          !/[。！？；.!?]$/.test(prev) &&
          (DANGLING_LINE_END_RE.test(prev) ||
            prev.length >= 16 ||
            (prev.length >= 10 && /[\u4e00-\u9fff，,、]$/.test(prev)));

        const cleanedIsPureFormula =
          /^\$\$/.test(cleaned) ||
          (/[=≤≥≈∑∫]/.test(cleaned) && (cleaned.match(/[\u4e00-\u9fff]/g) || []).length < 2);
        const prevIsPureFormula =
          /^\$\$/.test(prev) ||
          (/[=≤≥≈∑∫]/.test(prev) && (prev.match(/[\u4e00-\u9fff]/g) || []).length < 2);

        if (
          prevIsDanglingSentence &&
          !prevIsPureFormula &&
          !STRUCTURAL_LINE_RE.test(cleaned) &&
          !isValidTwoLevelNumericSection(cleaned) &&
          canonicalHeadingIdentity(cleaned).kind === 'generic' &&
          !cleanedIsPureFormula &&
          !/[①②③④⑤⑥⑦⑧⑨⑩]/.test(cleaned) &&
          !/[①②③④⑤⑥⑦⑧⑨⑩][^\n。！？]{0,12}$/.test(prev) &&
          !/(?:应当满足|应满足|需满足|可表示为|表达式为|计算式为|密度函数为|分布函数为)$/.test(prev) &&
          (!looksLikeHeading(cleaned) || DANGLING_LINE_END_RE.test(prev) || /[，,、]$/.test(prev))
        ) {
          const needsSpace = /[A-Za-z0-9,]$/.test(prev) && /^[A-Za-z0-9]/.test(cleaned);
          outLines[prevIdx] = prev + (needsSpace ? ' ' : '') + cleaned;
          prevNonEmpty = outLines[prevIdx];
          mergedWraps += 1;
          continue;
        }
      }

      outLines.push(cleaned);
      prevNonEmpty = cleaned;
    }

    const pageBody = outLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (pageBody) {
      cleanedPages.push(bucket.marker ? `${bucket.marker}\n${pageBody}` : pageBody);
      if (
        bucket.pageNum !== null &&
        pageBody.replace(/^===\s*(?:文档|书签[章节]).+===$/gm, '').trim().length >= 4
      ) {
        substantivePages.push(bucket.pageNum);
      }
    }
  }

  return {
    text: cleanedPages.join('\n\n').trim(),
    stats: {
      removedLines,
      mergedWraps,
      garbledRemoved,
      substantivePages,
      authoritativeChapterTitles,
      authoritativeSectionTitles
    }
  };
}
