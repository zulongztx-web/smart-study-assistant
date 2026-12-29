import React, { useState, useMemo } from 'react';
import { BookmarkX, CheckCircle2, Filter, BookOpen, ClipboardCheck } from 'lucide-react';
import WrongItemCard from './WrongItemCard';

export default function WrongBookView({
  activeDoc,
  wrongItems,
  detailsMap,
  apiConfig,
  onUpdateItem,
  onDeleteItem,
  onJumpToNode,
  onGoToExam,
  showToast
}) {
  const [statusFilter, setStatusFilter] = useState('unresolved'); // 'all' | 'unresolved' | 'mastered'
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'mcq' | 'shortAnswer'

  const unresolvedCount = wrongItems.filter((w) => w.status !== 'mastered').length;
  const masteredCount = wrongItems.filter((w) => w.status === 'mastered').length;

  const filtered = useMemo(() => {
    return wrongItems.filter((item) => {
      if (statusFilter === 'unresolved' && item.status === 'mastered') return false;
      if (statusFilter === 'mastered' && item.status !== 'mastered') return false;
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      return true;
    });
  }, [wrongItems, statusFilter, typeFilter]);

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* 头部统计概览 */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <BookmarkX className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">智能错题本与变式攻克</h2>
              <p className="text-xs text-slate-500">
                自动收录错选单选与 AI 批改低于 80 分的主观题，针对薄弱环节无限生成举一反三变式题
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200/80 text-center">
            <div className="text-lg font-extrabold text-rose-700 leading-none">
              {unresolvedCount}
            </div>
            <div className="text-[11px] text-rose-700/80 mt-0.5 font-medium">待攻克</div>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200/80 text-center">
            <div className="text-lg font-extrabold text-emerald-700 leading-none">
              {masteredCount}
            </div>
            <div className="text-[11px] text-emerald-700/80 mt-0.5 font-medium">已攻克</div>
          </div>
        </div>
      </div>

      {/* 筛选栏 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
          {[
            { id: 'unresolved', label: `待攻克 (${unresolvedCount})` },
            { id: 'mastered', label: `已攻克 (${masteredCount})` },
            { id: 'all', label: `全部 (${wrongItems.length})` }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                statusFilter === tab.id
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">全部题型</option>
            <option value="mcq">仅单选题</option>
            <option value="shortAnswer">仅简答/应用题</option>
          </select>

          {unresolvedCount > 0 && (
            <button
              onClick={onGoToExam}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              按错题生成薄弱冲刺卷
            </button>
          )}
        </div>
      </div>

      {/* 错题列表或空状态 */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-3">
          <CheckCircle2 className="w-11 h-11 text-emerald-500 mx-auto" />
          <h3 className="font-bold text-slate-900 text-base">
            {wrongItems.length === 0
              ? '当前文档还没有错题记录'
              : '该筛选条件下暂无错题'}
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            在「知识精学 → 巩固刷题」或「综合模拟卷」中答错单选题，或简答题 AI 批改低于 80 分时，系统会自动把题目精准归档到这里。
          </p>
          <button
            onClick={() => onJumpToNode(activeDoc?.outline?.chapters?.[0]?.nodes?.[0]?.nodeId)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
          >
            <BookOpen className="w-4 h-4" />
            返回知识精学刷题
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((item) => (
            <WrongItemCard
              key={item.id}
              item={item}
              activeDoc={activeDoc}
              nodeDetail={detailsMap?.[item.nodeId]}
              apiConfig={apiConfig}
              onUpdateItem={onUpdateItem}
              onDeleteItem={onDeleteItem}
              onJumpToNode={onJumpToNode}
              showToast={showToast}
            />
          ))}
        </div>
      )}
    </div>
  );
}
