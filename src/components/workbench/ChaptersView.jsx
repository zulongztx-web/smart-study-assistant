import React, { useState } from 'react';
import {
  Sparkles,
  Check,
  MessageSquareText,
  Loader2,
  BookOpenCheck,
  ChevronDown,
  ChevronRight,
  PenTool,
  Type,
  FileCheck2,
  Copy,
  TrendingUp
} from 'lucide-react';
import RichContent from '../common/RichContent';
import SourceEvidenceCard from '../study/SourceEvidenceCard';
import { hasConfiguredApiKey } from '../../services/ai';
import {
  beautifyFormulaString,
  extractFormulaFactors
} from '../../utils/scientificFormulaPack';
import { DISCIPLINE_LIST } from '../../utils/engineeringGlossary';

export default function ChaptersView({
  activeDoc,
  activeChapNum,
  onSelectChapNum,
  onChangeDiscipline,
  detailsMap,
  progressMap,
  loadingNodeId,
  aiTaskProgress,
  apiConfig,
  getRelevantChunksForNode,
  onToggleMastered,
  onPolishSingleNode,
  onPolishChapter,
  onOpenTutorForNode,
  onGoToPracticeModule,
  onSendFormulaToFitter,
  showToast
}) {
  const [expandedEvidence, setExpandedEvidence] = useState({});
  const [copiedNodeId, setCopiedNodeId] = useState(null);
  const [comfortFont, setComfortFont] = useState(() => {
    try {
      return localStorage.getItem('smart_study_comfort_font') === 'large';
    } catch {
      return false;
    }
  });

  const chapters = activeDoc?.outline?.chapters || [];
  const currentChap =
    chapters.find((c, idx) => (c.chapNum || idx + 1) === activeChapNum) || chapters[0];

  if (!currentChap) return null;

  const resolvedChapNum = currentChap.chapNum || chapters.indexOf(currentChap) + 1;
  const apiReady = hasConfiguredApiKey(apiConfig);
  const discipline = activeDoc?.discipline || 'general_engineering';
  const cov = activeDoc?.coverageReport || activeDoc?.outline?.coverageReport;

  const toggleEvidence = (nodeId) => {
    setExpandedEvidence((prev) => ({ ...prev, [nodeId]: !prev[nodeId] }));
  };

  const handleCopyNodeNote = async (node, detail) => {
    const lines = [
      `【${detail?.title || node.title}】${detail?.pageSpan || node.pageSpan ? ` (${detail?.pageSpan || node.pageSpan})` : ''}`,
      detail?.synthesis ? `总结：${detail.synthesis}` : '',
      detail?.intro || node.brief ? `导学：${detail?.intro || node.brief}` : '',
      Array.isArray(detail?.points) && detail.points.length > 0
        ? detail.points.map((p, i) => `${i + 1}. ${p}`).join('\n')
        : detail?.coreConcept || '',
      detail?.formula ? `核心公式：${detail.formula}` : '',
      detail?.mech ? `底层机理：${detail.mech}` : '',
      detail?.trap ? `高频易错：${detail.trap}` : ''
    ].filter(Boolean);
    const fullText = lines.join('\n');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = fullText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedNodeId(node.nodeId);
      setTimeout(() => setCopiedNodeId(null), 1800);
      showToast?.(`已复制「${detail?.title || node.title}」精讲内容`, 'success');
    } catch {
      showToast?.('复制失败，可直接选中页面文字复制', 'error');
    }
  };

  const toggleComfortFont = () => {
    setComfortFont((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('smart_study_comfort_font', next ? 'large' : 'standard');
      } catch {
        // ignore
      }
      return next;
    });
  };

  // 为内置示范课程或未预存 chapterSummary 的章节自动合成脉络导读总结
  const chapNodes = currentChap.nodes || [];
  const resolvedChapterSummary =
    currentChap.chapterSummary ||
    (chapNodes.length > 0
      ? `本章共涵盖 ${chapNodes.length} 个核心知识小节，依次围绕「${chapNodes
          .map((n) => n.title.replace(/^(?:\d+(?:[.-]\d+)*|§\s*\d+(?:[.-]\d+)*)\s*/, ''))
          .slice(0, 4)
          .join(' → ')}」展开系统推演，重点贯通基础概念定义、核心定量方程及高频边界判据。`
      : '');

  const proseCls = comfortFont ? 'text-[15.5px] leading-[1.86]' : 'text-[14.5px] leading-[1.76]';
  const boxProseCls = comfortFont ? 'text-[15px] leading-[1.82]' : 'text-[14px] leading-[1.74]';

  return (
    <div className="space-y-4 animate-slide-up">
      {/* 一体化章节切换与导读总结卡片（自动兼容短讲义与 20+ 章整本专业课教材） */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5">
            {chapters.length > 7 && (
              <select
                value={resolvedChapNum}
                onChange={(e) => onSelectChapNum(Number(e.target.value))}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-[#1b4965] shrink-0 focus:outline-none focus:border-[#1b4965]"
                title="快速跳转整本教材任意章节"
              >
                {chapters.map((ch, idx) => {
                  const num = ch.chapNum || idx + 1;
                  return (
                    <option key={ch.chapterId} value={num}>
                      第 {num} 章 · {ch.chapterTitle.slice(0, 22)}
                    </option>
                  );
                })}
              </select>
            )}

            {chapters.map((ch, idx) => {
              const num = ch.chapNum || idx + 1;
              const isAct = num === resolvedChapNum;
              const nodes = ch.nodes || [];
              const done = nodes.filter((n) => progressMap[n.nodeId]?.mastered).length;
              return (
                <button
                  key={ch.chapterId}
                  onClick={() => onSelectChapNum(num)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold border whitespace-nowrap shrink-0 transition cursor-pointer ${
                    isAct
                      ? 'bg-[#1b4965] text-white border-[#1b4965] shadow-2xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-[#1b4965] hover:text-[#1b4965]'
                  }`}
                >
                  <span>{ch.shortTitle || `第 ${num} 章`}</span>
                  <span
                    className={`ml-1.5 text-[11px] tabular-nums ${
                      isAct ? 'text-sky-200' : 'text-slate-400'
                    }`}
                  >
                    {done}/{nodes.length}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
            {!activeDoc?.isDemo && onChangeDiscipline && (
              <select
                value={discipline}
                onChange={(e) => onChangeDiscipline(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:border-[#1b4965] text-xs font-semibold text-[#1b4965] focus:outline-none focus:border-[#1b4965] cursor-pointer"
                title="切换当前文档所属专业学科，立即按新学科术语库与公式因子词典重新解析"
              >
                {DISCIPLINE_LIST.map((d) => (
                  <option key={d.id} value={d.id}>
                    学科：{d.shortName}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={toggleComfortFont}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                comfortFont
                  ? 'border-[#1b4965] bg-[#eaf2f8] text-[#1b4965]'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-[#1b4965] hover:text-[#1b4965]'
              }`}
              title="切换标准或舒适大字号行距模式，缓解长文档阅读疲劳"
            >
              <Type className="w-3.5 h-3.5" />
              <span>{comfortFont ? '舒适大字' : '标准字号'}</span>
            </button>

            <button
              onClick={() => onGoToPracticeModule(resolvedChapNum)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:border-[#1b4965] text-slate-700 hover:text-[#1b4965] text-xs font-semibold transition cursor-pointer"
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>刷本章题</span>
            </button>

            <button
              onClick={() => onPolishChapter(currentChap.chapterId)}
              disabled={Boolean(aiTaskProgress)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#2d6a4f] hover:bg-[#23533d] disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
              title={
                apiReady
                  ? '调用已连接大模型深度精修本章'
                  : '使用本地学科知识引擎重新深度解析本章（零外部 AI 依赖）'
              }
            >
              {aiTaskProgress ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span>{apiReady ? 'AI 精修本章' : '本地精修本章'}</span>
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  {currentChap.chapterTitle}
                </h2>
                {currentChap.pageSpan && (
                  <span className="text-[11.5px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                    {currentChap.pageSpan}
                  </span>
                )}
                {cov?.substantivePages > 0 && (
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-[#2d6a4f] border border-emerald-200/70">
                    <FileCheck2 className="w-3 h-3" />
                    逐页精读 {cov.coveragePercent || 100}% 全覆盖
                  </span>
                )}
              </div>
              {currentChap.subtitle && (
                <p className="text-xs text-slate-500 mt-0.5">{currentChap.subtitle}</p>
              )}
            </div>
            <span className="text-xs text-slate-400">
              共 {chapNodes.length} 个精讲小节
            </span>
          </div>

          {/* 本章知识脉络总结解读 */}
          {resolvedChapterSummary && (
            <div className="bg-[#f7fafc] border border-slate-200/80 rounded-xl px-3.5 py-2.5 text-slate-700">
              <span className="inline-block text-[11.5px] font-bold text-[#1b4965] bg-[#e2eff8] px-2 py-0.5 rounded mr-2 align-baseline">
                本章总结导读
              </span>
              <RichContent
                text={resolvedChapterSummary}
                className={`inline [&>p]:inline text-slate-700 ${
                  comfortFont ? 'text-[14.5px]' : 'text-[13.5px]'
                }`}
              />
            </div>
          )}

          {chapNodes.length >= 3 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 no-print">
              <span className="text-[11.5px] text-slate-400">本章速跳：</span>
              {chapNodes.map((n) => (
                <button
                  key={n.nodeId}
                  type="button"
                  onClick={() => {
                    const el = document.getElementById(`sec-${n.nodeId}`);
                    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="px-2 py-0.5 rounded-md bg-slate-50 hover:bg-[#eaf2f8] text-slate-600 hover:text-[#1b4965] text-[11.5px] font-medium transition cursor-pointer"
                >
                  {n.title.slice(0, 18)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 本模块各小节深度精讲卡片列表 */}
      <div className="space-y-4">
        {chapNodes.map((node) => {
          const nodeWithChap = {
            ...node,
            chapNum: resolvedChapNum,
            chapterId: currentChap.chapterId,
            chapterTitle: currentChap.chapterTitle
          };
          const detail = detailsMap[node.nodeId];
          const isMastered = Boolean(progressMap[node.nodeId]?.mastered);
          const isLoading = loadingNodeId === node.nodeId;
          const showSource = Boolean(expandedEvidence[node.nodeId]);
          const evidence = showSource ? getRelevantChunksForNode(nodeWithChap) : null;

          const points =
            Array.isArray(detail?.points) && detail.points.length > 0 ? detail.points : null;
          const rawFormula = detail?.formula || '';
          const displayFormulaRows = rawFormula
            .split('\n')
            .flatMap((ln) =>
              /^(?:定量说明|定量判据|课件判据补充|原文对应关系|主控判据)[：:]/.test(ln.trim())
                ? [beautifyFormulaString(ln)]
                : ln
                    .split(/\s*｜\s*/)
                    .map((seg) => beautifyFormulaString(seg))
            )
            .map((r) => r.trim())
            .filter(Boolean);

          // 优先读取已提取因子；若为内置示范课或 AI 精修节点，实时从公式与上下文智能补全相关因子与单位
          const formulaFactors =
            Array.isArray(detail?.formulaFactors) && detail.formulaFactors.length > 0
              ? detail.formulaFactors
              : rawFormula && !/^(?:主控判据|定量判据)[：:]/.test(rawFormula)
              ? extractFormulaFactors(
                  rawFormula,
                  `${detail?.intro || ''} ${(points || []).join(' ')} ${detail?.mech || ''}`,
                  discipline
                )
              : [];

          const pageBadge = detail?.pageSpan || node.pageSpan || '';

          return (
            <article
              key={node.nodeId}
              id={`sec-${node.nodeId}`}
              className={`bg-white rounded-2xl border p-5 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition print-avoid-break ${
                isMastered ? 'border-emerald-300/80' : 'border-slate-200/90'
              }`}
            >
              {/* 小节头部 */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 mb-4 border-b border-slate-100">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base sm:text-[17px] font-bold text-[#1b4965]">
                    {detail?.title || node.title}
                  </h3>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#e6f2fa] text-[#1b4965]">
                    {detail?.tag || node.tag || '核心考点'}
                  </span>
                  {pageBadge && (
                    <span className="text-[11.5px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                      {pageBadge}
                    </span>
                  )}
                </div>

                {/* 小节动作组（低干扰轻量按钮，全本地可用 + 支持一键复制） */}
                <div className="flex items-center gap-1.5 flex-wrap no-print">
                  <button
                    type="button"
                    onClick={() => handleCopyNodeNote(node, detail)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#1b4965] text-xs font-medium transition cursor-pointer"
                    title="一键复制本节总结、核心知识点与公式"
                  >
                    {copiedNodeId === node.nodeId ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">已复制</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>复制本节</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => onPolishSingleNode(nodeWithChap)}
                    disabled={isLoading}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#2d6a4f] text-xs font-medium transition cursor-pointer"
                    title={
                      apiReady
                        ? '调用已连接 AI 深度扩写本节'
                        : '使用本地学科引擎重新精析本节（无需连接外部 AI）'
                    }
                  >
                    {isLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-[#2d6a4f]" />
                    )}
                    <span>{isLoading ? '精析中...' : apiReady ? 'AI 扩写' : '本地重析'}</span>
                  </button>

                  <button
                    onClick={() => onOpenTutorForNode(nodeWithChap)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-[#1b4965] text-xs font-medium transition cursor-pointer"
                  >
                    <MessageSquareText className="w-3.5 h-3.5" />
                    <span>随堂追问</span>
                  </button>

                  <button
                    onClick={() => onToggleMastered(node.nodeId)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                      isMastered
                        ? 'bg-[#2d6a4f] text-white border-[#2d6a4f]'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-[#2d6a4f] hover:text-[#2d6a4f]'
                    }`}
                  >
                    {isMastered ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <BookOpenCheck className="w-3.5 h-3.5" />
                    )}
                    <span>{isMastered ? '已掌握' : '标记掌握'}</span>
                  </button>
                </div>
              </div>

              {/* 深度讲义主体（含总结解读 + 全部考点 + 科学公式与相关因子释义） */}
              <div className="space-y-3.5">
                {/* 0. 核心总结与深度解读 */}
                {detail?.synthesis && (
                  <div
                    className={`bg-[#f2f7fc] border border-[#d6e6f5] rounded-xl px-4 py-3 text-slate-800 ${boxProseCls}`}
                  >
                    <span className="inline-block text-xs font-bold text-[#1b4965] bg-white border border-[#c5ddf2] px-2 py-0.5 rounded mr-2 align-baseline">
                      核心总结解读
                    </span>
                    <RichContent
                      text={detail.synthesis}
                      className={`inline [&>p]:inline ${boxProseCls}`}
                    />
                  </div>
                )}

                {/* 1. 导学概览 */}
                {(detail?.intro || node.brief) && (
                  <div
                    className={`bg-slate-50/90 border border-slate-200/70 rounded-xl px-4 py-3 text-slate-700 ${boxProseCls}`}
                  >
                    <span className="inline-block text-xs font-bold text-[#1b4965] bg-[#e6f2fa] px-2 py-0.5 rounded mr-2 align-baseline">
                      导学概览
                    </span>
                    <RichContent
                      text={detail?.intro || node.brief}
                      className={`inline [&>p]:inline ${boxProseCls}`}
                    />
                  </div>
                )}

                {/* 2. 全部核心知识点拆解 */}
                {points ? (
                  <ul className={`list-disc pl-5 space-y-2.5 text-slate-800 ${proseCls}`}>
                    {points.map((pt, pIdx) => (
                      <li key={pIdx}>
                        <RichContent text={pt} className={`[&>p]:inline ${proseCls}`} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  detail?.coreConcept && (
                    <RichContent text={detail.coreConcept} className={proseCls} />
                  )
                )}

                {/* 3. 核心科学公式 + 相关物理因子与国际单位释义框 */}
                {displayFormulaRows.length > 0 && (
                  <div className="bg-[#f4f8fb] border-l-4 border-[#1b4965] rounded-r-xl px-3.5 sm:px-4 py-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-bold text-[#1b4965]">
                        核心公式与定量判据
                      </div>
                      {onSendFormulaToFitter &&
                        displayFormulaRows.some((r) => /\$[^$\n]*=[^$\n]*\$/.test(r)) && (
                          <button
                            type="button"
                            onClick={() => {
                              const eqRow = displayFormulaRows.find((r) =>
                                /\$[^$\n]*=[^$\n]*\$/.test(r)
                              );
                              const mathMatch = eqRow?.match(/\$([^$\n]*=[^$\n]*)\$/);
                              if (mathMatch) {
                                onSendFormulaToFitter({
                                  rawLatex: mathMatch[1],
                                  sectionTitle: node.title,
                                  xLabel: formulaFactors[1]?.name || '',
                                  xUnit:
                                    formulaFactors[1]?.unit &&
                                    formulaFactors[1].unit !== '无量纲'
                                      ? formulaFactors[1].unit
                                      : '',
                                  yLabel: formulaFactors[0]?.name || '',
                                  yUnit:
                                    formulaFactors[0]?.unit &&
                                    formulaFactors[0].unit !== '无量纲'
                                      ? formulaFactors[0].unit
                                      : ''
                                });
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white hover:bg-[#eaf2f8] border border-[#c5ddf2] text-[11px] font-semibold text-[#1b4965] transition cursor-pointer no-print"
                            title="将该公式一键带入「实验拟合绘图」工作台进行数据拟合或函数曲线分析"
                          >
                            <TrendingUp className="w-3 h-3" />
                            <span>带入拟合绘图</span>
                          </button>
                        )}
                    </div>
                    <div className="space-y-1.5">
                      {displayFormulaRows.map((fRow, rIdx) => (
                        <div
                          key={rIdx}
                          className="bg-white/80 border border-slate-200/70 rounded-lg px-3 py-2 overflow-x-auto"
                        >
                          <RichContent
                            text={fRow}
                            className={`${boxProseCls} text-slate-900 font-medium`}
                          />
                        </div>
                      ))}
                    </div>

                    {formulaFactors.length > 0 && (
                      <div className="pt-2.5 border-t border-slate-200/80">
                        <div className="text-[11.5px] font-bold text-slate-500 mb-1.5">
                          相关符号与因子释义：
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {formulaFactors.map((fac, fIdx) => (
                            <div
                              key={fIdx}
                              className="flex items-baseline gap-1.5 text-xs bg-white/90 border border-slate-200/80 rounded-lg px-2.5 py-1.5"
                            >
                              <RichContent
                                text={`$${fac.symbol}$`}
                                className="inline [&>p]:inline font-semibold text-[#1b4965] shrink-0"
                              />
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-700 font-medium">{fac.name}</span>
                              {fac.unit && (
                                <span className="ml-auto text-[11px] text-slate-500 font-mono shrink-0">
                                  [{fac.unit}]
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {Array.isArray(detail?.derivation) && detail.derivation.length > 0 && (
                  <div className="bg-[#f8fafc] border border-slate-200 rounded-xl px-4 py-3">
                    <div className="text-xs font-bold text-[#1b4965] mb-2">
                      公式推导与物理演进步骤
                    </div>
                    <ol className="space-y-1.5 list-decimal pl-5 text-slate-700">
                      {detail.derivation.map((step, sIdx) => (
                        <li key={sIdx} className={boxProseCls}>
                          <RichContent text={step} className={`inline [&>p]:inline ${boxProseCls}`} />
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* 4. 底层机理精析框 */}
                {detail?.mech && (
                  <div
                    className={`bg-[#f0fdf4] border-l-4 border-[#2d6a4f] rounded-r-xl px-4 py-3 text-[#14532d] ${boxProseCls}`}
                  >
                    <span className="inline-block text-xs font-bold bg-[#dcfce7] text-[#166534] px-2 py-0.5 rounded mr-2">
                      底层机理精析
                    </span>
                    <RichContent
                      text={detail.mech}
                      className={`inline [&>p]:inline ${boxProseCls} text-[#14532d]`}
                    />
                  </div>
                )}

                {/* 5. 考试高频陷阱框 */}
                {detail?.trap && (
                  <div
                    className={`bg-[#fffbeb] border-l-4 border-[#d97706] rounded-r-xl px-4 py-3 text-[#78350f] ${boxProseCls}`}
                  >
                    <span className="inline-block text-xs font-bold bg-[#fef3c7] text-[#92400e] px-2 py-0.5 rounded mr-2">
                      考试高频易错点
                    </span>
                    <RichContent
                      text={detail.trap}
                      className={`inline [&>p]:inline ${boxProseCls} text-[#78350f]`}
                    />
                  </div>
                )}

                {/* 6. 可折叠 BM25 原文溯源卡片 */}
                <div className="pt-1 no-print">
                  <button
                    type="button"
                    onClick={() => toggleEvidence(node.nodeId)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-[#1b4965] cursor-pointer"
                  >
                    {showSource ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    <span>查看原文溯源片段{pageBadge ? `（${pageBadge}）` : ''}</span>
                  </button>

                  {showSource && evidence && (
                    <div className="mt-2">
                      <SourceEvidenceCard
                        chunks={evidence.chunks}
                        matchedTerms={evidence.matchedTerms}
                      />
                    </div>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
