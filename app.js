/* Rone Concurseiro: lógica do app */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const subjOf = id => SUBJECTS.find(s => s.id === id);
const bancaOf = id => BANCAS.find(b => b.id === id);

/* ---------- estado e persistência ---------- */
let S = {levels:{}, uf:'DF', sessions:[], lessons:{}, checks:{}, curWeek:0, name:'', photo:''};
let dbDoc = null, dbReady = false, saveT = null, sample = null, assetsApi = null;

try { const l = JSON.parse(localStorage.getItem('rone_v1')); if (l) S = merge(S, l); } catch (e) {}

function merge(a, b) {
  const m = {levels:{...(a.levels||{}), ...(b.levels||{})}, uf:b.uf || a.uf || '', sessions:[], lessons:{...(a.lessons||{}), ...(b.lessons||{})}, checks:{...(a.checks||{}), ...(b.checks||{})}, curWeek:b.curWeek || a.curWeek || 0, name:b.name || a.name || '', photo:b.photo || a.photo || ''};
  const seen = new Set();
  for (const s of [...(a.sessions||[]), ...(b.sessions||[])]) if (!seen.has(s.id)) { seen.add(s.id); m.sessions.push(s); }
  m.sessions.sort((x, y) => x.ts - y.ts);
  return m;
}
function persist() {
  try { localStorage.setItem('rone_v1', JSON.stringify(S)); } catch (e) {}
  clearTimeout(saveT);
  saveT = setTimeout(async () => {
    if (dbDoc && dbReady) { try { await dbDoc.set(JSON.parse(JSON.stringify(S))); } catch (e) {} }
  }, 600);
}
async function initClaude() {
  if (!window.claude?.use) return;
  claude.use('sample').then(s => { sample = s; if (!cur) render(); }).catch(() => {});
  claude.use('assets').then(x => { assetsApi = x; }).catch(() => {});
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    if (!db || !user) return;
    const id = await user.id();
    dbDoc = db.doc('data/users/' + id + '/state');
    const snap = await dbDoc.get();
    if (snap.exists) S = merge(S, snap.data());
    dbReady = !(snap.metadata?.fromCache && !snap.exists);
    persist();
    if (!cur) render();
  } catch (e) {}
}

/* ---------- utilidades ---------- */
const pad = n => String(n).padStart(2, '0');
const dayKey = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const fmtDay = k => { const [y, m, d] = k.split('-'); return d + '/' + m + '/' + y; };
const pct = (a, b) => b ? Math.round(a * 100 / b) : 0;

function md(src) {
  const inl = s => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>');
  let h = '', list = null;
  const close = () => { if (list) { h += '</' + list + '>'; list = null; } };
  for (const raw of esc(src).split('\n')) {
    const l = raw.trimEnd(); let m;
    if (!l.trim()) { close(); continue; }
    if ((m = l.match(/^(#{1,4})\s+(.*)/))) { close(); const n = Math.min(4, Math.max(2, m[1].length)); h += `<h${n}>${inl(m[2])}</h${n}>`; }
    else if ((m = l.match(/^\s*[-*•]\s+(.*)/))) { if (list !== 'ul') { close(); h += '<ul>'; list = 'ul'; } h += '<li>' + inl(m[1]) + '</li>'; }
    else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); h += '<ol>'; list = 'ol'; } h += '<li>' + inl(m[1]) + '</li>'; }
    else if ((m = l.match(/^&gt;\s?(.*)/))) { close(); h += '<blockquote>' + inl(m[1]) + '</blockquote>'; }
    else if (/^---+$/.test(l)) { close(); h += '<hr>'; }
    else { close(); h += '<p>' + inl(l) + '</p>'; }
  }
  close(); return h;
}
function errMsg(e) {
  const c = e && e.code;
  if (c === 'not_granted') return 'Você precisa permitir que esta página use o Claude (aparece um aviso na primeira vez). Recarregue e aceite.';
  if (c === 'rate_limited') return 'Limite de uso atingido por agora. Espere um pouco e tente de novo.';
  if (c === 'cancelled') return 'Cancelado.';
  if (c === 'invalid_json') return 'A resposta veio fora do formato. Tente novamente.';
  if (c === 'session_expired') return 'Sua sessão expirou. Entre de novo no Claude e recarregue.';
  return 'Não consegui falar com o Claude agora. Tente novamente em instantes.';
}

/* ---------- estatísticas ---------- */
function stats() {
  const t = {q:0, h:0, bySubj:{}, byTopic:{}, byDay:{}};
  for (const s of S.sessions) {
    t.q += s.total; t.h += s.hits;
    const a = t.bySubj[s.subj] ||= {q:0, h:0}; a.q += s.total; a.h += s.hits;
    const k = s.subj + '||' + s.topic;
    const b = t.byTopic[k] ||= {q:0, h:0, subj:s.subj, topic:s.topic}; b.q += s.total; b.h += s.hits;
    (t.byDay[s.date] ||= []).push(s);
  }
  const days = Object.keys(t.byDay).sort();
  let streak = 0; const d = new Date();
  if (!t.byDay[dayKey(d)]) d.setDate(d.getDate() - 1);
  while (t.byDay[dayKey(d)]) { streak++; d.setDate(d.getDate() - 1); }
  t.days = days; t.streak = streak;
  return t;
}
function suggestLevel(sid) {
  const a = stats().bySubj[sid]; if (!a || a.q < 30) return null;
  const p = pct(a.h, a.q);
  if (p >= 80 && a.q >= 60) return 'Avançado';
  if (p >= 60) return 'Intermediário';
  return 'Iniciante';
}

/* ---------- navegação ---------- */
let ui = {view:'home', phase:'list', subj:null, topic:null, banca:null};
let cur = null; // sessão de estudo em andamento
let chats = {};

function go(v) {
  if (cur && cur.busy) { cur.abort?.abort(); }
  cur = null; ui = {view:v, phase:'list', subj:null, topic:null, banca:null};
  try { history.replaceState(null, '', '#' + v); } catch (e) {}
  render(); window.scrollTo(0, 0);
}

let lastKey = '';
function render() {
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === ui.view));
  const app = $('#app');
  const key = [ui.view, ui.phase, ui.week, ui.pm, ui.subj, ui.topic, cur && cur.idx].join('|');
  app.className = key !== lastKey ? 'enter' : ''; lastKey = key;
  if (ui.view === 'home') app.innerHTML = vHome();
  else if (ui.view === 'materias') app.innerHTML = vMaterias();
  else if (ui.view === 'ranking') app.innerHTML = vRanking();
  else if (ui.view === 'cronograma') app.innerHTML = vCrono();
  else if (ui.view === 'perfil') app.innerHTML = vPerfil();
  else if (ui.view === 'tutor') app.innerHTML = vTutor();
  const mi = $('#mini'); if (mi) mi.innerHTML = `<span class="ring tx t${tierOf(xpTotal()) + 1}"><img src="${esc(photoSrc() || 'logo.png')}" alt=""></span>`;
  mountChats();
}

