import { describe, it, expect } from 'vitest';
import { parseRobustJSON } from '../jsonRepair';
import {
  purifyToStandardChinese,
  sanitizeWorkbenchPayload
} from '../hydroGlossary';
import {
  AI_PROVIDER_PRESETS,
  createDefaultMultiProviderConfig,
  resolveActiveConnection
} from '../../data/aiProviders';
import {
  chunkDocument,
  retrieveRelevantChunks,
  splitForMacroOutline,
  highlightSourceHtml
} from '../chunker';
import { buildExamBlueprint } from '../examWeighting';
import { studyDB } from '../../store/db';
import {
  DEMO_RAW_TEXT,
  DEMO_OUTLINE,
  DEMO_DETAILS,
  DEMO_KEYNOTES,
  DEMO_PRACTICE_QUESTIONS
} from '../../data/demoData';
import {
  mockGradeShortAnswer,
  mockStreamTutorReply,
  mockGenerateExam
} from '../../services/mockAi';

describe('hydroGlossary.js — 水文行业专业英语精准汉化与零中英混杂净化', () => {
  it('能清除中英夹杂括号并将英文水文专业术语精准译为《水文学原理》标准中文', () => {
    const mixed =
      '超渗产流（infiltration-excess runoff）与扩散波（Diffusive Wave）及瞬时单位线（IUH）是水文核心概念。';
    const purified = purifyToStandardChinese(mixed);
    expect(purified).toContain('超渗产流');
    expect(purified).toContain('扩散波');
    expect(purified).toContain('瞬时单位线');
    expect(purified).not.toMatch(/infiltration|Diffusive|Wave|IUH/i);
  });

  it('能将英文水文核心概念翻译为专业中文，同时完整保护 LaTeX 公式与法定物理单位', () => {
    const raw =
      '在 vadose zone 中当 rainfall intensity 超过 infiltration capacity 25 mm/h 时，按 $Q_2 = C_0 I_2 + C_1 I_1 + C_2 Q_1$ 演算出峰流量 600 m³/s（流域面积 120 km²）。';
    const purified = purifyToStandardChinese(raw);
    expect(purified).toContain('包气带');
    expect(purified).toContain('降雨强度');
    expect(purified).toContain('下渗能力');
    expect(purified).toContain('$Q_2 = C_0 I_2 + C_1 I_1 + C_2 Q_1$');
    expect(purified).toContain('25 mm/h');
    expect(purified).toContain('600 m³/s');
    expect(purified).toContain('120 km²');
    expect(purified).not.toMatch(/vadose|rainfall|infiltration|capacity/i);
  });

  it('内置《水文学原理（第2版）》20 节讲义、6 组对比表与 55 道五题型真题实现零英文散文混杂', () => {
    expect(DEMO_OUTLINE.chapters.length).toBe(5);
    expect(Object.keys(DEMO_DETAILS).length).toBe(20);
    expect(DEMO_KEYNOTES.length).toBe(6);
    expect(DEMO_PRACTICE_QUESTIONS.length).toBe(55);

    // 验证涵盖全部五大题型
    const types = new Set(DEMO_PRACTICE_QUESTIONS.map((q) => q.type));
    expect(types.has('term')).toBe(true);
    expect(types.has('blank')).toBe(true);
    expect(types.has('choice')).toBe(true);
    expect(types.has('short')).toBe(true);
    expect(types.has('calc')).toBe(true);

    // 抽检题干剥离公式后不含 4 字母以上普通英文散文词
    for (const q of DEMO_PRACTICE_QUESTIONS) {
      const strippedMath = String(q.q).replace(/\$[^$]+\$/g, '');
      expect(strippedMath).not.toMatch(/\b[A-Za-z]{4,}\b/);
    }

    const samplePayload = sanitizeWorkbenchPayload({
      id: 'keep_raw_id',
      title: '马斯京根法（Muskingum routing）与 prism storage',
      opts: ['A. 柱蓄（Prism storage）', 'B. 楔蓄（Wedge storage）']
    });
    expect(samplePayload.id).toBe('keep_raw_id');
    expect(samplePayload.title).not.toMatch(/Muskingum|prism/i);
    expect(samplePayload.opts[0]).toBe('A. 柱蓄');
  });
});

describe('aiProviders.js & jsonRepair.js — 多厂商 AI 连接配置与推理模型容错', () => {
  it('覆盖 12 类主流 AI 产品预设并支持旧版配置无缝升级', () => {
    expect(AI_PROVIDER_PRESETS.length).toBeGreaterThanOrEqual(12);
    const cfg = createDefaultMultiProviderConfig();
    cfg.activeProvider = 'qwen';
    cfg.profiles.qwen.apiKey = 'sk-test-qwen';
    const conn = resolveActiveConnection(cfg);
    expect(conn.providerId).toBe('qwen');
    expect(conn.protocol).toBe('openai');
    expect(conn.apiKey).toBe('sk-test-qwen');

    // 旧版 v2 配置自动迁移
    const legacy = resolveActiveConnection({
      provider: 'gemini',
      geminiApiKey: 'AIza-legacy',
      geminiModel: 'gemini-2.5-pro'
    });
    expect(legacy.providerId).toBe('gemini');
    expect(legacy.protocol).toBe('gemini');
    expect(legacy.apiKey).toBe('AIza-legacy');
  });

  it('能剥离 DeepSeek-R1 / QwQ 的 <think> 思考块并保护未双写 LaTeX 反斜杠', () => {
    const messy = `<think>先推导一下马斯京根公式...</think>
\`\`\`json
{
  "formula": "$C_0 = \\frac{0.5\\Delta t - Kx}{K - Kx + 0.5\\Delta t}$,",
  "note": "满足 \\text{水量平衡}",
}
\`\`\``;
    const parsed = parseRobustJSON(messy);
    expect(parsed.formula).toContain('\\frac{0.5\\Delta t - Kx}');
    expect(parsed.note).toContain('\\text{水量平衡}');
  });
});

