/**
 * 多学科工科专业识别、专业英语精准汉化与零串台术语净化引擎
 * 覆盖八大常见工科领域：
 * 1. hydrology          水利水电与水文学（《水文学原理》《工程水文学》SL/T 200）
 * 2. mechanics_civil    土木、岩土、流体与工程力学（《材料力学》《结构力学》《土力学》《流体力学》）
 * 3. mechanical         机械工程、制造与控制基础（《机械原理》《机械设计》《互换性与测量技术》）
 * 4. electrical_control 电气工程、电子信息、信号与自动控制（《电路》《自动控制原理》《信号与系统》《电机学》）
 * 5. computer_ai        计算机科学、软件工程与人工智能（《数据结构》《操作系统》《计算机网络》《机器学习》）
 * 6. thermo_energy      能源动力、工程热力学与传热学（《工程热力学》《传热学》）
 * 7. chemical_materials 化学工程、材料科学与冶金（《化工原理》《物理化学》《材料科学基础》）
 * 8. general_engineering 通用理工科与工程数学基础
 */
import { sanitizeGarbledText } from './encodingGuard';

export const ENGINEERING_DISCIPLINES = {
  auto: {
    id: 'auto',
    name: '自动识别文档所属工科专业（推荐）',
    shortName: '智能识别',
    shortBadge: '工科',
    badgeLabel: '工科专业标准中文 · 零中英混杂',
    textbookRef: '教育部高等学校工科专业规划教材及国家技术标准术语'
  },
  hydrology: {
    id: 'hydrology',
    name: '水利水电、水文学与河流泥沙',
    shortName: '水利水文',
    shortBadge: '水文',
    badgeLabel: '水利水文与河流泥沙标准中文 · 零中英混杂',
    textbookRef: '《水文学原理》《工程水文学》《河流动力学》《泥沙运动力学》（SL/T 200）',
    signatures: [
      '水文学', '产流', '汇流', '包气带', '下渗', '蓄满', '超渗', '新安江', '马斯京根', '单位线',
      '圣维南', '洪水波', '水库调洪', '流域', '径流', '蒸散发', '绳套曲线',
      '地下水', '含水层', '潜水', '承压水', '给水度',
      '河流动力学', '泥沙', '沉速', '挟沙力', '推移质', '悬移质', '起动流速', '沙波', '河床演变', '希尔兹',
      'runoff', 'infiltration', 'hydrograph', 'muskingum', 'watershed', 'catchment', 'evapotranspiration', 'vadose', 'sediment'
    ]
  },
  mechanics_civil: {
    id: 'mechanics_civil',
    name: '土木、岩土、水力与工程力学',
    shortName: '土木水力',
    shortBadge: '力学',
    badgeLabel: '工程力学、土木与水力学标准中文 · 零中英混杂',
    textbookRef: '《理论力学》《材料力学》《结构力学》《土力学》《水力学》国家规划教材',
    signatures: [
      '水力学', '水静力学', '流体力学', '流束', '恒定总流', '动量方程', '动量校正系数', '动能校正系数',
      '测压管水头', '总水头线', '有压管流', '孔口', '管嘴', '堰流', '薄壁堰', '闸孔出流',
      '沿程水头损失', '局部水头损失', '临界水深', '临界底坡', '断面单位能量', '断面比能', '层流', '紊流',
      '弯矩', '剪力', '正应力', '切应力', '挠度', '超静定', '静定', '压杆稳定', '屈曲',
      '有效应力', '固结', '抗剪强度', '莫尔', '静水压强', '伯努利', '雷诺数', '水头损失', '明渠', '水跃', '边界层', '配筋',
      'bending moment', 'shear force', 'deflection', 'buckling', 'truss', 'consolidation', 'bernoulli', 'reynolds'
    ]
  },
  mechanical: {
    id: 'mechanical',
    name: '机械工程、制造与机构学',
    shortName: '机械工程',
    shortBadge: '机械',
    badgeLabel: '机械工程标准中文术语 · 零中英混杂',
    textbookRef: '《机械原理》《机械设计》《机械制造技术基础》《互换性与测量技术》',
    signatures: [
      '机构自由度', '平面机构', '运动副', '低副', '高副', '原动件', '四杆机构', '曲柄', '摇杆', '凸轮',
      '渐开线', '齿轮', '根切', '啮合', '带传动', '滚动轴承', '轴系', '疲劳强度', '尺寸公差', '形位公差',
      '过盈配合', '间隙配合', '过渡配合', '表面粗糙度', '金属切削', '机床',
      'gear', 'cam', 'crank', 'involute', 'undercutting', 'bearing', 'shaft', 'machining'
    ]
  },
  electrical_control: {
    id: 'electrical_control',
    name: '电气工程、信号处理与自动控制',
    shortName: '电气信号',
    shortBadge: '电气',
    badgeLabel: '电气、信号处理与自控标准中文 · 零中英混杂',
    textbookRef: '《电路》《数字信号处理》《信号与系统》《自动控制原理》《模拟/数字电子技术》',
    signatures: [
      '基尔霍夫', '戴维南', '诺顿', '相量', '有功功率', '无功功率', '功率因数', '谐振',
      '传递函数', '闭环', '开环', '劳斯判据', '根轨迹', '伯德图', '奈奎斯特', '相位裕度',
      '超调量', '稳态误差', '状态空间', '能控性', '能观性', '运算放大器', '触发器', '傅里叶变换', '拉普拉斯',
      '数字信号处理', '离散时间', '信号流图', '差分方程', '系统函数', '数字滤波器', '蝶形', '圆周卷积', '采样定理',
      'kirchhoff', 'thevenin', 'transfer function', 'bode', 'nyquist', 'routh', 'overshoot', 'amplifier', 'mosfet', 'dft', 'fft', 'iir', 'fir'
    ]
  },
  computer_ai: {
    id: 'computer_ai',
    name: '计算机科学、软件工程与人工智能',
    shortName: '计算机/AI',
    shortBadge: '计科',
    badgeLabel: '计算机与人工智能标准中文 · 零中英混杂',
    textbookRef: '《数据结构》《操作系统》《计算机网络》《计算机组成原理》《机器学习》标准教材',
    signatures: [
      '时间复杂度', '空间复杂度', '二叉树', '红黑树', '哈希表', '动态规划', '最短路径', '拓扑排序',
      '进程', '线程', '死锁', '虚拟内存', '缺页中断', '信号量', '三次握手', '拥塞控制', '路由协议',
      '过拟合', '欠拟合', '反向传播', '梯度下降', '损失函数', '正则化', '交叉验证', '神经网络', '注意力机制',
      'algorithm', 'deadlock', 'virtual memory', 'overfitting', 'backpropagation', 'gradient descent', 'neural network'
    ]
  },
  thermo_energy: {
    id: 'thermo_energy',
    name: '能源动力、工程热力学与传热学',
    shortName: '热工能动',
    shortBadge: '能动',
    badgeLabel: '工程热力学与传热学标准中文 · 零中英混杂',
    textbookRef: '《工程热力学》《传热学》《燃烧学》国家规划教材',
    signatures: [
      '热力学第一定律', '热力学第二定律', '焓', '熵增', '卡诺循环', '朗肯循环', '布雷顿循环',
      '绝热', '等熵', '过热蒸汽', '导热', '对流换热', '热辐射', '努塞尔数', '普朗特数', '换热器',
      'enthalpy', 'entropy', 'carnot', 'rankine', 'adiabatic', 'isentropic', 'heat transfer', 'nusselt', 'prandtl'
    ]
  },
  chemical_materials: {
    id: 'chemical_materials',
    name: '化学工程、材料科学与冶金',
    shortName: '化工材料',
    shortBadge: '化工',
    badgeLabel: '化工原理与材料科学标准中文 · 零中英混杂',
    textbookRef: '《化工原理》《物理化学》《化学反应工程》《材料科学基础》规划教材',
    signatures: [
      '精馏', '吸收塔', '回流比', '理论板', '物料衡算', '传质', '双膜理论', '萃取',
      '活化能', '反应速率', '化学平衡', '晶胞', '位错', '固溶体', '相图', '奥氏体', '马氏体', '退火',
      'distillation', 'rectification', 'reflux', 'mass transfer', 'activation energy', 'dislocation', 'phase diagram', 'austenite'
    ]
  },
  math_statistics: {
    id: 'math_statistics',
    name: '概率论、数理统计与工程数学',
    shortName: '数理统计',
    shortBadge: '统计',
    badgeLabel: '概率统计与工程数学标准中文 · 零跨科串台',
    textbookRef: '《概率论与数理统计》《水文统计》《工程数学》《线性代数与数值分析》国家规划教材',
    signatures: [
      '抽样分布', '顺序统计量', '样本分布', '经验分布', '随机变量', '随机现象', '统计推断',
      '概率密度', '分布函数', '正态分布', '卡方分布', 't分布', 'f分布', 'χ2分布', '样本均值', '样本方差', '样本矩',
      '参数估计', '点估计', '区间估计', '极大似然', '矩估计', '无偏估计', '假设检验', '显著性水平', '置信区间',
      '回归分析', '最小二乘', '大数定律', '中心极限定理', '简单随机样本', '水文统计', '频率分布', '适线法',
      '数学期望', '协方差', '相关系数', '条件概率', '贝叶斯', '泊松分布', '二项分布', '指数分布', '均匀分布',
      '皮尔逊', '重现期', '变差系数', '偏态系数', '独立同分布',
      'sampling distribution', 'order statistics', 'random variable', 'probability density',
      'empirical distribution', 'hypothesis test', 'maximum likelihood', 'confidence interval', 'central limit theorem'
    ]
  },
  general_engineering: {
    id: 'general_engineering',
    name: '通用理工科与工程数学基础',
    shortName: '通用工科',
    shortBadge: '工科',
    badgeLabel: '理工科标准中文术语 · 零中英混杂',
    textbookRef: '高等学校工科基础课程与国家自然科学名词审定委员会标准术语',
    signatures: []
  }
};

