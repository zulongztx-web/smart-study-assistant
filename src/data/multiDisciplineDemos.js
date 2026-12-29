import { chunkDocument, retrieveRelevantChunks } from '../utils/chunker';

export const DEMO_CONTROL_ID = 'demo_auto_control_v1';
export const DEMO_MECHANICS_ID = 'demo_material_mechanics_v1';

const CONTROL_RAW_TEXT = `--- 第 1 页 ---
模块一 线性系统时域分析与稳定性判据
1.1 典型二阶系统阶跃响应与动态性能指标
工程高阶控制系统常按闭环主导极点等效为典型二阶系统。其标准闭环传递函数由无阻尼自然频率与阻尼比唯一确定。欠阻尼状态下阶跃响应呈衰减振荡，峰值超调量仅由阻尼比决定，与自然频率无关；调节时间反比于闭环极点实部到虚轴的距离。

1.2 劳斯稳定判据与系统型别稳态误差
线性定常系统稳定的充要条件是闭环特征方程所有根均严格位于复平面左半开平面。劳斯表中第一列各元素符号全部相同且均不为零时系统渐近稳定，符号改变次数等于右半平面极点数。求取稳态误差前必须先判定闭环稳定性，再按开环积分环节个数（0型、I型、II型）计算静态位置、速度与加速度误差系数。

--- 第 2 页 ---
模块二 频域响应、奈奎斯特判据与串联校正
2.1 奈奎斯特稳定判据与相幅稳定裕度
频域分析利用开环频率特性曲线在复平面上包围临界点 (-1, j0) 的圈数结合开环右极点数判定闭环稳定性。工程上采用剪切频率处的相位裕度与穿越频率处的幅值裕度定量表征相对稳定性。

2.2 串联超前校正、滞后校正与 PID 控制规律
串联超前校正利用零点先于极点产生的正相移补足相位裕度并拓宽频带，加快响应；串联滞后校正利用高频幅值衰减压低剪切频率或提高低频开环增益以减小稳态误差；PID 控制器综合比例快速响应、积分消除静差与微分超前阻尼三大优势。`;

