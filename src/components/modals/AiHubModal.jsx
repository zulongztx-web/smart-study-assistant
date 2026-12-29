import React, { useState } from 'react';
import {
  X,
  Sparkles,
  CheckCircle2,
  Loader2,
  Wifi,
  ShieldCheck,
  Wand2,
  Square,
  Sliders,
  KeyRound,
  Globe,
  Zap,
  RotateCcw
} from 'lucide-react';
import {
  AI_PROVIDER_PRESETS,
  getProviderPreset,
  resolveActiveConnection
} from '../../data/aiProviders';
import {
  DISCIPLINE_LIST,
  getDisciplineMeta
} from '../../utils/engineeringGlossary';
import {
  hasConfiguredApiKey,
  testApiConnection,
  getAiTokenStats,
  resetAiTokenStats
} from '../../services/ai';

const TOKEN_MODE_OPTIONS = [
  {
    id: 'saver',
    label: '省流高效',
    desc: '紧凑切片 + 3节合并，约省 55% Token'
  },
  {
    id: 'balanced',
    label: '智能均衡（推荐）',
    desc: '精准上下文压缩 + 前缀缓存，兼顾速度与深度'
  },
  {
    id: 'deep',
    label: '深度推导',
    desc: '超大上下文窗口 + 完整公式推导，适合重点难章'
  }
];

