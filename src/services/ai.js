/**
 * 多厂商在线 AI 连接网关与多工科学科自适应期末复习工作台优化引擎
 * - 原生支持 12 类市面主流 AI 产品（DeepSeek / 通义千问 / 豆包 / 智谱 GLM / Kimi / 硅基流动 / 混元 / 千帆 / OpenAI / Gemini / Claude / 本地 Ollama）
 * - 自动识别文档所属工科领域（水利、土木力学、机械、电气控制、计算机/AI、热工能动、化工材料等），动态加载对应学科教授 Prompt 与隔离术语库，严禁跨专业词汇串台
 */

import { parseRobustJSON } from '../utils/jsonRepair';
import {
  deduplicateAdjacentChunks,
  retrieveRelevantChunks
} from '../utils/chunker';
import {
  createDefaultMultiProviderConfig,
  resolveActiveConnection
} from '../data/aiProviders';
import {
  ENGINEERING_DISCIPLINES,
  detectEngineeringDiscipline,
  getDisciplineMeta,
  purifyEngineeringChinese,
  sanitizeEngineeringPayload
} from '../utils/engineeringGlossary';
import {
  buildOutlinePrompt,
  buildDetailPrompt,
  buildGradingPrompt,
  buildTutorSystemPrompt,
  buildVariantPrompt,
  buildExamPrompt,
  buildSectionPolishPrompt,
  buildSectionBatchPolishPrompt,
  buildKeynotesPrompt,
  buildPracticePrompt
} from '../prompts';
import {
  compactContextForLLM,
  buildOutlineDigestForLLM,
  packSectionBatches,
  getTokenBudgets,
  normalizeAiSectionDetail,
  estimateTokens
} from '../utils/aiTokenOptimizer';
import {
  mockGradeShortAnswer,
  mockStreamTutorReply,
  mockGenerateVariant,
  mockGenerateExam
} from './mockAi';

export const DEFAULT_API_CONFIG = createDefaultMultiProviderConfig();

// ============================================================================
// Token 消耗实时监控与会话级响应缓存（LRU 48 条，避免重复请求重复付费）
// ============================================================================
const AI_RESPONSE_CACHE = new Map();
const MAX_AI_CACHE_SIZE = 48;
const aiTokenStats = {
  calls: 0,
  cacheHits: 0,
  promptTokens: 0,
  completionTokens: 0,
  cachedTokens: 0,
  savedTokensEstimate: 0
};

export function getAiTokenStats() {
  return { ...aiTokenStats };
}

export function resetAiTokenStats() {
  aiTokenStats.calls = 0;
  aiTokenStats.cacheHits = 0;
  aiTokenStats.promptTokens = 0;
  aiTokenStats.completionTokens = 0;
  aiTokenStats.cachedTokens = 0;
  aiTokenStats.savedTokensEstimate = 0;
  AI_RESPONSE_CACHE.clear();
}

function quickHashKey(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function recordUsageFromPayload(protocol, data, sysPrompt, userPrompt, rawOut) {
  aiTokenStats.calls += 1;
  if (protocol === 'gemini' && data?.usageMetadata) {
    aiTokenStats.promptTokens += data.usageMetadata.promptTokenCount || 0;
    aiTokenStats.completionTokens += data.usageMetadata.candidatesTokenCount || 0;
    aiTokenStats.cachedTokens += data.usageMetadata.cachedContentTokenCount || 0;
    return;
  }
  if (protocol === 'anthropic' && data?.usage) {
    aiTokenStats.promptTokens += data.usage.input_tokens || 0;
    aiTokenStats.completionTokens += data.usage.output_tokens || 0;
    aiTokenStats.cachedTokens += data.usage.cache_read_input_tokens || 0;
    return;
  }
  if (data?.usage) {
    aiTokenStats.promptTokens += data.usage.prompt_tokens || 0;
    aiTokenStats.completionTokens += data.usage.completion_tokens || 0;
    aiTokenStats.cachedTokens +=
      data.usage.prompt_tokens_details?.cached_tokens ||
      data.usage.prompt_cache_hit_tokens ||
      0;
    return;
  }
  aiTokenStats.promptTokens += estimateTokens(sysPrompt) + estimateTokens(userPrompt);
  aiTokenStats.completionTokens += estimateTokens(rawOut);
}

export function hasConfiguredApiKey(apiConfig) {
  const conn = resolveActiveConnection(apiConfig);
  if (conn.providerId === 'custom' && /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(conn.baseUrl)) {
    return Boolean(conn.apiKey || conn.model);
  }
  return Boolean(conn.apiKey);
}

/**
 * 解析当前请求应使用的具体工科学科（优先尊重用户手动指定的非 auto 学科，否则使用文档自动识别学科）
 */
export function resolveEffectiveDiscipline(apiConfig, docDiscipline = '', contextSample = '') {
  const conn = resolveActiveConnection(apiConfig);
  if (conn.domainStyle && conn.domainStyle !== 'auto') {
    // 兼容旧存储枚举值
    if (conn.domainStyle === 'hydraulics') return 'mechanics_civil';
    if (conn.domainStyle === 'general_stem') return 'general_engineering';
    return conn.domainStyle;
  }
  if (docDiscipline && docDiscipline !== 'auto') {
    return docDiscipline;
  }
  return detectEngineeringDiscipline(contextSample);
}

function appendUserInstruction(systemPrompt, conn, discipline) {
  // 若 systemPrompt 已含紧凑版【学科与准确性硬约束】，不再重复拼接整段学科规范，既省 Token 又利于前缀缓存命中！
  const hasSpec = String(systemPrompt || '').includes('【学科与准确性硬约束】');
  const parts = [systemPrompt];
  if (!hasSpec) {
    const meta = getDisciplineMeta(discipline);
    parts.push(`【学科锁定】${meta.name}（${meta.textbookRef}），严禁跨科串词与中英混杂。`);
  }
  if (conn.customInstruction) {
    parts.push(`【用户附加要求】${conn.customInstruction}`);
  }
  return parts.join('\n');
}

async function fetchWithBackoff(url, options, maxRetries = 2, timeoutMs = 90000) {
  let delay = 1000;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let res;
    try {
      res = await fetch(url, { ...options, signal: options.signal || controller.signal });
    } catch (netErr) {
      clearTimeout(timer);
      if (netErr?.name === 'AbortError') {
        if (attempt === maxRetries) {
          throw new Error('AI 接口响应超时（已超过 90 秒），建议切换更快的模型或开启「省流模式」');
        }
        await new Promise((r) => setTimeout(r, delay));
        delay *= 2;
        continue;
      }
      throw netErr;
    }
    clearTimeout(timer);
    if (res.ok) return res;

    if (res.status === 429 || res.status >= 500) {
      if (attempt === maxRetries) {
        const errText = await res.text().catch(() => '');
        throw new Error(`AI 接口服务繁忙 (${res.status}): ${errText.slice(0, 200)}`);
      }
      const retryAfter = Number(res.headers?.get?.('retry-after'));
      const waitMs =
        Number.isFinite(retryAfter) && retryAfter > 0 && retryAfter <= 15
          ? retryAfter * 1000
          : delay;
      await new Promise((r) => setTimeout(r, waitMs));
      delay *= 2;
      continue;
    }

    const errText = await res.text().catch(() => '');
    const err = new Error(`AI 接口请求错误 (${res.status}): ${errText.slice(0, 240)}`);
    err.status = res.status;
    throw err;
  }
}

