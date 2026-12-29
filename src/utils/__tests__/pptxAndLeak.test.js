import { describe, it, expect } from 'vitest';
import { extractPptxText } from '../pptxParser';
import { analyzeDocumentLocally } from '../localAnalyzer';
import { scrubOcrNoise, cleanHeadingTitle } from '../encodingGuard';
import { mockGenerateExam } from '../../services/mockAi';
import { buildExamBlueprint } from '../examWeighting';

// 构造仅含存储（method 0）条目的最小 ZIP
function buildZip(files) {
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  const u16 = (n) => [n & 255, (n >> 8) & 255];
  const u32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  for (const [name, content] of Object.entries(files)) {
    const nb = enc.encode(name);
    const db = enc.encode(content);
    const local = new Uint8Array([
      ...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
      ...u32(0), ...u32(db.length), ...u32(db.length), ...u16(nb.length), ...u16(0), ...nb, ...db
    ]);
    central.push(
      new Uint8Array([
        ...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
        ...u32(0), ...u32(db.length), ...u32(db.length), ...u16(nb.length), ...u16(0), ...u16(0),
        ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...nb
      ])
    );
    parts.push(local);
    offset += local.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const eocd = new Uint8Array([
    ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(central.length), ...u16(central.length),
    ...u32(cdSize), ...u32(offset), ...u16(0)
  ]);
  const all = [...parts, ...central, eocd];
  const out = new Uint8Array(all.reduce((n, a) => n + a.length, 0));
  let o = 0;
  for (const a of all) {
    out.set(a, o);
    o += a.length;
  }
  return out.buffer;
}

const slide = (title, bullets) =>
  `<p:sld><p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>${title}</a:t></a:r></a:p></p:txBody></p:sp>` +
  `<p:sp><p:nvSpPr><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr><p:txBody>${bullets
    .map((b) => `<a:p><a:r><a:t>${b}</a:t></a:r></a:p>`)
    .join('')}</p:txBody></p:sp>` +
  `<p:sp><p:nvSpPr><p:nvPr><p:ph type="sldNum"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>7</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`;

describe('PPTX 解析、OCR 噪声清洗与跨工作台防串题', () => {
  it('逐页提取 pptx 标题/要点，跳过页码占位符并保留公式', async () => {
    const buf = buildZip({
      'ppt/slides/slide1.xml': slide('河流泥沙的沉速', ['沉速是泥沙颗粒在静水中的匀速下沉速度', '斯托克斯公式 ω = (γ_s - γ) g d^2 / (18 μ)']),
      'ppt/slides/slide2.xml': slide('泥沙的起动', ['起动流速与粒径、床面糙率有关'])
    });
    const { text, slideCount } = await extractPptxText(buf);
    expect(slideCount).toBe(2);
    expect(text).toContain('--- 第 1 页 ---');
    expect(text).toContain('## 河流泥沙的沉速');
    expect(text).toContain('斯托克斯公式 ω');
    expect(text).not.toMatch(/\n• 7\b/);
    const res = analyzeDocumentLocally({ rawText: text, fileName: '泥沙.pptx' });
    expect(res.outline.chapters.length).toBeGreaterThan(0);
  });

  it('清除 OCR 英文字母噪声与标题尾部乱码，但保留合法缩写', () => {
    expect(scrubOcrNoise('习题 EE EL EE RITE TRY Tre 156')).not.toMatch(/EE|RITE|TRY/);
    expect(scrubOcrNoise('采用 DFT FFT 计算')).toContain('DFT FFT');
    expect(cleanHeadingTitle('第二节地球水圈及储水量 oo')).toBe('第二节地球水圈及储水量');
    expect(cleanHeadingTitle('23.2 流域产流量的计算 0 1150')).toBe('23.2 流域产流量的计算');
    expect(cleanHeadingTitle('第四节学习方法建议 LT EE ET RY TERY TAN')).toBe('第四节学习方法建议');
  });

  it('上传文档的模拟组卷不再使用内置水文题池（nodeId 重名也不串题）', async () => {
    const outline = {
      chapters: [{ chapterId: 'c1', chapNum: 1, chapterTitle: '第1章 泥沙', nodes: [{ nodeId: 'm4_2', title: '4.2 泥沙起动', importance: 'high', tag: '' }] }]
    };
    const bp = buildExamBlueprint(outline, {}, [], { mode: 'standard', mcqCount: 1, calcCount: 1, shortCount: 1 });
    const exam = await mockGenerateExam({ docTitle: '河流动力学', blueprint: bp, modeLabel: '标准', detailsMap: {}, practiceQuestions: [] });
    expect(JSON.stringify(exam)).not.toContain('马斯京根');
  });
});
