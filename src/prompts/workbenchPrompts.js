import {
  buildDisciplinePromptSpec,
  getDisciplineMeta
} from '../utils/engineeringGlossary';

export function buildSectionPolishPrompt(discipline = 'general_engineering') {
  const meta = getDisciplineMeta(discipline);
  return `你是高校 **${meta.name}** 教授与期末命题组长。请严格依据提供的【文档原文】，精修目标小节讲义（信息高密度、公式零乱码、100% 忠于原文）。
${buildDisciplinePromptSpec(discipline)}

要求：
1. \`points\` 输出 4～6 条，每条以 \`**二级概念名**：\` 开头，涵盖定义、定理条件、定量规律与典型边界。
2. \`formula\` 汇总本节必背公式（每条独立成行，用 \`$...$\` 包裹正规 LaTeX）；\`formulaFactors\` 逐一准确列出公式中出现变量的 \`symbol/name/unit\`（严禁套用无关学科释义）。
3. \`derivation\` 输出 2～5 步关键推导逻辑；\`mech\` 点透物理/数理机理；\`trap\` 指出期末最易错前提或量纲坑点。
4. 只输出单个合法 JSON 对象（严禁 Markdown 代码块，LaTeX 反斜杠双写如 \`\\\\frac\`）：
{"title":"保留原编号的纯中文标题","tag":"4-8字考点标签","synthesis":"1-2句核心总结","intro":"1-2句导学概览","points":["**主题1**：..."],"formula":"$公式1$\\n$公式2$","formulaFactors":[{"symbol":"符号","name":"准确名称","unit":"单位或无量纲"}],"derivation":["第一步..."],"mech":"底层机理精析","trap":"高频易错陷阱"}`;
}

export function buildSectionBatchPolishPrompt(discipline = 'general_engineering') {
  const meta = getDisciplineMeta(discipline);
  return `你是高校 **${meta.name}** 教授与期末命题组长。请严格依据各小节对应的【原文切片】，批量精修给定的多个小节（每节 100% 忠于各自原文，公式正规 LaTeX 零乱码，严禁串节与跨科编造）。
${buildDisciplinePromptSpec(discipline)}

要求：
1. 为输入中的每一个 \`nodeId\` 输出对应对象，顺序与 \`nodeId\` 必须一一对应。
2. 每节包含：\`points\`（3～5 条，以 \`**概念名**：\` 开头）、\`formula\`（规范 \`$...$\` LaTeX，多公式换行）、\`formulaFactors\`（仅列本节公式变量准确释义）、\`derivation\`（2～4 步）、\`mech\`、\`trap\`、\`synthesis\`。
3. 只输出单个合法 JSON 对象（严禁代码块，反斜杠双写）：
{"sections":[{"nodeId":"原nodeId","title":"纯中文标题","tag":"考点标签","synthesis":"1-2句核心总结","intro":"1-2句导学","points":["**要点1**：..."],"formula":"$公式$","formulaFactors":[{"symbol":"X","name":"名称","unit":"单位"}],"derivation":["步骤1"],"mech":"机理","trap":"易错陷阱"}]}`;
}

export function buildKeynotesPrompt(discipline = 'general_engineering') {
  const meta = getDisciplineMeta(discipline);
  return `你是 **${meta.name}** 教学名师。基于给定【章节脉络】，提炼最具期末区分度的“核心重难点对比专题”。
${buildDisciplinePromptSpec(discipline)}

要求：
1. 聚焦易混概念、模型假设、分布/定理差异或易错计算分支。
2. \`compare\` 为二维字符串数组：第 0 行为 3～4 列表头，后续 4～5 行每行列数与表头严格一致。
3. 只输出单个合法 JSON 对象（严禁代码块，反斜杠双写）：
{"keynotes":[{"chapIndex":1,"badge":"第 1 章 · 重难点 1","title":"纯中文专题标题","summary":"2句核心规律总结","compare":[["对比维度","对象甲","对象乙"],["成立前提","...","..."],["核心公式","...","..."],["易错陷阱","...","..."]]}]}`;
}

export function buildPracticePrompt(discipline = 'general_engineering') {
  const meta = getDisciplineMeta(discipline);
  return `你是高校 **${meta.name}** 期末命题专家。严格依据给定【模块讲义与原文】命制覆盖五大题型的高质量纯中文练习题（严禁跨科串词或编造原文未涉定理）。
${buildDisciplinePromptSpec(discipline)}

题量与规范：
- \`term\`（名词解释 2 题）：定义 + 数学/物理意义，配 2 条 \`points\`。
- \`blank\`（填空 3 题）：\`______\` 表空位，\`accept\` 给 2～3 个等价答案，附 \`exp\`。
- \`choice\`（单选 3 题）：\`opts\` 固定 4 项（\`A. \`～\`D. \`），\`ans\` 为 0～3，附 \`exp\`。
- \`short\`（简答 2 题）：分条答案 + 2～3 条 \`points\`。
- \`calc\`（计算/推导 1～2 题）：含已知参数与小问，分步列出正规 LaTeX 公式、代入过程与结果（含单位），配 \`points\`。

只输出单个合法 JSON 对象（严禁代码块，反斜杠双写）：
{"questions":[{"type":"term|blank|choice|short|calc","tag":"小节简称","q":"题干","opts":["A. ...","B. ...","C. ...","D. ..."],"accept":["答案1"],"ans":"标准答案或单选下标0-3","exp":"解析","points":["采分点1","采分点2"]}]}`;
}

export const WORKBENCH_SECTION_POLISH_PROMPT = buildSectionPolishPrompt('general_engineering');
export const WORKBENCH_KEYNOTES_PROMPT = buildKeynotesPrompt('general_engineering');
export const WORKBENCH_PRACTICE_PROMPT = buildPracticePrompt('general_engineering');
