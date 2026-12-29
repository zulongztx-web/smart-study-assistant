/**
 * 多工科学科自适应本地文档结构化分析与整本专业课教材级逐页全覆盖引擎
 * - 逐页精读零遗漏：追踪每一页（P.1..P.N）正文归属，内置「逐页覆盖率审计与补漏引擎」，确保长文档与教材 100% 正文页知识点不遗漏
 * - 科学公式与因子解析：联合科学公式包（scientificFormulaPack）精准输出标准 KaTeX 公式及每一个相关物理量/工程因子释义与国际单位
 * - 深度总结与解读：自动生成「本章知识脉络导读总结」与每节「核心总结与深度解读」，兼顾全局视野与考点细节
 * - 零乱码、零跨科污染：自动识别八大工科专业并锁定专属国家标准中文术语库
 */

import { chunkDocument, deduplicateAdjacentChunks, tokenize } from './chunker';
import { cleanExtractedText } from './textCleaner';
import { ensureCleanReadableText, cleanHeadingTitle } from './encodingGuard';
import {
  detectEngineeringDiscipline,
  getDisciplineMeta,
  purifyEngineeringChinese,
  sanitizeEngineeringPayload
} from './engineeringGlossary';
import {
  extractFormulaFactors,
  formatInlineEquationsInProse,
  isBrokenSymbolSoupOrNoise,
  isCleanCompleteEquation,
  normalizeEquationToLatex,
  repairMathEllipsisArtifacts
} from './scientificFormulaPack';
import { matchCanonicalTopicKnowledge } from '../data/canonicalEngineeringKnowledge';
import { isValidSlideTopicTitle } from '../services/pdfPageQuality';
import {
  AGENDA_HEADER_RE,
  END_OF_CHAPTER_EXERCISE_RE,
  detectDocumentHeadingProfile,
  isChapterHeadingLine,
  isPrimarySectionHeadingLine,
  isInternalSubHeadingLine,
  canonicalHeadingIdentity
} from './structureClassifier';
import {
  isRawExerciseOrCorruptFragment,
  isWorkedExampleProblemSentence,
  isTransitionalDerivationSentence,
  trimDanglingOcrFormulaTail,
  extractCleanTopicConcept,
  inferConcisePointLabel,
  polishAcademicProposition,
  synthesizeNaturalNodeMcqs
} from './questionSynthesizer';

const PAGE_MARKER_RE = /^---\s*第\s*(\d+)\s*页\s*---$/;
const DOC_MARKER_RE = /^===\s*文档[：:].+?===$/;
const BOOKMARK_CHAP_RE = /^===\s*书签章[：:]\s*(.+?)\s*===$/;
const BOOKMARK_SEC_RE = /^===\s*书签节[：:]\s*(.+?)\s*===$/;
const ANY_INTERNAL_MARKER_RE = /^===\s*(?:文档|书签[章节])[：:].+?===$/;

// 章级标题：书签章 / 第一章 / 第1章 / 第一篇 / 第一讲 / 模块一 / 专题一 / Chapter 1 / Part I / # 一级标题
const CHAPTER_HEADING_RE =
  /^(?:===\s*书签章[：:].+===|第\s*[一二三四五六七八九十百零0-9]+\s*[章节篇讲部模块](?!节)\s*.*|模块\s*[一二三四五六七八九十0-9]+[：:.\s].*|专题\s*[一二三四五六七八九十0-9]+[：:.\s].*|Chapter\s+[IVX0-9]+.*|Part\s+[IVX0-9]+.*|#\s+\S.*)/i;

// 节/小节标题：严格要求数字编号节（1.1 / 2-1）必须含 >= 2 个汉字且不含等号，彻底杜绝将分母多项式 "1-0.3 z 1-0.5 z" 误判为小节标题！
const SECTION_HEADING_RE =
  /^(?:===\s*书签节[：:].+===|第\s*[一二三四五六七八九十百零0-9]+\s*节\s*.*|#{2,6}\s+\S.*|§\s*\d+(?:[.-]\d+)*\s*\S.*|(?:[1-9]\d?(?:\.\d{1,2}){1,2}|[1-9]\d?-[1-9]\d?)\s*[\u4e00-\u9fff《（(【][^\n=]*[\u4e00-\u9fff]|[一二三四五六七八九十]+、\s*[\u4e00-\u9fff《（(]\S*|[(（][一二三四五六七八九十]+[)）]\s*[\u4e00-\u9fff《（(]\S*|Section\s+\d+.*)/i;

// 教材内嵌例题/定理/证明行（保留在所属小节内部并提炼，不拆成孤立碎节）
const INLINE_THEOREM_EXAMPLE_RE =
  /^(?:【?(?:例题?|定理|引理|推论|定义|命题|证明|解|推导)\s*[\d.-]*】?[：:\s])/;

const DEFINITION_RE =
  /是指|定义为|称为|称作|叫做|简称|本质|核心在于|基本原理|定理|定律|判据|准则|原则|特征|特性|表明|说明|意味着|决定于|物理意义|几何意义|工程意义|组成|构成|分为/;
const QUANTITATIVE_UNIT_METRIC_RE =
  /(?:\$[^$\n]+\$|\\ce\{[^}]+\}|\bO\([^)]+\)|(?:\d+(?:\.\d+)?)\s*(?:%|mm\/h|m³\/s|m\/s|km²|GPa|MPa|kPa|Pa|kN·m|kN|kg|GHz|MHz|kHz|Hz|dB|kW|kJ|℃|K|ms|小时|分钟|年|倍|阶))/;
const FORMULA_OR_METRIC_RE = QUANTITATIVE_UNIT_METRIC_RE;
const DERIVATION_RE =
  /推导|证明|联立|代入|化简|积分|求导|微分|两边同|移项|消去|展开|整理得|可得|导出|故有|即有|第一步|第二步|第三步|由式|将.+代入/;
const MECHANISM_RE =
  /机理|机制|原理|驱动|由于|因为|致使|导致|演化|过程|转化|传递|反馈|耦合|收敛|守恒|平衡|作用|随着|从而|响应/;
const CONSTRAINT_RE =
  /前提|适用条件|仅当|当且仅当|必须|不可|不能|严禁|禁止|注意|切忌|避免|否则|失效|假设|忽略|限制|区别|不同于|而非|不是|但是|然而|混淆|误区|陷阱|上限|边界|临界/;
const EXAMPLE_APP_RE =
  /例如|比如|举例|例\s*\d|典型|工程|实践|工业|系统|应用于|用于|设计|校核|控制|仿真|优化|预测/;
const LIST_STEP_RE =
  /^(?:\d+[.、)）]|[(（][一二三四五六七八九十0-9]+[)）]|第[一二三四五六七八九十]|[①②③④⑤⑥]|[-*•])/;

// 过滤无独立知识价值的教材承上启下过渡空话
const TRANSITIONAL_FILLER_RE =
  /^(?:然而[，,]?\s*并不是|但是[，,]?\s*并不是|不过[，,]?\s*并不是|在介绍.{1,20}之前[，,]?\s*先介绍|下面(?:我们)?(?:先|首先|进一步)?(?:介绍|讨论|研究|给出|推导|分析)|本[节章篇](?:主要|重点|将)?(?:介绍|讨论|阐述|讲述)|几[种类]常用的[\u4e00-\u9fff]{2,8}$|[\u4e00-\u9fff]{2,10}的发展方向$|由(?:上式|图|表)\s*[\d.-]*\s*可[知见]$)/;

// 精准语法切分符：严禁把构词高频字（因/由/向/比/并/从/可/要/应/不/过/和/与/及/或/在/最/各）放入无保护单字类！
// 彻底杜绝 "出露原因→出露原"、"含水层失去水量→层失去水量"、"称作排泄"、"根据泉"、"饱和度→饱/度"、"正应力→正/力"！
const CJK_GRAMMAR_SPLIT_RE =
  /[^\u4e00-\u9fff]+|(?:两者的区别在于|区别在于|作用过程称作|的作用过程|系统论述|一般而言|通常情况|由此可见|综上所述|如图所示|如表所示|我们可以|可以看到|截然不同|之所以|随着|反而|显著|明显|逐渐|迅速|急剧|大幅|称作|称为|叫做|简称|是指|定义为|指的是|意思是|意味着|表明|说明|表现为|体现为|取决于|决定于|来源于|起源于|出露于|赋存于|分布于|存在于|流向|失去|获得|得到|进入|排入|汇入|转化为|转变为|变为|变成|引起|导致|致使|使得|造成|产生|形成|出现|发生|具有|含有|包含|包括|分为|分成|划分为|可分为|属于|根据|按照|依据|通过|利用|采用|运用|使用|借助|对于|关于|至于|由于|因为|因此|所以|从而|进而|以便|以及|或者|并且|而且|同时|然而|但是|不过|如果|假如|倘若|只要|只有|无论|不论|尽管|虽然|其中|上述|如下|以下|核心|重点|阐述|围绕|把握|展开|主要|一般|通常|可以|进行|研究|分析|讨论|介绍|计算|满足|过程|作用|关系|情况|形式|方法|条件|结果|内容|问题|部分|组成|一种|几种|两个|越浅|越深|越强|越大|越小|越高|越低)+|(?<![温密粘黏浓强刚硬粒厚宽高长深坡湿热速精纯烈幅跨挠随])随(?![机便时后即着])|(?<![饱中调谐亲温混])和(?![平谐])|(?<![内潜存自驻])在|(?<!不)是(?!非)|[的之了吧呢吗嘛把被将]+/g;

const STOP_WORDS = new Set([
  '的', '了', '和', '与', '在', '是', '中', '为', '对', '将', '由', '到', '等', '及', '或',
  '这', '那', '其', '把', '被', '从', '向', '用', '可', '能', '以', '不', '无', '有', '个',
  '一个', '一种', '通过', '进行', '具有', '可以', '以及', '其中', '如果', '因为', '所以',
  '我们', '它们', '这个', '那个', '如下', '上述', '以下', '包括', '主要', '一般', '通常',
  '称为', '称作', '叫做', '是指', '定义', '表示', '采用', '满足', '得到', '失去', '根据', '按照',
  '计算', '分析', '过程', '关系', '文档', '模块', '章节', '部分', '内容', '问题', '结果',
  '情况', '形式', '方法', '作用', '条件', '区别', '两者', '主要因素', '影响',
  '开场白', '本章小结', '小结', '两个', '一个', '一种'
]);

const EDGE_NOISE_CHAR_RE =
  /^[的了在把被将而但若则即乃也又很更此该某这那反]/;
const TAIL_NOISE_CHAR_RE =
  /[的了把被将而但若则即也又很更这那其反第]$/;

function normalizeForDedup(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\s，。！？；：、,.!?;:'"“”‘’()（）[\]【】\-—]/g, '');
}

/**
 * 安全智能截断：绝不在 $...$ 数学公式或括号内部拦腰截断，彻底杜绝残缺 LaTeX 乱码！
 */
export function smartTruncatePreservingMath(str, maxLen = 72) {
  const clean = ensureCleanReadableText(str);
  if (clean.length <= maxLen) return clean;

  let inMath = false;
  let parenDepth = 0;
  let lastSafePunct = -1;
  let lastSafeIndex = -1;

  for (let i = 0; i < clean.length && i <= maxLen + 18; i++) {
    const ch = clean[i];
    if (ch === '$') {
      inMath = !inMath;
      if (!inMath && i <= maxLen + 14) {
        lastSafeIndex = i + 1;
      }
      continue;
    }
    if (!inMath) {
      if (ch === '(' || ch === '（' || ch === '[') parenDepth += 1;
      else if ((ch === ')' || ch === '）' || ch === ']') && parenDepth > 0) parenDepth -= 1;

      if (parenDepth === 0) {
        if (i <= maxLen) {
          lastSafeIndex = i + 1;
          if ('，。；、'.includes(ch) && i >= maxLen * 0.55) {
            lastSafePunct = i;
          }
        }
      }
    }
  }

  if (lastSafePunct > 0) {
    return clean.slice(0, lastSafePunct);
  }
  if (lastSafeIndex > 8) {
    return clean.slice(0, lastSafeIndex).replace(/[，、；：]+$/, '');
  }
  const sliced = clean.slice(0, maxLen);
  const dollarCnt = (sliced.match(/\$/g) || []).length;
  return dollarCnt % 2 === 1 ? sliced.slice(0, sliced.lastIndexOf('$')).trim() : sliced;
}

/**
 * 直接提取 >=2 字符的英文/数字词元与中文双字词集合（免去分配大量单字词元再丢弃的开销）
 */
function extractBigramSetFast(text) {
  const set = new Set();
  if (!text) return set;
  const lower = String(text).toLowerCase();
  const latinMatches = lower.match(/[a-z0-9_]{2,}/g);
  if (latinMatches) {
    for (let i = 0; i < latinMatches.length; i++) set.add(latinMatches[i]);
  }
  const cjkRuns = lower.match(/[\u4e00-\u9fff]{2,}/g);
  if (cjkRuns) {
    for (let r = 0; r < cjkRuns.length; r++) {
      const run = cjkRuns[r];
      for (let i = 0; i + 1 < run.length; i++) {
        set.add(run.slice(i, i + 2));
      }
    }
  }
  return set;
}

/**
 * 计算两个双字词集合的 Jaccard 相似度（含长度比上界快速剪枝）
 */
function computeBigramJaccard(setA, setB, minPossibleThreshold = 0) {
  const szA = setA.size;
  const szB = setB.size;
  if (szA === 0 || szB === 0) return 0;
  const minSz = szA < szB ? szA : szB;
  const maxSz = szA > szB ? szA : szB;
  if (minPossibleThreshold > 0 && minSz < maxSz * minPossibleThreshold) return 0;
  const smaller = szA <= szB ? setA : setB;
  const larger = szA <= szB ? setB : setA;
  let inter = 0;
  for (const t of smaller) {
    if (larger.has(t)) inter += 1;
  }
  const union = szA + szB - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * 对已净化文本执行快速句子级去重
 */
function deduplicateCleanSentences(sentences, alreadyClean = false) {
  const kept = [];
  const keptMeta = [];

  for (const raw of sentences) {
    const s = alreadyClean ? String(raw || '').trim() : ensureCleanReadableText(raw);
    if (!s || PAGE_MARKER_RE.test(s) || ANY_INTERNAL_MARKER_RE.test(s)) continue;
    const norm = normalizeForDedup(s);
    if (norm.length < 8) continue;

    const toks = extractBigramSetFast(s);
    // 数字签名：两句仅数值/编号不同（如不同页、不同工况的同型结论）属于不同知识点，不可当作重复删除
    const numSig = (s.match(/\d+(?:\.\d+)?/g) || []).join(',');
    let redundant = false;

    for (let i = 0; i < keptMeta.length; i++) {
      const prev = keptMeta[i];
      if (prev.norm === norm || prev.norm.includes(norm)) {
        redundant = true;
        break;
      }
      if (norm.includes(prev.norm) && norm.length > prev.norm.length + 4) {
        kept[i] = s;
        keptMeta[i] = { norm, toks, numSig };
        redundant = true;
        break;
      }
      if (
        !(numSig && prev.numSig && numSig !== prev.numSig) &&
        computeBigramJaccard(toks, prev.toks, 0.78) >= 0.78
      ) {
        redundant = true;
        break;
      }
    }

    if (!redundant) {
      kept.push(s);
      keptMeta.push({ norm, toks, numSig });
    }
  }
  return kept;
}

const SECONDARY_CLAUSE_SPLIT_RE =
  /(?:或|与|及|因|(?<!反|进|从|因|然)而|中|内(?![聚能摩擦积力部存核压径阻容])|外|上|下|前|后|间|处|时)/g;
const DOMAIN_TERM_SUFFIX_RE =
  /(?:含水层|隔水层|透水层|包气带|饱水带|给水度|持水度|孔隙度|渗透系数|导水系数|水力梯度|零通量边界|流量过程线|蒸散发|接触带泉|接触泉|溢流泉|侵蚀泉|断层泉|上升泉|下降泉|排泄区|补给区|径流区|分布函数|概率密度|统计量|抽样分布|自由度|置信区间|假设检验|随机变量|随机样本|随机现象|估计量|传递函数|脉冲响应|频率响应|状态空间|稳定性判据|劳斯判据|奈奎斯特|相位裕度|幅值裕度|特征方程|稳态误差|终值定理|误差系数|导热系数|传热系数|对流换热|粘滞性|黏滞性|切应力|水头损失|测压管水头|动量方程|能量方程|连续性方程|弯矩|剪力|正应力|挠度|复杂度|神经网络|梯度下降|过拟合|热力学|换热器|回流比|活化能)$/;

/**
 * 在已净化的中文专业文本上提取纯净名词短语词频（拒绝盲目 5-gram 滑窗切出 "层失去水量" 及截断残词 "水层/出露原"）
 */
function extractCandidateTermsFast(purifiedText) {
  const counts = new Map();
  const addTerm = (rawTerm, weight) => {
    const t = String(rawTerm || '')
      .replace(EDGE_NOISE_CHAR_RE, '')
      .replace(TAIL_NOISE_CHAR_RE, '')
      .trim();
    if (t.length < 2 || t.length > 8) return;
    if (STOP_WORDS.has(t) || EDGE_NOISE_CHAR_RE.test(t) || TAIL_NOISE_CHAR_RE.test(t)) return;
    // 排除纯方位/单笔画叠字噪声（如 "下下"、"一一"）
    if (/^(.)\1+$/.test(t) || /^[一二三四五六七八九十上下左右前后内外]+$/.test(t)) return;
    const bonus = DOMAIN_TERM_SUFFIX_RE.test(t) ? 1.45 : 1.0;
    counts.set(t, (counts.get(t) || 0) + weight * bonus);
  };

  const strippedText = String(purifiedText || '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^---\s*第\s*\d+\s*页\s*---$/gm, '');

  const cleanPhrases = strippedText
    .split(CJK_GRAMMAR_SPLIT_RE)
    .map((x) => x.trim())
    .filter((x) => x.length >= 2);

  for (const phrase of cleanPhrases) {
    if (phrase.length <= 7) {
      addTerm(phrase, phrase.length >= 3 ? 2.1 : 1.35);
      // 若短语内部仍带并列连词（如 "补给与排泄"、"岩脉或侵入体"），同步登记两侧独立名词
      if (/[或与及]/.test(phrase)) {
        for (const sub of phrase.split(/[或与及]/)) {
          if (sub.length >= 2) addTerm(sub, 1.5);
        }
      }
      continue;
    }

    // 对超过 7 字的复合名词串，先按方位/并列连词拆为自然名词组件（如 "岩脉或侵入体与围岩接触带" -> "岩脉"、"侵入体"、"围岩接触带"）
    const subParts = phrase
      .split(SECONDARY_CLAUSE_SPLIT_RE)
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);

    for (const sp of subParts) {
      if (sp.length <= 7) {
        addTerm(sp, sp.length >= 3 ? 1.8 : 1.2);
      } else {
        // 超长连写名词串仅提取首部与尾部高信息量专业后缀（绝不全位置滑窗制造动词跨界碎词！）
        const sufMatch = sp.match(DOMAIN_TERM_SUFFIX_RE);
        if (sufMatch) {
          addTerm(sufMatch[0], 2.2);
          const prefix = sp.slice(0, sp.length - sufMatch[0].length);
          if (prefix.length >= 2 && prefix.length <= 5) addTerm(prefix, 1.3);
        } else {
          addTerm(sp.slice(0, 4), 1.0);
          addTerm(sp.slice(-4), 1.1);
        }
      }
    }
  }
  return counts;
}

function extractDistinctKeywordsFromTermMap(tfMap, titleHint, docFreqMap, totalDocs, limit = 6) {
  const titleNorm = cleanHeadingTitle(String(titleHint || ''));
  const entries = Array.from(tfMap.entries());
  const superTermCandidates = entries
    .filter(([t]) => t.length >= 3 && t.length <= 7)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 80);

  const scored = entries
    .map(([term, count]) => {
      const df = docFreqMap.get(term) || 1;
      const idf = Math.log((totalDocs + 1) / (df + 0.5)) + 1;
      const inTitleBoost = titleNorm && titleNorm.includes(term) ? 2.4 : 1.0;
      const lenBoost = term.length >= 4 ? 1.7 : term.length === 3 ? 1.55 : 0.92;

      // 关键防截断规则：若短词（如“水层”“含水”“机变量”）是某个高频完整复合词（如“含水层”“随机变量”）的子串，强烈抑制残缺短词！
      let subFragmentPenalty = 1.0;
      if (term.length <= 3) {
        const threshold = count * 0.4;
        const hasCompleteSuperTerm = superTermCandidates.some(
          ([other, otherCnt]) => other.length > term.length && otherCnt >= threshold && other.includes(term)
        );
        if (hasCompleteSuperTerm) subFragmentPenalty = 0.16;
      }

      return { term, score: count * idf * inTitleBoost * lenBoost * subFragmentPenalty };
    })
    .sort((a, b) => b.score - a.score || b.term.length - a.term.length);

  const selected = [];
  for (const cand of scored) {
    if (selected.length >= limit) break;
    if (selected.some((s) => s.includes(cand.term) || cand.term.includes(s))) continue;
    selected.push(cand.term);
  }
  return selected;
}

