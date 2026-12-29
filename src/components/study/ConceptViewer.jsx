import React from 'react';
import {
  Layers,
  AlertTriangle,
  Lightbulb,
  Compass,
  ChevronRight,
  MessageSquareText
} from 'lucide-react';
import RichContent from '../common/RichContent';
import SourceEvidenceCard from './SourceEvidenceCard';

export default function ConceptViewer({
  detail,
  sourceChunks,
  matchedTerms,
  onGoToQuiz,
  onOpenTutor
}) {
  if (!detail) return null;

  return (
    <div className="space-y-5">
      {/* 原文溯源折叠卡片 */}
      <SourceEvidenceCard chunks={sourceChunks} matchedTerms={matchedTerms} />

      {/* 1. 核心概念与公式 */}
      <section className="bg-white rounded-2xl border border-slate-200/85 p-5 sm:p-6 shadow-xs">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900">核心概念与公式</h3>
        </div>
        <RichContent text={detail.coreConcept} />
      </section>

      {/* 2. 重难点剖析 */}
      {detail.keyDifficulties?.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200/85 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">重难点与易错坑点剖析</h3>
          </div>
          <div className="space-y-3.5">
            {detail.keyDifficulties.map((item, idx) => (
              <div
                key={idx}
                className="p-4 rounded-xl bg-amber-50/45 border border-amber-200/70 space-y-1.5"
              >
                <div className="flex items-start gap-2 font-semibold text-amber-950 text-[15px]">
                  <Lightbulb className="w-4 h-4 text-amber-600 shrink-0 mt-1" />
                  <span>{item.point}</span>
                </div>
                <div className="pl-6">
                  <RichContent text={item.explanation} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. 联系与拓展 */}
      {detail.extensions && (
        <section className="bg-white rounded-2xl border border-slate-200/85 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Compass className="w-4 h-4" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">知识联系与高阶拓展</h3>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/75 space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                纵向联系（承上启下）
              </h4>
              <RichContent text={detail.extensions.connections} />
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/75 space-y-1.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                横向拓展（实际应用）
              </h4>
              <RichContent text={detail.extensions.realWorldApp} />
            </div>
          </div>
        </section>
      )}

      {/* 底部行动引导 */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          onClick={onOpenTutor}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 text-sm font-semibold transition"
        >
          <MessageSquareText className="w-4 h-4" />
          还有疑问？向本节 AI 导师追问
        </button>

        <button
          onClick={onGoToQuiz}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs transition"
        >
          学完了？进入巩固刷题
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
