/**
 * 基于考点重要度、错题薄弱度与掌握状态的智能组卷加权抽题算法
 */

const IMPORTANCE_BASE = {
  high: 3.0,
  medium: 2.0,
  low: 1.0
};

/**
 * 计算所有知识点的组卷权重与诊断标签
 */
export function computeNodeWeights(outline, progressMap = {}, wrongItems = []) {
  if (!outline?.chapters) return [];

  const unresolvedWrongByNode = {};
  for (const item of wrongItems) {
    if (item.status !== 'mastered') {
      unresolvedWrongByNode[item.nodeId] = (unresolvedWrongByNode[item.nodeId] || 0) + 1;
    }
  }

  const weightedNodes = [];
  for (const ch of outline.chapters) {
    for (const node of ch.nodes || []) {
      const base = IMPORTANCE_BASE[node.importance] ?? 2.0;
      const wrongCount = unresolvedWrongByNode[node.nodeId] || 0;
      const prog = progressMap[node.nodeId];
      const isMastered = !!prog?.mastered;
      const lastAiScore = prog?.aiGrade?.score;

      let weight = base + Math.min(wrongCount * 2.5, 7.5);
      const reasons = [];

      if (node.importance === 'high') reasons.push('高频核心');
      if (wrongCount > 0) reasons.push(`错题 ${wrongCount} 道`);
      if (typeof lastAiScore === 'number' && lastAiScore < 80) {
        weight += 1.5;
        reasons.push(`上次批改 ${lastAiScore} 分`);
      }

      if (!isMastered) {
        weight += 1.5;
        reasons.push('尚未掌握');
      } else {
        weight *= 0.6;
        if (reasons.length === 0) reasons.push('已掌握复查');
      }

      weightedNodes.push({
        ...node,
        chapterId: ch.chapterId,
        chapterTitle: ch.chapterTitle,
        wrongCount,
        isMastered,
        weight: Number(weight.toFixed(2)),
        reasons
      });
    }
  }

  const totalWeight = weightedNodes.reduce((sum, n) => sum + n.weight, 0) || 1;
  return weightedNodes
    .map((n) => ({
      ...n,
      weightPercent: Math.round((n.weight / totalWeight) * 100)
    }))
    .sort((a, b) => b.weight - a.weight);
}

/**
 * 根据模式与题量生成透明的组卷蓝图
 * @param {object} outline
 * @param {object} progressMap
 * @param {Array} wrongItems
 * @param {{ mode?: 'standard'|'quick'|'weakness', mcqCount?: number, calcCount?: number, shortCount?: number }} [config]
 */
export function buildExamBlueprint(outline, progressMap = {}, wrongItems = [], config = {}) {
  const mode = config.mode || 'standard';
  const ranked = computeNodeWeights(outline, progressMap, wrongItems);
  if (ranked.length === 0) {
    return { rankedNodes: [], selectedNodes: [], distribution: [], totalScore: 100 };
  }

  // 薄弱专项模式额外放大错题与未掌握节点权重
  const adjusted = ranked.map((n) => {
    if (mode === 'weakness') {
      const boost = n.wrongCount > 0 || !n.isMastered ? 1.8 : 0.4;
      return { ...n, effectiveWeight: Number((n.weight * boost).toFixed(2)) };
    }
    return { ...n, effectiveWeight: n.weight };
  });

  adjusted.sort((a, b) => b.effectiveWeight - a.effectiveWeight);

  const mcqCount = config.mcqCount ?? (mode === 'quick' ? 4 : 6);
  const calcCount = config.calcCount ?? (mode === 'quick' ? 1 : 2);
  const shortCount = config.shortCount ?? (mode === 'quick' ? 1 : 2);
  const totalSlots = mcqCount + calcCount + shortCount;

  // 确定性加权轮询分配（避免纯随机导致核心考点漏抽）
  const slotAllocation = {};
  const weightSum = adjusted.reduce((s, n) => s + n.effectiveWeight, 0) || 1;
  let assigned = 0;

  for (const n of adjusted) {
    const exact = (n.effectiveWeight / weightSum) * totalSlots;
    const floorVal = Math.floor(exact);
    slotAllocation[n.nodeId] = { node: n, count: floorVal, remainder: exact - floorVal };
    assigned += floorVal;
  }

  const byRemainder = Object.values(slotAllocation).sort(
    (a, b) => b.remainder - a.remainder || b.node.effectiveWeight - a.node.effectiveWeight
  );
  let idx = 0;
  while (assigned < totalSlots && byRemainder.length > 0) {
    byRemainder[idx % byRemainder.length].count += 1;
    assigned += 1;
    idx += 1;
  }

  const distribution = Object.values(slotAllocation)
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count || b.node.effectiveWeight - a.node.effectiveWeight);

  // 分值精确配平至 100 分
  const mcqTotal = Math.round((mcqCount * 40) / Math.max(1, mcqCount + calcCount * 2 + shortCount * 2) * 2.5);
  const perMcq = mcqCount > 0 ? Math.max(5, Math.round(40 / mcqCount)) : 0;
  const actualMcqSum = perMcq * mcqCount;
  const remaining = Math.max(0, 100 - actualMcqSum);
  const subjectiveUnits = calcCount + shortCount;
  const baseSubj = subjectiveUnits > 0 ? Math.floor(remaining / subjectiveUnits) : 0;
  const extraSubj = subjectiveUnits > 0 ? remaining - baseSubj * subjectiveUnits : 0;

  return {
    mode,
    mcqCount,
    calcCount,
    shortCount,
    scoring: {
      perMcq,
      calcPoints: Array.from({ length: calcCount }, (_, i) => baseSubj + (i < extraSubj ? 1 : 0)),
      shortPoints: Array.from(
        { length: shortCount },
        (_, i) => baseSubj + (calcCount + i < extraSubj ? 1 : 0)
      ),
      mcqTotalHint: mcqTotal
    },
    rankedNodes: adjusted,
    distribution,
    selectedNodes: distribution.map((d) => ({
      nodeId: d.node.nodeId,
      title: d.node.title,
      chapterTitle: d.node.chapterTitle,
      importance: d.node.importance,
      wrongCount: d.node.wrongCount,
      isMastered: d.node.isMastered,
      allocatedQuestions: d.count,
      reasons: d.node.reasons
    }))
  };
}