const CONTROL_CHAPTERS = [
  {
    chapterId: 'ec_c1',
    chapNum: 1,
    chapterTitle: '模块一：线性系统时域分析与稳定性判据',
    shortTitle: '1. 时域与稳定性',
    subtitle: '典型二阶系统动态指标、闭环主导极点、劳斯判据与稳态误差系数',
    sections: [
      {
        nodeId: 'ec1_1',
        title: '1.1 典型二阶系统阶跃响应与动态性能指标',
        tag: '必考计算核心',
        importance: 'high',
        sourceKeywords: ['二阶系统', '阻尼比', '自然频率', '超调量', '调节时间'],
        brief: '剖析典型二阶系统阻尼比与无阻尼自然频率对超调量、峰值时间及调节时间的定量规律。',
        intro: '工程上大多数高阶反馈系统均可按闭环主导极点近似为典型二阶系统，其瞬态响应品质由阻尼比 $\\zeta$ 与无阻尼自然频率 $\\omega_n$ 共同决定。',
        points: [
          '**标准闭环传递函数与极点分布**：$\\Phi(s) = \\frac{\\omega_n^2}{s^2 + 2\\zeta\\omega_n s + \\omega_n^2}$；当 $0 < \\zeta < 1$（欠阻尼）具有共轭复极点 $s_{1,2} = -\\zeta\\omega_n \\pm j\\omega_d$，其中阻尼振荡频率 $\\omega_d = \\omega_n\\sqrt{1-\\zeta^2}$。',
          '**超调量单参量决定律**：峰值超调量 $\\sigma\\% = e^{-\\pi\\zeta/\\sqrt{1-\\zeta^2}} \\times 100\\%$ 仅是阻尼比 $\\zeta$ 的单调递减函数，与 $\\omega_n$ 无关；工程常取最佳阻尼比 $\\zeta \\approx 0.707$（超调量约 $4.3\\%$）。',
          '**快速性时间指标**：峰值时间 $t_p = \\pi / \\omega_d$；$\\pm 2\\%$ 误差带调节时间 $t_s \\approx \\frac{4}{\\zeta\\omega_n}$，$\\pm 5\\%$ 误差带调节时间 $t_s \\approx \\frac{3}{\\zeta\\omega_n}$。'
        ],
        formula: '$$\\Phi(s) = \\frac{\\omega_n^2}{s^2 + 2\\zeta\\omega_n s + \\omega_n^2}, \\quad \\sigma\\% = e^{-\\pi\\zeta/\\sqrt{1-\\zeta^2}}\\times 100\\%, \\quad t_s(\\pm 2\\%) \\approx \\frac{4}{\\zeta\\omega_n}$$',
        mech: '保持阻尼比 $\\zeta$ 不变而增大自然频率 $\\omega_n$ 时，极点阻尼角不变、模长增大，因此超调量保持恒定，而峰值时间与调节时间成比例缩短。',
        trap: '审题务必认准题干要求的是 $\\pm 5\\%$ 还是 $\\pm 2\\%$ 误差带；若闭环分子含零点或非标准增益，须先折算稳态终值再求超调量。'
      },
      {
        nodeId: 'ec1_2',
        title: '1.2 劳斯稳定判据与系统型别稳态误差',
        tag: '必考判稳+计算',
        importance: 'high',
        sourceKeywords: ['劳斯判据', '特征方程', '系统型别', '稳态误差', '静态误差系数'],
        brief: '利用劳斯表判定高阶闭环系统渐近稳定性，并结合系统型别计算典型输入下的稳态误差。',
        intro: '线性定常系统稳定的充要条件是闭环特征根全部位于复平面左半开平面；稳态误差则取决于开环积分环节个数 $v$ 与输入信号阶次。',
        points: [
          '**劳斯判据充要准则**：特征方程各项系数全正仅为必要条件（三阶及以上非充要）；劳斯表**第一列元素全部同号且非零**系统才渐近稳定，第一列符号改变次数等于右半平面不稳定根个数。',
          '**劳斯表两类特殊情形**：① 首元为零其余非零：以极小正数 $\\varepsilon \\to 0^+$ 代入续算；② 整行全零：表明存在关于原点对称的根（如共轭纯虚根等幅振荡），由上一行构造辅助多项式求导替代全零行。',
          '**开环型别与消除静差能力**：0 型系统阶跃输入有静差 $1/(1+K_p)$；I 型系统阶跃无静差、斜坡误差 $1/K_v$；II 型系统阶跃与斜坡均无静差、抛物线误差 $1/K_a$。'
        ],
        formula: '三阶劳斯稳定充要条件：$a_3,a_2,a_1,a_0 > 0$ 且 $a_2 a_1 > a_3 a_0$ ｜ 斜坡稳态误差：$e_{ss} = \\frac{R_0}{K_v}$',
        mech: '开环前向通道每串联一个理想积分环节 $1/s$，低频增益斜率增加 $-20\\text{ dB/dec}$，稳态跟踪精度提高一阶，但同时引入 $-90^\\circ$ 相位滞后。',
        trap: '计算稳态误差的第一步永远是**先用劳斯判据校验闭环稳定性**！一旦闭环不稳定，静态误差系数法立即失效，应直接作答“系统发散，稳态误差不存在”。'
      }
    ]
  },
  {
    chapterId: 'ec_c2',
    chapNum: 2,
    chapterTitle: '模块二：频域响应、奈奎斯特判据与串联校正',
    shortTitle: '2. 频域与校正',
    subtitle: '伯德图渐近线、奈奎斯特围线映射、相幅稳定裕度及超前滞后校正',
    sections: [
      {
        nodeId: 'ec2_1',
        title: '2.1 奈奎斯特稳定判据与相幅稳定裕度',
        tag: '高频综合大题',
        importance: 'high',
        sourceKeywords: ['奈奎斯特', '伯德图', '相位裕度', '幅值裕度', '剪切频率'],
        brief: '通过开环频率特性图解判定闭环稳定性，并计算相位裕度与幅值裕度。',
        intro: '频域法无需直接求解高阶特征多项式，直接借助开环频率特性 $G(j\\omega)H(j\\omega)$ 即可洞察闭环稳定程度与抗参数摄动裕度。',
        points: [
          '**奈奎斯特判据公式**：$Z = P - 2N = P - 2(N_+ - N_-)$，其中 $P$ 为开环右极点数，$N$ 为乃氏曲线逆时针包围 $(-1, j0)$ 点的圈数；当 **$Z = 0$** 时闭环渐近稳定。',
          '**相位裕度 $\\gamma$ 与幅值裕度 $h$**：在剪切频率 $\\omega_c$（$|G(j\\omega_c)H(j\\omega_c)| = 1$）处 $\\gamma = 180^\\circ + \\varphi(\\omega_c)$；在穿越频率 $\\omega_g$（$\\varphi(\\omega_g) = -180^\\circ$）处 $h(\\text{dB}) = -20\\lg|G(j\\omega_g)H(j\\omega_g)|$。',
          '**含积分环节大圆弧补线**：开环含 $v$ 个积分环节时，需从 $\\omega = 0^+$ 起顺时针补画半径无穷大、角度为 $v \\times 90^\\circ$ 的辅助圆弧，防止漏数包围圈数。'
        ],
        formula: '$$Z = P - 2(N_+ - N_-) = 0, \\quad \\gamma = 180^\\circ + \\angle G(j\\omega_c)H(j\\omega_c), \\quad h = -20\\lg|G(j\\omega_g)H(j\\omega_g)|$$',
        mech: '临界点 $(-1, j0)$ 对应环路增益幅值为 1 且相移恰好 $-180^\\circ$，此时负反馈在符号反转后演变为等幅自激正反馈。',
        trap: '最小相位系统必须同时满足相位裕度 $\\gamma > 0^\\circ$ 且幅值裕度 $h(\\text{dB}) > 0\\text{ dB}$ 才稳定，只看单一裕度容易误判！'
      },
      {
        nodeId: 'ec2_2',
        title: '2.2 串联超前校正、滞后校正与 PID 控制规律',
        tag: '设计选型考点',
        importance: 'medium',
        sourceKeywords: ['超前校正', '滞后校正', 'PID', '剪切频率', '频带'],
        brief: '对比串联超前与滞后校正网络的零极点配置、频域整形机理与工程适用场景。',
        intro: '控制系统校正的核心思想是在开环通道接入附加校正网络，重塑中频段相频裕度、低频段开环增益与高频段抗干扰衰减斜率。',
        points: [
          '**串联超前校正（PD 型）**：零点比极点更靠近虚轴，利用最大超前角 $\\varphi_m = \\arcsin\\frac{\\alpha-1}{\\alpha+1}$ 抬升剪切频率附近相角，同时增大 $\\omega_c$、加快响应速度。',
          '**串联滞后校正（PI 型）**：极点比零点更靠近虚轴，利用高频幅值衰减压低剪切频率 $\\omega_c$ 至相角充裕频段，但会收窄频带、略微降低响应快速性。',
          '**三频段设计准则**：“低频段高增益保稳态精度、中频段以 $-20\\text{ dB/dec}$ 穿过 $0\\text{ dB}$ 线且留足宽度保动态平稳性、高频段陡降抑制测量噪声”。'
        ],
        formula: '超前网络最大超前角：$\\varphi_m = \\arcsin\\frac{\\alpha - 1}{\\alpha + 1}, \\quad \\omega_m = \\frac{1}{T\\sqrt{\\alpha}}$',
        mech: '微分作用根据误差变化趋势提前施加制动阻尼，积分作用累积历史残差直至稳态误差彻底归零。',
        trap: '当原系统在目标剪切频率处相角已严重滞后超过 $-210^\\circ$ 时，单级超前校正难以提供足够超前角，应改用滞后—超前复合校正。'
      }
    ]
  }
];