/* ---------- CRONOGRAMA MENSAL (plano PMDF em plan.js) ---------- */
const avg = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0;
const curW = () => S.curWeek || 10;
const bid = (w, d, k) => `s${w}-${d}-${k}`;
function doneSet() { return new Set(S.sessions.map(s => s.subj + '||' + s.topic)); }
function blkPct(w, d, k, dn) {
  const b = PLAN[w - 1].d[d].b[k], id = bid(w, d, k);
  if (S.checks[id] !== undefined) return S.checks[id] ? 100 : 0;
  if (b.done) return 100;
  if (b.m in MANUAL) return 0;
  const key = b.m + '||' + b.t;
  return dn.has(key) ? 100 : (S.lessons[key] ? 50 : 0);
}
const dayPct = (w, d, dn) => avg(PLAN[w - 1].d[d].b.map((_, k) => blkPct(w, d, k, dn)));
const weekPct = (w, dn) => avg([0, 1, 2, 3, 4, 5, 6].map(d => dayPct(w, d, dn)));
const monthPct = (m, dn) => avg([1, 2, 3, 4].map(i => weekPct(m * 4 + i, dn)));
const todayIdx = () => (new Date().getDay() + 6) % 7;
const pbar = (label, p, cls) => `<div style="margin:6px 0"><div style="display:flex;justify-content:space-between;font-size:12px;color:var(--mut)"><span>${label}</span><b style="color:var(--gold2)">${p}%</b></div><div class="bar ${cls || ''}"><i style="width:${p}%"></i></div></div>`;
function blkHTML(w, d, k, dn) {
  const b = PLAN[w - 1].d[d].b[k], p = blkPct(w, d, k, dn), manual = b.m in MANUAL;
  const label = manual ? (b.n || MANUAL[b.m]) : subjOf(b.m).nome;
  const hora = b.h || (d < 5 ? HORA_SEM[k] : d === 5 ? HORA_SAB[k] : HORA_DOM[k]);
  const st = p === 100 ? 'Concluída' : p === 50 ? 'Aula ✔ · Bateria pendente' : 'Pendente';
  const at = `data-w="${w}" data-d="${d}" data-k="${k}"`;
  return `<div class="bw"><button class="blk ${p === 100 ? 'done' : ''}" data-act="${manual ? 'chk' : 'plan'}" ${at}><small>${hora} · ${esc(label)}</small>${esc(b.t)}<small>${st}</small><div class="bar"><i style="width:${p}%"></i></div></button>
    ${manual ? '' : `<button class="chk ${p === 100 ? 'on' : ''}" title="Marcar como concluída" data-act="chk" ${at}>✔</button>`}</div>`;
}
function vCrono() {
  const dn = doneSet(), cw = curW(), nm = PLAN.length / 4;
  const pm = ui.pm ?? Math.floor((cw - 1) / 4);
  const wk = ui.week ?? (Math.floor((cw - 1) / 4) === pm ? cw : pm * 4 + 1);
  const days = [0, 1, 2, 3, 4, 5, 6].map(d => {
    const isT = wk === cw && d === todayIdx();
    return `<div class="card day ${isT ? 'today' : ''}"><h4>${DIAS[d]} ${isT ? '<span class="tag">HOJE</span>' : ''}</h4>
      ${pbar('Progresso do dia', dayPct(wk, d, dn))}
      ${PLAN[wk - 1].d[d].b.map((_, k) => blkHTML(wk, d, k, dn)).join('')}</div>`;
  }).join('');
  return `<h2 class="t" style="margin-top:6px">Cronograma mensal</h2>
  <div class="card gold">
    <div class="row">${Array.from({length:nm}, (_, m) => `<button class="btn ${m === pm ? '' : 'ghost'} sm" data-act="pm" data-m="${m}">MÊS ${m + 1} · ${monthPct(m, dn)}%</button>`).join('')}</div>
    ${pbar('Conclusão do Mês ' + (pm + 1), monthPct(pm, dn))}
    <div class="row" style="margin-top:12px">${[1, 2, 3, 4].map(i => { const w = pm * 4 + i; return `<button class="btn ${w === wk ? '' : 'ghost'} sm" data-act="week" data-w="${w}">SEMANA ${w} · ${weekPct(w, dn)}%</button>`; }).join('')}</div>
    <h3 style="margin:14px 0 0;color:var(--gold2);font-size:16px">Semana ${wk}: ${esc(PLAN[wk - 1].tema)}</h3>
    ${pbar('Conclusão da Semana ' + wk, weekPct(wk, dn))}
    <div class="row" style="justify-content:space-between;margin-top:6px"><span style="color:var(--mut);font-size:12px">Aula concluída vale 50%, bateria concluída vale 100%. Use o ✔ para marcar uma aula como feita.</span>
      ${wk === cw ? '<span class="tag">SEMANA ATUAL</span>' : `<button class="btn ghost sm" data-act="cw">Definir como semana atual</button>`}</div>
  </div>
  <div class="grid g3" style="margin-top:14px">${days}</div>`;
}

