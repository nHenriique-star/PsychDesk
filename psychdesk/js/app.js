// ════════════════════════════════════════════════════════════
// NAVEGAÇÃO & LAYOUT
// ════════════════════════════════════════════════════════════
function showAuthScreen() {
  document.getElementById('auth-screen').style.display = 'flex';
  document.getElementById('app-screen').style.display  = 'none';
}

function showDashboard() {
  document.getElementById('auth-screen').style.display = 'none';
  document.getElementById('app-screen').style.display  = 'flex';
  const d = new Date();
  const el = document.getElementById('today-date');
  if (el) el.textContent = d.toLocaleDateString('pt-PT', { weekday:'short', day:'numeric', month:'short', year:'numeric' });
  const u = APP.user;
  if (u) {
    const name = u.user_metadata?.nome || u.email.split('@')[0];
    const initials = name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0,2);
    document.querySelectorAll('.sidebar-user-av').forEach(e => e.textContent = initials);
    document.querySelectorAll('.sidebar-user-name').forEach(e => e.textContent = name);
  }
  // Restore dark mode
  if (localStorage.getItem('darkmode') === '1') document.body.classList.add('dark');
}

function switchTab(tabId) {
  document.querySelectorAll('.nav-item[data-tab]').forEach(n =>
    n.classList.toggle('active', n.dataset.tab === tabId));
  document.querySelectorAll('.tab-panel').forEach(p =>
    p.classList.toggle('active', p.id === tabId));
  const label = document.querySelector(`.nav-item[data-tab="${tabId}"]`)?.dataset.label || '';
  const el = document.getElementById('page-title');
  if (el) el.textContent = label;
  closeSidebar();
  loadPageData(tabId);
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.nav-item[data-tab]').forEach(item =>
    item.addEventListener('click', () => switchTab(item.dataset.tab)));
});

// Mobile sidebar
function toggleSidebar() {
  document.querySelector('.sidebar').classList.toggle('open');
  document.querySelector('.sidebar-overlay').classList.toggle('open');
}
function closeSidebar() {
  document.querySelector('.sidebar')?.classList.remove('open');
  document.querySelector('.sidebar-overlay')?.classList.remove('open');
}

// Dark mode
function toggleDarkMode() {
  document.body.classList.toggle('dark');
  localStorage.setItem('darkmode', document.body.classList.contains('dark') ? '1' : '0');
  const icon = document.getElementById('dark-icon');
  if (icon) icon.textContent = document.body.classList.contains('dark') ? '☀️' : '🌙';
}

// ════════════════════════════════════════════════════════════
// ROTEADOR
// ════════════════════════════════════════════════════════════
async function loadPageData(tab) {
  switch(tab) {
    case 'visao':     await loadVisaoGeral(); break;
    case 'clientes':  await loadClientes(); break;
    case 'agenda':    await loadCalendario(); break;
    case 'notas':     await loadNotas(); break;
    case 'faturacao': await loadFaturacao(); break;
    case 'evolucao':  await loadEvolucao(); break;
    case 'mensagens': await loadMensagens(); break;
  }
}

// ════════════════════════════════════════════════════════════
// VISÃO GERAL
// ════════════════════════════════════════════════════════════
async function loadVisaoGeral() {
  const uid = APP.user.id;
  const [{ count: totalPac }, { count: sessoesSem }, faturas, sessHoje] = await Promise.all([
    db.from('pacientes').select('*',{count:'exact',head:true}).eq('psicologo_id',uid).eq('estado','ativo'),
    db.from('sessoes').select('*',{count:'exact',head:true}).eq('psicologo_id',uid).gte('data_hora',startOfWeek()).lte('data_hora',endOfWeek()),
    db.from('faturas').select('valor,estado').eq('psicologo_id',uid).gte('data_emissao',firstOfMonth()),
    db.from('sessoes').select('data_hora,estado,tipo,duracao_min,modalidade,pacientes(nome)').eq('psicologo_id',uid).gte('data_hora',todayStart()).lte('data_hora',todayEnd()).order('data_hora'),
  ]);
  const recebido = faturas.data?.filter(f=>f.estado==='pago').reduce((s,f)=>s+ +f.valor,0)||0;
  const pendente = faturas.data?.filter(f=>f.estado==='pendente').reduce((s,f)=>s+ +f.valor,0)||0;
  setEl('stat-pacientes', totalPac??0);
  setEl('stat-sessoes',   sessoesSem??0);
  setEl('stat-receita',   formatEur(recebido));
  setEl('stat-pendente',  formatEur(pendente));
  renderAgendaHoje(sessHoje.data||[]);
  const {count:notasFalta} = await db.from('sessoes').select('*',{count:'exact',head:true}).eq('psicologo_id',uid).eq('estado','realizada').is('notas',null);
  const {count:fatPend}    = await db.from('faturas').select('*',{count:'exact',head:true}).eq('psicologo_id',uid).eq('estado','pendente');
  renderAlertas({notasFalta:notasFalta||0, fatPend:fatPend||0});
  await renderGraficos();
}

function renderAgendaHoje(sessoes) {
  const el = document.getElementById('agenda-hoje-list');
  if (!el) return;
  if (!sessoes.length) { el.innerHTML=`<div class="empty"><p>Sem sessões hoje.</p></div>`; return; }
  el.innerHTML = sessoes.map(s=>{
    const hora = new Date(s.data_hora).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'});
    return `<div class="slot">
      <div class="slot-time">${hora}</div>
      <div class="slot-bar" style="background:${estadoCor(s.estado)}"></div>
      <div class="slot-body"><div class="slot-name">${s.pacientes?.nome||'—'}</div>
      <div class="slot-meta">${tipoLabel(s.tipo)} · ${s.duracao_min}min · ${capitalizar(s.modalidade)}</div></div>
      <span class="badge ${estadoBadge(s.estado)}">${capitalizar(s.estado)}</span>
    </div>`;
  }).join('');
}