describe('chunker.js & examWeighting.js & db.js — 切片检索、加权组卷与数据库', () => {
  it('BM25 检索能精准命中《水文学原理》对应小节原文片段', () => {
    const chunks = chunkDocument(DEMO_RAW_TEXT, { chunkSize: 500, overlap: 80 });
    expect(chunks.some((c) => c.pageHint === '第 1 页')).toBe(true);

    const targetNode = {
      ...DEMO_OUTLINE.chapters[3].nodes[1], // m4_2 马斯京根法
      chapterTitle: DEMO_OUTLINE.chapters[3].chapterTitle
    };
    const res = retrieveRelevantChunks(chunks, targetNode, { topK: 2 });
    const combined = res.chunks.map((c) => c.text).join('\n');
    expect(combined).toContain('马斯京根');
  });

  it('超长文本分段与 XSS 安全高亮正常工作', () => {
    const longText = Array.from({ length: 30 }, (_, i) => `第${i + 1}章 标题\n${'水文产汇流推导段落。'.repeat(100)}`).join('\n\n');
    const segs = splitForMacroOutline(longText, 8000);
    expect(segs[segs.length - 1]).toContain('第30章');

    const html = highlightSourceHtml('<script>alert(1)</script> 蓄满产流变源面积', ['蓄满产流']);
    expect(html).not.toContain('<script>');
    expect(html).toContain('<mark class="source-hl">蓄满产流</mark>');
  });

  it('加权组卷优先提高错题节点权重且总分严格配平 100 分', () => {
    const progressMap = { m1_1: { mastered: true }, m4_2: { mastered: false } };
    const wrongItems = [
      { id: 'w1', nodeId: 'm4_2', status: 'unresolved' },
      { id: 'w2', nodeId: 'm4_2', status: 'unresolved' }
    ];
    const bp = buildExamBlueprint(DEMO_OUTLINE, progressMap, wrongItems, {
      mode: 'weakness',
      mcqCount: 4,
      calcCount: 2,
      shortCount: 2
    });
    expect(bp.rankedNodes[0].nodeId).toBe('m4_2');
    const sumPoints =
      bp.mcqCount * bp.scoring.perMcq +
      bp.scoring.calcPoints.reduce((a, b) => a + b, 0) +
      bp.scoring.shortPoints.reduce((a, b) => a + b, 0);
    expect(sumPoints).toBe(100);
  });

  it('studyDB 能持久化工作台重难点表、专项题与节点详情并支持级联删除', async () => {
    const docId = 'test_hydro_wb_1';
    await studyDB.saveDocument({
      id: docId,
      title: '测试水文工作台',
      outline: DEMO_OUTLINE,
      keynotes: DEMO_KEYNOTES,
      practiceQuestions: DEMO_PRACTICE_QUESTIONS,
      chunks: []
    });
    await studyDB.saveNodeDetail(docId, 'm1_1', DEMO_DETAILS.m1_1, ['chk_0'], ['包气带']);

    const stats = await studyDB.getAllDocumentStats();
    const found = stats.find((s) => s.id === docId);
    expect(found.practiceCount).toBe(55);
    expect(found.keynotesCount).toBe(6);

    await studyDB.deleteDocument(docId);
    const after = await studyDB.getDocumentBundle(docId);
    expect(after.doc).toBeNull();
  });
});

describe('mockAi.js — 踩分点批改、流式导师答疑与模拟组卷', () => {
  it('启发式踩分点批改能准确区分完整水文回答与简略回答', async () => {
    const sa = DEMO_DETAILS.m3_4.quiz.shortAnswer;
    const low = await mockGradeShortAnswer({ ...sa, userAnswer: '不知道' });
    const high = await mockGradeShortAnswer({
      ...sa,
      userAnswer:
        '非恒定流水面比降包含附加水面比降项，涨水期附加比降为正、同水位下涨水流量大于落水流量，因此在纵轴水位横轴流量图上形成逆时针闭合绳套曲线；固定断面依次出现最大流速、最大流量、最高水位。'
    });
    expect(high.score).toBeGreaterThan(low.score);
    expect(high.score).toBeGreaterThanOrEqual(80);
  });

  it('流式追问与模拟组卷均返回纯中文专业内容', async () => {
    const pieces = [];
    const reply = await mockStreamTutorReply({
      userMessage: '这个公式的适用边界条件与高频陷阱是什么？',
      nodeMeta: DEMO_OUTLINE.chapters[3].nodes[1],
      detail: DEMO_DETAILS.m4_2,
      wrongContext: [],
      onChunk: (p) => pieces.push(p)
    });
    expect(pieces.length).toBeGreaterThan(5);
    expect(reply.length).toBeGreaterThan(40);

    const bp = buildExamBlueprint(DEMO_OUTLINE, {}, [], {
      mode: 'standard',
      mcqCount: 6,
      calcCount: 2,
      shortCount: 2
    });
    const exam = await mockGenerateExam({
      docTitle: '《水文学原理》',
      blueprint: bp,
      modeLabel: '标准全真模拟',
      isDemoDoc: true
    });
    expect(exam.questions.mcq.length).toBe(6);
    expect(exam.questions.calculation.length).toBe(2);
    expect(exam.questions.shortAnswer.length).toBe(2);
  });
});
