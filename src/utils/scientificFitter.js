/**
 * 本科工科实验数据拟合、自定义公式解析与科学量计算引擎（100% 本地零依赖高精度数值计算）
 *
 * 覆盖学科能力：
 * 1. 多格式实验数据解析：支持 Excel/WPS 制表符粘贴、CSV、空格分隔、Markdown 表格、两行横排实验表及可选误差列 σ_y；
 * 2. 12 类本科工科核心回归模型 + 智能择优比选（Auto-AIC/R²_adj） + 任意自定义公式（含 LaTeX 公式）阻尼最小二乘（Levenberg-Marquardt）非线性拟合；
 * 3. 完整科学量与实验不确定度评定：R²、校正 R²_adj、Pearson r、RMSE、MAE、MRE(%)、残差标准差 s_y、参数 A 类标准不确定度 u_A 与 95% 置信区间、3σ 粗大误差异常点诊断；
 * 4. 微积分与工程特征物理量自动推演：Simpson 定积分（曲线下面积）、极值点、零点、任意点预测与导数 dy/dx、目标值反查求根，以及水力学堰流系数、土力学内摩擦角与黏聚力、RC/热工时间常数与半衰期、化工阿伦尼乌斯活化能、振动频率周期有效值、高斯半峰宽 FWHM 等专业物理量。
 */

const GAS_CONSTANT_R = 8.314462618; // J/(mol·K)
const STD_GRAVITY_G = 9.80665; // m/s²

// 双侧 95% 置信水平 Student-t 临界值表 t_{0.025, df} (df = 1..30)
const T_CRIT_95_TABLE = [
  0,
  12.7062, 4.3027, 3.1824, 2.7764, 2.5706,
  2.4469, 2.3646, 2.306, 2.2622, 2.2281,
  2.201, 2.1788, 2.1604, 2.1448, 2.1314,
  2.1199, 2.1098, 2.1009, 2.093, 2.086,
  2.0796, 2.0739, 2.0687, 2.0639, 2.0595,
  2.0555, 2.0518, 2.0484, 2.0452, 2.0423
];

export function tCritical95(df) {
  const k = Math.max(1, Math.round(df));
  if (k <= 30) return T_CRIT_95_TABLE[k];
  return 1.95996 + 2.3723 / k + 2.822 / (k * k);
}

// 误差函数 erf(x) 近似（Abramowitz & Stegun 7.1.26，最大误差 1.5e-7）
function erfApprox(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

const BUILTIN_FUNCTIONS = {
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  asin: (x) => Math.asin(x),
  arcsin: (x) => Math.asin(x),
  acos: (x) => Math.acos(x),
  arccos: (x) => Math.acos(x),
  atan: (x) => Math.atan(x),
  arctan: (x) => Math.atan(x),
  sinh: (x) => Math.sinh(x),
  cosh: (x) => Math.cosh(x),
  tanh: (x) => Math.tanh(x),
  exp: (x) => Math.exp(x),
  ln: (x) => Math.log(x),
  log: (x) => Math.log(x),
  lg: (x) => Math.log10(x),
  log10: (x) => Math.log10(x),
  log2: (x) => Math.log2(x),
  sqrt: (x) => Math.sqrt(x),
  cbrt: (x) => Math.cbrt(x),
  abs: (x) => Math.abs(x),
  erf: (x) => erfApprox(x),
  pow: (a, b) => Math.pow(a, b),
  min: (a, b) => Math.min(a, b),
  max: (a, b) => Math.max(a, b)
};

const BUILTIN_CONSTANTS = {
  pi: Math.PI,
  PI: Math.PI,
  e: Math.E
};

const GREEK_LATEX_TO_IDENT = [
  ['\\varepsilon', 'eps'],
  ['\\varphi', 'phi'],
  ['\\alpha', 'alpha'],
  ['\\beta', 'beta'],
  ['\\gamma', 'gamma'],
  ['\\delta', 'delta'],
  ['\\epsilon', 'eps'],
  ['\\zeta', 'zeta'],
  ['\\eta', 'eta'],
  ['\\theta', 'theta'],
  ['\\kappa', 'kappa'],
  ['\\lambda', 'lambda'],
  ['\\mu', 'mu'],
  ['\\nu', 'nu'],
  ['\\xi', 'xi'],
  ['\\pi', 'pi'],
  ['\\rho', 'rho'],
  ['\\sigma', 'sigma'],
  ['\\tau', 'tau'],
  ['\\phi', 'phi'],
  ['\\chi', 'chi'],
  ['\\psi', 'psi'],
  ['\\omega', 'omega'],
  ['\\Delta', 'Delta'],
  ['\\Omega', 'Omega'],
  ['\\Phi', 'Phi'],
  ['\\Gamma', 'Gamma'],
  ['\\Lambda', 'Lambda']
];

const UNICODE_GREEK_TO_IDENT = {
  α: 'alpha',
  β: 'beta',
  γ: 'gamma',
  δ: 'delta',
  ε: 'eps',
  ζ: 'zeta',
  η: 'eta',
  θ: 'theta',
  κ: 'kappa',
  λ: 'lambda',
  μ: 'mu',
  ν: 'nu',
  ξ: 'xi',
  π: 'pi',
  ρ: 'rho',
  σ: 'sigma',
  τ: 'tau',
  φ: 'phi',
  χ: 'chi',
  ψ: 'psi',
  ω: 'omega',
  Δ: 'Delta',
  Ω: 'Omega',
  Φ: 'Phi'
};

const IDENT_TO_LATEX = {
  alpha: '\\alpha',
  beta: '\\beta',
  gamma: '\\gamma',
  delta: '\\delta',
  eps: '\\varepsilon',
  zeta: '\\zeta',
  eta: '\\eta',
  theta: '\\theta',
  kappa: '\\kappa',
  lambda: '\\lambda',
  mu: '\\mu',
  nu: '\\nu',
  xi: '\\xi',
  pi: '\\pi',
  rho: '\\rho',
  sigma: '\\sigma',
  tau: '\\tau',
  phi: '\\varphi',
  chi: '\\chi',
  psi: '\\psi',
  omega: '\\omega',
  Delta: '\\Delta',
  Omega: '\\Omega',
  Phi: '\\Phi'
};

export function symbolToLatex(sym) {
  const s = String(sym || '').trim();
  if (!s) return 'x';
  if (s.startsWith('\\')) return s;
  if (IDENT_TO_LATEX[s]) return IDENT_TO_LATEX[s];
  const subMatch = s.match(/^([A-Za-z]+)_([A-Za-z0-9]+)$/);
  if (subMatch) {
    const base = IDENT_TO_LATEX[subMatch[1]] || subMatch[1];
    return `${base}_{${subMatch[2]}}`;
  }
  return s;
}

/**
 * 格式化科学数值（兼顾常规小数与极小/极大科学计数法）
 */
export function formatSciNumber(val, sigDigits = 4) {
  if (!Number.isFinite(val)) return '—';
  if (Math.abs(val) < 1e-14) return '0';
  const abs = Math.abs(val);
  if (abs >= 1e5 || abs < 1e-3) {
    return val.toExponential(Math.max(2, sigDigits - 1));
  }
  return Number(val.toPrecision(sigDigits)).toString();
}

export function formatSciLatex(val, sigDigits = 4) {
  if (!Number.isFinite(val)) return '\\text{NaN}';
  if (Math.abs(val) < 1e-14) return '0';
  const abs = Math.abs(val);
  if (abs >= 1e5 || abs < 1e-3) {
    const [mant, expStr] = val.toExponential(Math.max(2, sigDigits - 1)).split('e');
    const exp = Number(expStr);
    return `${Number(mant)} \\times 10^{${exp}}`;
  }
  return Number(val.toPrecision(sigDigits)).toString();
}

/**
 * 提取大括号包裹内容，支持嵌套 { ... }
 */
function readBracedGroup(str, startIdx) {
  if (str[startIdx] !== '{') return null;
  let depth = 0;
  for (let i = startIdx; i < str.length; i++) {
    if (str[i] === '{') depth += 1;
    else if (str[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        return { content: str.slice(startIdx + 1, i), endIdx: i + 1 };
      }
    }
  }
  return null;
}

/**
 * 将用户输入的常规数学公式或教材 LaTeX 公式（如 `$Q = C H^{1.5}$`、`$\tau = c + \sigma \tan\varphi$`、`$y = \frac{a x}{b + x}$`）
 * 规范化为可安全编译的代数表达式，同时保留因变量名（若有 `LHS = RHS`）
 */
export function normalizeFormulaInput(rawInput) {
  let s = String(rawInput || '').trim();
  if (!s) return { depVar: 'y', rhs: '' };

  // 剥离外层 $$...$$ 或 $...$ 以及末尾公式编号 (3.12)
  s = s
    .replace(/^\$\$|\$\$$/g, '')
    .replace(/^\$|\$$/g, '')
    .replace(/\\left|\\right/g, '')
    .replace(/\\mathrm\{([^{}]+)\}/g, '$1')
    .replace(/\\text\{([^{}]+)\}/g, '$1')
    .replace(/\s*\(\d+[.-]\d+\)\s*$/, '')
    .trim();

  // 递归展开 \frac{A}{B} 与 \dfrac{A}{B}
  for (let guard = 0; guard < 12; guard++) {
    const fracMatch = s.match(/\\d?frac\s*\{/);
    if (!fracMatch) break;
    const braceStart = fracMatch.index + fracMatch[0].length - 1;
    const numGroup = readBracedGroup(s, braceStart);
    if (!numGroup) break;
    let nextIdx = numGroup.endIdx;
    while (nextIdx < s.length && /\s/.test(s[nextIdx])) nextIdx++;
    const denGroup = readBracedGroup(s, nextIdx);
    if (!denGroup) break;
    s = `${s.slice(0, fracMatch.index)}((${numGroup.content})/(${denGroup.content}))${s.slice(
      denGroup.endIdx
    )}`;
  }

  // 展开 \sqrt[n]{A} 与 \sqrt{A}
  for (let guard = 0; guard < 8; guard++) {
    const rootN = s.match(/\\sqrt\s*\[([^\]]+)\]\s*\{/);
    if (rootN) {
      const bStart = rootN.index + rootN[0].length - 1;
      const g = readBracedGroup(s, bStart);
      if (g) {
        s = `${s.slice(0, rootN.index)}((${g.content})^(1/(${rootN[1]})))${s.slice(g.endIdx)}`;
        continue;
      }
    }
    const root2 = s.match(/\\sqrt\s*\{/);
    if (!root2) break;
    const bStart = root2.index + root2[0].length - 1;
    const g = readBracedGroup(s, bStart);
    if (!g) break;
    s = `${s.slice(0, root2.index)}sqrt(${g.content})${s.slice(g.endIdx)}`;
  }

  // LaTeX 标准初等函数与算子替换
  s = s
    .replace(
      /\\(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|exp|ln|lg|log)\b/g,
      '$1'
    )
    .replace(/\\(?:cdot|times)\b/g, '*')
    .replace(/\\div\b/g, '/')
    .replace(/[·×]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/⁻¹/g, '^(-1)');

  // 希腊字母转标准标识符
  for (const [macro, ident] of GREEK_LATEX_TO_IDENT) {
    s = s.split(macro).join(` ${ident} `);
  }
  s = s.replace(/[α-ωΔΩΦ]/g, (ch) => ` ${UNICODE_GREEK_TO_IDENT[ch] || ch} `);

  // 下标合并为单标识符（如 y_{0} -> y_0, q_{max} -> q_max），上标 ^{...} 转为 ^(...)
  s = s.replace(/([A-Za-z][A-Za-z0-9]*)_\{([A-Za-z0-9]+)\}/g, '$1_$2');
  for (let guard = 0; guard < 10; guard++) {
    const supIdx = s.indexOf('^{');
    if (supIdx === -1) break;
    const g = readBracedGroup(s, supIdx + 1);
    if (!g) break;
    s = `${s.slice(0, supIdx)}^(${g.content})${s.slice(g.endIdx)}`;
  }
  s = s.replace(/\{([^{}]+)\}/g, '($1)').replace(/\\/g, '');

  // 处理无括号前缀函数写法（如 `tan phi` -> `tan(phi)`, `ln x` -> `ln(x)`）
  s = s.replace(
    /\b(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|exp|ln|lg|log10|log2|log|sqrt)\s+([A-Za-z_][A-Za-z0-9_]*)(?!\s*[(^])/g,
    '$1($2)'
  );

  // 拆分 LHS = RHS（支持多个等号时取首段若为单变量，以及最右侧代数表达式）
  let depVar = 'y';
  let rhs = s;
  if (s.includes('=')) {
    const eqParts = s
      .split('=')
      .map((p) => p.trim())
      .filter(Boolean);
    if (eqParts.length >= 2) {
      if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(eqParts[0])) {
        depVar = eqParts[0];
      }
      rhs = eqParts[eqParts.length - 1];
    }
  }

  return { depVar, rhs: rhs.trim() };
}

/**
 * 词法切分并自动补齐隐式乘法（如 `2x` -> `2*x`、`C H^n` -> `C*H^n`、`a(1 - exp(-x))` -> `a*(1 - exp(-x))`）
 */
function tokenizeExpression(exprStr) {
  const rawTokens = [];
  let i = 0;
  const n = exprStr.length;

  while (i < n) {
    const ch = exprStr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < n && /[0-9.]/.test(exprStr[j])) j++;
      if (j < n && (exprStr[j] === 'e' || exprStr[j] === 'E')) {
        let k = j + 1;
        if (k < n && (exprStr[k] === '+' || exprStr[k] === '-')) k++;
        if (k < n && /[0-9]/.test(exprStr[k])) {
          while (k < n && /[0-9]/.test(exprStr[k])) k++;
          j = k;
        }
      }
      const numVal = Number(exprStr.slice(i, j));
      if (!Number.isFinite(numVal)) {
        throw new Error(`无法识别的数字格式: "${exprStr.slice(i, j)}"`);
      }
      rawTokens.push({ type: 'num', value: numVal });
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < n && /[A-Za-z0-9_]/.test(exprStr[j])) j++;
      const name = exprStr.slice(i, j);
      rawTokens.push({ type: 'id', name });
      i = j;
      continue;
    }
    if ('+-*/^(),'.includes(ch)) {
      rawTokens.push({ type: ch === ',' ? 'comma' : ch === '(' || ch === ')' ? ch : 'op', value: ch });
      i++;
      continue;
    }
    throw new Error(`公式包含不支持的字符 "${ch}"`);
  }

  // 插入隐式乘法运算符 '*'
  const tokens = [];
  for (let k = 0; k < rawTokens.length; k++) {
    const cur = rawTokens[k];
    if (tokens.length > 0) {
      const prev = tokens[tokens.length - 1];
      const prevIsValue =
        prev.type === 'num' ||
        prev.type === ')' ||
        (prev.type === 'id' && !(cur.type === '(' && BUILTIN_FUNCTIONS[prev.name]));
      const curStartsValue = cur.type === 'num' || cur.type === 'id' || cur.type === '(';
      if (prevIsValue && curStartsValue) {
        tokens.push({ type: 'op', value: '*' });
      }
    }
    tokens.push(cur);
  }
  return tokens;
}

