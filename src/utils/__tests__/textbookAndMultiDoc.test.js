import { describe, it, expect } from 'vitest';
import {
  decodeBufferSmart,
  sanitizeGarbledText
} from '../encodingGuard';
import {
  mergeParsedDocuments,
  extractFileOrderKey
} from '../../services/fileParser';
import {
  analyzeDocumentLocally,
  smartTruncatePreservingMath
} from '../localAnalyzer';

describe('多文档融合、防乱码编码守卫与整本专业课教材深度分析测试', () => {
  it('decodeBufferSmart 能自动识别 GB18030/GBK 与 UTF-16LE 字节流，彻底消除中文乱码', () => {
    // 构造“自动控制原理”对应的真实 GBK 字节序列：
    // 自(D7 D4) 动(B6 AF) 控(BF D8) 制(D6 C6) 原(D4 AD) 理(C0 ED)
    const gbkBytes = new Uint8Array([0xd7, 0xd4, 0xb6, 0xaf, 0xbf, 0xd8, 0xd6, 0xc6, 0xd4, 0xad, 0xc0, 0xed]);
    const gbkDecoded = decodeBufferSmart(gbkBytes);
    expect(gbkDecoded.encoding).toBe('gb18030');
    expect(gbkDecoded.text).toBe('自动控制原理');
    expect(gbkDecoded.text).not.toContain('\uFFFD');

    // 构造带 BOM 的 UTF-16LE 字节序列：“弯矩” (5F2F, 77E9)
    const utf16leBytes = new Uint8Array([0xff, 0xfe, 0x2f, 0x5f, 0xe9, 0x77]);
    const utf16Decoded = decodeBufferSmart(utf16leBytes);
    expect(utf16Decoded.encoding).toBe('utf-16le');
    expect(utf16Decoded.text).toBe('弯矩');
  });

  it('sanitizeGarbledText 与 smartTruncatePreservingMath 能清除 PUA 乱码与康熙异体字且绝不截断公式', () => {
    // 含康熙部首（⽔=\u2F54, ⼒=\u2F12, ⼀=\u2F00）、PUA 私有字形（\uE005, \uF234）、替换符（\uFFFD）与上标单位（m³/s）
    const dirty = '第\u2F00章\uE005 \u2F54\u2F12学与流体\uFFFD流量 350 m³/s 及 Q235 钢梁 arctan(ωT)';
    const cleaned = sanitizeGarbledText(dirty);
    expect(cleaned.text).toContain('第一章');
    expect(cleaned.text).toContain('水力学与流体流量 350 m³/s');
    expect(cleaned.text).toContain('Q235');
    expect(cleaned.text).toContain('arctan(ωT)');
    expect(cleaned.text).not.toMatch(/[\uE000-\uF8FF\uFFFD]/);

    // 验证带 LaTeX 公式的长句在截断时绝不会把 $...$ 从中间劈成半截乱码
    const formulaSent =
      '典型二阶系统的闭环传递函数定义为 $\\Phi(s) = \\frac{\\omega_n^2}{s^2 + 2\\zeta\\omega_n s + \\omega_n^2}$，其超调量仅与阻尼比有关。';
    const truncated = smartTruncatePreservingMath(formulaSent, 38);
    const dollarCount = (truncated.match(/\$/g) || []).length;
    expect(dollarCount % 2).toBe(0);
  });

  it('mergeParsedDocuments 支持一次性导入多份乱序章节文件并按真实章节序无损排布融合', () => {
    expect(extractFileOrderKey('第十章_压杆稳定.pdf').order).toBe(10);
    expect(extractFileOrderKey('第二章_轴向拉伸与压缩.pdf').order).toBe(2);

    const unorderedDocs = [
      {
        fileName: '第10章_压杆稳定.pdf',
        pageCount: 18,
        text: '第十章 压杆稳定\n10.1 细长压杆的欧拉临界力公式\n细长受压杆件在轴向压力达到临界值时丧失原有直线平衡形态，欧拉公式仅适用于大柔度压杆。'
      },
      {
        fileName: '期末补充考前划重点.md',
        pageCount: null,
        text: '考前总复习核心提示：材料力学四大基本变形包括轴向拉压、剪切、圆轴扭转与平面弯曲，弯曲内力图与弯扭组合必考大题。'
      },
      {
        fileName: '第1章_轴向拉伸与压缩.pdf',
        pageCount: 22,
        text: '第一章 轴向拉伸与压缩\n1.1 轴力与轴力图\n杆件受轴向拉压外力作用时，横截面上的内力称为轴力，正应力等于轴力除以横截面面积。'
      },
      {
        fileName: '第2章_圆轴扭转.pdf',
        pageCount: 20,
        text: '第二章 圆轴扭转\n2.1 外力偶矩、扭矩与扭转切应力\n传动圆轴横截面上的最大扭转切应力与扭矩成正比，与抗扭截面系数成反比。'
      }
    ];

    const merged = mergeParsedDocuments(unorderedDocs);
    expect(merged.totalPages).toBe(60);
    expect(merged.sortedDocs.map((d) => d.fileName)).toEqual([
      '第1章_轴向拉伸与压缩.pdf',
      '第2章_圆轴扭转.pdf',
      '第10章_压杆稳定.pdf',
      '期末补充考前划重点.md'
    ]);

    const analyzed = analyzeDocumentLocally({
      rawText: merged.mergedText,
      customTitle: '材料力学多文档合集'
    });
    expect(analyzed.discipline).toBe('mechanics_civil');
    expect(analyzed.outline.chapters.length).toBe(4);
    expect(analyzed.outline.chapters[0].chapterTitle).toContain('第一章');
    expect(analyzed.outline.chapters[1].chapterTitle).toContain('第二章');
    expect(analyzed.outline.chapters[2].chapterTitle).toContain('第十章');
  });

  it('能够高速准确分析 12 万字以上的 10 章整本专业课本（剥离目录页、按章整理讲义并配备练习、零乱码）', () => {
    const cnNums = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    const tocLines = [
      '--- 第 1 页 ---',
      '目 录',
      ...cnNums.flatMap((cn, idx) => [
        `第${cn}章 控制系统专题理论（${idx + 1}） .............. ${idx * 25 + 1}`,
        `${idx + 1}.1 传递函数与动态微分方程建模 .............. ${idx * 25 + 2}`,
        `${idx + 1}.2 闭环稳定性判据与频域相位裕度 ............ ${idx * 25 + 12}`
      ])
    ].join('\n');

    const chapterBodies = cnNums.map((cn, idx) => {
      const cNum = idx + 1;
      const fillerParagraph = Array.from({ length: 38 }, (_, k) =>
        `在线性定常闭环控制系统中（第 ${cNum} 章推导段 ${k + 1}），系统的动态性能指标取决于闭环特征极点在复平面上的分布位置，传递函数 G(s) = K / (Ts + 1) 反映了输入输出拉普拉斯变换之比，当阻尼比 ζ 处于欠阻尼区间时超调量随阻尼比增大而单调递减，工程设计必须先由劳斯判据核验闭环渐近稳定性再计算稳态误差系数。`
      ).join('\n');

      return [
        `--- 第 ${cNum * 10} 页 ---`,
        `第${cn}章 线性控制系统核心专题（卷${cNum}）`,
        `${cNum}.1 系统数学模型与闭环传递函数推导`,
        `闭环传递函数定义为零初始条件下系统输出拉普拉斯变换与输入拉普拉斯变换之比。注意：套用频域与稳态公式的前提是系统满足线性时不变假设。`,
        fillerParagraph,
        `${cNum}.2 劳斯判据、相位裕度与超调量综合校核`,
        `奈奎斯特稳定判据利用开环频率特性包围临界点的圈数判定闭环稳定性，工程上要求相位裕度 γ ≥ 45° 且幅值裕度 h ≥ 6 dB，严禁在未判稳情况下直接套用静态误差系数！`,
        fillerParagraph
      ].join('\n\n');
    });

    const fullTextbookText = `${tocLines}\n\n${chapterBodies.join('\n\n')}`;
    expect(fullTextbookText.length).toBeGreaterThan(100000);

    const t0 = performance.now();
    const res = analyzeDocumentLocally({
      rawText: fullTextbookText,
      fileName: '自动控制原理全书教材.pdf'
    });
    const elapsedMs = performance.now() - t0;

    // 10 万字整书分析耗时应远低于 2000ms
    expect(elapsedMs).toBeLessThan(2000);
    expect(res.discipline).toBe('electrical_control');
    expect(res.outline.chapters.length).toBe(10);

    // 每一章均具备对应重难点对比表与五大题型配套练习
    expect(res.keynotes.length).toBe(10);
    for (let chap = 1; chap <= 10; chap++) {
      const chapQs = res.practiceQuestions.filter((q) => q.chap === chap);
      expect(chapQs.length).toBeGreaterThanOrEqual(5);
      const types = new Set(chapQs.map((q) => q.type));
      expect(types.has('term')).toBe(true);
      expect(types.has('blank')).toBe(true);
      expect(types.has('choice')).toBe(true);
      expect(types.has('short')).toBe(true);
      expect(types.has('calc')).toBe(true);
    }

    // 全局零乱码校验
    const serialized = JSON.stringify({
      outline: res.outline,
      keynotes: res.keynotes,
      questions: res.practiceQuestions
    });
    expect(serialized).not.toMatch(/[\uE000-\uF8FF\uFFFD]/);
  });
});
