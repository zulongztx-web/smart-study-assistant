import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { studyDB } from './db';
import { buildInitialDemoSeed, DEMO_DOC_ID } from '../data/demoData';
import {
  buildAdditionalEngineeringSeeds,
  DEMO_CONTROL_ID
} from '../data/multiDisciplineDemos';
import {
  chunkDocument,
  retrieveRelevantChunks,
  deduplicateAdjacentChunks
} from '../utils/chunker';
import { cleanExtractedText } from '../utils/textCleaner';
import {
  detectEngineeringDiscipline,
  getDisciplineMeta
} from '../utils/engineeringGlossary';
import {
  createDefaultMultiProviderConfig,
  resolveActiveConnection
} from '../data/aiProviders';
import {
  hasConfiguredApiKey,
  extractDocumentOutline,
  generateNodeDetailWithChunks,
  polishSectionWithAI,
  polishSectionBatchWithAI,
  generateKeynotesWithAI,
  generateModulePracticeWithAI,
  optimizeFullWorkbenchWithAI
} from '../services/ai';
import {
  packSectionBatches,
  compactContextForLLM,
  getTokenBudgets
} from '../utils/aiTokenOptimizer';
import { analyzeDocumentLocally, cleanCourseDisplayTitle } from '../utils/localAnalyzer';
import {
  parseStudyFile,
  parseMultipleStudyFiles,
  mergeParsedDocuments,
  yieldToMainThread
} from '../services/fileParser';

const API_CONFIG_STORAGE_KEY = 'smart_study_api_config_v3';
const LEGACY_API_STORAGE_KEY = 'smart_study_api_config_v2';
const ACTIVE_DOC_STORAGE_KEY = 'smart_study_active_doc_v3';
const CURRENT_ANALYZER_SCHEMA_VERSION = 11;

function loadApiConfig() {
  const base = createDefaultMultiProviderConfig();
  try {
    const rawV3 = localStorage.getItem(API_CONFIG_STORAGE_KEY);
    if (rawV3) {
      const parsed = JSON.parse(rawV3);
      return {
        ...base,
        ...parsed,
        profiles: {
          ...base.profiles,
          ...(parsed.profiles || {})
        }
      };
    }
    const rawV2 = localStorage.getItem(LEGACY_API_STORAGE_KEY);
    if (rawV2) {
      const old = JSON.parse(rawV2);
      if (old.provider === 'gemini' && old.geminiApiKey) {
        base.activeProvider = 'gemini';
        base.profiles.gemini.apiKey = old.geminiApiKey;
        base.profiles.gemini.model = old.geminiModel || base.profiles.gemini.model;
      } else if (old.openaiApiKey) {
        base.activeProvider = 'deepseek';
        base.profiles.deepseek.baseUrl = old.openaiBaseUrl || base.profiles.deepseek.baseUrl;
        base.profiles.deepseek.apiKey = old.openaiApiKey;
        base.profiles.deepseek.model = old.openaiModel || base.profiles.deepseek.model;
      }
    }
  } catch {
    // ignore storage errors
  }
  return base;
}

