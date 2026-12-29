import { describe, it, expect } from 'vitest';
import katex from 'katex';
import 'katex/dist/contrib/mhchem.mjs';
import {
  decodeMathAlphanumerics,
  decodePdfFontGlyph,
  prepareLatexForKatex,
  beautifyFormulaString,
  extractFormulaFactors
} from '../scientificFormulaPack';
import { sanitizeGarbledText, isLikelyGarbledLine } from '../encodingGuard';
import { cleanExtractedText } from '../textCleaner';
import { reconstructPdfPageText } from '../../services/fileParser';
import { analyzeDocumentLocally } from '../localAnalyzer';

describe('Scientific Formula Pack & Zero-Mojibake Engine', () => {
  it('decodes Word Cambria Math / XeLaTeX astral U+1D400-U+1D7FF symbols without dropping formula lines', () => {
    // 𝜎 = U+1D70E, 𝑀 = U+1D440, 𝑊 = U+1D44A, 𝑧 = U+1D467, ₘₐₓ = U+2098 U+2090 U+2093
    const astralEquation = '𝜎ₘₐₓ = 𝑀 / 𝑊_𝑧 ≤ [𝜎]';
    expect(isLikelyGarbledLine(astralEquation)).toBe(false);

    const decoded = decodeMathAlphanumerics(astralEquation);
    expect(decoded).toContain('σ_{max}');
    expect(decoded).toContain('M / W_z');

    const sanitized = sanitizeGarbledText(`弯曲正应力强度条件：\n${astralEquation}`);
    expect(sanitized.garbledLinesRemoved).toBe(0);
    expect(sanitized.text).toContain('σ_{max} = M / W_z');
  });

  it('decodes PDF Symbol / Euclid Symbol single-byte Greek & math glyphs and baseline sub/superscripts', () => {
    expect(decodePdfFontGlyph('F', 'Symbol', 'F1')).toBe('Φ');
    expect(decodePdfFontGlyph('F(s) = w', 'Symbol', 'F1')).toBe('Φ(σ) = ω');
    expect(decodePdfFontGlyph('s \u00b3 0, \u00b6u/\u00b6t', 'Euclid Symbol', 'F2')).toBe(
      'σ ≥ 0, ∂υ/∂τ'
    );

    // Simulate PDF getTextContent() where σ_max = M / W_z^2 has lowered subscript and raised superscript
    const pdfItems = [
      { str: 's', fontName: 'Sym1', transform: [12, 0, 0, 12, 50, 700], width: 8 },
      { str: 'max', fontName: 'Reg', transform: [8, 0, 0, 8, 59, 697], width: 16 },
      { str: '=', fontName: 'Reg', transform: [12, 0, 0, 12, 80, 700], width: 8 },
      { str: 'M/W', fontName: 'Reg', transform: [12, 0, 0, 12, 94, 700], width: 26 },
      { str: 'z', fontName: 'Reg', transform: [8, 0, 0, 8, 121, 697], width: 5 },
      { str: '+', fontName: 'Reg', transform: [12, 0, 0, 12, 130, 700], width: 8 },
      { str: 'x', fontName: 'Reg', transform: [12, 0, 0, 12, 142, 700], width: 7 },
      { str: '2', fontName: 'Reg', transform: [8, 0, 0, 8, 150, 704], width: 5 }
    ];
    const styles = {
      Sym1: { fontFamily: 'Symbol' },
      Reg: { fontFamily: 'Times New Roman' }
    };
    const line = reconstructPdfPageText(pdfItems, styles, 600);
    expect(line).toBe('σ_{max} = M/W_z + x^2');
  });

  it('renders complex engineering LaTeX, Unicode Greek, % and mhchem chemical equations cleanly via KaTeX', () => {
    const cases = [
      '\\Phi(s) = \\frac{\\omega_n^2}{s^2 + 2\\zeta\\omega_n s + \\omega_n^2}',
      'σ% = e^{-πζ / \\sqrt{1-ζ^2}} × 100%',
      '\\ce{Fe2O3 + 3CO <=> 2Fe + 3CO2}',
      'ΔT = 25℃, σ_{极限} ≤ 235'
    ];
    for (const raw of cases) {
      const safe = prepareLatexForKatex(raw);
      const html = katex.renderToString(safe, { throwOnError: true, strict: false });
      expect(html).toContain('katex');
      expect(html).not.toContain('katex-error');
    }
  });

  it('extracts both author inline "式中" factors and 8-discipline standard engineering factors with units', () => {
    const formula = beautifyFormulaString('σ_max = M / W_z ≤ [σ]');
    expect(formula).toContain('$');

    const context =
      '纯弯曲正应力校核公式如上。式中：M为横截面最大弯矩（kN·m）；W_z为抗弯截面系数（m³）；[σ]为材料许用正应力（MPa）。';
    const factors = extractFormulaFactors(formula, context, 'mechanics_civil');
    expect(factors.length).toBeGreaterThanOrEqual(3);
    const names = factors.map((f) => f.name).join(' ');
    expect(names).toContain('弯矩');
    expect(names).toContain('抗弯截面系数');
    expect(names).toContain('许用正应力');
  });

  it('eliminates 5+ char spaced CJK runs, normalizes CJK OCR punctuation, and joins wrapped equations', () => {
    const noisy = [
      '--- 第 1 页 ---',
      '第 一 章 自 动 控 制 系 统 导 论',
      '闭 环 传 递 函 数 表 征 系 统 动 态 响 应,其 特 征 根 决 定 稳 定 性:当 极 点 位 于 左 半 平 面 时 系 统 稳 定。',
      'Φ(s) =',
      'G(s) / (1 + G(s)H(s))'
    ].join('\n');

    const { text, stats } = cleanExtractedText(noisy);
    expect(text).toContain('第一章自动控制系统导论');
    expect(text).toContain('闭环传递函数表征系统动态响应，其特征根决定稳定性：当极点位于左半平面时系统稳定。');
    expect(text).toContain('Φ(s) = G(s) / (1 + G(s)H(s))');
    expect(stats.substantivePages).toEqual([1]);
  });
});