export const DISCIPLINE_LIST = Object.values(ENGINEERING_DISCIPLINES);

export function getDisciplineMeta(disciplineId) {
  return (
    ENGINEERING_DISCIPLINES[disciplineId] ||
    ENGINEERING_DISCIPLINES.general_engineering
  );
}

/**
 * 根据文档正文与标题特征词自动识别所属工科专业（杜绝将非水文文档误判为水文！）
 */
export function detectEngineeringDiscipline(text = '', titleHint = '') {
  const raw = String(text || '');
  // 均匀采样文档前段、中段、后段（避免长文档只看前几页或被单个高频歧义词误导）
  let bodySample = raw;
  if (raw.length > 24000) {
    const mid = Math.floor(raw.length / 2);
    bodySample = `${raw.slice(0, 12000)}\n${raw.slice(mid - 4000, mid + 4000)}\n${raw.slice(-4000)}`;
  }
  const sample = `${titleHint}\n${bodySample}`.toLowerCase();
  const titleLower = String(titleHint || '').toLowerCase();

  let bestId = 'general_engineering';
  let bestScore = 0;

  for (const [id, meta] of Object.entries(ENGINEERING_DISCIPLINES)) {
    if (id === 'auto' || id === 'general_engineering' || !meta.signatures) continue;
    let score = 0;
    let distinctHits = 0;
    let titleHits = 0;

    for (const sig of meta.signatures) {
      const sLow = sig.toLowerCase();
      const inTitle = titleLower.includes(sLow);
      if (inTitle) {
        titleHits += 1;
        score += 9;
      }
      const escaped = sLow.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = /^[a-z0-9\s-]+$/i.test(sLow)
        ? new RegExp(`\\b${escaped}\\b`, 'gi')
        : new RegExp(escaped, 'g');
      const hits = (sample.match(re) || []).length;
      if (hits > 0) {
        distinctHits += 1;
        // 对数衰减词频权重：确保“单个歧义词重复 50 次”绝不会压倒“6 个独立专业核心词”
        score += 2.5 + Math.min(4.5, Math.log2(hits + 1) * 1.4);
      }
    }

    if (distinctHits >= 2) {
      score += distinctHits * 1.8;
    }

    // 若仅命中 1 个正文词且标题未命中，不凭孤证跨科定性（杜绝单个“自由度”误判为机械工程）
    if (distinctHits < 2 && titleHits === 0) continue;

    if (score > bestScore) {
      bestScore = score;
      bestId = id;
    }
  }

  return bestScore >= 6 ? bestId : 'general_engineering';
}

// ============================================================================
// 分学科隔离的专业英语权威词库（各学科独立作用域，彻底防止多义词跨学科串台）
// ============================================================================

