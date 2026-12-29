import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import katex from 'katex';
import { analyzeDocumentLocally } from '../localAnalyzer';
import { detectEngineeringDiscipline } from '../engineeringGlossary';
import {
  decodePdfFontGlyph,
  beautifyFormulaString,
  extractFormulaFactors,
  normalizeEquationToLatex,
  isCleanCompleteEquation
} from '../scientificFormulaPack';
import { cleanExtractedText } from '../textCleaner';
import { promoteSlideTitle } from '../../services/pdfPageQuality';
import { mergeParsedDocuments, reconstructPdfPageWithMeta } from '../../services/fileParser';
import {
  compactContextForLLM,
  buildOutlineDigestForLLM,
  packSectionBatches,
  normalizeAiSectionDetail
} from '../aiTokenOptimizer';
import {
  callLLMJson,
  optimizeFullWorkbenchWithAI,
  extractDocumentOutline,
  getAiTokenStats,
  resetAiTokenStats
} from '../../services/ai';

/**
 * 构造高度还原用户截图 图1.jpg / 图2.jpg 的 56 页单文件《第六章抽样分布_王文鹏》课件样本：
 * - 包含章首目录页（一次性列出全部小节标题，无正文）
 * - 高频出现 35+ 次“自由度”（旧版曾因此误判为机械工程！）
 * - 包含 MT Extra 省略号 'Λ'、MathType 错位括号 F x( i) / P X( ne = x_i )、换行截断句（“抽取了一个简\n单随机样本”“1250，”）
 * - 包含重复页眉与多页公式、核心概念
 */
