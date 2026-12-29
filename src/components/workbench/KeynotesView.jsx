import React, { useState, useMemo } from 'react';
import { Sparkles, Loader2, ArrowRight, Scale } from 'lucide-react';
import RichContent from '../common/RichContent';
import { hasConfiguredApiKey } from '../../services/ai';

export default function KeynotesView({
  activeDoc,
  apiConfig,
  aiTaskProgress,
  onRegenerateKeynotes,
  onGoToPracticeModule
}) {
  const [selectedChap, setSelectedChap] = useState('all');
  const keynotes = activeDoc?.keynotes || [];
  const chapters = activeDoc?.outline?.chapters || [];
  const apiReady = hasConfiguredApiKey(apiConfig);

  const visibleKeynotes = useMemo(() => {
    const list = activeDoc?.keynotes || [];
    if (selectedChap === 'all') return list;
    return list.filter((k) => Number(k.chapIndex) === Number(selectedChap));
  }, [activeDoc?.keynotes, selectedChap]);

  return (
    <div className="space-y-4 animate-slide-up">
      {/* 顶部说明、章节过滤与重难点提炼入口 */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#1b4965] flex items-center gap-2">
              <Scale className="w-5 h-5 text-[#2d6a4f]" />
              <span>全书核心重难点突破与易混机制对比矩阵</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              聚焦期末试卷中最具区分度的拉分板块：将易混淆概念、简化条件与多分支计算流程浓缩为高密度对比表。
            </p>
          </div>

          <button
            onClick={() => onRegenerateKeynotes()}
            disabled={Boolean(aiTaskProgress)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2d6a4f] hover:bg-[#23533d] disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer shrink-0"
            title={apiReady ? '调用在线 AI 重新提炼对比表' : '使用本地学科引擎重新提炼对比表'}
          >
            {aiTaskProgress ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4 text-amber-300" />
            )}
            <span>{apiReady ? 'AI 更新对比表' : '本地更新对比表'}</span>
          </button>
        </div>

        {/* 整本教材多章对比表按章筛选条 */}
        {keynotes.length > 4 && chapters.length > 1 && (
          <div className="pt-2.5 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="text-xs font-semibold text-slate-400 mr-1 shrink-0">按章筛选：</span>
            <button
              onClick={() => setSelectedChap('all')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold border whitespace-nowrap transition cursor-pointer ${
                selectedChap === 'all'
                  ? 'bg-[#1b4965] text-white border-[#1b4965]'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-[#1b4965]'
              }`}
            >
              全部章节 ({keynotes.length})
            </button>
            {chapters.map((ch, idx) => {
              const num = ch.chapNum || idx + 1;
              const active = Number(selectedChap) === num;
              return (
                <button
                  key={ch.chapterId}
                  onClick={() => setSelectedChap(num)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-[#1b4965] text-white border-[#1b4965]'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-[#1b4965]'
                  }`}
                >
                  {ch.shortTitle || `第 ${num} 章`}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 双栏重难点对比矩阵网格 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {visibleKeynotes.map((kn, idx) => {
          const compare = Array.isArray(kn.compare) ? kn.compare : [];
          const hasTable = compare.length >= 2 && Array.isArray(compare[0]);

          return (
            <div
              key={kn.id || idx}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-3 print-avoid-break"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#fef3c7] text-[#92400e]">
                    {kn.badge || `核心重难点 ${idx + 1}`}
                  </span>
                </div>

                <h3 className="text-base font-bold text-[#1b4965] leading-snug">
                  {kn.title}
                </h3>

                {kn.summary && (
                  <div className="text-[14px] text-slate-700 leading-relaxed">
                    <RichContent text={kn.summary} className="text-[14px]" />
                  </div>
                )}

                {hasTable && (
                  <div className="overflow-x-auto pt-1">
                    <table className="wb-cmp-table">
                      <thead>
                        <tr>
                          {compare[0].map((headCell, cIdx) => (
                            <th key={cIdx}>
                              <RichContent
                                text={String(headCell || '')}
                                className="[&>p]:inline text-[13px] font-bold text-[#1b4965]"
                              />
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {compare.slice(1).map((row, rIdx) => (
                          <tr key={rIdx}>
                            {(Array.isArray(row) ? row : []).map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className={
                                  cIdx === 0
                                    ? 'font-semibold text-slate-900 whitespace-nowrap'
                                    : ''
                                }
                              >
                                <RichContent
                                  text={String(cell || '')}
                                  className="[&>p]:inline text-[13px]"
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {kn.chapIndex && (
                <div className="pt-2 flex justify-end no-print">
                  <button
                    onClick={() => onGoToPracticeModule(kn.chapIndex)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 hover:border-[#1b4965] text-xs font-semibold text-[#1b4965] hover:bg-[#eaf2f8] transition cursor-pointer"
                  >
                    <span>去练第 {kn.chapIndex} 章对应考题</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