export default function AiHubModal({
  initialTab = 'connect', // 'connect' | 'optimize'
  config,
  activeDoc,
  aiTaskProgress,
  onSaveConfig,
  onRunOptimization,
  onStopOptimization,
  onClose,
  showToast: _showToast
}) {
  const [tab, setTab] = useState(initialTab);
  const [draft, setDraft] = useState(() => ({
    tokenMode: 'balanced',
    ...config,
    profiles: { ...(config?.profiles || {}) }
  }));

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [, setStatsTick] = useState(0);

  const [optScopes, setOptScopes] = useState({
    polishSections: true,
    buildKeynotes: true,
    buildPractice: true,
    forceRepolish: false
  });

  const tokenStats = getAiTokenStats();

  const activePreset = getProviderPreset(draft.activeProvider);
  const currentProfile = draft.profiles?.[activePreset.id] || {
    baseUrl: activePreset.defaultBaseUrl,
    apiKey: '',
    model: activePreset.defaultModel
  };

  const updateProfileField = (field, value) => {
    setTestResult(null);
    setDraft((prev) => ({
      ...prev,
      profiles: {
        ...prev.profiles,
        [activePreset.id]: {
          ...(prev.profiles?.[activePreset.id] || {
            baseUrl: activePreset.defaultBaseUrl,
            apiKey: '',
            model: activePreset.defaultModel
          }),
          [field]: value
        }
      }
    }));
  };

  const handleSelectProvider = (providerId) => {
    setTestResult(null);
    setDraft((prev) => ({ ...prev, activeProvider: providerId }));
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const info = await testApiConnection(draft);
      setTestResult({
        ok: true,
        msg: `连接成功！${info.providerName} (${info.model}) 响应耗时 ${info.latencyMs} ms`
      });
      onSaveConfig(draft, true);
    } catch (err) {
      setTestResult({
        ok: false,
        msg: err.message || '连接测试失败，请核对 API Key、Base URL 与模型名称'
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    onSaveConfig(draft, false);
    if (hasConfiguredApiKey(draft)) {
      setTab('optimize');
    } else {
      onClose();
    }
  };

  const handleStartOptimize = async () => {
    onSaveConfig(draft, true);
    await onRunOptimization(optScopes);
    setStatsTick((t) => t + 1);
  };

  const resolvedConn = resolveActiveConnection(draft);
  const ready = hasConfiguredApiKey(draft);
  const totalSections = (activeDoc?.outline?.chapters || []).reduce(
    (s, c) => s + (c.nodes?.length || 0),
    0
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 no-print">
      <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-slide-up">
        {/* 顶部栏 */}
        <div
          className="px-6 py-4 text-white flex items-center justify-between"
          style={{ background: 'linear-gradient(135deg, #13354b 0%, #1b4965 65%, #2d6a4f 100%)' }}
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-amber-300" />
            <div>
              <h3 className="font-bold text-base">在线 AI 连接与期末复习工作台深度优化中心</h3>
              <p className="text-xs text-sky-100/85">
                支持 12 家市面主流大模型 · 覆盖九大工科与数理统计专业 · 智能合并批处理与 Token 压缩省流
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 双页签切换 */}
        <div className="px-6 pt-3 bg-slate-50 border-b border-slate-200 flex gap-2">
          <button
            onClick={() => setTab('connect')}
            className={`px-4 py-2.5 text-sm font-bold rounded-t-xl border-t border-x transition cursor-pointer flex items-center gap-1.5 ${
              tab === 'connect'
                ? 'bg-white text-[#1b4965] border-slate-200 -mb-px'
                : 'bg-transparent text-slate-500 border-transparent hover:text-slate-800'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>1. 选择并连接常见 AI 产品</span>
            {ready && <span className="w-2 h-2 rounded-full bg-emerald-500" />}
          </button>
          <button
            onClick={() => setTab('optimize')}
            className={`px-4 py-2.5 text-sm font-bold rounded-t-xl border-t border-x transition cursor-pointer flex items-center gap-1.5 ${
              tab === 'optimize'
                ? 'bg-white text-[#1b4965] border-slate-200 -mb-px'
                : 'bg-transparent text-slate-500 border-transparent hover:text-slate-800'
            }`}
          >
            <Wand2 className="w-4 h-4" />
            <span>2. AI 深度精修当前文档工作台</span>
          </button>
        </div>

        {/* 主体内容区 */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {tab === 'connect' ? (
            <>
              {/* 12 家常见 AI 产品卡片矩阵 */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                  选择市面上常见的 AI 产品（各平台独立保存密钥，随时一键切换）
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {AI_PROVIDER_PRESETS.map((p) => {
                    const isSelected = draft.activeProvider === p.id;
                    const hasKey = Boolean(draft.profiles?.[p.id]?.apiKey?.trim());
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectProvider(p.id)}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer relative ${
                          isSelected
                            ? 'border-[#1b4965] bg-[#eaf2f8]/70 ring-2 ring-[#1b4965]/20'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="font-bold text-xs text-slate-900 truncate">
                            {p.shortName}
                          </span>
                          {hasKey && (
                            <span
                              className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                              title="已填写密钥"
                            />
                          )}
                        </div>
                        <span className="inline-block text-[10.5px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                          {p.badge}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 当前选中厂商详细参数 */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-sm text-[#1b4965]">{activePreset.name}</h4>
                    <p className="text-xs text-slate-500 mt-0.5">{activePreset.helpText}</p>
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                    协议：{activePreset.protocol.toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      API Key（密钥仅保存在您的浏览器本地）
                    </label>
                    <input
                      type="password"
                      value={currentProfile.apiKey || ''}
                      onChange={(e) => updateProfileField('apiKey', e.target.value)}
                      placeholder={activePreset.keyPlaceholder}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1b4965]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5 text-slate-400" />
                      接口地址 Base URL（支持官方地址或自定义中转代理）
                    </label>
                    <input
                      type="text"
                      value={currentProfile.baseUrl || ''}
                      onChange={(e) => updateProfileField('baseUrl', e.target.value)}
                      placeholder={activePreset.defaultBaseUrl}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1b4965]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    选择推荐模型或手动输入任意模型 ID / 接入点 ID
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {activePreset.models.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => updateProfileField('model', m.id)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                          currentProfile.model === m.id
                            ? 'bg-[#1b4965] text-white border-[#1b4965]'
                            : 'bg-white text-slate-700 border-slate-300 hover:border-[#1b4965]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={currentProfile.model || ''}
                    onChange={(e) => updateProfileField('model', e.target.value)}
                    placeholder="可直接输入任意自定义模型名称（如 deepseek-chat / ep-2025...）"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1b4965]"
                  />
                </div>
              </div>

              {/* 专业学科术语规范与附加指令 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                    <Sliders className="w-3.5 h-3.5 text-[#1b4965]" />
                    学科专业识别与术语库规范
                  </label>
                  <select
                    value={draft.domainStyle || 'auto'}
                    onChange={(e) => setDraft((p) => ({ ...p, domainStyle: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1b4965]"
                  >
                    {DISCIPLINE_LIST.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    自定义复习侧重提示（选填）
                  </label>
                  <input
                    type="text"
                    value={draft.customInstruction || ''}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, customInstruction: e.target.value }))
                    }
                    placeholder="例如：侧重期末/考研真题深度，多补充定理推导与分步计算过程..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1b4965]"
                  />
                </div>
              </div>

              {/* Token 效率与精修深度模式 */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  外接 AI Token 利用效率模式（自动启用原文压缩、同章合并批处理与前缀缓存）
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {TOKEN_MODE_OPTIONS.map((opt) => {
                    const active = (draft.tokenMode || 'balanced') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, tokenMode: opt.id }))}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                          active
                            ? 'border-[#1b4965] bg-[#eaf2f8]/70 ring-2 ring-[#1b4965]/15'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900">{opt.label}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {testResult && (
                <div
                  className={`p-3.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
                    testResult.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-700'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{testResult.msg}</span>
                </div>
              )}

              <div className="p-3 rounded-xl bg-sky-50/80 border border-sky-200/80 flex items-start gap-2 text-xs text-slate-600">
                <ShieldCheck className="w-4 h-4 text-[#1b4965] shrink-0 mt-0.5" />
                <span>
                  安全承诺：您的 API Key 仅存储在本地浏览器 `localStorage` 中，由浏览器直连所选 AI 官方或代理接口，绝不上传至任何第三方后台。
                </span>
              </div>
            </>
          ) : (
            /* Tab 2: 在线 AI 深度优化当前文档工作台 */
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-[#eaf2f8]/70 border border-[#1b4965]/20 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-500">
                    当前待优化课程文档 · 识别学科：
                    <strong className="text-[#1b4965]">
                      {getDisciplineMeta(activeDoc?.discipline).name}
                    </strong>
                  </div>
                  <div className="font-bold text-base text-[#1b4965] mt-0.5">
                    {activeDoc?.outline?.docTitle || activeDoc?.title}
                  </div>
                  <div className="text-xs text-slate-600 mt-1">
                    共 {activeDoc?.outline?.chapters?.length || 0} 大模块 · {totalSections} 个精讲小节 · 原文切片 {activeDoc?.chunks?.length || 0} 段
                  </div>
                </div>

                <div className="text-right space-y-1">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                      ready
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    <Wifi className="w-3.5 h-3.5" />
                    {ready
                      ? `当前使用：${resolvedConn.shortName} (${resolvedConn.model})`
                      : '尚未填写 API Key'}
                  </span>
                  <div className="text-[11px] text-slate-500">
                    效率模式：
                    {TOKEN_MODE_OPTIONS.find((o) => o.id === resolvedConn.tokenMode)?.label ||
                      '智能均衡'}
                  </div>
                </div>
              </div>

              {/* 实时 Token 效率与省流监控卡 */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
                  <span className="inline-flex items-center gap-1 font-bold text-[#1b4965]">
                    <Zap className="w-3.5 h-3.5 text-amber-500" />
                    本次会话 Token 监控
                  </span>
                  <span className="text-slate-600">
                    调用：<b className="text-slate-900 tabular-nums">{tokenStats.calls}</b> 次
                  </span>
                  <span className="text-slate-600">
                    消耗：
                    <b className="text-slate-900 tabular-nums">
                      {(tokenStats.promptTokens + tokenStats.completionTokens).toLocaleString()}
                    </b>{' '}
                    tok
                  </span>
                  <span className="text-slate-600">
                    缓存命中：<b className="text-emerald-700 tabular-nums">{tokenStats.cacheHits}</b> 次
                  </span>
                  <span className="text-emerald-700 font-semibold">
                    压缩/批处理预估节省 ≈{' '}
                    <span className="tabular-nums">
                      {(tokenStats.savedTokensEstimate + tokenStats.cachedTokens).toLocaleString()}
                    </span>{' '}
                    tok
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    resetAiTokenStats();
                    setStatsTick((t) => t + 1);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 cursor-pointer"
                  title="清零本次会话 Token 统计并重置响应缓存"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>清零</span>
                </button>
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                  勾选需要 AI 在线深度精修与重构的内容模块
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 hover:border-[#1b4965]/50 bg-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={optScopes.polishSections}
                    onChange={(e) =>
                      setOptScopes((s) => ({ ...s, polishSections: e.target.checked }))
                    }
                    className="mt-1 w-4 h-4 accent-[#1b4965]"
                  />
                  <div className="flex-1">
                    <div className="font-bold text-sm text-slate-900">
                      六维章节精讲智能合并精修（共 {totalSections} 小节，2～3 节同批提速省流）
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      结合压缩后的高相关原文，补全核心总结、4～6 条结构化要点、正规 LaTeX 公式、本节变量因子释义、推导步骤、底层机理与高频易错陷阱。
                    </div>
                    {optScopes.polishSections && (
                      <label
                        className="inline-flex items-center gap-1.5 mt-2 text-[11.5px] text-slate-600 cursor-pointer"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(optScopes.forceRepolish)}
                          onChange={(e) =>
                            setOptScopes((s) => ({ ...s, forceRepolish: e.target.checked }))
                          }
                          className="w-3.5 h-3.5 accent-[#1b4965]"
                        />
                        <span>强制重修已精修小节（默认自动跳过已精修小节以节省 Token）</span>
                      </label>
                    )}
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 hover:border-[#1b4965]/50 bg-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={optScopes.buildKeynotes}
                    onChange={(e) =>
                      setOptScopes((s) => ({ ...s, buildKeynotes: e.target.checked }))
                    }
                    className="mt-1 w-4 h-4 accent-[#1b4965]"
                  />
                  <div>
                    <div className="font-bold text-sm text-slate-900">
                      跨章「核心重难点突破」多维对比矩阵表
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      自动识别本课程中最易混淆的定理、工作模式、简化模型与分步计算判据，生成结构化对比表。
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 hover:border-[#1b4965]/50 bg-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={optScopes.buildPractice}
                    onChange={(e) =>
                      setOptScopes((s) => ({ ...s, buildPractice: e.target.checked }))
                    }
                    className="mt-1 w-4 h-4 accent-[#1b4965]"
                  />
                  <div>
                    <div className="font-bold text-sm text-slate-900">
                      五大高校经典题型纯中文专项题库（名词解释 / 填空 / 单选 / 简答 / 计算推导）
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      彻底杜绝题干与选项中英混杂，为每个模块生成含详细解析、标准分步计算过程与采分点的期末真题级训练题。
                    </div>
                  </div>
                </label>
              </div>

              {aiTaskProgress && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-900">
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
                      {aiTaskProgress.stage}
                    </span>
                    <span>
                      {aiTaskProgress.completed} / {aiTaskProgress.total}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-emerald-200/70 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 transition-all duration-300"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((aiTaskProgress.completed / Math.max(1, aiTaskProgress.total)) * 100)
                        )}%`
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 底部操作栏 */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          {tab === 'connect' ? (
            <>
              <button
                type="button"
                onClick={handleTest}
                disabled={testing || !ready}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#1b4965] text-[#1b4965] hover:bg-[#eaf2f8] disabled:opacity-45 text-xs font-bold transition cursor-pointer"
              >
                {testing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Wifi className="w-4 h-4" />
                )}
                <span>测试在线连通性</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                >
                  关闭
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="px-5 py-2 rounded-xl bg-[#1b4965] hover:bg-[#13354b] text-white text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  保存配置并继续 →
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setTab('connect')}
                className="text-xs font-semibold text-[#1b4965] hover:underline cursor-pointer"
              >
                ← 切换 AI 产品或修改密钥
              </button>

              <div className="flex items-center gap-2">
                {aiTaskProgress ? (
                  <button
                    type="button"
                    onClick={onStopOptimization}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>暂停优化（保留已完成部分）</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartOptimize}
                    disabled={
                      !optScopes.polishSections &&
                      !optScopes.buildKeynotes &&
                      !optScopes.buildPractice
                    }
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2d6a4f] hover:bg-[#1b4332] disabled:opacity-50 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {ready
                        ? `立即调用 ${resolvedConn.shortName} 深度优化工作台`
                        : '立即使用本地离线引擎深度重析与换题'}
                    </span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