/**
 * 零 eval 安全递归下降数学表达式编译器
 */
export function compileMathExpression(rawInput, options = {}) {
  const { depVar, rhs } = normalizeFormulaInput(rawInput);
  if (!rhs) {
    throw new Error('请输入有效的数学公式（例如 y = a * x^b + c）');
  }
  const tokens = tokenizeExpression(rhs);
  if (tokens.length === 0) {
    throw new Error('公式右侧表达式为空');
  }

  let pos = 0;
  const usedIdentifiers = new Set();

  const peek = () => tokens[pos] || null;
  const consume = () => tokens[pos++];

  function parseExpr() {
    let node = parseTerm();
    while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      const left = node;
      node =
        op === '+'
          ? (env) => left(env) + right(env)
          : (env) => left(env) - right(env);
    }
    return node;
  }

  function parseTerm() {
    let node = parseUnary();
    while (peek()?.type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parseUnary();
      const left = node;
      node =
        op === '*'
          ? (env) => left(env) * right(env)
          : (env) => left(env) / right(env);
    }
    return node;
  }

  function parseUnary() {
    if (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const inner = parseUnary();
      return op === '-' ? (env) => -inner(env) : inner;
    }
    return parsePower();
  }

  function parsePower() {
    const base = parsePrimary();
    if (peek()?.type === 'op' && peek().value === '^') {
      consume();
      const exponent = parseUnary();
      return (env) => Math.pow(base(env), exponent(env));
    }
    return base;
  }

  function parsePrimary() {
    const tk = peek();
    if (!tk) throw new Error('公式末尾不完整，缺少运算数');

    if (tk.type === 'num') {
      consume();
      const v = tk.value;
      return () => v;
    }

    if (tk.type === 'id') {
      consume();
      const name = tk.name;
      if (peek()?.type === '(' && BUILTIN_FUNCTIONS[name]) {
        consume(); // '('
        const args = [];
        if (peek()?.type !== ')') {
          args.push(parseExpr());
          while (peek()?.type === 'comma') {
            consume();
            args.push(parseExpr());
          }
        }
        if (peek()?.type !== ')') {
          throw new Error(`函数 ${name}(...) 缺少闭合右括号`);
        }
        consume();
        const fn = BUILTIN_FUNCTIONS[name];
        return (env) => fn(...args.map((a) => a(env)));
      }
      if (!Object.prototype.hasOwnProperty.call(BUILTIN_CONSTANTS, name)) {
        usedIdentifiers.add(name);
      }
      return (env) => {
        if (env && Object.prototype.hasOwnProperty.call(env, name)) return env[name];
        if (Object.prototype.hasOwnProperty.call(BUILTIN_CONSTANTS, name)) {
          return BUILTIN_CONSTANTS[name];
        }
        return NaN;
      };
    }

    if (tk.type === '(') {
      consume();
      const inner = parseExpr();
      if (peek()?.type !== ')') {
        throw new Error('括号未配对闭合');
      }
      consume();
      return inner;
    }

    throw new Error(`公式语法错误，意外符号 "${tk.value || tk.name}"`);
  }

  const astEval = parseExpr();
  if (pos < tokens.length) {
    const extra = tokens[pos];
    throw new Error(`公式存在多余符号 "${extra.value || extra.name}"`);
  }

  // 自动识别自变量与待拟合未知参数
  const fixedConstants = { ...(options.fixedConstants || {}) };
  const idList = Array.from(usedIdentifiers);
  let indepVar = options.xVar && usedIdentifiers.has(options.xVar) ? options.xVar : '';

  if (!indepVar) {
    const commonXOrder = [
      'x', 't', 'T', 'H', 'Z', 'Q', 'v', 'u', 'Re', 'I', 'U', 'V',
      'sigma', 'eps', 'p', 'P', 'c', 'C', 'C_e', 'f', 'omega', 'r', 's', 'z'
    ];
    for (const cand of commonXOrder) {
      if (usedIdentifiers.has(cand) && cand !== depVar) {
        indepVar = cand;
        break;
      }
    }
    if (!indepVar && idList.length > 0) {
      indepVar = idList[idList.length - 1];
    }
    if (!indepVar) indepVar = options.xVar || 'x';
  }

  // 若公式含标准物理常量 g 或 R 且还有其他待求参数，默认可自动注入标准值（也可由用户解锁拟合）
  if (usedIdentifiers.has('g') && indepVar !== 'g' && idList.length >= 3 && !('g' in fixedConstants)) {
    if (options.autoBindPhysicalConstants !== false) {
      fixedConstants.g = STD_GRAVITY_G;
    }
  }

  const paramNames = idList.filter(
    (name) => name !== indepVar && !Object.prototype.hasOwnProperty.call(fixedConstants, name)
  );

  return {
    depVar,
    indepVar,
    rhsNormalized: rhs,
    paramNames,
    fixedConstants,
    allIdentifiers: idList,
    evaluate: (xVal, paramObj = {}) =>
      astEval({
        ...fixedConstants,
        ...paramObj,
        [indepVar]: xVal
      })
  };
}

/**
 * 解析多格式实验数据文本：
 * - 两列 (x, y) 或三列 (x, y, σ_y) 竖排表格（支持制表符、逗号、空格、分号、Markdown 竖线 |）
 * - 两行或三行横排实验记录表（如第一行 `H(m): 0.05 0.10 0.15 ...`，第二行 `Q(L/s): 1.64 4.65 8.54 ...`）
 */
export function parseExperimentalData(rawText) {
  const lines = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('//') && !l.startsWith('#') && !/^\|?[\s:|-]+\|?$/.test(l));

  if (lines.length === 0) {
    return { points: [], detectedHeaders: null, layout: 'vertical' };
  }

  const extractNumbersFromLine = (ln) => {
    const matches = ln.match(/[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g) || [];
    return matches.map(Number).filter(Number.isFinite);
  };

  // 检测两行/三行横排实验数据表（工科实验讲义常见格式）
  if (lines.length >= 2 && lines.length <= 3) {
    const rowParsed = lines.map((ln) => {
      const cleaned = ln.replace(/^\|+|\|+$/g, '').trim();
      // 提取行首非数字标签（如 `水头 H (m):`）
      const headMatch = cleaned.match(/^([^\d+-]+?)[：:,\t|]\s*(.+)$/);
      const labelStr = headMatch ? headMatch[1].trim() : '';
      const bodyStr = headMatch ? headMatch[2] : cleaned;
      const cells = bodyStr
        .split(/[\t,;，；|\s]+/)
        .map((c) => Number(c.trim()))
        .filter(Number.isFinite);
      return { labelStr, nums: cells };
    });

    if (
      rowParsed[0].nums.length >= 4 &&
      rowParsed[0].nums.length === rowParsed[1].nums.length &&
      (lines.length === 2 || rowParsed[2].nums.length === rowParsed[0].nums.length)
    ) {
      const parseHeaderUnit = (h) => {
        if (!h) return { label: '', unit: '' };
        const m = h.match(/^(.+?)\s*[(（[]([^)）\]]+)[)）\]]$/);
        return m ? { label: m[1].trim(), unit: m[2].trim() } : { label: h, unit: '' };
      };
      const hX = parseHeaderUnit(rowParsed[0].labelStr);
      const hY = parseHeaderUnit(rowParsed[1].labelStr);
      const points = rowParsed[0].nums.map((xv, idx) => ({
        id: idx + 1,
        x: xv,
        y: rowParsed[1].nums[idx],
        sigmaY: lines.length === 3 ? Math.abs(rowParsed[2].nums[idx]) || null : null,
        enabled: true
      }));
      return {
        points,
        detectedHeaders:
          hX.label || hY.label
            ? { xLabel: hX.label, xUnit: hX.unit, yLabel: hY.label, yUnit: hY.unit }
            : null,
        layout: 'horizontal'
      };
    }
  }

  // 常规竖排多行表格解析
  let detectedHeaders = null;
  const points = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const rawLine = lines[idx].replace(/^\|+|\|+$/g, '').trim();
    const parts = rawLine
      .split(/\t|,|;|，|；|\||\s+/)
      .map((p) => p.trim())
      .filter(Boolean);

    if (idx === 0 && parts.length >= 2 && parts.every((p) => Number.isNaN(Number(p)))) {
      const rawCols = rawLine
        .split(/\t|,|;|，|；|\|/)
        .map((p) => p.trim())
        .filter(Boolean);
      const cols = rawCols.length >= 2 ? rawCols : parts;
      const parseCol = (c) => {
        const m = String(c || '').match(/^(.+?)\s*[(（[]([^)）\]]+)[)）\]]$/);
        return m ? { label: m[1].trim(), unit: m[2].trim() } : { label: c || '', unit: '' };
      };
      const cx = parseCol(cols[0]);
      const cy = parseCol(cols[1]);
      detectedHeaders = { xLabel: cx.label, xUnit: cx.unit, yLabel: cy.label, yUnit: cy.unit };
      continue;
    }

    const nums = parts.map(Number).filter(Number.isFinite);
    const fallbackNums = nums.length >= 2 ? nums : extractNumbersFromLine(rawLine);
    if (fallbackNums.length >= 2) {
      // 若每行带序号列（第 1 列为 1, 2, 3... 且共 4 列以上），优先识别前两列或带误差三列
      points.push({
        id: points.length + 1,
        x: fallbackNums[0],
        y: fallbackNums[1],
        sigmaY:
          fallbackNums.length >= 3 && fallbackNums[2] > 0 ? fallbackNums[2] : null,
        enabled: true
      });
    }
  }

  return { points, detectedHeaders, layout: 'vertical' };
}

/**
 * 列主元高斯消元法求解线性方程组 A * x = b
 */