/**
 * 底层多协议 JSON 请求（带前缀缓存、LRU 响应复用、maxTokens 控制与学科隔离术语净化）
 */
export async function callLLMJson({
  systemPrompt,
  userPrompt,
  temperature = 0.25,
  maxTokens = 3600,
  apiConfig,
  discipline = 'general_engineering',
  validator,
  maxFormatRetries = 1,
  useCache = true
}) {
  if (!hasConfiguredApiKey(apiConfig)) {
    throw new Error(
      '尚未配置在线 AI 密钥：请点击顶部导航栏「连接 AI」选择您常用的 AI 产品并填入 API Key。'
    );
  }

  const conn = resolveActiveConnection(apiConfig);
  const effectiveDiscipline = resolveEffectiveDiscipline(apiConfig, discipline, userPrompt);
  const finalSystemPrompt = appendUserInstruction(systemPrompt, conn, effectiveDiscipline);

  const cacheKey = useCache
    ? `${conn.providerId}:${conn.model}:${effectiveDiscipline}:${quickHashKey(
        `${finalSystemPrompt}\n---\n${userPrompt}`
      )}`
    : '';
  if (useCache && AI_RESPONSE_CACHE.has(cacheKey)) {
    aiTokenStats.cacheHits += 1;
    aiTokenStats.savedTokensEstimate +=
      estimateTokens(finalSystemPrompt) + estimateTokens(userPrompt) + 600;
    return JSON.parse(JSON.stringify(AI_RESPONSE_CACHE.get(cacheKey)));
  }

  let currentUserPrompt = userPrompt;
  let lastError = null;

  for (let attempt = 0; attempt <= maxFormatRetries; attempt++) {
    try {
      let rawText = '';
      let data = null;

      if (conn.protocol === 'gemini') {
        const url = `${conn.baseUrl}/models/${conn.model}:generateContent?key=${encodeURIComponent(
          conn.apiKey
        )}`;
        const res = await fetchWithBackoff(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: currentUserPrompt }] }],
            systemInstruction: { parts: [{ text: finalSystemPrompt }] },
            generationConfig: {
              temperature,
              maxOutputTokens: maxTokens,
              responseMimeType: 'application/json'
            }
          })
        });
        data = await res.json();
        rawText =
          data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      } else if (conn.protocol === 'anthropic') {
        const res = await fetchWithBackoff(`${conn.baseUrl}/messages`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': conn.apiKey,
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true'
          },
          body: JSON.stringify({
            model: conn.model,
            max_tokens: maxTokens,
            temperature,
            // 开启 Anthropic Prompt Caching，批量调用时重复系统提示词享 ~90% Token 折扣
            system: [
              {
                type: 'text',
                text: finalSystemPrompt,
                cache_control: { type: 'ephemeral' }
              }
            ],
            messages: [{ role: 'user', content: currentUserPrompt }]
          })
        });
        data = await res.json();
        rawText =
          (data?.content || [])
            .filter((c) => c.type === 'text')
            .map((c) => c.text)
            .join('') || '';
      } else {
        const isReasoningModel = /reasoner|r1|qwq|o1|o3/i.test(conn.model);
        const headers = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${conn.apiKey || 'ollama'}`
        };

        const makeBody = (useJsonFormat) => {
          const payload = {
            model: conn.model,
            messages: [
              { role: 'system', content: finalSystemPrompt },
              { role: 'user', content: currentUserPrompt }
            ]
          };
          if (!isReasoningModel) {
            payload.temperature = temperature;
            payload.max_tokens = maxTokens;
          }
          if (useJsonFormat && !isReasoningModel) {
            payload.response_format = { type: 'json_object' };
          }
          return JSON.stringify(payload);
        };

        let res;
        try {
          res = await fetchWithBackoff(`${conn.baseUrl}/chat/completions`, {
            method: 'POST',
            headers,
            body: makeBody(true)
          });
        } catch (err) {
          if (err.status === 400 && !isReasoningModel) {
            res = await fetchWithBackoff(`${conn.baseUrl}/chat/completions`, {
              method: 'POST',
              headers,
              body: makeBody(false)
            });
          } else {
            throw err;
          }
        }

        data = await res.json();
        rawText = data?.choices?.[0]?.message?.content || '';
      }

      recordUsageFromPayload(conn.protocol, data, finalSystemPrompt, currentUserPrompt, rawText);

      if (!rawText) {
        throw new Error('模型未返回有效文本内容');
      }

      const parsed = parseRobustJSON(rawText, validator);
      const sanitized = sanitizeEngineeringPayload(parsed, { discipline: effectiveDiscipline });
      if (useCache && cacheKey) {
        if (AI_RESPONSE_CACHE.size >= MAX_AI_CACHE_SIZE) {
          const firstKey = AI_RESPONSE_CACHE.keys().next().value;
          AI_RESPONSE_CACHE.delete(firstKey);
        }
        AI_RESPONSE_CACHE.set(cacheKey, sanitized);
      }
      return sanitized;
    } catch (err) {
      lastError = err;
      const isFormatErr = String(err.message || '').includes('JSON');
      if (isFormatErr && attempt < maxFormatRetries) {
        currentUserPrompt = `${userPrompt}\n\n【格式纠错】上次返回 JSON 无效（${err.message}）。请只输出单个合法 JSON 对象，LaTeX 反斜杠双写（如 \\\\frac），勿带 Markdown 围栏。`;
        continue;
      }
      throw err;
    }
  }

  throw lastError || new Error('在线 AI 请求失败');
}

/**
 * 底层多协议 SSE 流式聊天接口
 */
export async function callLLMStream({
  systemPrompt,
  messages,
  temperature = 0.5,
  apiConfig,
  discipline = 'general_engineering',
  onChunk,
  signal
}) {
  if (!hasConfiguredApiKey(apiConfig)) {
    throw new Error('尚未配置在线 AI API Key');
  }

  const conn = resolveActiveConnection(apiConfig);
  const effectiveDiscipline = resolveEffectiveDiscipline(apiConfig, discipline);
  const finalSystemPrompt = appendUserInstruction(systemPrompt, conn, effectiveDiscipline);
  let accumulated = '';

  if (conn.protocol === 'gemini') {
    const url = `${conn.baseUrl}/models/${conn.model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(
      conn.apiKey
    )}`;
    const contents = messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    }));

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: finalSystemPrompt }] },
        contents,
        generationConfig: { temperature }
      })
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini 流式请求失败 (${res.status}): ${errText.slice(0, 200)}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(jsonStr);
          const text = parsed?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || '')
            .join('');
          if (text) {
            accumulated += text;
            onChunk?.(text, accumulated);
          }
        } catch {
          // ignore partial frame
        }
      }
    }
    return purifyEngineeringChinese(accumulated, { discipline: effectiveDiscipline });
  }

  if (conn.protocol === 'anthropic') {
    const res = await fetch(`${conn.baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': conn.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      signal,
      body: JSON.stringify({
        model: conn.model,
        max_tokens: 4096,
        temperature,
        stream: true,
        system: finalSystemPrompt,
        messages: messages.map((m) => ({ role: m.role, content: m.content }))
      })
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Claude 流式请求失败 (${res.status}): ${errText.slice(0, 200)}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload);
          const delta = parsed?.delta?.text;
          if (delta) {
            accumulated += delta;
            onChunk?.(delta, accumulated);
          }
        } catch {
          // ignore
        }
      }
    }
    return purifyEngineeringChinese(accumulated, { discipline: effectiveDiscipline });
  }

  const isReasoningModel = /reasoner|r1|qwq|o1|o3/i.test(conn.model);
  const bodyObj = {
    model: conn.model,
    stream: true,
    messages: [
      { role: 'system', content: finalSystemPrompt },
      ...messages.map((m) => ({ role: m.role, content: m.content }))
    ]
  };
  if (!isReasoningModel) bodyObj.temperature = temperature;

  const res = await fetch(`${conn.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${conn.apiKey || 'ollama'}`
    },
    signal,
    body: JSON.stringify(bodyObj)
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`流式接口请求失败 (${res.status}): ${errText.slice(0, 200)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const parsed = JSON.parse(payload);
        const delta = parsed?.choices?.[0]?.delta?.content;
        if (delta) {
          accumulated += delta;
          onChunk?.(delta, accumulated);
        }
      } catch {
        // ignore partial chunk
      }
    }
  }
  return purifyEngineeringChinese(accumulated, { discipline: effectiveDiscipline });
}

// ============================================================================
// 一、连通性测试
// ============================================================================

export async function testApiConnection(apiConfig) {
  const conn = resolveActiveConnection(apiConfig);
  const t0 = Date.now();
  const res = await callLLMJson({
    systemPrompt: '你是连通性校验助手，只能返回纯 JSON：{"ok": true, "reply": "连接成功"}',
    userPrompt: '返回连通性确认 JSON',
    temperature: 0,
    maxTokens: 120,
    apiConfig,
    discipline: 'general_engineering',
    maxFormatRetries: 0,
    useCache: false
  });
  return {
    ok: Boolean(res?.ok ?? true),
    latencyMs: Date.now() - t0,
    providerName: conn.shortName,
    model: conn.model
  };
}

// ============================================================================
// 二、多工科学科自适应工作台在线 AI 深度精修与题库扩充管线（含 Token 压缩与分批合并）
// ============================================================================

function trackContextSavings(rawText, compactedText) {
  const saved = Math.max(0, estimateTokens(rawText) - estimateTokens(compactedText));
  if (saved > 0) aiTokenStats.savedTokensEstimate += saved;
}

export async function polishSectionWithAI({
  nodeMeta,
  currentDetail,
  relevantChunks,
  discipline,
  apiConfig
}) {
  const conn = resolveActiveConnection(apiConfig);
  const budgets = getTokenBudgets(conn.tokenMode);
  const cleanChunks = deduplicateAdjacentChunks(relevantChunks || []);
  const rawContext = cleanChunks
    .map((ch, idx) => `[片段${idx + 1}${ch.pageHint ? ` ${ch.pageHint}` : ''}]\n${ch.text}`)
    .join('\n\n');
  const contextText = compactContextForLLM(rawContext, budgets.sectionContextChars);
  trackContextSavings(rawContext, contextText);

  const effDisc = resolveEffectiveDiscipline(apiConfig, discipline, contextText || nodeMeta.title);
  const keywordsStr = (nodeMeta.sourceKeywords || []).slice(0, 8).join('、');

  const userPrompt = `【所属章节】${nodeMeta.chapterTitle || ''}