function buildSamplingDistribution56PageFixture() {
  const pages = [];

  // 第 1 页：封面
  pages.push(`--- 第 1 页 ---
第六章 抽样分布
主讲教师：王文鹏
概率论与数理统计 · 统计推断基础`);

  // 第 2 页：本章目录页（议程页：列出全部小节标题但无实质正文，极易误污染 seenHeadingKeys）
  pages.push(`--- 第 2 页 ---
本章主要内容
一、开场白
二、总体与简单随机样本
三、样本分布与统计量
四、经验分布函数
五、三大抽样分布（卡方分布、t分布与F分布）
六、顺序统计量及其分布
七、本章小结`);

  // 第 3~5 页：开场白（含换行截断句与数字串）
  pages.push(`--- 第 3 页 ---
一、开场白
数理统计是研究如何有效地收集、整理和分析带有随机性的数据，并对所考察的随机现象作出统计推断方法的数学学科。
如果我们从随机变量 X 的总体中抽取了一个简
单随机样本 (X_1, X_2, Λ, X_n)，就可以根据已知观测数据来推断总体的未知分布与数字特征。`);

  pages.push(`--- 第 4 页 ---
一、开场白
例如某工厂测得一批电子元件的寿命观测值为 1250，
1252, 1248, 1260, 1255 小时，我们需要判断该批产品平均寿命是否达到设计标准。
总体分布往往含有未知参数 μ 与 σ^2，统计推断的核心任务就是通过样本构造合适的统计量。`);

  // 第 5~11 页：总体与简单随机样本
  for (let p = 5; p <= 11; p++) {
    pages.push(`--- 第 ${p} 页 ---
第六章 抽样分布
二、总体与简单随机样本
总体是指所研究对象的全体，其数量指标可用随机变量 X 及其分布函数 F(x) 来描述。
设 X_1, X_2, Λ, X_n 是来自总体 X 的样本，若它们相互独立且与总体 X 同分布（i.i.d.），则称 (X_1, X_2, Λ, X_n) 为容量为 n 的简单随机样本。
简单随机样本的联合分布函数为 F(x_1, x_2, Λ, x_n) = ∏_{i=1}^n F(x_i)。
第 ${p} 页补充说明：当总体为离散型时，样本联合分布律 P X( ne = x_i ) 与各边缘概率律乘积一致；当总体为连续型时，联合概率密度函数等于各边缘概率密度的乘积。`);
  }

  // 第 12~19 页：样本分布与常用统计量
  for (let p = 12; p <= 19; p++) {
    pages.push(`--- 第 ${p} 页 ---
第六章 抽样分布
三、样本分布与统计量
不含任何未知参数的样本函数 g(X_1, X_2, Λ, X_n) 称为统计量，统计量的概率分布称为抽样分布。
常用数字特征统计量包括样本均值 \\bar{X} = (1/n) ∑ X_i 与修正样本方差 S^2 = [1/(n-1)] ∑ (X_i - \\bar{X})^2。
样本均值是总体期望 μ 的无偏估计量，其方差为 D(\\bar{X}) = σ^2 / n；样本方差 S^2 的自由度为 n - 1，因为存在约束 ∑ (X_i - \\bar{X}) = 0 消耗了 1 个自由度。
第 ${p} 页推导：样本 k 阶原点矩 A_k 与样本 k 阶中心矩 B_k 均满足依概率收敛于总体对应矩的大数定律性质。`);
  }

  // 第 20~26 页：经验分布函数
  for (let p = 20; p <= 26; p++) {
    pages.push(`--- 第 ${p} 页 ---
第六章 抽样分布
四、经验分布函数
设 x_1, x_2, Λ, x_n 是来自总体 F(x) 的样本观测值，将其按升序排列得到有序样本 x_(1) <= x_(2) <= Λ <= x_(n)。
经验分布函数定义为 F_n(x) = (1/n) ∑ I(X_i <= x)，表示样本观测值中不超过 x 的频率。
格利文科-坎泰利定理（Glivenko-Cantelli 定理）表明，当样本容量 n 趋于无穷大时，经验分布函数 F_n(x) 以概率 1 一致收敛于总体理论分布函数 F(x)。
第 ${p} 页说明：在工程质量检验与水文频率分析中，经验分布函数提供了非参数估计总体分布 F x( i) 的核心依据。`);
  }

  // 第 27~42 页：三大抽样分布（故意大量重复出现“自由度”，测试防机械工程误判！）
  for (let p = 27; p <= 42; p++) {
    pages.push(`--- 第 ${p} 页 ---
第六章 抽样分布
五、三大抽样分布（卡方分布、t分布与F分布）
设 X_1, X_2, Λ, X_n 相互独立且均服从标准正态分布 N(0, 1)，则平方和 \\chi^2 = ∑ X_i^2 服从自由度为 n 的卡方分布，记作 \\chi^2(n)。
卡方分布的数学期望 E(\\chi^2) = n，方差 D(\\chi^2) = 2n，且满足可加性：自由度为 n_1 与自由度为 n_2 的独立卡方变量之和服从自由度为 n_1 + n_2 的卡方分布。
设 X ~ N(0, 1) 与 Y ~ \\chi^2(n) 相互独立，则随机变量 T = X / \\sqrt{Y / n} 服从自由度为 n 的 t 分布；当自由度 n 增大时，t 分布趋近标准正态分布。
设 U ~ \\chi^2(n_1) 与 V ~ \\chi^2(n_2) 相互独立，则 F = (U / n_1) / (V / n_2) 服从第一自由度为 n_1、第二自由度为 n_2 的 F 分布。
第 ${p} 页正态总体抽样定理（Cochran 定理）：样本均值 \\bar{X} 与样本方差 S^2 相互独立，且 (n-1)S^2 / σ^2 ~ \\chi^2(n-1)，其自由度为 n - 1。`);
  }

  // 第 43~54 页：顺序统计量及其分布（含 图2.jpg 类似的错位公式噪声测试）
  for (let p = 43; p <= 54; p++) {
    pages.push(`--- 第 ${p} 页 ---
第六章 抽样分布
六、顺序统计量及其分布
将简单随机样本 X_1, X_2, Λ, X_n 按大小次序排列为 X_(1) <= X_(2) <= Λ <= X_(n)，称 X_(k) 为第 k 个顺序统计量。
最大值顺序统计量 X_(n) 的分布函数为 F_{X_(n)}(x) = [F(x)]^n，最小值顺序统计量 X_(1) 的分布函数为 F_{X_(1)}(x) = 1 - [1 - F(x)]^n。
在极值统计与可靠性分析中，样本极差 R = X_(n) - X_(1) 与样本中位数均由顺序统计量构造，第 k 顺序统计量的概率密度函数由二项组合数与 F(x) 幂次联合确定。
第 ${p} 页注：若 PDF 抽取产生残片
xn) = PX(1
<= x_1, X_2 <= x_2)
不应被拼接成残缺公式，而规范公式 F_{max}(x) = [F(x)]^n 应被准确保留并正确标注因子释义。`);
  }

  // 第 55~56 页：本章小结
  pages.push(`--- 第 55 页 ---
七、本章小结
本章系统建立了总体、简单随机样本、统计量、经验分布函数、三大抽样分布（卡方分布、t分布、F分布）及顺序统计量的完整理论体系，为后续参数估计与假设检验奠定基础。`);
  pages.push(`--- 第 56 页 ---
七、本章小结
复习重点：熟练掌握正态总体下样本均值与样本方差的抽样分布定理、自由度计算规则以及极大极小顺序统计量分布函数推导。`);

  return pages.join('\n\n');
}