/* ---------- INÍCIO ---------- */
function vHome() {
  const t = stats(), dn = doneSet(), cw = curW(), d = todayIdx(), pm = Math.floor((cw - 1) / 4);
  return `
  <section class="hero">
    <div>
      <div class="kick">//FOCOKVEIRA <span>Foco total: Polícia Militar</span></div>
      <h1>Estude como<br>quem vai<br><span>vestir a farda.</span></h1>
      <p>Aulas, baterias de 30 questões e tutor 24h para a sua aprovação na PM${S.uf ? '-' + S.uf : ''}.</p>
      <div class="row">
        <button class="btn" data-act="nav" data-v="cronograma">Cronograma mensal</button>
        <button class="btn ghost" data-act="nav" data-v="materias">Escolher matéria</button>
        <label style="color:var(--mut);font:400 12px var(--mono);letter-spacing:.08em">PM-
          <select data-act-change="uf"><option value="">UF</option>${UFS.map(u => `<option ${S.uf === u ? 'selected' : ''}>${u}</option>`).join('')}</select>
        </label>
      </div>
    </div>
    <img class="big" src="logo.png" alt="">
  </section>
  <div class="grid g4" style="margin-top:14px">
    <div class="card stat"><b>${t.q}</b><span>Questões feitas</span></div>
    <div class="card stat"><b>${pct(t.h, t.q)}%</b><span>Taxa de acerto</span></div>
    <div class="card stat"><b>${t.days.length}</b><span>Dias estudados</span></div>
    <div class="card stat"><b>${t.streak}</b><span>Dias seguidos</span></div>
  </div>
  <h2 class="t">Missão de hoje <small>${DIAS[d]} · Semana ${cw} · Mês ${pm + 1}</small></h2>
  <div class="grid g2"><div class="card day today">
      ${PLAN[cw - 1].d[d].b.map((_, k) => blkHTML(cw, d, k, dn)).join('')}</div>
    <div class="card gold"><h3 style="margin:0 0 4px;color:var(--gold2);font-size:15px">Semana ${cw}: ${esc(PLAN[cw - 1].tema)}</h3>
      ${pbar('Conclusão do dia', dayPct(cw, d, dn))}${pbar('Conclusão da semana', weekPct(cw, dn))}${pbar('Conclusão do mês', monthPct(pm, dn))}
      <button class="btn ghost sm" style="margin-top:10px" data-act="nav" data-v="cronograma">Abrir cronograma completo</button></div></div>`;
}

/* ---------- MATÉRIAS e fluxo de estudo ---------- */
function vMaterias() {
  const p = ui.phase;
  if (p === 'list') return vSubjList();
  const sj = subjOf(ui.subj);
  const crumb = `<div class="crumb"><a data-act="nav" data-v="materias">Matérias</a> › <a data-act="back-topics">${esc(sj.nome)}</a>${ui.topic ? ' › ' + esc(ui.topic) : ''}${ui.banca ? ' › ' + esc(ui.banca) : ''}</div>`;
  if (p === 'topics') return vTopics(sj);
  if (p === 'banca') return crumb + vBanca();
  if (p === 'lesson') return crumb + vLesson();
  if (p === 'loadq') return crumb + `<div class="card gold" style="text-align:center;padding:40px"><div class="spin"></div><span id="qStatus">Elaborando a bateria...</span>
    <p style="color:var(--mut);font-size:13px">São 30 questões no estilo ${esc(ui.banca)}. Leva cerca de um minuto.</p></div>`;
  if (p === 'quiz') return vQuiz();
  if (p === 'result') return vResult();
  return '';
}
function vSubjList() {
  const t = stats();
  return `<h2 class="t" style="margin-top:6px">Escolha a matéria</h2>
  <div class="grid g2">${SUBJECTS.map(s => {
    const a = t.bySubj[s.id];
    return `<div class="card subj" data-act="subj" data-id="${s.id}"><div class="ico">${esc(s.ico)}</div>
      <div style="flex:1"><b>${esc(s.nome)}</b><small>${s.topics.length} conteúdos · ${a ? a.q + ' questões · ' + pct(a.h, a.q) + '% de acerto' : 'ainda não iniciada'}</small>
      <div class="bar"><i style="width:${a ? pct(a.h, a.q) : 0}%"></i></div></div></div>`;
  }).join('')}</div>`;
}
function vTopics(sj) {
  const lv = S.levels[sj.id] || 'Iniciante', sug = suggestLevel(sj.id), t = stats();
  return `<div class="crumb"><a data-act="nav" data-v="materias">Matérias</a> › ${esc(sj.nome)}</div>
  <div class="card gold"><h2 style="margin:0 0 8px;color:var(--gold2)">${esc(sj.nome)}</h2>
    <div style="color:var(--mut);font-size:13px;margin-bottom:6px">Seu nível nesta matéria (a aula é montada em cima dele):</div>
    <div>${LEVELS.map(l => `<span class="pill ${l === lv ? 'on' : ''}" style="cursor:pointer" data-act="level" data-l="${l}">${l}</span>`).join('')}</div>
    <div style="margin-top:10px"><button class="btn ghost sm" data-act="tutorOf" data-id="${sj.id}">Falar com o tutor de ${esc(sj.nome)}</button></div>
    ${sug && sug !== lv ? `<div class="warn" style="margin-top:6px">Pelo seu desempenho, o nível sugerido é <b>${sug}</b>. <a style="color:var(--gold2);cursor:pointer" data-act="level" data-l="${sug}">Aplicar</a></div>` : ''}
  </div>
  <h2 class="t">Escolha o conteúdo</h2>
  ${sj.topics.map((tp, i) => { const a = t.byTopic[sj.id + '||' + tp]; return `<button class="topic" data-act="topic" data-i="${i}"><span>${esc(tp)}</span><em>${a ? a.q + ' q · ' + pct(a.h, a.q) + '%' : 'novo'}</em></button>`; }).join('')}
  <div class="card" style="margin-top:14px"><div style="color:var(--mut);font-size:13px;margin-bottom:6px">Outro conteúdo do seu edital:</div>
    <div class="row" style="flex-wrap:nowrap"><input type="text" id="customTopic" placeholder="Digite o conteúdo"><button class="btn" data-act="custom">Usar</button></div></div>`;
}
function vBanca() {
  return `<h2 class="t" style="margin-top:6px">Qual banca você quer focar neste conteúdo?</h2>
  <div class="grid g2">${BANCAS.map(b => `<div class="card banca" data-act="banca" data-id="${b.id}"><h3>${b.id}</h3><p>${esc(b.desc)}</p></div>`).join('')}</div>`;
}
function vLesson() {
  return `<div class="card gold lesson" id="lessonBody"></div>
  <div id="lessonActions" style="margin-top:14px"></div>
  <div id="lessonChat"></div>`;
}