function renderAlertas({notasFalta,fatPend}) {
  const el = document.getElementById('alertas-list');
  if (!el) return;
  const items=[];
  if (fatPend>0) items.push(`<div class="alerta-item alerta-amber"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style="width:15px;height:15px;flex-shrink:0"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg><div><strong>${fatPend} fatura${fatPend>1?'s':''} pendente${fatPend>1?'s':''}</strong><small>Revê a secção de Faturação</small></div></div>`);
  if (notasFalta>0) items.push(`<div class="alerta-item alerta-blue"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style="width:15px;height:15px;flex-shrink:0"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/></svg><div><strong>${notasFalta} nota${notasFalta>1?'s':''} em falta</strong><small>Sessões realizadas sem registo</small></div></div>`);
  if (!items.length) items.push(`<div class="alerta-item alerta-ok"><strong>✓ Tudo em ordem</strong></div>`);
  el.innerHTML = items.join('');
}

// ── Gráficos Chart.js ────────────────────────────────────────
let chartReceita = null;
let chartSessoes = null;

async function renderGraficos() {
  const uid = APP.user.id;
  const meses = Array.from({length:6},(_,i)=>{
    const d = new Date(); d.setMonth(d.getMonth()-5+i); return d;
  });

  const { data: faturas } = await db.from('faturas').select('valor,estado,data_emissao')
    .eq('psicologo_id',uid).eq('estado','pago')
    .gte('data_emissao', meses[0].toISOString().slice(0,7)+'-01');

  const { data: sessoes } = await db.from('sessoes').select('data_hora,estado')
    .eq('psicologo_id',uid)
    .gte('data_hora', meses[0].toISOString().slice(0,7)+'-01');

  const labels = meses.map(d=>d.toLocaleDateString('pt-PT',{month:'short'}));
  const receitas = meses.map(d=>{
    const key = d.toISOString().slice(0,7);
    return (faturas||[]).filter(f=>f.data_emissao?.startsWith(key)).reduce((s,f)=>s+ +f.valor,0);
  });
  const sessCounts = meses.map(d=>{
    const key = d.toISOString().slice(0,7);
    return (sessoes||[]).filter(s=>s.data_hora?.startsWith(key)).length;
  });

  const isDark = document.body.classList.contains('dark');
  const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
  const textColor = isDark ? '#94A3B8' : '#9CA3AF';

  const defaults = {
    responsive:true, maintainAspectRatio:false,
    plugins:{ legend:{display:false} },
    scales:{
      x:{ grid:{color:gridColor}, ticks:{color:textColor,font:{size:11,family:'IBM Plex Mono'}} },
      y:{ grid:{color:gridColor}, ticks:{color:textColor,font:{size:11,family:'IBM Plex Mono'}} }
    }
  };

  const c1 = document.getElementById('chart-receita');
  const c2 = document.getElementById('chart-sessoes');
  if (!c1||!c2) return;

  if (chartReceita) chartReceita.destroy();
  if (chartSessoes) chartSessoes.destroy();

  chartReceita = new Chart(c1, {
    type:'bar',
    data:{ labels, datasets:[{ data:receitas, backgroundColor:'rgba(26,111,196,0.7)', borderRadius:4, hoverBackgroundColor:'#1A6FC4' }] },
    options:{ ...defaults, plugins:{...defaults.plugins, tooltip:{ callbacks:{ label:ctx=>`${ctx.parsed.y.toFixed(0)}€` } } } }
  });

  chartSessoes = new Chart(c2, {
    type:'line',
    data:{ labels, datasets:[{ data:sessCounts, borderColor:'#0E7C6A', backgroundColor:'rgba(14,124,106,0.08)', tension:.3, fill:true, pointBackgroundColor:'#0E7C6A', pointRadius:4 }] },
    options:defaults
  });
}

// ════════════════════════════════════════════════════════════
// CLIENTES
// ════════════════════════════════════════════════════════════
async function loadClientes(filtro='') {
  const el = document.getElementById('clientes-tbody');
  if (!el) return;
  el.innerHTML=`<tr><td colspan="6"><div class="loading"><div class="spinner"></div></div></td></tr>`;
  let q = db.from('pacientes').select('id,nome,data_nasc,estado,cid10,diagnostico').eq('psicologo_id',APP.user.id).order('nome');
  if (filtro) q = q.ilike('nome',`%${filtro}%`);
  const {data} = await q;
  if (!data?.length) { el.innerHTML=`<tr><td colspan="6"><div class="empty"><div class="empty-icon">👤</div><p>Nenhum paciente. Clica em "+ Novo Paciente".</p></div></td></tr>`; return; }
  const ids = data.map(p=>p.id);
  const {data:sc} = await db.from('sessoes').select('paciente_id').eq('psicologo_id',APP.user.id).in('paciente_id',ids);
  const cm={}; (sc||[]).forEach(s=>{cm[s.paciente_id]=(cm[s.paciente_id]||0)+1;});
  el.innerHTML = data.map(p=>{
    const av=iniciaisAvatar(p.nome);
    return `<tr onclick="abrirFicha('${p.id}')">
      <td><div style="display:flex;align-items:center;gap:9px"><div class="av ${av.cls}" style="width:30px;height:30px;font-size:10.5px">${av.init}</div><div style="font-weight:500">${p.nome}</div></div></td>
      <td style="font-family:var(--mono)">${p.data_nasc?calcIdade(p.data_nasc)+'a':'—'}</td>
      <td>${p.cid10||p.diagnostico||'—'}</td>
      <td style="font-family:var(--mono)">${cm[p.id]||0}</td>
      <td><span class="badge ${estadoPacBadge(p.estado)}">${capitalizar(p.estado)}</span></td>
      <td><div style="display:flex;gap:4px">
        <button class="btn btn-ghost btn-sm" onclick="event.stopPropagation();editarPaciente('${p.id}')">Editar</button>
        <button class="btn btn-danger btn-sm" onclick="event.stopPropagation();eliminarPaciente('${p.id}','${p.nome.replace(/'/g,"\\'")}')">×</button>
      </div></td>
    </tr>`;
  }).join('');
}

async function editarPaciente(id) {
  const {data} = await db.from('pacientes').select('*').eq('id',id).single();
  abrirModalPaciente(data);
}

