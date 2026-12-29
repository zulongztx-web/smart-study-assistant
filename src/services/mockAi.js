/**
 * 离线高拟真教学智能引擎（无需 API Key 即可体验踩分点批改、流式苏格拉底答疑、变式题与加权模拟组卷）
 * 全流程严格遵循纯中文水文专业术语规范，杜绝中英混杂
 */

import { DEMO_VARIANTS, DEMO_DOC_ID } from '../data/demoData';
import { tokenize } from '../utils/chunker';
import { purifyEngineeringChinese, sanitizeEngineeringPayload } from '../utils/engineeringGlossary';
import { sanitizeWorkbenchPayload } from '../utils/hydroGlossary';
import {
  extractCleanTopicConcept,
  craftGrammarSafeCounterfactual,
  polishAcademicProposition
} from '../utils/questionSynthesizer';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function sanitizeByDiscipline(payload, discipline = 'general_engineering') {
  return discipline === 'hydrology'
    ? sanitizeWorkbenchPayload(payload)
    : sanitizeEngineeringPayload(payload, { discipline: discipline || 'general_engineering' });
}

/**
 * 启发式语义批改：对照标准踩分点动态分析用户输入，计算得分并生成诊断报告
 */
export async function mockGradeShortAnswer({
  question,
  referenceAnswer,
  keyScoringPoints = [],
  userAnswer,
  discipline = 'general_engineering'
}) {
  await sleep(320);

  const trimmed = String(userAnswer || '').trim();
  const points = keyScoringPoints.length
    ? keyScoringPoints
    : ['核心专业定义与理论意义准确', '控制方程或推导步骤完整', '适用边界与量纲单位无误'];

  if (trimmed.length < 8) {
    return {
      score: 20,
      verdict: '作答过于简略，尚未展开关键机理与踩分要点',
      matchedPoints: [],
      missedOrWrongPoints: points.map((pt) => ({
        point: pt,
        issue: '作答中未体现该核心采分点',
        correction: `建议围绕「${pt}」补充定量判据、标准公式或推导过程。`
      })),
      suggestion: '答题建议按“① 基本定义/控制方程 → ② 参数含义与适用前提 → ③ 判别结论”分条作答。'
    };
  }

  const userTokens = new Set(tokenize(trimmed));
  const matchedPoints = [];
  const missedOrWrongPoints = [];

  for (const pt of points) {
    const ptTokens = tokenize(pt).filter((t) => t.length >= 2);
    const hitTokens = ptTokens.filter((t) => userTokens.has(t));
    const ratio = ptTokens.length > 0 ? hitTokens.length / ptTokens.length : 0;

    if (ratio >= 0.22 || hitTokens.length >= 2) {
      matchedPoints.push({
        point: pt,
        evidence: `准确命中了「${hitTokens.slice(0, 3).join('、')}」等核心术语表述`
      });
    } else {
      missedOrWrongPoints.push({
        point: pt,
        issue: '尚未明确展开该采分点，或缺少定量判据',
        correction: `对照标准答案补齐：${pt}。`
      });
    }
  }

  const hitRatio = matchedPoints.length / points.length;
  const lengthBonus = Math.min(10, Math.floor(trimmed.length / 22));
  let score = Math.round(hitRatio * 84 + lengthBonus + (matchedPoints.length > 0 ? 6 : 15));
  if (matchedPoints.length === points.length && trimmed.length >= 42) {
    score = Math.min(96, Math.max(88, score));
  } else if (matchedPoints.length === 0) {
    score = Math.min(52, Math.max(35, score));
  } else {
    score = Math.min(86, Math.max(45, score));
  }

  let verdict = '逻辑严密，核心采分点与专业术语均已准确命中';
  if (score < 60) verdict = '理解存在偏差，遗漏了多个关键判据或公式步骤';
  else if (score < 80) verdict = '抓住了主干概念，但仍有边界条件或定量步骤遗漏';
  else if (score < 90) verdict = '整体把握扎实，细化公式符号与单位表述即可拿满分';

  const suggestion =
    missedOrWrongPoints.length > 0
      ? `优先补齐「${missedOrWrongPoints[0].point}」，并在卷面上显式写出控制公式及单位。`
      : '你的推导链条非常完整！可进一步结合重难点对比表横向辨析相邻概念的异同。';

  return sanitizeByDiscipline(
    {
      score,
      verdict,
      matchedPoints,
      missedOrWrongPoints,
      suggestion,
      _mock: true,
      _question: question,
      _ref: referenceAnswer
    },
    discipline
  );
}