【目标小节】${nodeMeta.title}
${keywordsStr ? `【核心术语】${keywordsStr}\n` : ''}【原文依据】
${contextText || nodeMeta.brief || nodeMeta.title}`;

  const polished = await callLLMJson({
    systemPrompt: buildSectionPolishPrompt(effDisc),
    userPrompt,
    temperature: 0.25,
    maxTokens: budgets.sectionMaxTokens,
    apiConfig,
    discipline: effDisc,
    validator: (obj) => {
      if (!Array.isArray(obj?.points) || obj.points.length === 0) {
        throw new Error('JSON 缺少有效的 points 数组');
      }
    }
  });

  return normalizeAiSectionDetail({
    polished,
    nodeMeta,
    currentDetail,
    contextText,
    discipline: effDisc
  });
}

/**
 * 批量合并精修相邻 2~3 个小节（复用系统提示词 + 前缀缓存，大幅降低 Token 消耗与调用次数）
 */
export async function polishSectionBatchWithAI({ items = [], discipline, apiConfig }) {
  if (!items.length) return [];
  if (items.length === 1) {
    const single = await polishSectionWithAI({
      nodeMeta: items[0].nodeMeta,
      currentDetail: items[0].currentDetail,
      relevantChunks: items[0].relevantChunks,
      discipline,
      apiConfig
    });
    return [single];
  }

  const conn = resolveActiveConnection(apiConfig);
  const budgets = getTokenBudgets(conn.tokenMode);
  const perItemBudget = Math.max(1200, Math.floor(budgets.sectionContextChars * 0.72));

  const prepared = items.map((it) => {
    const cleanChunks = deduplicateAdjacentChunks(it.relevantChunks || []);
    const rawContext =
      it.contextText ||
      cleanChunks
        .map((ch, idx) => `[片段${idx + 1}${ch.pageHint ? ` ${ch.pageHint}` : ''}]\n${ch.text}`)
        .join('\n\n');
    const compacted = compactContextForLLM(rawContext, perItemBudget);
    trackContextSavings(rawContext, compacted);
    return { ...it, compactedContext: compacted };
  });

  const combinedSample = prepared.map((p) => p.compactedContext).join('\n').slice(0, 2400);
  const effDisc = resolveEffectiveDiscipline(apiConfig, discipline, combinedSample);
  const sysPrompt = buildSectionBatchPolishPrompt(effDisc);

  // 批处理共用一次系统提示词，记录估算节省的重复系统提示词 Token
  aiTokenStats.savedTokensEstimate += estimateTokens(sysPrompt) * (prepared.length - 1);

  const chapterTitle = prepared[0]?.nodeMeta?.chapterTitle || '';
  const sectionsPayload = prepared
    .map((p, idx) => {
      const kws = (p.nodeMeta.sourceKeywords || []).slice(0, 6).join('、');
      return `### 小节 ${idx + 1}（nodeId: ${p.nodeMeta.nodeId}）
