import React from 'react';

const BADGE_MAP = {
  high: { label: '核心', cls: 'bg-rose-50 text-rose-700 border-rose-200/80' },
  medium: { label: '重要', cls: 'bg-amber-50 text-amber-700 border-amber-200/80' },
  low: { label: '了解', cls: 'bg-slate-100 text-slate-600 border-slate-200' }
};

export default function ImportanceBadge({ level, compact = false }) {
  const cfg = BADGE_MAP[level] || BADGE_MAP.medium;
  return (
    <span
      className={`inline-flex items-center font-medium rounded border shrink-0 ${
        compact ? 'text-[10px] px-1.5 py-0.5' : 'text-[11px] px-2 py-0.5'
      } ${cfg.cls}`}
    >
      {compact ? cfg.label.slice(0, 1) : cfg.label}
    </span>
  );
}