export function solveLinearSystem(A, b) {
  const m = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < m; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < m; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxAbs) {
        maxAbs = v;
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-15) return null;
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }
    const pivot = M[col][col];
    for (let r = col + 1; r < m; r++) {
      const factor = M[r][col] / pivot;
      if (factor === 0) continue;
      for (let c = col; c <= m; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  const x = new Array(m).fill(0);
  for (let r = m - 1; r >= 0; r--) {
    let sum = M[r][m];
    for (let c = r + 1; c < m; c++) sum -= M[r][c] * x[c];
    x[r] = sum / M[r][r];
    if (!Number.isFinite(x[r])) return null;
  }
  return x;
}

/**
 * 方阵求逆（用于计算协方差矩阵 (J^T W J)^{-1}）
 */
function invertMatrix(A) {
  const m = A.length;
  const invCols = [];
  for (let col = 0; col < m; col++) {
    const e = new Array(m).fill(0);
    e[col] = 1;
    const sol = solveLinearSystem(A, e);
    if (!sol) return null;
    invCols.push(sol);
  }
  const inv = Array.from({ length: m }, () => new Array(m).fill(0));
  for (let r = 0; r < m; r++) {
    for (let c = 0; c < m; c++) {
      inv[r][c] = invCols[c][r];
    }
  }
  return inv;
}

/**
 * 阻尼最小二乘法（Levenberg-Marquardt）非线性回归求解器
 * 在原始 y 空间直接最小化加权残差平方和，避免简单对数线性化带来的大值权重偏移，并精确给出各参数标准不确定度
 */
export function levenbergMarquardt({
  xs,
  ys,
  weights,
  fn, // (x, paramsArray) => yHat
  initialParams,
  maxIter = 120,
  tol = 1e-10
}) {
  const n = xs.length;
  const p = initialParams.length;
  if (p === 0) {
    let sse = 0;
    for (let i = 0; i < n; i++) {
      const r = ys[i] - fn(xs[i], []);
      if (!Number.isFinite(r)) return null;
      sse += weights[i] * r * r;
    }
    return { params: [], sse, cov: [], converged: true, iterations: 0 };
  }

  let theta = initialParams.map((v) => (Number.isFinite(v) ? v : 1));
  const computeResiduals = (cand) => {
    const res = new Array(n);
    let sse = 0;
    for (let i = 0; i < n; i++) {
      const yh = fn(xs[i], cand);
      if (!Number.isFinite(yh)) return null;
      const r = ys[i] - yh;
      res[i] = r;
      sse += weights[i] * r * r;
    }
    return Number.isFinite(sse) ? { res, sse } : null;
  };

  let cur = computeResiduals(theta);
  if (!cur) return null;

  let lambda = 1e-3;
  let converged = false;
  let iter = 0;

  for (iter = 0; iter < maxIter; iter++) {
    // 中心差分计算雅可比矩阵 J[i][j] = df(x_i)/d(theta_j)
    const J = Array.from({ length: n }, () => new Array(p).fill(0));
    for (let j = 0; j < p; j++) {
      const h = Math.max(1e-7, 1e-5 * Math.abs(theta[j]));
      const plus = [...theta];
      const minus = [...theta];
      plus[j] += h;
      minus[j] -= h;
      for (let i = 0; i < n; i++) {
        const fp = fn(xs[i], plus);
        const fm = fn(xs[i], minus);
        if (Number.isFinite(fp) && Number.isFinite(fm)) {
          J[i][j] = (fp - fm) / (2 * h);
        } else if (Number.isFinite(fp)) {
          J[i][j] = (fp - (ys[i] - cur.res[i])) / h;
        } else {
          J[i][j] = 0;
        }
      }
    }

    // 组装正规方程 (J^T W J + lambda * diag) * delta = J^T W r
    const JTJ = Array.from({ length: p }, () => new Array(p).fill(0));
    const JTr = new Array(p).fill(0);
    for (let i = 0; i < n; i++) {
      const w = weights[i];
      const ri = cur.res[i];
      for (let j = 0; j < p; j++) {
        const wJij = w * J[i][j];
        JTr[j] += wJij * ri;
        for (let k = j; k < p; k++) {
          JTJ[j][k] += wJij * J[i][k];
        }
      }
    }
    for (let j = 0; j < p; j++) {
      for (let k = 0; k < j; k++) JTJ[j][k] = JTJ[k][j];
    }

    const aug = JTJ.map((row, j) => {
      const copy = [...row];
      const diagScale = Math.max(1e-14, copy[j]);
      copy[j] += lambda * diagScale;
      return copy;
    });

    const delta = solveLinearSystem(aug, JTr);
    if (!delta) {
      lambda *= 10;
      if (lambda > 1e12) break;
      continue;
    }

    const stepNorm = Math.sqrt(delta.reduce((s, d) => s + d * d, 0));
    const paramNorm = Math.sqrt(theta.reduce((s, v) => s + v * v, 0)) + 1e-12;
    if (stepNorm / paramNorm < tol) {
      converged = true;
      break;
    }

    const trialTheta = theta.map((v, j) => v + delta[j]);
    const trial = computeResiduals(trialTheta);

    if (trial && trial.sse < cur.sse) {
      const relImprove = (cur.sse - trial.sse) / (cur.sse + 1e-18);
      theta = trialTheta;
      cur = trial;
      lambda = Math.max(1e-9, lambda * 0.35);
      if (relImprove < tol) {
        converged = true;
        break;
      }
    } else {
      lambda *= 6;
      if (lambda > 1e12) break;
    }
  }

  // 在收敛点处计算精确雅可比与协方差底座 (J^T W J)^{-1}
  const JFinal = Array.from({ length: n }, () => new Array(p).fill(0));
  for (let j = 0; j < p; j++) {
    const h = Math.max(1e-7, 1e-5 * Math.abs(theta[j]));
    const plus = [...theta];
    const minus = [...theta];
    plus[j] += h;
    minus[j] -= h;
    for (let i = 0; i < n; i++) {
      const fp = fn(xs[i], plus);
      const fm = fn(xs[i], minus);
      JFinal[i][j] = Number.isFinite(fp) && Number.isFinite(fm) ? (fp - fm) / (2 * h) : 0;
    }
  }
  const JTJFinal = Array.from({ length: p }, () => new Array(p).fill(0));
  for (let i = 0; i < n; i++) {
    const w = weights[i];
    for (let j = 0; j < p; j++) {
      for (let k = j; k < p; k++) {
        JTJFinal[j][k] += w * JFinal[i][j] * JFinal[i][k];
      }
    }
  }
  for (let j = 0; j < p; j++) {
    for (let k = 0; k < j; k++) JTJFinal[j][k] = JTJFinal[k][j];
    JTJFinal[j][j] += 1e-14; // 数值稳定微正则
  }
  const jtjInv = invertMatrix(JTJFinal);

  return {
    params: theta,
    sse: cur.sse,
    jtjInv,
    converged,
    iterations: iter + 1
  };
}

/**
 * 简单加权线性最小二乘 y = a * u + b
 */
function fitSimpleWLS(us, vs, ws) {
  let sw = 0;
  let su = 0;
  let sv = 0;
  let suu = 0;
  let suv = 0;
  for (let i = 0; i < us.length; i++) {
    const w = ws[i];
    sw += w;
    su += w * us[i];
    sv += w * vs[i];
    suu += w * us[i] * us[i];
    suv += w * us[i] * vs[i];
  }
  const det = sw * suu - su * su;
  if (Math.abs(det) < 1e-18) return null;
  const a = (sw * suv - su * sv) / det;
  const b = (suu * sv - su * suv) / det;
  const jtjInv = [
    [sw / det, -su / det],
    [-su / det, suu / det]
  ];
  return { a, b, jtjInv };
}

/**
 * 支持的本科工科标准拟合模型列表
 */
export const FITTING_MODEL_CATALOG = [
  {
    id: 'auto',
    name: '智能择优推荐 (Auto)',
    shortFormula: '自动遍历比选最优 R²_adj / AIC',
    category: '智能',
    minPoints: 3
  },
  {
    id: 'linear',
    name: '线性回归',
    shortFormula: 'y = a·x + b',
    category: '基础代数',
    minPoints: 2
  },
  {
    id: 'proportional',
    name: '过原点比例线性',
    shortFormula: 'y = k·x',
    category: '基础代数',
    minPoints: 2
  },
  {
    id: 'polynomial',
    name: '多项式拟合 (2~5阶)',
    shortFormula: 'y = a₀ + a₁x + a₂x² + …',
    category: '基础代数',
    minPoints: 3
  },
  {
    id: 'power',
    name: '幂函数律定',
    shortFormula: 'y = a·x^b',
    category: '水力/流体/水文',
    minPoints: 2
  },
  {
    id: 'exponential',
    name: '指数增长/衰减',
    shortFormula: 'y = a·e^(b·x)',
    category: '动力学/衰减',
    minPoints: 2
  },
  {
    id: 'exp_relaxation',
    name: '带基线一阶指数弛豫',
    shortFormula: 'y = y₀ + A·e^(-x/τ)',
    category: '电路/自控/热工',
    minPoints: 3
  },
  {
    id: 'logarithmic',
    name: '对数分布拟合',
    shortFormula: 'y = a·ln(x) + b',
    category: '土力/流体/伯德图',
    minPoints: 2
  },
  {
    id: 'reciprocal',
    name: '双曲倒数模型',
    shortFormula: 'y = a + b / x',
    category: '热工/物化',
    minPoints: 2
  },
  {
    id: 'arrhenius',
    name: '阿伦尼乌斯热激活',
    shortFormula: 'k = A·exp(-Ea / (R·T))',
    category: '化工/材料/物化',
    minPoints: 2
  },
  {
    id: 'langmuir',
    name: '朗格缪尔/米氏饱和',
    shortFormula: 'y = (y_max·x) / (K + x)',
    category: '化工/环工/生化',
    minPoints: 3
  },
  {
    id: 'logistic',
    name: 'S型 Logistic 跃迁',
    shortFormula: 'y = L / (1 + e^(-k(x - x₀)))',
    category: '材料转变/滴定',
    minPoints: 4
  },
  {
    id: 'sinusoidal',
    name: '正弦稳态谐波',
    shortFormula: 'y = y₀ + A·sin(ω·x + φ)',
    category: '机械振动/电信号',
    minPoints: 4
  },
  {
    id: 'gaussian',
    name: '高斯特征峰分布',
    shortFormula: 'y = y₀ + A·exp(-(x-μ)²/(2σ²))',
    category: '光谱/测量误差',
    minPoints: 4
  },
  {
    id: 'custom',
    name: '自定义科学公式 (支持 LaTeX)',
    shortFormula: '任意自定义方程非线性拟合/绘图',
    category: '自定义',
    minPoints: 1
  }
];

/**
 * 格式化带正负号的二项拼接（如 `+ 3.12` 或 `- 0.45`）
 */
function signedTermLatex(val, suffix = '') {
  const sign = val >= 0 ? '+' : '-';
  return `${sign} ${formatSciLatex(Math.abs(val))}${suffix}`;
}

function signedTermPlain(val, suffix = '') {
  const sign = val >= 0 ? '+' : '-';
  return `${sign} ${formatSciNumber(Math.abs(val))}${suffix}`;
}

/**
 * 针对单一具体模型执行拟合并构造方程与预测函数
 */
function fitSingleModelCore(modelId, xs, ys, ws, options = {}) {
  const n = xs.length;
  const xSym = options.xSymbol || 'x';
  const ySym = options.ySymbol || 'y';
  const xTex = symbolToLatex(xSym);
  const yTex = symbolToLatex(ySym);

  // 1. 线性 y = a x + b
  if (modelId === 'linear') {
    if (n < 2) return null;
    const wls = fitSimpleWLS(xs, ys, ws);
    if (!wls) return null;
    const { a, b, jtjInv } = wls;
    const fn = (x) => a * x + b;
    return {
      modelId: 'linear',
      modelName: '线性回归',
      paramMeta: [
        { name: 'a', label: '斜率 (比例梯度)' },
        { name: 'b', label: '截距 (零点基准)' }
      ],
      params: [a, b],
      jtjInv,
      predict: fn,
      equationLatex: `\\hat{${yTex}} = ${formatSciLatex(a)}\\,${xTex} ${signedTermLatex(b)}`,
      equationPlain: `${ySym} = ${formatSciNumber(a)} * ${xSym} ${signedTermPlain(b)}`,
      pythonExpr: `${formatSciNumber(a, 6)} * x ${signedTermPlain(b)}`
    };
  }

  // 2. 过原点比例 y = k x
  if (modelId === 'proportional') {
    if (n < 1) return null;
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < n; i++) {
      sxx += ws[i] * xs[i] * xs[i];
      sxy += ws[i] * xs[i] * ys[i];
    }
    if (sxx < 1e-18) return null;
    const k = sxy / sxx;
    return {
      modelId: 'proportional',
      modelName: '过原点比例线性',
      paramMeta: [{ name: 'k', label: '比例系数' }],
      params: [k],
      jtjInv: [[1 / sxx]],
      predict: (x) => k * x,
      equationLatex: `\\hat{${yTex}} = ${formatSciLatex(k)}\\,${xTex}`,
      equationPlain: `${ySym} = ${formatSciNumber(k)} * ${xSym}`,
      pythonExpr: `${formatSciNumber(k, 6)} * x`
    };
  }

  // 3. 多项式拟合 y = a0 + a1 x + ... + am x^m（采用中心化缩放消除高阶病态范德蒙矩阵误差，再无损还原原始系数！）
  if (modelId === 'polynomial') {
    const deg = Math.min(Math.max(2, Number(options.polyDegree) || 2), Math.min(5, n - 1));
    if (n <= deg) return null;
    const xMean = xs.reduce((s, v) => s + v, 0) / n;
    const xSpan = Math.max(1e-9, (Math.max(...xs) - Math.min(...xs)) / 2);
    const zs = xs.map((x) => (x - xMean) / xSpan);
    const m = deg + 1;

    const G = Array.from({ length: m }, () => new Array(m).fill(0));
    const rhs = new Array(m).fill(0);
    for (let i = 0; i < n; i++) {
      const w = ws[i];
      const zPow = new Array(2 * deg + 1).fill(1);
      for (let k = 1; k <= 2 * deg; k++) zPow[k] = zPow[k - 1] * zs[i];
      for (let r = 0; r < m; r++) {
        rhs[r] += w * ys[i] * zPow[r];
        for (let c = r; c < m; c++) {
          G[r][c] += w * zPow[r + c];
        }
      }
    }
    for (let r = 0; r < m; r++) {
      for (let c = 0; c < r; c++) G[r][c] = G[c][r];
    }
    const betaZ = solveLinearSystem(G, rhs);
    if (!betaZ) return null;

    // 将中心化多项式 sum betaZ[k] * ((x - xMean)/xSpan)^k 展开还原为原始幂基 sum a[j] * x^j
    const binom = (nB, kB) => {
      let res = 1;
      for (let i = 1; i <= kB; i++) res = (res * (nB - i + 1)) / i;
      return res;
    };
    const coeffs = new Array(m).fill(0);
    const T = Array.from({ length: m }, () => new Array(m).fill(0)); // da_j / d(betaZ_k)
    for (let k = 0; k < m; k++) {
      const invScale = 1 / Math.pow(xSpan, k);
      for (let j = 0; j <= k; j++) {
        const tjk = invScale * binom(k, j) * Math.pow(-xMean, k - j);
        coeffs[j] += betaZ[k] * tjk;
        T[j][k] = tjk;
      }
    }

    // 变换协方差底座 T * G^{-1} * T^T
    const gInv = invertMatrix(G);
    let jtjInv = null;
    if (gInv) {
      jtjInv = Array.from({ length: m }, () => new Array(m).fill(0));
      for (let i = 0; i < m; i++) {
        for (let j = 0; j < m; j++) {
          let sum = 0;
          for (let p1 = 0; p1 < m; p1++) {
            for (let p2 = 0; p2 < m; p2++) {
              sum += T[i][p1] * gInv[p1][p2] * T[j][p2];
            }
          }
          jtjInv[i][j] = sum;
        }
      }
    }

    // 按降幂构造方程展示
    const latexTerms = [];
    const plainTerms = [];
    for (let k = deg; k >= 0; k--) {
      const ak = coeffs[k];
      const powTex = k === 0 ? '' : k === 1 ? `\\,${xTex}` : `\\,${xTex}^{${k}}`;
      const powPlain = k === 0 ? '' : k === 1 ? ` * ${xSym}` : ` * ${xSym}^${k}`;
      if (k === deg) {
        latexTerms.push(`${formatSciLatex(ak)}${powTex}`);
        plainTerms.push(`${formatSciNumber(ak)}${powPlain}`);
      } else {
        latexTerms.push(signedTermLatex(ak, powTex));
        plainTerms.push(signedTermPlain(ak, powPlain));
      }
    }

    return {
      modelId: 'polynomial',
      modelName: `${deg} 阶多项式回归`,
      polyDegree: deg,
      paramMeta: coeffs.map((_, k) => ({
        name: `a_${k}`,
        label: k === 0 ? '常数项' : `${k} 次项系数`
      })),
      params: coeffs,
      jtjInv,
      predict: (x) => {
        // 用中心化霍纳法则求值，数值精度极高
        const z = (x - xMean) / xSpan;
        let acc = betaZ[deg];
        for (let k = deg - 1; k >= 0; k--) acc = acc * z + betaZ[k];
        return acc;
      },
      equationLatex: `\\hat{${yTex}} = ${latexTerms.join(' ')}`,
      equationPlain: `${ySym} = ${plainTerms.join(' ')}`,
      pythonExpr: coeffs
        .map((c, k) => `${formatSciNumber(c, 6)}${k === 0 ? '' : k === 1 ? '*x' : `*x**${k}`}`)
        .join(' + ')
        .replace(/\+\s*-/g, '- ')
    };
  }

  // 4. 幂函数 y = a * x^b（需 x > 0）
  if (modelId === 'power') {
    const posIdx = xs
      .map((x, i) => (x > 0 && ys[i] > 0 ? i : -1))
      .filter((i) => i !== -1);
    if (posIdx.length < 2 || xs.some((x) => x <= 0)) return null;
    const lx = posIdx.map((i) => Math.log(xs[i]));
    const ly = posIdx.map((i) => Math.log(ys[i]));
    const lw = posIdx.map((i) => ws[i]);
    const lin = fitSimpleWLS(lx, ly, lw);
    if (!lin) return null;
    const initA = Math.exp(lin.b);
    const initB = lin.a;

    const lm = levenbergMarquardt({
      xs,
      ys,
      weights: ws,
      fn: (x, [a, b]) => (x > 0 ? a * Math.pow(x, b) : x === 0 && b > 0 ? 0 : NaN),
      initialParams: [initA, initB]
    });
    const [a, b] = lm ? lm.params : [initA, initB];
    return {
      modelId: 'power',
      modelName: '幂函数回归',
      paramMeta: [
        { name: 'a', label: '综合比例系数' },
        { name: 'b', label: '幂指数 (标度律阶数)' }
      ],
      params: [a, b],
      jtjInv: lm?.jtjInv || null,
      predict: (x) => (x > 0 ? a * Math.pow(x, b) : x === 0 && b >= 0 ? (b === 0 ? a : 0) : NaN),
      equationLatex: `\\hat{${yTex}} = ${formatSciLatex(a)}\\,${xTex}^{${formatSciLatex(b)}}`,
      equationPlain: `${ySym} = ${formatSciNumber(a)} * ${xSym}^(${formatSciNumber(b)})`,
      pythonExpr: `${formatSciNumber(a, 6)} * (x ** ${formatSciNumber(b, 6)})`
    };
  }

  // 5. 指数模型 y = a * e^(b x)
  if (modelId === 'exponential') {
    const posIdx = ys.map((y, i) => (y > 0 ? i : -1)).filter((i) => i !== -1);
    const negIdx = ys.map((y, i) => (y < 0 ? i : -1)).filter((i) => i !== -1);
    let initA = 1;
    let initB = 0.1;
    if (posIdx.length >= 2) {
      const lin = fitSimpleWLS(
        posIdx.map((i) => xs[i]),
        posIdx.map((i) => Math.log(ys[i])),
        posIdx.map((i) => ws[i])
      );
      if (lin) {
        initA = Math.exp(lin.b);
        initB = lin.a;
      }
    } else if (negIdx.length >= 2) {
      const lin = fitSimpleWLS(
        negIdx.map((i) => xs[i]),
        negIdx.map((i) => Math.log(-ys[i])),
        negIdx.map((i) => ws[i])
      );
      if (lin) {
        initA = -Math.exp(lin.b);
        initB = lin.a;
      }
    } else {
      return null;
    }

    const lm = levenbergMarquardt({
      xs,
      ys,
      weights: ws,
      fn: (x, [a, b]) => a * Math.exp(b * x),
      initialParams: [initA, initB]
    });
    const [a, b] = lm ? lm.params : [initA, initB];
    return {
      modelId: 'exponential',
      modelName: '指数回归',
      paramMeta: [
        { name: 'a', label: '初始幅值系数' },
        { name: 'b', label: '指数增长/衰减率' }
      ],
      params: [a, b],
      jtjInv: lm?.jtjInv || null,
      predict: (x) => a * Math.exp(b * x),
      equationLatex: `\\hat{${yTex}} = ${formatSciLatex(a)}\\,e^{${formatSciLatex(b)}\\,${xTex}}`,
      equationPlain: `${ySym} = ${formatSciNumber(a)} * exp(${formatSciNumber(b)} * ${xSym})`,
      pythonExpr: `${formatSciNumber(a, 6)} * np.exp(${formatSciNumber(b, 6)} * x)`
    };
  }

  // 6. 带基线一阶指数弛豫 y = y0 + A * exp(-x / tau)
  if (modelId === 'exp_relaxation') {
    if (n < 3) return null;
    const sorted = xs
      .map((x, i) => ({ x, y: ys[i] }))
      .sort((p1, p2) => p1.x - p2.x);
    const spanX = Math.max(1e-6, sorted[n - 1].x - sorted[0].x);
    const yStart = sorted[0].y;
    const yEnd = sorted[n - 1].y;
    const initY0 = yEnd;
    const initAmp = yStart - yEnd || 1;
    const initTau = spanX / 2.5;

    const lm = levenbergMarquardt({
      xs,
      ys,
      weights: ws,
      fn: (x, [y0, amp, tau]) =>
        Math.abs(tau) < 1e-12 ? NaN : y0 + amp * Math.exp(-x / tau),
      initialParams: [initY0, initAmp, initTau],
      maxIter: 160
    });
    if (!lm) return null;
    const [y0, amp, tau] = lm.params;
    return {
      modelId: 'exp_relaxation',
      modelName: '一阶指数弛豫回归',
      paramMeta: [
        { name: 'y_0', label: '稳态基线渐近值' },
        { name: 'A', label: '瞬态幅值差' },
        { name: 'tau', label: '特征时间/空间常数 τ' }
      ],
      params: [y0, amp, tau],
      jtjInv: lm.jtjInv,
      predict: (x) => y0 + amp * Math.exp(-x / tau),
      equationLatex: `\\hat{${yTex}} = ${formatSciLatex(y0)} ${signedTermLatex(
        amp,
        `\\,e^{-${xTex} / ${formatSciLatex(tau)}}`
      )}`,
      equationPlain: `${ySym} = ${formatSciNumber(y0)} ${signedTermPlain(
        amp,
        ` * exp(-${xSym} / ${formatSciNumber(tau)})`
      )}`,
      pythonExpr: `${formatSciNumber(y0, 6)} + (${formatSciNumber(amp, 6)}) * np.exp(-x / ${formatSciNumber(tau, 6)})`
    };
  }

  // 7. 对数模型 y = a * ln(x) + b（需 x > 0）
  if (modelId === 'logarithmic') {
    if (n < 2 || xs.some((x) => x <= 0)) return null;
    const lx = xs.map((x) => Math.log(x));
    const lin = fitSimpleWLS(lx, ys, ws);
    if (!lin) return null;
    const { a, b, jtjInv } = lin;
    return {
      modelId: 'logarithmic',
      modelName: '对数分布回归',
      paramMeta: [
        { name: 'a', label: '对数梯度系数' },
        { name: 'b', label: '基准常数项 (x=1 处)' }
      ],
      params: [a, b],
      jtjInv,
      predict: (x) => (x > 0 ? a * Math.log(x) + b : NaN),
      equationLatex: `\\hat{${yTex}} = ${formatSciLatex(a)}\\,\\ln(${xTex}) ${signedTermLatex(b)}`,
      equationPlain: `${ySym} = ${formatSciNumber(a)} * ln(${xSym}) ${signedTermPlain(b)}`,
      pythonExpr: `${formatSciNumber(a, 6)} * np.log(x) ${signedTermPlain(b)}`
    };
  }

  // 8. 双曲倒数模型 y = a + b / x（需 x != 0）
  if (modelId === 'reciprocal') {
    if (n < 2 || xs.some((x) => Math.abs(x) < 1e-15)) return null;
    const invX = xs.map((x) => 1 / x);
    const lin = fitSimpleWLS(invX, ys, ws);
    if (!lin) return null;
    const a = lin.b;
    const b = lin.a;
    const jtjInv = lin.jtjInv
      ? [
          [lin.jtjInv[1][1], lin.jtjInv[1][0]],
          [lin.jtjInv[0][1], lin.jtjInv[0][0]]
        ]
      : null;
    return {
      modelId: 'reciprocal',
      modelName: '双曲倒数回归',
      paramMeta: [
        { name: 'a', label: '渐近极限值 (x→∞)' },
        { name: 'b', label: '反比强度系数' }
      ],
      params: [a, b],
      jtjInv,
      predict: (x) => (Math.abs(x) > 1e-15 ? a + b / x : NaN),
      equationLatex: `\\hat{${yTex}} = ${formatSciLatex(a)} ${signedTermLatex(
        b,
        `\\,\\frac{1}{${xTex}}`
      )}`,
      equationPlain: `${ySym} = ${formatSciNumber(a)} ${signedTermPlain(b, ` / ${xSym}`)}`,
      pythonExpr: `${formatSciNumber(a, 6)} + (${formatSciNumber(b, 6)}) / x`
    };
  }

  // 9. 阿伦尼乌斯热激活模型 k = A * exp(-Ea / (R * T))（T > 0，单位 K，Ea 单位 J/mol）
  if (modelId === 'arrhenius') {
    if (n < 2 || xs.some((x) => x <= 0) || ys.some((y) => y <= 0)) return null;
    const invT = xs.map((t) => 1 / t);
    const lnK = ys.map((y) => Math.log(y));
    const lin = fitSimpleWLS(invT, lnK, ws);
    if (!lin) return null;
    // ln(k) = ln(A) - (Ea / R) * (1/T) => slope = -Ea/R, intercept = ln(A)
    const initLnA = lin.b;
    const initEa = -lin.a * GAS_CONSTANT_R;

    // 用 (lnA, Ea_kJ) 参数化提升 LM 条件数稳定性！
    const lm = levenbergMarquardt({
      xs,
      ys,
      weights: ws,
      fn: (T, [lnA, eaKj]) => Math.exp(lnA - (eaKj * 1000) / (GAS_CONSTANT_R * T)),
      initialParams: [initLnA, initEa / 1000],
      maxIter: 140
    });
    const [lnA, eaKj] = lm ? lm.params : [initLnA, initEa / 1000];
    const preFactorA = Math.exp(lnA);
    return {
      modelId: 'arrhenius',
      modelName: '阿伦尼乌斯动力学拟合',
      paramMeta: [
        { name: 'lnA', label: '指前因子对数 ln(A)' },
        { name: 'E_a', label: '摩尔表观活化能 Ea [kJ/mol]' }
      ],
      params: [lnA, eaKj],
      derivedPreFactorA: preFactorA,
      jtjInv: lm?.jtjInv || null,
      predict: (T) => (T > 0 ? Math.exp(lnA - (eaKj * 1000) / (GAS_CONSTANT_R * T)) : NaN),
      equationLatex: `\\hat{${yTex}} = ${formatSciLatex(
        preFactorA
      )}\\,\\exp\\!\\left(-\\frac{${formatSciLatex(eaKj * 1000)}}{R\\,${xTex}}\\right)`,
      equationPlain: `${ySym} = ${formatSciNumber(preFactorA)} * exp(-${formatSciNumber(
        eaKj * 1000
      )} / (8.3145 * ${xSym}))`,
      pythonExpr: `np.exp(${formatSciNumber(lnA, 6)} - (${formatSciNumber(eaKj * 1000, 6)}) / (8.3144626 * x))`
    };
  }

  // 10. 朗格缪尔 / 米氏饱和模型 y = (y_max * x) / (K + x)
  if (modelId === 'langmuir') {
    if (n < 3 || xs.some((x) => x < 0)) return null;
    const posPairs = xs
      .map((x, i) => ({ x, y: ys[i], w: ws[i] }))
      .filter((p) => p.x > 0 && p.y > 0);
    if (posPairs.length < 2) return null;
    // Hanes-Woolf 线性化初值：x / y = K / y_max + (1 / y_max) * x
    const hw = fitSimpleWLS(
      posPairs.map((p) => p.x),
      posPairs.map((p) => p.x / p.y),
      posPairs.map((p) => p.w)
    );
    const maxYObs = Math.max(...ys);
    const initYMax = hw && hw.a > 1e-12 ? 1 / hw.a : maxYObs * 1.25;
    const initK = hw && hw.a > 1e-12 && hw.b > 0 ? hw.b / hw.a : (Math.max(...xs) - Math.min(...xs)) * 0.3 + 1e-3;

    const lm = levenbergMarquardt({
      xs,
      ys,
      weights: ws,
      fn: (x, [yMax, K]) => (Math.abs(K + x) < 1e-14 ? NaN : (yMax * x) / (K + x)),
      initialParams: [initYMax, Math.max(1e-6, initK)],
      maxIter: 150
    });
    if (!lm) return null;
    const [yMax, K] = lm.params;
    return {
      modelId: 'langmuir',
      modelName: '朗格缪尔/米氏饱和回归',
      paramMeta: [
        { name: 'y_max', label: '饱和极限容量 y_max' },
        { name: 'K', label: '半饱和特征常数 K' }
      ],
      params: [yMax, K],
      jtjInv: lm.jtjInv,
      predict: (x) => (yMax * x) / (K + x),
      equationLatex: `\\hat{${yTex}} = \\frac{${formatSciLatex(yMax)}\\,${xTex}}{${formatSciLatex(
        K
      )} + ${xTex}}`,
      equationPlain: `${ySym} = (${formatSciNumber(yMax)} * ${xSym}) / (${formatSciNumber(
        K
      )} + ${xSym})`,
      pythonExpr: `(${formatSciNumber(yMax, 6)} * x) / (${formatSciNumber(K, 6)} + x)`
    };
  }

  // 11. S 型 Logistic 跃迁 y = L / (1 + exp(-k * (x - x0)))
  if (modelId === 'logistic') {
    if (n < 4) return null;
    const maxY = Math.max(...ys);
    const minY = Math.min(...ys);
    if (maxY <= 0) return null;
    const initL = maxY * 1.05;
    const midY = (maxY + Math.max(0, minY)) / 2;
    let closestIdx = 0;
    for (let i = 1; i < n; i++) {
      if (Math.abs(ys[i] - midY) < Math.abs(ys[closestIdx] - midY)) closestIdx = i;
    }
    const initX0 = xs[closestIdx];
    const spanX = Math.max(1e-6, Math.max(...xs) - Math.min(...xs));
    const trendSign = ys[n - 1] >= ys[0] ? 1 : -1;
    const initK = (trendSign * 4) / spanX;

    const lm = levenbergMarquardt({
      xs,
      ys,
      weights: ws,
      fn: (x, [L, k, x0]) => L / (1 + Math.exp(-k * (x - x0))),
      initialParams: [initL, initK, initX0],
      maxIter: 180
    });
    if (!lm) return null;
    const [L, k, x0] = lm.params;
    return {
      modelId: 'logistic',
      modelName: 'Logistic S型生长/跃迁回归',
      paramMeta: [
        { name: 'L', label: '上渐近饱和阈值 L' },
        { name: 'k', label: '陡度增长速率 k' },
        { name: 'x_0', label: '拐点中心位置 x₀' }
      ],
      params: [L, k, x0],
      jtjInv: lm.jtjInv,
      predict: (x) => L / (1 + Math.exp(-k * (x - x0))),
      equationLatex: `\\hat{${yTex}} = \\frac{${formatSciLatex(
        L
      )}}{1 + \\exp\\!\\left(-${formatSciLatex(k)}\\,(${xTex} ${signedTermLatex(-x0)})\\right)}`,
      equationPlain: `${ySym} = ${formatSciNumber(L)} / (1 + exp(-${formatSciNumber(
        k
      )} * (${xSym} ${signedTermPlain(-x0)})))`,
      pythonExpr: `${formatSciNumber(L, 6)} / (1 + np.exp(-(${formatSciNumber(k, 6)}) * (x - (${formatSciNumber(x0, 6)}))))`
    };
  }

  // 12. 正弦稳态谐波 y = y0 + A * sin(omega * x + phi)
  if (modelId === 'sinusoidal') {
    if (n < 4) return null;
    const yMean = ys.reduce((s, v) => s + v, 0) / n;
    const spanX = Math.max(1e-6, Math.max(...xs) - Math.min(...xs));
    // 周期图谱扫描估计主角频率 omega，再通过线性最小二乘求 sin/cos 分量精确初值！
    let bestOmega = (2 * Math.PI) / spanX;
    let bestLinSse = Infinity;
    let bestInit = [yMean, (Math.max(...ys) - Math.min(...ys)) / 2 || 1, bestOmega, 0];

    const maxCycles = Math.max(4, Math.floor(n / 2));
    const gridSteps = Math.min(240, maxCycles * 32);
    for (let g = 1; g <= gridSteps; g++) {
      const cycles = (0.35 + (g / gridSteps) * maxCycles);
      const omega = (2 * Math.PI * cycles) / spanX;
      // 线性解 y = c0 + c1*sin(w x) + c2*cos(w x)
      const M = [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0]
      ];
      const rhs = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        const s = Math.sin(omega * xs[i]);
        const c = Math.cos(omega * xs[i]);
        const basis = [1, s, c];
        for (let r = 0; r < 3; r++) {
          rhs[r] += ws[i] * ys[i] * basis[r];
          for (let col = 0; col < 3; col++) M[r][col] += ws[i] * basis[r] * basis[col];
        }
      }
      const sol = solveLinearSystem(M, rhs);
      if (!sol) continue;
      let sse = 0;
      for (let i = 0; i < n; i++) {
        const pred = sol[0] + sol[1] * Math.sin(omega * xs[i]) + sol[2] * Math.cos(omega * xs[i]);
        sse += ws[i] * (ys[i] - pred) * (ys[i] - pred);
      }
      if (sse < bestLinSse) {
        bestLinSse = sse;
        const amp = Math.hypot(sol[1], sol[2]);
        const phi = Math.atan2(sol[2], sol[1]);
        bestInit = [sol[0], amp, omega, phi];
      }
    }

    const lm = levenbergMarquardt({
      xs,
      ys,
      weights: ws,
      fn: (x, [y0, amp, omega, phi]) => y0 + amp * Math.sin(omega * x + phi),
      initialParams: bestInit,
      maxIter: 180
    });
    if (!lm) return null;
    let [y0, amp, omega, phi] = lm.params;
    if (amp < 0) {
      amp = -amp;
      phi += Math.PI;
    }
    if (omega < 0) {
      omega = -omega;
      phi = Math.PI - phi;
    }
    // 归一化初相到 (-π, π]
    phi = ((phi + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;

    return {
      modelId: 'sinusoidal',
      modelName: '正弦稳态谐波回归',
      paramMeta: [
        { name: 'y_0', label: '直流偏置分量 y₀' },
        { name: 'A', label: '谐波振幅 A' },
        { name: 'omega', label: '角频率 ω [rad/单位x]' },
        { name: 'phi', label: '初相位 φ [rad]' }
      ],
      params: [y0, amp, omega, phi],
      jtjInv: lm.jtjInv,
      predict: (x) => y0 + amp * Math.sin(omega * x + phi),
      equationLatex: `\\hat{${yTex}} = ${formatSciLatex(y0)} + ${formatSciLatex(
        amp
      )}\\,\\sin\\!\\left(${formatSciLatex(omega)}\\,${xTex} ${signedTermLatex(phi)}\\right)`,
      equationPlain: `${ySym} = ${formatSciNumber(y0)} + ${formatSciNumber(
        amp
      )} * sin(${formatSciNumber(omega)} * ${xSym} ${signedTermPlain(phi)})`,
      pythonExpr: `${formatSciNumber(y0, 6)} + ${formatSciNumber(amp, 6)} * np.sin(${formatSciNumber(omega, 6)} * x + (${formatSciNumber(phi, 6)}))`
    };
  }

  // 13. 高斯特征峰 y = y0 + A * exp(-(x - mu)^2 / (2 * sigma^2))
  if (modelId === 'gaussian') {
    if (n < 4) return null;
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const maxIdx = ys.indexOf(maxY);
    const initY0 = minY;
    const initA = Math.max(1e-6, maxY - minY);
    const initMu = xs[maxIdx];
    const spanX = Math.max(1e-6, Math.max(...xs) - Math.min(...xs));
    // 用半高宽粗估初值 sigma
    const halfLevel = initY0 + initA * 0.5;
    const above = xs.filter((_, i) => ys[i] >= halfLevel);
    const initSigma =
      above.length >= 2
        ? Math.max(spanX * 0.04, (Math.max(...above) - Math.min(...above)) / 2.355)
        : spanX * 0.18;

    const lm = levenbergMarquardt({
      xs,
      ys,
      weights: ws,
      fn: (x, [y0, amp, mu, sig]) =>
        Math.abs(sig) < 1e-12 ? NaN : y0 + amp * Math.exp(-((x - mu) * (x - mu)) / (2 * sig * sig)),
      initialParams: [initY0, initA, initMu, initSigma],
      maxIter: 180
    });
    if (!lm) return null;
    const [y0, amp, mu, rawSig] = lm.params;
    const sigma = Math.abs(rawSig);
    return {
      modelId: 'gaussian',
      modelName: '高斯特征峰回归',
      paramMeta: [
        { name: 'y_0', label: '背景基线 y₀' },
        { name: 'A', label: '净峰值高度 A' },
        { name: 'mu', label: '峰顶中心位置 μ' },
        { name: 'sigma', label: '特征标准差宽度 σ' }
      ],
      params: [y0, amp, mu, sigma],
      jtjInv: lm.jtjInv,
      predict: (x) => y0 + amp * Math.exp(-((x - mu) * (x - mu)) / (2 * sigma * sigma)),
      equationLatex: `\\hat{${yTex}} = ${formatSciLatex(y0)} ${signedTermLatex(
        amp,
        `\\,\\exp\\!\\left(-\\frac{(${xTex} ${signedTermLatex(-mu)})^2}{2\\times ${formatSciLatex(
          sigma
        )}^2}\\right)`
      )}`,
      equationPlain: `${ySym} = ${formatSciNumber(y0)} ${signedTermPlain(
        amp,
        ` * exp(-(${xSym} ${signedTermPlain(-mu)})^2 / (2 * ${formatSciNumber(sigma)}^2))`
      )}`,
      pythonExpr: `${formatSciNumber(y0, 6)} + (${formatSciNumber(amp, 6)}) * np.exp(-((x - (${formatSciNumber(mu, 6)}))**2) / (2 * (${formatSciNumber(sigma, 6)}**2)))`
    };
  }

  // 14. 自定义科学公式非线性拟合 / 纯理论函数绘图
  if (modelId === 'custom') {
    const compiled = compileMathExpression(options.customFormula || 'y = a * x + b', {
      xVar: options.customXVar || '',
      fixedConstants: options.fixedConstants || {},
      autoBindPhysicalConstants: options.autoBindPhysicalConstants !== false
    });
    const pNames = compiled.paramNames;
    if (n > 0 && n < pNames.length) {
      throw new Error(
        `当前公式含 ${pNames.length} 个待拟合参数（${pNames.join(', ')}），至少需要 ${
          pNames.length
        } 组有效实验数据点（或将已知常量锁定为固定值）`
      );
    }

    const userInit = options.initialGuesses || {};
    const buildParamObj = (arr) => {
      const obj = {};
      for (let j = 0; j < pNames.length; j++) obj[pNames[j]] = arr[j];
      return obj;
    };

    let bestLm = null;
    if (n === 0 || pNames.length === 0) {
      const fixedArr = pNames.map((nm) =>
        Number.isFinite(Number(userInit[nm])) ? Number(userInit[nm]) : 1
      );
      bestLm = { params: fixedArr, jtjInv: null, sse: 0, converged: true };
    } else {
      const maxY = Math.max(...ys.map(Math.abs), 1);
      const spanX = Math.max(1e-3, Math.max(...xs) - Math.min(...xs));
      const seeds = [
        pNames.map((nm) => (Number.isFinite(Number(userInit[nm])) ? Number(userInit[nm]) : 1)),
        pNames.map((nm, j) =>
          Number.isFinite(Number(userInit[nm]))
            ? Number(userInit[nm])
            : j === 0
            ? maxY
            : 1 / spanX
        ),
        pNames.map((nm) => (Number.isFinite(Number(userInit[nm])) ? Number(userInit[nm]) : 0.5)),
        pNames.map((nm, j) =>
          Number.isFinite(Number(userInit[nm]))
            ? Number(userInit[nm])
            : j === 0
            ? maxY
            : j === 1
            ? 1 / spanX
            : (2 * Math.PI) / spanX
        ),
        pNames.map((nm, j) =>
          Number.isFinite(Number(userInit[nm])) ? Number(userInit[nm]) : j % 2 === 0 ? 2 : -0.5
        )
      ];

      for (const seed of seeds) {
        const cand = levenbergMarquardt({
          xs,
          ys,
          weights: ws,
          fn: (x, arr) => compiled.evaluate(x, buildParamObj(arr)),
          initialParams: seed,
          maxIter: 200
        });
        if (cand && (!bestLm || cand.sse < bestLm.sse)) {
          bestLm = cand;
        }
      }
    }

    if (!bestLm) {
      throw new Error('自定义公式在当前数据域上未能收敛（请检查对数/根号定义域或调整参数初值）');
    }

    const finalParamObj = buildParamObj(bestLm.params);
    // 生成代入拟合值后的可读方程
    let substitutedPlain = compiled.rhsNormalized;
    let substitutedLatex = compiled.rhsNormalized;
    const sortedForReplace = [...pNames].sort((a, b) => b.length - a.length);
    for (const nm of sortedForReplace) {
      const v = finalParamObj[nm];
      const re = new RegExp(`\\b${nm}\\b`, 'g');
      substitutedPlain = substitutedPlain.replace(re, v < 0 ? `(${formatSciNumber(v)})` : formatSciNumber(v));
      substitutedLatex = substitutedLatex.replace(re, v < 0 ? `(${formatSciLatex(v)})` : formatSciLatex(v));
    }
    substitutedLatex = substitutedLatex
      .replace(/\b([A-Za-z]+_[A-Za-z0-9]+|[A-Za-z]+)\b/g, (tok) => {
        if (BUILTIN_FUNCTIONS[tok]) return `\\${tok === 'lg' ? 'lg' : tok === 'ln' ? 'ln' : tok}`;
        return symbolToLatex(tok);
      })
      .replace(/\*/g, ' \\cdot ');

    const dispY = compiled.depVar !== 'y' ? compiled.depVar : ySym;
    return {
      modelId: 'custom',
      modelName: pNames.length > 0 ? '自定义公式非线性拟合' : '理论公式曲线计算',
      compiledFormula: compiled,
      paramMeta: pNames.map((nm) => ({ name: nm, label: `待拟合参量 ${nm}` })),
      params: bestLm.params,
      jtjInv: bestLm.jtjInv,
      predict: (x) => compiled.evaluate(x, finalParamObj),
      equationLatex: `${pNames.length > 0 ? `\\hat{${symbolToLatex(dispY)}}` : symbolToLatex(dispY)} = ${substitutedLatex}`,
      equationPlain: `${dispY} = ${substitutedPlain}`,
      pythonExpr: substitutedPlain.replace(/\^/g, '**')
    };
  }

  return null;
}

