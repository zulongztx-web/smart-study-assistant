/**
 * 工科科学公式与符号字体增强包引擎（Scientific Formula & Factor Pack）
 * 核心职责：
 * 1. 解码 PDF 数学专用字体（Symbol / Euclid / MT Extra / TeX CMMI & CMSY）与 Unicode 数学字母数字符号区（U+1D400–U+1D7FF），彻底杜绝公式与希腊因子乱码
 * 2. 将 PDF/DOCX 提取的原始行内公式智能美化并修复为标准无报错 KaTeX 语法
 * 3. 自动结合上下文“式中/其中”说明与八大工科因子词典，精准输出公式中每一个【相关物理量/工程因子名称及单位】
 * 4. 支持一键安装激活完整科学公式包、导出离线科学公式包文件（.json）与导入自定义学科因子包
 */

const FORMULA_PACK_STORAGE_KEY = 'smart_study_scientific_formula_pack_v2';

export const SCIENTIFIC_FORMULA_PACKS = [
  {
    id: 'pack_pdf_cmaps',
    name: 'PDF 中文全系 CMap 与标准数学字库包',
    version: '2.4.0',
    sizeLabel: '438 KB',
    category: '底层字库防乱码',
    desc: '内置 Adobe-GB1 / UniGB-UCS2 / GBK2K 二进制字形映射表及 FoxitSymbol、FoxitDingbats 标准符号字库，解决教材 PDF 中文与希腊符号乱码。',
    includedCount: 24
  },
  {
    id: 'pack_tex_unicode',
    name: 'LaTeX / Word Cambria Math / MathType 解码包',
    version: '2.4.0',
    sizeLabel: '64 KB',
    category: '公式符号还原',
    desc: '完整映射 Unicode 数学字母数字区（U+1D400–U+1D7FF）、Symbol 单字节希腊码位及 PDF 视觉上下标基线重组。',
    includedCount: 980
  },
  {
    id: 'pack_katex_mhchem',
    name: 'KaTeX 高等工程数学与化学/材料方程宏包',
    version: '2.4.0',
    sizeLabel: '92 KB',
    category: '公式排版渲染',
    desc: '集成微积分算子（∂, ∇, ∮, ∬）、拉氏/傅氏变换、矩阵分式与 mhchem 化学/材料热力学反应方程式渲染。',
    includedCount: 120
  },
  {
    id: 'pack_factors_mech',
    name: '力学 / 机械 / 土木结构公式因子词典',
    version: '2.4.0',
    sizeLabel: '38 KB',
    category: '学科因子释义',
    desc: '涵盖正应力 σ、切应力 τ、弯矩 M、惯性矩 Iz、抗弯截面系数 Wz、柔度 λ、雷诺数 Re、水头损失 hw 等标准因子与国际单位。',
    includedCount: 48
  },
  {
    id: 'pack_factors_elec_cs',
    name: '电气 / 自控 / 信号 / 计算机公式因子词典',
    version: '2.4.0',
    sizeLabel: '42 KB',
    category: '学科因子释义',
    desc: '涵盖闭环传递函数 Φ(s)、阻尼比 ζ、自然频率 ωn、超调量 σ%、相位裕度 γ、静态误差系数 Kp/Kv/Ka、时间复杂度等标准因子。',
    includedCount: 52
  },
  {
    id: 'pack_factors_thermo_chem_hydro',
    name: '热工能动 / 化工材料 / 水利水文公式因子词典',
    version: '2.4.0',
    sizeLabel: '46 KB',
    category: '学科因子释义',
    desc: '涵盖比焓 h、比熵 s、努塞尔数 Nu、普朗特数 Pr、活化能 Ea、回流比 R、蓄水容量 Wm、下渗率 fp、马斯京根系数等因子。',
    includedCount: 56
  }
];

// PDF Symbol / Euclid Symbol 单字节编码 -> 标准希腊与数学算子映射表
const SYMBOL_FONT_CHAR_MAP = {
  A: 'Α', B: 'Β', G: 'Γ', D: 'Δ', E: 'Ε', Z: 'Ζ', H: 'Η', Q: 'Θ', I: 'Ι', K: 'Κ', L: 'Λ', M: 'Μ',
  N: 'Ν', X: 'Ξ', O: 'Ο', P: 'Π', R: 'Ρ', S: 'Σ', T: 'Τ', U: 'Υ', F: 'Φ', C: 'Χ', Y: 'Ψ', W: 'Ω',
  a: 'α', b: 'β', g: 'γ', d: 'δ', e: 'ε', z: 'ζ', h: 'η', q: 'θ', i: 'ι', k: 'κ', l: 'λ', m: 'μ',
  n: 'ν', x: 'ξ', o: 'ο', p: 'π', r: 'ρ', V: 'ς', s: 'σ', t: 'τ', u: 'υ', f: 'φ', j: 'φ', c: 'χ', y: 'ψ', w: 'ω',
  '\u00a3': '≤', '\u00a5': '∞', '\u00ab': '↔', '\u00ac': '←', '\u00ad': '↑', '\u00ae': '→', '\u00af': '↓',
  '\u00b0': '°', '\u00b1': '±', '\u00b2': '″', '\u00b3': '≥', '\u00b4': '×',
  '\u00b5': '∝', '\u00b6': '∂', '\u00b7': '·', '\u00b8': '÷', '\u00b9': '≠', '\u00ba': '≡',
  '\u00bb': '≈', '\u00bc': '…', '\u00c4': '⊗', '\u00c5': '⊕', '\u00c6': '∅', '\u00c7': '∩', '\u00c8': '∪',
  '\u00cc': '⊂', '\u00cd': '⊆', '\u00ce': '∈', '\u00cf': '∉',
  '\u00d1': '∇', '\u00d5': '∏', '\u00d6': '√', '\u00d7': '·', '\u00db': '⇔', '\u00dc': '⇐', '\u00de': '⇒',
  '\u00e5': '∑', '\u00f2': '∫'
};

// MathType MT Extra 字体单字节编码表（与 Symbol 完全不同！L = ⋯ 省略号，绝不能用 Symbol 表误译为 Λ！）
const MTEXTRA_FONT_CHAR_MAP = {
  K: '…',
  L: '⋯',
  M: '⋮',
  N: '⋱',
  l: 'ℓ',
  h: 'ℏ',
  '<': '⟨',
  '>': '⟩',
  "'": '′',
  '"': '″',
  '\u0020': ' '
};

// Microsoft Office / WPS / MathType 导出的 PDF 常将 Symbol 字体编码在私有区 U+F020–U+F0FF（导致 - = ≤ ≥ Δ α 被当成乱码删掉而退化为 "I E (W e W0)"）
const SYMBOL_PUA_HIGH_MAP = {
  0xf0a0: ' ',
  0xf0a2: '′',
  0xf0a3: '≤',
  0xf0a4: '/',
  0xf0a5: '∞',
  0xf0ab: '↔',
  0xf0ac: '←',
  0xf0ad: '↑',
  0xf0ae: '→',
  0xf0af: '↓',
  0xf0b0: '°',
  0xf0b1: '±',
  0xf0b2: '″',
  0xf0b3: '≥',
  0xf0b4: '×',
  0xf0b5: '∝',
  0xf0b6: '∂',
  0xf0b7: '·',
  0xf0b8: '÷',
  0xf0b9: '≠',
  0xf0ba: '≡',
  0xf0bb: '≈',
  0xf0bc: '…',
  0xf0c4: '⊗',
  0xf0c5: '⊕',
  0xf0c6: '∅',
  0xf0c7: '∩',
  0xf0c8: '∪',
  0xf0cc: '⊂',
  0xf0cd: '⊆',
  0xf0ce: '∈',
  0xf0cf: '∉',
  0xf0d1: '∇',
  0xf0d5: '∏',
  0xf0d6: '√',
  0xf0d7: '·',
  0xf0db: '⇔',
  0xf0dc: '⇐',
  0xf0de: '⇒',
  0xf0e5: '∑',
  // MathType 大括号/积分号拼接片段：仅顶片映射为符号，中/底延伸片映射为空串，避免出现 "(((" 或 "∫∫∫"
  0xf0e6: '(', 0xf0e7: '', 0xf0e8: '',
  0xf0e9: '[', 0xf0ea: '', 0xf0eb: '',
  0xf0ec: '{', 0xf0ed: '{', 0xf0ee: '',
  0xf0ef: '',
  0xf0f2: '∫', 0xf0f3: '∫', 0xf0f4: '', 0xf0f5: '',
  0xf0f6: ')', 0xf0f7: '', 0xf0f8: '',
  0xf0f9: ']', 0xf0fa: '', 0xf0fb: '',
  0xf0fc: '', 0xf0fd: '}', 0xf0fe: ''
};

// Unicode 上下标字符 -> 标准 _{...} / ^{...} 还原表
const SUPERSCRIPT_MAP = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
  '⁺': '+', '⁻': '-', '⁼': '=', '⁽': '(', '⁾': ')', 'ⁿ': 'n', 'ⁱ': 'i'
};

const SUBSCRIPT_MAP = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
  '₊': '+', '₋': '-', '₌': '=', '₍': '(', '₎': ')',
  'ₐ': 'a', 'ₑ': 'e', 'ₕ': 'h', 'ᵢ': 'i', 'ⱼ': 'j', 'ₖ': 'k', 'ₗ': 'l', 'ₘ': 'm', 'ₙ': 'n',
  'ₒ': 'o', 'ₚ': 'p', 'ᵣ': 'r', 'ₛ': 's', 'ₜ': 't', 'ᵤ': 'u', 'ᵥ': 'v', 'ₓ': 'x'
};

// KaTeX 内部 Unicode 符号 -> 标准 LaTeX 宏映射表（确保 $...$ 内部绝不报错或乱码）
const UNICODE_TO_LATEX_IN_MATH = [
  ['α', '\\alpha '], ['β', '\\beta '], ['γ', '\\gamma '], ['δ', '\\delta '],
  ['ε', '\\varepsilon '], ['ζ', '\\zeta '], ['η', '\\eta '], ['θ', '\\theta '],
  ['κ', '\\kappa '], ['λ', '\\lambda '], ['μ', '\\mu '], ['ν', '\\nu '],
  ['ξ', '\\xi '], ['π', '\\pi '], ['ρ', '\\rho '], ['σ', '\\sigma '],
  ['τ', '\\tau '], ['υ', '\\upsilon '], ['φ', '\\varphi '], ['χ', '\\chi '],
  ['ψ', '\\psi '], ['ω', '\\omega '],
  ['Γ', '\\Gamma '], ['Δ', '\\Delta '], ['Θ', '\\Theta '], ['Λ', '\\Lambda '],
  ['Ξ', '\\Xi '], ['Π', '\\Pi '], ['Σ', '\\Sigma '], ['Φ', '\\Phi '],
  ['Ψ', '\\Psi '], ['Ω', '\\Omega '],
  ['∂', '\\partial '], ['∇', '\\nabla '], ['∑', '\\sum '], ['∏', '\\prod '],
  ['∫', '\\int '], ['∮', '\\oint '], ['√', '\\sqrt '], ['∞', '\\infty '],
  ['≤', '\\le '], ['≥', '\\ge '], ['⩽', '\\leqslant '], ['⩾', '\\geqslant '],
  ['≈', '\\approx '], ['≠', '\\ne '], ['≡', '\\equiv '], ['∝', '\\propto '],
  ['±', '\\pm '], ['∓', '\\mp '], ['×', '\\times '], ['÷', '\\div '],
  ['·', '\\cdot '], ['⋯', '\\cdots '], ['…', '\\ldots '], ['→', '\\to '], ['⇒', '\\Rightarrow '], ['⇔', '\\Leftrightarrow ']
];

/// 工科标准带下标复合变量白名单（用于将纯文本 W0, We, Rs, Rg, f0, fc, fp, Iz, Wz, a1, b1, Uc 等规范化为标准 LaTeX 下标，绝不误伤 Re/Pr/Nu/Fr/Bi/PE）
const CANONICAL_SUBSCRIPT_VAR_MAP = {
  W0: 'W_0', W1: 'W_1', W2: 'W_2', We: 'W_e', Wm: 'W_m', Wf: 'W_f', Wp: 'W_p', Ws: 'W_s', Wk: 'W_k', Wh: 'W_h',
  WU: 'W_U', WL: 'W_L', WD: 'W_D', WLM: 'W_{LM}', WUM: 'W_{UM}', WN: 'W_N',
  Rs: 'R_s', Rg: 'R_g', Ri: 'R_i', Rd: 'R_d',
  E0: 'E_0', Ep: 'E_p', EU: 'E_U', EL: 'E_L', ED: 'E_D',
  f0: 'f_0', fc: 'f_c', fp: 'f_p', fs: 'f_s', Ts: 'T_s',
  Q0: 'Q_0', Q1: 'Q_1', Q2: 'Q_2', Qm: 'Q_m', Qp: 'Q_p',
  I1: 'I_1', I2: 'I_2', Iz: 'I_z', Ip: 'I_p', Wz: 'W_z',
  C0: 'C_0', C1: 'C_1', C2: 'C_2', Cv: 'C_v', Cs: 'C_s', CD: 'C_D',
  Kp: 'K_p', Kv: 'K_v', Ka: 'K_a', Ki: 'K_i', Kg: 'K_g', Ks: 'K_s',
  S0: 'S_0', Sf: 'S_f', Sv: 'S_v', Sa: 'S_a', Uc: 'U_c', d50: 'd_{50}',
  hw: 'h_w', hf: 'h_f', hj: 'h_j',
  tp: 't_p', ts: 't_s', ess: 'e_{ss}', Fcr: 'F_{cr}',
  a0: 'a_0', a1: 'a_1', a2: 'a_2', b0: 'b_0', b1: 'b_1', b2: 'b_2',
  H1: 'H_1', H2: 'H_2', H3: 'H_3', w1: 'w_1', w2: 'w_2',
  PL: 'P_L', PH: 'P_H', L10: 'L_{10}', Ea: 'E_a', NA: 'N_A', xD: 'x_D', xW: 'x_W', dk: 'd_k',
  n1: 'n_1', n2: 'n_2', x1: 'x_1', x2: 'x_2', X1: 'X_1', X2: 'X_2'
};

