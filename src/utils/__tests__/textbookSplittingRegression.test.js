import { describe, it, expect } from 'vitest';
import katex from 'katex';
import {
  analyzeDocumentLocally,
  cleanCourseDisplayTitle,
  formatWorkbenchTitle
} from '../localAnalyzer';
import { normalizeOutlineTree } from '../../services/pdfOcrService';
import { synthesizeTextbookCorpusFromOutline } from '../../data/canonicalEngineeringKnowledge';

/**
 * 1:1 复现用户截图 IMG_1898.png & IMG_1899.png：
 * 385 页扫描版教材《水文统计学》（第一版）[黄振平，陈元芳]
 * 覆盖：封面/K文统残片、CIP版权页、前言、符号表、OCR残损跨页目录（含“日 汞”与“第四章 数字特征与特征画数站”）、
 * `# it` 噪点、章首过渡叙述句“第一章讨论了事件与概率的概念，介绍了……”、
 * 偶页章页眉 OCR 错字（随机变鲁/际机变量/分有/分市/特征钞数/特征郧数/第四章，数字特证与特征员数/第五章极 PBR 定理）、
 * 奇页节页眉 OCR 错字（方 ◎ / FX 差 / 怎 / BREMNER）及书末参考文献/索引。
 */
function buildHydroStatistics385Fixture() {
  const pages = [];

  // 第 1~7 页：封面、版权页、前言、符号说明、两页残损目录
  pages.push(`--- 第 1 页 ---
水文统计学
（第一版）
黄振平 陈元芳 编著
K 文统
中国水利水电出版社`);

  pages.push(`--- 第 2 页 ---
图书在版编目（CIP）数据
水文统计学 / 黄振平，陈元芳编著. — 北京：中国水利水电出版社，2011
ISBN 978-7-5084-8521-8
定价：38.00元`);

  pages.push(`--- 第 3 页 ---
前 言
本书系统阐述了水文统计学的基本理论与水文频率分析方法，可作为水文与水资源工程专业本科教材。
全书共分十章，由河海大学水文水资源学院组织编写，限于编者水平，疏漏之处恳请读者批评指正。`);

  pages.push(`--- 第 4 页 ---
主要符号表
E(X) —— 随机变量的数学期望
D(X) —— 随机变量的方差
Cv —— 变差系数（离势系数）
Cs —— 偏态系数`);

  pages.push(`--- 第 5 页 ---
日 汞
第一章 事件与概率 ...... 1
第一节 随机试验与随机事件 ...... 1
第二节 概率的定义与性质 ...... 8
第二章 随机变量及其分布 ...... 31
第三章 多维随机变量及其分布 ...... 60`);

  // 目录尾页（无点线且页码被 OCR 识别为“站”，紧跟上一页目录）
  pages.push(`--- 第 6 页 ---
第四章 数字特征与特征画数站
第一节 数学期望
第二节 方差
第五章 极限定理 132`);

  // 第 8~15 页：第一章 事件与概率
  pages.push(`--- 第 8 页 ---
第一章 事件与概率
第一节 随机试验与随机事件
在水文现象观测中，年最大洪峰流量与年降水量在观测前无法预知确定数值，但在大量重复观测下呈现稳定的统计规律性。
满足可在相同条件下重复进行、每次试验可能结果不止一个且事先明确所有可能结果的试验称为随机试验，记样本空间为 Ω。`);

  pages.push(`--- 第 9 页 ---
# it
第一节 随机试验与随机事件
随机事件是样本空间 Ω 的子集，必然事件包含全部样本点，不可能事件记为空集 ∅，事件间的包含、并、交与互斥运算遵循德摩根定律。
水文设计中常将超过某一警戒水位与遭遇特大暴雨表示为两个随机事件 A 与 B 的联合或条件事件。`);

  pages.push(`--- 第 10 页 ---
第一章 事件与概率
第二节 条件概率与全概率公式
设 A、B 为两个随机事件，且 P(A) > 0，称 P(B|A) = P(AB) / P(A) 为在事件 A 发生条件下事件 B 发生的条件概率。
当完备事件组 B_1, B_2, ..., B_n 两两互斥且并集为样本空间时，由全概率公式与贝叶斯公式可推求不同天气系统形成特大洪水的后验概率。`);

  // 第 31~40 页：第二章 随机变量及其分布（含章首“第一章讨论了…”过渡句 + 4 种偶页眉错字）
  const chap2HeaderTypos = [
    '第二章 随机变量及其分布',
    '第二章随机变鲁及其分布',
    '第二章际机变量及其分有',
    '第二章随机变量及其分有',
    '第二章随机变量及其分市',
    '第二章 随机变量及其分布'
  ];
  for (let i = 0; i < chap2HeaderTypos.length; i++) {
    const p = 31 + i;
    pages.push(`--- 第 ${p} 页 ---
${chap2HeaderTypos[i]}
${i === 0 ? '第一章讨论了事件与概率的概念，介绍了计算某些事件之概率的方法，这些方法对于定性事件十分直观。\n第一节 随机变量与分布函数' : i === 3 ? '第二节 连续型随机变量及其概率密度' : ''}
设 X 是定义在样本空间上的实值单值函数，称 F(x) = P(X <= x) 为随机变量 X 的累积分布函数，它具有单调不减性与右连续性。
连续型随机变量的概率密度 f(x) 满足非负性与归一性，在水文频率计算中常用超过制累积频率 P(X >= x_p) = 1 - F(x_p) 表达重现期标准。`);
  }

  // 第 60~65 页：第三章 多维随机变量及其分布（含 BREMNER 乱码行）
  pages.push(`--- 第 60 页 ---
第三章 多维随机变量及其分布
第一节 二维随机变量的联合分布
洪峰流量 X 与洪水总量 Y 往往同时影响水库防洪安全，必须采用二维随机向量 (X, Y) 的联合分布函数 F(x, y) 描述其统计相依结构。
BREMNER (X,Y) 的密度为
边缘分布密度可通过对另一变量在全实轴积分求得，当且仅当 F(x, y) = F_X(x) F_Y(y) 时两个水文变量相互独立。`);

  pages.push(`--- 第 61 页 ---
第三章 多维随机变量及其分布
第二节 条件分布与水文变量相关性
在已知上游站洪峰流量的条件下，下游站相应洪峰的条件概率密度定义为联合密度与边缘密度之商，是水文相关插补展延系列的理论依据。`);

  // 第 87~96 页：第四章 数字特征与特征函数（含偶页眉“钞数/郧数/，数字特证与特征员数”及奇页眉“方 ◎ / FX 差 / 怎”）
  const chap4Pages = [
    {
      p: 87,
      top: '第四章 数字特征与特征函数',
      sec: '第一节 数学期望',
      body: '随机变量的数学期望 E(X) 反映了随机变量取值的概率加权平均水平，在水文学中即多年平均径流量或多年平均降水量。'
    },
    {
      p: 88,
      top: '第四章数字特征与特征钞数',
      sec: '',
      body: '数学期望具有线性性质 E(aX + bY) = aE(X) + bE(Y)，该性质不要求随机变量 X 与 Y 相互独立。'
    },
    {
      p: 89,
      top: '第二节 方差',
      sec: '',
      body: '方差 D(X) = E{[X - E(X)]^2} = E(X^2) - [E(X)]^2 度量水文系列围绕均值的离散波动程度，其算术平方根 σ 称为均方差或标准差。'
    },
    {
      p: 90,
      top: '第四章数字特征与特征郧数',
      sec: '',
      body: '对于相互独立的随机变量，和的方差等于各变量方差之和，即 D(X + Y) = D(X) + D(Y)，由此可推导样本均值的方差为 σ^2 / n。'
    },
    {
      p: 91,
      top: '第二节 方 ◎',
      sec: '',
      body: '方差对量纲变化十分敏感，满足 D(cX) = c^2 D(X)，因此不同集水面积流域的洪峰系列不能直接用绝对方差比较离散度。'
    },
    {
      p: 92,
      top: '第四章，数字特证与特征员数',
      sec: '',
      body: '为消除均值量级差异，水文统计引入无量纲的离势系数（变差系数）以便在跨流域水文比拟中开展参数移用。'
    },
    {
      p: 93,
      top: '第二节 FX 差',
      sec: '',
      body: '样本无偏方差采用自由度 n - 1 修正，即 s^2 = \\frac{1}{n-1}\\sum (x_i - \\bar{x})^2，从而消除小样本对方差的系统低估偏差。'
    },
    {
      p: 94,
      top: '第四章 数字特征与特征函数',
      sec: '第三节 离势系数、偏态系数及峰度系数',
      body: '离势系数定义为 C_v = \\sigma / E(X)，偏态系数定义为三阶中心矩与标准差立方之比 C_s = \\mu_3 / \\sigma^3，用于刻画水文分布的不对称正偏程度。'
    },
    {
      p: 95,
      top: '第三节 怎',
      sec: '',
      body: '对皮尔逊 III 型分布，偏态系数 C_s = 2 / \\sqrt{\\alpha}，当水文变量下限非负时要求满足 C_s >= 2 C_v。'
    },
    {
      p: 96,
      top: '第四章 数字特征与特征函数',
      sec: '',
      body: '特征函数定义为 \\varphi(t) = E(e^{itX})，利用特征函数在原点处的各阶导数可统一推求各阶原点矩与累积量。'
    }
  ];
  for (const pg of chap4Pages) {
    pages.push(`--- 第 ${pg.p} 页 ---
${pg.top}
${pg.sec}
${pg.body}`);
  }

  // 第 132~135 页：第五章 极限定理（含偶页眉“第五章极 PBR 定理”）
  pages.push(`--- 第 132 页 ---
第五章 极限定理
第一节 大数定律
切比雪夫大数定律与辛钦大数定律从理论上保证了水文长系列算术均值依概率收敛于总体数学期望，为矩法参数估计奠定了严密基础。`);

  pages.push(`--- 第 133 页 ---
第五章极 PBR 定理
独立同分布中心极限定理表明，受众多微小独立气象与下垫面因素叠加影响的水文均值误差渐近服从正态分布。`);

  pages.push(`--- 第 134 页 ---
第五章 极限定理
第二节 中心极限定理在水文中的应用
拉普拉斯定理与林德伯格定理可用于近似计算多年防洪工程在设计使用期内遭遇超标洪水次数的概率区间。`);

  // 第 380~385 页：书末参考文献与索引（应被整体剔除）
  pages.push(`--- 第 380 页 ---
参考文献
[1] 金光炎. 水文水资源随机分析[M]. 北京：中国科学技术出版社，1993.
[2] 丛树铮. 水文频率计算理论与方法[M]. 南京：河海大学出版社，1988.
[3] 黄振平，陈元芳. 水文统计学[M]. 北京：中国水利水电出版社，2011.`);

  pages.push(`--- 第 382 页 ---
索 引
变差系数 Cv 94
偏态系数 Cs 95
皮尔逊III型分布 168`);

  return pages.join('\n\n');
}