/* chamada ao Claude: aula */
async function startLesson() {
  const sj = subjOf(ui.subj), b = bancaOf(ui.banca), lv = S.levels[sj.id] || 'Iniciante';
  const h = stats().byTopic[sj.id + '||' + ui.topic];
  const hist = h ? `Histórico dela neste conteúdo: ${pct(h.h, h.q)}% de acerto em ${h.q} questões${pct(h.h, h.q) < 60 ? ' (precisa reforçar os fundamentos)' : ''}.` : 'Primeiro contato dela com este conteúdo.';
  cur = {subj:sj.id, topic:ui.topic, banca:b.id, level:lv, lesson:'', busy:true, abort:new AbortController()};
  ui.phase = 'lesson'; render();
  const body = $('#lessonBody'), act = $('#lessonActions');
  body.innerHTML = '<div class="spin"></div>Preparando sua aula...';
  if (!sample) { body.innerHTML = '<p class="warn">O Claude não está disponível nesta visualização. Abra a página dentro do Claude e permita o uso.</p>'; cur.busy = false; return; }
  const prompt = `Você é um professor experiente em concursos de Polícia Militar, especialista na banca ${b.id}.
Aluna: nível ${lv} em ${sj.nome}. ${hist} Concurso alvo: PM${S.uf ? '-' + S.uf : ' (estado não informado: use a regra geral e avise onde a legislação estadual muda)'}.
Dê a aula completa sobre "${ui.topic}" (${sj.nome}), ajustada ao nível dela e focada em como a ${b.id} cobra: ${b.style}.
Use Markdown, sem tabelas, com estas seções (##):
## Visão geral (por que cai em prova de PM)
## Conteúdo essencial (explicação direta com ### subtítulos, listas, exemplos do dia a dia policial; cite artigos de lei quando couber)
## Como a ${b.id} cobra (armadilhas e pegadinhas; use > para destacar cada pegadinha)
## Macetes e mnemônicos
## Resumo para revisar (10 tópicos curtos)
Português do Brasil, tom de professor motivador, entre 1000 e 1400 palavras. Cite artigos, leis e súmulas só quando tiver certeza; se houver dúvida, diga para conferir na lei seca. Não faça perguntas no final e não inclua questões (elas vêm depois).`;
  try {
    const r = await sample(prompt, {cache:false, signal:cur.abort.signal, onText:({text}) => { if (cur) { cur.lesson = text; body.innerHTML = md(text); } }});
    cur.lesson = r.text; S.lessons[sj.id + '||' + ui.topic] = Date.now(); persist();
    body.innerHTML = md(r.text) + (r.truncated ? '<p class="warn">A aula foi cortada por limite de tamanho. Peça ao tutor para continuar.</p>' : '');
    act.innerHTML = `<div class="card gold row" style="justify-content:space-between"><div><b style="color:var(--gold2)">Aula concluída.</b><div style="color:var(--mut);font-size:13px">Tire dúvidas com o tutor abaixo ou parta para a bateria.</div></div><button class="btn" data-act="startQuiz">Iniciar bateria de 30 questões</button></div>`;
    chats.lesson = {turns:[], subj:sj.id, ctx:`Aula que acabou de ser dada (${sj.nome} — ${ui.topic}, banca ${b.id}, nível ${lv}):\n` + r.text.slice(0, 7000), busy:false, hello:'Terminou a aula? Mande sua dúvida sobre este conteúdo, a qualquer hora.'};
    $('#lessonChat').innerHTML = chatHTML('lesson'); drawChat('lesson');
  } catch (e) {
    if (e.code === 'cancelled') return;
    body.innerHTML = (cur.lesson ? md(cur.lesson) : '') + `<p class="warn">${esc(errMsg(e))}</p>`;
    act.innerHTML = `<button class="btn" data-act="retryLesson">Tentar de novo</button>`;
  } finally { if (cur) cur.busy = false; }
}

/* chamada ao Claude: questões */
function qPrompt(n, k, tot) {
  const sj = subjOf(cur.subj), b = bancaOf(cur.banca);
  const focus = k === 1 ? 'conceitos fundamentais, literalidade e definições' : 'aplicação em casos práticos da rotina policial militar, exceções e pegadinhas';
  return `Você é professor e elaborador de questões da banca ${b.id} para concursos de Polícia Militar${S.uf ? ' (PM-' + S.uf + ')' : ''}.
Elabore EXATAMENTE ${n} questões INÉDITAS sobre "${cur.topic}" (${sj.nome}), nível ${cur.level} com dificuldade progressiva, no estilo real da ${b.id}: ${b.style}.
Este é o lote ${k} de ${tot}; foque em ${focus}, sem repetir ideias entre as questões.
${b.ce ? 'Cada questão é um item para julgar Certo ou Errado (g = "C" ou "E"); cerca de metade Certo e metade Errado; não use alternativas.' : 'Cada questão tem 5 alternativas em "a" (texto puro, sem a letra no início), só uma correta (g = "A" a "E"); distribua o gabarito de forma equilibrada.'}
"c" é o comentário do professor em 2 a 4 frases: por que está certo ou errado e qual a pegadinha; cite lei só se tiver certeza.
Responda SOMENTE com um array JSON, sem markdown: [{"e":"enunciado","a":["..."],"g":"X","c":"comentário"}] (omita "a" nos itens Certo/Errado).`;
}
function cleanQ(arr, ce) {
  if (!Array.isArray(arr)) return [];
  return arr.filter(q => q && typeof q.e === 'string' && typeof q.c === 'string' && (ce ? (q.g === 'C' || q.g === 'E') :
    (Array.isArray(q.a) && q.a.length >= 4 && 'ABCDE'.slice(0, q.a.length).includes(q.g)))).map(q => ({e:q.e, a:ce ? null : q.a.map(String), g:q.g, c:q.c}));
}
async function startQuiz() {
  const b = bancaOf(cur.banca);
  ui.phase = 'loadq'; cur.busy = true; cur.abort = new AbortController(); render();
  const st = $('#qStatus'), ctl = cur.abort;
  const run = (n, k, tot) => sample.json(qPrompt(n, k, tot), {cache:false, signal:ctl.signal}).then(a => cleanQ(a, !!b.ce));
  try {
    const rs = await Promise.allSettled([run(15, 1, 2), run(15, 2, 2)]);
    let qs = rs.flatMap(r => r.status === 'fulfilled' ? r.value : []);
    if (rs.every(r => r.status === 'rejected' && r.reason?.code === 'cancelled')) return;
    if (qs.length < 30 && !ctl.signal.aborted) {
      if (st) st.textContent = 'Completando a bateria...';
      try { qs = qs.concat(await run(30 - qs.length + 2, 2, 2)); } catch (e) {}
    }
    if (qs.length < 30) {
      const first = rs.find(r => r.status === 'rejected');
      throw first ? first.reason : {code:'invalid_json'};
    }
    cur.questions = qs.slice(0, Math.max(30, Math.min(qs.length, 32)));
    cur.answers = []; cur.idx = 0; cur.t0 = Date.now(); ui.phase = 'quiz';
  } catch (e) {
    if (e.code === 'cancelled') return;
    ui.phase = 'lesson'; render();
    $('#lessonBody').innerHTML = md(cur.lesson);
    $('#lessonActions').innerHTML = `<div class="card gold"><p class="warn">${esc(errMsg(e))}</p><button class="btn" data-act="startQuiz">Tentar gerar a bateria de novo</button></div>`;
    chats.lesson && ($('#lessonChat').innerHTML = chatHTML('lesson'), drawChat('lesson'));
    cur.busy = false; return;
  }
  cur.busy = false; render(); window.scrollTo(0, 0);
}

