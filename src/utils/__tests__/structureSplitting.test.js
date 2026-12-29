import { describe, it, expect } from 'vitest';
import { analyzeDocumentLocally } from '../localAnalyzer';
import {
  detectDocumentHeadingProfile,
  isPrimarySectionHeadingLine,
  isValidTwoLevelNumericSection,
  isInternalSubHeadingLine
} from '../structureClassifier';
import { cleanExtractedText } from '../textCleaner';
import { injectPageBookmarksAtExactLines } from '../../services/fileParser';
import { extractStructuredPdfOutline } from '../../services/pdfOcrService';

const para = (topic, n = 6) =>
  Array.from(
    { length: n },
    (_, i) =>
      `${topic}第${i + 1}条结论：在稳定工况下，${topic}的响应量随输入参数线性变化，其比例系数由材料与几何条件共同决定，设计时须按规范取值并校核。`
  ).join('\n');

const nodesOf = (r) => r.outline.chapters.flatMap((c) => c.nodes);

describe('文档结构识别与切分：只在真实章/节边界切分', () => {
  it('小数+量词、月份区间、习题编号、三级编号都不是节标题', () => {
    expect(isValidTwoLevelNumericSection('3.5 倍均值')).toBe(false);
    expect(isValidTwoLevelNumericSection('1-3 月份降雨偏少')).toBe(false);
    expect(isValidTwoLevelNumericSection('2.1 某流域面积为 120 km2，求径流深')).toBe(false);
    expect(isValidTwoLevelNumericSection('1.1.1 基本概念')).toBe(false);
    expect(isValidTwoLevelNumericSection('1.2 系统数学模型')).toBe(true);
    expect(isValidTwoLevelNumericSection('2-2 The role of soil layer 包气带土层作用')).toBe(true);
  });

  it('一、/（一）/1.1.1 作为所属节的内部子项，不升格为节点', () => {
    const profile = detectDocumentHeadingProfile(
      ['第一章 绪论', '第一节 基本概念', '一、定义', '（一）分类', '第二节 基本原理'].join('\n')
    );
    expect(isPrimarySectionHeadingLine('第一节 基本概念', profile)).toBe(true);
    expect(isPrimarySectionHeadingLine('一、定义', profile)).toBe(false);
    expect(isInternalSubHeadingLine('（一）分类', profile)).toBe(true);
  });

  it('章内带「一、二、（一）」子项与第X节时，只按 章→节 切分', () => {
    const raw = [
      '第一章 结构静力学',
      '第一节 受力分析',
      '一、受力图',
      para('受力图'),
      '（一）约束反力',
      para('约束反力'),
      '二、平衡方程',
      para('平衡方程'),
      '第二节 内力计算',
      '一、轴力',
      para('轴力'),
      '二、弯矩',
      para('弯矩')
    ].join('\n');
    const r = analyzeDocumentLocally({ rawText: raw, fileName: '结构力学.txt', preferredDiscipline: 'auto' });
    expect(r.outline.chapters.length).toBe(1);
    expect(nodesOf(r).length).toBeLessThanOrEqual(3);
    expect(nodesOf(r).length).toBeGreaterThanOrEqual(2);
  });

  it('奇偶页重复页眉（带 OCR 尾巴）只保留一次，不产生重复节', () => {
    const pages = [];
    for (let p = 1; p <= 6; p++) {
      const header = p % 2 ? '第四节学习方法建议 LT EE ET RY' : '第四节 学习方法建议 oo';
      pages.push(
        [
          `--- 第 ${p} 页 ---`,
          p === 1 ? '第一章 绪论\n第四节 学习方法建议' : header,
          `第${p}页正文：学习本课程应先掌握基本概念，再通过例题理解公式的适用条件，最后以习题检验推导与计算能力。`
        ].join('\n')
      );
    }
    const { text } = cleanExtractedText(pages.join('\n\n'));
    const occurrences = text.split('\n').filter((l) => /^第四节/.test(l.trim())).length;
    expect(occurrences).toBe(1);
  });

  it('PPT 式 20 页短幻灯片聚合为少量完整专题，而非每页一节', () => {
    const slides = [];
    for (let i = 1; i <= 20; i++) {
      slides.push(`## 幻灯片主题${i}\n- 要点：主题${i}的核心结论是比例关系成立，适用于线弹性阶段。\n- 公式：σ = E ε，式中 σ 为应力，E 为弹性模量，ε 为应变。`);
    }
    const r = analyzeDocumentLocally({ rawText: slides.join('\n\n'), fileName: '材料力学课件.pptx', preferredDiscipline: 'auto' });
    expect(nodesOf(r).length).toBeLessThanOrEqual(6);
    expect(nodesOf(r).length).toBeGreaterThanOrEqual(1);
  });

  it('无任何标题的长文只产生少量规整大节，不出现大量空标题/关键词碎节', () => {
    const raw = Array.from({ length: 30 }, (_, i) => para(`专题${i + 1}`, 5)).join('\n\n');
    const r = analyzeDocumentLocally({ rawText: raw, fileName: '长文.txt', preferredDiscipline: 'auto' });
    const nodes = nodesOf(r);
    expect(nodes.length).toBeLessThanOrEqual(14);
    expect(nodes.every((n) => String(n.title || '').trim().length > 0)).toBe(true);
  });

  it('救援缺页不会生成「补充核心考点」碎节', () => {
    const raw = [
      '第一章 绪论',
      '第一节 基本概念',
      ...Array.from({ length: 5 }, (_, i) => `--- 第 ${i + 1} 页 ---\n${para(`概念${i + 1}`, 3)}`)
    ].join('\n');
    const r = analyzeDocumentLocally({ rawText: raw, fileName: 'x.txt', preferredDiscipline: 'auto' });
    expect(JSON.stringify(r.outline)).not.toContain('补充核心考点');
  });

  it('页内书签标记注入到匹配的标题行而不是页首', () => {
    const out = injectPageBookmarksAtExactLines(
      '页眉说明\n第二章 流域产流\n正文内容在此。',
      ['=== 书签章：第二章 流域产流 ===']
    );
    const lines = out.split('\n');
    expect(lines[0]).toBe('页眉说明');
    expect(lines[1]).toMatch(/书签章：第二章 流域产流/);
    expect(out).toContain('正文内容在此。');
  });

  it('扁平 PDF 书签（章 + 第X节 + 1.1.1）重构为 章→节 两级，三级碎目与习题被剔除', async () => {
    const pdf = {
      numPages: 120,
      getOutline: async () => [
        { title: '前言', dest: [1] },
        { title: '第一章 绪论', dest: [5] },
        { title: '第一节 研究对象', dest: [6] },
        { title: '1.1.1 基本概念', dest: [7] },
        { title: '第二节 研究方法', dest: [10] },
        { title: '习题', dest: [14] },
        { title: '第二章 静力学', dest: [20] },
        { title: '第一节 受力分析', dest: [21] },
        { title: '第二节 平衡条件', dest: [30] }
      ]
    };
    const outline = await extractStructuredPdfOutline(pdf);
    expect(outline.length).toBe(2);
    expect(outline[0].children.map((c) => c.title)).toEqual(['第一节 研究对象', '第二节 研究方法']);
    expect(outline[1].children.length).toBe(2);
  });
});
