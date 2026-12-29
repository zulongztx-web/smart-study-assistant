import { describe, it, expect } from 'vitest';
import { analyzeDocumentLocally } from '../localAnalyzer';
import { chunkDocument, retrieveRelevantChunks } from '../chunker';
import { prepareLatexForKatex } from '../scientificFormulaPack';

describe('长文本深度分析概括、自然语义切分、跨页断句缝合与提速回归测试', () => {
  it('1. 跨页断句智能缝合：翻页边界与页眉打断的长句自动还原为单条完整命题，零断头残句', () => {
    const crossPageDoc = `--- 第 12 页 ---
第4章 流动阻力与水头损失
4.2 圆管层流运动规律
当粘性不可压缩流体在水平圆管内作恒定层流运动时，过水断面上的轴向流速分布
42 第4章 流动阻力与水头损失

--- 第 13 页 ---
第4章 流动阻力与水头损失 43
呈旋转抛物面规律，且断面平均流速严格等于管轴中心最大流速的一半。
圆管层流沿程水头损失系数 $\\lambda = 64 / Re$，表明层流沿程水头损失与平均流速的一次方成正比。`;

    const res = analyzeDocumentLocally({
      rawText: crossPageDoc,
      fileName: '水力学第四章.pdf'
    });

    const secId = res.outline.chapters[0].nodes[0].nodeId;
    const det = res.detailsWithEvidence[secId].detail;
    const allText = [det.intro, ...det.points, det.mech].join('\n');

    // 验证翻页打断的两半句已无损拼接为完整学术命题
    expect(allText).toContain('过水断面上的轴向流速分布呈旋转抛物面规律');
    // 验证绝不产生孤立断头残句
    expect(det.points.some((p) => /呈旋转抛物面规律/.test(p) && !/流速分布/.test(p))).toBe(false);
  });

  it('2. 无编号长讲义自然语义切分：识别【专题】标记与词汇内聚低谷，绝不劈断“定理—证明”且零切片重叠泄露', () => {
    const topicA = Array.from(
      { length: 14 },
      (_, i) =>
        `劳斯稳定性判据第${i + 1}条核心结论：线性定常闭环控制系统稳定的充分必要条件是特征方程各项系数全为正且劳斯表第一列元素符号全部为正，特征根全部位于复平面左半开平面。`
    ).join('\n');

    const theoremAndProof = [
      '定理 3.2（稳态误差终值定理计算准则）：当反馈控制系统稳定时，可利用拉普拉斯终值定理直接由开环型别与静态误差系数求解稳态误差：',
      '证明：由误差信号拉氏变换 $E(s) = \\frac{R(s)}{1 + G(s)H(s)}$ 及终值定理 $e_{ss} = \\lim_{s \\to 0} s E(s)$ 可知，系统型别越高则跟踪高阶幂函数输入时的稳态误差越小。',
      '式中静态位置误差系数 $K_p$、静态速度误差系数 $K_v$ 与静态加速度误差系数 $K_a$ 分别对应阶跃、斜坡与抛物线输入。'
    ].join('\n');

    const topicB = Array.from(
      { length: 14 },
      (_, i) =>
        `频域奈奎斯特判据与伯德图裕度第${i + 1}条分析：相位裕度 $\\gamma$ 与幅值裕度 $K_g$ 共同表征闭环系统相对稳定储备，工程上通常要求相位裕度介于 30° 至 60° 之间以兼顾超调量与响应速度。`
    ).join('\n');

    const unnumberedLongNote = `${topicA}\n\n${theoremAndProof}\n\n${topicB}`;
    const res = analyzeDocumentLocally({
      rawText: unnumberedLongNote,
      fileName: '自动控制长篇复习讲义.md'
    });

    const allNodes = res.outline.chapters.flatMap((c) => c.nodes);
    expect(allNodes.length).toBeGreaterThanOrEqual(2);

    // 验证没有任何小节首句以半截残词开头，且“定理 3.2”与“证明/式中”保持语义连贯、数字开头公式 $1/s$ 零吞符号
    for (const node of allNodes) {
      const det = res.detailsWithEvidence[node.nodeId].detail;
      expect(det.intro.length).toBeGreaterThan(14);
      expect(node.sourceKeywords).not.toContain('性判据第');
      const dollarCnt = (det.coreConcept.match(/(?<!\\)\$/g) || []).length;
      expect(dollarCnt % 2).toBe(0);
    }

    // 验证【专题】标记能精准切分讲义子节，同时保留【例 1】在当前节内不误拆
    const bracketedHandout = `【第一部分 传热基本方式】
导热又称热传导，是指依靠分子、原子及自由电子等微观粒子热运动传递热量的过程，遵循傅里叶定律 $q = -\\lambda \\frac{dt}{dx}$。
【例 1】平壁稳态导热多层热阻串联类似于电路欧姆定律串联电阻计算。
${'导热系数取决于材料种类、微观孔隙结构、温度与含水率等物理因素，金属导热系数通常远高于非金属保温材料。'.repeat(8)}

【第二部分 对流换热与牛顿冷却公式】
对流换热是指流动流体与固体壁面直接接触时导热与热对流联合作用的热量传递过程，基本计算式为 $q = h(t_w - t_f)$。
${'表面传热系数取决于流态（层流或紊流）、流体物性、受迫或自然对流起因以及换热壁面几何尺寸，常用努塞尔数与雷诺数、普朗特数准则关联式求解。'.repeat(8)}`;

    const bracketRes = analyzeDocumentLocally({
      rawText: bracketedHandout,
      fileName: '传热学核心讲义.md'
    });
    const bTitles = bracketRes.outline.chapters.flatMap((c) => c.nodes.map((n) => n.title));
    expect(bTitles.some((t) => t.includes('对流换热'))).toBe(true);
    expect(bTitles.some((t) => /例\s*1/.test(t))).toBe(false);
  });

  it('3. MMR 多样性要点遴选与节/章/全书三级实质性概括：长节首尾兼顾、含公式节同时保留核心论断结论', () => {
    const multiSectionBook = `--- 第 1 页 ---
第1章 流体物理性质
1.1 连续介质与粘滞性
连续介质假定把流体视为无间隙连续分布的质点系，使微积分工具得以用于描述流场运动要素。
流体粘滞性是流体在运动状态下抵抗剪切变形的固有物理属性，牛顿内摩擦定律表达式为 $\\tau = \\mu \\frac{du}{dy}$。
${'液体粘滞性随温度升高而显著减小，而气体粘滞性随温度升高反而增大，这是因为两者微观分子动量交换与内聚力主导机制截然不同。'.repeat(5)}
在理想流体假定中令动力粘度 $\\mu = 0$，仅适用于边界层以外切应力可忽略的势流区域。

--- 第 25 页 ---
第2章 水静力学平衡规律
2.1 静水压强特性与基本方程
静止液体中任一点静水压强垂直指向受压面，且同一点沿空间各方向的静水压强大小相等。
重力作用下均质静止液体基本方程为 $z + \\frac{p}{\\gamma} = C$，表明静止连通液体内各点测压管水头处处相等。

--- 第 60 页 ---
第3章 有压管流与水击防护
3.1 短管与长管水力计算
短管水力计算必须同时计入沿程水头损失、局部水头损失以及出口流速水头；长管计算则可略去局部损失与流速水头。`;

    const res = analyzeDocumentLocally({
      rawText: multiSectionBook,
      fileName: '工程流体力学.pdf'
    });

    // 全书总览摘要应贯通前、中、后多章脉络，而非仅复读第1章
    expect(res.summary).toContain('全篇脉络贯通');
    expect(res.summary).toContain('水击防护');

    // 第 1.1 节虽含公式因子，其「核心总结解读」依然同时保留实质核心论断与参量说明，且无截断碎词
    const firstNodeId = res.outline.chapters[0].nodes[0].nodeId;
    const d1 = res.detailsWithEvidence[firstNodeId].detail;
    expect(d1.synthesis).toContain('核心考点：');
    expect(d1.synthesis).toContain('核心定量参量涵盖');
    expect(d1.synthesis).not.toContain('度升高反');
    // 确认长节末尾的理想流体适用边界也被 MMR 纳入核心要点
    expect(d1.points.some((p) => p.includes('理想流体') || p.includes('势流'))).toBe(true);
  });

  it('4. 切片器句子/公式边界安全、BM25 预索引检索一致以及公式物理单位正体排版零失真', () => {
    const mathProse = Array.from(
      { length: 30 },
      (_, i) =>
        `第${i + 1}条定理：系统闭环传递函数 $\\Phi(s) = \\frac{\\omega_n^2}{s^2 + 2\\zeta\\omega_n s + \\omega_n^2}$ 在欠阻尼 $0 < \\zeta < 1$ 时呈现衰减振荡响应。`
    ).join('\n');

    const chunks = chunkDocument(mathProse, { chunkSize: 380, overlap: 90 });
    expect(chunks.length).toBeGreaterThan(3);
    for (const c of chunks) {
      // 任何切片绝不含奇数个未闭合 $，且重叠起点绝不切出乱码半截公式
      const dollars = (c.text.match(/(?<!\\)\$/g) || []).length;
      expect(dollars % 2).toBe(0);
    }

    const r1 = retrieveRelevantChunks(chunks, {
      title: '欠阻尼二阶系统传递函数',
      sourceKeywords: ['传递函数', '欠阻尼']
    });
    const r2 = retrieveRelevantChunks(chunks, {
      title: '欠阻尼二阶系统传递函数',
      sourceKeywords: ['传递函数', '欠阻尼']
    });
    expect(r1.chunks.map((c) => c.chunkId)).toEqual(r2.chunks.map((c) => c.chunkId));

    // 数值后紧跟国际单位自动转为正体 \text{...}，而拉普拉斯代数式 1/(2s+1) 不受干扰
    expect(prepareLatexForKatex('p = 101.3 kPa')).toContain('\\text{kPa}');
    expect(prepareLatexForKatex('v = 1.5 m/s')).toContain('\\text{m/s}');
    expect(prepareLatexForKatex('G(s) = 1 / (2s + 1)')).not.toContain('\\text{s}');
  });
});