describe('截图 图1.jpg / 图2.jpg 全面回归测试：单文件精准切分、数理统计学科防误判与零公式乱码', () => {
  it('《第六章抽样分布_王文鹏》56页课件（高频出现35+次自由度）精准识别为数理统计而非机械工程，且零机械因子串台', () => {
    const raw = buildSamplingDistribution56PageFixture();
    const disc = detectEngineeringDiscipline(raw, '第六章抽样分布_王文鹏.pdf');
    expect(disc).toBe('math_statistics');

    const result = analyzeDocumentLocally({
      rawText: raw,
      fileName: '第六章抽样分布_王文鹏.pdf',
      sourcePageCount: 56
    });

    expect(result.discipline).toBe('math_statistics');
    // 章节标题应准确反映单章名称而非笼统“模块一核心理论精讲”
    expect(result.outline.chapters[0].chapterTitle).toMatch(/第六章|抽样分布/);
    expect(result.outline.chapters[0].chapterTitle).not.toContain('模块一核心理论精讲');

    // 目录页绝不能吞掉真实小节：应精准拆出多个实质知识点，而不是只剩“开场白 + 顺序统计量(续1~3) + 本章小结”
    const allNodes = result.outline.chapters.flatMap((c) => c.nodes);
    const titles = allNodes.map((n) => n.title);
    expect(allNodes.length).toBeGreaterThanOrEqual(5);
    expect(allNodes.length).toBeLessThanOrEqual(14);
    expect(titles.some((t) => /总体|随机样本/.test(t))).toBe(true);
    expect(titles.some((t) => /统计量|样本分布/.test(t))).toBe(true);
    expect(titles.some((t) => /经验分布/.test(t))).toBe(true);
    expect(titles.some((t) => /三大抽样分布|卡方|t分布/.test(t))).toBe(true);
    expect(titles.some((t) => /顺序统计量/.test(t))).toBe(true);
    // 绝不出现机械重复 “(续2)”“(续3)”
    expect(titles.filter((t) => /（续\d*）|\(续\d*\)/.test(t)).length).toBe(0);

    // 校验所有节点详情：无机械因子串台、无截断关键词、无截断残句、无未配对 $ 或 MT Extra 'Λ'
    const allDetails = Object.values(result.detailsWithEvidence).map((e) => e.detail);
    const fullSerialized = JSON.stringify(allDetails);
    expect(fullSerialized).not.toContain('平面机构自由度');
    expect(fullSerialized).not.toContain('活动构件数');
    expect(fullSerialized).not.toContain('机构传动比');
    expect(fullSerialized).not.toContain('当量动载荷');
    expect(fullSerialized).not.toContain('主轴转速');

    // 检查所有提取的关键词：绝不出现截断词首的残词（如“场白”“机现象”“计推断”“机变量”）
    const allKeywords = allNodes.flatMap((n) => n.sourceKeywords || []);
    for (const kw of allKeywords) {
      expect(kw).not.toMatch(/^(?:场白|机现象|计推断|机变量|已知观测数)$/);
    }

    // 检查每条公式都能被 KaTeX throwOnError=true 零报错渲染，且无孤立 $ 或 Λ
    for (const det of allDetails) {
      if (det.formula) {
        expect(det.formula).not.toContain('Λ');
        for (const line of det.formula.split('\n')) {
          const dollarCount = (line.match(/\$/g) || []).length;
          expect(dollarCount % 2).toBe(0);
          const mathBlocks = [...line.matchAll(/\$([^$]+)\$/g)].map((m) => m[1]);
          for (const expr of mathBlocks) {
            expect(() => katex.renderToString(expr, { throwOnError: true })).not.toThrow();
          }
        }
      }
      for (const pt of det.points || []) {
        // 换行截断句应已正确合并，不出现以“一个简。”或“1250，”结尾的残句
        expect(pt).not.toMatch(/一个简[。！？]?$/);
        expect(pt).not.toMatch(/1250[,，]$/);
      }
    }
  });

  it('真实机械工程教材依然准确识别为 mechanical，不会因移除裸“自由度”而失效', () => {
    const mechText = `第三章 平面机构的结构分析
平面机构由机架、原动件和从动件组成。构件之间通过运动副（低副与高副）相连。
平面机构自由度计算公式为 F = 3n - 2P_L - P_H，需注意复合铰链、局部自由度与虚约束。
第五章 渐开线齿轮机构：标准直齿圆柱齿轮啮合传动比 i = z_2 / z_1，分度圆压力角 20 度，避免根切的最少齿数 z_min = 17。
第九章 滚动轴承与过盈配合、间隙配合的尺寸公差选择。`;
    expect(detectEngineeringDiscipline(mechText, '机械原理.pdf')).toBe('mechanical');
  });

  it('MT Extra 与 Symbol 字体解码分离：MT Extra 的 L/K 解码为省略号而非 Λ，MathType 错位公式与不完整残片可被修复或过滤', () => {
    expect(decodePdfFontGlyph('L', 'MT-Extra')).toBe('⋯');
    expect(decodePdfFontGlyph('K', 'MTEXTRA')).toBe('…');
    expect(decodePdfFontGlyph('L', 'Symbol')).toBe('Λ');

    const fixedShift = normalizeEquationToLatex('F x( i) = P X( ne = x_i )');
    expect(fixedShift).toContain('F(x_i)');
    expect(fixedShift).toContain('P(X_{ne} = x_i)');
    expect(() => katex.renderToString(fixedShift, { throwOnError: true })).not.toThrow();

    const fixedEllipsis = beautifyFormulaString('X_1, X_2, Λ, X_n \\le x_n');
    expect(fixedEllipsis).not.toContain('Λ');
    expect(fixedEllipsis).toContain('\\cdots');

    // 条件概率中的 ASCII '|' 绝不能被错误拆成多条公式
    const condProb = beautifyFormulaString('P(A|B) = P(AB) / P(B)');
    expect(condProb.split('\n').length).toBe(1);
    expect(condProb).toContain('|');

    // 跨行残片与括号不配对的垃圾片段必须被 isCleanCompleteEquation 拒绝
    expect(isCleanCompleteEquation('xn) = PX(1')).toBe(false);
    expect(isCleanCompleteEquation('a = b\nc = d')).toBe(false);
    expect(isCleanCompleteEquation('i = 1')).toBe(false);
    expect(isCleanCompleteEquation('F_n(x) = \\frac{1}{n} \\sum I(X_i \\le x)')).toBe(true);

    // 数理统计语境下，公式含 F/n/i/P 时严禁输出机械因子释义
    const factors = extractFormulaFactors(
      'F(x_1, x_2) = P(X_1 \\le x_1, X_2 \\le x_2)',
      '简单随机样本与总体分布函数、自由度 n、卡方分布',
      'math_statistics'
    );
    const factorNames = factors.map((f) => f.name).join(' ');
    expect(factorNames).not.toContain('平面机构');
    expect(factorNames).not.toContain('传动比');
    expect(factorNames).not.toContain('主轴转速');
    expect(factorNames).not.toContain('动载荷');
  });

  it('PDF 字号视觉标题识别 + textCleaner 换行续接修复能保留完整句子并识别无编号大字号标题', () => {
    // 模拟带字号高度的 PDF 文本项（标题 24pt，正文 12pt）
    const meta = reconstructPdfPageWithMeta([
      { str: '经验分布函数及其收敛性', transform: [24, 0, 0, 24, 60, 720], width: 240, height: 24 },
      { str: '设样本观测值按升序排列，', transform: [12, 0, 0, 12, 60, 660], width: 180, height: 12 },
      { str: '经验分布函数一致收敛于总体分布函数。', transform: [12, 0, 0, 12, 60, 640], width: 220, height: 12 }
    ]);
    expect(meta.lineFonts[0]).toBe(24);
    const promoted = promoteSlideTitle(meta.text, new Set(), {
      lineFonts: meta.lineFonts,
      docBodyFontH: 12
    });
    expect(promoted.startsWith('## 经验分布函数及其收敛性')).toBe(true);

    // 换行截断句“抽取了一个简\n单随机样本”应自动无缝合并
    const cleaned = cleanExtractedText(
      '--- 第 1 页 ---\n如果我们从随机变量 X 的总体中抽取了一个简\n单随机样本，就可以据此开展统计推断。'
    );
    expect(cleaned.text).toContain('抽取了一个简单随机样本');
  });

  it('多文件合并分析也能精准按各份文档切分章节，不混乱也不塌缩', () => {
    const merged = mergeParsedDocuments([
      {
        fileName: '数理统计_第5章_大数定律与中心极限定理.pdf',
        pageCount: 12,
        text: `--- 第 1 页 ---
第五章 大数定律与中心极限定理
5.1 切比雪夫不等式与大数定律
切比雪夫不等式给出随机变量偏离期望的概率上界 P(|X - μ| >= ε) <= σ^2 / ε^2，由此可证切比雪夫大数定律与辛钦大数定律。
5.2 林德伯格-莱维中心极限定理
独立同分布且具有有限期望和方差的随机变量序列，其标准化样本均值依分布收敛于标准正态分布 N(0, 1)。`
      },
      {
        fileName: '数理统计_第6章_抽样分布.pdf',
        pageCount: 15,
        text: `--- 第 1 页 ---
第六章 抽样分布
6.1 总体与简单随机样本
总体用随机变量 X 描述，容量为 n 的简单随机样本满足独立同分布假设。
6.2 正态总体抽样分布定理
正态总体样本均值服从正态分布，修正样本方差经标准化后服从自由度为 n - 1 的卡方分布。`
      }
    ]);

    const analyzed = analyzeDocumentLocally({
      rawText: merged.mergedText,
      fileName: '数理统计合集',
      sourcePageCount: merged.totalPages
    });

    expect(analyzed.discipline).toBe('math_statistics');
    expect(analyzed.outline.chapters.length).toBe(2);
    expect(analyzed.outline.chapters[0].nodes.length).toBeGreaterThanOrEqual(2);
    expect(analyzed.outline.chapters[1].nodes.length).toBeGreaterThanOrEqual(2);
  });
});