const CONTROL_KEYNOTES = [
  {
    id: 'ec_kn1',
    chapIndex: 1,
    badge: '模块一 · 重难点 1',
    title: '0 型、I 型与 II 型系统在不同典型输入信号下的稳态误差对照表',
    summary: '套用静态误差系数公式前，务必先用劳斯判据验证闭环特征根全部位于左半开平面！',
    compare: [
      ['开环系统型别', '单位阶跃输入 $1(t)$', '单位斜坡输入 $t$', '单位加速度输入 $t^2/2$'],
      ['0 型系统 ($v=0$)', '$\\frac{1}{1 + K_p}$（有静差）', '$\\infty$（发散跟不上）', '$\\infty$'],
      ['I 型系统 ($v=1$)', '$0$（完全无静差）', '$\\frac{1}{K_v}$（常值稳态误差）', '$\\infty$'],
      ['II 型系统 ($v=2$)', '$0$', '$0$', '$\\frac{1}{K_a}$（常值稳态误差）']
    ]
  },
  {
    id: 'ec_kn2',
    chapIndex: 2,
    badge: '模块二 · 重难点 2',
    title: '串联超前校正与串联滞后校正频域特性全方位对比',
    summary: '紧扣零极点相对位置、对剪切频率 $\\omega_c$ 的改变方向及核心改善目标进行区分。',
    compare: [
      ['对比维度', '串联超前校正（PD 作用）', '串联滞后校正（PI 作用）'],
      ['零极点相对位置', '零点靠近虚轴（转折频率 $\\omega_z < \\omega_p$）', '极点靠近虚轴（转折频率 $\\omega_p < \\omega_z$）'],
      ['剪切频率与带宽', '增大 $\\omega_c$，展宽频带，加快瞬态响应', '减小 $\\omega_c$，收窄频带，增强高频抗噪'],
      ['主导改善性能', '直接补偿正相移，提高相位裕度、减小超调', '提高低频开环增益，减小稳态误差']
    ]
  }
];