/**
 * 本地零依赖流式随堂追问与定向精析（结合检索到的原文切片、公式因子与易错边界即时作答）
 */
export async function mockStreamTutorReply({
  userMessage,
  nodeMeta,
  sourceChunks = [],
  detail,
  wrongContext = [],
  discipline = 'general_engineering',
  onChunk,
  signal
}) {
  const purify = (s) => purifyEngineeringChinese(String(s || ''), { discipline });
  const q = purify(userMessage);
  const concept = extractCleanTopicConcept(nodeMeta?.title, nodeMeta?.sourceKeywords);
  const hasWrong = wrongContext.length > 0;
  const kws = (nodeMeta?.sourceKeywords || []).slice(0, 4).join('、') || concept;
  const primaryChunk = sourceChunks?.[0];
  const sourceExcerpt = purify(
    primaryChunk?.text
      ? primaryChunk.text
          .replace(/^---\s*第\s*\d+\s*页\s*---$/gm, '')
          .replace(/\n+/g, ' ')
          .trim()
          .slice(0, 180)
      : nodeMeta?.brief || ''
  );
  const pageTag = primaryChunk?.pageHint ? `（原文依据：${primaryChunk.pageHint}）` : '';
  const mechText = detail?.mech || detail?.keyDifficulties?.[0]?.explanation || sourceExcerpt;
  const trapText = detail?.trap || detail?.keyDifficulties?.[1]?.explanation || '注意核查适用边界条件与量纲一致性。';
  const factorLines = (detail?.formulaFactors || [])
    .slice(0, 5)
    .map((f) => `$${f.symbol}$：${f.name}${f.unit ? `（${f.unit}）` : ''}`)
    .join('；');

  let reply = '';

  if (q.includes('错') || q.includes('复盘') || q.includes('陷阱') || q.includes('易错')) {
    reply = hasWrong
      ? `针对你在 **${concept}** 相关题目中的薄弱点：\n\n> ${purify(wrongContext[0])}\n\n**本地靶向复盘${pageTag}**：\n- **核心机理还原**：${mechText}\n- **高频失分边界**：${trapText}\n\n**自检提示**：审题时优先核对 **${kws}** 的成立前提与参数符号定义。`
      : `围绕 **${concept}** 的高频易错边界梳理如下${pageTag}：\n\n- **核心原理支撑**：${mechText}\n- **考场必防误区**：${trapText}\n${detail?.formula ? `- **关联定量判据**：\n${detail.formula}\n` : ''}\n**思考自检**：若关键控制条件越过临界阈值，上述结论会发生怎样的定性转折？`;
  } else if (q.includes('公式') || q.includes('计算') || q.includes('单位') || q.includes('推导') || q.includes('参数')) {
    const derivBlock =
      Array.isArray(detail?.derivation) && detail.derivation.length > 0
        ? `\n- **推导与求解步骤**：\n${detail.derivation.map((d, i) => `  ${i + 1}. ${d}`).join('\n')}`
        : '';
    reply = `为你本地拆解 **${concept}** 的公式与定量要点${pageTag}：\n\n- **核心公式与判据**：\n${
      detail?.formula || '请重点对照本节主控关系式与定量阈值判据。'
    }${factorLines ? `\n- **参量释义与单位**：${factorLines}` : ''}${derivBlock}\n- **计算防错要点**：${trapText}`;
  } else {
    const extraPts = (detail?.points || []).slice(0, 3).map((p) => `- ${p}`).join('\n');
    reply = `结合教材原文${pageTag}，为你本地解析「${q.slice(0, 36) || concept}」：\n\n> ${
      detail?.intro || sourceExcerpt
    }\n\n${extraPts ? `**核心要点提炼**：\n${extraPts}\n\n` : ''}1. **核心机制**：${mechText}\n2. **适用前提与易错点**：${trapText}${
      detail?.formula ? `\n3. **关联公式**：${detail.formula.split('\n')[0]}` : ''
    }\n\n可继续追问**公式推导**、**易错辨析**，或按需连接外部 AI 接口获取拓展延伸。`;
  }

  let acc = '';
  const step = 8;
  for (let i = 0; i < reply.length; i += step) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const piece = reply.slice(i, i + step);
    acc += piece;
    onChunk?.(piece, acc);
    await sleep(10);
  }
  return acc;
}