describe('外接 AI 接口优化：Token 压缩、单次大纲摘要、批量合并精修、LRU 缓存与 Prompt Caching', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetAiTokenStats();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('compactContextForLLM 与 buildOutlineDigestForLLM 显著压缩输入长度并完整保留标题、定义与公式', () => {
    const noisy = [
      '=== 文档：第六章抽样分布.pdf ===',
      '--- 第 1 页 ---',
      '第六章 抽样分布',
      '样本均值定义：\\bar{X} = (1/n) ∑ X_i，这是完全重复的页眉噪声行需要自动去重。',
      '样本均值定义：\\bar{X} = (1/n) ∑ X_i，这是完全重复的页眉噪声行需要自动去重。',
      '--- 第 2 页 ---',
      '--- 第 3 页 ---',
      '卡方分布公式：\\chi^2 = ∑ X_i^2，自由度为 n，期望等于 n。'
    ].join('\n');

    const compact = compactContextForLLM(noisy, 600);
    expect(compact.length).toBeLessThan(noisy.length);
    expect(compact).not.toContain('=== 文档：');
    expect(compact).toContain('\\bar{X}');
    expect(compact).toContain('\\chi^2');
    // 重复行应被去重为 1 次
    expect(compact.match(/这是完全重复的页眉噪声行/g)?.length).toBe(1);

    const longRaw = buildSamplingDistribution56PageFixture();
    const digest = buildOutlineDigestForLLM(longRaw, 3200);
    expect(digest.length).toBeLessThanOrEqual(3200);
    expect(digest.length).toBeLessThan(longRaw.length * 0.35);
    expect(digest).toContain('★');
    expect(digest).toContain('总体与简单随机样本');
    expect(digest).toContain('顺序统计量及其分布');
  });

  it('packSectionBatches 按章分组打包并控制单批字数，normalizeAiSectionDetail 完整保留 formulaFactors 与 derivation', () => {
    const items = [
      { nodeMeta: { nodeId: 'm1_1', chapterId: 'c1', title: '1.1 A' }, contextText: 'a'.repeat(1200) },
      { nodeMeta: { nodeId: 'm1_2', chapterId: 'c1', title: '1.2 B' }, contextText: 'b'.repeat(1200) },
      { nodeMeta: { nodeId: 'm1_3', chapterId: 'c1', title: '1.3 C' }, contextText: 'c'.repeat(1200) },
      { nodeMeta: { nodeId: 'm2_1', chapterId: 'c2', title: '2.1 D' }, contextText: 'd'.repeat(1200) }
    ];
    const batches = packSectionBatches(items, 'balanced');
    expect(batches.length).toBe(2);
    expect(batches[0].length).toBe(3);
    expect(batches[1].length).toBe(1);

    const detail = normalizeAiSectionDetail({
      polished: {
        title: '1.2 卡方分布',
        tag: '核心必考',
        synthesis: '卡方分布刻画标准正态平方和的分布规律。',
        intro: '设 n 个独立标准正态变量平方和。',
        points: ['**定义**：$\\chi^2 = \\sum_{i=1}^n X_i^2$'],
        formula: '$\\chi^2 = \\sum_{i=1}^n X_i^2$',
        formulaFactors: [{ symbol: '\\chi^2', name: '卡方随机变量', unit: '无量纲' }],
        derivation: ['由标准正态分布特征函数出发推导可加性'],
        mech: '平方和消去符号，分布右偏。',
        trap: '注意修正样本方差自由度为 n-1 而非 n。'
      },
      nodeMeta: { nodeId: 'm1_2', title: '1.2 卡方分布' },
      discipline: 'math_statistics'
    });
    expect(detail.formulaFactors[0].name).toBe('卡方随机变量');
    expect(detail.derivation.length).toBe(1);
    expect(detail.synthesis).toContain('卡方分布');
    expect(detail.aiPolished).toBe(true);
  });

  it('callLLMJson 支持 LRU 缓存命中统计、剥离 <think> 推理标签，且 Anthropic 协议自动启用 ephemeral cache_control', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content: '<think>先检查数理统计术语</think>{"ok":true,"points":["**总体分布**：刻画随机变量规律"]}'
            }
          }
        ],
        usage: { prompt_tokens: 180, completion_tokens: 60, prompt_cache_hit_tokens: 120 }
      })
    }));
    globalThis.fetch = fetchMock;

    const openaiCfg = {
      activeProvider: 'deepseek',
      tokenMode: 'balanced',
      profiles: {
        deepseek: { baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-test-123', model: 'deepseek-chat' }
      }
    };

    const r1 = await callLLMJson({
      systemPrompt: '你是数理统计教授',
      userPrompt: '返回测试 JSON',
      apiConfig: openaiCfg,
      discipline: 'math_statistics'
    });
    expect(r1.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 相同请求命中本地 LRU 缓存，不重复发出网络请求
    const r2 = await callLLMJson({
      systemPrompt: '你是数理统计教授',
      userPrompt: '返回测试 JSON',
      apiConfig: openaiCfg,
      discipline: 'math_statistics'
    });
    expect(r2.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const stats = getAiTokenStats();
    expect(stats.calls).toBe(1);
    expect(stats.cacheHits).toBe(1);
    expect(stats.promptTokens).toBe(180);
    expect(stats.cachedTokens).toBe(120);
    expect(stats.savedTokensEstimate).toBeGreaterThan(0);

    // 验证 Anthropic 协议携带 cache_control: { type: 'ephemeral' }
    const claudeFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        content: [{ type: 'text', text: '{"ok":true}' }],
        usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 80 }
      })
    });
    globalThis.fetch = claudeFetch;
    await callLLMJson({
      systemPrompt: '你是教授',
      userPrompt: '验证缓存头',
      apiConfig: {
        activeProvider: 'anthropic',
        profiles: {
          anthropic: { baseUrl: 'https://api.anthropic.com/v1', apiKey: 'sk-ant-test', model: 'claude-3-7-sonnet-latest' }
        }
      },
      discipline: 'math_statistics',
      useCache: false
    });
    const sentBody = JSON.parse(claudeFetch.mock.calls[0][1].body);
    expect(Array.isArray(sentBody.system)).toBe(true);
    expect(sentBody.system[0].cache_control).toEqual({ type: 'ephemeral' });
  });

  it('optimizeFullWorkbenchWithAI 批量合并 6 节仅需 2 次调用并跳过已精修小节；extractDocumentOutline 单次摘要扫描并返回 verifiedDiscipline', async () => {
    const fetchMock = vi.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse(init.body);
      const userMsg = body.messages[1].content;
      // 判断是否为批量精修请求
      if (userMsg.includes('批量精修以下')) {
        const ids = [...userMsg.matchAll(/nodeId:\s*([a-zA-Z0-9_]+)/g)].map((m) => m[1]);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    sections: ids.map((id) => ({
                      nodeId: id,
                      title: `精修标题 ${id}`,
                      tag: '核心必考',
                      synthesis: '核心总结。',
                      intro: '导学。',
                      points: ['**定义**：严格贴合数理统计原文。'],
                      formula: '$\\bar{X} = \\frac{1}{n}\\sum X_i$',
                      formulaFactors: [{ symbol: '\\bar{X}', name: '样本均值', unit: '与总体同量纲' }],
                      derivation: ['求期望与方差'],
                      mech: '无偏性机理。',
                      trap: '分母为 n。'
                    }))
                  })
                }
              }
            ],
            usage: { prompt_tokens: 420, completion_tokens: 260 }
          })
        };
      }
      // 否则为大纲提取请求
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  discipline: 'math_statistics',
                  docTitle: '第六章 抽样分布',
                  summary: '系统介绍总体、样本分布、三大抽样分布与顺序统计量。',
                  chapters: [
                    {
                      chapterId: 'c1',
                      chapterTitle: '第六章 抽样分布',
                      nodes: [
                        { nodeId: 'm1_1', title: '1.1 总体与简单随机样本', brief: '总体与样本定义', sourceKeywords: ['总体', '简单随机样本'] },
                        { nodeId: 'm1_2', title: '1.2 三大抽样分布', brief: '卡方tF分布', sourceKeywords: ['卡方分布', 't分布', 'F分布'] }
                      ]
                    }
                  ]
                })
              }
            }
          ],
          usage: { prompt_tokens: 600, completion_tokens: 180 }
        })
      };
    });
    globalThis.fetch = fetchMock;

    const apiConfig = {
      activeProvider: 'deepseek',
      tokenMode: 'balanced',
      profiles: {
        deepseek: { baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-test-batch', model: 'deepseek-chat' }
      }
    };

    // 1. 56页长文档大纲提取：单次请求完成（不再分段发 5~10 次请求！）并校验返回 verifiedDiscipline
    const outline = await extractDocumentOutline({
      rawText: buildSamplingDistribution56PageFixture(),
      discipline: 'general_engineering',
      apiConfig
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(outline.verifiedDiscipline).toBe('math_statistics');
    expect(outline.chapters[0].nodes.length).toBe(2);

    // 2. 批量精修 6 个小节（其中 1 节已精修 -> 自动跳过，余 5 节按 3+2 打包为 2 次 API 请求！）
    fetchMock.mockClear();
    const doc = {
      title: '第六章 抽样分布',
      discipline: 'math_statistics',
      chunks: [{ chunkId: 'ch1', text: '总体与样本均值 \\bar{X} 及卡方分布自由度 n-1。', pageHint: '第1页' }],
      outline: {
        docTitle: '第六章 抽样分布',
        chapters: [
          {
            chapterId: 'c1',
            chapNum: 1,
            chapterTitle: '第六章 抽样分布',
            nodes: Array.from({ length: 6 }, (_, i) => ({
              nodeId: `m1_${i + 1}`,
              title: `1.${i + 1} 知识点${i + 1}`,
              brief: '简述',
              sourceKeywords: ['抽样分布']
            }))
          }
        ]
      }
    };
    const initialDetails = {
      m1_1: { nodeId: 'm1_1', title: '已精修节', aiPolished: true, points: ['已精修'] }
    };

    const optRes = await optimizeFullWorkbenchWithAI({
      doc,
      detailsMap: initialDetails,
      options: { polishSections: true, buildKeynotes: false, buildPractice: false },
      apiConfig
    });

    // 跳过 m1_1，剩余 5 节按 3+2 批处理 -> 严格只需 2 次 API 请求！
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(optRes.detailsMap.m1_1.title).toBe('已精修节');
    expect(optRes.detailsMap.m1_6.aiPolished).toBe(true);
    expect(optRes.detailsMap.m1_6.formulaFactors[0].name).toBe('样本均值');
  });
});
