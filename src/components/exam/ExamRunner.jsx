import React, { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  Pause,
  Play,
  Send,
  Loader2,
  ArrowLeft,
  CheckCircle2
} from 'lucide-react';
import RichContent from '../common/RichContent';
import { gradeShortAnswer } from '../../services/ai';

function formatClock(sec) {
  const safe = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

/**
 * 综合模拟卷计时作答与 AI 统一阅卷界面
 */
export default function ExamRunner({
  exam,
  activeDoc,
  detailsMap,
  apiConfig,
  onSaveExam,
  onRecordWrongItem,
  onExit,
  showToast
}) {
  const totalDurationSec = (exam.config?.durationMinutes || 30) * 60;
  const [remainingSec, setRemainingSec] = useState(
    Math.max(0, totalDurationSec - (exam.elapsedSec || 0))
  );
  const [paused, setPaused] = useState(false);
  const [answers, setAnswers] = useState(exam.answers || {});
  const [gradingProgress, setGradingProgress] = useState(null); // { current, total }

  const flatQuestions = useMemo(() => {
    const list = [];
    let no = 1;
    for (const q of exam.questions?.mcq || []) {
      list.push({ ...q, section: 'mcq', no: no++ });
    }
    for (const q of exam.questions?.calculation || []) {
      list.push({ ...q, section: 'calculation', no: no++ });
    }
    for (const q of exam.questions?.shortAnswer || []) {
      list.push({ ...q, section: 'shortAnswer', no: no++ });
    }
    return list;
  }, [exam]);

  // 倒计时
  useEffect(() => {
    if (paused || gradingProgress) return;
    const timer = setInterval(() => {
      setRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [paused, gradingProgress]);

  const handleAnswerChange = (qId, value) => {
    const nextAnswers = { ...answers, [qId]: value };
    setAnswers(nextAnswers);
    onSaveExam({
      ...exam,
      answers: nextAnswers,
      elapsedSec: totalDurationSec - remainingSec
    });
  };

  const answeredCount = flatQuestions.filter((q) => {
    const v = answers[q.id];
    if (q.section === 'mcq') return typeof v === 'number';
    return typeof v === 'string' && v.trim().length > 0;
  }).length;

  // 统一交卷与 AI 批量阅卷
  const handleSubmitAndGrade = async () => {
    const subjective = flatQuestions.filter((q) => q.section !== 'mcq');
    setGradingProgress({ current: 0, total: subjective.length });

    try {
      let mcqEarned = 0;
      let mcqMax = 0;
      let calcEarned = 0;
      let calcMax = 0;
      let shortEarned = 0;
      let shortMax = 0;

      const itemGrades = {};
      const nodeStats = {}; // { nodeId: { nodeTitle, earned, max } }

      const addNodeScore = (q, earned) => {
        const key = q.nodeId || q.nodeTitle || 'general';
        if (!nodeStats[key]) {
          nodeStats[key] = { nodeId: q.nodeId, nodeTitle: q.nodeTitle || '综合考点', earned: 0, max: 0 };
        }
        nodeStats[key].earned += earned;
        nodeStats[key].max += q.points || 0;
      };

      // 1. 客观单选秒判 + 错题同步错题本
      for (const q of exam.questions?.mcq || []) {
        const pts = Number(q.points) || 10;
        mcqMax += pts;
        const chosen = answers[q.id];
        const correct = chosen === q.correctIndex;
        const earned = correct ? pts : 0;
        mcqEarned += earned;
        addNodeScore(q, earned);

        itemGrades[q.id] = {
          section: 'mcq',
          correct,
          score: correct ? 100 : 0,
          earnedPoints: earned,
          maxPoints: pts
        };

        if (!correct && q.nodeId) {
          await onRecordWrongItem({
            sourceId: `${exam.id}_${q.id}`,
            nodeId: q.nodeId,
            nodeTitle: q.nodeTitle || '综合考点',
            chapterTitle: '综合模拟卷',
            type: 'mcq',
            sourceQuestion: q,
            userWrongData: {
              chosenIndex: chosen,
              chosenOptionText:
                typeof chosen === 'number' ? q.options?.[chosen] || '' : '未作答'
            }
          });
        }
      }

      // 2. 主观计算/简答题依次 AI 语义阅卷
      for (let i = 0; i < subjective.length; i++) {
        const q = subjective[i];
        setGradingProgress({ current: i + 1, total: subjective.length });

        const pts = Number(q.points) || 20;
        if (q.section === 'calculation') calcMax += pts;
        else shortMax += pts;

        const userText = String(answers[q.id] || '').trim();
        let grade;
        if (userText.length === 0) {
          grade = {
            score: 0,
            verdict: '未作答',
            matchedPoints: [],
            missedOrWrongPoints: (q.keyScoringPoints || []).map((pt) => ({
              point: pt,
              issue: '本题留空未作答',
              correction: `请回顾参考答案补全「${pt}」`
            })),
            suggestion: '考试时遇到不会的题也可先写出相关基础公式争取步骤分。'
          };
        } else {
          grade = await gradeShortAnswer({
            question: q.question,
            referenceAnswer: q.referenceAnswer,
            keyScoringPoints: q.keyScoringPoints,
            coreConcept: detailsMap?.[q.nodeId]?.coreConcept || '',
            userAnswer: userText,
            discipline: activeDoc?.discipline,
            apiConfig,
            allowDemoMock: true
          });
        }

        const earned = Math.round((pts * Math.max(0, Math.min(100, grade.score))) / 100);
        if (q.section === 'calculation') calcEarned += earned;
        else shortEarned += earned;
        addNodeScore(q, earned);

        itemGrades[q.id] = {
          ...grade,
          section: q.section,
          earnedPoints: earned,
          maxPoints: pts
        };

        if (grade.score < 80 && q.nodeId) {
          await onRecordWrongItem({
            sourceId: `${exam.id}_${q.id}`,
            nodeId: q.nodeId,
            nodeTitle: q.nodeTitle || '综合考点',
            chapterTitle: '综合模拟卷',
            type: 'shortAnswer',
            sourceQuestion: q,
            userWrongData: {
              userAnswer: userText || '（模拟卷未作答）',
              lastScore: grade.score,
              missedPoints: (grade.missedOrWrongPoints || []).map((m) => m.point)
            }
          });
        }
      }

      const totalScore = Math.min(100, mcqEarned + calcEarned + shortEarned);
      const nodeBreakdown = Object.values(nodeStats)
        .map((ns) => ({
          ...ns,
          accuracy: ns.max > 0 ? Math.round((ns.earned / ns.max) * 100) : 0
        }))
        .sort((a, b) => a.accuracy - b.accuracy);

      const weakest = nodeBreakdown.filter((n) => n.accuracy < 80).map((n) => n.nodeTitle);
      const overallFeedback =
        weakest.length > 0
          ? `本次实得 ${totalScore} 分。建议重点回看并攻克薄弱知识点：${weakest.join('、')}（对应错题已自动同步至错题本）。`
          : `本次实得 ${totalScore} 分，整体掌握非常扎实！所有考查知识点得分率均在 80% 以上。`;

      const completedExam = {
        ...exam,
        status: 'graded',
        answers,
        elapsedSec: totalDurationSec - remainingSec,
        gradingReport: {
          totalScore,
          sections: {
            mcq: { earned: mcqEarned, max: mcqMax },
            calculation: { earned: calcEarned, max: calcMax },
            shortAnswer: { earned: shortEarned, max: shortMax }
          },
          itemGrades,
          nodeBreakdown,
          overallFeedback,
          gradedAt: Date.now()
        }
      };

      await onSaveExam(completedExam);
      showToast?.(`AI 统一阅卷完成！总分 ${totalScore} / 100 分`, 'success');
    } catch (err) {
      showToast?.(`阅卷过程中出现错误：${err.message}`, 'error');
    } finally {
      setGradingProgress(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* 顶部悬浮计时与题号条 */}
      <div className="sticky top-16 z-20 bg-white/95 backdrop-blur rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={onExit}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition"
              title="返回试卷列表（进度已自动保存）"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="font-bold text-slate-900 text-sm sm:text-base truncate">
                {exam.title}
              </h2>
              <p className="text-xs text-slate-500">
                已完成 {answeredCount} / {flatQuestions.length} 题 · 作答自动实时保存
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono text-sm font-bold border ${
                remainingSec < 180
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-slate-50 text-slate-800 border-slate-200'
              }`}
            >
              <Clock className="w-4 h-4" />
              {formatClock(remainingSec)}
            </div>

            <button
              onClick={() => setPaused((p) => !p)}
              className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
              title={paused ? '继续计时' : '暂停计时'}
            >
              {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>

            <button
              onClick={handleSubmitAndGrade}
              disabled={!!gradingProgress}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-55 text-white text-xs sm:text-sm font-semibold shadow-xs transition"
            >
              {gradingProgress ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  AI 阅卷中 ({gradingProgress.current}/{gradingProgress.total})
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  交卷并 AI 阅卷
                </>
              )}
            </button>
          </div>
        </div>

        {/* 题号快速跳转 */}
        <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-100">
          {flatQuestions.map((q) => {
            const val = answers[q.id];
            const done =
              q.section === 'mcq'
                ? typeof val === 'number'
                : typeof val === 'string' && val.trim().length > 0;
            return (
              <a
                key={q.id}
                href={`#exam-q-${q.id}`}
                className={`w-7 h-7 rounded-lg text-xs font-bold flex items-center justify-center border transition ${
                  done
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                }`}
              >
                {q.no}
              </a>
            );
          })}
        </div>
      </div>

      {/* 题目内容 */}
      {[
        { key: 'mcq', title: '一、单项选择题' },
        { key: 'calculation', title: '二、计算与应用题' },
        { key: 'shortAnswer', title: '三、综合简答题' }
      ].map((sec) => {
        const list = flatQuestions.filter((q) => q.section === sec.key);
        if (list.length === 0) return null;
        return (
          <section key={sec.key} className="space-y-4">
            <h3 className="text-base font-bold text-slate-900 px-1">{sec.title}</h3>
            {list.map((q) => (
              <div
                id={`exam-q-${q.id}`}
                key={q.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-3.5 scroll-mt-44"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex gap-2 font-semibold text-slate-900 text-[15px]">
                    <span className="text-indigo-600 shrink-0">{q.no}.</span>
                    <RichContent text={q.question} />
                  </div>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 shrink-0">
                    {q.points} 分
                  </span>
                </div>

                {q.nodeTitle && (
                  <div className="text-[11px] text-slate-400">考查知识点：{q.nodeTitle}</div>
                )}

                {q.section === 'mcq' ? (
                  <div className="space-y-2 pt-1">
                    {(q.options || []).map((opt, idx) => {
                      const active = answers[q.id] === idx;
                      return (
                        <button
                          key={idx}
                          onClick={() => handleAnswerChange(q.id, idx)}
                          className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left text-sm transition ${
                            active
                              ? 'bg-indigo-50 border-indigo-500 text-indigo-950 ring-1 ring-indigo-500'
                              : 'bg-white border-slate-200 hover:border-indigo-300 text-slate-700'
                          }`}
                        >
                          <RichContent text={opt} />
                          {active && <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <textarea
                    rows={5}
                    value={answers[q.id] || ''}
                    onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                    placeholder="写出关键公式、推导步骤与最终结论（交卷后将由 AI 对照踩分点逐项批改）..."
                    className="w-full rounded-xl border border-slate-300 p-3.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                )}
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
