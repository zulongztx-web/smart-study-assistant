/**
 * 市面主流大模型产品预设目录与多厂商独立配置管理
 * 支持一键切换国内/国际主流 AI 产品、推荐模型快速选择、自定义模型名及任意 OpenAI 兼容中转接口
 */

export const AI_PROVIDER_PRESETS = [
  {
    id: 'deepseek',
    name: 'DeepSeek（深度求索）',
    shortName: 'DeepSeek',
    protocol: 'openai',
    badge: '高性价比推荐',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    models: [
      { id: 'deepseek-chat', label: 'DeepSeek-V3（高速精讲与出题推荐）' },
      { id: 'deepseek-reasoner', label: 'DeepSeek-R1（深度推导与复杂计算题）' }
    ],
    keyPlaceholder: 'sk-...',
    helpText: '前往 platform.deepseek.com 获取 API Key，中文工科数理推导与性价比极佳。'
  },
  {
    id: 'qwen',
    name: '通义千问（阿里云百炼）',
    shortName: '通义千问',
    protocol: 'openai',
    badge: '国内直连稳定',
    defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    models: [
      { id: 'qwen-max', label: 'Qwen-Max（旗舰学术精修）' },
      { id: 'qwen-plus', label: 'Qwen-Plus（均衡主力推荐）' },
      { id: 'qwen-turbo', label: 'Qwen-Turbo（极速长文档扫描）' },
      { id: 'qwq-plus', label: 'QwQ-Plus（强化数学与计算推理）' }
    ],
    keyPlaceholder: 'sk-...',
    helpText: '前往阿里云百炼百宝箱 dashscope.console.aliyun.com 获取 API Key。'
  },
  {
    id: 'doubao',
    name: '豆包（字节火山方舟）',
    shortName: '豆包 Doubao',
    protocol: 'openai',
    badge: '长文本强项',
    defaultBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    defaultModel: 'doubao-seed-1-6-250615',
    models: [
      { id: 'doubao-seed-1-6-250615', label: 'Doubao-Seed-1.6（新一代主力）' },
      { id: 'doubao-1-5-pro-32k-250115', label: 'Doubao-1.5-Pro-32k' },
      { id: 'deepseek-v3-250324', label: '火山托管 DeepSeek-V3' }
    ],
    keyPlaceholder: '火山方舟 API Key',
    helpText: '支持直接填写火山方舟模型 ID 或推理接入点 ID（如 ep-2025...）。'
  },
  {
    id: 'zhipu',
    name: '智谱清言（BigModel GLM）',
    shortName: '智谱 GLM',
    protocol: 'openai',
    badge: '含免费模型',
    defaultBaseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-plus',
    models: [
      { id: 'glm-4-plus', label: 'GLM-4-Plus（高阶学术理解）' },
      { id: 'glm-4-air', label: 'GLM-4-Air（高性价比）' },
      { id: 'glm-4-flash', label: 'GLM-4-Flash（免费高速通道）' }
    ],
    keyPlaceholder: '智谱开放平台 API Key',
    helpText: '前往 open.bigmodel.cn 获取密钥，GLM-4-Flash 支持免费调用测试。'
  },
  {
    id: 'kimi',
    name: 'Kimi（月之暗面 Moonshot）',
    shortName: 'Kimi',
    protocol: 'openai',
    badge: '超长教材解析',
    defaultBaseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'kimi-k2-0711-preview',
    models: [
      { id: 'kimi-k2-0711-preview', label: 'Kimi-K2（最新旗舰模型）' },
      { id: 'moonshot-v1-32k', label: 'Moonshot-v1-32k' },
      { id: 'moonshot-v1-128k', label: 'Moonshot-v1-128k（超长 PDF 推荐）' }
    ],
    keyPlaceholder: 'sk-...',
    helpText: '前往 platform.moonshot.cn 获取 API Key，擅长整本长文档无损梳理。'
  },
  {
    id: 'siliconflow',
    name: '硅基流动（SiliconFlow）',
    shortName: '硅基流动',
    protocol: 'openai',
    badge: '开源模型聚合',
    defaultBaseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'deepseek-ai/DeepSeek-V3',
    models: [
      { id: 'deepseek-ai/DeepSeek-V3', label: 'DeepSeek-V3（高速满血）' },
      { id: 'deepseek-ai/DeepSeek-R1', label: 'DeepSeek-R1（深度推理）' },
      { id: 'Qwen/Qwen2.5-72B-Instruct', label: 'Qwen2.5-72B-Instruct' }
    ],
    keyPlaceholder: 'sk-...',
    helpText: '前往 cloud.siliconflow.cn 获取 API Key，一站切换多款开源旗舰模型。'
  },
  {
    id: 'hunyuan',
    name: '腾讯混元（Hunyuan）',
    shortName: '腾讯混元',
    protocol: 'openai',
    badge: '国内大厂',
    defaultBaseUrl: 'https://api.hunyuan.cloud.tencent.com/v1',
    defaultModel: 'hunyuan-turbos-latest',
    models: [
      { id: 'hunyuan-turbos-latest', label: 'Hunyuan-TurboS（旗舰快思考）' },
      { id: 'hunyuan-pro', label: 'Hunyuan-Pro' }
    ],
    keyPlaceholder: 'sk-...',
    helpText: '前往腾讯云混元大模型控制台创建 OpenAI 兼容密钥。'
  },
  {
    id: 'qianfan',
    name: '百度文心千帆（ERNIE）',
    shortName: '百度千帆',
    protocol: 'openai',
    badge: '中文增强',
    defaultBaseUrl: 'https://qianfan.baidubce.com/v2',
    defaultModel: 'ernie-4.5-turbo-32k',
    models: [
      { id: 'ernie-4.5-turbo-32k', label: 'ERNIE-4.5-Turbo-32k' },
      { id: 'deepseek-v3', label: '千帆托管 DeepSeek-V3' }
    ],
    keyPlaceholder: 'bce-v3/...',
    helpText: '支持百度智能云千帆 V2 OpenAI 兼容接口密钥。'
  },
  {
    id: 'openai',
    name: 'OpenAI（ChatGPT）',
    shortName: 'OpenAI',
    protocol: 'openai',
    badge: '国际通用',
    defaultBaseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o',
    models: [
      { id: 'gpt-4o', label: 'GPT-4o（综合学术精讲）' },
      { id: 'gpt-4o-mini', label: 'GPT-4o-mini（轻量快速）' },
      { id: 'o3-mini', label: 'o3-mini（数理推导增强）' }
    ],
    keyPlaceholder: 'sk-proj-...',
    helpText: '支持官方接口或修改 Base URL 接入企业网关代理。'
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    protocol: 'gemini',
    badge: '百万上下文',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-2.5-flash',
    models: [
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash（高速超长上下文）' },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro（顶级深度推理）' }
    ],
    keyPlaceholder: 'AIzaSy...',
    helpText: '前往 Google AI Studio 获取 Gemini API Key，原生支持超长教材解析。'
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    shortName: 'Claude',
    protocol: 'anthropic',
    badge: '严谨学术写作',
    defaultBaseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-sonnet-4-20250514',
    models: [
      { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4（严谨教学排版）' },
      { id: 'claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet' }
    ],
    keyPlaceholder: 'sk-ant-...',
    helpText: '支持 Anthropic 官方接口（已开启浏览器直连头）或自定义代理地址。'
  },
  {
    id: 'custom',
    name: '自定义兼容接口 / 本地 Ollama',
    shortName: '自定义 / Ollama',
    protocol: 'openai',
    badge: '高度自由',
    defaultBaseUrl: 'http://localhost:11434/v1',
    defaultModel: 'qwen2.5:14b',
    models: [
      { id: 'qwen2.5:14b', label: 'Ollama: qwen2.5:14b（本地填写 ollama 即可）' },
      { id: 'deepseek-r1:14b', label: 'Ollama: deepseek-r1:14b' }
    ],
    keyPlaceholder: '任意中转站 sk-...（本地 Ollama 填 ollama）',
    helpText: '支持 OneAPI / NewAPI / OpenRouter / vLLM / LM Studio / Ollama 等任意 OpenAI 兼容服务。'
  }
];