export function useStudyStore(showToast) {
  const [initializing, setInitializing] = useState(true);
  const [docStats, setDocStats] = useState([]);
  const [activeDoc, setActiveDoc] = useState(null);
  const [detailsMap, setDetailsMap] = useState({});
  const [progressMap, setProgressMap] = useState({});
  const [tutorChatsMap, setTutorChatsMap] = useState({});
  const [wrongItems, setWrongItems] = useState([]);
  const [exams, setExams] = useState([]);
  const [selectedNodeId, setSelectedNodeId] = useState(null);

  const [apiConfig, setApiConfig] = useState(loadApiConfig);
  const [isParsingOutline, setIsParsingOutline] = useState(false);
  const [parseStatusText, setParseStatusText] = useState('');
  const [loadingNodeId, setLoadingNodeId] = useState(null);
  const [aiTaskProgress, setAiTaskProgress] = useState(null);
  const batchProgress = aiTaskProgress;

  // 全局持久化上传解析队列与后台构建状态：关闭上传弹窗或切换任意页面均不中断、不降速
  const [uploadDraftFiles, setUploadDraftFilesState] = useState([]);
  const uploadDraftFilesRef = useRef([]);
  const setUploadDraftFiles = useCallback((updater) => {
    setUploadDraftFilesState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      uploadDraftFilesRef.current = next;
      return next;
    });
  }, []);
  const [backgroundParseTask, setBackgroundParseTask] = useState(null);
  const autoBuildAfterReadRef = useRef(null);

  const stopBatchRef = useRef(false);
  const stopAiTaskRef = useRef(false);

  const refreshDocStats = useCallback(async () => {
    const stats = await studyDB.getAllDocumentStats();
    setDocStats(stats);
    return stats;
  }, []);

  const loadDocument = useCallback(async (docId, preserveNodeId = null) => {
    const bundle = await studyDB.getDocumentBundle(docId);
    if (!bundle.doc) return false;

    let doc = bundle.doc;
    if ((!doc.chunks || doc.chunks.length === 0) && doc.rawText) {
      doc = { ...doc, chunks: chunkDocument(doc.rawText) };
      await studyDB.saveDocument(doc);
    }

    if (!doc.discipline) {
      doc = {
        ...doc,
        discipline: detectEngineeringDiscipline(doc.rawText || '', doc.title || '')
      };
      await studyDB.saveDocument(doc);
    }

    const ANALYZER_SCHEMA_VERSION = CURRENT_ANALYZER_SCHEMA_VERSION;
    let detailsMapToUse = bundle.detailsMap;

    // 对旧版引擎缓存或含章首页横幅残损名（如“第3章 Lem B”、“第2章 概述”）的上传文档，打开时自动用新版结构化与去噪引擎重整
    const hasBrokenChapterBanner = (doc.outline?.chapters || []).some((ch) =>
      /^第\s*[一二三四五六七八九十百零0-9]+\s*章\s*(?:概述|引言|[A-Za-z:：~～\s]{1,10})$/.test(
        String(ch?.chapterTitle || '').trim()
      )
    );
    const sourceCorpus = doc.originalRawText || doc.rawText;
    const needsUpgrade =
      !doc.isDemo &&
      sourceCorpus &&
      sourceCorpus.length >= 30 &&
      (hasBrokenChapterBanner ||
        (!doc.aiPolished &&
          (doc.analyzerVersion !== ANALYZER_SCHEMA_VERSION ||
            !doc.keynotes ||
            !doc.practiceQuestions)));

    if (needsUpgrade) {
      const savedSourcePages = Array.isArray(doc.sourceFiles)
        ? doc.sourceFiles.reduce((sum, f) => sum + (f.pageCount || 0), 0)
        : doc.coverageReport?.sourcePageCount || 0;
      const upgraded = analyzeDocumentLocally({
        rawText: sourceCorpus,
        fileName: doc.fileName || '',
        customTitle: cleanCourseDisplayTitle(doc.title || ''),
        // 仅当用户手动锁定过学科时保留原学科，否则自动按新版多学科识别引擎重新判别（修复旧版误判）
        preferredDiscipline: doc.disciplineLocked ? doc.discipline || 'auto' : 'auto',
        sourcePageCount: savedSourcePages
      });
      doc = {
        ...doc,
        analyzerVersion: ANALYZER_SCHEMA_VERSION,
        title: upgraded.docTitle,
        summary: upgraded.summary,
        discipline: upgraded.discipline,
        hasHydroSimulators: upgraded.discipline === 'hydrology',
        rawText: upgraded.cleanedText || doc.rawText,
        coverageReport: upgraded.coverageReport,
        chunks: upgraded.chunks,
        outline: upgraded.outline,
        keynotes: upgraded.keynotes,
        practiceQuestions: upgraded.practiceQuestions,
        practiceAnswers: doc.practiceAnswers || {}
      };
      await studyDB.saveDocument(doc);
      await studyDB.saveNodeDetailsBatch(doc.id, upgraded.detailsWithEvidence);
      const nextDetails = {};
      for (const [nodeId, entry] of Object.entries(upgraded.detailsWithEvidence)) {
        nextDetails[nodeId] = {
          ...entry.detail,
          sourceChunkIds: entry.sourceChunkIds,
          matchedTerms: entry.matchedTerms
        };
      }
      detailsMapToUse = nextDetails;
    }

    setActiveDoc({ ...doc, practiceAnswers: doc.practiceAnswers || {} });
    setDetailsMap(detailsMapToUse);
    setProgressMap(bundle.progressMap);
    setTutorChatsMap(bundle.tutorChatsMap);
    setWrongItems(bundle.wrongItems);
    setExams(bundle.exams);

    const firstNodeId = doc.outline?.chapters?.[0]?.nodes?.[0]?.nodeId || null;
    setSelectedNodeId(preserveNodeId || firstNodeId);

    try {
      localStorage.setItem(ACTIVE_DOC_STORAGE_KEY, docId);
    } catch {
      // ignore
    }
    return true;
  }, []);

  const seedBundleRecord = useCallback(async ({ doc, detailsWithEvidence }) => {
    await studyDB.saveDocument({ ...doc, practiceAnswers: {} });
    await studyDB.saveNodeDetailsBatch(doc.id, detailsWithEvidence);
    return doc.id;
  }, []);

  const seedDemoDocument = useCallback(async () => {
    const hydroBundle = buildInitialDemoSeed();
    await seedBundleRecord(hydroBundle);
    for (const extra of buildAdditionalEngineeringSeeds()) {
      await seedBundleRecord(extra);
    }
    return hydroBundle.doc.id;
  }, [seedBundleRecord]);

  // 首次启动：确保多学科示范工作台存在并清理旧版演示种子
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        let stats = await studyDB.getAllDocumentStats();
        const hasNewHydroDemo = stats.some((s) => s.id === DEMO_DOC_ID);
        const hasControlDemo = stats.some((s) => s.id === DEMO_CONTROL_ID);
        if (!hasNewHydroDemo) {
          const legacyFluid = stats.find((s) => s.id === 'demo_fluid_mechanics_v1');
          if (legacyFluid) {
            await studyDB.deleteDocument('demo_fluid_mechanics_v1');
          }
          await seedDemoDocument();
          stats = await studyDB.getAllDocumentStats();
        } else if (!hasControlDemo) {
          for (const extra of buildAdditionalEngineeringSeeds()) {
            await seedBundleRecord(extra);
          }
          stats = await studyDB.getAllDocumentStats();
        }
        if (!mounted) return;
        setDocStats(stats);

        let preferredId = null;
        try {
          preferredId = localStorage.getItem(ACTIVE_DOC_STORAGE_KEY);
        } catch {
          // ignore
        }
        const targetId =
          stats.find((s) => s.id === preferredId)?.id || DEMO_DOC_ID || stats[0]?.id;
        await loadDocument(targetId);
      } catch (err) {
        console.error('Init studyDB failed:', err);
        showToast?.('本地知识库初始化异常，已自动启用内存容错模式', 'error');
      } finally {
        if (mounted) setInitializing(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadDocument, seedBundleRecord, seedDemoDocument, showToast]);

  const allNodes = useMemo(() => {
    if (!activeDoc?.outline?.chapters) return [];
    return activeDoc.outline.chapters.flatMap((ch, cIdx) =>
      (ch.nodes || []).map((n) => ({
        ...n,
        chapNum: ch.chapNum || cIdx + 1,
        chapterId: ch.chapterId,
        chapterTitle: ch.chapterTitle,
        shortTitle: ch.shortTitle || ch.chapterTitle
      }))
    );
  }, [activeDoc]);

  const currentNodeMeta = useMemo(
    () => allNodes.find((n) => n.nodeId === selectedNodeId) || null,
    [allNodes, selectedNodeId]
  );

  const saveApiConfig = useCallback(
    (next, silent = false) => {
      setApiConfig(next);
      try {
        localStorage.setItem(API_CONFIG_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      if (!silent) {
        showToast?.('在线 AI 连接配置已保存', 'success');
      }
    },
    [showToast]
  );

  // 内部构建单个文档工作台记录并返回保存结果
  const buildAndPersistSingleDoc = useCallback(
    async ({
      rawText,
      fileName = '',
      customTitle = '',
      preferredDiscipline = 'auto',
      sourceFiles = [],
      sourcePageCount = 0,
      unreadablePages = [],
      autoAiPolish = false,
      idSuffix = ''
    }) => {
      const docId = `doc_${Date.now()}${idSuffix}`;
      const inferredSourcePages =
        sourcePageCount ||
        (Array.isArray(sourceFiles) ? sourceFiles.reduce((sum, f) => sum + (f.pageCount || 0), 0) : 0);
      const analyzed = analyzeDocumentLocally({
        rawText,
        fileName,
        customTitle,
        sourcePageCount: inferredSourcePages,
        unreadablePages,
        preferredDiscipline:
          preferredDiscipline !== 'auto'
            ? preferredDiscipline
            : apiConfig?.domainStyle || 'auto'
      });

      let finalOutline = analyzed.outline;
      const useLLM = hasConfiguredApiKey(apiConfig);
      const totalAnalyzedNodes = analyzed.outline.chapters.reduce(
        (s, c) => s + (c.nodes?.length || 0),
        0
      );

      // 中短文档且勾选 AI 精修时可同步调用 AI 提炼大纲；超长整本教材直接优先保留本地无损全章结构，随后转后台逐章精修
      if (useLLM && autoAiPolish && rawText.length < 90000) {
        try {
          const { text: cleanedRaw } = cleanExtractedText(rawText);
          finalOutline = await extractDocumentOutline({
            rawText: cleanedRaw,
            discipline: analyzed.discipline,
            apiConfig,
            onProgress: (msg) => setParseStatusText(msg)
          });
        } catch (outlineErr) {
          console.warn('AI outline fallback to local:', outlineErr);
        }
      }

      const effectiveDiscipline =
        preferredDiscipline === 'auto' && finalOutline?.verifiedDiscipline
          ? finalOutline.verifiedDiscipline
          : analyzed.discipline;

      const newDoc = {
        id: docId,
        title: finalOutline.docTitle || analyzed.docTitle,
        summary: finalOutline.summary || analyzed.summary,
        discipline: effectiveDiscipline,
        disciplineLocked: preferredDiscipline !== 'auto',
        fileName: fileName || '',
        analyzerVersion: CURRENT_ANALYZER_SCHEMA_VERSION,
        sourceFiles,
        coverageReport: analyzed.coverageReport || null,
        isDemo: false,
        hasHydroSimulators: effectiveDiscipline === 'hydrology',
        aiPolished: false,
        originalRawText: rawText,
        rawText: analyzed.cleanedText,
        chunks: analyzed.chunks,
        outline: finalOutline,
        keynotes: analyzed.keynotes,
        practiceQuestions: analyzed.practiceQuestions,
        practiceAnswers: {},
        createdAt: Date.now(),
        updatedAt: Date.now()
      };

      await studyDB.saveDocument(newDoc);

      const initialDetailsMap = {};
      if (finalOutline === analyzed.outline) {
        await studyDB.saveNodeDetailsBatch(docId, analyzed.detailsWithEvidence);
        for (const [nodeId, entry] of Object.entries(analyzed.detailsWithEvidence)) {
          initialDetailsMap[nodeId] = {
            ...entry.detail,
            sourceChunkIds: entry.sourceChunkIds,
            matchedTerms: entry.matchedTerms
          };
        }
      } else {
        const localEntries = Object.values(analyzed.detailsWithEvidence);
        const batchPayload = {};
        for (const ch of finalOutline.chapters) {
          for (const n of ch.nodes || []) {
            const ret = retrieveRelevantChunks(
              analyzed.chunks,
              { ...n, chapterTitle: ch.chapterTitle },
              { topK: 4, maxChars: 5000 }
            );
            const cIds = ret.chunks.map((c) => c.chunkId);
            const cIdSet = new Set(cIds);
            // 匹配重叠切片最多的本地深度解析节点，确保即使 AI 精修中途暂停也拥有饱满的本地六维详解与公式！
            const matchedLocal =
              analyzed.detailsWithEvidence[n.nodeId] ||
              localEntries.find((le) => (le.sourceChunkIds || []).some((id) => cIdSet.has(id)));
            const baseDet = matchedLocal?.detail;
            const basicDetail = baseDet
              ? {
                  ...baseDet,
                  nodeId: n.nodeId,
                  title: n.title,
                  tag: n.tag || baseDet.tag || '核心考点'
                }
              : {
                  nodeId: n.nodeId,
                  title: n.title,
                  tag: n.tag || '核心考点',
                  intro: n.brief || '',
                  points: [`**核心概述**：${n.brief || n.title}`],
                  formula: '',
                  mech: n.brief || '结合原文梳理主控机理与变化规律。',
                  trap: '注意核查适用前提与物理量纲。',
                  coreConcept: n.brief || ''
                };
            batchPayload[n.nodeId] = {
              detail: basicDetail,
              sourceChunkIds: cIds,
              matchedTerms: n.sourceKeywords || []
            };
            initialDetailsMap[n.nodeId] = {
              ...basicDetail,
              sourceChunkIds: cIds,
              matchedTerms: n.sourceKeywords || []
            };
          }
        }
        await studyDB.saveNodeDetailsBatch(docId, batchPayload);
      }

      // 若是 <=8 节的中小型讲义，直接同步完成 AI 精修；若是大型整本教材，交由顶栏后台进度条异步逐章精修，秒开界面！
      const deferBackgroundAi = useLLM && autoAiPolish && totalAnalyzedNodes > 8;
      if (useLLM && autoAiPolish && !deferBackgroundAi) {
        setParseStatusText('正在调用在线 AI 深度扩写六维讲义、重难点对比表与五大题型...');
        const optimized = await optimizeFullWorkbenchWithAI({
          doc: newDoc,
          detailsMap: initialDetailsMap,
          options: { polishSections: true, buildKeynotes: true, buildPractice: true },
          apiConfig,
          onProgress: (p) => setParseStatusText(p.stage),
          onSectionUpdated: async (node, det) => {
            await studyDB.saveNodeDetail(
              docId,
              node.nodeId,
              det,
              det.sourceChunkIds || [],
              det.matchedTerms || []
            );
          }
        });
        newDoc.keynotes = optimized.keynotes;
        newDoc.practiceQuestions = optimized.practiceQuestions;
        newDoc.aiPolished = true;
        await studyDB.saveDocument(newDoc);
      }

      return { newDoc, initialDetailsMap, deferBackgroundAi };
    },
    [apiConfig]
  );

  // 上传并创建单个新文档工作台
  const createDocumentFromText = useCallback(
    async (rawText, fileName = '', options = {}) => {
      const {
        customTitle = '',
        autoAiPolish = false,
        preferredDiscipline = 'auto',
        sourceFiles = [],
        sourcePageCount = 0,
        unreadablePages = [],
        runInBackground = false
      } = options;
      const trimmed = String(rawText || '').trim();
      if (trimmed.length < 30) {
        showToast?.('请上传或粘贴至少 30 字以上的有效学习文档内容', 'error');
        return false;
      }

      if (runInBackground) {
        setBackgroundParseTask({
          status: 'building',
          stage: `正在后台分析《${customTitle || fileName || '新文档'}》并生成章节讲义与题库...`,
          fileName: customTitle || fileName || '新文档'
        });
      } else {
        setIsParsingOutline(true);
        setParseStatusText('正在识别课程所属工科领域、执行防乱码术语清洗与全章结构提炼...');
      }

      try {
        await yieldToMainThread();
        const { newDoc, initialDetailsMap, deferBackgroundAi } = await buildAndPersistSingleDoc({
          rawText: trimmed,
          fileName,
          customTitle,
          preferredDiscipline,
          sourceFiles,
          sourcePageCount,
          unreadablePages,
          autoAiPolish
        });

        await refreshDocStats();
        const nodeCount = newDoc.outline.chapters.reduce((s, c) => s + (c.nodes?.length || 0), 0);
        const discLabel = getDisciplineMeta(newDoc.discipline).shortName;

        if (runInBackground) {
          setBackgroundParseTask({
            status: 'done',
            docId: newDoc.id,
            docTitle: newDoc.title,
            stage: `《${newDoc.title}》已完成后台构建（${newDoc.outline.chapters.length} 章 ${nodeCount} 节）`
          });
          showToast?.(
            `后台解析完成：${newDoc.title}（${discLabel} · ${newDoc.outline.chapters.length} 章 ${nodeCount} 节），点击顶部横幅即可打开！`,
            'success'
          );
        } else {
          await loadDocument(newDoc.id);
          showToast?.(
            `已按「${discLabel}」构建完成！共 ${newDoc.outline.chapters.length} 章、${nodeCount} 节讲义与 ${newDoc.practiceQuestions.length} 道配套练习`,
            'success'
          );
        }

        // 大部头教材异步后台启动 AI 逐章精修，不阻塞打开工作台
        if (deferBackgroundAi) {
          stopAiTaskRef.current = false;
          optimizeFullWorkbenchWithAI({
            doc: newDoc,
            detailsMap: initialDetailsMap,
            options: { polishSections: true, buildKeynotes: true, buildPractice: true },
            apiConfig,
            shouldStop: () => stopAiTaskRef.current,
            onProgress: (p) => setAiTaskProgress(p),
            onSectionUpdated: async (node, det) => {
              await studyDB.saveNodeDetail(
                newDoc.id,
                node.nodeId,
                det,
                det.sourceChunkIds || [],
                det.matchedTerms || []
              );
              setDetailsMap((prev) => ({ ...prev, [node.nodeId]: det }));
            }
          })
            .then(async (opt) => {
              const updated = {
                ...newDoc,
                keynotes: opt.keynotes,
                practiceQuestions: opt.practiceQuestions,
                aiPolished: !stopAiTaskRef.current
              };
              await studyDB.saveDocument(updated);
              setActiveDoc((cur) => (cur?.id === newDoc.id ? { ...cur, ...updated } : cur));
            })
            .catch((e) => console.warn('Background textbook AI polish stopped:', e))
            .finally(() => setAiTaskProgress(null));
        }

        return true;
      } catch (err) {
        if (runInBackground) {
          setBackgroundParseTask({
            status: 'error',
            stage: err.message || '后台解析失败'
          });
        }
        showToast?.(err.message || '文档解析失败', 'error');
        return false;
      } finally {
        if (!runInBackground) {
          setIsParsingOutline(false);
          setParseStatusText('');
        }
      }
    },
    [apiConfig, buildAndPersistSingleDoc, loadDocument, refreshDocStats, showToast]
  );

  // 一次性批量分析多个文档（支持「合并为同一门课程总工作台」或「分别生成多门独立课程工作台」，且支持转入后台运行）
  const createDocumentsBatch = useCallback(
    async (parsedDocs, options = {}) => {
      const {
        batchMode = 'merge', // 'merge' | 'separate'
        customTitle = '',
        preferredDiscipline = 'auto',
        autoAiPolish = false,
        runInBackground = false
      } = options;

      if (!Array.isArray(parsedDocs) || parsedDocs.length === 0) return false;

      if (parsedDocs.length === 1 || batchMode === 'merge') {
        const merged = mergeParsedDocuments(parsedDocs);
        const derivedTitle =
          customTitle.trim() ||
          (parsedDocs.length > 1
            ? merged.commonCoursePrefix ||
              parsedDocs[0].fileName
                .replace(/\.(pdf|docx|pptx|md|markdown|txt|csv|png|jpe?g|webp|bmp)$/i, '')
                .replace(/^(?:第[一二三四五六七八九十0-9]+[章节讲模块_-\s]*|\d+[_.\-\s]*)/, '')
                .trim() ||
              `${parsedDocs.length}份合集课程`
            : '');
        return createDocumentFromText(
          merged.mergedText,
          parsedDocs.map((d) => d.fileName).join(' + '),
          {
            customTitle: derivedTitle,
            preferredDiscipline,
            autoAiPolish,
            runInBackground,
            sourcePageCount: merged.totalPages || 0,
            unreadablePages: merged.unreadablePages || [],
            sourceFiles: merged.sortedDocs.map((d) => ({
              fileName: d.fileName,
              pageCount: d.pageCount || null,
              charCount: d.text.length,
              encoding: d.encoding || 'utf-8'
            }))
          }
        );
      }

      // 独立建课模式：逐份文档各自识别工科专业并生成独立工作台
      if (runInBackground) {
        setBackgroundParseTask({
          status: 'building',
          stage: `正在后台独立构建 ${parsedDocs.length} 门课程工作台...`
        });
      } else {
        setIsParsingOutline(true);
      }
      try {
        const createdIds = [];
        let firstTitle = '';
        for (let i = 0; i < parsedDocs.length; i++) {
          const item = parsedDocs[i];
          const msg = `正在构建第 ${i + 1} / ${parsedDocs.length} 门课程工作台：《${item.fileName}》...`;
          if (runInBackground) {
            setBackgroundParseTask({ status: 'building', stage: msg, fileName: item.fileName });
          } else {
            setParseStatusText(msg);
          }
          await yieldToMainThread();
          const { newDoc } = await buildAndPersistSingleDoc({
            rawText: item.text,
            fileName: item.fileName,
            customTitle: parsedDocs.length === 1 ? customTitle : '',
            preferredDiscipline,
            sourcePageCount: item.pageCount || 0,
            unreadablePages: item.unreadablePages || [],
            sourceFiles: [
              {
                fileName: item.fileName,
                pageCount: item.pageCount || null,
                charCount: item.text.length,
                encoding: item.encoding || 'utf-8'
              }
            ],
            autoAiPolish: false,
            idSuffix: `_${i + 1}`
          });
          createdIds.push(newDoc.id);
          if (!firstTitle) firstTitle = newDoc.title;
        }

        await refreshDocStats();
        if (runInBackground) {
          setBackgroundParseTask({
            status: 'done',
            docId: createdIds[0],
            docTitle: firstTitle,
            stage: `已在后台独立创建 ${createdIds.length} 门课程工作台`
          });
          showToast?.(
            `后台已完成 ${createdIds.length} 门课程工作台创建，可在顶部横幅或课程库一键切换！`,
            'success'
          );
        } else {
          if (createdIds[0]) {
            await loadDocument(createdIds[0]);
          }
          showToast?.(
            `已一次性准确分析并独立创建 ${createdIds.length} 门专业课程工作台！可在课程库或首页快速切换`,
            'success'
          );
        }
        return true;
      } catch (err) {
        if (runInBackground) {
          setBackgroundParseTask({ status: 'error', stage: err.message || '批量后台构建失败' });
        }
        showToast?.(err.message || '批量文档分析失败', 'error');
        return false;
      } finally {
        if (!runInBackground) {
          setIsParsingOutline(false);
          setParseStatusText('');
        }
      }
    },
    [buildAndPersistSingleDoc, createDocumentFromText, loadDocument, refreshDocStats, showToast]
  );

  /**
   * 全局持久文件读取队列：即使关闭上传弹窗或切换到其他页面/标签页，文件读取与 OCR 仍在后台全速持续执行
   */
  const ingestUploadFiles = useCallback(
    async (fileList, { autoBuildOptions = null } = {}) => {
      const incoming = Array.from(fileList || []);
      if (incoming.length === 0) return [];
      if (autoBuildOptions) {
        autoBuildAfterReadRef.current = autoBuildOptions;
      }
      setBackgroundParseTask({
        status: 'reading',
        fileName: incoming[0]?.name || '文档',
        stage: `正在读取 ${incoming.length} 份文件...`
      });
      try {
        const results = await parseMultipleStudyFiles(incoming, {
          onProgress: (info) => {
            setBackgroundParseTask({
              status: 'reading',
              fileName: info.fileName || incoming[0]?.name || '文档',
              page: info.page || null,
              totalPages: info.totalPages || null,
              stage: info.stage
            });
          }
        });

        const prevQueue = uploadDraftFilesRef.current || [];
        const existingNames = new Set(prevQueue.map((p) => `${p.fileName}::${p.charCount}`));
        const dedupedNew = results
          .map((r) => ({ ...r, charCount: r.text.length }))
          .filter((r) => !existingNames.has(`${r.fileName}::${r.charCount}`));
        const mergedQueue = [...prevQueue, ...dedupedNew];
        setUploadDraftFiles(mergedQueue);

        const pendingBuild = autoBuildAfterReadRef.current;
        autoBuildAfterReadRef.current = null;
        if (pendingBuild) {
          const extra = String(pendingBuild.extraText || '').trim();
          const docs = [
            ...(mergedQueue.length > 0 ? mergedQueue : results),
            ...(extra.length >= 15
              ? [{ fileName: '补充粘贴讲义.txt', text: extra, pageCount: null, encoding: 'utf-8' }]
              : [])
          ];
          setUploadDraftFiles([]);
          await createDocumentsBatch(docs, {
            ...pendingBuild,
            runInBackground: true
          });
        } else {
          setBackgroundParseTask(null);
          const totalPages = results.reduce((s, r) => s + (r.pageCount || 0), 0);
          const totalChars = results.reduce((s, r) => s + r.text.length, 0);
          showToast?.(
            results.length > 1
              ? `成功读取 ${results.length} 份文件（共 ${totalChars.toLocaleString()} 字${totalPages ? ` · ${totalPages} 页` : ''}）`
              : `成功读取《${results[0].fileName}》（${totalChars.toLocaleString()} 字${results[0].pageCount ? ` · ${results[0].pageCount} 页` : ''}）`,
            'success'
          );
        }
        return results;
      } catch (err) {
        autoBuildAfterReadRef.current = null;
        setBackgroundParseTask({
          status: 'error',
          stage: err.message || '文件解析失败'
        });
        showToast?.(err.message || '文件解析失败', 'error');
        return [];
      }
    },
    [createDocumentsBatch, setUploadDraftFiles, showToast]
  );

  const runOcrOnUploadDraftFile = useCallback(
    async (idx) => {
      const target = uploadDraftFiles[idx];
      if (!target?.rawFile) return false;
      setBackgroundParseTask({
        status: 'reading',
        fileName: target.fileName,
        stage: `正在后台执行全书扫描页 OCR 识图：《${target.fileName}》...`
      });
      try {
        const updated = await parseStudyFile(target.rawFile, {
          enableOcr: true,
          ocrMaxPages: Infinity,
          onProgress: (info) =>
            setBackgroundParseTask({
              status: 'reading',
              fileName: target.fileName,
              stage: info.stage
            })
        });
        setUploadDraftFiles((prev) =>
          prev.map((item, i) =>
            i === idx
              ? { ...updated, charCount: updated.text.length, orderMeta: item.orderMeta }
              : item
          )
        );
        setBackgroundParseTask(null);
        showToast?.(`已完成《${target.fileName}》扫描图片页 OCR 增强提取！`, 'success');
        return true;
      } catch (err) {
        setBackgroundParseTask(null);
        showToast?.(err.message || 'OCR 识图失败，已保留原有章节内容', 'error');
        return false;
      }
    },
    [setUploadDraftFiles, showToast, uploadDraftFiles]
  );

  const scheduleAutoBuildAfterRead = useCallback((buildOptions) => {
    autoBuildAfterReadRef.current = buildOptions;
  }, []);

  const dismissBackgroundParseTask = useCallback(() => {
    setBackgroundParseTask(null);
  }, []);

  const deleteDocumentById = useCallback(
    async (docId) => {
      await studyDB.deleteDocument(docId);
      let stats = await refreshDocStats();
      if (stats.length === 0) {
        await seedDemoDocument();
        stats = await refreshDocStats();
      }
      if (activeDoc?.id === docId) {
        await loadDocument(stats[0].id);
      }
      showToast?.('已移除该课程工作台及其本地记录', 'info');
    },
    [activeDoc?.id, loadDocument, refreshDocStats, seedDemoDocument, showToast]
  );

  const restoreDemoDocument = useCallback(async () => {
    await studyDB.deleteDocument(DEMO_DOC_ID);
    await seedDemoDocument();
    await refreshDocStats();
    await loadDocument(DEMO_DOC_ID);
    showToast?.('已恢复内置《水文学原理（第2版）》示范工作台', 'success');
  }, [loadDocument, refreshDocStats, seedDemoDocument, showToast]);

  // 一键切换当前文档所属专业学科并按新学科术语库与公式因子字典即时重析（无需重新上传文件）
  const changeDocumentDiscipline = useCallback(
    async (newDiscipline) => {
      if (!activeDoc || activeDoc.isDemo || !activeDoc.rawText) return false;
      const savedSourcePages = Array.isArray(activeDoc.sourceFiles)
        ? activeDoc.sourceFiles.reduce((sum, f) => sum + (f.pageCount || 0), 0)
        : activeDoc.coverageReport?.sourcePageCount || 0;
      const reAnalyzed = analyzeDocumentLocally({
        rawText: activeDoc.originalRawText || activeDoc.rawText,
        fileName: activeDoc.fileName || '',
        customTitle: cleanCourseDisplayTitle(activeDoc.title || ''),
        preferredDiscipline: newDiscipline || 'auto',
        sourcePageCount: savedSourcePages
      });

      const updatedDoc = {
        ...activeDoc,
        analyzerVersion: CURRENT_ANALYZER_SCHEMA_VERSION,
        title: reAnalyzed.docTitle,
        summary: reAnalyzed.summary,
        discipline: reAnalyzed.discipline,
        disciplineLocked: Boolean(newDiscipline && newDiscipline !== 'auto'),
        hasHydroSimulators: reAnalyzed.discipline === 'hydrology',
        aiPolished: false,
        rawText: reAnalyzed.cleanedText || activeDoc.rawText,
        coverageReport: reAnalyzed.coverageReport,
        chunks: reAnalyzed.chunks,
        outline: reAnalyzed.outline,
        keynotes: reAnalyzed.keynotes,
        practiceQuestions: reAnalyzed.practiceQuestions,
        updatedAt: Date.now()
      };
      await studyDB.saveDocument(updatedDoc);
      await studyDB.saveNodeDetailsBatch(updatedDoc.id, reAnalyzed.detailsWithEvidence);

      const nextDetails = {};
      for (const [nodeId, entry] of Object.entries(reAnalyzed.detailsWithEvidence)) {
        nextDetails[nodeId] = {
          ...entry.detail,
          sourceChunkIds: entry.sourceChunkIds,
          matchedTerms: entry.matchedTerms
        };
      }

      setActiveDoc(updatedDoc);
      setDetailsMap(nextDetails);
      const firstNodeId = updatedDoc.outline?.chapters?.[0]?.nodes?.[0]?.nodeId || null;
      setSelectedNodeId(firstNodeId);
      await refreshDocStats();

      const discLabel = getDisciplineMeta(reAnalyzed.discipline).name;
      showToast?.(`已切换为「${discLabel}」并重新解析知识点与公式因子！`, 'success');
      return true;
    },
    [activeDoc, refreshDocStats, showToast]
  );

  const getRelevantChunksForNode = useCallback(
    (nodeMeta) => {
      if (!activeDoc?.chunks?.length || !nodeMeta) {
        return { chunks: [], matchedTerms: [] };
      }
      const existing = detailsMap[nodeMeta.nodeId];
      if (existing?.sourceChunkIds?.length) {
        const byId = new Map(activeDoc.chunks.map((c) => [c.chunkId, c]));
        const found = existing.sourceChunkIds.map((id) => byId.get(id)).filter(Boolean);
        if (found.length > 0) {
          return {
            chunks: deduplicateAdjacentChunks(found),
            matchedTerms: existing.matchedTerms?.length
              ? existing.matchedTerms
              : nodeMeta.sourceKeywords || []
          };
        }
      }
      return retrieveRelevantChunks(activeDoc.chunks, nodeMeta, {
        topK: 4,
        maxChars: 7000,
        expandNeighbors: true
      });
    },
    [activeDoc, detailsMap]
  );

  // ==========================================================================
  // 本地优先 + 可选在线 AI 双引擎精修能力（零密钥亦可本地深度重析与变式换题！）
  // ==========================================================================

  const runLocalDeepRefresh = useCallback(
    async ({ onlyNodeId = null, onlyChapterId = null, onlyChapNum = null, updateKeynotes = true, updatePractice = true } = {}) => {
      if (!activeDoc?.rawText) {
        showToast?.('当前内置示范工作台已是完整精编状态，无需重复重析', 'info');
        return true;
      }
      const savedSourcePages = Array.isArray(activeDoc.sourceFiles)
        ? activeDoc.sourceFiles.reduce((sum, f) => sum + (f.pageCount || 0), 0)
        : activeDoc.coverageReport?.sourcePageCount || 0;
      await yieldToMainThread();
      const seed = (Date.now() % 89) + 1;
      const refreshed = analyzeDocumentLocally({
        rawText: activeDoc.originalRawText || activeDoc.rawText,
        fileName: activeDoc.fileName || '',
        customTitle: cleanCourseDisplayTitle(activeDoc.title || ''),
        preferredDiscipline: activeDoc.disciplineLocked ? activeDoc.discipline || 'auto' : 'auto',
        sourcePageCount: savedSourcePages,
        variantSeed: seed
      });

      // 1. 仅刷新单节
      if (onlyNodeId) {
        const entry = refreshed.detailsWithEvidence[onlyNodeId];
        if (!entry) return false;
        await studyDB.saveNodeDetail(
          activeDoc.id,
          onlyNodeId,
          entry.detail,
          entry.sourceChunkIds,
          entry.matchedTerms
        );
        setDetailsMap((prev) => ({
          ...prev,
          [onlyNodeId]: {
            ...entry.detail,
            sourceChunkIds: entry.sourceChunkIds,
            matchedTerms: entry.matchedTerms
          }
        }));
        return true;
      }

      // 2. 仅刷新单章小节讲义
      if (onlyChapterId) {
        const targetIds = new Set(
          allNodes.filter((n) => n.chapterId === onlyChapterId).map((n) => n.nodeId)
        );
        const patch = {};
        const batchEntries = {};
        for (const nid of targetIds) {
          const entry = refreshed.detailsWithEvidence[nid];
          if (!entry) continue;
          batchEntries[nid] = entry;
          patch[nid] = {
            ...entry.detail,
            sourceChunkIds: entry.sourceChunkIds,
            matchedTerms: entry.matchedTerms
          };
        }
        await studyDB.saveNodeDetailsBatch(activeDoc.id, batchEntries);
        setDetailsMap((prev) => ({ ...prev, ...patch }));
        return Object.keys(patch).length;
      }

      // 3. 仅刷新单章五题型练习
      if (Number.isFinite(onlyChapNum)) {
        const freshChapQs = refreshed.practiceQuestions.filter((q) => q.chap === onlyChapNum);
        const keptOthers = (activeDoc.practiceQuestions || []).filter((q) => q.chap !== onlyChapNum);
        const mergedQuestions = [...keptOthers, ...freshChapQs].sort((a, b) => a.chap - b.chap);
        const updatedDoc = {
          ...activeDoc,
          analyzerVersion: CURRENT_ANALYZER_SCHEMA_VERSION,
          practiceQuestions: mergedQuestions,
          updatedAt: Date.now()
        };
        await studyDB.saveDocument(updatedDoc);
        setActiveDoc(updatedDoc);
        await refreshDocStats();
        return freshChapQs.length;
      }

      // 4. 全量或重难点本地深度重析
      await studyDB.saveNodeDetailsBatch(activeDoc.id, refreshed.detailsWithEvidence);
      const nextDetails = {};
      for (const [nid, entry] of Object.entries(refreshed.detailsWithEvidence)) {
        nextDetails[nid] = {
          ...entry.detail,
          sourceChunkIds: entry.sourceChunkIds,
          matchedTerms: entry.matchedTerms
        };
      }
      const updatedDoc = {
        ...activeDoc,
        analyzerVersion: CURRENT_ANALYZER_SCHEMA_VERSION,
        title: refreshed.docTitle,
        summary: refreshed.summary,
        discipline: refreshed.discipline,
        hasHydroSimulators: refreshed.discipline === 'hydrology',
        rawText: refreshed.cleanedText || activeDoc.rawText,
        coverageReport: refreshed.coverageReport,
        chunks: refreshed.chunks,
        outline: refreshed.outline,
        keynotes: updateKeynotes ? refreshed.keynotes : activeDoc.keynotes,
        practiceQuestions: updatePractice ? refreshed.practiceQuestions : activeDoc.practiceQuestions,
        updatedAt: Date.now()
      };
      await studyDB.saveDocument(updatedDoc);
      setActiveDoc(updatedDoc);
      setDetailsMap(nextDetails);
      await refreshDocStats();
      return true;
    },
    [activeDoc, allNodes, refreshDocStats, showToast]
  );

  const polishSingleNodeWithAI = useCallback(
    async (nodeMeta) => {
      if (!activeDoc || !nodeMeta) return false;
      if (!hasConfiguredApiKey(apiConfig)) {
        setLoadingNodeId(nodeMeta.nodeId);
        try {
          const ok = await runLocalDeepRefresh({ onlyNodeId: nodeMeta.nodeId });
          if (ok) {
            showToast?.(`已完成「${nodeMeta.title}」本地智能重析与题库刷新！`, 'success');
          }
          return Boolean(ok);
        } finally {
          setLoadingNodeId(null);
        }
      }

      setLoadingNodeId(nodeMeta.nodeId);
      try {
        const retrieval = retrieveRelevantChunks(activeDoc.chunks || [], nodeMeta, {
          topK: 5,
          maxChars: 7500,
          expandNeighbors: true
        });
        const updated = await polishSectionWithAI({
          nodeMeta,
          currentDetail: detailsMap[nodeMeta.nodeId],
          relevantChunks: retrieval.chunks,
          discipline: activeDoc.discipline,
          apiConfig
        });

        const sourceChunkIds = retrieval.chunks.map((c) => c.chunkId);
        const matchedTerms = retrieval.matchedTerms.length
          ? retrieval.matchedTerms
          : nodeMeta.sourceKeywords || [];

        await studyDB.saveNodeDetail(
          activeDoc.id,
          nodeMeta.nodeId,
          updated,
          sourceChunkIds,
          matchedTerms
        );

        setDetailsMap((prev) => ({
          ...prev,
          [nodeMeta.nodeId]: { ...updated, sourceChunkIds, matchedTerms }
        }));
        showToast?.(`「${updated.title}」已完成 AI 深度精修！`, 'success');
        return true;
      } catch (err) {
        showToast?.(`AI 精修失败：${err.message}`, 'error');
        return false;
      } finally {
        setLoadingNodeId(null);
      }
    },
    [activeDoc, apiConfig, detailsMap, runLocalDeepRefresh, showToast]
  );

  const polishChapterNodesWithAI = useCallback(
    async (chapterId) => {
      if (!activeDoc) return false;
      if (!hasConfiguredApiKey(apiConfig)) {
        setAiTaskProgress({ completed: 0, total: 1, stage: '正在执行本章本地智能深度重析...' });
        try {
          const count = await runLocalDeepRefresh({ onlyChapterId: chapterId });
          if (count) {
            showToast?.(`本章小节已完成本地深度重析与规范公式核验！`, 'success');
          }
          return Boolean(count);
        } finally {
          setAiTaskProgress(null);
        }
      }
      const targetNodes = allNodes.filter((n) => n.chapterId === chapterId);
      if (targetNodes.length === 0) return false;

      const conn = resolveActiveConnection(apiConfig);
      const budgets = getTokenBudgets(conn.tokenMode);
      stopAiTaskRef.current = false;
      setAiTaskProgress({ completed: 0, total: targetNodes.length, stage: '正在智能打包本章小节...' });

      const preparedItems = targetNodes.map((node) => {
        const retrieval = retrieveRelevantChunks(activeDoc.chunks || [], node, {
          topK: 4,
          maxChars: budgets.sectionContextChars + 800,
          expandNeighbors: true
        });
        const rawCtx = deduplicateAdjacentChunks(retrieval.chunks)
          .map((ch, idx) => `[片段${idx + 1}${ch.pageHint ? ` ${ch.pageHint}` : ''}]\n${ch.text}`)
          .join('\n\n');
        return {
          nodeMeta: node,
          currentDetail: detailsMap[node.nodeId],
          relevantChunks: retrieval.chunks,
          matchedTerms: retrieval.matchedTerms,
          contextText: compactContextForLLM(rawCtx, budgets.sectionContextChars)
        };
      });

      const batches = packSectionBatches(preparedItems, conn.tokenMode);
      let okCount = 0;

      for (let bIdx = 0; bIdx < batches.length; bIdx++) {
        if (stopAiTaskRef.current) break;
        const batch = batches[bIdx];
        setAiTaskProgress({
          completed: okCount,
          total: targetNodes.length,
          stage: `正在合并精修第 ${bIdx + 1}/${batches.length} 批（${batch
            .map((x) => x.nodeMeta.title.slice(0, 12))
            .join(' / ')}）...`
        });

        try {
          const results = await polishSectionBatchWithAI({
            items: batch,
            discipline: activeDoc.discipline,
            apiConfig
          });
          for (let i = 0; i < results.length; i++) {
            const it = batch[i];
            const updated = results[i];
            if (!it || !updated) continue;
            const sourceChunkIds = it.relevantChunks.map((c) => c.chunkId);
            const matchedTerms = it.matchedTerms.length
              ? it.matchedTerms
              : it.nodeMeta.sourceKeywords || [];
            await studyDB.saveNodeDetail(
              activeDoc.id,
              it.nodeMeta.nodeId,
              updated,
              sourceChunkIds,
              matchedTerms
            );
            setDetailsMap((prev) => ({
              ...prev,
              [it.nodeMeta.nodeId]: { ...updated, sourceChunkIds, matchedTerms }
            }));
            okCount += 1;
          }
        } catch (err) {
          console.warn('Chapter batch polish fallback to single:', err);
          for (const it of batch) {
            if (stopAiTaskRef.current) break;
            const ok = await polishSingleNodeWithAI(it.nodeMeta);
            if (ok) okCount += 1;
          }
        }
      }

      setAiTaskProgress(null);
      if (okCount > 0) {
        const nextDoc = { ...activeDoc, aiPolished: true };
        await studyDB.saveDocument(nextDoc);
        setActiveDoc(nextDoc);
        await refreshDocStats();
        showToast?.(`本章 ${okCount} 个小节已全部由在线 AI 合并精修完成！`, 'success');
      }
      return okCount > 0;
    },
    [activeDoc, allNodes, apiConfig, detailsMap, polishSingleNodeWithAI, refreshDocStats, runLocalDeepRefresh, showToast]
  );

  const regenerateKeynotesWithAI = useCallback(async () => {
    if (!activeDoc) return false;
    if (!hasConfiguredApiKey(apiConfig)) {
      setAiTaskProgress({ completed: 0, total: 1, stage: '正在本地重新提炼各章重难点多维对比表...' });
      try {
        const ok = await runLocalDeepRefresh({ updateKeynotes: true, updatePractice: false });
        if (ok) {
          showToast?.('已本地重新提炼全书重难点多维对比表！', 'success');
        }
        return Boolean(ok);
      } finally {
        setAiTaskProgress(null);
      }
    }

    setAiTaskProgress({
      completed: 0,
      total: 1,
      stage: '正在跨章节深度提炼核心重难点多维对比表...'
    });
    try {
      const nextKeynotes = await generateKeynotesWithAI({
        docTitle: activeDoc.outline?.docTitle || activeDoc.title,
        outline: activeDoc.outline,
        detailsMap,
        chunks: activeDoc.chunks || [],
        discipline: activeDoc.discipline,
        apiConfig
      });
      const updatedDoc = { ...activeDoc, keynotes: nextKeynotes, aiPolished: true };
      await studyDB.saveDocument(updatedDoc);
      setActiveDoc(updatedDoc);
      await refreshDocStats();
      showToast?.(`成功提炼 ${nextKeynotes.length} 组重难点突破多维对比表！`, 'success');
      return true;
    } catch (err) {
      showToast?.(`重难点提炼失败：${err.message}`, 'error');
      return false;
    } finally {
      setAiTaskProgress(null);
    }
  }, [activeDoc, apiConfig, detailsMap, refreshDocStats, runLocalDeepRefresh, showToast]);

  const regenerateModulePracticeWithAI = useCallback(
    async (chapNum) => {
      if (!activeDoc) return false;
      const chapters = activeDoc.outline?.chapters || [];
      const targetChap =
        chapters.find((c, idx) => (c.chapNum || idx + 1) === chapNum) || chapters[0];
      if (!targetChap) return false;
      const resolvedChapNum = targetChap.chapNum || chapters.indexOf(targetChap) + 1;

      if (!hasConfiguredApiKey(apiConfig)) {
        setAiTaskProgress({
          completed: 0,
          total: 1,
          stage: `正在本地智能重命制第 ${resolvedChapNum} 章五大题型练习...`
        });
        try {
          const qCount = await runLocalDeepRefresh({ onlyChapNum: resolvedChapNum });
          if (qCount) {
            showToast?.(`第 ${resolvedChapNum} 章已本地智能换新 ${qCount} 道五题型练习！`, 'success');
          }
          return Boolean(qCount);
        } finally {
          setAiTaskProgress(null);
        }
      }

      setAiTaskProgress({
        completed: 0,
        total: 1,
        stage: `正在为「${targetChap.shortTitle || targetChap.chapterTitle}」命制五大题型专项练习...`
      });

      try {
        const newQuestions = await generateModulePracticeWithAI({
          chapter: targetChap,
          chapNum: resolvedChapNum,
          detailsMap,
          chunks: activeDoc.chunks || [],
          discipline: activeDoc.discipline,
          apiConfig
        });

        const keptOthers = (activeDoc.practiceQuestions || []).filter(
          (q) => q.chap !== resolvedChapNum
        );
        const mergedQuestions = [...keptOthers, ...newQuestions].sort((a, b) => a.chap - b.chap);
        const updatedDoc = {
          ...activeDoc,
          practiceQuestions: mergedQuestions,
          aiPolished: true
        };
        await studyDB.saveDocument(updatedDoc);
        setActiveDoc(updatedDoc);
        await refreshDocStats();
        showToast?.(
          `模块 ${resolvedChapNum} 已更新 ${newQuestions.length} 道纯中文五题型练习！`,
          'success'
        );
        return true;
      } catch (err) {
        showToast?.(`专项题生成失败：${err.message}`, 'error');
        return false;
      } finally {
        setAiTaskProgress(null);
      }
    },
    [activeDoc, apiConfig, detailsMap, refreshDocStats, runLocalDeepRefresh, showToast]
  );

  const runFullWorkbenchOptimization = useCallback(
    async (options = { polishSections: true, buildKeynotes: true, buildPractice: true }) => {
      if (!activeDoc) return false;
      if (!hasConfiguredApiKey(apiConfig)) {
        setAiTaskProgress({ completed: 0, total: 1, stage: '正在执行本地全工作台深度重整与题库焕新...' });
        try {
          const ok = await runLocalDeepRefresh({
            updateKeynotes: Boolean(options.buildKeynotes),
            updatePractice: Boolean(options.buildPractice)
          });
          if (ok) {
            showToast?.('已完成本地全工作台深度重整（章节去噪、公式补全与自然题库已更新）！', 'success');
          }
          return Boolean(ok);
        } finally {
          setAiTaskProgress(null);
        }
      }

      stopAiTaskRef.current = false;
      setAiTaskProgress({ completed: 0, total: 1, stage: '正在启动在线 AI 全工作台深度优化...' });

      try {
        const result = await optimizeFullWorkbenchWithAI({
          doc: activeDoc,
          detailsMap,
          options,
          apiConfig,
          shouldStop: () => stopAiTaskRef.current,
          onProgress: (p) => setAiTaskProgress(p),
          onSectionUpdated: async (node, det) => {
            await studyDB.saveNodeDetail(
              activeDoc.id,
              node.nodeId,
              det,
              det.sourceChunkIds || [],
              det.matchedTerms || []
            );
            setDetailsMap((prev) => ({ ...prev, [node.nodeId]: det }));
          }
        });

        const updatedDoc = {
          ...activeDoc,
          keynotes: result.keynotes,
          practiceQuestions: result.practiceQuestions,
          aiPolished: true
        };
        await studyDB.saveDocument(updatedDoc);
        setActiveDoc(updatedDoc);
        await refreshDocStats();

        if (stopAiTaskRef.current) {
          showToast?.('已暂停在线优化，已完成的部分已自动保存', 'info');
        } else {
          showToast?.('全工作台 AI 深度优化已完成！讲义、重难点对比与五题型已全面升级', 'success');
        }
        return true;
      } catch (err) {
        showToast?.(`工作台优化中断：${err.message}`, 'error');
        return false;
      } finally {
        setAiTaskProgress(null);
      }
    },
    [activeDoc, apiConfig, detailsMap, refreshDocStats, runLocalDeepRefresh, showToast]
  );

  const stopAiOptimization = useCallback(() => {
    stopAiTaskRef.current = true;
  }, []);

  // ==========================================================================
  // 五大题型专项练习进度与错题联动持久化
  // ==========================================================================

  const updatePracticeAnswer = useCallback(
    async (qId, patch) => {
      if (!activeDoc || !qId) return;
      let nextDoc = null;
      setActiveDoc((prev) => {
        if (!prev) return prev;
        const curAns = prev.practiceAnswers?.[qId] || {};
        const nextItem = typeof patch === 'function' ? patch(curAns) : { ...curAns, ...patch };
        nextDoc = {
          ...prev,
          practiceAnswers: {
            ...(prev.practiceAnswers || {}),
            [qId]: nextItem
          }
        };
        return nextDoc;
      });
      if (nextDoc) {
        await studyDB.saveDocument(nextDoc);
      }
    },
    [activeDoc]
  );

  const resetWrongPracticeAnswers = useCallback(async () => {
    if (!activeDoc) return 0;
    const currentAnswers = activeDoc.practiceAnswers || {};
    const nextAnswers = {};
    let clearedCount = 0;

    for (const [qId, state] of Object.entries(currentAnswers)) {
      if (state.done && state.ok === false) {
        clearedCount += 1;
      } else {
        nextAnswers[qId] = state;
      }
    }

    if (clearedCount > 0) {
      const nextDoc = { ...activeDoc, practiceAnswers: nextAnswers };
      setActiveDoc(nextDoc);
      await studyDB.saveDocument(nextDoc);
      showToast?.(`已重置 ${clearedCount} 道错题作答记录，现在可重新作答巩固`, 'info');
    }
    return clearedCount;
  }, [activeDoc, showToast]);

  // 兼容旧单节按需生成与批量生成接口
  const generateNodeDetail = useCallback(
    async (nodeMeta, forceRegenerate = false) => {
      if (!activeDoc || !nodeMeta) return false;
      if (!forceRegenerate && detailsMap[nodeMeta.nodeId]) return true;
      if (hasConfiguredApiKey(apiConfig)) {
        return polishSingleNodeWithAI(nodeMeta);
      }

      setLoadingNodeId(nodeMeta.nodeId);
      try {
        const retrieval = retrieveRelevantChunks(activeDoc.chunks || [], nodeMeta, {
          topK: 5,
          maxChars: 8000,
          expandNeighbors: true
        });
        const detail = await generateNodeDetailWithChunks({
          nodeMeta,
          relevantChunks: retrieval.chunks,
          outline: activeDoc.outline,
          apiConfig
        });
        const sourceChunkIds = retrieval.chunks.map((c) => c.chunkId);
        await studyDB.saveNodeDetail(activeDoc.id, nodeMeta.nodeId, detail, sourceChunkIds, nodeMeta.sourceKeywords || []);
        setDetailsMap((prev) => ({ ...prev, [nodeMeta.nodeId]: { ...detail, sourceChunkIds } }));
        return true;
      } catch (err) {
        showToast?.(`生成失败：${err.message}`, 'error');
        return false;
      } finally {
        setLoadingNodeId(null);
      }
    },
    [activeDoc, apiConfig, detailsMap, polishSingleNodeWithAI, showToast]
  );

  const batchGenerateAll = useCallback(async () => {
    await runFullWorkbenchOptimization({
      polishSections: true,
      buildKeynotes: false,
      buildPractice: false
    });
  }, [runFullWorkbenchOptimization]);

  const stopBatchGenerate = useCallback(() => {
    stopBatchRef.current = true;
    stopAiTaskRef.current = true;
  }, []);

  const updateNodeProgress = useCallback(
    async (nodeId, updater) => {
      if (!activeDoc || !nodeId) return;
      let nextRecord = null;
      setProgressMap((prev) => {
        const cur = prev[nodeId] || {
          mastered: false,
          quizState: {
            mcqAnswers: {},
            mcqSubmitted: false,
            shortText: '',
            shortSubmitted: false
          },
          aiGrade: null
        };
        nextRecord = typeof updater === 'function' ? updater(cur) : { ...cur, ...updater };
        return { ...prev, [nodeId]: nextRecord };
      });
      if (nextRecord) {
        await studyDB.saveStudyProgress(activeDoc.id, nodeId, nextRecord);
        await refreshDocStats();
      }
    },
    [activeDoc, refreshDocStats]
  );

  const saveTutorMessages = useCallback(
    async (nodeId, messages) => {
      if (!activeDoc || !nodeId) return;
      setTutorChatsMap((prev) => ({ ...prev, [nodeId]: messages }));
      await studyDB.saveTutorChat(activeDoc.id, nodeId, messages);
    },
    [activeDoc]
  );

  const upsertWrongItem = useCallback(
    async ({
      sourceId,
      nodeId,
      nodeTitle,
      chapterTitle,
      type,
      sourceQuestion,
      userWrongData
    }) => {
      if (!activeDoc || !sourceId) return null;
      const itemId = `${activeDoc.id}::${sourceId}`;
      const existing = wrongItems.find((w) => w.id === itemId);

      const record = existing
        ? {
            ...existing,
            userWrongData,
            status: 'unresolved',
            wrongCount: (existing.wrongCount || 1) + 1,
            updatedAt: Date.now()
          }
        : {
            id: itemId,
            docId: activeDoc.id,
            sourceId,
            nodeId,
            nodeTitle,
            chapterTitle: chapterTitle || '',
            type,
            sourceQuestion,
            userWrongData,
            variants: [],
            status: 'unresolved',
            wrongCount: 1,
            createdAt: Date.now(),
            updatedAt: Date.now()
          };

      await studyDB.saveWrongItem(record);
      setWrongItems((prev) => {
        const rest = prev.filter((w) => w.id !== itemId);
        return [record, ...rest];
      });
      await refreshDocStats();
      return record;
    },
    [activeDoc, refreshDocStats, wrongItems]
  );

  const updateWrongItem = useCallback(
    async (updatedItem) => {
      const saved = await studyDB.saveWrongItem(updatedItem);
      setWrongItems((prev) => prev.map((w) => (w.id === saved.id ? saved : w)));
      await refreshDocStats();
      return saved;
    },
    [refreshDocStats]
  );

  const removeWrongItem = useCallback(
    async (itemId) => {
      await studyDB.deleteWrongItem(itemId);
      setWrongItems((prev) => prev.filter((w) => w.id !== itemId));
      await refreshDocStats();
    },
    [refreshDocStats]
  );

  const saveExamRecord = useCallback(async (exam) => {
    const saved = await studyDB.saveExam(exam);
    setExams((prev) => {
      const exists = prev.some((e) => e.id === saved.id);
      if (exists) return prev.map((e) => (e.id === saved.id ? saved : e));
      return [saved, ...prev];
    });
    return saved;
  }, []);

  const removeExamRecord = useCallback(async (examId) => {
    await studyDB.deleteExam(examId);
    setExams((prev) => prev.filter((e) => e.id !== examId));
  }, []);

  const totalNodesCount = allNodes.length;
  const masteredCount = allNodes.filter((n) => progressMap[n.nodeId]?.mastered).length;
  const progressPercent =
    totalNodesCount > 0 ? Math.round((masteredCount / totalNodesCount) * 100) : 0;

  // 统计专项题完成情况与错题数
  const practiceStats = useMemo(() => {
    const practiceQuestions = activeDoc?.practiceQuestions || [];
    const practiceAnswers = activeDoc?.practiceAnswers || {};
    let doneCount = 0;
    let objDone = 0;
    let objCorrect = 0;
    let wrongPracticeCount = 0;

    for (const q of practiceQuestions) {
      const st = practiceAnswers[q.id];
      if (!st?.done) continue;
      doneCount += 1;
      if (q.type === 'choice' || q.type === 'blank') {
        objDone += 1;
        if (st.ok) objCorrect += 1;
        else wrongPracticeCount += 1;
      } else if (st.ok === false) {
        wrongPracticeCount += 1;
      }
    }
    const objAccuracy = objDone > 0 ? Math.round((objCorrect / objDone) * 100) : null;
    return {
      total: practiceQuestions.length,
      doneCount,
      objDone,
      objCorrect,
      objAccuracy,
      wrongPracticeCount
    };
  }, [activeDoc]);

  const unresolvedWrongCount = Math.max(
    wrongItems.filter((w) => w.status !== 'mastered').length,
    practiceStats.wrongPracticeCount
  );

  return {
    initializing,
    docStats,
    activeDoc,
    allNodes,
    selectedNodeId,
    setSelectedNodeId,
    currentNodeMeta,
    detailsMap,
    progressMap,
    tutorChatsMap,
    wrongItems,
    exams,
    apiConfig,
    saveApiConfig,
    isParsingOutline,
    parseStatusText,
    loadingNodeId,
    batchProgress,
    aiTaskProgress,
    uploadDraftFiles,
    setUploadDraftFiles,
    backgroundParseTask,
    totalNodesCount,
    masteredCount,
    progressPercent,
    practiceStats,
    unresolvedWrongCount,
    loadDocument,
    createDocumentFromText,
    createDocumentsBatch,
    ingestUploadFiles,
    runOcrOnUploadDraftFile,
    scheduleAutoBuildAfterRead,
    dismissBackgroundParseTask,
    runLocalDeepRefresh,
    deleteDocumentById,
    restoreDemoDocument,
    changeDocumentDiscipline,
    getRelevantChunksForNode,
    generateNodeDetail,
    batchGenerateAll,
    stopBatchGenerate,
    polishSingleNodeWithAI,
    polishChapterNodesWithAI,
    regenerateKeynotesWithAI,
    regenerateModulePracticeWithAI,
    runFullWorkbenchOptimization,
    stopAiOptimization,
    updatePracticeAnswer,
    resetWrongPracticeAnswers,
    updateNodeProgress,
    saveTutorMessages,
    upsertWrongItem,
    updateWrongItem,
    removeWrongItem,
    saveExamRecord,
    removeExamRecord
  };
}