const CONTROL_PRACTICE = [
  {
    id: 'EC-T1',
    chap: 1,
    nodeId: 'ec2_1',
    type: 'term',
    tag: '2.1 稳定裕度',
    q: '相位裕度',
    ans: '在开环频率特性剪切频率 $\\omega_c$（幅值 $|G(j\\omega_c)H(j\\omega_c)| = 1$）处，开环相频特性相角 $\\varphi(\\omega_c)$ 距离临界失稳相角 $-180^\\circ$ 所差的角度，即 $\\gamma = 180^\\circ + \\varphi(\\omega_c)$，用于定量衡量闭环系统的相对稳定性与阻尼程度。',
    points: ['指明在剪切频率幅值等于 1 处度量', '写出 $\\gamma = 180^\\circ + \\varphi(\\omega_c)$ 并说明表征相对稳定性']
  },
  {
    id: 'EC-B1',
    chap: 1,
    nodeId: 'ec1_1',
    type: 'blank',
    tag: '1.1 二阶指标',
    q: '典型欠阻尼二阶系统的阶跃超调量 $\\sigma\\%$ 仅由单一无量纲参数 ______ 唯一决定，与无阻尼自然频率 $\\omega_n$ 无关。',
    accept: ['阻尼比', 'ζ', 'zeta'],
    ans: '阻尼比（$\\zeta$）',
    exp: '由 $\\sigma\\% = e^{-\\pi\\zeta/\\sqrt{1-\\zeta^2}}\\times 100\\%$ 可知，超调量仅为阻尼比 $\\zeta$ 的单值函数。'
  },
  {
    id: 'EC-C1',
    chap: 1,
    nodeId: 'ec1_2',
    type: 'choice',
    tag: '1.2 稳态误差陷阱',
    q: '单位负反馈系统的开环传递函数为 $G(s) = \\frac{10}{s(s - 1)}$，当输入为单位斜坡信号 $r(t) = t$ 时，系统的稳态误差 $e_{ss}$ 为：',
    opts: ['A. $0$', 'B. $0.1$', 'C. $-0.1$', 'D. 不存在（闭环系统不稳定）'],
    ans: 3,
    exp: '闭环特征方程为 $s(s-1)+10 = s^2 - s + 10 = 0$，一次项系数为负，闭环系统不稳定发散，因此不存在稳态误差！'
  },
  {
    id: 'EC-S1',
    chap: 2,
    nodeId: 'ec2_2',
    type: 'short',
    tag: '2.2 校正设计',
    q: '简述开环对数幅频特性（伯德图）“低、中、高三频段”各自决定了闭环控制系统的什么性能，以及理想三频段的形态要求。',
    ans: '（1）低频段决定闭环系统的**稳态精度**：要求低频增益充分高、积分环节阶次足够，以减小或消除稳态误差；\n（2）中频段（剪切频率附近）决定系统的**动态平稳性与快速性**：要求以 $-20\\text{ dB/dec}$ 斜率穿过 $0\\text{ dB}$ 线并保持足够频宽，保证充足的相位裕度；\n（3）高频段决定系统的**抗高频测量噪声能力**：要求幅频特性迅速陡降衰减，抑制高频干扰。',
    points: ['低频段决定稳态精度（高增益）', '中频段决定动态品质（-20 dB/dec 穿 0 dB 且有宽度）', '高频段决定抗高频干扰能力（快速衰减）']
  },
  {
    id: 'EC-K1',
    chap: 1,
    nodeId: 'ec1_1',
    type: 'calc',
    tag: '1.1 二阶计算',
    q: '已知单位负反馈系统的开环传递函数为 $G(s) = \\frac{16}{s(s + 4)}$。试求：（1）闭环阻尼比 $\\zeta$ 与无阻尼自然频率 $\\omega_n$；（2）单位阶跃响应的超调量 $\\sigma\\%$ 与 $\\pm 2\\%$ 调节时间 $t_s$（取 $e^{-\\pi/\\sqrt{3}} \\approx 0.163$）。',
    ans: '（1）写出闭环传递函数 $\\Phi(s) = \\frac{G(s)}{1+G(s)} = \\frac{16}{s^2 + 4s + 16}$。对照标准型得 $\\omega_n^2 = 16 \\Rightarrow \\omega_n = 4\\;\\text{rad/s}$；由 $2\\zeta\\omega_n = 4$ 解得阻尼比 $\\zeta = 0.5$。\n（2）超调量 $\\sigma\\% = e^{-\\pi\\times 0.5/\\sqrt{1-0.5^2}}\\times 100\\% = e^{-\\pi/\\sqrt{3}}\\times 100\\% \\approx 16.3\\%$；$\\pm 2\\%$ 调节时间 $t_s \\approx \\frac{4}{\\zeta\\omega_n} = \\frac{4}{0.5 \\times 4} = 2.0\\;\\text{s}$。',
    points: ['正确写出闭环特征方程求出 ωn = 4 rad/s 与 ζ = 0.5', '代入公式算出超调量 16.3% 及调节时间 2.0 s']
  }
];

const MECHANICS_RAW_TEXT = `--- 第 1 页 ---
模块一 梁的平面弯曲内力图与正应力强度条件
1.1 剪力方程、弯矩方程与微分几何关系快速作图
梁横截面上的剪力与弯矩由截面法确定：剪力使微段顺时针转动为正，弯矩使微段下侧受拉上凸受压为正。载荷集度、剪力与弯矩满足一阶与二阶导数关系，集中力处剪力突变、弯矩折角，集中力偶处弯矩直接发生等值突变。

1.2 纯弯曲正应力公式、抗弯截面系数与强度校核
基于平截面假定与单向纵向纤维胡克定律，弯曲正应力沿截面高度呈线性分布，中性轴处正应力为零，上下边缘处达到极值。工字钢与箱形截面将材料布置在远离中性轴处以显著提升抗弯截面系数。

--- 第 2 页 ---
模块二 复杂应力状态强度理论与压杆屈曲稳定
2.1 主应力、莫尔应力圆与四大经典强度理论选型
空间或平面复杂应力状态下需按材料破坏形式选用强度理论：脆性断裂选用最大拉应力理论或最大伸长线应变理论；塑性屈服选用最大切应力理论或形状改变比能理论，常用于圆轴弯扭组合变形校核。

2.2 细长压杆欧拉临界力公式与三类柔度稳定判据
细长受压杆件在轴向压力达到临界值时丧失直线平衡形态发生屈曲失稳。欧拉公式仅在临界应力不超过比例极限的大柔度细长杆区间适用；中柔度杆采用直线经验公式，小柔度短粗杆直接校核抗压强度。`;

