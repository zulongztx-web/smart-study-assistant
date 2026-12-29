import { describe, it, expect } from 'vitest';
import katex from 'katex';
import { normalizeEquationToLatex, isBrokenSymbolSoupOrNoise } from '../scientificFormulaPack';
import { analyzeDocumentLocally } from '../localAnalyzer';

describe('6392/6399 regressions: DSP and river dynamics', () => {
  it('DSP garbage equations render without KaTeX errors and fraction debris is rejected', () => {
    for (const raw of ["w_2^'(n-1)", "W 2 ()z = W 2' ()z z"]) {
      const tex = normalizeEquationToLatex(raw);
      expect(() => katex.renderToString(tex, { throwOnError: true })).not.toThrow();
    }
    expect(isBrokenSymbolSoupOrNoise('1-0.3 z 1-0.5 z')).toBe(true);
  });

  it('river dynamics chapter yields formulas, factors, derivation and many questions', () => {
    const text = [
      '第2章 泥沙的沉速',
      '2.1 泥沙沉降的不同形式',
      '泥沙颗粒在静水中沉降时，沉速 ω 与粒径 d、泥沙容重 γ_s、水的运动黏滞系数 ν 有关。',
      '当雷诺数小于0.5时，沉降属于层流区，采用斯托克斯公式。',
      '2.2 泥沙沉速公式',
      '张瑞瑾沉速公式综合考虑了层流、过渡区与紊流区的沉降规律，需要注意适用范围。',
      '第3章 泥沙的起动',
      '3.1 起动流速',
      '床面泥沙在水流作用下由静止转为运动的临界条件称为起动，起动流速与粒径有关。'
    ]
      .map((l) => l + '\n' + '泥沙运动与水流条件密切相关，需要分析沉速、起动流速与挟沙力之间的关系。'.repeat(6))
      .join('\n');
    const res = analyzeDocumentLocally({ rawText: text, fileName: '河流动力学.pdf' });
    const kws = (res.outline.chapters || []).flatMap((c) => c.nodes.flatMap((n) => n.sourceKeywords));
    expect(kws.some((k) => /的/.test(k))).toBe(false);
    const details = Object.values(res.detailsWithEvidence || res.details || {});
    expect(res.practiceQuestions?.length || res.questions?.length || 0).toBeGreaterThan(8);
    expect(details.length).toBeGreaterThan(0);
  });
});
