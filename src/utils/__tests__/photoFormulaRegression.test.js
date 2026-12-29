import { describe, it, expect } from 'vitest';
import katex from 'katex';
import { analyzeDocumentLocally } from '../localAnalyzer';
import { reconstructPdfPageWithMeta } from '../../services/fileParser';
import {
  beautifyFormulaString,
  extractFormulaFactors,
  formatInlineEquationsInProse,
  isCleanCompleteEquation,
  normalizeEquationToLatex
} from '../scientificFormulaPack';
import { scrubOcrNoise } from '../encodingGuard';

describe('截图 photo-1.png / photo-2.png 专项回归测试：2D 分式坍缩拦截、P-III 与假设检验标准方程及行内公式全 KaTeX 化', () => {
  it('reconstructPdfPageWithMeta 修复跨宽空括号 EX()、母符号相对上下标 (x-a)^{\\alpha-1}e、分子内下标 2C_v 及分母穿插汉字“随机变量”', () => {
    // 1. MathType 单字形跨宽括号 "()" 包裹变量 X -> 应还原为 E(X) 而非 EX()
    const parenPage = reconstructPdfPageWithMeta([
      { str: 'E', transform: [14, 0, 0, 14, 50, 500], width: 10 },
      { str: '()', transform: [14, 0, 0, 14, 60, 500], width: 22 },
      { str: 'X', transform: [14, 0, 0, 14, 66, 500], width: 10 },
      { str: '=', transform: [14, 0, 0, 14, 86, 500], width: 10 },
      { str: 'a', transform: [14, 0, 0, 14, 100, 500], width: 8 }
    ]);
    expect(parenPage.text).toContain('E(X)');
    expect(parenPage.text).not.toContain('EX()');

    // 2. 上标 \alpha - 1 后紧跟同字号基线字母 e：绝不能把 e 误标为下标 _e，且相邻同层上标合并进 ^{\alpha-1}
    const supPage = reconstructPdfPageWithMeta([
      { str: '(x-a)', transform: [14, 0, 0, 14, 50, 400], width: 32 },
      { str: 'α', transform: [9, 0, 0, 9, 83, 405], width: 6 },
      { str: '-1', transform: [9, 0, 0, 9, 89, 405], width: 9 },
      { str: 'e', transform: [14, 0, 0, 14, 100, 400], width: 8 }
    ]);
    expect(supPage.text).toContain('^{α-1}');
    expect(supPage.text).not.toContain('_e');
    expect(supPage.text).not.toContain('_α');

    // 3. 分子层中的下标 2C_v（C 位于 y=408 高于行基线 400，v 位于 y=405 低于母符号 C）：必须判定为下标 C_v 而非上标 C^v
    const numSubPage = reconstructPdfPageWithMeta([
      { str: 'a', transform: [14, 0, 0, 14, 40, 400], width: 8 },
      { str: '=', transform: [14, 0, 0, 14, 52, 400], width: 10 },
      { str: '2C', transform: [12, 0, 0, 12, 68, 408], width: 14 },
      { str: 'v', transform: [8, 0, 0, 8, 82, 405], width: 5 }
    ]);
    expect(numSubPage.text).toContain('2C_v');
    expect(numSubPage.text).not.toContain('2C^v');

    // 4. 上一行分式分母 n_1 掉在下一行中文“随机变量”上方间隙：绝不能切碎中文词为“随n_1机变量”
    const denomPage = reconstructPdfPageWithMeta([
      { str: 'F = X / Y', transform: [14, 0, 0, 14, 80, 322], width: 60 },
      { str: 'n_1', transform: [9, 0, 0, 9, 98, 306], width: 14 },
      { str: '则称随', transform: [14, 0, 0, 14, 60, 300], width: 42 },
      { str: '机变量', transform: [14, 0, 0, 14, 102, 300], width: 42 }
    ]);
    expect(denomPage.text).toContain('则称随机变量');
    expect(denomPage.text).not.toMatch(/随.*n_1.*机变量/);
  });

  it('严格拦截 photo-2.png 全部 4 条坍缩伪公式与图表竖线前缀，同时精准渲染 photo-1.png / photo-2.png 行内公式', () => {
    // photo-2.png 公式框中的 4 条损坏扁平化字符串必须 100% 被拒绝
    expect(isCleanCompleteEquation('f(x) = \\beta (x - a)_\\alpha _{-1}_e - \\beta (x - a_0) x > a')).toBe(false);
    expect(isCleanCompleteEquation('EX() = \\alpha_+aDX() = \\sigma^2 = \\alpha C = \\alpha^2')).toBe(false);
    expect(isCleanCompleteEquation('VC_S = \\beta\\beta\\alpha + \\beta a_0 \\alpha')).toBe(false);
    expect(isCleanCompleteEquation('a_0 = EX(1 - 2C^V)\\alpha = 4_2\\beta = 2')).toBe(false);
    expect(isCleanCompleteEquation('Faxrhox40xao < 0')).toBe(false);

    // photo-2.png 句首图表竖线乱码被剥离，保留干净中文问题
    const cleanedChartQ = scrubOcrNoise(
      'Ee \\ los1,00e 办 hy 1\\ [>c2 | ADDL A | || || | |4 ( | Faxrhox40xao < 0 适合水文变量吗？'
    );
    expect(cleanedChartQ).toBe('适合水文变量吗？');

    // photo-1.png 分母穿插与粘连页码修复
    const fixedF = scrubOcrNoise(
      '证明前，先回顾 F 分布定义和性质 P87-88若 X ~χ 2(n 1) ，Y ~χ 2(n 2)，且X，Y相互独立，令 F = XY ，则称随n_1 n_2机变量F 的分布为具有自由度(n_1,n_2)的F 分布，记为 F ~F n( 1 , n_2)。'
    );
    expect(fixedF).not.toContain('P87-88');
    expect(fixedF).not.toContain('随n_1');
    expect(fixedF).toContain('随机变量');

    const proseFormatted = formatInlineEquationsInProse(fixedF);
    expect(proseFormatted).toContain('$X \\sim \\chi^2(n_1)$');
    expect(proseFormatted).toContain('$Y \\sim \\chi^2(n_2)$');
    expect(proseFormatted).toContain('$(n_1, n_2)$');
    expect(proseFormatted).toContain('$F \\sim F(n_1, n_2)$');

    // photo-1.png 中心极限定理行内公式（D(X)=σ2<∞, n → ∞, X~ N(a,σ^2/n)）全部转为可被 KaTeX 渲染的 $...$
    const cltProse = formatInlineEquationsInProse(
      '对任意总体 X，已知 E(X) = a，D(X)=σ2<∞，则样本容量 n → ∞时有样本均值统计量 X~ N(a,σ^2/n)。'
    );
    expect(cltProse).toContain('$E(X) = a$');
    expect(cltProse).toContain('$D(X) = \\sigma^2 < \\infty$');
    expect(cltProse).toContain('$n \\to \\infty$');
    expect(cltProse).toContain('$X \\sim N(a, \\sigma^2/n)$');

    // photo-2.png 双侧不等式 0<α < 1 与水文参数判据 Cs ≥ 2Cv、Cs<2 全部转为规范 KaTeX
    const asympProse = formatInlineEquationsInProse('定量说明：f(x) 当0<α < 1时 x = a_0为渐近线');
    expect(asympProse).toContain('$f(x)$');
    expect(asympProse).toContain('$0 < α < 1$');
    expect(asympProse).toContain('$x = a_0$');

    const csProse = formatInlineEquationsInProse('Cs ≥ 2Cv ∴ 通常情况下水文变量最小值 a_0 > 0，铃形建议取 Cs<2');
    expect(csProse).toContain('$C_s \\ge 2C_v$');
    expect(csProse).toContain('$a_0 > 0$');
    expect(csProse).toContain('$C_s < 2$');
    expect(normalizeEquationToLatex('2C^V')).toBe('2C_v');
  });

  it('端到端复现 photo-1.png《假设检验》与 photo-2.png《第七章 P-III型分布》：公式 100% KaTeX 零报错且相关参数因子齐全', () => {
    const rawPhoto2 = `--- 第 1 页 ---
第七章 水文频率计算
第一节 P-III型分布的理论性质与频率计算
Ee \\ los1,00e 办 hy 1\\ [>c2 | ADDL A | || || | |4 ( | Faxrhox40xao < 0 适合水文变量吗？
P-III型分布密度曲线的形状④结合水文变量的物理性质，确定参数取值的合理范围 Cs ≥ 2Cv ∴ 通常情况下水文变量最小值 a_0 > 0。
综上，水文变量适用于P-III型分布时，参数应当满足
P-III型分布密度曲线的形状①密度函数α
铃形比较符合实际（建议取 Cs<2）。
f(x) = beta (x - a)_alpha _-1_e - beta (x -a_0) x >a
EX() = α_+aDX() = σ2 = αC = α2
VC_S = ββα + βa_0α
a_0 = EX(1 - 2C^V)α = 4_2β = 2
f(x) 当0<α < 1时 x = a_0为渐近线。
P-III型分布的频率计算方法（重点）：由均值、变差系数 Cv 与偏态系数 Cs 查离均系数表推求设计值。`;

    const res2 = analyzeDocumentLocally({
      rawText: rawPhoto2,
      fileName: '第七章_水文频率计算.pdf',
      sourcePageCount: 15
    });

    const details2 = Object.values(res2.detailsWithEvidence).map((e) => e.detail);
    const json2 = JSON.stringify(details2);

    // 严禁残留任何坍缩伪公式、图表竖线噪声或悬空半截句
    expect(json2).not.toContain('Faxrhox40xao');
    expect(json2).not.toContain('ADDL');
    expect(json2).not.toContain('los1,00e');
    expect(json2).not.toContain('_-1_e');
    expect(json2).not.toContain('α_+aDX');
    expect(json2).not.toContain('ββα');
    expect(json2).not.toContain('4_2');
    expect(json2).not.toContain('2C^V');
    expect(json2).not.toContain('参数应当满足"');
    expect(json2).not.toContain('①密度函数α');

    // 必须输出正规 P-III 概率密度与三参数换算公式，且参数因子 >= 5 项（不再只有孤零零 1 个 f(x)！）
    const mainDet2 = details2[0];
    expect(mainDet2.formula).toContain('\\Gamma(\\alpha)');
    expect(mainDet2.formula).toContain('C_s');
    expect(mainDet2.formulaFactors.length).toBeGreaterThanOrEqual(5);

    const extractedP3Factors = extractFormulaFactors(mainDet2.formula, rawPhoto2, 'hydrology');
    expect(extractedP3Factors.length).toBeGreaterThanOrEqual(5);

    for (const det of details2) {
      const display = beautifyFormulaString(det.formula);
      for (const mb of display.match(/\$([^$\n]+)\$/g) || []) {
        expect(() => katex.renderToString(mb.slice(1, -1), { throwOnError: true })).not.toThrow();
      }
    }

    // 端到端验证 photo-1.png《假设检验》课件片段
    const rawPhoto1 = `--- 第 1 页 ---
第八章 假设检验与抽样分布回顾
σ_1^2 = σ_2^2 = σ^2 ，则有双总体方差齐性检验统计量。
以下给出 S*2_σ 1 1 2 证明（不作要求，帮助理解F(n_1,n_2)定义
对任意总体 X，已知 E(X) = a，D(X)=σ2<∞，则样本容量 n → ∞时有样本均值统计量 X~ N(a,σ^2/n)。
例：X~N(a, σ^2), a=52, σ = 6.3，从中抽取容量为16样本，求平均值在49.5-53.5的概率。
χ 分布的密度函数为： n -1 -x{ 1 2 2 n x e , x > 0
理解：χ 分布即 a_0 = 0 ，β = 1/2 ，α = n/2 的P-III分布。
令 i σ Z = σ 服从 χ n 分布能证明其服从 χ^2 1 分布
证明前，先回顾 F 分布定义和性质 P87-88若 X ~χ 2(n 1) ，Y ~χ 2(n 2)，且X，Y相互独立，令 F = XY ，则称随n_1 n_2机变量F 的分布为具有自由度(n_1,n_2)的F 分布，记为 F ~F n( 1 , n_2)。`;

    const res1 = analyzeDocumentLocally({
      rawText: rawPhoto1,
      fileName: '假设检验.pdf',
      sourcePageCount: 20
    });
    const details1 = Object.values(res1.detailsWithEvidence).map((e) => e.detail);
    const json1 = JSON.stringify(details1);

    expect(json1).not.toContain('S*2_σ 1 1 2');
    expect(json1).not.toContain('1 2 2 n x e');
    expect(json1).not.toContain('i σ Z = σ');
    expect(json1).not.toContain('随n_1');
    expect(json1).not.toContain('P87-88');
    expect(json1).toContain('随机变量');
    expect(json1).toContain('\\chi^2(n_1)');
    expect(json1).toContain('F(n_1, n_2)');

    for (const det of details1) {
      const display = beautifyFormulaString(det.formula);
      for (const mb of display.match(/\$([^$\n]+)\$/g) || []) {
        expect(() => katex.renderToString(mb.slice(1, -1), { throwOnError: true })).not.toThrow();
      }
    }
  });
});
