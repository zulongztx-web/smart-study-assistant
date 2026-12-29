import { describe, it, expect } from 'vitest';
import { ensureCleanReadableText, cleanHeadingTitle } from '../encodingGuard';
import { isCleanCompleteEquation, extractFormulaFactors } from '../scientificFormulaPack';
import { analyzeDocumentLocally } from '../localAnalyzer';

describe('截图 pasted.png / pasted_2.png / pasted_3.png 全面回归测试：《水力学》9章扫描教材精准拆章与零乱码公式解析', () => {
  it('1. 标题引号/波浪号/横幅乱码（Lem B / Ld ~ / : A）清洗与工程物理单位角标/形近错字修复', () => {
    expect(cleanHeadingTitle('3.6 “实际液体恒定总流能量方程')).toBe('3.6 实际液体恒定总流能量方程');
    expect(cleanHeadingTitle('“静水压强及其特性')).toBe('静水压强及其特性');
    expect(cleanHeadingTitle('断面平均流速 ~')).toBe('断面平均流速');
    expect(cleanHeadingTitle('第3章 Lem B')).toBe('第3章');
    expect(cleanHeadingTitle('第5章 Ld ~')).toBe('第5章');
    expect(cleanHeadingTitle('第8章 : A')).toBe('第8章');

    const healed = ensureCleanReadableText(
      '液体运动的两种流态——层流和率流；纸形薄壁卉与泡没系数；断面形心高盖为 0.4 m，压力表读数 p = 15.0 kN/m?，代人上式可引人动量校正系数。'
    );
    expect(healed).toContain('层流和紊流');
    expect(healed).toContain('矩形薄壁堰');
    expect(healed).toContain('淹没系数');
    expect(healed).toContain('高差为');
    expect(healed).toContain('15.0 kN/m²');
    expect(healed).not.toContain('kN/m?');
    expect(healed).toContain('代入上式');
    expect(healed).toContain('可引入动量校正系数');
  });

  it('2. 拦截扫描残缺伪公式（dK = K、Ki - v = pu dA dm、s = t = xl.(%)dA(3.29)）且水力学语境绝不误套马斯京根槽蓄常数', () => {
    expect(isCleanCompleteEquation('dK = K')).toBe(false);
    expect(isCleanCompleteEquation('K_i - v = pu dA dm')).toBe(false);
    expect(isCleanCompleteEquation('s = t = xl.(%)dA(3.29)')).toBe(false);

    const factors = extractFormulaFactors(
      '$\\sum F_x = \\rho Q (\\beta_2 v_{2x} - \\beta_1 v_{1x})$',
      '3.6 恒定总流的动量方程 控制体 断面平均流速 动量校正系数',
      'hydrology' // 即便被误置为 hydrology，也绝不把水力学公式因子串成马斯京根
    );
    expect(factors.some((f) => f.name.includes('马斯京根'))).toBe(false);
  });

  it('3. 完整复现 pasted_3.png + pasted.png + pasted_2.png：9章扫描版《水力学》准确识别全部章名、不拆碎表格行、零伪公式与零断裂句', () => {
    const hydraulicsBook = `--- 第 2 页 ---
目 录
第1章 绪论 ...... 1
1.1 水力学的定义、任务和发展简史 ...... 1
1.2 液体的连续介质模型 ...... 4
1.3 液体的主要物理性质 ...... 6
第2章 水静力学 ...... 18
2.1 概述 ...... 18
2.2 静水压强及其特性 ...... 19
2.3 重力作用下静水压强的分布规律 ...... 23
2.4 等压面的应用 ...... 28
第3章 液体运动的流束理论 ...... 55
3.1 概述 ...... 55
3.2 描述液体运动的两种方法 ...... 56
3.6 实际液体恒定总流能量方程 ...... 68
3.7 恒定总流动量方程 ...... 73
第4章 流动阻力与水头损失 ...... 90
第5章 液体三元流动基本理论 ...... 120
第6章 有压管流与孔口管嘴出流 ...... 150
第7章 明渠恒定均匀流 ...... 185
第8章 明渠恒定非均匀流 ...... 210
第9章 堰流及闸孔出流 ...... 245

--- 第 5 页 ---
1.1 水力学的定义、任务和发展简史
水力学是研究液体平衡和机械运动规律及其在工程中应用的科学。
1.2 液体的连续介质模型
连续介质假定将液体视为由无数连续分布的液体质点组成的无隙连续体，从而可用连续函数描述其运动要素。
1.3 液体的主要物理性质
液体主要物理性质包括密度、容重、粘滞性、压缩性与表面张力，其中牛顿内摩擦定律表明切应力与流速梯度成正比。

--- 第 18 页 ---
2.1 概述
水静力学研究液体处于静止或相对平衡状态时的压强分布规律以及静止液体对固体边壁的总压力计算方法。
2.2 “静水压强及其特性
静水压强具有两个基本特性：静水压强的方向永远垂直并指向受压面；静止液体内任一点各方向的静水压强大小相等。
2.3 重力作用下静水压强的分布规律
在均质连通静止液体中，任一点的静水压强随淹没水深呈线性递增，位置水头与压强水头之和在全流场处处相等。
2.4 等压面的应用
在同一种、连续、静止且仅受重力作用的液体中，水平面必为等压面。

--- 第 55 页 ---
第3章 Lem B
3.1 概述
水动力学基础以理想液体与实际液体的恒定总流为研究对象，建立连续性方程、能量方程与动量方程三大基本方程。
3.2 “描述液体运动的两种方法
水力学中描述液体运动有拉格朗日质点系法与欧拉空间流场控制体法，工程上主要采用欧拉法研究固定空间控制体内的流动要素。
3.6 “实际液体恒定总流能
实际液体恒定总流能量方程建立了两渐变流过水断面之间位置水头、压强水头、流速水头与水头损失之间的能量守恒关系。
3. 由连续方程可得出”=(2] vi
4. 因和孔口只计算局部水头损失 , 即 ho= 下 ,其中 ¢ 为孔口局部水头损失系数 , 代人上式并整理得ve Vac +¢ &
例 3.4 在容器壁上开一孔口，孔口高度为 e, 孔口面积为 A ,和孔口作用水头为五，孔口上游流速为 w, 如图 3.17 所示。
所取过水断面必须取在均匀流或渐变流断面上 ,但两断面之间可以是急变流。

--- 第 73 页 ---
3.7 恒定总流动量方程
把天一和天 -> 的关系代人上述动量差值公式 ,得根据动量定理 ,得到元流的动量方程
|由动量定理 ,恒定总流的动量方程为|
式 (3.30) 表明 ,作用于控制体内液体上的外力 ,等于控制体净流出的动量。
值等于系统在位置 1' 一 2 时的动量天, , * 与位置 1 2 时的动量K,_, 2%
dK = K
Ki - v = pu dA dm
s = t = xl.(%)dA(3.29)
例 3.5 铅垂放置在镇墩上的变直径弯管 ,弯管两端与等直径直管在断面 1 1 与 2 2 处相接 ,断面 1 1 与 2 2 形心点之间的高盖为 A2 = 0.4m, 在断面 2 2 处设置一压力表其读数 p.=15.0 kN/m?。
1. 设元流过水断面 1 1 和 2 2 的面积分别为 4A, , 和 dA, ,流速分别为 w 和 wz ,液体的密度Ho. FR .Ki - v=pu dA dm, ;K, -xz 。
2. 有了元流的动量方程以后 ,若求总流的动量方程 ,像前面推导总流连续性方程和总流能量方程的过程一样 ,从元流方程到总流方程的推导过程是一个积分的过程。
3. 因为 ,总流的动量变化为所有元流动量变化的矢量和 ,而总流动量是把元流的动量对过水断面面积积分而得 ,这样 ,dt 时段内总流动量变化可表达为
4. 如果想求出上述积分 ,必须给出过水断面上的流速分布规律 ,在工程实际中一般用断面平均流速 v 来代替点流速 x 进行动量计算 ,但要求在选取总流的两个过水断面时必须是均匀流或渐变流断面 ,可引人动量校正系数 8( 实际动量与按 v 计算的动量之比 ) , 即[ tas
因为液流是恒定流 ,其运动要素不随时间改变 ,所以经过 dt 时段后 ,该系统留在控制体中 1 2 流段的动量保持不变。

--- 第 90 页 ---
4.1 水头损失的分类
实际液体由于具有粘滞性，流动过程中克服摩擦与旋涡阻力产生沿程水头损失与局部水头损失。
4.2 液体运动的两种流态——层流和率流
雷诺试验揭示有压圆管水流存在层流与紊流两种截然不同的流态，下临界雷诺数约为 2000。
4.3 断面平均流速 ~
圆管层流过水断面流速呈旋转抛物面分布，断面平均流速等于管轴最大流速的一半。

--- 第 120 页 ---
第 5 章 Ld ~
5.1 液体微团运动的基本形式
液体微团运动可分解为平移、线变形、角变形与旋转四种基本运动形式。
5.2 液体恒定平面势流
无旋流动必存在速度势函数，不可压缩平面流动必存在流函数，等势线与流线处处正交构成流网。
5.3 流函数的定义
流函数在任意两流线之间的差值等于单宽过水断面通过的体积流量。

--- 第 150 页 ---
6.1 概述
有压管流是指液体充满全管周界、自由表面消失并在压差驱动下流动的管路水流。
6.2 自由出流
薄壁孔口自由出流在孔口外约半倍孔径处形成流线平行的收缩断面。
6.3 长管的水力计算
长管水力计算忽略局部水头损失与流速水头，总水头线与测压管水头线重合。

--- 第 185 页 ---
7.1 概述
明渠水流具有与大气直接相通的自由水面，以重力为主要驱动力。
7.2 “明渠均匀流的特性和形成条件
明渠恒定均匀流要求流量恒定、长直棱柱体顺坡渠道且底坡糙率不变，此时水面坡度、测压管坡度与底坡三线平行相等。
7.3 “明渠均匀流的水力计算
明渠均匀流采用谢才—曼宁公式开展过流能力校核与断面水深试算。
土渠
小河（洪水位的水面宽度小于 30 m）

--- 第 210 页 ---
第 8 章 : A
8.1 概述
明渠恒定非均匀流分为渐变流与急变流，核心考察缓流与急流判别、水面曲线绘制及水跃消能。
8.2 “明渠水流的流态
采用弗劳德数判别明渠急流、缓流与临界流三种流态。
8.3 断面单位能量、临界水深、临界底坡
流量一定时断面比能取最小值对应的水深称为临界水深。
8.4 两种流态的转换——水跃与水跌
水流由急流过渡到缓流时水面急剧壅高并伴随强烈旋涡消能的现象称为水跃。

--- 第 245 页 ---
9.1 概述
过水建筑物顶部挡水溢流称为堰流，受闸门底缘约束出流称为闸孔出流。
9.2 堰的分类
按堰顶相对厚度与下游水位影响，堰可分为薄壁堰、实用堰和宽顶堰。
9.3 堰流的基本公式
堰流流量与堰顶总水头的二分之三次方成正比，受侧收缩系数与泡没系数修正，常用纸形薄壁卉作精密量水设备。`;

    const res = analyzeDocumentLocally({
      rawText: hydraulicsBook,
      fileName: '水力学（第四版）.pdf'
    });

    // 1. 精准识别为土木水力学科，绝非水文学
    expect(res.discipline).toBe('mechanics_civil');
    expect(res.outline.chapters.length).toBe(9);

    // 2. 9 章标题全部精准还原，彻底消灭 "第3章 Lem B"、"第5章 Ld ~"、"第8章 A"、"第2/6/7/9章 概述"！
    const chapTitles = res.outline.chapters.map((c) => c.chapterTitle);
    expect(chapTitles[0]).toBe('第1章 绪论');
    expect(chapTitles[1]).toBe('第2章 水静力学');
    expect(chapTitles[2]).toBe('第3章 液体运动的流束理论');
    expect(chapTitles[3]).toBe('第4章 流动阻力与水头损失');
    expect(chapTitles[4]).toBe('第5章 液体三元流动基本理论');
    expect(chapTitles[5]).toBe('第6章 有压管流与孔口管嘴出流');
    expect(chapTitles[6]).toBe('第7章 明渠恒定均匀流');
    expect(chapTitles[7]).toBe('第8章 明渠恒定非均匀流');
    expect(chapTitles[8]).toBe('第9章 堰流及闸孔出流');

    for (const ct of chapTitles) {
      expect(ct).not.toMatch(/Lem\s*B|Ld\s*~|概述$|\bA$/);
    }

    // 3. 节标题零孤立引号“、零末尾 ~、零表格碎节（“土渠”“小河”）、3.6 截断名自动补全为“3.6 实际液体恒定总流能量方程”
    const allNodes = res.outline.chapters.flatMap((c) => c.nodes);
    const allNodeTitles = allNodes.map((n) => n.title);
    expect(allNodeTitles.some((t) => t.includes('“') || t.endsWith('~'))).toBe(false);
    expect(allNodeTitles.some((t) => /Lem\s*B|Ld\s*~|^土渠|^小河/.test(t))).toBe(false);
    expect(allNodeTitles).toContain('3.6 实际液体恒定总流能量方程');
    expect(allNodeTitles.some((t) => t.includes('层流和紊流'))).toBe(true);

    // 4. 核查 3.6 与 3.7 节正文、公式、推导与机理：零 OCR 伪公式、零马斯京根串台、零例题充当机理、零未闭合 ", 即[ tas" 或 "可表达为"
    for (const entry of Object.values(res.detailsWithEvidence)) {
      const d = entry.detail;
      expect(d.formula).not.toContain('dK = K');
      expect(d.formula).not.toContain('pudAdm');
      expect(d.formula).not.toContain('pu dA dm');
      expect(d.formula).not.toContain('xl.');
      expect(d.formula).not.toContain('A_2 = 0.4');
      expect(d.formula).not.toContain('A2 = 0.4');
      expect(d.formula).not.toContain('动量天');

      expect(d.formulaFactors.some((f) => f.name.includes('马斯京根'))).toBe(false);
      expect(d.mech).not.toMatch(/^例\s*3\.[45]/);
      expect(d.intro).not.toContain('把天一和天');

      for (const pt of [...d.points, ...(d.derivation || [])]) {
        expect(pt).not.toContain('”=(2]');
        expect(pt).not.toContain('Vac +¢');
        expect(pt).not.toContain('动量天');
        expect(pt).not.toContain('即[ tas');
        expect(pt).not.toMatch(/(?:动量方程为|可表达为)[|。]?$/);
      }
    }
  });

  it('4. 即使原文档无目录页与偶页眉（历史缓存升级场景），也能从各章小节智能合成专业章名，绝不出现“第2章 概述”或“第3章 Lem B”', () => {
    const noTocBodyOnly = `--- 第 18 页 ---
2.1 概述
水静力学研究液体处于静止或相对平衡状态时的压强分布规律以及静止液体对固体边壁的总压力计算方法。
2.2 “静水压强及其特性
静水压强具有两个基本特性：静水压强的方向永远垂直并指向受压面；静止液体内任一点各方向的静水压强大小相等。
2.3 重力作用下静水压强的分布规律
在均质连通静止液体中，任一点的静水压强随淹没水深呈线性递增，位置水头与压强水头之和在全流场处处相等。

--- 第 55 页 ---
第3章 Lem B
3.1 概述
水动力学基础以理想液体与实际液体的恒定总流为研究对象，建立连续性方程、能量方程与动量方程三大基本方程。
3.2 描述液体运动的两种方法
水力学中描述液体运动有拉格朗日质点系法与欧拉空间流场控制体法，工程上主要采用欧拉法研究固定空间控制体内的流动要素。
3.3 恒定总流能量方程与动量方程
连续性方程、能量方程与动量方程构成水动力学求解的基石，可联立求解过水断面流速、压强与水流对边界的作用力。`;

    const res = analyzeDocumentLocally({
      rawText: noTocBodyOnly,
      fileName: '水力学讲义.pdf'
    });

    expect(res.outline.chapters.length).toBe(2);
    const titles = res.outline.chapters.map((c) => c.chapterTitle);
    expect(titles[0]).toContain('静水压强');
    expect(titles[0]).not.toMatch(/概述$/);
    expect(titles[1]).not.toMatch(/Lem\s*B|概述$/);
    expect(titles[1]).toMatch(/液体运动|恒定总流/);
  });
});
