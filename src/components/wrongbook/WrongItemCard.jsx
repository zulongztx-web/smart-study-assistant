import React, { useState } from 'react';
import {
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Check,
  X,
  Trash2,
  ArrowUpRight,
  RotateCcw
} from 'lucide-react';
import RichContent from '../common/RichContent';
import AiGradingCard from '../study/AiGradingCard';
import { generateVariantQuestion, gradeShortAnswer } from '../../services/ai';

export default function WrongItemCard({
  item,
  activeDoc,
  nodeDetail,
  apiConfig,
  onUpdateItem,
  onDeleteItem,
  onJumpToNode,
  showToast
}) {
  const [generating, setGenerating] = useState(false);
  const [gradingVariant, setGradingVariant] = useState(false);
  const [variantChoice, setVariantChoice] = useState(null);
  const [variantSubmitted, setVariantSubmitted] = useState(false);
  const [variantShortText, setVariantShortText] = useState('');
  const [variantGrade, setVariantGrade] = useState(null);

  const activeVariant = item.variants?.length
    ? item.variants[item.variants.length - 1]
    : null;
  const isMastered = item.status === 'mastered';

  const handleGenerateVariant = async () => {
    setGenerating(true);
    try {
      const variant = await generateVariantQuestion({
        wrongItem: item,
        nodeDetail,
        discipline: activeDoc?.discipline,
        apiConfig,
        allowDemoMock: true
      });
      const updated = {
        ...item,
        variants: [...(item.variants || []), variant]
      };
      await onUpdateItem(updated);
      setVariantChoice(null);
      setVariantSubmitted(false);
      setVariantShortText('');
      setVariantGrade(null);
      showToast?.('已针对你的错因生成 1 道举一反三变式题', 'success');
    } catch (err) {
      showToast?.(err.message || '变式题生成失败', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitMcqVariant = async () => {
    if (variantChoice === null || !activeVariant) return;
    setVariantSubmitted(true);
    if (variantChoice === activeVariant.correctIndex) {
      await onUpdateItem({ ...item, status: 'mastered' });
      showToast?.('变式题答对！该错题已自动标记为「已攻克」', 'success');
    } else {
      showToast?.('变式题仍有偏差，看看解析后再生成一道巩固吧', 'info');
    }
  };

  const handleGradeShortVariant = async () => {
    if (!activeVariant) return;
    if (variantShortText.trim().length < 5) {
      showToast?.('请先作答变式题再进行智能批改', 'info');
      return;
    }
    setGradingVariant(true);
    try {
      const grade = await gradeShortAnswer({
        question: activeVariant.question,
        referenceAnswer: activeVariant.referenceAnswer,
        keyScoringPoints: activeVariant.keyScoringPoints,
        coreConcept: nodeDetail?.coreConcept || '',
        userAnswer: variantShortText,
        discipline: activeDoc?.discipline,
        apiConfig,
        allowDemoMock: true
      });
      setVariantGrade(grade);
      if (grade.score >= 80) {
        await onUpdateItem({ ...item, status: 'mastered' });
        showToast?.(`变式题得分 ${grade.score} 分，已成功攻克该薄弱点！`, 'success');
      } else {
        showToast?.(`变式题得分 ${grade.score} 分，对照遗漏点再强化一下`, 'info');
      }
    } catch (err) {
      showToast?.(err.message || '变式题批改失败', 'error');
    } finally {
      setGradingVariant(false);
    }
  };

  return (
    <article
      className={`bg-white rounded-2xl border p-5 sm:p-6 shadow-xs space-y-4 transition ${
        isMastered ? 'border-emerald-200/80 bg-emerald-50/15' : 'border-slate-200/90'
      }`}
    >
      {/* 顶部标签栏 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-0.5 rounded-full ${
              isMastered
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-rose-100 text-rose-700'
            }`}
          >
            {isMastered ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                已攻克
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5" />
                待攻克 · 累计出错 {item.wrongCount || 1} 次
              </>
            )}
          </span>

          <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
            {item.type === 'mcq' ? '单选题' : '简答/应用题'}
          </span>

          <button
            onClick={() => onJumpToNode(item.nodeId)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
          >
            {item.nodeTitle}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() =>
              onUpdateItem({ ...item, status: isMastered ? 'unresolved' : 'mastered' })
            }
            className="text-xs font-medium px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition"
          >
            {isMastered ? '重标待攻克' : '手动标已攻克'}
          </button>
          <button
            onClick={() => onDeleteItem(item.id)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
            title="从错题本移除"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 原错题信息 */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400">原错题回顾</div>
        <RichContent text={item.sourceQuestion?.question} className="font-medium text-slate-900" />

        {item.type === 'mcq' ? (
          <div className="grid sm:grid-cols-2 gap-2 pt-1 text-xs">
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200/80 text-rose-800">
              <span className="font-bold">你的误选：</span>
              {item.userWrongData?.chosenOptionText ||
                ['A', 'B', 'C', 'D'][item.userWrongData?.chosenIndex] ||
                '—'}
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-800">
              <span className="font-bold">正确答案：</span>
              {item.sourceQuestion?.options?.[item.sourceQuestion?.correctIndex] ||
                ['A', 'B', 'C', 'D'][item.sourceQuestion?.correctIndex]}
            </div>
          </div>
        ) : (
          <div className="space-y-1.5 pt-1 text-xs">
            <div className="p-2.5 rounded-lg bg-rose-50/80 border border-rose-200/70 text-rose-900">
              <span className="font-bold">
                上次得分：{item.userWrongData?.lastScore ?? '--'} 分
              </span>
              {item.userWrongData?.missedPoints?.length > 0 && (
                <span> · 遗漏点：{item.userWrongData.missedPoints.join('；')}</span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 触发 AI 生成变式题 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          onClick={handleGenerateVariant}
          disabled={generating}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-55 text-white text-sm font-semibold shadow-xs transition"
        >
          {generating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              AI 正在针对薄弱点生成变式题...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              {activeVariant ? 'AI 再生成 1 道举一反三变式题' : 'AI 生成变式题'}
            </>
          )}
        </button>

        {item.variants?.length > 0 && (
          <span className="text-xs text-slate-400">
            已练习 {item.variants.length} 道变式题
          </span>
        )}
      </div>

      {/* 当前变式题作答区 */}
      {activeVariant && (
        <div className="p-4 sm:p-5 rounded-2xl bg-indigo-50/45 border border-indigo-200/80 space-y-3.5 animate-slide-up">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700">
              <Sparkles className="w-3.5 h-3.5" />
              举一反三变式训练
            </span>
            {activeVariant.targetedWeakness && (
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white text-indigo-700 border border-indigo-200">
                靶向攻克：{activeVariant.targetedWeakness}
              </span>
            )}
          </div>

          <RichContent text={activeVariant.question} className="font-semibold text-slate-900" />

          {activeVariant.type === 'mcq' ? (
            <div className="space-y-2">
              {(activeVariant.options || []).map((opt, idx) => {
                const isChosen = variantChoice === idx;
                const isCorrect = activeVariant.correctIndex === idx;
                let cls = 'bg-white border-slate-200 hover:border-indigo-300 text-slate-700';
                if (!variantSubmitted && isChosen) {
                  cls = 'bg-indigo-100/70 border-indigo-500 text-indigo-950 ring-1 ring-indigo-500';
                } else if (variantSubmitted) {
                  if (isCorrect) cls = 'bg-emerald-50 border-emerald-500 text-emerald-950 font-medium';
                  else if (isChosen && !isCorrect) cls = 'bg-rose-50 border-rose-400 text-rose-900';
                  else cls = 'bg-white/60 border-slate-200 text-slate-400';
                }

                return (
                  <button
                    key={idx}
                    disabled={variantSubmitted}
                    onClick={() => setVariantChoice(idx)}
                    className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left text-sm transition ${cls}`}
                  >
                    <RichContent text={opt} />
                    {variantSubmitted && isCorrect && (
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                    {variantSubmitted && isChosen && !isCorrect && (
                      <X className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                  </button>
                );
              })}

              {!variantSubmitted ? (
                <button
                  onClick={handleSubmitMcqVariant}
                  disabled={variantChoice === null}
                  className="mt-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-sm font-semibold transition"
                >
                  提交变式题验证
                </button>
              ) : (
                <div className="mt-2 p-3.5 rounded-xl bg-white border border-slate-200 space-y-2">
                  <div className="text-xs font-bold text-slate-900">变式题解析</div>
                  <RichContent text={activeVariant.explanation} className="text-sm" />
                  {variantChoice !== activeVariant.correctIndex && (
                    <button
                      onClick={handleGenerateVariant}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline pt-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      还没吃透？再来一道新变式题
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <textarea
                rows={4}
                value={variantShortText}
                onChange={(e) => setVariantShortText(e.target.value)}
                placeholder="写下你的变式题解答过程，提交后由 AI 按踩分点批改（达到 80 分自动攻克）..."
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                onClick={handleGradeShortVariant}
                disabled={gradingVariant}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-sm font-semibold transition"
              >
                {gradingVariant ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    AI 批改中...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    提交并 AI 批改变式题
                  </>
                )}
              </button>

              {variantGrade && (
                <div className="space-y-3">
                  <AiGradingCard grade={variantGrade} compact />
                  <div className="p-3.5 rounded-xl bg-white border border-emerald-200 text-sm space-y-1">
                    <div className="text-xs font-bold text-emerald-800">变式题参考答案</div>
                    <RichContent text={activeVariant.referenceAnswer} className="text-sm" />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
