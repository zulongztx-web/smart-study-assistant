import { describe, it, expect } from 'vitest';
import { ensureCleanReadableText } from '../encodingGuard';
import {
  isCleanCompleteEquation,
  normalizeEquationToLatex,
  extractFormulaFactors
} from '../scientificFormulaPack';
import { analyzeDocumentLocally } from '../localAnalyzer';
import { buildExamBlueprint } from '../examWeighting';
import {
  mockGenerateExam,
  mockGenerateVariant,
  mockGradeShortAnswer,
  mockStreamTutorReply
} from '../../services/mockAi';

describe('截图 photo-1 / photo-2 / photo-3 全面回归测试：《水利工程经济》扫描教材去失真、精炼表述、自然命题与全本地引擎', () => {
  it('1. 扫描教材行内乱码与插图串入失真修复（#% P1000、P: 一 600 Te、一二二一上一了、忽略不| 计、40 S00、im 8 外、净10007 元现值、NPV<O）', () => {
    const rawCorrupted =
      '某项目两年建成，第一年#% P1000 万元 ,第二年投资 P: 一 600 Te 万元，第三年开始正常运行，正常运行期为一二二一上一了 25 年 ,正常运行期末固定资产余值忽略不| 计，运行期年效益 320 万元 ,年运行费 40 S00 万元，基准折现率 im 8 外，求该项目的净10007 元现值，判断项目是否可以接受。当 NPV<O 时，项目应拒绝。';

    const cleaned = ensureCleanReadableText(rawCorrupted);

    expect(cleaned).not.toContain('#%');
    expect(cleaned).not.toContain('P:');
    expect(cleaned).not.toContain('Te');
    expect(cleaned).not.toContain('一二二一上一');
    expect(cleaned).toContain('正常运行期为 25 年');
    expect(cleaned).toContain('忽略不计');
    expect(cleaned).not.toMatch(/S00/i);
    expect(cleaned).toContain('40 万元');
    expect(cleaned).toContain('i = 8%');
    expect(cleaned).not.toContain('im 8 外');
    expect(cleaned).toContain('求该项目的净现值');
    expect(cleaned).not.toContain('净10007');
    expect(cleaned).toContain('NPV < 0');
  });

  it('2. 残缺伪公式拦截与工程经济学符号因子词典精准匹配（拒绝 A = F[TH](2-10)、P = p[G - iA+] 及误判为截面积）', () => {
    expect(isCleanCompleteEquation('A = F[TH](2-10)')).toBe(false);
    expect(isCleanCompleteEquation('P = p[G - iA+]')).toBe(false);
    expect(normalizeEquationToLatex('F = P(1 + i)^n (2-1)')).not.toContain('(2-1)');

    const factors = extractFormulaFactors(
      '$A = P\\frac{i(1 + i)^n}{(1 + i)^n - 1}$',
      '2.8 等额多次支付公式 资金的时间价值 现值 终值 折现率',
      'general_engineering'
    );
    const factorA = factors.find((f) => f.symbol === 'A');
    expect(factorA).toBeDefined();
    expect(factorA.name).toContain('等额年值');
    expect(factorA.name).not.toContain('截面积');
  });

  it('3. 全链路解析《水利工程经济》多章扫描文本：剔除章末裸选择题/填空题节、消除重复节号与三连复读、自然生成五题型', () => {
    const econScannedBook = `--- 第 8 页 ---
第一章 绪论
1.1 水利工程项目的特点
水利工程项目一般具有投资规模大、建设周期长、综合效益显著以及受自然水文条件制约等基本特征。
开展技术经济分析必须兼顾国民经济全局效益与财务可持续运行能力。

--- 第 12 页 ---
1.3 水利工程经济发展回顾
我国水利建设历史悠久，早在先秦时期就十分重视灌溉渠系与防洪工程的投入产出效益权衡。
例如《史记》中记述，公元前 246 年，韩国派遣水工郑国劝说其西邻秦国动用大量国力去修建大型灌渠，以免东征韩国。
这说明当时人们已经认识到，修建大型渠道虽消耗大量人力物力，但可从中获取更为可观的经济效益和社会效益。
现代水利工程经济逐步形成了以动态折现分析、费用效益比选和不确定性风险评价为核心的完整方法体系。

--- 第 20 页 ---
第二章 资金的时间价值与复利计算公式
2.1 资金的时间价值
所谓资金的时间价值，是指一定数量的资金在生产或流通中可以增加新的价值，即资金的价值可以随时间不断地发生变化。
在工程经济分析中，不同时点发生的等额资金具有不同的经济价值，必须通过折现率折算至同一基准时点后才能进行等值比较与加减运算。

--- 第 28 页 ---
2.8 等额多次支付公式
在计息期内每期末等额发生年金流量时，可由等比级数求和推导出等额支付系列终值、偿债基金、现值与资金回收四组标准复利公式。
A = F[TH](2-10)
应用等额支付标准公式时，必须严格遵守期初投资发生在零时刻、第一笔等额年值发生在第一期末的标准时点约定。

--- 第 31 页 ---
2.10 等比多次支付公式
当各期现金流量按固定比率逐期递增或递减时，构成等比序列现金流模型，需区分递增率与折现率是否相等两种情形分别计算现值。
P = p[G - iA+]

--- 第 33 页 ---
2.12 填空题
1. 资金的时间价值，是指资金在〈 〉过程中随着时间的推移而产生的) 。
2. 生产和流通 ; 增值 B. 商品交易 ;价值C. 贸易 ;价值 D. 获取利润 ;效益2. 在工程经济分析中，利息是指投资者〈 〉。

--- 第 36 页 ---
第三章 工程项目经济效果评价指标
3.2 净现值法
经济评价指标有很多种类，本节介绍净现值、净年值、内部收益率、效益费用比和投资回收期五项主要指标及其计算评价方法。
净现值是指按设定的基准折现率，将项目计算期内各年的净现金流量折算到建设期初的现值代数和。
净现值是项目经济评价中一个很重要的评价指标，其计算公式为
(), 一一第 + 年项目的净现金流量zx- 一计算期“包括建设期、投产期和正常运行期）
一一基准折现率。
当 NPV >= 0 时，说明项目达到了基准收益率要求且具有超额收益，方案可行；当 NPV<O 时，项目应拒绝。
某项目两年建成，第一年#% P1000 万元 ,第二年投资 P: 一 600 Te 万元，第三年开始正常运行，正常运行期为一二二一上一了 25 年 ,正常运行期末固定资产余值忽略不| 计，运行期年效益 320 万元 ,年运行费 40 S00 万元，基准折现率 im 8 外，求该项目的净10007 元现值，判断项目是否可以接受。
解：现金流量图如图 3 1 所示。
该项目净现值大于零，因此可以接受。
限为 30 年，使用 30 年后固定资产余值 280 万元，工程每年经营成本 500 万元，年供水2000万元。

--- 第 45 页 ---
3.17 选择题
1. 资金的时间价值，是指资金在〈 〉过程中随着时间的推移而产生的) 。
A. 生产和流通 ; 增值 B. 商品交易 ;价值C. 贸易 ;价值 D. 获取利润 ;效益`;

    const res = analyzeDocumentLocally({
      rawText: econScannedBook,
      fileName: '水利工程经济（蔡守华主编）.pdf'
    });

    expect(res.outline.chapters.length).toBe(3);

    // 1. 章末裸习题节（2.12 填空题、3.17 选择题）已被彻底剔除
    const allNodeTitles = res.outline.chapters.flatMap((c) => c.nodes.map((n) => n.title));
    expect(allNodeTitles.some((t) => /选择题|填空题/.test(t))).toBe(false);

    // 2. 检查所有节点讲义：无啰嗦“深度解析/第N页核心考点”标签，无断裂公式图例，无例题三连复读，无串入“3.17 选择题”
    for (const entry of Object.values(res.detailsWithEvidence)) {
      const d = entry.detail;
      expect(d.synthesis).not.toContain('深度解析');
      expect(d.mech).not.toContain('3.17 选择题');
      expect(d.extensions.connections).not.toContain('3.17 选择题');

      for (const pt of d.points) {
        expect(pt).not.toContain('深度解析：');
        expect(pt).not.toMatch(/第\s*\d+\s*页核心考点/);
        expect(pt).not.toContain('(), 一一');
        expect(pt).not.toContain('一一基准折现率');
        expect(pt).not.toContain('如图 3 1 所示');
        expect(pt).not.toMatch(/其计算公式为$/);
        expect(pt).not.toContain('#%');
        expect(pt).not.toContain('〈');
      }

      // 定量判据与易错点绝不把具体算例应用题“某项目两年建成...”三连复读
      expect(d.formula).not.toContain('某项目两年建成');
      expect(d.trap).not.toContain('某项目两年建成');
      expect(d.formula).not.toContain('F[TH]');
      expect(d.formula).not.toContain('p[G - iA+]');
    }

    // 3. 检查全部练习题：题干不重复带节号标题（如「2.1 ...」「1.3 ...」），选项无裸空〈 〉、无史记轶事、无病句篡改、无截面积串科
    expect(res.practiceQuestions.length).toBeGreaterThanOrEqual(12);
    for (const q of res.practiceQuestions) {
      expect(q.q).not.toMatch(/「\d+\.\d+/);
      expect(q.q).not.toContain('F[TH]');
      expect(q.q).not.toContain('p[G - iA+]');
      expect(String(q.ans)).not.toContain('截面积');

      if (q.type === 'choice') {
        expect(q.opts.length).toBe(4);
        for (const opt of q.opts) {
          expect(opt).not.toContain('〈');
          expect(opt).not.toContain('〉');
          expect(opt).not.toMatch(/B\.\s*商品交易/);
          expect(opt).not.toContain('单调递减并趋于零新的价值');
          expect(opt).not.toContain('《史记》');
          expect(opt).not.toMatch(/^限为\s*30/);
        }
      }
    }
  });

  it('4. 全本地模拟组卷、变式题生成、智能批改与检索导师问答均零外部 AI 依赖高质运行', async () => {
    const sampleDoc = `--- 第 1 页 ---
第一章 资金时间价值
1.1 资金等值与复利计算
资金在生产与流通过程中随时间推移产生增值，不同时点的资金必须通过折现率折算至同一时点进行等值比较。
一次支付终值公式为 $F = P(1 + i)^n$，一年内计息次数大于 1 时实际利率恒大于名义利率。

--- 第 10 页 ---
第二章 经济评价方法
2.1 净现值与内部收益率
净现值是按基准折现率将计算期内各年净现金流量折算至期初的现值代数和。
当 $NPV \\ge 0$ 且 $IRR \\ge i_0$ 时独立项目在经济上可行，互斥方案比选应以净现值或差额投资内部收益率为准。`;

    const analyzed = analyzeDocumentLocally({
      rawText: sampleDoc,
      fileName: '工程经济学讲义.md'
    });
    const detailsMap = Object.fromEntries(
      Object.entries(analyzed.detailsWithEvidence).map(([id, v]) => [id, v.detail])
    );

    const blueprint = buildExamBlueprint(analyzed.outline, {}, [], {
      mode: 'standard',
      mcqCount: 4,
      calcCount: 2,
      shortCount: 2
    });

    const exam = await mockGenerateExam({
      docTitle: analyzed.docTitle,
      discipline: analyzed.discipline,
      blueprint,
      modeLabel: '标准全真模拟',
      detailsMap,
      practiceQuestions: analyzed.practiceQuestions
    });

    expect(exam.questions.mcq.length).toBeGreaterThanOrEqual(2);
    // 跨章分层抽题：第 1 章与第 2 章节点均被覆盖
    const coveredChaps = new Set(
      [...exam.questions.mcq, ...exam.questions.shortAnswer].map((q) =>
        String(q.nodeId || '').split('_')[0]
      )
    );
    expect(coveredChaps.size).toBe(2);

    // 本地主观题批改无水文词串入
    const sa = exam.questions.shortAnswer[0];
    const grade = await mockGradeShortAnswer({
      userAnswer: sa.referenceAnswer,
      keyScoringPoints: sa.keyScoringPoints,
      discipline: analyzed.discipline
    });
    expect(grade.score).toBeGreaterThanOrEqual(80);

    // 本地变式题生成自然无病句
    const firstMcq = exam.questions.mcq[0];
    const variant = await mockGenerateVariant({
      wrongItem: {
        id: 'w1',
        type: 'mcq',
        nodeId: firstMcq.nodeId,
        nodeTitle: firstMcq.nodeTitle,
        sourceQuestion: firstMcq
      },
      nodeDetail: detailsMap[firstMcq.nodeId],
      discipline: analyzed.discipline
    });
    expect(variant.options.length).toBe(4);
    expect(variant.question).not.toMatch(/「\d+\.\d+/);

    // 本地流式问答返回当前文档公式与要点
    const firstNode = analyzed.outline.chapters[0].nodes[0];
    const reply = await mockStreamTutorReply({
      nodeMeta: firstNode,
      detail: detailsMap[firstNode.nodeId],
      sourceChunks: analyzed.chunks,
      userMessage: '请解释本节核心公式与各参数的含义',
      discipline: analyzed.discipline
    });
    expect(reply).toContain('核心');
    expect(reply).not.toContain('超渗产流');
  });
});