describe('Page-by-Page Zero-Omission Textbook Reading & Synthesis', () => {
  it('reads a 24-page multi-chapter textbook page-by-page with 100% page coverage, zero omitted pages, formula factors, and synthesis', () => {
    const pages = [];
    for (let p = 1; p <= 24; p++) {
      const chapNum = Math.ceil(p / 6);
      const secIdx = ((p - 1) % 6) + 1;
      const chapHeader =
        (p - 1) % 6 === 0 ? `第${chapNum}章 自动控制核心理论专题${chapNum}\n` : '';
      const subHeading =
        secIdx % 2 === 1
          ? `${chapNum}.${Math.ceil(secIdx / 2)} 第${p}页系统响应核心定理\n`
          : `（${['一', '二', '三'][Math.floor(secIdx / 2) - 1] || '一'}）第${p}页定量判据分析\n`;

      pages.push(
        [
          `--- 第 ${p} 页 ---`,
          chapHeader + subHeading,
          `本页专属定理标识P${p}：闭环控制系统在第${p}页工况下的阻尼比 ζ 与无阻尼自然频率 ω_n 共同决定瞬态超调特性。`,
          `核心控制关系式为：Φ_${p}(s) = ω_n^2 / (s^2 + 2ζω_n s + ω_n^2)。`,
          `式中：ζ为系统阻尼比（无量纲）；ω_n为无阻尼自然频率（rad/s）；t_s为调节时间（s）。`,
          `适用前提注意：仅当线性定常系统特征方程全部特征根实部严格小于零时，第${p}页稳态误差公式方可成立，切忌在右半平面极点发散时盲目套用。`
        ].join('\n')
      );
    }

    const fullBookText = pages.join('\n\n');
    const result = analyzeDocumentLocally({
      rawText: fullBookText,
      fileName: '自动控制原理_全书24页精读测试.pdf',
      preferredDiscipline: 'electrical_control'
    });

    // 1. 100% 有效正文页覆盖率，零页面遗漏
    expect(result.coverageReport.substantivePages).toBe(24);
    expect(result.coverageReport.coveredPages).toBe(24);
    expect(result.coverageReport.coveragePercent).toBe(100);
    expect(result.outline.chapters.length).toBe(4);

    // 2. 逐页核查：P1..P24 每一页的专属定理标识「本页专属定理标识P{k}」都必须出现在输出讲义知识点中！
    const allOutputText = Object.values(result.detailsWithEvidence)
      .map((entry) => {
        const d = entry.detail;
        return `${d.synthesis} ${d.intro} ${(d.points || []).join(' ')} ${d.formula} ${d.mech} ${d.trap}`;
      })
      .join('\n');

    for (let p = 1; p <= 24; p++) {
      expect(allOutputText).toContain(`本页专属定理标识P${p}`);
    }

    // 3. 每章具备本章总结导读 (chapterSummary) 与页码范围 (pageSpan)
    for (const ch of result.outline.chapters) {
      expect(ch.chapterSummary.length).toBeGreaterThan(20);
      expect(ch.pageSpan).toMatch(/^第 \d+–\d+ 页$/);
    }

    // 4. 每节具备核心总结解读 (synthesis) 及相关公式因子 (formulaFactors)，且无任何乱码字符
    const detailList = Object.values(result.detailsWithEvidence).map((e) => e.detail);
    expect(detailList.length).toBeGreaterThanOrEqual(12);
    for (const det of detailList) {
      expect(det.synthesis.length).toBeGreaterThan(20);
      expect(det.formulaFactors.length).toBeGreaterThanOrEqual(2);
      expect(det.formula).not.toMatch(/[\uFFFD\uE000-\uF8FF]/);
    }
  });
});
