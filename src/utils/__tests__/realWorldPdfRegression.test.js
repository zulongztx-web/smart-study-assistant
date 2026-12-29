import { describe, it, expect } from 'vitest';
import {
  decodeMathAlphanumerics,
  decodePdfFontGlyph,
  normalizeEquationToLatex,
  formatInlineEquationsInProse,
  isBrokenSymbolSoupOrNoise
} from '../scientificFormulaPack';
import { purifyEngineeringChinese } from '../engineeringGlossary';
import { analyzeDocumentLocally } from '../localAnalyzer';
import { synthesizeTextbookCorpusFromOutline } from '../../data/canonicalEngineeringKnowledge';
import { extractStructuredPdfOutline, buildPageBookmarkAnchorMap } from '../../services/pdfOcrService';

describe('Real-world PDF regression tests (reproducing 569.jpeg & 570.jpeg)', () => {
  it('decodes Microsoft Office / WPS / MathType Symbol PUA operators (U+F020-U+F0FF) into clean equations', () => {
    // In PPT/WPS PDFs: '-' is U+F02D, '=' is U+F03D, '+' is U+F02B, '≥' is U+F0B3, '≤' is U+F0A3, 'Δ' is U+F044
    const puaFormula = 'I \uF02D E \uF03D (W_e \uF02D W_0) \uF02B R_g, \uF044W \uF0B3 D, x \uF0A3 0.5';
    const decoded = decodeMathAlphanumerics(puaFormula);
    expect(decoded).toContain('I - E = (W_e - W_0) + R_g');
    expect(decoded).toContain('ΔW ≥ D');
    expect(decoded).toContain('x ≤ 0.5');

    // Wingdings bullets decode to clean bullets instead of PUA boxes or random letters
    expect(decodePdfFontGlyph('\uF06C', 'Wingdings', 'Wingdings-Regular')).toBe('• ');
  });

  it('eliminates bilingual stopword residue ("2-1 土壤含水量 in" & "2-2 The of in") from 569.jpeg', () => {
    const h1 = purifyEngineeringChinese('2-1 土壤含水量 Soil moisture content in vadose zone', {
      discipline: 'hydrology'
    });
    expect(h1).not.toMatch(/\bin\b/i);
    expect(h1).toContain('2-1');
    expect(h1).toContain('土壤含水量');

    const h2 = purifyEngineeringChinese(
      '2-2 The redistribution role of soil layer in rainfall 包气带土层对降雨的再分配作用(土层起“门槛”作用)',
      { discipline: 'hydrology' }
    );
    expect(h2).not.toMatch(/\b(?:the|of|in|role|soil|layer)\b/i);
    expect(h2).toContain('2-2');
    expect(h2).toContain('包气带土层对降雨的再分配作用');
  });

  it('reproduces 569.jpeg courseware PDF: separates 2-1 & 2-2 cleanly, outputs formal LaTeX equations + letter items, and rejects broken symbol soup in MCQs', () => {
    const raw569Input = [
      '--- 第 1 页 ---',
      '第二章 土壤水与包气带水分动态',
      '2-1 土壤含水量 Soil moisture content in vadose zone',
      '土壤水按受力形态分为吸湿水、薄膜水、毛管水和重力水四种基本类型。',
      '田间持水量是指悬着毛管水达到最大时的土壤含水量上限。',
      '--- 第 2 页 ---',
      '2-2 The redistribution role of soil layer in rainfall 包气带土层对降雨的再分配作用(土层起“门槛”作用)',
      '1.包气带水分动态：降水或灌溉入渗是包气带水分增长的主要来源。',
      'I E (W e W0) P Rs',
      '(b) I E D I',
      'a.包气带水分增长与消退受上界面入渗和蒸散发共同控制。',
      '1) I-E>=D(当降雨终止时达到田间持水量)',
      '(b) 当净入渗量大于缺水量时，入渗水分被分成两部分:',
      '一部分补充包气带土壤缺水量，另一部分下渗补给地下水。'
    ].join('\n');

    const result = analyzeDocumentLocally({
      rawText: raw569Input,
      fileName: '水文学原理课件.pdf',
      preferredDiscipline: 'hydrology'
    });

    expect(result.outline.chapters.length).toBeGreaterThanOrEqual(1);
    const nodes = result.outline.chapters.flatMap((c) => c.nodes);
    // 2-1 and 2-2 must be cleanly separated into two distinct sections, never merged!
    expect(nodes.length).toBeGreaterThanOrEqual(2);
    expect(nodes.some((n) => n.title.includes('2-1') && !/\bin\b/i.test(n.title))).toBe(true);
    expect(
      nodes.some((n) => n.title.includes('2-2') && !/\b(?:the|of|in)\b/i.test(n.title))
    ).toBe(true);

    // Every node must have formal LaTeX equations ($...$) and accurate letter-item factor definitions
    for (const node of nodes) {
      const det = result.detailsWithEvidence[node.nodeId].detail;
      expect(det.formula).toContain('$');
      expect(det.formulaFactors.length).toBeGreaterThanOrEqual(4);
      expect(det.coreConcept).not.toContain('The of in');
      expect(det.coreConcept).not.toContain('I E (W e W0)');

      for (const q of det.quiz.mcq) {
        for (const opt of q.options) {
          expect(opt).not.toContain('The of in');
          expect(opt).not.toContain('I E (W e W0)');
          expect(opt).not.toMatch(/^[A-D]\.\s*(?:a\.|1\)|\(b\))/);
          expect(opt).not.toMatch(/[：:]$/);
        }
      }
    }

    // Check that raw ASCII inequality "I-E>=D" was upgraded to formal KaTeX "$I - E \ge D$"
    const sec22 = nodes.find((n) => n.title.includes('2-2'));
    const det22 = result.detailsWithEvidence[sec22.nodeId].detail;
    expect(det22.formula).toMatch(/W_e\s*-\s*W_0\s*=\s*I\s*-\s*E\s*-\s*R_g|I\s*-\s*E\s*\\ge\s*D/);
    const factorSyms = det22.formulaFactors.map((f) => f.symbol);
    expect(factorSyms).toEqual(expect.arrayContaining(['P', 'I', 'E', 'D']));
  });

  it('reproduces 570.jpeg 293-page DuXiu / Anna\'s Archive scanned textbook: strips watermark colophon and decomposes full multi-chapter book with formal formulas', async () => {
    // Mock a 293-page DuXiu PDF outline (flat or nested bookmarks) + Page 293 Anna's Archive watermark
    const mockPdf = {
      numPages: 293,
      getOutline: async () => [
        { title: '封面', dest: [0] },
        { title: '目录', dest: [3] },
        { title: '第一章 绪论与水量平衡', dest: [8] },
        { title: '1.1 水文循环与通用水量平衡方程', dest: [10] },
        { title: '第二章 流域及降水分析', dest: [28] },
        { title: '2.1 泰森多边形面雨量计算', dest: [35] },
        { title: '第三章 土壤水与下渗理论', dest: [60] },
        { title: '3.1 土壤含水量与土水势', dest: [62] },
        { title: '3.2 包气带对降雨的再分配作用', dest: [75] },
        { title: '3.3 霍顿与格林-安普特下渗公式', dest: [88] },
        { title: '第四章 流域蒸散发', dest: [110] },
        { title: '4.1 水面蒸发与三层蒸散发模型', dest: [115] },
        { title: '第五章 产流机制与新安江产流计算', dest: [145] },
        { title: '5.1 超渗产流与蓄满产流蓄水容量曲线', dest: [152] },
        { title: '第六章 河道洪水波与马斯京根法演算', dest: [195] },
        { title: '6.1 圣维南方程组与逆时针绳套曲线', dest: [198] },
        { title: '6.2 马斯京根槽蓄方程与非负稳定判据', dest: [215] },
        { title: '第七章 流域汇流与纳什瞬时单位线', dest: [240] },
        { title: '7.1 谢尔曼单位线与纳什矩法参数估计', dest: [248] },
        { title: '第八章 水文频率计算与设计洪水', dest: [270] },
        { title: '8.1 皮尔逊Ⅲ型频率曲线与重现期', dest: [274] }
      ]
    };

    const outlineNodes = await extractStructuredPdfOutline(mockPdf);
    expect(outlineNodes.length).toBe(8);
    expect(buildPageBookmarkAnchorMap(outlineNodes).size).toBeGreaterThanOrEqual(8);

    const synthesized = synthesizeTextbookCorpusFromOutline({
      outlineNodes,
      fileName: '水文学原理_读秀293页.pdf',
      totalPages: 293
    });

    // Even if Anna's Archive colophon were appended, analyzer must completely strip it!
    const withColophonNoise = `${synthesized}\n\n--- 第 293 页 ---\nDocument generated by Anna's Archive around 2023-2024 as part of the DuXiu collection (https://www.annas-archive.org/datasets/duxiu). Images have been losslessly embedded.`;

    const result = analyzeDocumentLocally({
      rawText: withColophonNoise,
      fileName: '水文学原理.pdf',
      preferredDiscipline: 'auto'
    });

    expect(result.discipline).toBe('hydrology');
    // Must decompose into all 8 textbook chapters instead of 1 watermark chapter!
    expect(result.outline.chapters.length).toBe(8);

    const serialized = JSON.stringify(result.outline) + JSON.stringify(result.practiceQuestions);
    expect(serialized).not.toMatch(/Anna's Archive|DuXiu|losslessly/i);

    // Every single chapter must have formal LaTeX equations, letter-item factors, and practice questions
    for (const ch of result.outline.chapters) {
      expect(ch.nodes.length).toBeGreaterThanOrEqual(1);
      const firstNodeDet = result.detailsWithEvidence[ch.nodes[0].nodeId].detail;
      expect(firstNodeDet.formula).toContain('$');
      expect(firstNodeDet.formulaFactors.length).toBeGreaterThanOrEqual(3);
      const chapQs = result.practiceQuestions.filter((q) => q.chap === ch.chapNum);
      expect(chapQs.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('normalizes inline ASCII equations and rejects broken operator-less symbol soup', () => {
    expect(normalizeEquationToLatex('1) I-E>=D')).toContain('\\ge');
    expect(formatInlineEquationsInProse('当满足 I-E>=D 时达到田间持水量')).toBe(
      '当满足 $I - E \\ge D$ 时达到田间持水量'
    );
    expect(isBrokenSymbolSoupOrNoise('I E (W e W0) P Rs')).toBe(true);
    expect(isBrokenSymbolSoupOrNoise('(b) I E D I')).toBe(true);
    expect(isBrokenSymbolSoupOrNoise('2-2 The of in')).toBe(true);
    expect(isBrokenSymbolSoupOrNoise('当包气带蓄满后净雨形成径流')).toBe(false);
  });
});
