import React from 'react';
import {
  ArrowLeft,
  Download,
  Printer,
  CheckCircle2,
  XCircle,
  BarChart3,
  Award
} from 'lucide-react';
import RichContent from '../common/RichContent';
import AiGradingCard from '../study/AiGradingCard';
import { exportExamMarkdown } from '../../utils/exporter';

/**
 * 综合模拟卷阅卷诊断报告与 A4 打印 PDF 视图
 */
export default function ExamReport({ exam, onBack, onJumpToNode }) {
  const report = exam.gradingReport;
  if (!report) return null;

  const totalScore = report.totalScore ?? 0;
  const scoreTone =
    totalScore >= 85
      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
      : totalScore >= 60
      ? 'text-amber-700 bg-amber-50 border-amber-200'
      : 'text-rose-700 bg-rose-50 border-rose-200';

  const sections = [
    { key: 'mcq', title: '一、单项选择题' },
    { key: 'calculation', title: '二、计算与应用题' },
    { key: 'shortAnswer', title: '三、综合简答题' }
  ];

  let qNo = 1;

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6 print-container">
      {/* 顶部操作栏（打印隐藏） */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          返回模拟组卷中心
        </button>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => exportExamMarkdown(exam, false)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            <Download className="w-4 h-4" />
            导出空白卷 (.md)
          </button>
          <button
            onClick={() => exportExamMarkdown(exam, true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
          >
            <Download className="w-4 h-4" />
            导出解析卷 (.md)
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition"
          >
            <Printer className="w-4 h-4" />
            打印 / 另存为 PDF
          </button>
        </div>
      </div>

      {/* 总分成绩单卡片 */}
      <section className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs space-y-5 print-avoid-break">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700">
              <Award className="w-4 h-4" />
              AI 统一阅卷诊断报告
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">{exam.title}</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{report.overallFeedback}</p>
          </div>

          <div
            className={`px-6 py-4 rounded-2xl border text-center shrink-0 ${scoreTone}`}
          >
            <div className="text-4xl font-extrabold leading-none">{totalScore}</div>
            <div className="text-xs font-semibold mt-1 opacity-80">总分 / 100</div>
          </div>
        </div>

        {/* 三题型分项得分 */}
        <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100">
          {[
            { label: '单项选择题', data: report.sections?.mcq },
            { label: '计算与应用题', data: report.sections?.calculation },
            { label: '综合简答题', data: report.sections?.shortAnswer }
          ].map((sec, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-center"
            >
              <div className="text-xs text-slate-500 font-medium">{sec.label}</div>
              <div className="text-lg font-bold text-slate-900 mt-1">
                {sec.data?.earned ?? 0}
                <span className="text-xs font-normal text-slate-400"> / {sec.data?.max ?? 0}</span>
              </div>
            </div>
          ))}
        </div>

        {/* 知识点掌握度分布 */}
        {report.nodeBreakdown?.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
              各知识点得分率分布
            </h3>
            <div className="space-y-2">
              {report.nodeBreakdown.map((ns, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <button
                      onClick={() => ns.nodeId && onJumpToNode?.(ns.nodeId)}
                      className="font-medium text-slate-700 hover:text-indigo-700 transition text-left"
                    >
                      {ns.nodeTitle}
                    </button>
                    <span className="font-semibold text-slate-700">
                      {ns.earned}/{ns.max} 分 ({ns.accuracy}%)
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        ns.accuracy >= 80
                          ? 'bg-emerald-500'
                          : ns.accuracy >= 60
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                      style={{ width: `${ns.accuracy}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 逐题详解 */}
      {sections.map((sec) => {
        const list = exam.questions?.[sec.key] || [];
        if (list.length === 0) return null;

        return (
          <section key={sec.key} className="space-y-4">
            <h3 className="text-base font-bold text-slate-900 px-1">{sec.title}</h3>

            {list.map((q) => {
              const num = qNo++;
              const itemGrade = report.itemGrades?.[q.id];
              const userAns = exam.answers?.[q.id];

              return (
                <div
                  key={q.id}
                  className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-3.5 print-avoid-break"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex gap-2 font-semibold text-slate-900 text-[15px]">
                      <span className="text-indigo-600 shrink-0">{num}.</span>
                      <RichContent text={q.question} />
                    </div>
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-lg shrink-0 ${
                        itemGrade?.earnedPoints === q.points
                          ? 'bg-emerald-50 text-emerald-700'
                          : itemGrade?.score >= 60
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {itemGrade?.earnedPoints ?? 0} / {q.points} 分
                    </span>
                  </div>

                  {sec.key === 'mcq' ? (
                    <div className="space-y-2">
                      <div className="grid sm:grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-1.5">
                          {itemGrade?.correct ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                          )}
                          <span>
                            <strong>你的选择：</strong>
                            {typeof userAns === 'number' ? q.options?.[userAns] : '未作答'}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-emerald-900">
                          <strong>正确答案：</strong>
                          {q.options?.[q.correctIndex]}
                        </div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/75 text-sm">
                        <span className="font-bold text-slate-900">解析：</span>
                        <RichContent text={q.explanation} className="inline text-sm" />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm">
                        <div className="text-xs font-bold text-slate-500 mb-1">我的作答</div>
                        <p className="whitespace-pre-wrap text-slate-800">
                          {userAns ? String(userAns) : '（未作答）'}
                        </p>
                      </div>

                      {itemGrade && <AiGradingCard grade={itemGrade} compact />}

                      <div className="p-3.5 rounded-xl bg-emerald-50/55 border border-emerald-200 text-sm space-y-1.5">
                        <div className="text-xs font-bold text-emerald-900">标准参考答案</div>
                        <RichContent text={q.referenceAnswer} className="text-sm" />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