const CANONICAL_SUBSCRIPT_RE = new RegExp(
  `(?<![\\\\A-Za-z_^])(${Object.keys(CANONICAL_SUBSCRIPT_VAR_MAP).join('|')})\\b(?![_A-Za-z0-9])`,
  'g'
);

// 八大工科学科标准公式因子与量纲权威释义库（全面覆盖水文/泥沙/水力学、力学/岩土、机械、电路/信号DSP/自控、计科/AI、热工传热、化工材料）
export const ENGINEERING_FACTOR_DICT = {
  common: {
    t: { symbol: 't', name: '时间变量', unit: 's 或 h' },
    T: { symbol: 'T', name: '周期、采样周期或热力学温度', unit: 's 或 K' },
    g: { symbol: 'g', name: '重力加速度', unit: '9.81 m/s²' },
    A: { symbol: 'A', name: '过水/受压/传热截面积', unit: 'm²' },
    v: { symbol: 'v', name: '运动速度或断面平均流速', unit: 'm/s' },
    p: { symbol: 'p', name: '压强或静水压力', unit: 'Pa 或 kPa' },
    ρ: { symbol: '\\rho', name: '流体或介质密度', unit: 'kg/m³' },
    η: { symbol: '\\eta', name: '系统效率或动力粘度', unit: '% 或 Pa·s' }
  },
  mechanics_civil: {
    σ: { symbol: '\\sigma', name: '正应力（总正应力）', unit: 'MPa 或 kPa' },
    "σ'": { symbol: "\\sigma'", name: '土骨架有效正应力（σ - u）', unit: 'kPa' },
    'σ_max': { symbol: '\\sigma_{\\max}', name: '最大工作正应力', unit: 'MPa' },
    '[σ]': { symbol: '[\\sigma]', name: '材料许用正应力', unit: 'MPa' },
    τ: { symbol: '\\tau', name: '切应力（抗剪强度）', unit: 'MPa 或 kPa' },
    ε: { symbol: '\\varepsilon', name: '线应变', unit: '无量纲' },
    E: { symbol: 'E', name: '杨氏弹性模量或压缩模量', unit: 'GPa 或 MPa' },
    G: { symbol: 'G', name: '切变模量', unit: 'GPa' },
    M: { symbol: 'M', name: '横截面弯矩', unit: 'kN·m' },
    F_S: { symbol: 'F_S', name: '横截面剪力', unit: 'kN' },
    F_N: { symbol: 'F_N', name: '轴向内力（轴力）', unit: 'kN' },
    q: { symbol: 'q', name: '分布荷载集度或单宽流量', unit: 'kN/m 或 m²/s' },
    I_z: { symbol: 'I_z', name: '截面对中性轴的惯性矩', unit: 'm⁴ 或 mm⁴' },
    I_p: { symbol: 'I_p', name: '极惯性矩', unit: 'm⁴ 或 mm⁴' },
    W_z: { symbol: 'W_z', name: '抗弯截面系数', unit: 'm³ 或 mm³' },
    W_p: { symbol: 'W_p', name: '抗扭截面系数', unit: 'm³ 或 mm³' },
    F_cr: { symbol: 'F_{cr}', name: '压杆欧拉临界载荷', unit: 'kN' },
    λ: { symbol: '\\lambda', name: '压杆柔度（长细比）或沿程摩阻系数', unit: '无量纲' },
    μ: { symbol: '\\mu', name: '压杆长度因数、泊松比或流量系数', unit: '无量纲' },
    c: { symbol: 'c', name: '土体粘聚力', unit: 'kPa' },
    φ: { symbol: '\\varphi', name: '土体内摩擦角', unit: '(°)' },
    u: { symbol: 'u', name: '孔隙水压力', unit: 'kPa' },
    e: { symbol: 'e', name: '土体孔隙比', unit: '无量纲' },
    Re: { symbol: 'Re', name: '雷诺数（惯性力与粘性力之比 vd/ν）', unit: '无量纲' },
    Fr: { symbol: 'Fr', name: '弗劳德数（水流急缓判据 v/√(gh)）', unit: '无量纲' },
    R: { symbol: 'R', name: '水力半径（过水面积与湿周之比 A/χ）', unit: 'm' },
    J: { symbol: 'J', name: '水力坡度（单位流程水头损失）', unit: '无量纲' },
    h_w: { symbol: 'h_w', name: '总水头损失', unit: 'm' },
    h_f: { symbol: 'h_f', name: '沿程水头损失', unit: 'm' }
  },
  mechanical: {
    F: { symbol: 'F', name: '平面机构自由度或工作载荷', unit: '无量纲 或 N' },
    n: { symbol: 'n', name: '活动构件数或主轴转速', unit: '个 或 r/min' },
    P_L: { symbol: 'P_L', name: '低副（转动副/移动副）数目', unit: '个' },
    P_H: { symbol: 'P_H', name: '高副（点线接触副）数目', unit: '个' },
    m: { symbol: 'm', name: '齿轮模数（齿距 p / π）', unit: 'mm' },
    z: { symbol: 'z', name: '齿轮齿数', unit: '齿' },
    α: { symbol: '\\alpha', name: '分度圆压力角（标准值 20°）', unit: '(°)' },
    i: { symbol: 'i', name: '机构传动比（ω1 / ω2 = z2 / z1）', unit: '无量纲' },
    K: { symbol: 'K', name: '行程速比系数或载荷工况系数', unit: '无量纲' },
    γ: { symbol: '\\gamma', name: '机构最小传动角', unit: '(°)' },
    L_10: { symbol: 'L_{10}', name: '滚动轴承基本额定寿命', unit: '10⁶ r 或 h' },
    C: { symbol: 'C', name: '轴承基本额定动载荷', unit: 'N' },
    P: { symbol: 'P', name: '当量动载荷或传递功率', unit: 'N 或 kW' },
    T: { symbol: 'T', name: '轴传递扭矩（9550 P / n）', unit: 'N·m' }
  },
  electrical_control: {
    'H(z)': { symbol: 'H(z)', name: '离散系统函数（Z 域脉冲传递函数 Y(z)/X(z)）', unit: 'Z 域算子' },
    'X(z)': { symbol: 'X(z)', name: '离散输入序列 x(n) 的 Z 变换', unit: 'Z 域信号' },
    'Y(z)': { symbol: 'Y(z)', name: '离散输出序列 y(n) 的 Z 变换', unit: 'Z 域信号' },
    'X(k)': { symbol: 'X(k)', name: 'N 点离散傅里叶变换（DFT）频谱系数', unit: '复数频谱' },
    'x(n)': { symbol: 'x(n)', name: '离散时间输入信号序列', unit: '采样序列' },
    'y(n)': { symbol: 'y(n)', name: '离散时间输出信号序列', unit: '采样序列' },
    'h(n)': { symbol: 'h(n)', name: '离散系统单位脉冲响应序列', unit: '采样序列' },
    'w(n)': { symbol: 'w(n)', name: '数字滤波器网络中间状态变量序列', unit: '状态序列' },
    'w_1': { symbol: 'w_1(n), w_2(n)', name: '滤波器信号流图内部延时支路状态节点', unit: '状态序列' },
    W_N: { symbol: 'W_N', name: 'DFT 旋转因子（exp(-j·2π/N)）', unit: '复数单位根' },
    'z^{-1}': { symbol: 'z^{-1}', name: '单位延时算子（延迟 1 个采样周期）', unit: '延时算子' },
    a_1: { symbol: 'a_k', name: '差分方程反馈支路系数（决定系统极点）', unit: '无量纲' },
    b_1: { symbol: 'b_k', name: '差分方程前馈支路系数（决定系统零点）', unit: '无量纲' },
    f_s: { symbol: 'f_s', name: '信号采样频率（奈奎斯特判据 fs ≥ 2fmax）', unit: 'Hz' },
    'G(s)': { symbol: 'G(s)', name: '前向通道/开环拉氏传递函数', unit: '复频域算子' },
    'H(s)': { symbol: 'H(s)', name: '反馈通道拉氏传递函数', unit: '复频域算子' },
    'Φ(s)': { symbol: '\\Phi(s)', name: '系统闭环传递函数', unit: '复频域算子' },
    s: { symbol: 's', name: '拉普拉斯复频率变量（σ + jω）', unit: 's⁻¹' },
    ζ: { symbol: '\\zeta', name: '系统无量纲阻尼比', unit: '无量纲' },
    ω_n: { symbol: '\\omega_n', name: '无阻尼自然频率', unit: 'rad/s' },
    ω_d: { symbol: '\\omega_d', name: '阻尼振荡频率', unit: 'rad/s' },
    ω_c: { symbol: '\\omega_c', name: '开环剪切频率（穿越 0 dB 频率）', unit: 'rad/s' },
    ω: { symbol: '\\omega', name: '数字角频率或模拟角频率', unit: 'rad 或 rad/s' },
    'σ%': { symbol: '\\sigma\\%', name: '阶跃响应最大超调量', unit: '%' },
    t_p: { symbol: 't_p', name: '峰值时间', unit: 's' },
    t_s: { symbol: 't_s', name: '调节时间（过渡过程时间）', unit: 's' },
    e_ss: { symbol: 'e_{ss}', name: '系统稳态误差', unit: '与输入同量纲' },
    K_p: { symbol: 'K_p', name: '静态位置误差系数或比例增益', unit: '无量纲' },
    K_v: { symbol: 'K_v', name: '静态速度误差系数', unit: 's⁻¹' },
    K_a: { symbol: 'K_a', name: '静态加速度误差系数', unit: 's⁻²' },
    γ: { symbol: '\\gamma', name: '开环相位裕度', unit: '(°)' },
    U: { symbol: 'U', name: '端口电压有效值或电压相量', unit: 'V' },
    I: { symbol: 'I', name: '支路电流有效值或电流相量', unit: 'A' },
    Z: { symbol: 'Z', name: '复阻抗或闭环右半平面极点数', unit: 'Ω 或 个' },
    N: { symbol: 'N', name: 'DFT 变换区间点数或奈氏包围圈数', unit: '点 或 圈' }
  },
  computer_ai: {
    'T(n)': { symbol: 'T(n)', name: '算法渐近时间复杂度递推函数', unit: '基本操作次数' },
    n: { symbol: 'n', name: '输入问题规模或样本数量', unit: '个' },
    d_k: { symbol: 'd_k', name: '注意力机制键/查询向量特征维度', unit: '维' },
    L: { symbol: 'L', name: '经验风险或交叉熵损失函数', unit: '无量纲' },
    θ: { symbol: '\\theta', name: '神经网络可学习参数向量', unit: '无量纲' },
    η: { symbol: '\\eta', name: '梯度下降学习率（更新步长）', unit: '无量纲' },
    '∇': { symbol: '\\nabla', name: '目标函数关于参数的梯度算子', unit: '向量' },
    P: { symbol: 'P', name: '条件概率、查准率或并行化比例', unit: '0 ~ 1' },
    H: { symbol: 'H', name: '香农信息熵或交叉熵', unit: 'bit 或 nat' }
  },
  thermo_energy: {
    h: { symbol: 'h', name: '工质比焓或表面对流换热系数', unit: 'kJ/kg 或 W/(m²·K)' },
    s: { symbol: 's', name: '工质比熵', unit: 'kJ/(kg·K)' },
    u: { symbol: 'u', name: '工质比热力学能（比内能）', unit: 'kJ/kg' },
    Q: { symbol: 'Q', name: '换热量或热流量', unit: 'kJ 或 W' },
    W: { symbol: 'W', name: '膨胀功或技术轴功', unit: 'kJ 或 kW' },
    η_t: { symbol: '\\eta_t', name: '热力循环热效率', unit: '%' },
    λ: { symbol: '\\lambda', name: '材料导热系数（热导率）', unit: 'W/(m·K)' },
    Nu: { symbol: 'Nu', name: '努塞尔数（表面对流换热无量纲准则 hl/λ）', unit: '无量纲' },
    Pr: { symbol: 'Pr', name: '普朗特数（动量扩散率与热扩散率之比 ν/a）', unit: '无量纲' },
    Re: { symbol: 'Re', name: '雷诺数（流态判别准则 ud/ν）', unit: '无量纲' },
    Gr: { symbol: 'Gr', name: '格拉晓夫数（自然对流浮升力准则）', unit: '无量纲' },
    Bi: { symbol: 'Bi', name: '毕渥数（导热内热阻与表面换热热阻之比）', unit: '无量纲' }
  },
  chemical_materials: {
    R: { symbol: 'R', name: '精馏回流比（L/D）或摩尔气体常数', unit: '无量纲 或 8.314 J/(mol·K)' },
    α: { symbol: '\\alpha', name: '物系相对挥发度', unit: '无量纲' },
    x_D: { symbol: 'x_D', name: '塔顶馏出液轻组分摩尔分数', unit: '无量纲' },
    E_a: { symbol: 'E_a', name: '化学反应或原子扩散表观活化能', unit: 'kJ/mol' },
    k: { symbol: 'k', name: '反应速率常数或传质分系数', unit: '依反应级数定' },
    N_A: { symbol: 'N_A', name: '组分 A 传质摩尔通量', unit: 'kmol/(m²·s)' },
    D: { symbol: 'D', name: '分子扩散系数或塔顶采出流量', unit: 'm²/s 或 kmol/h' },
    G: { symbol: 'G', name: '吉布斯自由能或气相摩尔流量', unit: 'kJ/mol 或 kmol/h' }
  },
  hydrology: {
    P: { symbol: 'P', name: '时段或次洪流域降水量', unit: 'mm' },
    E: { symbol: 'E', name: '时段流域或包气带蒸散发量', unit: 'mm' },
    PE: { symbol: 'PE', name: '扣除蒸散发后的净雨量（P - E）', unit: 'mm' },
    I: { symbol: 'I', name: '包气带入渗水量或河段上断面入流流量', unit: 'mm 或 m³/s' },
    D: { symbol: 'D', name: '降雨前包气带土壤缺水量（D = Wm - W0）', unit: 'mm' },
    R: { symbol: 'R', name: '次洪总径流深或明渠水力半径', unit: 'mm 或 m' },
    R_s: { symbol: 'R_s', name: '地面径流深', unit: 'mm' },
    R_g: { symbol: 'R_g', name: '地下径流深（重力水补给潜水层水量）', unit: 'mm' },
    i: { symbol: 'i', name: '瞬时或时段降雨强度', unit: 'mm/h' },
    f_p: { symbol: 'f_p', name: '包气带下渗能力（潜在下渗率）', unit: 'mm/h' },
    f_0: { symbol: 'f_0', name: '霍顿初始最大下渗率（初渗率）', unit: 'mm/h' },
    f_c: { symbol: 'f_c', name: '稳定下渗率（稳渗率）', unit: 'mm/h' },
    K_s: { symbol: 'K_s', name: '土壤饱和水力传导度（渗透系数）', unit: 'mm/h' },
    W_m: { symbol: 'W_m', name: '包气带最大蓄水容量（对应田间持水量）', unit: 'mm' },
    "W'_mm": { symbol: "W'_{mm}", name: '流域单点最大张力水蓄水容量', unit: 'mm' },
    W_0: { symbol: 'W_0', name: '降雨初时刻包气带初始蓄水量', unit: 'mm' },
    W_e: { symbol: 'W_e', name: '降雨末时刻包气带土壤蓄水量', unit: 'mm' },
    W_f: { symbol: 'W_f', name: '土壤田间持水量（悬着毛管水上限）', unit: 'mm 或 %' },
    W_p: { symbol: 'W_p', name: '植物凋萎系数（凋萎含水量）', unit: 'mm 或 %' },
    θ_v: { symbol: '\\theta_v', name: '土壤体积含水率', unit: 'cm³/cm³ 或 %' },
    θ_m: { symbol: '\\theta_m', name: '土壤质量（重量）含水率', unit: '%' },
    // 河流动力学与泥沙运动力学核心因子（覆盖武汉大学《河流动力学》全书）
    ω: { symbol: '\\omega', name: '泥沙颗粒沉降速度（沉速）', unit: 'm/s 或 cm/s' },
    d: { symbol: 'd', name: '泥沙颗粒特征粒径（如中值粒径 d50）', unit: 'mm 或 m' },
    γ_s: { symbol: '\\gamma_s', name: '泥沙颗粒容重（天然石英沙约 26.0 kN/m³）', unit: 'kN/m³' },
    γ: { symbol: '\\gamma', name: '浑水或清水容重', unit: '9.81 kN/m³' },
    ν: { symbol: '\\nu', name: '水流运动粘滞系数（随水温升高而显著减小）', unit: 'm²/s' },
    C_D: { symbol: 'C_D', name: '泥沙颗粒绕流阻力系数（随沉降雷诺数变化）', unit: '无量纲' },
    S: { symbol: 'S', name: '垂线或断面平均含沙量', unit: 'kg/m³' },
    'S_*': { symbol: 'S_*', name: '水流挟沙力（饱和平衡含沙量）', unit: 'kg/m³' },
    S_v: { symbol: 'S_v', name: '浑水体积含沙比（群体干涉沉降主导因子）', unit: '无量纲' },
    'u_*': { symbol: 'u_*', name: '床面摩阻流速（√(gRJ)）', unit: 'm/s' },
    U_c: { symbol: 'U_c', name: '泥沙颗粒临界起动流速', unit: 'm/s' },
    Θ: { symbol: '\\Theta', name: '希尔兹（Shields）无量纲床面起动切应力参数', unit: '无量纲' },
    'z_*': { symbol: 'z_*', name: '悬移质悬浮指标（劳斯数 ω/(κu*)）', unit: '无量纲' },
    κ: { symbol: '\\kappa', name: '卡门湍流常数（清水约取 0.4）', unit: '无量纲' },
    J: { symbol: 'J', name: '河道水面比降或能坡', unit: '无量纲' },
    B: { symbol: 'B', name: '蓄水容量抛物线指数或河道水面宽度', unit: '无量纲 或 m' },
    Q: { symbol: 'Q', name: '河道断面流量', unit: 'm³/s' },
    F: { symbol: 'F', name: '流域集水面积或累积下渗量', unit: 'km² 或 mm' },
    S_0: { symbol: 'S_0', name: '河底纵坡比降', unit: '无量纲' },
    S_f: { symbol: 'S_f', name: '水流摩阻比降', unit: '无量纲' },
    c: { symbol: 'c', name: '洪水波运动波速（塞登波速 dQ/dA）', unit: 'm/s' },
    K: { symbol: 'K', name: '马斯京根槽蓄常数或线性水库蓄泄系数', unit: 'h' },
    x: { symbol: 'x', name: '马斯京根流量比重因子（0 ≤ x ≤ 0.5）', unit: '无量纲' },
    'Δt': { symbol: '\\Delta t', name: '洪水演算计算时段长', unit: 'h' },
    C_0: { symbol: 'C_0, C_1, C_2', name: '马斯京根演算三系数（代数和恒为 1）', unit: '无量纲' },
    C_v: { symbol: 'C_v', name: '水文系列变差系数（离势系数）', unit: '无量纲' },
    C_s: { symbol: 'C_s', name: '水文系列偏态系数', unit: '无量纲' },
    a_0: { symbol: 'a_0', name: 'P-III 型分布位置（下限）参数', unit: '同水文变量' },
    'Φ_p': { symbol: '\\Phi_p', name: '皮尔逊Ⅲ型离均系数（由频率 P 与 Cs 查表）', unit: '无量纲' },
    'Φ_P': { symbol: '\\Phi_P', name: '皮尔逊Ⅲ型离均系数（由频率 P 与 Cs 查表）', unit: '无量纲' },
    K_p: { symbol: 'K_p', name: '皮尔逊Ⅲ型模比系数（1 + Cv·Φp）', unit: '无量纲' },
    '\\bar{x}': { symbol: '\\bar{x}', name: '水文样本系列算术均值', unit: '同水文变量' },
    n: { symbol: 'n', name: '曼宁河床糙率系数或纳什串联水库数', unit: '无量纲' }
  },
  math_statistics: {
    'F_n(x)': { symbol: 'F_n(x)', name: '样本经验分布函数', unit: '0 ~ 1（无量纲）' },
    F_n: { symbol: 'F_n(x)', name: '样本经验分布函数', unit: '0 ~ 1（无量纲）' },
    'F(x)': { symbol: 'F(x)', name: '总体累积分布函数', unit: '0 ~ 1（无量纲）' },
    'f(x)': { symbol: 'f(x)', name: '总体概率密度函数', unit: '概率密度' },
    'E(X)': { symbol: 'E(X)', name: '随机变量数学期望', unit: '与 X 同量纲' },
    'D(X)': { symbol: 'D(X)', name: '随机变量方差', unit: '与 X² 同量纲' },
    '\\bar{X}': { symbol: '\\bar{X}', name: '样本均值', unit: '与总体同量纲' },
    'S^2': { symbol: 'S^2', name: '样本方差（无偏估计量）', unit: '与总体平方同量纲' },
    S: { symbol: 'S', name: '样本标准差', unit: '与总体同量纲' },
    '\\chi^2': { symbol: '\\chi^2', name: '卡方抽样统计量', unit: '无量纲' },
    'σ^2': { symbol: '\\sigma^2', name: '总体方差', unit: '与总体平方同量纲' },
    σ: { symbol: '\\sigma', name: '总体标准差', unit: '与总体同量纲' },
    μ: { symbol: '\\mu', name: '总体均值（数学期望）', unit: '与总体同量纲' },
    α: { symbol: '\\alpha', name: '显著性水平或分布形状参数', unit: '无量纲' },
    β: { symbol: '\\beta', name: '分布尺度参数或第二类错误概率', unit: '无量纲' },
    a_0: { symbol: 'a_0', name: '分布位置（最小下限）参数', unit: '与随机变量同量纲' },
    '\\Gamma': { symbol: '\\Gamma(\\alpha)', name: '伽马函数', unit: '无量纲' },
    ν: { symbol: '\\nu', name: '抽样分布自由度', unit: '正整数' },
    ρ: { symbol: '\\rho', name: '总体相关系数', unit: '-1 ~ 1' },
    C_v: { symbol: 'C_v', name: '变差系数（离势系数）', unit: '无量纲' },
    C_s: { symbol: 'C_s', name: '偏态系数', unit: '无量纲' },
    n_1: { symbol: 'n_1', name: '第一自由度或第一总体样本容量', unit: '正整数' },
    n_2: { symbol: 'n_2', name: '第二自由度或第二总体样本容量', unit: '正整数' },
    F: { symbol: 'F', name: '分布函数或 F 分布统计量', unit: '无量纲' },
    f: { symbol: 'f', name: '概率密度函数', unit: '概率密度' },
    P: { symbol: 'P', name: '随机事件发生概率', unit: '0 ~ 1' },
    X: { symbol: 'X', name: '总体随机变量', unit: '随样本变量定' },
    x_i: { symbol: 'x_i', name: '第 i 个样本观测值', unit: '与总体同量纲' },
    X_i: { symbol: 'X_i', name: '第 i 个独立同分布样本变量', unit: '与总体同量纲' },
    n: { symbol: 'n', name: '样本容量或统计量自由度', unit: '正整数' },
    i: { symbol: 'i', name: '样本观测序号指标', unit: '1, 2, …, n' },
    t: { symbol: 't', name: '学生 t 分布统计量', unit: '无量纲' }
  }
};

