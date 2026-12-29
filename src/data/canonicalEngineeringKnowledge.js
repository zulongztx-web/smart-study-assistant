/**
 * 全工科核心专业课标准方程、分步数学推导、字母项量纲与整书章节知识图谱库
 * 覆盖学科：
 * 1. 水文学原理 / 工程水文学 / 河流动力学（泥沙运动力学） / 水力学
 * 2. 电气工程 / 电路 / 信号与系统 / 数字信号处理（DSP） / 自动控制原理
 * 3. 理论力学 / 材料力学 / 结构力学 / 土力学
 * 4. 机械原理 / 机械设计
 * 5. 工程热力学 / 传热学
 * 6. 化工原理 / 物理化学 / 材料科学基础
 * 7. 数据结构与算法 / 操作系统 / 计算机网络 / 机器学习
 */

export const CANONICAL_TOPIC_FORMULAS = [
  // ==================== 一、水文学原理与工程水文学 ====================
  {
    id: 'hydro_water_balance',
    disciplines: ['hydrology'],
    triggers: ['水量平衡', '水文循环', '闭合流域', '多年平均水量'],
    formula:
      '通用时段水量平衡：$P - R - E = \\Delta S$ ｜ 闭合流域多年平均水量平衡：$\\bar{P} = \\bar{R} + \\bar{E}$（$\\Delta \\bar{S} \\approx 0$） ｜ 多年平均径流系数：$\\bar{\\alpha} = \\frac{\\bar{R}}{\\bar{P}} = 1 - \\frac{\\bar{E}}{\\bar{P}}$',
    factors: [
      { symbol: 'P', name: '时段或多年平均流域降水量', unit: 'mm' },
      { symbol: 'R', name: '时段或多年平均流域总径流深', unit: 'mm' },
      { symbol: 'E', name: '时段或多年平均流域总蒸散发量', unit: 'mm' },
      { symbol: '\\Delta S', name: '流域蓄水变量（含土壤水、地下水与河槽蓄水变化）', unit: 'mm' },
      { symbol: '\\bar{\\alpha}', name: '多年平均径流系数（0 < α < 1）', unit: '无量纲' }
    ],
    derivationSteps: [
      '第一步（控制体设定）：以流域地面分水线铅垂投影面为侧界、植被冠层顶为上界、深层不透水层为下界建立三维闭合控制体；',
      '第二步（时段质量守恒）：时段 $\\Delta t$ 内进入控制体的降水量 $P$ 减去流出控制体的地表径流 $R_s$、地下径流 $R_g$、潜流交换 $Q_g$ 及蒸散发 $E$，必等于控制体蓄水增量 $\\Delta S$，即 $P - (R_s + R_g + Q_g) - E = \\Delta S$；',
      '第三步（闭合流域长系列简化）：当地表与地下分水线重合（$Q_g = 0$），并对长达 $n \\ge 30$ 年系列取算术平均，由于蓄水正负丰枯抵消 $\\frac{1}{n}\\sum \\Delta S_i \\to 0$，严格导出 $\\bar{P} = \\bar{R} + \\bar{E}$。'
    ],
    keyPrinciples: [
      '**水量平衡普遍适用性**：基于质量守恒定律，对任意闭合区域、任意计算时段均严格成立，是水文分析与产汇流建模的根本方程。',
      '**闭合流域条件**：仅当地表分水线与地下分水线完全重合（无跨流域地下水交换）且时段足够长（通常 $\\ge 30$ 年）时，蓄水变量均值 $\\Delta \\bar{S} \\to 0$，方可简化为 $\\bar{P} = \\bar{R} + \\bar{E}$。'
    ],
    mech: '太阳辐射能与地球重力共同驱动海陆大循环与陆地小循环；非闭合流域（如喀斯特岩溶区）计算水量平衡时必须额外计入地下潜流交换项。',
    trap: '切忌在短历时次洪或岩溶非闭合流域中直接令 $\\Delta S = 0$，次洪分析中包气带蓄水变化量往往占降雨量的相当比重。'
  },
  {
    id: 'hydro_areal_precip',
    disciplines: ['hydrology'],
    triggers: ['面雨量', '泰森多边形', '等雨量线', '算术平均法', '暴雨强度'],
    formula:
      '泰森多边形权重面雨量：$\\bar{P} = \\sum_{i=1}^{n} \\omega_i P_i = \\sum_{i=1}^{n} \\frac{f_i}{F} P_i$（$\\sum_{i=1}^{n}\\omega_i = 1$） ｜ 等雨量线法：$\\bar{P} = \\sum_{j=1}^{m} \\frac{\\Delta F_j}{F}\\,\\frac{P_j + P_{j+1}}{2}$',
    factors: [
      { symbol: '\\bar{P}', name: '流域平均降水量（面雨量）', unit: 'mm' },
      { symbol: 'P_i', name: '第 i 个雨量站实测同期雨量', unit: 'mm' },
      { symbol: 'f_i', name: '第 i 个雨量站泰森多边形代表面积', unit: 'km²' },
      { symbol: 'F', name: '流域总集水面积', unit: 'km²' },
      { symbol: '\\omega_i', name: '第 i 站面积权重系数（fi / F）', unit: '无量纲' }
    ],
    derivationSteps: [
      '第一步（三角网剖分）：将流域内外相邻雨量站连成不重叠的锐角三角形网（Delaunay 三角网）；',
      '第二步（垂直平分线构区）：作各三角形边的垂直平分线，交会围成包含唯一雨量站 $i$ 的泰森多边形，量算流域边界内各多边形面积 $f_i$；',
      '第三步（面积加权积分）：假定多边形内任一点雨量等于其中心站雨量 $P_i$，对全流域面积积分除以总面积 $F$，即得 $\\bar{P} = \\sum (f_i / F) P_i$。'
    ],
    keyPrinciples: [
      '**算术平均法适用条件**：仅适用于地形平坦、雨量站网分布均匀密集的流域。',
      '**泰森多边形法**：考虑了站网空间分布不均，站网固定则权重 $\\omega_i$ 恒定不变；但未计入山地高程对地形雨梯度的影响。',
      '**等雨量线图法**：精度最高，可充分反映地形走向对暴雨中心的控制，但每次暴雨均需重新勾绘等值线并量算面积。'
    ],
    mech: '点雨量随集水面积增大而衰减（点面折减关系），随降雨历时增长平均雨强按幂函数递减。',
    trap: '若有雨量站迁站或缺测，泰森多边形必须重新连三角网作垂直平分线重算权重，严禁直接扣除缺测站后按原权重相加！'
  },
  {
    id: 'hydro_soil_moisture',
    disciplines: ['hydrology'],
    triggers: ['土壤含水量', '土壤水分常数', '田间持水量', '凋萎系数', '土水势', '理查兹', '吸湿水', '毛管水'],
    formula:
      '含水率换算：$\\theta_v = \\frac{\\rho_d}{\\rho_w}\\theta_m$ ｜ 土层蓄水量：$W = 10\\,\\rho_d\\,\\theta_m\\,H$ ｜ 非饱和达西—理查兹方程：$q = -K(\\theta)\\frac{\\partial \\Phi}{\\partial z},\\; \\frac{\\partial \\theta}{\\partial t} = \\frac{\\partial}{\\partial z}\\left[D(\\theta)\\frac{\\partial \\theta}{\\partial z}\\right] - \\frac{\\partial K(\\theta)}{\\partial z}$',
    factors: [
      { symbol: '\\theta_m', name: '土壤质量（重量）含水率', unit: '%' },
      { symbol: '\\theta_v', name: '土壤体积含水率', unit: 'cm³/cm³ 或 %' },
      { symbol: '\\rho_d', name: '土壤干容重', unit: 'g/cm³' },
      { symbol: 'W_p, W_k, W_f, W_s', name: '凋萎系数、毛管断裂含水量、田间持水量、饱和含水量', unit: 'mm' },
      { symbol: '\\Phi', name: '土水总势（基质势 ψm + 重力势 ψg）', unit: 'cm 水柱' },
      { symbol: 'K(\\theta)', name: '非饱和土壤水力传导度', unit: 'mm/h' },
      { symbol: 'D(\\theta)', name: '非饱和土壤水扩散率（K(θ)·dψm/dθ）', unit: 'mm²/h' }
    ],
    derivationSteps: [
      '第一步（土水总势构成）：包气带非饱和土水总势主要由负值基质势 $\\psi_m(\\theta)$ 与垂向重力势 $-z$（以向下为正）叠加：$\\Phi = \\psi_m(\\theta) - z$；',
      '第二步（推广达西定律）：垂向水分通量 $q = -K(\\theta)\\frac{\\partial \\Phi}{\\partial z} = -K(\\theta)\\frac{\\partial \\psi_m}{\\partial z} + K(\\theta) = -D(\\theta)\\frac{\\partial \\theta}{\\partial z} + K(\\theta)$；',
      '第三步（联立连续性方程）：将通量代入垂向微元质量守恒式 $\\frac{\\partial \\theta}{\\partial t} + \\frac{\\partial q}{\\partial z} = 0$，即导出理查兹（Richards）非饱和土壤水运动偏微分方程。'
    ],
    keyPrinciples: [
      '**土壤水四种形态与受力**：吸湿水（分子引力）、薄膜水（分子引力，极缓慢移动）、毛管水（毛管弯月面力，植物吸收与蒸发主体）、重力水（超田间持水量后受重力自由下渗补给地下水）。',
      '**特征水分常数递进关系**：最大吸湿量 $W_h <$ 凋萎系数 $W_p <$ 毛管断裂含水量 $W_k <$ 田间持水量 $W_f <$ 饱和含水量 $W_s$；有效水容量为 $(W_f - W_p)$。',
      '**土水势驱动方向**：土壤水永远沿着**总土水势 $\\Phi$ 降低**的方向运动，未必总是从高含水率流向低含水率。'
    ],
    mech: '非饱和土壤中基质势 $\\psi_m < 0$（基质吸力 $S = -\\psi_m > 0$），土壤越干，基质吸力越大、非饱和导水率 $K(\\theta)$ 呈幂指数急剧衰减。',
    trap: '切勿将“田间持水量 $W_f$”等同于“饱和含水量 $W_s$”：田间持水量是悬着毛管水上限，大孔隙中仍为空气而非自由重力水！'
  },
  {
    id: 'hydro_vadose_redistribution',
    disciplines: ['hydrology'],
    triggers: ['再分配', '门槛', '包气带水分动态', '包气带土层对降雨', '缺水量'],
    formula:
      '上界面入渗：$I = P - R_s$ ｜ 包气带水量平衡：$W_e - W_0 = I - E - R_g$ ｜ 土层“门槛”再分配判据：当 $I - E < D$ 时 $R_g = 0$；当 $I - E \\ge D$ 时 $W_e = W_m,\\; R_g = (I - E) - D$（其中 $D = W_m - W_0$）',
    factors: [
      { symbol: 'P', name: '时段降水量（或灌溉水量）', unit: 'mm' },
      { symbol: 'I', name: '越过地表进入包气带的总入渗量（P - Rs）', unit: 'mm' },
      { symbol: 'E', name: '包气带时段蒸散发消耗量', unit: 'mm' },
      { symbol: 'R_s', name: '地表超渗或坡面产生的地面径流深', unit: 'mm' },
      { symbol: 'R_g', name: '越过包气带下界面补给潜水层的地下径流深', unit: 'mm' },
      { symbol: 'W_0, W_e', name: '降雨初、末时刻包气带土壤蓄水量', unit: 'mm' },
      { symbol: 'W_m', name: '包气带最大蓄水容量（对应田间持水量）', unit: 'mm' },
      { symbol: 'D', name: '雨前包气带土壤缺水量（Wm - W0，土层“门槛”）', unit: 'mm' }
    ],
    derivationSteps: [
      '第一步（地表第一次分配）：降水 $P$ 到达地面后，按地面下渗能力拆分为地面径流 $R_s$ 与进入包气带的入渗水量 $I = P - R_s$；',
      '第二步（包气带蓄水守恒）：对包气带土体列写时段水量平衡：$I - E - R_g = \\Delta W = W_e - W_0$，定义雨前缺水量门槛 $D = W_m - W_0$；',
      '第三步（阈值分段判别）：若净入渗 $I - E < D$，水分全部被毛管力悬着截留，故 $R_g = 0,\\; W_e = W_0 + I - E$；若 $I - E \\ge D$，土层蓄满至 $W_e = W_m$，超额重力水下渗形成地下径流 $R_g = (I - E) - D$。'
    ],
    keyPrinciples: [
      '**包气带水分增长与消退动态**：降水或灌溉入渗 $I$ 是包气带水分增长的主要来源；雨后水分一面向上供蒸散发 $E$ 消耗，一面向下再分配重分布。',
      '**包气带土层的“门槛”再分配作用**：缺水量 $D = W_m - W_0$ 构成蓄水阈值——当 $I - E < D$ 时 $R_g = 0$；当 $I - E \\ge D$ 时净入渗被分成补足缺水量 $D$ 与补给地下水 $R_g = (I - E) - D$ 两部分。'
    ],
    mech: '地面起第一次分配（截分地面径流 $R_s$ 与入渗 $I$），包气带土层通过田间持水量阈值起第二次再分配（截分土壤蓄水补充 $\\Delta W$ 与地下水补给 $R_g$）。',
    trap: '只要净入渗 $I - E$ 未跨过包气带缺水量门槛 $D$，即便入渗量 $I$ 较大也不会产生深层地下水径流 $R_g$！'
  },
  {
    id: 'hydro_infiltration',
    disciplines: ['hydrology'],
    triggers: ['下渗', '霍顿', '菲利普', '格林', '初渗率', '稳渗率', '湿润锋'],
    formula:
      '霍顿（Horton）公式：$f_p(t) = f_c + (f_0 - f_c)e^{-kt}$ ｜ 菲利普（Philip）公式：$f_p(t) = \\frac{1}{2} S t^{-1/2} + A$ ｜ 格林—安普特（Green-Ampt）公式：$f_p = K_s\\left(1 + \\frac{\\psi_f \\Delta \\theta}{F}\\right)$',
    factors: [
      { symbol: 'f_p', name: '充分供水条件下的包气带下渗能力', unit: 'mm/h' },
      { symbol: 'f_0, f_c', name: '霍顿初始最大下渗率与稳定下渗率', unit: 'mm/h' },
      { symbol: 'k', name: '霍顿下渗衰减指数系数', unit: 'h⁻¹' },
      { symbol: 'S', name: '菲利普吸渗率（表征毛管基质吸力贡献）', unit: 'mm·h⁻⁰·⁵' },
      { symbol: 'K_s', name: '饱和垂向水力传导度（渗透系数）', unit: 'mm/h' },
      { symbol: '\\psi_f', name: '湿润锋面平均毛管吸力水头', unit: 'mm' },
      { symbol: 'F', name: '累积下渗水量（F = Δθ·zf）', unit: 'mm' }
    ],
    derivationSteps: [
      '第一步（活塞式湿润锋概化）：设地表薄层积水，湿润锋深度为 $z_f$，锋面以上含水率由 $\\theta_0$ 突增至饱和 $\\theta_s$（$\\Delta\\theta = \\theta_s - \\theta_0$），累积下渗量 $F = z_f \\Delta\\theta$；',
      '第二步（湿润区达西定律）：对 $0 \\sim z_f$ 饱和层应用达西定律，总水头差为 $(z_f + \\psi_f)$，水力梯度 $J = \\frac{z_f + \\psi_f}{z_f}$，故 $f_p = K_s \\frac{z_f + \\psi_f}{z_f}$；',
      '第三步（消去锋深 $z_f$）：将 $z_f = F / \\Delta\\theta$ 代入上式，严格导出格林—安普特公式 $f_p = K_s\\left(1 + \\frac{\\psi_f \\Delta\\theta}{F}\\right)$。'
    ],
    keyPrinciples: [
      '**下渗三阶段物理过程**：① 渗润阶段（分子力吸附）；② 渗漏阶段（毛管力与重力共同驱动，下渗率快速递减）；③ 渗透阶段（土层饱水，仅受重力驱动趋于稳渗率 $f_c \\approx K_s$）。',
      '**实际下渗率控制判据**：当雨强 $i < f_p$ 时受供水控制 $f = i$；当 $i \\ge f_p$ 时受土壤下渗能力控制 $f = f_p$（超额雨强形成超渗地面径流）。'
    ],
    mech: '当降雨初期 $i < f_0$ 时，必须使用“累积下渗量相等”的压缩时间法反推等效下渗能力，不能直接代入自然钟表时间 $t$。',
    trap: '格林—安普特公式中 $f_p$ 是累积下渗量 $F$ 的函数而非时间 $t$ 的显式函数；霍顿公式仅在全程积水（$i \\ge f_p$）时才可直接对 $t$ 积分！'
  },
  {
    id: 'hydro_evaporation',
    disciplines: ['hydrology'],
    triggers: ['蒸散发', '水面蒸发', '土壤蒸发', '道尔顿', '折算系数', '三层蒸散发', '彭曼'],
    formula:
      '道尔顿定律：$E_0 = C(e_s - e_a)\\,f(u)$ ｜ 蒸发器折算：$E_{\\text{水}} = K_{\\text{器}} E_{\\text{器}}$ ｜ 三层蒸散发：$E = E_U + E_L + E_D,\\; E_L = (E_p - E_U)\\frac{W_L}{W_{LM}}$（当 $W_U + P < E_p$ 且 $W_L \\ge C \\cdot W_{LM}$）',
    factors: [
      { symbol: 'E_0, E_p', name: '水面蒸发量与流域蒸散发能力', unit: 'mm' },
      { symbol: 'e_s, e_a', name: '水面饱和水汽压与近地空气实际水汽压', unit: 'hPa' },
      { symbol: 'u', name: '近水面风速', unit: 'm/s' },
      { symbol: 'E_U, E_L, E_D', name: '上层、下层、深层土壤实际蒸散发量', unit: 'mm' },
      { symbol: 'W_U, W_L, W_{LM}', name: '上层蓄水量、下层蓄水量及下层蓄水容量', unit: 'mm' },
      { symbol: 'C', name: '深层蒸散发折算系数', unit: '无量纲' }
    ],
    derivationSteps: [
      '第一步（上层充分消耗）：当上层张力水与降雨之和充足（$W_U + P \\ge E_p$）时，$E_U = E_p,\\; E_L = E_D = 0$；',
      '第二步（下层湿度比折减）：当上层耗尽（$E_U = W_U + P < E_p$）仍有剩余蒸发需求 $(E_p - E_U)$ 时，若 $W_L \\ge C \\cdot W_{LM}$，下层按土壤相对含水比线性折减：$E_L = (E_p - E_U)\\frac{W_L}{W_{LM}},\\; E_D = 0$；',
      '第三步（极端干旱深层补给）：当 $W_L < C \\cdot W_{LM}$ 时，下层与深层共同供水，保证总消耗满足深根植被最低系数约束。'
    ],
    keyPrinciples: [
      '**土壤蒸发三阶段**：表土湿润定速阶段（恒等于 $E_p$）→ 土壤输水控制递减阶段（含水率低于毛管断裂含水量）→ 水汽扩散微弱阶段。',
      '**彭曼（Penman）综合公式思想**：联立冠层表面辐射能量平衡方程与空气动力学湍流扩散方程，巧妙消去难以实测的水面温度参数。'
    ],
    mech: '水面蒸发取决于水汽压差 $(e_s - e_a)$ 与风速湍流输运函数 $f(u)$；小型蒸发皿因器壁吸热与边际效应实测偏大，折算系数小于 1。',
    trap: '20 cm 小型蒸发皿折算系数（约 0.55~0.65）与 E601 型标准蒸发器折算系数（约 0.8~0.9）数值差异显著，切勿混用！'
  },
  {
    id: 'hydro_runoff_generation',
    disciplines: ['hydrology'],
    triggers: ['超渗产流', '蓄满产流', '变源面积', '新安江', '蓄水容量曲线', '前期影响雨量', '三水源'],
    formula:
      '超渗判据：$i(t) > f_p(t)$ ｜ 新安江蓄水容量曲线：$\\frac{f}{F} = 1 - \\left(1 - \\frac{W\'_m}{W\'_{mm}}\\right)^B,\\; W\'_{mm} = (1+B)W_m$ ｜ 局部蓄满（$A+PE < W\'_{mm}$）：$R = PE + W_0 - W_m + W_m\\left(1 - \\frac{A+PE}{W\'_{mm}}\\right)^{1+B}$ ｜ 全蓄满（$A+PE \\ge W\'_{mm}$）：$R = PE - (W_m - W_0)$',
    factors: [
      { symbol: 'PE', name: '扣除蒸散发后的时段净雨量（P - E）', unit: 'mm' },
      { symbol: 'W_m', name: '流域平均张力水蓄水容量', unit: 'mm' },
      { symbol: "W'_{mm}", name: '流域单点最大张力水蓄水容量', unit: 'mm' },
      { symbol: 'W_0, A', name: '初态流域平均蓄水量及对应分配曲线纵坐标', unit: 'mm' },
      { symbol: 'B', name: '张力水蓄水容量空间抛物线分配指数', unit: '无量纲' },
      { symbol: 'R', name: '次洪总产流深（地面 RS + 壤中 RI + 地下 RG）', unit: 'mm' }
    ],
    derivationSteps: [
      '第一步（全流域蓄水容量积分）：对分配曲线 $1 - f/F = (1 - W\'_m / W\'_{mm})^B$ 从 $0$ 到 $W\'_{mm}$ 积分：$W_m = \\int_0^{W\'_{mm}} (1 - f/F)\\,\\mathrm{d}W\'_m = \\frac{W\'_{mm}}{1+B}$，故 $W\'_{mm} = (1+B)W_m$；',
      '第二步（初态蓄水量 $W_0$ 与纵坐标 $A$ 换算）：对 $0 \\sim A$ 积分得 $W_0 = W_m\\left[1 - \\left(1 - \\frac{A}{W\'_{mm}}\\right)^{1+B}\\right]$；',
      '第三步（分段积分求总产流 $R$）：当 $A + PE < W\'_{mm}$ 时，新蓄水量 $W_1 = W_m\\left[1 - \\left(1 - \\frac{A+PE}{W\'_{mm}}\\right)^{1+B}\\right]$，由水量平衡 $R = PE - (W_1 - W_0)$ 直接导出局部蓄满公式；当 $A + PE \\ge W\'_{mm}$ 时 $W_1 = W_m$，故 $R = PE - (W_m - W_0)$。'
    ],
    keyPrinciples: [
      '**超渗与蓄满本质差异**：超渗受瞬时雨强与下渗率之差控制（干旱半干旱区主导）；蓄满受累积净雨与包气带缺水量控制（湿润区主导，三水源齐全）。',
      '**新安江产流铁律**：必须先判别 $(A + PE)$ 与 $W\'_{mm}$ 的大小关系，再分支选用局部蓄满或全流域蓄满方程！'
    ],
    mech: '变源面积理论揭示了河谷近岸土层浅率先蓄满，产流面积 $f/F$ 随降雨由河槽两侧向分水岭动态扩展的物理过程。',
    trap: '蓄满产流公式求得的 $R$ 是**总径流深**而非纯地面径流，后续必须经自由水蓄水库划分为地面、壤中、地下三水源！'
  },
  {
    id: 'hydro_saint_venant',
    disciplines: ['hydrology', 'mechanics_civil'],
    triggers: ['圣维南', '洪水波', '运动波', '扩散波', '动力波', '塞登', '绳套', '坦化'],
    formula:
      '连续方程：$\\frac{\\partial A}{\\partial t} + \\frac{\\partial Q}{\\partial x} = q_L$ ｜ 动量方程：$\\frac{1}{gA}\\frac{\\partial Q}{\\partial t} + \\frac{1}{gA}\\frac{\\partial (Q^2/A)}{\\partial x} + \\frac{\\partial h}{\\partial x} = S_0 - S_f$ ｜ 塞登波速：$c = \\frac{\\mathrm{d}Q}{\\mathrm{d}A} = \\frac{5}{3}v$ ｜ 绳套流量：$Q = Q_0\\sqrt{1 + \\frac{1}{S_0 c}\\frac{\\partial h}{\\partial t}}$',
    factors: [
      { symbol: 'A, Q', name: '过水断面面积与断面流量', unit: 'm², m³/s' },
      { symbol: 'h, v', name: '断面水深与断面平均流速', unit: 'm, m/s' },
      { symbol: 'S_0, S_f', name: '河底纵坡比降与摩阻比降', unit: '无量纲' },
      { symbol: '\\partial h / \\partial x', name: '水深沿程压力梯度项（控制洪峰坦化）', unit: '无量纲' },
      { symbol: 'c', name: '洪水波运动波速（恒大于断面平均流速 v）', unit: 'm/s' }
    ],
    derivationSteps: [
      '第一步（宽浅断面曼宁关系）：对宽浅明渠（水力半径 $R \\approx h$，$A = Bh$），曼宁流量 $Q = \\frac{1}{n} B h^{5/3} S_0^{1/2}$；',
      '第二步（塞登波速推导）：将 $Q$ 对断面面积 $A = Bh$ 求导：$c = \\frac{\\mathrm{d}Q}{\\mathrm{d}A} = \\frac{1}{B}\\frac{\\mathrm{d}Q}{\\mathrm{d}h} = \\frac{5}{3}\\left(\\frac{1}{n}h^{2/3}S_0^{1/2}\\right) = \\frac{5}{3}v$；',
      '第三步（附加比降与绳套导出）：忽略惯性项得扩散波比降 $S_f = S_0 - \\frac{\\partial h}{\\partial x} \\approx S_0 + \\frac{1}{c}\\frac{\\partial h}{\\partial t}$，代入 $Q / Q_0 = \\sqrt{S_f / S_0}$ 即得逆时针水位—流量绳套公式。'
    ],
    keyPrinciples: [
      '**三类洪水波简化**：运动波（$S_0 = S_f$，只平移不坦化）；扩散波（保留压力梯度项 $\\partial h/\\partial x$，模拟洪峰沿程坦化与回水）；动力波（五项全保留，适用于感潮与溃坝涌波）。',
      '**特征极值出现次序**：同一断面一场洪水依次出现：**最大水面比降 → 最大流速 $v_{\\max}$ → 最大流量 $Q_{\\max}$ → 最高洪水位 $Z_{\\max}$**。'
    ],
    mech: '涨水段 $\\partial h/\\partial t > 0$ 附加比降为正，流量大于同水位稳定流 $Q_0$；落水段相反，故在纵轴水位、横轴流量图上呈逆时针绳套。',
    trap: '运动波完全略去了压力梯度项 $\\partial h/\\partial x$，因此理论上绝无物理洪峰坦化（削峰）效应！'
  },
  {
    id: 'hydro_muskingum',
    disciplines: ['hydrology'],
    triggers: ['马斯京根', '槽蓄方程', '洪水演算', '特征河长', '水库调洪'],
    formula:
      '水量平衡：$\\frac{I_1 + I_2}{2}\\Delta t - \\frac{Q_1 + Q_2}{2}\\Delta t = W_2 - W_1$ ｜ 槽蓄方程：$W = K[xI + (1-x)Q]$ ｜ 递推演算：$Q_2 = C_0 I_2 + C_1 I_1 + C_2 Q_1$（$C_0 + C_1 + C_2 = 1$） ｜ 非负稳定区间：$2Kx \\le \\Delta t \\le 2K(1-x)$',
    factors: [
      { symbol: 'I_1, I_2', name: '演算时段初、末河段上断面入流流量', unit: 'm³/s' },
      { symbol: 'Q_1, Q_2', name: '演算时段初、末河段下断面出流流量', unit: 'm³/s' },
      { symbol: 'W', name: '河段总槽蓄水量（柱蓄 KQ + 楔蓄 Kx(I - Q)）', unit: 'm³' },
      { symbol: 'K', name: '槽蓄常数（近似等于河段洪水波传播历时）', unit: 'h' },
      { symbol: 'x', name: '流量比重因子（0 ≤ x ≤ 0.5）', unit: '无量纲' },
      { symbol: 'C_0, C_1, C_2', name: '马斯京根演算三系数（代数和恒等于 1）', unit: '无量纲' }
    ],
    derivationSteps: [
      '第一步（柱蓄与楔蓄合成）：河段总蓄水量由出口控制柱蓄 $W_p = KQ$ 与附加水面比降楔蓄 $W_w = Kx(I - Q)$ 叠加，整理得 $W = K[xI + (1-x)Q]$；',
      '第二步（差分联立消去槽蓄量）：将 $W_2 - W_1 = Kx(I_2 - I_1) + K(1-x)(Q_2 - Q_1)$ 代入时段梯形水量平衡方程，合并含 $Q_2$ 项于左端；',
      '第三步（导出三系数与稳定域）：令分母 $D_0 = K - Kx + 0.5\\Delta t$，解得 $C_0 = \\frac{0.5\\Delta t - Kx}{D_0},\\; C_1 = \\frac{0.5\\Delta t + Kx}{D_0},\\; C_2 = \\frac{K - Kx - 0.5\\Delta t}{D_0}$；令 $C_0 \\ge 0$ 且 $C_2 \\ge 0$ 即得 $2Kx \\le \\Delta t \\le 2K(1-x)$。'
    ],
    keyPrinciples: [
      '**比重因子 $x$ 的物理意义**：$x = 0$ 楔蓄为零，退化为单一线性水库（调蓄削峰最强）；$x = 0.5$ 入流出流等权，洪水波仅纯平移无削峰。'
    ],
    mech: '当长河段 $\\Delta t < 2Kx$ 导致 $C_0 < 0$ 时，应将河段划分为 $n$ 个特征子河段（每段 $K_i = K/n$）串联演算。',
    trap: '考场算出 $C_0, C_1, C_2$ 后必须立即核验代数和是否精确等于 $1$ 且各项非负！'
  },
  {
    id: 'hydro_unit_hydrograph',
    disciplines: ['hydrology'],
    triggers: ['单位线', '瞬时单位线', '纳什', '等流时线', 'S曲线', '流域汇流'],
    formula:
      '离散卷积：$Q_m = \\sum_{i=1}^{m} R_i\\,q_{m-i+1}$ ｜ S 曲线转换：$u(\\Delta t\', t) = \\frac{\\Delta t}{\\Delta t\'}[S(t) - S(t - \\Delta t\')]$ ｜ 纳什瞬时单位线：$u(t) = \\frac{1}{K\\Gamma(n)}\\left(\\frac{t}{K}\\right)^{n-1}e^{-t/K}$ ｜ 矩法：$M_{1Q} - M_{1I} = nK,\\; M_{2Q} - M_{2I} = nK^2,\\; t_p = (n-1)K$',
    factors: [
      { symbol: 'q_i, u(t)', name: '时段单位线纵坐标与瞬时单位线脉冲响应', unit: 'm³/(s·10mm) 或 h⁻¹' },
      { symbol: 'S(t)', name: '连续无休止单位净雨形成的 S 曲线流量', unit: 'm³/s' },
      { symbol: 'n', name: '纳什模型串联全同线性水库个数（形状参数）', unit: '无量纲' },
      { symbol: 'K', name: '单级线性水库蓄泄常数（尺度参数）', unit: 'h' },
      { symbol: 't_p', name: '瞬时单位线涨峰历时（峰现时间）', unit: 'h' }
    ],
    derivationSteps: [
      '第一步（单级线性水库脉冲响应）：单水库联立 $W = KQ$ 与 $\\frac{\\mathrm{d}W}{\\mathrm{d}t} = I - Q$，在单位脉冲 $\\delta(t)$ 激励下解得 $u_1(t) = \\frac{1}{K}e^{-t/K}$；',
      '第二步（$n$ 级串联卷积拉氏反演）：单级传递函数 $G_1(s) = \\frac{1}{1+Ks}$，$n$ 级串联得 $G_n(s) = \\frac{1}{(1+Ks)^n}$，拉普拉斯逆变换即得伽马分布瞬时单位线 $u(t)$；',
      '第三步（求导定峰现时间）：令 $\\frac{\\mathrm{d}u(t)}{\\mathrm{d}t} = 0$，由 $(n-1)t^{n-2}e^{-t/K} - \\frac{1}{K}t^{n-1}e^{-t/K} = 0$ 直接解得 $t_p = (n - 1)K$。'
    ],
    keyPrinciples: [
      '**谢尔曼单位线两大基本假定**：倍比假定（同历时净雨出流纵坐标与净雨深成正比，总历时不变）与叠加假定（不同时段部分出流代数相加）。',
      '**大暴雨非线性偏离修正**：特大暴雨时汇流速度加快，实测单位线表现为**洪峰偏高、峰现时间提前**。'
    ],
    mech: '纳什模型用双参数 $(n, K)$ 伽马分布统一刻画河网滞后与槽蓄坦化，消除了经验单位线对时段长 $\\Delta t$ 的依赖。',
    trap: 'S 曲线时段转换前乘比例因子必为**原时段与新时段之比 $\\Delta t / \\Delta t\'$**；二阶矩关系仅对绕形心的**二阶中心矩**成立！'
  },
  {
    id: 'hydro_frequency_design',
    disciplines: ['hydrology'],
    triggers: ['频率', '重现期', '皮尔逊', '变差系数', '偏态系数', '设计洪水', '推理公式', '年径流'],
    formula:
      '重现期：$T = \\frac{1}{P}$（防洪高值）或 $T = \\frac{1}{1-P}$（兴利枯水） ｜ 经验频率：$P_m = \\frac{m}{n+1}\\times 100\\%$ ｜ 皮尔逊Ⅲ型设计值：$X_P = \\bar{X}(1 + C_v \\Phi_P)$ ｜ 推理公式洪峰：$Q_m = 0.278\\,\\psi\\,i_\\tau\\,F$',
    factors: [
      { symbol: 'P, T', name: '设计频率与重现期', unit: '%, 年' },
      { symbol: 'm, n', name: '从大到小排位序号与实测样本容量', unit: '无量纲, 年' },
      { symbol: '\\bar{X}', name: '水文样本算术均值', unit: '同水文变量' },
      { symbol: 'C_v, C_s', name: '变差系数（离势系数）与偏态系数', unit: '无量纲' },
      { symbol: '\\Phi_P', name: '皮尔逊Ⅲ型离均系数（由 P 与 Cs 查表）', unit: '无量纲' }
    ],
    derivationSteps: [
      '第一步（三性审查与排位）：对样本完成可靠性、一致性、代表性审查后按由大到小排序，用期望公式 $P_m = m/(n+1)$ 点绘经验频率点据；',
      '第二步（矩法初估与目估适线）：由矩法初估 $\\bar{X}, C_v$，假定 $C_s/C_v$ 比值（洪水常取 $2\\sim 4$），在海森机率格纸上优选与中上部点群最贴合的 P-III 理论曲线；',
      '第三步（推求设计值）：由工程防洪标准确定设计频率 $P$，查离均系数表得 $\\Phi_P$，代入 $X_P = \\bar{X}(1 + C_v\\Phi_P)$ 算出设计值。'
    ],
    keyPrinciples: [
      '**统计参数图形效应**：$\\bar{X}$ 控制整体高低平移；$C_v$ 控制曲线斜率陡缓（$C_v$ 越大稀遇洪峰越偏大）；$C_s$ 控制两端弯曲度。'
    ],
    mech: '特大历史洪水加入样本构成不连序系列，须按考证期 $N$ 统一样本法或独立样本法修正经验频率，大幅提高稀遇段代表性。',
    trap: '枯水或供水保证率 $P = 95\\%$ 对应的重现期为 $T = \\frac{1}{1 - 0.95} = 20$ 年一遇，绝不可误套 $1/P$！'
  },
  {
    id: 'hydro_pearson_iii_density',
    disciplines: ['hydrology', 'math_statistics'],
    triggers: ['P-III', 'P-Ⅲ', 'P-3型', '皮尔逊Ⅲ', '皮尔逊III', '密度曲线的形状', '理论频率曲线', '离均系数', '模比系数', '适线法'],
    formula:
      'P-III 型概率密度：$f(x) = \\frac{\\beta^\\alpha}{\\Gamma(\\alpha)}(x - a_0)^{\\alpha - 1} e^{-\\beta(x - a_0)}\\;(x > a_0)$ ｜ 数字特征：$E(X) = a_0 + \\frac{\\alpha}{\\beta},\\; D(X) = \\sigma^2 = \\frac{\\alpha}{\\beta^2}$ ｜ 三参数与统计参数换算：$\\alpha = \\frac{4}{C_s^2},\\; \\beta = \\frac{2}{E(X)\\,C_v\\,C_s},\\; a_0 = E(X)\\left(1 - \\frac{2 C_v}{C_s}\\right)$ ｜ 水文非负约束：$C_s \\ge 2 C_v\\;(a_0 \\ge 0)$',
    factors: [
      { symbol: 'f(x)', name: 'P-III 型分布概率密度函数', unit: '概率密度' },
      { symbol: '\\alpha, \\beta, a_0', name: 'P-III 分布形状参数、尺度参数与位置（最小下限）参数', unit: '无量纲, 原量纲⁻¹, 同水文变量' },
      { symbol: 'E(X), \\sigma^2', name: '水文随机变量总体均值（数学期望）与总体方差', unit: '同水文变量, 平方量纲' },
      { symbol: 'C_v, C_s', name: '变差系数（离势系数 σ/EX）与偏态系数（2/√α）', unit: '无量纲' },
      { symbol: '\\Gamma(\\alpha)', name: '伽马函数（Γ(α) = ∫₀^∞ t^(α-1)e^(-t)dt）', unit: '无量纲' },
      { symbol: '\\Phi_p, K_p', name: '离均系数与模比系数（xp = EX·(1 + Cv·Φp) = EX·Kp）', unit: '无量纲' }
    ],
    derivationSteps: [
      '第一步（三阶矩联立求解三参数）：由三参数伽马分布积分性质得期望 $E(X) = a_0 + \\frac{\\alpha}{\\beta}$、方差 $D(X) = \\frac{\\alpha}{\\beta^2}$、三阶中心矩 $\\mu_3 = \\frac{2\\alpha}{\\beta^3}$；',
      '第二步（导出统计特征参数关系）：由偏态系数定义 $C_s = \\frac{\\mu_3}{[D(X)]^{3/2}} = \\frac{2}{\\sqrt{\\alpha}}$ 直接解得 $\\alpha = \\frac{4}{C_s^2}$；再联立 $C_v = \\frac{\\sqrt{D(X)}}{E(X)} = \\frac{\\sqrt{\\alpha}}{\\beta E(X)}$ 解得 $\\beta = \\frac{2}{E(X)\\,C_v\\,C_s}$ 与 $a_0 = E(X) - \\frac{\\alpha}{\\beta} = E(X)\\left(1 - \\frac{2 C_v}{C_s}\\right)$；',
      '第三步（水文物理非负约束与曲线形态判别）：因降水量、径流量等水文变量下限不能为负（$a_0 \\ge 0$），故必满足 $1 - \\frac{2 C_v}{C_s} \\ge 0 \\implies C_s \\ge 2 C_v$；当 $0 < \\alpha < 1$（$C_s > 2$）时 $x = a_0$ 为铅垂渐近线，当 $\\alpha > 1$（$C_s < 2$）时呈单峰不对称铃形曲线。'
    ],
    keyPrinciples: [
      '**水文变量参数合理域**：通常水文变量最小值 $a_0 \\ge 0$，要求偏态与变差系数满足 $C_s \\ge 2 C_v$；当 $a_0 = 0,\\; \\beta = 1/2,\\; \\alpha = n/2$ 时，P-III 型分布即退化为自由度为 $n$ 的 $\\chi^2(n)$ 分布。',
      '**密度曲线三种形状分区**：① $0 < \\alpha < 1$（$C_s > 2$）呈反转 J 形，$x = a_0$ 为渐近线；② $\\alpha = 1$（$C_s = 2$）退化为指数分布；③ $\\alpha > 1$（$C_s < 2$）呈正偏铃形，最符合多数年径流与暴雨统计规律。'
    ],
    mech: 'P-III 型分布通过引入非零下限位置参数 $a_0$ 与独立调节的偏态系数 $C_s$，精准刻画我国季风区水文要素“下有物理零界、上有稀遇特大极值”的显著正偏特性。',
    trap: '若盲目取 $C_s < 2 C_v$，将导致理论最小下限 $a_0 < 0$，在小概率枯水频率端可能算出违背物理意义的负径流或负雨量！'
  },

  {
    id: 'hydro_pumping_test_well_flow',
    disciplines: ['hydrology', 'mechanics_civil'],
    triggers: ['抽水试验', '裘布依', '泰斯', 'Theis', 'Dupuit', '影响半径', '水位降深', '导水系数', '稳定井流', '非稳定井流', '井流', '贮水系数'],
    formula:
      '承压完整井稳定流（裘布依）：$Q = \\frac{2\\pi K M (H - h_w)}{\\ln(R / r_w)} = \\frac{2\\pi T s_w}{\\ln(R / r_w)}$ ｜ 潜水完整井稳定流：$Q = \\frac{\\pi K (H^2 - h_w^2)}{\\ln(R / r_w)}$ ｜ 承压非稳定流（泰斯）：$s = \\frac{Q}{4\\pi T} W(u),\\; u = \\frac{r^2 S}{4 T t}$ ｜ 雅可布近似（$u < 0.01$）：$s = \\frac{2.3 Q}{4\\pi T} \\lg\\frac{2.25 T t}{r^2 S}$',
    factors: [
      { symbol: 'Q', name: '抽水井出水量（抽水流量）', unit: 'm³/d' },
      { symbol: 'K, T', name: '渗透系数与导水系数（T = KM）', unit: 'm/d, m²/d' },
      { symbol: 'M', name: '承压含水层厚度', unit: 'm' },
      { symbol: 'H, h_w', name: '含水层初始水位与抽水井内动水位', unit: 'm' },
      { symbol: 's, s_w', name: '观测孔水位降深与抽水井水位降深', unit: 'm' },
      { symbol: 'R, r, r_w', name: '抽水影响半径、观测孔径向距离与抽水井半径', unit: 'm' },
      { symbol: 'S', name: '含水层贮水系数（释水系数）', unit: '无量纲' },
      { symbol: 'W(u), u', name: '泰斯井函数及其自变量', unit: '无量纲' },
      { symbol: 't', name: '自抽水开始起算的时间', unit: 'd' }
    ],
    derivationSteps: [
      '第一步（径向达西流）：以井轴为中心取半径 $r$ 的圆柱过水断面，承压含水层中 $Q = 2\\pi r M K \\frac{dh}{dr}$；',
      '第二步（分离变量积分）：由 $r_w$ 积分到 $R$、$h_w$ 积分到 $H$，得 $Q = \\frac{2\\pi K M (H - h_w)}{\\ln(R / r_w)}$；潜水时过水厚度取 $h$，积分 $h\\,dh$ 得 $Q = \\frac{\\pi K (H^2 - h_w^2)}{\\ln(R / r_w)}$；',
      '第三步（非稳定流）：将径向连续性方程 $\\frac{\\partial^2 s}{\\partial r^2} + \\frac{1}{r}\\frac{\\partial s}{\\partial r} = \\frac{S}{T}\\frac{\\partial s}{\\partial t}$ 在无限承压含水层、定流量条件下求解，得泰斯公式 $s = \\frac{Q}{4\\pi T} W(u)$；当 $u < 0.01$ 时取级数前两项即得雅可布直线法公式。'
    ],
    keyPrinciples: [
      '**抽水试验资料分析**：稳定流试验用两个观测孔降深 $s_1, s_2$ 消去 $R$ 求 $K$：$K = \\frac{Q \\ln(r_2 / r_1)}{2\\pi M (s_1 - s_2)}$；非稳定流试验用配线法（$s$–$t$ 与 $W(u)$–$1/u$ 标准曲线）或雅可布直线法求 $T, S$。',
      '**适用前提**：均质各向同性、水平无限延伸含水层、完整井、达西流且抽水前水位水平；潜水降深较大时需作降深修正 $s\' = s - \\frac{s^2}{2H}$。'
    ],
    mech: '抽水使井周形成降落漏斗，地下水沿径向向井汇流；水力坡度随 $r$ 减小而增大，降深按对数规律向外衰减至影响半径处为零。',
    trap: '式中 $S$ 是贮水系数而非河流含沙量，$R$ 是抽水影响半径而非径流深；承压与潜水公式不可混用（潜水为 $H^2 - h_w^2$）。'
  },

  // ==================== 二、河流动力学与泥沙运动力学（覆盖武汉大学《河流动力学》全书） ====================
  {
    id: 'river_sediment_properties',
    disciplines: ['hydrology', 'mechanics_civil'],
    triggers: ['泥沙特性', '泥沙的物理性质', '粒径', '级配', '容重', '干容重', '孔隙率', '球度', '形状系数'],
    formula:
      '等容粒径：$d_n = \\sqrt[3]{\\frac{6V}{\\pi}}$ ｜ 浑水容重：$\\gamma_m = \\gamma + \\left(1 - \\frac{\\gamma}{\\gamma_s}\\right)S$ ｜ 淤积物干容重：$\\gamma\' = \\gamma_s(1 - p_0)$ ｜ 非均匀沙分选系数：$\\sigma_g = \\sqrt{\\frac{d_{84}}{d_{16}}}$',
    factors: [
      { symbol: 'd_n, d_{50}', name: '泥沙等容粒径与中值粒径（累计 50% 粒径）', unit: 'mm' },
      { symbol: '\\gamma_s, \\gamma', name: '泥沙颗粒容重（石英约 26.0 kN/m³）与清水容重', unit: 'kN/m³' },
      { symbol: '\\gamma_m, \\gamma\'', name: '含沙浑水容重与床沙淤积物干容重', unit: 'kN/m³' },
      { symbol: 'S', name: '单位体积浑水所含泥沙质量（含沙量）', unit: 'kg/m³' },
      { symbol: 'p_0', name: '床沙淤积物孔隙率（孔隙体积占总体积之比）', unit: '%' },
      { symbol: '\\sigma_g', name: '泥沙级配几何标准差（表征颗粒均匀程度）', unit: '无量纲' }
    ],
    derivationSteps: [
      '第一步（体积排替守恒）：设单位体积（$1\\;\\mathrm{m^3}$）浑水中含泥沙质量为 $S$，则泥沙固体占据体积 $V_s = \\frac{S}{\\rho_s} = \\frac{g S}{\\gamma_s}$，水体占据体积 $V_w = 1 - V_s$；',
      '第二步（浑水总重叠加）：单位体积浑水总重量 $\\gamma_m = \\gamma V_w + g S = \\gamma\\left(1 - \\frac{g S}{\\gamma_s}\\right) + g S$；若 $S$ 按重量含沙量计（$\\mathrm{kN/m^3}$），即得 $\\gamma_m = \\gamma + (1 - \\gamma/\\gamma_s)S$；',
      '第三步（淤积干容重导出）：单位床沙体积中固体颗粒体积占比为 $(1 - p_0)$，故干容重 $\\gamma\' = \\gamma_s(1 - p_0)$，是泥沙淤积体积与重量换算的核心桥梁。'
    ],
    keyPrinciples: [
      '**泥沙粒径分类标准**：卵石、砾石、粗中细沙、粉沙与粘土；其中粒径 $d < 0.01\\sim 0.03\\;\\mathrm{mm}$ 的细颗粒粘性沙表面比表面积巨大，电化学物理化学作用显著增强。',
      '**中值粒径 $d_{50}$ 与平均粒径 $d_m$**：级配曲线纵坐标 $50\\%$ 处对应 $d_{50}$；由 $\\sum \\Delta p_i d_i$ 加权求得平均粒径 $d_m$。'
    ],
    mech: '粗颗粒无粘性沙以重力作用为主，颗粒间相互独立；细颗粒粘性泥沙表面带有负电荷吸附水膜，决定其群体沉降与抗冲特性迥异于粗沙。',
    trap: '河床冲淤计算中由输沙重量差换算河床冲淤厚度 $\\Delta z_b$ 时，分母必须除以**淤积物干容重 $\\gamma\'$** 而绝不能除以泥沙颗粒容重 $\\gamma_s$！'
  },
  {
    id: 'river_settling_forms_and_velocity',
    disciplines: ['hydrology', 'mechanics_civil'],
    triggers: ['泥沙沉降', '沉降的不同形式', '泥沙的沉速', '泥沙沉速', '沉速公式', '斯托克斯', '自由沉降', '群体沉降', '干涉沉降', '絮凝', '张瑞瑾'],
    formula:
      '斯托克斯层流沉速（$Re_d < 1$）：$\\omega = \\frac{1}{18}\\frac{\\gamma_s - \\gamma}{\\gamma}\\frac{g d^2}{\\nu}$ ｜ 紊流区沉速（$Re_d > 1000$）：$\\omega = 1.04\\sqrt{\\frac{\\gamma_s - \\gamma}{\\gamma} g d}$ ｜ 武汉大学（张瑞瑾）通用公式：$\\omega = \\sqrt{\\left(13.95\\frac{\\nu}{d}\\right)^2 + 1.09\\frac{\\gamma_s - \\gamma}{\\gamma} g d} - 13.95\\frac{\\nu}{d}$ ｜ 浑水群体（干涉）沉速：$\\omega_m = \\omega_0 (1 - S_v)^m$',
    factors: [
      { symbol: '\\omega, \\omega_0', name: '泥沙颗粒清水单颗沉降速度（沉速）', unit: 'cm/s 或 m/s' },
      { symbol: '\\omega_m', name: '高含沙浑水中泥沙群体（干涉）沉速', unit: 'cm/s 或 m/s' },
      { symbol: 'd', name: '泥沙颗粒粒径', unit: 'mm 或 m' },
      { symbol: '\\gamma_s, \\gamma', name: '泥沙颗粒容重与清水容重（(γs-γ)/γ ≈ 1.65）', unit: 'kN/m³' },
      { symbol: '\\nu', name: '水流运动粘滞系数（受水温强烈控制）', unit: 'm²/s' },
      { symbol: 'C_D, Re_d', name: '绕流阻力系数与颗粒沉降雷诺数（ωd/ν）', unit: '无量纲' },
      { symbol: 'S_v', name: '浑水体积含沙比（群体沉降浓度因子）', unit: '无量纲' },
      { symbol: 'm', name: '群体沉降折减指数（随粒径由粗到细取 2.4 ~ 4.7）', unit: '无量纲' }
    ],
    derivationSteps: [
      '第一步（泥沙沉降三种物理形式界定）：① **单颗粒自由沉降**（低含沙清水中无粘性粗中沙互不干扰）；② **群体（干涉）沉降**（高含沙浑水中颗粒下沉排开水体产生向上反流、有效粘滞度增大并互相碰撞阻滞，使 $\\omega_m < \\omega_0$）；③ **絮凝沉降**（粒径 $d < 0.01\\sim 0.03\\;\\mathrm{mm}$ 的细粘粒在电解质阳离子压缩双电层作用下由范德华引力团聚成絮凝团，沉速成倍加快）；',
      '第二步（单颗匀速沉降受力平衡推导）：球形颗粒在静水中达匀速沉降时，水下有效重力 $G\' = \\frac{\\pi}{6}d^3(\\gamma_s - \\gamma)$ 与水流绕流总阻力 $F_D = C_D \\frac{\\pi d^2}{4}\\frac{\\rho \\omega^2}{2}$ 严格平衡，联立解得普适形式 $\\omega = \\sqrt{\\frac{4}{3 C_D}\\frac{\\gamma_s - \\gamma}{\\gamma} g d}$；',
      '第三步（三流态分区与张瑞瑾全区统一导出）：层流区（$Re_d = \\omega d/\\nu < 1$）以粘性表面摩擦阻力为主，$C_D = \\frac{24}{Re_d}$，代入消去 $C_D$ 导出斯托克斯平方律 $\\omega \\propto d^2 / \\nu$；紊流区（$Re_d > 1000$）以惯性压差尾涡阻力为主，$C_D \\approx 1.2$ 为常数，导出平方根律 $\\omega \\propto \\sqrt{d}$（与水温粘性无关）；武汉大学张瑞瑾将粘性阻力与惯性压差阻力线性叠加（$C_D = \\frac{24}{Re_d} + 1.2$），解关于 $\\omega$ 的一元二次方程取正根，即导出光滑跨越层流—过渡—紊流全区的张瑞瑾通用沉速公式！'
    ],
    keyPrinciples: [
      '**泥沙沉降三大形式核心判别**：低浓度粗沙表现为**单颗粒自由沉降**；高浓度浑水因水流上涌反流与有效粘度增大表现为沉速减缓的**群体（干涉）沉降** $\\omega_m = \\omega_0(1-S_v)^m$；河口咸淡水交汇或适宜电解质浓度下的细颗粒粘土粉沙表现为沉速骤增的**絮凝沉降**。',
      '**水温对不同粒径泥沙沉速的差异化效应**：水温升高使运动粘滞系数 $\\nu$ 显著减小——在层流区（细沙，$d < 0.1\\;\\mathrm{mm}$）$\\omega \\propto 1/\\nu$，沉速随水温升高显著加快；而在紊流区（卵砾粗沙，$d > 2\\;\\mathrm{mm}$）$\\omega$ 与 $\\nu$ 无关，几乎不受水温影响！',
      '**颗粒形状影响**：天然扁平或棱角泥沙形状系数 $\\theta < 1$，绕流分离增强、阻力系数 $C_D$ 大于同体积圆球，故天然沙沉速低于等容球体。'
    ],
    mech: '沉降雷诺数 $Re_d = \\omega d / \\nu$ 决定了颗粒表面边界层是否分离及尾迹涡旋强度，从而控制沉速由细沙的 $d^2$ 粘性控制律向粗沙的 $\\sqrt{d}$ 惯性控制律过渡。',
    trap: '高频必考陷阱：① 斯托克斯公式**仅适用于 $Re_d < 1$（石英沙约 $d < 0.08\\sim 0.1\\;\\mathrm{mm}$）**，对中粗沙盲目套用会算出远大于真实值的荒谬沉速！② 絮凝沉降使沉速**增大**，而高含沙群体干涉沉降使沉速**减小**，二者物理方向截然相反！'
  },
  {
    id: 'river_incipient_motion',
    disciplines: ['hydrology', 'mechanics_civil'],
    triggers: ['泥沙起动', '起动流速', '起动拖曳力', '起动切应力', '希尔兹', '沙莫夫', '止动流速'],
    formula:
      '希尔兹（Shields）起动判据：$\\Theta_c = \\frac{\\tau_c}{(\\gamma_s - \\gamma)d} = f(Re_*)$ ｜ 沙莫夫粗沙起动流速：$U_c = 1.14\\sqrt{\\frac{\\gamma_s - \\gamma}{\\gamma} g d}\\left(\\frac{h}{d}\\right)^{1/6}$ ｜ 武汉大学（张瑞瑾）粗细沙统一公式：$U_c = \\left(\\frac{h}{d}\\right)^{0.14}\\sqrt{17.6\\frac{\\gamma_s - \\gamma}{\\gamma} d + 0.000000605\\frac{10 + h}{d^{0.72}}}$',
    factors: [
      { symbol: '\\tau_c', name: '床面泥沙临界起动切应力（起动拖曳力）', unit: 'N/m² 或 Pa' },
      { symbol: '\\Theta_c', name: '希尔兹无量纲临界起动参数（粗沙粗糙区趋于常数 0.047~0.06）', unit: '无量纲' },
      { symbol: 'Re_*', name: '床面沙粒雷诺数（u*·d / ν）', unit: '无量纲' },
      { symbol: 'U_c', name: '泥沙临界起动垂线平均流速', unit: 'm/s' },
      { symbol: 'h, d', name: '水深与床沙粒径', unit: 'm' },
      { symbol: 'u_*', name: '摩阻流速（√(τ0/ρ) = √(ghJ)）', unit: 'm/s' }
    ],
    derivationSteps: [
      '第一步（床面单颗泥沙四力分析）：床面泥沙受水流顺流向正面推力 $F_D \\propto \\rho u_b^2 d^2$、垂向上举力 $F_L \\propto \\rho u_b^2 d^2$、水下有效重力 $G\' = \\frac{\\pi}{6}(\\gamma_s - \\gamma)d^3$，以及细颗粒间的薄膜水粘结力 $F_c \\propto \\gamma(10+h)d^{1.28}$；',
      '第二步（临界滚动/滑动极限力矩平衡）：绕下游支承接触点取力矩平衡 $(F_D a_1 + F_L a_2) = (G\' + F_c) a_3$，解出颗粒作用高度处临界点流速 $u_{bc}$；',
      '第三步（垂线对数/指数流速分布换算）：代入明渠指数流速分布 $\\frac{u_b}{U} \\propto \\left(\\frac{d}{h}\\right)^{1/7}$，将床面点流速换算为垂线平均流速 $U_c$，即导出同时涵盖粗沙重力控制项与细沙粘结力控制项的武汉大学张瑞瑾起动流速公式。'
    ],
    keyPrinciples: [
      '**起动流速随粒径变化的“U 形双分支曲线”规律**：中等细沙（$d \\approx 0.1\\sim 0.2\\;\\mathrm{mm}$）最易起动（$U_c$ 最小）；向粗沙端 $d$ 增大则水下自重 $G\'$ 增大，$U_c$ 随 $\\sqrt{d}$ 增大；向极细粘土端 $d$ 减小则颗粒间粘结力与层流底层掩蔽效应剧增，呈现**“愈细愈不易起动”**的反常上升分支！',
      '**起动流速大于止动流速**：颗粒一旦起动进入悬浮或跃移，粘结力消失且脱离床面掩蔽，故维持运动所需的止动流速约为起动流速的 $0.7\\sim 0.8$ 倍。'
    ],
    mech: '近底紊流猝发（扫掠与喷射）导致瞬时水流推力与上举力服从概率分布，因此泥沙起动具有随机性（常分为个别动、少量动、普遍动三级标准）。',
    trap: '计算细颗粒粘性淤泥起动流速时，严禁套用仅含重力项的沙莫夫公式，必须使用包含粘结水压力项 $(10+h)/d^{0.72}$ 的张瑞瑾公式或唐存本公式！'
  },
  {
    id: 'river_bedload_bedform',
    disciplines: ['hydrology', 'mechanics_civil'],
    triggers: ['沙波', '动床阻力', '推移质', '输沙率', '沙纹', '沙垄', '爱因斯坦', '迈耶'],
    formula:
      '动床阻力水力半径分割：$R = R\' + R\'\'$（或比降分割 $J = J\' + J\'\'$） ｜ 迈耶—彼得（Meyer-Peter）推移质公式：$\\Phi = 8(\\Theta\' - 0.047)^{3/2}$ ｜ 无量纲输沙强度：$\\Phi = \\frac{g_b}{\\gamma_s}\\sqrt{\\frac{\\gamma}{\\gamma_s - \\gamma}\\frac{1}{g d^3}}$',
    factors: [
      { symbol: "R', R''", name: '沙粒表面摩阻水力半径与沙波形态阻力水力半径', unit: 'm' },
      { symbol: 'g_b', name: '单宽推移质输沙率（干重或水下重）', unit: 'kg/(s·m) 或 N/(s·m)' },
      { symbol: '\\Phi', name: '爱因斯坦无量纲推移质输沙强度参数', unit: '无量纲' },
      { symbol: "\\Theta'", name: '仅扣除沙波阻力后的有效沙粒无量纲切应力', unit: '无量纲' }
    ],
    derivationSteps: [
      '第一步（动床总阻力二元分解）：冲积河床总剪应力 $\\tau_0 = \\gamma R J$ 由泥沙颗粒表面皮肤摩阻 $\\tau\' = \\gamma R\' J$（真正用于推动泥沙运动的有效切应力）与沙波背水面涡旋分离形态阻力 $\\tau\'\' = \\gamma R\'\' J$ 叠加而成；',
      '第二步（沙波演进序列）：随水流强度 $Fr$ 增大，床面依次经历：**静平床 → 沙纹 → 沙垄（阻力达峰值）→ 过渡冲平（动平床，形态阻力骤降）→ 驻波 → 逆行沙波**；',
      '第三步（有效切应力输沙计算）：先求沙粒有效切应力 $\\Theta\' = \\frac{\\gamma R\' J}{(\\gamma_s - \\gamma)d}$，扣除临界起动值 $0.047$ 后按 $3/2$ 次幂推求单宽推移质输沙率 $g_b$。'
    ],
    keyPrinciples: [
      '**低流态与高流态阻力突变**：低流态（$Fr < 1$，沙纹、沙垄）沙波顺流缓慢向下游移动，形态阻力 $R\'\'$ 占比可达总阻力的 $50\\%$ 以上；跨越过渡区进入高流态动平床时，沙垄被冲平，总糙率 $n$ 反而骤然减小、同流量下水位下降！'
    ],
    mech: '沙波迎水坡流线收缩流速加快而冲刷，越过波峰后流线分离形成回流漩滚而淤积，驱动沙垄整体向下游蠕移（逆行沙波则在急流驻波控制下向上游移动）。',
    trap: '计算动床推移质输沙率时，必须代入扣除沙波形态阻力后的**有效沙粒切应力 $\\tau\'$（或 $R\'$）**，若直接代入总水力半径 $R$ 会严重高估输沙率！'
  },
  {
    id: 'river_suspended_rouse_capacity',
    disciplines: ['hydrology', 'mechanics_civil'],
    triggers: ['悬移质', '含沙量垂线分布', '劳斯', '水流挟沙力', '挟沙力', '恢复饱和系数', '不平衡输沙', '扩散方程'],
    formula:
      '悬移质垂向平衡微分方程：$\\omega S + \\varepsilon_y \\frac{\\mathrm{d}S}{\\mathrm{d}y} = 0$ ｜ 劳斯（Rouse）含沙量分布：$\\frac{S}{S_a} = \\left(\\frac{h - y}{y}\\cdot\\frac{a}{h - a}\\right)^{z_*},\\; z_* = \\frac{\\omega}{\\kappa u_*}$ ｜ 武汉大学水流挟沙力：$S_* = k\\left(\\frac{U^3}{g R \\omega}\\right)^m$ ｜ 不平衡输沙方程：$\\frac{\\mathrm{d}(q S)}{\\mathrm{d}x} = -\\alpha \\omega (S - S_*)$',
    factors: [
      { symbol: 'S, S_a', name: '距床面高度 y 处含沙量与参考高度 a 处含沙量', unit: 'kg/m³' },
      { symbol: 'h, y', name: '断面水深与测点距河床底部的垂向高度', unit: 'm' },
      { symbol: '\\varepsilon_y', name: '泥沙垂向紊动扩散系数（抛物线分布 κu*y(1-y/h)）', unit: 'm²/s' },
      { symbol: 'z_*', name: '悬浮指标（劳斯数 ω/(κu*)，决定含沙量垂线均匀度）', unit: '无量纲' },
      { symbol: 'S_*', name: '水流挟沙力（特定水力泥沙条件下的饱和平衡含沙量）', unit: 'kg/m³' },
      { symbol: '\\alpha', name: '不平衡输沙恢复饱和系数', unit: '无量纲' }
    ],
    derivationSteps: [
      '第一步（沉降与紊动上举动态平衡）：恒定均匀流平衡输沙时，单位时间单位水平面积泥沙重力下沉通量 $\\omega S$ 与紊动脉动向上扩散通量 $-\\varepsilon_y \\frac{\\mathrm{d}S}{\\mathrm{d}y}$ 大小相等，即 $\\omega S + \\varepsilon_y \\frac{\\mathrm{d}S}{\\mathrm{d}y} = 0$；',
      '第二步（抛物线扩散系数代入）：由普朗特动量混合长与对数流速分布导出动量交换系数 $\\varepsilon_m = \\kappa u_* y (1 - y/h)$，令 $\\varepsilon_y \\approx \\varepsilon_m$，分离变量得 $\\frac{\\mathrm{d}S}{S} = -\\frac{\\omega}{\\kappa u_*}\\frac{h\\,\\mathrm{d}y}{y(h - y)} = -z_* \\left(\\frac{1}{y} + \\frac{1}{h - y}\\right)\\mathrm{d}y$；',
      '第三步（定积分导出劳斯公式与重力理论挟沙力）：从近底参考点 $(a, S_a)$ 积分至 $(y, S)$，即得劳斯公式；武汉大学张瑞瑾基于制紊假说与能量平衡，将综合无量纲水流强度参数 $\\frac{U^3}{g R \\omega}$ 关联平衡含沙量，导出工程应用最广的挟沙力公式 $S_* = k\\left(\\frac{U^3}{g R \\omega}\\right)^m$。'
    ],
    keyPrinciples: [
      '**悬浮指标 $z_* = \\omega / (\\kappa u_*)$ 的物理图景**：$z_*$ 越小（泥沙越细 $\\omega$ 小，或水流紊动越强 $u_*$ 大），垂线含沙量分布越**均匀**（冲泻质趋于上下一致）；$z_*$ 越大（粗沙），泥沙高度富集于近底河床附近。',
      '**冲淤判别铁律**：当来水实际含沙量 $S < S_*$（次饱和）时水流沿程冲刷河床；当 $S > S_*$（超饱和）时泥沙沿程落淤；当 $S = S_*$ 时河段输沙平衡不冲不淤。'
    ],
    mech: '高含沙水流会抑制水流紊动（使卡门常数 $\\kappa$ 减小）并因群体沉降减小 $\\omega$，产生“多来多排”的自调节输沙效应。',
    trap: '劳斯公式在河底 $y \\to 0$ 时给出 $S \\to \\infty$ 奇点，因此积分下限绝不能取 $y = 0$，必须取床面以上参考高度 $a$（如 $2d$ 或 $0.05h$）！'
  },
  {
    id: 'river_fluvial_evolution',
    disciplines: ['hydrology', 'mechanics_civil'],
    triggers: ['河床演变', '泥沙连续方程', '自动调整', '河相关系', '弯道环流', '分汊', '游荡', '造床流量'],
    formula:
      '河床变形（Exner）泥沙连续方程：$\\gamma\' \\frac{\\partial A_b}{\\partial t} + \\frac{\\partial Q_s}{\\partial x} = 0$（单宽形式：$\\gamma\' \\frac{\\partial z_b}{\\partial t} + \\frac{\\partial g_s}{\\partial x} = 0$） ｜ 河相系数：$\\zeta = \\frac{\\sqrt{B}}{h}$ ｜ 断面河相关系：$B = K_B Q^{\\alpha_1},\\; h = K_h Q^{\\alpha_2},\\; v = K_v Q^{\\alpha_3}$（$\\alpha_1 + \\alpha_2 + \\alpha_3 = 1$）',
    factors: [
      { symbol: 'z_b, A_b', name: '河床高程与冲淤断面面积', unit: 'm, m²' },
      { symbol: 'Q_s, g_s', name: '断面输沙率与单宽输沙率', unit: 'kg/s, kg/(s·m)' },
      { symbol: '\\gamma\'', name: '床沙淤积物干容重', unit: 'kg/m³ 或 kN/m³' },
      { symbol: '\\zeta', name: '断面宽深比河相系数（√B / h，越大河床越宽浅游荡）', unit: 'm⁻⁰·⁵' },
      { symbol: '\\xi', name: '来沙系数（S / Q，表征水沙搭配关系）', unit: 'kg·s/m⁶' }
    ],
    derivationSteps: [
      '第一步（河段泥沙质量守恒）：取微段 $\\Delta x$，时段 $\\Delta t$ 内进口输沙 $Q_s \\Delta t$ 与出口输沙 $(Q_s + \\frac{\\partial Q_s}{\\partial x}\\Delta x)\\Delta t$ 之差，必等于河床淤积重量增量 $\\gamma\' \\frac{\\partial A_b}{\\partial t}\\Delta x \\Delta t$，化简即得河床变形基本方程；',
      '第二步（弯道横向环流力平衡推导）：弯道水流表层流速 $u_{\\text{表}}$ 大，离心力 $\\frac{\\rho u_{\\text{表}}^2}{r}$ 大于横向水面比降压力梯度 $\\gamma J_r$，表层清水流向凹岸下潜淘刷；底层流速 $u_{\\text{底}}$ 小，离心力小于横向压力梯度，底层高含沙水流流向凸岸爬升落淤，形成“凹岸冲刷深槽、凸岸淤积边滩”的螺旋流演变格局。'
    ],
    keyPrinciples: [
      '**河床演变基本原理（钱宁—张瑞瑾）**：水流与河床相互作用——水流塑造河床，变化后的河床反过来改变水流结构，使河床朝着使来沙量与挟沙力相适应的动态平衡方向**自动调整**。',
      '**四种典型冲积河型**：顺直微弯型、弯曲（蜿蜒）型、分汊（江心洲）型、游荡（辫状）型；抗冲性越弱、来沙波动越大，河相系数 $\\zeta = \\sqrt{B}/h$ 越大。'
    ],
    mech: '造床流量是造床作用与多年输沙造床功乘积最大的特征流量（常接近平滩流量）。',
    trap: '弯道横向输沙切记方向：**表层流向凹岸、底层挟带推移质流向凸岸**，因此取水口应布置在弯道**凹岸**顶冲点稍偏下游处以实现“正面引水、侧面排沙”！'
  },

  // ==================== 三、数字信号处理（DSP）与信号与系统（彻底解决 6392.jpeg 问题） ====================
  {
    id: 'dsp_discrete_z_transform',
    disciplines: ['electrical_control', 'computer_ai'],
    triggers: ['离散时间信号', '差分方程', 'Z变换', '系统函数', '收敛域', '单位脉冲响应', '典型序列'],
    formula:
      '常系数线性差分方程：$\\sum_{k=0}^{N} a_k y(n-k) = \\sum_{m=0}^{M} b_m x(n-m)$（$a_0 = 1$） ｜ 双边 Z 变换：$X(z) = \\sum_{n=-\\infty}^{\\infty} x(n) z^{-n}$ ｜ Z 域系统函数：$H(z) = \\frac{Y(z)}{X(z)} = \\frac{\\sum_{m=0}^{M} b_m z^{-m}}{1 + \\sum_{k=1}^{N} a_k z^{-k}}$',
    factors: [
      { symbol: 'x(n), y(n)', name: '离散时间输入激励序列与输出响应序列', unit: '采样序列' },
      { symbol: 'h(n)', name: '线性移不变（LSI）系统单位脉冲响应序列', unit: '采样序列' },
      { symbol: 'H(z)', name: '离散系统函数（脉冲响应 h(n) 的 Z 变换）', unit: 'Z 域有理分式' },
      { symbol: 'a_k, b_m', name: '差分方程反馈极点系数与前馈零点系数', unit: '无量纲' },
      { symbol: 'z^{-1}', name: '单位延时算子（Z[x(n-1)] = z^{-1}X(z)）', unit: '延时算子' }
    ],
    derivationSteps: [
      '第一步（时域移位性质）：对松弛线性移不变系统差分方程 $y(n) + \\sum_{k=1}^{N} a_k y(n-k) = \\sum_{m=0}^{M} b_m x(n-m)$ 两端同时取双边 Z 变换，利用时移性质 $\\mathcal{Z}[y(n-k)] = z^{-k}Y(z)$；',
      '第二步（代数化求解系统函数）：整理得 $Y(z)\\left(1 + \\sum_{k=1}^{N} a_k z^{-k}\\right) = X(z)\\sum_{m=0}^{M} b_m z^{-m}$，两端相除即导出有理分式系统函数 $H(z) = \\frac{Y(z)}{X(z)}$；',
      '第三步（因果稳定极点判据）：因果系统收敛域（ROC）为最外层极点模外的圆外域 $|z| > \\max|p_k|$，而 BIBO 稳定要求收敛域包含单位圆 $|z| = 1$，联立导出**因果 LTI 系统稳定的充要条件是 $H(z)$ 全部极点严格位于 Z 平面单位圆内（$|p_k| < 1$）**。'
    ],
    keyPrinciples: [
      '**六种常用基本序列**：单位抽样序列 $\\delta(n)$、单位阶跃序列 $u(n)$、矩形序列 $R_N(n)$、实指数序列 $a^n u(n)$、复指数序列 $e^{j\\omega_0 n}$、正弦序列 $\\sin(\\omega_0 n)$；注意离散正弦序列仅当 $\\frac{2\\pi}{\\omega_0} = \\frac{N}{k}$ 为有理数时才是周期序列！',
      '**收敛域（ROC）与序列类型一一对应**：有限长序列收敛域为整平面（可能除去 $0$ 或 $\\infty$）；右边因果序列为圆外域 $|z| > R_x^-$；左边反因果序列为圆内域 $|z| < R_x^+$；双边序列为环形域。'
    ],
    mech: 'Z 平面单位圆 $z = e^{j\\omega}$ 上的 Z 变换即为序列的离散时间傅里叶变换（DTFT）$X(e^{j\\omega})$（前提是收敛域包含单位圆）。',
    trap: '两个完全不同的时域序列（如因果序列 $a^n u(n)$ 与反因果序列 $-a^n u(-n-1)$）具有完全相同的代数表达式 $X(z) = \\frac{1}{1 - a z^{-1}}$，因此**给出 Z 变换时绝不可漏写收敛域（ROC）**！'
  },
  {
    id: 'dsp_network_structures',
    disciplines: ['electrical_control', 'computer_ai'],
    triggers: ['网络结构', '信号流图', '基本运算', '方框图', '直接型', '级联型', '并联型', '转置', '梅森'],
    formula:
      '直接Ⅱ型（典范型）状态与输出方程：$w(n) = x(n) - \\sum_{k=1}^{N} a_k w(n-k),\\; y(n) = \\sum_{m=0}^{M} b_m w(n-m)$ ｜ Z 域流图节点关系：$W(z) = X(z) - \\sum_{k=1}^{N} a_k z^{-k} W(z),\\; Y(z) = \\sum_{m=0}^{M} b_m z^{-m} W(z)$ ｜ 级联型：$H(z) = A \\prod_{k=1}^{K} \\frac{1 + \\beta_{1k} z^{-1} + \\beta_{2k} z^{-2}}{1 + \\alpha_{1k} z^{-1} + \\alpha_{2k} z^{-2}}$',
    factors: [
      { symbol: 'w(n)', name: '直接Ⅱ型网络中心延时链中间状态序列', unit: '状态序列' },
      { symbol: 'x(n), y(n)', name: '网络输入采样序列与输出响应序列', unit: '采样序列' },
      { symbol: 'W(z)', name: '中间状态节点 w(n) 的 Z 变换（W(z) = X(z)/A(z)）', unit: 'Z 域信号' },
      { symbol: 'z^{-1}', name: '数字网络单位延时寄存器单元', unit: '延时单元' },
      { symbol: 'a_k, b_m', name: '反馈极点乘法器系数与前馈零点乘法器系数', unit: '无量纲' }
    ],
    derivationSteps: [
      '第一步（三种基本运算单元）：任何线性非移变数字网络均由**加法器**、**常数乘法器（标量支路增益）**和**单位延时器 $z^{-1}$** 三种基本运算构成，可用方框图或信号流图等效表示；',
      '第二步（直接Ⅰ型向直接Ⅱ型化简推导）：将 $H(z) = \\frac{B(z)}{A(z)} = H_1(z)H_2(z)$ 先实现全极点网络 $W(z) = \\frac{1}{1 + \\sum a_k z^{-k}}X(z)$，再实现全零点网络 $Y(z) = \\left(\\sum b_m z^{-m}\\right)W(z)$；合并共用中间延时支路，使延时单元（寄存器）个数由 $(N + M)$ 减半至 $\\max(N, M)$（典范结构）；',
      '第三步（转置定理解析）：将原信号流图所有支路方向反转、输入与输出互换、加法节点与分支节点互换，根据梅森（Mason）增益公式，转置前后系统函数 $H(z)$ 严格恒等（$H_1(z) = H_2(z) = H_3(z)$），但内部有限字长量化噪声、溢出特性与硬件复杂度截然不同！'
    ],
    keyPrinciples: [
      '**直接型、级联型与并联型工程优选准则**：高阶直接型对系数有限字长量化极其敏感（易导致极点漂移甚至失稳）；工程实现高阶 IIR 滤波器优先采用**二阶基本节（SOS）级联型或并联型**——级联型能独立精确控制每一对零极点，并联型运算速度最快且截断误差互不累积放大！',
      '**FIR 线性相位网络省乘法器特性**：利用单位脉冲响应对称性 $h(n) = \\pm h(N-1-n)$ 先相加再相乘，可将乘法器数量减少近一半。'
    ],
    mech: '不同网络结构虽对应同一外部系统函数 $H(z)$，但内部状态节点信号动态范围、乘法次数、存储单元数及定点舍入噪声传递函数均不同。',
    trap: '列写信号流图差分方程时务必核对反馈支路符号：若流图反馈支路增益标为 $-a_k$，则分母为 $1 + \\sum a_k z^{-k}$；若标为 $+a_k$，则分母为 $1 - \\sum a_k z^{-k}$，符号极易搞反！'
  },
  {
    id: 'dsp_dft_fft',
    disciplines: ['electrical_control', 'computer_ai'],
    triggers: ['DFT', '离散傅里叶', 'FFT', '快速傅里叶', '蝶形', '圆周卷积', '循环卷积', '频谱泄漏', '栅栏效应'],
    formula:
      'DFT 正逆变换：$X(k) = \\sum_{n=0}^{N-1} x(n) W_N^{kn},\\; x(n) = \\frac{1}{N}\\sum_{k=0}^{N-1} X(k) W_N^{-kn}$（$W_N = e^{-j\\frac{2\\pi}{N}}$） ｜ 基-2 DIT-FFT 蝶形单元：$X(k) = X_1(k) + W_N^k X_2(k),\\; X(k + \\tfrac{N}{2}) = X_1(k) - W_N^k X_2(k)$ ｜ 线性卷积不混叠条件：$L \\ge N_1 + N_2 - 1$',
    factors: [
      { symbol: 'N', name: 'DFT / FFT 变换区间长度（基-2 要求 N = 2^M）', unit: '点' },
      { symbol: 'W_N', name: '旋转因子（exp(-j2π/N)，具周期性、对称性、可约性）', unit: '单位模复数' },
      { symbol: 'X(k)', name: '第 k 根离散谱线复数幅值（对应频率 fk = k·fs/N）', unit: '复数' },
      { symbol: '\\Delta f', name: '物理频率分辨率（fs / N = 1 / Tp，仅取决于有效观测时长 Tp）', unit: 'Hz' }
    ],
    derivationSteps: [
      '第一步（旋转因子三大核心性质）：对称性 $W_N^{k + N/2} = -W_N^k$，周期性 $W_N^{k + N} = W_N^k$，可约性 $W_N^{2kn} = W_{N/2}^{kn}$；',
      '第二步（奇偶抽取分治推导）：将 $N = 2^M$ 点序列按 $n = 2r$（偶）与 $n = 2r+1$（奇）拆分为两个 $N/2$ 点 DFT：$X(k) = \\sum_{r=0}^{N/2-1} x(2r)W_{N/2}^{kr} + W_N^k \\sum_{r=0}^{N/2-1} x(2r+1)W_{N/2}^{kr} = X_1(k) + W_N^k X_2(k)$；利用 $W_N^{k+N/2} = -W_N^k$ 直接得到后半段 $X(k+N/2) = X_1(k) - W_N^k X_2(k)$；',
      '第三步（复杂度量级跨越）：递归分解 $\\log_2 N$ 级，每级含 $N/2$ 个蝶形，复数乘法次数由直接 DFT 的 $N^2$ 骤降至 $\\frac{N}{2}\\log_2 N$（例如 $N = 1024$ 时运算量降低约 $200$ 倍！）。'
    ],
    keyPrinciples: [
      '**用 DFT 计算线性卷积条件**：长为 $N_1$ 与 $N_2$ 的序列作 $L$ 点圆周卷积，当且仅当补零长度 **$L \\ge N_1 + N_2 - 1$** 时，圆周卷积严格等于线性卷积！',
      '**补零与频率分辨率辨析**：时域末尾补零（Zero-Padding）只能加密频谱采样点、改善**栅栏效应**（提高计算分辨率），**绝不能提高真实物理频率分辨率 $\\Delta f = 1 / T_p$**！'
    ],
    mech: '有限长截断等价于乘以矩形窗，频域卷积 $\\text{sinc}$ 函数旁瓣引发频谱泄漏，可通过加汉宁窗/海明窗压低旁瓣（代价是主瓣展宽）。',
    trap: '考场高频必考陷阱：误认为“时域补零能提高区分两个相近正弦频率的物理分辨率”——区分两个相近频率唯一有效的办法是**延长真实有效信号采集时长 $T_p$**！'
  },
  {
    id: 'dsp_iir_fir_filter',
    disciplines: ['electrical_control', 'computer_ai'],
    triggers: ['IIR', 'FIR', '双线性变换', '脉冲响应不变', '线性相位', '窗函数', '数字滤波器设计', '频率畸变'],
    formula:
      '脉冲响应不变法：$s_k \\to z_k = e^{s_k T}$ ｜ 双线性变换映射：$s = \\frac{2}{T}\\frac{1 - z^{-1}}{1 + z^{-1}}$ ｜ 模拟频率预畸变：$\\Omega = \\frac{2}{T}\\tan\\left(\\frac{\\omega}{2}\\right)$ ｜ FIR 线性相位对称条件：$h(n) = \\pm h(N - 1 - n),\\; \\tau_g = \\frac{N - 1}{2}$',
    factors: [
      { symbol: 'T', name: '采样周期（1 / fs）', unit: 's' },
      { symbol: '\\Omega, \\omega', name: '模拟角频率与数字角频率', unit: 'rad/s, rad' },
      { symbol: 'N', name: 'FIR 滤波器阶数（抽头长度）', unit: '点' },
      { symbol: '\\tau_g', name: '严格线性相位 FIR 滤波器的恒定群延时', unit: '采样周期' }
    ],
    derivationSteps: [
      '第一步（脉冲响应不变法混叠局限）：令 $h(n) = T h_a(nT)$，频域呈周期延拓 $H(e^{j\\omega}) = \\sum_k H_a\\left(j\\frac{\\omega + 2\\pi k}{T}\\right)$，故存在频谱混叠，**绝对不能用于设计高通或带阻滤波器**；',
      '第二步（双线性变换单值无混叠映射）：利用梯形数值积分导出 $s = \\frac{2}{T}\\frac{1-z^{-1}}{1+z^{-1}}$，将整个虚轴 $s = j\\Omega \\in (-\\infty, +\\infty)$ 单值压缩映射至单位圆一周 $z = e^{j\\omega},\\; \\omega \\in (-\\pi, \\pi)$，彻底消除了频谱混叠；',
      '第三步（预畸变补偿）：将 $z = e^{j\\omega}$ 代入双线性映射得 $j\\Omega = \\frac{2}{T}\\frac{1 - e^{-j\\omega}}{1 + e^{-j\\omega}} = j\\frac{2}{T}\\tan(\\omega/2)$，设计前须将数字边界频率预畸变为 $\\Omega_c = \\frac{2}{T}\\tan(\\omega_c / 2)$ 以精确对齐截止点。'
    ],
    keyPrinciples: [
      '**IIR 与 FIR 全方位对比**：IIR 含反馈极点，用较低阶数即可获得陡峭过渡带，但相位非线性且需判稳；FIR 为全零点非递归结构，永远无条件稳定，满足偶/奇对称即可实现**严格线性相位**（无波形失真）。',
      '**窗函数过渡带与阻带衰减矛盾**：增大窗长 $N$ 可缩窄过渡带宽（$\\Delta\\omega \\propto 1/N$），但**最小阻带衰减仅由窗函数类型（旁瓣相对高度）决定，与窗长 $N$ 无关**！'
    ],
    mech: '吉布斯（Gibbs）效应源于理想砖墙滤波器不连续点经有限窗截断产生的过冲振荡，改用凯泽（Kaiser）窗可通过参数 $\\beta$ 灵活折中主瓣宽度与旁瓣衰减。',
    trap: '窗函数法设计 FIR 时，若阻带衰减不达标，**盲目增加滤波器长度 $N$ 毫无作用**，必须更换旁瓣更低的窗函数（如矩形窗 → 汉宁窗 → 海明窗 → 布莱克曼窗）！'
  },

  // ==================== 四、自动控制原理与电路理论 ====================
  {
    id: 'ctrl_second_order',
    disciplines: ['electrical_control'],
    triggers: ['二阶系统', '超调量', '阻尼比', '自然频率', '调节时间', '峰值时间'],
    formula:
      '标准闭环传递函数：$\\Phi(s) = \\frac{\\omega_n^2}{s^2 + 2\\zeta\\omega_n s + \\omega_n^2}$ ｜ 超调量：$\\sigma\\% = e^{-\\pi\\zeta / \\sqrt{1-\\zeta^2}}\\times 100\\%$ ｜ 峰值时间：$t_p = \\frac{\\pi}{\\omega_n\\sqrt{1-\\zeta^2}}$ ｜ 调节时间：$t_s(\\pm 2\\%) \\approx \\frac{4}{\\zeta\\omega_n}$',
    factors: [
      { symbol: '\\Phi(s)', name: '系统闭环传递函数', unit: '复频域算子' },
      { symbol: '\\zeta', name: '系统无量纲阻尼比（欠阻尼 0 < ζ < 1）', unit: '无量纲' },
      { symbol: '\\omega_n, \\omega_d', name: '无阻尼自然频率与阻尼振荡频率（ωn√(1-ζ²)）', unit: 'rad/s' },
      { symbol: '\\sigma\\%', name: '阶跃响应最大百分比超调量', unit: '%' },
      { symbol: 't_p, t_s', name: '峰值时间与调节时间', unit: 's' }
    ],
    derivationSteps: [
      '第一步（求特征极点与拉氏反变换）：欠阻尼 $0 < \\zeta < 1$ 时极点为 $s_{1,2} = -\\zeta\\omega_n \\pm j\\omega_d$，单位阶跃响应 $h(t) = 1 - \\frac{e^{-\\zeta\\omega_n t}}{\\sqrt{1-\\zeta^2}}\\sin(\\omega_d t + \\beta)$（$\\cos\\beta = \\zeta$）；',
      '第二步（求导定峰值时刻与超调量）：令 $\\frac{\\mathrm{d}h(t)}{\\mathrm{d}t} = 0$ 得 $\\sin(\\omega_d t) = 0$，取第一正根得 $t_p = \\frac{\\pi}{\\omega_d}$，代回 $h(t_p) - 1$ 即导出 $\\sigma\\% = e^{-\\pi\\zeta / \\sqrt{1-\\zeta^2}}\\times 100\\%$；',
      '第三步（包络线定调节时间）：令衰减包络线 $\\frac{e^{-\\zeta\\omega_n t_s}}{\\sqrt{1-\\zeta^2}} = 0.02$（或 $0.05$），近似解得 $t_s \\approx \\frac{4}{\\zeta\\omega_n}$（或 $\\frac{3}{\\zeta\\omega_n}$）。'
    ],
    keyPrinciples: [
      '**极点位置与时域品质几何映射**：超调量 $\\sigma\\%$ 仅由阻尼角 $\\beta = \\arccos\\zeta$ 唯一决定；调节时间 $t_s$ 由闭环极点实部离虚轴距离 $\\zeta\\omega_n$ 决定。'
    ],
    mech: '最佳工程阻尼比 $\\zeta = 0.707$ 时兼顾快速性与平稳性（超调量约 $4.3\\%$）。',
    trap: '若闭环传递函数分子含有比例微分零点 $(1 + \\tau s)$，实际超调量会显著大于标准无零点二阶系统公式计算值！'
  },
  {
    id: 'ctrl_routh_steady_error',
    disciplines: ['electrical_control'],
    triggers: ['劳斯判据', '稳态误差', '静态误差系数', '特征方程', '奈奎斯特判据', '相位裕度'],
    formula:
      '稳态误差终值定理：$e_{ss} = \\lim_{s \\to 0} \\frac{s R(s)}{1 + G(s)H(s)}$ ｜ 静态误差系数：$K_p = \\lim_{s\\to 0}G(s)H(s),\\; K_v = \\lim_{s\\to 0}sG(s)H(s),\\; K_a = \\lim_{s\\to 0}s^2G(s)H(s)$ ｜ 奈奎斯特判据：$Z = P - 2(N_+ - N_-)$',
    factors: [
      { symbol: 'e_{ss}', name: '闭环系统稳态误差', unit: '与输入同量纲' },
      { symbol: 'K_p, K_v, K_a', name: '静态位置、速度、加速度误差系数', unit: '无量纲, s⁻¹, s⁻²' },
      { symbol: 'Z, P', name: '闭环与开环位于右半 s 平面的不稳定极点数', unit: '个' },
      { symbol: '\\gamma', name: '相位裕度（180° + φ(ωc)）', unit: '(°)' }
    ],
    derivationSteps: [
      '第一步（判稳前置）：列写闭环特征多项式 $D(s) = 0$ 的劳斯表，确认第一列元素全部严格同号且非零（闭环稳定 $Z = 0$）；',
      '第二步（拉普拉斯终值定理适用）：由误差传递函数 $\\Phi_e(s) = \\frac{1}{1 + G(s)H(s)}$，因为 $s E(s)$ 极点全在左半平面，应用终值定理 $e_{ss} = \\lim_{s\\to 0} s \\Phi_e(s) R(s)$ 分别代入阶跃 $1/s$、斜坡 $1/s^2$、抛物线 $1/s^3$ 导出三类误差公式。'
    ],
    keyPrinciples: [
      '**劳斯表全零行与首元为零处理**：单元素为零用无穷小正数 $\\varepsilon$ 代换；全零行表明存在关于原点对称的特征根（如纯虚根等幅振荡），须对上一行辅助多项式求导继续建表。'
    ],
    mech: '开环串联积分环节数 $v$（系统型别）越高，消除稳态误差阶次越高，但每增加一级积分引入 $-90^\\circ$ 相移降低稳定裕度。',
    trap: '求稳态误差第一步永远是**先用劳斯判据确认闭环稳定**！若闭环发散，拉氏终值定理不成立，$e_{ss}$ 不存在！'
  },
  {
    id: 'elec_circuit_thevenin_phasor',
    disciplines: ['electrical_control'],
    triggers: ['基尔霍夫', '戴维南', '诺顿', '相量', '最大功率传输', '有功功率', '功率因数', '谐振'],
    formula:
      '戴维南等效与最大功率传输：$Z_L = Z_{\\text{eq}}^* \\Rightarrow P_{\\max} = \\frac{U_{\\text{oc}}^2}{4 R_{\\text{eq}}}$ ｜ 正弦稳态复功率：$\\tilde{S} = \\dot{U}\\dot{I}^* = P + jQ = U I \\cos\\varphi + j U I \\sin\\varphi$ ｜ 串联谐振频率：$\\omega_0 = \\frac{1}{\\sqrt{LC}},\\; Q_0 = \\frac{\\omega_0 L}{R}$',
    factors: [
      { symbol: 'U_{\\text{oc}}, Z_{\\text{eq}}', name: '端口开路电压与戴维南等效内阻抗（Req + jXeq）', unit: 'V, Ω' },
      { symbol: 'P, Q', name: '有功功率与无功功率', unit: 'W, var' },
      { symbol: '\\cos\\varphi', name: '端口功率因数', unit: '无量纲' },
      { symbol: '\\omega_0, Q_0', name: '谐振角频率与回路品质因数', unit: 'rad/s, 无量纲' }
    ],
    derivationSteps: [
      '第一步（二端网络等效）：断开负载 $Z_L = R_L + jX_L$，求端口开路电压相量 $\\dot{U}_{\\text{oc}}$；将内部独立源置零（电压源短路、电流源开路），求入端等效阻抗 $Z_{\\text{eq}} = R_{\\text{eq}} + jX_{\\text{eq}}$；',
      '第二步（共轭匹配求极值）：负载有功功率 $P_L = \\frac{U_{\\text{oc}}^2 R_L}{(R_{\\text{eq}} + R_L)^2 + (X_{\\text{eq}} + X_L)^2}$，先令 $X_L = -X_{\\text{eq}}$ 抵消电抗，再令 $\\frac{\\partial P_L}{\\partial R_L} = 0$ 得 $R_L = R_{\\text{eq}}$，即共轭匹配 $Z_L = Z_{\\text{eq}}^*$ 时获最大功率 $\\frac{U_{\\text{oc}}^2}{4 R_{\\text{eq}}}$。'
    ],
    keyPrinciples: [
      '**并联电容提高功率因数规律**：感性负载并联电容后，负载支路电流与有功功率 $P$ 完全不变，仅减小线路总电流有效值与无功交换。'
    ],
    mech: 'RLC 串联谐振时感抗与容抗精确抵消，回路呈纯阻性且总电流最大，电感与电容两端电压为电源电压的 $Q_0$ 倍（电压谐振）。',
    trap: '若负载为纯电阻 $R_L$（模匹配而非共轭匹配），最大功率条件是 $R_L = |Z_{\\text{eq}}| = \\sqrt{R_{\\text{eq}}^2 + X_{\\text{eq}}^2}$，切勿与共轭匹配混淆！'
  },

  // ==================== 五、工程力学、水力学与岩土力学 ====================
  {
    id: 'hydraulics_hydrostatics_pressure',
    disciplines: ['mechanics_civil', 'hydrology'],
    triggers: ['静水压强', '水静力学', '等压面', '静水总压力', '压力体', '压心', '测压管高度'],
    formula:
      '水静力学基本方程：$z + \\frac{p}{\\gamma} = \\text{const},\\; p = p_0 + \\gamma h$ ｜ 平面壁静水总压力与压心：$P = p_c A = \\gamma h_c A,\\; y_D = y_C + \\frac{I_C}{y_C A}$ ｜ 曲面壁静水总压力铅垂分力：$P_z = \\gamma V_p$',
    factors: [
      { symbol: 'p, p_0', name: '计算点静水压强与液面自由表面压强', unit: 'Pa 或 kN/m²' },
      { symbol: '\\gamma, h', name: '液体容重（ρg）与液面下淹没水深', unit: 'kN/m³, m' },
      { symbol: 'h_c, A', name: '受压平面形心淹没深度与受压面积', unit: 'm, m²' },
      { symbol: 'y_D, y_C, I_C', name: '总压力作用点（压心）坐标、形心坐标与过形心轴惯性矩', unit: 'm, m, m⁴' },
      { symbol: 'V_p', name: '曲面壁压力体体积（实压力体向下，虚压力体向上）', unit: 'm³' }
    ],
    derivationSteps: [
      '第一步（静水压强两大特性）：静止液体不能承受切应力，故静水压强方向恒**垂直并指向受压面**；微元平衡可证任一点各向静水压强大小相等；',
      '第二步（平面静水总压力积分）：对微面积压强积分 $P = \\int_A \\gamma h\\,\\mathrm{d}A = \\gamma \\sin\\alpha \\int_A y\\,\\mathrm{d}A = \\gamma h_c A$；对顶轴取矩由合力矩定理即导出压心公式 $y_D = y_C + \\frac{I_C}{y_C A}$。'
    ],
    keyPrinciples: [
      '**等压面成立充要条件**：只有在**同一种、连续、静止、仅受重力作用**的均质液体中，水平面才是等压面（连通器判压必须先核查液柱是否同种连续）。',
      '**曲面壁二维分力法则**：水平分力 $P_x = \\gamma h_{cx} A_x$ 等于二向曲面铅垂投影面上的平面静水总压力；铅垂分力 $P_z = \\gamma V_p$ 等于压力体液重。'
    ],
    mech: '因惯性矩 $I_C > 0$，倾斜或铅垂受压平面上的静水总压力作用点（压心 $D$）恒位于平面形心 $C$ 的下方。',
    trap: '工程水力计算常采用**相对压强**（以当地大气压为零点，即令液面 $p_0 = 0$），若出现负压（真空度 $h_v = -p/\\gamma$），绝对压强仍为正值，切勿混淆绝对压强与相对压强基准！'
  },
  {
    id: 'hydraulics_momentum_continuity',
    disciplines: ['mechanics_civil', 'hydrology'],
    triggers: ['动量方程', '恒定总流动量', '动量校正系数', '动能校正系数', '连续性方程', '恒定总流', '实际液体恒定总流'],
    formula:
      '恒定总流连续性方程：$Q = v_1 A_1 = v_2 A_2$ ｜ 实际液体恒定总流能量方程：$z_1 + \\frac{p_1}{\\gamma} + \\frac{\\alpha_1 v_1^2}{2g} = z_2 + \\frac{p_2}{\\gamma} + \\frac{\\alpha_2 v_2^2}{2g} + h_w$ ｜ 恒定总流动量方程：$\\sum \\vec{F} = \\rho Q (\\beta_2 \\vec{v}_2 - \\beta_1 \\vec{v}_1)$',
    factors: [
      { symbol: 'Q', name: '恒定总流过水断面体积流量', unit: 'm³/s' },
      { symbol: 'v_1, v_2', name: '控制体入流与出流渐变流断面平均流速', unit: 'm/s' },
      { symbol: 'A_1, A_2', name: '入流与出流过水断面面积', unit: 'm²' },
      { symbol: '\\alpha, \\beta', name: '动能校正系数与动量校正系数（紊流常取 α≈1.0, β≈1.0~1.05）', unit: '无量纲' },
      { symbol: '\\sum \\vec{F}', name: '作用于控制体液体的全部外力矢量和（动水总压力、重力与边壁反力）', unit: 'N 或 kN' },
      { symbol: '\\rho, \\gamma, h_w', name: '液体密度、容重（ρg）及两断面间总水头损失', unit: 'kg/m³, kN/m³, m' }
    ],
    derivationSteps: [
      '第一步（选取渐变流控制体）：在恒定总流中取两渐变流断面 $1\\text{-}1$、$2\\text{-}2$ 与边壁围成的控制体；因恒定流运动要素不随时间改变，控制体内部流段动量增量为零；',
      '第二步（元流动量积分与校正）：将元流动量流量 $\\rho u\\,\\mathrm{d}A \\cdot \\vec{u}$ 对过水断面面积积分，引入动量校正系数 $\\beta = \\frac{1}{v^2 A}\\int_A u^2\\,\\mathrm{d}A$ 用断面平均流速 $v$ 表达总动量；',
      '第三步（坐标投影求解水流作用力）：沿选定坐标轴投影为标量方程 $\\sum F_x = \\rho Q(\\beta_2 v_{2x} - \\beta_1 v_{1x})$，解出边壁对水流的反力 $R_x$ 后取反向即得水流对弯管或闸坝的推力。'
    ],
    keyPrinciples: [
      '**三大方程适用范围与互补分工**：连续性方程反映质量守恒；能量方程（标量式）含内部水头损失 $h_w$；动量方程（**矢量式**）仅取决于控制体边界外力与进出断面动量通量，内部急变流区局部旋涡水头损失无需显式计入！',
      '**过水断面选取铁律**：控制体进、出口过水断面必须选在**均匀流或渐变流断面上**（以便按静水压强规律计算断面动水总压力），但两断面之间完全允许存在急变流！'
    ],
    mech: '恒定总流动量方程本质是牛顿第二定律（动量定理）在欧拉控制体上的积分形式：作用于控制体内液体的外力合矢量，严格等于单位时间内净流出控制体的液体动量。',
    trap: '列写动量投影方程时，**流速分量 $v_{1x}, v_{2x}$ 与外力分量必须严格按选定坐标轴正向带正负号代入**（断面动水压力方向永远指向控制体内部），严禁漏掉转弯后反向流速的负号！'
  },
  {
    id: 'hydraulics_orifice_pipe_weir',
    disciplines: ['mechanics_civil', 'hydrology'],
    triggers: ['孔口', '管嘴', '自由出流', '有压管流', '长管', '短管', '枝状管网', '堰流', '薄壁堰', '实用堰', '闸孔出流', '测压管水头线'],
    formula:
      '孔口/管嘴恒定出流：$Q = \\mu A \\sqrt{2 g H_0}$ ｜ 短管总水头方程：$H = \\left(\\alpha + \\lambda\\frac{l}{d} + \\sum\\zeta\\right)\\frac{v^2}{2g}$ ｜ 长管比阻流量方程：$h_f = S L Q^2$ ｜ 堰流基本公式：$Q = \\sigma_s \\varepsilon m b \\sqrt{2g}\\,H_0^{3/2}$',
    factors: [
      { symbol: '\\mu, m', name: '孔口/管嘴流量系数与堰流流量系数', unit: '无量纲' },
      { symbol: 'H_0', name: '计入行近流速水头的总作用水头（H + α0v0²/2g）', unit: 'm' },
      { symbol: '\\lambda, \\zeta', name: '沿程摩阻系数与局部水头损失系数', unit: '无量纲' },
      { symbol: 'S, L', name: '管道比阻（S = 8λ/(π²gd⁵) 或 10.3n²/d⁵.³³）与管长', unit: 's²/m⁶, m' },
      { symbol: '\\sigma_s, \\varepsilon, b', name: '堰流淹没系数、侧收缩系数与堰顶净宽', unit: '无量纲, 无量纲, m' }
    ],
    derivationSteps: [
      '第一步（能量方程求理论流速）：对上游水箱液面与孔口收缩断面列伯努利方程 $H_0 = \\frac{v_c^2}{2g} + \\zeta\\frac{v_c^2}{2g}$，解得流速系数 $\\varphi = \\frac{1}{\\sqrt{1 + \\zeta}}$ 与收缩断面流速 $v_c = \\varphi\\sqrt{2g H_0}$；',
      '第二步（引入垂向收缩系数合成流量）：收缩断面面积 $A_c = \\varepsilon A$，故出流流量 $Q = A_c v_c = \\varepsilon\\varphi A\\sqrt{2g H_0} = \\mu A\\sqrt{2g H_0}$（圆柱形外管嘴因真空抽吸作用 $\\mu_n \\approx 0.82 > \\mu_{\\text{孔}} \\approx 0.62$）。'
    ],
    keyPrinciples: [
      '**长管与短管简化判据**：局部水头损失与流速水头之和小于沿程水头损失的 $5\\%\\sim 10\\%$ 时按**长管**计算（总水头线与测压管水头线近似重合）；串联管路流量相等、水头损失相加，并联管路节点间水头损失相等、总流量等于各支管流量之和。',
      '**堰流与闸孔出流判别**：就过水建筑物相对开度而言，闸底坎上 $e / H \\le 0.65$ 为**闸孔出流**（流量与 $H_0^{1/2}$ 成正比），$e / H > 0.65$ 脱离闸门底缘转为**堰流**（流量与 $H_0^{3/2}$ 成正比）。'
    ],
    mech: '圆柱形外管嘴（最佳长度 $l = (3\\sim 4)d$）出口处射流充满全断面，收缩断面处产生局部真空度（约 $0.75 H_0$），相当于增大了有效作用水头，使同水头同直径管嘴泄流量比薄壁孔口提高约 $32\\%$。',
    trap: '外管嘴正常满流工作必须同时满足长度 $l = (3\\sim 4)d$ 且作用水头不超过临界汽化极限（一般 $H_0 \\le 9\\;\\mathrm{m}$），否则空气吸入或发生空化会导致真空破坏退化为孔口出流！'
  },
  {
    id: 'mech_hydraulics_bernoulli_channel',
    disciplines: ['mechanics_civil', 'hydrology'],
    triggers: ['伯努利', '沿程水头损失', '达西—魏斯巴赫', '明渠均匀流', '谢才', '曼宁', '临界水深', '断面比能', '断面单位能量', '水跃'],
    formula:
      '实际液体伯努利方程：$z_1 + \\frac{p_1}{\\gamma} + \\frac{\\alpha_1 v_1^2}{2g} = z_2 + \\frac{p_2}{\\gamma} + \\frac{\\alpha_2 v_2^2}{2g} + h_w$ ｜ 达西沿程损失：$h_f = \\lambda \\frac{l}{d}\\frac{v^2}{2g}$ ｜ 谢才—曼宁明渠均匀流：$Q = A C \\sqrt{R J} = \\frac{1}{n} A R^{2/3} J^{1/2}$ ｜ 矩形断面临界水深：$h_k = \\sqrt[3]{\\frac{\\alpha q^2}{g}}$',
    factors: [
      { symbol: 'z + p/\\gamma', name: '测压管水头（位置水头与压强水头之和）', unit: 'm' },
      { symbol: 'h_w, h_f', name: '总水头损失与沿程水头损失', unit: 'm' },
      { symbol: '\\lambda', name: '沿程水力摩阻系数（层流 λ = 64/Re）', unit: '无量纲' },
      { symbol: 'R, J', name: '水力半径（A/χ）与水力坡度', unit: 'm, 无量纲' },
      { symbol: 'h_k, q', name: '明渠临界水深与矩形断面单宽流量（Q/b）', unit: 'm, m²/s' }
    ],
    derivationSteps: [
      '第一步（断面比能定义）：以渠底为基准面，单位重量水流断面比能 $E_s = h + \\frac{\\alpha Q^2}{2g A^2}$；',
      '第二步（极值求导定临界流态）：保持流量 $Q$ 恒定，令 $\\frac{\\mathrm{d}E_s}{\\mathrm{d}h} = 1 - \\frac{\\alpha Q^2}{g A^3}\\frac{\\mathrm{d}A}{\\mathrm{d}h} = 1 - \\frac{\\alpha Q^2 B}{g A^3} = 0$，即弗劳德数 $Fr = 1$；对矩形断面 $A = bh,\\; B = b,\\; q = Q/b$，直接解得 $h_k = \\sqrt[3]{\\frac{\\alpha q^2}{g}}$，此时最小比能 $E_{s,\\min} = \\frac{3}{2}h_k$。'
    ],
    keyPrinciples: [
      '**急流与缓流判别**：$h > h_k$（$Fr < 1$）为缓流，干扰波可向上游传播，由下游控制水深；$h < h_k$（$Fr > 1$）为急流，由上游控制；急流过渡到缓流必发生强烈消能的**水跃**（由动量方程导出共轭水深关系）。'
    ],
    mech: '水力最佳断面是在面积 $A$、糙率 $n$、底坡 $i$ 给定时湿周 $\\chi$ 最小（水力半径 $R$ 最大）的断面，矩形最佳断面满足宽深比 $b / h = 2$。',
    trap: '列写伯努利方程必须选取**渐变流断面**（测压管水头在断面上为常数），严禁将急变流旋涡区断面直接选作计算控制面！'
  },
  {
    id: 'hydro_groundwater_seepage_discharge',
    disciplines: ['hydrology'],
    triggers: ['达西定律', '地下水排泄', '潜水蒸发', '阿维里扬诺夫', '下降泉', '上升泉', '接触带泉', '地下径流模数'],
    formula:
      '地下水达西渗流定律：$Q = K A I,\\; v = K I$ ｜ 潜水蒸发阿维里扬诺夫公式：$E = E_0\\left(1 - \\frac{h}{h_{\\max}}\\right)^n$ ｜ 泉水退水衰减方程：$Q_t = Q_0 e^{-\\alpha t}$',
    factors: [
      { symbol: 'K, I', name: '含水层渗透系数与水力梯度（水力坡度）', unit: 'm/d, 无量纲' },
      { symbol: 'Q, v', name: '地下水渗流流量与达西渗流速度（断面平均比流量）', unit: 'm³/d 或 m³/s, m/d' },
      { symbol: 'h, h_{\\max}', name: '潜水位埋深与潜水极限蒸发深度', unit: 'm' },
      { symbol: 'E, E_0', name: '潜水蒸发强度与水面蒸发强度', unit: 'mm/d' },
      { symbol: '\\alpha', name: '含水层泉水退水衰减系数', unit: 'd⁻¹' }
    ],
    derivationSteps: [
      '第一步（达西线性渗流守恒）：层流渗流区（雷诺数 $Re \\le 1\\sim 10$）单位时间通过过水断面 $A$ 的地下径流量与水头梯度 $I = -\\frac{\\mathrm{d}H}{\\mathrm{d}L}$ 成正比，即 $Q = K A I$；',
      '第二步（实际平均流速换算）：因水流仅通过有效孔隙面积 $n_e A$，地下水实际质点平均流速 $u = \\frac{v}{n_e} = \\frac{K I}{n_e}$ 恒大于达西渗流速度 $v$。'
    ],
    keyPrinciples: [
      '**泉的成因与补给判据**：下降泉由潜水或上层滞水补给（重力驱动，含侵蚀泉、接触泉、溢流泉），动态受降水季节影响显著；上升泉由承压水补给（静水压力驱动，如断层泉），水头高、动态相对稳定。',
      '**潜水蒸发埋深与岩性耦合规律**：潜水位埋深越浅蒸发越强烈，超过极限蒸发深度 $h_{\\max}$ 时蒸发趋近于零；同等埋深下亚砂土因毛细上升高度与透水性兼备，潜水蒸发强度大于粗砂与重黏土。'
    ],
    mech: '地下水补给、径流与排泄构成统一水交替系统：径流受水头势能梯度驱动连结高水头补给区与低水头排泄区，交替快慢直接决定溶滤与浓缩水化学分带。',
    trap: '达西渗流速度 $v = Q / A$ 是假想水流充满整个含水层断面（含固体颗粒骨架）的比流量，计算污染物迁移运移时间时必须除以有效孔隙度 $n_e$ 换算为实际流速 $u = v / n_e$！'
  },
  {
    id: 'mech_soil_effective_stress_shear',
    disciplines: ['mechanics_civil'],
    triggers: ['有效应力', '太沙基', '固结', '莫尔', '库仑', '抗剪强度', '朗肯', '土压力'],
    formula:
      '太沙基有效应力原理：$\\sigma = \\sigma\' + u$ ｜ 莫尔—库仑抗剪强度：$\\tau_f = c + \\sigma\' \\tan\\varphi$ ｜ 极限平衡大主应力关系：$\\sigma_1 = \\sigma_3 \\tan^2\\left(45^\\circ + \\frac{\\varphi}{2}\\right) + 2c\\tan\\left(45^\\circ + \\frac{\\varphi}{2}\\right)$ ｜ 朗肯主动土压力系数：$K_a = \\tan^2\\left(45^\\circ - \\frac{\\varphi}{2}\\right)$',
    factors: [
      { symbol: "\\sigma, \\sigma', u", name: '总正应力、土骨架有效正应力与孔隙水压力', unit: 'kPa' },
      { symbol: '\\tau_f', name: '土体极限抗剪强度', unit: 'kPa' },
      { symbol: 'c, \\varphi', name: '土体粘聚力与内摩擦角', unit: 'kPa, (°)' },
      { symbol: 'K_a, K_p', name: '朗肯主动土压力系数与被动土压力系数（Kp = 1/Ka）', unit: '无量纲' }
    ],
    derivationSteps: [
      '第一步（两相荷载分担）：饱和土体总法向应力 $\\sigma$ 由颗粒接触传递的有效应力 $\\sigma\'$ 与孔隙水承担的中性压力 $u$ 共同平衡，而水不能承受剪应力，故土体变形与强度**唯一取决于有效应力 $\\sigma\'$ 的变化**；',
      '第二步（莫尔圆相切极限平衡推导）：当应力莫尔圆与库仑强度包线 $\\tau_f = c + \\sigma\\tan\\varphi$ 相切时土体剪切破坏，破裂面与大主应力作用面夹角为 $45^\\circ + \\varphi/2$，由几何正弦关系 $\\sin\\varphi = \\frac{(\\sigma_1 - \\sigma_3)/2}{c\\cot\\varphi + (\\sigma_1 + \\sigma_3)/2}$ 直接解得极限平衡方程。'
    ],
    keyPrinciples: [
      '**饱和粘土一维太沙基固结本质**：外荷刚施加瞬间（$t = 0$）超静孔隙水压力 $\\Delta u = p$、有效应力增量 $\\Delta\\sigma\' = 0$；随孔隙水排出，超静孔压向有效应力等量转移，直至 $t \\to \\infty$ 时 $\\Delta u = 0,\\; \\Delta\\sigma\' = p$。'
    ],
    mech: '挡土墙背离填土微小移动达主动极限状态（竖向为 $\\sigma_1$，水平为 $\\sigma_3$），推向填土挤压达被动极限状态（水平为 $\\sigma_1$，$E_p \\gg E_a$）。',
    trap: '粘性土计算朗肯主动土压力时墙顶存在临界拉裂深度 $z_0 = \\frac{2c}{\\gamma\\sqrt{K_a}}$，总主动土压力积分必须从 $z_0$ 开始向下积分，严禁把负压拉力计入抵扣！'
  },
  {
    id: 'mech_beam_bending_buckling',
    disciplines: ['mechanics_civil', 'mechanical'],
    triggers: ['弯矩', '剪力', '正应力', '中性轴', '惯性矩', '抗弯截面系数', '压杆稳定', '欧拉公式', '柔度'],
    formula:
      '内力微分关系：$\\frac{\\mathrm{d}F_S}{\\mathrm{d}x} = q(x),\\; \\frac{\\mathrm{d}M}{\\mathrm{d}x} = F_S(x)$ ｜ 弯曲正应力：$\\sigma_{\\max} = \\frac{|M|_{\\max}}{W_z} \\le [\\sigma]$ ｜ 压杆柔度与欧拉临界力：$\\lambda = \\frac{\\mu l}{i},\\; F_{cr} = \\frac{\\pi^2 E I_{\\min}}{(\\mu l)^2}$（当 $\\lambda \\ge \\lambda_p = \\pi\\sqrt{\\frac{E}{\\sigma_p}}$）',
    factors: [
      { symbol: 'F_S, M', name: '横截面剪力与弯矩', unit: 'kN, kN·m' },
      { symbol: 'I_z, W_z', name: '中性轴惯性矩与抗弯截面系数（Iz / ymax）', unit: 'mm⁴, mm³' },
      { symbol: 'F_{cr}, \\lambda', name: '欧拉临界压力与压杆柔度（长细比）', unit: 'kN, 无量纲' },
      { symbol: '\\mu', name: '压杆长度因数（两端铰支为 1，一端固定一端自由为 2）', unit: '无量纲' }
    ],
    derivationSteps: [
      '第一步（平截面几何与胡克定律）：纯弯曲梁微段变形后横截面保持平面，距中性轴 $y$ 处线应变 $\\varepsilon = y / \\rho$，代入胡克定律 $\\sigma = E y / \\rho$；',
      '第二步（静力等效导出纳维公式）：由弯矩合成 $M = \\int_A y\\sigma\\,\\mathrm{d}A = \\frac{E}{\\rho}\\int_A y^2\\,\\mathrm{d}A = \\frac{E I_z}{\\rho}$，消去曲率半径 $\\rho$ 即得 $\\sigma = \\frac{M y}{I_z}$；',
      '第三步（细长压杆挠曲线微分方程）：两端铰支压杆微弯平衡 $E I w\'\' + F w = 0$，通解 $w(x) = C_1\\sin(kx) + C_2\\cos(kx)$（$k^2 = F/(EI)$），代入边界 $w(0)=w(l)=0$ 取最小非零特征值 $kl = \\pi$，导出欧拉公式 $F_{cr} = \\frac{\\pi^2 E I}{l^2}$。'
    ],
    keyPrinciples: [
      '**细长压杆提高稳定性措施**：缩短支承长度、加强端部约束（减小 $\\mu$）、采用空心管或箱形截面合理增大惯性矩 $I_{\\min}$；改用高强度合金钢对细长杆欧拉临界力几乎无提升（因弹性模量 $E$ 相近）！'
    ],
    mech: '剪力为零处弯矩取极值；集中力偶作用处剪力图无突变，弯矩图发生等于力偶矩大小的突变。',
    trap: '压杆稳定计算第一步永远是先求柔度 $\\lambda$ 并与临界柔度 $\\lambda_p, \\lambda_s$ 对比，绝不可未经判别直接套用欧拉公式！'
  },

  // ==================== 六、机械工程、热工传热、化工材料与计算机/AI ====================
  {
    id: 'mach_dof_gear_bearing',
    disciplines: ['mechanical'],
    triggers: ['机构自由度', '平面机构', '虚约束', '局部自由度', '四杆机构', '曲柄', '渐开线', '齿轮', '根切', '滚动轴承'],
    formula:
      '平面机构自由度：$F = 3n - (2P_L + P_H - p\') - F\'$ ｜ 曲柄摇杆急回系数：$K = \\frac{180^\\circ + \\theta}{180^\\circ - \\theta}$ ｜ 标准齿轮分度圆直径：$d = m z$ ｜ 滚动轴承额定寿命：$L_{10h} = \\frac{10^6}{60 n}\\left(\\frac{C}{P}\\right)^\\varepsilon$',
    factors: [
      { symbol: 'F, n', name: '机构自由度与活动构件数（不含机架）', unit: '无量纲, 个' },
      { symbol: 'P_L, P_H', name: '低副数与高副数', unit: '个' },
      { symbol: 'm, z', name: '齿轮模数与齿数（标准正常齿不根切最少齿数 zmin = 17）', unit: 'mm, 齿' },
      { symbol: 'C, P', name: '轴承基本额定动载荷与当量动载荷', unit: 'N' },
      { symbol: '\\varepsilon', name: '轴承寿命指数（球轴承取 3，滚子轴承取 10/3）', unit: '无量纲' }
    ],
    derivationSteps: [
      '第一步（计算自由度三去原则）：先焊死滚子消去**局部自由度 $F\'$**、剔除重复对称导向**虚约束 $p\'$**、将 $m$ 个构件汇交轴心折算为 $(m-1)$ 个转动副**复合铰链**；',
      '第二步（机构具有确定运动充要条件）：计算得 $F > 0$ 且**原动件数目严格等于机构自由度 $F$**。'
    ],
    keyPrinciples: [
      '**格拉霍夫杆长条件**：铰链四杆机构中“最短杆 + 最长杆 $\\le$ 其余两杆长度之和”是存在整转副（曲柄）的必要条件；连架杆或机架为最短杆时方有曲柄。'
    ],
    mech: '渐开线齿轮中心距安装略有误差时，瞬时传动比 $i = z_2 / z_1 = r_{b2} / r_{b1}$ 依然恒定不变（基圆半径不变，仅实际啮合角微变），称为中心距可分性。',
    trap: '角接触球轴承或圆锥滚子轴承成对安装时，内部派生轴向力必须按“压紧端等于外部轴向力与放松端派生力之和，放松端等于自身派生力”判别！'
  },
  {
    id: 'thermo_heat_transfer_laws',
    disciplines: ['thermo_energy'],
    triggers: ['热力学第一定律', '热力学第二定律', '焓', '熵', '卡诺', '朗肯', '导热', '傅里叶', '对流换热', '努塞尔'],
    formula:
      '闭口与开口系第一定律：$Q = \\Delta U + W,\\; q = \\Delta h + w_s$ ｜ 卡诺热效率：$\\eta_c = 1 - \\frac{T_2}{T_1}$ ｜ 傅里叶导热定律：$q = -\\lambda \\frac{\\mathrm{d}t}{\\mathrm{d}x}$ ｜ 管内湍流换热（Dittus-Boelter）：$Nu = 0.023\\,Re^{0.8}\\,Pr^n$ ｜ 对数平均温差传热：$\\Phi = K A \\Delta t_m$',
    factors: [
      { symbol: 'h, s', name: '工质比焓（u + pv）与比熵', unit: 'kJ/kg, kJ/(kg·K)' },
      { symbol: 'T_1, T_2', name: '高温热源与低温冷源热力学绝对温度', unit: 'K' },
      { symbol: '\\lambda, h', name: '固体导热系数与流体表面对流换热系数', unit: 'W/(m·K), W/(m²·K)' },
      { symbol: 'Nu, Re, Pr', name: '努塞尔数、雷诺数与普朗特数', unit: '无量纲' },
      { symbol: '\\Delta t_m', name: '换热器对数平均温差（逆流恒大于并流）', unit: 'K 或 ℃' }
    ],
    derivationSteps: [
      '第一步（稳态多层圆筒壁热阻串联推导）：对一维径向导热 $\\Phi = -2\\pi r L \\lambda \\frac{\\mathrm{d}t}{\\mathrm{d}r}$ 分离变量积分得单层圆筒导热热阻 $R_\\lambda = \\frac{\\ln(r_2/r_1)}{2\\pi \\lambda L}$；',
      '第二步（总传热系数合成）：将内壁对流热阻 $\\frac{1}{h_1 A_1}$、导热热阻与外壁对流热阻 $\\frac{1}{h_2 A_2}$ 串联相加，由 $\\Phi = \\frac{t_{f1} - t_{f2}}{\\sum R_i}$ 直接求得临界绝热半径 $r_{cr} = \\frac{\\lambda}{h_2}$。'
    ],
    keyPrinciples: [
      '**集中参数法适用判据**：非稳态导热仅当毕渥数 $Bi = \\frac{h l_c}{\\lambda} \\le 0.1$（内导热热阻远小于表面对流热阻）时，物体内部温度才可视为均匀一致！'
    ],
    mech: '孤立系熵增原理 $\\Delta S_{\\text{iso}} \\ge 0$ 判定热力过程方向性；状态参数 $(u, h, s)$ 变化仅取决于初终态而与过程路径无关，功 $W$ 与热量 $Q$ 是过程量。',
    trap: '计算卡诺循环效率或黑体辐射四次方定律 $\\sigma T^4$ 时，温度必须换算为**绝对热力学温度 $\\mathrm{K}$（$t + 273.15$）**，严禁直接代入摄氏度！'
  },
  {
    id: 'chem_distillation_kinetics',
    disciplines: ['chemical_materials'],
    triggers: ['精馏', '回流比', '理论板', '物料衡算', '相对挥发度', '阿伦尼乌斯', '活化能', '双膜理论'],
    formula:
      '相平衡方程：$y = \\frac{\\alpha x}{1 + (\\alpha - 1)x}$ ｜ 精馏段操作线：$y_n = \\frac{R}{R+1}x_{n+1} + \\frac{x_D}{R+1}$ ｜ q 线方程：$y = \\frac{q}{q-1}x - \\frac{x_F}{q-1}$ ｜ 阿伦尼乌斯方程：$k = A e^{-E_a / (RT)}$',
    factors: [
      { symbol: '\\alpha', name: '双组分物系相对挥发度（α > 1 方可普通精馏分离）', unit: '无量纲' },
      { symbol: 'R', name: '精馏塔顶回流比（回流液量 L / 塔顶采出量 D）', unit: '无量纲' },
      { symbol: 'q', name: '进料热状况参数（泡点液体进料 q = 1，饱和蒸汽 q = 0）', unit: '无量纲' },
      { symbol: 'E_a', name: '化学反应或固态扩散表观活化能', unit: 'J/mol 或 kJ/mol' }
    ],
    derivationSteps: [
      '第一步（精馏段包络面物料衡算）：对第 $n$ 块板以上塔顶冷凝器列总物料衡算 $V = L + D$ 与轻组分衡算 $V y_n = L x_{n+1} + D x_D$；',
      '第二步（引入回流比消去流量）：将 $L = R D$ 与 $V = (R+1)D$ 代入轻组分衡算式，两边同除以 $(R+1)D$ 即导出斜率为 $\\frac{R}{R+1}$、截距为 $\\frac{x_D}{R+1}$ 的精馏段操作线方程。'
    ],
    keyPrinciples: [
      '**全回流与最小回流比双极限**：全回流（$R \\to \\infty$，操作线重合于对角线）所需理论板数**最少**但无产品产出；最小回流比 $R_{\\min}$ 出现夹紧点，所需理论板数趋于**无穷多**；适宜回流比常取 $(1.1\\sim 2.0)R_{\\min}$。'
    ],
    mech: '双膜理论将相际传质阻力概化为气膜阻力与液膜阻力串联：易溶气体（亨利系数大）属气膜控制，难溶气体（如氧溶入水）属液膜控制。',
    trap: '代入阿伦尼乌斯公式 $k = A e^{-E_a/(RT)}$ 时，活化能 $E_a$ 通常以 $\\mathrm{kJ/mol}$ 给出，必须乘以 $1000$ 化为 $\\mathrm{J/mol}$ 才能与 $R = 8.314\\;\\mathrm{J/(mol\\cdot K)}$ 匹配！'
  },
  {
    id: 'cs_algo_os_ml',
    disciplines: ['computer_ai'],
    triggers: ['时间复杂度', '主定理', '最短路径', '虚拟内存', '缺页中断', '死锁', '拥塞控制', '交叉熵', '反向传播', '注意力机制'],
    formula:
      '主定理递推式：$T(n) = a T(n/b) + f(n)$ ｜ 分页有效访存时间：$EAT = (1 - p)(t_{\\text{TLB}} + t_m) + p\\,t_{\\text{pf}}$ ｜ 梯度下降更新：$\\theta_{t+1} = \\theta_t - \\eta \\nabla_\\theta \\mathcal{L}(\\theta_t)$ ｜ 缩放点积注意力：$\\text{Attention}(Q,K,V) = \\text{softmax}\\left(\\frac{Q K^T}{\\sqrt{d_k}}\\right)V$',
    factors: [
      { symbol: 'T(n)', name: '分治算法渐近时间复杂度函数', unit: '操作次数' },
      { symbol: 'p, t_{\\text{pf}}', name: '缺页中断率与缺页中断处理总耗时', unit: '无量纲, ns 或 ms' },
      { symbol: '\\eta', name: '优化器学习率步长', unit: '无量纲' },
      { symbol: 'd_k', name: '键/查询向量特征维度（除以 √dk 防止内积过大导致梯度消失）', unit: '维' }
    ],
    derivationSteps: [
      '第一步（缩放点积方差归一化推导）：设查询向量 $q$ 与键向量 $k$ 各分量独立同分布，均值 $0$、方差 $1$，则点积 $q \\cdot k = \\sum_{i=1}^{d_k} q_i k_i$ 的均值为 $0$、方差随维度线性放大至 $d_k$；',
      '第二步（防止 Softmax 饱和）：当 $d_k$ 较大时点积幅值极大，推入 $\\text{softmax}$ 饱和区致使梯度趋近于 $0$；除以标准差 $\\sqrt{d_k}$ 可严格将方差拉回 $1$，保障反向传播梯度平稳！'
    ],
    keyPrinciples: [
      '**死锁四个必要条件**：互斥条件、请求并保持条件、不可剥夺条件、循环等待条件（破坏其一即可预防死锁）。',
      '**TCP 拥塞控制四阶段**：慢开始（指数增长）→ 拥塞避免（越过 `ssthresh` 后加法线性增长）→ 快重传（收到 3 个重复确认立即重传）→ 快恢复。'
    ],
    mech: '迪杰斯特拉（Dijkstra）贪心算法依赖三角不等式单调松弛，仅适用于所有边权非负的有向/无向图；含负权边须改用贝尔曼—福特（Bellman-Ford）算法。',
    trap: '计算缺页有效访存时间 $EAT$ 时，缺页耗时 $t_{\\text{pf}}$ 通常为毫秒级（$10^6\\;\\mathrm{ns}$），与内存百纳秒差 $10^4$ 量级，审题务必统一时间单位为 $\\mathrm{ns}$！'
  },
  {
    id: 'stats_sampling_distributions',
    disciplines: ['math_statistics'],
    triggers: ['抽样分布', '卡方分布', 't分布', 'F分布', '简单随机样本', '样本方差', '经验分布函数', '顺序统计量'],
    formula:
      '样本均值与修正样本方差：$\\bar{X} = \\frac{1}{n}\\sum_{i=1}^{n} X_i,\\; S^2 = \\frac{1}{n-1}\\sum_{i=1}^{n}(X_i - \\bar{X})^2$ ｜ 三大抽样分布：$\\chi^2 = \\sum_{i=1}^{n} Z_i^2 \\sim \\chi^2(n),\\; T = \\frac{Z}{\\sqrt{Y/n}} \\sim t(n),\\; F = \\frac{U/n_1}{V/n_2} \\sim F(n_1, n_2)$ ｜ 正态总体抽样定理：$\\frac{(n-1)S^2}{\\sigma^2} \\sim \\chi^2(n-1)$',
    factors: [
      { symbol: '\\bar{X}, S^2', name: '样本均值与无偏样本方差（分母统计自由度为 n - 1）', unit: '与总体同量纲, 平方量纲' },
      { symbol: 'n, n-1', name: '样本容量与统计量自由度（独立随机变量有效个数）', unit: '无量纲' },
      { symbol: '\\mu, \\sigma^2', name: '总体数学期望与总体方差', unit: '与总体同量纲, 平方量纲' },
      { symbol: '\\chi^2(n), t(n), F(n_1,n_2)', name: '卡方分布、学生氏 t 分布与 F 分布统计量', unit: '无量纲' }
    ],
    derivationSteps: [
      '第一步（独立同分布联合分布构造）：容量为 $n$ 的简单随机样本相互独立且与总体同分布，其联合分布函数满足 $F(x_1,\\dots,x_n) = \\prod_{i=1}^{n} F(x_i)$；',
      '第二步（正态总体抽样分布定理）：正态总体 $N(\\mu, \\sigma^2)$ 下 $\\bar{X}$ 与 $S^2$ 相互独立，$\\frac{\\bar{X}-\\mu}{S/\\sqrt{n}} \\sim t(n-1)$，消去未知方差 $\\sigma^2$ 构成均值推断枢轴量。'
    ],
    keyPrinciples: [
      '**统计量核心判据**：统计量 $g(X_1, X_2, \\dots, X_n)$ 内严禁包含任何未知总体参数；样本方差因受线性约束 $\\sum(X_i - \\bar{X}) = 0$ 限制，统计自由度恒为 $n - 1$。'
    ],
    mech: '格利文科—坎泰利定理保证当样本容量 $n \\to \\infty$ 时经验分布函数 $F_n(x)$ 以概率 $1$ 一致收敛于总体分布函数 $F(x)$；极值顺序统计量满足 $F_{X_{(n)}}(x) = [F(x)]^n$ 与 $F_{X_{(1)}}(x) = 1 - [1 - F(x)]^n$。',
    trap: '构造 $t$ 分布或 $F$ 分布统计量时，分子与分母中的标准正态变量、卡方变量必须严格**相互独立**，且分母卡方变量须先除以其统计自由度！'
  },
  {
    id: 'stats_hypothesis_testing_chi2_f',
    disciplines: ['math_statistics', 'hydrology'],
    triggers: ['假设检验', '显著性检验', '拒绝域', '两类错误', '方差齐性', 'χ分布', 'F分布定义', '中心极限定理'],
    formula:
      '中心极限定理样本均值渐近分布：$\\bar{X} \\sim N\\left(a, \\frac{\\sigma^2}{n}\\right)\\;(n \\to \\infty)$ ｜ $\\chi^2(n)$ 概率密度：$f(x) = \\frac{1}{2^{n/2}\\Gamma(n/2)} x^{\\frac{n}{2} - 1} e^{-x/2}\\;(x > 0)$ ｜ $F$ 分布构造与分位数倒数性质：$F = \\frac{X / n_1}{Y / n_2} \\sim F(n_1, n_2),\\; F_{1-\\alpha}(n_1, n_2) = \\frac{1}{F_\\alpha(n_2, n_1)}$ ｜ 双正态方差比枢轴量：$F = \\frac{S_1^2 / \\sigma_1^2}{S_2^2 / \\sigma_2^2} \\sim F(n_1 - 1, n_2 - 1)$',
    factors: [
      { symbol: '\\bar{X}, a, \\sigma^2', name: '样本均值、总体数学期望 E(X) 与总体方差 D(X)', unit: '同总体量纲' },
      { symbol: '\\chi^2(n)', name: '自由度为 n 的卡方分布（a0=0, β=1/2, α=n/2 的 P-III 分布）', unit: '无量纲' },
      { symbol: 'F(n_1, n_2)', name: '第一自由度 n1、第二自由度 n2 的 F 分布', unit: '无量纲' },
      { symbol: 'S_1^2, S_2^2', name: '两独立正态样本的修正样本方差', unit: '平方量纲' },
      { symbol: '\\alpha', name: '假设检验显著性水平（犯第一类拒真错误的概率上限）', unit: '0 ~ 1' }
    ],
    derivationSteps: [
      '第一步（标准正态平方和导出 $\\chi^2$ 分布）：设 $Z_i = \\frac{X_i - \\mu}{\\sigma} \\sim N(0, 1)$ 相互独立，单变量平方 $Z_i^2 \\sim \\chi^2(1)$，$n$ 个独立标准正态平方和 $\\sum_{i=1}^{n} Z_i^2 \\sim \\chi^2(n)$；',
      '第二步（独立卡方比值构造 $F$ 分布）：若 $X \\sim \\chi^2(n_1)$ 与 $Y \\sim \\chi^2(n_2)$ 相互独立，各自除以自由度后取比值 $F = \\frac{X/n_1}{Y/n_2} \\sim F(n_1, n_2)$；对两独立正态样本因 $\\frac{(n_k-1)S_k^2}{\\sigma_k^2} \\sim \\chi^2(n_k-1)$，消去系数 $(n_k-1)$ 即证 $\\frac{S_1^2/\\sigma_1^2}{S_2^2/\\sigma_2^2} \\sim F(n_1-1, n_2-1)$。'
    ],
    keyPrinciples: [
      '**中心极限定理实用判据**：对任意存在有限均值 $E(X)=a$ 与方差 $D(X)=\\sigma^2 < \\infty$ 的总体，大样本下标准化统计量 $U = \\frac{\\bar{X}-a}{\\sigma/\\sqrt{n}}$ 近似服从标准正态分布 $N(0, 1)$。',
      '**$F$ 分布分位数调换自由度铁律**：取倒数时分子与分母自由度必须同步调换位置，即 $F_{1-\\alpha}(n_1, n_2) = \\frac{1}{F_\\alpha(n_2, n_1)}$（例如 $F_{0.95}(4, 5) = 1 / F_{0.05}(5, 4)$）。'
    ],
    mech: '假设检验遵循小概率反证法原理：在原假设 $H_0$ 成立前提下构造分布已知的检验统计量，若样本观测值落入概率不超过 $\\alpha$ 的拒绝域则拒绝 $H_0$。',
    trap: '查 $F$ 分布下侧分位数 $F_{1-\\alpha}(n_1, n_2)$ 时，分母查表值务必调换第一、第二自由度顺序为 $F_\\alpha(n_2, n_1)$，切勿保持原自由度顺序直接取倒数！'
  },

  // ==================== 八、工程经济学与水利工程技术经济 ====================
  {
    id: 'econ_time_value_compound_factors',
    disciplines: ['general_engineering', 'hydrology', 'mechanics_civil'],
    triggers: ['资金的时间价值', '一次支付', '等额多次支付', '等额支付', '等差多次支付', '等比多次支付', '复利公式', '资金回收系数', '偿债基金系数', '名义利率', '实际利率'],
    formula:
      '一次支付终值/现值：$F = P(1 + i)^n,\\; P = F(1 + i)^{-n}$ ｜ 等额序列终值/偿债基金：$F = A\\frac{(1 + i)^n - 1}{i},\\; A = F\\frac{i}{(1 + i)^n - 1}$ ｜ 等额序列现值/资金回收：$P = A\\frac{(1 + i)^n - 1}{i(1 + i)^n},\\; A = P\\frac{i(1 + i)^n}{(1 + i)^n - 1}$ ｜ 实际与名义利率：$i_{\\text{eff}} = \\left(1 + \\frac{r}{m}\\right)^m - 1$',
    factors: [
      { symbol: 'P', name: '资金现值（期初投资额或折算至零时刻的等效金额）', unit: '元 或 万元' },
      { symbol: 'F', name: '资金终值（第 n 期末本利和）', unit: '元 或 万元' },
      { symbol: 'A', name: '等额年值（计息期内每期末等额发生的年金流量）', unit: '元/年 或 万元/年' },
      { symbol: 'i', name: '计息期折现率（利率或收益率）', unit: '%' },
      { symbol: 'n', name: '计息期数（项目计算期年数）', unit: '年 或 期' },
      { symbol: 'r, m', name: '年名义利率与一年内的计息次数', unit: '%, 次/年' }
    ],
    derivationSteps: [
      '第一步（复利递推）：本金 $P$ 按复利计息，第 $k$ 期末本利和 $F_k = F_{k-1}(1 + i)$，递推 $n$ 期得一次支付终值公式 $F = P(1 + i)^n$；',
      '第二步（等比数列求和导出年金终值）：每期末等额支付 $A$，折算到第 $n$ 期末构成公比为 $(1 + i)$ 的等比级数 $F = A\\sum_{t=1}^n (1 + i)^{n-t} = A\\frac{(1 + i)^n - 1}{i}$，取反解即得偿债基金公式 $A = F(A/F, i, n)$；',
      '第三步（联立一次支付现值导出资金回收）：将 $F = P(1 + i)^n$ 代入年金终值式，两边同除以 $(1 + i)^n$ 即得等额序列现值 $P = A\\frac{(1 + i)^n - 1}{i(1 + i)^n}$ 及资金回收公式 $A = P(A/P, i, n)$。'
    ],
    keyPrinciples: [
      '**标准现金流时点约定**：等额支付系列标准公式默认期初投资 $P$ 发生在第 $0$ 期末（第 $1$ 期初），等额年金 $A$ 发生在第 $1 \\sim n$ 期各期末，终值 $F$ 与最后一期 $A$ 同时发生在第 $n$ 期末。',
      '**复利系数互逆与恒等关系**：$(F/P, i, n)\\cdot(P/F, i, n) = 1$，$(A/P, i, n) = (A/F, i, n) + i$；一年内计息次数 $m > 1$ 时实际利率必大于名义利率。'
    ],
    mech: '资金在扩大再生产与流通过程中随时间周转而产生增值（利息与利润），不同时点发生的等额资金具有不同的经济价值，必须通过折现率折算至同一基准时点后方可开展等值比较。',
    trap: '若等额现金流发生在各期期初（预付年金），不可直接套用期末标准公式，需乘以 $(1 + i)$ 修正时点差；建设期与运行期衔接时务必核对第一笔运行年效益对应的折现幂次！'
  },
  {
    id: 'econ_evaluation_npv_irr',
    disciplines: ['general_engineering', 'hydrology', 'mechanics_civil'],
    triggers: ['净现值', 'NPV', '内部收益率', 'IRR', '净年值', 'NAV', '效益费用比', '投资回收期', '基准折现率', '经济评价指标'],
    formula:
      '净现值：$NPV = \\sum_{t=0}^n (CI - CO)_t (1 + i_0)^{-t} \\ge 0$ ｜ 净年值：$NAV = NPV \\cdot (A/P, i_0, n) \\ge 0$ ｜ 内部收益率方程：$\\sum_{t=0}^n (CI - CO)_t (1 + IRR)^{-t} = 0\\;(IRR \\ge i_0)$ ｜ 效益费用比：$B/C = \\frac{\\sum_{t=0}^n B_t (1 + i_0)^{-t}}{\\sum_{t=0}^n C_t (1 + i_0)^{-t}} \\ge 1.0$',
    factors: [
      { symbol: 'NPV, NAV', name: '项目净现值与等额净年值', unit: '万元, 万元/年' },
      { symbol: 'IRR', name: '内部收益率（使净现值恰好为零的临界折现率）', unit: '%' },
      { symbol: 'i_0', name: '基准折现率（社会折现率或行业基准收益率）', unit: '%' },
      { symbol: 'CI_t, CO_t', name: '第 t 年的现金流入量与现金流出量', unit: '万元' },
      { symbol: 'B_t, C_t', name: '第 t 年的工程效益与工程费用（投资+年运行费）', unit: '万元' },
      { symbol: 'n', name: '项目计算期（含建设期与正常运行期）', unit: '年' }
    ],
    derivationSteps: [
      '第一步（各年净现金流量核算）：按计算期逐年统计现金流入 $CI_t$（年运行效益、期末固定资产余值与回收流动资金）与现金流出 $CO_t$（建设投资、年运行费）；',
      '第二步（按基准折现率贴现求和）：将第 $t$ 年净现金流量乘以贴现系数 $(1 + i_0)^{-t}$ 汇总得到 $NPV$；当 $NPV \\ge 0$ 时说明项目除达到基准收益水平外尚有超额现值收益；',
      '第三步（线性插值求解 $IRR$）：取使 $NPV(i_1) > 0$ 与 $NPV(i_2) < 0$（间距 $i_2 - i_1 \\le 2\\%\\sim 5\\%$）的两个试算折现率，由 $IRR \\approx i_1 + \\frac{NPV(i_1)}{NPV(i_1) + |NPV(i_2)|}(i_2 - i_1)$ 求解。'
    ],
    keyPrinciples: [
      '**单一独立方案可行性等价性**：对于常规现金流（期初投资流出、后期净流入）的独立项目，$NPV \\ge 0$、$NAV \\ge 0$、$IRR \\ge i_0$ 与动态投资回收期 $P_t\' \\le n$ 的可行性结论完全一致。',
      '**互斥方案比选铁律**：投资规模不同的互斥方案比选不能直接按 $IRR$ 或 $B/C$ 高低排序，必须以 $NPV$（计算期相同时）、$NAV$（计算期不同时）或差额投资内部收益率 $\\Delta IRR \\ge i_0$ 为准！'
    ],
    mech: '常规项目的净现值函数 $NPV(i)$ 随折现率 $i$ 增大而严格单调递减，曲线与横轴（$NPV = 0$）的唯一正交点即为内部收益率 $IRR$，表征项目尚未回收投资的最大盈利率与抗风险裕度。',
    trap: '互斥方案比选中切忌盲目选择 $IRR$ 最大的小规模方案而放弃 $NPV$ 更大且差额投资收益率 $\\Delta IRR \\ge i_0$ 的高净贡献方案；计算期不同时应优先采用净年值 $NAV$ 法或最小公倍数寿命期法！'
  }
];

