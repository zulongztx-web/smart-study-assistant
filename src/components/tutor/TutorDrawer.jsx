import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Send,
  Square,
  Trash2,
  Sparkles,
  FileSearch,
  AlertCircle,
  BookOpen,
  Bot
} from 'lucide-react';
import RichContent from '../common/RichContent';
import { streamTutorAnswer } from '../../services/ai';

/**
 * 上下文感知的「随堂追问」苏格拉底式 AI 导师抽屉（支持 SSE 流式输出 + Markdown/KaTeX + 多轮持久化）
 */
export default function TutorDrawer({
  open,
  activeDoc,
  nodeMeta,
  detail,
  sourceChunks,
  nodeWrongItems,
  messages,
  pendingPrompt,
  apiConfig,
  onClearPendingPrompt,
  onSaveMessages,
  onClose,
  showToast
}) {
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingReply, setStreamingReply] = useState('');
  const abortRef = useRef(null);
  const scrollEndRef = useRef(null);

  // 构建隐式错题上下文摘要
  const wrongContext = (nodeWrongItems || []).map((w) => {
    if (w.type === 'mcq') {
      return `【单选错题】${w.sourceQuestion?.question}｜学生曾误选：${
        w.userWrongData?.chosenOptionText || '错误选项'
      }｜正确答案：${['A', 'B', 'C', 'D'][w.sourceQuestion?.correctIndex] || ''}`;
    }
    return `【简答薄弱项】${w.sourceQuestion?.question}｜上次 AI 得分 ${
      w.userWrongData?.lastScore ?? '--'
    }｜遗漏要点：${(w.userWrongData?.missedPoints || []).join('；')}`;
  });

  // 快捷追问胶囊
  const quickChips = [
    ...(wrongContext.length > 0 ? ['帮我复盘一下我刚才做错的题，核心陷阱在哪？'] : []),
    '这个公式的适用边界条件为什么缺一不可？',
    '能不能换一个更生活化的通俗例子帮我理解？',
    '如果把题目里的关键假设去掉，结论会怎样变化？'
  ];

  // 自动滚动至底部
  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingReply, open]);

  // 卸载或关闭时中断未完成流
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleSend = async (customText) => {
    const text = String(customText ?? input).trim();
    if (!text || isStreaming || !nodeMeta) return;

    const userMsg = { id: `m_${Date.now()}`, role: 'user', content: text, ts: Date.now() };
    const nextHistory = [...(messages || []), userMsg];
    await onSaveMessages(nodeMeta.nodeId, nextHistory);
    setInput('');
    setIsStreaming(true);
    setStreamingReply('');

    const controller = new AbortController();
    abortRef.current = controller;

    let finalReply = '';
    try {
      finalReply = await streamTutorAnswer({
        docTitle: activeDoc?.title,
        discipline: activeDoc?.discipline,
        nodeMeta,
        sourceChunks,
        detail,
        wrongContext,
        historyMessages: messages || [],
        userMessage: text,
        apiConfig,
        allowDemoMock: true,
        signal: controller.signal,
        onChunk: (_, acc) => {
          finalReply = acc;
          setStreamingReply(acc);
        }
      });

      if (finalReply.trim()) {
        const assistantMsg = {
          id: `m_${Date.now() + 1}`,
          role: 'assistant',
          content: finalReply,
          ts: Date.now()
        };
        await onSaveMessages(nodeMeta.nodeId, [...nextHistory, assistantMsg]);
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        if (finalReply.trim()) {
          await onSaveMessages(nodeMeta.nodeId, [
            ...nextHistory,
            {
              id: `m_${Date.now() + 1}`,
              role: 'assistant',
              content: `${finalReply}\n\n*（已手动停止生成）*`,
              ts: Date.now()
            }
          ]);
        }
      } else {
        showToast?.(err.message || '随堂追问请求失败', 'error');
      }
    } finally {
      setIsStreaming(false);
      setStreamingReply('');
      abortRef.current = null;
    }
  };

  // 支持从刷题页“追问导师”按钮直接带入预设问题并触发发送
  useEffect(() => {
    if (open && pendingPrompt && !isStreaming) {
      const promptToSend = pendingPrompt;
      onClearPendingPrompt?.();
      handleSend(promptToSend);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pendingPrompt]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print">
      <div className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]" onClick={onClose} />

      <aside className="relative z-10 w-full max-w-lg bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col animate-drawer-in">
        {/* 头部 */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-slate-900 text-sm sm:text-base truncate">
                随堂追问 · 苏格拉底导师
              </h3>
              <p className="text-xs text-slate-500 truncate">
                当前聚焦：{nodeMeta?.title || '未选择知识点'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {messages?.length > 0 && (
              <button
                onClick={() => onSaveMessages(nodeMeta.nodeId, [])}
                className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                title="清空本节对话历史"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
              aria-label="关闭随堂追问面板"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 隐式上下文自动注入指示条 */}
        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center gap-1.5 flex-wrap text-[11px] text-slate-600">
          <span className="font-semibold text-slate-500 mr-0.5">已自动注入上下文：</span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200">
            <FileSearch className="w-3 h-3 text-indigo-600" />
            原文切片 {sourceChunks?.length || 0} 段
          </span>
          {detail && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200">
              <BookOpen className="w-3 h-3 text-emerald-600" />
              核心讲解
            </span>
          )}
          {wrongContext.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              <AlertCircle className="w-3 h-3" />
              本节错题 {wrongContext.length} 道
            </span>
          )}
        </div>

        {/* 对话内容区 */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F9FAFC]">
          {(!messages || messages.length === 0) && !isStreaming && (
            <div className="p-5 rounded-2xl bg-white border border-slate-200/80 space-y-3">
              <div className="flex items-center gap-2 text-indigo-700 font-semibold text-sm">
                <Sparkles className="w-4 h-4" />
                随时围绕「{nodeMeta?.title}」向我追问
              </div>
              <p className="text-xs text-slate-500 leading-relaxed">
                我已经读过本节的原文段落、公式讲解以及你的做题记录。你可以直接问公式推导、边界反例或错题思路，我会用启发式方式帮你彻底打通。
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {quickChips.map((chip, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSend(chip)}
                    className="text-left text-xs px-3 py-2 rounded-xl bg-indigo-50/70 hover:bg-indigo-100 text-indigo-900 border border-indigo-200/70 transition"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(messages || []).map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm ${
                  msg.role === 'user'
                    ? 'bg-indigo-600 text-white rounded-br-md shadow-xs'
                    : 'bg-white border border-slate-200/90 text-slate-800 rounded-bl-md shadow-xs'
                }`}
              >
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                ) : (
                  <RichContent text={msg.content} className="text-sm" />
                )}
              </div>
            </div>
          ))}

          {isStreaming && (
            <div className="flex justify-start">
              <div className="max-w-[88%] rounded-2xl rounded-bl-md px-4 py-3 bg-white border border-indigo-200 shadow-xs text-sm space-y-1">
                {streamingReply ? (
                  <RichContent text={streamingReply} className="text-sm" />
                ) : (
                  <span className="text-xs text-slate-400">导师正在结合上下文思考...</span>
                )}
                <span className="inline-block w-2 h-4 bg-indigo-500 animate-pulse align-middle ml-1 rounded-xs" />
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* 快捷胶囊（有对话时仍可一键点选） */}
        {messages?.length > 0 && !isStreaming && (
          <div className="px-4 py-2 bg-white border-t border-slate-100 flex gap-1.5 overflow-x-auto">
            {quickChips.slice(0, 3).map((chip, idx) => (
              <button
                key={idx}
                onClick={() => handleSend(chip)}
                className="shrink-0 text-[11px] px-2.5 py-1 rounded-full bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-600 transition"
              >
                {chip}
              </button>
            ))}
          </div>
        )}

        {/* 输入框 */}
        <div className="p-4 bg-white border-t border-slate-200/80">
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="输入你的疑问（Enter 发送，Shift+Enter 换行）..."
              className="flex-1 resize-none rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
            {isStreaming ? (
              <button
                onClick={() => abortRef.current?.abort()}
                className="h-11 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                停止
              </button>
            ) : (
              <button
                onClick={() => handleSend()}
                disabled={!input.trim()}
                className="h-11 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 transition"
              >
                <Send className="w-4 h-4" />
                发送
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