const SHARED_STEM_GLOSSARY = [
  ['necessary and sufficient condition', '充要条件'],
  ['boundary condition', '边界条件'],
  ['initial condition', '初始条件'],
  ['conservation of mass', '质量守恒'],
  ['conservation of energy', '能量守恒'],
  ['conservation of momentum', '动量守恒'],
  ['differential equation', '微分方程'],
  ['partial differential equation', '偏微分方程'],
  ['ordinary differential equation', '常微分方程'],
  ['finite difference', '有限差分'],
  ['finite element', '有限元'],
  ['taylor expansion', '泰勒展开'],
  ['dimensional analysis', '量纲分析'],
  ['sensitivity analysis', '敏感性分析'],
  ['numerical oscillation', '数值振荡'],
  ['boundary condition', '边界条件'],
  ['initial condition', '初始条件'],
  ['necessary and sufficient condition', '充要条件'],
  ['sufficient condition', '充分条件'],
  ['necessary condition', '必要条件'],
  ['navier-stokes', '纳维—斯托克斯'],
  ['runge-kutta', '龙格—库塔'],
  ['dijkstra', '迪杰斯特拉'],
  ['fourier transform', '傅里叶变换'],
  ['laplace transform', '拉普拉斯变换'],
  ['fourier', '傅里叶'],
  ['laplace', '拉普拉斯'],
  ['bernoulli', '伯努利'],
  ['reynolds', '雷诺'],
  ['prandtl', '普朗特'],
  ['euler', '欧拉'],
  ['lagrange', '拉格朗日'],
  ['hamilton', '哈密顿'],
  ['jacobian', '雅可比'],
  ['hessian', '海森'],
  ['lyapunov', '李雅普诺夫'],
  ['kalman', '卡尔曼'],
  ['markov', '马尔可夫'],
  ['poisson', '泊松'],
  ['cauchy', '柯西'],
  ['gauss', '高斯'],
  ['shannon', '香农'],
  ['steady state', '稳态'],
  ['transient state', '瞬态'],
  ['nonlinear', '非线性'],
  ['linearization', '线性化'],
  ['eigenvalue', '特征值'],
  ['eigenvector', '特征向量']
];

