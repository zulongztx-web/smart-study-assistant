import { describe, it, expect } from 'vitest';
import {
  measurePageText,
  pageNeedsOcr,
  isColophonPage,
  detectSlideDeckPdf,
  collectRepeatedSlideLines,
  promoteSlideTitle
} from '../../services/pdfPageQuality';
import { cleanHeadingTitle, scrubOcrNoise, extractDocxText } from '../encodingGuard';
import { cleanExtractedText } from '../textCleaner';
import { extractPptxText } from '../pptxParser';
import { mergeParsedDocuments, extractFileOrderKey } from '../../services/fileParser';
import { analyzeDocumentLocally } from '../localAnalyzer';

/** 构造最小未压缩 ZIP ArrayBuffer（method=0），用于测试 PPTX / DOCX 解析 */
function buildStoredZip(fileMap) {
  const enc = new TextEncoder();
  const entries = Object.entries(fileMap).map(([name, content]) => ({
    nameBytes: enc.encode(name),
    dataBytes: content instanceof Uint8Array ? content : enc.encode(content)
  }));

  let localSize = 0;
  for (const e of entries) localSize += 30 + e.nameBytes.length + e.dataBytes.length;
  let cdSize = 0;
  for (const e of entries) cdSize += 46 + e.nameBytes.length;

  const buf = new Uint8Array(localSize + cdSize + 22);
  const view = new DataView(buf.buffer);
  let offset = 0;

  for (const e of entries) {
    e.localOffset = offset;
    view.setUint32(offset, 0x04034b50, true);
    view.setUint16(offset + 4, 20, true);
    view.setUint16(offset + 8, 0, true); // stored
    view.setUint32(offset + 18, e.dataBytes.length, true);
    view.setUint32(offset + 22, e.dataBytes.length, true);
    view.setUint16(offset + 26, e.nameBytes.length, true);
    buf.set(e.nameBytes, offset + 30);
    buf.set(e.dataBytes, offset + 30 + e.nameBytes.length);
    offset += 30 + e.nameBytes.length + e.dataBytes.length;
  }

  const cdStart = offset;
  for (const e of entries) {
    view.setUint32(offset, 0x02014b50, true);
    view.setUint16(offset + 4, 20, true);
    view.setUint16(offset + 6, 20, true);
    view.setUint16(offset + 10, 0, true);
    view.setUint32(offset + 20, e.dataBytes.length, true);
    view.setUint32(offset + 24, e.dataBytes.length, true);
    view.setUint16(offset + 28, e.nameBytes.length, true);
    view.setUint32(offset + 42, e.localOffset, true);
    buf.set(e.nameBytes, offset + 46);
    offset += 46 + e.nameBytes.length;
  }

  view.setUint32(offset, 0x06054b50, true);
  view.setUint16(offset + 8, entries.length, true);
  view.setUint16(offset + 10, entries.length, true);
  view.setUint32(offset + 12, cdSize, true);
  view.setUint32(offset + 16, cdStart, true);
  return buf.buffer;
}