const MECHANICS_CHAPTERS = [
  {
    chapterId: 'mc_c1',
    chapNum: 1,
    chapterTitle: '模块一：梁的平面弯曲内力图与正应力强度条件',
    shortTitle: '1. 弯曲内力与应力',
    subtitle: '荷载—剪力—弯矩微分关系、快速作图判据、中性轴弯曲正应力与合理截面设计',
    sections: [
      {
        nodeId: 'mc1_1',
        title: '1.1 剪力图、弯矩图微分关系与突变判据',
        tag: '必考作图+计算',
        importance: 'high',
        sourceKeywords: ['剪力', '弯矩', '微分关系', '集中力', '集中力偶'],
        brief: '利用荷载集度、剪力与弯矩的导数及积分面积关系快速准确绘制梁的内力图。',
        intro: '准确绘出梁全跨剪力图 $F_S(x)$ 与弯矩图 $M(x)$ 是锁定危险截面、校核弯曲强度的首要基本功。',
        points: [
          '**截面法正负号规定**：剪力 $F_S$ 使隔离体产生顺时针转动趋势为正；弯矩 $M$ 使微段下侧纤维受拉、上侧受压（凹向朝上）为正。',
          '**微分与积分面积规律**：$\\frac{\\mathrm{d}F_S}{\\mathrm{d}x} = q(x),\\; \\frac{\\mathrm{d}M}{\\mathrm{d}x} = F_S(x)$；两点间弯矩差等于该区段剪力图代数面积 $\\Delta M = \\int F_S(x)\\,\\mathrm{d}x$。',
          '**突变与极值点特征**：集中力 $F$ 作用处剪力图突变 $F$、弯矩图出现尖角；集中力偶 $M_e$ 作用处剪力图不变、弯矩图直接突变 $M_e$；剪力过零处弯矩取光滑极值。'
        ],
        formula: '$$\\frac{\\mathrm{d}F_S(x)}{\\mathrm{d}x} = q(x), \\quad \\frac{\\mathrm{d}M(x)}{\\mathrm{d}x} = F_S(x), \\quad M_B - M_A = \\int_{x_A}^{x_B} F_S(x)\\,\\mathrm{d}x$$',
        mech: '无荷载段（$q=0$）剪力恒定、弯矩为斜直线；向下均布荷载段（$q<0$）剪力向右下斜、弯矩呈上凸二次抛物线。',
        trap: '确定全梁最大弯矩 $|M|_{\\max}$ 时，必须同时比较剪力为零截面、集中力截面以及**集中力偶左右紧邻截面**的弯矩绝对值！'
      },
      {
        nodeId: 'mc1_2',
        title: '1.2 弯曲正应力公式与抗弯合理截面设计',
        tag: '核心强度校核',
        importance: 'high',
        sourceKeywords: ['弯曲正应力', '中性轴', '惯性矩', '抗弯截面系数', '脆性材料'],
        brief: '掌握纯弯曲正应力线性分布规律、抗弯截面系数计算及拉压不等强材料截面选型。',
        intro: '基于平截面假定与纵向纤维单向受力假设，横截面弯曲正应力与距中性轴距离 $y$ 成正比。',
        points: [
          '**中性轴与正应力分布**：中性轴必通过横截面形心；距中性轴为 $y$ 处正应力 $\\sigma = \\frac{M y}{I_z}$，上下外边缘处取最大正应力 $\\sigma_{\\max} = \\frac{|M|_{\\max}}{W_z} \\le [\\sigma]$。',
          '**典型截面系数速记**：矩形截面 $I_z = \\frac{bh^3}{12},\\; W_z = \\frac{bh^2}{6}$；实心圆截面 $I_z = \\frac{\\pi d^4}{64},\\; W_z = \\frac{\\pi d^3}{32}$。',
          '**提高弯曲强度的工程措施**：优先选用工字形、箱形等将面积集中分布在远离中性轴处的截面（比面积 $W_z/A$ 大），并使截面强轴垂直于弯矩作用平面（竖放优于平放）。'
        ],
        formula: '$$\\sigma = \\frac{M y}{I_z}, \\quad \\sigma_{\\max} = \\frac{|M|_{\\max}}{W_z} \\le [\\sigma], \\quad W_{z,\\text{矩形}} = \\frac{b h^2}{6}$$',
        mech: '矩形梁竖放（高 $h$ 大、宽 $b$ 小）抗弯截面系数与高度平方成正比，故竖放抗弯能力是平放的 $h/b$ 倍。',
        trap: '灰铸铁等脆性材料抗压许用应力远大于抗拉许用应力，须采用 T 形等非对称截面使中性轴靠近受拉边，并分别校核最大拉应力与最大压应力！'
      }
    ]
  },
  {
    chapterId: 'mc_c2',
    chapNum: 2,
    chapterTitle: '模块二：复杂应力状态强度理论与压杆屈曲稳定',
    shortTitle: '2. 强度理论与稳定',
    subtitle: '弯扭组合变形强度校核、四大经典强度理论及细长压杆欧拉临界载荷',
    sections: [
      {
        nodeId: 'mc2_1',
        title: '2.1 四大经典强度理论与圆轴弯扭组合校核',
        tag: '必考综合大题',
        importance: 'high',
        sourceKeywords: ['强度理论', '弯扭组合', '最大切应力', '形状改变比能', '相当应力'],
        brief: '区分脆性断裂与塑性屈服两类失效准则，熟练运用第三、第四强度理论校核传动圆轴。',
        intro: '工程传动轴同时承受弯矩 $M$ 与扭矩 $T$，危险点处于平面弯扭二向应力状态，需借助相当应力公式完成强度设计。',
        points: [
          '**脆性与塑性失效分工**：铸铁等脆性断裂按第一强度理论（$\\sigma_{r1} = \\sigma_1$）或第二强度理论校核；低碳钢等塑性屈服按第三强度理论（最大切应力）或第四强度理论（形状改变比能）校核。',
          '**圆轴弯扭组合相当弯矩**：第三强度理论 $\\sigma_{r3} = \\frac{\\sqrt{M^2 + T^2}}{W} \\le [\\sigma]$；第四强度理论 $\\sigma_{r4} = \\frac{\\sqrt{M^2 + 0.75 T^2}}{W} \\le [\\sigma]$（空心与实心圆轴抗扭截面系数均为抗弯截面系数的 2 倍：$W_p = 2W$）。'
        ],
        formula: '$$\\sigma_{r3} = \\sqrt{\\sigma^2 + 4\\tau^2} = \\frac{\\sqrt{M^2 + T^2}}{W} \\le [\\sigma], \\quad \\sigma_{r4} = \\sqrt{\\sigma^2 + 3\\tau^2} = \\frac{\\sqrt{M^2 + 0.75 T^2}}{W} \\le [\\sigma]$$',
        mech: '圆截面外缘危险点弯曲正应力与扭转切应力同时达到极值，合成主应力方向偏转，引发斜截面滑移屈服或正拉断裂。',
        trap: '公式 $\\sqrt{M^2 + T^2}/W$ **仅适用于实心或空心圆截面轴**！矩形截面弯曲与扭转最大应力不在同一点且 $W_t \\ne 2W_z$，严禁盲目套用！'
      },
      {
        nodeId: 'mc2_2',
        title: '2.2 压杆欧拉临界力公式与柔度区间判据',
        tag: '必考判据+计算',
        importance: 'high',
        sourceKeywords: ['欧拉公式', '临界载荷', '柔度', '长度因数', '屈曲'],
        brief: '掌握细长压杆欧拉公式适用条件、支承长度因数与大中小三类柔度压杆的分段校核。',
        intro: '细长受压构件在远低于屈服强度的轴向压力下便会突然弯曲失稳，其临界承载力由弹性模量与几何长细比主导。',
        points: [
          '**欧拉公式与长度因数 $\\mu$**：$F_{cr} = \\frac{\\pi^2 E I_{\\min}}{(\\mu l)^2}$；两端铰支 $\\mu = 1$，一端固定一端自由 $\\mu = 2$，一端固定一端铰支 $\\mu = 0.7$，两端固定 $\\mu = 0.5$。',
          '**临界柔度 $\\lambda_p$ 与三类压杆**：定义柔度 $\\lambda = \\frac{\\mu l}{i}$（$i = \\sqrt{I/A}$）；仅当 $\\lambda \\ge \\lambda_p = \\pi\\sqrt{E/\\sigma_p}$（大柔度杆）才能用欧拉公式；$\\lambda_s \\le \\lambda < \\lambda_p$ 用直线经验公式 $\\sigma_{cr} = a - b\\lambda$；$\\lambda < \\lambda_s$ 直接算抗压强度。'
        ],
        formula: '$$F_{cr} = \\frac{\\pi^2 E I_{\\min}}{(\\mu l)^2}, \\quad \\lambda = \\frac{\\mu l}{i}, \\quad \\lambda_p = \\pi\\sqrt{\\frac{E}{\\sigma_p}}$$',
        mech: '大柔度杆发生纯弹性屈曲，欧拉临界力与钢材屈服极限无关，因此改用高强合金钢无法提高细长杆的欧拉临界力，合理措施是减小计算长度（加中间支座）或采用空心薄壁大惯性矩截面。',
        trap: '压杆稳定计算大题第一步**必须先算柔度 $\\lambda$ 并与 $\\lambda_p$ 比大小**！未判柔度直接代欧拉公式是期末阅卷最常见的扣分重灾区。'
      }
    ]
  }
];