标题：${p.nodeMeta.title}
${kws ? `术语：${kws}\n` : ''}原文：
${p.compactedContext || p.nodeMeta.brief || p.nodeMeta.title}`;
    })
    .join('\n\n');

  const userPrompt = `${chapterTitle ? `【所属章节】${chapterTitle}\n` : ''}请按顺序批量精修以下 ${prepared.length} 个小节，输出 sections 数组（nodeId 必须一一对应）：

${sectionsPayload}`;

  const res = await callLLMJson({
    systemPrompt: sysPrompt,
    userPrompt,
    temperature: 0.25,
    maxTokens: budgets.batchMaxTokens,
    apiConfig,
    discipline: effDisc,
    validator: (obj) => {
      if (!Array.isArray(obj?.sections) || obj.sections.length === 0) {
        throw new Error('JSON 缺少有效的 sections 数组');
      }
    }
  });

  const byId = new Map();
  res.sections.forEach((sec, idx) => {
    const matchedId = sec?.nodeId || prepared[idx]?.nodeMeta?.nodeId;
    if (matchedId) byId.set(String(matchedId), sec);
  });

  const results = [];
  for (let i = 0; i < prepared.length; i++) {
    const it = prepared[i];
    const matched = byId.get(String(it.nodeMeta.nodeId)) || (res.sections.length === prepared.length ? res.sections[i] : null);
    if (matched && Array.isArray(matched.points) && matched.points.length > 0) {
      results.push(
        normalizeAiSectionDetail({
          polished: matched,
          nodeMeta: it.nodeMeta,
          currentDetail: it.currentDetail,
          contextText: it.compactedContext,
          discipline: effDisc
        })
      );
    } else {
      // 若批量中个别节点被漏写，自动回退单节精修确保 100% 覆盖无遗漏
      const fallback = await polishSectionWithAI({
        nodeMeta: it.nodeMeta,
        currentDetail: it.currentDetail,
        relevantChunks: it.relevantChunks,
        discipline: effDisc,
        apiConfig
      });
      results.push(fallback);
    }
  }
  return results;
}

export async function generateKeynotesWithAI({
  docTitle,
  outline,
  detailsMap,
  chunks,
  discipline,
  apiConfig
}) {
  const conn = resolveActiveConnection(apiConfig);
  const budgets = getTokenBudgets(conn.tokenMode);
  const allChapters = outline?.chapters || [];
  const rawSample = (chunks || [])
    .slice(0, 4)
    .map((c) => c.text)
    .join('\n\n')
    .slice(0, 2800);
  const effDisc = resolveEffectiveDiscipline(apiConfig, discipline, `${docTitle}\n${rawSample}`);

  // 针对多章整本专业课本，按每批最多 5 章分组提炼对比矩阵，防止单次 JSON 输出超长截断
  const batchSize = 5;
  const allKeynotes = [];

  for (let start = 0; start < Math.max(1, allChapters.length); start += batchSize) {
    const sliceChapters = allChapters.slice(start, start + batchSize);
    const chapterDigest = sliceChapters
      .map((ch, idx) => {
        const chapNum = ch.chapNum || start + idx + 1;
        const secLines = (ch.nodes || []).slice(0, 8).map((n) => {
          const det = detailsMap?.[n.nodeId];
          const firstFormula = (det?.formula || '').split('\n')[0].slice(0, 75);
          return `  - ${n.title}：${(det?.intro || n.brief || '').slice(0, 80)}${firstFormula ? `｜式：${firstFormula}` : ''}`;
        });
        return `第${chapNum}章（${ch.chapterTitle}）：\n${secLines.join('\n')}`;
      })
      .join('\n\n');

    const targetCount = Math.max(2, Math.min(6, sliceChapters.length + 1));
    const res = await callLLMJson({
      systemPrompt: buildKeynotesPrompt(effDisc),
      userPrompt: `课程《${docTitle}》：提炼 ${targetCount} 个核心重难点多维对比表（纯 JSON，严禁跨科混词与乱码）：\n\n${chapterDigest}`,
      temperature: 0.25,
      maxTokens: budgets.keynotesMaxTokens,
      apiConfig,
      discipline: effDisc,
      validator: (obj) => {
        if (!Array.isArray(obj?.keynotes) || obj.keynotes.length === 0) {
          throw new Error('JSON 缺少有效的 keynotes 数组');
        }
      }
    });

    res.keynotes.forEach((kn, idx) => {
      const seqNum = allKeynotes.length + 1;
      const fallbackChap = sliceChapters[idx % Math.max(1, sliceChapters.length)]?.chapNum || start + 1;
      allKeynotes.push({
        id: `ai_kn_${Date.now()}_${seqNum}`,
        chapIndex: Number(kn.chapIndex) || fallbackChap,
        badge: kn.badge || `第 ${kn.chapIndex || fallbackChap} 章 · 重难点 ${seqNum}`,
        title: kn.title || `核心重难点对比专题 ${seqNum}`,
        summary: kn.summary || '',
        compare: Array.isArray(kn.compare) ? kn.compare : []
      });
    });
  }

  return sanitizeEngineeringPayload(allKeynotes, { discipline: effDisc });
}

export async function generateModulePracticeWithAI({
  chapter,
  chapNum,
  detailsMap,
  chunks,
  discipline,
  apiConfig
}) {
  const conn = resolveActiveConnection(apiConfig);
  const budgets = getTokenBudgets(conn.tokenMode);
  const nodes = chapter?.nodes || [];
  const rawSectionNotes = nodes
    .map((n) => {
      const det = detailsMap?.[n.nodeId];
      const f = (det?.formula || '').split('\n').slice(0, 2).join('；');
      return `【${n.title}】导学：${(det?.intro || n.brief || '').slice(0, 90)}；要点：${(det?.points || []).slice(0, 3).join('；').slice(0, 200)}${f ? `；公式：${f}` : ''}${det?.trap ? `；易错：${det.trap.slice(0, 80)}` : ''}`;
    })
    .join('\n');

  const retrieval = nodes[0]
    ? retrieveRelevantChunks(
        chunks || [],
        { ...nodes[0], chapterTitle: chapter.chapterTitle },
        { topK: 4, maxChars: budgets.practiceContextChars + 800 }
      )
    : { chunks: (chunks || []).slice(0, 3) };
  const rawSourceSnippet = retrieval.chunks.map((c) => c.text).join('\n\n');
  const sourceSnippet = compactContextForLLM(rawSourceSnippet, budgets.practiceContextChars);
  const sectionNotes = compactContextForLLM(rawSectionNotes, 2200);
  trackContextSavings(`${rawSectionNotes}\n${rawSourceSnippet}`, `${sectionNotes}\n${sourceSnippet}`);

  const effDisc = resolveEffectiveDiscipline(apiConfig, discipline, `${chapter.chapterTitle}\n${sourceSnippet}`);

  const res = await callLLMJson({
    systemPrompt: buildPracticePrompt(effDisc),
    userPrompt: `模块 ${chapNum}「${chapter.chapterTitle}」：命制覆盖五大题型（名词/填空/单选/简答/计算）的期末专项练习题（纯 JSON）：

