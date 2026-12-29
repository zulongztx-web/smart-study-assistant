import React from 'react';
import {
  Sparkles,
  RotateCcw,
  Loader2,
  Square,
  Plus,
  Scale,
  PenTool,
  Search,
  TrendingUp
} from 'lucide-react';
import { hasConfiguredApiKey } from '../../services/ai';
import { resolveActiveConnection } from '../../data/aiProviders';
import { DISCIPLINE_LIST, getDisciplineMeta } from '../../utils/engineeringGlossary';

export default function DashboardView({
  activeDoc,
  docStats = [],
  progressMap,
  masteredCount,
  totalNodesCount,
  progressPercent,
  practiceStats,
  wrongItemsCount,
  apiConfig,
  aiTaskProgress,
  onSelectDoc,
  onChangeDiscipline,
  onReanalyzeDoc,
  onOpenAiHub,
  onStopAiTask,
  onOpenUpload,
  onOpenSearch,
  onGoToChapter,
  onGoToKeynotes,
  onGoToPractice,
  onGoToFitter,
  onGoToPracticeModule,
  onGoToWrongPractice,
  onResetWrongPractice,
  onOpenWrongBook
}) {
  const chapters = activeDoc?.outline?.chapters || [];
  const apiReady = hasConfiguredApiKey(apiConfig);
  const conn = resolveActiveConnection(apiConfig);
  const discMeta = getDisciplineMeta(activeDoc?.discipline || 'general_engineering');

  const practicePct =
    practiceStats.total > 0
      ? Math.round((practiceStats.doneCount / practiceStats.total) * 100)
      : 0;

  const totalWrongCount = Math.max(practiceStats.wrongPracticeCount, wrongItemsCount);
  const cov = activeDoc?.coverageReport || activeDoc?.outline?.coverageReport;
  const hasIncompleteScannedPages =
    !activeDoc?.isDemo &&
    cov?.sourcePageCount > 0 &&
    cov?.substantivePages > 0 &&
    cov.sourcePageCount - cov.substantivePages >= 25 &&
    cov.substantivePages < cov.sourcePageCount * 0.65;

  return (
    <div className="space-y-5 animate-slide-up">
      {hasIncompleteScannedPages && (
        <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-amber-950">
          <span>
            提示：原文档共 <b>{cov.sourcePageCount}</b> 页，当前记录仅包含 <b>{cov.substantivePages}</b> 页已提取文字（可能由旧版抽样识图或离线导入产生）。在联网状态下重新上传原文件，即可自动启用新版<b>全书逐页并行 OCR（含断点缓存）</b>完整读取全部页面。
          </span>
          <button
            type="button"
            onClick={onOpenUpload}
            className="px-3 py-1.5 rounded-lg bg-[#1b4965] hover:bg-[#163b52] text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            重新上传全量识图
          </button>
        </div>
      )}
      {/* 在线 AI 后台任务实时进度横幅 */}
      {aiTaskProgress && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-bold text-emerald-900">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-700 shrink-0" />
            <span>{aiTaskProgress.stage}</span>
            <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-200/70 text-emerald-900">
              {aiTaskProgress.completed} / {aiTaskProgress.total}
            </span>
          </div>
          <button
            onClick={onStopAiTask}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
          >
            <Square className="w-3 h-3" />
            暂停
          </button>
        </div>
      )}

      {/* 主视觉横幅：左右舒展对称排版，零重复顶栏按钮 */}
      <section
        className="rounded-2xl px-6 py-6 sm:px-8 sm:py-7 text-white shadow-[0_8px_24px_rgba(27,73,101,0.14)] flex flex-col lg:flex-row lg:items-center justify-between gap-5"
        style={{
          background: 'linear-gradient(125deg, #1b4965 0%, #245c63 55%, #2d6a4f 100%)'
        }}
      >
        <div className="max-w-2xl space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 text-[11.5px] font-semibold px-3 py-1 rounded-full bg-white/16 text-sky-50">
              <span>{discMeta.name}</span>
              <span className="opacity-60">·</span>
              <span>纯中文规范术语</span>
            </div>
            {!activeDoc?.isDemo && activeDoc?.rawText && onChangeDiscipline && (
              <label className="inline-flex items-center gap-1.5 text-[11.5px] px-2.5 py-0.5 rounded-full bg-white/12 hover:bg-white/20 border border-white/20 text-sky-50 transition">
                <span className="opacity-85">切换学科:</span>
                <select
                  aria-label="切换当前文档所属专业学科"
                  value={activeDoc.discipline || 'general_engineering'}
                  onChange={(e) => onChangeDiscipline(e.target.value)}
                  className="bg-transparent text-white font-semibold focus:outline-none cursor-pointer pr-1 [&>option]:text-slate-900"
                >
                  {DISCIPLINE_LIST.filter((d) => d.id !== 'auto').map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.shortName}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!activeDoc?.isDemo && activeDoc?.rawText && onReanalyzeDoc && (
              <button
                type="button"
                onClick={onReanalyzeDoc}
                disabled={Boolean(aiTaskProgress)}
                className="inline-flex items-center gap-1 text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full bg-white/14 hover:bg-white/24 border border-white/20 text-sky-50 transition cursor-pointer disabled:opacity-50"
                title="使用最新结构切分与防乱码引擎重新拆分全书章节并刷新题库"
              >
                <RotateCcw className="w-3 h-3" />
                <span>重新智能拆章</span>
              </button>
            )}
          </div>

          <h2 className="text-xl sm:text-2xl font-bold tracking-tight leading-snug">
            {activeDoc?.outline?.docTitle || activeDoc?.title}
          </h2>

          <p className="text-[13.5px] sm:text-sm text-sky-50/90 leading-relaxed">
            {activeDoc?.outline?.summary || activeDoc?.summary}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={onGoToKeynotes}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[13.5px] font-bold shadow-xs transition cursor-pointer"
          >
            <Scale className="w-4 h-4" />
            <span>直击 {activeDoc?.keynotes?.length || 0} 大重难点</span>
          </button>

          <button
            onClick={onGoToPractice}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-sky-50 text-[#1b4965] text-[13.5px] font-bold shadow-xs transition cursor-pointer"
          >
            <PenTool className="w-4 h-4" />
            <span>开始专项刷题</span>
          </button>

          {onGoToFitter && (
            <button
              type="button"
              onClick={onGoToFitter}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/16 hover:bg-white/25 border border-white/25 text-white text-[13px] font-semibold transition cursor-pointer"
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-300" />
              <span>实验拟合绘图</span>
            </button>
          )}

          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/16 hover:bg-white/25 border border-white/25 text-white text-[13px] font-semibold transition cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>定向搜索 &amp; 追问</span>
            </button>
          )}

          <button
            onClick={() => onOpenAiHub('optimize')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/14 hover:bg-white/22 border border-white/25 text-white text-[13px] font-semibold transition cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>{apiReady ? `${conn.shortName} 深度精修` : '深度重析 / 连接 AI'}</span>
          </button>
        </div>
      </section>

      {/* 四维复习进度指标卡（等高对齐、视觉留白匀称） */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/90 px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">精讲小节掌握度</div>
            <div className="text-2xl font-bold tabular-nums text-[#1b4965] mt-1">
              {masteredCount} <span className="text-base font-semibold text-slate-400">/ {totalNodesCount}</span>
            </div>
          </div>
          <div className="mt-3">
            <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progressPercent}%`,
                  background: 'linear-gradient(90deg, #1b4965, #2d6a4f)'
                }}
              />
            </div>
            <div className="text-[11.5px] text-slate-400 mt-1.5">
              全书掌握率 {progressPercent}%
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">专项练习完成度</div>
            <div className="text-2xl font-bold tabular-nums text-[#1b4965] mt-1">
              {practiceStats.doneCount} <span className="text-base font-semibold text-slate-400">/ {practiceStats.total}</span>
            </div>
          </div>
          <div className="mt-3">
            <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${practicePct}%`,
                  background: 'linear-gradient(90deg, #1b4965, #2d6a4f)'
                }}
              />
            </div>
            <div className="text-[11.5px] text-slate-400 mt-1.5">
              含名词 / 填空 / 单选 / 简答 / 计算
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">客观题正确率</div>
            <div className="text-2xl font-bold tabular-nums text-[#2d6a4f] mt-1">
              {practiceStats.objAccuracy !== null ? `${practiceStats.objAccuracy}%` : '--%'}
            </div>
          </div>
          <div className="text-[11.5px] text-slate-400 mt-3">
            已判客观题：{practiceStats.objCorrect} / {practiceStats.objDone} 题正确
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500">错题与待巩固</div>
            <div
              className={`text-2xl font-bold tabular-nums mt-1 ${
                totalWrongCount > 0 ? 'text-rose-600' : 'text-slate-700'
              }`}
            >
              {totalWrongCount} <span className="text-sm font-semibold">题</span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            {totalWrongCount > 0 ? (
              <>
                <button
                  onClick={onGoToWrongPractice}
                  className="font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
                >
                  查看错题 →
                </button>
                {practiceStats.wrongPracticeCount > 0 && (
                  <button
                    onClick={onResetWrongPractice}
                    className="inline-flex items-center gap-0.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    重刷
                  </button>
                )}
                {wrongItemsCount > 0 && (
                  <button
                    onClick={onOpenWrongBook}
                    className="font-semibold text-amber-700 hover:text-amber-800 cursor-pointer"
                  >
                    变式练({wrongItemsCount})
                  </button>
                )}
              </>
            ) : (
              <span className="text-[11.5px] text-emerald-600 font-medium">
                暂无错题，继续保持
              </span>
            )}
          </div>
        </div>
      </section>

      {/* 模块矩阵导览头 + 一键跨工科示范切换胶囊 */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2">
            <h3 className="text-[15.5px] font-bold text-slate-800">
              课程核心模块
            </h3>
            <span className="text-xs text-slate-400">
              共 {chapters.length} 章 · 点击直接进入章节精讲或模块刷题
            </span>
          </div>

          {docStats.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-400 mr-0.5">快速切换课程：</span>
              {docStats.slice(0, 4).map((d) => {
                const isCur = d.id === activeDoc?.id;
                const cleanLabel = String(d.title || '')
                  .replace(/期末复习工作台/g, '')
                  .replace(/[《》]/g, '')
                  .replace(/（第\d+版）/g, '')
                  .trim()
                  .slice(0, 10);
                return (
                  <button
                    key={d.id}
                    onClick={() => !isCur && onSelectDoc?.(d.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                      isCur
                        ? 'bg-[#1b4965] text-white border-[#1b4965]'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-[#1b4965] hover:text-[#1b4965]'
                    }`}
                  >
                    {cleanLabel || '课程'}
                  </button>
                );
              })}
              <button
                onClick={onOpenUpload}
                className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-lg text-xs font-semibold border border-dashed border-slate-300 bg-white text-slate-600 hover:border-[#1b4965] hover:text-[#1b4965] transition cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>新建课程</span>
              </button>
            </div>
          )}
        </div>

        {/* 模块导览卡片（三列对称网格，规整留白） */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {chapters.map((ch, idx) => {
            const chapNum = ch.chapNum || idx + 1;
            const nodes = ch.nodes || [];
            const doneNodes = nodes.filter((n) => progressMap[n.nodeId]?.mastered).length;
            const modQs = (activeDoc?.practiceQuestions || []).filter(
              (q) => Number(q.chap) === Number(chapNum)
            );
            const doneModQs = modQs.filter(
              (q) => activeDoc?.practiceAnswers?.[q.id]?.done
            ).length;

            return (
              <div
                key={ch.chapterId}
                className="bg-white rounded-2xl border border-slate-200/90 hover:border-[#94b8d1] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_6px_16px_rgba(27,73,101,0.07)] transition flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full bg-[#e6f2fa] text-[#1b4965]">
                      {ch.shortTitle || `${chapNum}. 模块 ${chapNum}`}
                    </span>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {nodes.length} 精讲节 · {modQs.length} 题
                    </span>
                  </div>

                  <h4 className="font-bold text-[15.5px] text-slate-900 leading-snug">
                    {ch.chapterTitle}
                  </h4>

                  <p className="text-xs text-slate-500 leading-relaxed line-clamp-2 min-h-[36px]">
                    {ch.subtitle || nodes.map((n) => n.title).join(' · ')}
                  </p>

                  <div className="pt-1 space-y-1.5 text-xs text-slate-500">
                    <div className="flex items-center justify-between">
                      <span>精讲小节掌握</span>
                      <span className="font-semibold tabular-nums text-slate-700">
                        {doneNodes} / {nodes.length}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>专项题完成</span>
                      <span className="font-semibold tabular-nums text-slate-700">
                        {doneModQs} / {modQs.length}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    onClick={() => onGoToChapter(chapNum)}
                    className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200/90 text-slate-700 text-[13px] font-semibold transition cursor-pointer text-center"
                  >
                    进入精讲
                  </button>

                  <button
                    onClick={() => onGoToPracticeModule(chapNum)}
                    className="py-2 px-3 rounded-xl bg-[#1b4965] hover:bg-[#14374d] text-white text-[13px] font-semibold transition cursor-pointer text-center"
                  >
                    刷本模块题
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