function vQuiz() {
  const q = cur.questions[cur.idx], n = cur.questions.length, b = bancaOf(cur.banca);
  const ans = cur.answers[cur.idx], done = ans !== undefined;
  const hits = cur.answers.filter((a, i) => a === cur.questions[i].g).length;
  let opts;
  if (b.ce) {
    opts = `<div class="ce">${['C', 'E'].map(l => `<button class="opt ${done ? (l === q.g ? 'right' : (l === ans ? 'wrong' : '')) : ''}" ${done ? 'disabled' : ''} data-act="ans" data-l="${l}">${l === 'C' ? 'CERTO' : 'ERRADO'}</button>`).join('')}</div>`;
  } else {
    opts = q.a.map((t, i) => { const l = 'ABCDE'[i]; return `<button class="opt ${done ? (l === q.g ? 'right' : (l === ans ? 'wrong' : '')) : ''}" ${done ? 'disabled' : ''} data-act="ans" data-l="${l}"><b>${l})</b><span>${esc(t)}</span></button>`; }).join('');
  }
  return `<div class="crumb"><a data-act="nav" data-v="materias">Matérias</a> › ${esc(subjOf(cur.subj).nome)} › ${esc(cur.topic)} › Bateria ${esc(cur.banca)}</div>
  <div class="card gold q">
    <div class="qh"><span>Questão ${cur.idx + 1} de ${n}</span><span>Acertos: ${hits}/${cur.answers.length}</span></div>
    <div class="bar" style="margin:0 0 14px"><i style="width:${(cur.idx + (done ? 1 : 0)) * 100 / n}%"></i></div>
    <p style="margin-top:0">${esc(q.e)}</p>${opts}
    ${done ? `<div class="expl"><b style="color:${ans === q.g ? 'var(--ok)' : 'var(--bad)'}">${ans === q.g ? 'Acertou!' : 'Errou.'}</b> Gabarito: <b>${b.ce ? (q.g === 'C' ? 'CERTO' : 'ERRADO') : q.g}</b><br>${esc(q.c)}</div>
    <div style="margin-top:14px;text-align:right"><button class="btn" data-act="next">${cur.idx + 1 < n ? 'Próxima questão' : 'Ver resultado'}</button></div>` : ''}
  </div>
  <div style="margin-top:12px"><button class="btn ghost sm" data-act="finish">Encerrar bateria agora</button></div>`;
}