const NEEDS_MATH_DECODE_RE =
  /[\uD835\uF020-\uF0FF\u210e\u2113\u2126\u00b5\u2206\u2212\u2215\u22c5\u2217₀-₉₊₋₌₍₎ₐ-ₓ⁰¹²³⁴-⁹⁺⁻⁼⁽⁾ⁿⁱ]/;

/**
 * 将 Unicode 数学字母数字符号区（U+1D400–U+1D7FF）及 Microsoft Symbol 私有区（U+F020–U+F0FF）无损还原为标准算子/字母/希腊字符
 */
export function decodeMathAlphanumerics(str) {
  if (!str || typeof str !== 'string') return '';
  if (!NEEDS_MATH_DECODE_RE.test(str)) return str;

  let out = '';
  for (const ch of str) {
    const cp = ch.codePointAt(0);

    // U+F020 - U+F0FF: Microsoft Office / WPS / MathType Symbol 私有区映射（修复 - = ≤ ≥ Δ α 丢失）
    if (cp >= 0xf020 && cp <= 0xf0ff) {
      if (cp <= 0xf07e) {
        const asciiCh = String.fromCharCode(cp - 0xf000);
        if (/[A-Za-z]/.test(asciiCh)) {
          out += SYMBOL_FONT_CHAR_MAP[asciiCh] || asciiCh;
        } else {
          out += asciiCh;
        }
        continue;
      }
      if (Object.prototype.hasOwnProperty.call(SYMBOL_PUA_HIGH_MAP, cp)) {
        out += SYMBOL_PUA_HIGH_MAP[cp];
        continue;
      }
      continue;
    }

    // U+1D400 - U+1D7FF: Mathematical Alphanumeric Symbols
    if (cp >= 0x1d400 && cp <= 0x1d7ff) {
      if (cp >= 0x1d7ce && cp <= 0x1d7ff) {
        out += String((cp - 0x1d7ce) % 10);
        continue;
      }

      const latinRanges = [
        [0x1d400, 0x1d433],
        [0x1d434, 0x1d467],
        [0x1d468, 0x1d49b],
        [0x1d49c, 0x1d4cf],
        [0x1d4d0, 0x1d503],
        [0x1d504, 0x1d537],
        [0x1d538, 0x1d56b],
        [0x1d56c, 0x1d59f],
        [0x1d5a0, 0x1d5d3],
        [0x1d5d4, 0x1d607],
        [0x1d608, 0x1d63b],
        [0x1d63c, 0x1d66f],
        [0x1d670, 0x1d6a3]
      ];

      let mapped = null;
      for (const [start, end] of latinRanges) {
        if (cp >= start && cp <= end) {
          const offset = cp - start;
          mapped =
            offset < 26
              ? String.fromCharCode(65 + offset)
              : String.fromCharCode(97 + (offset - 26));
          break;
        }
      }
      if (mapped) {
        out += mapped;
        continue;
      }

      if (cp === 0x1d6a4) { out += 'i'; continue; }
      if (cp === 0x1d6a5) { out += 'j'; continue; }

      const greekStarts = [0x1d6a8, 0x1d6e2, 0x1d71c, 0x1d756, 0x1d790];
      const greekUpper = 'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΘΣΤΥΦΧΨΩ∇';
      const greekLower = 'αβγδεζηθικλμνξοπρςστυφχψω∂εϑϰϕϱϖ';

      for (const gs of greekStarts) {
        if (cp >= gs && cp < gs + 58) {
          const off = cp - gs;
          mapped = off < 26 ? greekUpper[off] : greekLower[off - 26];
          break;
        }
      }
      if (mapped) {
        out += mapped;
        continue;
      }
    }

    if (cp === 0x210e) { out += 'h'; continue; }
    if (cp === 0x2113) { out += 'l'; continue; }
    if (cp === 0x2126) { out += 'Ω'; continue; }
    if (cp === 0x00b5) { out += 'μ'; continue; }
    if (cp === 0x2206) { out += 'Δ'; continue; }
    if (cp === 0x2212) { out += '-'; continue; }
    if (cp === 0x2215) { out += '/'; continue; }
    if (cp === 0x22c5) { out += '·'; continue; }
    if (cp === 0x2217) { out += '*'; continue; }

    out += ch;
  }

  out = out.replace(/[₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ]+/g, (seq) => {
    const mapped = Array.from(seq)
      .map((c) => SUBSCRIPT_MAP[c] || c)
      .join('');
    return mapped.length === 1 ? `_${mapped}` : `_{${mapped}}`;
  });

  out = out.replace(/([A-Za-zα-ωΑ-Ω0-9)])([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ]+)/g, (full, base, supSeq) => {
    if (/^(?:mm|cm|dm|km|m|s|h)$/i.test(base) && (supSeq === '²' || supSeq === '³')) {
      return full;
    }
    const mapped = Array.from(supSeq)
      .map((c) => SUPERSCRIPT_MAP[c] || c)
      .join('');
    return mapped.length === 1 ? `${base}^${mapped}` : `${base}^{${mapped}}`;
  });

  return out;
}