/**
 * 经典工科整本教材标准章节目录模板（当用户导入完全无内置书签的扫描版教材时，按书名精准还原全书章节体系）
 */
export const STANDARD_TEXTBOOK_TEMPLATES = [
  {
    matchTitleRe: /河流动力学|泥沙运动力学/,
    discipline: 'hydrology',
    chapters: [
      {
        title: '第一章 泥沙的物理几何特性与浑水性质',
        sections: ['1.1 泥沙颗粒粒径、形状系数与级配曲线特征参数', '1.2 泥沙容重、浑水容重与淤积物干容重孔隙率换算']
      },
      {
        title: '第二章 泥沙的沉降规律与沉速公式',
        sections: [
          '2.1 泥沙沉降的不同形式（单颗粒自由沉降、高含沙群体干涉沉降与细颗粒絮凝沉降）',
          '2.2 球体绕流阻力平衡推导与斯托克斯层流、紊流及武汉大学张瑞瑾通用泥沙沉速公式'
        ]
      },
      {
        title: '第三章 泥沙的起动规律与临界判据',
        sections: ['3.1 床面泥沙受力分析、希尔兹（Shields）起动拖曳力曲线', '3.2 沙莫夫公式与武汉大学粗细沙统一临界起动流速公式']
      },
      {
        title: '第四章 沙波运动、动床阻力与推移质输沙率',
        sections: ['4.1 冲积河床沙波演进序列与动床水力半径分割（R = R\' + R\'\'）', '4.2 迈耶—彼得公式与爱因斯坦推移质输沙理论']
      },
      {
        title: '第五章 悬移质运动理论与水流挟沙力',
        sections: ['5.1 悬移质紊动扩散微分方程与劳斯（Rouse）含沙量垂线分布公式', '5.2 武汉大学水流挟沙力公式与不平衡输沙恢复饱和方程']
      },
      {
        title: '第六章 河床演变原理、河相关系与典型河型分析',
        sections: ['6.1 泥沙连续（Exner）河床变形方程与自动调整作用原理', '6.2 弯道横向螺旋流演变机理、河相系数与顺直/弯曲/分汊/游荡河型']
      }
    ]
  },
  {
    matchTitleRe: /水文学原理|工程水文学|陆地水文学/,
    discipline: 'hydrology',
    chapters: [
      {
        title: '第一章 绪论与水文循环水量平衡',
        sections: ['1.1 水文学研究对象与水文循环物理过程', '1.2 通用水量平衡方程与闭合流域多年平均水量平衡']
      },
      {
        title: '第二章 流域特征与降水时空分布',
        sections: ['2.1 流域几何特征、水系结构与分水线闭合判别', '2.2 流域平均雨量计算（算术平均、泰森多边形与等雨量线法）']
      },
      {
        title: '第三章 土壤水运动、包气带水分动态与下渗理论',
        sections: [
          '3.1 土壤含水量、四种水分形态与特征水分常数（Wp、Wf、Ws）',
          '3.2 土水势、非饱和达西定律与理查兹（Richards）方程',
          '3.3 包气带水分动态及土层对降雨的再分配“门槛”作用',
          '3.4 下渗三阶段机理与霍顿、菲利普、格林—安普特三大下渗公式'
        ]
      },
      {
        title: '第四章 流域蒸散发规律与计算模型',
        sections: ['4.1 水面蒸发道尔顿定律与蒸发皿折算系数', '4.2 土壤蒸发三阶段规律与新安江三层蒸散发计算模型']
      },
      {
        title: '第五章 产流机制与流域产流计算',
        sections: [
          '5.1 超渗产流机制（霍顿机制）与蓄满产流机制（变源面积理论）对比',
          '5.2 新安江抛物线蓄水容量分配曲线与分段总产流量严格推导'
        ]
      },
      {
        title: '第六章 地表水流、洪水波运动与马斯京根演算',
        sections: [
          '6.1 圣维南方程组、三类洪水波简化与逆时针水位—流量绳套曲线',
          '6.2 马斯京根槽蓄方程、递推三系数推导与非负稳定性双边条件'
        ]
      },
      {
        title: '第七章 流域汇流理论与纳什瞬时单位线',
        sections: ['7.1 谢尔曼时段单位线两大假定与 S 曲线时段转换', '7.2 纳什（Nash）串联线性水库瞬时单位线与矩法参数估计']
      },
      {
        title: '第八章 水文统计频率分析与设计洪水推求',
        sections: ['8.1 水文资料三性审查、经验频率期望公式与重现期关系', '8.2 皮尔逊Ⅲ型频率曲线参数效应与推理公式设计洪水计算']
      }
    ]
  },
  {
    matchTitleRe: /数字信号处理|信号与系统|DFT/i,
    discipline: 'electrical_control',
    chapters: [
      {
        title: '第一章 离散时间信号、差分方程与 Z 变换分析',
        sections: ['1.1 常用离散时间基本序列与线性移不变系统卷积和', '1.2 Z 变换收敛域（ROC）、系统函数 H(z) 与因果稳定极点判据']
      },
      {
        title: '第二章 离散傅里叶变换（DFT）与快速傅里叶变换（FFT）',
        sections: ['2.1 DFT 正逆变换性质、圆周卷积与线性卷积关系', '2.2 按时间/频率抽取基-2 FFT 蝶形算法与频谱泄漏栅栏效应']
      },
      {
        title: '第三章 数字滤波器基本网络结构与信号流图',
        sections: ['3.1 基本运算信号流图、直接Ⅰ型/Ⅱ型典范结构与转置定理', '3.2 IIR 级联型、并联型结构与 FIR 线性相位对称结构']
      },
      {
        title: '第四章 IIR 与 FIR 数字滤波器设计方法',
        sections: ['4.1 脉冲响应不变法与双线性变换法（频率预畸变）设计 IIR 滤波器', '4.2 窗函数法设计严格线性相位 FIR 滤波器与吉布斯效应抑制']
      }
    ]
  }
];

