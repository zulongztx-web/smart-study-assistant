import { describe, it, expect } from 'vitest';
import katex from 'katex';
import { analyzeDocumentLocally } from '../localAnalyzer';
import { promoteSlideTitle, isValidSlideTopicTitle } from '../../services/pdfPageQuality';
import { postProcessOcrEngineeringText } from '../../services/pdfOcrService';
import { isCleanCompleteEquation, isHardOcrGarbageLine, beautifyFormulaString } from '../scientificFormulaPack';
import { scrubOcrNoise, cleanHeadingTitle } from '../encodingGuard';

/**
 * 构造 1:1 复现用户截图 pasted.png / pasted_2.png / pasted_3.png 的 50 页扫描课件 PDF 语料：
 * 《地下水水文学.04.补径排-1.排泄径流.pdf》
 * 包含截图中出现的全部 OCR 剖面图噪声、坐标轴刻度噪声、伪等式、Wingdings 符号、断裂水印网址与历史缓存伪 ## 标题。
 */
function buildGroundwater50PageOcrFixture() {
  const pages = [];

  // 第 1~2 页：封面与提纲
  pages.push(`--- 第 1 页 ---
第四章 地下水的补给、径流与排泄
第一节 地下水的排泄与径流
主讲：水文与水资源工程教研室`);

  pages.push(`--- 第 2 页 ---
本讲主要内容
一、地下水排泄的概念与泉的分类
二、泉的水文地质特征与流量过程线
三、地下水的蒸散发排泄及其影响因素
四、地下水的泄流与水文网排泄
五、地下水的径流过程与达西渗流计算`);

  // 第 3~12 页：排泄概念与泉的成因分类（注入 pasted.png 精确噪声行与伪 ## 标题）
  for (let p = 3; p <= 12; p++) {
    pages.push(`--- 第 ${p} 页 ---
${p === 3 ? '一、地下水排泄的概念与泉的分类' : ''}
## 含水层失去水量的作用过程称作排泄
含水层失去水量的作用过程称作排泄。排泄是地下水水量减少并向大气圈、地表水体或相邻含水层转化的基本水文地质环节。
地下水天然排泄方式主要包括泉水出露、向河湖泄流、潜水蒸发与植物蒸腾以及越流排泄，人工排泄主要为机井抽水与矿坑排水。
## 根据泉的出露原因 := 接触带泉：岩脉或侵入体与围岩接触带因冷凝收缩而
根据泉的出露原因 := 接触带泉：岩脉或侵入体与围岩接触带因冷凝收缩而产生裂隙富水，地下水沿接触带溢出地表形成接触带泉。
» (接触泉 )= (自流和泉)
露的泉；RS {Oly "3 =X_7 Nid和"NE
La ~ E A Yok 去 \\ = Coo NAN 下下
按含水层性质与补给动力差异，泉可分为下降泉（由潜水或上层滞水补给，重力驱动）与上升泉（由承压含水层补给，静水压力驱动）。
下降泉按出露水文地质条件又可细分为侵蚀泉、接触泉、溢流泉；上升泉多沿断裂构造带或隔水顶板天窗出露，典型代表为断层泉。`);
  }

  // 第 13~22 页：泉的流量动态与过程线（注入坐标轴刻度噪声与伪公式 EON = 4el / ESTS = CooNAN / W_1 == he）
  for (let p = 13; p <= 22; p++) {
    pages.push(`--- 第 ${p} 页 ---
${p === 13 ? '二、泉的水文地质特征与流量过程线' : ''}
1 21 41 61 al 101 121 1 fas 221 241 21 28/1 3 321 341 361 a eon a 流量过程线 , a ; —EN
EON = 4el
ESTS = CooNAN
W_1 == he
泉水流量过程线能够灵敏反映含水层的调蓄能力与补给响应特征：岩溶管道泉流量暴涨暴落、动态极不稳定，而深层孔隙承压上升泉流量常年稳定。
泉水流量衰减阶段遵循布辛涅斯克退水方程 Q_t = Q_0 e^{-\\alpha t}，式中：Q_t 为退水时刻 t 的泉流量（m³/s）；Q_0 为退水初始流量（m³/s）；\\alpha 为含水层退水衰减系数（d⁻¹）。
通过分析泉水温度、矿化度与水化学宏量离子组分季节变幅，可定量判别地下水循环深度与围岩溶滤作用强度。`);
  }

  // 第 23~34 页：蒸散发排泄与影响因素（注入 ## 一——一、## 3.影响...、Ø 项目符号、线条噪声与 600（北干... 截断括号情境）
  for (let p = 23; p <= 34; p++) {
    pages.push(`--- 第 ${p} 页 ---
${p === 23 ? '三、地下水的蒸散发排泄及其影响因素' : ''}
## 一——一
一 = = —— ba —— ===二 = a ~~ Ce = = 一昌 ee
潜水通过包气带毛细上升向大气输送水汽的过程称为潜水蒸发，植物根系吸水向大气蒸腾与潜水蒸发合称为地下水的蒸散发排泄。
## 3.影响地下水蒸发的主要因素
Ø 埋深越浅，地下水蒸发越强烈。
当潜水位埋深超过极限蒸发深度（砂土约 1.5 m，黏土约 3.5~5.0 m，华北平原年均水面蒸发量达 600（北干旱区可达 1200 mm）以上）时，毛细水柱断裂，潜水蒸发趋近于零。
包气带岩性颗粒粗细直接控制毛细上升高度与输水速率：亚砂土毛细上升高度适中且透水性好，同等埋深下潜水蒸发强度大于粗砂与重黏土。
潜水蒸发强度经验计算常采用阿维里扬诺夫公式 E = E_0 (1 - h / h_{max})^n，式中：E 为潜水蒸发强度（mm/d）；E_0 为水面蒸发强度（mm/d）；h 为潜水埋深（m）。`);
  }

  // 第 35~42 页：地下水向地表水体泄流与观测
  for (let p = 35; p <= 42; p++) {
    pages.push(`--- 第 ${p} 页 ---
${p === 35 ? '四、地下水的泄流与水文网排泄' : ''}
河谷下切揭穿潜水面或承压含水层弱透水顶板时，地下水以潜流形式持续向河床排泄，构成枯水期河川基流的主要补给来源。
在干旱内陆盆地山前冲洪积扇前缘细土平原带，地下径流受阻壅高，常形成环状泉水溢出带与沼泽湿地蒸散发排泄带。
利用河川枯季径流分割法或地中渗透仪（Lysimeter）定位观测，可分别测定区域地下水泄流总量与不同埋深条件下的潜水蒸发模数。`);
  }

  // 第 43~50 页：地下水径流与达西渗流计算（注入 pasted_3.png 断裂水印网址与句尾大写乱码 IFVVTTC ITV RC）
  for (let p = 43; p <= 50; p++) {
    pages.push(`--- 第 ${p} 页 ---
${p === 43 ? '五、地下水的径流过程与达西渗流计算' : ''}
一 http://. org///地下水由补给处流向排江处的作用过程称作径流，径流是连结补给与排泄的中间环节，IFVVTTC ITV RC
地下径流方向受水头势能梯度控制，总是从高水头补给区流向低水头排泄区，径流强度取决于含水层透水性与水力坡度。
线性层流渗流服从达西定律 Q = K A I，地下径流模数 M = Q / F \\times 10^3，式中：K 为含水层渗透系数（m/d）；I 为水力梯度（无量纲）；A 为过水断面面积（m²）。
在盆地深部滞流区，地下水交替极其缓慢，溶滤与浓缩作用长期累积使低矿化重碳酸盐水逐步演化为高矿化氯化物水。`);
  }

  return pages.join('\n\n');
}

