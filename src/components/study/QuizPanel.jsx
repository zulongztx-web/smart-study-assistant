import React, { useState } from 'react';
import {
  CheckCircle2,
  Check,
  X,
  Info,
  Award,
  RotateCcw,
  Sparkles,
  Loader2,
  BookmarkPlus,
  MessageSquareText
} from 'lucide-react';
import RichContent from '../common/RichContent';
import AiGradingCard from './AiGradingCard';
import { gradeShortAnswer } from '../../services/ai';

export default function QuizPanel({
  activeDoc,
  nodeMeta,
  detail,
  progress,
  apiConfig,
  onUpdateProgress,
  onRecordWrongItem,
  onOpenWrongBook,
  onOpenTutorWithPrompt,
  showToast
}) {
  const [isGrading, setIsGrading] = useState(false);

  const quizState = progress?.quizState || {
    mcqAnswers: {},
    mcqSubmitted: false,
    shortText: '',
    shortSubmitted: false
  };
  const aiGrade = progress?.aiGrade || null;

  const patchQuiz = (patch, extraProgress = {}) => {
    onUpdateProgress(nodeMeta.nodeId, (cur) => ({
      ...cur,
      ...extraProgress,
      quizState: { ...(cur.quizState || quizState), ...patch }
    }));
  };

  // 提交单选并自动收录错题至智能错题本
  const handleSubmitMcq = async () => {
    const mcqs = detail?.quiz?.mcq || [];
    const answeredCount = mcqs.filter((q) => quizState.mcqAnswers[q.id] !== undefined).length;
    if (answeredCount < mcqs.length) {
      showToast?.('请先完成所有单选题再提交判分', 'info');
      return;
    }

    patchQuiz({ mcqSubmitted: true });

    let wrongAdded = 0;
    for (const q of mcqs) {
      const chosenIdx = quizState.mcqAnswers[q.id];
      if (chosenIdx !== q.correctIndex) {
        wrongAdded += 1;
        await onRecordWrongItem({
          sourceId: q.id,
          nodeId: nodeMeta.nodeId,
          nodeTitle: nodeMeta.title,
          chapterTitle: nodeMeta.chapterTitle,
          type: 'mcq',
          sourceQuestion: q,
          userWrongData: {
            chosenIndex: chosenIdx,
            chosenOptionText: q.options?.[chosenIdx] || ''
          }
        });
      }
    }

    if (wrongAdded > 0) {
      showToast?.(`有 ${wrongAdded} 道错题已自动收录到「智能错题本」，可随时生成变式题攻克`, 'info');
    } else {
      showToast?.('单选题全部答对！', 'success');
    }
  };

  // AI 智能语义批改简答题
  const handleAiGradeShortAnswer = async () => {
    const sa = detail?.quiz?.shortAnswer;
    if (!sa) return;
    const text = (quizState.shortText || '').trim();
    if (text.length < 4) {
      showToast?.('请先写下你的解题思路或答案要点，再点击 AI 智能批改', 'info');
      return;
    }

    setIsGrading(true);
    try {
      const result = await gradeShortAnswer({
        question: sa.question,
        referenceAnswer: sa.referenceAnswer,
        keyScoringPoints: sa.keyScoringPoints,
        coreConcept: detail.coreConcept,
        userAnswer: text,
        apiConfig,
        discipline: activeDoc?.discipline,
        allowDemoMock: true
      });

      patchQuiz({ shortSubmitted: true }, { aiGrade: result });

      if (result.score < 80) {
        await onRecordWrongItem({
          sourceId: sa.id || `${nodeMeta.nodeId}_sa1`,
          nodeId: nodeMeta.nodeId,
          nodeTitle: nodeMeta.title,
          chapterTitle: nodeMeta.chapterTitle,
          type: 'shortAnswer',
          sourceQuestion: sa,
          userWrongData: {
            userAnswer: text,
            lastScore: result.score,
            missedPoints: (result.missedOrWrongPoints || []).map((m) => m.point)
          }
        });
        showToast?.(
          `AI 批改得分 ${result.score} 分（低于 80 分），已自动收录至「智能错题本」`,
          'info'
        );
      } else {
        showToast?.(`AI 批改得分 ${result.score} 分，表现优秀！`, 'success');
      }
    } catch (err) {
      showToast?.(err.message || 'AI 批改失败', 'error');
    } finally {
      setIsGrading(false);
    }
  };

  const mcqs = detail?.quiz?.mcq || [];
  const sa = detail?.quiz?.shortAnswer;

  return (
    <div className="space-y-6">
      {/* 一、单选题模块 */}
      <section className="bg-white rounded-2xl border border-slate-200/85 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">一、概念辨析与计算单选</h3>
          </div>
          {quizState.mcqSubmitted && (
            <button
              onClick={() => patchQuiz({ mcqAnswers: {}, mcqSubmitted: false })}
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              重置重做
            </button>
          )}
        </div>

        {mcqs.map((q, qIdx) => {
          const selectedIdx = quizState.mcqAnswers[q.id];
          const isSubmitted = quizState.mcqSubmitted;
          const isWrong = isSubmitted && selectedIdx !== q.correctIndex;

          return (
            <div
              key={q.id || qIdx}
              className="p-4 sm:p-5 rounded-xl bg-slate-50/75 border border-slate-200/75 space-y-3"
            >
              <div className="font-semibold text-slate-900 text-[15px] flex gap-2">
                <span className="text-indigo-600 shrink-0">{qIdx + 1}.</span>
                <RichContent text={q.question} />
              </div>

              <div className="space-y-2 pt-1">
                {(q.options || []).map((opt, optIdx) => {
                  const isChosen = selectedIdx === optIdx;
                  const isCorrect = q.correctIndex === optIdx;

                  let styleCls = 'bg-white border-slate-200 hover:border-indigo-300 text-slate-700';
                  if (!isSubmitted && isChosen) {
                    styleCls =
                      'bg-indigo-50 border-indigo-500 text-indigo-950 ring-1 ring-indigo-500';
                  } else if (isSubmitted) {
                    if (isCorrect) {
                      styleCls = 'bg-emerald-50 border-emerald-500 text-emerald-950 font-medium';
                    } else if (isChosen && !isCorrect) {
                      styleCls = 'bg-rose-50 border-rose-400 text-rose-900';
                    } else {
                      styleCls = 'bg-white/60 border-slate-200 text-slate-400';
                    }
                  }

                  return (
                    <button
                      key={optIdx}
                      disabled={isSubmitted}
                      onClick={() =>
                        patchQuiz({
                          mcqAnswers: { ...quizState.mcqAnswers, [q.id]: optIdx }
                        })
                      }
                      className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left text-sm transition ${styleCls}`}
                    >
                      <RichContent text={opt} />
                      {isSubmitted && isCorrect && (
                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      )}
                      {isSubmitted && isChosen && !isCorrect && (
                        <X className="w-4 h-4 text-rose-600 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {isSubmitted && (
                <div className="mt-3 p-3.5 rounded-xl bg-white border border-slate-200 text-sm space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <Info className="w-4 h-4 text-indigo-600" />
                      详细解析
                    </div>
                    {isWrong && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={onOpenWrongBook}
                          className="text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 rounded-lg transition"
                        >
                          已入错题本 · 去练变式题
                        </button>
                        <button
                          onClick={() =>
                            onOpenTutorWithPrompt(
                              `我在第 ${qIdx + 1} 题做错了，帮我剖析一下我误选的选项错在哪里？`
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-lg transition"
                        >
                          <MessageSquareText className="w-3.5 h-3.5" />
                          追问导师
                        </button>
                      </div>
                    )}
                  </div>
                  <RichContent text={q.explanation} />
                </div>
              )}
            </div>
          );
        })}

        {!quizState.mcqSubmitted && (
          <button
            onClick={handleSubmitMcq}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs transition"
          >
            提交单选并自动判分
          </button>
        )}
      </section>

      {/* 二、简答 / 应用题（自评 + AI 踩分点批改） */}
      {sa && (
        <section className="bg-white rounded-2xl border border-slate-200/85 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Award className="w-4 h-4" />
              </div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                二、综合简答 / 应用题（支持 AI 踩分点诊断）
              </h3>
            </div>
            {quizState.shortSubmitted && (
              <button
                onClick={() => patchQuiz({ shortSubmitted: false }, { aiGrade: null })}
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                修改答案重测
              </button>
            )}
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/75 font-medium text-slate-900">
            <RichContent text={sa.question} />
          </div>

          <textarea
            rows={5}
            value={quizState.shortText || ''}
            onChange={(e) => patchQuiz({ shortText: e.target.value })}
            placeholder="在这里写下你的解题步骤、核心公式或分析要点（支持直接点击「AI 智能批改」获取百分制诊断与踩分点核查）..."
            className="w-full rounded-xl border border-slate-300 p-3.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />

          {/* 动作按钮：保留自评 + 新增 AI 智能批改 */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleAiGradeShortAnswer}
              disabled={isGrading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-55 text-white text-sm font-semibold shadow-xs transition"
            >
              {isGrading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  AI 正在按踩分点语义批改...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  AI 智能批改
                </>
              )}
            </button>

            {!quizState.shortSubmitted && (
              <button
                onClick={() => patchQuiz({ shortSubmitted: true })}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition"
              >
                直接核对参考答案（自评）
              </button>
            )}
          </div>

          {/* AI 批改诊断报告 */}
          {aiGrade && <AiGradingCard grade={aiGrade} />}

          {/* 参考答案、核心踩分点与手动自评 */}
          {quizState.shortSubmitted && (
            <div className="space-y-4 pt-2">
              <div className="p-4 rounded-xl bg-emerald-50/55 border border-emerald-200/80 space-y-2">
                <h4 className="text-sm font-bold text-emerald-900">标准参考答案</h4>
                <RichContent text={sa.referenceAnswer} />
              </div>

              {!aiGrade && sa.keyScoringPoints?.length > 0 && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                  <h4 className="text-sm font-bold text-slate-900">核心踩分点清单</h4>
                  <ul className="list-disc pl-5 text-sm text-slate-700 space-y-1">
                    {sa.keyScoringPoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 保留原有自评闭环 + 加入错题本快捷入口 */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                <span className="text-sm text-slate-600 font-medium">
                  对照诊断与踩分点，更新本知识点掌握状态：
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => {
                      onUpdateProgress(nodeMeta.nodeId, (cur) => ({ ...cur, mastered: true }));
                      showToast?.('已标记为「已掌握」', 'success');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
                  >
                    <Check className="w-4 h-4" />
                    已掌握
                  </button>
                  <button
                    onClick={async () => {
                      onUpdateProgress(nodeMeta.nodeId, (cur) => ({ ...cur, mastered: false }));
                      await onRecordWrongItem({
                        sourceId: sa.id || `${nodeMeta.nodeId}_sa1`,
                        nodeId: nodeMeta.nodeId,
                        nodeTitle: nodeMeta.title,
                        chapterTitle: nodeMeta.chapterTitle,
                        type: 'shortAnswer',
                        sourceQuestion: sa,
                        userWrongData: {
                          userAnswer: quizState.shortText || '（手动标记需复习）',
                          lastScore: aiGrade?.score ?? 60,
                          missedPoints:
                            aiGrade?.missedOrWrongPoints?.map((m) => m.point) ||
                            sa.keyScoringPoints ||
                            []
                        }
                      });
                      showToast?.('已标记为「需复习」并收录到智能错题本', 'info');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-sm font-semibold transition"
                  >
                    <BookmarkPlus className="w-4 h-4" />
                    需复习并入错题本
                  </button>
                  <button
                    onClick={() =>
                      onOpenTutorWithPrompt('针对这道简答题的踩分点，帮我梳理一套标准答题模板。')
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-sm font-semibold transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    让导师拆解思路
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
