import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Search,
  X,
  BookOpen,
  Sigma,
  PenTool,
  FileText,
  ArrowUpRight,
  Copy,
  Check,
  Sparkles,
  Send,
  Square,
  Wifi,
  Bot,
  Trash2
} from 'lucide-react';
import RichContent from '../common/RichContent';
import { tokenize, retrieveRelevantChunks } from '../../utils/chunker';
import { streamTutorAnswer, hasConfiguredApiKey } from '../../services/ai';
import { resolveActiveConnection } from '../../data/aiProviders';
import { beautifyFormulaString } from '../../utils/scientificFormulaPack';

const SCOPE_TABS = [
  { id: 'all', label: '综合检索', icon: Search },
  { id: 'nodes', label: '章节精讲', icon: BookOpen },
  { id: 'formulas', label: '公式与因子', icon: Sigma },
  { id: 'questions', label: '配套题库', icon: PenTool },
  { id: 'source', label: '解析原文', icon: FileText }
];

function copyToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve, reject) => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      resolve();
    } catch (e) {
      reject(e);
    }
  });
}

function buildCenteredSnippet(text, rawQuery, maxLen = 200) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= maxLen) return clean;

  // 记录所有成对 $...$ 行内公式区间，防止摘要截取将公式从中间劈裂导致乱码
  const mathSpans = [];
  const mathRe = /\$[^$]+\$/g;
  let mm;
  while ((mm = mathRe.exec(clean)) !== null) {
    mathSpans.push([mm.index, mm.index + mm[0].length]);
  }
  const snapOutsideMath = (pos, dir) => {
    for (const [ms, me] of mathSpans) {
      if (pos > ms && pos < me) {
        return dir < 0 ? ms : me;
      }
    }
    return pos;
  };

  const terms = String(rawQuery || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const low = clean.toLowerCase();
  let hitIdx = -1;
  for (const t of terms) {
    const idx = low.indexOf(t);
    if (idx !== -1) {
      hitIdx = idx;
      break;
    }
  }
  if (hitIdx === -1) {
    const safeEnd = snapOutsideMath(maxLen, 1);
    return `${clean.slice(0, safeEnd)}…`;
  }
  const start = snapOutsideMath(Math.max(0, hitIdx - Math.floor(maxLen * 0.32)), -1);
  const end = snapOutsideMath(Math.min(clean.length, start + maxLen), 1);
  const slice = clean.slice(start, end);
  return `${start > 0 ? '…' : ''}${slice}${end < clean.length ? '…' : ''}`;
}

function computeMatchScore(haystack, title, rawTerms, tokenSet) {
  if (!haystack) return 0;
  const lowHay = haystack.toLowerCase();
  const lowTitle = String(title || '').toLowerCase();
  let score = 0;

  for (const term of rawTerms) {
    if (!term) continue;
    if (lowTitle.includes(term)) score += 18;
    const idx = lowHay.indexOf(term);
    if (idx !== -1) {
      score += 10;
      // 多次出现适度加分
      const second = lowHay.indexOf(term, idx + term.length);
      if (second !== -1) score += 3;
    }
  }

  if (tokenSet.length > 0) {
    let tokenHits = 0;
    for (const tok of tokenSet) {
      if (tok.length < 2) continue;
      if (lowTitle.includes(tok)) tokenHits += 2.2;
      else if (lowHay.includes(tok)) tokenHits += 1;
    }
    score += tokenHits;
  }

  return score;
}