const SUBSTANTIVE_PROSE_CJK_RE = /(?![一二丨口十])[\u4e00-\u9fff]/g;

function cleanSentencePrefixAndNoise(rawStr) {
  let s = trimDanglingOcrFormulaTail(
    repairMathEllipsisArtifacts(ensureCleanReadableText(rawStr), false)
  );
  if (!s) return '';
  // 彻底剥离任何残留的 Markdown 标题井号、项目符号伪影与列表编号
  s = s
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[Øø»«›‹•●▪◆—–|丨-]+\s*/, '')
    .replace(/\s*[|丨]+$/, '')
    .replace(/^(?:[(（]?[a-dA-D0-9①②③④⑤⑥]+[)）.、]\s*)+/, '')
    .trim();
  if (!s) return '';
  if (/[：:]$/.test(s)) {
    if (s.length < 28) return '';
    s = s.replace(/[：:]+$/, '。');
  }
  if (isBrokenSymbolSoupOrNoise(s)) return '';
  if (isRawExerciseOrCorruptFragment(s)) return '';
  if (TRANSITIONAL_FILLER_RE.test(s)) return '';

  // 要求至少具备 4 个实质汉字（排除仅含“一/二”加一堆乱码符号的扫描伪行）
  const substantiveCjk = (s.match(SUBSTANTIVE_PROSE_CJK_RE) || []).length;
  if (substantiveCjk < 4) return '';

  // 排除无谓语、无标点的短标题复读句
  if (s.length <= 16 && !/[，。！？；：=≤≥≈<>]/.test(s)) return '';

  // 排除明显被 PDF 断行截断的悬空残句（如“参数应当满足”“①密度函数α”“抽取了一个简”“有以下”“1250，”）
  if (/[，,、]$/.test(s)) {
    const trimmed = s.replace(/[，,、]+$/, '').trim();
    if (
      trimmed.length < 24 ||
      /(?:以下|如下|为|是|有|即|如|简|统|收缩而|应当满足|应满足|需满足|其结果为[（(][^）)]*[)）][：:]?\s*\d+)$/.test(
        trimmed
      )
    ) {
      return '';
    }
    s = `${trimmed}。`;
  } else if (
    /(?:一个简|有以下|如下|的是|为的|中的|于的|收缩而|应当满足|应满足|需满足|必须满足|可表示为|可表达为|表达式为|计算式为|动量方程为|能量方程为|密度函数为|分布函数为|[①②③④⑤]\s*密度函数\s*[α-ωA-Za-z]?)$/.test(
      s
    )
  ) {
    return '';
  }

  // 拦截双层分式/指数在 PDF 中坍缩成的乱序碎片句（如 "n -1 -x{ 1 2 2 n x e , x > 0"、"S*2_σ 1 1 2 证明"、"令 i σ Z = σ 服从 χ n 分布"）
  if (
    /(?:\|\s*){2,}|\*\d+\s*_[α-ωA-Za-z]|(?:\b\d\s+){2,}(?:\d|[a-z])\b|\bi\s+σ\s+Z\s*=\s*σ/i.test(s) ||
    (s.includes('{') && !s.includes('}'))
  ) {
    return '';
  }

  // 自动闭合句尾未闭合的中文括号附注（如 "（不作要求，帮助理解 F(n_1,n_2) 定义" -> "...定义）"）
  const openCnParens = (s.match(/（/g) || []).length;
  const closeCnParens = (s.match(/）/g) || []).length;
  if (openCnParens === closeCnParens + 1 && s.lastIndexOf('（') > s.lastIndexOf('）')) {
    s = /[。！？]$/.test(s) ? `${s.slice(0, -1)}）${s.slice(-1)}` : `${s}）`;
  }

  const formatted = formatInlineEquationsInProse(s);
  // 剥离已验证合法的 $...$ 公式块后，审计剩余纯叙述文本的汉字纯度（防止局部短公式掩护前半句 OCR 图表乱码！）
  const outsideMath = formatted.replace(/\$[^$\n]+\$/g, '').trim();
  if (outsideMath.length > 0) {
    const outsideNonSpace = outsideMath.replace(/\s+/g, '').length || 1;
    if (!/\$[^$\n]+\$/.test(formatted) && substantiveCjk / outsideNonSpace < 0.34) {
      return '';
    }
    if (/\$[^$\n]+\$/.test(formatted) && outsideNonSpace >= 12 && substantiveCjk / outsideNonSpace < 0.25) {
      return '';
    }
  }
  return formatted;
}