export function getProviderPreset(providerId) {
  return (
    AI_PROVIDER_PRESETS.find((p) => p.id === providerId) ||
    AI_PROVIDER_PRESETS[0]
  );
}

/**
 * 构建默认多厂商配置状态（每个厂商独立记住 API Key、Base URL 与所选模型）
 */
export function createDefaultMultiProviderConfig() {
  const profiles = {};
  for (const p of AI_PROVIDER_PRESETS) {
    profiles[p.id] = {
      baseUrl: p.defaultBaseUrl,
      apiKey:
        p.id === 'gemini'
          ? import.meta.env.VITE_GEMINI_API_KEY || ''
          : p.id === 'openai' || p.id === 'deepseek'
          ? import.meta.env.VITE_OPENAI_API_KEY || ''
          : '',
      model: p.defaultModel
    };
  }

  return {
    activeProvider: 'deepseek',
    domainStyle: 'auto', // 'auto' | 'math_statistics' | 'hydrology' | 'mechanics_civil' | 'mechanical' | 'electrical_control' | 'computer_ai' | 'thermo_energy' | 'chemical_materials' | 'general_engineering'
    tokenMode: 'balanced', // 'saver' | 'balanced' | 'deep'
    customInstruction: '',
    profiles
  };
}

/**
 * 获取当前激活厂商的完整连接参数
 */