const MECHANICS_KEYNOTES = [
  {
    id: 'mc_kn1',
    chapIndex: 2,
    badge: '模块二 · 重难点 1',
    title: '不同支承约束下压杆长度因数 μ 与临界载荷倍数对比',
    summary: '当压杆在两个正交主惯性平面内支承约束不同时，必须分别计算两个平面的柔度 $\\lambda_y, \\lambda_z$，取较大柔度计算临界力！',
    compare: [
      ['两端支承约束形式', '长度因数 $\\mu$', '相当长度 $\\mu l$', '相对两端铰支杆欧拉临界力倍数'],
      ['一端固定、一端自由（悬臂柱）', '$\\mu = 2.0$', '$2l$', '$1 / 4$ 倍（最易失稳）'],
      ['两端铰支（标准基本杆）', '$\\mu = 1.0$', '$l$', '$1$ 倍（基准）'],
      ['一端固定、一端铰支', '$\\mu = 0.7$', '$0.7l$', '$\\approx 2.04$ 倍'],
      ['两端完全固定', '$\\mu = 0.5$', '$0.5l$', '$4$ 倍（约束最强）']
    ]
  },
  {
    id: 'mc_kn2',
    chapIndex: 2,
    badge: '模块二 · 重难点 2',
    title: '四大经典强度理论失效判据与工程材料适用范围对比',
    summary: '先判断材料是脆性断裂（第一、二理论）还是塑性屈服（第三、四理论），再选对应相当应力公式。',
    compare: [
      ['强度理论名称', '破坏主导物理量', '相当应力表达式', '典型适用材料'],
      ['第一强度理论', '最大拉应力 $\\sigma_1$', '$\\sigma_{r1} = \\sigma_1 \\le [\\sigma]$', '铸铁、陶瓷、石料等脆性拉断'],
      ['第三强度理论', '最大切应力 $\\tau_{\\max}$', '$\\sigma_{r3} = \\sigma_1 - \\sigma_3 \\le [\\sigma]$', '低碳钢、铝合金等塑性屈服（偏安全）'],
      ['第四强度理论', '形状改变比能 $v_d$', '$\\sigma_{r4} = \\sqrt{\\frac{1}{2}[(\\sigma_1-\\sigma_2)^2+(\\sigma_2-\\sigma_3)^2+(\\sigma_3-\\sigma_1)^2]}$', '塑性金属材料（与实验最吻合）']
    ]
  }
];

