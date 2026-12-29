import React from 'react';
import {
  Library,
  X,
  Plus,
  Trash2,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Layers
} from 'lucide-react';
import { getDisciplineMeta } from '../../utils/engineeringGlossary';

export default function DocLibraryModal({
  docStats,
  activeDocId,
  onSelectDoc,
  onDeleteDoc,
  onRestoreDemo,
  onOpenUpload,
  onClose
}) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4 no-print">
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh] animate-slide-up">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Library className="w-5 h-5 text-[#1b4965]" />
            <div>
              <h3 className="font-bold text-slate-900 text-base">本地多学科课程工作台库</h3>
              <p className="text-xs text-slate-500">
                支持同时管理机械、电气、土木、计算机、能动、化工、水利等多门工科课程复习工作台
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3 flex-1">
          {docStats.map((doc) => {
            const isActive = doc.id === activeDocId;
            const pct =
              doc.totalNodes > 0 ? Math.round((doc.masteredCount / doc.totalNodes) * 100) : 0;
            const dMeta = getDisciplineMeta(doc.discipline);

            return (
              <div
                key={doc.id}
                onClick={() => {
                  onSelectDoc(doc.id);
                  onClose();
                }}
                className={`p-4 rounded-xl border transition cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isActive
                    ? 'bg-[#eaf2f8]/70 border-[#1b4965]'
                    : 'bg-white border-slate-200 hover:border-[#2c6e91] hover:bg-slate-50/60'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900 text-sm truncate">{doc.title}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#eaf2f8] text-[#1b4965]">
                      {dMeta.shortName}
                    </span>
                    {doc.isDemo && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                        内置示范
                      </span>
                    )}
                    {isActive && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700">
                        当前学习中
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 line-clamp-1">{doc.summary}</p>
                  <div className="flex items-center gap-3 text-[11px] text-slate-500 flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      掌握 {doc.masteredCount}/{doc.totalNodes} ({pct}%)
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5 text-slate-400" />
                      {doc.chunkCount} 原文切片
                    </span>
                    {doc.unresolvedWrongCount > 0 && (
                      <span className="inline-flex items-center gap-1 text-rose-600 font-medium">
                        <AlertCircle className="w-3.5 h-3.5" />
                        {doc.unresolvedWrongCount} 道待攻克错题
                      </span>
                    )}
                  </div>
                </div>

                <div
                  className="flex items-center gap-2 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    onClick={() => onDeleteDoc(doc.id)}
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                    title="删除此文档"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={() => {
              onRestoreDemo();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-200/70 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            重置内置演示文档
          </button>

          <button
            onClick={() => {
              onClose();
              onOpenUpload();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            上传 / 新建学习文档
          </button>
        </div>
      </div>
    </div>
  );
}
