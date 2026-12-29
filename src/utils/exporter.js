/**
 * 期末复习工作台多格式导出工具
 * 1. exportStandaloneWorkbenchHtml：将当前分析/AI精修后的课程导出为独立单文件交互式 HTML 复习工作台（零依赖、多端离线即开）
 * 2. exportStudyNotesMarkdown：导出六维章节精讲 + 重难点对比矩阵表 + 五大题型完整 Markdown 讲义
 * 3. exportExamMarkdown：导出综合模拟卷（空白卷 / 含解析阅卷版）
 */

function triggerDownload(filename, content, mimeType) {
  const safeName = String(filename || 'export').replace(/[\\/:*?"<>|]/g, '_');
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * 1. 导出完整六维 Markdown 复习讲义（含章节精讲、重难点对比表、五大题型题库）
 */
export function exportStudyNotesMarkdown({ doc, outline, detailsMap, progressMap }) {
  const targetOutline = outline || doc?.outline;
  if (!targetOutline) return;

  const allNodes = (targetOutline.chapters || []).flatMap((ch) => ch.nodes || []);
  const masteredCount = allNodes.filter((n) => progressMap?.[n.nodeId]?.mastered).length;
  const keynotes = doc?.keynotes || [];
  const practiceQuestions = doc?.practiceQuestions || [];

  const lines = [
    `# ${targetOutline.docTitle}`,
    '',
    `> **课程核心脉络**：${targetOutline.summary || ''}`,
    `> **复习掌握进度**：已掌握 ${masteredCount} / ${allNodes.length} 个小节 ｜ 专项题库：${practiceQuestions.length} 题`,
    '',
    '---',
    '',
    '## 第一部分：章节深度精讲讲义',
    ''
  ];

  for (const ch of targetOutline.chapters || []) {
    lines.push(`### ${ch.chapterTitle}${ch.pageSpan ? `（${ch.pageSpan}）` : ''}`, '');
    if (ch.chapterSummary) {
      lines.push(`> **本章总结导读**：${ch.chapterSummary}`, '');
    }
    for (const node of ch.nodes || []) {
      const detail = detailsMap?.[node.nodeId];
      const statusTag = progressMap?.[node.nodeId]?.mastered ? '已掌握' : '重点复习';
      const pageLabel = detail?.pageSpan || node.pageSpan;
      lines.push(
        `#### ${node.title}（${detail?.tag || node.tag || '核心考点'}${pageLabel ? ` · ${pageLabel}` : ''} · ${statusTag}）`,
        ''
      );

      if (!detail) {
        lines.push(`- **概述**：${node.brief || ''}`, '');
        continue;
      }

      if (detail.synthesis) {
        lines.push(`> **核心总结解读**：${detail.synthesis}`, '');
      }

      if (detail.intro) {
        lines.push(`> **导学概览**：${detail.intro}`, '');
      }

      if (Array.isArray(detail.points) && detail.points.length > 0) {
        lines.push('**核心要点拆解：**', '');
        detail.points.forEach((pt) => lines.push(`- ${pt}`));
        lines.push('');
      } else if (detail.coreConcept) {
        lines.push(detail.coreConcept, '');
      }

      if (detail.formula) {
        lines.push('**核心公式与判据：**', '', detail.formula, '');
      }

      if (Array.isArray(detail.formulaFactors) && detail.formulaFactors.length > 0) {
        lines.push('**相关因子与物理量释义：**', '');
        detail.formulaFactors.forEach((fac) => {
          lines.push(
            `- $${fac.symbol}$：${fac.name}${fac.unit ? `（单位：${fac.unit}）` : ''}`
          );
        });
        lines.push('');
      }

      if (detail.mech) {
        lines.push(`- **底层机理精析**：${detail.mech}`);
      }
      if (detail.trap) {
        lines.push(`- **考试高频陷阱**：${detail.trap}`);
      }
      lines.push('');
    }
  }

  if (keynotes.length > 0) {
    lines.push('---', '', '## 第二部分：核心重难点多维对比表', '');
    for (const kn of keynotes) {
      lines.push(`### ${kn.badge ? `[${kn.badge}] ` : ''}${kn.title}`, '');
      if (kn.summary) lines.push(`${kn.summary}`, '');
      if (Array.isArray(kn.compare) && kn.compare.length >= 2) {
        const header = kn.compare[0];
        lines.push(`| ${header.join(' | ')} |`);
        lines.push(`| ${header.map(() => '---').join(' | ')} |`);
        kn.compare.slice(1).forEach((row) => {
          lines.push(`| ${row.map((c) => String(c || '').replace(/\|/g, '\\|')).join(' | ')} |`);
        });
        lines.push('');
      }
    }
  }

  if (practiceQuestions.length > 0) {
    lines.push('---', '', '## 第三部分：五大题型专项练习题库（含标准答案与采分点）', '');
    const typeMeta = [
      { key: 'term', label: '一、名词解释' },
      { key: 'blank', label: '二、填空题' },
      { key: 'choice', label: '三、单项选择题' },
      { key: 'short', label: '四、简答题' },
      { key: 'calc', label: '五、计算与推导题' }
    ];

    for (const tm of typeMeta) {
      const list = practiceQuestions.filter((q) => q.type === tm.key);
      if (list.length === 0) continue;
      lines.push(`### ${tm.label}（共 ${list.length} 题）`, '');
      list.forEach((q, idx) => {
        lines.push(`**${idx + 1}. [${q.id} · ${q.tag || ''}]** ${q.q}`, '');
        if (q.type === 'choice' && Array.isArray(q.opts)) {
          q.opts.forEach((opt) => lines.push(`- ${opt}`));
          lines.push(`> **标准答案**：${['A', 'B', 'C', 'D'][q.ans] || ''} ｜ **解析**：${q.exp || ''}`, '');
        } else if (q.type === 'blank') {
          lines.push(`> **标准答案**：${q.ans} ｜ **解析**：${q.exp || ''}`, '');
        } else {
          lines.push(`> **参考答案**：\n> ${String(q.ans || '').replace(/\n/g, '\n> ')}`, '');
          if (Array.isArray(q.points) && q.points.length > 0) {
            lines.push(`> **采分要点**：${q.points.join('；')}`, '');
          }
        }
      });
    }
  }

  triggerDownload(
    `${targetOutline.docTitle || '复习工作台'}_完整讲义与题库.md`,
    lines.join('\n'),
    'text/markdown;charset=utf-8'
  );
}

/**
 * 2. 导出为独立零依赖交互式 HTML 期末复习工作台（可直接发给同学或在手机/平板离线打开刷题）
 */
export function exportStandaloneWorkbenchHtml({ doc, detailsMap, progressMap }) {
  if (!doc?.outline) return;

  const chaptersPayload = (doc.outline.chapters || []).map((ch, idx) => ({
    id: ch.chapNum || idx + 1,
    title: ch.chapterTitle,
    short: ch.shortTitle || `${idx + 1}. ${ch.chapterTitle.slice(0, 10)}`,
    subtitle: ch.subtitle || '',
    sections: (ch.nodes || []).map((n) => {
      const det = detailsMap?.[n.nodeId] || {};
      return {
        secId: n.nodeId,
        title: det.title || n.title,
        tag: det.tag || n.tag || '核心考点',
        intro: det.intro || n.brief || '',
        points: Array.isArray(det.points) && det.points.length ? det.points : [n.brief || ''],
        formula: det.formula || '',
        mech: det.mech || '',
        trap: det.trap || ''
      };
    })
  }));

  const keynotesPayload = (doc.keynotes || []).map((kn, i) => ({
    chap: kn.chapIndex || i + 1,
    badge: kn.badge || `重点 ${i + 1}`,
    title: kn.title,
    summary: kn.summary || '',
    compare: kn.compare || []
  }));

  const questionsPayload = doc.practiceQuestions || [];
  const initMastered = {};
  for (const [nId, p] of Object.entries(progressMap || {})) {
    if (p?.mastered) initMastered[nId] = true;
  }

  const embeddedData = JSON.stringify({
    docTitle: doc.outline.docTitle || doc.title,
    summary: doc.outline.summary || '',
    storageKey: `exported_wb_${doc.id}`,
    chapters: chaptersPayload,
    keynotes: keynotesPayload,
    questions: questionsPayload,
    initMastered
  }).replace(/<\//g, '<\\/');

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${String(doc.outline.docTitle || '期末复习工作台').replace(/[<>&"]/g, '')}</title>
<style>
  :root {
    --primary: #1b4965; --primary-light: #2c6e91; --primary-soft: #eaf2f8;
    --accent: #2d6a4f; --accent-soft: #e8f5e9; --warn: #d97706; --warn-soft: #fef3c7;
    --danger: #dc2626; --danger-soft: #fee2e2; --bg: #f4f7fa; --card: #ffffff;
    --text: #1e293b; --muted: #64748b; --border: #dbe3ec; --radius: 12px;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; background: var(--bg); color: var(--text); line-height: 1.7; font-size: 15px; }
  header { position: sticky; top: 0; z-index: 100; background: rgba(255,255,255,0.96); backdrop-filter: blur(8px); color: var(--text); border-bottom: 1px solid var(--border); box-shadow: 0 1px 3px rgba(15,23,42,0.04); }
  .topbar { max-width: 1240px; margin: 0 auto; padding: 12px 20px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
  .brand h1 { font-size: 16.5px; font-weight: 700; color: var(--primary); }
  .brand p { font-size: 12px; color: var(--muted); }
  .nav-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
  .nav-btn { background: transparent; color: #475569; border: none; padding: 7px 14px; border-radius: 9px; cursor: pointer; font-size: 13.5px; font-weight: 600; transition: all 0.15s; }
  .nav-btn:hover { background: var(--primary-soft); color: var(--primary); }
  .nav-btn.active { background: var(--primary); color: #fff; }
  main { max-width: 1240px; margin: 22px auto 56px; padding: 0 20px; }
  .view { display: none; }
  .view.active { display: block; }
  .hero { background: linear-gradient(125deg, #1b4965 0%, #245c63 55%, #2d6a4f 100%); color: #fff; border-radius: 16px; padding: 24px 28px; margin-bottom: 18px; }
  .hero h2 { font-size: 21px; margin-bottom: 6px; }
  .hero p { font-size: 13.5px; opacity: 0.92; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; margin-bottom: 18px; }
  .stat { background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 16px 18px; }
  .stat .lbl { font-size: 12.5px; color: var(--muted); }
  .stat .val { font-size: 26px; font-weight: 700; color: var(--primary); margin: 4px 0; }
  .pbar { height: 7px; background: #e2e8f0; border-radius: 99px; overflow: hidden; margin-top: 6px; }
  .pbar > span { display: block; height: 100%; background: linear-gradient(90deg, var(--primary-light), var(--accent)); }
  .grid3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 14px; }
  .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(420px, 1fr)); gap: 16px; }
  .card { background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 18px 20px; margin-bottom: 14px; }
  .pills { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
  .pill { padding: 7px 14px; border-radius: 99px; border: 1px solid var(--border); background: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
  .pill.active { background: var(--primary); color: #fff; border-color: var(--primary); }
  .sec-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; border-bottom: 1px dashed var(--border); padding-bottom: 10px; margin-bottom: 12px; }
  .badge { font-size: 11.5px; padding: 2px 9px; border-radius: 99px; background: var(--primary-soft); color: var(--primary); font-weight: 600; }
  .box-intro { background: #f8fafc; padding: 10px 14px; border-radius: 8px; margin-bottom: 10px; font-size: 14px; }
  .box-f { background: #f8fafc; border-left: 4px solid var(--primary); padding: 10px 14px; border-radius: 0 8px 8px 0; margin: 10px 0; font-family: ui-monospace, Menlo, Consolas, monospace; white-space: pre-wrap; font-size: 13.5px; }
  .box-m { background: var(--accent-soft); border-left: 4px solid var(--accent); padding: 10px 14px; border-radius: 0 8px 8px 0; margin: 10px 0; font-size: 13.5px; color: #1b4332; }
  .box-t { background: var(--warn-soft); border-left: 4px solid var(--warn); padding: 10px 14px; border-radius: 0 8px 8px 0; margin: 10px 0; font-size: 13.5px; color: #78350f; }
  ul.pts { padding-left: 18px; }
  ul.pts li { margin-bottom: 6px; font-size: 14px; }
  table.tbl { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }
  table.tbl th, table.tbl td { border: 1px solid var(--border); padding: 8px 10px; text-align: left; vertical-align: top; }
  table.tbl th { background: #f1f5f9; color: var(--primary); }
  .opt-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 8px; margin: 10px 0; }
  .opt { text-align: left; padding: 9px 12px; border: 1px solid var(--border); border-radius: 8px; background: #f8fafc; cursor: pointer; font-size: 13.5px; }
  .opt.ok { background: #dcfce7; border-color: #16a34a; color: #14532d; font-weight: 600; }
  .opt.err { background: #fee2e2; border-color: #dc2626; color: #7f1d1d; }
  input.inp, textarea.inp { width: 100%; padding: 9px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; font-family: inherit; margin: 8px 0; }
  .btn { padding: 7px 14px; border-radius: 8px; border: 1px solid var(--primary); background: var(--primary); color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
  .btn.ghost { background: #fff; color: var(--primary); }
  .ans-box { margin-top: 10px; padding: 12px 14px; border-radius: 8px; background: #f8fafc; border: 1px solid var(--border); font-size: 13.5px; white-space: pre-wrap; }
</style>
</head>
<body>
<header>
  <div class="topbar">
    <div class="brand">
      <h1 id="docTitle"></h1>
      <p>纯中文期末复习工作台 · 离线单文件便携版（自动保存本机刷题进度）</p>
    </div>
    <nav class="nav-tabs">
      <button class="nav-btn active" onclick="sw('dash',this)">总览看板</button>
      <button class="nav-btn" onclick="sw('chap',this)">章节精讲</button>
      <button class="nav-btn" onclick="sw('kn',this)">重难点突破</button>
      <button class="nav-btn" onclick="sw('prac',this)">专项练习</button>
    </nav>
  </div>
</header>
<main>
  <section id="v-dash" class="view active"></section>
  <section id="v-chap" class="view"></section>
  <section id="v-kn" class="view"></section>
  <section id="v-prac" class="view"></section>
</main>
<script>
const DATA = ${embeddedData};
let state = { mastered: Object.assign({}, DATA.initMastered), ans: {}, curChap: DATA.chapters[0]?.id || 1, fChap: 'all', fType: 'all' };
try { const raw = localStorage.getItem(DATA.storageKey); if (raw) state = Object.assign(state, JSON.parse(raw)); } catch(e){}
function save() { try { localStorage.setItem(DATA.storageKey, JSON.stringify(state)); } catch(e){} }
function fmt(s) { return String(s||'').replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>').replace(/\\$([^$]+)\\$/g, '<code>$1</code>'); }
document.getElementById('docTitle').textContent = DATA.docTitle;

function sw(v, btn) {
  document.querySelectorAll('.view').forEach(el => el.classList.remove('active'));
  document.getElementById('v-' + v).classList.add('active');
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderAll();
}

function renderDash() {
  const totalSec = DATA.chapters.reduce((s,c)=>s+c.sections.length,0);
  const mCnt = Object.values(state.mastered).filter(Boolean).length;
  const pct = totalSec ? Math.round(mCnt*100/totalSec) : 0;
  const doneCnt = Object.values(state.ans).filter(a=>a&&a.done).length;
  const qPct = DATA.questions.length ? Math.round(doneCnt*100/DATA.questions.length) : 0;
  document.getElementById('v-dash').innerHTML =
    '<div class="hero"><h2>' + DATA.docTitle + '</h2><p>' + DATA.summary + '</p></div>' +
    '<div class="stats">' +
      '<div class="stat"><div class="lbl">精讲小节掌握度</div><div class="val">' + mCnt + ' / ' + totalSec + '</div><div class="pbar"><span style="width:' + pct + '%"></span></div></div>' +
      '<div class="stat"><div class="lbl">五大题型完成度</div><div class="val">' + doneCnt + ' / ' + DATA.questions.length + '</div><div class="pbar"><span style="width:' + qPct + '%"></span></div></div>' +
      '<div class="stat"><div class="lbl">重难点对比矩阵</div><div class="val">' + DATA.keynotes.length + ' 组</div></div>' +
    '</div>' +
    '<div class="grid3">' + DATA.chapters.map(c => {
      const cm = c.sections.filter(s=>state.mastered[s.secId]).length;
      return '<div class="card"><h3>' + c.title + '</h3><p style="font-size:13px;color:#64748b;margin:6px 0 12px">' + (c.subtitle||'') + '</p>' +
        '<div style="display:flex;justify-content:space-between;align-items:center"><span class="badge">已掌握 ' + cm + '/' + c.sections.length + '</span>' +
        '<button class="btn ghost" onclick="state.curChap=' + c.id + ';sw(\\'chap\\',document.querySelectorAll(\\'.nav-btn\\')[1])">进入精讲 →</button></div></div>';
    }).join('') + '</div>';
}

function renderChap() {
  const ch = DATA.chapters.find(c=>c.id===state.curChap) || DATA.chapters[0];
  if (!ch) return;
  document.getElementById('v-chap').innerHTML =
    '<div class="pills">' + DATA.chapters.map(c => '<button class="pill ' + (c.id===ch.id?'active':'') + '" onclick="state.curChap=' + c.id + ';renderChap()">' + c.short + '</button>').join('') + '</div>' +
    ch.sections.map(s => {
      const m = !!state.mastered[s.secId];
      return '<div class="card"><div class="sec-head"><div><strong>' + s.title + '</strong> <span class="badge">' + s.tag + '</span></div>' +
        '<button class="btn ' + (m?'':'ghost') + '" onclick="state.mastered[\\'' + s.secId + '\\']=!state.mastered[\\'' + s.secId + '\\'];save();renderChap()">' + (m?'✓ 已掌握':'标记掌握') + '</button></div>' +
        '<div class="box-intro"><strong>【导学概览】</strong>' + fmt(s.intro) + '</div>' +
        '<ul class="pts">' + (s.points||[]).map(p=>'<li>'+fmt(p)+'</li>').join('') + '</ul>' +
        (s.formula ? '<div class="box-f">' + fmt(s.formula) + '</div>' : '') +
        (s.mech ? '<div class="box-m"><strong>【物理机理精析】</strong>' + fmt(s.mech) + '</div>' : '') +
        (s.trap ? '<div class="box-t"><strong>【考试高频陷阱】</strong>' + fmt(s.trap) + '</div>' : '') +
      '</div>';
    }).join('');
}

function renderKn() {
  document.getElementById('v-kn').innerHTML = '<div class="grid2">' + DATA.keynotes.map(k => {
    const tbl = (k.compare && k.compare.length >= 2)
      ? '<table class="tbl"><thead><tr>' + k.compare[0].map(h=>'<th>'+fmt(h)+'</th>').join('') + '</tr></thead><tbody>' +
        k.compare.slice(1).map(r=>'<tr>'+r.map(c=>'<td>'+fmt(c)+'</td>').join('')+'</tr>').join('') + '</tbody></table>'
      : '';
    return '<div class="card"><span class="badge">' + k.badge + '</span><h3 style="margin:8px 0">' + k.title + '</h3><p style="font-size:13.5px;color:#334155">' + fmt(k.summary) + '</p>' + tbl + '</div>';
  }).join('') + '</div>';
}

const TMAP = { term:'名词解释', blank:'填空题', choice:'单选题', short:'简答题', calc:'计算题' };
function renderPrac() {
  const list = DATA.questions.filter(q => (state.fChap==='all' || String(q.chap)===String(state.fChap)) && (state.fType==='all' || q.type===state.fType));
  document.getElementById('v-prac').innerHTML =
    '<div class="pills">' +
      '<button class="pill '+(state.fChap==='all'?'active':'')+'" onclick="state.fChap=\\'all\\';renderPrac()">全部模块</button>' +
      DATA.chapters.map(c=>'<button class="pill '+(String(state.fChap)===String(c.id)?'active':'')+'" onclick="state.fChap='+c.id+';renderPrac()">'+c.short+'</button>').join('') +
    '</div>' +
    '<div class="pills">' +
      ['all','term','blank','choice','short','calc'].map(t=>'<button class="pill '+(state.fType===t?'active':'')+'" onclick="state.fType=\\''+t+'\\';renderPrac()">'+(t==='all'?'全部题型':TMAP[t])+'</button>').join('') +
    '</div>' +
    list.map((q, idx) => {
      const a = state.ans[q.id] || {};
      let body = '';
      if (q.type === 'choice') {
        body = '<div class="opt-grid">' + (q.opts||[]).map((o, oi) => {
          let cls = 'opt';
          if (a.done) { if (oi === q.ans) cls += ' ok'; else if (oi === a.val) cls += ' err'; }
          return '<button class="'+cls+'" onclick="pickChoice(\\''+q.id+'\\','+oi+','+q.ans+')">' + fmt(o) + '</button>';
        }).join('') + '</div>';
      } else if (q.type === 'blank') {
        body = '<div style="display:flex;gap:8px;align-items:center"><input class="inp" id="in_'+q.id+'" value="'+(a.val||'')+'" placeholder="输入填空答案..." /><button class="btn" onclick="chkBlank(\\''+q.id+'\\')">核对</button></div>';
      } else {
        body = '<textarea class="inp" rows="3" id="in_'+q.id+'" placeholder="输入你的推导或作答要点...">'+(a.val||'')+'</textarea><button class="btn ghost" onclick="showSubj(\\''+q.id+'\\')">对照标准答案与采分点</button>';
      }
      const ansHtml = a.done ? '<div class="ans-box"><strong>标准答案：</strong>' + fmt(q.type==='choice' ? ['A','B','C','D'][q.ans] : q.ans) + (q.exp ? '\\n<strong>解析：</strong>'+fmt(q.exp) : '') + (q.points ? '\\n<strong>采分点：</strong>'+q.points.join('；') : '') + '</div>' : '';
      return '<div class="card"><div class="sec-head"><span><span class="badge">'+TMAP[q.type]+'</span> <strong>'+ (idx+1) + '. ' + fmt(q.q) + '</strong></span><span style="font-size:12px;color:#64748b">'+(q.tag||'')+'</span></div>' + body + ansHtml + '</div>';
    }).join('');
}
window.pickChoice = function(id, oi, ans) { state.ans[id] = { val: oi, done: true, ok: oi===ans }; save(); renderPrac(); };
window.chkBlank = function(id) {
  const q = DATA.questions.find(x=>x.id===id);
  const v = (document.getElementById('in_'+id)?.value||'').trim();
  const ok = (q.accept||[q.ans]).some(ac => v.toLowerCase() === String(ac).toLowerCase());
  state.ans[id] = { val: v, done: true, ok }; save(); renderPrac();
};
window.showSubj = function(id) {
  const v = (document.getElementById('in_'+id)?.value||'').trim();
  state.ans[id] = { val: v, done: true, ok: true }; save(); renderPrac();
};
function renderAll() { renderDash(); renderChap(); renderKn(); renderPrac(); }
renderAll();
</script>
</body>
</html>`;

  triggerDownload(
    `${doc.outline.docTitle || '期末复习工作台'}.html`,
    html,
    'text/html;charset=utf-8'
  );
}

/**
 * 3. 导出综合模拟卷（支持空白试卷版 / 含答案解析与阅卷报告版）
 */
export function exportExamMarkdown(exam, includeSolutions = true) {
  if (!exam) return;
  const suffix = includeSolutions ? '含解析' : '空白卷';
  const lines = [
    `# ${exam.title}（${suffix}）`,
    '',
    `> 满分：100 分 ｜ 建议时长：${exam.config?.durationMinutes || 30} 分钟 ｜ 组卷模式：${exam.config?.modeLabel || '智能加权'}`,
    ''
  ];

  if (includeSolutions && exam.gradingReport) {
    lines.push(
      `> **本次实得总分**：${exam.gradingReport.totalScore} / 100 分`,
      `> **薄弱点建议**：${exam.gradingReport.overallFeedback || ''}`,
      ''
    );
  }

  lines.push('---', '');

  const sections = [
    { key: 'mcq', title: '一、单项选择题' },
    { key: 'calculation', title: '二、计算与应用题' },
    { key: 'shortAnswer', title: '三、综合简答题' }
  ];

  let qNo = 1;
  for (const sec of sections) {
    const list = exam.questions?.[sec.key] || [];
    if (list.length === 0) continue;
    lines.push(`## ${sec.title}`, '');

    for (const q of list) {
      lines.push(`### ${qNo}. （${q.points} 分）${q.question}`, '');
      if (q.nodeTitle) {
        lines.push(`*考查知识点：${q.nodeTitle}*`, '');
      }

      if (sec.key === 'mcq') {
        (q.options || []).forEach((opt) => lines.push(`- ${opt}`));
        lines.push('');
        if (includeSolutions) {
          const correctLetter = ['A', 'B', 'C', 'D'][q.correctIndex] || '';
          lines.push(`> **参考答案**：${correctLetter}`);
          lines.push(`> **解析**：${q.explanation || ''}`, '');
        }
      } else {
        if (!includeSolutions) {
          lines.push('答：', '', '', '');
        } else {
          const userAns = exam.answers?.[q.id];
          if (userAns) {
            lines.push(`> **我的作答**：${String(userAns).replace(/\n/g, '\n> ')}`, '');
          }
          lines.push(
            `> **参考答案**：\n> ${(q.referenceAnswer || '').replace(/\n/g, '\n> ')}`,
            ''
          );
          if (q.keyScoringPoints?.length) {
            lines.push(`> **核心踩分点**：${q.keyScoringPoints.join('；')}`, '');
          }
          const itemGrade = exam.gradingReport?.itemGrades?.[q.id];
          if (itemGrade) {
            lines.push(
              `> **AI 阅卷得分**：${itemGrade.earnedPoints} / ${q.points} 分（折合 ${itemGrade.score} 分）`,
              `> **诊断建议**：${itemGrade.suggestion || ''}`,
              ''
            );
          }
        }
      }
      qNo += 1;
    }
  }

  triggerDownload(
    `${exam.title || '综合模拟卷'}_${suffix}.md`,
    lines.join('\n'),
    'text/markdown;charset=utf-8'
  );
}
