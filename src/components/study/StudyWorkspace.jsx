import React from 'react';
import {
  BookOpen,
  PenTool,
  CheckCircle2,
  RotateCcw,
  Loader2,
  Sparkles,
  Play,
  FileText,
  MessageSquareText
} from 'lucide-react';
import ImportanceBadge from '../common/ImportanceBadge';
import ConceptViewer from './ConceptViewer';
import QuizPanel from './QuizPanel';

export default function StudyWorkspace({
  activeDoc,
  nodeMeta,
  detail,
  progress,
  sourceChunks,
  matchedTerms,
  chatCount,
  loadingNodeId,
  activeTab,
  apiConfig,
  onChangeTab,
  onToggleMastered,
  onGenerateDetail,
  onUpdateProgress,
  onRecordWrongItem,
  onOpenWrongBook,
  onOpenTutor,
  onOpenTutorWithPrompt,
  showToast
}) {
  if (!nodeMeta) {
    return (
      <div className="h-96 flex flex-col items-center justify-center text-slate-400">
        <FileText className="w-12 h-12 mb-3 text-slate-300" />
        <p className="text-sm">请从左侧目录选择一个知识点开始深度学习</p>
      </div>
    );
  }

  const isMastered = !!progress?.mastered;
  const isLoading = loadingNodeId === nodeMeta.nodeId;
  const totalQuizCount =
    (detail?.quiz?.mcq?.length || 0) + (detail?.quiz?.shortAnswer ? 1 : 0);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* 知识点头部控制卡片 */}
      <div className="bg-white rounded-2xl border border-slate-200/85 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full">
                {nodeMeta.chapterTitle}
              </span>
              <ImportanceBadge level={nodeMeta.importance} />
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              {nodeMeta.title}
            </h2>
            {nodeMeta.brief &&
              (!detail?.coreConcept ||
                !detail.coreConcept.includes(nodeMeta.brief.slice(0, 20))) && (
                <p className="text-sm text-slate-500 leading-relaxed">{nodeMeta.brief}</p>
              )}
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              onClick={onOpenTutor}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 transition"
            >
              <MessageSquareText className="w-4 h-4" />
              针对本节提问
              {chatCount > 0 && (
                <span className="text-[11px] bg-indigo-600 text-white px-1.5 py-0.2 rounded-full">
                  {chatCount}
                </span>
              )}
            </button>

            <button
              onClick={() => onToggleMastered(nodeMeta.nodeId)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium border transition ${
                isMastered
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {isMastered ? '已掌握' : '标记掌握'}
            </button>

            {detail && (
              <button
                onClick={() => onGenerateDetail(nodeMeta, true)}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 disabled:opacity-50 transition"
                title="重新生成本节深度讲解与习题"
              >
                <RotateCcw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">重生成</span>
              </button>
            )}
          </div>
        </div>

        {/* 讲解 / 刷题 Tab */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex items-center gap-2">
          <button
            onClick={() => onChangeTab('study')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeTab === 'study'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            深度讲解
          </button>
          <button
            onClick={() => onChangeTab('quiz')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              activeTab === 'quiz'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <PenTool className="w-4 h-4" />
            巩固刷题
            {totalQuizCount > 0 && (
              <span
                className={`text-xs px-1.5 py-0.5 rounded-full ${
                  activeTab === 'quiz'
                    ? 'bg-indigo-500 text-white'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {totalQuizCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* 主体内容区 */}
      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 flex flex-col items-center justify-center text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-indigo-600" />
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">
              正在结合原文切片深度剖析「{nodeMeta.title}」...
            </h3>
            <p className="text-sm text-slate-500 mt-1">
              已通过 BM25 检索最相关原文片段，正在生成核心公式、易错点剖析与配套习题
            </p>
          </div>
        </div>
      ) : !detail ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 flex flex-col items-center justify-center text-center space-y-4">
          <Sparkles className="w-10 h-10 text-indigo-500" />
          <div>
            <h3 className="font-semibold text-slate-900">该知识点尚未生成深度内容</h3>
            <p className="text-sm text-slate-500 mt-1 max-w-md">
              按需单点生成将精准检索相关原文切片传入大模型，既不超 Token 也能杜绝长文档漏点
            </p>
          </div>
          <button
            onClick={() => onGenerateDetail(nodeMeta, false)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs transition"
          >
            <Play className="w-4 h-4 fill-current" />
            生成深度讲解与练习
          </button>
        </div>
      ) : activeTab === 'study' ? (
        <ConceptViewer
          detail={detail}
          sourceChunks={sourceChunks}
          matchedTerms={matchedTerms}
          onGoToQuiz={() => onChangeTab('quiz')}
          onOpenTutor={onOpenTutor}
        />
      ) : (
        <QuizPanel
          activeDoc={activeDoc}
          nodeMeta={nodeMeta}
          detail={detail}
          progress={progress}
          apiConfig={apiConfig}
          onUpdateProgress={onUpdateProgress}
          onRecordWrongItem={onRecordWrongItem}
          onOpenWrongBook={onOpenWrongBook}
          onOpenTutorWithPrompt={onOpenTutorWithPrompt}
          showToast={showToast}
        />
      )}
    </div>
  );
}