/**
 * 数值积分（复合 Simpson 1/3 法则，自动跳过奇异点退化梯形）
 */
function integrateFunctionSimpson(fn, a, b, steps = 240) {
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(b - a) < 1e-15) return 0;
  const m = steps % 2 === 0 ? steps : steps + 1;
  const h = (b - a) / m;
  let sum = 0;
  for (let i = 0; i <= m; i++) {
    const x = a + i * h;
    const y = fn(x);
    if (!Number.isFinite(y)) return NaN;
    const weight = i === 0 || i === m ? 1 : i % 2 === 1 ? 4 : 2;
    sum += weight * y;
  }
  return (h / 3) * sum;
}

/**
 * 实验点梯形法数值积分
 */
function integrateDataTrapezoid(xs, ys) {
  if (xs.length < 2) return NaN;
  const pairs = xs.map((x, i) => ({ x, y: ys[i] })).sort((a, b) => a.x - b.x);
  let area = 0;
  for (let i = 1; i < pairs.length; i++) {
    area += 0.5 * (pairs[i - 1].y + pairs[i].y) * (pairs[i].x - pairs[i - 1].x);
  }
  return area;
}

/**
 * 数值一阶导数 dy/dx
 */
export function numericalDerivative(fn, x) {
  const h = Math.max(1e-7, 1e-5 * Math.abs(x));
  const fp = fn(x + h);
  const fm = fn(x - h);
  if (Number.isFinite(fp) && Number.isFinite(fm)) return (fp - fm) / (2 * h);
  const f0 = fn(x);
  if (Number.isFinite(fp) && Number.isFinite(f0)) return (fp - f0) / h;
  if (Number.isFinite(f0) && Number.isFinite(fm)) return (f0 - fm) / h;
  return NaN;
}

