import React, { useState, useEffect, useRef } from 'react';
import { Activity, RotateCcw } from 'lucide-react';

function setupHiDpiCanvas(canvas) {
  if (!canvas) return null;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(300, rect.width || 560);
  const h = Math.max(220, rect.height || 280);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

function gammaFunc(z) {
  const g = 7;
  const p = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7
  ];
  if (z < 0.5) {
    return Math.PI / (Math.sin(Math.PI * z) * gammaFunc(1 - z));
  }
  let x = p[0];
  const zm = z - 1;
  for (let i = 1; i < g + 2; i++) {
    x += p[i] / (zm + i);
  }
  const t = zm + g + 0.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, zm + 0.5) * Math.exp(-t) * x;
}

function mapDisciplineToLab(disc) {
  if (disc === 'electrical_control' || disc === 'computer_ai') return 'control';
  if (disc === 'mechanics_civil' || disc === 'mechanical') return 'mechanics';
  return 'hydrology';
}

export default function HydroSimulatorsView({ activeDiscipline = 'hydrology' }) {
  const [manualLab, setManualLab] = useState(null);
  const labGroup = manualLab || mapDisciplineToLab(activeDiscipline);
  const setLabGroup = setManualLab;

  // === 实验组 A：水利与水文学三大仿真参数 ===
  const [wm, setWm] = useState(120);
  const [bExp, setBExp] = useState(0.3);
  const [w0, setW0] = useState(60);
  const [pe, setPe] = useState(50);
  const xajCanvasRef = useRef(null);

  const [mkK, setMkK] = useState(6);
  const [mkX, setMkX] = useState(0.2);
  const [mkDt, setMkDt] = useState(6);
  const mkCanvasRef = useRef(null);

  const [nashN, setNashN] = useState(3.0);
  const [nashK, setNashK] = useState(3.5);
  const nashCanvasRef = useRef(null);

  // === 实验组 B：电气与自动控制 / 机械振动（典型二阶系统单位阶跃响应） ===
  const [zeta, setZeta] = useState(0.25);
  const [wn, setWn] = useState(4.0);
  const ctrlCanvasRef = useRef(null);

  // === 实验组 C：工程力学 / 机械设计 / 土木结构（简支梁剪力图与弯矩图实验） ===
  const [beamL, setBeamL] = useState(8);
  const [pointF, setPointF] = useState(40);
  const [posA, setPosA] = useState(3);
  const [distQ, setDistQ] = useState(10);
  const beamCanvasRef = useRef(null);

  // ---------------- 水文组计算与绘图 ----------------
  const safeW0 = Math.min(w0, wm - 1);
  const wmm = wm * (1 + bExp);
  const a0 = wmm * (1 - Math.pow(Math.max(0, 1 - safeW0 / wm), 1 / (1 + bExp)));
  const isFull = a0 + pe >= wmm;
  const runoffR = isFull
    ? pe - (wm - safeW0)
    : pe + safeW0 - wm + wm * Math.pow(1 - (a0 + pe) / wmm, 1 + bExp);
  const endAlpha = isFull ? 1 : 1 - Math.pow(1 - (a0 + pe) / wmm, bExp);
  const wEnd = Math.min(wm, safeW0 + pe - runoffR);

  useEffect(() => {
    if (labGroup !== 'hydrology') return;
    const setup = setupHiDpiCanvas(xajCanvasRef.current);
    if (!setup) return;
    const { ctx, w, h } = setup;
    ctx.clearRect(0, 0, w, h);

    const pad = { l: 54, r: 22, t: 22, b: 38 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const yMax = Math.max(wmm * 1.12, a0 + pe + 15);
    const tx = (f) => pad.l + f * pw;
    const ty = (val) => pad.t + ph - (val / yMax) * ph;
    const fOfW = (wp) => (wp >= wmm ? 1 : 1 - Math.pow(1 - wp / wmm, bExp));

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const gy = pad.t + (ph * i) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.l, gy);
      ctx.lineTo(w - pad.r, gy);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(59, 130, 246, 0.24)';
    ctx.beginPath();
    ctx.moveTo(tx(0), ty(0));
    for (let yv = 0; yv <= a0; yv += 2) ctx.lineTo(tx(fOfW(yv)), ty(yv));
    ctx.lineTo(tx(1), ty(a0));
    ctx.lineTo(tx(1), ty(0));
    ctx.closePath();
    ctx.fill();

    const topSoil = Math.min(wmm, a0 + pe);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
    ctx.beginPath();
    ctx.moveTo(tx(fOfW(a0)), ty(a0));
    for (let yv = a0; yv <= topSoil; yv += 2) ctx.lineTo(tx(fOfW(yv)), ty(yv));
    ctx.lineTo(tx(1), ty(topSoil));
    ctx.lineTo(tx(1), ty(a0));
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(245, 158, 11, 0.36)';
    ctx.beginPath();
    ctx.moveTo(tx(0), ty(a0));
    for (let yv = a0; yv <= topSoil; yv += 2) ctx.lineTo(tx(fOfW(yv)), ty(yv));
    if (a0 + pe > wmm) {
      ctx.lineTo(tx(1), ty(wmm));
      ctx.lineTo(tx(1), ty(a0 + pe));
    }
    ctx.lineTo(tx(0), ty(a0 + pe));
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#1b4965';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const wp = (wmm * i) / 100;
      const fx = tx(fOfW(wp));
      const fy = ty(wp);
      if (i === 0) ctx.moveTo(fx, fy);
      else ctx.lineTo(fx, fy);
    }
    ctx.stroke();

    const drawHLine = (val, color, label, alignRight = false) => {
      if (val > yMax) return;
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(pad.l, ty(val));
      ctx.lineTo(w - pad.r, ty(val));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = 'bold 11.5px sans-serif';
      const tw = ctx.measureText(label).width;
      const lx = alignRight ? w - pad.r - tw - 10 : pad.l + 8;
      const ly = ty(val) - 5;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
      ctx.fillRect(lx - 4, ly - 11, tw + 8, 15);
      ctx.fillStyle = color;
      ctx.fillText(label, lx, ly);
      ctx.restore();
    };
    drawHLine(wmm, '#dc2626', `单点最大容量 W'mm = ${wmm.toFixed(1)} mm`, false);
    drawHLine(a0, '#2563eb', `初态纵坐标 A = ${a0.toFixed(1)} mm`, true);
    drawHLine(a0 + pe, '#b45309', `A + PE = ${(a0 + pe).toFixed(1)} mm`, false);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, h - pad.b);
    ctx.lineTo(w - pad.r, h - pad.b);
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.font = '12px sans-serif';
    ctx.fillText('蓄水容量面积比 f / F (0 → 1.0)', pad.l + pw * 0.34, h - 10);
  }, [labGroup, wm, bExp, safeW0, pe, wmm, a0]);

  const inflowSeries = [80, 120, 280, 540, 680, 560, 390, 250, 160, 110, 90, 80];
  const denom = mkK - mkK * mkX + 0.5 * mkDt;
  const c0 = (0.5 * mkDt - mkK * mkX) / denom;
  const c1 = (0.5 * mkDt + mkK * mkX) / denom;
  const c2 = (mkK - mkK * mkX - 0.5 * mkDt) / denom;
  const minDt = 2 * mkK * mkX;
  const maxDt = 2 * mkK * (1 - mkX);
  const mkStable = mkDt >= minDt - 1e-6 && mkDt <= maxDt + 1e-6;

  const outflowSeries = [inflowSeries[0]];
  for (let i = 1; i < inflowSeries.length; i++) {
    outflowSeries.push(c0 * inflowSeries[i] + c1 * inflowSeries[i - 1] + c2 * outflowSeries[i - 1]);
  }
  const maxIn = Math.max(...inflowSeries);
  const maxOut = Math.max(...outflowSeries);
  const lagSteps = outflowSeries.indexOf(maxOut) - inflowSeries.indexOf(maxIn);

  useEffect(() => {
    if (labGroup !== 'hydrology') return;
    const setup = setupHiDpiCanvas(mkCanvasRef.current);
    if (!setup) return;
    const { ctx, w, h } = setup;
    ctx.clearRect(0, 0, w, h);

    const pad = { l: 48, r: 20, t: 22, b: 36 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const yMax = 760;
    const yMin = Math.min(0, ...outflowSeries) - 20;
    const tx = (idx) => pad.l + (idx / (inflowSeries.length - 1)) * pw;
    const ty = (q) => pad.t + ph - ((q - yMin) / (yMax - yMin)) * ph;

    ctx.strokeStyle = '#e2e8f0';
    for (let g = 0; g <= 4; g++) {
      const gy = pad.t + (ph * g) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.l, gy);
      ctx.lineTo(w - pad.r, gy);
      ctx.stroke();
    }

    ctx.strokeStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(pad.l, ty(0));
    ctx.lineTo(w - pad.r, ty(0));
    ctx.stroke();

    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    inflowSeries.forEach((v, i) => (i === 0 ? ctx.moveTo(tx(i), ty(v)) : ctx.lineTo(tx(i), ty(v))));
    ctx.stroke();

    ctx.strokeStyle = mkStable ? '#2d6a4f' : '#dc2626';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    outflowSeries.forEach((v, i) => (i === 0 ? ctx.moveTo(tx(i), ty(v)) : ctx.lineTo(tx(i), ty(v))));
    ctx.stroke();

    ctx.fillStyle = '#2563eb';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('— 上断面入流 I(t)', pad.l + 10, pad.t + 14);
    ctx.fillStyle = mkStable ? '#2d6a4f' : '#dc2626';
    ctx.fillText('— 下断面演算 Q(t)', pad.l + 150, pad.t + 14);
  });

  const nashLag = nashN * nashK;
  const nashTp = Math.max(0, (nashN - 1) * nashK);
  const gammaN = gammaFunc(nashN);
  const nashUp =
    nashN === 1
      ? 1 / nashK
      : (1 / (nashK * gammaN)) * Math.pow(nashTp / nashK, nashN - 1) * Math.exp(-nashTp / nashK);

  useEffect(() => {
    if (labGroup !== 'hydrology') return;
    const setup = setupHiDpiCanvas(nashCanvasRef.current);
    if (!setup) return;
    const { ctx, w, h } = setup;
    ctx.clearRect(0, 0, w, h);

    const pad = { l: 50, r: 22, t: 22, b: 36 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const tMax = 40;
    const uVal = (t, n, k) =>
      t <= 0 ? (n === 1 ? 1 / k : 0) : (1 / (k * gammaFunc(n))) * Math.pow(t / k, n - 1) * Math.exp(-t / k);

    const yMax = Math.max(0.28, nashUp * 1.25, (1 / nashK) * 0.65);
    const tx = (t) => pad.l + (t / tMax) * pw;
    const ty = (u) => pad.t + ph - (Math.min(u, yMax) / yMax) * ph;

    ctx.strokeStyle = '#e2e8f0';
    for (let g = 0; g <= 4; g++) {
      const gy = pad.t + (ph * g) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.l, gy);
      ctx.lineTo(w - pad.r, gy);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(27, 73, 101, 0.14)';
    ctx.beginPath();
    ctx.moveTo(tx(0), ty(0));
    for (let i = 0; i <= 200; i++) {
      const t = (tMax * i) / 200;
      ctx.lineTo(tx(t), ty(uVal(t, nashN, nashK)));
    }
    ctx.lineTo(tx(tMax), ty(0));
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#1b4965';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= 200; i++) {
      const t = (tMax * i) / 200;
      const u = uVal(t, nashN, nashK);
      if (i === 0) ctx.moveTo(tx(t), ty(u));
      else ctx.lineTo(tx(t), ty(u));
    }
    ctx.stroke();

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, h - pad.b);
    ctx.lineTo(w - pad.r, h - pad.b);
    ctx.stroke();
  }, [labGroup, nashN, nashK, nashTp, nashUp]);

  // ---------------- 实验组 B：电气与自控二阶系统响应 ----------------
  const wd = zeta < 1 ? wn * Math.sqrt(1 - zeta * zeta) : 0;
  const overshootPct =
    zeta < 1 ? Math.exp((-Math.PI * zeta) / Math.sqrt(1 - zeta * zeta)) * 100 : 0;
  const peakTime = zeta < 1 && wd > 0 ? Math.PI / wd : null;
  const settlingTime = zeta > 0 ? 4 / (zeta * wn) : null;

  useEffect(() => {
    if (labGroup !== 'control') return;
    const setup = setupHiDpiCanvas(ctrlCanvasRef.current);
    if (!setup) return;
    const { ctx, w, h } = setup;
    ctx.clearRect(0, 0, w, h);

    const pad = { l: 48, r: 22, t: 24, b: 36 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const tMax = 6;
    const yMax = 1.9;
    const tx = (t) => pad.l + (t / tMax) * pw;
    const ty = (y) => pad.t + ph - (y / yMax) * ph;

    const stepResp = (t) => {
      if (zeta < 0.999) {
        const sq = Math.sqrt(1 - zeta * zeta);
        const phi = Math.acos(zeta);
        return 1 - (Math.exp(-zeta * wn * t) / sq) * Math.sin(wn * sq * t + phi);
      }
      if (Math.abs(zeta - 1) <= 0.001) {
        return 1 - (1 + wn * t) * Math.exp(-wn * t);
      }
      const sq = Math.sqrt(zeta * zeta - 1);
      const s1 = -wn * (zeta - sq);
      const s2 = -wn * (zeta + sq);
      return 1 + (s2 * Math.exp(s1 * t) - s1 * Math.exp(s2 * t)) / (2 * wn * sq);
    };

    ctx.strokeStyle = '#e2e8f0';
    for (let g = 0; g <= 4; g++) {
      const gy = pad.t + (ph * g) / 4;
      ctx.beginPath();
      ctx.moveTo(pad.l, gy);
      ctx.lineTo(w - pad.r, gy);
      ctx.stroke();
    }

    // 稳态值 y=1 基准虚线
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(pad.l, ty(1));
    ctx.lineTo(w - pad.r, ty(1));
    ctx.stroke();
    ctx.restore();

    // 阶跃响应曲线
    ctx.strokeStyle = '#1b4965';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= 240; i++) {
      const t = (tMax * i) / 240;
      const y = stepResp(t);
      if (i === 0) ctx.moveTo(tx(t), ty(y));
      else ctx.lineTo(tx(t), ty(y));
    }
    ctx.stroke();

    if (peakTime && peakTime <= tMax) {
      const yp = 1 + overshootPct / 100;
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(tx(peakTime), ty(yp), 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`峰值超调 σ% = ${overshootPct.toFixed(1)}%`, tx(peakTime) + 6, ty(yp) - 6);
    }

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad.l, pad.t);
    ctx.lineTo(pad.l, h - pad.b);
    ctx.lineTo(w - pad.r, h - pad.b);
    ctx.stroke();
    ctx.fillStyle = '#334155';
    ctx.font = '12px sans-serif';
    ctx.fillText('时间 t (s, 0 → 6 s) · 虚线为单位阶跃稳态值 1.0', pad.l + pw * 0.25, h - 10);
  }, [labGroup, zeta, wn, peakTime, overshootPct]);

  // ---------------- 实验组 C：工程力学/机械/土木简支梁剪力与弯矩图 ----------------
  const safePosA = Math.min(Math.max(0.5, posA), beamL - 0.5);
  const rA = (pointF * (beamL - safePosA)) / beamL + (distQ * beamL) / 2;
  const rB = (pointF * safePosA) / beamL + (distQ * beamL) / 2;

  // 求最大弯矩
  let maxM = 0;
  let maxMX = 0;
  for (let i = 0; i <= 200; i++) {
    const x = (beamL * i) / 200;
    const mx = rA * x - 0.5 * distQ * x * x - (x > safePosA ? pointF * (x - safePosA) : 0);
    if (mx > maxM) {
      maxM = mx;
      maxMX = x;
    }
  }

  useEffect(() => {
    if (labGroup !== 'mechanics') return;
    const setup = setupHiDpiCanvas(beamCanvasRef.current);
    if (!setup) return;
    const { ctx, w, h } = setup;
    ctx.clearRect(0, 0, w, h);

    const pad = { l: 52, r: 22, t: 18, b: 28 };
    const pw = w - pad.l - pad.r;
    const tx = (x) => pad.l + (x / beamL) * pw;

    // 上半部分画剪力图 Fs(x)，下半部分画弯矩图 M(x)（材料力学标准：弯矩画在受拉侧即下侧为正）
    const midY1 = 78;
    const maxFs = Math.max(10, Math.abs(rA), Math.abs(rB)) * 1.25;
    const tyFs = (v) => midY1 - (v / maxFs) * 48;

    ctx.strokeStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(pad.l, midY1);
    ctx.lineTo(w - pad.r, midY1);
    ctx.stroke();

    ctx.fillStyle = 'rgba(37, 99, 235, 0.18)';
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(tx(0), midY1);
    for (let i = 0; i <= 200; i++) {
      const x = (beamL * i) / 200;
      const fs = rA - distQ * x - (x >= safePosA ? pointF : 0);
      ctx.lineTo(tx(x), tyFs(fs));
    }
    ctx.lineTo(tx(beamL), midY1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`剪力图 Fs(x) [kN]（左端 +${rA.toFixed(1)} kN，右端 -${rB.toFixed(1)} kN）`, pad.l + 4, 20);

    // 下半部分：弯矩图 M(x)
    const baseM = 165;
    const mScale = Math.max(10, maxM) * 1.2;
    const tyM = (m) => baseM + (m / mScale) * 82;

    ctx.strokeStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(pad.l, baseM);
    ctx.lineTo(w - pad.r, baseM);
    ctx.stroke();

    ctx.fillStyle = 'rgba(45, 106, 79, 0.2)';
    ctx.strokeStyle = '#2d6a4f';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(tx(0), baseM);
    for (let i = 0; i <= 200; i++) {
      const x = (beamL * i) / 200;
      const mx = rA * x - 0.5 * distQ * x * x - (x > safePosA ? pointF * (x - safePosA) : 0);
      ctx.lineTo(tx(x), tyM(mx));
    }
    ctx.lineTo(tx(beamL), baseM);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1b4332';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(
      `弯矩图 M(x) [kN·m，绘于受拉侧]（最大弯矩 Mmax = ${maxM.toFixed(1)} kN·m @ x = ${maxMX.toFixed(2)} m）`,
      pad.l + 4,
      baseM - 8
    );
  }, [labGroup, beamL, pointF, safePosA, distQ, rA, rB, maxM, maxMX]);

  return (
    <div className="space-y-5 animate-slide-up">
      {/* 顶部工科领域实验室切换栏 */}
      <div className="bg-white rounded-xl border border-[#dbe3ec] p-4 sm:p-5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#1b4965] flex items-center gap-2">
            <Activity className="w-5 h-5 text-[#2d6a4f]" />
            <span>多工科经典理论交互式数值仿真实验室</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            已根据当前文档学科自动定位推荐实验组，您也可以自由切换体验控制工程、工程力学与水利水文经典数值实验。
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'hydrology', label: '水利水文实验组（3项）' },
            { id: 'control', label: '电气与自控：二阶系统响应' },
            { id: 'mechanics', label: '力学与机械：简支梁内力图' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setLabGroup(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                labGroup === tab.id
                  ? 'bg-[#1b4965] text-white border-[#1b4965]'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#1b4965]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 实验组 B：电气与自动控制二阶系统阶跃响应 */}
      {labGroup === 'control' && (
        <section className="bg-white rounded-xl border border-[#dbe3ec] p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#dbe3ec] pb-3">
            <div>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#eaf2f8] text-[#1b4965] mr-2">
                自动控制原理 / 信号与系统
              </span>
              <strong className="text-base text-[#1b4965]">
                典型二阶系统单位阶跃响应与时域性能指标仿真
              </strong>
            </div>
            <button
              onClick={() => {
                setZeta(0.25);
                setWn(4.0);
              }}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#1b4965] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重置参数
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-5 space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200/80">
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>阻尼比 ζ（0 欠阻尼 → 1 临界阻尼 → 过阻尼）</span>
                  <strong className="text-[#1b4965]">{zeta.toFixed(2)}</strong>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={1.6}
                  step={0.05}
                  value={zeta}
                  onChange={(e) => setZeta(Number(e.target.value))}
                  className="w-full accent-[#1b4965]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>无阻尼自然频率 ωn (rad/s)</span>
                  <strong className="text-[#1b4965]">{wn.toFixed(1)} rad/s</strong>
                </div>
                <input
                  type="range"
                  min={1.0}
                  max={10.0}
                  step={0.5}
                  value={wn}
                  onChange={(e) => setWn(Number(e.target.value))}
                  className="w-full accent-[#1b4965]"
                />
              </div>

              <div className="p-3 rounded-lg bg-white border border-[#dbe3ec] text-xs space-y-1.5 leading-relaxed">
                <div>
                  阻尼模态：
                  <strong className="text-[#1b4965] ml-1">
                    {zeta < 0.999 ? '欠阻尼振荡模态 (0 < ζ < 1)' : Math.abs(zeta - 1) <= 0.001 ? '临界阻尼模态 (ζ = 1)' : '过阻尼单调模态 (ζ > 1)'}
                  </strong>
                </div>
                <div>
                  超调量：<strong>σ% = {overshootPct.toFixed(2)}%</strong> ｜ 峰值时间：
                  <strong>{peakTime ? `${peakTime.toFixed(2)} s` : '无超调峰值'}</strong>
                </div>
                <div>
                  2% 误差带调节时间近似值：
                  <strong>ts ≈ 4/(ζ·ωn) = {settlingTime ? `${settlingTime.toFixed(2)} s` : '∞'}</strong>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <canvas
                ref={ctrlCanvasRef}
                className="w-full h-[280px] bg-white rounded-xl border border-[#dbe3ec]"
              />
            </div>
          </div>
        </section>
      )}

      {/* 实验组 C：工程力学 / 机械 / 土木简支梁剪力与弯矩图 */}
      {labGroup === 'mechanics' && (
        <section className="bg-white rounded-xl border border-[#dbe3ec] p-5 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#dbe3ec] pb-3">
            <div>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#eaf2f8] text-[#1b4965] mr-2">
                材料力学 / 结构力学 / 机械设计
              </span>
              <strong className="text-base text-[#1b4965]">
                简支梁在集中力与均布荷载共同作用下的剪力图与弯矩图仿真
              </strong>
            </div>
            <button
              onClick={() => {
                setBeamL(8);
                setPointF(40);
                setPosA(3);
                setDistQ(10);
              }}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#1b4965] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              重置参数
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-5 space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200/80">
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>简支梁跨度 L (m)</span>
                  <strong className="text-[#1b4965]">{beamL} m</strong>
                </div>
                <input
                  type="range"
                  min={4}
                  max={16}
                  step={1}
                  value={beamL}
                  onChange={(e) => setBeamL(Number(e.target.value))}
                  className="w-full accent-[#1b4965]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>竖向集中力 F (kN)</span>
                  <strong className="text-[#1b4965]">{pointF} kN</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={pointF}
                  onChange={(e) => setPointF(Number(e.target.value))}
                  className="w-full accent-[#1b4965]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>集中力距左支座距离 a (m)</span>
                  <strong className="text-[#1b4965]">{safePosA.toFixed(1)} m</strong>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={beamL - 0.5}
                  step={0.5}
                  value={safePosA}
                  onChange={(e) => setPosA(Number(e.target.value))}
                  className="w-full accent-[#1b4965]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>全跨均布荷载集度 q (kN/m)</span>
                  <strong className="text-[#1b4965]">{distQ} kN/m</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={30}
                  step={2}
                  value={distQ}
                  onChange={(e) => setDistQ(Number(e.target.value))}
                  className="w-full accent-[#1b4965]"
                />
              </div>

              <div className="p-3 rounded-lg bg-white border border-[#dbe3ec] text-xs space-y-1.5 leading-relaxed">
                <div>
                  支座反力：<strong>RA = {rA.toFixed(2)} kN</strong>，<strong>RB = {rB.toFixed(2)} kN</strong>
                </div>
                <div>
                  危险截面最大正弯矩：
                  <strong className="text-[#2d6a4f] ml-1">
                    Mmax = {maxM.toFixed(2)} kN·m（位于 x = {maxMX.toFixed(2)} m）
                  </strong>
                </div>
                <div className="text-slate-500">
                  微分关系校验：dFs/dx = -q（斜直线），集中力作用处剪力图发生突变 F、弯矩图出现尖角折点。
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <canvas
                ref={beamCanvasRef}
                className="w-full h-[280px] bg-white rounded-xl border border-[#dbe3ec]"
              />
            </div>
          </div>
        </section>
      )}

      {/* 实验组 A：水利与水文学三大仿真器 */}
      {labGroup === 'hydrology' && (
        <>
          <section className="bg-white rounded-xl border border-[#dbe3ec] p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#dbe3ec] pb-3">
              <div>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#eaf2f8] text-[#1b4965] mr-2">
                  水利水文实验一
                </span>
                <strong className="text-base text-[#1b4965]">
                  新安江抛物线型蓄水容量分配曲线与分段产流计算
                </strong>
              </div>
              <button
                onClick={() => {
                  setWm(120);
                  setBExp(0.3);
                  setW0(60);
                  setPe(50);
                }}
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#1b4965] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                恢复默认参数
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-5 space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200/80">
                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>流域平均蓄水容量 Wm (mm)</span>
                    <strong className="text-[#1b4965]">{wm} mm</strong>
                  </div>
                  <input
                    type="range"
                    min={80}
                    max={200}
                    step={5}
                    value={wm}
                    onChange={(e) => setWm(Number(e.target.value))}
                    className="w-full accent-[#1b4965]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>蓄水容量分配方次指数 B</span>
                    <strong className="text-[#1b4965]">{bExp.toFixed(2)}</strong>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={0.8}
                    step={0.05}
                    value={bExp}
                    onChange={(e) => setBExp(Number(e.target.value))}
                    className="w-full accent-[#1b4965]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>雨前初始平均蓄水量 W0 (mm)</span>
                    <strong className="text-[#1b4965]">{safeW0} mm</strong>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={wm - 5}
                    step={5}
                    value={safeW0}
                    onChange={(e) => setW0(Number(e.target.value))}
                    className="w-full accent-[#1b4965]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>本次扣除蒸发净雨量 PE (mm)</span>
                    <strong className="text-[#1b4965]">{pe} mm</strong>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={160}
                    step={5}
                    value={pe}
                    onChange={(e) => setPe(Number(e.target.value))}
                    className="w-full accent-[#1b4965]"
                  />
                </div>

                <div className="p-3 rounded-lg bg-white border border-[#dbe3ec] text-xs space-y-1 leading-relaxed">
                  <div>
                    ① 单点最大蓄水容量：<strong>W&apos;mm = {wmm.toFixed(1)} mm</strong>，初态纵坐标{' '}
                    <strong>A = {a0.toFixed(1)} mm</strong>
                  </div>
                  <div>
                    ② 状态判别：A + PE = {(a0 + pe).toFixed(1)} mm{' '}
                    <strong className={isFull ? 'text-amber-700' : 'text-[#2d6a4f]'}>
                      {isFull ? '≥ W\'mm（全流域完全蓄满）' : '< W\'mm（局部面积蓄满）'}
                    </strong>
                  </div>
                  <div>
                    ③ 计算总产流量：<strong className="text-sm text-[#1b4965]">R = {runoffR.toFixed(2)} mm</strong>
                    （产流面积比 {(endAlpha * 100).toFixed(1)}%，末态蓄水 {wEnd.toFixed(1)} mm）
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <canvas
                  ref={xajCanvasRef}
                  className="w-full h-[280px] bg-white rounded-xl border border-[#dbe3ec]"
                />
              </div>
            </div>
          </section>

          <section className="bg-white rounded-xl border border-[#dbe3ec] p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#dbe3ec] pb-3">
              <div>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#eaf2f8] text-[#1b4965] mr-2">
                  水利水文实验二
                </span>
                <strong className="text-base text-[#1b4965]">
                  马斯京根法河道洪水演算与稳定性边界检验
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-5 space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200/80">
                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>河段蓄量常数 K (h)</span>
                    <strong className="text-[#1b4965]">{mkK} h</strong>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={16}
                    step={1}
                    value={mkK}
                    onChange={(e) => setMkK(Number(e.target.value))}
                    className="w-full accent-[#1b4965]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>流量比重因子 x（0 纯线性水库 → 0.5 纯平移）</span>
                    <strong className="text-[#1b4965]">{mkX.toFixed(2)}</strong>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.5}
                    step={0.05}
                    value={mkX}
                    onChange={(e) => setMkX(Number(e.target.value))}
                    className="w-full accent-[#1b4965]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>演算计算时段长 Δt (h)</span>
                    <strong className="text-[#1b4965]">{mkDt} h</strong>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={18}
                    step={1}
                    value={mkDt}
                    onChange={(e) => setMkDt(Number(e.target.value))}
                    className="w-full accent-[#1b4965]"
                  />
                </div>

                <div className="p-3 rounded-lg bg-white border border-[#dbe3ec] text-xs space-y-1.5 leading-relaxed">
                  <div>
                    演算三系数：<strong>C0 = {c0.toFixed(3)}</strong>，<strong>C1 = {c1.toFixed(3)}</strong>，
                    <strong>C2 = {c2.toFixed(3)}</strong>
                  </div>
                  <div className={mkStable ? 'text-[#2d6a4f] font-semibold' : 'text-red-600 font-bold'}>
                    稳定区间 [{minDt.toFixed(1)} h, {maxDt.toFixed(1)} h]：
                    {mkStable ? '✓ 满足 2Kx ≤ Δt ≤ 2K(1-x)' : '⚠ 违背非负稳定条件！'}
                  </div>
                  <div>
                    削峰量：<strong>{(maxIn - maxOut).toFixed(1)} m³/s</strong> ｜ 峰现滞后：
                    <strong>{lagSteps * mkDt} h</strong>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <canvas
                  ref={mkCanvasRef}
                  className="w-full h-[265px] bg-white rounded-xl border border-[#dbe3ec]"
                />
              </div>
            </div>
          </section>

          <section className="bg-white rounded-xl border border-[#dbe3ec] p-5 shadow-2xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#dbe3ec] pb-3">
              <div>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#eaf2f8] text-[#1b4965] mr-2">
                  水利水文实验三
                </span>
                <strong className="text-base text-[#1b4965]">
                  纳什串联线性水库瞬时单位线形状实验
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-5 space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200/80">
                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>串联线性水库个数 n</span>
                    <strong className="text-[#1b4965]">{nashN.toFixed(1)}</strong>
                  </div>
                  <input
                    type="range"
                    min={1.0}
                    max={7.0}
                    step={0.5}
                    value={nashN}
                    onChange={(e) => setNashN(Number(e.target.value))}
                    className="w-full accent-[#1b4965]"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>单个水库蓄泄系数 K (h)</span>
                    <strong className="text-[#1b4965]">{nashK.toFixed(1)} h</strong>
                  </div>
                  <input
                    type="range"
                    min={1.0}
                    max={8.0}
                    step={0.5}
                    value={nashK}
                    onChange={(e) => setNashK(Number(e.target.value))}
                    className="w-full accent-[#1b4965]"
                  />
                </div>

                <div className="p-3 rounded-lg bg-white border border-[#dbe3ec] text-xs space-y-1.5 leading-relaxed">
                  <div>
                    流域汇流滞时：<strong>M1 = nK = {nashLag.toFixed(2)} h</strong>
                  </div>
                  <div>
                    峰现时间：<strong>tp = (n - 1)K = {nashTp.toFixed(2)} h</strong> ｜ 峰值{' '}
                    <strong>up = {nashUp.toFixed(4)} h⁻¹</strong>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <canvas
                  ref={nashCanvasRef}
                  className="w-full h-[250px] bg-white rounded-xl border border-[#dbe3ec]"
                />
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
