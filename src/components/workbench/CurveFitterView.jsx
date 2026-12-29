import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  TrendingUp,
  Copy,
  Download,
  Plus,
  Trash2,
  AlertTriangle,
  Calculator,
  FileText,
  Bookmark,
  Sparkles,
  Table as TableIcon,
  Code2
} from 'lucide-react';
import RichContent from '../common/RichContent';
import {
  FITTING_MODEL_CATALOG,
  ENGINEERING_FITTING_PRESETS,
  parseExperimentalData,
  runScientificFit,
  compileMathExpression,
  numericalDerivative,
  solveInverseX,
  formatSciNumber,
  extractFittableFormulasFromDoc,
  buildFittingReportMarkdown
} from '../../utils/scientificFitter';

const DRAFT_STORAGE_KEY = 'smart_study_curve_fitter_draft_v1';
const SAVED_RECORDS_KEY = 'smart_study_curve_fitter_saved_v1';

/**
 * 生成适合人类阅读的坐标轴刻度步长 (1, 2, 2.5, 5 × 10^k)
 */
function computeNiceTicks(minVal, maxVal, targetCount = 6) {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) return [0, 1];
  if (Math.abs(maxVal - minVal) < 1e-12) {
    const base = Math.abs(minVal) || 1;
    return [minVal - base * 0.5, minVal, minVal + base * 0.5];
  }
  const rawSpan = maxVal - minVal;
  const roughStep = rawSpan / Math.max(2, targetCount);
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const norm = roughStep / mag;
  const mult = norm < 1.5 ? 1 : norm < 2.3 ? 2 : norm < 3.5 ? 2.5 : norm < 7 ? 5 : 10;
  const step = mult * mag;
  const start = Math.floor(minVal / step) * step;
  const end = Math.ceil(maxVal / step) * step;
  const ticks = [];
  for (let v = start; v <= end + step * 0.25 && ticks.length < 16; v += step) {
    ticks.push(Number(v.toPrecision(10)));
  }
  return ticks.length >= 2 ? ticks : [minVal, maxVal];
}

function loadInitialDraft(defaultDiscipline) {
  try {
    const cached = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && typeof parsed.rawData === 'string') return parsed;
    }
  } catch {
    // 忽略本地缓存读取异常
  }
  const matched =
    ENGINEERING_FITTING_PRESETS.find((p) => p.discipline === defaultDiscipline) ||
    ENGINEERING_FITTING_PRESETS[0];
  return {
    chartTitle: matched.title,
    rawData: matched.rawData,
    modelId: matched.modelId,
    polyDegree: matched.polyDegree || 2,
    customFormula: matched.customFormula || 'y = a * x^b',
    customXVar: matched.xSymbol || '',
    initialGuesses: matched.initialGuesses || {},
    fixedConstants: {},
    xSymbol: matched.xSymbol || 'x',
    ySymbol: matched.ySymbol || 'y',
    xLabel: matched.xLabel || '自变量 x',
    xUnit: matched.xUnit || '',
    yLabel: matched.yLabel || '因变量 y',
    yUnit: matched.yUnit || '',
    scaleMode: matched.scaleMode || 'linear',
    disabledIds: [],
    domainMin: 0,
    domainMax: 10
  };
}

function buildDraftFromIncomingFormula(baseDraft, incomingFormula) {
  if (!incomingFormula) return baseDraft;
  try {
    const compiled = compileMathExpression(incomingFormula.rawLatex);
    const initParams = {};
    for (const p of compiled.paramNames) initParams[p] = 1;
    const sampleRows = [`${compiled.indepVar}, ${compiled.depVar}`];
    for (let i = 1; i <= 7; i++) {
      const xv = Number((i * 0.5).toFixed(2));
      const yv = compiled.evaluate(xv, initParams);
      if (Number.isFinite(yv)) {
        sampleRows.push(`${xv}, ${Number(yv.toPrecision(5))}`);
      }
    }
    return {
      ...baseDraft,
      chartTitle: `${incomingFormula.sectionTitle || '章节公式'} — 科学拟合与曲线分析`,
      modelId: 'custom',
      customFormula: `${compiled.depVar} = ${compiled.rhsNormalized}`,
      customXVar: compiled.indepVar,
      initialGuesses: initParams,
      fixedConstants: compiled.fixedConstants || {},
      xSymbol: compiled.indepVar,
      ySymbol: compiled.depVar,
      xLabel: incomingFormula.xLabel || compiled.indepVar,
      xUnit: incomingFormula.xUnit || '',
      yLabel: incomingFormula.yLabel || compiled.depVar,
      yUnit: incomingFormula.yUnit || '',
      scaleMode: 'linear',
      disabledIds: [],
      rawData: sampleRows.length >= 4 ? sampleRows.join('\n') : baseDraft.rawData
    };
  } catch {
    return {
      ...baseDraft,
      modelId: 'custom',
      customFormula: incomingFormula.rawLatex,
      chartTitle: `${incomingFormula.sectionTitle || '章节公式'} — 自定义拟合`
    };
  }
}