/**
 * 针对 PDF getTextContent() 单个字形项，结合其字体族名称修正 Symbol / Wingdings / MathType 单字节编码乱码
 */
export function decodePdfFontGlyph(rawStr, fontFamily = '', fontName = '') {
  if (!rawStr) return '';
  const fHint = `${fontFamily} ${fontName}`.toLowerCase();

  if (/wingdings|webdings|dingbats/.test(fHint)) {
    return rawStr.trim() ? '• ' : rawStr;
  }

  let s = decodeMathAlphanumerics(rawStr);

  if (/mt\s*-?\s*extra|mtextra/.test(fHint)) {
    let mapped = '';
    for (const ch of s) {
      mapped += MTEXTRA_FONT_CHAR_MAP[ch] || ch;
    }
    s = mapped;
  } else if (/symbol|euclid\s*symbol|greek/.test(fHint)) {
    let mapped = '';
    for (const ch of s) {
      mapped += SYMBOL_FONT_CHAR_MAP[ch] || ch;
    }
    s = mapped;
  }
  return s;
}

/**
 * 将原始提取出的方程/不等式（含 MathType 错位括号 "W 2 ()z"、双重上标撇号 "w_2^'(n)"、悬空减号 "x(n)-a_1 w_2(n)-" 等）修复为教科书级正规 LaTeX 语法
 */
/**
 * 修复 MT Extra 字体省略号在正文或公式中被误译为 Λ 的常见乱码（如 x_1, x_2, Λ, x_n -> x_1, x_2, …, x_n）
 */
export function repairMathEllipsisArtifacts(str, inMath = false) {
  if (!str || typeof str !== 'string') return str || '';
  if (!str.includes('Λ') && !str.includes('\\Lambda')) return str;
  const dots = inMath ? '\\cdots' : '…';
  return str
    .replace(/([,，]\s*)(?:Λ|\\Lambda)(\s*[,，)])/g, `$1${dots}$2`)
    .replace(/((?:\\le|<=|≤|<|\\ge|>=|≥|>)\s*)(?:Λ|\\Lambda)(\s*(?:\\le|<=|≤|<|\\ge|>=|≥|>))/g, `$1${dots}$2`)
    .replace(/([A-Za-z0-9_})]+\s*[,，]\s*)(?:Λ|\\Lambda)(?=\s*[,，)\]]|\s*$)/g, `$1${dots}`)
    .replace(/(?:Λ|\\Lambda)(\s*(?:\\le|<=|≤|<)\s*[A-Za-z0-9_]+)/g, `${dots}$1`)
    .replace(/([A-Za-z0-9_]+\s*(?:\\le|<=|≤|<)\s*)(?:Λ|\\Lambda)/g, `$1${dots}`);
}

const VALID_EQUATION_MULTI_WORDS = new Set([
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc',
  'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh',
  'ln', 'log', 'lg', 'exp', 'Exp', 'lim', 'max', 'min', 'sup', 'inf',
  'arg', 'det', 'dim', 'ker', 'rank', 'tr', 'diag',
  'grad', 'div', 'curl', 'rot',
  'cov', 'Cov', 'COV', 'var', 'Var', 'VAR', 'std', 'Std', 'STD',
  'MSE', 'RMSE', 'MAE', 'Bias', 'Prob', 'Pr',
  'erf', 'erfc', 'sgn', 'sign', 'mod', 'gcd', 'lcm', 'const', 'iid',
  'Re', 'Im', 'Nu', 'Gr', 'Ma', 'Fr', 'We', 'Pe', 'Sc', 'Sh', 'Bi', 'Fo', 'St', 'Eu', 'Kn', 'Le', 'Da', 'CN',
  'SNR', 'SINR', 'THD', 'FFT', 'DFT', 'IFFT', 'ROC', 'LTI', 'EMF', 'RMS', 'BOD', 'COD',
  'NPV', 'IRR', 'NAV', 'NFV', 'BCR', 'MARR', 'ROI', 'ROE',
  'mm', 'cm', 'dm', 'km', 'mg', 'kg', 'ms', 'min', 'hr',
  'Pa', 'kPa', 'MPa', 'GPa', 'Hz', 'kHz', 'MHz', 'GHz',
  'mV', 'kV', 'mA', 'kA', 'mW', 'kW', 'MW', 'kJ', 'MJ',
  'mol', 'rad', 'deg', 'rpm', 'dB', 'kcal', 'atm', 'bar'
]);

const OCR_FAKE_MATH_TOKENS_RE =
  /\b(?:he|she|the|and|for|are|but|not|you|all|any|can|was|one|our|out|has|his|how|new|now|old|see|two|way|who|ba|ee|oo|al|ce|fas|eon|oly|nid|yok|coo|nan|ests|ifvvttc|itv|addl|hy)\b/i;

/**
 * 校验候选公式字符串是否为结构完整、无残损断行、无双层分式坍缩伪影、无 OCR 图形伪影的有效方程/不等式/统计分布关系
 */