/**
 * 在指定区间及合理外推范围内反查求根 f(x) = targetY（多区间扫描 + 二分割线混合法）
 */
export function solveInverseX(fn, targetY, xMin, xMax) {
  if (!Number.isFinite(targetY)) return [];
  const span = Math.max(1e-3, xMax - xMin);
  const searchLo = xMin > 0 ? Math.max(1e-7, xMin - 0.5 * span) : xMin - 0.6 * span;
  const searchHi = xMax + 0.6 * span;
  const gridN = 300;
  const step = (searchHi - searchLo) / gridN;
  const roots = [];

  const bisect = (a0, b0, fa0) => {
    let a = a0;
    let b = b0;
    let fa = fa0;
    for (let it = 0; it < 64; it++) {
      const mid = 0.5 * (a + b);
      const fm = fn(mid) - targetY;
      if (!Number.isFinite(fm)) return null;
      if (Math.abs(fm) < 1e-12 || Math.abs(b - a) < 1e-11 * (1 + Math.abs(mid))) return mid;
      if (fa * fm <= 0) {
        b = mid;
      } else {
        a = mid;
        fa = fm;
      }
    }
    return 0.5 * (a + b);
  };

  let prevX = searchLo;
  let prevF = fn(prevX) - targetY;
  for (let i = 1; i <= gridN; i++) {
    const curX = searchLo + i * step;
    const curF = fn(curX) - targetY;
    if (Number.isFinite(prevF) && Math.abs(prevF) < 1e-12) {
      roots.push(prevX);
    } else if (Number.isFinite(prevF) && Number.isFinite(curF) && prevF * curF < 0) {
      const r = bisect(prevX, curX, prevF);
      if (r !== null && !roots.some((existing) => Math.abs(existing - r) < 1e-6 * (1 + span))) {
        roots.push(r);
      }
    }
    prevX = curX;
    prevF = curF;
  }
  return roots.slice(0, 6);
}