describe('IMG_1897 / IMG_1898 / IMG_1899 整本教材精准切分、目录前言剔除与地下水井流因子回归测试', () => {
  it('规范化课程与工作台标题：消除《《》》双书名号、截断 ISBN、出版社尾巴与重复作者列表，且自愈幂等', () => {
    const rawStats = '《水文统计学》（第一版）[黄振平，陈元芳] 中国水利水电出版社 978-7-5084-8521-8.pdf';
    const wbStats = formatWorkbenchTitle(rawStats);
    expect(wbStats).not.toContain('《《');
    expect(wbStats).not.toContain('》》');
    expect(wbStats).not.toContain('978-7');
    expect(wbStats).not.toContain('出版社');
    expect(wbStats).toBe('《水文统计学》（第一版）[黄振平，陈元芳] 期末复习工作台');

    // v7 历史缓存标题二次重分析时保持 100% 幂等，绝不丢失左书名号
    const v7CachedStats = '《《水文统计学》（第一版）[黄振平，陈元芳] 中国水利水电出版社 978-7-50》期末复习工作台';
    const healedOnce = formatWorkbenchTitle(cleanCourseDisplayTitle(v7CachedStats));
    const healedTwice = formatWorkbenchTitle(cleanCourseDisplayTitle(healedOnce));
    expect(healedOnce).toBe('《水文统计学》（第一版）[黄振平，陈元芳] 期末复习工作台');
    expect(healedTwice).toBe(healedOnce);

    // Z-Library 重复三次作者名去重
    const rawGw =
      '地下水水文学 (束龙仓, 陶月赞主编, 束龙仓, 陶月赞主编, 束龙仓, 陶月赞) (Z-Library).pdf';
    const cleanGw = cleanCourseDisplayTitle(rawGw);
    expect(cleanGw).not.toMatch(/z-?library/i);
    expect((cleanGw.match(/束龙仓/g) || []).length).toBe(1);
    expect((cleanGw.match(/陶月赞/g) || []).length).toBe(1);
  });

  it('385页《水文统计学》：彻底剔除封面/前言/符号表/残损目录/参考文献/索引，奇偶页眉错字零分裂，准确还原 5 章结构', () => {
    const rawText = buildHydroStatistics385Fixture();
    const res = analyzeDocumentLocally({
      rawText,
      fileName: '《水文统计学》（第一版）[黄振平，陈元芳] 中国水利水电出版社 978-7-5084-8521-8.pdf',
      sourcePageCount: 385
    });

    expect(res.docTitle).toBe('《水文统计学》（第一版）[黄振平，陈元芳] 期末复习工作台');
    expect(res.docTitle).not.toContain('《《');

    const chapters = res.outline.chapters;
    const chapTitles = chapters.map((c) => c.chapterTitle);

    // 1. 恰好还原第 1~5 章且按章号自然递增，零封面伪章、零目录乱序章、零页眉错字分裂章、零 `# it`、零过渡句伪章
    expect(chapters.length).toBe(5);
    expect(chapTitles[0]).toBe('第一章 事件与概率');
    expect(chapTitles[1]).toBe('第二章 随机变量及其分布');
    expect(chapTitles[2]).toBe('第三章 多维随机变量及其分布');
    expect(chapTitles[3]).toBe('第四章 数字特征与特征函数');
    expect(chapTitles[4]).toBe('第五章 极限定理');

    for (const ct of chapTitles) {
      expect(ct).not.toMatch(/画数站|钞数|郧数|特证|员数|变鲁|际机|分有|分市|PBR|it|讨论了|出版社|978/);
    }

    // 2. 小节标题干净规范：零 `方 ◎`、`FX 差`、`怎`、`K 文统`、`BREMNER`、参考文献/索引
    const allNodeTitles = chapters.flatMap((c) => c.nodes.map((n) => n.title));
    for (const nt of allNodeTitles) {
      expect(nt).not.toMatch(/◎|FX|PBR|BREMNER|K\s*文统|怎么?$|参考文献|索引|前言|主要符号表/);
    }
    expect(allNodeTitles.some((t) => t.includes('方差'))).toBe(true);
    expect(allNodeTitles.some((t) => t.includes('离势系数'))).toBe(true);

    // 3. 书前前言与书末参考文献已被剔除，不混入知识点与练习题
    const payloadStr = JSON.stringify({
      outline: res.outline,
      details: Object.values(res.detailsWithEvidence).map((d) => d.detail)
    });
    expect(payloadStr).not.toContain('疏漏之处恳请读者批评指正');
    expect(payloadStr).not.toContain('金光炎. 水文水资源随机分析');
  });

  it('293页《地下水水文学》：三级书签“篇”拆解、未解析页码零 5 倍复读、内嵌目录与“上上”剔除、抽水试验井流公式与因子零泥沙串台', () => {
    // 1. 验证三级书签（含混入页码“61 基础知识”与未解析页码的 8.1~12.1）规范化与单次 OCR 页发放
    const rawOutline = [
      { title: '前 言', pageNum: 2, children: [] },
      { title: '目 录', pageNum: 4, children: [] },
      {
        title: '61 基础知识',
        pageNum: 41,
        children: [
          { title: '8.1 抽水试验设计与资料分析', pageNum: null, children: [] },
          { title: '9.1 地下水资源评价概述', pageNum: null, children: [] },
          { title: '10.1 地下水污染与防治', pageNum: null, children: [] },
          { title: '11.1 供水水文地质勘察', pageNum: null, children: [] },
          { title: '12.1 地下水流数值模拟', pageNum: null, children: [] }
        ]
      }
    ];
    const normalizedTree = normalizeOutlineTree(rawOutline);
    expect(normalizedTree.some((n) => /61/.test(n.title))).toBe(false);
    expect(normalizedTree.filter((n) => /^第(?:8|9|10|11|12)章/.test(n.title)).length).toBe(5);

    const ocrPageMap = new Map([
      [
        42,
        `目 录
3.1.1 大气降水的补给
5.1.1 地下水的状态方程
6.1.1 井的类型
7.1.1 河渠间潜水的稳定运动
8.1.1 抽水试验的目的
9.1.1 地下水资源的特点
9.3.2.1 概述
10.1.1 地下水污染的基本概念
11.1.1 饮用水的物理性质
上上`
      ],
      [
        165,
        `8.1 抽水试验设计与资料分析
抽水试验是通过从钻孔或水井中定量抽水并观测井周水位降深随时间与距离的变化，反求含水层渗透系数 K、导水系数 T、贮水系数 S 及抽水影响半径 R 的原位水文地质试验。
承压完整井稳定流遵循裘布依公式，非稳定流遵循泰斯井流方程，在 u < 0.01 时可采用雅可布半对数直线图解法求解水文地质参数。`
      ]
    ]);

    const synthesized = synthesizeTextbookCorpusFromOutline({
      outlineNodes: normalizedTree,
      ocrPageMap,
      fileName: '地下水水文学 (束龙仓, 陶月赞主编, 束龙仓, 陶月赞主编) (Z-Library).pdf',
      totalPages: 293
    });
    // 第 165 页 OCR 正文在整本书合成语料中最多只出现 1 次（彻底杜绝 5 倍复读）
    expect((synthesized.match(/--- 第 165 页 ---/g) || []).length).toBeLessThanOrEqual(1);

    // 2. 模拟用户浏览器 IndexedDB 中 v7 旧缓存的极端受损语料（第3章 61 基础知识 包裹 8.1~12.1 + 5 倍重复粘贴含内嵌目录与“上上”的 OCR 页）
    const duplicatedBlock = `--- 第 42 页 ---
3.1.1 大气降水的补给
5.1.1 地下水的状态方程
6.1.1 井的类型
7.1.1 河渠间潜水的稳定运动
8.1.1 抽水试验的目的
9.1.1 地下水资源的特点
9.3.2.1 概述
10.1.1 地下水污染的基本概念
11.1.1 饮用水的物理性质
上上

--- 第 165 页 ---
抽水试验是通过从水井中定流量抽水并同步观测观测孔水位降深 s 与抽水时间 t 的动态变化，原位测定含水层渗透系数 K、导水系数 T、贮水系数 S 与影响半径 R 的核心方法。
稳定流抽水采用裘布依井流理论，利用两口观测孔降深差消去经验影响半径 R；非稳定流抽水采用泰斯公式标准曲线配线法或雅可布直线斜率截距法确定 T 与 S。`;

    const legacyV7CachedRaw = [
      '--- 第 41 页 ---',
      '=== 书签章：第3章 61 基础知识 ===',
      '第3章 61 基础知识',
      '--- 第 41 页 ---',
      '=== 书签节：8.1 抽水试验设计与资料分析 ===',
      '8.1 抽水试验设计与资料分析',
      duplicatedBlock,
      '--- 第 44 页 ---',
      '=== 书签节：9.1 地下水资源评价概述 ===',
      '9.1 地下水资源评价概述',
      duplicatedBlock,
      '地下水资源具有流动性、系统性与可恢复性，评价重点在于计算多年平均补给资源量与允许开采量，防止超采引发地面沉降。',
      '--- 第 47 页 ---',
      '=== 书签节：10.1 地下水污染与防治 ===',
      '10.1 地下水污染与防治',
      duplicatedBlock,
      '地下水污染具有隐蔽性与难逆性，溶质运移受对流、水动力弥散与吸附降解共同控制，需划定饮用水水源地卫生防护带。',
      '--- 第 50 页 ---',
      '=== 书签节：11.1 供水水文地质勘察 ===',
      '11.1 供水水文地质勘察',
      duplicatedBlock,
      '供水水文地质勘察按普查、详查与勘探三阶段递进开展，综合查明富水地段边界条件、单井涌水量与地下水水质达标情况。',
      '--- 第 53 页 ---',
      '=== 书签节：12.1 地下水流数值模拟 ===',
      '12.1 地下水流数值模拟',
      duplicatedBlock,
      '地下水流数值模拟基于三维非稳定渗流偏微分方程，采用有限差分法或有限元法离散求解水头场演变并开展开采方案预测。'
    ].join('\n\n');

    const res = analyzeDocumentLocally({
      rawText: legacyV7CachedRaw,
      fileName: '地下水水文学 (束龙仓, 陶月赞主编, 束龙仓, 陶月赞主编) (Z-Library).pdf',
      sourcePageCount: 293
    });

    const chapTitles = res.outline.chapters.map((c) => c.chapterTitle);
    const nodeTitles = res.outline.chapters.flatMap((c) => c.nodes.map((n) => n.title));

    // “第3章 61 基础知识”被拆回第 8~12 章，且无“61”、无“上上”、无 5 倍重复小节
    expect(chapTitles.some((t) => /61/.test(t))).toBe(false);
    expect(res.outline.chapters.length).toBe(5);
    expect(nodeTitles.some((t) => /上上/.test(t))).toBe(false);
    expect(nodeTitles.filter((t) => t.includes('抽水试验')).length).toBe(1);
    expect(nodeTitles.length).toBeLessThanOrEqual(8);

    // 3. 校验 8.1 抽水试验小节的公式与物理因子：具备裘布依/泰斯井流公式且 KaTeX 零报错，S 与 R 严禁串台为河流泥沙“含沙量/次洪总径流深”
    const pumpNode = res.outline.chapters
      .flatMap((c) => c.nodes)
      .find((n) => n.title.includes('抽水试验'));
    expect(pumpNode).toBeTruthy();

    const pumpDetail = res.detailsWithEvidence[pumpNode.nodeId]?.detail;
    expect(pumpDetail).toBeTruthy();
    expect(pumpDetail.formula).toMatch(/\\ln\(R\s*\/\s*r_w\)|W\(u\)/);

    const mathSpans = [...pumpDetail.formula.matchAll(/\$([^$]+)\$/g)].map((m) => m[1]);
    expect(mathSpans.length).toBeGreaterThanOrEqual(3);
    for (const tex of mathSpans) {
      expect(() => katex.renderToString(tex, { throwOnError: true })).not.toThrow();
    }

    const factorText = JSON.stringify(pumpDetail.formulaFactors || []);
    expect(factorText).not.toContain('含沙量');
    expect(factorText).not.toContain('次洪总径流深');
    expect(factorText).toMatch(/贮水系数|水位降深/);
    expect(factorText).toContain('影响半径');
  });
});