async function eliminarPaciente(id,nome) {
  if (!confirm(`Eliminar "${nome}"? Todos os dados associados serão removidos.`)) return;
  await db.from('pacientes').delete().eq('id',id).eq('psicologo_id',APP.user.id);
  toast(`${nome} eliminado.`); loadClientes();
}

function abrirModalPaciente(paciente=null) {
  const modal=document.getElementById('modal-paciente');
  const form=document.getElementById('form-paciente');
  form.reset(); form.dataset.id=paciente?.id||'';
  document.getElementById('modal-pac-title').textContent=paciente?'Editar Paciente':'Novo Paciente';
  if (paciente) {
    ['nome','data_nasc','genero','profissao','estado_civil','nif','telemovel','email','morada',
     'contacto_emerg_nome','contacto_emerg_tel','motivo','diagnostico','cid10','medicacao','abordagem','antecedentes','estado']
    .forEach(f=>{ const el=form.querySelector(`[name="${f}"]`); if(el&&paciente[f]!=null) el.value=paciente[f]; });
  }
  modal.classList.add('open');
}
function fecharModalPaciente() { document.getElementById('modal-paciente').classList.remove('open'); }

async function salvarPaciente(e) {
  e.preventDefault();
  const form=e.target; const id=form.dataset.id;
  const btn=form.querySelector('[type="submit"]'); btn.disabled=true; btn.textContent='A guardar...';
  const payload={
    psicologo_id:APP.user.id, nome:form.nome.value.trim(),
    data_nasc:form.data_nasc.value||null, genero:form.genero.value||null,
    profissao:form.profissao.value.trim()||null, estado_civil:form.estado_civil.value||null,
    nif:form.nif.value.trim()||null, telemovel:form.telemovel.value.trim()||null,
    email:form.email.value.trim()||null, morada:form.morada.value.trim()||null,
    contacto_emerg_nome:form.contacto_emerg_nome.value.trim()||null,
    contacto_emerg_tel:form.contacto_emerg_tel.value.trim()||null,
    motivo:form.motivo.value.trim()||null, diagnostico:form.diagnostico.value.trim()||null,
    cid10:form.cid10.value.trim()||null, medicacao:form.medicacao.value.trim()||null,
    abordagem:form.abordagem.value.trim()||null, antecedentes:form.antecedentes.value.trim()||null,
    estado:form.estado.value||'ativo',
  };
  let error;
  if (id) ({error}=await db.from('pacientes').update(payload).eq('id',id).eq('psicologo_id',APP.user.id));
  else    ({error}=await db.from('pacientes').insert(payload));
  btn.disabled=false; btn.textContent='Guardar';
  if (error) { toast('Erro: '+error.message,'error'); return; }
  toast(id?'Paciente atualizado.':'Paciente registado.');
  fecharModalPaciente(); loadClientes();
}

// ════════════════════════════════════════════════════════════
// FICHA DO PACIENTE
// ════════════════════════════════════════════════════════════
let fichaAtualId=null;
async function abrirFicha(id) {
  fichaAtualId=id; switchTab('ficha');
  const [{data:pac},{data:sessoes},{data:objetivos}] = await Promise.all([
    db.from('pacientes').select('*').eq('id',id).single(),
    db.from('sessoes').select('*').eq('paciente_id',id).order('data_hora',{ascending:false}).limit(10),
    db.from('objetivos').select('*').eq('paciente_id',id).eq('ativo',true),
  ]);
  if (!pac) return;
  const av=iniciaisAvatar(pac.nome);
  const fichaAv=document.getElementById('ficha-av');
  if(fichaAv){fichaAv.className=`av ${av.cls}`;fichaAv.textContent=av.init;fichaAv.style.cssText='width:48px;height:48px;font-size:15px;font-weight:600';}
  setEl('ficha-nome',pac.nome);
  setEl('ficha-id',`ID #${pac.id.slice(0,8).toUpperCase()} · ${pac.cid10||'Sem CID'} · ${sessoes?.length||0} sessões`);
  setEl('ficha-nasc',formatDate(pac.data_nasc)||'—'); setEl('ficha-idade',pac.data_nasc?calcIdade(pac.data_nasc)+' anos':'—');
  setEl('ficha-tel',pac.telemovel||'—'); setEl('ficha-email',pac.email||'—');
  setEl('ficha-morada',pac.morada||'—'); setEl('ficha-prof',pac.profissao||'—');
  setEl('ficha-ecivil',pac.estado_civil||'—'); setEl('ficha-nif',pac.nif||'—');
  setEl('ficha-emerg',[pac.contacto_emerg_nome,pac.contacto_emerg_tel].filter(Boolean).join(' · ')||'—');
  setEl('ficha-motivo',pac.motivo||'—');
  setEl('ficha-diag',[pac.cid10,pac.diagnostico].filter(Boolean).join(' — ')||'—');
  setEl('ficha-medicacao',pac.medicacao||'—'); setEl('ficha-abordagem',pac.abordagem||'—');
  setEl('ficha-antecedentes',pac.antecedentes||'—');
  const btnEdit=document.getElementById('btn-editar-ficha');
  if(btnEdit) btnEdit.onclick=async()=>{const{data}=await db.from('pacientes').select('*').eq('id',id).single();abrirModalPaciente(data);};
  renderHistoricoSessoes(sessoes||[]);
  renderObjetivos(objetivos||[],id);
}

function renderHistoricoSessoes(sessoes) {
  const el=document.getElementById('ficha-sessoes-list');
  if(!el) return;
  if(!sessoes.length){el.innerHTML=`<div class="empty"><p>Sem sessões.</p></div>`;return;}
  el.innerHTML=sessoes.map(s=>`<div class="slot" style="padding:11px 0">
    <div class="slot-time" style="width:50px">${formatDateShort(s.data_hora)}</div>
    <div style="flex:1"><div style="font-size:13px;font-weight:500">Sessão #${s.numero_sessao||'—'}</div>
    <div class="slot-meta">${tipoLabel(s.tipo)} · ${s.duracao_min}min</div></div>
    <span class="badge ${estadoBadge(s.estado)}">${capitalizar(s.estado)}</span>
  </div>`).join('');
}