【模块精讲摘要】
${sectionNotes}

【原文参考】
${sourceSnippet}`,
    temperature: 0.35,
    maxTokens: budgets.practiceMaxTokens,
    apiConfig,
    discipline: effDisc,
    validator: (obj) => {
      if (!Array.isArray(obj?.questions) || obj.questions.length === 0) {
        throw new Error('JSON 缺少有效的 questions 数组');
      }
    }
  });

  const prefixByType = { term: 'T', blank: 'B', choice: 'C', short: 'S', calc: 'K' };
  const seqCounters = { term: 1, blank: 1, choice: 1, short: 1, calc: 1 };

  return sanitizeEngineeringPayload(
    res.questions.map((q, idx) => {
      const qType = ['term', 'blank', 'choice', 'short', 'calc'].includes(q.type) ? q.type : 'short';
      const seq = seqCounters[qType]++;
      const matchedNode =
        nodes.find((n) => q.tag && n.title.includes(q.tag)) || nodes[idx % Math.max(1, nodes.length)];

      return {
        id: `${prefixByType[qType]}${chapNum}-AI${seq}`,
        chap: chapNum,
        nodeId: matchedNode?.nodeId || `m${chapNum}_1`,
        type: qType,
        tag: q.tag || matchedNode?.title?.slice(0, 14) || `模块 ${chapNum}`,
        q: q.q || q.question || '',
        ans:
          qType === 'choice'
            ? Number(q.ans ?? q.correctIndex ?? 0)
            : String(q.ans ?? q.referenceAnswer ?? ''),
        opts: qType === 'choice' ? q.opts || q.options || [] : undefined,
        accept:
          qType === 'blank'
            ? Array.isArray(q.accept) && q.accept.length
              ? q.accept
              : [String(q.ans || '').trim()]
            : undefined,
        exp: q.exp || q.explanation || '',
        points: Array.isArray(q.points) ? q.points : undefined,
        aiGenerated: true
      };
    }),
    { discipline: effDisc }
  );
}

export async function optimizeFullWorkbenchWithAI({
  doc,
  detailsMap,
  options = { polishSections: true, buildKeynotes: true, buildPractice: true, forceRepolish: false },
  apiConfig,
  onProgress,
  shouldStop,
  onSectionUpdated
}) {
  const conn = resolveActiveConnection(apiConfig);
  const budgets = getTokenBudgets(conn.tokenMode);
  const docDisc = doc?.discipline || detectEngineeringDiscipline(doc?.rawText || '', doc?.title || '');
  const chapters = doc?.outline?.chapters || [];
  const allNodes = chapters.flatMap((ch, cIdx) =>
    (ch.nodes || []).map((n) => ({
      ...n,
      chapNum: ch.chapNum || cIdx + 1,
      chapterId: ch.chapterId,
      chapterTitle: ch.chapterTitle
    }))
  );

  const workingDetails = { ...(detailsMap || {}) };
  let nodesToPolish = [];
  if (options.polishSections) {
    const unpolished = allNodes.filter((n) => !workingDetails[n.nodeId]?.aiPolished);
    // 默认增量精修未精修小节以节省 Token；若勾选了强制重修或全部已精修且仅精修小节，则全量重修
    nodesToPolish =
      options.forceRepolish || (unpolished.length === 0 && !options.buildKeynotes && !options.buildPractice)
        ? allNodes
        : unpolished;
  }

  const totalSteps =
    nodesToPolish.length +
    (options.buildKeynotes ? 1 : 0) +
    (options.buildPractice ? chapters.length : 0);

  let completed = 0;
  let nextKeynotes = doc.keynotes || [];
  let nextPractice = [...(doc.practiceQuestions || [])];

  if (options.polishSections && nodesToPolish.length > 0) {
    // 1. 预检索各节原文切片并做紧凑压缩，按 tokenMode 打包为高性价比批次（2~3 节/批）
    const preparedItems = nodesToPolish.map((node) => {
      const retrieval = retrieveRelevantChunks(doc.chunks || [], node, {
        topK: 4,
        maxChars: budgets.sectionContextChars + 800,
        expandNeighbors: true
      });
      const rawCtx = deduplicateAdjacentChunks(retrieval.chunks)
        .map((ch, idx) => `[片段${idx + 1}${ch.pageHint ? ` ${ch.pageHint}` : ''}]\n${ch.text}`)
        .join('\n\n');
      return {
        nodeMeta: node,
        currentDetail: workingDetails[node.nodeId],
        relevantChunks: retrieval.chunks,
        matchedTerms: retrieval.matchedTerms,
        contextText: compactContextForLLM(rawCtx, budgets.sectionContextChars)
      };
    });

    const batches = packSectionBatches(preparedItems, conn.tokenMode);
    const CONCURRENCY = Math.min(2, batches.length);
    let nextBatchIdx = 0;

    const runWorker = async () => {
      while (!shouldStop?.()) {
        const myIdx = nextBatchIdx++;
        if (myIdx >= batches.length) break;
        const batch = batches[myIdx];
        const batchLabel = batch.map((b) => b.nodeMeta.title.slice(0, 14)).join(' / ');
        onProgress?.({
          completed,
          total: Math.max(1, totalSteps),
          stage: `正在智能合并精修（第 ${myIdx + 1}/${batches.length} 批）：${batchLabel}...`
        });

        let batchResults = null;
        try {
          batchResults = await polishSectionBatchWithAI({
            items: batch,
            discipline: docDisc,
            apiConfig
          });
        } catch (batchErr) {
          console.warn('Batch polish failed, falling back to single-section mode:', batchErr);
          batchResults = [];
          for (const it of batch) {
            if (shouldStop?.()) break;
            const single = await polishSectionWithAI({
              nodeMeta: it.nodeMeta,
              currentDetail: it.currentDetail,
              relevantChunks: it.relevantChunks,
              discipline: docDisc,
              apiConfig
            });
            batchResults.push(single);
          }
        }

        for (let i = 0; i < batchResults.length; i++) {
          const it = batch[i];
          const updatedDetail = batchResults[i];
          if (!it || !updatedDetail) continue;
          workingDetails[it.nodeMeta.nodeId] = {
            ...updatedDetail,
            sourceChunkIds: it.relevantChunks.map((c) => c.chunkId),
            matchedTerms: it.matchedTerms.length ? it.matchedTerms : it.nodeMeta.sourceKeywords
          };
          await onSectionUpdated?.(it.nodeMeta, workingDetails[it.nodeMeta.nodeId]);
          completed += 1;
        }
      }
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, () => runWorker()));
  }

  if (options.buildKeynotes && !shouldStop?.()) {
    onProgress?.({
      completed,
      total: Math.max(1, totalSteps),
      stage: '正在跨模块提炼「核心重难点突破」多维对比表...'
    });
    nextKeynotes = await generateKeynotesWithAI({
      docTitle: doc.outline?.docTitle || doc.title,
      outline: doc.outline,
      detailsMap: workingDetails,
      chunks: doc.chunks || [],
      discipline: docDisc,
      apiConfig
    });
    completed += 1;
  }

  if (options.buildPractice && !shouldStop?.()) {
    const rebuiltQuestions = [];
    for (let i = 0; i < chapters.length; i++) {
      if (shouldStop?.()) break;
      const ch = chapters[i];
      const chapNum = ch.chapNum || i + 1;
      onProgress?.({
        completed,
        total: Math.max(1, totalSteps),
        stage: `正在命制模块 ${chapNum}「${ch.shortTitle || ch.chapterTitle}」五大题型专项练习...`
      });
      const modQuestions = await generateModulePracticeWithAI({
        chapter: ch,
        chapNum,
        detailsMap: workingDetails,
        chunks: doc.chunks || [],
        discipline: docDisc,
        apiConfig
      });
      rebuiltQuestions.push(...modQuestions);
      completed += 1;
    }
    if (rebuiltQuestions.length > 0) {
      nextPractice = rebuiltQuestions;
    }
  }

  onProgress?.({
    completed: Math.max(completed, totalSteps),
    total: Math.max(1, totalSteps),
    stage: 'AI 工作台深度优化全部完成！'
  });

  return {
    detailsMap: workingDetails,
    keynotes: nextKeynotes,
    practiceQuestions: nextPractice
  };
}

// ============================================================================
// 三、大纲提取、单节生成、AI 批改、随堂追问、变式题与模拟组卷（全部自动绑定所属工科学科）
// ============================================================================

function normalizeTitleKey(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[\s：:·\-—_、，。()（）]/g, '');
}

export function mergeAndDeduplicateOutlines(parts, discipline = 'auto') {
  const mergedChapters = [];
  const chapterMap = new Map();
  const seenNodeKeys = new Set();
  let docTitle = '';
  let verifiedDiscipline = '';
  const summaries = [];
  const purify = (s) => purifyEngineeringChinese(s, { discipline });

  for (const part of parts || []) {
    if (!docTitle && part?.docTitle) docTitle = purify(part.docTitle);
    if (
      !verifiedDiscipline &&
      part?.discipline &&
      part.discipline !== 'auto' &&
      ENGINEERING_DISCIPLINES[part.discipline]
    ) {
      verifiedDiscipline = part.discipline;
    }
    if (part?.summary && !summaries.includes(part.summary)) {
      summaries.push(purify(part.summary));
    }

    for (const ch of part?.chapters || []) {
      const cleanChTitle = purify(ch.chapterTitle);
      const chKey = normalizeTitleKey(cleanChTitle);
      let targetCh = chapterMap.get(chKey);
      if (!targetCh) {
        const chapNum = mergedChapters.length + 1;
        const cId = `c${chapNum}`;
        targetCh = {
          chapterId: cId,
          chapNum,
          chapterTitle: cleanChTitle,
          shortTitle: `${chapNum}. ${
            cleanChTitle
              .replace(/^(?:第[一二三四五六七八九十0-9]+[章节模块篇]\s*|模块[一二三四五六七八九十0-9]+[：:\s]*)/, '')
              .slice(0, 10) || cleanChTitle.slice(0, 10)
          }`,
          subtitle: '',
          nodes: []
        };
        mergedChapters.push(targetCh);
        chapterMap.set(chKey, targetCh);
      }

      for (const node of ch.nodes || []) {
        const cleanNodeTitle = purify(node.title);
        const nodeKey = normalizeTitleKey(cleanNodeTitle);
        if (!nodeKey || seenNodeKeys.has(nodeKey)) continue;
        seenNodeKeys.add(nodeKey);
        const secIdx = targetCh.nodes.length + 1;
        targetCh.nodes.push({
          ...sanitizeEngineeringPayload(node, { discipline }),
          title: /^\d+\.\d+/.test(cleanNodeTitle)
            ? cleanNodeTitle
            : `${targetCh.chapNum}.${secIdx} ${cleanNodeTitle}`,
          tag: purify(node.tag || (node.importance === 'high' ? '核心必考' : '重点掌握')),
          nodeId: `m${targetCh.chapNum}_${secIdx}`
        });
      }
    }
  }

  for (const ch of mergedChapters) {
    ch.subtitle = ch.nodes
      .map((n) => n.title.replace(/^\d+\.\d+\s*/, ''))
      .slice(0, 4)
      .join('、');
  }

  return {
    docTitle: docTitle || '专业课程期末复习工作台',
    summary: summaries.join(' ').slice(0, 150),
    verifiedDiscipline: verifiedDiscipline || undefined,
    chapters: mergedChapters.filter((c) => c.nodes.length > 0)
  };
}

export async function extractDocumentOutline({ rawText, discipline, apiConfig, onProgress }) {
  const conn = resolveActiveConnection(apiConfig);
  const budgets = getTokenBudgets(conn.tokenMode);
  const effDisc = resolveEffectiveDiscipline(apiConfig, discipline, rawText);
  const discMeta = getDisciplineMeta(effDisc);
  const validator = (obj) => {
    if (!obj?.chapters || !Array.isArray(obj.chapters) || obj.chapters.length === 0) {
      throw new Error('JSON 缺少有效的 chapters 数组');
    }
  };

  // 使用高密度结构摘要压缩长文档，实现单次调用全局扫描（相比多段盲切节省 60%~80% Token 且零跨段重复）
  const isLongDoc = (rawText || '').length > budgets.outlineDigestChars * 1.15;
  const payloadText = isLongDoc
    ? buildOutlineDigestForLLM(rawText, budgets.outlineDigestChars)
    : compactContextForLLM(rawText, budgets.outlineDigestChars);
  trackContextSavings(rawText, payloadText);

  onProgress?.(
    isLongDoc
      ? `正在使用高密度结构摘要按「${discMeta.shortName}」单次扫描全书知识树...`
      : `正在连接在线 AI 按「${discMeta.shortName}」规范提取知识树...`
  );

  const rawOutline = await callLLMJson({
    systemPrompt: buildOutlinePrompt(effDisc),
    userPrompt: `请对以下 **${discMeta.name}** 文档${isLongDoc ? '（全书高密度结构摘要，含全部章节标题、页码与定义公式行）' : ''}提取准确、切分合理、零重复的知识树大纲并校验最准确学科（纯 JSON）：\n\n${payloadText}`,
    temperature: 0.15,
    maxTokens: budgets.outlineMaxTokens,
    apiConfig,
    discipline: effDisc,
    validator
  });

  const resolvedDisc =
    rawOutline?.discipline &&
    rawOutline.discipline !== 'auto' &&
    ENGINEERING_DISCIPLINES[rawOutline.discipline]
      ? rawOutline.discipline
      : effDisc;

  return mergeAndDeduplicateOutlines([rawOutline], resolvedDisc);
}

export async function generateNodeDetailWithChunks({
  nodeMeta,
  relevantChunks,
  outline,
  discipline,
  apiConfig
}) {
  const conn = resolveActiveConnection(apiConfig);
  const budgets = getTokenBudgets(conn.tokenMode);
  const cleanChunks = deduplicateAdjacentChunks(relevantChunks || []);
  const rawContext = cleanChunks
    .map(
      (ch, idx) =>
        `[片段${idx + 1}${ch.pageHint ? ` ${ch.pageHint}` : ''}${
          ch.headingHint ? ` ${ch.headingHint}` : ''
        }]\n${ch.text}`
    )
    .join('\n\n');
  const contextText = compactContextForLLM(rawContext, budgets.sectionContextChars);
  trackContextSavings(rawContext, contextText);

  const effDisc = resolveEffectiveDiscipline(apiConfig, discipline, contextText || nodeMeta.title);

  // 仅携带当前章及相邻章的紧凑索引，避免大书全目录浪费上千 Token
  const outlineIndex = (outline?.chapters || [])
    .slice(0, 12)
    .map((ch) => `- ${ch.chapterTitle}：${(ch.nodes || []).slice(0, 6).map((n) => n.title).join(' / ')}`)
    .join('\n');

  const userPrompt = `【目标小节】${nodeMeta.chapterTitle} / ${nodeMeta.title} (${nodeMeta.nodeId})