/**
 * 错题举一反三变式题生成（100% 本地语法安全构造，零章节号啰嗦复读）
 */
export async function mockGenerateVariant({ wrongItem, discipline = 'general_engineering' }) {
  await sleep(260);
  const existingCount = wrongItem.variants?.length || 0;
  const presets = wrongItem.docId === DEMO_DOC_ID ? DEMO_VARIANTS[wrongItem.sourceId] : null;

  if (presets && presets.length > 0 && (wrongItem.type === 'mcq' || wrongItem.type === 'choice')) {
    const pick = presets[existingCount % presets.length];
    return sanitizeByDiscipline(
      {
        ...pick,
        type: 'mcq',
        id: `var_${Date.now()}`
      },
      discipline
    );
  }

  const concept = extractCleanTopicConcept(wrongItem.nodeTitle);
  const origQ = wrongItem.sourceQuestion || {};
  const optsList = origQ.options || origQ.opts || [];
  const cIdx = origQ.correctIndex ?? origQ.ans ?? 0;
  const rawCorrect = optsList[cIdx] ? String(optsList[cIdx]).replace(/^[A-D]\.\s*/, '') : '';
  const cleanCorrect =
    polishAcademicProposition(rawCorrect, 82) ||
    `分析${concept}时须严格核查基本成立前提、判别阈值与参数量纲一致性`;
  const mutatedWrong =
    craftGrammarSafeCounterfactual(cleanCorrect) ||
    `${concept}的定量结论与控制参数取值无关，可直接按静态数值线性外推`;

  if (wrongItem.type === 'mcq' || wrongItem.type === 'choice') {
    const correctIndex = (existingCount + 1) % 4;
    const pool = [
      mutatedWrong,
      `应用${concept}时无需检验边界条件，简化关系式在任意极端非线性状态下恒成立`,
      `当主导控制参数跨越临界值时，${concept}的判别方向不会发生任何变化`
    ];
    let wPtr = 0;
    const letters = ['A', 'B', 'C', 'D'];
    const options = letters.map(
      (L, slot) => `${L}. ${slot === correctIndex ? cleanCorrect : pool[wPtr++]}`
    );
    return sanitizeByDiscipline(
      {
        id: `var_${Date.now()}`,
        type: 'mcq',
        targetedWeakness: `${concept}核心判据与边界辨析`,
        question: `【变式巩固】下列关于${concept}原理与适用条件的判断，正确的是：`,
        options,
        correctIndex,
        explanation: `正确选项为 ${letters[correctIndex]}：准确把握了${concept}的核心规律与成立前提；其余选项存在趋势反转或忽略适用边界的典型误区。`
      },
      discipline
    );
  }

  return sanitizeByDiscipline(
    {
      id: `var_${Date.now()}`,
      type: 'shortAnswer',
      targetedWeakness: `${concept}关键采分点强化`,
      question: `【变式简答】结合${concept}的核心原理，说明当主导控制参数发生变化时系统响应或评价指标的变化规律，并指出实际应用中的常见误区。`,
      referenceAnswer:
        origQ.referenceAnswer ||
        origQ.ans ||
        `① 核心定义与关系：明确界定${concept}的本质与控制方程；\n② 参数影响规律：阐明主导参量变化时指标或系统响应的变化方向；\n③ 适用边界：校核基本假设条件与单位一致性。`,
      keyScoringPoints:
        origQ.keyScoringPoints ||
        origQ.points || [
          `准确表述${concept}的核心定义或主控关系`,
          '阐明关键参数变化引起的影响方向',
          '指出适用前提条件与防错要点'
        ]
    },
    discipline
  );
}