describe('截图 pasted.png / pasted_2.png / pasted_3.png 全面回归测试：《地下水水文学》50页扫描课件去噪与精准切分', () => {
  it('底层公式校验、OCR 单行净化与幻灯片标题晋升严格拦截全部截图噪声', () => {
    // 1. 截图中出现的全部伪等式必须被 isCleanCompleteEquation 100% 拒绝
    expect(isCleanCompleteEquation('EON = 4el')).toBe(false);
    expect(isCleanCompleteEquation('ESTS = CooNAN')).toBe(false);
    expect(isCleanCompleteEquation('W_1 == he')).toBe(false);
    expect(isCleanCompleteEquation('(接触泉 )= (自流和泉)')).toBe(false);

    // 真实地下水公式必须 100% 保留
    expect(isCleanCompleteEquation('Q = K A I')).toBe(true);
    expect(isCleanCompleteEquation('Q_t = Q_0 e^{-\\alpha t}')).toBe(true);

    // 2. 截图中出现的全部剖面图/刻度/线条垃圾行必须被 isHardOcrGarbageLine 识别拦截
    expect(isHardOcrGarbageLine('» (接触泉 )= (自流和泉)')).toBe(true);
    expect(isHardOcrGarbageLine('露的泉；RS {Oly "3 =X_7 Nid和"NE')).toBe(true);
    expect(isHardOcrGarbageLine('La ~ E A Yok 去 \\ = Coo NAN 下下')).toBe(true);
    expect(
      isHardOcrGarbageLine('1 21 41 61 al 101 121 1 fas 221 241 21 28/1 3 321 341 361 a eon a 流量过程线 , a ; —EN')
    ).toBe(true);
    expect(isHardOcrGarbageLine('一 = = —— ba —— ===二 = a ~~ Ce = = 一昌 ee')).toBe(true);
    expect(isHardOcrGarbageLine('一——一')).toBe(true);

    // 3. 断裂水印网址、Wingdings 项目符号与句尾大写乱码被精准剥离，同时 100% 保留有效汉字正文
    const cleanedRadial = scrubOcrNoise(
      '一 http://. org///地下水由补给处流向排江处的作用过程称作径流，径流是连结补给与排泄的中间环节，IFVVTTC ITV RC'
    );
    expect(cleanedRadial).not.toContain('http');
    expect(cleanedRadial).not.toContain('IFVVTTC');
    expect(cleanedRadial).not.toContain('ITV');
    expect(cleanedRadial).not.toContain('RC');
    expect(cleanedRadial).toContain('地下水由补给处流向排江处的作用过程称作径流，径流是连结补给与排泄的中间环节');

    const cleanedBullet = scrubOcrNoise('Ø 埋深越浅，地下水蒸发越强烈。');
    expect(cleanedBullet).toBe('埋深越浅，地下水蒸发越强烈。');

    // 4. 定义句、冒号句、线条残片、带序号子条绝不能被晋升为 ## 幻灯片标题
    expect(isValidSlideTopicTitle('含水层失去水量的作用过程称作排泄')).toBe(false);
    expect(isValidSlideTopicTitle('根据泉的出露原因 := 接触带泉：岩脉或侵入体与围岩接触带因冷凝收缩而')).toBe(false);
    expect(isValidSlideTopicTitle('一——一')).toBe(false);
    const ocrSlide = promoteSlideTitle(
      '3.影响地下水蒸发的主要因素\nØ 埋深越浅，地下水蒸发越强烈。\n包气带岩性颗粒粗细直接控制毛细上升高度。',
      new Set()
    );
    expect(ocrSlide).not.toContain('## 3.');

    // 5. postProcessOcrEngineeringText 在读取历史 IndexedDB OCR 缓存时直接剔除整行乱码
    const cachedPageFixed = postProcessOcrEngineeringText(
      '一、地下水排泄\n一 = = —— ba —— ===二 = a ~~ Ce = = 一昌 ee\nØ 埋深越浅，地下水蒸发越强烈。'
    );
    expect(cachedPageFixed).not.toContain('===二');
    expect(cachedPageFixed).not.toContain('Ø');
    expect(cachedPageFixed).toContain('埋深越浅，地下水蒸发越强烈。');
    expect(cleanHeadingTitle('## 一——一')).toBe('');
  });

  it('50页《地下水水文学.04.补径排-1.排泄径流.pdf》全链路分析：零乱码、零伪公式、零截断关键词、零 ## 泄露选项、智能分模块分节', () => {
    const raw = buildGroundwater50PageOcrFixture();
    const res = analyzeDocumentLocally({
      rawText: raw,
      fileName: '地下水水文学.04.补径排-1.排泄径流.pdf',
      sourcePageCount: 50
    });

    expect(res.discipline).toBe('hydrology');

    const chapters = res.outline.chapters;
    const allNodes = chapters.flatMap((c) => c.nodes);
    const nodeTitles = allNodes.map((n) => n.title);

    // 1. 章节与小节切分验证：5 个核心水文地质专题清晰分离，绝不糊成 1 节，也绝不把定义句/线条乱码当小节标题！
    expect(allNodes.length).toBeGreaterThanOrEqual(5);
    expect(allNodes.length).toBeLessThanOrEqual(12);
    for (const t of nodeTitles) {
      expect(t).not.toContain('含水层失去水量的作用过程称作排泄');
      expect(t).not.toContain('一——一');
      expect(t).not.toContain(':=');
      expect(t).not.toContain('##');
      expect(t).not.toContain('因冷凝收缩而');
      // 严禁双重编号（如 "1.5 3.影响..."）
      expect(t).not.toMatch(/^\d+\.\d+\s+\d+[.、]/);
    }

    // 2. 关键词完整性验证：严禁出现 "水层"、"层失去水量"、"称作排泄"、"根据泉"、"出露原" 等截断残词
    const allKeywords = allNodes.flatMap((n) => n.sourceKeywords || []);
    expect(allKeywords.length).toBeGreaterThanOrEqual(8);
    for (const kw of allKeywords) {
      expect(kw).not.toMatch(/^(?:水层|层失去水量|称作排泄|根据泉|出露原|下下|一一)$/);
    }
    expect(allKeywords.some((k) => /含水层|潜水蒸发|蒸散发|接触带泉|流量过程线|达西定律/.test(k))).toBe(true);

    // 3. 全局零乱码审计：检查 summary、outline、全部节点讲义详情、重难点卡片及全部专项练习题
    const allDetails = Object.values(res.detailsWithEvidence).map((e) => e.detail);
    const entireOutputJson = JSON.stringify({
      summary: res.summary,
      outline: res.outline,
      details: allDetails,
      keynotes: res.keynotes,
      practiceQuestions: res.practiceQuestions
    });

    const forbiddenPatterns = [
      'Oly',
      'Nid',
      'CooNAN',
      'Coo NAN',
      'Yok',
      'EON',
      '4el',
      'ESTS',
      'W_1 == he',
      '==',
      ':=',
      'IFVVTTC',
      'http://',
      '一——一',
      '===二',
      '一昌',
      'Ø',
      '»',
      '## 3.',
      '## '
    ];
    for (const bad of forbiddenPatterns) {
      expect(entireOutputJson).not.toContain(bad);
    }

    // 核心导读 summary 括号必须闭合（严禁出现 pasted_2.png 中 "600（北干..." 未闭合左括号）
    const openParens = (res.summary.match(/[（(]/g) || []).length;
    const closeParens = (res.summary.match(/[）)]/g) || []).length;
    expect(openParens).toBe(closeParens);

    // 4. 有效水文句子在剥离首尾 OCR 噪声后必须完好保留在知识库中
    expect(entireOutputJson).toContain('埋深越浅，地下水蒸发越强烈');
    expect(entireOutputJson).toContain('地下水由补给处流向排江处的作用过程称作径流');

    // 5. 科学公式与 KaTeX 零报错渲染验证
    let renderedMathCount = 0;
    for (const det of allDetails) {
      if (det.formula) {
        const display = beautifyFormulaString(det.formula);
        const mathBlocks = display.match(/\$([^$\n]+)\$/g) || [];
        for (const mb of mathBlocks) {
          const latex = mb.slice(1, -1);
          expect(() => katex.renderToString(latex, { throwOnError: true })).not.toThrow();
          renderedMathCount += 1;
        }
      }
      // 每个小节选择题选项绝不含 ##、Ø、网址或残损乱码
      for (const q of det.quiz?.mcq || []) {
        expect(q.options.length).toBe(4);
        for (const opt of q.options) {
          expect(opt).not.toMatch(/##|[Øø»]|http|IFVVTTC|Oly|Coo/);
        }
      }
    }
    expect(renderedMathCount).toBeGreaterThanOrEqual(2);

    // 专项练习题池同样严禁任何 ## / Ø / URL / 大写乱码泄露，且严禁误混入明渠伯努利“渐变流断面/水跃”内容
    expect(entireOutputJson).not.toContain('渐变流断面');
    expect(entireOutputJson).not.toContain('水跃');
    expect(res.practiceQuestions.length).toBeGreaterThanOrEqual(6);
    for (const pq of res.practiceQuestions) {
      if (Array.isArray(pq.options)) {
        for (const opt of pq.options) {
          expect(opt).not.toMatch(/##|[Øø»]|http|IFVVTTC|Oly|Coo/);
        }
      }
    }
  });

  it('无“第X章/一、二、”编号的 50 页纯幻灯片扫描课件自动聚合为 2~4 个均衡逻辑模块（告别单模块堆积与 Franken-“及”拼标题）', () => {
    const slideTopics = [
      { title: '地下水排泄的基本概念', body: '含水层失去水量的作用过程称作排泄。天然排泄包括泉、泄流、潜水蒸发与叶面蒸腾。' },
      { title: '泉的成因与水文地质分类', body: '下降泉由潜水或上层滞水补给，在重力作用下出露，细分为侵蚀泉、接触泉与溢流泉；上升泉由承压水补给。' },
      { title: '泉水流量过程线与水化学动态', body: '泉水流量退水方程 Q_t = Q_0 e^{-\\alpha t} 反映含水层调蓄能力，岩溶泉暴涨暴落，深部承压泉常年稳定。' },
      { title: '地下水的蒸散发排泄机理', body: '潜水通过包气带毛细上升向大气输送水汽称潜水蒸发，植物根系吸水蒸腾与潜水蒸发合称蒸散发排泄。' },
      { title: '影响潜水蒸发的主控因素', body: '潜水位埋深越浅蒸发越强烈，超过极限蒸发深度时毛细水柱断裂；同等埋深下亚砂土蒸发强度大于粗砂和重黏土。' },
      { title: '地下水向地表水文网泄流', body: '河谷下切揭穿潜水面时地下水以潜流向河床排泄，形成枯水期河川稳定基流，可用基流分割法定量估算。' },
      { title: '地下水径流方向与水力梯度', body: '地下水由高水头补给区流向低水头排泄区的作用过程称作径流，是连结补给与排泄的中间纽带。' },
      { title: '达西渗流定律与地下径流模数', body: '层流渗流遵循达西定律 Q = K A I，单位流域面积上的地下径流量称为地下径流模数 M = Q / F \\times 10^3。' }
    ];

    const pages = [];
    for (let p = 1; p <= 50; p++) {
      const topic = slideTopics[Math.min(slideTopics.length - 1, Math.floor(((p - 1) / 50) * slideTopics.length))];
      const injectedNoise =
        p % 5 === 0
          ? '\n## 一——一\n## 含水层失去水量的作用过程称作排泄\n## 3.影响地下水蒸发的主要因素\nEON = 4el\nESTS = CooNAN'
          : '';
      pages.push(`--- 第 ${p} 页 ---\n## ${topic.title}\n${topic.body}${injectedNoise}\n第 ${p} 页水文地质剖面补充观测说明：通过长观孔水位与水温连续监测识别排泄边界。`);
    }

    const res = analyzeDocumentLocally({
      rawText: pages.join('\n\n'),
      fileName: '地下水水文学.04.补径排-1.排泄径流.pdf',
      sourcePageCount: 50
    });

    // 无章号 50 页专题课件自动均衡聚合为 2~4 个逻辑模块，不再塌缩成单模块一整坨
    expect(res.outline.chapters.length).toBeGreaterThanOrEqual(2);
    expect(res.outline.chapters.length).toBeLessThanOrEqual(4);

    const allNodes = res.outline.chapters.flatMap((c) => c.nodes);
    expect(allNodes.length).toBeGreaterThanOrEqual(6);
    for (const node of allNodes) {
      expect(node.title).not.toContain('一——一');
      expect(node.title).not.toContain('含水层失去水量的作用过程称作排泄');
      expect(node.title).not.toMatch(/^\d+\.\d+\s+\d+[.、]/);
    }
  });
});
