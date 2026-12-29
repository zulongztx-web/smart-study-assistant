import React, { useState, useMemo } from 'react';
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  Loader2,
  Eye,
  AlertTriangle,
  BookOpen
} from 'lucide-react';
import RichContent from '../common/RichContent';
import AiGradingCard from '../study/AiGradingCard';
import { gradeShortAnswer, hasConfiguredApiKey } from '../../services/ai';
import { getDisciplineMeta } from '../../utils/engineeringGlossary';

const TYPE_TABS = [
  { id: 'all', label: '全部题型' },
  { id: 'term', label: '名词解释' },
  { id: 'blank', label: '填空题' },
  { id: 'choice', label: '单项选择题' },
  { id: 'short', label: '简答题' },
  { id: 'calc', label: '计算题' }
];

const TYPE_META = {
  term: { label: '名词解释', cls: 'bg-sky-100 text-sky-900' },
  blank: { label: '填空题', cls: 'bg-emerald-100 text-emerald-900' },
  choice: { label: '单项选择题', cls: 'bg-indigo-100 text-indigo-900' },
  short: { label: '简答题', cls: 'bg-amber-100 text-amber-900' },
  calc: { label: '计算推导题', cls: 'bg-rose-100 text-rose-900' }
};

function normalizeBlankInput(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/\$|\\/g, '')
    .replace(/[（()）]/g, '');
}