/**
 * 综合模拟卷生成（内置《水文学原理》精品题池 + 任意上传文档跨章均衡分层动态组卷）
 */
export async function mockGenerateExam({
  docTitle,
  discipline = 'general_engineering',
  blueprint,
  modeLabel,
  detailsMap,
  practiceQuestions = [],
  isDemoDoc = false
}) {
  await sleep(350);

  const isBuiltinHydro = Boolean(isDemoDoc);

  if (!isBuiltinHydro) {
    const { mcqCount, calcCount, shortCount, scoring } = blueprint;
    const nodes = blueprint.rankedNodes || [];
    const mcqs = [];
    const seenQText = new Set();

    // 按章节轮转分层抽题（Round-Robin），杜绝同一小节连续抽多题导致前几章刷屏！
    const docChoices = practiceQuestions.filter((q) => q.type === 'choice');
    const byChap = new Map();
    for (const cq of docChoices) {
      const k = cq.chap || 1;
      if (!byChap.has(k)) byChap.set(k, []);
      byChap.get(k).push(cq);
    }
    const chapBuckets = Array.from(byChap.values());
    for (let round = 0; round < 6 && mcqs.length < mcqCount; round++) {
      let addedInRound = false;
      for (const bucket of chapBuckets) {
        if (mcqs.length >= mcqCount) break;
        const cq = bucket[round];
        if (!cq || seenQText.has(cq.q)) continue;
        seenQText.add(cq.q);
        addedInRound = true;
        mcqs.push({
          id: `exam_mcq_${mcqs.length + 1}`,
          nodeId: cq.nodeId || nodes[0]?.nodeId,
          nodeTitle: cq.tag || '核心考点',
          points: scoring.perMcq,
          question: cq.q,
          options: cq.opts,
          correctIndex: cq.ans,
          explanation: cq.exp
        });
      }
      if (!addedInRound) break;
    }

    for (let round = 0; round < 3 && mcqs.length < mcqCount; round++) {
      for (const n of nodes) {
        if (mcqs.length >= mcqCount) break;
        const list = detailsMap?.[n.nodeId]?.quiz?.mcq || [];
        const pick = list[round];
        if (pick && !seenQText.has(pick.question)) {
          seenQText.add(pick.question);
          mcqs.push({
            ...pick,
            id: `exam_mcq_${mcqs.length + 1}`,
            nodeId: n.nodeId,
            nodeTitle: n.title,
            points: scoring.perMcq
          });
        }
      }
    }

    // 计算题同样跨章分层抽取
    const allCalcs = practiceQuestions.filter((q) => q.type === 'calc');
    const calcByChap = new Map();
    for (const kq of allCalcs) {
      const ck = kq.chap || 1;
      if (!calcByChap.has(ck)) calcByChap.set(ck, []);
      calcByChap.get(ck).push(kq);
    }
    const pickedCalcs = [];
    const calcBuckets = Array.from(calcByChap.values());
    for (let r = 0; r < 3 && pickedCalcs.length < calcCount; r++) {
      for (const b of calcBuckets) {
        if (pickedCalcs.length >= calcCount) break;
        if (b[r]) pickedCalcs.push(b[r]);
      }
    }
    const calculations = pickedCalcs.map((cq, idx) => ({
      id: `exam_calc_${idx + 1}`,
      nodeId: cq.nodeId || nodes[0]?.nodeId,
      nodeTitle: cq.tag || '综合计算',
      points: scoring.calcPoints[idx] ?? 20,
      question: cq.q,
      referenceAnswer: cq.ans,
      keyScoringPoints: cq.points || ['列出正确公式并注明参量含义', '分步推导/代入准确', '判别结论与单位无误']
    }));

    const actualUsed =
      mcqs.reduce((s, q) => s + q.points, 0) + calculations.reduce((s, q) => s + q.points, 0);
    const remaining = Math.max(10, 100 - actualUsed);
    const targetShortCount = Math.max(1, shortCount + (calcCount - calculations.length));
    // 简答题优先挑选不同章节的高权重节点
    const chosenSubjNodes = [];
    const usedChapIds = new Set();
    for (const n of nodes) {
      if (chosenSubjNodes.length >= targetShortCount) break;
      if (!usedChapIds.has(n.chapterId)) {
        usedChapIds.add(n.chapterId);
        chosenSubjNodes.push(n);
      }
    }
    for (const n of nodes) {
      if (chosenSubjNodes.length >= targetShortCount) break;
      if (!chosenSubjNodes.includes(n)) chosenSubjNodes.push(n);
    }

    const baseSubj = Math.floor(remaining / Math.max(1, chosenSubjNodes.length));
    const extra = remaining - baseSubj * chosenSubjNodes.length;

    const shortAnswers = chosenSubjNodes.map((n, idx) => {
      const sa = detailsMap?.[n.nodeId]?.quiz?.shortAnswer;
      const concept = extractCleanTopicConcept(n.title, n.sourceKeywords);
      const pts = baseSubj + (idx < extra ? 1 : 0);
      return {
        id: `exam_sa_${idx + 1}`,
        nodeId: n.nodeId,
        nodeTitle: n.title,
        points: pts,
        question: sa?.question || `简述${concept}的核心原理、主要控制条件及应用中的常见误区。`,
        referenceAnswer: sa?.referenceAnswer || n.brief || '',
        keyScoringPoints: sa?.keyScoringPoints || [
          `准确表述${concept}的核心定义`,
          '完整阐明机理与主控定量关系',
          '指出适用前提及易错注意事项'
        ]
      };
    });

    return sanitizeByDiscipline(
      {
        title: `${docTitle || '专业课程'} · ${modeLabel}期末模拟卷`,
        subtitle: `共 ${mcqs.length + calculations.length + shortAnswers.length} 题（满分 100 分），已跨章节分层抽样并结合考点权重智能组卷`,
        questions: {
          mcq: mcqs,
          calculation: calculations,
          shortAnswer: shortAnswers
        }
      },
      discipline
    );
  }

  // 内置《水文学原理（第2版）》高仿真期末试卷池
  const mcqPool = [
    {
      nodeId: 'm1_3',
      nodeTitle: '1.3 蓄满产流机制与变源面积理论',
      question: '关于超渗产流与蓄满产流机制的对比，下列叙述中错误的是：',
      options: [
        'A. 超渗产流受瞬时雨强与下渗能力控制，蓄满产流受累积净雨与包气带缺水量控制',
        'B. 蓄满产流多见于植被茂密、表土透水性强的湿润与半湿润地区',
        'C. 蓄满产流一旦包气带达到田间持水量，后续净雨将 100% 全部转化为坡面地面径流',
        'D. 蓄满产流过程中产流面积随降雨由河谷近岸向山坡分水岭动态扩展'
      ],
      correctIndex: 2,
      explanation: '蓄满后后续净雨 100% 转化为总径流（包含地面径流、壤中流、地下径流三种水源），而非全部形成坡面地面径流。'
    },
    {
      nodeId: 'm2_3',
      nodeTitle: '2.3 新安江蓄水容量分配曲线与分段产流计算',
      question: '在新安江抛物线型蓄水容量分配曲线中，方次指数 $B$ 越大表明该流域包气带蓄水容量的空间分布：',
      options: [
        'A. 越趋于全流域均匀一致',
        'B. 空间分布越不均匀，单点最大蓄水容量与流域均值之比 $(1+B)$ 越大',
        'C. 全流域平均蓄水容量恒等于零',
        'D. 不发生局部面积蓄满产流现象'
      ],
      correctIndex: 1,
      explanation: '$B=0$ 时全流域均匀一致；$B$ 越大，$W\'_{mm} = (1+B)W_m$ 越大，浅土区与深土区蓄水容量差异越悬殊。'
    },
    {
      nodeId: 'm3_2',
      nodeTitle: '3.2 运动波、扩散波与动力波简化对比',
      question: '在圣维南动量方程中，促使天然平原河道洪水波沿程发生“洪峰坦化削减”并能反映下游回水顶托的最关键力学项是：',
      options: [
        'A. 河底纵坡重力项 $S_0$',
        'B. 水深沿程变化引起的压力梯度项 $\\partial h / \\partial x$',
        'C. 局部惯性项 $\\frac{1}{g}\\frac{\\partial v}{\\partial t}$',
        'D. 河床糙率常数项'
      ],
      correctIndex: 1,
      explanation: '运动波略去压力梯度项后仅平移无坦化；扩散波保留压力梯度项 $\\partial h / \\partial x$ 即可同时模拟洪峰坦化与下游回水顶托。'
    },
    {
      nodeId: 'm3_4',
      nodeTitle: '3.4 水位—流量绳套曲线与特征峰序',
      question: '单峰洪水波通过天然顺直河道某固定断面时，各水力要素峰值的先后出现顺序严格为：',
      options: [
        'A. 最高水位 → 最大流量 → 最大流速',
        'B. 最大流量 → 最高水位 → 最大流速',
        'C. 最大比降与最大流速 → 最大流量 → 最高水位',
        'D. 最大流速、最大流量、最高水位三者同时出现'
      ],
      correctIndex: 2,
      explanation: '受洪水涨落附加水面比降影响，断面峰值严格遵循“最大比降（最大流速）→ 最大流量 → 最高水位”次序。'
    },
    {
      nodeId: 'm4_2',
      nodeTitle: '4.2 马斯京根法三系数推导、稳定性条件与参数率定',
      question: '某河段马斯京根参数为蓄量常数 $K = 10\\text{ h}$、流量比重因子 $x = 0.20$，为保证系数非负与演算稳定，时段长 $\\Delta t$ 应满足：',
      options: [
        'A. $2\\text{ h} \\le \\Delta t \\le 10\\text{ h}$',
        'B. $4\\text{ h} \\le \\Delta t \\le 16\\text{ h}$',
        'C. $5\\text{ h} \\le \\Delta t \\le 20\\text{ h}$',
        'D. $\\Delta t \\ge 16\\text{ h}$'
      ],
      correctIndex: 1,
      explanation: '由 $2Kx \\le \\Delta t \\le 2K(1-x)$ 得 $2 \\times 10 \\times 0.20 = 4\\text{ h}$，$2 \\times 10 \\times 0.80 = 16\\text{ h}$。'
    },
    {
      nodeId: 'm5_3',
      nodeTitle: '5.3 瞬时单位线与纳什串联线性水库模型矩法求参',
      question: '已知某流域纳什瞬时单位线参数为串联水库数 $n = 3$、蓄泄系数 $K = 4\\text{ h}$，则流域滞时 $M_1$ 与峰现时间 $t_p$ 分别为：',
      options: [
        'A. $12\\text{ h}$ 与 $12\\text{ h}$',
        'B. $12\\text{ h}$ 与 $8\\text{ h}$',
        'C. $7\\text{ h}$ 与 $12\\text{ h}$',
        'D. $8\\text{ h}$ 与 $4\\text{ h}$'
      ],
      correctIndex: 1,
      explanation: '流域滞时 $M_1 = nK = 3 \\times 4 = 12\\text{ h}$，峰现时间 $t_p = (n-1)K = (3-1) \\times 4 = 8\\text{ h}$。'
    }
  ];

  const calcPool = [
    {
      nodeId: 'm2_3',
      nodeTitle: '2.3 新安江蓄水容量分配曲线与分段产流计算',
      question:
        '某湿润流域采用新安江抛物线型蓄水容量分配曲线计算次洪产流。已知流域平均蓄水容量 $W_m = 120\\text{ mm}$，蓄水容量分配指数 $B = 0.2$，降雨前流域初始平均蓄水量 $W_0 = 83.52\\text{ mm}$。第一时段降水量 $P_1 = 30\\text{ mm}$、蒸散发 $E_1 = 1.2\\text{ mm}$；第二时段紧接降特大暴雨 $P_2 = 65\\text{ mm}$、$E_2 = 0\\text{ mm}$。求：（1）单点最大蓄水容量 $W\'_{mm}$ 及初态纵坐标 $A$；（2）第一时段产流量 $R_1$ 与时段末蓄水量 $W_1$；（3）第二时段产流量 $R_2$。',
      referenceAnswer:
        '（1）单点最大蓄水容量 $W\'_{mm} = (1+B)W_m = 1.2 \\times 120 = 144\\text{ mm}$。\n由 $1 - W_0/W_m = 1 - 83.52/120 = 0.304$，开 $1+B=1.2$ 次方验证 $(1 - 86.4/144)^{1.2} = 0.4^{1.2} \\approx 0.333$，严格反解 $A = 144 \\times (1 - 0.304^{1/1.2}) \\approx 90.5\\text{ mm}$。\n（2）第一时段净雨 $PE_1 = 30 - 1.2 = 28.8\\text{ mm}$。判别 $A + PE_1 = 90.5 + 28.8 = 119.3\\text{ mm} < 144\\text{ mm}$（局部蓄满），代入公式 $R_1 = 28.8 + 83.52 - 120 + 120 \\times (1 - 119.3/144)^{1.2} = -7.68 + 120 \\times 0.1715^{1.2} \\approx -7.68 + 14.45 = 6.77\\text{ mm}$；时段末蓄水量 $W_1 = W_0 + PE_1 - R_1 = 83.52 + 28.8 - 6.77 = 105.55\\text{ mm}$（对应 $A_1 = 119.3\\text{ mm}$）。\n（3）第二时段 $A_1 + PE_2 = 119.3 + 65 = 184.3\\text{ mm} \\ge 144\\text{ mm}$（全流域完全蓄满），故 $R_2 = PE_2 - (W_m - W_1) = 65 - (120 - 105.55) = 50.55\\text{ mm}$。',
      keyScoringPoints: [
        '正确求出单点最大蓄水容量 W\'mm = 144 mm 并反求初态纵坐标 A',
        '正确判别第一时段 A + PE1 < W\'mm 并算出局部蓄满产流量 R1 及 W1',
        '正确判别第二时段全流域完全蓄满并按 R2 = PE2 - (Wm - W1) 求解'
      ]
    },
    {
      nodeId: 'm4_2',
      nodeTitle: '4.2 马斯京根法三系数推导、稳定性条件与参数率定',
      question:
        '某河段马斯京根参数为蓄量常数 $K = 6\\text{ h}$，流量比重因子 $x = 0.25$，取演算时段 $\\Delta t = 6\\text{ h}$。已知上断面入流依次为 $I_0 = 100$、$I_1 = 300$、$I_2 = 500\\;(\\text{m}^3/\\text{s})$，初始稳态出流 $Q_0 = 100\\;(\\text{m}^3/\\text{s})$。求：（1）检验稳定性条件并计算演算系数 $C_0, C_1, C_2$；（2）递推求下断面出流 $Q_1, Q_2$。',
      referenceAnswer:
        '（1）稳定性核查：$2Kx = 2 \\times 6 \\times 0.25 = 3\\text{ h}$，$2K(1-x) = 2 \\times 6 \\times 0.75 = 9\\text{ h}$，因 $3\\text{ h} \\le 6\\text{ h} \\le 9\\text{ h}$，满足非负稳定条件。\n分母 $D = K - Kx + 0.5\\Delta t = 6 - 1.5 + 3 = 7.5\\text{ h}$；$C_0 = (3 - 1.5)/7.5 = 0.20$，$C_1 = (3 + 1.5)/7.5 = 0.60$，$C_2 = (6 - 1.5 - 3)/7.5 = 0.20$；校验 $C_0 + C_1 + C_2 = 1.00$。\n（2）递推计算：$Q_1 = 0.20 \\times 300 + 0.60 \\times 100 + 0.20 \\times 100 = 140\\;\\text{m}^3/\\text{s}$；$Q_2 = 0.20 \\times 500 + 0.60 \\times 300 + 0.20 \\times 140 = 308\\;\\text{m}^3/\\text{s}$。',
      keyScoringPoints: [
        '检验双边不等式 3 h <= 6 h <= 9 h 成立',
        '准确算出 C0 = 0.20、C1 = 0.60、C2 = 0.20 并验证系数和为 1',
        '正确递推求得 Q1 = 140 m³/s 与 Q2 = 308 m³/s'
      ]
    }
  ];

  const shortPool = [
    {
      nodeId: 'm3_4',
      nodeTitle: '3.4 水位—流量绳套曲线与特征峰序',
      question:
        '试从水力学附加水面比降角度，详细解释天然河道单峰洪水期间水位—流量关系为何呈“逆时针绳套曲线”，并说明固定断面各特征峰值的先后出现次序。',
      referenceAnswer:
        '① 非恒定流水面比降 $J = S_0 - \\partial h/\\partial x$，其中 $-\\partial h/\\partial x$ 为附加水面比降。\n② 涨水期波前水面陡倾（$-\\partial h/\\partial x > 0$），水面比降大于河底比降；落水期波后水面向后倾（$-\\partial h/\\partial x < 0$），水面比降小于河底比降。\n③ 故同一水位（过水面积 $A$ 相同）下，涨水流速与流量大于落水流量（$Q_{\\text{涨}} > Q_{\\text{落}}$），在纵轴水位 $Z$、横轴流量 $Q$ 坐标系中形成逆时针闭合环。\n④ 峰值出现次序严格为：最大水面比降（最大流速）→ 最大流量 → 最高水位。',
      keyScoringPoints: [
        '写出水面比降含附加比降项并对比涨正落负',
        '说明同水位下涨水流量大于落水流量，形成逆时针绳套曲线',
        '答出最大比降（最大流速）→ 最大流量 → 最高水位的先后次序'
      ]
    },
    {
      nodeId: 'm5_1',
      nodeTitle: '5.1 流域汇流物理机理与线性时不变系统卷积',
      question:
        '简述流域汇流单位线法的两条基本假定，并分析当流域遭遇特大暴雨时实测单位线相较于一般洪水单位线呈现何种非线性偏差及工程修正原则。',
      referenceAnswer:
        '① 两条基本假定：倍比性假定（同时段净雨增大 $k$ 倍则出流纵标增大 $k$ 倍而总历时不变）与叠加性假定（不同时段净雨形成的出流过程线错位线性相加），同时假定汇流系统时不变。\n② 特大暴雨非线性偏差：大暴雨时坡面与河槽水深大、水力半径大，曼宁水流速度显著加快，非线性效应使实测单位线表现为洪峰流量偏高、峰现时间提前、汇流总历时偏短。\n③ 工程安全修正：推求可能最大洪水或稀遇设计洪水时，需将一般洪水率定的单位线洪峰适当调高 $10\\% \\sim 30\\%$、峰现时间相应提前。',
      keyScoringPoints: [
        '完整答出倍比性假定与叠加性假定（含时不变性）',
        '从水深增大流速加快解释洪峰偏高、峰现偏早、历时偏短',
        '给出设计特大洪水时调高洪峰、提前峰现的偏安全修正原则'
      ]
    }
  ];

  const { mcqCount, calcCount, shortCount, scoring } = blueprint;
  const priorityMap = new Map(blueprint.rankedNodes.map((n, idx) => [n.nodeId, idx]));
  const sortByPriority = (arr) =>
    [...arr].sort((a, b) => (priorityMap.get(a.nodeId) ?? 99) - (priorityMap.get(b.nodeId) ?? 99));

  const mcqs = sortByPriority(mcqPool)
    .slice(0, mcqCount)
    .map((q, i) => ({ ...q, id: `exam_mcq_${i + 1}`, points: scoring.perMcq }));

  const calculations = sortByPriority(calcPool)
    .slice(0, calcCount)
    .map((q, i) => ({ ...q, id: `exam_calc_${i + 1}`, points: scoring.calcPoints[i] ?? 20 }));

  const shortAnswers = sortByPriority(shortPool)
    .slice(0, shortCount)
    .map((q, i) => ({ ...q, id: `exam_sa_${i + 1}`, points: scoring.shortPoints[i] ?? 20 }));

  return sanitizeWorkbenchPayload({
    title: `${docTitle || '《水文学原理》'} · ${modeLabel}模拟卷`,
    subtitle: `共 ${mcqs.length + calculations.length + shortAnswers.length} 题（满分 100 分），已按考点权重与错题薄弱项智能抽题`,
    questions: {
      mcq: mcqs,
      calculation: calculations,
      shortAnswer: shortAnswers
    }
  });
}