const DISCIPLINE_GLOSSARIES = {
  hydrology: [
    ['the redistribution role of soil layer in rainfall', '包气带土层对降雨的再分配作用'],
    ['redistribution role of soil layer', '土层再分配作用'],
    ['soil moisture content in vadose zone', '包气带土壤含水量'],
    ['soil moisture content', '土壤含水量'],
    ['moisture redistribution', '水分再分配'],
    ['soil water potential', '土水势'],
    ['hygroscopic water', '吸湿水'],
    ['pellicular water', '薄膜水'],
    ['capillary water', '毛管水'],
    ['gravitational water', '重力水'],
    ['water balance equation', '水量平衡方程'],
    ['water balance', '水量平衡'],
    ['pearson type iii', '皮尔逊Ⅲ型'],
    ['return period', '重现期'],
    ['design flood', '设计洪水'],
    ['geomorphologic instantaneous unit hydrograph', '地貌瞬时单位线'],
    ['instantaneous unit hydrograph', '瞬时单位线'],
    ['antecedent precipitation index', '前期影响雨量'],
    ['tension water storage capacity curve', '张力水蓄水容量分配曲线'],
    ['water storage capacity curve', '蓄水容量分配曲线'],
    ['free water storage capacity', '自由水蓄水容量'],
    ['tension water capacity', '张力水蓄水容量'],
    ['infiltration-excess overland flow', '超渗坡面漫流'],
    ['saturation-excess overland flow', '蓄满坡面漫流'],
    ['infiltration-excess runoff', '超渗产流'],
    ['infiltration excess runoff', '超渗产流'],
    ['saturation-excess runoff', '蓄满产流'],
    ['saturation excess runoff', '蓄满产流'],
    ['hortonian overland flow', '霍顿超渗坡面流'],
    ['dunne overland flow', '邓恩蓄满坡面流'],
    ['variable source area', '变源面积'],
    ['saturated hydraulic conductivity', '饱和水力传导度'],
    ['unsaturated hydraulic conductivity', '非饱和水力传导度'],
    ['hydraulic conductivity', '水力传导度'],
    ['soil moisture deficit', '土壤缺水量'],
    ['initial abstraction', '初损量'],
    ['infiltration capacity', '下渗能力'],
    ['initial infiltration rate', '初渗率'],
    ['steady infiltration rate', '稳定下渗率'],
    ['infiltration rate', '下渗率'],
    ['cumulative infiltration', '累积下渗量'],
    ['wetting front', '湿润锋'],
    ['matric potential', '基质势'],
    ['gravitational potential', '重力势'],
    ['capillary suction', '毛细吸力'],
    ['field capacity', '田间持水量'],
    ['wilting point', '凋萎含水量'],
    ['soil moisture', '土壤含水量'],
    ['vadose zone', '包气带'],
    ['unsaturated zone', '非饱和带'],
    ['saturated zone', '饱和带'],
    ['water table', '地下水位'],
    ['groundwater runoff', '地下径流'],
    ['surface runoff', '地面径流'],
    ['overland flow', '坡面漫流'],
    ['direct runoff', '直接径流'],
    ['interflow', '壤中流'],
    ['throughflow', '壤中流'],
    ['baseflow', '基流'],
    ['tension water', '张力水'],
    ['free water', '自由水'],
    ['interception', '植物截留'],
    ['depression storage', '填洼蓄水'],
    ['potential evapotranspiration', '流域蒸发能力'],
    ['actual evapotranspiration', '实际蒸散发'],
    ['evapotranspiration', '蒸散发'],
    ['net rainfall', '净雨'],
    ['rainfall excess', '净雨'],
    ['rainfall intensity', '降雨强度'],
    ['areal precipitation', '面雨量'],
    ['thiessen polygon', '泰森多边形'],
    ['isohyetal method', '等雨量线法'],
    ['xinanjiang model', '新安江模型'],
    ['green-ampt', '格林—安普特'],
    ['richards equation', '理查兹方程'],
    ['saint-venant equations', '圣维南方程组'],
    ['saint-venant', '圣维南'],
    ['continuity equation', '连续方程'],
    ['momentum equation', '动量方程'],
    ['local inertia term', '局部惯性项'],
    ['convective inertia term', '对流惯性项'],
    ['pressure gradient term', '压力梯度项'],
    ['friction slope', '摩阻比降'],
    ['bed slope', '河底比降'],
    ['kinematic wave', '运动波'],
    ['diffusive wave', '扩散波'],
    ['diffusion wave', '扩散波'],
    ['dynamic wave', '动力波'],
    ['wave celerity', '洪水波速'],
    ['seddon law', '塞登定律'],
    ['manning formula', '曼宁公式'],
    ['chezy formula', '谢才公式'],
    ['hydraulic radius', '水力半径'],
    ['wetted perimeter', '湿周'],
    ['loop rating curve', '水位—流量绳套曲线'],
    ['rating curve', '水位—流量关系曲线'],
    ['backwater effect', '回水顶托效应'],
    ['flood routing', '洪水演算'],
    ['channel routing', '河道洪水演算'],
    ['reservoir routing', '水库调洪演算'],
    ['muskingum-cunge method', '马斯京根—康格法'],
    ['muskingum-cunge', '马斯京根—康格'],
    ['muskingum method', '马斯京根法'],
    ['muskingum routing', '马斯京根河道演算'],
    ['muskingum', '马斯京根'],
    ['prism storage', '柱蓄'],
    ['wedge storage', '楔蓄'],
    ['channel storage', '河槽调蓄量'],
    ['storage constant', '蓄量常数'],
    ['weighting factor', '流量比重因子'],
    ['characteristic reach length', '特征河长'],
    ['peak attenuation', '洪峰坦化削减'],
    ['unit hydrograph', '单位线'],
    ['s-curve', '累积流量S曲线'],
    ['s-hydrograph', '累积流量S曲线'],
    ['duhamel integral', '杜哈美卷积积分'],
    ['nash model', '纳什模型'],
    ['linear reservoir', '线性水库'],
    ['basin lag', '流域滞时'],
    ['time to peak', '峰现时间'],
    ['isochrone method', '等流时线法'],
    ['isochrone', '等流时线'],
    ['horton', '霍顿'],
    ['philip', '菲利普'],
    ['dunne', '邓恩'],
    ['watershed', '流域'],
    ['catchment', '流域'],
    ['hydrograph', '流量过程线'],
    ['infiltration', '下渗'],
    ['runoff', '径流']
  ],

  mechanics_civil: [
    ['statically indeterminate structure', '超静定结构'],
    ['statically determinate structure', '静定结构'],
    ['degree of indeterminacy', '超静定次数'],
    ['principle of virtual work', '虚功原理'],
    ['moment distribution method', '弯矩分配法'],
    ['displacement method', '位移法'],
    ['force method', '力法'],
    ['influence line', '影响线'],
    ['bending moment diagram', '弯矩图'],
    ['shear force diagram', '剪力图'],
    ['bending moment', '弯矩'],
    ['shear force', '剪力'],
    ['axial force', '轴力'],
    ['normal stress', '正应力'],
    ['shear stress', '切应力'],
    ['principal stress', '主应力'],
    ['yield strength', '屈服强度'],
    ['ultimate strength', '极限强度'],
    ['modulus of elasticity', '弹性模量'],
    ['young modulus', '杨氏弹性模量'],
    ['poisson ratio', '泊松比'],
    ['moment of inertia', '惯性矩'],
    ['section modulus', '抗弯截面系数'],
    ['neutral axis', '中性轴'],
    ['euler formula', '欧拉临界力公式'],
    ['slenderness ratio', '柔度（长细比）'],
    ['critical load', '临界载荷'],
    ['deflection', '挠度'],
    ['buckling', '屈曲失稳'],
    ['torsion', '扭转'],
    ['effective stress principle', '有效应力原理'],
    ['effective stress', '有效应力'],
    ['pore water pressure', '孔隙水压力'],
    ['consolidation settlement', '固结沉降'],
    ['shear strength', '抗剪强度'],
    ['mohr-coulomb', '莫尔—库仑'],
    ['internal friction angle', '内摩擦角'],
    ['cohesion', '黏聚力'],
    ['earth pressure', '土压力'],
    ['slope stability', '边坡稳定'],
    ['hydrostatic pressure', '静水压强'],
    ['piezometric head', '测压管水头'],
    ['velocity head', '流速水头'],
    ['bernoulli equation', '伯努利方程'],
    ['head loss', '水头损失'],
    ['frictional head loss', '沿程水头损失'],
    ['local head loss', '局部水头损失'],
    ['reynolds number', '雷诺数'],
    ['froude number', '弗劳德数'],
    ['laminar flow', '层流'],
    ['turbulent flow', '紊流（湍流）'],
    ['boundary layer', '边界层']
  ],

  mechanical: [
    ['degree of freedom', '自由度'],
    ['crank-rocker mechanism', '曲柄摇杆机构'],
    ['double-crank mechanism', '双曲柄机构'],
    ['double-rocker mechanism', '双摇杆机构'],
    ['slider-crank mechanism', '曲柄滑块机构'],
    ['four-bar linkage', '铰链四杆机构'],
    ['quick-return characteristic', '急回特性'],
    ['transmission angle', '传动角'],
    ['pressure angle', '压力角'],
    ['dead-center position', '死点位置'],
    ['cam mechanism', '凸轮机构'],
    ['base circle', '基圆'],
    ['involute gear', '渐开线齿轮'],
    ['pitch circle', '分度圆'],
    ['contact ratio', '重合度'],
    ['undercutting', '根切现象'],
    ['planetary gear train', '行星轮系'],
    ['epicyclic gear train', '周转轮系'],
    ['belt drive', '带传动'],
    ['elastic sliding', '弹性滑动'],
    ['chain drive', '链传动'],
    ['polygonal effect', '多边形效应'],
    ['rolling bearing', '滚动轴承'],
    ['sliding bearing', '滑动轴承'],
    ['dynamic load rating', '基本额定动载荷'],
    ['rating life', '额定寿命'],
    ['fatigue limit', '疲劳极限'],
    ['stress concentration', '应力集中'],
    ['key connection', '键连接'],
    ['bolt connection', '螺栓连接'],
    ['preload', '预紧力'],
    ['tolerance and fit', '公差与配合'],
    ['clearance fit', '间隙配合'],
    ['interference fit', '过盈配合'],
    ['transition fit', '过渡配合'],
    ['surface roughness', '表面粗糙度'],
    ['cutting force', '切削力'],
    ['tool wear', '刀具磨损']
  ],

  electrical_control: [
    ['kirchhoff current law', '基尔霍夫电流定律'],
    ['kirchhoff voltage law', '基尔霍夫电压定律'],
    ['thevenin theorem', '戴维南定理'],
    ['norton theorem', '诺顿定理'],
    ['superposition theorem', '叠加定理'],
    ['maximum power transfer', '最大功率传输定理'],
    ['phasor method', '相量法'],
    ['impedance', '阻抗'],
    ['admittance', '导纳'],
    ['active power', '有功功率'],
    ['reactive power', '无功功率'],
    ['apparent power', '视在功率'],
    ['power factor', '功率因数'],
    ['resonance', '谐振'],
    ['three-phase circuit', '三相电路'],
    ['operational amplifier', '运算放大器'],
    ['negative feedback', '负反馈'],
    ['common-mode rejection ratio', '共模抑制比'],
    ['flip-flop', '触发器'],
    ['combinational logic', '组合逻辑电路'],
    ['sequential logic', '时序逻辑电路'],
    ['transfer function', '传递函数'],
    ['open-loop', '开环'],
    ['closed-loop', '闭环'],
    ['characteristic equation', '特征方程'],
    ['routh-hurwitz criterion', '劳斯—赫尔维茨判据'],
    ['routh criterion', '劳斯判据'],
    ['root locus', '根轨迹'],
    ['frequency response', '频率响应'],
    ['bode plot', '伯德图（对数频率特性曲线）'],
    ['nyquist criterion', '奈奎斯特稳定判据'],
    ['phase margin', '相位裕度'],
    ['gain margin', '幅值裕度'],
    ['steady-state error', '稳态误差'],
    ['overshoot', '超调量'],
    ['settling time', '调节时间'],
    ['rise time', '上升时间'],
    ['damping ratio', '阻尼比'],
    ['natural frequency', '无阻尼自然频率'],
    ['underdamped', '欠阻尼'],
    ['overdamped', '过阻尼'],
    ['critically damped', '临界阻尼'],
    ['state space', '状态空间'],
    ['controllability', '能控性'],
    ['observability', '能观性'],
    ['laplace transform', '拉普拉斯变换'],
    ['fourier transform', '傅里叶变换'],
    ['sampling theorem', '采样定理'],
    ['impulse response', '单位冲激响应'],
    ['step response', '单位阶跃响应']
  ],

  computer_ai: [
    ['time complexity', '时间复杂度'],
    ['space complexity', '空间复杂度'],
    ['binary search tree', '二叉搜索树'],
    ['red-black tree', '红黑树'],
    ['hash table', '哈希表（散列表）'],
    ['hash collision', '哈希冲突'],
    ['dynamic programming', '动态规划'],
    ['greedy algorithm', '贪心算法'],
    ['divide and conquer', '分治法'],
    ['shortest path', '最短路径'],
    ['minimum spanning tree', '最小生成树'],
    ['topological sort', '拓扑排序'],
    ['depth-first search', '深度优先搜索'],
    ['breadth-first search', '广度优先搜索'],
    ['process scheduling', '进程调度'],
    ['context switch', '上下文切换'],
    ['critical section', '临界区'],
    ['mutual exclusion', '互斥'],
    ['semaphore', '信号量'],
    ['deadlock', '死锁'],
    ['virtual memory', '虚拟内存'],
    ['page fault', '缺页中断'],
    ['page replacement', '页面置换'],
    ['cache hit', '缓存命中'],
    ['three-way handshake', '三次握手'],
    ['congestion control', '拥塞控制'],
    ['flow control', '流量控制'],
    ['routing table', '路由表'],
    ['supervised learning', '监督学习'],
    ['unsupervised learning', '无监督学习'],
    ['reinforcement learning', '强化学习'],
    ['loss function', '损失函数'],
    ['gradient descent', '梯度下降'],
    ['stochastic gradient descent', '随机梯度下降'],
    ['backpropagation', '反向传播'],
    ['vanishing gradient', '梯度消失'],
    ['exploding gradient', '梯度爆炸'],
    ['overfitting', '过拟合'],
    ['underfitting', '欠拟合'],
    ['regularization', '正则化'],
    ['cross-validation', '交叉验证'],
    ['generalization error', '泛化误差'],
    ['bias-variance tradeoff', '偏差—方差权衡'],
    ['attention mechanism', '注意力机制'],
    ['convolutional neural network', '卷积神经网络'],
    ['activation function', '激活函数'],
    ['learning rate', '学习率']
  ],

  thermo_energy: [
    ['first law of thermodynamics', '热力学第一定律'],
    ['second law of thermodynamics', '热力学第二定律'],
    ['internal energy', '热力学能（内能）'],
    ['enthalpy', '焓'],
    ['entropy', '熵'],
    ['exergy', '㶲（有效能）'],
    ['ideal gas', '理想气体'],
    ['specific heat capacity', '比热容'],
    ['isothermal process', '定温过程'],
    ['isobaric process', '定压过程'],
    ['isochoric process', '定容过程'],
    ['adiabatic process', '绝热过程'],
    ['isentropic process', '定熵过程'],
    ['polytropic process', '多变过程'],
    ['carnot cycle', '卡诺循环'],
    ['rankine cycle', '朗肯循环'],
    ['brayton cycle', '布雷顿循环'],
    ['otto cycle', '奥托循环'],
    ['thermal efficiency', '热效率'],
    ['isentropic efficiency', '绝热等熵效率'],
    ['thermal conductivity', '导热系数（热导率）'],
    ['fourier law', '傅里叶导热定律'],
    ['convective heat transfer', '对流换热'],
    ['newton law of cooling', '牛顿冷却公式'],
    ['heat transfer coefficient', '表面传热系数'],
    ['thermal boundary layer', '热边界层'],
    ['nusselt number', '努塞尔数'],
    ['prandtl number', '普朗特数'],
    ['grashof number', '格拉晓夫数'],
    ['thermal radiation', '热辐射'],
    ['blackbody', '黑体'],
    ['emissivity', '发射率（黑度）'],
    ['heat exchanger', '换热器'],
    ['logarithmic mean temperature difference', '对数平均温差']
  ],

  chemical_materials: [
    ['material balance', '物料衡算'],
    ['energy balance', '热量衡算'],
    ['vapor-liquid equilibrium', '气液相平衡'],
    ['relative volatility', '相对挥发度'],
    ['raoult law', '拉乌尔定律'],
    ['henry law', '亨利定律'],
    ['rectification column', '精馏塔'],
    ['distillation', '蒸馏与精馏'],
    ['reflux ratio', '回流比'],
    ['minimum reflux ratio', '最小回流比'],
    ['theoretical plate', '理论板'],
    ['operating line', '操作线方程'],
    ['q-line', '进料热状况线'],
    ['two-film theory', '双膜理论'],
    ['mass transfer coefficient', '传质系数'],
    ['absorption', '气体吸收'],
    ['desorption', '解吸（脱吸）'],
    ['liquid-liquid extraction', '液液萃取'],
    ['filtration', '过滤'],
    ['reaction rate', '反应速率'],
    ['activation energy', '活化能'],
    ['arrhenius equation', '阿伦尼乌斯公式'],
    ['residence time distribution', '停留时间分布'],
    ['crystal lattice', '晶格'],
    ['unit cell', '晶胞'],
    ['grain boundary', '晶界'],
    ['dislocation', '位错'],
    ['solid solution', '固溶体'],
    ['phase diagram', '相图'],
    ['eutectic', '共晶反应'],
    ['eutectoid', '共析反应'],
    ['austenite', '奥氏体'],
    ['martensite', '马氏体'],
    ['pearlite', '珠光体'],
    ['annealing', '退火'],
    ['quenching', '淬火'],
    ['tempering', '回火']
  ],

  math_statistics: [
    ['sampling distribution', '抽样分布'],
    ['order statistics', '顺序统计量'],
    ['order statistic', '顺序统计量'],
    ['empirical distribution function', '经验分布函数'],
    ['empirical distribution', '经验分布'],
    ['sample distribution', '样本分布'],
    ['cumulative distribution function', '分布函数'],
    ['probability density function', '概率密度函数'],
    ['random variable', '随机变量'],
    ['normal distribution', '正态分布'],
    ['chi-square distribution', '卡方分布'],
    ['student t distribution', 't分布'],
    ['degrees of freedom', '自由度'],
    ['degree of freedom', '自由度'],
    ['sample mean', '样本均值'],
    ['sample variance', '样本方差'],
    ['point estimation', '点估计'],
    ['interval estimation', '区间估计'],
    ['maximum likelihood estimation', '极大似然估计'],
    ['method of moments', '矩估计法'],
    ['unbiased estimator', '无偏估计量'],
    ['hypothesis testing', '假设检验'],
    ['significance level', '显著性水平'],
    ['confidence interval', '置信区间'],
    ['central limit theorem', '中心极限定理'],
    ['law of large numbers', '大数定律'],
    ['regression analysis', '回归分析'],
    ['least squares', '最小二乘法'],
    ['covariance', '协方差'],
    ['correlation coefficient', '相关系数'],
    ['mathematical expectation', '数学期望'],
    ['variance', '方差'],
    ['standard deviation', '标准差']
  ],

  general_engineering: []
};