/**
 * 根据拟合模型、变量名与单位自动推演本科工科专业特征科学量！
 */
function deriveEngineeringQuantities(core, stats, meta = {}) {
  const list = [];
  const p = core.params || [];
  const xLabel = String(meta.xLabel || '');
  const yLabel = String(meta.yLabel || '');
  const xUnit = String(meta.xUnit || '');
  const yUnit = String(meta.yUnit || '');
  const slopeUnit =
    yUnit && xUnit ? `${yUnit}/${xUnit}` : yUnit || (xUnit ? `1/${xUnit}` : '');

  if (core.modelId === 'linear') {
    const [a, b] = p;
    // 检测土力学/岩石力学莫尔-库仑直剪实验 (τ - σ)
    const isMohrCoulomb =
      /剪|tau|τ/i.test(`${yLabel} ${meta.ySymbol || ''}`) &&
      /正应力|法向|sigma|σ/i.test(`${xLabel} ${meta.xSymbol || ''}`);
    if (isMohrCoulomb && a >= 0) {
      const phiDeg = (Math.atan(a) * 180) / Math.PI;
      list.push(
        {
          name: '黏聚力 c',
          symbolLatex: 'c',
          value: formatSciNumber(b),
          unit: yUnit || 'kPa',
          note: '法向应力 σ = 0 时的抗剪强度截距'
        },
        {
          name: '内摩擦角 φ',
          symbolLatex: '\\varphi = \\arctan(\\tan\\varphi)',
          value: `${formatSciNumber(phiDeg, 4)}°`,
          unit: 'deg',
          note: `摩擦系数 tan φ = ${formatSciNumber(a)}`
        }
      );
    } else {
      list.push(
        {
          name: '线性灵敏度 / 刚度梯度',
          symbolLatex: 'k = \\frac{\\mathrm{d}y}{\\mathrm{d}x}',
          value: formatSciNumber(a),
          unit: slopeUnit,
          note: '单位自变量变化引起的响应增量'
        },
        {
          name: '零位截距',
          symbolLatex: 'y(0)',
          value: formatSciNumber(b),
          unit: yUnit,
          note: '自变量为 0 时的基准响应'
        }
      );
    }
    if (Math.abs(a) > 1e-14) {
      list.push({
        name: '特征零点 (横轴截距)',
        symbolLatex: 'x_0 = -b / a',
        value: formatSciNumber(-b / a),
        unit: xUnit,
        note: '拟合直线与 y = 0 轴的交点'
      });
    }
    if (stats.ySpan > 1e-12) {
      list.push({
        name: '满量程非线性度误差 δ_L',
        symbolLatex: '\\delta_L = \\frac{|\\Delta y|_{\\max}}{Y_{\\text{FS}}}',
        value: `${formatSciNumber((stats.maxAbsError / stats.ySpan) * 100, 3)}%`,
        unit: '%FS',
        note: '传感器标定与测量技术核心指标'
      });
    }
  } else if (core.modelId === 'proportional') {
    const [k] = p;
    list.push(
      {
        name: '本构比例常数 (模量/电导/渗透系数)',
        symbolLatex: 'k = y / x',
        value: formatSciNumber(k),
        unit: slopeUnit,
        note: '过原点严格正比例系数'
      },
      {
        name: '倒数阻抗系数',
        symbolLatex: '1 / k',
        value: Math.abs(k) > 1e-15 ? formatSciNumber(1 / k) : '—',
        unit: xUnit && yUnit ? `${xUnit}/${yUnit}` : '',
        note: '如电阻 R = 1/G 或柔度 C = 1/K'
      }
    );
  } else if (core.modelId === 'power') {
    const [a, b] = p;
    list.push({
      name: '幂律标度指数 (双对数斜率)',
      symbolLatex: 'b = \\frac{\\mathrm{d}\\ln y}{\\mathrm{d}\\ln x}',
      value: formatSciNumber(b),
      unit: '无量纲',
      note:
        Math.abs(b - 1.5) < 0.16
          ? '接近 1.50（典型矩形堰流 H^(3/2) 理论指数）'
          : Math.abs(b - 2.5) < 0.2
          ? '接近 2.50（典型直角三角薄壁堰 H^(5/2) 理论指数）'
          : Math.abs(b - 0.5) < 0.12
          ? '接近 0.50（典型孔口/管嘴出流 H^(1/2) 理论指数）'
          : Math.abs(b - 2.0) < 0.15
          ? '接近 2.00（典型紊流阻力平方区 v² 标度律）'
          : '双对数坐标下的直线斜率'
    });
    const isHydraulicsWeir =
      /水头|堰|H/i.test(`${xLabel} ${meta.xSymbol || ''}`) &&
      /流量|Q/i.test(`${yLabel} ${meta.ySymbol || ''}`) &&
      Math.abs(b - 1.5) < 0.25;
    if (isHydraulicsWeir) {
      // 若 Q 单位为 L/s 则换算至 m³/s 计算单宽堰流系数 m0 = C / sqrt(2g)
      const scaleToM3 = /L\/s|升/i.test(yUnit) ? 1e-3 : 1;
      const m0 = (a * scaleToM3) / Math.sqrt(2 * STD_GRAVITY_G);
      list.push({
        name: '单宽堰流综合流量系数 m₀·B',
        symbolLatex: 'm_0 B = \\frac{C}{\\sqrt{2g}}',
        value: formatSciNumber(m0),
        unit: 'm',
        note: '除以堰宽 B 即得无量纲堰流流量系数 m₀（通常 0.38~0.45）'
      });
    }
  } else if (core.modelId === 'exponential') {
    const [a, b] = p;
    list.push({
      name: '初始基准值 y(0)',
      symbolLatex: 'a',
      value: formatSciNumber(a),
      unit: yUnit,
      note: 'x = 0 处的初始响应量'
    });
    if (Math.abs(b) > 1e-14) {
      const tau = -1 / b;
      const halfOrDouble = Math.LN2 / Math.abs(b);
      list.push(
        {
          name: b < 0 ? '特征衰减时间/空间常数 τ' : '特征增长时间常数 τ',
          symbolLatex: '\\tau = 1 / |b|',
          value: formatSciNumber(Math.abs(tau)),
          unit: xUnit,
          note: b < 0 ? '衰减至初值 1/e (36.8%) 所需跨度' : '增长至 e 倍初值所需跨度'
        },
        {
          name: b < 0 ? '半衰期 t_{1/2}' : '倍增周期 T_d',
          symbolLatex: '\\frac{\\ln 2}{|b|}',
          value: formatSciNumber(halfOrDouble),
          unit: xUnit,
          note: b < 0 ? '响应幅值减半的特征量' : '响应幅值翻倍的特征量'
        }
      );
    }
  } else if (core.modelId === 'exp_relaxation') {
    const [y0, amp, tau] = p;
    list.push(
      {
        name: '一阶系统时间常数 τ',
        symbolLatex: '\\tau',
        value: formatSciNumber(tau),
        unit: xUnit,
        note: '完成 63.2% 动态阶跃过渡的特征常数'
      },
      {
        name: '半衰/半响应跨度 t_{1/2}',
        symbolLatex: '\\tau \\ln 2',
        value: formatSciNumber(Math.abs(tau) * Math.LN2),
        unit: xUnit,
        note: '过渡差值衰减一半对应跨度'
      },
      {
        name: '95% 稳态调节时间 t_s (±5%)',
        symbolLatex: 't_s \\approx 3\\tau',
        value: formatSciNumber(3 * Math.abs(tau)),
        unit: xUnit,
        note: '自动控制/热工仪表进入 ±5% 误差带时间'
      },
      {
        name: '稳态终值 y(∞) 与初值 y(0)',
        symbolLatex: 'y_\\infty,\\; y_0 + A',
        value: `${formatSciNumber(y0)} / ${formatSciNumber(y0 + amp)}`,
        unit: yUnit,
        note: '系统平衡态与初始态对比'
      }
    );
    if (Math.abs(tau) > 1e-12 && /s|秒|ms/i.test(xUnit || 's')) {
      const tauSec = /^ms/i.test(xUnit) ? Math.abs(tau) * 1e-3 : Math.abs(tau);
      list.push({
        name: '等效一阶截止频率 f_c (-3dB)',
        symbolLatex: 'f_c = \\frac{1}{2\\pi\\tau}',
        value: formatSciNumber(1 / (2 * Math.PI * tauSec)),
        unit: 'Hz',
        note: 'RC 滤波与传感器频带宽度指标'
      });
    }
  } else if (core.modelId === 'arrhenius') {
    const [lnA, eaKj] = p;
    const A = Math.exp(lnA);
    const k298 = Math.exp(lnA - (eaKj * 1000) / (GAS_CONSTANT_R * 298.15));
    list.push(
      {
        name: '摩尔表观活化能 E_a',
        symbolLatex: 'E_a',
        value: formatSciNumber(eaKj, 4),
        unit: 'kJ/mol',
        note: `折合 ${formatSciNumber(eaKj * 1000, 5)} J/mol（R = 8.3145 J/(mol·K)）`
      },
      {
        name: '指前因子（频率因子）A',
        symbolLatex: 'A = e^{\\ln A}',
        value: formatSciNumber(A),
        unit: yUnit,
        note: `ln A = ${formatSciNumber(lnA)}`
      },
      {
        name: '298.15 K (25℃) 基准值',
        symbolLatex: 'k(298.15\\text{ K})',
        value: formatSciNumber(k298),
        unit: yUnit,
        note: '常温标准热力学参考速率常数'
      }
    );
  } else if (core.modelId === 'langmuir') {
    const [yMax, K] = p;
    list.push(
      {
        name: '理论最大单层饱和容量 y_max',
        symbolLatex: 'y_{\\max}',
        value: formatSciNumber(yMax),
        unit: yUnit,
        note: '高浓度极限渐近平台值'
      },
      {
        name: '半饱和特征浓度 K (K_m)',
        symbolLatex: 'K',
        value: formatSciNumber(K),
        unit: xUnit,
        note: '达到 0.5 y_max 时的自变量值'
      },
      {
        name: '朗格缪尔吸附平衡常数 K_L',
        symbolLatex: 'K_L = 1 / K',
        value: Math.abs(K) > 1e-15 ? formatSciNumber(1 / K) : '—',
        unit: xUnit ? `1/(${xUnit})` : '',
        note: '表征界面结合亲和力强弱'
      }
    );
  } else if (core.modelId === 'sinusoidal') {
    const [y0, amp, omega, phi] = p;
    const freq = omega / (2 * Math.PI);
    const period = freq > 1e-15 ? 1 / freq : NaN;
    const phiDeg = (phi * 180) / Math.PI;
    const rms = Math.sqrt(y0 * y0 + 0.5 * amp * amp);
    list.push(
      {
        name: '振幅 A 与峰峰值 V_pp',
        symbolLatex: 'A,\\; 2A',
        value: `${formatSciNumber(amp)} / ${formatSciNumber(2 * amp)}`,
        unit: yUnit,
        note: '单边幅值与全摆幅峰峰值'
      },
      {
        name: '固有频率 f 与周期 T',
        symbolLatex: 'f = \\frac{\\omega}{2\\pi},\\; T = \\frac{1}{f}',
        value: `${formatSciNumber(freq)} / ${formatSciNumber(period)}`,
        unit: xUnit ? `1/${xUnit} · ${xUnit}` : 'Hz / s',
        note: `角频率 ω = ${formatSciNumber(omega)} rad`
      },
      {
        name: '初相位 φ',
        symbolLatex: '\\varphi',
        value: `${formatSciNumber(phiDeg, 4)}°`,
        unit: 'deg',
        note: `${formatSciNumber(phi, 4)} rad`
      },
      {
        name: '全波均方根有效值 RMS',
        symbolLatex: '\\sqrt{y_0^2 + A^2/2}',
        value: formatSciNumber(rms),
        unit: yUnit,
        note: `交流分量有效值 A/√2 = ${formatSciNumber(amp / Math.SQRT2)}`
      }
    );
  } else if (core.modelId === 'gaussian') {
    const [, amp, mu, sigma] = p;
    const fwhm = 2 * Math.sqrt(2 * Math.LN2) * sigma;
    const peakArea = amp * sigma * Math.sqrt(2 * Math.PI);
    list.push(
      {
        name: '峰顶中心位置 μ',
        symbolLatex: '\\mu',
        value: formatSciNumber(mu),
        unit: xUnit,
        note: '对称分布极大值/均值中心'
      },
      {
        name: '半峰全宽 FWHM',
        symbolLatex: '\\text{FWHM} = 2\\sqrt{2\\ln 2}\\,\\sigma',
        value: formatSciNumber(fwhm),
        unit: xUnit,
        note: `分辨率指标，σ = ${formatSciNumber(sigma)}`
      },
      {
        name: '理论高斯净峰面积',
        symbolLatex: 'A\\sigma\\sqrt{2\\pi}',
        value: formatSciNumber(peakArea),
        unit: xUnit && yUnit ? `${yUnit}·${xUnit}` : '',
        note: '扣除基线 y₀ 后的全域积分面积'
      }
    );
  } else if (core.modelId === 'polynomial' && p.length === 3) {
    const [a0, a1, a2] = p;
    if (Math.abs(a2) > 1e-15) {
      const xVertex = -a1 / (2 * a2);
      const yVertex = core.predict(xVertex);
      list.push({
        name: a2 < 0 ? '抛物线极大值顶点 (x*, y*)' : '抛物线极小值顶点 (x*, y*)',
        symbolLatex: 'x^* = -\\frac{a_1}{2a_2}',
        value: `(${formatSciNumber(xVertex)}, ${formatSciNumber(yVertex)})`,
        unit: `${xUnit || 'x'}, ${yUnit || 'y'}`,
        note: a0 > 0 && a2 < 0 ? `零流量关死值 y(0) = ${formatSciNumber(a0)}` : '二次响应对称极值点'
      });
    }
  }

  return list;
}

/**
 * 拟合主入口：输入点集、模型配置与坐标轴元数据，输出拟合方程、统计量、不确定度、科学量与残差表
 */
