import React, { useState } from 'react';
import {
  Sparkles,
  Upload,
  Download,
  LayoutDashboard,
  BookOpen,
  Scale,
  PenTool,
  ClipboardCheck,
  TrendingUp,
  Activity,
  ChevronDown,
  FileCode2,
  FileText,
  Sigma,
  Search,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  X
} from 'lucide-react';
import { hasConfiguredApiKey } from '../../services/ai';
import { resolveActiveConnection } from '../../data/aiProviders';
import { getDisciplineMeta } from '../../utils/engineeringGlossary';

export default function TopHeader({
  activeDoc,
  docCount,
  activeView,
  onChangeView,
  unresolvedWrongCount,
  apiConfig,
  aiTaskProgress,
  backgroundParseTask,
  onOpenBackgroundDoc,
  onDismissBackgroundTask,
  onOpenLibrary,
  onOpenSearch,
  onOpenUpload,
  onOpenFormulaPack,
  onExportHtmlWorkbench,
  onExportNotesMd,
  onOpenAiHub
}) {
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const apiReady = hasConfiguredApiKey(apiConfig);
  const conn = resolveActiveConnection(apiConfig);
  const docTitle = activeDoc?.outline?.docTitle || activeDoc?.title || '工科期末复习工作台';
  const discMeta = getDisciplineMeta(activeDoc?.discipline || 'general_engineering');

  const chapters = activeDoc?.outline?.chapters || [];
  const totalNodes = chapters.reduce((sum, ch) => sum + (ch.nodes?.length || 0), 0);
  const cov = activeDoc?.coverageReport || activeDoc?.outline?.coverageReport;

  const showHydroSim = Boolean(activeDoc?.hasHydroSimulators || activeDoc?.isDemo);
  const navItems = [
    { id: 'dashboard', label: '总览', icon: LayoutDashboard },
    { id: 'chapters', label: '章节精讲', icon: BookOpen },
    { id: 'keynotes', label: '重难点突破', icon: Scale },
    { id: 'practice', label: '专项练习', icon: PenTool },
    { id: 'exam', label: '模拟组卷', icon: ClipboardCheck },
    { id: 'fitter', label: '拟合绘图', icon: TrendingUp },
    ...(showHydroSim ? [{ id: 'sim', label: '交互仿真', icon: Activity }] : [])
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/96 backdrop-blur-md border-b border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.04)] no-print">
      <div className="max-w-[1280px] mx-auto px-3 sm:px-6">
        {/* 主导航行（清爽单行 64px） */}
        <div className="min-h-[60px] py-2 flex items-center justify-between gap-2 sm:gap-3">
          {/* 左侧：品牌徽标 + 课程名（点击可快速切换多门课程，窄屏优化防截断） */}
          <button
            type="button"
            onClick={onOpenLibrary}
            className="group flex items-center gap-2 sm:gap-3 min-w-0 flex-1 text-left rounded-xl py-1 pr-1 hover:bg-slate-50 transition cursor-pointer"
            title="点击切换课程或管理已上传的多学科工作台"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#1b4965] text-white flex items-center justify-center shrink-0 font-bold text-xs tracking-wider shadow-[0_2px_6px_rgba(27,73,101,0.22)]">
              {discMeta.shortBadge}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1 min-w-0">
                <h1 className="text-[13.5px] sm:text-base font-bold text-[#1b4965] tracking-tight truncate max-w-[165px] sm:max-w-[320px] md:max-w-[420px] xl:max-w-[290px]">
                  {docTitle}
                </h1>
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-slate-100 group-hover:bg-[#eaf2f8] text-slate-600 group-hover:text-[#1b4965] text-[11px] font-semibold shrink-0 transition">
                  <span className="hidden sm:inline">课程库</span>
                  <span>({docCount})</span>
                  <ChevronDown className="w-3 h-3" />
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate mt-0.5">
                {discMeta.shortName} · {chapters.length} 章 {totalNodes} 节
                {cov?.substantivePages > 0
                  ? cov.sourcePageCount > cov.substantivePages + 6
                    ? ` · 共 ${cov.sourcePageCount} 页（正文 ${cov.substantivePages} 页）`
                    : ` · 覆盖 ${cov.substantivePages} 页`
                  : ''}
              </p>
            </div>
          </button>

          {/* 中部：无边框清爽主视图标签（桌面端单行平铺） */}
          <nav className="hidden xl:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onChangeView(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13.5px] font-semibold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? 'bg-[#1b4965] text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-[#eaf2f8]/80 hover:text-[#1b4965]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {item.id === 'practice' && unresolvedWrongCount > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[11px] font-bold ${
                        active ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {unresolvedWrongCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* 右侧：克制有序的工具栏按钮 */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-[#1b4965] text-slate-700 hover:text-[#1b4965] transition cursor-pointer"
              title="定向搜索当前工作台的章节精讲、公式因子、题库与解析原文，并支持 AI 深度追问 (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5 text-[#1b4965]" />
              <span className="hidden sm:inline">定向搜索</span>
            </button>

            <button
              type="button"
              onClick={onOpenFormulaPack}
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:border-[#1b4965] text-slate-700 hover:text-[#1b4965] transition cursor-pointer"
              title="打开工科科学公式包与物理因子词典（支持一键下载离线包与防乱码自检）"
            >
              <Sigma className="w-3.5 h-3.5 text-[#1b4965]" />
              <span className="hidden md:inline">公式包</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            </button>

            <button
              onClick={onOpenUpload}
              className="inline-flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:border-[#1b4965] text-slate-700 hover:text-[#1b4965] transition cursor-pointer"
              title="上传讲义、课件或整本教材"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">上传讲义</span>
            </button>

            <div className="relative">
              <button
                onClick={() => setExportMenuOpen((v) => !v)}
                className="inline-flex items-center gap-0.5 sm:gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:border-[#1b4965] text-slate-700 hover:text-[#1b4965] transition cursor-pointer"
                title="导出离线单文件工作台、Markdown 讲义或科学公式包"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">导出</span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>

              {exportMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setExportMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 w-64 rounded-xl bg-white text-slate-800 shadow-xl border border-slate-200 py-1.5 z-20 animate-slide-up">
                    <button
                      onClick={() => {
                        setExportMenuOpen(false);
                        onExportHtmlWorkbench();
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5 cursor-pointer"
                    >
                      <FileCode2 className="w-4 h-4 text-[#1b4965] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          导出独立 HTML 复习工作台
                        </div>
                        <div className="text-[11px] text-slate-500">
                          单文件零依赖，可直接发给同学离线刷题
                        </div>
                      </div>
                    </button>
                    <button
                      onClick={() => {
                        setExportMenuOpen(false);
                        onExportNotesMd();
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5 cursor-pointer"
                    >
                      <FileText className="w-4 h-4 text-[#2d6a4f] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          导出完整 Markdown 讲义
                        </div>
                        <div className="text-[11px] text-slate-500">
                          含总结解读、科学公式因子、对比表与题库
                        </div>
                      </div>
                    </button>
                    <button
                      onClick={() => {
                        setExportMenuOpen(false);
                        onOpenFormulaPack?.();
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 flex items-start gap-2.5 border-t border-slate-100 cursor-pointer"
                    >
                      <Sigma className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          科学公式与学科因子包 (.json)
                        </div>
                        <div className="text-[11px] text-slate-500">
                          下载离线公式包或自检希腊/微积分防乱码字库
                        </div>
                      </div>
                    </button>
                  </div>
                </>
              )}
            </div>

            <button
              onClick={() => onOpenAiHub(apiReady ? 'optimize' : 'connect')}
              className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                apiReady
                  ? 'bg-[#2d6a4f] hover:bg-[#23533d] text-white'
                  : 'bg-[#1b4965] hover:bg-[#14374d] text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>
                {aiTaskProgress
                  ? `精修中 ${aiTaskProgress.completed}/${aiTaskProgress.total}`
                  : apiReady
                  ? `${conn.shortName}`
                  : 'AI 设置'}
              </span>
            </button>
          </div>
        </div>

        {/* 窄屏/平板端自适应横向导航条（紧凑排布让核心五标签在手机屏完整显现） */}
        <nav className="xl:hidden flex items-center gap-1 overflow-x-auto py-1.5 border-t border-slate-100">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onChangeView(item.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'bg-[#1b4965] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-[#1b4965]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
                {item.id === 'practice' && unresolvedWrongCount > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10.5px] font-bold ${
                      active ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {unresolvedWrongCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* 全局后台文件解析与静默构建状态横幅（切换任意界面或隐藏弹窗均持续全速运行） */}
        {backgroundParseTask && (
          <div
            className={`mb-2 px-3.5 py-2 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              backgroundParseTask.status === 'done'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : backgroundParseTask.status === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-[#eaf2f8] border-[#1b4965]/25 text-[#1b4965]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {backgroundParseTask.status === 'done' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : backgroundParseTask.status === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              ) : (
                <Loader2 className="w-4 h-4 animate-spin text-[#1b4965] shrink-0" />
              )}
              <span className="font-semibold truncate">
                {backgroundParseTask.stage || '正在后台持续解析构建工作台...'}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {(backgroundParseTask.status === 'reading' ||
                backgroundParseTask.status === 'building') && (
                <button
                  type="button"
                  onClick={onOpenUpload}
                  className="px-2.5 py-0.5 rounded-lg bg-white border border-[#1b4965]/30 text-[#1b4965] font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  查看进度
                </button>
              )}
              {backgroundParseTask.status === 'done' && backgroundParseTask.docId && (
                <button
                  type="button"
                  onClick={() => onOpenBackgroundDoc?.(backgroundParseTask.docId)}
                  className="px-3 py-1 rounded-lg bg-[#2d6a4f] hover:bg-[#23533d] text-white font-bold cursor-pointer"
                >
                  打开《{(backgroundParseTask.docTitle || '新工作台').slice(0, 16)}》
                </button>
              )}
              {(backgroundParseTask.status === 'done' ||
                backgroundParseTask.status === 'error') && (
                <button
                  type="button"
                  onClick={onDismissBackgroundTask}
                  className="p-1 rounded hover:bg-black/5 text-current cursor-pointer"
                  title="关闭提示"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
