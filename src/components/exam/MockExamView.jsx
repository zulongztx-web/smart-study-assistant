import React, { useState, useMemo } from 'react';
import {
  ClipboardCheck,
  Sparkles,
  Loader2,
  Clock,
  Trash2,
  FileText,
  Target,
  Play
} from 'lucide-react';
import { buildExamBlueprint } from '../../utils/examWeighting';
import { generateWeightedMockExam } from '../../services/ai';
import { DEMO_DOC_ID } from '../../data/demoData';
import ExamRunner from './ExamRunner';
import ExamReport from './ExamReport';

const EXAM_MODES = [
  {
    id: 'quick',
    label: '快速检测',
    desc: '15 分钟 · 4 单选 + 1 计算 + 1 简答，快速摸底',
    durationMinutes: 15,
    mcqCount: 4,
    calcCount: 1,
    shortCount: 1
  },
  {
    id: 'standard',
    label: '标准全真模拟',
    desc: '35 分钟 · 6 单选 + 2 计算 + 2 简答，覆盖全章核心',
    durationMinutes: 35,
    mcqCount: 6,
    calcCount: 2,
    shortCount: 2
  },
  {
    id: 'weakness',
    label: '薄弱点专项冲刺',
    desc: '25 分钟 · 大幅提高错题本与未掌握知识点抽题权重',
    durationMinutes: 25,
    mcqCount: 4,
    calcCount: 2,
    shortCount: 2
  }
];

