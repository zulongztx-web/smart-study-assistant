/**
 * 本地智能命题与精炼学术表述引擎（100% 本地零依赖运载）
 * 职责：
 * 1. 过滤扫描教材残留的裸填空题（〈 〉）、裸选项串（B. ... C. ...）、断裂公式图例（(), 一一）、半截断句与纯图表指引；
 * 2. 提炼不带冗余章节编号的核心学术主题词，告别在题干、概述和要点前缀中反复啰嗦复读“1.3 xxx / 第一节 xxx 深度解析”；
 * 3. 通过语法安全的反事实命题变换与多维考点设问，本地生成自然、全面、零病句的高质量练习题与模拟卷试题。
 */

import { ensureCleanReadableText } from './encodingGuard';
import { formatInlineEquationsInProse, isBrokenSymbolSoupOrNoise } from './scientificFormulaPack';

/** 教材原书未填空的裸习题、裸选项串、断裂图例、图表引用或残缺断头句特征 */
const RAW_BLANK_PLACEHOLDER_RE =
  /〈\s*〉|《\s*》|<\s*>|（\s{1,8}）|\(\s{2,8}\)|_{3,}|□\s*□|【\s*】/;
const RAW_INLINE_OPTIONS_RE =
  /(?:^|[;；\s])[B-D][.、．]\s*[\u4e00-\u9fffA-Za-z0-9]|A[.、．].{1,30}B[.、．].{1,30}C[.、．]/;
const BROKEN_FORMULA_LEGEND_RE =
  /^(?:\(\s*\)|（\s*）)?[，,、\s]*(?:——|—+|一一|—\s*—|-\s*-)|第\s*\+\s*年|[a-zA-Z]{1,3}-\s*一/;
const PURE_FIG_TABLE_REF_RE =
  /^(?:解[：:\s]*)?.{0,14}(?:如图|见图|如表|见表|见附图|详?见第?\s*\d+\s*[页章节])\s*[\d.\-—\s]*所示[。.]?$/;
const DANGLING_FORMULA_INTRO_RE =
  /(?:其计算公式为|计算公式如下|表达式如下|表达式为|可表达为|可表示为|关系式如下|关系式为|公式表示为|动量方程为|能量方程为|连续性方程为|基本方程为|基本公式为|方程为|方程式为|公式为|可写为|可写成|定义为|可得出)[|丨。.:：\s]*$/;
const CHOPPED_SENTENCE_HEAD_RE =
  /^(?:(?:限为|率为|值为|度为|量为|数为|期为|额为|径为|长为|高为|深为|宽为)\s*\d|值等于|大小等于|之和等于|之差等于)/;
const WORKED_EXAMPLE_PROMPT_RE =
  /^(?:【?例\s*\d|例题?\s*\d)|(?:求该项目的|试求该|试计算该|试计算镇墩|判断项目是否可以接受|判断该方案是否可行|求其净现值|绘制现金流量图)/;