export default function PracticeView({
  activeDoc,
  filterChap,
  onChangeFilterChap,
  filterType,
  onChangeFilterType,
  filterStatus,
  onChangeFilterStatus,
  detailsMap,
  apiConfig,
  aiTaskProgress,
  wrongItemsCount,
  onUpdateAnswer,
  onRecordWrongItem,
  onRegenerateModulePractice,
  onJumpToSection,
  onOpenWrongBook,
  showToast
}) {
  const [gradingQId, setGradingQId] = useState(null);
  const [draftInputs, setDraftInputs] = useState({});

  const chapters = activeDoc?.outline?.chapters || [];
  const answersMap = activeDoc?.practiceAnswers || {};
  const apiReady = hasConfiguredApiKey(apiConfig);
  const discMeta = getDisciplineMeta(activeDoc?.discipline || 'general_engineering');

  const filteredList = useMemo(() => {
    const qs = activeDoc?.practiceQuestions || [];
    const ans = activeDoc?.practiceAnswers || {};
    return qs.filter((q) => {
      if (filterChap !== 'all' && Number(q.chap) !== Number(filterChap)) return false;
      if (filterType !== 'all' && q.type !== filterType) return false;
      const st = ans[q.id];
      if (filterStatus === 'undone' && st?.done) return false;
      if (filterStatus === 'wrong' && !(st?.done && st.ok === false)) return false;
      return true;
    });
  }, [activeDoc, filterChap, filterStatus, filterType]);

  const handleSelectChoice = async (q, optIdx) => {
    const isCorrect = optIdx === q.ans;
    await onUpdateAnswer(q.id, {
      val: optIdx,
      done: true,
      ok: isCorrect,
      showAns: true
    });

    if (!isCorrect) {
      await onRecordWrongItem({
        sourceId: q.id,
        nodeId: q.nodeId,
        nodeTitle: q.tag || `模块 ${q.chap}`,
        chapterTitle: `模块 ${q.chap}`,
        type: 'mcq',
        sourceQuestion: {
          id: q.id,
          question: q.q,
          options: q.opts,
          correctIndex: q.ans,
          explanation: q.exp
        },
        userWrongData: {
          chosenIndex: optIdx,
          chosenOptionText: q.opts?.[optIdx] || ''
        }
      });
    }
  };

  const handleCheckBlank = async (q) => {
    const rawVal = draftInputs[q.id] ?? answersMap[q.id]?.val ?? '';
    if (!String(rawVal).trim()) {
      showToast?.('请先输入填空答案再核对', 'info');
      return;
    }
    const normUser = normalizeBlankInput(rawVal);
    const candidates = Array.isArray(q.accept) && q.accept.length > 0 ? q.accept : [q.ans];
    const isOk = candidates.some((acc) => {
      const normAcc = normalizeBlankInput(acc);
      return normAcc && (normUser === normAcc || normUser.includes(normAcc));
    });

    await onUpdateAnswer(q.id, {
      val: rawVal,
      done: true,
      ok: isOk,
      showAns: true
    });

    if (!isOk) {
      await onRecordWrongItem({
        sourceId: q.id,
        nodeId: q.nodeId,
        nodeTitle: q.tag || `模块 ${q.chap}`,
        chapterTitle: `模块 ${q.chap}`,
        type: 'shortAnswer',
        sourceQuestion: {
          id: q.id,
          question: q.q,
          referenceAnswer: q.ans,
          keyScoringPoints: [q.exp || `标准填法：${q.ans}`]
        },
        userWrongData: {
          userAnswer: rawVal,
          missedPoints: [`标准答案为「${q.ans}」`]
        }
      });
    }
  };

  const handleToggleSubjectiveAnswer = async (q) => {
    const cur = answersMap[q.id] || {};
    const val = draftInputs[q.id] ?? cur.val ?? '';
    await onUpdateAnswer(q.id, {
      ...cur,
      val,
      showAns: !cur.showAns
    });
  };

  const handleSelfMarkSubjective = async (q, isMastered) => {
    const cur = answersMap[q.id] || {};
    const val = draftInputs[q.id] ?? cur.val ?? '';
    await onUpdateAnswer(q.id, {
      ...cur,
      val,
      done: true,
      ok: isMastered,
      showAns: true
    });

    if (!isMastered) {
      await onRecordWrongItem({
        sourceId: q.id,
        nodeId: q.nodeId,
        nodeTitle: q.tag || `模块 ${q.chap}`,
        chapterTitle: `模块 ${q.chap}`,
        type: 'shortAnswer',
        sourceQuestion: {
          id: q.id,
          question: q.q,
          referenceAnswer: q.ans,
          keyScoringPoints: q.points || []
        },
        userWrongData: {
          userAnswer: val || '（自评待巩固）',
          missedPoints: q.points || []
        }
      });
    }
  };

  const handleAiGradeSubjective = async (q) => {
    const cur = answersMap[q.id] || {};
    const val = (draftInputs[q.id] ?? cur.val ?? '').trim();
    if (val.length < 4) {
      showToast?.('请先在答题框内输入您的作答或推导步骤，再点击 AI 智能批改', 'info');
      return;
    }

    setGradingQId(q.id);
    try {
      const nodeDetail = detailsMap?.[q.nodeId];
      const grade = await gradeShortAnswer({
        question: q.q,
        referenceAnswer: q.ans,
        keyScoringPoints: q.points || [],
        coreConcept: nodeDetail?.coreConcept || '',
        userAnswer: val,
        discipline: activeDoc?.discipline,
        apiConfig,
        allowDemoMock: true
      });

      const passed = grade.score >= 75;
      await onUpdateAnswer(q.id, {
        ...cur,
        val,
        done: true,
        ok: passed,
        showAns: true,
        aiGrade: grade
      });

      if (!passed) {
        await onRecordWrongItem({
          sourceId: q.id,
          nodeId: q.nodeId,
          nodeTitle: q.tag || `模块 ${q.chap}`,
          chapterTitle: `模块 ${q.chap}`,
          type: 'shortAnswer',
          sourceQuestion: {
            id: q.id,
            question: q.q,
            referenceAnswer: q.ans,
            keyScoringPoints: q.points || []
          },
          userWrongData: {
            userAnswer: val,
            missedPoints: (grade.missedOrWrongPoints || []).map((m) => m.point)
          }
        });
      }
    } catch (err) {
      showToast?.(err.message || '智能批改失败', 'error');
    } finally {
      setGradingQId(null);
    }
  };

  const targetChapForAi = filterChap === 'all' ? 1 : Number(filterChap);

  return (
    <div className="space-y-4 animate-slide-up">
      {/* 多维筛选面板 + 在线 AI 出题扩充按钮 */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
        {/* 第一排：模块筛选 + AI 扩充题库 + 智能错题本 */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-semibold text-slate-400 mr-1">模块</span>
            <button
              onClick={() => onChangeFilterChap('all')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                filterChap === 'all'
                  ? 'bg-[#1b4965] text-white border-[#1b4965]'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-[#1b4965]'
              }`}
            >
              全部模块
            </button>
            {chapters.map((ch, idx) => {
              const num = ch.chapNum || idx + 1;
              const active = Number(filterChap) === num;
              return (
                <button
                  key={ch.chapterId}
                  onClick={() => onChangeFilterChap(num)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                    active
                      ? 'bg-[#1b4965] text-white border-[#1b4965]'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-[#1b4965]'
                  }`}
                >
                  {ch.shortTitle || `模块 ${num}`}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {wrongItemsCount > 0 && (
              <button
                onClick={onOpenWrongBook}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold transition cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>错题变式训练 ({wrongItemsCount})</span>
              </button>
            )}

            <button
              onClick={() => onRegenerateModulePractice(targetChapForAi)}
              disabled={Boolean(aiTaskProgress)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#2d6a4f] hover:bg-[#23533d] disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
              title={
                apiReady
                  ? `调用已连接 AI 扩充第 ${targetChapForAi} 章考题`
                  : `使用本地自然合成引擎重新生成第 ${targetChapForAi} 章变式考题（零外部依赖）`
              }
            >
              {aiTaskProgress ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span>
                {apiReady
                  ? `AI 扩充模块 ${targetChapForAi} 考题`
                  : `本地换题（模块 ${targetChapForAi}）`}
              </span>
            </button>
          </div>
        </div>

        {/* 第二排：五大题型筛选 + 作答状态筛选 */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-semibold text-slate-400 mr-1">题型</span>
            {TYPE_TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => onChangeFilterType(t.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  filterType === t.id
                    ? 'bg-[#1b4965] text-white border-[#1b4965]'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-[#1b4965]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-semibold text-slate-400 mr-1">状态</span>
            {[
              { id: 'all', label: '全部' },
              { id: 'undone', label: '未做' },
              { id: 'wrong', label: '错题' }
            ].map((st) => (
              <button
                key={st.id}
                onClick={() => onChangeFilterStatus(st.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  filterStatus === st.id
                    ? 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
                }`}
              >
                {st.label}
              </button>
            ))}
            <span className="text-xs text-slate-400 ml-1 tabular-nums">
              共 {filteredList.length} 题
            </span>
          </div>
        </div>
      </div>

      {/* 题目列表 */}
      {filteredList.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center text-slate-500 text-sm">
          当前筛选条件下暂无题目，请切换上方「模块 / 题型 / 状态」查看其他考题。
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredList.map((q, idx) => {
            const meta = TYPE_META[q.type] || TYPE_META.short;
            const st = answersMap[q.id] || {};
            const inputValue = draftInputs[q.id] !== undefined ? draftInputs[q.id] : st.val || '';

            return (
              <div
                key={q.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3"
              >
                {/* 题头 */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${meta.cls}`}>
                      {meta.label}
                    </span>
                    <span className="text-xs font-mono text-slate-400">{q.id}</span>
                    {q.tag && (
                      <button
                        onClick={() => q.nodeId && onJumpToSection(q.chap, q.nodeId)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1b4965] hover:underline cursor-pointer"
                        title="跳转回顾对应小节讲义"
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>{q.tag}</span>
                      </button>
                    )}
                  </div>

                  {st.done && (
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                        st.ok
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {st.ok ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>已掌握</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3.5 h-3.5" />
                          <span>待巩固</span>
                        </>
                      )}
                    </span>
                  )}
                </div>

                {/* 题干 */}
                <div className="text-[15px] font-semibold text-slate-900 leading-relaxed">
                  {q.type === 'term' ? (
                    <span>
                      {idx + 1}. 请给出{discMeta.shortName}专业名词解释：<strong className="text-[#1b4965]">「{q.q}」</strong>
                    </span>
                  ) : (
                    <div>
                      <span className="mr-1.5 font-bold text-[#1b4965]">{idx + 1}.</span>
                      <RichContent
                        text={q.q}
                        className="inline [&>p]:inline font-semibold text-slate-900"
                      />
                    </div>
                  )}
                </div>

                {/* 单选题交互区 */}
                {q.type === 'choice' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {(q.opts || []).map((optText, optIdx) => {
                      let styleCls =
                        'border-slate-200 bg-slate-50/50 hover:border-[#1b4965] hover:bg-[#eaf2f8]/40 text-slate-800';
                      if (st.done) {
                        if (optIdx === q.ans) {
                          styleCls =
                            'border-emerald-500 bg-emerald-50 text-emerald-950 font-semibold';
                        } else if (optIdx === st.val && !st.ok) {
                          styleCls = 'border-rose-400 bg-rose-50 text-rose-900';
                        }
                      }
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => handleSelectChoice(q, optIdx)}
                          className={`text-left px-3.5 py-2.5 rounded-xl border text-[14px] transition cursor-pointer ${styleCls}`}
                        >
                          <RichContent
                            text={optText}
                            className="[&>p]:inline text-[14px]"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 填空题交互区 */}
                {q.type === 'blank' && (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      type="text"
                      value={inputValue}
                      onChange={(e) =>
                        setDraftInputs((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCheckBlank(q);
                      }}
                      placeholder="输入专业术语或标准符号，按回车核对..."
                      className="flex-1 min-w-[220px] max-w-md rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white px-3.5 py-2 text-sm focus:outline-none focus:border-[#1b4965]"
                    />
                    <button
                      type="button"
                      onClick={() => handleCheckBlank(q)}
                      className="px-4 py-2 rounded-xl bg-[#1b4965] hover:bg-[#13354b] text-white text-xs font-semibold transition cursor-pointer"
                    >
                      核对答案
                    </button>
                  </div>
                )}

                {/* 主观题（名词解释 / 简答题 / 计算题）交互区 */}
                {(q.type === 'term' || q.type === 'short' || q.type === 'calc') && (
                  <div className="space-y-2.5">
                    <textarea
                      rows={q.type === 'calc' ? 3 : 2}
                      value={inputValue}
                      onChange={(e) =>
                        setDraftInputs((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder={
                        q.type === 'calc'
                          ? '分步写出公式、代入过程与结果（含单位），可点击下方智能批改...'
                          : '在此默写核心定义与要点，再点击智能批改或对照答案...'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#1b4965] transition"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleAiGradeSubjective(q)}
                          disabled={gradingQId === q.id}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1b4965] hover:bg-[#13354b] disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
                        >
                          {gradingQId === q.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                          )}
                          <span>AI 踩分批改</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleSubjectiveAnswer(q)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:border-[#1b4965] text-slate-600 hover:text-[#1b4965] text-xs font-semibold transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{st.showAns ? '收起答案' : '查看参考答案'}</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSelfMarkSubjective(q, true)}
                          className="px-2.5 py-1 rounded-lg text-emerald-700 hover:bg-emerald-50 text-xs font-semibold cursor-pointer"
                        >
                          ✓ 已掌握
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSelfMarkSubjective(q, false)}
                          className="px-2.5 py-1 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                        >
                          ✗ 待巩固
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* AI 智能批改诊断卡 */}
                {st.aiGrade && <AiGradingCard grade={st.aiGrade} compact />}

                {/* 标准答案与解析面板 */}
                {(st.showAns || (st.done && (q.type === 'choice' || q.type === 'blank'))) && (
                  <div className="rounded-lg bg-slate-50 border border-[#dbe3ec] p-4 space-y-2 text-[14px]">
                    {q.type === 'choice' ? (
                      <>
                        <div className="font-bold text-[#1b4965]">
                          标准答案：{['A', 'B', 'C', 'D'][q.ans]}
                        </div>
                        {q.exp && (
                          <div className="text-slate-700">
                            <span className="font-bold text-slate-900">深度解析：</span>
                            <RichContent text={q.exp} className="inline [&>p]:inline text-[14px]" />
                          </div>
                        )}
                      </>
                    ) : q.type === 'blank' ? (
                      <>
                        <div className="font-bold text-[#1b4965]">
                          标准答案：
                          <RichContent
                            text={String(q.ans)}
                            className="inline [&>p]:inline font-bold text-[#1b4965]"
                          />
                        </div>
                        {q.exp && (
                          <div className="text-slate-700">
                            <span className="font-bold text-slate-900">解析：</span>
                            <RichContent text={q.exp} className="inline [&>p]:inline text-[14px]" />
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="font-bold text-[#1b4965] mb-1">标准参考答案：</div>
                        <RichContent text={String(q.ans || '')} className="text-[14px]" />
                        {Array.isArray(q.points) && q.points.length > 0 && (
                          <div className="pt-2 border-t border-slate-200/80">
                            <span className="text-xs font-bold text-[#2d6a4f]">
                              阅卷核心采分点：
                            </span>
                            <ul className="list-disc pl-5 mt-1 space-y-0.5 text-xs text-slate-600">
                              {q.points.map((pt, pIdx) => (
                                <li key={pIdx}>
                                  <RichContent text={pt} className="[&>p]:inline text-xs" />
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