function renderObjetivos(objetivos,pacId) {
  const el=document.getElementById('ficha-objetivos-list');
  if(!el) return;
  if(!objetivos.length){el.innerHTML=`<div class="empty"><p>Sem objetivos.</p><button class="btn btn-ghost btn-sm" style="margin-top:8px" onclick="abrirModalObjetivo('${pacId}')">+ Adicionar</button></div>`;return;}
  el.innerHTML=objetivos.map(o=>`<div style="margin-bottom:12px">
    <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:5px">
      <span>${o.descricao}</span>
      <div style="display:flex;align-items:center;gap:8px">
        <span style="font-family:var(--mono);color:var(--blue);font-weight:500">${o.progresso}%</span>
        <button class="btn btn-ghost btn-sm" style="padding:2px 6px;font-size:10px" onclick="editarObjetivo('${o.id}','${o.descricao.replace(/'/g,"\\'")}',${o.progresso},'${pacId}')">Editar</button>
      </div>
    </div>
    <div class="prog-track"><div class="prog-fill" style="width:${o.progresso}%"></div></div>
  </div>`).join('')+`<button class="btn btn-ghost btn-sm" style="margin-top:8px" onclick="abrirModalObjetivo('${pacId}')">+ Adicionar objetivo</button>`;
}

function abrirModalObjetivo(pacId,obj=null) {
  const m=document.getElementById('modal-objetivo');
  document.getElementById('obj-paciente-id').value=pacId;
  document.getElementById('obj-id').value=obj?.id||'';
  document.getElementById('obj-descricao').value=obj?.descricao||'';
  document.getElementById('obj-progresso').value=obj?.progresso??0;
  document.getElementById('obj-prog-display').textContent=(obj?.progresso??0)+'%';
  m.classList.add('open');
}
function editarObjetivo(id,desc,prog,pacId){abrirModalObjetivo(pacId,{id,descricao:desc,progresso:prog});}

async function salvarObjetivo(e) {
  e.preventDefault();
  const id=document.getElementById('obj-id').value;
  const pacId=document.getElementById('obj-paciente-id').value;
  const payload={psicologo_id:APP.user.id,paciente_id:pacId,descricao:document.getElementById('obj-descricao').value.trim(),progresso:parseInt(document.getElementById('obj-progresso').value)};
  let error;
  if(id)({error}=await db.from('objetivos').update(payload).eq('id',id));
  else  ({error}=await db.from('objetivos').insert(payload));
  if(error){toast('Erro.','error');return;}
  toast('Objetivo guardado.');
  document.getElementById('modal-objetivo').classList.remove('open');
  abrirFicha(pacId);
}

// ════════════════════════════════════════════════════════════
// CALENDÁRIO VISUAL
// ════════════════════════════════════════════════════════════
let calData = new Date();
let calSessoes = [];

async function loadCalendario() {
  const ano=calData.getFullYear(), mes=calData.getMonth();
  const inicio=new Date(ano,mes,1), fim=new Date(ano,mes+1,0,23,59,59);
  const {data} = await db.from('sessoes').select('*,pacientes(nome)')
    .eq('psicologo_id',APP.user.id)
    .gte('data_hora',inicio.toISOString()).lte('data_hora',fim.toISOString());
  calSessoes = data||[];
  renderCalendario();
}

function renderCalendario() {
  const el=document.getElementById('cal-grid');
  const labelEl=document.getElementById('cal-month-label');
  if(!el) return;
  const ano=calData.getFullYear(), mes=calData.getMonth();
  if(labelEl) labelEl.textContent=new Date(ano,mes,1).toLocaleDateString('pt-PT',{month:'long',year:'numeric'}).replace(/^\w/,c=>c.toUpperCase());
  const primeiroDia=new Date(ano,mes,1).getDay(); // 0=dom
  const offset=(primeiroDia+6)%7; // tornar segunda=0
  const diasNoMes=new Date(ano,mes+1,0).getDate();
  const hoje=new Date();
  let html='';
  for(let i=0;i<offset;i++) html+=`<div class="cal-cell other-month"></div>`;
  for(let d=1;d<=diasNoMes;d++) {
    const data=new Date(ano,mes,d);
    const isHoje=data.toDateString()===hoje.toDateString();
    const sessDia=calSessoes.filter(s=>{const sd=new Date(s.data_hora);return sd.getDate()===d&&sd.getMonth()===mes&&sd.getFullYear()===ano;});
    const eventos=sessDia.slice(0,3).map(s=>{
      const h=new Date(s.data_hora).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'});
      return `<div class="cal-event ${s.modalidade==='online'?'online':''}" title="${s.pacientes?.nome||''}">${h} ${s.pacientes?.nome?.split(' ')[0]||''}</div>`;
    }).join('');
    const mais=sessDia.length>3?`<div style="font-size:9px;color:var(--hint)">+${sessDia.length-3} mais</div>`:'';
    html+=`<div class="cal-cell${isHoje?' today':''}" onclick="diaSelecionado(${ano},${mes},${d})">
      <div class="cal-day-num">${d}</div>${eventos}${mais}
    </div>`;
  }
  el.innerHTML=html;

  // Lista do dia selecionado
  const hoje2=new Date();
  diaSelecionado(hoje2.getFullYear(),hoje2.getMonth(),hoje2.getDate());
}