const MECHANICS_PRACTICE = [
  {
    id: 'MC-T1',
    chap: 2,
    nodeId: 'mc2_2',
    type: 'term',
    tag: '2.2 压杆稳定',
    q: '压杆柔度（长细比）',
    ans: '综合表征受压杆件长度、两端支承约束方式及横截面几何形状对临界失稳应力影响的无量纲参数，定义为 $\\lambda = \\mu l / i$，其中 $\\mu$ 为长度因数，$l$ 为杆长，$i = \\sqrt{I/A}$ 为截面惯性半径。',
    points: ['写出公式 $\\lambda = \\mu l / i$ 并注明各物理量含义', '说明其综合反映杆长、支承约束与截面形状对稳定性的影响']
  },
  {
    id: 'MC-B1',
    chap: 1,
    nodeId: 'mc1_1',
    type: 'blank',
    tag: '1.1 内力图规律',
    q: '在梁的无荷载区段（$q(x) = 0$）内，剪力图 $F_S(x)$ 为水平直线，弯矩图 $M(x)$ 为 ______。',
    accept: ['斜直线', '一次直线', '直线'],
    ans: '斜直线（或水平直线）',
    exp: '由微分关系 $\\mathrm{d}M/\\mathrm{d}x = F_S = \\text{常数}$，积分得弯矩为坐标 $x$ 的一次线性函数。'
  },
  {
    id: 'MC-C1',
    chap: 2,
    nodeId: 'mc2_2',
    type: 'choice',
    tag: '2.2 欧拉公式本质',
    q: '某大柔度细长压杆（$\\lambda > \\lambda_p$）原由 Q235 普通碳钢制成，若保持几何尺寸与两端约束不变，改用高强度合金结构钢制造（弹性模量 $E$ 基本不变），则该压杆的欧拉临界力 $F_{cr}$ 将：',
    opts: ['A. 随屈服强度成倍提高', 'B. 基本保持不变', 'C. 降低一半', 'D. 提高 4 倍'],
    ans: 1,
    exp: '大柔度细长压杆发生弹性失稳，$F_{cr} = \\pi^2 E I / (\\mu l)^2$ 仅取决于弹性模量 $E$ 而与屈服强度无关；不同钢材 $E$ 近似相等，故临界力基本不变。'
  },
  {
    id: 'MC-K1',
    chap: 1,
    nodeId: 'mc1_2',
    type: 'calc',
    tag: '1.2 弯曲正应力',
    q: '简支梁跨度 $L = 4\\;\\text{m}$，跨中作用竖向集中力 $F = 20\\;\\text{kN}$，横截面为矩形（宽 $b = 100\\;\\text{mm}$，高 $h = 200\\;\\text{mm}$）。求：（1）跨中最大弯矩 $M_{\\max}$；（2）梁内最大弯曲正应力 $\\sigma_{\\max}$（单位 $\\text{MPa}$）。',
    ans: '（1）由对称性求得支座反力 $F_{RA} = F_{RB} = 10\\;\\text{kN}$，跨中危险截面最大弯矩 $M_{\\max} = \\frac{F L}{4} = \\frac{20 \\times 4}{4} = 20\\;\\text{kN\\cdot m} = 20 \\times 10^6\\;\\text{N\\cdot mm}$。\n（2）矩形截面抗弯截面系数 $W_z = \\frac{b h^2}{6} = \\frac{100 \\times 200^2}{6} = \\frac{4 \\times 10^6}{6}\\;\\text{mm}^3$；最大弯曲正应力 $\\sigma_{\\max} = \\frac{M_{\\max}}{W_z} = \\frac{20 \\times 10^6 \\times 6}{4 \\times 10^6} = 30\\;\\text{MPa}$。',
    points: ['算出跨中最大弯矩 Mmax = 20 kN·m', '正确计算 Wz = bh²/6 并换算单位求得 σmax = 30 MPa']
  }
];