export default function MockExamView({
  activeDoc,
  detailsMap,
  progressMap,
  wrongItems,
  exams,
  apiConfig,
  onSaveExam,
  onDeleteExam,
  onRecordWrongItem,
  onJumpToNode,
  showToast
}) {
  const [selectedMode, setSelectedMode] = useState('standard');
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeExamId, setActiveExamId] = useState(null);

  const modeCfg = EXAM_MODES.find((m) => m.id === selectedMode) || EXAM_MODES[1];

  const blueprint = useMemo(
    () =>
      buildExamBlueprint(activeDoc?.outline, progressMap, wrongItems, {
        mode: modeCfg.id,
        mcqCount: modeCfg.mcqCount,
        calcCount: modeCfg.calcCount,
        shortCount: modeCfg.shortCount
      }),
    [activeDoc?.outline, progressMap, wrongItems, modeCfg]
  );

  const activeExam = useMemo(
    () => exams.find((e) => e.id === activeExamId) || null,
    [exams, activeExamId]
  );

  const handleGenerateExam = async () => {
    if (!activeDoc?.outline) return;
    setIsGenerating(true);
    try {
      const generated = await generateWeightedMockExam({
        docTitle: activeDoc.title,
        discipline: activeDoc.discipline,
        blueprint,
        modeLabel: modeCfg.label,
        detailsMap,
        practiceQuestions: activeDoc.practiceQuestions || [],
        chunks: activeDoc.chunks || [],
        wrongItems,
        apiConfig,
        allowDemoMock: true,
        isDemoDoc: activeDoc.id === DEMO_DOC_ID
      });

      const examRecord = {
        id: `exam_${Date.now()}`,
        docId: activeDoc.id,
        title: generated.title || `${activeDoc.title} · ${modeCfg.label}`,
        subtitle: generated.subtitle || '',
        config: {
          mode: modeCfg.id,
          modeLabel: modeCfg.label,
          durationMinutes: modeCfg.durationMinutes
        },
        questions: generated.questions,
        answers: {},
        elapsedSec: 0,
        status: 'in_progress',
        gradingReport: null,
        createdAt: Date.now()
      };

      await onSaveExam(examRecord);
      setActiveExamId(examRecord.id);
      showToast?.('智能加权模拟试卷已生成，开始计时作答！', 'success');
    } catch (err) {
      showToast?.(err.message || '模拟试卷生成失败', 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  if (activeExam) {
    if (activeExam.status === 'graded' && activeExam.gradingReport) {
      return (
        <ExamReport
          exam={activeExam}
          onBack={() => setActiveExamId(null)}
          onJumpToNode={onJumpToNode}
        />
      );
    }
    return (
      <ExamRunner
        exam={activeExam}
        activeDoc={activeDoc}
        detailsMap={detailsMap}
        apiConfig={apiConfig}
        onSaveExam={onSaveExam}
        onRecordWrongItem={onRecordWrongItem}
        onExit={() => setActiveExamId(null)}
        showToast={showToast}
      />
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* 头部说明 */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">智能加权综合模拟卷</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              自动综合考点重要度（high/medium/low）、未掌握状态与错题本薄弱点加权抽题，支持计时作答、AI 统一阅卷与导出/打印 PDF
            </p>
          </div>
        </div>

        {/* 模式选择 */}
        <div className="grid sm:grid-cols-3 gap-3">
          {EXAM_MODES.map((m) => {
            const active = selectedMode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setSelectedMode(m.id)}
                className={`p-4 rounded-xl border text-left transition space-y-1.5 ${
                  active
                    ? 'bg-indigo-50/75 border-indigo-400 ring-1 ring-indigo-400'
                    : 'bg-slate-50/60 border-slate-200 hover:border-indigo-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-slate-900">{m.label}</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                    <Clock className="w-3 h-3" />
                    {m.durationMinutes}m
                  </span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">{m.desc}</p>
              </button>
            );
          })}
        </div>

        {/* 透明的组卷权重预览 */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-indigo-600" />
              本次加权抽题蓝图预览（满分 100 分）
            </h3>
            <span className="text-xs text-slate-500">
              共 {blueprint.mcqCount} 单选 + {blueprint.calcCount} 计算/应用 + {blueprint.shortCount}{' '}
              简答
            </span>
          </div>

          <div className="space-y-2">
            {blueprint.selectedNodes.map((n) => (
              <div
                key={n.nodeId}
                className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-white border border-slate-200/75 text-xs"
              >
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  <span className="font-semibold text-slate-900">{n.title}</span>
                  {n.reasons.map((r, i) => (
                    <span
                      key={i}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                        r.includes('错题')
                          ? 'bg-rose-50 text-rose-700'
                          : r.includes('核心')
                          ? 'bg-indigo-50 text-indigo-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {r}
                    </span>
                  ))}
                </div>
                <span className="font-bold text-indigo-700 shrink-0">
                  分配 {n.allocatedQuestions} 题
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={handleGenerateExam}
            disabled={isGenerating}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-55 text-white text-sm font-semibold shadow-xs transition"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                正在按权重命制综合试卷...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                立即生成模拟试卷并开考
              </>
            )}
          </button>
        </div>
      </div>

      {/* 历史试卷记录 */}
      <section className="space-y-3">
        <h3 className="text-sm font-bold text-slate-700 px-1">
          历史模拟卷记录（{exams.length}）
        </h3>

        {exams.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-400">
            暂无历史模拟试卷，点击上方按钮即可生成第一套自适应综合试卷
          </div>
        ) : (
          <div className="space-y-3">
            {exams.map((ex) => {
              const graded = ex.status === 'graded' && ex.gradingReport;
              return (
                <div
                  key={ex.id}
                  className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                      <span className="font-bold text-slate-900 text-sm truncate">{ex.title}</span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          graded
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {graded ? `已阅卷 · ${ex.gradingReport.totalScore} 分` : '作答进行中'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {new Date(ex.createdAt).toLocaleString()} · 建议时长{' '}
                      {ex.config?.durationMinutes || 30} 分钟
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => setActiveExamId(ex.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {graded ? '查看报告 / 导出 PDF' : '继续作答'}
                    </button>
                    <button
                      onClick={() => onDeleteExam(ex.id)}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                      title="删除此试卷"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