function diaSelecionado(ano,mes,dia) {
  const el=document.getElementById('agenda-dia-list');
  const labelEl=document.getElementById('agenda-dia-label');
  if(!el) return;
  const data=new Date(ano,mes,dia);
  if(labelEl) labelEl.textContent=data.toLocaleDateString('pt-PT',{weekday:'long',day:'numeric',month:'long'}).replace(/^\w/,c=>c.toUpperCase());
  const sess=calSessoes.filter(s=>{const sd=new Date(s.data_hora);return sd.getDate()===dia&&sd.getMonth()===mes&&sd.getFullYear()===ano;});
  if(!sess.length){el.innerHTML=`<div class="empty"><p>Sem sessões neste dia.</p><button class="btn btn-ghost btn-sm" style="margin-top:8px" onclick="abrirModalSessao()">+ Agendar sessão</button></div>`;return;}
  el.innerHTML=sess.map(s=>{
    const hora=new Date(s.data_hora).toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'});
    return `<div class="slot">
      <div class="slot-time">${hora}</div>
      <div class="slot-bar" style="background:${estadoCor(s.estado)}"></div>
      <div class="slot-body"><div class="slot-name">${s.pacientes?.nome||'—'}</div>
      <div class="slot-meta">${tipoLabel(s.tipo)} · ${s.duracao_min}min · ${capitalizar(s.modalidade)}</div></div>
      <div style="display:flex;align-items:center;gap:6px">
        <span class="badge ${estadoBadge(s.estado)}">${capitalizar(s.estado)}</span>
        <button class="btn btn-ghost btn-sm" onclick="alterarEstadoSessao('${s.id}')">⋯</button>
      </div>
    </div>`;
  }).join('');
}

function navCal(meses) {
  calData.setMonth(calData.getMonth()+meses);
  loadCalendario();
}

async function alterarEstadoSessao(id) {
  const novo=prompt('Novo estado:\nagendada / confirmada / realizada / cancelada / falta');
  if (!novo) return;
  const validos=['agendada','confirmada','realizada','cancelada','falta'];
  if (!validos.includes(novo)){toast('Estado inválido.','error');return;}
  await db.from('sessoes').update({estado:novo}).eq('id',id).eq('psicologo_id',APP.user.id);
  toast('Estado atualizado.'); loadCalendario();
}

// ── Modal sessão ─────────────────────────────────────────────
async function abrirModalSessao() {
  const modal=document.getElementById('modal-sessao');
  const sel=document.getElementById('sess-paciente-id');
  sel.innerHTML=`<option value="">Seleciona paciente...</option>`;
  const {data}=await db.from('pacientes').select('id,nome').eq('psicologo_id',APP.user.id).eq('estado','ativo').order('nome');
  (data||[]).forEach(p=>{const o=document.createElement('option');o.value=p.id;o.textContent=p.nome;sel.appendChild(o);});
  const now=new Date();now.setMinutes(0,0,0);
  document.getElementById('sess-data-hora').value=now.toISOString().slice(0,16);
  modal.classList.add('open');
}

async function salvarSessao(e) {
  e.preventDefault();
  const form=e.target; const btn=form.querySelector('[type="submit"]'); btn.disabled=true;
  const pacId=form['sess-paciente-id'].value;
  const {count}=await db.from('sessoes').select('*',{count:'exact',head:true}).eq('paciente_id',pacId).eq('psicologo_id',APP.user.id);
  const {error}=await db.from('sessoes').insert({
    psicologo_id:APP.user.id, paciente_id:pacId,
    data_hora:form['sess-data-hora'].value, duracao_min:parseInt(form['sess-duracao'].value),
    modalidade:form['sess-modalidade'].value, tipo:form['sess-tipo'].value,
    estado:form['sess-estado'].value, numero_sessao:(count||0)+1,
  });
  btn.disabled=false;
  if(error){toast('Erro: '+error.message,'error');return;}
  if(form['sess-criar-fatura'].checked){
    const val=parseFloat(form['sess-valor'].value)||0;
    if(val>0) await db.from('faturas').insert({psicologo_id:APP.user.id,paciente_id:pacId,valor:val,descricao:`Sessão #${(count||0)+1}`,data_emissao:form['sess-data-hora'].value.slice(0,10)});
  }
  // Enviar lembrete por email (via Supabase Edge Function se configurada)
  if(form['sess-lembrete']?.checked) await enviarLembrete(pacId, form['sess-data-hora'].value);
  toast('Sessão agendada.');
  document.getElementById('modal-sessao').classList.remove('open');
  loadCalendario();
}

// ════════════════════════════════════════════════════════════
// LEMBRETES POR EMAIL (Supabase Edge Function)
// ════════════════════════════════════════════════════════════
async function enviarLembrete(pacienteId, dataHora) {
  try {
    const {data:pac}=await db.from('pacientes').select('nome,email').eq('id',pacienteId).single();
    if(!pac?.email) return;
    // Chama uma Edge Function no Supabase (precisas de a criar — ver COMO_INSTALAR.md)
    await db.functions.invoke('enviar-lembrete',{body:{email:pac.email,nome:pac.nome,data_hora:dataHora}});
    toast('Lembrete enviado para '+pac.email);
  } catch(e) {
    console.warn('Lembrete não enviado (Edge Function não configurada):', e.message);
  }
}

// ════════════════════════════════════════════════════════════
// NOTAS CLÍNICAS
// ════════════════════════════════════════════════════════════
async function loadNotas() {
  const el=document.getElementById('notas-list');
  if(!el) return;
  el.innerHTML=`<div class="loading"><div class="spinner"></div></div>`;
  const {data}=await db.from('notas').select('*,pacientes(nome)').eq('psicologo_id',APP.user.id).order('created_at',{ascending:false}).limit(50);
  if(!data?.length){el.innerHTML=`<div class="empty"><div class="empty-icon">📋</div><p>Nenhuma nota ainda.</p></div>`;return;}
  el.innerHTML=data.map(n=>`<div class="nota">
    <div class="nota-header">
      <div style="display:flex;align-items:center;gap:9px">
        <div class="av av-b" style="width:26px;height:26px;font-size:10px">${iniciaisAvatar(n.pacientes?.nome||'?').init}</div>
        <span class="nota-client">${n.pacientes?.nome||'—'}</span>
      </div>
      <div style="display:flex;align-items:center;gap:8px">
        <span class="nota-date">${formatDateHour(n.created_at)}</span>
        <button class="btn btn-danger btn-sm" style="padding:2px 7px" onclick="eliminarNota('${n.id}')">×</button>
      </div>
    </div>
    <div class="nota-text">${n.conteudo}</div>
    ${(n.tags||[]).map(t=>`<span class="nota-tag">${t}</span>`).join(' ')}
  </div>`).join('');
}

