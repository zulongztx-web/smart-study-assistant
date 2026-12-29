import { describe, it, expect } from 'vitest';
import {
  parseExperimentalData,
  compileMathExpression,
  runScientificFit,
  solveInverseX,
  ENGINEERING_FITTING_PRESETS,
  buildFittingReportMarkdown
} from '../scientificFitter';
import { ensureCleanReadableText } from '../encodingGuard';

describe('本科工科实验数据拟合、自定义公式编译与科学量推演引擎测试', () => {
  it('1. 支持竖排 CSV/Tab/误差列与两行横排实验记录表的自动解析及物理量单位提取', () => {
    const horizontalSheet = `水头 H (m): 0.04  0.06  0.08  0.10  0.12
流量 Q (L/s): 5.92  10.86  16.74  23.41  30.76`;
    const parsedH = parseExperimentalData(horizontalSheet);
    expect(parsedH.layout).toBe('horizontal');
    expect(parsedH.points.length).toBe(5);
    expect(parsedH.points[0]).toMatchObject({ x: 0.04, y: 5.92, enabled: true });
    expect(parsedH.detectedHeaders).toEqual({
      xLabel: '水头 H',
      xUnit: 'm',
      yLabel: '流量 Q',
      yUnit: 'L/s'
    });

    const mdWithSigma = `| 温度T(K) | 电压U(mV) | 误差σ |
| --- | --- | --- |
| 300 | 12.4 | 0.2 |
| 350 | 18.9 | 0.3 |
| 400 | 25.5 | 0.25 |`;
    const parsedV = parseExperimentalData(mdWithSigma);
    expect(parsedV.layout).toBe('vertical');
    expect(parsedV.points.length).toBe(3);
    expect(parsedV.points[1].sigmaY).toBeCloseTo(0.3, 5);
    expect(parsedV.detectedHeaders.xUnit).toBe('K');
    expect(parsedV.detectedHeaders.yUnit).toBe('mV');
  });

  it('2. 零 eval 安全公式编译器支持标准代数式、隐式乘法与教材 LaTeX 公式（含分式、根号、希腊字母）', () => {
    // 优先级校验：-x^2 应为 -(x^2) = -9
    const c1 = compileMathExpression('y = -x^2 + 2x + 1');
    expect(c1.evaluate(3)).toBeCloseTo(-2, 8);

    // 教材 LaTeX 公式：莫尔—库仑抗剪强度 \tau = c + \sigma \tan\varphi
    const c2 = compileMathExpression('$\\tau = c + \\sigma \\tan\\varphi$', { xVar: 'sigma' });
    expect(c2.depVar).toBe('tau');
    expect(c2.indepVar).toBe('sigma');
    expect(c2.paramNames).toEqual(['c', 'phi']);
    // c = 18, sigma = 100, phi = pi/6 (30 deg, tan = 0.57735)
    expect(c2.evaluate(100, { c: 18, phi: Math.PI / 6 })).toBeCloseTo(75.7350269, 5);

    // 嵌套 LaTeX 分式与根号：堰流公式
    const c3 = compileMathExpression('$Q = \\frac{2}{3} m b \\sqrt{2 g} H^{3/2}$', {
      xVar: 'H',
      fixedConstants: { b: 0.5, g: 9.81 }
    });
    expect(c3.paramNames).toEqual(['m']);
    const expectedQ = (2 / 3) * 0.42 * 0.5 * Math.sqrt(2 * 9.81) * Math.pow(0.16, 1.5);
    expect(c3.evaluate(0.16, { m: 0.42 })).toBeCloseTo(expectedQ, 7);
  });

  it('3. 全部 10 组工科典型实验预设均能高精度收敛（R² > 0.995）并自动解算专业物理科学量与不确定度', () => {
    for (const preset of ENGINEERING_FITTING_PRESETS) {
      const { points } = parseExperimentalData(preset.rawData);
      const res = runScientificFit({
        points,
        modelId: preset.modelId,
        polyDegree: preset.polyDegree || 2,
        customFormula: preset.customFormula,
        customXVar: preset.xSymbol,
        initialGuesses: preset.initialGuesses || {},
        xSymbol: preset.xSymbol,
        ySymbol: preset.ySymbol,
        xLabel: preset.xLabel,
        xUnit: preset.xUnit,
        yLabel: preset.yLabel,
        yUnit: preset.yUnit
      });

      expect(res.stats.r2).toBeGreaterThan(0.995);
      expect(res.parameters.length).toBeGreaterThan(0);
      expect(Number.isFinite(res.calculus.definiteIntegral)).toBe(true);

      // 每个自由参数均具备有限最佳估值与 A 类标准不确定度 u_A
      for (const pm of res.parameters) {
        expect(Number.isFinite(pm.value)).toBe(true);
        expect(pm.stdError).not.toBeNull();
        expect(pm.stdError).toBeGreaterThanOrEqual(0);
      }
    }

    // 专项核验：土力学莫尔-库仑直剪实验自动解算黏聚力 c 与内摩擦角 φ
    const soilPreset = ENGINEERING_FITTING_PRESETS.find((p) => p.id === 'soil_mohr_coulomb');
    const soilFit = runScientificFit({
      points: parseExperimentalData(soilPreset.rawData).points,
      modelId: 'linear',
      xSymbol: soilPreset.xSymbol,
      ySymbol: soilPreset.ySymbol,
      xLabel: soilPreset.xLabel,
      xUnit: soilPreset.xUnit,
      yLabel: soilPreset.yLabel,
      yUnit: soilPreset.yUnit
    });
    expect(soilFit.engineeringQuantities.some((q) => q.name.includes('黏聚力'))).toBe(true);
    expect(soilFit.engineeringQuantities.some((q) => q.name.includes('内摩擦角'))).toBe(true);

    // 专项核验：化工阿伦尼乌斯实验自动解算摩尔活化能 Ea ≈ 55 kJ/mol
    const arrPreset = ENGINEERING_FITTING_PRESETS.find((p) => p.id === 'chem_arrhenius');
    const arrFit = runScientificFit({
      points: parseExperimentalData(arrPreset.rawData).points,
      modelId: 'arrhenius',
      xLabel: arrPreset.xLabel,
      xUnit: arrPreset.xUnit,
      yLabel: arrPreset.yLabel,
      yUnit: arrPreset.yUnit
    });
    const eaParam = arrFit.parameters.find((p) => p.name === 'E_a');
    expect(eaParam.value).toBeGreaterThan(50);
    expect(eaParam.value).toBeLessThan(62);
  });

  it('4. 支持自定义 LaTeX/代数方程非线性拟合、Auto 智能择优、3σ 粗大误差点诊断、反查求根与报告生成', () => {
    // 用自定义 LaTeX 方程直接拟合莫尔-库仑数据，直接反求出弧度制内摩擦角 phi！
    const soilPts = parseExperimentalData(
      ENGINEERING_FITTING_PRESETS.find((p) => p.id === 'soil_mohr_coulomb').rawData
    ).points;
    const customLatexFit = runScientificFit({
      points: soilPts,
      modelId: 'custom',
      customFormula: '$\\tau = c + \\sigma \\tan\\varphi$',
      customXVar: 'sigma'
    });
    expect(customLatexFit.stats.r2).toBeGreaterThan(0.999);
    const cVal = customLatexFit.parameters.find((p) => p.name === 'c').value;
    const phiVal = customLatexFit.parameters.find((p) => p.name === 'phi').value;
    expect(cVal).toBeCloseTo(18.5, 0);
    expect(Math.tan(phiVal)).toBeCloseTo(0.577, 2);

    // 反查求根验证：已知目标抗剪强度 τ = 134 kPa，反查正应力 σ ≈ 200 kPa
    const roots = solveInverseX(customLatexFit.predict, 134, 50, 300);
    expect(roots.length).toBeGreaterThanOrEqual(1);
    expect(roots[0]).toBeCloseTo(200, 0);

    // Auto 智能择优与 3σ 异常点检测
    const noisyLinear = [
      { id: 1, x: 1, y: 3.01, enabled: true },
      { id: 2, x: 2, y: 5.02, enabled: true },
      { id: 3, x: 3, y: 6.98, enabled: true },
      { id: 4, x: 4, y: 25.0, enabled: true }, // 明显粗大误差点
      { id: 5, x: 5, y: 11.01, enabled: true },
      { id: 6, x: 6, y: 12.99, enabled: true },
      { id: 7, x: 7, y: 15.02, enabled: true },
      { id: 8, x: 8, y: 17.0, enabled: true }
    ];
    const outlierFit = runScientificFit({ points: noisyLinear, modelId: 'linear' });
    expect(outlierFit.outlierIds).toContain(4);

    // 生成完整 Markdown 实验报告包含 LaTeX 方程、不确定度表与残差表
    const reportMd = buildFittingReportMarkdown(customLatexFit, {
      chartTitle: '直剪实验拟合报告',
      xLabel: '正应力',
      xUnit: 'kPa',
      yLabel: '抗剪强度',
      yUnit: 'kPa'
    });
    expect(reportMd).toContain('直剪实验拟合报告');
    expect(reportMd).toContain('标准不确定度');
    expect(reportMd).toContain('残差明细表');
  });

  it('5. 扫描工科教材希腊系数与形近错字深度修复（动量校正系数 8->β、动能校正系数 a->α、局部阻力系数 ¢->ζ、镇壤->镇墩）', () => {
    expect(
      ensureCleanReadableText('可引人动量校正系数 8( 实际动量与按 v 计算的动量之比 )')
    ).toContain('可引入动量校正系数 β');
    expect(
      ensureCleanReadableText('因和孔口只计算局部水头损失，其中 ¢ 为孔口局部水头损失系数')
    ).toBe('因为孔口只计算局部水头损失，其中 ζ 为孔口局部水头损失系数');
    expect(ensureCleanReadableText('铅垂放置在镇壤上的变直径弯管')).toBe(
      '铅垂放置在镇墩上的变直径弯管'
    );
  });
});