【关键词】${(nodeMeta.sourceKeywords || []).slice(0, 8).join('、')}
【概述】${nodeMeta.brief || ''}
${outlineIndex ? `【关联章节目录】\n${outlineIndex}\n` : ''}【高相关原文】
${contextText}`;

  const detail = await callLLMJson({
    systemPrompt: buildDetailPrompt(effDisc),
    userPrompt,
    temperature: 0.25,
    maxTokens: budgets.sectionMaxTokens,
    apiConfig,
    discipline: effDisc,
    validator: (obj) => {
      if (!obj?.coreConcept && !obj?.points) {
        throw new Error('JSON 缺少 coreConcept 或 points 字段');
      }
    }
  });

  return normalizeAiSectionDetail({
    polished: {
      ...detail,
      points:
        Array.isArray(detail.points) && detail.points.length > 0
          ? detail.points
          : (detail.coreConcept || '')
              .split('\n')
              .map((l) => l.replace(/^[-*•]\s*/, '').trim())
              .filter((l) => l.length >= 8)
              .slice(0, 5),
      mech: detail.mech || detail.keyDifficulties?.[0]?.explanation || '',
      trap: detail.trap || detail.keyDifficulties?.[1]?.explanation || ''
    },
    nodeMeta,
    currentDetail: null,
    contextText,
    discipline: effDisc
  });
}

export async function gradeShortAnswer({
  question,
  referenceAnswer,
  keyScoringPoints,
  coreConcept,
  userAnswer,
  discipline,
  apiConfig,
  allowDemoMock = true
}) {
  if (!hasConfiguredApiKey(apiConfig)) {
    if (allowDemoMock) {
      return mockGradeShortAnswer({ question, referenceAnswer, keyScoringPoints, userAnswer, discipline });
    }
    throw new Error('请先连接在线 AI 或启用离线智能评分');
  }

  const effDisc = resolveEffectiveDiscipline(apiConfig, discipline, `${question}\n${referenceAnswer}`);

  const userPrompt = `【题目】${question}