export function resolveActiveConnection(apiConfig) {
  if (!apiConfig) {
    const def = createDefaultMultiProviderConfig();
    return resolveActiveConnection(def);
  }

  // 兼容旧版配置结构自动升级
  if (apiConfig.provider && !apiConfig.profiles) {
    const upgraded = createDefaultMultiProviderConfig();
    if (apiConfig.provider === 'gemini') {
      upgraded.activeProvider = 'gemini';
      upgraded.profiles.gemini.apiKey = apiConfig.geminiApiKey || '';
      upgraded.profiles.gemini.model = apiConfig.geminiModel || 'gemini-2.5-flash';
    } else {
      upgraded.activeProvider = 'deepseek';
      upgraded.profiles.deepseek.baseUrl = apiConfig.openaiBaseUrl || 'https://api.deepseek.com/v1';
      upgraded.profiles.deepseek.apiKey = apiConfig.openaiApiKey || '';
      upgraded.profiles.deepseek.model = apiConfig.openaiModel || 'deepseek-chat';
    }
    return resolveActiveConnection(upgraded);
  }

  const preset = getProviderPreset(apiConfig.activeProvider);
  const profile = apiConfig.profiles?.[preset.id] || {
    baseUrl: preset.defaultBaseUrl,
    apiKey: '',
    model: preset.defaultModel
  };

  return {
    providerId: preset.id,
    providerName: preset.name,
    shortName: preset.shortName,
    protocol: preset.protocol,
    baseUrl: (profile.baseUrl || preset.defaultBaseUrl).trim().replace(/\/+$/, ''),
    apiKey: (profile.apiKey || '').trim(),
    model: (profile.model || preset.defaultModel).trim(),
    domainStyle: apiConfig.domainStyle || 'auto',
    tokenMode: ['saver', 'balanced', 'deep'].includes(apiConfig.tokenMode)
      ? apiConfig.tokenMode
      : 'balanced',
    customInstruction: (apiConfig.customInstruction || '').trim()
  };
}