async function eliminarNota(id) {
  if(!confirm('Eliminar esta nota?')) return;
  await db.from('notas').delete().eq('id',id).eq('psicologo_id',APP.user.id);
  toast('Nota eliminada.'); loadNotas();
}

async function abrirModalNota() {
  const modal=document.getElementById('modal-nota');
  const sel=document.getElementById('nota-paciente-id');
  sel.innerHTML=`<option value="">Seleciona...</option>`;
  const {data}=await db.from('pacientes').select('id,nome').eq('psicologo_id',APP.user.id).order('nome');
  (data||[]).forEach(p=>{const o=document.createElement('option');o.value=p.id;o.textContent=p.nome;sel.appendChild(o);});
  // Pré-selecionar paciente da ficha aberta
  if(fichaAtualId) sel.value=fichaAtualId;
  modal.classList.add('open');
}

async function salvarNota(e) {
  e.preventDefault();
  const form=e.target;
  const tags=form['nota-tags'].value.split(',').map(t=>t.trim()).filter(Boolean);
  const {error}=await db.from('notas').insert({psicologo_id:APP.user.id,paciente_id:form['nota-paciente-id'].value,conteudo:form['nota-conteudo'].value.trim(),tags});
  if(error){toast('Erro: '+error.message,'error');return;}
  toast('Nota registada.');
  document.getElementById('modal-nota').classList.remove('open'); form.reset();
  if(document.getElementById('notas')?.classList.contains('active')) loadNotas();
  if(fichaAtualId) abrirFicha(fichaAtualId);
}

// ════════════════════════════════════════════════════════════
// FATURAÇÃO + EXPORTAR PDF
// ════════════════════════════════════════════════════════════
async function loadFaturacao() {
  const el=document.getElementById('faturas-list');
  if(!el) return;
  el.innerHTML=`<tr><td colspan="6"><div class="loading"><div class="spinner"></div></div></td></tr>`;
  const {data}=await db.from('faturas').select('*,pacientes(nome)').eq('psicologo_id',APP.user.id).order('data_emissao',{ascending:false}).limit(100);
  const recebido=(data||[]).filter(f=>f.estado==='pago').reduce((s,f)=>s+ +f.valor,0);
  const pendente=(data||[]).filter(f=>f.estado==='pendente').reduce((s,f)=>s+ +f.valor,0);
  setEl('fat-recebido',formatEur(recebido)); setEl('fat-pendente',formatEur(pendente)); setEl('fat-total',formatEur(recebido+pendente));
  if(!data?.length){el.innerHTML=`<tr><td colspan="6"><div class="empty"><p>Nenhuma fatura.</p></div></td></tr>`;return;}
  el.innerHTML=data.map(f=>`<tr>
    <td>${f.pacientes?.nome||'—'}</td>
    <td style="font-family:var(--mono)">${formatDate(f.data_emissao)}</td>
    <td>${f.descricao||'—'}</td>
    <td style="font-family:var(--mono);font-weight:500">${formatEur(f.valor)}</td>
    <td><span class="badge ${f.estado==='pago'?'b-teal':f.estado==='cancelado'?'b-gray':'b-amber'}">${capitalizar(f.estado)}</span></td>
    <td><div style="display:flex;gap:4px">
      ${f.estado==='pendente'?`<button class="btn btn-ghost btn-sm" onclick="marcarPago('${f.id}')">✓ Pago</button>`:''}
      <button class="btn btn-danger btn-sm" onclick="eliminarFatura('${f.id}')">×</button>
    </div></td>
  </tr>`).join('');
}

async function marcarPago(id) {
  await db.from('faturas').update({estado:'pago',data_pag:new Date().toISOString().slice(0,10)}).eq('id',id).eq('psicologo_id',APP.user.id);
  toast('Marcada como paga.'); loadFaturacao();
}
async function eliminarFatura(id) {
  if(!confirm('Eliminar fatura?')) return;
  await db.from('faturas').delete().eq('id',id).eq('psicologo_id',APP.user.id);
  toast('Fatura eliminada.'); loadFaturacao();
}

async function abrirModalFatura() {
  const modal=document.getElementById('modal-fatura');
  const sel=document.getElementById('fat-paciente-id');
  sel.innerHTML=`<option value="">Seleciona...</option>`;
  const {data}=await db.from('pacientes').select('id,nome').eq('psicologo_id',APP.user.id).order('nome');
  (data||[]).forEach(p=>{const o=document.createElement('option');o.value=p.id;o.textContent=p.nome;sel.appendChild(o);});
  document.getElementById('fat-data').value=new Date().toISOString().slice(0,10);
  modal.classList.add('open');
}

async function salvarFatura(e) {
  e.preventDefault();
  const form=e.target;
  const {error}=await db.from('faturas').insert({psicologo_id:APP.user.id,paciente_id:form['fat-paciente-id'].value,valor:parseFloat(form['fat-valor'].value),descricao:form['fat-descricao'].value.trim()||null,estado:form['fat-estado'].value,metodo_pag:form['fat-metodo'].value||null,data_emissao:form['fat-data'].value});
  if(error){toast('Erro: '+error.message,'error');return;}
  toast('Fatura registada.'); document.getElementById('modal-fatura').classList.remove('open'); loadFaturacao();
}