【核心参考】${compactContextForLLM(coreConcept || '', 800)}
【标准答案】${referenceAnswer}
【采分点】${(keyScoringPoints || []).map((pt, i) => `${i + 1}.${pt}`).join('；')}
【学生作答】${userAnswer}`;

  return callLLMJson({
    systemPrompt: buildGradingPrompt(effDisc),
    userPrompt,
    temperature: 0.2,
    maxTokens: 1400,
    apiConfig,
    discipline: effDisc,
    useCache: false,
    validator: (obj) => {
      if (typeof obj?.score !== 'number') throw new Error('JSON 缺少数字型 score 字段');
    }
  });
}

export async function streamTutorAnswer({
  docTitle,
  discipline,
  nodeMeta,
  sourceChunks,
  detail,
  wrongContext,
  historyMessages,
  userMessage,
  apiConfig,
  allowDemoMock = true,
  onChunk,
  signal
}) {
  if (!hasConfiguredApiKey(apiConfig) && allowDemoMock) {
    return mockStreamTutorReply({
      userMessage,
      nodeMeta,
      sourceChunks,
      detail,
      wrongContext,
      discipline,
      onChunk,
      signal
    });
  }

  const effDisc = resolveEffectiveDiscipline(apiConfig, discipline, `${docTitle}\n${nodeMeta?.title || ''}`);
  const compactSourceChunks = (sourceChunks || []).slice(0, 3).map((ch) => ({
    ...ch,
    text: compactContextForLLM(ch.text || '', 1200)
  }));
  const systemPrompt = buildTutorSystemPrompt({
    discipline: effDisc,
    docTitle,
    nodeMeta,
    sourceChunks: compactSourceChunks,
    detail,
    wrongContext
  });

  const messages = [
    ...historyMessages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: userMessage }
  ];

  return callLLMStream({
    systemPrompt,
    messages,
    temperature: 0.45,
    apiConfig,
    discipline: effDisc,
    onChunk,
    signal
  });
}

export async function generateVariantQuestion({
  wrongItem,
  nodeDetail,
  discipline,
  apiConfig,
  allowDemoMock = true
}) {
  if (!hasConfiguredApiKey(apiConfig) && allowDemoMock) {
    return mockGenerateVariant({ wrongItem, discipline });
  }

  const effDisc = resolveEffectiveDiscipline(
    apiConfig,
    discipline,
    `${wrongItem.nodeTitle}\n${nodeDetail?.coreConcept || ''}`
  );
  const isObjChoice = wrongItem.type === 'mcq' || wrongItem.type === 'choice';
  const opts = wrongItem.sourceQuestion?.options || wrongItem.sourceQuestion?.opts || [];
  const ansIdx = wrongItem.sourceQuestion?.correctIndex ?? wrongItem.sourceQuestion?.ans ?? 0;

  const wrongDetailText = isObjChoice
    ? `原选项：${opts.join(' | ')}\n正确：${['A', 'B', 'C', 'D'][ansIdx] || ''}｜误选：${
        wrongItem.userWrongData?.chosenOptionText ||
        ['A', 'B', 'C', 'D'][wrongItem.userWrongData?.chosenIndex] ||
        '未知'
      }`
    : `参考答案：${wrongItem.sourceQuestion?.referenceAnswer || wrongItem.sourceQuestion?.ans || ''}\n学生作答：${
        wrongItem.userWrongData?.userAnswer || ''
      }\n遗漏点：${(wrongItem.userWrongData?.missedPoints || []).join('；')}`;

  const targetType = isObjChoice ? 'mcq' : 'shortAnswer';
  const userPrompt = `生成 1 道 "${targetType}" 举一反三变式题（纯 JSON）：
