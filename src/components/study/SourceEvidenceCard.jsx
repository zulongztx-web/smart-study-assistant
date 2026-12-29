import React, { useState } from 'react';
import { FileSearch, ChevronDown, ChevronRight, MapPin, Copy, Check } from 'lucide-react';
import { highlightSourceHtml } from '../../utils/chunker';

function copyText(text) {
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
    } catch (e) {
      reject(e);
    }
  });
}

/**
 * 「查看原文出处」折叠卡片：展示 BM25 检索到的关联原文片段、支持一键复制解析原文并高亮关键词锚点
 */
export default function SourceEvidenceCard({ chunks = [], matchedTerms = [] }) {
  const [expanded, setExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  if (!chunks || chunks.length === 0) return null;

  const handleCopy = async (id, text, e) => {
    e?.stopPropagation();
    try {
      await copyText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200/85 shadow-xs overflow-hidden">
      <div className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <FileSearch className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-bold text-slate-900">查看解析原文出处</h3>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                溯源 {chunks.length} 段原文
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              核对并支持一键复制教材解析原段，已高亮关键词：{matchedTerms.slice(0, 4).join('、') || '核心术语'}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={(e) =>
              handleCopy(
                'all',
                chunks.map((c) => c.text).join('\n\n'),
                e
              )
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:border-[#1b4965] bg-white text-xs font-medium text-slate-600 hover:text-[#1b4965] cursor-pointer"
          >
            {copiedId === 'all' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-700">已复制全部</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>复制原文</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            {expanded ? (
              <ChevronDown className="w-5 h-5" />
            ) : (
              <ChevronRight className="w-5 h-5" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-3 bg-slate-50/40 animate-slide-up">
          {chunks.map((chunk, idx) => {
            const highlighted = highlightSourceHtml(chunk.text, matchedTerms);
            const cid = chunk.chunkId || `c_${idx}`;
            return (
              <div
                key={cid}
                className="p-4 rounded-xl bg-white border border-slate-200/80 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap text-xs text-slate-500">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                      <MapPin className="w-3 h-3" />
                      片段 #{chunk.index + 1}
                      {chunk.pageHint ? ` · ${chunk.pageHint}` : ''}
                    </span>
                    {chunk.headingHint && (
                      <span className="text-slate-600 font-medium truncate max-w-xs">
                        {chunk.headingHint}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {typeof chunk.score === 'number' && chunk.score > 0 && (
                      <span className="text-[11px] text-slate-400 font-mono">
                        BM25: {chunk.score}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => handleCopy(cid, chunk.text, e)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 hover:border-[#1b4965] text-[11px] text-slate-600 hover:text-[#1b4965] cursor-pointer"
                    >
                      {copiedId === cid ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span className="text-emerald-700">已复制</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>复制此段</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div
                  className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap font-normal select-text"
                  dangerouslySetInnerHTML={{ __html: highlighted }}
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