export default function WorkbenchSearchModal({
  open,
  activeDoc,
  detailsMap = {},
  apiConfig,
  onJumpToSection,
  onJumpToPractice,
  onOpenAiConnect,
  onClose,
  showToast
}) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState('all');
  const [chapFilter, setChapFilter] = useState('all');
  const [copiedId, setCopiedId] = useState(null);

  // 定向 AI 进一步解析与提问面板状态
  const [focusedResult, setFocusedResult] = useState(null);
  const [aiQuestion, setAiQuestion] = useState('');
  const [qaList, setQaList] = useState([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingReply, setStreamingReply] = useState('');
  const abortRef = useRef(null);
  const inputRef = useRef(null);
  const qaEndRef = useRef(null);

  const apiReady = hasConfiguredApiKey(apiConfig);
  const conn = resolveActiveConnection(apiConfig);
  const chapters = activeDoc?.outline?.chapters || [];

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
    return () => {
      abortRef.current?.abort();
    };
  }, [open]);

  useEffect(() => {
    qaEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [qaList, streamingReply]);

  // 构建全工作台可检索条目索引
  const searchablePool = useMemo(() => {
    if (!activeDoc?.outline) return [];
    const items = [];
    const chaps = activeDoc.outline.chapters || [];

    chaps.forEach((ch, cIdx) => {
      const chapNum = ch.chapNum || cIdx + 1;
      const chapLabel = ch.shortTitle || `第 ${chapNum} 章`;
      for (const node of ch.nodes || []) {
        const d = detailsMap[node.nodeId] || {};
        const pointsText = Array.isArray(d.points) ? d.points.join('\n') : d.coreConcept || '';
        const nodeText = [
          d.title || node.title,
          d.intro || node.brief || '',
          d.synthesis || '',
          pointsText,
          d.mech || '',
          d.trap || ''
        ]
          .filter(Boolean)
          .join('\n');

        items.push({
          id: `node_${node.nodeId}`,
          category: 'nodes',
          categoryLabel: '章节精讲',
          chapNum,
          chapLabel,
          chapterTitle: ch.chapterTitle,
          nodeId: node.nodeId,
          title: d.title || node.title,
          pageSpan: d.pageSpan || node.pageSpan || '',
          searchText: nodeText,
          copyText: `【${d.title || node.title}】\n${d.intro || ''}\n${pointsText}${
            d.mech ? `\n底层机理：${d.mech}` : ''
          }${d.trap ? `\n易错警示：${d.trap}` : ''}`.trim()
        });

        const rawFormula = String(d.formula || '').trim();
        if (rawFormula && !/^(?:定量说明|定量判据)[：:]\s*本节侧重/.test(rawFormula)) {
          const factors = Array.isArray(d.formulaFactors) ? d.formulaFactors : [];
          const factorStr = factors
            .map((f) => `${f.symbol}：${f.name || f.meaning || ''}${f.unit ? ` [${f.unit}]` : ''}`)
            .join('；');
          items.push({
            id: `formula_${node.nodeId}`,
            category: 'formulas',
            categoryLabel: '公式与因子',
            chapNum,
            chapLabel,
            chapterTitle: ch.chapterTitle,
            nodeId: node.nodeId,
            title: `${d.title || node.title} · 核心公式`,
            pageSpan: d.pageSpan || node.pageSpan || '',
            formulaDisplay: beautifyFormulaString(rawFormula.split('\n')[0]),
            factorSummary: factorStr,
            searchText: `${d.title || node.title}\n${rawFormula}\n${factorStr}`,
            copyText: `【${d.title || node.title} · 核心公式】\n${rawFormula}${
              factorStr ? `\n符号释义：${factorStr}` : ''
            }`
          });
        }
      }
    });

    // 配套专项练习题库
    for (const q of activeDoc.practiceQuestions || []) {
      const optsText = Array.isArray(q.opts)
        ? q.opts.map((o, i) => `${['A', 'B', 'C', 'D'][i]}. ${o}`).join('  ')
        : '';
      const ansText =
        q.type === 'choice' && Array.isArray(q.opts)
          ? `${['A', 'B', 'C', 'D'][q.ans] || ''} ${q.opts[q.ans] || ''}`
          : String(q.ans || '');
      items.push({
        id: `q_${q.id}`,
        category: 'questions',
        categoryLabel:
          q.type === 'choice'
            ? '单项选择'
            : q.type === 'blank'
            ? '填空题'
            : q.type === 'calc'
            ? '计算题'
            : q.type === 'term'
            ? '名词解释'
            : '简答题',
        qType: q.type,
        chapNum: Number(q.chap) || 1,
        chapLabel: `第 ${q.chap || 1} 章`,
        nodeId: q.nodeId || null,
        title: q.q,
        searchText: `${q.tag || ''}\n${q.q}\n${optsText}\n${ansText}\n${q.exp || ''}`,
        snippetOverride: optsText
          ? `${optsText}\n答案：${ansText}`
          : `参考答案：${ansText.slice(0, 140)}`,
        copyText: `【${q.tag || '考题'}】${q.q}${optsText ? `\n${optsText}` : ''}\n参考答案：${ansText}${
          q.exp ? `\n解析：${q.exp}` : ''
        }`
      });
    }

    // 原文解析切片
    for (const ch of activeDoc.chunks || []) {
      const pSpan =
        ch.startPage && ch.endPage
          ? ch.startPage === ch.endPage
            ? `第 ${ch.startPage} 页`
            : `第 ${ch.startPage}-${ch.endPage} 页`
          : ch.pageHint || '';
      items.push({
        id: `src_${ch.chunkId}`,
        category: 'source',
        categoryLabel: '解析原文',
        chapNum: null,
        chapLabel: ch.headingHint ? ch.headingHint.slice(0, 18) : '教材原文',
        nodeId: null,
        chunk: ch,
        title: ch.headingHint || pSpan || `原文片段 #${ch.index + 1}`,
        pageSpan: pSpan,
        searchText: `${ch.headingHint || ''}\n${ch.text || ''}`,
        copyText: ch.text || ''
      });
    }

    return items;
  }, [activeDoc, detailsMap]);

  const searchResults = useMemo(() => {
    const trimmed = query.trim();
    const filteredByScopeAndChap = searchablePool.filter((it) => {
      if (scope !== 'all' && it.category !== scope) return false;
      if (chapFilter !== 'all' && it.chapNum && Number(it.chapNum) !== Number(chapFilter)) {
        return false;
      }
      return true;
    });

    if (!trimmed) {
      // 未输入关键词时展示当前定向范围下的高频概览条目
      return filteredByScopeAndChap.slice(0, 18).map((it) => ({
        ...it,
        score: 1,
        snippet:
          it.snippetOverride ||
          it.formulaDisplay ||
          buildCenteredSnippet(it.searchText, '', 170)
      }));
    }

    const rawTerms = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
    const tokenSet = Array.from(new Set(tokenize(trimmed))).filter((t) => t.length >= 2);

    const scored = [];
    for (const it of filteredByScopeAndChap) {
      const sc = computeMatchScore(it.searchText, it.title, rawTerms, tokenSet);
      if (sc > 0) {
        scored.push({
          ...it,
          score: sc,
          snippet:
            it.snippetOverride ||
            it.formulaDisplay ||
            buildCenteredSnippet(it.searchText, trimmed, 190)
        });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 40);
  }, [chapFilter, query, scope, searchablePool]);

  if (!open) return null;

  const handleCopy = async (id, text) => {
    try {
      await copyToClipboard(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
      showToast?.('已复制到剪贴板', 'success');
    } catch {
      showToast?.('复制失败，请直接选中文字复制', 'error');
    }
  };

  const handleJump = (item) => {
    if (item.category === 'questions' && onJumpToPractice) {
      onJumpToPractice(item.chapNum || 'all', item.qType || 'all');
      onClose();
      return;
    }
    if (item.nodeId && onJumpToSection) {
      onJumpToSection(item.chapNum || 1, item.nodeId);
      onClose();
      return;
    }
    // 原文切片：定位到包含该切片或页码最接近的章节小节
    if (item.chunk) {
      const chunkId = item.chunk.chunkId;
      for (const ch of chapters) {
        for (const n of ch.nodes || []) {
          const d = detailsMap[n.nodeId];
          if (d?.sourceChunkIds?.includes(chunkId)) {
            onJumpToSection?.(ch.chapNum || 1, n.nodeId);
            onClose();
            return;
          }
        }
      }
    }
    onJumpToSection?.(item.chapNum || 1, chapters[0]?.nodes?.[0]?.nodeId);
    onClose();
  };

  const resolveAiContext = (overrideItem = null) => {
    const target = overrideItem || focusedResult || searchResults[0] || null;
    let targetNodeMeta = null;
    let targetDetail = null;

    if (target?.nodeId) {
      for (const ch of chapters) {
        const found = (ch.nodes || []).find((n) => n.nodeId === target.nodeId);
        if (found) {
          targetNodeMeta = {
            ...found,
            chapNum: ch.chapNum,
            chapterTitle: ch.chapterTitle
          };
          targetDetail = detailsMap[found.nodeId] || null;
          break;
        }
      }
    }

    if (!targetNodeMeta) {
      const firstChap = chapters[0];
      const firstNode = firstChap?.nodes?.[0];
      targetNodeMeta = {
        nodeId: firstNode?.nodeId || 'search_ctx',
        title: query.trim() || target?.title || firstNode?.title || activeDoc?.title || '定向检索考点',
        chapterTitle: target?.chapterTitle || firstChap?.chapterTitle || '',
        sourceKeywords: query.trim() ? query.trim().split(/\s+/) : []
      };
      targetDetail = firstNode ? detailsMap[firstNode.nodeId] || null : null;
    }

    const retrieved = retrieveRelevantChunks(
      activeDoc?.chunks || [],
      {
        title: `${query.trim()} ${target?.title || targetNodeMeta.title}`,
        chapterTitle: targetNodeMeta.chapterTitle,
        sourceKeywords: query.trim() ? query.trim().split(/\s+/) : [targetNodeMeta.title]
      },
      { topK: 4, maxChars: 6500, expandNeighbors: true }
    );

    const sourceChunks =
      target?.chunk && !retrieved.chunks.some((c) => c.chunkId === target.chunk.chunkId)
        ? [target.chunk, ...retrieved.chunks].slice(0, 4)
        : retrieved.chunks;

    return { targetNodeMeta, targetDetail, sourceChunks, target };
  };

  const handleAskAi = async (customPrompt = null, overrideItem = null) => {
    const qText = String(customPrompt ?? aiQuestion).trim();
    if (!qText || isStreaming) return;

    const { targetNodeMeta, targetDetail, sourceChunks, target } = resolveAiContext(overrideItem);
    const contextHeader = target
      ? `【定向检索目标：${target.title}${target.pageSpan ? ` (${target.pageSpan})` : ''}】`
      : query.trim()
      ? `【检索关键词：${query.trim()}】`
      : '';

    const historyForModel = qaList.flatMap((pair) => [
      { role: 'user', content: pair.q },
      { role: 'assistant', content: pair.a }
    ]);

    if (!customPrompt) setAiQuestion('');
    setIsStreaming(true);
    setStreamingReply('');

    const controller = new AbortController();
    abortRef.current = controller;

    let accReply = '';
    try {
      accReply = await streamTutorAnswer({
        docTitle: activeDoc?.title,
        discipline: activeDoc?.discipline,
        nodeMeta: targetNodeMeta,
        sourceChunks,
        detail: targetDetail,
        wrongContext: [],
        historyMessages: historyForModel,
        userMessage: contextHeader ? `${contextHeader}\n${qText}` : qText,
        apiConfig,
        allowDemoMock: true,
        signal: controller.signal,
        onChunk: (_, acc) => {
          accReply = acc;
          setStreamingReply(acc);
        }
      });

      if (accReply.trim()) {
        setQaList((prev) => [
          ...prev,
          {
            id: `qa_${Date.now()}`,
            ctxTitle: target?.title || query.trim() || targetNodeMeta.title,
            q: qText,
            a: accReply,
            engine: apiReady ? conn.shortName : '本地离线引擎'
          }
        ]);
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        showToast?.(err.message || '解析提问失败', 'error');
      } else if (accReply.trim()) {
        setQaList((prev) => [
          ...prev,
          {
            id: `qa_${Date.now()}`,
            ctxTitle: target?.title || query.trim() || targetNodeMeta.title,
            q: qText,
            a: `${accReply}\n\n*（已停止生成）*`,
            engine: apiReady ? conn.shortName : '本地离线引擎'
          }
        ]);
      }
    } finally {
      setIsStreaming(false);
      setStreamingReply('');
      abortRef.current = null;
    }
  };

  const quickPrompts = [
    `深度梳理「${focusedResult?.title || query.trim() || '当前考点'}」的核心定义、机理与适用条件`,
    '列出相关的核心公式，逐一解释各符号因子的物理/经济含义与易错单位',
    '围绕该检索内容出一道典型期末辨析题或计算题，并给出分步解答'
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 no-print">
      <div className="bg-white rounded-2xl max-w-5xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-slide-up">
        {/* 顶部搜索输入栏 */}
        <div className="px-5 py-3.5 bg-white border-b border-slate-200 space-y-3">
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#1b4965] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') onClose();
                }}
                placeholder="定向搜索当前工作台：输入概念、公式符号（如 NPV / 达西 / 传递函数）、考题关键词或原文片段..."
                className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-sm text-slate-900 focus:outline-none focus:border-[#1b4965]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              title="关闭 (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 定向维度与章节过滤栏 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {SCOPE_TABS.map((t) => {
                const Icon = t.icon;
                const active = scope === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setScope(t.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                      active
                        ? 'bg-[#1b4965] text-white border-[#1b4965]'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-[#1b4965]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              {chapters.length > 1 && (
                <select
                  value={chapFilter}
                  onChange={(e) => setChapFilter(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#1b4965]"
                >
                  <option value="all">全部章节 ({chapters.length} 章)</option>
                  {chapters.map((ch, idx) => {
                    const num = ch.chapNum || idx + 1;
                    return (
                      <option key={ch.chapterId} value={num}>
                        第 {num} 章 · {ch.chapterTitle.slice(0, 18)}
                      </option>
                    );
                  })}
                </select>
              )}

              <button
                type="button"
                onClick={onOpenAiConnect}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  apiReady
                    ? 'border-emerald-200 bg-emerald-50 text-[#2d6a4f]'
                    : 'border-slate-200 bg-white hover:border-[#1b4965] text-[#1b4965]'
                }`}
                title="配置或切换外部大模型 API 接口（不连接亦可直接使用本地离线解析引擎）"
              >
                <Wifi className="w-3 h-3" />
                <span>{apiReady ? `AI 已连: ${conn.shortName}` : '连接外部 AI 接口'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* 双栏主体：左侧定向检索结果 + 右侧基于检索上下文的 AI 进一步解析与提问 */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
          {/* 左侧：定向检索结果列表 */}
          <div className="lg:col-span-7 border-b lg:border-b-0 lg:border-r border-slate-200 overflow-y-auto p-4 space-y-2.5 bg-slate-50/50 max-h-[46vh] lg:max-h-none">
            <div className="flex items-center justify-between text-xs text-slate-500 px-1">
              <span>
                {query.trim()
                  ? `检索「${query.trim()}」命中 ${searchResults.length} 条结果`
                  : `当前定向范围预览（共 ${searchablePool.length} 条索引可检索）`}
              </span>
              <span>点击条目可锁定右侧深度提问上下文</span>
            </div>

            {searchResults.length === 0 ? (
              <div className="bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-700">
                  未在当前定向范围内找到精确匹配项
                </p>
                <p className="text-xs text-slate-500">
                  可尝试切换上方「综合检索 / 解析原文」范围，或直接在右侧向 AI 提问该概念。
                </p>
              </div>
            ) : (
              searchResults.map((item) => {
                const isFocused = focusedResult?.id === item.id;
                return (
                  <div
                    key={item.id}
                    onClick={() => setFocusedResult(item)}
                    className={`rounded-xl border p-3.5 bg-white transition cursor-pointer space-y-2 ${
                      isFocused
                        ? 'border-[#1b4965] ring-2 ring-[#1b4965]/15'
                        : 'border-slate-200/90 hover:border-[#1b4965]/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            item.category === 'formulas'
                              ? 'bg-indigo-50 text-indigo-800'
                              : item.category === 'questions'
                              ? 'bg-amber-50 text-amber-800'
                              : item.category === 'source'
                              ? 'bg-emerald-50 text-emerald-800'
                              : 'bg-[#e6f2fa] text-[#1b4965]'
                          }`}
                        >
                          {item.categoryLabel}
                        </span>
                        {item.chapLabel && (
                          <span className="text-[11px] font-semibold text-slate-500">
                            {item.chapLabel}
                          </span>
                        )}
                        {item.pageSpan && (
                          <span className="text-[11px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-500">
                            {item.pageSpan}
                          </span>
                        )}
                      </div>

                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleCopy(item.id, item.copyText)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 hover:border-[#1b4965] text-[11px] font-medium text-slate-600 hover:text-[#1b4965] cursor-pointer"
                          title="复制此条内容"
                        >
                          {copiedId === item.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-700">已复制</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>复制</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setFocusedResult(item);
                            handleAskAi(
                              `请针对「${item.title}」结合原文进行深度解析，梳理核心考点、公式含义与易错边界。`,
                              item
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-[11px] font-semibold text-[#2d6a4f] cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>深度解析</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleJump(item)}
                          className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-[#1b4965] hover:bg-[#13354b] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <span>定位</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="text-sm font-bold text-slate-900 leading-snug">
                      <RichContent text={item.title} className="text-sm [&>p]:inline" />
                    </div>

                    {item.snippet && (
                      <div className="text-xs text-slate-600 leading-relaxed bg-slate-50/80 rounded-lg px-2.5 py-2 border border-slate-100">
                        <RichContent text={item.snippet} className="text-xs" />
                        {item.factorSummary && (
                          <div className="mt-1 pt-1 border-t border-slate-200/70 text-[11px] text-slate-500">
                            因子：{item.factorSummary}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* 右侧：定向 AI 进一步解析与提问面板（本地优先 + 外部 AI 双引擎无缝支持） */}
          <div className="lg:col-span-5 flex flex-col min-h-0 bg-white">
            <div className="px-4 py-2.5 border-b border-slate-100 bg-[#f7fafc] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#1b4965] flex items-center gap-1.5">
                  <Bot className="w-4 h-4 text-[#2d6a4f] shrink-0" />
                  <span className="truncate">
                    定向解析与追问（{apiReady ? `${conn.shortName} 在线驱动` : '本地离线引擎驱动'}）
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                  当前锁定：
                  <strong>
                    {focusedResult?.title || query.trim() || '当前工作台综合上下文'}
                  </strong>
                </p>
              </div>
              {qaList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setQaList([])}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/60 hover:text-rose-600 cursor-pointer shrink-0"
                  title="清空对话记录"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* 对话与解析输出区 */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[200px]">
              {qaList.length === 0 && !isStreaming && (
                <div className="space-y-2.5">
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs text-slate-600 leading-relaxed">
                    点击左侧任意检索结果的<strong>「深度解析」</strong>，或在下方直接输入问题。
                    {apiReady
                      ? `当前已连接 ${conn.shortName}，将结合教材原文切片实时流式解答。`
                      : '当前无需外部密钥即可通过本地学科知识引擎立即解析；亦可随时点击右上角连接 DeepSeek / 通义千问 / OpenAI 等外部 AI 接口。'}
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-400">一键定向追问：</div>
                    {quickPrompts.map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleAskAi(p)}
                        className="w-full text-left px-3 py-2 rounded-xl border border-slate-200 hover:border-[#1b4965] bg-white hover:bg-[#eaf2f8]/40 text-xs text-slate-700 transition cursor-pointer"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {qaList.map((item) => (
                <div key={item.id} className="space-y-2">
                  <div className="bg-[#1b4965] text-white rounded-xl px-3 py-2 text-xs leading-relaxed ml-6">
                    <div className="text-[10.5px] text-sky-200 mb-0.5 truncate">
                      针对：{item.ctxTitle}
                    </div>
                    {item.q}
                  </div>
                  <div className="bg-slate-50 border border-slate-200/90 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-200/70 pb-1">
                      <span>{item.engine}</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(item.id, item.a)}
                        className="inline-flex items-center gap-1 text-[#1b4965] hover:underline cursor-pointer"
                      >
                        {copiedId === item.id ? '已复制' : '复制回答'}
                      </button>
                    </div>
                    <RichContent text={item.a} className="text-xs leading-relaxed" />
                  </div>
                </div>
              ))}

              {isStreaming && (
                <div className="bg-slate-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 text-xs text-slate-800">
                  <div className="text-[11px] font-semibold text-[#2d6a4f] mb-1">
                    正在结合工作台原文流式解析...
                  </div>
                  <RichContent
                    text={streamingReply || '正在检索原文并组织推导...'}
                    className="text-xs leading-relaxed"
                  />
                </div>
              )}
              <div ref={qaEndRef} />
            </div>

            {/* 底部提问输入框 */}
            <div className="p-3 border-t border-slate-200 bg-white flex items-center gap-2">
              <input
                type="text"
                value={aiQuestion}
                onChange={(e) => setAiQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleAskAi();
                  }
                }}
                placeholder="针对检索到的知识点、公式或原文进一步提问..."
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#1b4965]"
              />
              {isStreaming ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>停止</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!aiQuestion.trim()}
                  onClick={() => handleAskAi()}
                  className="px-3.5 py-2 rounded-xl bg-[#2d6a4f] hover:bg-[#23533d] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>提问</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