function finishQuiz() {
  const answered = cur.answers.length;
  if (!answered) { ui.phase = 'lesson'; render(); $('#lessonBody').innerHTML = md(cur.lesson); return; }
  const hits = cur.answers.filter((a, i) => a === cur.questions[i].g).length;
  const tierBefore = tierOf(xpTotal());
  const rec = {id:Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ts:Date.now(), date:dayKey(new Date()),
    subj:cur.subj, topic:cur.topic, banca:cur.banca, level:cur.level, total:answered, hits};
  S.sessions.push(rec); persist();
  cur.rec = rec;
  const tierAfter = tierOf(xpTotal()); cur.levelUp = tierAfter > tierBefore ? tierAfter : null;
  const errs = cur.questions.map((q, i) => ({q, a:cur.answers[i], i})).filter(x => x.a !== undefined && x.a !== x.q.g);
  chats.result = {turns:[], busy:false, subj:cur.subj, hello:'Errou alguma questão? Me diga o número e eu explico o raciocínio.',
    ctx:`A aluna acabou de fazer uma bateria de ${answered} questões estilo ${cur.banca} sobre "${cur.topic}" (${subjOf(cur.subj).nome}) e acertou ${hits}. Questões que ela errou:\n` +
      errs.slice(0, 12).map(x => `Q${x.i + 1}: ${x.q.e} | gabarito ${x.q.g} | marcou ${x.a} | comentário: ${x.q.c}`).join('\n')};
  ui.phase = 'result'; render(); window.scrollTo(0, 0);
}
function vResult() {
  const b = bancaOf(cur.banca), r = cur.rec, n = r.total, h = r.hits, err = n - h;
  const qs = cur.questions.map((q, i) => ({q, a:cur.answers[i], i})).filter(x => x.a !== undefined);
  const nota = b.ce ? `<div style="text-align:center;color:var(--mut);margin-top:6px">Nota Cebraspe (certos − errados): <b style="color:var(--gold2)">${h - err}</b></div>` : '';
  return `<div class="crumb"><a data-act="nav" data-v="materias">Matérias</a> › ${esc(subjOf(cur.subj).nome)} › ${esc(cur.topic)} › Resultado</div>
  ${cur.levelUp != null ? `<div class="pcard tx t${cur.levelUp + 1}" style="margin-bottom:12px"><div class="pin"><div class="kick">//SUBIU DE NÍVEL</div><h2 style="margin:4px 0">${esc(TIERS[cur.levelUp].n)} · ${esc(TIERS[cur.levelUp].c)}</h2><div>Nova cor de maestria desbloqueada no seu perfil.</div></div></div>` : ''}
  <div class="card gold"><div class="big-score">${pct(h, n)}%</div>
    <div style="text-align:center;color:var(--mut)">${h} acertos · ${err} erros · ${n} questões</div>${nota}
    <div class="row" style="justify-content:center;margin-top:16px">
      <button class="btn" data-act="again">Nova bateria deste conteúdo</button>
      <button class="btn ghost" data-act="back-topics">Outro conteúdo</button>
      <button class="btn ghost" data-act="nav" data-v="ranking">Ver ranking</button></div>
    <p style="text-align:center;color:var(--mut);font-size:13px;margin-bottom:0">Resultado salvo no seu ranking.</p></div>
  <div id="resultChat">${chatHTML('result')}</div>
  <h2 class="t">Revisão das questões</h2>
  <div class="card">${qs.map(x => `<div class="rv"><b>${x.i + 1}.</b> ${esc(x.q.e)}<br>
    <span class="${x.a === x.q.g ? 'ok' : 'no'}">Sua resposta: ${b.ce ? (x.a === 'C' ? 'CERTO' : 'ERRADO') : x.a}</span> · Gabarito: ${b.ce ? (x.q.g === 'C' ? 'CERTO' : 'ERRADO') : x.q.g}
    <div style="color:var(--mut);margin-top:4px">${esc(x.q.c)}</div></div>`).join('')}</div>`;
}

/* ---------- PERFIL / MAESTRIA ---------- */
const TIERS = [
  {n:'Recruta', c:'Aço', r:'Comum', xp:0},
  {n:'Aspirante', c:'Camuflado', r:'Incomum', xp:500},
  {n:'Cadete', c:'Sangue', r:'Raro', xp:1500},
  {n:'Sargento', c:'Rubi', r:'Raro', xp:3500},
  {n:'Subtenente', c:'Gelo', r:'Épico', xp:7000},
  {n:'Tenente', c:'Opala', r:'Épico', xp:12000},
  {n:'Capitão', c:'Ouro', r:'Lendário', xp:20000},
  {n:'Coronel', c:'Nebulosa', r:'Mítico', xp:32000}
];
function xpTotal() {
  const dn = doneSet(); let x = 0;
  for (const s of S.sessions) x += s.total * 2 + s.hits * 3;
  x += Object.keys(S.lessons).length * 10;
  for (let w = 1; w <= PLAN.length; w++) for (let d = 0; d < 7; d++) for (let k = 0; k < PLAN[w - 1].d[d].b.length; k++) if (blkPct(w, d, k, dn) === 100) x += 15;
  return x;
}
function tierOf(xp) { let i = 0; TIERS.forEach((t, j) => { if (xp >= t.xp) i = j; }); return i; }
function photoSrc() {
  if (S.photo) return '/_blob/' + S.photo;
  try { return localStorage.getItem('rone_photo') || ''; } catch (e) { return ''; }
}
function vPerfil() {
  const t = stats(), xp = xpTotal(), ti = tierOf(xp), T = TIERS[ti], nx = TIERS[ti + 1];
  const p = nx ? Math.min(100, Math.round((xp - T.xp) * 100 / (nx.xp - T.xp))) : 100;
  const dn = doneSet(), cw = curW(), pm = Math.floor((cw - 1) / 4);
  const subs = Object.entries(t.bySubj).map(([id, a]) => ({id, ...a, p:pct(a.h, a.q)})).sort((x, y) => y.p - x.p || y.q - x.q).slice(0, 5);
  const ph = photoSrc();
  return `<div class="pcard tx t${ti + 1}"><div class="pin">
    <label class="ring tx t${ti + 1} big" for="photoIn" title="Trocar foto"><img src="${esc(ph || 'logo.png')}" alt=""><span class="cam">Trocar foto</span></label>
    <input type="file" id="photoIn" accept="image/*" hidden>
    <div class="pinfo">
      <div class="kick">//NÍVEL ${ti + 1} DE ${TIERS.length} · ${esc(T.r)}</div>
      <input type="text" id="pname" class="pname" maxlength="28" placeholder="Seu nome" value="${esc(S.name)}" data-act-change="pname">
      <div class="ptitle">${esc(T.n)} <span>· Maestria ${esc(T.c)}</span></div>
      <div class="xpbar"><i style="width:${p}%"></i></div>
      <div class="xpl">${xp.toLocaleString('pt-BR')} XP ${nx ? '· faltam ' + (nx.xp - xp).toLocaleString('pt-BR') + ' XP para ' + esc(nx.n) + ' (' + esc(nx.c) + ')' : '· nível máximo atingido'}</div>
      <div id="photoMsg" class="xpl"></div>
    </div></div></div>
  <div class="grid g4" style="margin-top:14px">
    <div class="card stat"><b>${t.q}</b><span>Questões feitas</span></div>
    <div class="card stat"><b>${t.h}</b><span>Acertos</span></div>
    <div class="card stat"><b>${pct(t.h, t.q)}%</b><span>Taxa de acerto</span></div>
    <div class="card stat"><b>${t.streak}</b><span>Dias seguidos</span></div>
  </div>
  <div class="grid g2" style="margin-top:12px">
    <div class="card"><h3 style="margin:0 0 6px;font-size:18px">Matérias que mais domino</h3>${subs.length ? subs.map((s, i) => `<div class="rk"><div><div style="font-size:14px">${i + 1}. ${esc(subjOf(s.id).nome)}</div><div class="bar"><i style="width:${s.p}%"></i></div></div><b style="color:var(--gold)">${s.p}% <small style="color:var(--mut);font-weight:400">(${s.q} q)</small></b></div>`).join('') : '<p style="color:var(--mut)">Faça sua primeira bateria para aparecer aqui.</p>'}</div>
    <div class="card"><h3 style="margin:0 0 6px;font-size:18px">Cronograma</h3>${pbar('Mês ' + (pm + 1), monthPct(pm, dn))}${pbar('Semana ' + cw, weekPct(cw, dn))}${pbar('Plano completo (24 semanas)', avg([0, 1, 2, 3, 4, 5].map(m => monthPct(m, dn))))}
      <button class="btn ghost sm" style="margin-top:8px" data-act="nav" data-v="ranking">Ver ranking completo</button></div>
  </div>
  <h2 class="t">Níveis de maestria <small>quanto mais evolui, mais rara a cor</small></h2>
  <div class="grid g4">${TIERS.map((x, i) => `<div class="card sw ${i > ti ? 'lock' : ''} ${i === ti ? 'now' : ''}"><div class="swb tx t${i + 1}"></div>
    <b>${i + 1}. ${esc(x.n)}</b><div class="mono">${esc(x.c)} · ${esc(x.r)}</div><div class="mono">${x.xp.toLocaleString('pt-BR')} XP${i === ti ? ' · VOCÊ ESTÁ AQUI' : i > ti ? ' · BLOQUEADO' : ' · CONQUISTADO'}</div></div>`).join('')}</div>
  <div class="card" style="margin-top:14px;color:var(--mut);font-size:13px"><b style="color:var(--txt)">Como ganhar XP:</b> cada questão respondida vale 2 XP, cada acerto soma mais 3 XP, cada aula concluída vale 10 XP e cada bloco do cronograma concluído vale 15 XP.</div>`;
}
async function setPhoto(file) {
  const msg = $('#photoMsg'); if (!file) return;
  try {
    msg.textContent = 'Processando a foto...';
    const bmp = await createImageBitmap(file), s = Math.min(bmp.width, bmp.height), c = document.createElement('canvas');
    c.width = c.height = 384; c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 384, 384);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .85));
    if (assetsApi) {
      const up = await assetsApi.upload(blob); S.photo = up.id; persist();
    } else {
      localStorage.setItem('rone_photo', c.toDataURL('image/jpeg', .8));
    }
    render();
  } catch (e) { msg.textContent = 'Não consegui salvar a foto. Tente outra imagem.'; }
}

/* ---------- RANKING ---------- */
function vRanking() {
  const t = stats();
  if (!t.q) return `<h2 class="t" style="margin-top:6px">Ranking</h2><div class="card gold" style="text-align:center;padding:40px"><img class="logo" style="width:90px;height:90px" src="logo.png" alt=""><p style="color:var(--mut)">Nada por aqui ainda. Faça sua primeira bateria e a sua evolução aparece aqui.</p><button class="btn" data-act="nav" data-v="materias">Estudar agora</button></div>`;
  const subs = Object.entries(t.bySubj).map(([id, a]) => ({id, ...a, p:pct(a.h, a.q)})).sort((x, y) => y.p - x.p || y.q - x.q);
  const tops = Object.values(t.byTopic).map(a => ({...a, p:pct(a.h, a.q)})).sort((x, y) => y.p - x.p || y.q - x.q);
  const bar = (name, p, q, cls) => `<div class="rk"><div><div style="font-size:14px">${esc(name)}</div><div class="bar ${cls || ''}"><i style="width:${p}%"></i></div></div><b style="color:var(--gold2)">${p}% <small style="color:var(--mut);font-weight:400">(${q} q)</small></b></div>`;
  const dom = subs.slice(0, 6), weak = tops.filter(x => x.q >= 10).slice(-5).reverse();
  const days = [...t.days].reverse();
  return `<h2 class="t" style="margin-top:6px">Painel geral</h2>
  <div class="grid g4">
    <div class="card stat"><b>${t.q}</b><span>Questões até hoje</span></div>
    <div class="card stat"><b>${t.h}</b><span>Acertos</span></div>
    <div class="card stat"><b>${t.q - t.h}</b><span>Erros</span></div>
    <div class="card stat"><b>${pct(t.h, t.q)}%</b><span>Taxa geral de acerto</span></div>
  </div>
  <div class="grid g2" style="margin-top:12px">
    <div class="card"><h3 style="margin:0 0 6px;color:var(--gold2)">Matérias que mais domino</h3>${dom.map((s, i) => bar((i + 1) + '. ' + subjOf(s.id).nome, s.p, s.q)).join('')}</div>
    <div class="card"><h3 style="margin:0 0 6px;color:var(--gold2)">Conteúdos que mais domino</h3>${tops.slice(0, 6).map((s, i) => bar((i + 1) + '. ' + s.topic, s.p, s.q)).join('')}</div>
  </div>
  ${weak.length ? `<div class="card" style="margin-top:12px"><h3 style="margin:0 0 6px;color:var(--gold2)">Pontos a reforçar</h3>${weak.map(s => bar(s.topic + ' · ' + subjOf(s.subj).nome, s.p, s.q, 'bad')).join('')}</div>` : ''}
  <h2 class="t">Histórico por data</h2>
  <div class="card" style="overflow-x:auto"><table><tr><th>Data</th><th>O que estudei</th><th>Questões</th><th>Acertos</th><th>Erros</th><th>Taxa</th></tr>
  ${days.map(d => { const L = t.byDay[d], q = L.reduce((a, s) => a + s.total, 0), h = L.reduce((a, s) => a + s.hits, 0);
    return `<tr><td><b>${fmtDay(d)}</b></td><td>${L.map(s => `<div>${esc(subjOf(s.subj)?.nome || s.subj)} — ${esc(s.topic)} <span style="color:var(--mut)">(${esc(s.banca)}, ${s.total}q, ${pct(s.hits, s.total)}%)</span></div>`).join('')}</td>
    <td>${q}</td><td class="ok">${h} (${pct(h, q)}%)</td><td class="no">${q - h} (${pct(q - h, q)}%)</td>
    <td style="min-width:90px"><div class="bar"><i style="width:${pct(h, q)}%"></i></div></td></tr>`; }).join('')}</table></div>
  <div style="margin-top:16px"><button class="btn ghost sm" data-act="reset">${ui.confirmReset ? 'Clique de novo para apagar tudo' : 'Apagar histórico'}</button></div>`;
}

/* ---------- TUTOR (um por matéria) ---------- */
const TUTORS = [...SUBJECTS, {id:'red', nome:'Redação Discursiva'}];
const tutorOf = id => TUTORS.find(t => t.id === id);
let lastTutor = 'port';
function tutorChat(id) {
  const t = tutorOf(id), key = 'tutor_' + id;
  chats[key] ||= {turns:[], busy:false, subj:id, ctx:`Conversa livre com o aluno sobre ${t.nome}.`, hello:`Sou o tutor de ${t.nome}. Pergunte o que quiser sobre a matéria, a qualquer hora: eu explico, dou exemplos, corrijo seu raciocínio e mostro como as bancas cobram.`};
  return key;
}
function vTutor() {
  const id = ui.tsubj || lastTutor; lastTutor = id;
  const key = tutorChat(id);
  return `<h2 class="t" style="margin-top:6px">Tutor 24h <small>um especialista para cada matéria</small></h2>
  <div class="tpick">${TUTORS.map(t => `<span class="pill ${t.id === id ? 'on' : ''}" data-act="tsubj" data-id="${t.id}">${esc(t.nome)}</span>`).join('')}</div>
  <div id="tutorChat">${chatHTML(key)}</div>`;
}

/* ---------- CHAT ---------- */
function chatHTML(id) {
  const sj = chats[id] && chats[id].subj && tutorOf(chats[id].subj);
  return `<div class="chat" id="chat-${id}"><div class="hd"><img src="logo-white.png" alt="">${sj ? 'Tutor de ' + esc(sj.nome) : 'Tutor FOCOKVEIRA'} — tire suas dúvidas</div>
    <div class="msgs" id="cm-${id}"></div>
    <div class="chips">${['Explique de outro jeito', 'Dê um exemplo prático', 'Quais as pegadinhas?', 'Faça um resumo rápido'].map(c => `<button data-act="chip" data-chat="${id}" data-t="${c}">${c}</button>`).join('')}</div>
    <div class="cin"><input type="text" id="ci-${id}" placeholder="Digite sua dúvida..." data-chat="${id}"><button class="btn" data-act="send" data-chat="${id}">Enviar</button></div></div>`;
}
function drawChat(id) {
  const c = chats[id], box = $('#cm-' + id); if (!c || !box) return;
  let h = `<div class="msg a">${esc(c.hello || 'Como posso ajudar?')}</div>`;
  for (const t of c.turns) h += `<div class="msg ${t.role === 'user' ? 'u' : 'a'} ${t.err ? 'e' : ''}">${t.role === 'user' ? esc(t.content) : md(t.content)}</div>`;
  if (c.busy) h += `<div class="msg a">${c.stream ? md(c.stream) : '<span class="spin"></span>Pensando...'}</div>`;
  const nearEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  box.innerHTML = h; if (nearEnd || c.busy) box.scrollTop = box.scrollHeight;
}
function mountChats() { for (const id of Object.keys(chats)) drawChat(id); }
async function chatSend(id, text) {
  const c = chats[id]; text = (text || '').trim();
  if (!c || c.busy || !text) return;
  if (!sample) { c.turns.push({role:'user', content:text}, {role:'assistant', content:'O Claude não está disponível aqui. Abra a página dentro do Claude e permita o uso.', err:true}); drawChat(id); return; }
  c.turns.push({role:'user', content:text}); c.busy = true; c.stream = ''; drawChat(id);
  const sj = c.subj && tutorOf(c.subj);
  const persona = sj ? `Você é o tutor especialista em ${sj.nome} para concurso de Polícia Militar${S.uf ? ' (PM-' + S.uf + ')' : ''}, com foco nas bancas Cebraspe, FGV, Vunesp, IBFC e CEOSP, disponível 24h. Responda só dentro de ${sj.nome}; se a dúvida for de outra matéria, diga em uma frase qual tutor consultar na aba Tutor 24h e não resolva a questão dessa outra matéria.` : 'Você é o tutor de concursos para Polícia Militar, disponível 24h.';
  const rules = `${persona} Responda em português do Brasil, de forma clara, didática e motivadora, com exemplos práticos e, quando útil, a pegadinha típica de banca. Seja objetivo (até cerca de 250 palavras, a menos que peçam mais). Só cite artigo de lei ou súmula se tiver certeza; se não, diga para conferir na lei seca. Contexto:\n${c.ctx}`;
  let turns = c.turns.filter(t => !t.err).slice(-12);
  while (turns.length && turns[0].role !== 'user') turns.shift();
  try {
    const r = await sample([{role:'user', content:rules}, ...turns], {cache:false, onText:({text}) => { c.stream = text; drawChat(id); }});
    c.turns.push({role:'assistant', content:r.text});
  } catch (e) { c.turns.push({role:'assistant', content:errMsg(e), err:true}); }
  c.busy = false; c.stream = null; drawChat(id);
}

/* ---------- eventos ---------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act;
  if (a === 'nav') return go(el.dataset.v);
  if (a === 'subj') { ui = {view:'materias', phase:'topics', subj:el.dataset.id}; cur = null; render(); window.scrollTo(0, 0); }
  else if (a === 'plan') { const b = PLAN[+el.dataset.w - 1].d[+el.dataset.d].b[+el.dataset.k]; ui = {view:'materias', phase:'banca', subj:b.m, topic:b.t}; cur = null; render(); window.scrollTo(0, 0); }
  else if (a === 'chk') { const w = +el.dataset.w, d = +el.dataset.d, k = +el.dataset.k, id = bid(w, d, k); S.checks[id] = blkPct(w, d, k, doneSet()) < 100; persist(); render(); }
  else if (a === 'week') { ui.week = +el.dataset.w; render(); }
  else if (a === 'pm') { ui.pm = +el.dataset.m; ui.week = Math.floor((curW() - 1) / 4) === ui.pm ? curW() : ui.pm * 4 + 1; render(); }
  else if (a === 'cw') { S.curWeek = ui.week; persist(); render(); }
  else if (a === 'tsubj') { ui.tsubj = el.dataset.id; render(); }
  else if (a === 'tutorOf') { ui = {view:'tutor', phase:'list', tsubj:el.dataset.id}; cur = null; render(); window.scrollTo(0, 0); }
  else if (a === 'back-topics') { cur = null; ui.phase = 'topics'; ui.topic = null; ui.banca = null; render(); }
  else if (a === 'level') { S.levels[ui.subj] = el.dataset.l; persist(); render(); }
  else if (a === 'topic') { ui.topic = subjOf(ui.subj).topics[+el.dataset.i]; ui.phase = 'banca'; render(); window.scrollTo(0, 0); }
  else if (a === 'custom') { const v = $('#customTopic').value.trim(); if (v) { ui.topic = v; ui.phase = 'banca'; render(); } }
  else if (a === 'banca') { ui.banca = el.dataset.id; startLesson(); }
  else if (a === 'retryLesson') startLesson();
  else if (a === 'startQuiz') { if (!sample) return; startQuiz(); }
  else if (a === 'again') { ui.phase = 'lesson'; startQuiz(); }
  else if (a === 'ans') { if (cur.answers[cur.idx] === undefined) { cur.answers[cur.idx] = el.dataset.l; render(); } }
  else if (a === 'next') { if (cur.idx + 1 < cur.questions.length) { cur.idx++; render(); window.scrollTo(0, 0); } else finishQuiz(); }
  else if (a === 'finish') finishQuiz();
  else if (a === 'send') { const i = $('#ci-' + el.dataset.chat); const v = i.value; i.value = ''; chatSend(el.dataset.chat, v); }
  else if (a === 'chip') chatSend(el.dataset.chat, el.dataset.t);
  else if (a === 'reset') { if (ui.confirmReset) { S.sessions = []; persist(); ui.confirmReset = false; } else ui.confirmReset = true; render(); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('input[data-chat]')) { const id = e.target.dataset.chat, v = e.target.value; e.target.value = ''; chatSend(id, v); }
  else if (e.key === 'Enter' && e.target.id === 'customTopic') document.querySelector('[data-act=custom]').click();
});
document.addEventListener('change', e => {
  if (e.target.dataset.actChange === 'uf') { S.uf = e.target.value; persist(); }
  else if (e.target.dataset.actChange === 'pname') { S.name = e.target.value.trim(); persist(); render(); }
  else if (e.target.id === 'photoIn') setPhoto(e.target.files[0]);
});

/* ---------- início ---------- */
const h0 = (location.hash || '').slice(1);
if (['home', 'cronograma', 'materias', 'ranking', 'tutor', 'perfil'].includes(h0)) ui.view = h0;
render();
initClaude();