export default function CurveFitterView({
  activeDoc,
  detailsMap,
  incomingFormula,
  showToast
}) {
  const activeDiscipline = activeDoc?.discipline || 'general_engineering';
  const [draft, setDraft] = useState(() =>
    buildDraftFromIncomingFormula(loadInitialDraft(activeDiscipline), incomingFormula)
  );
  const [inputTab, setInputTab] = useState('paste'); // 'paste' | 'table'
  const [analysisTab, setAnalysisTab] = useState('quantities'); // 'quantities' | 'params' | 'calc' | 'compare'
  const [showConfidenceBand, setShowConfidenceBand] = useState(true);
  const [showResidualPlot, setShowResidualPlot] = useState(true);
  const [queryX, setQueryX] = useState('');
  const [queryTargetY, setQueryTargetY] = useState('');
  const [hoverInfo, setHoverInfo] = useState(null);
  const [savedRecords, setSavedRecords] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SAVED_RECORDS_KEY) || '[]');
    } catch {
      return [];
    }
  });

  const mainCanvasRef = useRef(null);
  const residualCanvasRef = useRef(null);
  const plotTransformRef = useRef(null);

  const updateDraft = useCallback((patch) => {
    setDraft((prev) => ({ ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) }));
  }, []);

  // 自动持久化当前实验拟合草稿
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // 忽略存储配额限制
    }
  }, [draft]);

  // 当前课程可导入公式列表
  const docFormulas = useMemo(
    () => extractFittableFormulasFromDoc(activeDoc, detailsMap),
    [activeDoc, detailsMap]
  );

  // 按当前课程所属专业优先排列典型工科实验样板
  const sortedPresets = useMemo(() => {
    return [...ENGINEERING_FITTING_PRESETS].sort((a, b) => {
      const aMatch = a.discipline === activeDiscipline ? 1 : 0;
      const bMatch = b.discipline === activeDiscipline ? 1 : 0;
      return bMatch - aMatch;
    });
  }, [activeDiscipline]);

  // 解析实验点并合并禁用状态
  const parsedData = useMemo(() => {
    const res = parseExperimentalData(draft.rawData);
    const disabledSet = new Set(draft.disabledIds || []);
    const points = res.points.map((pt) => ({
      ...pt,
      enabled: !disabledSet.has(pt.id)
    }));
    return { ...res, points };
  }, [draft.rawData, draft.disabledIds]);

  // 自定义公式语法与参量即时预检
  const customCompilePreview = useMemo(() => {
    if (draft.modelId !== 'custom') return null;
    try {
      const compiled = compileMathExpression(draft.customFormula, {
        xVar: draft.customXVar,
        fixedConstants: draft.fixedConstants
      });
      return { ok: true, compiled, error: '' };
    } catch (err) {
      return { ok: false, compiled: null, error: err.message };
    }
  }, [draft.modelId, draft.customFormula, draft.customXVar, draft.fixedConstants]);

  // 执行核心科学拟合与物理量推演
  const fitState = useMemo(() => {
    try {
      const result = runScientificFit({
        points: parsedData.points,
        modelId: draft.modelId,
        polyDegree: draft.polyDegree,
        customFormula: draft.customFormula,
        customXVar: draft.customXVar,
        initialGuesses: draft.initialGuesses,
        fixedConstants: draft.fixedConstants,
        xSymbol:
          draft.modelId === 'custom' && customCompilePreview?.compiled
            ? customCompilePreview.compiled.indepVar
            : draft.xSymbol || 'x',
        ySymbol:
          draft.modelId === 'custom' && customCompilePreview?.compiled
            ? customCompilePreview.compiled.depVar
            : draft.ySymbol || 'y',
        xLabel: draft.xLabel,
        xUnit: draft.xUnit,
        yLabel: draft.yLabel,
        yUnit: draft.yUnit,
        plotDomain: [Number(draft.domainMin) || 0, Number(draft.domainMax) || 10]
      });
      return { ok: true, result, error: '' };
    } catch (err) {
      return { ok: false, result: null, error: err.message || '拟合计算失败' };
    }
  }, [parsedData.points, draft, customCompilePreview]);

  const fitResult = fitState.result;

  // 正算预测计算
  const forwardEval = useMemo(() => {
    if (!fitResult || queryX === '' || Number.isNaN(Number(queryX))) return null;
    const x0 = Number(queryX);
    const y0 = fitResult.predict(x0);
    const dy = numericalDerivative(fitResult.predict, x0);
    const ci = fitResult.confidenceHalfWidth ? fitResult.confidenceHalfWidth(x0) : null;
    return Number.isFinite(y0) ? { x0, y0, dy, ci } : null;
  }, [fitResult, queryX]);

  // 反查求根计算
  const inverseRoots = useMemo(() => {
    if (!fitResult || queryTargetY === '' || Number.isNaN(Number(queryTargetY))) return null;
    const targetY = Number(queryTargetY);
    const dom = fitResult.calculus?.domain || [0, 10];
    return solveInverseX(fitResult.predict, targetY, dom[0], dom[1]);
  }, [fitResult, queryTargetY]);

  // 载入预设工科实验样板
  const handleLoadPreset = (preset) => {
    updateDraft({
      chartTitle: preset.title,
      rawData: preset.rawData,
      modelId: preset.modelId,
      polyDegree: preset.polyDegree || 2,
      customFormula: preset.customFormula || 'y = a * x^b',
      customXVar: preset.xSymbol || '',
      initialGuesses: preset.initialGuesses || {},
      fixedConstants: {},
      xSymbol: preset.xSymbol || 'x',
      ySymbol: preset.ySymbol || 'y',
      xLabel: preset.xLabel,
      xUnit: preset.xUnit,
      yLabel: preset.yLabel,
      yUnit: preset.yUnit,
      scaleMode: preset.scaleMode || 'linear',
      disabledIds: []
    });
    setHoverInfo(null);
    showToast?.(`已载入「${preset.badge}」典型实验数据与公式模型`, 'success');
  };

  // 从当前课程导入公式
  const handleImportCourseFormula = (fId) => {
    const picked = docFormulas.find((f) => f.id === fId);
    if (!picked) return;
    const initParams = {};
    for (const p of picked.paramNames) initParams[p] = 1;
    // 生成一组默认测试点便于即刻预览（若用户已有数据也可一键切换）
    const sampleRows = [`${picked.indepVar}, ${picked.depVar}`];
    try {
      const comp = compileMathExpression(picked.cleanFormula, { xVar: picked.indepVar });
      for (let i = 1; i <= 7; i++) {
        const xv = Number((i * 0.5).toFixed(2));
        const yv = comp.evaluate(xv, initParams);
        if (Number.isFinite(yv)) sampleRows.push(`${xv}, ${Number(yv.toPrecision(5))}`);
      }
    } catch {
      // 保留原有数据
    }
    updateDraft((prev) => ({
      chartTitle: `${picked.sectionTitle} — 课程公式拟合与曲线推演`,
      modelId: 'custom',
      customFormula: picked.cleanFormula,
      customXVar: picked.indepVar,
      initialGuesses: initParams,
      fixedConstants: {},
      xSymbol: picked.indepVar,
      ySymbol: picked.depVar,
      xLabel: picked.xLabel || picked.indepVar,
      xUnit: picked.xUnit || '',
      yLabel: picked.yLabel || picked.depVar,
      yUnit: picked.yUnit || '',
      scaleMode: 'linear',
      disabledIds: [],
      rawData: sampleRows.length >= 4 ? sampleRows.join('\n') : prev.rawData
    }));
    showToast?.(`已导入章节公式 ${picked.cleanFormula}，可粘贴您的实测数据自动拟合参数！`, 'success');
  };

  // 表格编辑同步回 rawData
  const syncPointsToRawText = (newPoints) => {
    const hasSig = newPoints.some((p) => Number.isFinite(p.sigmaY) && p.sigmaY > 0);
    const header = `${draft.xLabel || 'x'}${draft.xUnit ? `(${draft.xUnit})` : ''}, ${
      draft.yLabel || 'y'
    }${draft.yUnit ? `(${draft.yUnit})` : ''}${hasSig ? ', 误差σ' : ''}`;
    const body = newPoints.map((p) =>
      hasSig && Number.isFinite(p.sigmaY) ? `${p.x}, ${p.y}, ${p.sigmaY}` : `${p.x}, ${p.y}`
    );
    const disabledIds = newPoints.filter((p) => p.enabled === false).map((p) => p.id);
    updateDraft({
      rawData: [header, ...body].join('\n'),
      disabledIds
    });
  };

  const handleTogglePoint = (ptId) => {
    updateDraft((prev) => {
      const set = new Set(prev.disabledIds || []);
      if (set.has(ptId)) set.delete(ptId);
      else set.add(ptId);
      return { disabledIds: Array.from(set) };
    });
  };

  // 保存实验快照到历史库
  const handleSaveSnapshot = () => {
    const entry = {
      id: `fit_${Date.now()}`,
      savedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
      title: draft.chartTitle || `${draft.yLabel}-${draft.xLabel} 拟合`,
      equationPlain: fitResult?.equationPlain || draft.customFormula,
      r2: fitResult?.stats?.r2 ?? null,
      draft
    };
    const next = [entry, ...savedRecords].slice(0, 12);
    setSavedRecords(next);
    try {
      localStorage.setItem(SAVED_RECORDS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    showToast?.('已保存当前拟合实验记录，可随时一键调出对比', 'success');
  };

  const handleCopyText = async (txt, label) => {
    try {
      await navigator.clipboard.writeText(txt);
      showToast?.(`已复制${label}到剪贴板`, 'success');
    } catch {
      showToast?.('浏览器剪贴板受限，请手动选中文本复制', 'info');
    }
  };

  // ======================== 高清科研绘图引擎（主图 + 残差子图） ========================
  useEffect(() => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(340, rect.width || 680);
    const h = Math.max(300, rect.height || 380);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 学术白底
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    if (!fitResult) {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 13px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(fitState.error || '请输入有效实验数据点或公式开始绘图', w / 2, h / 2);
      plotTransformRef.current = null;
      return;
    }

    const allPts = parsedData.points;
    const activePts = allPts.filter((p) => p.enabled !== false);
    const logX = draft.scaleMode === 'loglog' || draft.scaleMode === 'semilogx';
    const logY = draft.scaleMode === 'loglog' || draft.scaleMode === 'semilogy';

    const canLogX =
      !logX ||
      (activePts.length > 0
        ? activePts.every((p) => p.x > 0)
        : (fitResult.calculus?.domain?.[0] || 0) > 0);
    const canLogY =
      !logY ||
      (activePts.length > 0 ? activePts.every((p) => p.y > 0) : true);

    const effLogX = logX && canLogX;
    const effLogY = logY && canLogY;

    const txData = (x) => (effLogX ? (x > 0 ? Math.log10(x) : NaN) : x);
    const tyData = (y) => (effLogY ? (y > 0 ? Math.log10(y) : NaN) : y);
    const invTxData = (u) => (effLogX ? Math.pow(10, u) : u);

    // 确定 X 绘图范围
    let rawXMin =
      activePts.length > 0
        ? Math.min(...activePts.map((p) => p.x))
        : fitResult.calculus?.domain?.[0] ?? 0;
    let rawXMax =
      activePts.length > 0
        ? Math.max(...activePts.map((p) => p.x))
        : fitResult.calculus?.domain?.[1] ?? 10;
    if (Math.abs(rawXMax - rawXMin) < 1e-9) {
      rawXMin -= 1;
      rawXMax += 1;
    }

    let uMin = txData(effLogX ? Math.max(1e-9, rawXMin) : rawXMin);
    let uMax = txData(effLogX ? Math.max(1e-8, rawXMax) : rawXMax);
    const uPad = (uMax - uMin) * 0.06 || 0.5;
    uMin -= uPad;
    uMax += uPad;

    // 采样拟合曲线 260 点
    const curveSamples = [];
    const sampleCount = 260;
    for (let i = 0; i <= sampleCount; i++) {
      const u = uMin + ((uMax - uMin) * i) / sampleCount;
      const xv = invTxData(u);
      const yv = fitResult.predict(xv);
      const v = tyData(yv);
      const hw =
        showConfidenceBand && fitResult.confidenceHalfWidth
          ? fitResult.confidenceHalfWidth(xv)
          : 0;
      if (Number.isFinite(v)) {
        curveSamples.push({
          x: xv,
          y: yv,
          u,
          v,
          vUpper: hw > 0 ? tyData(yv + hw) : NaN,
          vLower: hw > 0 ? tyData(yv - hw) : NaN
        });
      }
    }

    const vCandidates = [
      ...allPts.map((p) => tyData(p.y)).filter(Number.isFinite),
      ...curveSamples.map((c) => c.v).filter(Number.isFinite)
    ];
    let vMin = vCandidates.length ? Math.min(...vCandidates) : 0;
    let vMax = vCandidates.length ? Math.max(...vCandidates) : 1;
    if (Math.abs(vMax - vMin) < 1e-9) {
      vMin -= 1;
      vMax += 1;
    }
    const vPad = (vMax - vMin) * 0.12 || 0.5;
    vMin -= vPad;
    vMax += vPad;

    const pad = { l: 64, r: 24, t: 38, b: 48 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;

    const toPxX = (u) => pad.l + ((u - uMin) / (uMax - uMin)) * pw;
    const toPxY = (v) => pad.t + ph - ((v - vMin) / (vMax - vMin)) * ph;

    plotTransformRef.current = {
      pad,
      pw,
      ph,
      w,
      h,
      uMin,
      uMax,
      vMin,
      vMax,
      effLogX,
      effLogY,
      invTxData,
      txData,
      tyData,
      toPxX,
      toPxY
    };

    // 图表标题
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 13.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const figTitle =
      draft.chartTitle || `${draft.yLabel || 'y'} — ${draft.xLabel || 'x'} 科学拟合曲线`;
    ctx.fillText(figTitle.slice(0, 48), pad.l + pw / 2, 22);

    // 坐标网格与刻度
    const uTicks = computeNiceTicks(uMin, uMax, 6);
    const vTicks = computeNiceTicks(vMin, vMax, 5);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#475569';

    ctx.textAlign = 'center';
    for (const ut of uTicks) {
      if (ut < uMin - 1e-9 || ut > uMax + 1e-9) continue;
      const px = toPxX(ut);
      ctx.beginPath();
      ctx.moveTo(px, pad.t);
      ctx.lineTo(px, pad.t + ph);
      ctx.stroke();
      const label = effLogX ? `10^${formatSciNumber(ut, 2)}` : formatSciNumber(ut, 4);
      ctx.fillText(label, px, pad.t + ph + 17);
    }

    ctx.textAlign = 'right';
    for (const vt of vTicks) {
      if (vt < vMin - 1e-9 || vt > vMax + 1e-9) continue;
      const py = toPxY(vt);
      ctx.beginPath();
      ctx.moveTo(pad.l, py);
      ctx.lineTo(pad.l + pw, py);
      ctx.stroke();
      const label = effLogY ? `10^${formatSciNumber(vt, 2)}` : formatSciNumber(vt, 4);
      ctx.fillText(label, pad.l - 8, py + 3.5);
    }
    ctx.setLineDash([]);

    // 外框轴线
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(pad.l, pad.t, pw, ph);

    // 坐标轴名称与单位
    ctx.fillStyle = '#1e293b';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const xAxisTitle = `${effLogX ? 'lg ' : ''}${draft.xLabel || draft.xSymbol || 'x'}${
      draft.xUnit ? ` / ${draft.xUnit}` : ''
    }`;
    ctx.fillText(xAxisTitle, pad.l + pw / 2, h - 9);

    ctx.save();
    ctx.translate(16, pad.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    const yAxisTitle = `${effLogY ? 'lg ' : ''}${draft.yLabel || draft.ySymbol || 'y'}${
      draft.yUnit ? ` / ${draft.yUnit}` : ''
    }`;
    ctx.fillText(yAxisTitle, 0, 0);
    ctx.restore();

    // 裁剪绘图区
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.l, pad.t, pw, ph);
    ctx.clip();

    // 1. 95% 置信区间带
    if (showConfidenceBand && curveSamples.some((c) => Number.isFinite(c.vUpper) && Number.isFinite(c.vLower))) {
      const bandPts = curveSamples.filter(
        (c) => Number.isFinite(c.vUpper) && Number.isFinite(c.vLower)
      );
      if (bandPts.length >= 2) {
        ctx.fillStyle = 'rgba(27, 73, 101, 0.11)';
        ctx.beginPath();
        bandPts.forEach((c, idx) => {
          const px = toPxX(c.u);
          const py = toPxY(c.vUpper);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        for (let idx = bandPts.length - 1; idx >= 0; idx--) {
          ctx.lineTo(toPxX(bandPts[idx].u), toPxY(bandPts[idx].vLower));
        }
        ctx.closePath();
        ctx.fill();
      }
    }

    // 2. 平滑拟合主曲线
    if (curveSamples.length >= 2) {
      ctx.strokeStyle = '#d9480f';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      let started = false;
      for (const c of curveSamples) {
        const px = toPxX(c.u);
        const py = toPxY(c.v);
        if (!Number.isFinite(px) || !Number.isFinite(py) || Math.abs(py) > h * 4) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
    }

    // 3. 实测散点、误差棒与异常点标记
    const outlierSet = new Set(fitResult.outlierIds || []);
    for (const pt of allPts) {
      const u = txData(pt.x);
      const v = tyData(pt.y);
      if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
      const px = toPxX(u);
      const py = toPxY(v);

      if (pt.enabled === false) {
        // 已屏蔽剔除点：空心灰叉
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px - 4, py - 4);
        ctx.lineTo(px + 4, py + 4);
        ctx.moveTo(px + 4, py - 4);
        ctx.lineTo(px - 4, py + 4);
        ctx.stroke();
        continue;
      }

      // 误差棒 ±sigmaY
      if (Number.isFinite(pt.sigmaY) && pt.sigmaY > 0) {
        const vTop = tyData(pt.y + pt.sigmaY);
        const vBot = tyData(pt.y - pt.sigmaY);
        if (Number.isFinite(vTop) && Number.isFinite(vBot)) {
          const pyTop = toPxY(vTop);
          const pyBot = toPxY(vBot);
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(px, pyTop);
          ctx.lineTo(px, pyBot);
          ctx.moveTo(px - 3.5, pyTop);
          ctx.lineTo(px + 3.5, pyTop);
          ctx.moveTo(px - 3.5, pyBot);
          ctx.lineTo(px + 3.5, pyBot);
          ctx.stroke();
        }
      }

      if (outlierSet.has(pt.id)) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 7.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = '#1b4965';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 4.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 4. 正算预测点高亮靶标
    if (forwardEval) {
      const uq = txData(forwardEval.x0);
      const vq = tyData(forwardEval.y0);
      if (Number.isFinite(uq) && Number.isFinite(vq)) {
        const px = toPxX(uq);
        const py = toPxY(vq);
        ctx.strokeStyle = '#16a34a';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(px, pad.t + ph);
        ctx.lineTo(px, py);
        ctx.lineTo(pad.l, py);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#16a34a';
        ctx.beginPath();
        ctx.arc(px, py, 5.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5. 鼠标悬停十字准星
    if (hoverInfo) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hoverInfo.px, pad.t);
      ctx.lineTo(hoverInfo.px, pad.t + ph);
      ctx.moveTo(pad.l, hoverInfo.py);
      ctx.lineTo(pad.l + pw, hoverInfo.py);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#d9480f';
      ctx.beginPath();
      ctx.arc(hoverInfo.px, hoverInfo.py, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // 6. 内嵌学术图例框（左上角或右上角自动避让曲线）
    const firstY = curveSamples[0]?.v ?? vMin;
    const lastY = curveSamples[curveSamples.length - 1]?.v ?? vMax;
    const legendOnRight = firstY > lastY;
    const legW = Math.min(pw - 16, 268);
    const legH = fitResult.stats ? 56 : 40;
    const legX = legendOnRight ? pad.l + pw - legW - 10 : pad.l + 10;
    const legY = pad.t + 10;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(legX, legY, legW, legH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    // 图例项 1：拟合方程
    ctx.strokeStyle = '#d9480f';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(legX + 10, legY + 15);
    ctx.lineTo(legX + 26, legY + 15);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillText(fitResult.equationPlain.slice(0, 34), legX + 32, legY + 19);

    if (fitResult.stats) {
      ctx.fillStyle = '#1b4965';
      ctx.beginPath();
      ctx.arc(legX + 18, legY + 38, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText(
        `实测 n=${fitResult.stats.n}  R²=${fitResult.stats.r2.toFixed(5)}  RMSE=${formatSciNumber(
          fitResult.stats.rmse,
          3
        )}`,
        legX + 32,
        legY + 42
      );
    }
  }, [
    fitResult,
    fitState.error,
    parsedData.points,
    draft.scaleMode,
    draft.chartTitle,
    draft.xLabel,
    draft.xUnit,
    draft.yLabel,
    draft.yUnit,
    draft.xSymbol,
    draft.ySymbol,
    showConfidenceBand,
    forwardEval,
    hoverInfo
  ]);

  // 残差分布子图绘制
  useEffect(() => {
    if (!showResidualPlot || !fitResult?.residuals?.length) return;
    const canvas = residualCanvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(340, rect.width || 680);
    const h = Math.max(115, rect.height || 130);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    const resList = fitResult.residuals;
    const pad = { l: 64, r: 24, t: 16, b: 26 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;

    const xs = resList.map((r) => r.x);
    let xMin = Math.min(...xs);
    let xMax = Math.max(...xs);
    if (Math.abs(xMax - xMin) < 1e-9) {
      xMin -= 1;
      xMax += 1;
    }
    const xPad = (xMax - xMin) * 0.06;
    xMin -= xPad;
    xMax += xPad;

    const maxAbsE = Math.max(
      ...resList.map((r) => Math.abs(r.residual)),
      (fitResult.stats?.sy || 0) * 2.2,
      1e-9
    );
    const eBound = maxAbsE * 1.18;

    const toX = (x) => pad.l + ((x - xMin) / (xMax - xMin)) * pw;
    const toY = (e) => pad.t + ph / 2 - (e / eBound) * (ph / 2);

    ctx.strokeStyle = '#cbd5e1';
    ctx.strokeRect(pad.l, pad.t, pw, ph);

    // 零残差基准线
    const yZero = toY(0);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(pad.l, yZero);
    ctx.lineTo(pad.l + pw, yZero);
    ctx.stroke();

    // ±2 s_y 警戒虚线
    if (fitResult.stats?.sy > 0) {
      const sy2 = 2 * fitResult.stats.sy;
      if (sy2 < eBound) {
        ctx.strokeStyle = '#f59e0b';
        ctx.setLineDash([4, 4]);
        for (const sign of [1, -1]) {
          const py = toY(sign * sy2);
          ctx.beginPath();
          ctx.moveTo(pad.l, py);
          ctx.lineTo(pad.l + pw, py);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }
    }

    // 残差针状杆 (Stem plot)
    for (const r of resList) {
      const px = toX(r.x);
      const py = toY(r.residual);
      ctx.strokeStyle = r.isOutlier ? '#d97706' : '#1b4965';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px, yZero);
      ctx.lineTo(px, py);
      ctx.stroke();

      ctx.fillStyle = r.isOutlier ? '#f59e0b' : '#1b4965';
      ctx.beginPath();
      ctx.arc(px, py, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#475569';
    ctx.font = '10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`+${formatSciNumber(eBound, 2)}`, pad.l - 6, pad.t + 9);
    ctx.fillText('0', pad.l - 6, yZero + 3);
    ctx.fillText(`-${formatSciNumber(eBound, 2)}`, pad.l - 6, pad.t + ph);
    ctx.textAlign = 'left';
    ctx.fillText('残差 e = y - ŷ（橙色虚线为 ±2s_y 误差带）', pad.l + 8, pad.t + 12);
  }, [showResidualPlot, fitResult]);

  // 鼠标移动读取准星坐标
  const handleCanvasMouseMove = (e) => {
    const tf = plotTransformRef.current;
    if (!tf || !fitResult) return;
    const rect = mainCanvasRef.current.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    if (mx < tf.pad.l || mx > tf.pad.l + tf.pw || my < tf.pad.t || my > tf.pad.t + tf.ph) {
      setHoverInfo(null);
      return;
    }
    const u = tf.uMin + ((mx - tf.pad.l) / tf.pw) * (tf.uMax - tf.uMin);
    const xVal = tf.invTxData(u);
    const yHat = fitResult.predict(xVal);
    const vHat = tf.tyData(yHat);
    if (!Number.isFinite(vHat)) {
      setHoverInfo(null);
      return;
    }
    const slope = numericalDerivative(fitResult.predict, xVal);
    // 查找最近实测点
    let nearest = null;
    let bestDist = 24;
    for (const r of fitResult.residuals || []) {
      const px = tf.toPxX(tf.txData(r.x));
      const py = tf.toPxY(tf.tyData(r.y));
      const d = Math.hypot(px - mx, py - my);
      if (d < bestDist) {
        bestDist = d;
        nearest = r;
      }
    }
    setHoverInfo({
      px: mx,
      py: Math.min(tf.pad.t + tf.ph, Math.max(tf.pad.t, tf.toPxY(vHat))),
      xVal,
      yHat,
      slope,
      nearest
    });
  };

  // 下载高清 PNG 实验图
  const handleDownloadPng = () => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `${(draft.chartTitle || '实验拟合图').replace(/[\\/:*?"<>|]/g, '_')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast?.('已导出 3x 高清白底实验拟合 PNG 图，可直接插入实验报告！', 'success');
  };

  // 下载真矢量 SVG 学术图（可无限放大导入 LaTeX / Visio）
  const handleDownloadSvg = () => {
    const tf = plotTransformRef.current;
    if (!tf || !fitResult) return;
    const { w, h, pad, pw, ph, uMin, uMax, vMin, vMax, effLogX, effLogY, invTxData, txData, tyData, toPxX, toPxY } = tf;
    const esc = (s) =>
      String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const uTicks = computeNiceTicks(uMin, uMax, 6).filter((u) => u >= uMin && u <= uMax);
    const vTicks = computeNiceTicks(vMin, vMax, 5).filter((v) => v >= vMin && v <= vMax);

    const pathPts = [];
    for (let i = 0; i <= 240; i++) {
      const u = uMin + ((uMax - uMin) * i) / 240;
      const xv = invTxData(u);
      const v = tyData(fitResult.predict(xv));
      if (Number.isFinite(v)) {
        pathPts.push(`${toPxX(u).toFixed(2)},${toPxY(v).toFixed(2)}`);
      }
    }

    const circlesSvg = parsedData.points
      .filter((p) => p.enabled !== false)
      .map((p) => {
        const u = txData(p.x);
        const v = tyData(p.y);
        if (!Number.isFinite(u) || !Number.isFinite(v)) return '';
        return `<circle cx="${toPxX(u).toFixed(2)}" cy="${toPxY(v).toFixed(
          2
        )}" r="4.2" fill="#1b4965" stroke="#ffffff" stroke-width="1.4" />`;
      })
      .join('\n');

    const xTitle = `${effLogX ? 'lg ' : ''}${draft.xLabel || 'x'}${draft.xUnit ? ` / ${draft.xUnit}` : ''}`;
    const yTitle = `${effLogY ? 'lg ' : ''}${draft.yLabel || 'y'}${draft.yUnit ? ` / ${draft.yUnit}` : ''}`;
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="system-ui, -apple-system, sans-serif">
  <rect width="${w}" height="${h}" fill="#ffffff"/>
  <text x="${pad.l + pw / 2}" y="22" text-anchor="middle" font-size="13.5" font-weight="bold" fill="#0f172a">${esc(
    draft.chartTitle || '实验数据科学拟合曲线'
  )}</text>
  ${uTicks
    .map(
      (ut) =>
        `<line x1="${toPxX(ut).toFixed(2)}" y1="${pad.t}" x2="${toPxX(ut).toFixed(2)}" y2="${
          pad.t + ph
        }" stroke="#e2e8f0" stroke-dasharray="3,3"/><text x="${toPxX(ut).toFixed(2)}" y="${
          pad.t + ph + 17
        }" text-anchor="middle" font-size="11" fill="#475569">${esc(
          effLogX ? `10^${formatSciNumber(ut, 2)}` : formatSciNumber(ut, 4)
        )}</text>`
    )
    .join('\n  ')}
  ${vTicks
    .map(
      (vt) =>
        `<line x1="${pad.l}" y1="${toPxY(vt).toFixed(2)}" x2="${pad.l + pw}" y2="${toPxY(
          vt
        ).toFixed(2)}" stroke="#e2e8f0" stroke-dasharray="3,3"/><text x="${pad.l - 8}" y="${(
          toPxY(vt) + 3.5
        ).toFixed(2)}" text-anchor="end" font-size="11" fill="#475569">${esc(
          effLogY ? `10^${formatSciNumber(vt, 2)}` : formatSciNumber(vt, 4)
        )}</text>`
    )
    .join('\n  ')}
  <rect x="${pad.l}" y="${pad.t}" width="${pw}" height="${ph}" fill="none" stroke="#334155" stroke-width="1.25"/>
  <text x="${pad.l + pw / 2}" y="${h - 9}" text-anchor="middle" font-size="12" font-weight="600" fill="#1e293b">${esc(
    xTitle
  )}</text>
  <text x="16" y="${pad.t + ph / 2}" text-anchor="middle" font-size="12" font-weight="600" fill="#1e293b" transform="rotate(-90 16 ${
    pad.t + ph / 2
  })">${esc(yTitle)}</text>
  ${
    pathPts.length >= 2
      ? `<polyline fill="none" stroke="#d9480f" stroke-width="2.4" points="${pathPts.join(' ')}" />`
      : ''
  }
  ${circlesSvg}
  <rect x="${pad.l + 10}" y="${pad.t + 10}" width="265" height="46" rx="6" fill="#ffffff" fill-opacity="0.92" stroke="#cbd5e1"/>
  <text x="${pad.l + 20}" y="${pad.t + 28}" font-size="11" font-weight="600" fill="#0f172a">${esc(
    fitResult.equationPlain
  )}</text>
  ${
    fitResult.stats
      ? `<text x="${pad.l + 20}" y="${pad.t + 45}" font-size="11" fill="#334155">R² = ${fitResult.stats.r2.toFixed(
          5
        )}   RMSE = ${formatSciNumber(fitResult.stats.rmse, 3)}</text>`
      : ''
  }
</svg>`;

    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `${(draft.chartTitle || '实验拟合图').replace(/[\\/:*?"<>|]/g, '_')}.svg`;
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
    showToast?.('已导出真矢量 SVG 学术图表（支持 LaTeX / Illustrator 无损缩放）', 'success');
  };

  // 下载完整 Markdown 实验拟合报告
  const handleExportReportMd = () => {
    if (!fitResult) return;
    const md = buildFittingReportMarkdown(fitResult, {
      chartTitle: draft.chartTitle,
      xLabel: draft.xLabel,
      xUnit: draft.xUnit,
      yLabel: draft.yLabel,
      yUnit: draft.yUnit
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `${(draft.chartTitle || '实验拟合报告').replace(/[\\/:*?"<>|]/g, '_')}.md`;
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
    showToast?.('已导出含不确定度评定、特征物理量与残差表的完整实验报告 (.md)', 'success');
  };

  const r2Badge = useMemo(() => {
    const r2 = fitResult?.stats?.r2;
    if (!Number.isFinite(r2)) return null;
    if (r2 >= 0.995) return { text: `R² = ${r2.toFixed(5)} · 拟合极优`, cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    if (r2 >= 0.97) return { text: `R² = ${r2.toFixed(4)} · 相关性优良`, cls: 'bg-sky-50 text-[#1b4965] border-sky-200' };
    return { text: `R² = ${r2.toFixed(4)} · 建议比选非线性模型`, cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  }, [fitResult]);

  return (
    <div className="space-y-5 animate-slide-up">
      {/* 顶部功能横幅与专业实验样板速选栏 */}
      <section className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#eaf2f8] text-[#1b4965] text-xs font-bold">
                <TrendingUp className="w-3.5 h-3.5" />
                本科工科实验数据拟合与科学绘图台
              </span>
              <span className="text-xs text-slate-500">
                100% 本地高精度阻尼最小二乘引擎 · 支持 LaTeX/自定义公式、不确定度 u_A 与专业物理量推演
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              数据输入 · 公式自动拟合绘图 · 工程科学量解算
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {docFormulas.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    handleImportCourseFormula(e.target.value);
                    e.target.value = '';
                  }
                }}
                className="px-3 py-1.5 rounded-xl border border-[#1b4965]/30 bg-[#f4f8fb] text-xs font-semibold text-[#1b4965] hover:border-[#1b4965] focus:outline-none cursor-pointer max-w-[240px]"
                title="直接从当前打开的课程章节中导入公式进行绘图或实验拟合"
              >
                <option value="">
                  从当前课程导入公式 ({docFormulas.length} 组)...
                </option>
                {docFormulas.map((f) => (
                  <option key={f.id} value={f.id}>
                    [{f.sectionTitle.slice(0, 14)}] {f.cleanFormula.slice(0, 26)}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={handleSaveSnapshot}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 hover:border-[#1b4965] bg-white text-xs font-semibold text-slate-700 hover:text-[#1b4965] transition cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>保存实验快照</span>
            </button>

            <button
              type="button"
              onClick={handleExportReportMd}
              disabled={!fitResult}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1b4965] hover:bg-[#14374d] disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>导出实验拟合报告</span>
            </button>
          </div>
        </div>

        {/* 工科专业实验样板一键切换条 */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1 border-t border-slate-100">
          <span className="text-[11.5px] font-semibold text-slate-400 shrink-0 mr-1">
            工科实验样板：
          </span>
          {sortedPresets.map((preset) => {
            const isMatchedDisc = preset.discipline === activeDiscipline;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleLoadPreset(preset)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap border transition cursor-pointer ${
                  draft.chartTitle === preset.title
                    ? 'bg-[#1b4965] text-white border-[#1b4965]'
                    : isMatchedDisc
                    ? 'bg-[#f0f7fc] text-[#1b4965] border-[#bfd8ec] hover:border-[#1b4965]'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
                title={preset.title}
              >
                <span>{preset.badge}</span>
              </button>
            );
          })}
        </div>

        {savedRecords.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto text-xs pt-0.5">
            <span className="text-[11.5px] text-slate-400 shrink-0">已存记录：</span>
            {savedRecords.map((rec) => (
              <div
                key={rec.id}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50/70 border border-emerald-200/80 text-emerald-900 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => {
                    setDraft(rec.draft);
                    showToast?.(`已恢复实验记录「${rec.title}」`, 'info');
                  }}
                  className="font-medium hover:underline cursor-pointer"
                >
                  {rec.title.slice(0, 16)}
                  {rec.r2 !== null ? ` (R²=${rec.r2.toFixed(3)})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = savedRecords.filter((x) => x.id !== rec.id);
                    setSavedRecords(next);
                    localStorage.setItem(SAVED_RECORDS_KEY, JSON.stringify(next));
                  }}
                  className="text-slate-400 hover:text-rose-600 ml-0.5 cursor-pointer"
                  title="删除该快照"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 主工作区：左侧数据与公式配置（5列） + 右侧科学绘图与物理量解算（7列） */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* ==================== 左侧：回归模型、自定义公式与实验数据输入 ==================== */}
        <div className="lg:col-span-5 space-y-4">
          {/* 1. 模型与自定义科学公式配置卡片 */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3.5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#1b4965] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                1. 选择回归模型或输入自定义科学公式
              </label>
              {draft.modelId !== 'custom' && (
                <button
                  type="button"
                  onClick={() => updateDraft({ modelId: 'custom' })}
                  className="text-[11.5px] font-semibold text-[#1b4965] hover:underline cursor-pointer"
                >
                  切换自定义公式 →
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                aria-label="选择拟合数学模型"
                value={draft.modelId}
                onChange={(e) => updateDraft({ modelId: e.target.value })}
                className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-xs sm:text-[13px] font-semibold text-slate-800 focus:outline-none focus:border-[#1b4965] cursor-pointer"
              >
                {FITTING_MODEL_CATALOG.map((m) => (
                  <option key={m.id} value={m.id}>
                    [{m.category}] {m.name} — {m.shortFormula}
                  </option>
                ))}
              </select>

              {draft.modelId === 'polynomial' && (
                <select
                  aria-label="多项式阶数"
                  value={draft.polyDegree}
                  onChange={(e) => updateDraft({ polyDegree: Number(e.target.value) })}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#1b4965] cursor-pointer"
                >
                  {[2, 3, 4, 5].map((d) => (
                    <option key={d} value={d}>
                      {d} 阶多项式
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* 自定义科学公式输入框（支持代数式与教材 LaTeX 公式！） */}
            {draft.modelId === 'custom' && (
              <div className="p-3 rounded-xl bg-[#f4f8fb] border border-[#c9dff0] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#1b4965]">
                    自定义科学公式（支持代数式与 LaTeX，如 Q = C*H^n 或 \tau = c + \sigma\tan\varphi）
                  </span>
                </div>
                <input
                  type="text"
                  value={draft.customFormula}
                  onChange={(e) => updateDraft({ customFormula: e.target.value })}
                  placeholder="例如：y = a * exp(-b * x) + c 或 \tau = c + \sigma \tan\varphi"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs sm:text-[13px] text-slate-900 focus:outline-none focus:border-[#1b4965]"
                />

                {customCompilePreview?.ok && customCompilePreview.compiled && (
                  <div className="space-y-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-slate-600">
                      <span>识别自变量 X：</span>
                      <select
                        value={customCompilePreview.compiled.indepVar}
                        onChange={(e) =>
                          updateDraft({
                            customXVar: e.target.value,
                            xSymbol: e.target.value
                          })
                        }
                        className="px-2 py-0.5 rounded border border-slate-300 bg-white font-mono font-bold text-[#1b4965]"
                      >
                        {customCompilePreview.compiled.allIdentifiers.map((idName) => (
                          <option key={idName} value={idName}>
                            {idName}
                          </option>
                        ))}
                        {customCompilePreview.compiled.allIdentifiers.length === 0 && (
                          <option value="x">x</option>
                        )}
                      </select>
                      <span className="text-slate-400">|</span>
                      <span>
                        待拟合参数：
                        <b className="text-[#1b4965] ml-1 font-mono">
                          {customCompilePreview.compiled.paramNames.length > 0
                            ? customCompilePreview.compiled.paramNames.join(', ')
                            : '无（纯理论函数绘图）'}
                        </b>
                      </span>
                    </div>

                    {/* 参数初值微调与常量锁定控制 */}
                    {customCompilePreview.compiled.allIdentifiers.filter(
                      (nm) => nm !== customCompilePreview.compiled.indepVar
                    ).length > 0 && (
                      <div className="space-y-1.5 pt-1 border-t border-slate-200/80">
                        <div className="text-[11px] text-slate-500">
                          参数初值（可选）或勾选「锁为已知常量」（如重力加速度 g = 9.81）：
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {customCompilePreview.compiled.allIdentifiers
                            .filter((nm) => nm !== customCompilePreview.compiled.indepVar)
                            .map((nm) => {
                              const isLocked = Object.prototype.hasOwnProperty.call(
                                draft.fixedConstants || {},
                                nm
                              );
                              const curVal = isLocked
                                ? draft.fixedConstants[nm]
                                : draft.initialGuesses?.[nm] ?? 1;
                              return (
                                <div
                                  key={nm}
                                  className="flex items-center gap-1.5 bg-white px-2 py-1 rounded-lg border border-slate-200"
                                >
                                  <span className="font-mono font-bold text-[#1b4965] text-xs">
                                    {nm}=
                                  </span>
                                  <input
                                    type="number"
                                    step="any"
                                    value={curVal}
                                    onChange={(e) => {
                                      const v = Number(e.target.value);
                                      if (isLocked) {
                                        updateDraft((prev) => ({
                                          fixedConstants: {
                                            ...(prev.fixedConstants || {}),
                                            [nm]: Number.isFinite(v) ? v : 1
                                          }
                                        }));
                                      } else {
                                        updateDraft((prev) => ({
                                          initialGuesses: {
                                            ...(prev.initialGuesses || {}),
                                            [nm]: Number.isFinite(v) ? v : 1
                                          }
                                        }));
                                      }
                                    }}
                                    className="w-16 px-1.5 py-0.5 text-xs font-mono border border-slate-200 rounded focus:outline-none focus:border-[#1b4965]"
                                  />
                                  <label className="ml-auto inline-flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer select-none">
                                    <input
                                      type="checkbox"
                                      checked={isLocked}
                                      onChange={(e) => {
                                        const checked = e.target.checked;
                                        updateDraft((prev) => {
                                          const nextFixed = { ...(prev.fixedConstants || {}) };
                                          if (checked) {
                                            nextFixed[nm] = Number(prev.initialGuesses?.[nm]) || (nm === 'g' ? 9.80665 : 1);
                                          } else {
                                            delete nextFixed[nm];
                                          }
                                          return { fixedConstants: nextFixed };
                                        });
                                      }}
                                    />
                                    <span>锁定</span>
                                  </label>
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    {parsedData.points.filter((p) => p.enabled !== false).length === 0 && (
                      <div className="flex items-center gap-2 pt-1">
                        <span className="text-[11px] text-slate-600">理论绘图区间 X：</span>
                        <input
                          type="number"
                          step="any"
                          value={draft.domainMin}
                          onChange={(e) => updateDraft({ domainMin: Number(e.target.value) })}
                          className="w-20 px-2 py-0.5 rounded border border-slate-300 bg-white text-xs font-mono"
                        />
                        <span>~</span>
                        <input
                          type="number"
                          step="any"
                          value={draft.domainMax}
                          onChange={(e) => updateDraft({ domainMax: Number(e.target.value) })}
                          className="w-20 px-2 py-0.5 rounded border border-slate-300 bg-white text-xs font-mono"
                        />
                      </div>
                    )}
                  </div>
                )}

                {!customCompilePreview?.ok && (
                  <div className="text-xs text-rose-600 font-medium">
                    公式提示：{customCompilePreview?.error}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. 实验数据输入与物理量单位设置卡片 */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3.5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl">
                <button
                  type="button"
                  onClick={() => setInputTab('paste')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    inputTab === 'paste'
                      ? 'bg-white text-[#1b4965] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  快捷粘贴数据
                </button>
                <button
                  type="button"
                  onClick={() => setInputTab('table')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    inputTab === 'table'
                      ? 'bg-white text-[#1b4965] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <TableIcon className="w-3 h-3" />
                  逐点表格 ({parsedData.points.filter((p) => p.enabled !== false).length}/
                  {parsedData.points.length})
                </button>
              </div>

              <div className="flex items-center gap-2">
                {draft.disabledIds?.length > 0 && (
                  <button
                    type="button"
                    onClick={() => updateDraft({ disabledIds: [] })}
                    className="text-[11.5px] font-semibold text-[#1b4965] hover:underline cursor-pointer"
                  >
                    恢复全部点
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    updateDraft({
                      rawData: '',
                      disabledIds: [],
                      modelId: 'custom'
                    })
                  }
                  className="text-[11.5px] text-slate-500 hover:text-rose-600 cursor-pointer"
                  title="清空散点，进入纯理论函数绘图与积分分析模式"
                >
                  清空转纯函数图
                </button>
              </div>
            </div>

            {/* 3σ 异常值自动检测提醒条 */}
            {fitResult?.outlierIds?.length > 0 && (
              <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>
                    检出 <b>{fitResult.outlierIds.length}</b> 个疑似粗大误差点（第{' '}
                    {fitResult.outlierIds.join('、')} 点，|外学生化残差| &gt; 3.5）
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((prev) => ({
                      disabledIds: Array.from(
                        new Set([...(prev.disabledIds || []), ...fitResult.outlierIds])
                      )
                    }))
                  }
                  className="px-2 py-0.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-bold shrink-0 cursor-pointer"
                >
                  一键屏蔽重算
                </button>
              </div>
            )}

            {inputTab === 'paste' ? (
              <div className="space-y-1.5">
                <textarea
                  rows={8}
                  value={draft.rawData}
                  onChange={(e) => {
                    const txt = e.target.value;
                    const preview = parseExperimentalData(txt);
                    const headerPatch = {};
                    if (preview.detectedHeaders) {
                      if (preview.detectedHeaders.xLabel) headerPatch.xLabel = preview.detectedHeaders.xLabel;
                      if (preview.detectedHeaders.xUnit) headerPatch.xUnit = preview.detectedHeaders.xUnit;
                      if (preview.detectedHeaders.yLabel) headerPatch.yLabel = preview.detectedHeaders.yLabel;
                      if (preview.detectedHeaders.yUnit) headerPatch.yUnit = preview.detectedHeaders.yUnit;
                    }
                    updateDraft({ rawData: txt, disabledIds: [], ...headerPatch });
                  }}
                  placeholder={`支持直接从 Excel / WPS / 实验讲义复制粘贴：\n• 两列竖排：x, y（支持逗号、空格、Tab 分隔）\n• 三列带误差棒：x, y, σ_y\n• 两行横排表：\n  H(m): 0.04  0.06  0.08  0.10\n  Q(L/s): 5.92  10.86  16.74  23.41`}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white font-mono text-xs leading-relaxed text-slate-800 focus:outline-none focus:border-[#1b4965]"
                />
                <p className="text-[11px] text-slate-500">
                  已识别 <b>{parsedData.points.length}</b> 组数据点（
                  {parsedData.layout === 'horizontal' ? '横排实验表自动转置' : '标准列格式'}
                  ；若含第 3 列自动作为测量标准差 σ_y 加权拟合并绘制误差棒）。
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="max-h-[250px] overflow-y-auto rounded-xl border border-slate-200">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 sticky top-0">
                      <tr className="text-slate-600 border-b border-slate-200">
                        <th className="py-1.5 px-2 text-left">参与</th>
                        <th className="py-1.5 px-2 text-left">{draft.xSymbol || 'x'}</th>
                        <th className="py-1.5 px-2 text-left">{draft.ySymbol || 'y'}</th>
                        <th className="py-1.5 px-2 text-left">误差 σ_y</th>
                        <th className="py-1.5 px-2 text-right">操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedData.points.map((pt, idx) => (
                        <tr
                          key={pt.id}
                          className={`border-b border-slate-100 last:border-0 ${
                            pt.enabled === false ? 'opacity-45 bg-slate-50' : ''
                          }`}
                        >
                          <td className="py-1 px-2">
                            <input
                              type="checkbox"
                              checked={pt.enabled !== false}
                              onChange={() => handleTogglePoint(pt.id)}
                            />
                          </td>
                          <td className="py-1 px-1.5">
                            <input
                              type="number"
                              step="any"
                              value={pt.x}
                              onChange={(e) => {
                                const copy = parsedData.points.map((p, i) =>
                                  i === idx ? { ...p, x: Number(e.target.value) } : p
                                );
                                syncPointsToRawText(copy);
                              }}
                              className="w-20 px-1.5 py-0.5 border border-slate-200 rounded font-mono"
                            />
                          </td>
                          <td className="py-1 px-1.5">
                            <input
                              type="number"
                              step="any"
                              value={pt.y}
                              onChange={(e) => {
                                const copy = parsedData.points.map((p, i) =>
                                  i === idx ? { ...p, y: Number(e.target.value) } : p
                                );
                                syncPointsToRawText(copy);
                              }}
                              className="w-20 px-1.5 py-0.5 border border-slate-200 rounded font-mono"
                            />
                          </td>
                          <td className="py-1 px-1.5">
                            <input
                              type="number"
                              step="any"
                              placeholder="可选"
                              value={pt.sigmaY ?? ''}
                              onChange={(e) => {
                                const val = e.target.value === '' ? null : Number(e.target.value);
                                const copy = parsedData.points.map((p, i) =>
                                  i === idx ? { ...p, sigmaY: val } : p
                                );
                                syncPointsToRawText(copy);
                              }}
                              className="w-16 px-1.5 py-0.5 border border-slate-200 rounded font-mono"
                            />
                          </td>
                          <td className="py-1 px-2 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                const copy = parsedData.points.filter((_, i) => i !== idx);
                                syncPointsToRawText(copy);
                              }}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="删除该数据点"
                            >
                              <Trash2 className="w-3.5 h-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const last = parsedData.points[parsedData.points.length - 1];
                    const nextX = last ? Number((last.x + 1).toFixed(4)) : 1;
                    const nextY = fitResult ? Number(fitResult.predict(nextX).toPrecision(4)) : 1;
                    syncPointsToRawText([
                      ...parsedData.points,
                      { id: parsedData.points.length + 1, x: nextX, y: nextY, sigmaY: null, enabled: true }
                    ]);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-dashed border-slate-300 hover:border-[#1b4965] text-xs font-semibold text-slate-600 hover:text-[#1b4965] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  新增一行实验点
                </button>
              </div>
            )}

            {/* 图表名称与坐标轴物理量/单位配置 */}
            <div className="pt-2.5 border-t border-slate-100 space-y-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">
                  实验图标题
                </label>
                <input
                  type="text"
                  value={draft.chartTitle}
                  onChange={(e) => updateDraft({ chartTitle: e.target.value })}
                  placeholder="例如：矩形薄壁堰流量率定曲线"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-[#1b4965]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-500">
                    横轴 X 物理量与单位
                  </label>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={draft.xLabel}
                      onChange={(e) => updateDraft({ xLabel: e.target.value })}
                      placeholder="水头 H"
                      className="w-full px-2 py-1 rounded-lg border border-slate-200 text-xs"
                    />
                    <input
                      type="text"
                      value={draft.xUnit}
                      onChange={(e) => updateDraft({ xUnit: e.target.value })}
                      placeholder="单位"
                      className="w-16 px-2 py-1 rounded-lg border border-slate-200 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-500">
                    纵轴 Y 物理量与单位
                  </label>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={draft.yLabel}
                      onChange={(e) => updateDraft({ yLabel: e.target.value })}
                      placeholder="流量 Q"
                      className="w-full px-2 py-1 rounded-lg border border-slate-200 text-xs"
                    />
                    <input
                      type="text"
                      value={draft.yUnit}
                      onChange={(e) => updateDraft({ yUnit: e.target.value })}
                      placeholder="单位"
                      className="w-16 px-2 py-1 rounded-lg border border-slate-200 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ==================== 右侧：拟合方程展示、交互式科学图表与四维科学量解算 ==================== */}
        <div className="lg:col-span-7 space-y-4">
          {/* 1. 拟合结果方程核心展示卡 */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-md bg-[#1b4965] text-white">
                  {fitResult ? fitResult.modelName : '等待拟合'}
                </span>
                {draft.modelId === 'auto' && fitResult && (
                  <span className="text-[11.5px] font-semibold text-[#2d6a4f] bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    Auto 最优推荐
                  </span>
                )}
                {r2Badge && (
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-md border ${r2Badge.cls}`}>
                    {r2Badge.text}
                  </span>
                )}
              </div>

              {fitResult && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopyText(`$$${fitResult.equationLatex}$$`, ' LaTeX 拟合方程')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:border-[#1b4965] text-[11.5px] font-semibold text-slate-700 hover:text-[#1b4965] cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    复制 LaTeX
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyText(fitResult.equationPlain, '纯文本拟合方程')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:border-[#1b4965] text-[11.5px] font-semibold text-slate-700 hover:text-[#1b4965] cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    复制纯文本
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        `import numpy as np\n# ${fitResult.modelName}\ndef f(x):\n    return ${fitResult.pythonExpr}`,
                        ' Python 验算函数'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:border-[#1b4965] text-[11.5px] font-semibold text-slate-700 hover:text-[#1b4965] cursor-pointer"
                  >
                    <Code2 className="w-3 h-3" />
                    Python 代码
                  </button>
                </div>
              )}
            </div>

            {fitResult ? (
              <div className="bg-[#f4f8fb] border-l-4 border-[#1b4965] rounded-r-xl px-4 py-3 overflow-x-auto">
                <RichContent
                  text={`$$${fitResult.equationLatex}$$`}
                  className="text-slate-900 text-base sm:text-lg [&>div]:my-0.5"
                />
                <div className="text-xs font-mono text-slate-500 mt-1 text-center">
                  {fitResult.equationPlain}
                </div>
              </div>
            ) : (
              <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {fitState.error || '请输入实验数据点或合法公式'}
              </div>
            )}

            {/* 核心统计指标速览条 */}
            {fitResult?.stats && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                {[
                  { label: '决定系数 R²', val: fitResult.stats.r2.toFixed(6) },
                  { label: '校正 R²_adj', val: fitResult.stats.r2Adj.toFixed(6) },
                  { label: '相关系数 r', val: fitResult.stats.pearsonR.toFixed(5) },
                  { label: '均方根误差 RMSE', val: formatSciNumber(fitResult.stats.rmse, 4) },
                  { label: '平均相对误差 MRE', val: `${fitResult.stats.mrePct.toFixed(2)}%` }
                ].map((item) => (
                  <div
                    key={item.label}
                    className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200/80"
                  >
                    <div className="text-[11px] text-slate-500">{item.label}</div>
                    <div className="text-xs sm:text-[13px] font-bold font-mono text-slate-900 mt-0.5">
                      {item.val}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 2. 交互式科研绘图画布 + 坐标系切换 + PNG/SVG 导出 */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* 四种工科标准坐标系 */}
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-0.5 rounded-xl">
                {[
                  { id: 'linear', label: '直角坐标' },
                  { id: 'loglog', label: '双对数 lg-lg' },
                  { id: 'semilogx', label: '半对数 lgX' },
                  { id: 'semilogy', label: '半对数 lgY' }
                ].map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => updateDraft({ scaleMode: sc.id })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      draft.scaleMode === sc.id
                        ? 'bg-white text-[#1b4965] shadow-2xs font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sc.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="inline-flex items-center gap-1 text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showConfidenceBand}
                    onChange={(e) => setShowConfidenceBand(e.target.checked)}
                  />
                  <span>95%置信带</span>
                </label>
                <label className="inline-flex items-center gap-1 text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showResidualPlot}
                    onChange={(e) => setShowResidualPlot(e.target.checked)}
                  />
                  <span>残差子图</span>
                </label>

                <button
                  type="button"
                  onClick={handleDownloadPng}
                  disabled={!fitResult}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:border-[#1b4965] font-semibold text-slate-700 hover:text-[#1b4965] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  PNG
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  disabled={!fitResult}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:border-[#1b4965] font-semibold text-slate-700 hover:text-[#1b4965] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  矢量 SVG
                </button>
              </div>
            </div>

            <div className="relative rounded-xl border border-slate-200 overflow-hidden bg-white">
              <canvas
                ref={mainCanvasRef}
                onMouseMove={handleCanvasMouseMove}
                onMouseLeave={() => setHoverInfo(null)}
                className="w-full h-[350px] sm:h-[390px] block cursor-crosshair"
              />
              {hoverInfo && (
                <div className="px-3 py-1.5 bg-slate-900/90 text-white text-[11.5px] font-mono flex flex-wrap items-center justify-between gap-2">
                  <span>
                    曲线点: {draft.xSymbol || 'x'} = {formatSciNumber(hoverInfo.xVal, 5)},{' '}
                    ŷ = {formatSciNumber(hoverInfo.yHat, 5)}, 斜率 dy/dx ={' '}
                    {formatSciNumber(hoverInfo.slope, 4)}
                  </span>
                  {hoverInfo.nearest && (
                    <span className="text-amber-300">
                      邻近实测点 #{hoverInfo.nearest.id}: ({formatSciNumber(hoverInfo.nearest.x, 4)},{' '}
                      {formatSciNumber(hoverInfo.nearest.y, 4)}) 残差 e=
                      {formatSciNumber(hoverInfo.nearest.residual, 3)}
                    </span>
                  )}
                </div>
              )}
            </div>

            {showResidualPlot && fitResult?.residuals?.length > 0 && (
              <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                <canvas ref={residualCanvasRef} className="w-full h-[120px] block" />
              </div>
            )}
          </div>

          {/* 3. 四维科学量、不确定度评定、预测反查与多模型比选面板 */}
          {fitResult && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 pb-2.5">
                {[
                  { id: 'quantities', label: '推演物理量与微积分量' },
                  { id: 'params', label: `参数不确定度评定 (${fitResult.parameters.length})` },
                  { id: 'calc', label: '正算预测与反查求根' },
                  { id: 'compare', label: '多模型比选与残差表' }
                ].map((tb) => (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => setAnalysisTab(tb.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                      analysisTab === tb.id
                        ? 'bg-[#1b4965] text-white'
                        : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tb.label}
                  </button>
                ))}
              </div>

              {/* Tab 1: 专业工程特征物理量 + 微积分解析量 */}
              {analysisTab === 'quantities' && (
                <div className="space-y-3.5">
                  {fitResult.engineeringQuantities.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-[#1b4965]">
                        本专业特征科学量自动解算
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {fitResult.engineeringQuantities.map((eq, idx) => (
                          <div
                            key={idx}
                            className="p-3 rounded-xl bg-[#f4f8fb] border border-[#d6e6f5] space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-800">{eq.name}</span>
                              <RichContent
                                text={`$${eq.symbolLatex}$`}
                                className="text-xs text-[#1b4965] [&>p]:inline"
                              />
                            </div>
                            <div className="text-base font-bold font-mono text-[#1b4965]">
                              {eq.value}{' '}
                              {eq.unit && (
                                <span className="text-xs font-normal text-slate-500">
                                  [{eq.unit}]
                                </span>
                              )}
                            </div>
                            <div className="text-[11.5px] text-slate-600">{eq.note}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {fitResult.calculus && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-[#2d6a4f]">
                        区间微积分与解析特征量（定义域 [{formatSciNumber(fitResult.calculus.domain[0])},{' '}
                        {formatSciNumber(fitResult.calculus.domain[1])}]）
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                        <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/80">
                          <div className="text-slate-600">曲线定积分 ∫ŷ dx（面积/累积功/总量）</div>
                          <div className="text-sm font-bold font-mono text-emerald-950 mt-1">
                            {formatSciNumber(fitResult.calculus.definiteIntegral, 6)}
                            {draft.xUnit && draft.yUnit ? ` ${draft.yUnit}·${draft.xUnit}` : ''}
                          </div>
                          {Number.isFinite(fitResult.calculus.dataTrapezoidIntegral) && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              实测梯形积分：{formatSciNumber(fitResult.calculus.dataTrapezoidIntegral, 5)}
                            </div>
                          )}
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                          <div className="text-slate-600">区间积分均值 &amp; 纵轴截距 ŷ(0)</div>
                          <div className="text-sm font-bold font-mono text-slate-900 mt-1">
                            均值: {formatSciNumber(fitResult.calculus.meanValue, 5)}{' '}
                            {draft.yUnit || ''}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            ŷ(0) ={' '}
                            {Number.isFinite(fitResult.calculus.yIntercept)
                              ? formatSciNumber(fitResult.calculus.yIntercept, 5)
                              : '不在定义域'}
                          </div>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                          <div className="text-slate-600">区间极值与零点 (ŷ = 0)</div>
                          <div className="text-xs font-bold font-mono text-slate-900 mt-1">
                            Max: ({formatSciNumber(fitResult.calculus.maxPoint.x, 4)},{' '}
                            {formatSciNumber(fitResult.calculus.maxPoint.y, 4)})
                          </div>
                          <div className="text-[11px] font-mono text-slate-600 mt-0.5">
                            Min: ({formatSciNumber(fitResult.calculus.minPoint.x, 4)},{' '}
                            {formatSciNumber(fitResult.calculus.minPoint.y, 4)})
                            {fitResult.calculus.roots.length > 0
                              ? ` | 零点 x=${fitResult.calculus.roots
                                  .map((r) => formatSciNumber(r, 4))
                                  .join(', ')}`
                              : ''}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: 参数最佳估值与 A 类标准不确定度评定 */}
              {analysisTab === 'params' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-slate-700 border-b border-slate-200">
                        <th className="py-2 px-3 text-left">参数</th>
                        <th className="py-2 px-3 text-left">含义</th>
                        <th className="py-2 px-3 text-left">最佳估计值</th>
                        <th className="py-2 px-3 text-left">标准不确定度 u_A (SE)</th>
                        <th className="py-2 px-3 text-left">95% 置信区间 (±t·u_A)</th>
                        <th className="py-2 px-3 text-left">相对不确定度</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fitResult.parameters.map((pm) => (
                        <tr key={pm.name} className="border-b border-slate-100 last:border-0">
                          <td className="py-2 px-3 font-bold text-[#1b4965]">
                            <RichContent text={`$${pm.latex}$`} className="[&>p]:inline" />
                          </td>
                          <td className="py-2 px-3 text-slate-600">{pm.label}</td>
                          <td className="py-2 px-3 font-mono font-bold text-slate-900">
                            {formatSciNumber(pm.value, 6)}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-700">
                            {pm.stdError !== null ? `±${formatSciNumber(pm.stdError, 4)}` : '—'}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-700">
                            {pm.ci95 !== null ? `±${formatSciNumber(pm.ci95, 4)}` : '—'}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600">
                            {pm.relUncertaintyPct !== null
                              ? `${pm.relUncertaintyPct.toFixed(3)}%`
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {fitResult.stats && (
                    <p className="text-[11px] text-slate-500 mt-2">
                      注：自由度 DOF = n - p = {fitResult.stats.dof}，回归残差标准差 s_y ={' '}
                      {formatSciNumber(fitResult.stats.sy, 5)}（完全符合《大学物理实验》与工科测量误差不确定度评定规范）。
                    </p>
                  )}
                </div>
              )}

              {/* Tab 3: 正算内插外推预测 & 目标值数值反查求根 */}
              {analysisTab === 'calc' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="text-xs font-bold text-[#1b4965] flex items-center gap-1.5">
                      <Calculator className="w-3.5 h-3.5" />
                      正算预测与瞬时变化率（已知 X 求 Ŷ 与 dY/dX）
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-slate-600">
                        {draft.xSymbol || 'x'}₀ =
                      </span>
                      <input
                        type="number"
                        step="any"
                        value={queryX}
                        onChange={(e) => setQueryX(e.target.value)}
                        placeholder="输入自变量值（图中同步标出绿点）"
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                      />
                    </div>
                    {forwardEval && (
                      <div className="p-2.5 rounded-lg bg-white border border-emerald-200 text-xs space-y-1 font-mono">
                        <div>
                          预测响应值 ŷ ={' '}
                          <b className="text-emerald-800 text-sm">
                            {formatSciNumber(forwardEval.y0, 6)}
                          </b>{' '}
                          {draft.yUnit}
                          {forwardEval.ci ? ` (±${formatSciNumber(forwardEval.ci, 4)})` : ''}
                        </div>
                        <div className="text-slate-600">
                          一阶导数（瞬时斜率）dy/dx = {formatSciNumber(forwardEval.dy, 5)}{' '}
                          {draft.yUnit && draft.xUnit ? `${draft.yUnit}/${draft.xUnit}` : ''}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="text-xs font-bold text-[#2d6a4f] flex items-center gap-1.5">
                      <Calculator className="w-3.5 h-3.5" />
                      目标响应反查求根（已知目标 Y 反推自变量 X）
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-slate-600">
                        目标 {draft.ySymbol || 'y'} =
                      </span>
                      <input
                        type="number"
                        step="any"
                        value={queryTargetY}
                        onChange={(e) => setQueryTargetY(e.target.value)}
                        placeholder="如已知未知样吸光度反查浓度"
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono"
                      />
                    </div>
                    {inverseRoots && (
                      <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs font-mono">
                        {inverseRoots.length > 0 ? (
                          <div>
                            反解得 {draft.xSymbol || 'x'} ={' '}
                            <b className="text-[#1b4965] text-sm">
                              {inverseRoots.map((r) => formatSciNumber(r, 6)).join(' ， ')}
                            </b>{' '}
                            {draft.xUnit}
                          </div>
                        ) : (
                          <span className="text-amber-700">
                            当前实验区间及邻近外推域内未找到实数解
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 4: 多模型智能比选排行榜 + 逐点残差表 */}
              {analysisTab === 'compare' && (
                <div className="space-y-4">
                  {fitResult.modelComparison.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-bold text-[#1b4965]">
                        全模型自动拟合优度排行榜（点击任意行可一键切换至该模型）
                      </div>
                      <div className="max-h-[180px] overflow-y-auto rounded-xl border border-slate-200">
                        <table className="w-full text-xs">
                          <thead className="bg-slate-50 sticky top-0">
                            <tr className="border-b border-slate-200 text-slate-600">
                              <th className="py-1.5 px-2.5 text-left">候选模型</th>
                              <th className="py-1.5 px-2.5 text-left">校正 R²_adj</th>
                              <th className="py-1.5 px-2.5 text-left">R²</th>
                              <th className="py-1.5 px-2.5 text-left">RMSE</th>
                              <th className="py-1.5 px-2.5 text-left">拟合方程预览</th>
                            </tr>
                          </thead>
                          <tbody>
                            {fitResult.modelComparison.map((mc) => (
                              <tr
                                key={mc.modelId}
                                onClick={() => updateDraft({ modelId: mc.modelId })}
                                className={`border-b border-slate-100 last:border-0 cursor-pointer hover:bg-[#f0f7fc] ${
                                  fitResult.modelId === mc.modelId ? 'bg-[#eaf2f8] font-semibold' : ''
                                }`}
                              >
                                <td className="py-1.5 px-2.5 text-[#1b4965]">{mc.modelName}</td>
                                <td className="py-1.5 px-2.5 font-mono">{mc.r2Adj.toFixed(5)}</td>
                                <td className="py-1.5 px-2.5 font-mono">{mc.r2.toFixed(5)}</td>
                                <td className="py-1.5 px-2.5 font-mono">
                                  {formatSciNumber(mc.rmse, 4)}
                                </td>
                                <td className="py-1.5 px-2.5 font-mono text-slate-600 truncate max-w-[220px]">
                                  {mc.equationPlain}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {fitResult.residuals.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-bold text-slate-700">
                        实验报告逐点拟合值与相对误差明细表
                      </div>
                      <div className="max-h-[210px] overflow-y-auto rounded-xl border border-slate-200">
                        <table className="w-full text-xs font-mono">
                          <thead className="bg-slate-50 sticky top-0 font-sans">
                            <tr className="border-b border-slate-200 text-slate-600">
                              <th className="py-1.5 px-2.5 text-left">#</th>
                              <th className="py-1.5 px-2.5 text-left">实测 X</th>
                              <th className="py-1.5 px-2.5 text-left">实测 Y</th>
                              <th className="py-1.5 px-2.5 text-left">拟合值 Ŷ</th>
                              <th className="py-1.5 px-2.5 text-left">残差 e_i</th>
                              <th className="py-1.5 px-2.5 text-left">相对误差</th>
                            </tr>
                          </thead>
                          <tbody>
                            {fitResult.residuals.map((r) => (
                              <tr
                                key={r.id}
                                className={`border-b border-slate-100 last:border-0 ${
                                  r.isOutlier ? 'bg-amber-50/70 text-amber-950' : ''
                                }`}
                              >
                                <td className="py-1 px-2.5">{r.id}</td>
                                <td className="py-1 px-2.5">{formatSciNumber(r.x, 5)}</td>
                                <td className="py-1 px-2.5">{formatSciNumber(r.y, 5)}</td>
                                <td className="py-1 px-2.5 text-[#1b4965] font-semibold">
                                  {formatSciNumber(r.yHat, 5)}
                                </td>
                                <td className="py-1 px-2.5">{formatSciNumber(r.residual, 4)}</td>
                                <td className="py-1 px-2.5">
                                  {r.relErrorPct !== null ? `${r.relErrorPct.toFixed(2)}%` : '—'}
                                  {r.isOutlier ? ' ⚠️' : ''}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