export function isCleanCompleteEquation(rawExpr) {
  if (!rawExpr || typeof rawExpr !== 'string') return false;
  const clean = rawExpr.replace(/^\$+|\$+$/g, '').trim();
  if (!clean || clean.length < 3 || clean.length > 165) return false;
  if (/[\r\n•●▪◆Øø»«›‹]/.test(clean)) return false;
  if (/^[=)\]},;~]|^\\(?![A-Za-z])/.test(clean)) return false;
  // 拦截双等号 ==、:=、连续波浪号 ~~、连续长破折号 ——、孤立反斜杠等典型扫描阴影/代码噪声
  if (/={2,}|:=|~{2,}|—{2,}|-{3,}|\\(?![A-Za-z{}_^%,;!\s])/.test(clean)) return false;
  if (isBrokenSymbolSoupOrNoise(clean)) return false;

  // 拦截 MathType 双层分式坍缩/角标错位典型损坏形态：
  // 1) 纯数字字面量挂下标（如 "4_2\beta = 2"）、空函数括号（"EX()"、"DX()"）
  if (/(?<![A-Za-z\\])\d+\s*_|[A-Za-z]{1,4}\(\s*\)/.test(clean)) return false;
  // 2) 同一基元连续两次以上挂下标或上标（如 "(x-a)_\alpha _{-1}_e"）或下标内以二元算子粘连函数（"\alpha_+aDX"）
  if (
    /(?:_(?:\{[^{}]*\}|[A-Za-z0-9\\+-]+)\s*){2,}/.test(clean) ||
    /(?:\^(?:\{[^{}]*\}|[A-Za-z0-9\\+-]+)\s*){2,}/.test(clean) ||
    /_(?:\{\s*[+=<>]|[+=<>])/.test(clean)
  ) {
    return false;
  }
  // 3) 分式分子分母坍缩产生的同希腊字母无算子连叠（如 "VC_S = ββα + βa_0α"）或空格单数字碎片串（"1 2 2 n x e"、"S*2_σ 1 1 2"）
  if (
    /(?:β\s*β|\\beta\s*\\beta|α\s*α|\\alpha\s*\\alpha|\bVC_[Ss]\b|\*\d+\s*_)/.test(clean) ||
    /(?:^|\s)\d\s+\d(?:\s+\d|\s+[A-Za-z])/.test(clean)
  ) {
    return false;
  }
  // 4) 同行多组独立公式被横向粘连为伪链式等式（如 "a_0 = EX(1-2C_v)\alpha = 4_2\beta = 2"、"EX() = \alpha_+aDX() = \sigma^2 = ..."）
  const eqSignCount = (clean.match(/(?<![<>!])=(?!=)/g) || []).length;
  if (
    eqSignCount >= 2 &&
    (/\)[ \t]*[A-Za-zα-ωΑ-Ω\\][A-Za-z0-9_^{}]*[ \t]*=/.test(clean) ||
      (eqSignCount >= 3 && /\d[ \t]*[A-Za-zα-ωΑ-Ω\\][A-Za-z0-9_^{}]*[ \t]*=/.test(clean)))
  ) {
    return false;
  }

  // 必须包含明确的数学等式/比较/服从分布(\sim)/极限(\to)关系，且左右两端均非空并含有有效数学变量、数字或无穷符号
  const relMatch = clean.match(
    /(?:>=|<=|!=|\\ge|\\le|\\ne|\\approx|\\equiv|\\propto|\\sim|\\to|=|≤|≥|≈|∝|→|<|>|(?<!\d\s*)~(?!\s*\d))/
  );
  if (!relMatch) return false;
  const relIdx = relMatch.index;
  const lhs = clean.slice(0, relIdx).trim();
  const rhs = clean.slice(relIdx + relMatch[0].length).trim();
  if (!lhs || !rhs) return false;
  if (!/[A-Za-z0-9α-ωΑ-ΩΔΦΨΩ∞]|\\infty/.test(lhs) || !/[A-Za-z0-9α-ωΑ-ΩΔΦΨΩ∞]|\\infty/.test(rhs)) {
    return false;
  }
  // 拦截分式坍缩产生的无算子多散落变量左端（如 "i σ Z = σ"）
  if (/^[a-z]\s+(?:[α-ωΑ-Ω]|\\[A-Za-z]+)\s+[A-Z]$/i.test(lhs)) return false;

  // 拦截纯中文括号伪等式（如 "(接触泉 )= (自流和泉)"）
  if (!/[A-Za-z0-9α-ωΑ-ΩΔΦΨΩ∑∫∏√∞]/.test(clean)) return false;

  // 拦截独立出现的求和/遍历下标残片（如 "i = 1"、"k = 0"、"i = 1, 2, ..., n"、"n = 1"）
  if (/^[ijkmnt]$/.test(lhs) && /^(?:\d+(?:\s*,\s*(?:\d+|\\cdots|\\ldots|…|⋯|[a-zA-Z]))*)$/.test(rhs)) {
    return false;
  }

  // 括号与花括号必须严格配平（杜绝 "xn) = PX(1"、"P X( ne"、"n -1 -x{ 1 2" 等半截括号公式）
  let pDepth = 0;
  let bDepth = 0;
  let cDepth = 0;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const prev = i > 0 ? clean[i - 1] : '';
    if (prev === '\\') continue;
    if (ch === '(') pDepth++;
    else if (ch === ')') {
      pDepth--;
      if (pDepth < 0) return false;
    } else if (ch === '[') bDepth++;
    else if (ch === ']') {
      bDepth--;
      if (bDepth < 0) return false;
    } else if (ch === '{') cDepth++;
    else if (ch === '}') {
      cDepth--;
      if (cDepth < 0) return false;
    }
  }
  if (pDepth !== 0 || bDepth !== 0 || cDepth !== 0) return false;

  // 含过多未配对竖线、悬空上下标或悬空运算符视为 PDF 拼接碎渣
  const asciiPipes = (clean.match(/\|/g) || []).length;
  if (asciiPipes > 2 || /^\||\|$/.test(clean) || /[_^]$/.test(clean)) return false;
  // 杜绝过多中文混入纯公式段
  if (/[\u4e00-\u9fff]{5,}/.test(clean)) return false;

  // 校验裸拉丁标识符：剥离 \text{...}、上下标花括号 _{...}/^{...} 与 LaTeX 命令 \cmd 后，
  // 任何 >=3 字母的裸词必须属于标准数学函数/无量纲数/国际单位白名单（彻底拦截 EON=4el, ESTS=CooNAN, Faxrhox40xao<0 等 OCR 伪公式！）
  const strippedForTokenAudit = clean
    .replace(/\\(?:text|mathrm|mathbf|mathit|operatorname|ce)\s*\{[^{}]*\}/g, ' ')
    .replace(/[_^]\s*\{[^{}]*\}/g, ' ')
    .replace(/[_^]\s*[A-Za-z0-9]/g, ' ')
    .replace(/\\[A-Za-z]+/g, ' ');

  if (OCR_FAKE_MATH_TOKENS_RE.test(strippedForTokenAudit)) {
    return false;
  }

  // 拦截右括号/右方括号前悬空的二元运算符（如 "P = p[G - iA+]"）、空括号、句点紧贴括号及百分号伪公式（如 "s = t = xl.(%)dA"）
  if (
    /[+\-*/=<>]\s*[)\]}]/.test(strippedForTokenAudit) ||
    /\[\s*\]|\(\s*\)/.test(strippedForTokenAudit) ||
    /\.\s*[([{]|\(\s*%\s*\)|\[\s*%\s*\]/.test(strippedForTokenAudit)
  ) {
    return false;
  }
  if (/\b(?![EDP]\s*\[)[A-Za-z]\s*\[\s*[A-Z]{2}\s*\]/.test(strippedForTokenAudit)) {
    return false;
  }
  // 拦截微分等于自身的扫描残片（如 "dK = K"）及无积分号却连续堆叠裸微分项的乱码（如 "K_i - v = pu dA dm"）
  if (/^d([A-Za-z])\s*=\s*\1$/.test(clean)) {
    return false;
  }
  if (!/\\int|∫/.test(clean) && /\bd[A-Za-z]\s+d[A-Za-z]\b/.test(strippedForTokenAudit)) {
    return false;
  }
  // 拦截多等号串接孤立单字母的扫描碎渣（如 "s = t = xl..."）
  if (eqSignCount >= 2 && /^[a-z]\s*=\s*[a-z]\s*=/i.test(clean) && /[.%[\]]/.test(clean)) {
    return false;
  }

  // 拦截字母+数字+字母夹杂型 OCR 乱码词（如 "Faxrhox40xao"、"los1,00e"）
  if (/[A-Za-z]{2,}\d+[A-Za-z]+/.test(strippedForTokenAudit)) {
    return false;
  }

  // 拦截类似 "4el"、"21fas" 的数字紧贴非单位双字母伪词
  const numAttachedWords = strippedForTokenAudit.match(/\b\d+([A-Za-z]{2,})\b/g) || [];
  for (const nw of numAttachedWords) {
    const alpha = nw.replace(/^\d+/, '');
    if (!VALID_EQUATION_MULTI_WORDS.has(alpha) && !/^d[A-Za-z]$/.test(alpha)) {
      return false;
    }
  }

  const multiLetterWords = strippedForTokenAudit.match(/[A-Za-z]{3,}/g) || [];
  for (const word of multiLetterWords) {
    if (!VALID_EQUATION_MULTI_WORDS.has(word) && !VALID_EQUATION_MULTI_WORDS.has(word.toLowerCase())) {
      return false;
    }
  }

  return true;
}

export function normalizeEquationToLatex(rawExpr) {
  if (!rawExpr || typeof rawExpr !== 'string') return '';
  let expr = decodeMathAlphanumerics(rawExpr)
    .replace(/\$/g, '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
  if (!expr) return '';

  // 剥离教材行末粘连的公式编号（如 "A = F[TH](2 - 10)"、"(3.29)"、"F = P(1+i)^n  (2-1)"）
  expr = expr
    .replace(/(?:(?<=[)\]}A-Za-z0-9])|\s{2,})\s*[(（]\s*\d{1,2}\s*[-–—.]\s*\d{1,3}[a-z]?\s*[)）]\s*$/, '')
    .trim();

  // 0. 修复 MT Extra 省略号误译（Λ -> \cdots）与 MathType 括号位移伪影（F x( i) -> F(x_i)、F n( 1 , n_2) -> F(n_1, n_2)、χ 2(n 1) -> \chi^2(n_1)）
  expr = repairMathEllipsisArtifacts(expr, true);
  expr = expr
    .replace(/\b([PFfGgHh])\s+([A-Za-z])\s*\(\s*([a-z0-9]{1,3})\s*([=<>≤≥])\s*/g, '$1($2_{$3} $4 ')
    .replace(/\b([FfGgHh])\s+([xXyYtTzZ])\s*\(\s*([ijkmn0-9])\s*\)/g, '$1($2_$3)')
    .replace(
      /\b([FfGgHh])\s+([a-zA-Z])\s*\(\s*(\d+)\s*,\s*([a-zA-Z]\s*_\s*(?:\{[^{}]+\}|\d+)|[a-zA-Z]\s+\d+)\s*\)/g,
      (_, fn, v1, idx1, arg2) => `${fn}(${v1}_${idx1}, ${arg2.replace(/\s+/g, '_')})`
    )
    .replace(/(?:χ|\\chi)\s*\^?\s*2\s*\(\s*([a-zA-Z])\s+(\d+)\s*\)/g, '\\chi^2($1_$2)')
    .replace(/(?:χ|\\chi)\s*\^?\s*2\s*\(/g, '\\chi^2(')
    .replace(/\b([XYxy])\s+ne\b/g, '$1_{ne}');

  // 0.3 修复水文统计中因分子基线偏移导致 Cv / Cs 被误标为上标的伪影（2C^V -> 2C_v, C^S -> C_s）及方差希腊平方（σ2 / σ^2 -> \sigma^2, χ2 / χ^2 -> \chi^2）
  expr = expr
    .replace(/(?<![A-Za-z\\])C\s*\^\s*\{?\s*[Vv]\s*\}?(?![A-Za-z])/g, 'C_v')
    .replace(/(?<![A-Za-z\\])C\s*\^\s*\{?\s*[Ss]\s*\}?(?![A-Za-z])/g, 'C_s')
    .replace(/(?:σ|\\sigma)\s*\^?\s*2(?![0-9A-Za-z_])/g, '\\sigma^2')
    .replace(/(?:χ|\\chi)\s*\^?\s*2(?![0-9A-Za-z_])/g, '\\chi^2');

  // 0.5 规范化顺序统计量等带括号角标：x_(1) -> x_{(1)}、X_(n) -> X_{(n)}，防止 KaTeX 把 '(' 单独吃作下标
  expr = expr.replace(/_(\([A-Za-z0-9+-]+\))/g, '_{$1}');

  // 1. 修复双重上标撇号错误（如 "w_2^'(n-1)" 或 "W^{'}(z)" -> "w_2'(n-1)"，彻底消除 KaTeX 红色 Double superscript 报错！）
  expr = expr
    .replace(/\^\s*\{\s*['′″]+\s*\}/g, "'")
    .replace(/\^\s*['′]+/g, "'")
    .replace(/′/g, "'")
    .replace(/″/g, "''");

  // 2. 修复因 PDF 字距偏移产生的断裂数字/字母下标（如 "W 2" -> "W_2", "x 2" -> "x_2", "x n" -> "x_n", "F n" -> "F_n"）
  expr = expr
    .replace(/\b([A-Za-z])\s+(\d)\b('?)/g, '$1_$2$3')
    .replace(/\b([xyXYFfSs])\s+([ijkn])\b/g, '$1_$2')
    .replace(/\bW\s+([012emfpksw])\b/g, 'W_$1')
    .replace(/\bR\s+([sgid])\b/g, 'R_$1')
    .replace(/\bf\s+([0cps])\b/g, 'f_$1')
    .replace(/\b([CQIabwH])\s+([0123mk])\b/g, '$1_$2');

  // 3. 修复 MathType 函数括号字距反转伪影（如 "W_2 ()z" / "X ()z" -> "W_2(z)" / "X(z)"，以及单式 "EX() = a" -> "E(X) = a"）
  expr = expr.replace(
    /\b([A-Za-zα-ωΑ-Ω](?:_[A-Za-z0-9]+)?'*)\s*\(\s*\)\s*([A-Za-z0-9+-]+)/g,
    '$1($2)'
  );
  if ((expr.match(/=/g) || []).length <= 1) {
    expr = expr.replace(/\b([EDP])([XY])\(\s*\)/g, '$1($2)');
  }

  // 4. 修复负指数空格（如 "z^-1" 或 "z ^ -1" -> "z^{-1}"）
  expr = expr.replace(/([A-Za-z0-9)])\s*\^\s*(-\s*[A-Za-z0-9]+)/g, (_, b, expPart) => {
    return `${b}^{${expPart.replace(/\s+/g, '')}}`;
  });

  // 5. 将常见工科复合下标符号规范化为标准下标（W0 -> W_0, 2Cv -> 2C_v, Cs -> C_s, a0 -> a_0 等）
  expr = expr.replace(CANONICAL_SUBSCRIPT_RE, (m) => CANONICAL_SUBSCRIPT_VAR_MAP[m] || m);

  // 6. 将 ASCII 比较算子、统计分布波浪号 ~ 与极限箭头转换为标准 LaTeX 算子
  expr = expr
    .replace(/>=/g, ' \\ge ')
    .replace(/<=/g, ' \\le ')
    .replace(/!=/g, ' \\ne ')
    .replace(/≈/g, ' \\approx ')
    .replace(/≤/g, ' \\le ')
    .replace(/≥/g, ' \\ge ')
    .replace(/->|→/g, ' \\to ')
    .replace(/∞/g, ' \\infty ')
    .replace(/(?<!\d)\s*~\s*(?=[A-Za-zα-ωΑ-Ω\\])/g, ' \\sim ');

  // 7. 剥离公式末尾因跨行截断残留的悬空运算符或悬空上下标（如 "x(n)-a_1 w_2(n)-" / "x_"）
  expr = expr.replace(/[\s+\-*/=<>\\·⋅_^]+$/, '').replace(/^[*/=·⋅_^]+\s*/, '');

  // 8. 为紧凑二元运算符补齐清晰空格并收紧括号内侧多余空格
  expr = expr
    .replace(/([A-Za-z0-9α-ωΑ-Ω)'}])([+-])(?=[A-Za-z0-9α-ωΑ-Ω(\\{])/g, '$1 $2 ')
    .replace(/([A-Za-z0-9α-ωΑ-Ω)'}])\s*([=<>])\s*(?=[A-Za-z0-9α-ωΑ-Ω(\\{-])/g, '$1 $2 ')
    .replace(/,\s*(?=[A-Za-zα-ωΑ-Ω\\(])/g, ', ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return expr;
}

export function repairBrokenLatexSyntax(rawTex) {
  let tex = prepareLatexForKatex(rawTex);
  // 循环消除连续两个及以上上标或下标（如 a^2^3 -> a^{23}, x_\alpha _{-1}_e -> x_{\alpha-1e}）
  for (let pass = 0; pass < 5; pass++) {
    const prev = tex;
    tex = tex
      .replace(/\^(\{[^{}]*\}|\\[A-Za-z]+|[A-Za-z0-9])\s*\^(\{[^{}]*\}|\\[A-Za-z]+|[A-Za-z0-9'+-]+)/g, (_, a, b) => {
        const ca = a.replace(/^\{|\}$/g, '').trim();
        const cb = b.replace(/^\{|\}$/g, '').trim();
        return `^{${ca}${cb}}`;
      })
      .replace(/_(\{[^{}]*\}|\\[A-Za-z]+|[A-Za-z0-9])\s*_(\{[^{}]*\}|\\[A-Za-z]+|[A-Za-z0-9+-]+)/g, (_, a, b) => {
        const ca = a.replace(/^\{|\}$/g, '').trim();
        const cb = b.replace(/^\{|\}$/g, '').trim();
        return `_{${ca}${cb}}`;
      });
    if (tex === prev) break;
  }

  // 配平未闭合的花括号 { }
  let openBraces = 0;
  let balanced = '';
  for (let i = 0; i < tex.length; i++) {
    const ch = tex[i];
    const prev = i > 0 ? tex[i - 1] : '';
    if (ch === '{' && prev !== '\\') {
      openBraces += 1;
      balanced += ch;
    } else if (ch === '}' && prev !== '\\') {
      if (openBraces > 0) {
        openBraces -= 1;
        balanced += ch;
      }
    } else {
      balanced += ch;
    }
  }
  while (openBraces > 0) {
    balanced += '}';
    openBraces -= 1;
  }

  return balanced.replace(/[\s_^+\-=]+$/, '').trim();
}

/**
 * 清洗并修复送入 KaTeX 渲染器之前的 LaTeX 字符串，确保复杂工科符号、中文角标与单位 100% 零报错渲染
 */
export function prepareLatexForKatex(rawTex) {
  if (!rawTex || typeof rawTex !== 'string') return '';
  let tex = normalizeEquationToLatex(rawTex);

  // 将未转义百分号（如 \sigma% 或 100%）修复为 \%
  tex = tex.replace(/(?<!\\)%/g, '\\%');
  // 修复 ℃ 与 °
  tex = tex.replace(/℃/g, '^\\circ\\text{C}');
  tex = tex.replace(/(?<!\^)\\?°/g, '^\\circ ');

  // 将裸露的 Unicode 希腊与算子替换为标准 LaTeX 宏
  for (const [uni, macro] of UNICODE_TO_LATEX_IN_MATH) {
    if (tex.includes(uni)) {
      tex = tex.split(uni).join(macro);
    }
  }

  // 将数学式末尾紧跟数值的多字母国际物理单位（如 101.3 kPa、50 Hz、1.5 m/s）排版为标准正体 \text{...}，杜绝斜体变量黏连失真
  tex = tex.replace(
    /(\d)\s*(mm\/h|cm\/s|m\/s|rad\/s|mol\/L|GPa|MPa|kPa|Pa|kN|MN|GHz|MHz|kHz|Hz|mV|kV|mA|kA|MW|kW|kJ|MJ|mm|cm|km)\b(?=\s*$)/g,
    '$1\\,\\text{$2}'
  );

  // 将数学式内部裸露的连续中文角标（如 \sigma_{极限} 或 K_{稳态}）包裹进 \text{...} 防止 KaTeX 字体警告
  tex = tex.replace(/(?<!\\text\{)([\u4e00-\u9fff]{1,8})(?!\})/g, '\\text{$1}');

  return tex;
}

/**
 * 将教材提取出的纯文本科学公式自动升级为带 $...$ 的正规 KaTeX 方程排版
 */
export function beautifyFormulaString(formulaLine) {
  if (!formulaLine || typeof formulaLine !== 'string') return '';
  const rawLines = decodeMathAlphanumerics(formulaLine).replace(/\r\n/g, '\n').split('\n');

  const beautifySingleLine = (line) => {
    const clean = line.trim();
    if (!clean) return '';

    // 保留说明性文字行（如“定量说明：...”“定量判据：...”）中的行内公式而不整行硬套 $
    if (/^(?:定量说明|定量判据|课件判据补充|原文对应关系|主控判据)[：:]/.test(clean)) {
      return formatInlineEquationsInProse(repairMathEllipsisArtifacts(clean, false));
    }

    // 若已包含 $...$：先校验 $ 配对；配对完整则逐段修复，残缺则剥离孤立 $ 后重新正规化
    if (clean.includes('$')) {
      const dollarCount = (clean.match(/(?<!\\)\$/g) || []).length;
      if (dollarCount >= 2 && dollarCount % 2 === 0) {
        return clean.replace(/\$([^$\n]+)\$/g, (_, inner) => {
          const fixed = normalizeEquationToLatex(inner);
          return fixed ? `$${fixed}$` : '';
        });
      }
      // 奇数个孤立 $（截断残留）：剥离后按纯文本重算
      return beautifySingleLine(clean.replace(/\$/g, ''));
    }

    if (!/(?:=|≤|≥|≈|∝|>=|<=|<|>|\\le|\\ge|\\approx|\\sim|(?<!\d)\s*~\s*(?=[A-Za-z\\]))/.test(clean)) {
      return repairMathEllipsisArtifacts(clean, false);
    }

    // 仅按全角分隔符「｜」拆并列公式，绝不按 ASCII「|」拆开条件概率 P(A | B) 与绝对值 |x|！
    return clean
      .split(/\s*｜\s*/)
      .map((seg) => {
        const sTrim = seg.trim();
        if (!sTrim) return '';
        const colonPos = sTrim.search(/[：:]/);
        if (colonPos > 0 && colonPos <= 18 && /[\u4e00-\u9fff]/.test(sTrim.slice(0, colonPos))) {
          const prefix = sTrim.slice(0, colonPos + 1);
          const expr = sTrim.slice(colonPos + 1).trim();
          if (expr && /(?:=|≤|≥|≈|∝|>=|<=|<|>|\\le|\\ge|\\sim|~)/.test(expr)) {
            const fixed = normalizeEquationToLatex(expr);
            return fixed ? `${prefix}$${fixed}$` : sTrim;
          }
          return sTrim;
        }
        if (
          /(?:=|≤|≥|≈|∝|>=|<=|<|>|\\le|\\ge|\\sim|~)/.test(sTrim) &&
          !/[\u4e00-\u9fff]{4,}/.test(sTrim)
        ) {
          const fixed = normalizeEquationToLatex(sTrim);
          return fixed ? `$${fixed}$` : sTrim;
        }
        return formatInlineEquationsInProse(repairMathEllipsisArtifacts(sTrim, false));
      })
      .filter(Boolean)
      .join(' ｜ ');
  };

  return rawLines.map(beautifySingleLine).filter(Boolean).join('\n');
}

/**
 * 裁剪行内候选数学式末尾位于括号外部的逗号分隔下一子句（如将 "E(X) = a, D(X) = σ^2" 拆开分别包裹，同时完整保留 "X ~ N(a, σ^2/n)" 括号内逗号！）
 */
function splitTopLevelMathClauses(rawCandidate) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < rawCandidate.length; i++) {
    const ch = rawCandidate[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) {
      parts.push({ type: 'math', text: rawCandidate.slice(start, i) });
      parts.push({ type: 'sep', text: ',' });
      start = i + 1;
    }
  }
  parts.push({ type: 'math', text: rawCandidate.slice(start) });
  return parts;
}

const INLINE_MATH_CANDIDATE_FAST_RE = /[A-Za-zα-ωΑ-ΩΔΦΨΩχ$=<>≤≥≈∝~→^_Λ]/;

/**
 * 将中文叙述或题目选项中的裸露行内方程、双侧不等式（"0<α < 1"）、服从分布（"X~N(a, σ^2/n)"）、极限（"n → ∞"）及带上下标符号（"F(n_1,n_2)"）精准转化为正规 KaTeX
 */
export function formatInlineEquationsInProse(text) {
  if (!text || typeof text !== 'string') return text || '';
  if (!INLINE_MATH_CANDIDATE_FAST_RE.test(text)) return text;
  const mathProtected = [];
  const protectMath = (texStr) => {
    const id = mathProtected.length;
    mathProtected.push(texStr);
    return `@@MATHP_${id}@@`;
  };

  let s = repairMathEllipsisArtifacts(text, false).replace(/\$\$[\s\S]*?\$\$|\$[^\n$]+?\$/g, (m) =>
    protectMath(beautifyFormulaString(m))
  );

  // 0. 预修复正文中常见的 MathType 错位双自由度括号、卡方括号与穿插分母碎词
  s = s
    .replace(/随\s*n_?1\s+n_?2\s*机变量/g, '随机变量')
    .replace(
      /\b([FfGgHh])\s+([a-zA-Z])\s*\(\s*(\d+)\s*,\s*([a-zA-Z]\s*_\s*(?:\{[^{}]+\}|\d+)|[a-zA-Z]\s+\d+)\s*\)/g,
      (_, fn, v1, idx1, arg2) => `${fn}(${v1}_${idx1}, ${arg2.replace(/\s+/g, '_')})`
    )
    .replace(/χ\s*\^?\s*2\s*\(\s*([a-zA-Z])\s+(\d+)\s*\)/g, 'χ^2($1_$2)')
    .replace(/χ\s*\^?\s*2\s*\(/g, 'χ^2(')
    .replace(/\b([xyXY])\s+(\d)\b/g, '$1_$2');

  // 1. 匹配行内方程、不等式（含数字起头的链式不等式 "0<α < 1"、"-1 ≤ ρ ≤ 1"）、统计服从 "~" 及极限 "→"
  const inlineRelRe =
    /(?<![A-Za-z0-9_@\\])((?:-?\d+(?:\.\d+)?[ \t]*(?:<=|>=|<|>|≤|≥)[ \t]*[A-Za-zα-ωΑ-ΩΔΦΨΩ][A-Za-z0-9_'′^{}() \t]*|[A-Za-zα-ωΑ-ΩΔΦΨΩ][A-Za-z0-9_'′^{}()[\]+\-*/· \t]{0,36}?)(?:>=|<=|!=|=|≤|≥|≈|∝|→|->|<|>|(?<!\d[ \t]*)~(?=[ \t]*(?:(?:N|t|F|B|U|P|Exp)\b|χ|\\chi|\\Gamma|Γ)))[ \t]*[A-Za-z0-9α-ωΑ-ΩΔΦΨΩ_'′^{}()[\],+\-*/·.=<>≤≥≈∝~→∞⋯…\\ \t]{1,72})(?=[，。！？；：、（）∵∴\u4e00-\u9fff\n]|$)/g;

  s = s.replace(inlineRelRe, (full, rawEq) => {
    const clauses = splitTopLevelMathClauses(rawEq);
    let changed = false;
    const rebuilt = clauses
      .map((part) => {
        if (part.type === 'sep') return ',';
        const leadSpace = part.text.match(/^[ \t]*/)?.[0] || '';
        const trailSpace = part.text.match(/[ \t]*$/)?.[0] || '';
        const trimmed = part.text.trim();
        if (trimmed.length < 3 || isBrokenSymbolSoupOrNoise(trimmed)) return part.text;
        if (/[A-Za-z]{5,}/.test(trimmed) && !/\\/.test(trimmed)) return part.text;
        const normalized = normalizeEquationToLatex(trimmed);
        if (!normalized || !isCleanCompleteEquation(normalized)) return part.text;
        changed = true;
        return `${leadSpace}${protectMath(`$${normalized}$`)}${trailSpace}`;
      })
      .join('');
    return changed ? rebuilt : full;
  });

  // 2. 将正文中尚未包裹 $...$ 的带显式上下标符号、自由度元组与标准函数记号（如 F(n_1,n_2)、(n_1,n_2)、\chi^2(n)、σ^2、a_0、f(x)）渲染为规范行内公式
  s = s.replace(
    /(?<![A-Za-z0-9_@\\$])(?:[A-Za-zα-ωΑ-Ω]\([A-Za-z0-9]+\s*_[A-Za-z0-9{}]+(?:\s*,\s*[A-Za-z0-9]+\s*_[A-Za-z0-9{}]+)*\)|\(\s*[a-zA-Z]_[0-9{}]+\s*,\s*[a-zA-Z]_[0-9{}]+\s*\)|(?:χ|\\chi)\^2(?:\([A-Za-z0-9_,+\-\s]+\))?|[A-Za-zα-ωΑ-Ω](?:_[A-Za-z0-9{}]+|\^[A-Za-z0-9{}]+)+(?:\([A-Za-z0-9_,+\-\s]+\))?|\b(?:f|F|E|D)\([xXyY]\))(?![A-Za-z0-9_@])/g,
    (token) => {
      if (token.includes('MATHP')) return token;
      const norm = normalizeEquationToLatex(token);
      if (!norm || /[A-Za-z]{4,}/.test(norm.replace(/\\[A-Za-z]+/g, ''))) return token;
      return protectMath(`$${norm}$`);
    }
  );

  return s.replace(/@@MATHP_(\d+)@@/g, (_, idx) => mathProtected[Number(idx)] || '');
}

const SUBSTANTIVE_CJK_RE = /(?![一二丨口十])[\u4e00-\u9fff]/g;

/**
 * 识别毫无疑义的硬性 OCR 示意图/坐标轴刻度/线条边框/水印垃圾行（安全用于预清洗阶段直接整行剥离，绝不误伤折行公式）
 */
const OCR_NOISE_FAST_CANDIDATE_RE = /[=~\\{}“"';`|»«0-9A-Za-z—–\-_/]/;

export function isHardOcrGarbageLine(str) {
  if (!str || typeof str !== 'string') return false;
  const trimmed = str.trim();
  if (!trimmed) return false;
  if (!OCR_NOISE_FAST_CANDIDATE_RE.test(trimmed)) return false;

  if (
    /[AaDdZzLlIi]/.test(trimmed) &&
    /anna'?s\s*archive|duxiu\s*collection|annas-archive\.org|z-library|libgen\.|document\s+generated\s+by\s+anna|images\s+have\s+been\s+losslessly\s+embedded/i.test(
      trimmed
    )
  ) {
    return true;
  }

  const body = trimmed
    .replace(/^#{1,6}\s+/, '')
    .replace(/^\$+/, '')
    .replace(/\$+$/, '')
    .replace(/^(?:[(（]?[A-Da-d0-9一二三四]+[)）.、]\s*)+/, '')
    .trim();
  if (!body) return false;

  const cjkCount = (body.match(/[\u4e00-\u9fff]/g) || []).length;
  const substantiveCjk = (body.match(SUBSTANTIVE_CJK_RE) || []).length;
  const compactLen = body.replace(/\s+/g, '').length || 1;

  // 1. 典型 OCR 线条/边框/竖线网格/阴影误识噪声（如 "一 = = —— ba —— ===二 = a ~~ Ce = = 一昌 ee"、"ADDL A | || || | |4 ( |"）
  if (/={2,}|~{2,}|=\s+=|—{2,}\s*=|=\s*—{2,}/.test(body) && substantiveCjk < 8) {
    return true;
  }
  if (/(?:\|\s*){3,}|\[\s*>[A-Za-z0-9]/.test(body) && substantiveCjk < 10) {
    return true;
  }
  if (substantiveCjk === 0 && cjkCount > 0 && /[—–\-=~_|\\/]/.test(body)) {
    return true;
  }

  // 2. 课件分类框图箭头误识出的纯汉字括号伪等式（如 "» (接触泉 )= (自流和泉)"）
  if (
    /^[»«>›‹•\-—\s]*[(（][\u4e00-\u9fff\s]{1,12}[)）]\s*:?=\s*[(（][\u4e00-\u9fff\s]{1,12}[)）][.。；;\s]*$/.test(
      body
    )
  ) {
    return true;
  }

  // 3. 示意图/地质剖面图 OCR 乱码（如 '露的泉；RS {Oly "3 =X_7 Nid和"NE'、'La ~ E A Yok 去 \ = Coo NAN 下下'）
  if (
    /\{[A-Za-z0-9]+\s+[“"'\d=]|[“"']\d\s*=[A-Za-z]|[\u4e00-\u9fff][“"'][A-Z]{2,}|\\\s*=\s*[A-Za-z]|~\s*[A-Z]\s+[A-Z]\s+[A-Za-z]{2,}/.test(
      body
    )
  ) {
    return true;
  }

  // 4. 图表坐标轴刻度数字串噪声（如 "1 21 41 61 al 101 121 1 fas 221 241 ... 流量过程线 , a ; —EN"）
  const spaceNums = body.match(/(?:^|\s)\d{1,4}(?=\s|$)/g) || [];
  if (spaceNums.length >= 6 && substantiveCjk < 10 && substantiveCjk / compactLen < 0.22) {
    return true;
  }

  // 5. 低汉字占比的图文混排 OCR 碎词汤（少量散落汉字夹杂杂乱符号/残碎大写字母簇，且非双语小节标题或正规 LaTeX 公式）
  if (
    cjkCount >= 1 &&
    substantiveCjk < 7 &&
    substantiveCjk / compactLen < 0.26 &&
    !/\\[A-Za-z]{2,}/.test(body)
  ) {
    const weirdPunct = (body.match(/[~\\{}“"';`|»«=]/g) || []).length;
    const isStructuralBilingualHeading =
      weirdPunct === 0 &&
      /^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章节篇讲部]|§\s*\d|[1-9]\d?[.-][1-9]\d?\s+[\u4e00-\u9fffA-Za-z])/.test(
        trimmed
      );
    if (!isStructuralBilingualHeading) {
      const noisyLatinTokens = (body.match(/\b[A-Za-z]{1,6}\b/g) || []).filter(
        (w) => !VALID_EQUATION_MULTI_WORDS.has(w) && !VALID_EQUATION_MULTI_WORDS.has(w.toLowerCase())
      );
      const uglyCapShards = noisyLatinTokens.filter(
        (w) => w.length === 1 || /^[A-Z]{2,6}$/.test(w) || /[a-z][A-Z]/.test(w)
      ).length;
      if (noisyLatinTokens.length >= 3 && (weirdPunct >= 1 || uglyCapShards >= 2)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * 检测是否为因矢量算子/分式线缺失而退化的残缺符号串、OCR 示意图/坐标轴/线条噪点、英文虚词残渣或电子书水印
 */
export function isBrokenSymbolSoupOrNoise(str) {
  if (!str || typeof str !== 'string') return true;
  const trimmed = str.trim();
  if (!trimmed) return true;
  if (!OCR_NOISE_FAST_CANDIDATE_RE.test(trimmed)) return false;
  if (isHardOcrGarbageLine(trimmed)) return true;

  // 双语标题清洗残留虚词串拦截
  if (/\b(?:the\s+of|of\s+in|the\s+in|in\s+of)\b/i.test(trimmed)) {
    return true;
  }

  const body = trimmed
    .replace(/^\$+/, '')
    .replace(/\$+$/, '')
    .replace(/^(?:[(（]?[A-Da-d0-9一二三四]+[)）.、]\s*)+/, '')
    .trim();
  if (!body) return true;

  const cjkCount = (body.match(/[\u4e00-\u9fff]/g) || []).length;

  // 3. 分式线丢失导致的伪等式残骸（如 "H_3(z) = -1 · -1" 或 "G(s) = - 1 - 1"，右端仅剩孤立正负号与乘点而丢失分子分母变量）
  if (/=\s*(?:[-+·⋅*]\s*\d*\s*){2,}$/.test(body) && !/[A-Za-zα-ωΑ-Ω]/.test(body.split('=')[1] || '')) {
    return true;
  }

  // 4. 分母残片（如 "1-0.3 z 1-0.5 z"：无汉字、无等号，仅有代数多项式碎片）
  const hasMathOperator = /(?:>=|<=|!=|=|≤|≥|≈|∝|\\le|\\ge|\\frac|\\sum|\\int)/.test(body);

  if (cjkCount === 0 && !hasMathOperator && /\d+\.\d+\s*[A-Za-z]\s+\d+[-+]\d+\.\d+/.test(body)) {
    return true;
  }

  // 5. 纯符号碎块：几乎无汉字、无任何等号/不等号算子，却由 >= 2 个孤立短拉丁字母/全大写乱码词拼凑而成
  if (cjkCount < 2 && !hasMathOperator) {
    const shortTokens = body
      .replace(/[()[\]{},.;:+-]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (
      shortTokens.length >= 2 &&
      shortTokens.every(
        (t) => /^[A-Za-z0-9_'^]{1,4}$/.test(t) || /^[A-Z]{5,10}$/.test(t) || (t.length <= 10 && /[a-z][A-Z]/.test(t))
      )
    ) {
      return true;
    }
  }

  // 6. 即便混有少量汉字，若包含长达 4 个以上无算子空格孤立单字母变量序列（如 "满足 I E (W e W0) P Rs"），同样判定为矢量丢算子残损句
  if (!hasMathOperator && /\b[A-Z]\s+[A-Z]\s+\(?[A-Z]\s+[a-z0-9]\s+[A-Z0-9_]+\)?/.test(body)) {
    return true;
  }

  return false;
}

/**
 * 从小节公式与上下文（含教材“式中/其中”原句 + 八大工科因子库）自动提取【相关因子与物理量释义】
 * @param {string} formulaStr
 * @param {string} contextText
 * @param {string} discipline
 * @returns {Array<{ symbol: string, name: string, unit: string }>}
 */
export function extractFormulaFactors(formulaStr = '', contextText = '', discipline = 'general_engineering') {
  if (!formulaStr && !contextText) return [];
  const factors = [];
  const seenSymbols = new Set();

  const pushFactor = (symbol, name, unit = '') => {
    const cleanSym = String(symbol || '').replace(/^\$+|\$+$/g, '').trim();
    const cleanName = String(name || '').replace(/^[为是表示指代表：:\s]+/, '').trim();
    if (!cleanSym || !cleanName || cleanSym.length > 18 || seenSymbols.has(cleanSym)) return;
    seenSymbols.add(cleanSym);
    factors.push({
      symbol: cleanSym,
      name: cleanName.slice(0, 36),
      unit: String(unit || '').trim()
    });
  };

  // 1. 优先从教材原文“式中：...为...；...表示...”提取作者显式定义的因子！
  const legendSentences = String(contextText || '').match(
    /(?:式中|其中|上式中|公式中)[：:，,\s]*([^。\n]{6,180})/g
  );
  if (legendSentences) {
    for (const rawLegend of legendSentences) {
      const body = rawLegend.replace(/^(?:式中|其中|上式中|公式中)[：:，,\s]*/, '');
      const clauses = body.split(/[；;，,]/);
      for (const cl of clauses) {
        const m = cl
          .trim()
          .match(
            /^(\$?[A-Za-zα-ωΑ-ΩΔΦΨΩ][A-Za-z0-9_'^{}()\\]{0,12}\$?)\s*(?:——|—|-|为|是|表示|代表|指)\s*([^（()）\n]{2,26})(?:[（(]([^）)]{1,16})[)）])?/
          );
        if (m) {
          pushFactor(m[1], m[2], m[3] || '');
        }
      }
    }
  }

  // 2. 结合当前工科学科因子词典 + 语境防串台校验，匹配公式中出现的标准科学符号
  const customPackFactors = loadCustomUserFactors();
  const fullProbe = `${formulaStr || ''}\n${contextText || ''}`;
  const isPearson3Context =
    /P-III|P-Ⅲ|皮尔逊|适线法|离均系数|模比系数|水文变量.*密度|密度曲线.*Cs/i.test(fullProbe);
  const isStatContext =
    discipline === 'math_statistics' ||
    ((/随机变量|抽样分布|顺序统计量|样本分布|经验分布|概率密度|分布函数|假设检验|置信区间|样本均值|样本方差|卡方分布/.test(
      fullProbe
    ) ||
      /\b(?:F_n\s*\(|F\s*\(\s*x|f\s*\(\s*x|P\s*\(\s*X)/.test(formulaStr || '')) &&
      !/齿轮|凸轮|四杆机构|轴承|传递函数|弯矩|切应力|精馏|回流比/.test(fullProbe));

  const effectiveDictKey = isStatContext ? 'math_statistics' : discipline;
  // 若被判定为 mechanical 但上下文毫无机械机构词汇，严禁强套“平面机构自由度/主轴转速/传动比”！
  const allowDisciplineDict =
    effectiveDictKey !== 'mechanical' ||
    /齿轮|凸轮|四杆|机构|构件|轴承|传动比|齿数|模数|载荷|主轴|公差|切削/.test(fullProbe);

  const baseCommon =
    effectiveDictKey === 'math_statistics'
      ? {}
      : ENGINEERING_FACTOR_DICT.common;

  const pearson3Overlay = isPearson3Context
    ? {
        'f(x)': { symbol: 'f(x)', name: 'P-III 型分布概率密度函数', unit: '概率密度' },
        α: { symbol: '\\alpha', name: 'P-III 分布形状参数（α = 4 / Cs²）', unit: '无量纲' },
        β: { symbol: '\\beta', name: 'P-III 分布尺度参数（β = 2 / (EX·Cv·Cs)）', unit: '原量纲⁻¹' },
        a_0: { symbol: 'a_0', name: 'P-III 分布位置（最小下限）参数', unit: '同水文变量' },
        C_v: { symbol: 'C_v', name: '水文系列变差系数（离势系数）', unit: '无量纲' },
        C_s: { symbol: 'C_s', name: '水文系列偏态系数（水文非负要求 Cs ≥ 2Cv）', unit: '无量纲' },
        '\\bar{x}': { symbol: '\\bar{x}', name: '水文系列样本算术均值', unit: '同水文变量' },
        '\\bar{X}': { symbol: '\\bar{X}', name: '水文系列样本算术均值', unit: '同水文变量' },
        'E(X)': { symbol: 'E(X)', name: '水文随机变量数学期望（均值）', unit: '同水文变量' },
        '\\Phi_p': { symbol: '\\Phi_p', name: '皮尔逊Ⅲ型离均系数（由频率 P 与 Cs 查表）', unit: '无量纲' },
        K_p: { symbol: 'K_p', name: '皮尔逊Ⅲ型模比系数（1 + Cv·Φp）', unit: '无量纲' },
        '\\Gamma': { symbol: '\\Gamma(\\alpha)', name: '伽马函数', unit: '无量纲' }
      }
    : {};

  // 地下水井流 / 抽水试验语境：S/s、R、K、T 等必须解释为地下水参数，绝不串用河流泥沙“含沙量 / 径流深”
  const isGroundwaterWellContext =
    !isPearson3Context &&
    /抽水试验|裘布依|Dupuit|泰斯|Theis|影响半径|水位降深|降深|导水系数|贮水系数|释水系数|承压含水层|潜水含水层|稳定井流|非稳定井流|完整井|渗透系数|达西定律|地下水/i.test(
      fullProbe
    ) &&
    !/含沙量|挟沙力|泥沙|悬移质|推移质/.test(fullProbe);
  const groundwaterOverlay = isGroundwaterWellContext
    ? {
        S: { symbol: 'S', name: '含水层贮水系数（释水系数）', unit: '无量纲' },
        s: { symbol: 's', name: '抽水井或观测孔水位降深', unit: 'm' },
        s_w: { symbol: 's_w', name: '抽水井井内水位降深', unit: 'm' },
        R: { symbol: 'R', name: '抽水影响半径', unit: 'm' },
        r: { symbol: 'r', name: '观测孔至抽水井中心的径向距离', unit: 'm' },
        r_w: { symbol: 'r_w', name: '抽水井半径', unit: 'm' },
        K: { symbol: 'K', name: '含水层渗透系数', unit: 'm/d' },
        T: { symbol: 'T', name: '承压含水层导水系数（T = KM）', unit: 'm²/d' },
        M: { symbol: 'M', name: '承压含水层厚度', unit: 'm' },
        H: { symbol: 'H', name: '潜水含水层初始水位（自隔水底板起算）', unit: 'm' },
        h: { symbol: 'h', name: '抽水稳定后某点潜水位（含水层饱和厚度）', unit: 'm' },
        h_w: { symbol: 'h_w', name: '抽水井内动水位', unit: 'm' },
        Q: { symbol: 'Q', name: '抽水井出水量（抽水流量）', unit: 'm³/d' },
        u: { symbol: 'u', name: '泰斯井函数自变量（u = r²S / 4Tt）', unit: '无量纲' },
        'W(u)': { symbol: 'W(u)', name: '泰斯井函数', unit: '无量纲' },
        t: { symbol: 't', name: '自抽水开始起算的时间', unit: 'd 或 min' },
        J: { symbol: 'J', name: '地下水水力坡度', unit: '无量纲' },
        μ: { symbol: '\\mu', name: '潜水含水层给水度', unit: '无量纲' }
      }
    : {};

  // 工程经济学 / 水利工程经济语境：A/P/F/G/i/n/NPV/IRR 等必须解释为资金时间价值与经济评价参数，严禁误套“过水/受压/传热截面积 m²”！
  const isEngineeringEconContext =
    /资金的时间价值|等额.*支付|等比.*支付|等差.*支付|一次支付|复利|净现值|\bNPV\b|\bIRR\b|内部收益率|净年值|\bNAV\b|折现率|现金流量|投资回收期|工程经济|技术经济|效益费用比|偿债基金|资金回收系数|固定资产余值/i.test(
      fullProbe
    );
  const engineeringEconOverlay = isEngineeringEconContext
    ? {
        P: { symbol: 'P', name: '资金现值（期初投资额或折现值）', unit: '元 或 万元' },
        F: { symbol: 'F', name: '资金终值（期末本利和）', unit: '元 或 万元' },
        A: { symbol: 'A', name: '等额年值（年金流量）', unit: '元/年 或 万元/年' },
        G: { symbol: 'G', name: '等差序列逐期梯度净增额', unit: '元 或 万元' },
        i: { symbol: 'i', name: '计息期折现率（利率）', unit: '%' },
        i_0: { symbol: 'i_0', name: '基准折现率（社会折现率或基准收益率）', unit: '%' },
        n: { symbol: 'n', name: '计息期数或项目计算期', unit: '年' },
        r: { symbol: 'r', name: '年名义利率', unit: '%' },
        m: { symbol: 'm', name: '一年内的计息次数', unit: '次/年' },
        NPV: { symbol: 'NPV', name: '项目净现值', unit: '万元' },
        NAV: { symbol: 'NAV', name: '项目等额净年值', unit: '万元/年' },
        IRR: { symbol: 'IRR', name: '项目内部收益率', unit: '%' },
        CI_t: { symbol: 'CI_t', name: '第 t 年现金流入量', unit: '万元' },
        CO_t: { symbol: 'CO_t', name: '第 t 年现金流出量', unit: '万元' },
        CI: { symbol: 'CI', name: '各期现金流入量', unit: '万元' },
        CO: { symbol: 'CO', name: '各期现金流出量', unit: '万元' }
      }
    : {};

  // 水力学 / 流体力学语境：确保动量方程、伯努利能量方程、管流、明渠、堰流中的 Q/v/p/γ/ρ/α/β/h_w/K 精准匹配水力学释义，绝不误套“马斯京根槽蓄常数”！
  const isMuskingumContext = /马斯京根|muskingum|槽蓄|线性水库|洪水演算|河道汇流/i.test(fullProbe);
  const isHydraulicsFluidContext =
    !isEngineeringEconContext &&
    !isMuskingumContext &&
    /水力学|流体力学|水静力学|静水压强|牛顿内摩擦|粘滞性|黏滞性|动力粘度|动力黏度|运动粘度|运动黏度|连续介质|恒定总流|动量方程|动量校正系数|动能校正系数|伯努利|水头损失|有压管流|孔口|管嘴|明渠|临界水深|水跃|堰流|薄壁堰|闸孔出流|测压管水头|谢才|曼宁/.test(
      fullProbe
    );
  const hydraulicsFluidOverlay = isHydraulicsFluidContext
    ? {
        Q: { symbol: 'Q', name: '过水断面体积流量', unit: 'm³/s' },
        v: { symbol: 'v', name: '过水断面平均流速', unit: 'm/s' },
        u: { symbol: 'u', name: '过水断面上局部点流速', unit: 'm/s' },
        A: { symbol: 'A', name: '过水断面面积', unit: 'm²' },
        p: { symbol: 'p', name: '动水压强或静水压强', unit: 'Pa 或 kN/m²' },
        τ: { symbol: '\\tau', name: '流体切应力（粘性内摩擦应力）', unit: 'Pa' },
        μ: { symbol: '\\mu', name: '流体动力粘度（动力粘滞系数）', unit: 'Pa·s' },
        ν: { symbol: '\\nu', name: '流体运动粘度（ν = μ/ρ）', unit: 'm²/s' },
        γ: { symbol: '\\gamma', name: '液体容重（重度 γ = ρg）', unit: 'kN/m³' },
        ρ: { symbol: '\\rho', name: '液体密度', unit: 'kg/m³' },
        z: { symbol: 'z', name: '位置水头（基准面以上几何高度）', unit: 'm' },
        h_w: { symbol: 'h_w', name: '两断面间总水头损失（hf + hj）', unit: 'm' },
        h_f: { symbol: 'h_f', name: '沿程水头损失', unit: 'm' },
        h_j: { symbol: 'h_j', name: '局部水头损失', unit: 'm' },
        α: { symbol: '\\alpha', name: '动能校正系数（渐变流紊流常取 1.0~1.1）', unit: '无量纲' },
        β: { symbol: '\\beta', name: '动量校正系数（紊流常取 1.0~1.05）', unit: '无量纲' },
        λ: { symbol: '\\lambda', name: '沿程水力摩阻系数', unit: '无量纲' },
        ζ: { symbol: '\\zeta', name: '局部水头损失系数', unit: '无量纲' },
        R: { symbol: 'R', name: '水力半径（过水断面面积与湿周之比 A/χ）', unit: 'm' },
        J: { symbol: 'J', name: '水力坡度（单位流程水头损失）', unit: '无量纲' },
        K: { symbol: 'K', name: '明渠流量模数（K = AC√R）', unit: 'm³/s' },
        Fr: { symbol: 'Fr', name: '弗劳德数（水流惯性力与重力判别准则）', unit: '无量纲' },
        Re: { symbol: 'Re', name: '雷诺数（层流与紊流判别准则 vd/ν）', unit: '无量纲' }
      }
    : {};

  const rawDiscDict = allowDisciplineDict ? { ...(ENGINEERING_FACTOR_DICT[effectiveDictKey] || {}) } : {};
  if (effectiveDictKey === 'hydrology' && !isMuskingumContext) {
    delete rawDiscDict.K;
    delete rawDiscDict.C_0;
  }

  const domainDict = {
    ...baseCommon,
    ...(isPearson3Context ? ENGINEERING_FACTOR_DICT.hydrology : {}),
    ...rawDiscDict,
    ...hydraulicsFluidOverlay,
    ...pearson3Overlay,
    ...groundwaterOverlay,
    ...engineeringEconOverlay,
    ...customPackFactors
  };

  const rawDecodedFormula = decodeMathAlphanumerics(String(formulaStr || ''));
  // 剥离 LaTeX 命令名（如 \ge, \le, \frac, \sum）与下标后缀（如 _g, _s, _{mm}），杜绝将 R_g 或 \ge 中的 g 误判为重力加速度！
  const normalizedFormula = rawDecodedFormula
    .replace(/\\text\{[^}]*\}/g, ' ')
    .replace(/\\[A-Za-z]+/g, ' ')
    .replace(/_\{[^}]+\}/g, (m) => m);

  // 按键长倒序优先匹配复合符号（如 W'_mm、σ_max、ω_n、Φ(s)、G(s)、Re、Nu、Pr）
  const dictEntries = Object.entries(domainDict).sort((a, b) => b[0].length - a[0].length);
  for (const [tokenKey, meta] of dictEntries) {
    if (factors.length >= 10) break;
    const escaped = tokenKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const isAsciiAlpha = /^[A-Za-z0-9_]+$/.test(tokenKey);
    const re = isAsciiAlpha
      ? new RegExp(`(?<![A-Za-z0-9_\\\\{])${escaped}(?![A-Za-z0-9_])`)
      : new RegExp(escaped);

    // 同样支持边界安全匹配 LaTeX 宏形式（如 \alpha, \beta, \sigma, \Gamma，绝不将 \Phi_p 误匹配给单 \Phi）
    let latexMatched = false;
    if (tokenKey.startsWith('\\') || meta.symbol.startsWith('\\')) {
      const macroCore = (tokenKey.startsWith('\\') ? tokenKey : meta.symbol).replace(/\([^{}()]*\)$/, '');
      const escapedMacro = macroCore.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      latexMatched = new RegExp(`${escapedMacro}(?![A-Za-z])`).test(rawDecodedFormula);
    }

    if (re.test(normalizedFormula) || latexMatched) {
      pushFactor(meta.symbol, meta.name, meta.unit);
    }
  }

  return factors.slice(0, 10);
}

// ============================================================================
// 科学公式包状态管理、一键下载导出与自定义扩展包导入
// ============================================================================

let cachedPackState = null;

export function loadFormulaPackState() {
  if (cachedPackState) return cachedPackState;
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(FORMULA_PACK_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        cachedPackState = {
          installedPackIds: parsed.installedPackIds || SCIENTIFIC_FORMULA_PACKS.map((p) => p.id),
          customFactors: parsed.customFactors || {},
          updatedAt: parsed.updatedAt || null,
          fullPackDownloaded: Boolean(parsed.fullPackDownloaded)
        };
        return cachedPackState;
      }
    }
  } catch {
    // ignore storage errors
  }
  cachedPackState = {
    installedPackIds: SCIENTIFIC_FORMULA_PACKS.map((p) => p.id),
    customFactors: {},
    updatedAt: null,
    fullPackDownloaded: true
  };
  return cachedPackState;
}

export function loadCustomUserFactors() {
  return loadFormulaPackState().customFactors || {};
}

export function saveFormulaPackState(nextState) {
  const payload = {
    ...nextState,
    updatedAt: Date.now()
  };
  cachedPackState = payload;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(FORMULA_PACK_STORAGE_KEY, JSON.stringify(payload));
    }
  } catch {
    // ignore
  }
}

/**
 * 导出完整「工科科学公式与符号因子离线数据包 (.json)」，供用户下载保存或跨设备导入
 */
export function downloadScientificFormulaPackFile() {
  const state = loadFormulaPackState();
  const payload = {
    packName: '工科专业课科学公式与因子防乱码增强包 (Scientific Formula Pack)',
    version: '2.4.0',
    exportedAt: new Date().toISOString(),
    packs: SCIENTIFIC_FORMULA_PACKS,
    symbolFontMap: SYMBOL_FONT_CHAR_MAP,
    unicodeLatexMacros: Object.fromEntries(UNICODE_TO_LATEX_IN_MATH),
    disciplineFactorDictionaries: ENGINEERING_FACTOR_DICT,
    customFactors: state.customFactors || {}
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Engineering_Scientific_Formula_Pack_v2.4.json';
  a.click();
  URL.revokeObjectURL(url);

  saveFormulaPackState({
    ...state,
    installedPackIds: SCIENTIFIC_FORMULA_PACKS.map((p) => p.id),
    fullPackDownloaded: true
  });
}

/**
 * 导入外部科学公式与学科因子扩展包 (.json)
 */
export async function importScientificFormulaPackFile(file) {
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('无效的科学公式包 JSON 文件');
  }

  const current = loadFormulaPackState();
  const mergedCustom = { ...(current.customFactors || {}) };

  if (parsed.customFactors && typeof parsed.customFactors === 'object') {
    Object.assign(mergedCustom, parsed.customFactors);
  }
  if (parsed.factors && typeof parsed.factors === 'object') {
    Object.assign(mergedCustom, parsed.factors);
  }

  const next = {
    installedPackIds: SCIENTIFIC_FORMULA_PACKS.map((p) => p.id),
    customFactors: mergedCustom,
    fullPackDownloaded: true,
    updatedAt: Date.now()
  };
  saveFormulaPackState(next);
  return {
    packCount: SCIENTIFIC_FORMULA_PACKS.length,
    customFactorCount: Object.keys(mergedCustom).length
  };
}
