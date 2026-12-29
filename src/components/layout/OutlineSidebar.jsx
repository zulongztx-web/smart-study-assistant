import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  Circle,
  Sparkles,
  Loader2,
  Square,
  AlertCircle,
  Database
} from 'lucide-react';
import ImportanceBadge from '../common/ImportanceBadge';

export default function OutlineSidebar({
  activeDoc,
  detailsMap,
  progressMap,
  wrongItems,
  selectedNodeId,
  loadingNodeId,
  batchProgress,
  sidebarOpen,
  onCloseSidebar,
  onSelectNode,
  onBatchGenerateAll,
  onStopBatch
}) {
  const [collapsedChapters, setCollapsedChapters] = useState({});

  const unresolvedWrongByNode = {};
  for (const w of wrongItems || []) {
    if (w.status !== 'mastered') {
      unresolvedWrongByNode[w.nodeId] = (unresolvedWrongByNode[w.nodeId] || 0) + 1;
    }
  }

  const hasPendingNodes = (activeDoc?.outline?.chapters || []).some((ch) =>
    (ch.nodes || []).some((n) => !detailsMap[n.nodeId])
  );

  return (
    <>
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden no-print"
          onClick={onCloseSidebar}
        />
      )}

      <aside
        className={`fixed lg:sticky top-16 left-0 z-40 lg:z-10 h-[calc(100vh-4rem)] w-80 bg-white border-r border-slate-200/90 flex flex-col transition-transform duration-200 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* 文档摘要与批量生成控制 */}
        <div className="p-4 border-b border-slate-100 space-y-2.5">
          <div>
            <h2 className="font-bold text-slate-900 text-sm leading-snug line-clamp-2">
              {activeDoc?.outline?.docTitle || activeDoc?.title}
            </h2>
            {activeDoc?.chunks?.length > 0 && (
              <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-slate-500 bg-slate-50 border border-slate-200/80 px-2 py-0.5 rounded-md">
                <Database className="w-3 h-3 text-indigo-500" />
                {activeDoc.chunks.length} 段原文切片 · BM25 溯源
              </div>
            )}
          </div>

          {batchProgress ? (
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
              <div className="flex items-center gap-2 text-xs font-medium text-indigo-800">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                <span>
                  顺序生成中 ({batchProgress.current}/{batchProgress.total})
                </span>
              </div>
              <button
                onClick={onStopBatch}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white text-rose-600 border border-rose-200 text-xs font-medium hover:bg-rose-50 transition"
              >
                <Square className="w-3 h-3 fill-current" />
                停止
              </button>
            </div>
          ) : (
            hasPendingNodes && (
              <button
                onClick={onBatchGenerateAll}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                一键生成剩余待解析知识点
              </button>
            )
          )}
        </div>

        {/* 章节与知识点目录树 */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {(activeDoc?.outline?.chapters || []).map((ch) => {
            const isCollapsed = !!collapsedChapters[ch.chapterId];
            return (
              <div key={ch.chapterId} className="space-y-1">
                <button
                  onClick={() =>
                    setCollapsedChapters((prev) => ({
                      ...prev,
                      [ch.chapterId]: !prev[ch.chapterId]
                    }))
                  }
                  className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg hover:bg-slate-100/80 text-left transition"
                >
                  {isCollapsed ? (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span className="text-xs font-bold text-slate-700 tracking-wide truncate">
                    {ch.chapterTitle}
                  </span>
                </button>

                {!isCollapsed && (
                  <div className="space-y-1 pl-2">
                    {(ch.nodes || []).map((node) => {
                      const isSelected = selectedNodeId === node.nodeId;
                      const isGenerated = !!detailsMap[node.nodeId];
                      const prog = progressMap[node.nodeId];
                      const isMastered = !!prog?.mastered;
                      const isLoadingThis = loadingNodeId === node.nodeId;
                      const wrongNum = unresolvedWrongByNode[node.nodeId] || 0;

                      return (
                        <button
                          key={node.nodeId}
                          onClick={() =>
                            onSelectNode({
                              ...node,
                              chapterId: ch.chapterId,
                              chapterTitle: ch.chapterTitle
                            })
                          }
                          className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition border ${
                            isSelected
                              ? 'bg-indigo-50/90 border-indigo-200/90 shadow-xs'
                              : 'bg-transparent border-transparent hover:bg-slate-50'
                          }`}
                        >
                          <div className="shrink-0">
                            {isLoadingThis ? (
                              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                            ) : isMastered ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            ) : isGenerated ? (
                              <Sparkles className="w-4 h-4 text-indigo-500" />
                            ) : (
                              <Circle className="w-4 h-4 text-slate-300" />
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1.5">
                              <span
                                className={`text-sm font-medium leading-snug truncate ${
                                  isSelected ? 'text-indigo-950' : 'text-slate-700'
                                }`}
                              >
                                {node.title}
                              </span>
                              <ImportanceBadge level={node.importance} compact />
                            </div>
                            {wrongNum > 0 && (
                              <div className="mt-0.5">
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-600 bg-rose-50 px-1.5 py-0.2 rounded">
                                  <AlertCircle className="w-2.5 h-2.5" />
                                  {wrongNum} 道错题
                                </span>
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 底部状态图例 */}
        <div className="p-3 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-[11px] text-slate-500">
          <span className="flex items-center gap-1">
            <Circle className="w-3 h-3 text-slate-300" /> 未生成
          </span>
          <span className="flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-indigo-500" /> 已生成
          </span>
          <span className="flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> 已掌握
          </span>
        </div>
      </aside>
    </>
  );
}