const OCR_CORRUPT_MATH_PROSE_RE =
  /,\s*,|，\s*，|[,，]\s*[*_%;；]|;\s*[A-Za-z]\s*,|[”"']\s*=\s*[(（[]|\(\d+\]|\[[^\])\n]*\)|[¢£¥]\s*&|&\s*$|[A-Za-z]{1,3}=\s*[\u4e00-\u9fff][ \t]*[,，]|把[\u4e00-\u9fff]{1,3}[一—-][\u4e00-\u9fff]{0,3}\s*->/;
const TRANSITIONAL_DERIVATION_HEAD_RE =
  /^(?:把|将|由上式|代入上式|由式\s*[(（]|同理可得|由此可得|联立上式|两边同除以|对上式积分)/;
const ANECDOTE_OR_SELF_REF_RE =
  /^(?:例如|比如|如《|公元前\s*\d+|据《|这说明|这表明|由此说明|上述分析表明|本节(?:主要)?(?:介绍|讨论|阐述)|本章(?:主要)?(?:介绍|讨论|阐述))/;

const META_TITLE_SUFFIX_RE =
  /(?:的?(?:发展回顾|历史回顾|研究进展|研究现状|概述|导论与基础|概述与基础|导论|简介|基本概念|的定义及计算|的概念与分类|的提出))$/;
const NON_CALC_TOPIC_RE = /(?:发展回顾|历史|演变|概况|绪论|导论|研究展望|发展趋势|学科性质)/;

/**
 * 裁剪长句末尾因独立行公式漏识而残留的悬空公式引导尾句或未闭合乱码尾巴（如 "…积分而得，这样，dt 时段内总流动量变化可表达为"、"…之比），即[ tas"）
 */
export function trimDanglingOcrFormulaTail(raw) {
  let s = String(raw || '')
    .trim()
    .replace(/^[|丨]+\s*/, '')
    .replace(/\s*[|丨]+$/, '')
    .trim();
  if (!s) return '';

  // 1. 句首孤立冗余连词（"因为，总流的动量变化为..." -> "总流的动量变化为..."）
  s = s.replace(/^(?:因为|所以|因此|故|即|则)[，,]\s*(?=[\u4e00-\u9fff]{3,})/, '');

  // 2. 裁剪末尾未闭合括号/乱码碎片尾句（如 "，即[ tas"、"，得ve Vac +¢ &"、"，液体的密度Ho. FR .Ki..."）
  const brokenTailMatch = s.match(
    /^(.{18,}?)[，,]\s*(?:(?:即|得|则|有|为)\s*(?:[[(（{<”"'][^）)\]}>。！？\n]*|[A-Za-z]{1,4}\s+[A-Za-z]{2,5}[^。！？\n]*)|[^，。]{0,12}[A-Z][a-z]?\.\s*[A-Z]{2}\s*\.[A-Za-z].*)$/
  );
  if (brokenTailMatch) {
    s = `${brokenTailMatch[1].replace(/[，,；;]+$/, '')}。`;
  }

  // 3. 裁剪前半句已完整、仅末分句悬空“...可表达为 / ...计算公式为”的尾句
  const danglingClauseMatch = s.match(
    /^(.{18,}?)[，,]\s*(?:这样[，,]?\s*)?[^，。]{0,22}?(?:其计算公式为|计算公式如下|表达式为|可表达为|可表示为|方程为|公式为|可写为)[。.:：\s]*$/
  );
  if (danglingClauseMatch && (danglingClauseMatch[1].match(/[\u4e00-\u9fff]/g) || []).length >= 12) {
    s = `${danglingClauseMatch[1].replace(/[，,；;]+$/, '')}。`;
  }

  return s;
}

/**
 * 判断句子是否为原书裸习题、断裂公式图例、OCR 公式残渣、图表废话或断头残句
 */
export function isRawExerciseOrCorruptFragment(raw) {
  const s = String(raw || '')
    .trim()
    .replace(/^[|丨]+\s*/, '')
    .replace(/\s*[|丨]+$/, '')
    .trim();
  if (!s) return true;
  if (RAW_BLANK_PLACEHOLDER_RE.test(s)) return true;
  if (RAW_INLINE_OPTIONS_RE.test(s)) return true;
  if (BROKEN_FORMULA_LEGEND_RE.test(s)) return true;
  if (PURE_FIG_TABLE_REF_RE.test(s)) return true;
  if (DANGLING_FORMULA_INTRO_RE.test(s)) return true;
  if (CHOPPED_SENTENCE_HEAD_RE.test(s)) return true;
  if (OCR_CORRUPT_MATH_PROSE_RE.test(s)) return true;
  if (/[#$%&]{2,}|(?:\|\s*){2,}/.test(s)) return true;
  // 引号与圆括号严重错配（如 `“包括建设期...）` 或 `而产生的) 。`）
  if (s.includes('“') && !s.includes('”') && s.includes('）') && !s.includes('（')) return true;
  if (/[)）]\s*[。.]?$/.test(s) && !/[(（]/.test(s)) return true;
  if (/[[(（]\s*[A-Za-z\s]{1,8}$/.test(s)) return true;
  return false;
}

/**
 * 判断句子是否为具体数值例题题干（如 "例 3.4 在容器壁上开一孔口..."、"例 3.5 ..."、"某项目两年建成..."）
 */
export function isWorkedExampleProblemSentence(raw) {
  const s = String(raw || '').trim();
  if (!s) return false;
  if (WORKED_EXAMPLE_PROMPT_RE.test(s)) return true;
  if (/如图\s*\d+(?:[.-]\d+)?\s*所示/.test(s) && /(?:容器|弯管|孔口|某|设有|求|计算)/.test(s)) {
    return true;
  }
  const numUnits = (s.match(/\d+(?:\.\d+)?\s*(?:万元|元|年|km²|m³\/s|mm|cm|m|MPa|kPa|kN|kW|%)/g) || []).length;
  return /^某(?:项目|工程|流域|企业|水库|构件|系统|车间|设备|管道|渠道)/.test(s) && numUnits >= 3;
}

/**
 * 判断句子是否为依赖上文代词的中间推导步骤句（不宜作为小节首句「导学概览」）
 */
export function isTransitionalDerivationSentence(raw) {
  return TRANSITIONAL_DERIVATION_HEAD_RE.test(String(raw || '').trim());
}

/**
 * 从小节标题与关键词中提炼干净、不带编号与冗余后缀的核心主题词
 * 例如："2.1 资金的时间价值" -> "资金的时间价值"
 *      "1.3 水利工程经济发展回顾" -> 优先取实质关键词或 "水利工程经济"
 */
export function extractCleanTopicConcept(rawTitle, keywords = []) {
  const stripped = String(rawTitle || '')
    .replace(/^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章节篇讲部]\s*)+/, '')
    .replace(/^(?:§?\s*\d{1,2}(?:[.-]\d{1,2})*|[一二三四五六七八九十]+[、.．]|[(（][一二三四五六七八九十0-9]+[)）])\s*/, '')
    .replace(/\s*·\s*(?:导论与基础|概述与基础|核心理论与推导)$/, '')
    .trim();

  const withoutMeta = stripped.replace(META_TITLE_SUFFIX_RE, '').trim();
  const validKw = (keywords || []).find(
    (k) =>
      k &&
      k.length >= 2 &&
      k.length <= 12 &&
      !/^(?:第一节|第二节|第三节|第四节|达到设定|项目收益|五项|本章|本节)/.test(k)
  );

  if (NON_CALC_TOPIC_RE.test(stripped) && validKw) {
    return validKw;
  }
  if (withoutMeta.length >= 2 && withoutMeta.length <= 16) {
    return withoutMeta;
  }
  return validKw || stripped.slice(0, 14) || '该知识点';
}

/**
 * 为知识点列表项推断精炼的 4 字语义标签（彻底告别“第一节经济评价深度解析”“达到设定深度解析”等啰嗦病句标签）
 */
export function inferConcisePointLabel(sentence, idx = 0) {
  const s = String(sentence || '');
  if (/(?:是指|称为|定义为|所谓|含义是)/.test(s)) return '概念界定';
  if (/(?:公式|计算|等于|之比|乘积|求和|\$[^$]+=[^$]+\$)/.test(s)) return '定量关系';
  if (/(?:当\s*\$?[A-Za-z]|可行|拒绝|接受|判别|准则|评价指标)/.test(s)) return '判别准则';
  if (/(?:前提|适用|条件|注意|误差|限制|假设|必须|严禁|不可)/.test(s)) return '适用边界';
  if (/(?:包括|分为|组成|构成|种类|分类|五项|三类|两类)/.test(s)) return '体系构成';
  if (/(?:随.*而|机理|原因|促使|导致|反映|体现)/.test(s)) return '核心机理';
  const cycle = ['核心要点', '理论内涵', '关键规律', '方法要点', '工程判据', '综合辨析'];
  return cycle[idx % cycle.length];
}

/**
 * 将教材原句打磨为自然、独立、去口语化的标准学术命题（拒绝直接照搬“所谓…”“本节介绍…”“例如…”）
 */
export function polishAcademicProposition(raw, maxLen = 88) {
  const str = String(raw || '');
  if (!str) return '';
  const needsDeepClean = /[\uFFFD\uE000-\uF8FF#$%&*|]|[Ss]00|[<>≤≥=][ \t]*O|[一二三上丨]{4}/.test(str);
  let s = (needsDeepClean ? ensureCleanReadableText(str) : str)
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[Øø»«›‹•●▪◆—–-]+\s*/, '')
    .replace(/\*\*/g, '')
    .replace(/^(?:[(（]?[a-dA-D0-9①②③④⑤⑥]+[)）.、]\s*)+/, '')
    .trim();

  if (!s || isRawExerciseOrCorruptFragment(s)) return '';

  // 去除教材常见冗余引导词，使选项与论述更自然精炼
  s = s
    .replace(/^(?:所谓|一般说来，|一般而言，|通常情况下，|众所周知，|不难看出，|由此可见，|综上所述，|值得注意的是，|需要指出的是，)/, '')
    .replace(/^([\u4e00-\u9fffA-Za-z0-9（）()]{2,14})，是指/, '$1是指')
    .replace(/[：:，,;；]+$/, '')
    .trim();

  if (s.length < 10) return '';
  if (!s.includes('$') && /[=<>≤≥^_]/.test(s)) {
    s = formatInlineEquationsInProse(s);
  }

  // 智能截断（绝不截断在 $...$ 内部）
  if (s.length > maxLen) {
    const clauseEnd = s.slice(0, maxLen).lastIndexOf('，');
    if (clauseEnd >= 24) {
      const candidate = s.slice(0, clauseEnd);
      const dollars = (candidate.match(/(?<!\\)\$/g) || []).length;
      if (dollars % 2 === 0) s = candidate;
    }
  }
  s = s.replace(/[。；;，,]+$/, '').trim();
  return s;
}

/**
 * 语法安全的反事实命题构造器：
 * 只对完整谓语结构作精确语义反转，彻底杜绝把“可以增加新的价值”机械替换成“可以单调递减并趋于零新的价值”的语法病句！
 */
export function craftGrammarSafeCounterfactual(polishedStmt) {
  const s = String(polishedStmt || '').trim();
  if (!s || s.length < 12) return null;

  const rules = [
    // 1. 资金时间价值 / 增值类谓语
    [
      /可以增加新的价值|能够产生新的价值|会产生增值|实现价值增值/,
      '不会产生任何新增价值，仅在不同时点间发生名义金额的等量平移'
    ],
    [
      /随时间(?:的推移)?不断(?:地)?发生变化/,
      '与资金周转时间长短无关，在任何时点均保持初始静态价值不变'
    ],
    // 2. 净现值 / 经济评价判据类
    [
      /净现值大于零[，,]?(?:因此|故|则)?(?:项目|方案)?(?:可以接受|可行)/,
      '净现值大于零表明项目未能达到基准收益率，应予拒绝'
    ],
    [
      /当\s*\$?NPV\s*<\s*0\$?\s*时[，,]?\s*(?:项目|方案)?应(?:予)?拒绝/,
      '当 $NPV < 0$ 时，说明项目仍有超额收益，方案应予接受'
    ],
    [
      /当\s*\$?NPV\s*(?:\\ge|>=|≥|>)\s*0\$?\s*时[，,]?\s*(?:项目|方案)?(?:可行|可以接受)/,
      '仅当 $NPV < 0$ 时项目在经济上才具有可行性'
    ],
    // 3. 单调性与比例关系（完整短语匹配）
    [
      /随([^，。；]{1,14}?)(?:的)?(?:增大|增加|提高|升高)而(?:严格)?(?:增大|增加|提高|上升)/,
      '随$1的增大而严格单调递减'
    ],
    [
      /随([^，。；]{1,14}?)(?:的)?(?:增大|增加|提高|升高)而(?:严格)?(?:减小|降低|下降|衰减)/,
      '随$1的增大而持续单调递增'
    ],
    [/成正比(?!例?关系)/, '成严格反比'],
    [/成反比(?!例?关系)/, '成严格正比'],
    [/单调不减性与右连续性/, '单调递减性与左连续性，且取值可超出 $[0, 1]$ 区间'],
    [/单调不减/, '严格单调递减'],
    // 4. 独立性与前提约束
    [
      /不要求(?:随机变量)?([^，。；]{1,12})相互独立/,
      '仅在$1严格相互独立且同分布时才成立'
    ],
    [
      /无需满足([^，。；]{2,14})条件/,
      '必须严格满足$1条件，否则恒等关系立即失效'
    ],
    [
      /仅适用于([^，。；]{2,16})/,
      '无条件适用于任意非线性及非稳态极端工况，不受$1限制'
    ],
    // 5. 比较关系（仅当后接数值、零或明确物理量名词时替换）
    [/大于或等于零|不小于零/, '严格小于零'],
    [/小于或等于零|不大于零/, '严格大于零'],
    [/必大于名义利率/, '恒小于名义利率，且随计息次数增加而趋近于零'],
    [/完全一致/, '相互矛盾，通常给出截然相反的可行性结论']
  ];

  for (const [pattern, replacement] of rules) {
    if (pattern.test(s)) {
      const mutated = s.replace(pattern, replacement);
      if (mutated !== s && !isBrokenSymbolSoupOrNoise(mutated)) {
        return mutated;
      }
    }
  }
  return null;
}

const DISTRACTOR_POOL_CACHE = new WeakMap();

function polishQuestionCandidateOnce(p) {
  if (!p || isRawExerciseOrCorruptFragment(p) || isWorkedExampleProblemSentence(p)) return '';
  if (ANECDOTE_OR_SELF_REF_RE.test(String(p).trim())) return '';
  if (isBrokenSymbolSoupOrNoise(p)) return '';
  const polished = polishAcademicProposition(p);
  if (polished.length < 14 || polished.length > 92) return '';
  const cjk = (polished.match(/[\u4e00-\u9fff]/g) || []).length;
  return cjk >= 8 ? polished : '';
}

function getPreparedDistractorPool(distractorPool) {
  if (!Array.isArray(distractorPool) || distractorPool.length === 0) return [];
  const cached = DISTRACTOR_POOL_CACHE.get(distractorPool);
  if (cached) return cached;
  const prepared = [];
  for (const item of distractorPool) {
    if (!item?.text) continue;
    const polished = polishQuestionCandidateOnce(item.text);
    if (!polished) continue;
    const finalBody = craftGrammarSafeCounterfactual(polished) || polished;
    prepared.push({
      nodeIdx: item.nodeIdx,
      len: polished.length,
      body: finalBody,
      norm: finalBody.replace(/\W+/g, '')
    });
  }
  DISTRACTOR_POOL_CACHE.set(distractorPool, prepared);
  return prepared;
}

/**
 * 为指定知识点构建自然、不啰嗦、无照搬痕迹的多角度单选题列表
 */
export function synthesizeNaturalNodeMcqs({
  node,
  props = [],
  defProps = [],
  mechProps = [],
  constraintProps = [],
  formulaProps = [],
  canonical = null,
  formulaFactors = [],
  distractorPool = [],
  nodeIdx = 0,
  variantSeed = 0
}) {
  const concept = extractCleanTopicConcept(node?.title, node?.sourceKeywords);
  const isHistoricalOrMeta = NON_CALC_TOPIC_RE.test(String(node?.title || ''));

  // 按需惰性提取首个合格打磨命题，避免长节几十条句子全量重复打磨
  const findFirstPolished = (arr, excludeStmt = '') => {
    for (const item of arr) {
      const p = polishQuestionCandidateOnce(item);
      if (p && p !== excludeStmt) return p;
    }
    return '';
  };

  const canonicalStatements = (canonical?.keyPrinciples || [])
    .map((kp) => polishAcademicProposition(String(kp).replace(/^\*\*[^*]+\*\*[：:]\s*/, '')))
    .filter((s) => s.length >= 14);

  const preparedPool = getPreparedDistractorPool(distractorPool);

  // 构造自然专业的领域常见误区干扰项（语法完整、针对性强，绝不万金油套话）
  const buildDomainMisconceptions = (focusTerm) => [
    `${focusTerm}的评价结论与时间尺度及参数取值无关，可直接按静态名义数值线性叠加`,
    `分析${focusTerm}时无需校核前提假设与适用边界，同一简化关系式可无条件外推至任意工况`,
    `${focusTerm}随主导控制参量增大的变化趋势与基本理论相反，且不受守恒或均衡条件约束`,
    `当关键状态参量跨越临界阈值时，${focusTerm}的定性判别结论不会发生任何改变`
  ];

  const assembleOneMcq = ({ qId, stem, correctStmt, seedOffset, explainFocus, alreadyPolished = false }) => {
    const correctBody = alreadyPolished ? correctStmt : polishAcademicProposition(correctStmt);
    if (!correctBody) return null;

    const distractors = [];
    const usedNorm = new Set([correctBody.replace(/\W+/g, '')]);

    const counterfactual = craftGrammarSafeCounterfactual(correctBody);
    if (counterfactual) {
      const cfNorm = counterfactual.replace(/\W+/g, '');
      if (!usedNorm.has(cfNorm)) {
        usedNorm.add(cfNorm);
        distractors.push(counterfactual);
      }
    }

    // O(1) 读取已预清洗缓存的跨节反事实干扰池
    if (preparedPool.length > 0) {
      const maxSteps = Math.min(preparedPool.length, 28);
      for (let step = 0; step < maxSteps && distractors.length < 3; step++) {
        const pick = preparedPool[(step * 3 + nodeIdx + seedOffset + variantSeed) % preparedPool.length];
        if (!pick || pick.nodeIdx === nodeIdx) continue;
        if (Math.abs(pick.len - correctBody.length) > 46) continue;
        if (!usedNorm.has(pick.norm)) {
          usedNorm.add(pick.norm);
          distractors.push(pick.body);
        }
      }
    }

    for (const fb of buildDomainMisconceptions(concept)) {
      if (distractors.length >= 3) break;
      const norm = fb.replace(/\W+/g, '');
      if (!usedNorm.has(norm)) {
        usedNorm.add(norm);
        distractors.push(fb);
      }
    }

    const letters = ['A', 'B', 'C', 'D'];
    const correctIndex = (nodeIdx + seedOffset + variantSeed) % 4;
    let dIdx = 0;
    const options = letters.map((L, slot) => {
      const body = slot === correctIndex ? correctBody : distractors[dIdx++];
      return `${L}. ${body}`;
    });

    return {
      id: qId,
      question: stem,
      options,
      correctIndex,
      explanation: `正确答案 ${letters[correctIndex]}：${explainFocus}。其余干扰项混淆了变化方向、判别阈值或忽略了成立前提。`
    };
  };

  const results = [];

  // 第 1 题：核心概念本质 / 机理认识（不重复小节编号！）
  const primaryTruth =
    findFirstPolished(defProps) ||
    canonicalStatements[0] ||
    findFirstPolished(mechProps) ||
    findFirstPolished(props) ||
    (canonical?.mech ? polishAcademicProposition(canonical.mech) : '');

  if (primaryTruth) {
    const stemVariants = isHistoricalOrMeta
      ? [
          `下列关于${concept}演进脉络与核心认识的归纳，正确的是：`,
          `围绕${concept}的基本内涵，下列表述准确的是：`
        ]
      : [
          `下列关于${concept}核心内涵与基本原理的表述，正确的是：`,
          `围绕${concept}的理论本质，下列说法准确的是：`,
          `关于${concept}的作用机理与基本规律，下列判断正确的是：`
        ];
    const stem1 = stemVariants[(nodeIdx + variantSeed) % stemVariants.length];
    const q1 = assembleOneMcq({
      qId: `${node.nodeId}_q1`,
      stem: stem1,
      correctStmt: primaryTruth,
      seedOffset: 1,
      explainFocus: `准确界定了${concept}的核心内涵与基本规律`,
      alreadyPolished: true
    });
    if (q1) results.push(q1);
  }

  // 第 2 题：定量判据 / 适用条件 / 易错边界辨析
  const secondaryConstraint = findFirstPolished(constraintProps, primaryTruth);
  const secondaryFormula = !secondaryConstraint ? findFirstPolished(formulaProps, primaryTruth) : '';
  const secondaryTruth =
    secondaryConstraint ||
    secondaryFormula ||
    (canonicalStatements[1] && canonicalStatements[1] !== primaryTruth ? canonicalStatements[1] : '') ||
    (canonical?.trap ? polishAcademicProposition(canonical.trap) : '') ||
    findFirstPolished(props, primaryTruth);

  if (secondaryTruth && secondaryTruth !== primaryTruth) {
    const isFromFormula = Boolean(!secondaryConstraint && secondaryFormula && secondaryTruth === secondaryFormula);
    const stem2 = isHistoricalOrMeta
      ? `综合本专题的关键结论，下列分析判断恰当的是：`
      : isFromFormula
      ? `在${concept}的定量分析与指标判别中，下列说法正确的是：`
      : `在运用${concept}开展分析校核时，关于其适用条件与判别边界的说法正确的是：`;

    const q2 = assembleOneMcq({
      qId: `${node.nodeId}_q2`,
      stem: stem2,
      correctStmt: secondaryTruth,
      seedOffset: 2,
      explainFocus: `紧扣${concept}的定量判据与适用边界条件`,
      alreadyPolished: true
    });
    if (q2) results.push(q2);
  }

  // 第 3 题（当具备标准公式因子时，额外生成一道自然的物理/经济参数辨析选择题，丰富题型维度！）
  if (Array.isArray(formulaFactors) && formulaFactors.length >= 3) {
    const targetF = formulaFactors[(nodeIdx + variantSeed) % formulaFactors.length];
    const otherF1 = formulaFactors[(nodeIdx + variantSeed + 1) % formulaFactors.length];
    const otherF2 = formulaFactors[(nodeIdx + variantSeed + 2) % formulaFactors.length];
    if (targetF?.symbol && targetF?.name && otherF1?.name && otherF2?.name && targetF.name !== otherF1.name) {
      const letters = ['A', 'B', 'C', 'D'];
      const correctIndex = (nodeIdx + 3 + variantSeed) % 4;
      const rightOpt = `表征${targetF.name}${targetF.unit ? `（常用单位：${targetF.unit}）` : ''}`;
      const wrongOpts = [
        `表征${otherF1.name}${otherF1.unit ? `（常用单位：${otherF1.unit}）` : ''}`,
        `表征${otherF2.name}${otherF2.unit ? `（常用单位：${otherF2.unit}）` : ''}`,
        `仅作为经验无量纲修正系数，与系统实际物理或经济状态无关`
      ];
      let wPtr = 0;
      const options = letters.map((L, slot) => `${L}. ${slot === correctIndex ? rightOpt : wrongOpts[wPtr++]}`);
      results.push({
        id: `${node.nodeId}_q3`,
        question: `在${concept}的核心关系式中，参量 $${targetF.symbol}$ 的确切含义是：`,
        options,
        correctIndex,
        explanation: `正确答案 ${letters[correctIndex]}：公式中 $${targetF.symbol}$ 表示${targetF.name}${
          targetF.unit ? `（${targetF.unit}）` : ''
        }，审题与代入计算时需注意与 $${otherF1.symbol}$、$${otherF2.symbol}$ 区分量纲。`
      });
    }
  }

  return results;
}