const DISCIPLINE_ACRONYMS = {
  hydrology: {
    IUH: '瞬时单位线',
    GIUH: '地貌瞬时单位线',
    UH: '单位线',
    API: '前期影响雨量',
    PET: '流域蒸发能力',
    AET: '实际蒸散发',
    XAJ: '新安江模型',
    PMF: '可能最大洪水',
    PMP: '可能最大暴雨',
    SCS: '径流曲线数法'
  },
  mechanics_civil: {
    SFD: '剪力图',
    BMD: '弯矩图'
  },
  mechanical: {
    DOF: '自由度'
  },
  electrical_control: {
    KCL: '基尔霍夫电流定律',
    KVL: '基尔霍夫电压定律',
    LTI: '线性时不变',
    BIBO: '有界输入有界输出',
    CMRR: '共模抑制比'
  },
  computer_ai: {
    DFS: '深度优先搜索',
    BFS: '广度优先搜索',
    MST: '最小生成树',
    LRU: '最近最少使用置换算法',
    FIFO: '先进先出算法',
    SGD: '随机梯度下降'
  },
  thermo_energy: {
    LMTD: '对数平均温差',
    NTU: '传热单元数'
  },
  chemical_materials: {
    VLE: '气液相平衡',
    CSTR: '全混流反应器',
    PFR: '平推流反应器',
    BCC: '体心立方',
    FCC: '面心立方',
    HCP: '密排六方'
  },
  math_statistics: {
    CDF: '分布函数',
    MLE: '极大似然估计',
    CLT: '中心极限定理',
    LLN: '大数定律',
    IID: '独立同分布',
    ANOVA: '方差分析'
  },
  general_engineering: {}
};