function buildCourseBundle({
  id,
  docTitle,
  summary,
  discipline,
  rawText,
  chaptersRaw,
  keynotes,
  practiceQuestions,
  timeOffset
}) {
  const chunks = chunkDocument(rawText, { chunkSize: 700, overlap: 90 });
  const detailsWithEvidence = {};

  const chapters = chaptersRaw.map((ch) => ({
    chapterId: ch.chapterId,
    chapNum: ch.chapNum,
    chapterTitle: ch.chapterTitle,
    shortTitle: ch.shortTitle,
    subtitle: ch.subtitle,
    nodes: ch.sections.map((sec) => {
      const nodeMeta = {
        nodeId: sec.nodeId,
        title: sec.title,
        tag: sec.tag,
        importance: sec.importance,
        sourceKeywords: sec.sourceKeywords,
        brief: sec.brief
      };
      const retrieval = retrieveRelevantChunks(
        chunks,
        { ...nodeMeta, chapterTitle: ch.chapterTitle },
        { topK: 2, maxChars: 2400 }
      );
      detailsWithEvidence[sec.nodeId] = {
        detail: {
          nodeId: sec.nodeId,
          title: sec.title,
          tag: sec.tag,
          aiPolished: true,
          intro: sec.intro,
          points: sec.points,
          coreConcept: sec.points.map((p) => `- ${p}`).join('\n'),
          formula: sec.formula,
          mech: sec.mech,
          trap: sec.trap,
          keyDifficulties: [
            { point: '底层机理精析', explanation: sec.mech },
            { point: '考试高频陷阱', explanation: sec.trap }
          ],
          extensions: {
            connections: `隶属「${ch.chapterTitle}」核心知识链`,
            realWorldApp: sec.intro
          },
          quiz: { mcq: [], shortAnswer: null }
        },
        sourceChunkIds: retrieval.chunks.map((c) => c.chunkId),
        matchedTerms: retrieval.matchedTerms.length ? retrieval.matchedTerms : sec.sourceKeywords
      };
      return nodeMeta;
    })
  }));

  const now = Date.now() - timeOffset;
  return {
    doc: {
      id,
      title: docTitle,
      summary,
      discipline,
      isDemo: true,
      aiPolished: true,
      rawText,
      chunks,
      outline: {
        docTitle,
        summary,
        chapters
      },
      keynotes,
      practiceQuestions,
      createdAt: now,
      updatedAt: now
    },
    detailsWithEvidence
  };
}

export function buildAdditionalEngineeringSeeds() {
  return [
    buildCourseBundle({
      id: DEMO_CONTROL_ID,
      docTitle: '《自动控制原理》期末复习工作台',
      summary:
        '电气与自动化专业核心课程示范：严格采用《自动控制原理》（胡寿松）国家规划教材标准中文专业词汇，涵盖典型二阶系统、劳斯稳定判据、奈奎斯特判据、相幅稳定裕度与串联校正。',
      discipline: 'electrical_control',
      rawText: CONTROL_RAW_TEXT,
      chaptersRaw: CONTROL_CHAPTERS,
      keynotes: CONTROL_KEYNOTES,
      practiceQuestions: CONTROL_PRACTICE,
      timeOffset: 1000
    }),
    buildCourseBundle({
      id: DEMO_MECHANICS_ID,
      docTitle: '《材料力学》期末复习工作台',
      summary:
        '机械、土木与航空航天核心基础课示范：严格采用《材料力学》（刘鸿文/孙训方）标准中文专业词汇，涵盖剪力图与弯矩图、弯曲正应力、弯扭组合强度理论及细长压杆欧拉临界载荷。',
      discipline: 'mechanics_civil',
      rawText: MECHANICS_RAW_TEXT,
      chaptersRaw: MECHANICS_CHAPTERS,
      keynotes: MECHANICS_KEYNOTES,
      practiceQuestions: MECHANICS_PRACTICE,
      timeOffset: 2000
    })
  ];
}
