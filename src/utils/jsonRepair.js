/**
 * 强壮的大模型 JSON 输出清洗、LaTeX 反斜杠修复与解析工具
 */

const LATEX_ESCAPABLE_COMMANDS = [
  'frac',
  'forall',
  'flat',
  'frown',
  'text',
  'textbf',
  'textit',
  'textrm',
  'times',
  'theta',
  'Theta',
  'tau',
  'tilde',
  'triangle',
  'triangleleft',
  'triangleright',
  'to',
  'tan',
  'tanh',
  'top',
  'rho',
  'right',
  'rightarrow',
  'Rightarrow',
  'rceil',
  'rfloor',
  'rm',
  'beta',
  'bar',
  'binom',
  'begin',
  'big',
  'Big',
  'bigg',
  'Bigg',
  'bullet',
  'bot',
  'nabla',
  'neq',
  'ne',
  'nu',
  'notin',
  'natural',
  'neg',
  'nless',
  'ngtr'
];

const LATEX_CMD_REGEX = new RegExp(
  `(\\\\+)(${LATEX_ESCAPABLE_COMMANDS.join('|')})(?![a-zA-Z])`,
  'g'
);

/**
 * 保护被模型漏双写的 LaTeX 命令（如 \frac、\text、\rho、\beta、\nu），
 * 防止 JSON.parse 将 \f \t \r \b \n 误解析为控制字符。
 */
function protectUnescapedLatexCommands(jsonStr) {
  return jsonStr.replace(LATEX_CMD_REGEX, (match, slashes, cmd) => {
    // 奇数个反斜杠意味着最后一个反斜杠未转义，补齐为偶数
    if (slashes.length % 2 === 1) {
      return `${slashes}\\${cmd}`;
    }
    return match;
  });
}

const FORM_FEED_LATEX_RE = new RegExp(`${String.fromCharCode(12)}(rac|orall|lat)`, 'g');
const BACKSPACE_LATEX_RE = new RegExp(`${String.fromCharCode(8)}(eta|ar|inom|egin|ig|ullet)`, 'g');

/**
 * 递归修复已经误变为控制字符的 LaTeX 片段（双保险）
 */
function restoreControlCharsInValue(val) {
  if (typeof val === 'string') {
    return val
      .replace(FORM_FEED_LATEX_RE, '\\f$1')
      .replace(BACKSPACE_LATEX_RE, '\\b$1')
      .replace(/\t(ext|imes|heta|au|ilde|riangle|an(?![a-zA-Z])|o(?![a-zA-Z]))/g, '\\t$1')
      .replace(/\r(ho|ight|ceil|floor)/g, '\\r$1');
  }
  if (Array.isArray(val)) {
    return val.map(restoreControlCharsInValue);
  }
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = restoreControlCharsInValue(v);
    }
    return out;
  }
  return val;
}

/**
 * 提取文本中最外层的 JSON 对象或数组
 */
function extractJsonBlock(text) {
  let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fencedMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fencedMatch) {
    cleaned = fencedMatch[1].trim();
  }

  const firstObj = cleaned.indexOf('{');
  const firstArr = cleaned.indexOf('[');
  let start = -1;
  let closeChar = '}';

  if (firstObj !== -1 && (firstArr === -1 || firstObj < firstArr)) {
    start = firstObj;
    closeChar = '}';
  } else if (firstArr !== -1) {
    start = firstArr;
    closeChar = ']';
  }

  if (start === -1) return cleaned;

  const end = cleaned.lastIndexOf(closeChar);
  if (end > start) {
    return cleaned.slice(start, end + 1);
  }
  return cleaned;
}

/**
 * 移除 JSON 中的尾随逗号（仅在引号外）
 */
function stripTrailingCommas(jsonStr) {
  return jsonStr.replace(/,\s*([}\]])/g, '$1');
}

/**
 * 修复除合法 JSON 转义之外的孤立反斜杠
 */
function repairInvalidBackslashes(jsonStr) {
  return jsonStr.replace(/\\(?!["\\/bfnrtu])/g, '\\\\');
}

/**
 * 容错解析大模型返回的 JSON 文本
 * @param {string} rawText
 * @param {(parsed: any) => void} [validator] 可选结构校验回调，不通过则抛错触发重试
 */
export function parseRobustJSON(rawText, validator) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('模型返回内容为空');
  }

  const extracted = extractJsonBlock(rawText);
  const candidates = [
    protectUnescapedLatexCommands(extracted),
    repairInvalidBackslashes(protectUnescapedLatexCommands(extracted)),
    stripTrailingCommas(repairInvalidBackslashes(protectUnescapedLatexCommands(extracted))),
    extracted
  ];

  let lastError = null;
  for (const candidate of candidates) {
    try {
      const parsed = restoreControlCharsInValue(JSON.parse(candidate));
      if (typeof validator === 'function') {
        validator(parsed);
      }
      return parsed;
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(`JSON 解析失败: ${lastError?.message || '格式不符合规范'}`);
}