describe('全量逐页提取与截图 IMG_1522 / IMG_1523 专项回归测试', () => {
  it('逐页判定扫描页与低质量隐藏 OCR 层：即使部分页面有文字层，其余纯图页也必须全部标记需 OCR', () => {
    expect(pageNeedsOcr('', { docIsCjk: true })).toBe(true);
    expect(pageNeedsOcr('第 42 页', { docIsCjk: true })).toBe(true);
    // 读秀/超星低质量隐藏层：大量无意义拉丁碎片 + 极少汉字
    expect(pageNeedsOcr('TrC PPO LT EE RY TAN 12 30 oo ee 水文', { docIsCjk: true })).toBe(true);
    // 正常中文教材文字页不需要重复 OCR
    const normalPage =
      '第四章 流域产流与下渗理论：蓄满产流是指包气带含水量达到田间持水量后方产生径流的水文过程。';
    expect(measurePageText(normalPage).cjk).toBeGreaterThan(30);
    expect(pageNeedsOcr(normalPage, { docIsCjk: true })).toBe(false);
  });

  it('精准清除 IMG_1522 中的章节标题 OCR 尾噪与版权 CIP 页（定价/网址/乱码 ISBN 零残留）', () => {
    expect(cleanHeadingTitle('第一章绪论 TrC PPO|')).toBe('第一章绪论');
    expect(cleanHeadingTitle('第四章降水 30')).toBe('第四章降水');
    expect(cleanHeadingTitle('学习方法建议 TAN. 1')).toBe('学习方法建议');
    expect(cleanHeadingTitle('“含水层的水文特征 ee， [59')).toBe('含水层的水文特征');
    expect(cleanHeadingTitle('第十章““洪水波运动')).toBe('第十章 洪水波运动');
    // 合法专业缩写必须保留
    expect(cleanHeadingTitle('第三章 快速傅里叶变换 FFT')).toBe('第三章 快速傅里叶变换 FFT');
    expect(cleanHeadingTitle('第二节 闭环控制 PID')).toBe('第二节 闭环控制 PID');

    const cipPage = [
      '图书在版编目（CIP）数据',
      '水文学原理 / 芮孝芳著. — 2版. — 北京：高等教育出版社，2024',
      'A 9 I7g7040Ie217230>网址：https://.hep.com.cn/62172 定价 45 00 元',
      '本书第 1 版于 2013 年出版至今已超过 10 年，版权所有 侵权必究'
    ].join('\n');
    expect(isColophonPage(cipPage)).toBe(true);
    expect(scrubOcrNoise('A 9 I7g7040Ie217230> 正文')).not.toContain('I7g7040');

    const rawWithCip = [
      `--- 第 2 页 ---\n${cipPage}`,
      '--- 第 3 页 ---\n第一章 绪论 TrC PPO|\n第一节 水文学的定义 TAN. 1\n水文学是研究地球上水的起源、存在、分布、循环和运动规律的自然科学。',
      '--- 第 4 页 ---\n第二节 水文循环与水量平衡 30\n闭合流域多年平均水量平衡方程表达为降水量等于径流量与蒸散发量之和，即 P = R + E。'
    ].join('\n\n');

    const cleaned = cleanExtractedText(rawWithCip);
    expect(cleaned.text).not.toContain('hep.com.cn');
    expect(cleaned.text).not.toContain('45 00 元');

    const analyzed = analyzeDocumentLocally({
      rawText: rawWithCip,
      fileName: '水文学原理第2版（芮孝芳）2024.pdf',
      sourcePageCount: 4
    });
    expect(analyzed.summary).not.toContain('hep.com.cn');
    expect(analyzed.summary).not.toContain('定价');
    expect(analyzed.outline.chapters[0].chapterTitle).not.toContain('PPO');
  });

  it('复现并修复 IMG_1523：5 份多页课件合集（共 125 页）全量连续编页、零覆盖丢失、不重复章标题作节标题', () => {
    expect(extractFileOrderKey('地下水水文学.04.补径排-1.补给.pdf').order).toBeLessThan(
      extractFileOrderKey('地下水水文学.04.补径排-2.径流.pdf').order
    );

    const subTopics = [
      { suffix: '04.补径排-1.补给', kw: '大气降水入渗补给' },
      { suffix: '04.补径排-2.地表水补给', kw: '河渠渗漏补给地下水' },
      { suffix: '04.补径排-3.径流', kw: '达西渗流与等水位线' },
      { suffix: '04.补径排-4.排泄', kw: '泉水出露与潜水蒸发' },
      { suffix: '04.补径排-5.排泄径流均衡', kw: '地下水均衡方程' }
    ];

    const parsedDocs = subTopics.map((item) => {
      const pages = [];
      for (let p = 1; p <= 25; p++) {
        const slideTopic = `${item.kw}专题${Math.ceil(p / 5)}`;
        pages.push(
          [
            `--- 第 ${p} 页 ---`,
            `## ${slideTopic}`,
            `第${p}页核心结论：${item.kw}受包气带岩性、地下水位埋深与水力梯度 J 共同控制，渗流速度满足 v = K J。`,
            `式中：K为渗透系数（m/d）；J为水力坡度（无量纲）；I为潜水补给收入项（mm）。`
          ].join('\n')
        );
      }
      return {
        fileName: `地下水水文学.${item.suffix}.pdf`,
        pageCount: 25,
        text: pages.join('\n\n')
      };
    });

    const merged = mergeParsedDocuments(parsedDocs);
    expect(merged.commonCoursePrefix).toBe('地下水水文学');
    expect(merged.totalPages).toBe(125);

    const result = analyzeDocumentLocally({
      rawText: merged.mergedText,
      fileName: parsedDocs.map((d) => d.fileName).join(' + '),
      customTitle: merged.commonCoursePrefix,
      sourcePageCount: merged.totalPages
    });

    // 125 页必须 100% 独立保留并全部覆盖（绝不因每份 PDF 都从第 1 页起算而缩水成 25 页！）
    expect(result.coverageReport.substantivePages).toBe(125);
    expect(result.coverageReport.coveredPages).toBe(125);
    expect(result.outline.chapters.length).toBe(5);

    const allNodes = result.outline.chapters.flatMap((c) => c.nodes);
    expect(allNodes.length).toBeGreaterThanOrEqual(10);
    for (const ch of result.outline.chapters) {
      for (const n of ch.nodes) {
        expect(n.title).not.toMatch(/模块\d+[：:]/);
      }
    }
  });

  it('PPTX 全量提取：支持无占位符自由标题框、p:sp 属性、SmartArt 流程图文字与纯图片页 OCR 队列收集', async () => {
    const slide1Xml = `<?xml version="1.0" encoding="UTF-8"?>
      <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">
        <p:cSld><p:spTree>
          <p:sp useBgFill="1">
            <p:spPr><a:xfrm><a:off x="500000" y="300000"/></a:xfrm></p:spPr>
            <p:txBody><a:p><a:r><a:rPr sz="2800"/><a:t>地下水补给来源分类</a:t></a:r></a:p></p:txBody>
          </p:sp>
          <mc:AlternateContent>
            <mc:Choice Requires="v"><p:sp><p:spPr><a:xfrm><a:off x="500000" y="1500000"/></a:xfrm></p:spPr><p:txBody><a:p><a:r><a:t>大气降水入渗是浅层潜水最主要的补给来源</a:t></a:r></a:p></p:txBody></p:sp></mc:Choice>
            <mc:Fallback><p:sp><p:txBody><a:p><a:r><a:t>大气降水入渗是浅层潜水最主要的补给来源</a:t></a:r></a:p></p:txBody></p:sp></mc:Fallback>
          </mc:AlternateContent>
        </p:spTree></p:cSld>
      </p:sld>`;

    const slide1Rels = `<?xml version="1.0" encoding="UTF-8"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="diagramData" Target="../diagrams/data1.xml"/>
      </Relationships>`;

    const diagram1Xml = `<dgm:dataModel><dgm:ptList>
      <dgm:pt><dgm:t><a:p><a:r><a:t>凝结水补给与人工回灌补给</a:t></a:r></a:p></dgm:t></dgm:pt>
    </dgm:ptList></dgm:dataModel>`;

    const slide2Xml = `<p:sld><p:cSld><p:spTree></p:spTree></p:cSld></p:sld>`;
    const slide2Rels = `<Relationships><Relationship Id="rId2" Type="image" Target="../media/image1.png"/></Relationships>`;
    const fakeBigPng = new Uint8Array(6000).fill(120);

    const zipBuf = buildStoredZip({
      'ppt/slides/slide1.xml': slide1Xml,
      'ppt/slides/_rels/slide1.xml.rels': slide1Rels,
      'ppt/diagrams/data1.xml': diagram1Xml,
      'ppt/slides/slide2.xml': slide2Xml,
      'ppt/slides/_rels/slide2.xml.rels': slide2Rels,
      'ppt/media/image1.png': fakeBigPng
    });

    const parsed = await extractPptxText(zipBuf);
    expect(parsed.slideCount).toBe(2);
    expect(parsed.text).toContain('## 地下水补给来源分类');
    expect(parsed.text).toContain('凝结水补给与人工回灌补给');
    // mc:Fallback 副本不会导致同一句重复出现两次
    expect(parsed.text.split('大气降水入渗是浅层潜水最主要的补给来源').length - 1).toBe(1);
    // 第 2 页纯图片幻灯片被精确收集进待 OCR 队列
    expect(parsed.slideImagesToOcr.length).toBe(1);
    expect(parsed.slideImagesToOcr[0].slideNo).toBe(2);
  });

  it('DOCX 全量提取：保留 Word Heading 1/2 自动编号层级样式与分页符', async () => {
    const docXml = `<w:document><w:body>
      <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>地下水的赋存</w:t></w:r></w:p>
      <w:p><w:pPr><w:outlineLvl w:val="1"/></w:pPr><w:r><w:t>包气带与饱水带</w:t></w:r></w:p>
      <w:p><w:r><w:t>包气带岩石空隙中同时存在气体与液态水，饱水带空隙全部被重力水充满。</w:t></w:r></w:p>
      <w:p><w:r><w:lastRenderedPageBreak/><w:t>给水度μ表征饱水岩层在重力作用下释出水的体积比。</w:t></w:r></w:p>
    </w:body></w:document>`;

    const zipBuf = buildStoredZip({ 'word/document.xml': docXml });
    const txt = await extractDocxText(zipBuf);
    expect(txt).toContain('# 地下水的赋存');
    expect(txt).toContain('## 包气带与饱水带');
    expect(txt).toContain('--- 第 2 页 ---');
  });

  it('横版课件 PDF 标题提升与离线缺页诚实覆盖率报告', () => {
    const slidePages = Array.from({ length: 6 }, (_, i) => ({
      landscape: true,
      text: `河海大学水文学课件\n地下水排泄机制${i + 1}\n泉水流量随含水层水头线性衰减`
    }));
    expect(detectSlideDeckPdf(slidePages)).toBe(true);
    const repeated = collectRepeatedSlideLines(slidePages.map((p) => p.text));
    expect(repeated.has('河海大学水文学课件')).toBe(true);
    const promoted = promoteSlideTitle(slidePages[0].text, repeated);
    expect(promoted).toContain('## 地下水排泄机制1');

    // 当原书 300 页但离线未识图仅提取 2 页时，覆盖率报告必须如实记录未识别页数而非伪造全书读完
    const partial = analyzeDocumentLocally({
      rawText:
        '--- 第 1 页 ---\n第一章 绪论\n第一节 基本概念\n水文学研究地球水圈循环规律。\n--- 第 2 页 ---\n第二节 水量平衡\n通用水量平衡方程满足质量守恒 P - R - E = ΔS。',
      fileName: '水文学原理.pdf',
      sourcePageCount: 300,
      unreadablePages: Array.from({ length: 298 }, (_, i) => i + 3)
    });
    expect(partial.coverageReport.sourcePageCount).toBe(300);
    expect(partial.coverageReport.substantivePages).toBe(2);
    expect(partial.coverageReport.unreadablePageCount).toBe(298);
    expect(partial.summary).toContain('原文档共 300 页');
    expect(partial.summary).toContain('298 页纯图片页待联网 OCR 识图');
  });
});