async function exportarPDF() {
  const {data}=await db.from('faturas').select('*,pacientes(nome)').eq('psicologo_id',APP.user.id).order('data_emissao',{ascending:false});
  const recebido=(data||[]).filter(f=>f.estado==='pago').reduce((s,f)=>s+ +f.valor,0);
  const pendente=(data||[]).filter(f=>f.estado==='pendente').reduce((s,f)=>s+ +f.valor,0);
  const linhas=(data||[]).map(f=>`
    <tr>
      <td>${f.pacientes?.nome||'—'}</td>
      <td>${formatDate(f.data_emissao)}</td>
      <td>${f.descricao||'—'}</td>
      <td style="text-align:right;font-weight:500">${formatEur(f.valor)}</td>
      <td>${capitalizar(f.estado)}</td>
    </tr>`).join('');
  const html=`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Relatório de Faturação</title>
  <style>body{font-family:Arial,sans-serif;padding:40px;color:#111;font-size:13px}h1{font-size:20px;margin-bottom:4px}p{color:#666;margin-bottom:24px}table{width:100%;border-collapse:collapse}th{text-align:left;padding:8px 10px;background:#F0F4FA;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#666;border-bottom:2px solid #D5DDE8}td{padding:9px 10px;border-bottom:1px solid #E8EDF5;font-size:13px}.total{margin-top:20px;text-align:right;font-size:14px}.total span{font-weight:600}</style>
  </head><body>
  <h1>Relatório de Faturação — PsychDesk</h1>
  <p>Gerado em ${new Date().toLocaleDateString('pt-PT')}</p>
  <table><thead><tr><th>Paciente</th><th>Data</th><th>Descrição</th><th style="text-align:right">Valor</th><th>Estado</th></tr></thead>
  <tbody>${linhas}</tbody></table>
  <div class="total"><p>Recebido: <span>${formatEur(recebido)}</span> &nbsp;|&nbsp; Pendente: <span>${formatEur(pendente)}</span> &nbsp;|&nbsp; Total: <span>${formatEur(recebido+pendente)}</span></p></div>
  </body></html>`;
  const win=window.open('','_blank');
  win.document.write(html); win.document.close(); win.print();
}

// ════════════════════════════════════════════════════════════
// EVOLUÇÃO
// ════════════════════════════════════════════════════════════
async function loadEvolucao() {
  const el=document.getElementById('evolucao-list');
  if(!el) return;
  el.innerHTML=`<div class="loading"><div class="spinner"></div></div>`;
  const {data:pacientes}=await db.from('pacientes').select('id,nome,cid10').eq('psicologo_id',APP.user.id).eq('estado','ativo').order('nome');
  if(!pacientes?.length){el.innerHTML=`<div class="empty"><p>Nenhum paciente ativo.</p></div>`;return;}
  const ids=pacientes.map(p=>p.id);
  const [{data:obj},{data:sc}]=await Promise.all([
    db.from('objetivos').select('paciente_id,progresso').in('paciente_id',ids).eq('ativo',true),
    db.from('sessoes').select('paciente_id').eq('psicologo_id',APP.user.id).in('paciente_id',ids),
  ]);
  const progMap={}, countMap={};
  (obj||[]).forEach(o=>{if(!progMap[o.paciente_id])progMap[o.paciente_id]=[];progMap[o.paciente_id].push(o.progresso);});
  (sc||[]).forEach(s=>{countMap[s.paciente_id]=(countMap[s.paciente_id]||0)+1;});
  el.innerHTML=pacientes.map(p=>{
    const progs=progMap[p.id]||[];
    const media=progs.length?Math.round(progs.reduce((a,b)=>a+b,0)/progs.length):0;
    const av=iniciaisAvatar(p.nome);
    return `<div class="evo-row">
      <div class="av ${av.cls}">${av.init}</div>
      <div style="width:150px"><div style="font-size:13px;font-weight:500">${p.nome}</div><div style="font-size:11px;color:var(--hint)">${countMap[p.id]||0} sessões · ${p.cid10||'—'}</div></div>
      <div class="prog-track" style="flex:1"><div class="prog-fill" style="width:${media}%"></div></div>
      <div style="font-size:12px;font-family:var(--mono);color:var(--blue);font-weight:500;width:38px;text-align:right">${media}%</div>
      <button class="btn btn-ghost btn-sm" onclick="abrirFicha('${p.id}')">Ver ficha</button>
    </div>`;
  }).join('');
}

// ════════════════════════════════════════════════════════════
// MENSAGENS
// ════════════════════════════════════════════════════════════
let msgPacAtivo=null;
async function loadMensagens() {
  const el=document.getElementById('mensagens-threads');
  if(!el) return;
  const {data:pacs}=await db.from('pacientes').select('id,nome').eq('psicologo_id',APP.user.id).eq('estado','ativo').order('nome');
  if(!pacs?.length){el.innerHTML=`<div class="empty"><p>Nenhum paciente ativo.</p></div>`;return;}
  const ids=pacs.map(p=>p.id);
  const {data:msgs}=await db.from('mensagens').select('*').eq('psicologo_id',APP.user.id).in('paciente_id',ids).order('created_at',{ascending:false});
  const lastMsg={}, unread={};
  (msgs||[]).forEach(m=>{if(!lastMsg[m.paciente_id])lastMsg[m.paciente_id]=m;if(!m.lida&&m.remetente==='paciente')unread[m.paciente_id]=(unread[m.paciente_id]||0)+1;});
  el.innerHTML=pacs.map(p=>{
    const av=iniciaisAvatar(p.nome); const last=lastMsg[p.id]; const unr=unread[p.id]||0;
    return `<div class="msg-thread" onclick="abrirConversa('${p.id}','${p.nome.replace(/'/g,"\\'")}')">
      <div class="av ${av.cls}" style="width:30px;height:30px;font-size:10px">${av.init}</div>
      <div style="flex:1"><div style="font-size:13px;font-weight:500">${p.nome}</div>
      <div style="font-size:12px;color:var(--muted);margin-top:1px">${last?last.conteudo.slice(0,40)+'…':'Sem mensagens'}</div></div>
      ${unr>0?`<div class="msg-unread"></div>`:''}
    </div>`;
  }).join('');
  if(!msgPacAtivo&&pacs.length) abrirConversa(pacs[0].id,pacs[0].nome);
}