【知识点】${wrongItem.nodeTitle}（${wrongItem.chapterTitle || ''}）
【核心概念】${compactContextForLLM(nodeDetail?.coreConcept || '', 900)}
【原错题】${wrongItem.sourceQuestion?.question || wrongItem.sourceQuestion?.q || ''}
【错误诊断】${wrongDetailText}`;

  const res = await callLLMJson({
    systemPrompt: buildVariantPrompt(effDisc),
    userPrompt,
    temperature: 0.55,
    maxTokens: 1400,
    apiConfig,
    discipline: effDisc,
    useCache: false,
    validator: (obj) => {
      if (!obj?.question) throw new Error('JSON 缺少 question 字段');
    }
  });

  return sanitizeEngineeringPayload(
    {
      ...res,
      id: `var_${Date.now()}`,
      type: targetType
    },
    { discipline: effDisc }
  );
}

export async function generateWeightedMockExam({
  docTitle,
  discipline,
  blueprint,
  modeLabel,
  detailsMap,
  practiceQuestions,
  chunks,
  wrongItems,
  apiConfig,
  allowDemoMock = true,
  isDemoDoc = false
}) {
  if (!hasConfiguredApiKey(apiConfig) && allowDemoMock) {
    return mockGenerateExam({
      isDemoDoc,
      docTitle,
      discipline,
      blueprint,
      modeLabel,
      detailsMap,
      practiceQuestions
    });
  }

  const effDisc = resolveEffectiveDiscipline(
    apiConfig,
    discipline,
    `${docTitle}\n${chunks?.[0]?.text || ''}`
  );

  const nodeContextLines = blueprint.selectedNodes.map((n) => {
    const det = detailsMap?.[n.nodeId];
    const snippet = det?.coreConcept
      ? compactContextForLLM(det.coreConcept, 260)
      : compactContextForLLM(chunks?.[0]?.text || '', 200);
    return `- [${n.nodeId}] ${n.title}（重要度:${n.importance},错题:${n.wrongCount},题数:${n.allocatedQuestions}）：${snippet}`;
  });

  const weakSummary = (wrongItems || [])
    .filter((w) => w.status !== 'mastered')
    .slice(0, 5)
    .map((w) => `- (${w.nodeTitle}) ${(w.sourceQuestion?.question || w.sourceQuestion?.q || '').slice(0, 75)}`)
    .join('\n');

  const userPrompt = `课程《${docTitle}》「${modeLabel}」综合模拟卷（总分 100 分，纯 JSON）：
【题量分值】单选(mcq)：${blueprint.mcqCount}题×${blueprint.scoring.perMcq}分；计算(calculation)：${blueprint.calcCount}题[${blueprint.scoring.calcPoints.join(',')}]分；简答(shortAnswer)：${blueprint.shortCount}题[${blueprint.scoring.shortPoints.join(',')}]分
【考点蓝图】
${nodeContextLines.join('\n')}
【未攻克错题】
${weakSummary || '暂无，侧重高频核心考点'}`;

  return callLLMJson({
    systemPrompt: buildExamPrompt(effDisc),
    userPrompt,
    temperature: 0.35,
    maxTokens: 4600,
    apiConfig,
    discipline: effDisc,
    useCache: false,
    validator: (obj) => {
      if (!obj?.questions) throw new Error('JSON 缺少 questions 对象');
    }
  });
}