const STRICTLY_ISOLATED_DISCIPLINES = new Set(['math_statistics', 'computer_ai']);

/**
 * 根据小节标题、章标题与正文匹配最契合的教材标准方程、分步推导与字母项释义
 */
export function matchCanonicalTopicKnowledge(title = '', text = '', discipline = 'general_engineering') {
  const titleStr = String(title || '');
  const combined = `${titleStr}\n${String(text || '').slice(0, 2200)}`;
  let bestEntry = null;
  let bestScore = 0;

  for (const entry of CANONICAL_TOPIC_FORMULAS) {
    const allowedDiscs = entry.disciplines || [entry.discipline];
    const isSameDisc =
      discipline === 'general_engineering' ||
      discipline === 'auto' ||
      allowedDiscs.includes(discipline);

    // 数理统计与计算机/AI 严格学科隔离，绝不跨入机械/土木/水文/化工模板
    if (
      !isSameDisc &&
      (STRICTLY_ISOLATED_DISCIPLINES.has(discipline) ||
        allowedDiscs.some((d) => STRICTLY_ISOLATED_DISCIPLINES.has(d)))
    ) {
      continue;
    }

    const discBonus = isSameDisc ? 1 : 0;

    let score = 0;
    let matchedTriggers = 0;
    for (const kw of entry.triggers) {
      if (titleStr.includes(kw)) {
        score += 6;
        matchedTriggers += 1;
      } else if (combined.includes(kw)) {
        score += 2.5;
        matchedTriggers += 1;
      }
    }
    if (score > 0 && discBonus === 0 && (matchedTriggers < 2 || score < 8.5)) {
      continue;
    }
    const finalScore = score + (score > 0 ? discBonus : 0);
    if (finalScore > bestScore) {
      bestScore = finalScore;
      bestEntry = entry;
    }
  }

  return bestScore >= 3 ? bestEntry : null;
}