export function runScientificFit({
  points = [],
  modelId = 'auto',
  polyDegree = 2,
  customFormula = 'y = a * x^b',
  customXVar = '',
  initialGuesses = {},
  fixedConstants = {},
  xSymbol = 'x',
  ySymbol = 'y',
  xLabel = '自变量 x',
  xUnit = '',
  yLabel = '因变量 y',
  yUnit = '',
  plotDomain = [0, 10]
}) {
  const activePoints = points.filter(
    (pt) => pt && pt.enabled !== false && Number.isFinite(pt.x) && Number.isFinite(pt.y)
  );
  const n = activePoints.length;

  // 支持纯公式理论绘图模式（无实验点且 modelId === 'custom'）
  if (n === 0 && modelId === 'custom') {
    const core = fitSingleModelCore('custom', [], [], [], {
      customFormula,
      customXVar,
      initialGuesses,
      fixedConstants,
      xSymbol,
      ySymbol
    });
    const [dMin, dMax] =
      plotDomain && plotDomain[1] > plotDomain[0] ? plotDomain : [0, 10];
    const integralVal = integrateFunctionSimpson(core.predict, dMin, dMax, 240);
    let yMax = -Infinity;
    let yMin = Infinity;
    let xAtMax = dMin;
    let xAtMin = dMin;
    for (let i = 0; i <= 200; i++) {
      const xv = dMin + ((dMax - dMin) * i) / 200;
      const yv = core.predict(xv);
      if (Number.isFinite(yv)) {
        if (yv > yMax) {
          yMax = yv;
          xAtMax = xv;
        }
        if (yv < yMin) {
          yMin = yv;
          xAtMin = xv;
        }
      }
    }
    return {
      mode: 'theory_only',
      modelId: 'custom',
      modelName: core.modelName,
      equationLatex: core.equationLatex,
      equationPlain: core.equationPlain,
      pythonExpr: core.pythonExpr,
      predict: core.predict,
      compiledFormula: core.compiledFormula,
      parameters: core.paramMeta.map((pm, idx) => ({
        name: pm.name,
        latex: symbolToLatex(pm.name),
        label: pm.label,
        value: core.params[idx],
        stdError: null,
        ci95: null,
        relUncertaintyPct: null
      })),
      stats: null,
      calculus: {
        domain: [dMin, dMax],
        definiteIntegral: integralVal,
        dataTrapezoidIntegral: null,
        meanValue: integralVal / (dMax - dMin),
        maxPoint: { x: xAtMax, y: yMax },
        minPoint: { x: xAtMin, y: yMin },
        yIntercept: core.predict(0),
        roots: solveInverseX(core.predict, 0, dMin, dMax)
      },
      engineeringQuantities: [],
      residuals: [],
      outlierIds: [],
      modelComparison: []
    };
  }

  if (n < 2 && modelId !== 'custom' && modelId !== 'proportional') {
    throw new Error('请至少输入 2 组有效实验数据点（x, y）');
  }

  const xs = activePoints.map((pt) => pt.x);
  const ys = activePoints.map((pt) => pt.y);
  const hasSigma = activePoints.every((pt) => Number.isFinite(pt.sigmaY) && pt.sigmaY > 0);
  const ws = hasSigma
    ? activePoints.map((pt) => 1 / (pt.sigmaY * pt.sigmaY))
    : activePoints.map(() => 1);

  const fitOptions = {
    polyDegree,
    customFormula,
    customXVar,
    initialGuesses,
    fixedConstants,
    xSymbol,
    ySymbol
  };

  // 计算给定 core 的完整统计指标
  const evaluateCoreMetrics = (core) => {
    if (!core) return null;
    const pCount = core.params.length;
    const dof = Math.max(1, n - pCount);
    const yMean = ys.reduce((s, v) => s + v, 0) / n;
    let sse = 0;
    let sst = 0;
    let sae = 0;
    let sre = 0;
    let sreCnt = 0;
    let maxAbsError = 0;

    const yHats = new Array(n);
    for (let i = 0; i < n; i++) {
      const yh = core.predict(xs[i]);
      if (!Number.isFinite(yh)) return null;
      yHats[i] = yh;
      const err = ys[i] - yh;
      sse += err * err;
      sst += (ys[i] - yMean) * (ys[i] - yMean);
      sae += Math.abs(err);
      if (Math.abs(err) > maxAbsError) maxAbsError = Math.abs(err);
      if (Math.abs(ys[i]) > 1e-12) {
        sre += Math.abs(err / ys[i]);
        sreCnt += 1;
      }
    }

    const r2 = sst > 1e-18 ? Math.max(-1, 1 - sse / sst) : sse < 1e-18 ? 1 : 0;
    const r2Adj =
      n > pCount + 1 && sst > 1e-18
        ? 1 - ((1 - r2) * (n - 1)) / (n - pCount - 1)
        : r2;
    const rmse = Math.sqrt(sse / n);
    const sy = Math.sqrt(sse / dof);
    const mae = sae / n;
    const mrePct = sreCnt > 0 ? (sre / sreCnt) * 100 : 0;

    // 皮尔逊相关系数 r(y, yHat)
    const yhMean = yHats.reduce((s, v) => s + v, 0) / n;
    let covYYh = 0;
    let varYh = 0;
    for (let i = 0; i < n; i++) {
      covYYh += (ys[i] - yMean) * (yHats[i] - yhMean);
      varYh += (yHats[i] - yhMean) * (yHats[i] - yhMean);
    }
    const pearsonR =
      sst > 1e-18 && varYh > 1e-18 ? covYYh / Math.sqrt(sst * varYh) : Math.sqrt(Math.max(0, r2));

    // 赤池信息准则 AIC（兼顾拟合优度与防过拟合）
    const safeMse = Math.max(1e-24, sse / n);
    const aic = n * Math.log(safeMse) + 2 * pCount;

    return {
      core,
      yHats,
      stats: {
        n,
        pCount,
        dof,
        r2,
        r2Adj,
        pearsonR,
        sse,
        sst,
        rmse,
        sy,
        mae,
        mrePct,
        maxAbsError,
        aic,
        weighted: hasSigma,
        yMean,
        ySpan: Math.max(...ys) - Math.min(...ys)
      }
    };
  };

  // 多模型比选排行榜（供 Auto 模式及对比面板使用）
  const candidateModelIds = [
    'linear',
    'proportional',
    'power',
    'exponential',
    'logarithmic',
    'polynomial',
    'reciprocal',
    ...(n >= 4 ? ['exp_relaxation', 'langmuir', 'logistic', 'sinusoidal', 'gaussian'] : [])
  ];

  const comparisonList = [];
  for (const candId of candidateModelIds) {
    try {
      const c = fitSingleModelCore(candId, xs, ys, ws, {
        ...fitOptions,
        polyDegree: candId === 'polynomial' ? Math.min(2, n - 1) : polyDegree
      });
      const evaluated = evaluateCoreMetrics(c);
      if (evaluated && Number.isFinite(evaluated.stats.r2)) {
        comparisonList.push(evaluated);
      }
    } catch {
      // 跳过不满足定义域的模型（如含负值时的幂函数/对数）
    }
  }

  // 按 AIC 与校正 R²_adj 综合排序（简约优先，防止低点数被高参数过拟合垄断）
  comparisonList.sort((a, b) => {
    const r2Diff = b.stats.r2Adj - a.stats.r2Adj;
    if (Math.abs(r2Diff) > 0.004) return r2Diff;
    return a.stats.aic - b.stats.aic;
  });

  let chosen = null;
  if (modelId === 'auto') {
    if (comparisonList.length === 0) {
      throw new Error('未能找到适用于当前数据域的回归模型，请检查数据是否存在异常值');
    }
    chosen = comparisonList[0];
  } else {
    const targetCore = fitSingleModelCore(modelId, xs, ys, ws, fitOptions);
    if (!targetCore) {
      throw new Error(
        `当前数据不满足「${
          FITTING_MODEL_CATALOG.find((m) => m.id === modelId)?.name || modelId
        }」的定义域或最少点数要求（如幂函数/对数要求 x > 0）`
      );
    }
    chosen = evaluateCoreMetrics(targetCore);
    if (!chosen) {
      throw new Error('拟合计算出现数值溢出，请检查数据量级或切换模型');
    }
  }

  const { core, yHats, stats } = chosen;
  const tCrit = tCritical95(stats.dof);

  // 计算各参数标准不确定度 u_A (Standard Error) 与 95% 置信区间
  const weightScale = hasSigma ? 1 : stats.sy * stats.sy;
  const parameters = core.paramMeta.map((pm, j) => {
    const val = core.params[j];
    const rawVar =
      core.jtjInv && core.jtjInv[j] && core.jtjInv[j][j] > 0
        ? core.jtjInv[j][j] * weightScale
        : null;
    const se = rawVar !== null && Number.isFinite(rawVar) ? Math.sqrt(rawVar) : null;
    const ci95 = se !== null ? tCrit * se : null;
    const relUnc =
      se !== null && Math.abs(val) > 1e-14 ? (se / Math.abs(val)) * 100 : null;
    return {
      name: pm.name,
      latex: symbolToLatex(pm.name),
      label: pm.label,
      value: val,
      stdError: se,
      ci95,
      relUncertaintyPct: relUnc
    };
  });

  // 逐点残差与外学生化剔除残差（Externally Studentized Residual）粗大误差异常点诊断
  const xMeanForLev = xs.reduce((s, v) => s + v, 0) / n;
  const sxxForLev = xs.reduce((s, v) => s + (v - xMeanForLev) * (v - xMeanForLev), 0) || 1;
  const outlierIds = [];
  const residuals = activePoints.map((pt, i) => {
    const yHat = yHats[i];
    const residual = pt.y - yHat;
    const relErrorPct = Math.abs(pt.y) > 1e-12 ? (residual / pt.y) * 100 : null;
    const stdResidual = stats.sy > 1e-14 ? residual / stats.sy : 0;
    const hii = Math.min(0.85, 1 / n + ((pt.x - xMeanForLev) * (pt.x - xMeanForLev)) / sxxForLev);
    const deletedSse = Math.max(0, stats.sse - (residual * residual) / (1 - hii));
    const deletedSy = Math.sqrt(deletedSse / Math.max(1, n - core.params.length - 1));
    const extStudentized =
      deletedSy > 1e-14
        ? residual / (deletedSy * Math.sqrt(1 - hii))
        : Math.abs(residual) > 1e-9
        ? Infinity
        : 0;
    const isOutlier =
      n >= core.params.length + 3 &&
      Math.abs(extStudentized) > 3.5 &&
      Math.abs(residual) > Math.max(1e-6, stats.ySpan * 0.025);
    if (isOutlier) outlierIds.push(pt.id);
    return {
      id: pt.id,
      x: pt.x,
      y: pt.y,
      sigmaY: pt.sigmaY,
      yHat,
      residual,
      relErrorPct,
      stdResidual: Number.isFinite(extStudentized) ? extStudentized : stdResidual,
      isOutlier
    };
  });

  // 微积分与解析特征量计算
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const definiteIntegral = integrateFunctionSimpson(core.predict, xMin, xMax, 240);
  const dataTrapezoidIntegral = integrateDataTrapezoid(xs, ys);

  let yCurveMax = -Infinity;
  let yCurveMin = Infinity;
  let xAtMax = xMin;
  let xAtMin = xMin;
  for (let i = 0; i <= 200; i++) {
    const xv = xMin + ((xMax - xMin) * i) / 200;
    const yv = core.predict(xv);
    if (Number.isFinite(yv)) {
      if (yv > yCurveMax) {
        yCurveMax = yv;
        xAtMax = xv;
      }
      if (yv < yCurveMin) {
        yCurveMin = yv;
        xAtMin = xv;
      }
    }
  }

  const calculus = {
    domain: [xMin, xMax],
    definiteIntegral,
    dataTrapezoidIntegral,
    meanValue: xMax > xMin ? definiteIntegral / (xMax - xMin) : yCurveMax,
    maxPoint: { x: xAtMax, y: yCurveMax },
    minPoint: { x: xAtMin, y: yCurveMin },
    yIntercept: core.predict(0),
    roots: solveInverseX(core.predict, 0, xMin, xMax)
  };

  const engineeringQuantities = deriveEngineeringQuantities(core, stats, {
    xLabel,
    xUnit,
    yLabel,
    yUnit,
    xSymbol,
    ySymbol
  });

  // 预测带半宽估计函数（用于绘制 95% 置信带）
  const xMean = xs.reduce((s, v) => s + v, 0) / n;
  const sxx = xs.reduce((s, v) => s + (v - xMean) * (v - xMean), 0) || 1;
  const confidenceHalfWidth = (xVal) => {
    if (stats.sy <= 0 || n <= core.params.length) return 0;
    const leverage = 1 / n + ((xVal - xMean) * (xVal - xMean)) / sxx;
    return tCrit * stats.sy * Math.sqrt(Math.max(0, leverage));
  };

  return {
    mode: 'fitted',
    requestedModelId: modelId,
    modelId: core.modelId,
    modelName: core.modelName,
    polyDegree: core.polyDegree || polyDegree,
    equationLatex: core.equationLatex,
    equationPlain: core.equationPlain,
    pythonExpr: core.pythonExpr,
    predict: core.predict,
    confidenceHalfWidth,
    compiledFormula: core.compiledFormula || null,
    parameters,
    stats,
    calculus,
    engineeringQuantities,
    residuals,
    outlierIds,
    modelComparison: comparisonList.map((item) => ({
      modelId: item.core.modelId,
      modelName: item.core.modelName,
      equationPlain: item.core.equationPlain,
      r2: item.stats.r2,
      r2Adj: item.stats.r2Adj,
      rmse: item.stats.rmse,
      aic: item.stats.aic
    }))
  };
}

/**
 * 从当前已打开的课程工作台中提取可直接带入拟合/绘图的定量科学公式
 */
