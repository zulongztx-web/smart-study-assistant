import React from 'react';
import { CheckCircle2, AlertTriangle, Sparkles, Compass } from 'lucide-react';
import RichContent from '../common/RichContent';

/**
 * AI 智能批改诊断结果卡片（百分制得分、命中踩分点、遗漏/逻辑纠偏与改进建议）
 */
export default function AiGradingCard({ grade, compact = false }) {
  if (!grade) return null;

  const score = Math.max(0, Math.min(100, Math.round(Number(grade.score) || 0)));
  const level =
    score >= 80
      ? {
          ring: 'bg-emerald-50 border-emerald-200 text-emerald-700',
          bar: 'bg-emerald-500',
          label: '达标优秀'
        }
      : score >= 60
      ? {
          ring: 'bg-amber-50 border-amber-200 text-amber-700',
          bar: 'bg-amber-500',
          label: '待完善（已入错题本）'
        }
      : {
          ring: 'bg-rose-50 border-rose-200 text-rose-700',
          bar: 'bg-rose-500',
          label: '薄弱预警（已入错题本）'
        };

  return (
    <div
      className={`rounded-2xl border border-indigo-200/80 bg-gradient-to-b from-indigo-50/40 to-white ${
        compact ? 'p-4 space-y-3' : 'p-5 space-y-4'
      } animate-slide-up`}
    >
      {/* 头部总分与评语 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-14 h-14 rounded-2xl border flex flex-col items-center justify-center shrink-0 ${level.ring}`}
          >
            <span className="text-xl font-extrabold leading-none">{score}</span>
            <span className="text-[10px] font-semibold opacity-75 mt-0.5">/ 100</span>
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700">
                <Sparkles className="w-3.5 h-3.5" />
                AI 语义踩分点诊断
              </span>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${level.ring}`}>
                {level.label}
              </span>
            </div>
            <p className="text-sm font-semibold text-slate-900 mt-1">{grade.verdict}</p>
          </div>
        </div>
      </div>

      {/* 得分条 */}
      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${level.bar}`}
          style={{ width: `${score}%` }}
        />
      </div>

      {/* 命中踩分点 */}
      {grade.matchedPoints?.length > 0 && (
        <div className="space-y-2">
          <h5 className="text-xs font-bold text-emerald-800 uppercase tracking-wide flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            已命中踩分点（{grade.matchedPoints.length}）
          </h5>
          <div className="space-y-1.5">
            {grade.matchedPoints.map((m, idx) => (
              <div
                key={idx}
                className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/70 text-sm"
              >
                <div className="font-semibold text-emerald-950">{m.point}</div>
                {m.evidence && (
                  <p className="text-xs text-emerald-800/90 mt-0.5">作答依据：{m.evidence}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 遗漏或错误逻辑点 */}
      {grade.missedOrWrongPoints?.length > 0 && (
        <div className="space-y-2">
          <h5 className="text-xs font-bold text-rose-800 uppercase tracking-wide flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
            遗漏或逻辑偏差点（{grade.missedOrWrongPoints.length}）
          </h5>
          <div className="space-y-2">
            {grade.missedOrWrongPoints.map((m, idx) => (
              <div
                key={idx}
                className="p-3 rounded-xl bg-rose-50/55 border border-rose-200/75 text-sm space-y-1"
              >
                <div className="font-semibold text-rose-950">{m.point}</div>
                {m.issue && <p className="text-xs text-rose-800">诊断：{m.issue}</p>}
                {m.correction && (
                  <div className="text-xs text-slate-700 bg-white/80 rounded-lg px-2.5 py-1.5 border border-rose-100">
                    <span className="font-semibold text-slate-900">正确补全：</span>
                    <RichContent text={m.correction} className="inline text-xs" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 针对性改进建议 */}
      {grade.suggestion && (
        <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200/70 flex items-start gap-2.5 text-sm">
          <Compass className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold text-indigo-950">导师改进建议：</span>
            <span className="text-indigo-900">{grade.suggestion}</span>
          </div>
        </div>
      )}
    </div>
  );
}