/**
 * 将 PDF 扫描版书签树（Outline）与可选 OCR 页面文本融合合成为完备多章讲义语料
 */
export function synthesizeTextbookCorpusFromOutline({
  outlineNodes = [],
  ocrPageMap = null,
  fileName = '',
  totalPages = 0
}) {
  const cleanBookName =
    String(fileName || '专业课教材')
      .replace(/\.(pdf|docx|pptx|md|txt)$/i, '')
      .replace(/[（(]\s*(?:z-?library|anna'?s\s*archive|libgen)[^)）]*[)）]/gi, '')
      .replace(/(?:ISBN[:：]?\s*)?97[89][-\s]?\d[\d\s-]{2,}[\dXx]?/gi, '')
      .replace(/\s*[\u4e00-\u9fff]{2,12}(?:出版社|出版集团).*$/, '')
      .replace(/[《》]+/g, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim() || '专业课教材';

  const FRONT_BACK_MATTER_RE =
    /^(?:封面|书名页|扉页|版权页?|版权信息|内容提要|内容简介|前言|序|序言|再版前言|第.版前言|编写说明|出版说明|[目日]\s*[录汞錄]|总目录|contents|主要符号表|符号说明|参考文献|索引|后记|致谢)$/i;

  let chapters = [];

  if (Array.isArray(outlineNodes) && outlineNodes.length >= 2) {
    const validTop = outlineNodes.filter(
      (n) => n?.title && !FRONT_BACK_MATTER_RE.test(n.title.trim())
    );
    for (let i = 0; i < validTop.length; i++) {
      const item = validTop[i];
      const nextPage = validTop[i + 1]?.pageNum
        ? Math.max(item.pageNum || 1, validTop[i + 1].pageNum - 1)
        : totalPages || item.pageNum || i + 1;
      const startPage = item.pageNum || i * 20 + 1;

      const childSecs =
        Array.isArray(item.children) && item.children.length > 0
          ? item.children.filter((c) => c?.title && !FRONT_BACK_MATTER_RE.test(c.title.trim()))
          : [
              {
                // 无子书签的章：合成单节，标题去掉“第X章”前缀，避免被误判为新章
                title: `${item.title.trim().replace(/^第\s*[一二三四五六七八九十百零0-9]+\s*[章篇讲部]\s*/, '') || item.title.trim()} · 核心理论与推导`,
                pageNum: startPage
              }
            ];

      chapters.push({
        title: item.title.trim(),
        startPage,
        endPage: nextPage,
        sections: childSecs.map((sec, sIdx) => {
          const secStart = sec.pageNum || null;
          // 向后寻找下一个“已解析页码”的小节，计算互不重叠的页码区间（未解析页码的小节不再重复领取整章页面）
          let nextResolved = null;
          for (let k = sIdx + 1; k < childSecs.length; k++) {
            if (childSecs[k]?.pageNum) {
              nextResolved = childSecs[k].pageNum;
              break;
            }
          }
          const effStart = secStart || startPage;
          const secEnd = nextResolved ? Math.max(effStart, nextResolved - 1) : nextPage;
          return {
            title: sec.title.trim(),
            pageNum: secStart,
            endPage: secEnd
          };
        })
      });
    }
  }

  if (chapters.length === 0) {
    const matchedTpl = STANDARD_TEXTBOOK_TEMPLATES.find((t) =>
      t.matchTitleRe.test(cleanBookName)
    );
    if (matchedTpl) {
      const pagesPerChap = Math.max(
        8,
        Math.floor((totalPages || 280) / matchedTpl.chapters.length)
      );
      chapters = matchedTpl.chapters.map((ch, idx) => {
        const startPage = idx * pagesPerChap + 1;
        const endPage = Math.min(totalPages || 290, (idx + 1) * pagesPerChap);
        return {
          title: ch.title,
          startPage,
          endPage,
          sections: ch.sections.map((sTitle, sIdx) => ({
            title: sTitle,
            pageNum: startPage + sIdx * 5,
            endPage: Math.min(endPage, startPage + (sIdx + 1) * 5 - 1)
          }))
        };
      });
    }
  }

  if (chapters.length === 0) return null;

  const blocks = [];
  // 全书级 OCR 页去重：任何一页只允许输出一次，彻底杜绝同一批页面被多个小节重复领取（5 倍复读）
  const emittedOcrPages = new Set();
  const takeOcrPage = (p) => {
    if (emittedOcrPages.has(p)) return null;
    const ocrTxt = ocrPageMap.get(p);
    if (!ocrTxt || ocrTxt.trim().length < 8) return null;
    emittedOcrPages.add(p);
    return ocrTxt.trim();
  };
  for (let cIdx = 0; cIdx < chapters.length; cIdx++) {
    const ch = chapters[cIdx];
    const chapHeading = /^(?:第\s*[一二三四五六七八九十百零0-9]+\s*[章节篇讲]|Chapter\s+\d+)/i.test(
      ch.title
    )
      ? ch.title
      : /^([1-9]\d?)\s+([\u4e00-\u9fff].*)$/.test(ch.title)
        ? ch.title.replace(/^([1-9]\d?)\s+/, '第$1章 ')
        : `第${cIdx + 1}章 ${ch.title}`;

    blocks.push(`--- 第 ${ch.startPage} 页 ---`);
    blocks.push(`=== 书签章：${chapHeading} ===`);
    blocks.push(chapHeading);

    // 章首页到第一节之间的导言页（以前会被整段丢弃）
    if (ocrPageMap instanceof Map && ocrPageMap.size > 0) {
      const firstSecPage = ch.sections[0]?.pageNum || ch.startPage;
      for (let p = ch.startPage; p < firstSecPage; p++) {
        const ocrTxt = takeOcrPage(p);
        if (ocrTxt) blocks.push(`--- 第 ${p} 页 ---\n${ocrTxt}`);
      }
    }

    for (let sIdx = 0; sIdx < ch.sections.length; sIdx++) {
      const sec = ch.sections[sIdx];
      const pNum = sec.pageNum || ch.startPage;
      const endP = Math.max(pNum, sec.endPage || pNum);
      const hasRealPage = Boolean(sec.pageNum) || sIdx === 0;

      // 收集落入本小节页码区间 [pNum, endP] 的真实 OCR 文本（若已执行高速并行 OCR）
      const secOcrChunks = [];
      if (ocrPageMap instanceof Map && ocrPageMap.size > 0) {
        for (let p = pNum; hasRealPage && p <= endP; p++) {
          const ocrTxt = takeOcrPage(p);
          if (ocrTxt) secOcrChunks.push(`--- 第 ${p} 页 ---\n${ocrTxt}`);
        }
      }
      const joinedOcr = secOcrChunks.join('\n\n');

      // 同时联合小节标题、所属章标题与 OCR 文本匹配权威规划教材方程与分步推导（彻底消除空白套话！）
      const canonical = matchCanonicalTopicKnowledge(
        `${sec.title} ${ch.title}`,
        `${cleanBookName}\n${joinedOcr}`,
        'auto'
      );

      blocks.push(`--- 第 ${pNum} 页 ---`);
      blocks.push(`=== 书签节：${sec.title} ===`);
      blocks.push(sec.title);

      if (joinedOcr) {
        blocks.push(joinedOcr);
      }

      if (canonical) {
        blocks.push(...canonical.keyPrinciples);
        if (Array.isArray(canonical.derivationSteps) && canonical.derivationSteps.length > 0) {
          blocks.push(`公式推导与演进逻辑：${canonical.derivationSteps.join(' ')}`);
        }
        blocks.push(`核心标准方程：${canonical.formula}。`);
        const factorText = canonical.factors
          .map((f) => `${f.symbol}为${f.name}（${f.unit}）`)
          .join('；');
        blocks.push(`式中：${factorText}。`);
        blocks.push(`物理与工程机理：${canonical.mech}`);
        blocks.push(`适用前提与易错注意：${canonical.trap}`);
      } else if (!joinedOcr) {
        const cleanSec = sec.title.replace(
          /^(?:\d+(?:[.-]\d+)*|第[一二三四五六七八九十0-9]+节)\s*/,
          ''
        );
        blocks.push(
          `「${cleanSec}」隶属于《${cleanBookName}》${chapHeading}，核心围绕该专题的物理控制机制、守恒微分关系与工程设计判据展开定量分析。`
        );
        blocks.push(
          `定量分析方法：针对「${cleanSec}」建立控制体守恒关系，明确各主导无量纲参数与物理量纲匹配准则，结合实测边界条件分步求解。`
        );
        blocks.push(
          `适用前提注意：运用「${cleanSec}」经验或理论关系式时，务必首先校核流态/线性化假设区间与临界阈值条件。`
        );
      }
    }
  }

  return blocks.join('\n\n');
}
