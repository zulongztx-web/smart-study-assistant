import React, { useState } from 'react';
import { Settings, X, CheckCircle2, Loader2, PlugZap } from 'lucide-react';
import { testApiConnection } from '../../services/ai';

export default function ApiSettingsModal({ config, onClose, onSave, showToast }) {
  const [draft, setDraft] = useState(config);
  const [testing, setTesting] = useState(false);

  const handleTest = async () => {
    setTesting(true);
    try {
      const ok = await testApiConnection(draft);
      if (ok) {
        showToast?.('API 连通性测试成功！可以正常解析文档与流式答疑', 'success');
      } else {
        showToast?.('接口返回异常，请检查模型名称与权限', 'error');
      }
    } catch (err) {
      showToast?.(`连接测试失败：${err.message}`, 'error');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4 no-print">
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-xl border border-slate-200 overflow-hidden animate-slide-up">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-indigo-600" />
            <h3 className="font-bold text-slate-900 text-base">大模型 API 设置</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* 供应商切换 */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              onClick={() => setDraft({ ...draft, provider: 'gemini' })}
              className={`py-2 rounded-lg text-sm font-semibold transition ${
                draft.provider === 'gemini'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Google Gemini
            </button>
            <button
              onClick={() => setDraft({ ...draft, provider: 'openai' })}
              className={`py-2 rounded-lg text-sm font-semibold transition ${
                draft.provider === 'openai'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              OpenAI 兼容接口
            </button>
          </div>

          {draft.provider === 'gemini' ? (
            <div className="space-y-3.5">
              <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200/70 text-xs text-indigo-900 leading-relaxed">
                <strong>零密钥体验提示：</strong>不填写 API Key 也可在内置《流体力学》演示文档中完整体验 AI 踩分点批改、流式随堂追问、变式出题与模拟卷功能；填写密钥后即可对任意自定义 PDF/MD/TXT 文档启用真实大模型能力。
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gemini API Key
                </label>
                <input
                  type="password"
                  value={draft.geminiApiKey}
                  onChange={(e) => setDraft({ ...draft, geminiApiKey: e.target.value })}
                  placeholder="AIzaSy..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gemini Model 名称
                </label>
                <input
                  type="text"
                  value={draft.geminiModel}
                  onChange={(e) => setDraft({ ...draft, geminiModel: e.target.value })}
                  placeholder="gemini-2.5-flash"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  API Base URL（支持 DeepSeek / OpenAI / Moonshot / 硅基流动等）
                </label>
                <input
                  type="text"
                  value={draft.openaiBaseUrl}
                  onChange={(e) => setDraft({ ...draft, openaiBaseUrl: e.target.value })}
                  placeholder="https://api.deepseek.com/v1"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">API Key</label>
                <input
                  type="password"
                  value={draft.openaiApiKey}
                  onChange={(e) => setDraft({ ...draft, openaiApiKey: e.target.value })}
                  placeholder="sk-..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Model 名称
                </label>
                <input
                  type="text"
                  value={draft.openaiModel}
                  onChange={(e) => setDraft({ ...draft, openaiModel: e.target.value })}
                  placeholder="deepseek-chat / gpt-4o-mini"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
          <button
            onClick={handleTest}
            disabled={testing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition"
          >
            {testing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600" />
            ) : (
              <PlugZap className="w-3.5 h-3.5 text-indigo-600" />
            )}
            测试连通性
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-200/70"
            >
              取消
            </button>
            <button
              onClick={() => {
                onSave(draft);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              保存配置
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