async function abrirConversa(pacId,nome) {
  msgPacAtivo=pacId; setEl('msg-conversa-nome',nome);
  await db.from('mensagens').update({lida:true}).eq('paciente_id',pacId).eq('psicologo_id',APP.user.id).eq('remetente','paciente');
  const {data}=await db.from('mensagens').select('*').eq('paciente_id',pacId).eq('psicologo_id',APP.user.id).order('created_at');
  const el=document.getElementById('msg-conversa-body');
  if(!el) return;
  if(!data?.length){el.innerHTML=`<div class="empty"><p>Sem mensagens.</p></div>`;return;}
  el.innerHTML=data.map(m=>{
    const isPsico=m.remetente==='psicologo';
    return `<div style="display:flex;justify-content:${isPsico?'flex-end':'flex-start'};margin-bottom:10px">
      <div style="max-width:75%;background:${isPsico?'var(--blue)':'var(--panel)'};color:${isPsico?'#fff':'var(--text)'};padding:9px 13px;border-radius:${isPsico?'10px 10px 3px 10px':'10px 10px 10px 3px'};font-size:12.5px;line-height:1.6;border:${isPsico?'none':'1px solid var(--border)'}">
        ${m.conteudo}<div style="font-size:9.5px;opacity:.5;margin-top:4px;text-align:right">${formatDateHour(m.created_at)}</div>
      </div>
    </div>`;
  }).join('');
  el.scrollTop=el.scrollHeight;
}

async function enviarMensagem() {
  const input=document.getElementById('msg-input');
  const texto=input.value.trim();
  if(!texto||!msgPacAtivo) return;
  input.value='';
  await db.from('mensagens').insert({psicologo_id:APP.user.id,paciente_id:msgPacAtivo,remetente:'psicologo',conteudo:texto,lida:true});
  abrirConversa(msgPacAtivo,document.getElementById('msg-conversa-nome')?.textContent||'');
}

// ════════════════════════════════════════════════════════════
// AUTH
// ════════════════════════════════════════════════════════════
async function handleLogin(e) {
  e.preventDefault();
  const form=e.target; const errEl=document.getElementById('login-error'); errEl.classList.remove('show');
  const btn=form.querySelector('[type="submit"]'); btn.disabled=true; btn.textContent='A entrar...';
  try {
    await signIn(form.email.value.trim(),form.password.value);
    const s=await getSession(); APP.user=s.user; showDashboard(); loadPageData('visao');
  } catch(err) { errEl.textContent='Email ou palavra-passe incorretos.'; errEl.classList.add('show'); }
  btn.disabled=false; btn.textContent='Entrar';
}

async function handleSignup(e) {
  e.preventDefault();
  const form=e.target; const errEl=document.getElementById('signup-error'); errEl.classList.remove('show');
  const btn=form.querySelector('[type="submit"]'); btn.disabled=true; btn.textContent='A criar...';
  try {
    await signUp(form['su-email'].value.trim(),form['su-password'].value);
    errEl.style.cssText='background:var(--teal-light);color:#0A5F52;border-color:#B3DAD4;display:block';
    errEl.textContent='Conta criada! Verifica o teu email.';
  } catch(err) { errEl.textContent=err.message; errEl.classList.add('show'); }
  btn.disabled=false; btn.textContent='Criar conta';
}

function toggleAuthMode(mode) {
  document.getElementById('login-form').style.display=mode==='login'?'block':'none';
  document.getElementById('signup-form').style.display=mode==='signup'?'block':'none';
}

// ════════════════════════════════════════════════════════════
// PESQUISA
// ════════════════════════════════════════════════════════════
let searchT;
function onSearchClientes(val){clearTimeout(searchT);searchT=setTimeout(()=>loadClientes(val),300);}

// ════════════════════════════════════════════════════════════
// UTILITÁRIOS
// ════════════════════════════════════════════════════════════
function setEl(id,val){const el=document.getElementById(id);if(el)el.textContent=val;}
function formatEur(val){return new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'}).format(val||0);}
function formatDate(d){if(!d)return'—';return new Date(d).toLocaleDateString('pt-PT');}
function formatDateShort(d){if(!d)return'—';return new Date(d).toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit'});}
function formatDateHour(d){if(!d)return'—';const dt=new Date(d);return dt.toLocaleDateString('pt-PT',{day:'2-digit',month:'2-digit'})+' '+dt.toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'});}
function calcIdade(s){const h=new Date(),n=new Date(s);let a=h.getFullYear()-n.getFullYear();if(h.getMonth()<n.getMonth()||(h.getMonth()===n.getMonth()&&h.getDate()<n.getDate()))a--;return a;}
function capitalizar(s){if(!s)return'—';return s.charAt(0).toUpperCase()+s.slice(1);}
function iniciaisAvatar(nome){if(!nome)return{init:'?',cls:'av-n'};const p=nome.trim().split(' ');const init=(p[0][0]+(p[1]?.[0]||'')).toUpperCase();const cls=['av-b','av-t','av-a','av-n'][nome.charCodeAt(0)%4];return{init,cls};}
function estadoBadge(e){return{confirmada:'b-teal',realizada:'b-blue',cancelada:'b-red',falta:'b-red',agendada:'b-gray'}[e]||'b-gray';}
function estadoCor(e){return{confirmada:'#1A6FC4',realizada:'#0E7C6A',cancelada:'#B83232',falta:'#B83232',agendada:'#9CA3AF'}[e]||'#9CA3AF';}
function estadoPacBadge(e){return{ativo:'b-teal',pausa:'b-amber',alta:'b-blue',inativo:'b-gray'}[e]||'b-gray';}
function tipoLabel(t){return{sessao:'Sessão',primeira_consulta:'1.ª Consulta',avaliacao:'Avaliação'}[t]||capitalizar(t);}
function todayStart(){const d=new Date();d.setHours(0,0,0,0);return d.toISOString();}
function todayEnd(){const d=new Date();d.setHours(23,59,59,999);return d.toISOString();}
function firstOfMonth(){const d=new Date();d.setDate(1);d.setHours(0,0,0,0);return d.toISOString().slice(0,10);}
function startOfWeek(){const d=new Date();d.setDate(d.getDate()-((d.getDay()+6)%7));d.setHours(0,0,0,0);return d.toISOString();}
function endOfWeek(){const d=new Date();d.setDate(d.getDate()+(7-((d.getDay()+6)%7))%7);d.setHours(23,59,59,999);return d.toISOString();}

// Eventos globais
document.addEventListener('input',e=>{if(e.target.id==='obj-progresso')document.getElementById('obj-prog-display').textContent=e.target.value+'%';});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='msg-input'&&!e.shiftKey){e.preventDefault();enviarMensagem();}});