// 全工科合法物理单位、无量纲准则数与标准工程变量代号保护集（绝不误删）
const PROTECTED_TECH_TOKENS = new Set([
  // 国际单位制与工程单位
  'mm', 'cm', 'dm', 'km', 'nm', 'um', 'ms', 'us', 'ns', 'min', 'hr',
  'pa', 'kpa', 'mpa', 'gpa', 'bar', 'atm',
  'kn', 'mn', 'kg', 'mg', 'mol', 'kmol',
  'hz', 'khz', 'mhz', 'ghz', 'db', 'rad', 'rpm',
  'mv', 'kv', 'ma', 'ka', 'mw', 'kw', 'gw', 'wh', 'kwh', 'kj', 'mj',
  'ohm', 'uf', 'pf', 'mh', 'uh', 'wb', 'kcal',
  // 无量纲准则数与工科常见下标变量代号
  're', 'nu', 'pr', 'bi', 'gr', 'fr', 'pe',
  'w0', 'we', 'wm', 'wf', 'wp', 'ws', 'wk', 'wh', 'rs', 'rg', 'ri',
  'f0', 'fc', 'fp', 'iz', 'ip', 'wz', 'kp', 'kv', 'ka', 'cv', 'cs',
  's0', 'sf', 'hw', 'hf', 'tp', 'ts', 'ess', 'fcr',
  // 常见标准数学/函数/工程专有缩略号与软件名（各学科通用保留，防止技术细节失真）
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan',
  'sinh', 'cosh', 'tanh', 'ln', 'log', 'exp', 'sqrt', 'max', 'min', 'lim', 'sup', 'inf',
  'grad', 'div', 'curl', 'det', 'rank', 'tr', 'diag', 'cov', 'var', 'cdf', 'pdf', 'pmf', 'mle', 'iid', 'mse', 'rmse', 'mae', 'anova', 'std', 'exp', 'ne',
  'pid', 'pwm', 'mosfet', 'igbt', 'bjt', 'cmos', 'ttl', 'adc', 'dac', 'pll', 'fpga', 'plc', 'fft', 'dft',
  'cpu', 'gpu', 'ram', 'rom', 'cache', 'tlb', 'dma', 'tcp', 'udp', 'http', 'https', 'ip', 'dns', 'arp', 'mac',
  'sql', 'acid', 'json', 'rest', 'api', 'rpc', 'mutex', 'epoll', 'simd', 'uart', 'spi', 'modbus', 'rtos',
  'cnn', 'rnn', 'lstm', 'gru', 'svm', 'pca', 'mlp', 'relu', 'softmax', 'adam',
  'cad', 'cam', 'cnc', 'fem', 'cfd', 'pvc', 'ptfe', 'xrd', 'sem', 'tem',
  'matlab', 'simulink', 'python', 'verilog', 'vhdl', 'ansys', 'linux', 'java', 'ieee', 'iso'
]);

// 双语课件/教材标题与句子中常残留的 2~3 字母英文虚词/介词/冠词（彻底消灭 "2-2 The of in" 与 "2-1 土壤含水量 in"）
const ENGLISH_PROSE_STOPWORDS = new Set([
  'the', 'of', 'in', 'on', 'at', 'to', 'for', 'by', 'with', 'from', 'into', 'onto', 'upon',
  'as', 'is', 'are', 'was', 'were', 'be', 'been', 'or', 'and', 'but', 'not', 'no', 'nor',
  'its', 'our', 'his', 'her', 'this', 'that', 'can', 'may', 'has', 'had', 'do', 'did',
  'an', 'via', 'per', 'out', 'off', 'up', 'so', 'if', 'yet', 'who', 'how', 'why', 'all', 'any'
]);

