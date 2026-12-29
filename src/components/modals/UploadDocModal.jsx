import React, { useState, useMemo, useCallback } from 'react';
import {
  FileUp,
  Upload,
  Loader2,
  Sparkles,
  X,
  Layers,
  Wifi,
  Trash2,
  ArrowUp,
  ArrowDown,
  FileText,
  BookOpen,
  ClipboardPaste,
  Copy,
  Check,
  Minimize2
} from 'lucide-react';
import { mergeParsedDocuments } from '../../services/fileParser';
import { chunkDocument } from '../../utils/chunker';
import { hasConfiguredApiKey } from '../../services/ai';
import { resolveActiveConnection } from '../../data/aiProviders';
import {
  DISCIPLINE_LIST,
  detectEngineeringDiscipline,
  getDisciplineMeta
} from '../../utils/engineeringGlossary';

function copyTextWithFallback(text) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve, reject) => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      resolve();
    } catch (err) {
      reject(err);
    }
  });
}

export default function UploadDocModal({
  apiConfig,
  uploadDraftFiles = [],
  setUploadDraftFiles,
  backgroundParseTask,
  onIngestFiles,
  onRunOcrOnFile,
  onScheduleAutoBuild,
  isParsingOutline,
  parseStatusText,
  onSubmitText,
  onSubmitBatch,
  onOpenSettings,
  onClose,
  showToast
}) {
  const parsedFiles = uploadDraftFiles;
  const [batchMode, setBatchMode] = useState('merge'); // 'merge' | 'separate'
  const [inputText, setInputText] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [preferredDiscipline, setPreferredDiscipline] = useState('auto');
  const [dragActive, setDragActive] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);

  const apiReady = hasConfiguredApiKey(apiConfig);
  const conn = resolveActiveConnection(apiConfig);
  const [autoAiPolish, setAutoAiPolish] = useState(apiReady);

  const isReadingFile = backgroundParseTask?.status === 'reading';
  const isBuildingInBg = backgroundParseTask?.status === 'building';
  const readProgressMsg = isReadingFile ? backgroundParseTask?.stage : '';

  const combinedCorpusInfo = useMemo(() => {
    const extraText = inputText.trim();
    if (parsedFiles.length === 0 && extraText.length < 30) return null;

    if (parsedFiles.length > 1 && batchMode === 'separate') {
      const totalChars =
        parsedFiles.reduce((s, f) => s + f.text.length, 0) + extraText.length;
      const detectedList = parsedFiles.map((f) => {
        const dId =
          preferredDiscipline !== 'auto'
            ? preferredDiscipline
            : detectEngineeringDiscipline(f.text, f.fileName);
        return getDisciplineMeta(dId).shortName;
      });
      return {
        mode: 'separate',
        fileCount: parsedFiles.length,
        totalChars,
        disciplinesSummary: Array.from(new Set(detectedList)).join('、')
      };
    }

    const docsToMerge = [
      ...parsedFiles,
      ...(extraText.length >= 15
        ? [{ fileName: '补充粘贴讲义.txt', text: extraText, pageCount: null }]
        : [])
    ];
    const merged = mergeParsedDocuments(docsToMerge);
    const isTextbookScale = merged.mergedText.length >= 60000;
    const chunks = chunkDocument(merged.mergedText, {
      chunkSize: isTextbookScale ? 1350 : 920,
      overlap: 120
    });
    const detectedId =
      preferredDiscipline !== 'auto'
        ? preferredDiscipline
        : detectEngineeringDiscipline(
            merged.mergedText,
            `${customTitle} ${parsedFiles.map((f) => f.fileName).join(' ')}`
          );

    return {
      mode: 'merge',
      fileCount: docsToMerge.length,
      totalPages: merged.totalPages,
      totalChars: merged.mergedText.length,
      chunkCount: chunks.length,
      isTextbookScale,
      detectedMeta: getDisciplineMeta(detectedId)
    };
  }, [batchMode, customTitle, inputText, parsedFiles, preferredDiscipline]);

  const ingestFiles = useCallback(
    async (fileList) => {
      const incoming = Array.from(fileList || []);
      if (incoming.length === 0 || !onIngestFiles) return;
      const wasEmpty = parsedFiles.length === 0;
      const results = await onIngestFiles(incoming);
      if (!customTitle && wasEmpty && results.length === 1) {
        setCustomTitle(
          results[0].fileName.replace(
            /\.(pdf|docx|pptx|md|markdown|txt|csv|png|jpe?g|webp|bmp)$/i,
            ''
          )
        );
      }
    },
    [customTitle, onIngestFiles, parsedFiles.length]
  );

  const handleFileChange = async (e) => {
    await ingestFiles(e.target.files);
    e.target.value = '';
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer?.files?.length) {
      await ingestFiles(e.dataTransfer.files);
    }
  };

  // 支持直接 Ctrl+V / Cmd+V 粘贴剪贴板文件、教材截图或文字内容
  const handleContainerPaste = useCallback(
    async (e) => {
      const cb = e.clipboardData;
      if (!cb) return;

      const pastedFiles = [];
      if (cb.items && cb.items.length > 0) {
        for (const item of Array.from(cb.items)) {
          if (item.kind === 'file') {
            const raw = item.getAsFile();
            if (raw) {
              const isGenericImg = /^image\.(png|jpe?g|webp|bmp)$/i.test(raw.name || '');
              if (isGenericImg || !raw.name) {
                const ext = (raw.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
                const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
                pastedFiles.push(
                  new File([raw], `剪贴板截图_${stamp}.${ext}`, { type: raw.type })
                );
              } else {
                pastedFiles.push(raw);
              }
            }
          }
        }
      } else if (cb.files?.length > 0) {
        pastedFiles.push(...Array.from(cb.files));
      }

      if (pastedFiles.length > 0) {
        e.preventDefault();
        await ingestFiles(pastedFiles);
        return;
      }

      // 若焦点不在输入框/文本框内，将剪贴板纯文本自动追加到讲义粘贴框
      const tag = e.target?.tagName?.toLowerCase();
      if (tag !== 'textarea' && tag !== 'input') {
        const txt = cb.getData('text/plain');
        if (txt && txt.trim()) {
          e.preventDefault();
          setInputText((prev) => (prev.trim() ? `${prev}\n\n${txt.trim()}` : txt.trim()));
          showToast?.(`已从剪贴板粘贴 ${txt.trim().length.toLocaleString()} 字文本`, 'success');
        }
      }
    },
    [ingestFiles, showToast]
  );

  // 点击按钮主动读取系统剪贴板（支持图片截图与文本）
  const handleClipboardReadButton = async () => {
    try {
      if (navigator.clipboard?.read) {
        const items = await navigator.clipboard.read();
        const imgFiles = [];
        let plainText = '';
        for (const item of items) {
          const imgType = item.types.find((t) => t.startsWith('image/'));
          if (imgType) {
            const blob = await item.getType(imgType);
            const ext = (imgType.split('/')[1] || 'png').replace('jpeg', 'jpg');
            const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
            imgFiles.push(
              new File([blob], `剪贴板截图_${stamp}.${ext}`, { type: imgType })
            );
          } else if (item.types.includes('text/plain')) {
            const blob = await item.getType('text/plain');
            plainText += `${await blob.text()}\n`;
          }
        }
        if (imgFiles.length > 0) {
          await ingestFiles(imgFiles);
          return;
        }
        if (plainText.trim()) {
          setInputText((prev) =>
            prev.trim() ? `${prev}\n\n${plainText.trim()}` : plainText.trim()
          );
          showToast?.(
            `已粘贴剪贴板文本（${plainText.trim().length.toLocaleString()} 字）`,
            'success'
          );
          return;
        }
      }
      if (navigator.clipboard?.readText) {
        const txt = await navigator.clipboard.readText();
        if (txt && txt.trim()) {
          setInputText((prev) => (prev.trim() ? `${prev}\n\n${txt.trim()}` : txt.trim()));
          showToast?.(`已粘贴剪贴板文本（${txt.trim().length.toLocaleString()} 字）`, 'success');
          return;
        }
      }
      showToast?.('剪贴板暂无内容，也可直接按 Ctrl+V / Cmd+V 粘贴文件、截图或文字', 'info');
    } catch {
      showToast?.('请直接按快捷键 Ctrl+V（Mac 按 Cmd+V）粘贴文件、截图或讲义文本', 'info');
    }
  };

  const handleCopyParsedText = async (idx) => {
    const target = parsedFiles[idx];
    if (!target?.text) return;
    try {
      await copyTextWithFallback(target.text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 2000);
      showToast?.(
        `已复制《${target.fileName}》解析文本（${target.text.length.toLocaleString()} 字）`,
        'success'
      );
    } catch {
      showToast?.('复制失败，请手动选中文本复制', 'error');
    }
  };

  const moveFile = (idx, delta) => {
    setUploadDraftFiles?.((prev) => {
      const next = [...prev];
      const target = idx + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const removeFile = (idx) => {
    setUploadDraftFiles?.((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleRunOcrOnFile = async (idx) => {
    if (isReadingFile || !onRunOcrOnFile) return;
    await onRunOcrOnFile(idx);
  };

  // 文件读取中点击「转入后台自动建库」：关闭弹窗，读取完毕自动在后台完成工作台构建
  const handleContinueInBackground = () => {
    if (isReadingFile) {
      onScheduleAutoBuild?.({
        batchMode: parsedFiles.length > 1 ? batchMode : 'merge',
        customTitle,
        preferredDiscipline,
        autoAiPolish: apiReady && autoAiPolish,
        extraText: inputText.trim()
      });
      showToast?.(
        '已转入后台全速解析并自动建库，您可自由切换任意界面，完成后将在顶部提醒！',
        'info'
      );
      onClose();
      return;
    }
    handleConfirm({ runInBackground: true });
  };

  const handleConfirm = async ({ runInBackground = false } = {}) => {
    const extraText = inputText.trim();
    if (parsedFiles.length > 0 && onSubmitBatch) {
      const docs = [
        ...parsedFiles,
        ...(extraText.length >= 15
          ? [
              {
                fileName: '补充粘贴讲义.txt',
                text: extraText,
                pageCount: null,
                encoding: 'utf-8'
              }
            ]
          : [])
      ];
      setUploadDraftFiles?.([]);
      if (runInBackground) {
        onSubmitBatch(docs, {
          batchMode: docs.length > 1 ? batchMode : 'merge',
          customTitle,
          preferredDiscipline,
          autoAiPolish: apiReady && autoAiPolish,
          runInBackground: true
        });
        showToast?.('已在后台启动工作台构建，可自由浏览其他页面！', 'info');
        onClose();
        return;
      }
      const ok = await onSubmitBatch(docs, {
        batchMode: docs.length > 1 ? batchMode : 'merge',
        customTitle,
        preferredDiscipline,
        autoAiPolish: apiReady && autoAiPolish
      });
      if (ok) onClose();
      return;
    }

    if (runInBackground) {
      onSubmitText(extraText, '', {
        customTitle,
        preferredDiscipline,
        autoAiPolish: apiReady && autoAiPolish,
        runInBackground: true
      });
      showToast?.('已在后台启动工作台构建，可自由浏览其他页面！', 'info');
      onClose();
      return;
    }

    const ok = await onSubmitText(extraText, '', {
      customTitle,
      preferredDiscipline,
      autoAiPolish: apiReady && autoAiPolish
    });
    if (ok) onClose();
  };

  const canSubmit =
    !isParsingOutline &&
    !isBuildingInBg &&
    !isReadingFile &&
    (parsedFiles.length > 0 || inputText.trim().length >= 30);

  return (
    <div
      onPaste={handleContainerPaste}
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 no-print"
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] animate-slide-up">
        {/* 头部 */}
        <div className="px-6 py-4 bg-white border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1b4965] text-white flex items-center justify-center shrink-0">
              <FileUp className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900">
                导入教材 / 讲义 / 剪贴板粘贴构建复习工作台
              </h3>
              <p className="text-xs text-slate-500">
                支持 PDF / Word / PPT / 图片截图及 Ctrl+V 直接粘贴 · 大文件可转入后台持续解析不中断
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            title={isReadingFile ? '隐藏弹窗（后台继续解析，不中断进度）' : '关闭'}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 主体 */}
        <div className="p-6 space-y-4 overflow-y-auto">
          {/* 拖拽与多文件选择区 */}
          <div className="space-y-2">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center border-2 border-dashed rounded-2xl px-6 py-5 cursor-pointer transition ${
                dragActive
                  ? 'border-[#1b4965] bg-[#eaf2f8]/60'
                  : 'border-slate-200 hover:border-[#1b4965] bg-slate-50/70'
              }`}
            >
              <input
                type="file"
                multiple
                accept=".pdf,.docx,.pptx,.md,.markdown,.txt,.csv,.png,.jpg,.jpeg,.webp,.bmp"
                onChange={handleFileChange}
                className="hidden"
              />
              {isReadingFile ? (
                <>
                  <Loader2 className="w-6 h-6 animate-spin text-[#1b4965] mb-1.5" />
                  <span className="text-sm font-bold text-[#1b4965] text-center">
                    {readProgressMsg || '正在高速解析文档...'}
                  </span>
                  <span className="text-xs text-slate-500 mt-1 text-center">
                    可点击右下角「转入后台自动建库」自由切换界面，解析全速持续运行
                  </span>
                </>
              ) : (
                <>
                  <Upload className="w-6 h-6 text-[#1b4965] mb-1.5" />
                  <span className="text-sm font-bold text-slate-800 text-center">
                    {parsedFiles.length > 0
                      ? '点击、拖拽或按 Ctrl+V 继续追加更多文件 / 截图'
                      : '点击选择、拖拽多个文件，或直接按 Ctrl+V 粘贴文件与截图'}
                  </span>
                  <span className="text-xs text-slate-500 mt-1 text-center">
                    兼容文字版与扫描版教材 PDF、Word、PPT、题图截图 · 自动清洗乱码并剔除课后裸习题
                  </span>
                </>
              )}
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-500">
                支持复制粘贴：可直接粘贴剪贴板中的 PDF/Office 文件、教材截图或章节文字
              </span>
              <button
                type="button"
                onClick={handleClipboardReadButton}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:border-[#1b4965] text-[#1b4965] font-semibold transition cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>从剪贴板粘贴</span>
              </button>
            </div>
          </div>

          {/* 已加载多文件队列卡片（支持一键复制解析出的全文） */}
          {parsedFiles.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#1b4965]" />
                  <span>已解析文档队列（{parsedFiles.length} 份 · 支持一键复制文本）</span>
                </span>
                {parsedFiles.length >= 1 && (
                  <button
                    type="button"
                    onClick={() => setUploadDraftFiles?.([])}
                    className="text-xs text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    清空列表
                  </button>
                )}
              </div>

              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                {parsedFiles.map((f, idx) => (
                  <div
                    key={`${f.fileName}-${idx}`}
                    className="bg-white rounded-lg border border-slate-200/80 px-3 py-2 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-3.5 h-3.5 text-[#1b4965] shrink-0" />
                        <span className="font-semibold text-slate-800 truncate max-w-[175px] sm:max-w-[250px]">
                          {f.fileName}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[11px] shrink-0 tabular-nums">
                          {f.pageCount ? `${f.pageCount}页 · ` : ''}
                          {(f.text.length / 1000).toFixed(1)}k字
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyParsedText(idx)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 hover:border-[#1b4965] text-slate-600 hover:text-[#1b4965] text-[11px] font-medium cursor-pointer"
                          title="复制已解析出的纯文本内容"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-700">已复制</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>复制文本</span>
                            </>
                          )}
                        </button>
                        {parsedFiles.length > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={() => moveFile(idx, -1)}
                              disabled={idx === 0}
                              className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 text-slate-500 cursor-pointer"
                              title="上移顺序"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveFile(idx, 1)}
                              disabled={idx === parsedFiles.length - 1}
                              className="p-1 rounded hover:bg-slate-100 disabled:opacity-30 text-slate-500 cursor-pointer"
                              title="下移顺序"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => removeFile(idx)}
                          className="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="移除此文件"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {(f.isScannedBook ||
                      f.ocrPageCount > 0 ||
                      (f.unreadablePages && f.unreadablePages.length > 0)) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px] text-amber-800 bg-amber-50/70 px-2.5 py-1.5 rounded-md">
                        <span>
                          {f.ocrPageCount > 0
                            ? `已完成 ${f.ocrPageCount} 页扫描图片并行 OCR 识图${
                                f.textLayerPageCount > 0
                                  ? ` + ${f.textLayerPageCount} 页原生文字层提取`
                                  : ''
                              }`
                            : '检测到图片页/扫描版文档（已按目录提取章节骨架）'}
                          {f.unreadablePages?.length > 0
                            ? ` · 尚有 ${f.unreadablePages.length} 页图片待深度识图`
                            : ''}
                        </span>
                        {(!f.ocrApplied || f.unreadablePages?.length > 0) && f.rawFile && (
                          <button
                            type="button"
                            disabled={isReadingFile}
                            onClick={() => handleRunOcrOnFile(idx)}
                            className="px-2 py-0.5 rounded bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100 transition cursor-pointer shrink-0"
                          >
                            全书逐页 OCR 识图
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* 多文档处理方式选择 */}
              {parsedFiles.length >= 2 && (
                <div className="pt-2 border-t border-slate-200/70 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setBatchMode('merge')}
                    className={`p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                      batchMode === 'merge'
                        ? 'border-[#1b4965] bg-[#eaf2f8]/70 text-[#1b4965]'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-bold">合并为同一门课程总工作台（推荐）</div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      自动按章节序排布融合，适合多章课件 + 复习提纲合集
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBatchMode('separate')}
                    className={`p-2.5 rounded-xl border text-left text-xs transition cursor-pointer ${
                      batchMode === 'separate'
                        ? 'border-[#1b4965] bg-[#eaf2f8]/70 text-[#1b4965]'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-bold">分别生成 {parsedFiles.length} 门独立课程</div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      每份文档各自识别工科专业并独立建库，互不串味
                    </div>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 标题与工科专业选择 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                课程工作台名称（选填，留空自动提取）
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                disabled={parsedFiles.length > 1 && batchMode === 'separate'}
                placeholder={
                  parsedFiles.length > 1 && batchMode === 'separate'
                    ? '独立建课模式下自动按各文件名命名'
                    : '例如：《水利工程经济》期末复习工作台'
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#1b4965] disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                所属工科专业（默认自动识别）
              </label>
              <select
                value={preferredDiscipline}
                onChange={(e) => setPreferredDiscipline(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#1b4965]"
              >
                {DISCIPLINE_LIST.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 补充文本粘贴区 */}
          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label className="text-xs font-semibold text-slate-700">
                {parsedFiles.length > 0 ? '补充重点提纲或讲义文本（选填）' : '或直接粘贴教材 / 讲义文本'}
              </label>
              <div className="flex items-center gap-2">
                {inputText.length > 0 && (
                  <>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {inputText.length.toLocaleString()} 字
                    </span>
                    <button
                      type="button"
                      onClick={() => copyTextWithFallback(inputText).then(() => showToast?.('已复制文本框内容', 'success'))}
                      className="text-xs text-[#1b4965] hover:underline cursor-pointer"
                    >
                      复制
                    </button>
                    <button
                      type="button"
                      onClick={() => setInputText('')}
                      className="text-xs text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      清空
                    </button>
                  </>
                )}
              </div>
            </div>
            <textarea
              rows={parsedFiles.length > 0 ? 3 : 5}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="可直接 Ctrl+V 粘贴任意课程讲义、教材章节或老师划重点内容..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white p-3 text-sm focus:outline-none focus:border-[#1b4965]"
            />
          </div>

          {/* 本地优先引擎 + 可选在线 AI 联动开关 */}
          <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            {apiReady ? (
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={autoAiPolish}
                  onChange={(e) => setAutoAiPolish(e.target.checked)}
                  className="w-4 h-4 accent-[#1b4965]"
                />
                <span>
                  已连接 <strong>{conn.shortName}</strong>：本地秒建库后自动调用 AI 扩写（大教材将在后台逐章精修，不阻塞使用）
                </span>
              </label>
            ) : (
              <div className="flex items-center justify-between w-full gap-2">
                <span className="text-slate-600">
                  <strong>全功能本地离线引擎已就绪</strong>（分章解析、出题、批改、检索问答均可零密钥本地运行）；可选连接外部 AI。
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:border-[#1b4965] text-[#1b4965] font-semibold shrink-0 cursor-pointer inline-flex items-center gap-1"
                >
                  <Wifi className="w-3 h-3" />
                  <span>可选连接 AI</span>
                </button>
              </div>
            )}
          </div>

          {/* 实时分析规模与学科预览提示 */}
          {combinedCorpusInfo && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200 flex items-center gap-2 text-xs text-emerald-900">
              <Layers className="w-4 h-4 text-[#2d6a4f] shrink-0" />
              {combinedCorpusInfo.mode === 'separate' ? (
                <span>
                  将一次性独立构建 <strong>{combinedCorpusInfo.fileCount} 门课程工作台</strong>（总计{' '}
                  {combinedCorpusInfo.totalChars.toLocaleString()} 字，识别涉及专业：
                  <strong>{combinedCorpusInfo.disciplinesSummary}</strong>）。
                </span>
              ) : (
                <span>
                  识别学科：<strong>{combinedCorpusInfo.detectedMeta.name}</strong> ｜ 共{' '}
                  <strong>{combinedCorpusInfo.totalChars.toLocaleString()} 字</strong>
                  {combinedCorpusInfo.totalPages ? `（${combinedCorpusInfo.totalPages} 页）` : ''}，切分为{' '}
                  <strong>{combinedCorpusInfo.chunkCount}</strong> 个知识单元
                  {combinedCorpusInfo.isTextbookScale
                    ? ' · 已启用「整本大教材按章精析模式（支持后台静默构建）」'
                    : ''}
                  。
                </span>
              )}
            </div>
          )}
        </div>

        {/* 底部按钮栏 */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-slate-500 truncate max-w-[240px] sm:max-w-[280px]">
            {isParsingOutline
              ? parseStatusText || '正在按章提炼知识讲义与配套题库...'
              : isReadingFile
              ? readProgressMsg || '正在持续读取解析文件...'
              : '支持后台持续解析 · 本地全功能零依赖运行'}
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onClose}
              disabled={isParsingOutline}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
            >
              {isReadingFile ? '隐藏窗口' : '取消'}
            </button>

            {(isReadingFile || canSubmit) && (
              <button
                type="button"
                onClick={handleContinueInBackground}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-[#1b4965]/30 bg-[#eaf2f8] hover:bg-[#d8e8f4] text-[#1b4965] text-xs font-bold transition cursor-pointer"
                title="关闭此弹窗，在后台全速完成解析与工作台生成，切换任何界面都不中断"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>{isReadingFile ? '转入后台自动建库' : '后台构建'}</span>
              </button>
            )}

            <button
              onClick={() => handleConfirm({ runInBackground: false })}
              disabled={!canSubmit}
              className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 rounded-xl bg-[#1b4965] hover:bg-[#13354b] disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer"
            >
              {isParsingOutline ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>正在分析构建...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>
                    {parsedFiles.length > 1 && batchMode === 'separate'
                      ? `批量生成 ${parsedFiles.length} 门工作台`
                      : '开始分析并生成工作台'}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