const NON_STITCH_NEW_BLOCK_HEAD_RE =
  /^(?:#{1,6}\s+|【|\*\*|\d+[.、)）]|[(（][一二三四五六七八九十0-9a-dA-D]+[)）]|[一二三四五六七八九十]+[、.．]|第\s*[一二三四五六七八九十百零0-9]+\s*[章节篇讲部]|[①②③④⑤⑥⑦⑧⑨⑩]|[-*•●▪◆▸]|例题?\s*\d|解[：:\s]|证明[：:\s]|答[：:\s]|\$\$)/;

function splitPropositionsFast(purifiedBlock) {
  const rawLines = String(purifiedBlock || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(
      (l) =>
        l &&
        !PAGE_MARKER_RE.test(l) &&
        !ANY_INTERNAL_MARKER_RE.test(l) &&
        !isBrokenSymbolSoupOrNoise(l)
    );

  // 跨页断句智能缝合：修复 PDF/Word 翻页边界处未结束的长句与下一页首行续句被拆成“悬空前半句 + 无主语后半句”的失真问题
  const lines = [];
  for (let i = 0; i < rawLines.length; i++) {
    const cur = rawLines[i];
    if (lines.length > 0) {
      const prev = lines[lines.length - 1];
      const prevNoTerminal = !/[。！？；!?：:.]$/.test(prev);
      const prevIsHeadingLike =
        /^#{1,6}\s+/.test(prev) ||
        ((CHAPTER_HEADING_RE.test(prev) || SECTION_HEADING_RE.test(prev)) && prev.length <= 54);
      const curIsHeadingOrList =
        NON_STITCH_NEW_BLOCK_HEAD_RE.test(cur) ||
        ((CHAPTER_HEADING_RE.test(cur) || SECTION_HEADING_RE.test(cur)) && cur.length <= 54);
      const prevCjk = (prev.match(/[\u4e00-\u9fff]/g) || []).length;
      const curCjk = (cur.match(/[\u4e00-\u9fff]/g) || []).length;
      const prevDangling =
        /[，,、的了着在把被将对由从与和及或而但若当使让向于为是]$/.test(prev) ||
        (prev.length >= 18 && prevCjk >= 10 && /[\u4e00-\u9fff）)]$/.test(prev));

      if (
        prevNoTerminal &&
        !prevIsHeadingLike &&
        !curIsHeadingOrList &&
        prevDangling &&
        curCjk >= 4 &&
        cur.length >= 8 &&
        prev.length + cur.length <= 240
      ) {
        const joinSpace = /[A-Za-z0-9]$/.test(prev) && /^[A-Za-z0-9]/.test(cur) ? ' ' : '';
        lines[lines.length - 1] = `${prev}${joinSpace}${cur}`;
        continue;
      }
    }
    lines.push(cur);
  }

  const rawList = [];
  for (const line of lines) {
    // 任何 Markdown 标题行（# / ## / ###）绝对跳过，严禁泄露 "## 3.影响..." 进入正文或选择题选项！
    if (/^#{1,6}\s+/.test(line)) continue;
    if (
      !INLINE_THEOREM_EXAMPLE_RE.test(line) &&
      (CHAPTER_HEADING_RE.test(line) || SECTION_HEADING_RE.test(line)) &&
      line.length <= 54 &&
      !/[。！？；!?=]/.test(line)
    ) {
      continue;
    }
    const deglued = line
      // 汉字后紧贴的 ASCII 逗号统一为中文逗号（“这样 ,dt 时段” -> “这样，dt 时段”）
      .replace(/([\u4e00-\u9fff])[ \t]*,[ \t]*/g, '$1，')
      // 未闭合括号 + 短拉丁乱码桥接到下一句（“…之比），即[ tas因为液流…”）-> 句号断开
      .replace(/[ \t]*[，,][ \t]*(?:即|得|则|有)[ \t]*[[(（{][A-Za-z \t]{0,10}(?=[\u4e00-\u9fff])/g, '。')
      // 段内被拼接的列表编号（“…可表达为4. 如果想求出…”）-> 断开（排除 图/表/式/例/第/节/章 后的编号）
      .replace(/([\u4e00-\u9fff])(?<![图表式例第节章])[ \t]*(?=[1-9]\d?[.、．][ \t]*[\u4e00-\u9fff])/g, '$1\n');
    const parts = deglued
      .split(/(?<=[。！？；!?])\s*|\n/)
      .map((p) => cleanSentencePrefixAndNoise(p))
      .filter((p) => p.length >= 10);
    if (parts.length > 0) {
      rawList.push(...parts);
    } else if (line.length >= 10) {
      const cleanedSingle = cleanSentencePrefixAndNoise(line);
      if (cleanedSingle.length >= 10) rawList.push(cleanedSingle);
    }
  }
  return deduplicateCleanSentences(rawList, true);
}

function splitOutsideParensCommas(str) {
  const res = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if ((ch === ',' || ch === '，' || ch === ';' || ch === '；') && depth === 0) {
      res.push(str.slice(start, i));
      start = i + 1;
    }
  }
  res.push(str.slice(start));
  return res;
}

// 例题中的单变量纯数值已知条件（如 "A_2 = 0.4m"、"d = 200 mm"、"p = 15.0 kN"），不属于小节核心理论公式
const SCALAR_UNIT_ASSIGNMENT_RE =
  /^[A-Za-z](?:_?\{?[0-9A-Za-z]+\}?)?\s*=\s*-?\d+(?:\.\d+)?\s*(?:mm|cm|dm|km|m|kg|g|t|s|h|min|Pa|kPa|MPa|GPa|N|kN|MN|W|kW|MW|J|kJ|V|kV|A|Hz)\b/;

function extractInlineEquationsFast(purifiedText) {
  const matches = [];
  const seenKeys = new Set();

  const tryAdd = (rawCandidate) => {
    for (const sub of splitOutsideParensCommas(rawCandidate)) {
      const trimmedSub = sub.trim().replace(/[，。；,.;+\-*/]+$/, '');
      if (!trimmedSub) continue;
      const norm = normalizeEquationToLatex(trimmedSub);
      if (!norm || !isCleanCompleteEquation(norm)) continue;
      if (SCALAR_UNIT_ASSIGNMENT_RE.test(norm)) continue;
      const key = norm.replace(/\s+/g, '');
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      matches.push(`$${norm}$`);
    }
  };

  // 逐行扫描（严禁跨换行 \n 拼接出残缺多行公式块，且跳过例题题干中的具体已知数值赋值！）
  const lines = String(purifiedText || '').replace(/\r\n/g, '\n').split('\n');
  const latexRe = /\$\$([^\n]+?)\$\$|\\\[([^\n]+?)\\\]|\$([^\n$]+?)\$|\\\(([^\n)]+?)\\\)|\\ce\{([^}\n]+)\}/g;
  const eqRe =
    /(?:-?\d+(?:\.\d+)?[ \t]*(?:<=|>=|<|>|≤|≥)[ \t]*[A-Za-zα-ωΑ-ΩΔΦΨΩ][A-Za-z0-9_'′^{}() \t]*|[A-Za-zα-ωΑ-ΩΔΦΨΩρστωηλ∂∇][A-Za-z0-9_'′^{}()[\]*/+\-·% \t]{0,36}?)(?:>=|<=|!=|=|≤|≥|≈|∝|<|>|(?<!\d[ \t]*)~(?=[ \t]*(?:(?:N|t|F|B|U|P|Exp)\b|χ|\\chi|\\Gamma|Γ)))[ \t]*[A-Za-z0-9_'′^{}()[\]*/+\-·.,% \t=<>≤≥≈∝~∞∂∇∑∫√α-ωΑ-ΩΔΦΨΩρστωηλ⋯…\\]+/g;

  for (const line of lines) {
    const trimmedLine = line.trim();
    if (!trimmedLine || trimmedLine.length < 4) continue;
    if (/^(?:【?例\s*\d|例题?\s*\d)/.test(trimmedLine)) continue;
    let m;
    latexRe.lastIndex = 0;
    while ((m = latexRe.exec(trimmedLine)) !== null) {
      if (m[5]) {
        const ce = `\\ce{${m[5]}}`;
        if (!seenKeys.has(ce)) {
          seenKeys.add(ce);
          matches.push(`$${ce}$`);
        }
      } else {
        tryAdd(m[1] || m[2] || m[3] || m[4] || '');
      }
    }
    const withoutLatex = trimmedLine.replace(latexRe, ' ');
    eqRe.lastIndex = 0;
    while ((m = eqRe.exec(withoutLatex)) !== null) {
      const cleanEq = m[0].trim().replace(/[，。；,.;+\-*/]+$/, '');
      tryAdd(cleanEq);
    }
  }
  return matches.slice(0, 6);
}

/**
 * 解析清洗后文本中的逐页内容映射表（pageNum -> 该页完整正文），用于逐页阅读零遗漏审计
 */
function parsePageContentMap(cleanedText) {
  const pageMap = new Map();
  if (!cleanedText) return pageMap;
  const lines = String(cleanedText).split('\n');
  let curPage = null;
  let buf = [];

  const flush = () => {
    if (curPage !== null) {
      const body = buf
        .filter((l) => !ANY_INTERNAL_MARKER_RE.test(l.trim()) && !isBrokenSymbolSoupOrNoise(l))
        .join('\n')
        .trim();
      if (body) {
        const prev = pageMap.get(curPage);
        pageMap.set(curPage, prev ? `${prev}\n${body}` : body);
      }
    }
    buf = [];
  };

  for (const line of lines) {
    const pm = line.trim().match(PAGE_MARKER_RE);
    if (pm) {
      flush();
      curPage = Number(pm[1]);
    } else {
      buf.push(line);
    }
  }
  flush();
  return pageMap;
}

function formatPageSpan(pageNumbers) {
  const sorted = Array.from(new Set((pageNumbers || []).filter((n) => Number.isFinite(n)))).sort(
    (a, b) => a - b
  );
  if (sorted.length === 0) return '';
  if (sorted.length === 1 || sorted[0] === sorted[sorted.length - 1]) {
    return `第 ${sorted[0]} 页`;
  }
  return `第 ${sorted[0]}–${sorted[sorted.length - 1]} 页`;
}

/**
 * 逐页全覆盖审计与补漏：若任何有效正文页未归入章节树，自动按页序精确补入对应章节，确保 100% 零遗漏
 */
function auditAndRescueMissingPages(structuredChapters, pageContentMap) {
  if (!pageContentMap || pageContentMap.size === 0) return structuredChapters;

  const covered = new Set();
  for (const ch of structuredChapters) {
    for (const sec of ch.sections) {
      for (const chk of sec.chunks) {
        for (const p of chk.pageNumbers || []) covered.add(p);
      }
    }
  }

  const allSubstantivePages = Array.from(pageContentMap.entries())
    .filter(([, body]) => body.length >= 6)
    .map(([p]) => p)
    .sort((a, b) => a - b);

  for (const pNum of allSubstantivePages) {
    if (covered.has(pNum)) continue;
    const body = pageContentMap.get(pNum);
    if (!body) continue;

    // 定位最邻近的前序章节，若无则放入第一章
    let targetChap = structuredChapters[0];
    for (const ch of structuredChapters) {
      const chapPages = ch.sections
        .flatMap((s) => s.chunks.flatMap((c) => c.pageNumbers || []))
        .filter((n) => Number.isFinite(n));
      if (chapPages.length > 0 && Math.min(...chapPages) <= pNum) {
        targetChap = ch;
      }
    }

    if (!targetChap) {
      targetChap = {
        chapterId: 'c1',
        chapNum: 1,
        chapterTitle: '模块 1：核心理论精讲',
        sections: []
      };
      structuredChapters.push(targetChap);
    }

    const rescueChunk = {
      chunkId: `chk_rescue_p${pNum}`,
      index: 100000 + pNum,
      pageHint: `第 ${pNum} 页`,
      pageNumbers: [pNum],
      headingHint: '',
      startOffset: 0,
      endOffset: body.length,
      overlapPrefixLen: 0,
      text: body
    };
    // 并入页码最邻近的前序小节（不另起碎节），保证页码全覆盖的同时不增加碎片
    let hostSec = null;
    let hostMax = -1;
    for (const sec of targetChap.sections) {
      const pgs = sec.chunks.flatMap((c) => c.pageNumbers || []).filter((n) => Number.isFinite(n));
      if (!pgs.length) continue;
      const mx = Math.max(...pgs);
      const mn = Math.min(...pgs);
      if (mn <= pNum && mx > hostMax) {
        hostSec = sec;
        hostMax = mx;
      }
    }
    if (hostSec) {
      hostSec.chunks.push(rescueChunk);
    } else if (targetChap.sections.length > 0) {
      targetChap.sections[0].chunks.unshift(rescueChunk);
    } else {
      targetChap.sections.push({ title: '', explicitHeading: false, chunks: [rescueChunk] });
    }
    covered.add(pNum);
  }

  return structuredChapters;
}

function expandChunksByHeadings(chunks, profile) {
  const subUnits = [];

  for (const ch of chunks) {
    const fullText = String(ch.text || '');
    const coreText =
      ch.overlapPrefixLen > 0 && ch.overlapPrefixLen < fullText.length - 16
        ? fullText.slice(ch.overlapPrefixLen).trim()
        : fullText;
    const lines = coreText.split('\n');
    let curLines = [];
    let curHeading = ch.headingHint || '';

    const flush = () => {
      const txt = curLines.join('\n').trim();
      if (txt) {
        subUnits.push({
          ...ch,
          text: txt,
          headingHint: curHeading,
          overlapPrefixLen: 0
        });
      }
      curLines = [];
    };

    for (const line of lines) {
      const trimmed = line.trim();
      if (DOC_MARKER_RE.test(trimmed)) {
        flush();
        continue;
      }
      if (
        trimmed.length <= 120 &&
        (isChapterHeadingLine(trimmed, profile) ||
          isPrimarySectionHeadingLine(trimmed, profile) ||
          END_OF_CHAPTER_EXERCISE_RE.test(trimmed.replace(/^#{1,6}\s*/, '').replace(/\s+/g, '')))
      ) {
        flush();
        curHeading = trimmed;
        curLines.push(trimmed);
      } else {
        curLines.push(line);
      }
    }
    flush();
  }
  return subUnits;
}

const secChars = (sec) => sec.chunks.reduce((n, c) => n + c.text.length, 0);

/**
 * 清理课程/教材展示标题：修复《《》》双书名号、书名号内多余空格，剥离 Z-Library / ISBN / 出版社 / 重复作者等文件名噪声
 */
export function cleanCourseDisplayTitle(rawTitle) {
  let t = String(rawTitle || '')
    .trim()
    .replace(/\s*期末复习工作台$/, '')
    .trim();
  // 若外层包裹了一对《…》且内部本身已含书名号（如 v7 缓存的《《水文统计学》（第一版）…》），先剥离最外层《》
  if (/^《.*《/.test(t) && t.endsWith('》')) {
    t = t.slice(1, -1).trim();
  }
  t = t
    .replace(/\.(pdf|docx|pptx|md|markdown|txt|csv)$/i, '')
    .replace(/[（(]\s*(?:z-?library|anna'?s\s*archive|libgen|1lib|zlib)[^)）]*[)）]/gi, '')
    .replace(/\[\s*(?:z-?library|anna'?s\s*archive|libgen|1lib|zlib)[^\]]*\]/gi, '')
    .replace(/\b(?:z-?library|anna'?s\s*archive|libgen)\b/gi, '')
    .replace(/(?:ISBN[:：]?\s*)?97[89][-\s]?\d[\d\s-]{2,}[\dXx]?(?=$|\s|[》)）\]])/gi, '')
    .replace(/(?:ISBN[:：]?\s*)?\b7-\d{3,5}-\d{3,5}-[\dXx]\b/gi, '')
    .replace(/\s*[，,_\s]*[\u4e00-\u9fff]{2,12}(?:出版社|出版集团|书局|印书馆)(?:有限公司)?.*$/, '')
    .replace(/[_\s]+/g, ' ')
    .trim();
  // 重复的括号作者信息 “(束龙仓, 陶月赞主编, 束龙仓, 陶月赞主编...)” 只保留去重后的前 2~3 位作者
  t = t.replace(/[（(]([^()（）]{2,240})[)）]/g, (m, inner) => {
    if (/^第.版$|^\d{4}$|版$/.test(inner.trim())) return m;
    const parts = inner
      .split(/[，,、;；]/)
      .map((x) => x.trim())
      .filter(Boolean);
    const uniq = [];
    for (const x of parts) {
      const bare = x.replace(/(?:主编|编著|著|编|译)$/, '').trim();
      if (!uniq.some((u) => u === x || (bare.length >= 2 && u.replace(/(?:主编|编著|著|编|译)$/, '').trim() === bare))) {
        uniq.push(x);
      }
    }
    const joined = uniq.slice(0, 3).join('，');
    return joined ? `（${joined}）` : '';
  });
  // 去除不闭合的半截括号尾巴
  t = t.replace(/[（(][^)）]*$/, '').replace(/\[[^\]]*$/, '').trim();
  // 修复重复书名号、收紧书名号与中文括号内侧空格（如 "《水利工程经济 （蔡守华主编） 》" -> "《水利工程经济（蔡守华主编）》"）
  t = t.replace(/《+/g, '《').replace(/》+/g, '》');
  const openCount = (t.match(/《/g) || []).length;
  const closeCount = (t.match(/》/g) || []).length;
  if (closeCount > openCount && t.endsWith('》')) {
    t = t.slice(0, -1).trim();
  }
  t = t
    .replace(/《\s+/g, '《')
    .replace(/\s+》/g, '》')
    .replace(/([\u4e00-\u9fff])\s+（/g, '$1（')
    .replace(/）\s+》/g, '）》')
    .replace(/\s{2,}/g, ' ')
    .replace(/[，,、\s]+$/, '')
    .trim();
  return t;
}

/** 将展示标题包裹为工作台标题，已含《》时不再重复加书名号 */
export function formatWorkbenchTitle(rawTitle) {
  const raw = String(rawTitle || '').trim();
  const hadWorkbenchSuffix = /期末复习工作台$/.test(raw);
  const t = cleanCourseDisplayTitle(raw);
  if (!t) return '专业课程期末复习工作台';
  if (t.includes('工作台') && !hadWorkbenchSuffix) return t;
  if (/^《[^》]+》$/.test(t)) return `${t}期末复习工作台`;
  if (/^《[^》]+》/.test(t)) return `${t} 期末复习工作台`;
  return `《${t}》期末复习工作台`;
}

/** 章节标题质量评分（OCR 错字页眉多数投票选优） */
function scoreChapterTitleBody(title) {
  const body = String(title || '')
    .replace(/^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章节篇讲部]|[1-9]\d?(?:\.\d{1,2})+)\s*/, '')
    .trim();
  let sc = 0;
  const cjk = (body.match(/[\u4e00-\u9fff]/g) || []).length;
  if (cjk < 2) sc -= 8;
  if (isValidSlideTopicTitle(body, 30)) sc += 4;
  if (/[A-Z]{2,}/.test(body)) sc -= 8;
  if (/[◎○●□■◇◆¤※★☆]/.test(body)) sc -= 8;
  if (/站$/.test(body)) sc -= 5;
  if (/^\d{2,3}\s/.test(body)) sc -= 6;
  return sc;
}

const GENERIC_SUBSPLIT_TITLE_RE = /^(?:概述|引言|小结|总结|本章小结|本节小结|简介|前言|绪论|附注|说明)$/;

function secBodyChars(sec) {
  if (!sec || !sec.chunks?.length) return 0;
  const full = sec.chunks.map((c) => c.text).join('\n').trim();
  const lines = full.split('\n');
  if (lines.length <= 1) return Math.max(0, full.length - (sec.title?.length || 0));
  return lines.slice(1).join('\n').trim().length;
}

/**
 * 尝试将一个严重偏大（如 > 3800 字或跨 >= 8 页且 > 2400 字）的“整坨”小节，按其内部真实子标题或新页主题切分为语义清晰的独立知识点小节
 * 注意：若本章已具备 >= 3 个显式“X.Y / 第X节”标准教材节体系（isWellSectionedChapter = true），则尊重原书节结构，绝不把表格行（如“土渠”“小河”）或四级小点拆成与 7.1/7.2 平级的伪节！
 */
function splitOversizedSectionBySubTopics(
  sec,
  profile,
  maxSectionChars,
  parentMajor = null,
  isWellSectionedChapter = false
) {
  const totalLen = secChars(sec);
  const pageSet = new Set(sec.chunks.flatMap((c) => c.pageNumbers || []).filter(Number.isFinite));
  const mergedPreview =
    !isWellSectionedChapter && !sec.explicitHeading ? sec.chunks.map((c) => c.text).join('\n') : '';
  const hasExplicitInternalMarkers =
    !isWellSectionedChapter &&
    !sec.explicitHeading &&
    /(?:^|\n)\s*(?:【[\u4e00-\u9fffA-Za-z0-9（）()·\s—-]{2,24}】[：:\s]*$|\*\*[\u4e00-\u9fffA-Za-z0-9（）()·\s—-]{2,24}\*\*[：:\s]*$|[一二三四五六七八九十]+、|[(（][一二三四五六七八九十]+[)）]|###+\s)/m.test(
      mergedPreview
    );

  if (isWellSectionedChapter) {
    if (totalLen <= 11000 && (pageSet.size < 14 || totalLen < 6500)) {
      return [sec];
    }
  } else if (hasExplicitInternalMarkers) {
    if (totalLen < 680) return [sec];
  } else if (!sec.explicitHeading) {
    if (totalLen <= 2200 && (pageSet.size < 6 || totalLen < 1000)) {
      return [sec];
    }
  } else if (totalLen <= 3400 && (pageSet.size < 7 || totalLen < 1100)) {
    return [sec];
  }

  // 把各 chunk 按行展开并保留对应页码
  const lineEntries = [];
  for (const ch of sec.chunks) {
    const chLines = String(ch.text || '').split('\n');
    for (let li = 0; li < chLines.length; li++) {
      lineEntries.push({
        text: chLines[li],
        isChunkStart: li === 0,
        chunk: ch
      });
    }
  }

  const baseTitleKey = canonicalHeadingIdentity(sec.title || '').key;
  const isCandidateSubSplit = (rawLine, idx) => {
    if (idx === 0) return null;
    const t = rawLine.trim();
    if (!t || t.length < 2 || t.length > 36) return null;
    if (PAGE_MARKER_RE.test(t) || ANY_INTERNAL_MARKER_RE.test(t)) return null;
    if (AGENDA_HEADER_RE.test(t.replace(/\s+/g, ''))) return null;
    if (INLINE_THEOREM_EXAMPLE_RE.test(t)) return null;

    // 1. 显式三级子标题（一、/二、/（一）/1.1.1/1. 独立短主题/###）
    if (isInternalSubHeadingLine(t, profile)) {
      // 若原章已有规范 X.Y 节体系，绝不把列表序号 "1. 压缩性" / "2. 表面张力" 越级晋升为章级节
      if (isWellSectionedChapter && /^[1-9]\d?[.、]/.test(t)) return null;
      // 三级编号必须与所属章/节主章号一致（拦截目录页残留的 3.1.1 / 5.1.1 / 9.1.1 跨章条目）
      const triM = t.match(/^([1-9]\d?)\.(\d{1,2})\.\d{1,2}/);
      if (triM && Number.isFinite(parentMajor) && Number(triM[1]) !== parentMajor) return null;
      const cleaned = cleanHeadingTitle(t.replace(/^###+\s*/, ''));
      const innerBody = cleaned
        .replace(/^(?:[1-9]\d?(?:\.\d{1,2}){1,3}|[一二三四五六七八九十]+、|[(（][一二三四五六七八九十]+[)）])\s*/, '')
        .trim();
      if (innerBody.length < 2 || GENERIC_SUBSPLIT_TITLE_RE.test(innerBody)) return null;
      if (cleaned.length >= 2 && canonicalHeadingIdentity(cleaned).key !== baseTitleKey) {
        return cleaned;
      }
    }

    // 2. 讲义/复习笔记中常见的【核心专题】或 **核心专题** 独立标记行（排除【例】【解】【证明】【注】）
    if (!isWellSectionedChapter) {
      const bracketOrBoldM =
        t.match(/^【([\u4e00-\u9fffA-Za-z0-9（）()·\s—-]{2,24})】[：:\s]*$/) ||
        t.match(/^\*\*([\u4e00-\u9fffA-Za-z0-9（）()·\s—-]{2,24})\*\*[：:\s]*$/);
      if (bracketOrBoldM) {
        const inner = cleanHeadingTitle(bracketOrBoldM[1]);
        if (
          inner.length >= 2 &&
          !/^(?:例\s*\d*|例题\s*\d*|解|证明|答|注|注意|提示|思考|习题|小结|总结)$/.test(inner) &&
          !GENERIC_SUBSPLIT_TITLE_RE.test(inner) &&
          canonicalHeadingIdentity(inner).key !== baseTitleKey
        ) {
          return inner;
        }
      }
    }

    // 3. 课件中常见的“核心概念名：...”作为新切片首行（仅在无标准 X.Y 节的讲义/课件中启用，防止教材表格行“土渠”“小河”被误拆为小节）
    if (!isWellSectionedChapter && lineEntries[idx].isChunkStart) {
      const colonM = t.match(/^([\u4e00-\u9fffA-Za-zχ²α-ω0-9（）()-]{2,14})[：:]/);
      if (colonM) {
        const label = colonM[1].trim();
        if (
          isValidSlideTopicTitle(label, 14) &&
          !/^(?:注|注意|例|例题|解|证明|说明|分析|思考|习题|结论|定理|引理|推论|定义|公式|式中|其中|因此|所以|但是|然而)/.test(label) &&
          canonicalHeadingIdentity(label).key !== baseTitleKey
        ) {
          return label;
        }
      }
      // 4. 独立短主题行（位于新切片首行，通过严格的幻灯片名词标题校验）
      if (
        isValidSlideTopicTitle(t, 20) &&
        !/^(?:例|解|证明|分析|注意|思考|习题|小结)/.test(t) &&
        canonicalHeadingIdentity(t).key !== baseTitleKey
      ) {
        return cleanHeadingTitle(t);
      }
    }
    return null;
  };

  // 收集候选切分点（要求相邻切分点间隔 >= 320 字符，且若首行本身也是【第一部分...】显式标记则同步修正首节标题）
  const firstBracketM =
    !isWellSectionedChapter &&
    (lineEntries[0]?.text.trim().match(/^【([\u4e00-\u9fffA-Za-z0-9（）()·\s—-]{2,24})】[：:\s]*$/) ||
      lineEntries[0]?.text.trim().match(/^\*\*([\u4e00-\u9fffA-Za-z0-9（）()·\s—-]{2,24})\*\*[：:\s]*$/));
  const leadExplicitTitle = firstBracketM ? cleanHeadingTitle(firstBracketM[1]) : sec.title;

  const splitPoints = [];
  let charsSinceSplit = 0;
  for (let i = 0; i < lineEntries.length; i++) {
    const candTitle = charsSinceSplit >= 320 ? isCandidateSubSplit(lineEntries[i].text, i) : null;
    if (candTitle) {
      splitPoints.push({ idx: i, title: candTitle });
      charsSinceSplit = 0;
    } else {
      charsSinceSplit += lineEntries[i].text.length + 1;
    }
  }

  if (splitPoints.length === 0) {
    // 无显式子标题但依然超长：采用「语义内聚守卫 + 词汇相似度低谷（TextTiling）」按自然话题转换边界切分，绝不在证明/推导/例题/并列第2项处拦腰切断！
    const capForFallback = isWellSectionedChapter
      ? Math.max(maxSectionChars * 2, 11000)
      : !sec.explicitHeading
      ? Math.min(maxSectionChars, 2200)
      : maxSectionChars;
    if (totalLen <= capForFallback) return [sec];
    const targetSize = !sec.explicitHeading
      ? Math.min(maxSectionChars, 1450)
      : Math.min(maxSectionChars, 2600);
    const COHESIVE_CONTINUATION_HEAD_RE =
      /^(?:证明|证[：:\s]|解[：:\s]|答[：:\s]|式中|其中|由此|同理|故|因此|所以|从而|于是|即|则|反之|此外|另外|其次|再次|最后|例如|比如|【?例题?\s*\d|图\s*\d|表\s*\d|[(（][2-9二三四五六七八九十b-zB-Z][)）]|[②③④⑤⑥⑦⑧⑨⑩]|[2-9]\d?[.、]\s)/;

    // 展开为行级段落单元以支持精确在话题低谷切分
    const paraUnits = [];
    for (let i = 0; i < lineEntries.length; i++) {
      const txt = lineEntries[i].text.trim();
      if (!txt) continue;
      paraUnits.push({
        text: txt,
        chunk: lineEntries[i].chunk,
        bigrams: extractBigramSetFast(txt)
      });
    }
    if (paraUnits.length <= 2) return [sec];

    const inferNaturalTopicName = (mergedSliceText, baseTitle, seqNum) => {
      // 优先从首段定义句提炼真实学术主语（如“所谓水跃，是指…” -> “水跃”）
      const defSubjectM = mergedSliceText.match(
        /(?:^|\n)(?:所谓)?([\u4e00-\u9fff]{2,11}?)[，,]?(?:是指|定义为|称为|叫做|是表征|是研究|是描述)/
      );
      if (
        defSubjectM &&
        !STOP_WORDS.has(defSubjectM[1]) &&
        (!baseTitle || !baseTitle.includes(defSubjectM[1]))
      ) {
        return baseTitle
          ? `${baseTitle.slice(0, 14)} · ${defSubjectM[1]}`.slice(0, 44)
          : defSubjectM[1];
      }
      const tf = extractCandidateTermsFast(mergedSliceText);
      const topTerms = Array.from(tf.entries())
        .filter(([t]) => t.length >= 2 && (!baseTitle || !baseTitle.includes(t)))
        .sort((a, b) => b[1] * (b[0].length >= 3 ? 1.6 : 1) - a[1] * (a[0].length >= 3 ? 1.6 : 1))
        .map(([t]) => t)
        .slice(0, 2);
      if (topTerms.length > 0) {
        return baseTitle
          ? `${baseTitle.slice(0, 14)} · ${topTerms.join('与')}`.slice(0, 44)
          : topTerms.join('与');
      }
      return `${baseTitle || '核心专题'}（专题 ${seqNum}）`;
    };

    // 在达到目标篇幅 72%~135% 窗口内搜索词汇重叠度最低且非承上启下续句的自然切分边界
    const cutIndices = [0];
    let accChars = 0;
    let pIdx = 0;
    while (pIdx < paraUnits.length) {
      accChars += paraUnits[pIdx].text.length + 1;
      if (accChars >= targetSize * 0.75 && pIdx + 1 < paraUnits.length) {
        let bestCut = -1;
        let bestValleyScore = Infinity;
        let lookChars = accChars;
        for (let cand = pIdx + 1; cand < paraUnits.length && lookChars <= targetSize * 1.38; cand++) {
          const prevPara = paraUnits[cand - 1];
          const nextPara = paraUnits[cand];
          const blockedByCohesion =
            /[：:]$/.test(prevPara.text) ||
            !/[。！？；!?）)]$/.test(prevPara.text) ||
            COHESIVE_CONTINUATION_HEAD_RE.test(nextPara.text);
          if (!blockedByCohesion) {
            const sim = computeBigramJaccard(prevPara.bigrams, nextPara.bigrams);
            const newDefBonus = /^(?:所谓)?[\u4e00-\u9fff]{2,10}[，,]?(?:是指|定义为|称为)/.test(
              nextPara.text
            )
              ? -0.25
              : 0;
            const distPenalty = Math.abs(lookChars - targetSize) / (targetSize * 4);
            const valleyScore = sim + newDefBonus + distPenalty;
            if (valleyScore < bestValleyScore) {
              bestValleyScore = valleyScore;
              bestCut = cand;
            }
          }
          lookChars += nextPara.text.length + 1;
        }
        const chosenCut = bestCut !== -1 ? bestCut : accChars >= targetSize * 1.25 ? pIdx + 1 : -1;
        if (chosenCut !== -1 && chosenCut < paraUnits.length) {
          // 剩余尾巴过短（< 420 字）时直接并入末节，避免尾巴碎节
          const remainChars = paraUnits
            .slice(chosenCut)
            .reduce((s, u) => s + u.text.length + 1, 0);
          if (remainChars >= 420) {
            cutIndices.push(chosenCut);
            pIdx = chosenCut;
            accChars = 0;
            continue;
          }
        }
      }
      pIdx += 1;
    }
    cutIndices.push(paraUnits.length);
    if (cutIndices.length <= 2) return [sec];

    const baseTitle = String(sec.title || '').replace(/（(?:续|深化|专题)\s*\d*）$/, '').trim();
    const slices = [];
    for (let sIdx = 0; sIdx < cutIndices.length - 1; sIdx++) {
      const group = paraUnits.slice(cutIndices[sIdx], cutIndices[sIdx + 1]);
      if (!group.length) continue;
      const mergedSliceText = group.map((g) => g.text).join('\n');
      const segPages = Array.from(
        new Set(group.flatMap((g) => g.chunk.pageNumbers || []).filter(Number.isFinite))
      ).sort((a, b) => a - b);
      const firstChunk = group[0].chunk;
      const synthChunk = {
        ...firstChunk,
        chunkId: `${firstChunk.chunkId}_nat${sIdx}`,
        pageNumbers: segPages.length ? segPages : firstChunk.pageNumbers || [],
        pageHint: segPages.length ? formatPageSpan(segPages) : firstChunk.pageHint,
        text: mergedSliceText,
        overlapPrefixLen: 0
      };
      const sliceTitle =
        sIdx === 0 && baseTitle
          ? baseTitle
          : inferNaturalTopicName(mergedSliceText, baseTitle, sIdx + 1);
      slices.push({
        title: sliceTitle,
        explicitHeading: sIdx === 0 ? sec.explicitHeading : false,
        chunks: [synthChunk]
      });
    }
    return slices.length > 1 ? slices : [sec];
  }

  // 按识别出的真实子标题边界重组 chunks
  const boundaries = [
    { idx: 0, title: leadExplicitTitle },
    ...splitPoints,
    { idx: lineEntries.length, title: '' }
  ];
  const result = [];
  for (let b = 0; b < boundaries.length - 1; b++) {
    const start = boundaries[b].idx;
    const end = boundaries[b + 1].idx;
    const segEntries = lineEntries.slice(start, end);
    const segText = segEntries.map((e) => e.text).join('\n').trim();
    if (!segText) continue;
    const segPages = Array.from(
      new Set(segEntries.flatMap((e) => e.chunk.pageNumbers || []).filter(Number.isFinite))
    ).sort((a, b2) => a - b2);
    const firstChunk = segEntries[0].chunk;
    const synthChunk = {
      ...firstChunk,
      chunkId: `${firstChunk.chunkId}_sub${b}`,
      pageNumbers: segPages.length ? segPages : firstChunk.pageNumbers || [],
      pageHint: segPages.length ? formatPageSpan(segPages) : firstChunk.pageHint,
      text: segText,
      overlapPrefixLen: 0
    };
    if (result.length > 0 && segText.length < 240) {
      result[result.length - 1].chunks.push(synthChunk);
    } else {
      result.push({
        title: boundaries[b].title || sec.title,
        explicitHeading: true,
        chunks: [synthChunk]
      });
    }
  }
  return result.length >= 2 ? result : [sec];
}

const INTRO_CHAPTER_TITLE_RE = /绪\s*论|引\s*言|导\s*论|概\s*论|总\s*论/;
const FRONT_MATTER_CUE_RE =
  /ISBN|出版社|出版发行|印\s*刷|定\s*价|版\s*次|印\s*次|开\s*本|字\s*数|责任编辑|封面设计|图书在版编目|CIP|前\s*言|编写说明|内容提要|内容简介|目\s*录|本书(?:共分|可作为|适用于|系统地?介绍)|编\s*者|主\s*编/;

const GENERIC_NON_DESCRIPTIVE_CHAP_BODY_RE =
  /^(?:概述|引言|导言|导读|简介|前言|小结|本章小结|基本概念|概述与基础|导论与基础)$/;

/**
 * 从章内各节标题与权威目录/页眉词典智能合成准确的学术章标题：
 * 彻底根治扫描章首页横幅损毁产生的“第3章 Lem B”、“第5章 Ld ~”、“第8章 A”、“第2章 概述”或机械照搬首节长标题！
 */
function synthesizeChapterThemeTitle(chapNum, sections = [], authoritativeChapterTitles = {}, existingPrefix = '') {
  const prefix = existingPrefix || (Number.isFinite(chapNum) && chapNum > 0 ? `第${chapNum}章` : '本章');
  const authBody = Number.isFinite(chapNum) ? authoritativeChapterTitles?.[chapNum] : null;
  if (
    authBody &&
    (authBody.match(/[\u4e00-\u9fff]/g) || []).length >= 2 &&
    !GENERIC_NON_DESCRIPTIVE_CHAP_BODY_RE.test(authBody)
  ) {
    return `${prefix} ${cleanHeadingTitle(authBody)}`;
  }

  const cleanSecBodies = [];
  for (const s of sections) {
    const body = cleanHeadingTitle(String(s?.title || ''))
      .replace(/^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章节篇讲部]|§?\s*\d{1,2}(?:[.-]\d{1,2})+)\s*/, '')
      .replace(/\s*·\s*(?:概述与基础|导论与基础|核心理论与推导)$/, '')
      .replace(/[(（][^()（）]*[)）]/g, '')
      .trim();
    if (
      body.length >= 2 &&
      (body.match(/[\u4e00-\u9fff]/g) || []).length >= 2 &&
      !GENERIC_NON_DESCRIPTIVE_CHAP_BODY_RE.test(body) &&
      !/^第\s*\d+\s*章/.test(body)
    ) {
      if (!cleanSecBodies.includes(body)) cleanSecBodies.push(body);
    }
  }

  if (cleanSecBodies.length === 0) {
    return `${prefix} 核心理论精讲`;
  }

  // 第一章若包含“定义/任务/发展简史/研究对象”，优先提炼为“绪论与...”
  if (
    chapNum === 1 &&
    cleanSecBodies.some((b) => /(?:定义.*(?:任务|发展)|发展简史|研究对象|学科性质|绪论)/.test(b))
  ) {
    const second = cleanSecBodies.find(
      (b) => !/(?:定义.*(?:任务|发展)|发展简史|研究对象|学科性质|绪论)/.test(b)
    );
    if (second) {
      const conciseSecond = second.replace(/^([\u4e00-\u9fff]{2,4})的/, '$1').slice(0, 10);
      return `${prefix} 绪论与${conciseSecond}`;
    }
    return `${prefix} 绪论`;
  }

  const condensePhrase = (str) => {
    let p = str
      .replace(/^(?:描述|关于|论)/, '')
      .replace(/(?:的几个基本概念|的基本概念|的定义|的绘制|的分类)$/, '')
      .replace(/.*——/, '')
      .trim();
    if (p.includes('、')) {
      const parts = p.split('、').filter((x) => x.length >= 2);
      p = parts.slice(0, 2).join('与');
    }
    if (p.length > 11) {
      // 并列短语取主干（“恒定总流能量方程与动量方程” -> “恒定总流能量方程”），绝不在词中硬截断
      const head = p.split(/[与和及]/)[0];
      if (head.length >= 4 && head.length <= 12) p = head;
    }
    return p.length >= 2 ? p : str;
  };

  if (cleanSecBodies.length === 1) {
    return `${prefix} ${cleanSecBodies[0].slice(0, 18)}`;
  }

  const first = condensePhrase(cleanSecBodies[0]);
  const secondRaw =
    cleanSecBodies.find((b, idx) => idx > 0 && !b.includes(first) && !first.includes(b)) ||
    cleanSecBodies[1];
  const second = condensePhrase(secondRaw);

  // 若两节共享同一学科主语前缀（如 "明渠均匀流的特性和形成条件" + "明渠均匀流的水力计算"），避免重复主语
  let mergedBody = '';
  if (second.startsWith(first.slice(0, 4)) && first.length >= 4) {
    const shared = first.slice(0, 4);
    const tail1 = first.slice(4).replace(/^[的与和及]/, '');
    const tail2 = second.slice(4).replace(/^[的与和及]/, '');
    mergedBody =
      tail1 && tail2 ? `${shared}${tail1}与${tail2}` : cleanSecBodies[0].slice(0, 16);
  } else if (first === second) {
    mergedBody = first;
  } else {
    mergedBody = `${first}与${second}`;
  }
  if (mergedBody.length > 22) mergedBody = first.length <= 16 ? first : first.slice(0, 16);

  return `${prefix} ${mergedBody}`;
}

/**
 * 章节树全局规整（在内部子专题拆解之前执行）：
 * 1. 同一章内重复的“第X节 / X.Y”节按编号合并，并多数投票选出最干净的标题；
 * 2. 单章内出现 >= 3 个不同主章号的 X.Y 节（书签“篇”包装或章首页横幅漏识） -> 按主章号拆回真实各章；
 * 3. 书前封面/版权/前言等伪章（位于第一章之前的隐式章）整体剔除；
 * 4. 同一文档内编号章按章号自然排序（消除目录页残留造成的“第四章排在第一章前”）；
 * 5. 每章按权威目录/偶页眉投票 + 多节主题合成修复任何缺失、泛化（如“第2章 概述”）或横幅乱码（如“第3章 Lem B”）的章标题。
 */
function normalizeChapterTree(chapters, distinctPageCount = 0, cleanStats = null) {
  const purgedPages = new Set();
  const authChapMap = cleanStats?.authoritativeChapterTitles || {};
  const authSecMap = cleanStats?.authoritativeSectionTitles || {};
  const secNumKey = (title) => {
    const id = canonicalHeadingIdentity(title || '');
    return id.kind === 'cnsec' || id.kind === 'numsec' ? id.numKey : null;
  };

  // —— 2. 拆分跨多个主章号的包装章 ——
  for (let ci = 0; ci < chapters.length; ci++) {
    const ch = chapters[ci];
    const majors = [];
    for (const sec of ch.sections) {
      const m = String(sec.title || '').match(/^§?\s*([1-9]\d?)[.-]\d{1,2}(?!\.\d)/);
      if (m) majors.push(Number(m[1]));
    }
    const distinct = new Set(majors);
    const docHasNumberedChap = chapters.some(
      (c) => c !== ch && c.docKey === ch.docKey && c.chapOrder !== null
    );
    // 无章号隐式章（章扉页艺术字/横幅未识别）内所有 X.Y 节同属一个主章号 M，且同文档其他章已有明确章号 -> 直接认定为第 M 章
    if (
      distinct.size === 1 &&
      ch.chapOrder === null &&
      docHasNumberedChap &&
      majors.length >= 2
    ) {
      const onlyMajor = majors[0];
      if (!chapters.some((c) => c !== ch && c.docKey === ch.docKey && c.chapOrder === onlyMajor)) {
        ch.chapOrder = onlyMajor;
        ch.isImplicit = false;
        ch.autoSynthesizedTitle = true;
      }
      continue;
    }
    if (distinct.size < 2) continue;
    // 若当前章本身已有明确章号 chapOrder，且存在其他主章号的节混入（因下一章章首页横幅漏识），按主章号精确归位！
    // 无章号隐式章仅含 2 个主章号时：若同文档其他章已带明确章号（如第1、2章扉页为艺术字未识别），同样拆回真实章节
    if (distinct.size === 2 && ch.chapOrder === null && !docHasNumberedChap) {
      continue;
    }
    const origSections = ch.sections;
    const groups = [];
    let cur = null;
    for (const sec of origSections) {
      const m = String(sec.title || '').match(/^§?\s*([1-9]\d?)[.-]\d{1,2}(?!\.\d)/);
      const maj = m ? Number(m[1]) : null;
      if (!cur || (maj !== null && maj !== cur.major)) {
        cur = { major: maj, sections: [] };
        groups.push(cur);
      }
      cur.sections.push(sec);
    }
    ch.sections = [];
    const replacement = [ch];
    let lastHost = ch;
    for (const g of groups) {
      let host;
      if (g.major === null) {
        host = lastHost;
      } else if (g.major === ch.chapOrder) {
        host = ch;
      } else if (ch.chapOrder === null && replacement.length === 1 && ch.sections.length === 0) {
        ch.chapOrder = g.major;
        ch.isImplicit = false;
        ch.autoSynthesizedTitle = true;
        host = ch;
      } else {
        host =
          replacement.find((c) => c.chapOrder === g.major) ||
          chapters.find((c) => c !== ch && c.chapOrder === g.major && c.docKey === ch.docKey);
        if (!host) {
          const title = synthesizeChapterThemeTitle(g.major, g.sections, authChapMap, `第${g.major}章`);
          host = {
            chapterId: '',
            chapNum: 0,
            chapterTitle: title,
            chapOrder: g.major,
            docKey: ch.docKey,
            isImplicit: false,
            autoSynthesizedTitle: true,
            titleVotes: new Map([[title, 1]]),
            sections: []
          };
          replacement.push(host);
        }
      }
      host.sections.push(...g.sections);
      lastHost = host;
    }
    chapters.splice(ci, 1, ...replacement);
    ci += replacement.length - 1;
  }

  // —— 1. 同章内按编号合并重复节，并用权威目录/页眉节名补全截断节标题（如 "3.6 实际液体恒定总流能" -> "3.6 实际液体恒定总流能量方程"） ——
  for (const ch of chapters) {
    const byKey = new Map();
    const merged = [];
    for (const sec of ch.sections) {
      // 剔除章首页伪衍生出的“第3章 Lem B”空壳节标题
      if (/^第\s*[一二三四五六七八九十百零0-9]+\s*章/.test(sec.title || '')) {
        const restAfterChap = String(sec.title || '')
          .replace(/^第\s*[一二三四五六七八九十百零0-9]+\s*章\s*/, '')
          .replace(/\s*·\s*(?:概述与基础|导论与基础)$/, '')
          .trim();
        if ((restAfterChap.match(/[\u4e00-\u9fff]/g) || []).length < 2) {
          sec.title = '本章导读';
        }
      }
      const k = secNumKey(sec.title);
      if (k && byKey.has(k)) {
        const host = byKey.get(k);
        host.chunks.push(...sec.chunks);
        host.titleVotes.set(sec.title, (host.titleVotes.get(sec.title) || 0) + 1);
        continue;
      }
      if (k) {
        sec.titleVotes = new Map([[sec.title, 1]]);
        byKey.set(k, sec);
      }
      merged.push(sec);
    }
    for (const sec of merged) {
      if (sec.titleVotes && sec.titleVotes.size >= 2) {
        let best = sec.title;
        let bestSc = -Infinity;
        for (const [t, v] of sec.titleVotes.entries()) {
          const sc = v * 3 + scoreChapterTitleBody(t);
          if (sc > bestSc) {
            bestSc = sc;
            best = t;
          }
        }
        sec.title = best;
      }
      const numM = String(sec.title || '').match(/^§?\s*(\d{1,2})\.(\d{1,2})\s*(.*)$/);
      if (numM) {
        const secCode = `${numM[1]}.${numM[2]}`;
        const curBody = cleanHeadingTitle(numM[3]);
        const authSecBody = authSecMap[secCode];
        if (
          authSecBody &&
          authSecBody.length > curBody.length &&
          (authSecBody.startsWith(curBody) || scoreChapterTitleBody(authSecBody) > scoreChapterTitleBody(curBody) + 2)
        ) {
          sec.title = `${secCode} ${authSecBody}`;
        } else {
          sec.title = `${secCode} ${curBody}`;
        }
      }
    }
    ch.sections = merged;
    // 若本章已有实质正文小节，则剔除章末“选择题/填空题/思考题/习题”裸题库伪节（纯试卷文档本身无正文节时予以保留）
    const isExSec = (s) =>
      Boolean(s.isExerciseSec) ||
      END_OF_CHAPTER_EXERCISE_RE.test(String(s.title || '').replace(/\s+/g, ''));
    const bodySecs = ch.sections.filter((s) => !isExSec(s));
    if (bodySecs.length >= 1 && bodySecs.length < ch.sections.length) {
      for (const ex of ch.sections) {
        if (isExSec(ex)) {
          for (const k of ex.chunks) for (const p of k.pageNumbers || []) purgedPages.add(p);
        }
      }
      ch.sections = bodySecs;
    }
  }

  // —— 3. 剔除第一章之前的书前伪章 ——
  const docKeys = Array.from(new Set(chapters.map((c) => c.docKey)));
  for (const dk of docKeys) {
    const docChaps = chapters.filter((c) => c.docKey === dk);
    const numbered = docChaps.filter((c) => c.chapOrder !== null && !c.isImplicit);
    if (numbered.length < 2) continue;
    const firstNumIdx = chapters.indexOf(numbered[0]);
    const docChars = docChaps.reduce((n, c) => n + c.sections.reduce((m, s) => m + secChars(s), 0), 0);
    for (let i = 0; i < firstNumIdx; i++) {
      const c = chapters[i];
      if (c.docKey !== dk || !c.isImplicit) continue;
      const text = c.sections.map((s) => s.chunks.map((k) => k.text).join('\n')).join('\n');
      const chars = text.length;
      const introSec = c.sections.find((s) => INTRO_CHAPTER_TITLE_RE.test(s.title || ''));
      if (introSec && secChars(introSec) >= 400) {
        // 真正的“绪论”保留，并以绪论命名
        c.chapterTitle = cleanHeadingTitle(introSec.title).replace(/\s*·.*$/, '') || '绪论';
        c.sections = c.sections.filter((s) => s === introSec || secChars(s) >= 400);
        c.isImplicit = false;
        continue;
      }
      const looksFront =
        FRONT_MATTER_CUE_RE.test(text.slice(0, 1600)) || distinctPageCount >= 20 || chars < docChars * 0.12;
      if (!looksFront) continue;
      for (const s of c.sections) for (const k of s.chunks) for (const p of k.pageNumbers || []) purgedPages.add(p);
      c.sections = [];
    }
  }

  // —— 4. 同一文档内编号章按章号自然排序，并归并同章号重复章 ——
  const ordered = [];
  for (const dk of docKeys) {
    const docChaps = chapters.filter((c) => c.docKey === dk && c.sections.length > 0);
    const lead = [];
    const numberedByOrder = new Map();
    const tail = [];
    let seenNumbered = false;
    for (const c of docChaps) {
      if (c.chapOrder !== null) {
        seenNumbered = true;
        if (numberedByOrder.has(c.chapOrder)) {
          const prev = numberedByOrder.get(c.chapOrder);
          prev.sections.push(...c.sections);
          for (const [vt, vc] of (c.titleVotes || new Map()).entries()) {
            prev.titleVotes.set(vt, (prev.titleVotes.get(vt) || 0) + vc);
          }
          if (!c.autoSynthesizedTitle) prev.autoSynthesizedTitle = false;
        } else {
          numberedByOrder.set(c.chapOrder, c);
        }
      } else if (!seenNumbered) lead.push(c);
      else tail.push(c);
    }
    const numbered = Array.from(numberedByOrder.values()).sort((a, b) => a.chapOrder - b.chapOrder);
    ordered.push(...lead, ...numbered, ...tail);
  }
  chapters.splice(0, chapters.length, ...ordered);

  // —— 5. 章标题多数投票选优 + 横幅损毁/“概述”伪章名智能修复 ——
  for (const c of chapters) {
    if (c.titleVotes && c.titleVotes.size >= 2) {
      let best = c.chapterTitle;
      let bestSc = -Infinity;
      for (const [t, v] of c.titleVotes.entries()) {
        const sc = v * 3 + scoreChapterTitleBody(t);
        if (sc > bestSc) {
          bestSc = sc;
          best = t;
        }
      }
      c.chapterTitle = best;
    }

    const prefixM = String(c.chapterTitle || '').match(
      /^(第\s*[一二三四五六七八九十百零0-9]+\s*[章篇讲部]|模块\s*[一二三四五六七八九十0-9]+|专题\s*[一二三四五六七八九十0-9]+)/
    );
    const body = cleanHeadingTitle(
      String(c.chapterTitle || '')
        .replace(
          /^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章篇讲部]|模块\s*[一二三四五六七八九十0-9]+|专题\s*[一二三四五六七八九十0-9]+)[，,、：:.\s—-]*/,
          ''
        )
        .trim()
    );
    const bodyCjk = (body.match(/[\u4e00-\u9fff]/g) || []).length;
    const isValidAcronym = /^(?:FFT|DFT|IIR|FIR|PID|PLC|GIS|GPS|MATLAB|CFD|FEM)$/.test(body);
    const needsRepair =
      Boolean(c.autoSynthesizedTitle) ||
      (prefixM &&
        (!body ||
          (bodyCjk < 2 && !isValidAcronym) ||
          GENERIC_NON_DESCRIPTIVE_CHAP_BODY_RE.test(body)));

    if (needsRepair) {
      const cleanPfx = prefixM
        ? prefixM[1].replace(/\s+/g, '')
        : Number.isFinite(c.chapOrder)
        ? `第${c.chapOrder}章`
        : '';
      c.chapterTitle = synthesizeChapterThemeTitle(
        c.chapOrder,
        c.sections,
        authChapMap,
        cleanPfx
      );
    } else if (prefixM && body) {
      c.chapterTitle = `${prefixM[1].replace(/\s+/g, '')} ${body}`;
    }
  }

  // 保留仍被其他章节覆盖的页
  for (const c of chapters) for (const s of c.sections) for (const k of s.chunks) for (const p of k.pageNumbers || []) purgedPages.delete(p);
  chapters.purgedPages = purgedPages;
}

/**
 * 构建整书级「章 -> 节」层次树。
 */
function buildStructuredSections(chunks, maxSectionChars = 4200, docTitleHint = '', cleanStats = null) {
  const chapters = [];
  let currentChapter = null;
  let currentSection = null;
  let explicitChapterCount = 0;

  const sampleAllText = chunks.map((c) => c.text).join('\n');
  const distinctPageCount = new Set(chunks.flatMap((c) => c.pageNumbers || []).filter(Number.isFinite)).size;
  const profile = detectDocumentHeadingProfile(sampleAllText);
  const subUnits = expandChunksByHeadings(chunks, profile);

  const headingKey = (t) => canonicalHeadingIdentity(t).key;
  let currentDocKey = subUnits[0]?.docName || '';
  // 记录每个已见节标题对应的节对象，只有当已见节积累了实质正文（>= 120 字）时才视为“已正文出现”，彻底根治提纲页污染！
  const seenSectionByKey = new Map();

  const defaultChapTitle =
    cleanHeadingTitle(
      cleanCourseDisplayTitle(docTitleHint)
        .replace(/[《》]/g, '')
        .replace(/[_－—-]\s*[\u4e00-\u9fff]{2,4}$/, '') // 去除常见“_作者名”后缀（如“第六章抽样分布_王文鹏” -> “第六章抽样分布”）
        .replace(/\.(\d{1,2})\./g, ' 第$1讲 ')
        .replace(/([\u4e00-\u9fff0-9])\.([\u4e00-\u9fff])/g, '$1 · $2')
        .replace(/期末复习工作台$/, '')
        .trim()
    ).slice(0, 42) || '模块一 核心理论精讲';

  const startChapter = (title, isExplicit = true) => {
    const unwrapped = title
      .replace(BOOKMARK_CHAP_RE, '$1')
      .replace(/^#+\s*/, '')
      .trim();
    const cleanTitle =
      cleanHeadingTitle(ensureCleanReadableText(unwrapped)).slice(0, 54) || `模块 ${chapters.length + 1}`;
    const fixedTitle = cleanTitle
      .replace(/^(第\s*[一二三四五六七八九十百零0-9]+\s*[章篇讲部])[，,、：:.\s—-]*(?=[\u4e00-\u9fffA-Za-z《（(])/, (_, pfx) => `${pfx.replace(/\s+/g, '')} `)
      // 剥离书签/页眉中混入的页码（“第3章 61 基础知识” -> “第3章 基础知识”）
      .replace(/^(第[一二三四五六七八九十百零0-9]+[章篇讲部])\s*\d{2,3}\s+(?=[\u4e00-\u9fff]{2,})/, '$1 ')
      .trim();
    const key = headingKey(fixedTitle);
    const idObj = canonicalHeadingIdentity(fixedTitle);
    const chapOrder = idObj.kind === 'chap' && Number.isFinite(idObj.order) ? idObj.order : null;
    // 无有效汉字的伪章标题（OCR 残片）并入当前章，不新建章节
    if (currentChapter && /^gen:\d*$/.test(key) && !/^模块/.test(fixedTitle)) {
      return currentChapter;
    }
    // 同一文档内“第 N 章”只按章号识别（彻底免疫奇偶页眉 OCR 错字：特征函数 / 特征钞数 / 特征郧数 均归入同一章）
    const existing =
      chapOrder !== null
        ? chapters.find((c) => c.chapOrder === chapOrder && c.docKey === currentDocKey)
        : chapters.find((c) => headingKey(c.chapterTitle) === key);
    if (existing) {
      existing.titleVotes.set(fixedTitle, (existing.titleVotes.get(fixedTitle) || 0) + 1);
      currentChapter = existing;
      currentSection = existing.sections[existing.sections.length - 1] || null;
      return existing;
    }
    if (isExplicit) explicitChapterCount += 1;
    const ch = {
      chapterId: `c${chapters.length + 1}`,
      chapNum: chapters.length + 1,
      chapterTitle: fixedTitle,
      chapOrder,
      docKey: currentDocKey,
      isImplicit: !isExplicit,
      titleVotes: new Map([[fixedTitle, 1]]),
      sections: []
    };
    chapters.push(ch);
    currentChapter = ch;
    currentSection = null;
    return ch;
  };

  const startSection = (title, unit, explicitHeading = false) => {
    if (!currentChapter) {
      startChapter(defaultChapTitle, false);
    }
    const unwrapped = title
      .replace(BOOKMARK_SEC_RE, '$1')
      .replace(/^#+\s*/, '')
      .trim();
    const cleanTitle = cleanHeadingTitle(ensureCleanReadableText(unwrapped)).slice(0, 44);
    const sec = {
      title: cleanTitle,
      explicitHeading,
      chunks: [unit]
    };
    if (cleanTitle) {
      const k = headingKey(cleanTitle);
      if (k.length > 4) seenSectionByKey.set(k, { ch: currentChapter, sec });
    }
    currentChapter.sections.push(sec);
    currentSection = sec;
    return sec;
  };

  for (let uIdx = 0; uIdx < subUnits.length; uIdx++) {
    const unit = subUnits[uIdx];
    if ((unit.docName || '') !== currentDocKey) {
      currentDocKey = unit.docName || '';
      currentChapter = null;
      currentSection = null;
    }
    const rawFirstLine = (unit.text.split('\n')[0] || '').trim();
    const bmChapMatch = rawFirstLine.match(BOOKMARK_CHAP_RE);
    const bmSecMatch = rawFirstLine.match(BOOKMARK_SEC_RE);
    const firstLine = ensureCleanReadableText(rawFirstLine);
    const isChapLine = !bmChapMatch && isChapterHeadingLine(firstLine, profile);
    const isSecLine = !bmChapMatch && !bmSecMatch && !isChapLine && isPrimarySectionHeadingLine(firstLine, profile);

    if (
      !bmChapMatch &&
      !bmSecMatch &&
      isSecLine &&
      unit.text.slice(rawFirstLine.length).trim().length < 18 &&
      uIdx + 1 < subUnits.length
    ) {
      const nextFirst = ensureCleanReadableText((subUnits[uIdx + 1].text.split('\n')[0] || '').trim());
      if (isPrimarySectionHeadingLine(nextFirst, profile) || isChapterHeadingLine(nextFirst, profile)) {
        if (currentSection) {
          currentSection.chunks.push(unit);
        }
        continue;
      }
    }

    if (!bmChapMatch && !bmSecMatch && currentSection && isSecLine) {
      const k = headingKey(firstLine);
      const prevEntry = k.length > 5 ? seenSectionByKey.get(k) : null;
      if (
        prevEntry &&
        k !== headingKey(currentSection.title) &&
        k !== headingKey(currentChapter?.chapterTitle)
      ) {
        const prevBody = secBodyChars(prevEntry.sec);
        if (prevBody >= 120) {
          const rest = unit.text.slice(rawFirstLine.length).trim();
          if (rest) currentSection.chunks.push({ ...unit, text: rest });
          continue;
        } else if (prevBody < 80) {
          const idxOld = prevEntry.ch.sections.indexOf(prevEntry.sec);
          if (idxOld !== -1) prevEntry.ch.sections.splice(idxOld, 1);
          seenSectionByKey.delete(k);
        }
      }
    }

    if (bmChapMatch) {
      const chapTitle = bmChapMatch[1].trim();
      startChapter(chapTitle, true);
      const bodyWithoutMarker = unit.text.slice(rawFirstLine.length).trim();
      if (
        bodyWithoutMarker.length >= 20 &&
        (bodyWithoutMarker.match(SUBSTANTIVE_PROSE_CJK_RE) || []).length >= 12 &&
        !isChapterHeadingLine(bodyWithoutMarker.split('\n')[0]?.trim() || '', profile)
      ) {
        const strippedChap = cleanHeadingTitle(chapTitle)
          .replace(/^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章篇讲部]|模块\s*[一二三四五六七八九十0-9]+|专题\s*[一二三四五六七八九十0-9]+)[：:.、\s]*/, '')
          .slice(0, 20);
        startSection(
          `${strippedChap || '本章导读'} · 导论与基础`,
          { ...unit, text: bodyWithoutMarker },
          true
        );
      }
      continue;
    }

    if (bmSecMatch) {
      const secTitle = bmSecMatch[1].trim();
      const bodyWithoutMarker = unit.text.slice(rawFirstLine.length).trim();
      const cleanUnit = { ...unit, text: bodyWithoutMarker || secTitle };
      if (currentSection && headingKey(currentSection.title) === headingKey(secTitle)) {
        currentSection.chunks.push(cleanUnit);
      } else {
        const created = startSection(secTitle, cleanUnit, true);
        if (END_OF_CHAPTER_EXERCISE_RE.test(secTitle.replace(/\s+/g, ''))) {
          created.isExerciseSec = true;
        }
      }
      continue;
    }

    if (isChapLine) {
      const numChapMatch = profile.hasNumericTopChapters
        ? firstLine.match(/^([1-9]\d?)\s+([\u4e00-\u9fff]{2,20})$/)
        : null;
      const cnChapMatch = profile.promoteCnNumeralsToChapters
        ? firstLine.match(/^([一二三四五六七八九十]+)、\s*(.+)$/)
        : null;
      const formattedChap = numChapMatch
        ? `第${numChapMatch[1]}章 ${numChapMatch[2]}`
        : cnChapMatch
        ? `模块${cnChapMatch[1]}：${cnChapMatch[2]}`
        : firstLine;
      startChapter(formattedChap, true);
      const bodyWithoutTitle = unit.text.slice(rawFirstLine.length).trim();
      // 仅当章标题下方存在实质导言正文（>= 35 个实质汉字）时才建立本章导读小节，绝不把章首页 OCR 碎点做成“第3章 Lem B”伪小节！
      const introCjk = (bodyWithoutTitle.match(SUBSTANTIVE_PROSE_CJK_RE) || []).length;
      if (bodyWithoutTitle.length >= 45 && introCjk >= 30) {
        const cleanChapShort = cleanHeadingTitle(cnChapMatch ? cnChapMatch[2] : formattedChap)
          .replace(/^第\s*[一二三四五六七八九十百零0-9]+\s*[章篇讲部]\s*/, '')
          .slice(0, 20);
        startSection(
          `${cleanChapShort || '本章导读'} · 概述与基础`,
          { ...unit, text: bodyWithoutTitle },
          true
        );
      }
      continue;
    }

    if (isSecLine) {
      if (currentSection && headingKey(currentSection.title) === headingKey(firstLine)) {
        currentSection.chunks.push(unit);
      } else {
        const created = startSection(firstLine, unit, true);
        if (/^##\s/.test(rawFirstLine)) created.fromSlide = true;
      }
      continue;
    }

    if (END_OF_CHAPTER_EXERCISE_RE.test(firstLine.replace(/^#{1,6}\s*/, '').replace(/\s+/g, ''))) {
      const exSec = startSection(firstLine, unit, true);
      exSec.isExerciseSec = true;
      continue;
    }

    const pickUnitLeadTopic = () => {
      const chapKey = currentChapter ? headingKey(currentChapter.chapterTitle) : '';
      const candLines = [
        unit.headingHint || '',
        ...String(unit.text || '')
          .split('\n')
          .slice(0, 3)
          .map((l) => l.replace(/^[•·\-*]+\s*/, '').trim())
      ];
      for (const rawCand of candLines) {
        const cleanedCand = cleanHeadingTitle(ensureCleanReadableText(rawCand));
        if (
          isValidSlideTopicTitle(cleanedCand, 22) &&
          !isChapterHeadingLine(cleanedCand, profile) &&
          !isInternalSubHeadingLine(cleanedCand, profile) &&
          headingKey(cleanedCand) !== chapKey
        ) {
          return cleanedCand;
        }
      }
      return '';
    };

    if (!currentSection) {
      startSection(pickUnitLeadTopic(), unit, false);
    } else {
      const currentLen = secChars(currentSection);
      const hasMultiPages = distinctPageCount >= 10;
      const effectiveMaxChars =
        !currentSection.explicitHeading && profile.primarySecCount === 0 && hasMultiPages
          ? Math.min(maxSectionChars, 1800)
          : maxSectionChars;

      const softCap = currentSection.explicitHeading ? Math.max(maxSectionChars * 3, 12000) : effectiveMaxChars;

      if (currentLen + unit.text.length <= softCap) {
        currentSection.chunks.push(unit);
      } else {
        startSection(pickUnitLeadTopic(), unit, false);
      }
    }
  }

  normalizeChapterTree(chapters, distinctPageCount, cleanStats);

  // 对单章/超长整坨小节执行智能内部子专题拆解（若本章已有 >= 3 个规范 X.Y/第X节 教材节，则保持原书节粒度不乱拆）
  for (const ch of chapters) {
    const explicitStructSecsInChap = ch.sections.filter((s) =>
      /^(?:§?\s*\d{1,2}[.-]\d{1,2}|第\s*[一二三四五六七八九十百零0-9]+\s*节)/.test(s.title || '')
    ).length;
    const isWellSectionedChapter = explicitStructSecsInChap >= 3;
    const refined = [];
    for (const sec of ch.sections) {
      const secMajM = String(sec.title || '').match(/^§?\s*([1-9]\d?)[.-]\d{1,2}/);
      const parentMajor = secMajM ? Number(secMajM[1]) : Number.isFinite(ch.chapOrder) ? ch.chapOrder : null;
      const pieces = splitOversizedSectionBySubTopics(
        sec,
        profile,
        maxSectionChars,
        parentMajor,
        isWellSectionedChapter
      );
      refined.push(...pieces);
    }
    ch.sections = refined;
  }

  // 自适应合并碎节与纯示意图空壳节：以全书节篇幅中位数为基准，过短或实质汉字不足的节并入相邻节
  const allSizes = chapters.flatMap((c) => c.sections.map(secChars)).sort((a, b) => a - b);
  const median = allSizes.length ? allSizes[Math.floor(allSizes.length / 2)] : 0;
  const minExplicitChars = median >= 900 ? Math.min(380, Math.round(median * 0.22)) : 0;
  const minLooseChars = Math.max(160, Math.min(520, Math.round(median * 0.3)));
  const slideTarget = 1400;

  const secSubstantiveCjk = (sec) =>
    (sec.chunks.map((c) => c.text).join('\n').match(SUBSTANTIVE_PROSE_CJK_RE) || []).length;

  for (const ch of chapters) {
    const compacted = [];
    for (const sec of ch.sections) {
      const total = secChars(sec);
      const subCjk = secSubstantiveCjk(sec);
      const prevSec = compacted[compacted.length - 1];
      const prevChars = prevSec ? secChars(prevSec) : 0;
      let merge = false;
      if (prevSec) {
        if (subCjk < 24) {
          // 纯图注/过渡短页直接并入上一节，绝不单独形成空洞乱码小节
          merge = true;
        } else if (sec.fromSlide) {
          merge = total < 520 && prevChars < slideTarget && prevChars + total <= maxSectionChars;
        } else if (!sec.explicitHeading) {
          merge = total < minLooseChars || (sec.isContinuation && total < 420);
        } else {
          merge = total < Math.max(24, minExplicitChars);
        }
      }
      if (merge) {
        prevSec.chunks.push(...sec.chunks);
        prevSec.fromSlide = prevSec.fromSlide && sec.fromSlide !== false;
        if (!prevSec.title && sec.title) prevSec.title = sec.title;
      } else {
        compacted.push(sec);
      }
    }
    // 若首节本身是纯封面/空图注（< 24 实质汉字）且后面还有正常小节，向后合并到第二节
    if (compacted.length >= 2 && secSubstantiveCjk(compacted[0]) < 24) {
      compacted[1].chunks.unshift(...compacted[0].chunks);
      compacted.shift();
    }
    ch.sections = compacted;
  }

  // 幻灯片专题合并后：选取最规范清晰的主标题命名（严禁用“及”把两页标题生硬拼成 "一——一及地下水的蒸散发排泄"！）
  for (const ch of chapters) {
    for (const sec of ch.sections) {
      if (!sec.fromSlide) continue;
      if (sec.title && isValidSlideTopicTitle(sec.title, 26)) continue;
      const titles = [];
      for (const c of sec.chunks) {
        for (const ln of c.text.split('\n')) {
          const m = ln.trim().match(/^##\s+(.+)$/);
          if (m) {
            const t = cleanHeadingTitle(m[1]);
            if (t && isValidSlideTopicTitle(t, 24) && !titles.includes(t)) titles.push(t);
          }
        }
      }
      if (titles.length >= 1) {
        sec.title = titles.find((t) => t.length >= 4) || titles[0];
      }
    }
  }

  const validChapters = chapters.filter((c) => c.sections.length > 0);
  validChapters.forEach((c, i) => {
    c.chapterId = `c${i + 1}`;
    c.chapNum = i + 1;
  });
  validChapters.purgedPages = chapters.purgedPages || new Set();

  // 若整本书/多章课件的章扉页为艺术字图片而未检出“第X章”，但小节带有清晰的 "1.1 / 2.1 / 3.1" 或 "1-1 / 2-1 / 3-1" 跨章编号，则按章号前缀还原真实章节
  if (explicitChapterCount === 0 && validChapters.length === 1) {
    const allSecs = validChapters[0].sections;
    const majorNums = new Set();
    for (const s of allSecs) {
      const m = String(s.title || '').match(/^§?\s*(\d{1,2})[.-]\d{1,2}/);
      if (m) majorNums.add(Number(m[1]));
    }

    if (majorNums.size >= 2) {
      const chapBuckets = new Map();
      let lastMajor = Math.min(...majorNums);
      for (const s of allSecs) {
        const m = String(s.title || '').match(/^§?\s*(\d{1,2})[.-]\d{1,2}/);
        if (m) lastMajor = Number(m[1]);
        if (!chapBuckets.has(lastMajor)) chapBuckets.set(lastMajor, []);
        chapBuckets.get(lastMajor).push(s);
      }
      const sortedMajors = Array.from(chapBuckets.keys()).sort((a, b) => a - b);
      return sortedMajors.map((maj, idx) => {
        const secs = chapBuckets.get(maj);
        const leadTopic =
          secs[0]?.title?.replace(/^§?\s*\d{1,2}(?:[.-]\d{1,2})+\s*/, '').slice(0, 18) || `核心专题 ${maj}`;
        return {
          chapterId: `c${idx + 1}`,
          chapNum: idx + 1,
          chapterTitle: `第${maj}章 ${leadTopic}`,
          sections: secs
        };
      });
    }

    // 无显式“第X章”的多页课件或长讲义（如 50 页专题 PDF 拆出 >=6 个小节）：按篇幅均衡聚为 2~4 个逻辑模块，告别单模块堆积！
    const totalChars = allSecs.reduce((n, s) => n + secChars(s), 0);
    if (allSecs.length >= 6 && (totalChars >= 5500 || distinctPageCount >= 24)) {
      const targetModules = totalChars >= 18000 ? Math.ceil(totalChars / 8500) : Math.min(4, Math.max(2, Math.round(allSecs.length / 3)));
      const perChap = Math.max(2000, Math.ceil(totalChars / targetModules));
      const regrouped = [];
      let bucket = [];
      let bucketChars = 0;
      const pushBucket = () => {
        if (!bucket.length) return;
        const chapNum = regrouped.length + 1;
        let leadTitle =
          bucket[0]?.title
            ?.replace(/^(?:\d+(?:[.-]\d+)*|[1-9]\d?[.、]|[一二三四五六七八九十]+、)\s*/, '')
            .slice(0, 18) || '';
        if (!leadTitle) {
          const tf = extractCandidateTermsFast(bucket[0].chunks.map((c) => c.text).join('\n'));
          leadTitle =
            Array.from(tf.entries())
              .filter(([t]) => t.length >= 3)
              .sort((a, b) => b[1] - a[1])[0]?.[0] || `核心专题 ${chapNum}`;
        }
        regrouped.push({
          chapterId: `c${chapNum}`,
          chapNum,
          chapterTitle: `模块 ${chapNum}：${leadTitle}`,
          sections: bucket
        });
        bucket = [];
        bucketChars = 0;
      };
      for (const s of allSecs) {
        bucket.push(s);
        bucketChars += secChars(s);
        if (bucketChars >= perChap && bucket.length >= 2) pushBucket();
      }
      pushBucket();
      // 末模块过短则并入前一模块
      if (regrouped.length >= 2) {
        const last = regrouped[regrouped.length - 1];
        const lastChars = last.sections.reduce((n, s) => n + secChars(s), 0);
        if (lastChars < perChap * 0.32 && last.sections.length <= 1) {
          regrouped[regrouped.length - 2].sections.push(...last.sections);
          regrouped.pop();
        }
      }
      return regrouped;
    }
  }

  return validChapters;
}

/**
 * 利用 O(N) 倒排索引快速查找全书跨章节关联知识点（500 页大课本亦仅需数毫秒）
 */
function buildCrossSectionLinkIndex(enrichedNodes) {
  const isMetaNode = (n) => {
    const t = String(n?.title || '').trim();
    return (
      /(?:开场白|本章小结|课程小结|小结|总结|导言|前言)$/.test(t) ||
      END_OF_CHAPTER_EXERCISE_RE.test(t.replace(/\s+/g, ''))
    );
  };
  const inverted = new Map(); // term -> Array<{ idx: number, weight: number }>
  for (let i = 0; i < enrichedNodes.length; i++) {
    if (isMetaNode(enrichedNodes[i])) continue;
    const topTerms = enrichedNodes[i].topWeightedTerms || [];
    for (const item of topTerms) {
      if (!inverted.has(item.term)) inverted.set(item.term, []);
      inverted.get(item.term).push({ idx: i, weight: item.weight });
    }
  }

  const linksByNode = new Array(enrichedNodes.length);
  for (let i = 0; i < enrichedNodes.length; i++) {
    if (isMetaNode(enrichedNodes[i])) {
      linksByNode[i] = { bestPrev: null, bestNext: null };
      continue;
    }
    const scoreMap = new Map(); // otherIdx -> { score, terms }
    for (const item of enrichedNodes[i].topWeightedTerms || []) {
      const postings = inverted.get(item.term) || [];
      if (postings.length > 12) continue; // 跳过全书泛化高频词，聚焦精准概念耦合
      for (const p of postings) {
        if (p.idx === i) continue;
        const cur = scoreMap.get(p.idx) || { score: 0, terms: [] };
        cur.score += item.weight + p.weight;
        if (cur.terms.length < 3 && !cur.terms.includes(item.term)) {
          cur.terms.push(item.term);
        }
        scoreMap.set(p.idx, cur);
      }
    }

    let bestNext = null;
    let bestPrev = null;
    for (const [otherIdx, info] of scoreMap.entries()) {
      if (otherIdx > i && (!bestNext || info.score > bestNext.score)) {
        bestNext = { idx: otherIdx, ...info };
      } else if (otherIdx < i && (!bestPrev || info.score > bestPrev.score)) {
        bestPrev = { idx: otherIdx, ...info };
      }
    }
    linksByNode[i] = { bestPrev, bestNext };
  }
  return linksByNode;
}

function formatWorkbenchPoint(sentence, fallbackLabel) {
  const clean = ensureCleanReadableText(sentence).replace(/^[-*•\d.、)）①②③④⑤]+\s*/, '');
  if (/^\*\*[^*]+\*\*[：:]/.test(clean)) return clean;

  const colonIdx = clean.search(/[：:]/);
  if (colonIdx >= 2 && colonIdx <= 14) {
    const head = clean.slice(0, colonIdx).replace(/\*\*/g, '').trim();
    const rest = clean.slice(colonIdx + 1).trim();
    // 排除“解：”“答：”“注：”等非知识点标签，仅保留真正的专业概念短语头
    if (
      head &&
      head.length >= 2 &&
      !/^(?:解|答|证明|分析|例如|注意|式中|其中)$/.test(head) &&
      rest.length >= 6
    ) {
      return `**${head}**：${rest}`;
    }
  }
  const strippedHead = clean.replace(/^(?:解|答|证明)[：:]\s*/, '');
  return fallbackLabel ? `**${fallbackLabel}**：${strippedHead}` : strippedHead;
}

/**
 * 为整本书的每一个章节生成专属「重难点对比矩阵 / 审题核查表」（不设 8 条截断上限，完整覆盖全书各章）
 */
function buildWorkbenchKeynotes(outlineChapters, enrichedNodes, detailsWithEvidence) {
  const keynotes = [];

  for (let cIdx = 0; cIdx < outlineChapters.length; cIdx++) {
    const ch = outlineChapters[cIdx];
    const chapNodes = enrichedNodes.filter((n) => n.chapterId === ch.chapterId);
    if (chapNodes.length === 0) continue;

    if (chapNodes.length >= 2) {
      const nA = chapNodes[0];
      const nB = chapNodes[1];
      const dA = detailsWithEvidence[nA.nodeId]?.detail;
      const dB = detailsWithEvidence[nB.nodeId]?.detail;
      const cleanNameA = nA.title.replace(/^\d+(?:\.\d+)*\s*/, '');
      const cleanNameB = nB.title.replace(/^\d+(?:\.\d+)*\s*/, '');

      keynotes.push({
        id: `kn_${ch.chapterId}_1`,
        chapIndex: ch.chapNum,
        badge: `第 ${ch.chapNum} 章 · 重难点`,
        title: `「${cleanNameA}」与「${cleanNameB}」核心原理及判据对比`,
        summary: `深入辨析本章核心考点的控制条件、定量关系与易混边界：掌握「${cleanNameA}」与「${cleanNameB}」在适用前提上的本质差异。`,
        compare: [
          ['对比维度', cleanNameA, cleanNameB],
          [
            '核心概念定位',
            smartTruncatePreservingMath(dA?.intro || nA.brief, 64),
            smartTruncatePreservingMath(dB?.intro || nB.brief, 64)
          ],
          [
            '关键公式与定量判据',
            smartTruncatePreservingMath((dA?.formula || nA.sourceKeywords.join('、')).split('\n')[0], 62),
            smartTruncatePreservingMath((dB?.formula || nB.sourceKeywords.join('、')).split('\n')[0], 62)
          ],
          [
            '底层机理特征',
            smartTruncatePreservingMath(dA?.mech || nA.brief, 64),
            smartTruncatePreservingMath(dB?.mech || nB.brief, 64)
          ],
          [
            '考试高频失分陷阱',
            smartTruncatePreservingMath(dA?.trap || '注意核查边界条件', 64),
            smartTruncatePreservingMath(dB?.trap || '注意核查边界条件', 64)
          ]
        ]
      });
    } else {
      const nA = chapNodes[0];
      const dA = detailsWithEvidence[nA.nodeId]?.detail;
      const cleanNameA = nA.title.replace(/^\d+(?:\.\d+)*\s*/, '');
      keynotes.push({
        id: `kn_${ch.chapterId}_1`,
        chapIndex: ch.chapNum,
        badge: `第 ${ch.chapNum} 章 · 重难点`,
        title: `「${cleanNameA}」核心机理与考场审题四维核查表`,
        summary: smartTruncatePreservingMath(dA?.intro || nA.brief, 96),
        compare: [
          ['核查维度', '核心判据与标准表述', '考场防错提示'],
          ['基本专业定义', smartTruncatePreservingMath(nA.brief, 64), '严禁漏写成立前提与控制条件'],
          [
            '定量公式/参数',
            smartTruncatePreservingMath((dA?.formula || nA.sourceKeywords.join('、')).split('\n')[0], 62),
            '注意物理量符号含义与国际单位换算'
          ],
          ['系统演进机理', smartTruncatePreservingMath(dA?.mech || nA.brief, 64), '结合本专业原理推导定性变化方向'],
          [
            '高频易错禁区',
            smartTruncatePreservingMath(dA?.trap || '切勿脱离边界前提盲目套用', 64),
            '审题时优先圈出临界判别条件'
          ]
        ]
      });
    }
  }

  return keynotes;
}

/**
 * 按章节完备配备五大期末经典题型（整本教材每一章均生成独立成套练习，且题干/选项零公式残缺）
 */
function buildWorkbenchPracticeQuestions(
  outlineChapters,
  enrichedNodes,
  detailsWithEvidence,
  discipline,
  variantSeed = 0
) {
  const discMeta = getDisciplineMeta(discipline);
  const questions = [];
  const plainConcept = (node) => extractCleanTopicConcept(node?.title, node?.sourceKeywords);
  const factorLine = (f) => `$${f.symbol}$ 为${f.name}${f.unit ? `（单位：${f.unit}）` : ''}`;
  const firstEq = (det) => {
    const line =
      String(det?.formula || '')
        .split('\n')
        .find((l) => l && !/^(?:主控判据|定量判据|定量说明|课件判据补充|原文对应关系)[：:]/.test(l)) || '';
    if (!line) return '';
    // 取并列多公式中的第一条主公式，确保填空题题干清爽不冗长
    const firstSeg = line.split(/\s*｜\s*/)[0].trim();
    const mathOnly = firstSeg.match(/\$[^$\n]+\$/);
    return mathOnly ? mathOnly[0] : firstSeg;
  };

  for (const ch of outlineChapters) {
    const chapNodes = enrichedNodes.filter((n) => n.chapterId === ch.chapterId);
    if (chapNodes.length === 0) continue;
    const detOf = (n) => detailsWithEvidence[n.nodeId]?.detail;
    const formulaNodes = chapNodes.filter((n) => {
      const d = detOf(n);
      return d && /\$[^$\n]+\$/.test(firstEq(d)) && (d.formulaFactors?.length || 0) > 0;
    });

    // 1. 名词解释（不重复带编号的小节标题，直接聚焦核心术语）
    const seenTerms = new Set();
    chapNodes.slice(0, Math.min(4, chapNodes.length)).forEach((node, idx) => {
      const det = detOf(node);
      const concept = plainConcept(node);
      const termTitle =
        node.sourceKeywords.find(
          (k) =>
            k.length >= 2 &&
            k.length <= 10 &&
            !seenTerms.has(k) &&
            !/^(?:第一节|第二节|第三节|第四节|达到设定|五项)/.test(k)
        ) || concept;
      seenTerms.add(termTitle);
      const eq = firstEq(det);
      const cleanIntro = polishAcademicProposition(det?.intro || node.brief, 110);
      const cleanMech = polishAcademicProposition(det?.mech || node.propositions[1] || '', 120);
      const ansText = [
        cleanIntro ? `${cleanIntro}。` : `${node.brief}`,
        cleanMech && cleanMech !== cleanIntro ? `核心特征与机理：${cleanMech}。` : '',
        eq ? `代表关系式：${eq}。` : ''
      ]
        .filter(Boolean)
        .join(' ');
      questions.push({
        id: `T${ch.chapNum}-${idx + 1}`,
        chap: ch.chapNum,
        nodeId: node.nodeId,
        type: 'term',
        tag: node.title.slice(0, 16),
        q: ensureCleanReadableText(termTitle),
        ans: ensureCleanReadableText(ansText),
        points: [
          `准确界定「${termTitle}」在${discMeta.shortName}中的核心定义与实质`,
          `说明其主控机理、判别准则或工程应用价值`
        ]
      });
    });

    // 2. 填空题：打磨后的核心命题挖空 + 严格校验通过的标准公式参数释义
    let bSeq = 1;
    chapNodes.slice(0, Math.min(3, chapNodes.length)).forEach((node, nIdx) => {
      const concept = plainConcept(node);
      const cleanCandidates = node.propositions
        .filter(
          (p) =>
            !isRawExerciseOrCorruptFragment(p) &&
            !isWorkedExampleProblemSentence(p) &&
            !p.includes('\\frac') &&
            p.length >= 16 &&
            p.length <= 98
        )
        .map((p) => polishAcademicProposition(p, 96))
        .filter((p) => p.length >= 14);

      const kw =
        node.sourceKeywords.find(
          (k) => k.length >= 2 && k.length <= 8 && cleanCandidates.some((c) => c.includes(k))
        ) ||
        node.sourceKeywords.find((k) => k.length >= 2 && k.length <= 8) ||
        '';
      const pickedSent =
        cleanCandidates[(nIdx + variantSeed) % Math.max(1, cleanCandidates.length)] ||
        polishAcademicProposition(node.brief, 92);

      let targetTerm = kw && pickedSent.includes(kw) ? kw : '';
      if (!targetTerm && pickedSent) {
        const cjkTerms = pickedSent.match(/[\u4e00-\u9fff]{3,5}/g) || [];
        targetTerm = cjkTerms.find((t) => !STOP_WORDS.has(t)) || '';
      }
      if (!targetTerm) targetTerm = concept;

      const blankedStem =
        pickedSent && pickedSent.includes(targetTerm)
          ? `${pickedSent.replace(targetTerm, '______')}。`
          : `在专业分析中，反映「${smartTruncatePreservingMath(
              polishAcademicProposition(node.brief, 36) || concept,
              36
            )}」这一特征的核心概念称为 ______。`;

      questions.push({
        id: `B${ch.chapNum}-${bSeq++}`,
        chap: ch.chapNum,
        nodeId: node.nodeId,
        type: 'blank',
        tag: node.title.slice(0, 16),
        q: ensureCleanReadableText(blankedStem),
        accept: Array.from(
          new Set([targetTerm, targetTerm.replace(/率$|量$|法$|度$/, '')].filter((x) => x.length >= 2))
        ),
        ans: ensureCleanReadableText(targetTerm),
        exp: pickedSent
          ? `完整专业表述：${ensureCleanReadableText(pickedSent)}。`
          : `核心考点为「${ensureCleanReadableText(targetTerm)}」。`
      });
    });

    formulaNodes.slice(0, 3).forEach((node) => {
      const det = detOf(node);
      const eq = firstEq(det);
      if (!eq) return;
      const inEqFactors = (det.formulaFactors || []).filter((fac) => {
        const primarySym = String(fac?.symbol || '').split(',')[0].trim();
        return primarySym && !fac.symbol.includes(',') && eq.includes(primarySym);
      });
      const fallbackInEq = (det.formulaFactors || []).filter((fac) => {
        const primarySym = String(fac?.symbol || '').split(',')[0].trim();
        return primarySym && eq.includes(primarySym);
      });
      const pool = inEqFactors.length ? inEqFactors : fallbackInEq.length ? fallbackInEq : det.formulaFactors;
      const f = pool[(bSeq + variantSeed) % pool.length];
      if (!f?.symbol || !f?.name) return;
      const askUnit = Boolean(f.unit && f.unit !== '无量纲');
      questions.push({
        id: `B${ch.chapNum}-${bSeq++}`,
        chap: ch.chapNum,
        nodeId: node.nodeId,
        type: 'blank',
        tag: node.title.slice(0, 16),
        q: ensureCleanReadableText(
          `在公式 ${eq} 中，参量 $${f.symbol}$ 表示 ______${askUnit ? '，其常用单位为 ______' : ''}。`
        ),
        accept: [f.name, f.name.replace(/[（(].*$/, '')].filter((x) => x.length >= 1),
        ans: ensureCleanReadableText(`${f.name}${askUnit ? `；${f.unit}` : ''}`),
        exp: `${factorLine(f)}。该式相关参数：${det.formulaFactors.map(factorLine).join('；')}。`
      });
    });

    // 3. 单选题：自然多样设问，零章节编号复读
    let cSeq = 1;
    for (const node of chapNodes.slice(0, Math.min(6, chapNodes.length))) {
      const mcqs = detOf(node)?.quiz?.mcq || [];
      mcqs.slice(0, 3).forEach((pick) => {
        if (cSeq > 9) return;
        questions.push({
          id: `C${ch.chapNum}-${cSeq++}`,
          chap: ch.chapNum,
          nodeId: node.nodeId,
          type: 'choice',
          tag: node.title.slice(0, 16),
          q: ensureCleanReadableText(pick.question),
          opts: pick.options.map(ensureCleanReadableText),
          ans: pick.correctIndex,
          exp: ensureCleanReadableText(pick.explanation)
        });
      });
    }

    // 4. 简答题：精炼自然设问（不重复带节号标题）
    chapNodes.slice(0, Math.min(3, chapNodes.length)).forEach((node, idx) => {
      const det = detOf(node);
      const sa = det?.quiz?.shortAnswer;
      if (!sa) return;
      const concept = plainConcept(node);
      const deriv = det.derivation || [];
      const withDeriv = deriv.length > 0;
      questions.push({
        id: `S${ch.chapNum}-${idx + 1}`,
        chap: ch.chapNum,
        nodeId: node.nodeId,
        type: 'short',
        tag: node.title.slice(0, 16),
        q: ensureCleanReadableText(
          withDeriv
            ? `简述${concept}的核心机理，写出主控关系式并说明其推导思路与适用前提。`
            : sa.question
        ),
        ans: ensureCleanReadableText(
          withDeriv
            ? `${sa.referenceAnswer}\n推导脉络：${deriv.map((d, i) => `（${i + 1}）${d}`).join(' ')}`
            : sa.referenceAnswer
        ),
        points: (sa.keyScoringPoints || []).map(ensureCleanReadableText)
      });
    });

    // 5. 计算与推导分析题：自然三问式，去掉“围绕「2.8 xxx」”冗余节号套话
    const calcNodes = (formulaNodes.length ? formulaNodes : [chapNodes[chapNodes.length - 1]]).slice(0, 3);
    calcNodes.forEach((formulaNode, ci) => {
      const det = detOf(formulaNode);
      const concept = plainConcept(formulaNode);
      const eq = firstEq(det);
      const factors = det?.formulaFactors || [];
      const calcQ = eq
        ? `针对${concept}的核心公式 ${eq}，回答下列问题：\n（1）说明式中主要参量${
            factors.length ? '（' + factors.slice(0, 5).map((f) => `$${f.symbol}$`).join('、') + ' 等）' : ''
          }的物理/工程含义与常用单位；\n（2）梳理运用该公式进行定量分析或方案校核的基本步骤；\n（3）指出公式成立的前提假设，以及关键参数变化时结果的响应规律。`
        : `结合${concept}的理论体系，请分析：\n（1）该问题的核心评价指标或主控参量有哪些？\n（2）开展定量或定性分析的标准步骤是什么？\n（3）实际应用中最易忽略的边界条件与纠偏措施有哪些？`;
      const calcAns = [
        `（1）核心公式与参量释义：${det?.formula || formulaNode.brief}${
          factors.length ? '；其中 ' + factors.map(factorLine).join('，') : ''
        }。`,
        `（2）分析与求解步骤：${
          (det?.derivation?.length ? det.derivation : (det?.points || []).slice(0, 3))
            .map((p) => String(p).replace(/\*\*/g, ''))
            .join('；')
        }。`,
        `（3）适用前提与敏感性规律：${det?.trap || det?.mech || '须严格校核边界假设与量纲统一。'}`
      ].join('\n');
      questions.push({
        id: `K${ch.chapNum}-${ci + 1}`,
        chap: ch.chapNum,
        nodeId: formulaNode.nodeId,
        type: 'calc',
        tag: formulaNode.title.slice(0, 16),
        q: ensureCleanReadableText(calcQ),
        ans: ensureCleanReadableText(calcAns),
        points: [
          '准确写出核心关系式并阐明各参量的专业含义与单位',
          '分步给出清晰的推导/计算流程与判别准则',
          '准确指出公式适用前提及参数变化的影响方向'
        ]
      });
    });
  }

  return questions;
}

/**
 * 本地离线深度分析真实文档（支持单文档、多文档合集及几十万字整本专业课教材逐页全覆盖精读）
 */
export function analyzeDocumentLocally({
  rawText,
  fileName = '',
  customTitle = '',
  preferredDiscipline = 'auto',
  sourcePageCount = 0,
  unreadablePages = [],
  variantSeed = 0
}) {
  const { text: rawCleaned, stats: cleanStats } = cleanExtractedText(rawText);
  const discipline =
    preferredDiscipline && preferredDiscipline !== 'auto'
      ? preferredDiscipline
      : detectEngineeringDiscipline(rawCleaned, `${customTitle} ${fileName}`);

  // 整篇执行一次高质量学科术语汉化与防乱码净化（保留全部 --- 第 N 页 --- 锚点与公式符号）
  const cleanedText = purifyEngineeringChinese(rawCleaned, { discipline });
  const pageContentMap = parsePageContentMap(cleanedText);

  // 精细化逐页切片粒度：确保多页长节按页群精细拆分为高密度知识节点，绝不粗暴吞并遗漏
  const isFullTextbook = cleanedText.length >= 50000;
  const adaptiveChunkSize = isFullTextbook ? 1400 : 1200;
  const adaptiveSectionMaxChars = isFullTextbook ? 5200 : 4200;

  const chunks = chunkDocument(cleanedText, {
    chunkSize: adaptiveChunkSize,
    overlap: 100
  });
  const rawStructuredChapters = buildStructuredSections(
    chunks,
    adaptiveSectionMaxChars,
    customTitle || fileName,
    cleanStats
  );
  for (const p of rawStructuredChapters.purgedPages || []) pageContentMap.delete(p);
  const structuredChapters = auditAndRescueMissingPages(rawStructuredChapters, pageContentMap);

  const flatSections = [];
  const docFreqMap = new Map();

  for (const ch of structuredChapters) {
    for (const sec of ch.sections) {
      const dedupedChunks = deduplicateAdjacentChunks(sec.chunks);
      const mergedText = dedupedChunks
        .map((c) => c.text)
        .join('\n\n')
        .replace(/^===\s*(?:文档|书签[章节])[：:].+?===$/gm, '')
        .replace(/^---\s*第\s*\d+\s*页\s*---$/gm, '')
        .trim();
      const pageNumbers = Array.from(
        new Set(sec.chunks.flatMap((c) => c.pageNumbers || []).filter((n) => Number.isFinite(n)))
      ).sort((a, b) => a - b);
      const termCounts = extractCandidateTermsFast(mergedText);
      for (const t of termCounts.keys()) {
        docFreqMap.set(t, (docFreqMap.get(t) || 0) + 1);
      }
      flatSections.push({
        chapterId: ch.chapterId,
        chapNum: ch.chapNum,
        chapterTitle: ch.chapterTitle,
        sec,
        pageNumbers,
        pageSpan: formatPageSpan(pageNumbers),
        dedupedChunks,
        mergedText,
        termCounts
      });
    }
  }

  const enrichedNodes = [];
  const makeShortChapLabel = (titleStr) => {
    const stripped = String(titleStr || '')
      .replace(
        /^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章节模块篇讲部]\s*|模块\s*[一二三四五六七八九十0-9]+[：:.\s]*|专题\s*[一二三四五六七八九十0-9]+[：:.\s]*)/,
        ''
      )
      .trim();
    // 若标题来自 "课程名 · 第04讲 · 排泄径流" 这类多段课件名，优先取末尾具体专题段而非课程前缀
    const parts = stripped.split(/\s*·\s*/).filter(Boolean);
    const bestPart = parts.length >= 2 ? parts[parts.length - 1].replace(/^第\d+讲\s*/, '').trim() : stripped;
    return (bestPart || stripped || titleStr).replace(/[.。]+$/, '').slice(0, 11);
  };

  const outlineChapters = structuredChapters.map((ch) => ({
    chapterId: ch.chapterId,
    chapNum: ch.chapNum,
    chapterTitle: ch.chapterTitle,
    shortTitle: `${ch.chapNum}. ${makeShortChapLabel(ch.chapterTitle)}`,
    pageSpan: '',
    chapterSummary: '',
    subtitle: '',
    nodes: []
  }));
  const chapterById = new Map(outlineChapters.map((c) => [c.chapterId, c]));

  for (let i = 0; i < flatSections.length; i++) {
    const item = flatSections[i];
    const chTarget = chapterById.get(item.chapterId);
    const secNum = chTarget.nodes.length + 1;
    const nodeId = `m${item.chapNum}_${secNum}`;
    const keywords = extractDistinctKeywordsFromTermMap(
      item.termCounts,
      item.sec.title,
      docFreqMap,
      flatSections.length,
      6
    );
    const propositions = splitPropositionsFast(item.mergedText);
    const preExtractedEqs = extractInlineEquationsFast(item.mergedText);

    const rawTitle =
      item.sec.title ||
      (keywords.length >= 2
        ? `${keywords[0]}与${keywords[1]}`
        : keywords[0] || `核心专题 ${secNum}`);
    const cleanInnerTitle = rawTitle
      .replace(/^#{1,6}\s+/, '')
      .replace(
        /^(?:第[一二三四五六七八九十0-9]+节\s*|[一二三四五六七八九十]+、\s*|[(（][一二三四五六七八九十0-9]+[)）]\s*|[1-9]\d?[.、)）]\s*)/,
        ''
      )
      .trim();
    const numberedTitle = /^(?:\d+[.-]\d+|§)/.test(rawTitle)
      ? cleanHeadingTitle(rawTitle)
      : `${item.chapNum}.${secNum} ${cleanInnerTitle || rawTitle}`;
    const title = ensureCleanReadableText(numberedTitle);

    const canonicalPreview = matchCanonicalTopicKnowledge(
      `${title} ${item.chapterTitle || ''}`,
      item.mergedText,
      discipline
    );
    const hasFormula =
      preExtractedEqs.length > 0 ||
      QUANTITATIVE_UNIT_METRIC_RE.test(item.mergedText) ||
      Boolean(canonicalPreview?.formula);
    const hasConstraint = CONSTRAINT_RE.test(item.mergedText) || Boolean(canonicalPreview?.trap);
    const importance =
      hasFormula || hasConstraint || propositions.length >= 4 || secNum === 1 ? 'high' : 'medium';

    const tag =
      (preExtractedEqs.length > 0 || Boolean(canonicalPreview?.formula)) && hasConstraint
        ? '必考计算与辨析'
        : preExtractedEqs.length > 0 || Boolean(canonicalPreview?.formula)
        ? '核心公式与推导'
        : hasConstraint
        ? '高频机制对比'
        : '核心概念精讲';

    // 绝不直接裸切含 ## 标记或图示残片的 raw mergedText！无有效句子时由标题与核心术语合成规范概述
    const synthesizedCleanBrief = `围绕「${cleanInnerTitle || title}」系统梳理${
      keywords.length ? `「${keywords.slice(0, 3).join('、')}」的` : ''
    }基本定义、形成机理与边界判据。`;
    const fallbackBrief =
      canonicalPreview?.keyPrinciples?.[0]?.replace(/\*\*/g, '') || synthesizedCleanBrief;
    const brief = smartTruncatePreservingMath(propositions[0] || fallbackBrief, 96);

    const nodeMeta = {
      nodeId,
      title,
      tag,
      importance,
      pageSpan: item.pageSpan,
      pageNumbers: item.pageNumbers,
      sourceKeywords: keywords.length ? keywords : [ensureCleanReadableText(cleanInnerTitle || rawTitle).slice(0, 8)],
      brief
    };
    chTarget.nodes.push(nodeMeta);

    const topWeightedTerms = Array.from(item.termCounts.entries())
      .filter(([t]) => t.length >= 2)
      .map(([term, count]) => ({
        term,
        weight: count * (term.length >= 3 ? 2.2 : 1.0)
      }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 8);

    enrichedNodes.push({
      ...nodeMeta,
      chapterId: item.chapterId,
      chapNum: item.chapNum,
      chapterTitle: item.chapterTitle,
      sourceChunkIds: Array.from(new Set(item.sec.chunks.map((c) => c.chunkId))),
      dedupedChunks: item.dedupedChunks,
      mergedText: item.mergedText,
      propositions,
      extractedEqs: preExtractedEqs,
      canonicalKnowledge: canonicalPreview,
      topWeightedTerms
    });
  }

  // O(N) 构建全书跨章节前后承接关系索引
  const crossLinks = buildCrossSectionLinkIndex(enrichedNodes);

  // 预构建干扰项候选池（严格要求至少 8 个实质汉字、高汉字占比、无标题井号与网址噪点）
  const distractorPool = [];
  const stepStride = Math.max(1, Math.floor(enrichedNodes.length / 30));
  for (let i = 0; i < enrichedNodes.length && distractorPool.length < 60; i += stepStride) {
    for (const p of enrichedNodes[i].propositions.slice(0, 2)) {
      const subCjkLen = (p.match(SUBSTANTIVE_PROSE_CJK_RE) || []).length;
      const nonSpaceLen = p.replace(/\s+/g, '').length || 1;
      if (
        p.length >= 16 &&
        p.length <= 96 &&
        subCjkLen >= 8 &&
        (subCjkLen / nonSpaceLen >= 0.42 || /\$[^$\n]+\$/.test(p)) &&
        !/^#|\bhttps?:\/\/|:=|={2,}|—{2,}/i.test(p) &&
        !isBrokenSymbolSoupOrNoise(p)
      ) {
        distractorPool.push({ nodeIdx: i, text: p });
      }
    }
  }

  // 按需预提取跨页小节涉及页面的代表性命题缓存（单页小节无需二次重复切句，大幅提升整书解析速度）
  const multiPageNeededSet = new Set();
  for (const n of enrichedNodes) {
    if (Array.isArray(n.pageNumbers) && n.pageNumbers.length > 1) {
      for (const pNum of n.pageNumbers) multiPageNeededSet.add(pNum);
    }
  }
  const pageLeadPropsMap = new Map();
  for (const pNum of multiPageNeededSet) {
    const pBody = pageContentMap.get(pNum);
    if (!pBody) continue;
    const sample = pBody.length > 640 ? pBody.slice(0, 640) : pBody;
    const pProps = splitPropositionsFast(sample);
    if (pProps.length > 0) {
      pageLeadPropsMap.set(pNum, pProps.slice(0, 3));
    }
  }

  /**
   * 质心显著度 + 最大边缘相关性（MMR）长节要点优选器：
   * 兼顾概念定义/物理机理/定量公式/边界条件四维平衡，同时确保长文本首、中、尾三段均衡覆盖且零同义复读
   */
  const selectSalientPropositionsMMR = (candidates, allProps, keywords, cap) => {
    if (candidates.length <= cap) return candidates;
    const kwList = (keywords || []).filter((k) => k && k.length >= 2);
    const totalP = Math.max(1, allProps.length);
    const origIdxMap = new Map();
    for (let i = 0; i < allProps.length; i++) {
      if (!origIdxMap.has(allProps[i])) origIdxMap.set(allProps[i], i);
    }

    const meta = candidates.map((s, cIdx) => {
      const origIdx = origIdxMap.get(s) ?? cIdx;
      const zone = Math.min(2, Math.floor((origIdx / totalP) * 3)); // 0:前段 1:中段 2:后段
      const isDef = DEFINITION_RE.test(s);
      const isMech = MECHANISM_RE.test(s);
      const isStep = LIST_STEP_RE.test(s);
      const isForm = FORMULA_OR_METRIC_RE.test(s) || /\$[^$\n]+\$/.test(s);
      const isCons = CONSTRAINT_RE.test(s);
      const isEx = isWorkedExampleProblemSentence(s);

      const roleRank = isDef ? 0 : isStep || isMech ? 1 : isForm ? 2 : isCons ? 3 : 4;
      let baseScore = 0;
      if (isDef) baseScore += 2.5;
      if (isForm && !isEx) baseScore += 2.1;
      if (isCons && !isEx) baseScore += 1.9;
      if (isMech) baseScore += 1.6;
      if (isStep) baseScore += 1.2;
      if (isEx) baseScore -= 3.2;
      if (isTransitionalDerivationSentence(s)) baseScore -= 1.6;
      if (s.length >= 20 && s.length <= 108) baseScore += 1.1;

      const hitKws = [];
      for (const kw of kwList) {
        if (s.includes(kw)) {
          baseScore += 1.8;
          hitKws.push(kw);
        }
      }

      return {
        text: s,
        origIdx,
        zone,
        roleRank,
        baseScore,
        hitKws,
        bigrams: extractBigramSetFast(s)
      };
    });

    const picked = [];
    const usedIdx = new Set();
    const coveredKws = new Set();
    const coveredZones = new Set();

    while (picked.length < cap && usedIdx.size < meta.length) {
      let bestI = -1;
      let bestMmr = -Infinity;
      for (let i = 0; i < meta.length; i++) {
        if (usedIdx.has(i)) continue;
        const cand = meta[i];
        let newKwBonus = 0;
        for (const kw of cand.hitKws) {
          if (!coveredKws.has(kw)) newKwBonus += 2.2;
        }
        const zoneBonus = !coveredZones.has(cand.zone) ? 1.5 : 0;
        let maxSim = 0;
        for (let j = 0; j < picked.length; j++) {
          const sim = computeBigramJaccard(cand.bigrams, picked[j].bigrams, maxSim);
          if (sim > maxSim) maxSim = sim;
        }
        const mmr = cand.baseScore + newKwBonus + zoneBonus - 5.2 * maxSim;
        if (mmr > bestMmr) {
          bestMmr = mmr;
          bestI = i;
        }
      }
      if (bestI === -1) break;
      usedIdx.add(bestI);
      const chosen = meta[bestI];
      picked.push(chosen);
      chosen.hitKws.forEach((k) => coveredKws.add(k));
      coveredZones.add(chosen.zone);
    }

    // 按认知教学脉络排序：概念界定 -> 机理与构成 -> 定量关系 -> 适用边界（同层级保持原文自然先后）
    picked.sort((a, b) => a.roleRank - b.roleRank || a.origIdx - b.origIdx);
    return picked.map((p) => p.text);
  };

  const detailsWithEvidence = {};
  let totalExtractedPoints = 0;
  let totalExtractedFormulas = 0;
  let totalExtractedFactors = 0;

  for (let idx = 0; idx < enrichedNodes.length; idx++) {
    const node = enrichedNodes[idx];
    const canonical = node.canonicalKnowledge;
    const props = node.propositions;
    const usedProps = new Set();

    const defProps = props.filter((p) => DEFINITION_RE.test(p));
    const formulaProps = props.filter((p) => FORMULA_OR_METRIC_RE.test(p));
    const mechProps = props.filter((p) => MECHANISM_RE.test(p));
    const stepProps = props.filter((p) => LIST_STEP_RE.test(p));
    const constraintProps = props.filter((p) => CONSTRAINT_RE.test(p));
    const appProps = props.filter((p) => EXAMPLE_APP_RE.test(p));

    const nodeConcept = extractCleanTopicConcept(node.title, node.sourceKeywords);
    const introSource =
      defProps.find(
        (p) => !isWorkedExampleProblemSentence(p) && !isTransitionalDerivationSentence(p)
      ) ||
      mechProps.find(
        (p) => !isWorkedExampleProblemSentence(p) && !isTransitionalDerivationSentence(p)
      ) ||
      props.find(
        (p) => !isWorkedExampleProblemSentence(p) && !isTransitionalDerivationSentence(p)
      ) ||
      canonical?.mech ||
      canonical?.keyPrinciples?.[0]?.replace(/\*\*/g, '') ||
      node.brief;
    usedProps.add(introSource);
    const intro = ensureCleanReadableText(introSource);

    const rawPointsPool = deduplicateCleanSentences(
      [
        ...defProps.filter((p) => !usedProps.has(p)),
        ...stepProps.filter((p) => !usedProps.has(p)),
        ...formulaProps.filter((p) => !usedProps.has(p) && !isWorkedExampleProblemSentence(p)),
        ...mechProps.filter((p) => !usedProps.has(p)),
        ...constraintProps.filter((p) => !usedProps.has(p) && !isWorkedExampleProblemSentence(p)),
        ...appProps.filter((p) => !usedProps.has(p)),
        ...props.filter((p) => !usedProps.has(p))
      ],
      true
    );

    // 按本节页数与命题密度自适应放开要点上限（最高 14 条，并通过 MMR 优选杜绝长节后半段遗漏）
    const dynamicPointCap = Math.min(
      14,
      Math.max(5, (node.pageNumbers?.length || 1) * 4, Math.ceil(props.length * 0.7))
    );
    const candidatePool = rawPointsPool.length ? rawPointsPool : props;
    const selectedPointSentences = selectSalientPropositionsMMR(
      candidatePool,
      props,
      node.sourceKeywords,
      dynamicPointCap
    );
    selectedPointSentences.forEach((p) => usedProps.add(p));

    const points = selectedPointSentences.map((s, pIdx) =>
      formatWorkbenchPoint(s, inferConcisePointLabel(s, pIdx))
    );

    // 若 PPT 讲义要点较精炼，自动融合规划教材权威核心原理，确保讲解饱满准确
    if (canonical?.keyPrinciples && points.length < 4) {
      for (const kp of canonical.keyPrinciples) {
        const kpNorm = normalizeForDedup(kp);
        const dup = points.some((existing) => normalizeForDedup(existing).includes(kpNorm.slice(0, 14)));
        if (!dup && points.length < 6) {
          points.push(ensureCleanReadableText(kp));
        }
      }
    }

    // 逐页命题覆盖核验：当本节跨越多页时，O(1) 读取各页代表命题，确保每一页核心考点零遗漏！
    if (Array.isArray(node.pageNumbers) && node.pageNumbers.length > 1) {
      const representedNorms = Array.from(usedProps).map(normalizeForDedup);
      for (const pNum of node.pageNumbers) {
        const pProps = pageLeadPropsMap.get(pNum);
        if (!pProps || pProps.length === 0) continue;
        const alreadyCovered = pProps.some((pp) => {
          const n = normalizeForDedup(pp);
          return representedNorms.some((rn) => rn.includes(n) || n.includes(rn));
        });
        if (!alreadyCovered) {
          const pickP = pProps.find((pp) => !isWorkedExampleProblemSentence(pp)) || pProps[0];
          usedProps.add(pickP);
          representedNorms.push(normalizeForDedup(pickP));
          points.push(formatWorkbenchPoint(pickP, inferConcisePointLabel(pickP, points.length)));
        }
      }
    }

    if (points.length < 3 && node.sourceKeywords.length > 0) {
      points.push(
        ensureCleanReadableText(
          `**术语脉络**：重点围绕「${node.sourceKeywords.slice(0, 4).join('、')}」把握各参量之间的制约与定量关系。`
        )
      );
    }
    totalExtractedPoints += points.length;

    // 科学公式正规化输出 + 权威规划教材标准方程兜底补全（严禁把算例应用题复读为“定量判据”）
    const extractedEqs = node.extractedEqs || extractInlineEquationsFast(node.mergedText);
    const cleanQuantitativeRule = formulaProps.find(
      (p) => !isWorkedExampleProblemSentence(p) && p.length <= 96 && !usedProps.has(p)
    );
    let formula = '';
    let hasTrueMathFormula = false;

    if (extractedEqs.length > 0) {
      hasTrueMathFormula = true;
      const beautifiedExtracted = extractedEqs.slice(0, 4).join('\n');
      const hasSubstantialEquality = extractedEqs.some((e) => e.includes('=') && e.length >= 18);
      if (canonical?.formula && !extractedEqs.some((e) => e.includes('='))) {
        formula = `${canonical.formula}\n判据补充：${extractedEqs.slice(0, 3).join(' ｜ ')}`;
      } else if (canonical?.formula && !hasSubstantialEquality) {
        formula = `${canonical.formula}\n对应关系：${extractedEqs.slice(0, 3).join(' ｜ ')}`;
      } else {
        formula = beautifiedExtracted;
        if (cleanQuantitativeRule && !formula.includes(cleanQuantitativeRule)) {
          formula += `\n定量说明：${cleanQuantitativeRule}`;
          usedProps.add(cleanQuantitativeRule);
        }
      }
    } else if (canonical?.formula) {
      hasTrueMathFormula = true;
      formula = canonical.formula;
      if (cleanQuantitativeRule && !formula.includes(cleanQuantitativeRule)) {
        formula += `\n定量说明：${cleanQuantitativeRule}`;
        usedProps.add(cleanQuantitativeRule);
      }
    } else if (cleanQuantitativeRule) {
      formula = `定量判据：${cleanQuantitativeRule}`;
      usedProps.add(cleanQuantitativeRule);
    } else {
      formula = '';
    }
    const cleanFormula = ensureCleanReadableText(formula);

    let formulaFactors = extractFormulaFactors(
      hasTrueMathFormula ? cleanFormula : '',
      `${node.title || ''}\n${node.mergedText || ''}`,
      discipline
    );
    if (canonical?.factors?.length) {
      const seenSyms = new Set(formulaFactors.map((f) => f.symbol));
      for (const cf of canonical.factors) {
        if (formulaFactors.length >= 9) break;
        if (!seenSyms.has(cf.symbol)) {
          seenSyms.add(cf.symbol);
          formulaFactors.push(cf);
        }
      }
    }
    if (hasTrueMathFormula) totalExtractedFormulas += Math.max(1, extractedEqs.length);
    totalExtractedFactors += formulaFactors.length;

    const derivation = [];
    {
      const seenD = new Set();
      const pushD = (s) => {
        const t = ensureCleanReadableText(trimDanglingOcrFormulaTail(String(s || '').trim()));
        if (!t || isRawExerciseOrCorruptFragment(t) || isWorkedExampleProblemSentence(t)) return;
        const k = normalizeForDedup(t).slice(0, 30);
        if (t.length >= 10 && !seenD.has(k) && derivation.length < 8) {
          seenD.add(k);
          derivation.push(t);
        }
      };
      if (Array.isArray(canonical?.derivationSteps)) canonical.derivationSteps.forEach(pushD);
      props
        .filter(
          (p) =>
            DERIVATION_RE.test(p) &&
            !TRANSITIONAL_FILLER_RE.test(p) &&
            !isWorkedExampleProblemSentence(p)
        )
        .slice(0, 4)
        .forEach(pushD);
    }

    const freshMech =
      mechProps.find((p) => !usedProps.has(p) && !isWorkedExampleProblemSentence(p)) ||
      canonical?.mech ||
      mechProps.find((p) => !isWorkedExampleProblemSentence(p)) ||
      defProps.find((p) => p !== introSource && !isWorkedExampleProblemSentence(p)) ||
      props.find((p) => !usedProps.has(p) && !isWorkedExampleProblemSentence(p)) ||
      node.brief;
    usedProps.add(freshMech);

    const linkInfo = crossLinks[idx] || {};
    const linkedNextConcept = linkInfo.bestNext
      ? extractCleanTopicConcept(
          enrichedNodes[linkInfo.bestNext.idx].title,
          enrichedNodes[linkInfo.bestNext.idx].sourceKeywords
        )
      : '';
    const linkedPrevConcept = linkInfo.bestPrev
      ? extractCleanTopicConcept(
          enrichedNodes[linkInfo.bestPrev.idx].title,
          enrichedNodes[linkInfo.bestPrev.idx].sourceKeywords
        )
      : '';
    const linkHint = linkInfo.bestNext
      ? `与后文「${linkedNextConcept}」中的「${linkInfo.bestNext.terms.slice(0, 2).join('、')}」紧密衔接。`
      : linkInfo.bestPrev
      ? `承接前文「${linkedPrevConcept}」的核心结论。`
      : '';
    const mech = ensureCleanReadableText(freshMech);

    const freshTrap = ensureCleanReadableText(
      constraintProps.find((p) => !usedProps.has(p) && !isWorkedExampleProblemSentence(p)) ||
        constraintProps.find((p) => !isWorkedExampleProblemSentence(p) && p !== freshMech) ||
        canonical?.trap ||
        `运用${nodeConcept}时须先核查成立前提、边界条件与量纲统一，避免脱离适用范围直接套用。`
    );

    // 生成实质性、高信息密度的「核心总结与深度解读」（同时保留核心论断结论与定量因子，不再因含公式而吞掉概念概括！）
    const kwChain = node.sourceKeywords.slice(0, 4).join(' → ') || nodeConcept;
    const rawCoreThesis =
      defProps.find((p) => !isWorkedExampleProblemSentence(p) && !isTransitionalDerivationSentence(p)) ||
      mechProps.find((p) => !isWorkedExampleProblemSentence(p) && !isTransitionalDerivationSentence(p)) ||
      (!isWorkedExampleProblemSentence(introSource) ? introSource : '');
    const polishedThesis = rawCoreThesis
      ? smartTruncatePreservingMath(polishAcademicProposition(rawCoreThesis, 68), 68).replace(/[。；，]+$/, '')
      : '';
    const factorBrief =
      formulaFactors.length > 0
        ? `核心定量参量涵盖 ${formulaFactors
            .slice(0, 4)
            .map((f) => `$${f.symbol}$（${f.name}）`)
            .join('、')}。`
        : '';
    const synthesis = ensureCleanReadableText(
      `${node.pageSpan ? `[${node.pageSpan}] ` : ''}围绕「${kwChain}」提炼 ${points.length} 项核心考点${
        polishedThesis ? `：${polishedThesis}。` : '。'
      }${factorBrief ? ` ${factorBrief}` : ''}`
    );

    const factorMarkdownLines =
      formulaFactors.length > 0
        ? [
            '\n**相关因子与量纲释义**：',
            ...formulaFactors.map(
              (f) => `- $${f.symbol}$：${f.name}${f.unit ? `（单位：${f.unit}）` : ''}`
            )
          ]
        : [];

    const coreConcept = [
      `**核心总结解读**：${synthesis}`,
      `\n**导学概览**：${intro}`,
      ...points.map((p) => `- ${p}`),
      ...(cleanFormula ? [`\n**核心公式与判据**：\n${cleanFormula}`] : []),
      ...factorMarkdownLines,
      ...(derivation.length
        ? ['\n**推导步骤**：', ...derivation.map((d, i) => `${i + 1}. ${d}`)]
        : [])
    ].join('\n');

    const keyDifficulties = [
      { point: '底层机理精析', explanation: mech },
      { point: '考试高频失分陷阱', explanation: freshTrap }
    ];

    const connections = ensureCleanReadableText(
      linkHint || `本专题是构建本章理论与分析方法体系的基础环节。`
    );
    const realWorldApp = ensureCleanReadableText(
      appProps.length > 0
        ? deduplicateCleanSentences(appProps, true).slice(0, 2).join('\n')
        : `结合「${node.sourceKeywords.slice(0, 3).join('、') || nodeConcept}」开展工程方案校核、系统分析或定量计算。`
    );

    const mcq = synthesizeNaturalNodeMcqs({
      node,
      props,
      defProps,
      mechProps,
      constraintProps,
      formulaProps,
      canonical,
      formulaFactors,
      distractorPool,
      nodeIdx: idx,
      variantSeed
    });

    const scoringSource = deduplicateCleanSentences(
      [
        polishAcademicProposition(introSource, 110) || intro,
        ...selectedPointSentences
          .filter((s) => !isWorkedExampleProblemSentence(s))
          .slice(0, 2)
          .map((s) => polishAcademicProposition(s, 110) || s),
        polishAcademicProposition(freshTrap, 110) || freshTrap
      ],
      true
    ).slice(0, 4);

    const shortAnswer = {
      id: `${node.nodeId}_sa1`,
      question: `简述${nodeConcept}的核心原理、主要控制条件及应用中的常见误区。`,
      referenceAnswer: scoringSource
        .map((s, i) => ('①②③④'[i] ? `${'①②③④'[i]} ${s}` : `${i + 1}. ${s}`))
        .join('\n'),
      keyScoringPoints: scoringSource.map((s) => smartTruncatePreservingMath(s, 58))
    };

    detailsWithEvidence[node.nodeId] = {
      detail: {
        nodeId: node.nodeId,
        title: node.title,
        tag: node.tag,
        pageSpan: node.pageSpan,
        synthesis,
        intro,
        points,
        formula: cleanFormula,
        formulaFactors,
        derivation,
        mech,
        trap: freshTrap,
        coreConcept,
        keyDifficulties,
        extensions: {
          connections,
          realWorldApp
        },
        quiz: { mcq, shortAnswer }
      },
      sourceChunkIds: node.sourceChunkIds,
      matchedTerms: node.sourceKeywords
    };
  }

  // 为每一章生成页码范围与自然、贴合内容的「本章总结导读」（消除千篇一律的模板套话）
  for (let cIdx = 0; cIdx < outlineChapters.length; cIdx++) {
    const ch = outlineChapters[cIdx];
    const chapCleanTitles = ch.nodes.map((n) =>
      n.title.replace(/^(?:\d+(?:[.-]\d+)*|§\s*\d+(?:[.-]\d+)*)\s*/, '')
    );
    const distinctCleanTitles = Array.from(
      new Set(
        chapCleanTitles
          .map((t) => t.replace(/\s*·\s*(?:导论与基础|概述与基础)$/, ''))
          .filter(Boolean)
      )
    );
    ch.subtitle = distinctCleanTitles.slice(0, 5).join('、');

    const chapPages = Array.from(
      new Set(ch.nodes.flatMap((n) => n.pageNumbers || []).filter((n) => Number.isFinite(n)))
    ).sort((a, b) => a - b);
    ch.pageSpan = formatPageSpan(chapPages);

    const chapKeywords = Array.from(
      new Set(ch.nodes.flatMap((n) => n.sourceKeywords || []))
    ).slice(0, 6);
    const chapFormulaNodes = ch.nodes.filter((n) => {
      const det = detailsWithEvidence[n.nodeId]?.detail;
      return Boolean(
        det?.formula && !/^(?:主控判据|定量判据)[：:]/.test(String(det.formula))
      );
    });
    const chapFormulaNodeCount = chapFormulaNodes.length;
    const chapPointCount = ch.nodes.reduce(
      (sum, n) => sum + (detailsWithEvidence[n.nodeId]?.detail?.points?.length || 0),
      0
    );

    // 抽取本章最具代表性的一句核心原理概括
    const leadSubstantiveNode =
      ch.nodes.find((n) => !/(?:概述|导读|导论|简介)$/.test(n.title)) || ch.nodes[0];
    const leadDet = leadSubstantiveNode
      ? detailsWithEvidence[leadSubstantiveNode.nodeId]?.detail
      : null;
    const chapThesisRaw = leadDet?.intro ? polishAcademicProposition(leadDet.intro, 60) : '';
    const chapThesis = chapThesisRaw
      ? smartTruncatePreservingMath(chapThesisRaw, 60).replace(/[。；，]+$/, '')
      : '';

    const arcVariants =
      distinctCleanTitles.length >= 3
        ? [
            `依次阐明「${distinctCleanTitles[0]}」「${distinctCleanTitles[1]}」直至「${distinctCleanTitles[distinctCleanTitles.length - 1]}」的递进逻辑`,
            `以「${distinctCleanTitles[0]}」为基础，延伸展开「${distinctCleanTitles.slice(1, 3).join('、')}」等核心专题`,
            `围绕「${distinctCleanTitles.slice(0, 3).join(' → ')}」构建完整知识链条`
          ]
        : distinctCleanTitles.length === 2
        ? [`围绕「${distinctCleanTitles[0]}」与「${distinctCleanTitles[1]}」两条主线展开`]
        : [`聚焦「${distinctCleanTitles[0] || ch.chapterTitle}」展开深入剖析`];
    const arcPhrase = arcVariants[cIdx % arcVariants.length];

    const quantNote =
      chapFormulaNodeCount > 0
        ? `；重点掌握其中 ${chapFormulaNodeCount} 节定量方程、参量量纲与适用前提`
        : chapKeywords.length > 0
        ? `；重点辨析「${chapKeywords.slice(0, 4).join('、')}」的概念边界与机理联系`
        : '';

    ch.chapterSummary = ensureCleanReadableText(
      `本章${ch.pageSpan ? `（${ch.pageSpan}）` : ''}涵盖 ${ch.nodes.length} 节、${chapPointCount} 项要点，${arcPhrase}${quantNote}。${
        chapThesis ? `核心论断：${chapThesis}。` : ''
      }`
    );
  }

  // 生成全书逐页覆盖率审计报告
  const substantivePageList = Array.from(pageContentMap.entries())
    .filter(([, body]) => body.length >= 6)
    .map(([p]) => p);
  const coveredPageSet = new Set(
    enrichedNodes.flatMap((n) => n.pageNumbers || []).filter((n) => Number.isFinite(n))
  );
  const coveredSubstantiveCount = substantivePageList.filter((p) => coveredPageSet.has(p)).length;
  const maxExtractedPage =
    substantivePageList.length > 0
      ? Math.max(...substantivePageList)
      : cleanStats?.substantivePages?.length || 0;
  const totalSourcePages = Math.max(Number(sourcePageCount) || 0, maxExtractedPage);
  const cleanUnreadablePages = Array.isArray(unreadablePages)
    ? unreadablePages.filter((p) => Number.isFinite(p))
    : [];
  const unreadablePageCount = cleanUnreadablePages.length;

  const coverageReport = {
    totalPages: totalSourcePages,
    sourcePageCount: totalSourcePages,
    substantivePages: substantivePageList.length,
    coveredPages: coveredSubstantiveCount,
    unreadablePageCount,
    unreadablePages: cleanUnreadablePages.slice(0, 60),
    coveragePercent:
      substantivePageList.length > 0
        ? Math.round((coveredSubstantiveCount / substantivePageList.length) * 100)
        : 100,
    totalChapters: outlineChapters.length,
    totalNodes: enrichedNodes.length,
    totalPoints: totalExtractedPoints,
    totalFormulas: totalExtractedFormulas,
    totalFactors: totalExtractedFactors
  };

  const cleanFileName = purifyEngineeringChinese(
    fileName.replace(/\.(pdf|docx|pptx|md|markdown|txt|csv)$/i, ''),
    { discipline }
  );
  const firstHeading = outlineChapters[0]?.chapterTitle || '';
  const rawDocTitle = customTitle.trim() || cleanFileName || firstHeading || '专业课程期末复习工作台';
  const docTitle = formatWorkbenchTitle(rawDocTitle);

  // 全书级跨章宏观脉络摘要：均衡抽样前、中、后代表章节主题，告别只截取第一章前3节的片面概括！
  let bookArcTail = '';
  if (outlineChapters.length >= 3) {
    const cleanChapName = (c) =>
      String(c?.chapterTitle || '')
        .replace(/^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章篇讲部]|模块\s*\d+[：:]?)\s*/, '')
        .trim();
    const firstC = cleanChapName(outlineChapters[0]);
    const midC = cleanChapName(outlineChapters[Math.floor(outlineChapters.length / 2)]);
    const lastC = cleanChapName(outlineChapters[outlineChapters.length - 1]);
    const arcNames = Array.from(new Set([firstC, midC, lastC].filter(Boolean)));
    if (arcNames.length >= 2) {
      bookArcTail = `全篇脉络贯通「${arcNames.join(' → ')}」等核心板块。`;
    }
  }
  if (!bookArcTail) {
    const stride = Math.max(1, Math.floor(enrichedNodes.length / 3));
    const sampledBriefs = deduplicateCleanSentences(
      [0, stride, stride * 2]
        .filter((i) => i < enrichedNodes.length)
        .map((i) => enrichedNodes[i].brief)
        .filter((b) => b && !/^#|https?:\/\/|定\s*价|ISBN|^模块\d+[：:]/i.test(b)),
      true
    );
    if (sampledBriefs.length) {
      bookArcTail = smartTruncatePreservingMath(sampledBriefs.join(' '), 86);
    }
  }

  let pageStatPrefix = '';
  if (coverageReport.substantivePages > 0) {
    if (unreadablePageCount > 0 && totalSourcePages > coverageReport.substantivePages) {
      pageStatPrefix = `原文档共 ${totalSourcePages} 页，已提取并精读 ${coverageReport.substantivePages} 页有效正文（另有 ${unreadablePageCount} 页纯图片页待联网 OCR 识图），`;
    } else if (totalSourcePages > coverageReport.substantivePages + 6) {
      pageStatPrefix = `全书共 ${totalSourcePages} 页（剔除封面/目录/版权空白页后共 ${coverageReport.substantivePages} 页有效正文，覆盖率 ${coverageReport.coveragePercent}%），`;
    } else {
      pageStatPrefix = `已完成全部 ${coverageReport.substantivePages} 页有效正文逐页精读（覆盖率 ${coverageReport.coveragePercent}%），`;
    }
  }
  const summary = ensureCleanReadableText(
    `${pageStatPrefix}系统梳理 ${outlineChapters.length} 章、${enrichedNodes.length} 节、${totalExtractedPoints} 条核心知识点与总结解读${
      totalExtractedFormulas > 0 ? `，精准解析 ${totalExtractedFormulas} 组科学公式及 ${totalExtractedFactors} 项工程因子` : ''
    }。${bookArcTail}`
  );

  const sanitizedChapters = sanitizeEngineeringPayload(outlineChapters, { discipline });
  for (const ch of sanitizedChapters) {
    if (ch.chapterTitle) {
      ch.chapterTitle = ch.chapterTitle.replace(
        /^(第[一二三四五六七八九十百零0-9]+[章篇讲部])(?=[\u4e00-\u9fff《（(])/,
        '$1 '
      );
    }
  }
  const keynotes = buildWorkbenchKeynotes(sanitizedChapters, enrichedNodes, detailsWithEvidence);
  const practiceQuestions = buildWorkbenchPracticeQuestions(
    sanitizedChapters,
    enrichedNodes,
    detailsWithEvidence,
    discipline,
    variantSeed
  );

  const outline = {
    docTitle: ensureCleanReadableText(purifyEngineeringChinese(docTitle, { discipline })),
    summary,
    coverageReport,
    chapters: sanitizedChapters
  };

  return {
    discipline,
    docTitle: outline.docTitle,
    summary,
    coverageReport,
    cleanedText,
    cleanStats,
    chunks,
    outline,
    keynotes,
    practiceQuestions,
    detailsWithEvidence,
    tokenStats:
      cleanedText.length > 20000
        ? Math.round(cleanedText.replace(/\s+/g, '').length * 1.45)
        : tokenize(cleanedText).length
  };
}
