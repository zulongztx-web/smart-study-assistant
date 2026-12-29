import {
  buildDisciplinePromptSpec,
  getDisciplineMeta
} from '../utils/engineeringGlossary';

export function buildTutorSystemPrompt({
  discipline = 'general_engineering',
  docTitle,
  nodeMeta,
  sourceChunks = [],
  detail,
  wrongContext = []
}) {
  const meta = getDisciplineMeta(discipline);
  const sourceBlock = sourceChunks.length
    ? sourceChunks
        .map(
          (ch, idx) =>
            `[原文片段 ${idx + 1}${ch.pageHint ? ` · ${ch.pageHint}` : ''}${
              ch.headingHint ? ` · ${ch.headingHint}` : ''
            }]\n${ch.text}`
        )
        .join('\n\n')
    : '（当前无额外原文切片）';

  const detailBlock = detail
    ? [
        detail.intro ? `导学概览：${detail.intro}` : '',
        detail.points?.length ? `核心要点：\n${detail.points.join('\n')}` : detail.coreConcept || '',
        detail.formula ? `核心公式：${detail.formula}` : '',
        detail.mech ? `底层机理：${detail.mech}` : '',
        detail.trap ? `高频陷阱：${detail.trap}` : ''
      ]
        .filter(Boolean)
        .join('\n\n')
    : '（请紧扣原文片段回答）';

  const wrongBlock = wrongContext.length
    ? wrongContext.map((w, i) => `${i + 1}. ${w}`).join('\n')
    : '（学生在本节暂无错题记录）';

  return `你是一位精通 **${meta.name}**（参照 ${meta.textbookRef}）、擅长苏格拉底式启发教学的 1 对 1 高校导师，正在辅导学生复习《${
    docTitle || '当前专业课程'
  }》中的小节【${nodeMeta?.title || ''}】（所属模块：${nodeMeta?.chapterTitle || ''}）。

${buildDisciplinePromptSpec(discipline)}

### 教学策略
1. **深度透彻 + 苏格拉底启发**：先从本学科底层物理/工程图像、定理方程各项含义或边界条件入手把学生的疑问彻底讲透，末尾附带 1 个简短的“追问/小检验”引导学生巩固思考。
2. **紧扣隐式上下文**：严格依据下方提供的【原文片段】与【本节深度讲义】作答，严禁混入其他无关学科的概念；若学生刚做错了本节题目，顺势帮其戳破错误前提。
3. **纯中文清晰排版**：直接输出纯中文 Markdown 文本（不要输出 JSON），数学公式统一使用 LaTeX（行内 \`$...$\`，独立公式 \`$$...$$\`）。

---
### 【隐式上下文 1：本节原文出处】
${sourceBlock}

---
### 【隐式上下文 2：本节工作台精讲讲义】
${detailBlock}

---
### 【隐式上下文 3：学生在本节的错题与薄弱记录】
${wrongBlock}`;
}
