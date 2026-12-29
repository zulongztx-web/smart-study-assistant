import React, { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/contrib/mhchem.mjs';
import {
  prepareLatexForKatex,
  repairBrokenLatexSyntax,
  repairMathEllipsisArtifacts
} from '../../utils/scientificFormulaPack';

const KATEX_MACROS = {
  '\\dd': '\\,\\mathrm{d}',
  '\\degree': '^\\circ',
  '\\celsius': '^\\circ\\text{C}',
  '\\Ohm': '\\Omega'
};

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderInline(line) {
  return line
    .replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold text-slate-900">$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, '$1<em class="italic text-slate-800">$2</em>')
    .replace(
      /`([^`]+?)`/g,
      '<code class="px-1.5 py-0.5 rounded bg-slate-100 text-indigo-700 text-[0.88em] font-mono">$1</code>'
    );
}

/**
 * 科学公式增强版 Markdown + KaTeX (含 mhchem 化学/材料方程宏包) 渲染组件
 * 支持：块级/行内公式、Unicode 希腊与角标自动容错、化学反应式、代码块、表格与舒适行距排版
 */
export default function RichContent({ text, className = '' }) {
  const html = useMemo(() => {
    if (!text) return '';

    const mathBlocks = [];
    const codeBlocks = [];
    let processed = repairMathEllipsisArtifacts(String(text).replace(/\r\n/g, '\n'), false);

    // 1. 提取围栏代码块 ```...```
    processed = processed.replace(/```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
      const idx = codeBlocks.length;
      codeBlocks.push({ lang: lang || '', code: code.replace(/\n$/, '') });
      return `\n@@CODE_${idx}@@\n`;
    });

    // 2. 提取块级公式 $$...$$ 与 \[...\]
    processed = processed.replace(/\$\$([\s\S]*?)\$\$|\\\[([\s\S]*?)\\\]/g, (_, tex1, tex2) => {
      const idx = mathBlocks.length;
      mathBlocks.push({ display: true, tex: (tex1 ?? tex2 ?? '').trim() });
      return `@@MATH_${idx}@@`;
    });

    // 3. 提取行内公式 $...$ 与 \(...\)（先逐行清理奇数个孤立 $ 防止半截公式吞噬整行）
    processed = processed
      .split('\n')
      .map((ln) => {
        const cnt = (ln.match(/(?<!\\)\$/g) || []).length;
        if (cnt % 2 === 1) {
          // 移除最后一个未配对的孤立 $
          const lastIdx = ln.lastIndexOf('$');
          return ln.slice(0, lastIdx) + ln.slice(lastIdx + 1);
        }
        return ln;
      })
      .join('\n');

    processed = processed.replace(/\$([^\n$]+?)\$|\\\(([^\n)]+?)\\\)/g, (_, tex1, tex2) => {
      const idx = mathBlocks.length;
      mathBlocks.push({ display: false, tex: (tex1 ?? tex2 ?? '').trim() });
      return `@@MATH_${idx}@@`;
    });

    processed = escapeHtml(processed);

    const lines = processed.split('\n');
    const out = [];
    let listType = null; // 'ul' | 'ol' | null
    let inQuote = false;

    const closeList = () => {
      if (listType) {
        out.push(listType === 'ul' ? '</ul>' : '</ol>');
        listType = null;
      }
    };

    const closeQuote = () => {
      if (inQuote) {
        out.push('</blockquote>');
        inQuote = false;
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();

      // 代码块占位符
      if (/^@@CODE_\d+@@$/.test(trimmed)) {
        closeList();
        closeQuote();
        out.push(trimmed);
        continue;
      }

      // 标题
      const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        closeList();
        closeQuote();
        const level = headingMatch[1].length;
        const sizeCls =
          level === 1
            ? 'text-lg font-bold text-slate-900 mt-3 mb-1.5'
            : level === 2
            ? 'text-base font-bold text-slate-900 mt-3 mb-1'
            : 'text-sm font-bold text-slate-900 mt-2.5 mb-1';
        out.push(`<div class="${sizeCls}">${renderInline(headingMatch[2])}</div>`);
        continue;
      }

      // 引用块
      if (trimmed.startsWith('&gt; ') || trimmed === '&gt;') {
        closeList();
        if (!inQuote) {
          out.push(
            '<blockquote class="my-2 pl-3.5 py-1.5 border-l-3 border-indigo-300 bg-indigo-50/40 rounded-r-lg text-slate-700 space-y-1">'
          );
          inQuote = true;
        }
        const quoteContent = trimmed.replace(/^&gt;\s?/, '');
        if (quoteContent) out.push(`<p class="leading-[1.78]">${renderInline(quoteContent)}</p>`);
        continue;
      } else {
        closeQuote();
      }

      // 简单 Markdown 表格识别
      if (
        trimmed.startsWith('|') &&
        trimmed.endsWith('|') &&
        i + 1 < lines.length &&
        /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())
      ) {
        closeList();
        const parseRow = (rowStr) =>
          rowStr
            .trim()
            .slice(1, -1)
            .split('|')
            .map((c) => renderInline(c.trim()));

        const headers = parseRow(trimmed);
        i += 1; // 跳过分隔行
        const bodyRows = [];
        while (i + 1 < lines.length && lines[i + 1].trim().startsWith('|')) {
          i += 1;
          bodyRows.push(parseRow(lines[i]));
        }

        out.push(
          '<div class="my-2.5 overflow-x-auto rounded-lg border border-slate-200"><table class="w-full text-sm border-collapse">'
        );
        out.push(
          `<thead class="bg-slate-50"><tr>${headers
            .map(
              (h) =>
                `<th class="px-3 py-2 text-left font-semibold text-slate-800 border-b border-slate-200">${h}</th>`
            )
            .join('')}</tr></thead>`
        );
        out.push(
          `<tbody>${bodyRows
            .map(
              (r) =>
                `<tr class="border-b border-slate-100 last:border-0">${r
                  .map((c) => `<td class="px-3 py-2 text-slate-700 leading-relaxed">${c}</td>`)
                  .join('')}</tr>`
            )
            .join('')}</tbody></table></div>`
        );
        continue;
      }

      // 无序列表
      if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        if (listType !== 'ul') {
          closeList();
          out.push('<ul class="list-disc pl-5 my-1.5 space-y-1.5">');
          listType = 'ul';
        }
        out.push(`<li class="leading-[1.78]">${renderInline(trimmed.slice(2))}</li>`);
        continue;
      }

      // 有序列表
      const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
      if (olMatch) {
        if (listType !== 'ol') {
          closeList();
          out.push('<ol class="list-decimal pl-5 my-1.5 space-y-1.5">');
          listType = 'ol';
        }
        out.push(`<li class="leading-[1.78]">${renderInline(olMatch[1])}</li>`);
        continue;
      }

      closeList();

      if (trimmed === '') {
        out.push('<div class="h-1.5"></div>');
      } else if (trimmed === '---' || trimmed === '***') {
        out.push('<hr class="my-3 border-slate-200" />');
      } else {
        out.push(`<p class="leading-[1.78]">${renderInline(trimmed)}</p>`);
      }
    }

    closeList();
    closeQuote();

    let finalHtml = out.join('');

    // 还原代码块
    finalHtml = finalHtml.replace(/@@CODE_(\d+)@@/g, (_, idxStr) => {
      const blk = codeBlocks[Number(idxStr)];
      if (!blk) return '';
      return `<pre class="my-2.5 p-3.5 rounded-xl bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed"><code>${escapeHtml(
        blk.code
      )}</code></pre>`;
    });

    const FALLBACK_MACRO_TO_UNICODE = [
      ['\\alpha', 'α'], ['\\beta', 'β'], ['\\gamma', 'γ'], ['\\delta', 'δ'],
      ['\\varepsilon', 'ε'], ['\\epsilon', 'ε'], ['\\zeta', 'ζ'], ['\\eta', 'η'],
      ['\\theta', 'θ'], ['\\kappa', 'κ'], ['\\lambda', 'λ'], ['\\mu', 'μ'],
      ['\\nu', 'ν'], ['\\xi', 'ξ'], ['\\pi', 'π'], ['\\rho', 'ρ'],
      ['\\sigma', 'σ'], ['\\tau', 'τ'], ['\\varphi', 'φ'], ['\\phi', 'φ'],
      ['\\chi', 'χ'], ['\\psi', 'ψ'], ['\\omega', 'ω'],
      ['\\Gamma', 'Γ'], ['\\Delta', 'Δ'], ['\\Theta', 'Θ'], ['\\Lambda', 'Λ'],
      ['\\Pi', 'Π'], ['\\Sigma', 'Σ'], ['\\Phi', 'Φ'], ['\\Psi', 'Ψ'], ['\\Omega', 'Ω'],
      ['\\le', '≤'], ['\\ge', '≥'], ['\\ne', '≠'], ['\\approx', '≈'],
      ['\\sim', '∼'], ['\\propto', '∝'], ['\\to', '→'], ['\\infty', '∞'],
      ['\\cdot', '·'], ['\\times', '×'], ['\\div', '÷'], ['\\pm', '±'],
      ['\\sum', '∑'], ['\\prod', '∏'], ['\\int', '∫'], ['\\partial', '∂'], ['\\nabla', '∇']
    ];

    // 还原并渲染科学公式（严格 throwOnError 校验 + 自动语法自愈，彻底杜绝 #cc0000 红色报错公式与裸露 alpha/beta 退化文本！）
    finalHtml = finalHtml.replace(/@@MATH_(\d+)@@/g, (_, idxStr) => {
      const item = mathBlocks[Number(idxStr)];
      if (!item) return '';
      const safeTex = prepareLatexForKatex(item.tex);
      if (!safeTex) return '';

      const renderStrict = (texCandidate) =>
        katex.renderToString(texCandidate, {
          displayMode: item.display,
          throwOnError: true,
          strict: false,
          trust: false,
          macros: KATEX_MACROS
        });

      const wrapInline = (rendered) =>
        `<span class="inline-block max-w-full overflow-x-auto mx-0.5 align-middle">${rendered}</span>`;

      try {
        const rendered = renderStrict(safeTex);
        return item.display
          ? `<div class="my-2.5 overflow-x-auto py-1.5 text-center">${rendered}</div>`
          : wrapInline(rendered);
      } catch {
        try {
          const repaired = repairBrokenLatexSyntax(item.tex);
          const rendered = renderStrict(repaired);
          return item.display
            ? `<div class="my-2.5 overflow-x-auto py-1.5 text-center">${rendered}</div>`
            : wrapInline(rendered);
        } catch {
          let unicodeFallback = safeTex.replace(/\\text\{([^{}]*)\}/g, '$1');
          for (const [macro, uni] of FALLBACK_MACRO_TO_UNICODE) {
            unicodeFallback = unicodeFallback.split(macro).join(uni);
          }
          const cleanReadable = escapeHtml(unicodeFallback.replace(/\\/g, ''));
          return `<span class="px-1.5 py-0.5 bg-slate-100 rounded font-serif italic text-[0.95em] text-[#1b4965]">${cleanReadable}</span>`;
        }
      }
    });

    return finalHtml;
  }, [text]);

  return (
    <div
      className={`text-slate-700 text-[15px] space-y-1.5 break-words ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
