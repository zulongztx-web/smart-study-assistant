import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export default function Toast({ toast, onDismiss }) {
  if (!toast) return null;

  const styles =
    toast.type === 'error'
      ? 'bg-rose-50 text-rose-900 border-rose-200'
      : toast.type === 'success'
      ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
      : 'bg-slate-900 text-white border-slate-800';

  const Icon =
    toast.type === 'error' ? AlertCircle : toast.type === 'success' ? CheckCircle2 : Info;

  return (
    <div className="fixed bottom-5 right-5 z-[60] max-w-md animate-slide-up no-print">
      <div
        className={`px-4 py-3 rounded-xl shadow-lg border text-sm font-medium flex items-center gap-2.5 ${styles}`}
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span className="leading-snug">{toast.message}</span>
        {onDismiss && (
          <button
            onClick={onDismiss}
            className="ml-1 opacity-60 hover:opacity-100 transition shrink-0"
            aria-label="关闭提示"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