export function extractFittableFormulasFromDoc(activeDoc, detailsMap = {}) {
  const results = [];
  const seen = new Set();
  const chapters = activeDoc?.outline?.chapters || [];

  for (const ch of chapters) {
    for (const node of ch.nodes || []) {
      const det = detailsMap[node.nodeId];
      const rawFormulaBlock = String(det?.formula || '');
      if (!rawFormulaBlock) continue;

      const mathMatches = rawFormulaBlock.match(/\$[^$\n]+\$/g) || [];
      for (const m of mathMatches) {
        const inner = m.slice(1, -1).trim();
        // 过滤含积分/偏导/求和/省略号等不可直接作单变量代数拟合的算子式
        if (/\\(?:int|iint|oint|sum|prod|partial|nabla|cdots|dots)|[∫∑∏∂∇⋯…]|[<>≤≥]/.test(inner)) {
          continue;
        }
        if (!inner.includes('=')) continue;
        try {
          const compiled = compileMathExpression(inner);
          if (compiled.allIdentifiers.length < 1 || compiled.allIdentifiers.length > 6) continue;
          const key = `${compiled.depVar}=${compiled.rhsNormalized}`;
          if (seen.has(key)) continue;
          seen.add(key);

          const factorMap = new Map(
            (det?.formulaFactors || []).map((f) => [
              String(f.symbol || '').replace(/^\\/, ''),
              f
            ])
          );
          const xFac =
            factorMap.get(compiled.indepVar) ||
            (det?.formulaFactors || []).find((f) => f.symbol?.includes(compiled.indepVar));
          const yFac =
            factorMap.get(compiled.depVar) ||
            (det?.formulaFactors || []).find((f) => f.symbol?.includes(compiled.depVar));

          results.push({
            id: `${node.nodeId}_${results.length}`,
            sectionTitle: node.title,
            rawLatex: inner,
            cleanFormula: `${compiled.depVar} = ${compiled.rhsNormalized}`,
            depVar: compiled.depVar,
            indepVar: compiled.indepVar,
            paramNames: compiled.paramNames,
            xLabel: xFac?.name ? `${xFac.name} ${compiled.indepVar}` : compiled.indepVar,
            xUnit: xFac?.unit && xFac.unit !== '无量纲' ? xFac.unit : '',
            yLabel: yFac?.name ? `${yFac.name} ${compiled.depVar}` : compiled.depVar,
            yUnit: yFac?.unit && yFac.unit !== '无量纲' ? yFac.unit : ''
          });
        } catch {
          // 跳过复杂矩阵或分段表达式
        }
      }
    }
  }
  return results.slice(0, 24);
}

/**
 * 覆盖八大本科工科专业实验课的典型实验数据与公式样板
 */
export const ENGINEERING_FITTING_PRESETS = [
  {
    id: 'hydraulics_weir',
    discipline: 'mechanics_civil',
    badge: '水力学实验',
    title: '矩形薄壁堰流量率定实验 (Q = C·H^n)',
    modelId: 'power',
    xSymbol: 'H',
    ySymbol: 'Q',
    xLabel: '堰顶水头 H',
    xUnit: 'm',
    yLabel: '过堰流量 Q',
    yUnit: 'L/s',
    scaleMode: 'linear',
    customFormula: 'Q = C * H^n',
    rawData: `水头H(m), 流量Q(L/s)
0.040, 5.92
0.060, 10.86
0.080, 16.74
0.100, 23.41
0.120, 30.76
0.140, 38.79
0.160, 47.38`
  },
  {
    id: 'soil_mohr_coulomb',
    discipline: 'mechanics_civil',
    badge: '土力学/材力',
    title: '直剪试验莫尔—库仑抗剪强度包线 (τ = c + σ·tanφ)',
    modelId: 'linear',
    xSymbol: 'sigma',
    ySymbol: 'tau',
    xLabel: '法向正应力 σ',
    xUnit: 'kPa',
    yLabel: '抗剪强度 τ',
    yUnit: 'kPa',
    scaleMode: 'linear',
    customFormula: '\\tau = c + \\sigma \\tan\\varphi',
    rawData: `正应力σ(kPa), 抗剪强度τ(kPa)
50, 47.2
100, 76.5
150, 104.8
200, 134.1
250, 162.9
300, 191.4`
  },
  {
    id: 'hydro_rating_curve',
    discipline: 'hydrology',
    badge: '工程水文学',
    title: '水文站断面有效水位—流量关系率定 (Q = a·ΔZ^b)',
    modelId: 'power',
    xSymbol: 'dZ',
    ySymbol: 'Q',
    xLabel: '距零流深有效水位 ΔZ',
    xUnit: 'm',
    yLabel: '断面流量 Q',
    yUnit: 'm³/s',
    scaleMode: 'loglog',
    customFormula: 'Q = a * dZ^b',
    rawData: `有效水位ΔZ(m), 流量Q(m³/s)
0.45, 18.4
0.80, 48.9
1.25, 103.5
1.70, 173.2
2.20, 267.8
2.85, 412.0
3.50, 583.5`
  },
  {
    id: 'ee_rc_relaxation',
    discipline: 'electrical_control',
    badge: '电路与自控',
    title: '一阶 RC 电路暂态充放电时间常数测定 (u = u₀ + A·e^(-t/τ))',
    modelId: 'exp_relaxation',
    xSymbol: 't',
    ySymbol: 'u',
    xLabel: '采样时间 t',
    xUnit: 'ms',
    yLabel: '电容端电压 u_C',
    yUnit: 'V',
    scaleMode: 'linear',
    customFormula: 'u = u_0 + A * exp(-t / tau)',
    rawData: `时间t(ms), 电压u(V)
0.0, 5.02
2.0, 3.41
4.0, 2.34
6.0, 1.63
8.0, 1.15
10.0, 0.84
14.0, 0.49
18.0, 0.34
24.0, 0.24`
  },
  {
    id: 'mech_harmonic_vib',
    discipline: 'mechanical',
    badge: '机械振动/信号',
    title: '悬臂梁稳态简谐振动传感器波形拟合 (y = y₀ + A·sin(ωt + φ))',
    modelId: 'sinusoidal',
    xSymbol: 't',
    ySymbol: 'y',
    xLabel: '时间 t',
    xUnit: 's',
    yLabel: '振动位移 y',
    yUnit: 'mm',
    scaleMode: 'linear',
    customFormula: 'y = y_0 + A * sin(omega * t + phi)',
    rawData: `时间t(s), 位移y(mm)
0.00, 1.82
0.05, 4.15
0.10, 4.78
0.15, 3.22
0.20, 0.48
0.25, -1.96
0.30, -2.74
0.35, -1.35
0.40, 1.38
0.45, 3.92
0.50, 4.83`
  },
  {
    id: 'chem_arrhenius',
    discipline: 'chemical_materials',
    badge: '化工与物化',
    title: '化学反应速率常数阿伦尼乌斯活化能测定 (k = A·e^(-Ea/RT))',
    modelId: 'arrhenius',
    xSymbol: 'T',
    ySymbol: 'k',
    xLabel: '热力学温度 T',
    xUnit: 'K',
    yLabel: '反应速率常数 k',
    yUnit: 's⁻¹',
    scaleMode: 'semilogy',
    customFormula: 'k = A * exp(-E_a / (8.3145 * T))',
    rawData: `温度T(K), 速率常数k(s⁻¹)
290, 0.00142
300, 0.00315
310, 0.00668
320, 0.01352
330, 0.02635
340, 0.04940`
  },
  {
    id: 'thermo_pump_curve',
    discipline: 'thermo_energy',
    badge: '流体与热能',
    title: '离心泵扬程—流量 H-Q 性能特性曲线标定 (二次多项式)',
    modelId: 'polynomial',
    polyDegree: 2,
    xSymbol: 'Q',
    ySymbol: 'H',
    xLabel: '体积流量 Q',
    xUnit: 'm³/h',
    yLabel: '水泵扬程 H',
    yUnit: 'm',
    scaleMode: 'linear',
    customFormula: 'H = H_0 + b * Q - S * Q^2',
    rawData: `流量Q(m³/h), 扬程H(m)
0, 32.4
10, 31.8
20, 30.1
30, 27.3
40, 23.4
50, 18.2
60, 11.9`
  },
  {
    id: 'env_langmuir',
    discipline: 'chemical_materials',
    badge: '环工与材料',
    title: '活性炭等温吸附朗格缪尔饱和模型 (q_e = q_max·C / (K + C))',
    modelId: 'langmuir',
    xSymbol: 'C',
    ySymbol: 'q_e',
    xLabel: '平衡浓度 C_e',
    xUnit: 'mg/L',
    yLabel: '平衡吸附量 q_e',
    yUnit: 'mg/g',
    scaleMode: 'linear',
    customFormula: 'q_e = (q_max * C) / (K + C)',
    rawData: `平衡浓度C(mg/L), 吸附量qe(mg/g)
5, 21.8
15, 48.5
30, 71.2
50, 88.4
80, 102.9
120, 113.6
180, 122.5`
  },
  {
    id: 'physics_gaussian_peak',
    discipline: 'general_engineering',
    badge: '大物光学/统计',
    title: '光谱特征谱线高斯峰拟合与半峰宽 FWHM 测定',
    modelId: 'gaussian',
    xSymbol: 'lambda',
    ySymbol: 'I',
    xLabel: '波长 λ',
    xUnit: 'nm',
    yLabel: '相对光强 I',
    yUnit: 'a.u.',
    scaleMode: 'linear',
    customFormula: 'I = I_0 + A * exp(-(lambda - mu)^2 / (2 * sigma^2))',
    rawData: `波长λ(nm), 光强I(a.u.)
540, 12.1
542, 16.5
544, 34.8
545, 58.2
546, 86.4
547, 98.5
548, 84.9
549, 56.7
550, 33.4
552, 16.1
554, 12.3`
  },
  {
    id: 'custom_underdamped',
    discipline: 'electrical_control',
    badge: '自定义公式拟合',
    title: '二阶欠阻尼自由衰减振荡自定义公式非线性拟合',
    modelId: 'custom',
    xSymbol: 't',
    ySymbol: 'y',
    xLabel: '时间 t',
    xUnit: 's',
    yLabel: '响应幅值 y',
    yUnit: 'mm',
    scaleMode: 'linear',
    customFormula: 'y = A * exp(-zeta * t) * cos(omega * t)',
    initialGuesses: { A: 10, zeta: 0.4, omega: 4 },
    rawData: `时间t(s), 幅值y(mm)
0.0, 9.98
0.3, 3.21
0.6, -5.82
0.9, -6.24
1.2, 0.56
1.5, 5.21
1.8, 2.95
2.1, -2.51
2.4, -3.72
2.7, -0.25
3.0, 2.86`
  }
];

/**
 * 生成可直接粘贴进实验报告 / 课程论文的完整 Markdown 拟合分析报告
 */
export function buildFittingReportMarkdown(fitResult, meta = {}) {
  if (!fitResult) return '';
  const title = meta.chartTitle || `${meta.yLabel || 'y'} — ${meta.xLabel || 'x'} 实验拟合分析报告`;
  const lines = [
    `# ${title}`,
    '',
    `- **拟合模型**：${fitResult.modelName}`,
    `- **标准拟合方程（LaTeX）**：$$${fitResult.equationLatex}$$`,
    `- **纯文本表达式**：\`${fitResult.equationPlain}\``
  ];

  if (fitResult.stats) {
    const s = fitResult.stats;
    lines.push(
      `- **样本点数与自由度**：$n = ${s.n}$，$\\text{DOF} = ${s.dof}$`,
      `- **拟合优度指标**：决定系数 $R^2 = ${s.r2.toFixed(6)}$，校正 $R^2_{\\text{adj}} = ${s.r2Adj.toFixed(
        6
      )}$，相关系数 $r = ${s.pearsonR.toFixed(6)}$`,
      `- **误差统计量**：均方根误差 $\\text{RMSE} = ${formatSciNumber(
        s.rmse,
        5
      )}$，回归标准差 $s_y = ${formatSciNumber(
        s.sy,
        5
      )}$，平均绝对误差 $\\text{MAE} = ${formatSciNumber(
        s.mae,
        5
      )}$，平均相对误差 $\\text{MRE} = ${s.mrePct.toFixed(3)}\\%$`
    );
  }

  if (fitResult.parameters?.length > 0) {
    lines.push(
      '',
      '## 一、拟合参数最佳估值与不确定度评定',
      '',
      '| 参数符号 | 物理/数学含义 | 最佳估计值 | A类标准不确定度 $u_A$ (SE) | 95% 置信半宽 ($\\pm$) | 相对标准不确定度 |',
      '| :--- | :--- | :--- | :--- | :--- | :--- |'
    );
    for (const pm of fitResult.parameters) {
      lines.push(
        `| $${pm.latex}$ | ${pm.label} | ${formatSciNumber(pm.value, 6)} | ${
          pm.stdError !== null ? formatSciNumber(pm.stdError, 4) : '—'
        } | ${pm.ci95 !== null ? `±${formatSciNumber(pm.ci95, 4)}` : '—'} | ${
          pm.relUncertaintyPct !== null ? `${pm.relUncertaintyPct.toFixed(3)}%` : '—'
        } |`
      );
    }
  }

  if (fitResult.engineeringQuantities?.length > 0 || fitResult.calculus) {
    lines.push('', '## 二、推演工程物理量与微积分特征量', '');
    for (const eq of fitResult.engineeringQuantities || []) {
      lines.push(
        `- **${eq.name}**（$${eq.symbolLatex}$）：**${eq.value}** ${eq.unit ? `[${eq.unit}]` : ''} —— ${
          eq.note
        }`
      );
    }
    if (fitResult.calculus) {
      const cal = fitResult.calculus;
      lines.push(
        `- **区间定积分（曲线下面积）** $\\int_{${formatSciNumber(cal.domain[0])}}^{${formatSciNumber(
          cal.domain[1]
        )}} \\hat{y}\\,\\mathrm{d}x$：**${formatSciNumber(cal.definiteIntegral, 6)}**${
          Number.isFinite(cal.dataTrapezoidIntegral)
            ? `（梯形法数值积分对比：${formatSciNumber(cal.dataTrapezoidIntegral, 6)}）`
            : ''
        }`,
        `- **区间积分均值**：**${formatSciNumber(cal.meanValue, 5)}** ${meta.yUnit || ''}`,
        `- **区间极值**：最大值 $(${formatSciNumber(cal.maxPoint.x)},\\; ${formatSciNumber(
          cal.maxPoint.y
        )})$；最小值 $(${formatSciNumber(cal.minPoint.x)},\\; ${formatSciNumber(cal.minPoint.y)})$`
      );
    }
  }

  if (fitResult.residuals?.length > 0) {
    lines.push(
      '',
      '## 三、逐点拟合值与残差明细表',
      '',
      `| 序号 | ${meta.xLabel || 'x'}${meta.xUnit ? ` (${meta.xUnit})` : ''} | 实测 ${
        meta.yLabel || 'y'
      }${meta.yUnit ? ` (${meta.yUnit})` : ''} | 拟合值 $\\hat{y}$ | 残差 $e_i = y_i - \\hat{y}_i$ | 相对误差 (%) |`,
      '| :--- | :--- | :--- | :--- | :--- | :--- |'
    );
    for (const r of fitResult.residuals) {
      lines.push(
        `| ${r.id} | ${formatSciNumber(r.x, 5)} | ${formatSciNumber(r.y, 5)} | ${formatSciNumber(
          r.yHat,
          5
        )} | ${formatSciNumber(r.residual, 4)} | ${
          r.relErrorPct !== null ? `${r.relErrorPct.toFixed(3)}%` : '—'
        }${r.isOutlier ? ' ⚠️疑似异常' : ''} |`
      );
    }
  }

  return lines.join('\n');
}