// 电子书库尾页英文水印/馆藏声明过滤正则（彻底拦截 Anna's Archive / DuXiu collection 尾页噪声）
const ARCHIVE_COLOPHON_LINE_RE =
  /anna'?s\s*archive|duxiu\s*collection|annas-archive\.org|z-library|libgen\.|document\s+generated\s+by\s+anna|images\s+have\s+been\s+losslessly\s+embedded/i;

// 预编译各学科正则表
const COMPILED_BY_DISCIPLINE = {};
for (const [discId, list] of Object.entries(DISCIPLINE_GLOSSARIES)) {
  const combined = [...list, ...SHARED_STEM_GLOSSARY].sort((a, b) => b[0].length - a[0].length);
  COMPILED_BY_DISCIPLINE[discId] = combined.map(([en, zh]) => ({
    re: new RegExp(`\\b${en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'),
    zh
  }));
}

/**
 * 动态生成面向当前工科专业的 System Prompt 语言与术语硬性规范（彻底杜绝跨学科串台）
 */
export function buildDisciplinePromptSpec(disciplineId = 'general_engineering') {
  const resolvedId =
    disciplineId === 'auto' || !ENGINEERING_DISCIPLINES[disciplineId]
      ? 'general_engineering'
      : disciplineId;
  const meta = getDisciplineMeta(resolvedId);

  const specificHints = {
    hydrology: '常用术语：下渗能力($f_0, f_c$)、蓄满/超渗产流、瞬时单位线、马斯京根演算、圣维南方程组、泥沙沉速与挟沙力。',
    mechanics_civil: '常用术语：正/切应力($\\sigma, \\tau$)、弯矩/剪力、挠度、屈曲、超静定、有效应力、固结、雷诺数、水头损失。',
    mechanical: '常用术语：机构自由度、四杆机构、渐开线齿轮、根切、滚动轴承寿命、公差与过盈/间隙配合。',
    electrical_control: '常用术语：基尔霍夫/戴维南定理、传递函数、劳斯/奈奎斯特判据、相角裕度、超调量、离散系统函数 $H(z)$。',
    computer_ai: '常用术语：时间/空间复杂度 $O(\\cdot)$、动态规划、死锁、虚拟内存、拥塞控制、过拟合、反向传播与正则化。',
    thermo_energy: '常用术语：焓/熵/㶲、绝热/定熵过程、朗肯/布雷顿循环、对流换热、努塞尔数 $Nu$、普朗特数 $Pr$。',
    chemical_materials: '常用术语：气液相平衡、精馏回流比、理论板、双膜理论、活化能、晶胞、位错、相图与奥氏体。',
    math_statistics: '常用术语：总体与简单随机样本、分布函数 $F(x)$、概率密度 $f(x)$、经验分布函数 $F_n(x)$、顺序统计量 $X_{(k)}$、$\\chi^2/t/F$ 抽样分布、参数估计、假设检验与回归分析。',
    general_engineering: '严格使用原文所属具体课程的国家规划教材标准中文专业术语。'
  };

  return `【学科与准确性硬约束】
1. 锁定学科：${meta.name}（参照 ${meta.textbookRef}）。${specificHints[resolvedId]}
2. 严禁跨科串台与凭空编造：100% 忠于提供原文，绝不引入无关学科概念、因子释义或原文未提及的定理数据。
3. 纯中文规范与公式零乱码：叙述用规范中文（禁中英混杂与冗余英文附注）；数学公式一律用合法 LaTeX（行内 \`$...$\`，JSON 中反斜杠双写如 \`\\\\frac\`、\`\\\\le\`、\`\\\\cdots\`），标准变量与国际单位准确保留。`;
}

/**
 * 学科感知的纯中文专业术语汉化与零乱码、零失真清洗函数
 * @param {string} input
 * @param {{ discipline?: string, contextText?: string }} [options]
 */
export function purifyEngineeringChinese(input, options = {}) {
  if (!input || typeof input !== 'string') return input || '';

  // 0. 先执行编码与字形级乱码净化，并直接剥离电子书尾页英文馆藏水印行
  let s = sanitizeGarbledText(input)
    .text.split('\n')
    .filter((line) => !ARCHIVE_COLOPHON_LINE_RE.test(line))
    .join('\n');
  if (!s.trim()) return '';

  const rawDisc = options.discipline || 'general_engineering';
  const resolvedDisc =
    rawDisc === 'auto'
      ? detectEngineeringDiscipline(options.contextText || s)
      : ENGINEERING_DISCIPLINES[rawDisc]
      ? rawDisc
      : 'general_engineering';

  const protectedSpans = [];
  const protect = (match) => {
    const idx = protectedSpans.length;
    protectedSpans.push(match);
    return `@@PROT_${idx}@@`;
  };

  // 1. 保护多文档来源头、书签锚点、分页锚点、LaTeX 公式、mhchem 化学方程、行内代码、复杂度符号 O(...) 与函数调用名 Φ(s)
  s = s.replace(/^===\s*文档[：:].+?===$/gm, protect);
  s = s.replace(/^===\s*书签([章节])[：:]\s*(.+?)\s*===$/gm, (_, kind, inner) =>
    protect(`=== 书签${kind}：${purifyEngineeringChinese(inner, options)} ===`)
  );
  s = s.replace(/^---\s*第\s*\d+\s*页\s*---$/gm, protect);
  s = s.replace(/\$\$[\s\S]*?\$\$/g, protect);
  s = s.replace(/\\\[[\s\S]*?\\\]/g, protect);
  s = s.replace(/\$[^\n$]+?\$/g, protect);
  s = s.replace(/\\\([^\n)]+?\\\)/g, protect);
  s = s.replace(/\\ce\{[^}\n]+\}/g, protect);
  s = s.replace(/`[^`\n]+?`/g, protect);
  s = s.replace(/\\[A-Za-z]{2,}(?:\{[^{}\n]*\})?/g, protect);
  s = s.replace(/\b[OΘΩ]\([A-Za-z0-9\s*^+\-logn]+\)/g, protect);
  // 保护工程牌号/型号与下标符号（如 Q235、Q345B、STM32F4、W0、I1、Q2、Fe2O3）
  s = s.replace(/\b[A-Za-z]{1,6}\d+[A-Za-z0-9\-_]*\b/g, protect);
  // 保护紧跟括号的数学/传递函数表达（如 Φ(s)、G(s)、H(jω)、arctan(ωT)、log10(x)）
  s = s.replace(/[A-Za-zα-ωΑ-ΩΔΦΨΩ]{1,7}\([A-Za-z0-9α-ωΑ-Ωωζστλ,.\s+\-*/^_']{1,28}\)/g, protect);

  // 2. 保护显式数学等式/不等式表达式（如 I-E>=D, G(s) = K / (Ts + 1), σ = M·y / I_z）
  s = s.replace(
    /[A-Za-zα-ωΑ-ΩΔΣΦψθστωηλ∂][A-Za-z0-9_'′^{}()[\]*/+\-·., \t∂α-ωΑ-ΩΔΣΦΨΩστωηλ]*?(?:>=|<=|!=|=|≤|≥|≈|∝|→|⇌|<|>)[A-Za-z0-9_'′^{}()[\]*/+\-·., \t∂α-ωΑ-ΩΔΣΦΨΩστωηλ%]+/g,
    (eq) => {
      const longWords = (eq.match(/[A-Za-z]{5,}/g) || []).filter(
        (w) => !PROTECTED_TECH_TOKENS.has(w.toLowerCase())
      );
      return longWords.length === 0 ? protect(eq) : eq;
    }
  );

  // 3. 保护带数值的各工科国际物理计量单位（力学 MPa/GPa/kN·m、电学 kHz/MHz/dB/mA/kW、热学 kJ/W/(m·K)、水文 mm/h 等）
  s = s.replace(
    /\b\d+(?:\.\d+)?(?:[ \t]*×[ \t]*10[⁻-]?\d+)?[ \t]*(?:mm\/h|cm\/s|m\/s²|m\/s|m\/h|m³\/s|km²|m²|m³|GPa|MPa|kPa|Pa|kN·m|N·m|kN|MN|GHz|MHz|kHz|Hz|dB|mV|kV|mA|kA|MW|kW|kWh|kJ|MJ|kcal|mol\/L|W\/\(m·K\)|W\/\(m²·K\)|J\/\(mol·K\)|J\/\(kg·K\)|rpm|rad\/s|mm|cm|km|kg|mg|ms|us|ns|h⁻¹|h²|h)\b/gi,
    protect
  );

  const hasUnprotectedEnglish = /\b(?!PROT_\d+\b)[A-Za-z]{2,}\b/.test(s);

  if (hasUnprotectedEnglish) {
    // 4. 清理“中文专业词（纯英文原词附注）”冗余双语括号，如“传递函数（Transfer Function）”->“传递函数”
    s = s.replace(
      /([\u4e00-\u9fff])[（(][ \t]*([A-Za-z][A-Za-z0-9 \t\-.,&/']{2,56})[ \t]*[)）]/g,
      (full, cjk, inner) => {
        const trimmedInner = inner.trim();
        if (PROTECTED_TECH_TOKENS.has(trimmedInner.toLowerCase())) return full;
        if (trimmedInner.length <= 3 && !/\s/.test(trimmedInner)) return full;
        return cjk;
      }
    );

    // 5. 仅执行【当前所属学科】专属缩写替换
    const acrMap = DISCIPLINE_ACRONYMS[resolvedDisc] || {};
    if (Object.keys(acrMap).length > 0) {
      s = s.replace(/\b([A-Z]{2,5})\b/g, (m, acr) => acrMap[acr] || m);
    }

    // 6. 仅执行【当前所属学科 + 通用数理工科】词条精准汉化
    const compiledList =
      COMPILED_BY_DISCIPLINE[resolvedDisc] || COMPILED_BY_DISCIPLINE.general_engineering;
    for (const { re, zh } of compiledList) {
      s = s.replace(re, zh);
    }

    // 7. 清理汉化后同行紧邻同义重复（支持长达 18 字的完整双语小节标题去重，严禁跨换行符 \n）
    s = s.replace(/([\u4e00-\u9fff]{2,18})[（(][ \t]*\1[ \t]*[)）]/g, '$1');
    s = s.replace(/([\u4e00-\u9fff]{2,18})[ \t]+\1/g, '$1');
    s = s.replace(/([\u4e00-\u9fff]{3,10})[ \t]+([\u4e00-\u9fff]{1,5}\1)/g, '$2');

    // 8. 若该段含中文（>= 2 个汉字），彻底清除残留的英文普通单词与 2~3 字母介词/冠词（如 "The of in"、"in"），同时 100% 保留单字母数学变量（I, E, D, P, Q, W）、全大写工程代号（PID, TCP, PE）与受保护符号
    const cjkCount = (s.match(/[\u4e00-\u9fff]/g) || []).length;
    if (cjkCount >= 2) {
      s = s.replace(/\b([A-Za-z]{2,})\b/g, (word) => {
        const low = word.toLowerCase();
        if (PROTECTED_TECH_TOKENS.has(low)) return word;
        if (/^PROT$/i.test(word)) return word;
        if (/^[A-Z0-9]{2,7}$/.test(word)) return word;
        if (ENGLISH_PROSE_STOPWORDS.has(low) || word.length >= 4) {
          return '';
        }
        return word;
      });
    }
  }

  // 9. 清理空括号、孤立连字符与多余同行空格
  s = s
    .replace(/[（(][ \t]*[,，/·\-—]?[ \t]*[)）]/g, '')
    .replace(/([\u4e00-\u9fff])[ \t]*-[ \t]*(?=[\u4e00-\u9fff])/g, '$1—')
    .replace(/[ \t]+-[ \t]+/g, ' ')
    .replace(/([\u4e00-\u9fff])[ \t]+(?=[\u4e00-\u9fff])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  // 10. 还原受保护的数学公式、复杂度、型号与物理单位
  s = s.replace(/@@PROT_(\d+)@@/g, (_, idx) => protectedSpans[Number(idx)] || '');

  return s;
}

/**
 * 递归净化工作台结构化载荷（按指定学科隔离，零跨专业污染，完整保护科学公式与因子符号）
 */
export function sanitizeEngineeringPayload(value, options = {}, keyName = '') {
  const skipKeys = new Set([
    'id',
    'docId',
    'chapterId',
    'nodeId',
    'secId',
    'chunkId',
    'type',
    'importance',
    'status',
    'provider',
    'providerId',
    'protocol',
    'model',
    'baseUrl',
    'apiKey',
    'discipline',
    'symbol',
    'unit',
    'formulaFactors',
    'pageSpan',
    'pageNumbers',
    'coverageReport'
  ]);
  if (skipKeys.has(keyName)) return value;

  if (typeof value === 'string') {
    return purifyEngineeringChinese(value, options);
  }
  if (Array.isArray(value)) {
    if (keyName === 'accept') return value;
    return value.map((item) => sanitizeEngineeringPayload(item, options, ''));
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = sanitizeEngineeringPayload(v, options, k);
    }
    return out;
  }
  return value;
}
