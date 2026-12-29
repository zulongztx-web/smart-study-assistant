import { describe, it, expect } from 'vitest';
import zlib from 'node:zlib';
import { extractPdfTextInline } from '../inlinePdfParser';
import { cleanExtractedText } from '../textCleaner';
import { chunkDocument, deduplicateAdjacentChunks } from '../chunker';
import { analyzeDocumentLocally } from '../localAnalyzer';
import { mergeAndDeduplicateOutlines } from '../../services/ai';

function buildSyntheticChinesePdf() {
  const toHex4 = (ch) => ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0');
  const text1 = '第一章水文学原理';
  const text2 = '蓄满产流基本方程';

  const uniqueChars = Array.from(new Set([...text1, ...text2]));
  const charToCid = new Map();
  const bfLines = [];
  uniqueChars.forEach((ch, idx) => {
    const cid = (idx + 1).toString(16).toUpperCase().padStart(4, '0');
    charToCid.set(ch, cid);
    bfLines.push(`<${cid}> <${toHex4(ch)}>`);
  });

  const encodeText = (str) => `<${Array.from(str).map((c) => charToCid.get(c)).join('')}>`;

  const cmapStr = `/CIDInit /ProcSet findresource begin
12 dict begin
begincmap
1 begincodespacerange
<0000> <FFFF>
endcodespacerange
${bfLines.length} beginbfchar
${bfLines.join('\n')}
endbfchar
endcmap
end end`;

  const page1Stream = zlib.deflateSync(
    Buffer.from(
      `BT /F1 12 Tf 72 720 Td ${encodeText(text1)} Tj 0 -20 Td ${encodeText(text2)} Tj ET`,
      'latin1'
    )
  );
  const page2Stream = zlib.deflateSync(
    Buffer.from('BT /F2 12 Tf 72 720 Td (Chapter 2 Muskingum Routing W = KQ) Tj ET', 'latin1')
  );
  const cmapCompressed = zlib.deflateSync(Buffer.from(cmapStr, 'latin1'));

  const chunks = [];
  const pushStr = (s) => chunks.push(Buffer.from(s, 'latin1'));
  const pushStreamObj = (num, dictExtra, buf) => {
    pushStr(`${num} 0 obj\n<< /Length ${buf.length} ${dictExtra} >>\nstream\n`);
    chunks.push(buf);
    pushStr('\nendstream\nendobj\n');
  };

  pushStr('%PDF-1.5\n');
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\nendobj\n');
  pushStr(
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>\nendobj\n'
  );
  pushStr(
    '4 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F2 7 0 R >> >> /Contents 8 0 R >>\nendobj\n'
  );
  pushStr('5 0 obj\n<< /Type /Font /Subtype /Type0 /ToUnicode 9 0 R >>\nendobj\n');
  pushStreamObj(6, '/Filter /FlateDecode', page1Stream);
  pushStr('7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  pushStreamObj(8, '/Filter /FlateDecode', page2Stream);
  pushStreamObj(9, '/Filter /FlateDecode', cmapCompressed);
  pushStr('%%EOF\n');

  return Buffer.concat(chunks);
}

describe('inlinePdfParser.js & textCleaner.js — PDF 离线提取与去噪清洗', () => {
  it('能正确解压 FlateDecode 并通过 ToUnicode CMap 提取多页 PDF', async () => {
    const pdfBuf = buildSyntheticChinesePdf();
    const res = await extractPdfTextInline(pdfBuf);

    expect(res.pageCount).toBe(2);
    expect(res.isLikelyScanned).toBe(false);
    expect(res.text).toContain('第一章水文学原理');
    expect(res.text).toContain('蓄满产流基本方程');
  });

  it('textCleaner 能剔除重复页眉页脚、目录点线与重影行并合并断行', () => {
    const dirty = `--- 第 1 页 ---
河海大学水文学原理讲义
1.1 产流概述 ............ 1
蓄 满 产 流 是指包气带土壤含水量达到田间持水量后后续净雨全部转化为
总径流的水文过程。
蓄满产流是指包气带土壤含水量达到田间持水量后后续净雨全部转化为总径流的水文过程。
- 1 -

--- 第 2 页 ---
河海大学水文学原理讲义
第二页河道洪水波扩散方程推导保留完整。
- 2 -

--- 第 3 页 ---
河海大学水文学原理讲义
第三页流域单位线汇流分析保留完整。
- 3 -`;

    const { text, stats } = cleanExtractedText(dirty);
    expect(text).not.toContain('河海大学水文学原理讲义');
    expect(text).not.toContain('1.1 产流概述 ............ 1');
    expect(text).toContain('蓄满产流是指包气带土壤含水量达到田间持水量后后续净雨全部转化为总径流的水文过程。');
    expect(stats.removedLines).toBeGreaterThanOrEqual(6);
  });
});

describe('chunker.js & ai.js — 相邻切片去重与跨段大纲归并', () => {
  it('deduplicateAdjacentChunks 与 mergeAndDeduplicateOutlines 消除重复且净化英文附注', () => {
    const longPara = Array.from({ length: 12 }, (_, i) => `这是第${i + 1}句关键水文推导结论，包含边界条件与定量判据。`).join('');
    const chunks = chunkDocument(longPara, { chunkSize: 160, overlap: 50 });
    const deduped = deduplicateAdjacentChunks(chunks);
    const joined = deduped.map((c) => c.text).join('');
    expect((joined.match(/这是第4句关键水文推导结论/g) || []).length).toBe(1);

    const merged = mergeAndDeduplicateOutlines([
      {
        docTitle: '工程水文学（Engineering Hydrology）',
        summary: '第一段摘要。',
        chapters: [
          {
            chapterId: 'c1',
            chapterTitle: '第一章 产流机制（Runoff Generation）',
            nodes: [{ nodeId: 'c1_n1', title: '超渗产流（Horton runoff）', importance: 'high' }]
          }
        ]
      },
      {
        docTitle: '工程水文学',
        summary: '第二段摘要。',
        chapters: [
          {
            chapterId: 'c1',
            chapterTitle: '第一章 产流机制',
            nodes: [
              { nodeId: 'c1_n1', title: '超渗产流', importance: 'high' },
              { nodeId: 'c1_n2', title: '蓄满产流（Dunne runoff）', importance: 'high' }
            ]
          }
        ]
      }
    ]);
    expect(merged.chapters.length).toBe(1);
    expect(merged.chapters[0].nodes.length).toBe(2);
    expect(merged.docTitle).not.toMatch(/Engineering/i);
    expect(merged.chapters[0].nodes[0].title).toBe('1.1 超渗产流');
    expect(merged.chapters[0].nodes[1].title).toBe('1.2 蓄满产流');
  });
});

describe('localAnalyzer.js — 中英混合文档纯中文六维工作台与五题型生成', () => {
  it('能将含中英夹杂的水文讲义解析为纯中文六维精讲、重难点对比表与五大题型', () => {
    const mixedHydroNotes = `--- 第 1 页 ---
第一章 产流机制（Runoff Generation）
1.1 超渗产流（infiltration-excess runoff）
超渗产流是指当 rainfall intensity 大于地表 infiltration capacity（例如 25 mm/h）时，超额净雨立即沿坡面形成 overland flow 的过程。
必须注意，超渗产流不受深层 vadose zone 是否达到 field capacity 限制，常见于干旱半干旱地区。

1.2 蓄满产流（saturation-excess runoff）
蓄满产流是指降雨先补充包气带 soil moisture deficit，仅当包气带含水量达到田间持水量 $W_m = 120\\text{ mm}$ 后，后续净雨才产生 surface runoff、interflow 与 baseflow。
由于蓄水容量空间分布不均，产流区呈现 variable source area 动态扩展特征。`;

    const analyzed = analyzeDocumentLocally({
      rawText: mixedHydroNotes,
      fileName: 'Hydrology_Lecture.pdf'
    });

    expect(analyzed.outline.chapters.length).toBe(1);
    expect(analyzed.outline.chapters[0].nodes.length).toBe(2);

    const n1Id = analyzed.outline.chapters[0].nodes[0].nodeId;
    const d1 = analyzed.detailsWithEvidence[n1Id].detail;

    // 六维字段齐全且已汉化为标准水文中文术语
    expect(d1.intro).toContain('超渗产流');
    expect(d1.intro).toContain('降雨强度');
    expect(d1.intro).toContain('下渗能力');
    expect(Array.isArray(d1.points)).toBe(true);
    expect(d1.points.length).toBeGreaterThanOrEqual(2);
    expect(d1.mech.length).toBeGreaterThan(10);
    expect(d1.trap).toContain('包气带');
    expect(d1.intro).not.toMatch(/rainfall|infiltration|overland/i);

    // 重难点对比表与五大题型齐全，且无英文散文词残留
    expect(analyzed.keynotes.length).toBeGreaterThanOrEqual(1);
    expect(analyzed.keynotes[0].compare.length).toBeGreaterThanOrEqual(4);

    const qTypes = new Set(analyzed.practiceQuestions.map((q) => q.type));
    expect(qTypes.has('term')).toBe(true);
    expect(qTypes.has('blank')).toBe(true);
    expect(qTypes.has('choice')).toBe(true);
    expect(qTypes.has('short')).toBe(true);
    expect(qTypes.has('calc')).toBe(true);

    for (const q of analyzed.practiceQuestions) {
      const stemWithoutMath = String(q.q).replace(/\$[^$]+\$/g, '').replace(/mm\/h/g, '');
      expect(stemWithoutMath).not.toMatch(/\b[A-Za-z]{4,}\b/);
    }
  });

  it('输入电气与自动控制讲义时精准识别为 electrical_control，使用控制专业术语且零水文词汇污染', () => {
    const controlNotes = `--- 第 1 页 ---
第一章 线性控制系统时频域分析
1.1 传递函数与欠阻尼阶跃响应
闭环系统的动态特性由 transfer function $G(s) = \\frac{\\omega_n^2}{s^2 + 2\\zeta\\omega_n s + \\omega_n^2}$ 决定，当 damping ratio $0 < \\zeta < 1$ 时系统呈 underdamped 振荡响应。
必须注意，阻尼比过小会导致 overshoot 显著增大、settling time 延长，工程上常结合 PID 控制器校正动态性能。

1.2 频域稳定判据与裕度
开环频率特性在截止频率 100 kHz 处的 phase margin 与 gain margin（如 12 dB）定量表征闭环系统的相对稳定性，也可由 routh criterion 直接根据特征方程系数判稳。`;

    const analyzed = analyzeDocumentLocally({
      rawText: controlNotes,
      fileName: 'Automatic_Control.pdf'
    });

    expect(analyzed.discipline).toBe('electrical_control');
    const fullDump = JSON.stringify({
      outline: analyzed.outline,
      details: analyzed.detailsWithEvidence,
      keynotes: analyzed.keynotes,
      questions: analyzed.practiceQuestions
    });

    expect(fullDump).toContain('传递函数');
    expect(fullDump).toContain('阻尼比');
    expect(fullDump).toContain('超调量');
    expect(fullDump).toContain('相位裕度');
    expect(fullDump).toContain('劳斯判据');
    expect(fullDump).toContain('100 kHz');
    expect(fullDump).toContain('12 dB');
    // 严格验证不混入任何水文专属词汇
    expect(fullDump).not.toMatch(/水文|产流|包气带|流域|河道|马斯京根/);
  });

  it('输入计算机与机器学习讲义时精准识别为 computer_ai，保留 API / O(n log n) 且绝不误译为水文术语', () => {
    const csNotes = `--- 第 1 页 ---
第一章 算法设计与深度学习优化
1.1 图搜索与路由协议
最短路径算法与广度优先搜索在计算机网络 routing table 构建与后端 API 网关调度中广泛应用，归并排序的 time complexity 为 O(n log n)。

1.2 反向传播与正则化
深度神经网络通过 backpropagation 计算损失函数梯度，配合 stochastic gradient descent 更新参数；当模型容量过大时极易发生 overfitting，需采用 cross-validation 与正则化抑制泛化误差。`;

    const analyzed = analyzeDocumentLocally({
      rawText: csNotes,
      fileName: 'CS_MachineLearning.md'
    });

    expect(analyzed.discipline).toBe('computer_ai');
    const fullDump = JSON.stringify({
      outline: analyzed.outline,
      details: analyzed.detailsWithEvidence,
      questions: analyzed.practiceQuestions
    });

    expect(fullDump).toContain('路由表');
    expect(fullDump).toContain('时间复杂度');
    expect(fullDump).toContain('O(n log n)');
    expect(fullDump).toContain('API');
    expect(fullDump).toContain('反向传播');
    expect(fullDump).toContain('随机梯度下降');
    expect(fullDump).toContain('过拟合');
    expect(fullDump).toContain('交叉验证');
    // API 在计算机讲义中绝不能被误译为水文的「前期影响雨量」
    expect(fullDump).not.toMatch(/前期影响雨量|水文|产流|明渠|河槽/);
  });

  it('输入机械原理与材料力学讲义时准确使用机械/力学专业词汇，无跨学科串词', () => {
    const mechNotes = `--- 第 1 页 ---
第一章 平面连杆机构与齿轮传动
1.1 铰链四杆机构与急回特性
曲柄摇杆机构（crank-rocker mechanism）具有显著的 quick-return characteristic，但在摇杆极限位置若以摇杆为主动件会出现 dead-center position（压力角等于 90 度）。
渐开线齿轮加工中若齿数过少会发生 undercutting，削弱齿根抗弯强度（许用应力 250 MPa）。`;

    const analyzed = analyzeDocumentLocally({
      rawText: mechNotes,
      fileName: 'Mechanical_Theory.txt'
    });

    expect(analyzed.discipline).toBe('mechanical');
    const fullDump = JSON.stringify(analyzed.detailsWithEvidence) + JSON.stringify(analyzed.practiceQuestions);
    expect(fullDump).toContain('曲柄摇杆机构');
    expect(fullDump).toContain('急回特性');
    expect(fullDump).toContain('死点位置');
    expect(fullDump).toContain('根切现象');
    expect(fullDump).toContain('250 MPa');
    expect(fullDump).not.toMatch(/水文|产流|包气带|流域/);
  });
});
