/* app.js — lógica de interface */
(() => {
  'use strict';

  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));

  /* ---------- Utilidades ---------- */
  const MESES = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];

  function pad(n) { return String(n).padStart(2, '0'); }
  function hojeISO() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  function mesAtual() { return hojeISO().slice(0, 7); }

  function minutosEntre(inicio, fim) {
    const [hi, mi] = inicio.split(':').map(Number);
    const [hf, mf] = fim.split(':').map(Number);
    return (hf * 60 + mf) - (hi * 60 + mi);
  }
  function fmtDur(min) {
    if (min == null) return '';
    const h = Math.floor(min / 60), m = min % 60;
    if (h && m) return `${h}h ${pad(m)}min`;
    if (h) return `${h}h`;
    return `${m}min`;
  }
  function fmtHoras(min) {
    return (min / 60).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 }) + 'h';
  }
  function fmtData(iso) {
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  }
  function rotuloMes(mes /* YYYY-MM */) {
    const [y, m] = mes.split('-');
    return `${MESES[Number(m) - 1]} de ${y}`;
  }
  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ---------- Toast e Modal ---------- */
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }
  function confirmar(msg) {
    return new Promise(resolve => {
      const modal = $('#modal-confirm');
      $('#modal-msg').textContent = msg;
      modal.hidden = false;
      const close = val => { modal.hidden = true; ok.onclick = cancel.onclick = null; resolve(val); };
      const ok = $('#modal-ok'), cancel = $('#modal-cancel');
      ok.onclick = () => close(true);
      cancel.onclick = () => close(false);
    });
  }

  /* ---------- Navegação por abas ---------- */
  function activateTab(tab) {
    $$('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    $$('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `panel-${tab}`));
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (tab === 'relatorios') renderRelatorio();
    if (tab === 'dados') renderDados();
    if (tab === 'atividades') renderAtividades();
  }

  /* ====================================================================
     ATIVIDADES (catálogo)
     ==================================================================== */
  let editandoAtividade = null;

  function preencherSelectAtividades(selecionar) {
    const sel = $('#reg-atividade');
    const ativos = DB.listAtividades(false);
    sel.innerHTML = ativos.length
      ? ativos.map(a => `<option value="${a.id}">${esc(a.nome)}</option>`).join('')
      : '<option value="" disabled selected>Cadastre uma atividade primeiro</option>';
    if (selecionar != null) sel.value = String(selecionar);
  }

  function renderAtividades() {
    const lista = $('#lista-atividades');
    const ativs = DB.listAtividades(true);
    if (!ativs.length) {
      lista.innerHTML = '<p class="empty">Nenhuma atividade cadastrada.</p>';
      return;
    }
    lista.innerHTML = ativs.map(a => `
      <div class="ativ-item">
        <span class="ativ-dot" style="background:${esc(a.cor)}"></span>
        <span class="ativ-nome ${a.ativo ? '' : 'inativa'}">${esc(a.nome)}</span>
        <div class="ativ-acoes">
          <button data-act="toggle" data-id="${a.id}" title="${a.ativo ? 'Desativar' : 'Reativar'}">${a.ativo ? '🚫' : '✅'}</button>
          <button data-act="edit" data-id="${a.id}" title="Editar">✏️</button>
          <button data-act="del" data-id="${a.id}" title="Excluir">🗑️</button>
        </div>
      </div>`).join('');
  }

  async function onAtividadeSubmit(e) {
    e.preventDefault();
    const nome = $('#ativ-nome').value.trim();
    const cor = $('#ativ-cor').value;
    if (!nome) return;
    try {
      if (editandoAtividade) {
        await DB.updateAtividade(editandoAtividade, nome, cor);
        toast('Atividade atualizada');
      } else {
        await DB.addAtividade(nome, cor);
        toast('Atividade cadastrada');
      }
      resetFormAtividade();
      renderAtividades();
      preencherSelectAtividades();
    } catch (err) {
      if (String(err).includes('UNIQUE')) toast('Já existe uma atividade com esse nome');
      else { console.error(err); toast('Erro ao salvar atividade'); }
    }
  }

  function resetFormAtividade() {
    editandoAtividade = null;
    $('#form-atividade').reset();
    $('#ativ-cor').value = '#2563eb';
    $('#btn-salvar-ativ').textContent = 'Adicionar';
    $('#btn-cancelar-ativ').hidden = true;
  }

  function editarAtividade(id) {
    const a = DB.listAtividades(true).find(x => x.id === id);
    if (!a) return;
    editandoAtividade = id;
    $('#ativ-nome').value = a.nome;
    $('#ativ-cor').value = a.cor;
    $('#btn-salvar-ativ').textContent = 'Salvar';
    $('#btn-cancelar-ativ').hidden = false;
    $('#ativ-nome').focus();
  }

  async function onListaAtividadesClick(e) {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const act = btn.dataset.act;
    if (act === 'edit') editarAtividade(id);
    else if (act === 'toggle') { await DB.toggleAtividade(id); renderAtividades(); preencherSelectAtividades(); }
    else if (act === 'del') {
      try {
        if (!(await confirmar('Excluir esta atividade?'))) return;
        await DB.deleteAtividade(id);
        toast('Atividade excluída');
        renderAtividades();
        preencherSelectAtividades();
      } catch (err) {
        if (err.code === 'EM_USO') {
          const ok = await confirmar(`Esta atividade tem ${err.count} lançamento(s) e não pode ser excluída. Deseja desativá-la (deixa de aparecer no formulário, preservando o histórico)?`);
          if (ok) { await DB.toggleAtividade(id); renderAtividades(); preencherSelectAtividades(); toast('Atividade desativada'); }
        } else { console.error(err); toast('Erro ao excluir'); }
      }
    }
  }

  /* ====================================================================
     LANÇAMENTOS
     ==================================================================== */
  let editandoRegistro = null;

  function atualizarPreviewDuracao() {
    const ini = $('#reg-inicio').value, fim = $('#reg-fim').value;
    const el = $('#duracao-preview');
    if (!ini || !fim) { el.textContent = ''; return; }
    const min = minutosEntre(ini, fim);
    if (min <= 0) { el.textContent = '⚠ A hora final deve ser maior que a inicial'; el.style.color = 'var(--danger)'; }
    else { el.textContent = `Duração: ${fmtDur(min)}`; el.style.color = 'var(--primary)'; }
  }

  async function onRegistroSubmit(e) {
    e.preventDefault();
    const atividade_id = Number($('#reg-atividade').value);
    const data = $('#reg-data').value;
    const hora_inicio = $('#reg-inicio').value;
    const hora_fim = $('#reg-fim').value;
    const observacao = $('#reg-obs').value.trim();
    if (!atividade_id) { toast('Selecione uma atividade'); return; }
    if (!data || !hora_inicio || !hora_fim) { toast('Preencha dia, início e fim'); return; }
    const minutos = minutosEntre(hora_inicio, hora_fim);
    if (minutos <= 0) { toast('A hora final deve ser maior que a inicial'); return; }

    const reg = { atividade_id, data, hora_inicio, hora_fim, minutos, observacao };
    try {
      if (editandoRegistro) {
        await DB.updateRegistro(editandoRegistro, reg);
        toast('Lançamento atualizado');
      } else {
        await DB.addRegistro(reg);
        toast(`Lançado: ${fmtDur(minutos)}`);
      }
      resetFormRegistro();
      renderUltimos();
    } catch (err) { console.error(err); toast('Erro ao salvar lançamento'); }
  }

  function resetFormRegistro() {
    editandoRegistro = null;
    $('#reg-id').value = '';
    $('#reg-obs').value = '';
    $('#reg-inicio').value = '';
    $('#reg-fim').value = '';
    $('#reg-data').value = hojeISO();
    $('#duracao-preview').textContent = '';
    $('#form-title').textContent = 'Novo lançamento';
    $('#btn-salvar').textContent = 'Salvar lançamento';
    $('#btn-cancelar-edicao').hidden = true;
  }

  function editarRegistro(id) {
    const r = DB.getRegistro(id);
    if (!r) return;
    editandoRegistro = id;
    preencherSelectAtividades(r.atividade_id);
    $('#reg-data').value = r.data;
    $('#reg-inicio').value = r.hora_inicio;
    $('#reg-fim').value = r.hora_fim;
    $('#reg-obs').value = r.observacao || '';
    atualizarPreviewDuracao();
    $('#form-title').textContent = 'Editar lançamento';
    $('#btn-salvar').textContent = 'Salvar alterações';
    $('#btn-cancelar-edicao').hidden = false;
    activateTab('lancar');
    $('#form-registro').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function excluirRegistro(id, onDone) {
    if (!(await confirmar('Excluir este lançamento?'))) return;
    await DB.deleteRegistro(id);
    toast('Lançamento excluído');
    if (onDone) onDone();
  }

  function regItemHTML(r) {
    return `
      <div class="reg-item">
        <span class="reg-bar" style="background:${esc(r.atividade_cor)}"></span>
        <div class="reg-main">
          <div class="reg-nome">${esc(r.atividade_nome)}</div>
          <div class="reg-meta">${fmtData(r.data)} · ${esc(r.hora_inicio)}–${esc(r.hora_fim)}</div>
          ${r.observacao ? `<div class="reg-obs">${esc(r.observacao)}</div>` : ''}
        </div>
        <span class="reg-dur">${fmtDur(r.minutos)}</span>
        <div class="reg-acoes">
          <button data-act="edit" data-id="${r.id}" title="Editar">✏️</button>
          <button data-act="del" data-id="${r.id}" title="Excluir">🗑️</button>
        </div>
      </div>`;
  }

  function renderUltimos() {
    const el = $('#ultimos-lancamentos');
    const regs = DB.ultimosRegistros(15);
    el.innerHTML = regs.length
      ? regs.map(regItemHTML).join('')
      : '<p class="empty">Nenhum lançamento ainda. Registre o primeiro acima.</p>';
  }

  /* ====================================================================
     RELATÓRIOS
     ==================================================================== */
  function renderRelatorio() {
    const sel = $('#rel-mes');
    if (!sel.value) sel.value = mesAtual();
    const mes = sel.value;

    // Resumo por atividade
    const resumo = DB.resumoDoMes(mes);
    const totalMin = resumo.reduce((s, r) => s + r.total_min, 0);
    const maxMin = resumo.reduce((m, r) => Math.max(m, r.total_min), 0) || 1;
    const box = $('#rel-resumo');
    if (!resumo.length) {
      box.innerHTML = '<p class="empty">Sem lançamentos neste mês.</p>';
    } else {
      box.innerHTML = resumo.map(r => `
        <div class="rel-row">
          <span class="ativ-dot" style="background:${esc(r.atividade_cor)}"></span>
          <div class="rel-cell">
            <div style="display:flex;justify-content:space-between;gap:8px">
              <span class="rel-nome">${esc(r.atividade_nome)}</span>
              <span class="rel-val">${fmtDur(r.total_min)}</span>
            </div>
            <div class="rel-bar-wrap"><div class="rel-bar-fill" style="width:${(r.total_min / maxMin * 100).toFixed(1)}%;background:${esc(r.atividade_cor)}"></div></div>
          </div>
        </div>`).join('') +
        `<div class="rel-total"><span>Total do mês</span><span>${fmtDur(totalMin)}</span></div>`;
    }

    // Detalhe (lançamentos do mês) agrupado por data
    const regs = DB.registrosDoMes(mes);
    const det = $('#rel-detalhe');
    if (!regs.length) {
      det.innerHTML = '<p class="empty">Sem lançamentos neste mês.</p>';
    } else {
      let html = '', dataAtual = null;
      regs.slice().sort((a, b) =>
        b.data.localeCompare(a.data) || a.hora_inicio.localeCompare(b.hora_inicio)
      ).forEach(r => {
        if (r.data !== dataAtual) {
          dataAtual = r.data;
          const totalDia = regs.filter(x => x.data === dataAtual).reduce((s, x) => s + x.minutos, 0);
          html += `<div class="reg-grupo-data">${fmtData(r.data)} · ${fmtDur(totalDia)}</div>`;
        }
        html += regItemHTML(r);
      });
      det.innerHTML = html;
    }

    // Histórico
    const hist = DB.historicoMeses();
    const hbox = $('#rel-historico');
    hbox.innerHTML = hist.length
      ? hist.map(h => `
        <div class="hist-item" data-mes="${h.mes}">
          <span class="hist-mes">${rotuloMes(h.mes)}</span>
          <span class="hist-val">${fmtDur(h.total_min)} · ${h.qtd} reg.</span>
        </div>`).join('')
      : '<p class="empty">Nenhum histórico ainda.</p>';
  }

  function exportarCSV() {
    const mes = $('#rel-mes').value || mesAtual();
    const regs = DB.registrosDoMes(mes);
    if (!regs.length) { toast('Nada para exportar neste mês'); return; }
    const head = ['Data', 'Atividade', 'Início', 'Fim', 'Duração (h)', 'Minutos', 'Observação'];
    const linhas = regs.map(r => [
      fmtData(r.data), r.atividade_nome, r.hora_inicio, r.hora_fim,
      (r.minutos / 60).toFixed(2).replace('.', ','), r.minutos, r.observacao || '',
    ]);
    const csv = [head, ...linhas]
      .map(row => row.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';'))
      .join('\r\n');
    baixar('﻿' + csv, `relatorio-${mes}.csv`, 'text/csv;charset=utf-8');
    toast('CSV exportado');
  }

  /* ====================================================================
     DADOS (backup / importar / stats)
     ==================================================================== */
  function renderDados() {
    const s = DB.stats();
    $('#dados-stats').innerHTML = `
      <div class="stat-box"><div class="stat-num">${s.registros}</div><div class="stat-lbl">Lançamentos</div></div>
      <div class="stat-box"><div class="stat-num">${s.atividades}</div><div class="stat-lbl">Atividades</div></div>
      <div class="stat-box"><div class="stat-num">${fmtHoras(s.totalMin)}</div><div class="stat-lbl">Total de horas</div></div>
      <div class="stat-box"><div class="stat-num">${s.meses}</div><div class="stat-lbl">Meses com registro</div></div>`;
    renderArmazenamento();
  }

  async function renderArmazenamento() {
    const statusEl = $('#persist-status');
    const btn = $('#btn-persist');
    if (!navigator.storage || !navigator.storage.persisted) {
      statusEl.textContent = 'Seu navegador não informa o status de persistência.';
      btn.hidden = true;
      return;
    }
    const persisted = await navigator.storage.persisted();
    let uso = '';
    if (navigator.storage.estimate) {
      try {
        const { usage } = await navigator.storage.estimate();
        if (usage != null) uso = ` · uso atual: ${(usage / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} MB`;
      } catch (_) {}
    }
    if (persisted) {
      statusEl.innerHTML = `<strong style="color:var(--ok)">✓ Armazenamento persistente ativo</strong> — o navegador não removerá seus dados automaticamente${uso}.`;
      btn.hidden = true;
    } else {
      statusEl.innerHTML = `<strong style="color:var(--danger)">⚠ Não persistente</strong> — o navegador pode remover os dados sob falta de espaço. Faça backups${uso}.`;
      btn.hidden = false;
    }
  }

  async function solicitarPersistencia(interativo) {
    if (!navigator.storage || !navigator.storage.persist) return;
    const jaPersistido = await navigator.storage.persisted();
    if (jaPersistido) { if (interativo) { toast('Já está persistente'); renderArmazenamento(); } return; }
    const ok = await navigator.storage.persist();
    if (interativo) {
      toast(ok ? 'Armazenamento persistente ativado' : 'O navegador não concedeu agora — costuma liberar após instalar o app');
      renderArmazenamento();
    }
  }

  function baixar(conteudo, nome, tipo) {
    const blob = conteudo instanceof Uint8Array
      ? new Blob([conteudo], { type: tipo })
      : new Blob([conteudo], { type: tipo });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportarDB() {
    const bytes = DB.exportBytes();
    const stamp = hojeISO();
    baixar(bytes, `atividades-${stamp}.sqlite`, 'application/x-sqlite3');
    toast('Banco exportado');
  }

  async function importarDB(file) {
    if (!file) return;
    if (!(await confirmar(`Importar "${file.name}"? Os dados atuais serão substituídos.`))) {
      $('#file-import').value = '';
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      await DB.importBytes(buf);
      toast('Banco importado com sucesso');
      preencherSelectAtividades();
      renderUltimos();
      renderAtividades();
      renderDados();
      $('#import-info').textContent = '';
    } catch (err) {
      console.error(err);
      $('#import-info').textContent = 'Arquivo inválido ou incompatível.';
      toast('Falha ao importar arquivo');
    } finally {
      $('#file-import').value = '';
    }
  }

  async function limparTudo() {
    if (!(await confirmar('Apagar TODOS os lançamentos e atividades? Esta ação não pode ser desfeita.'))) return;
    await DB.wipe();
    toast('Dados apagados');
    preencherSelectAtividades();
    renderUltimos();
    renderAtividades();
    renderDados();
    renderRelatorio();
  }

  /* ====================================================================
     BOOT
     ==================================================================== */
  async function boot() {
    try {
      await DB.init();
    } catch (err) {
      console.error(err);
      $('#loading').innerHTML = '<p style="padding:20px;text-align:center">Erro ao carregar o banco de dados.<br>Recarregue a página.</p>';
      return;
    }

    // estado inicial dos formulários
    $('#reg-data').value = hojeISO();
    $('#rel-mes').value = mesAtual();
    preencherSelectAtividades();
    renderUltimos();

    // navegação
    $('#app-nav').addEventListener('click', e => {
      const b = e.target.closest('.tab');
      if (b) activateTab(b.dataset.tab);
    });

    // formulário de lançamento
    $('#form-registro').addEventListener('submit', onRegistroSubmit);
    $('#reg-inicio').addEventListener('input', atualizarPreviewDuracao);
    $('#reg-fim').addEventListener('input', atualizarPreviewDuracao);
    $('#btn-cancelar-edicao').addEventListener('click', resetFormRegistro);
    $('#btn-nova-atividade').addEventListener('click', () => activateTab('atividades'));
    $('#ultimos-lancamentos').addEventListener('click', e => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      if (btn.dataset.act === 'edit') editarRegistro(id);
      else excluirRegistro(id, renderUltimos);
    });

    // atividades
    $('#form-atividade').addEventListener('submit', onAtividadeSubmit);
    $('#btn-cancelar-ativ').addEventListener('click', resetFormAtividade);
    $('#lista-atividades').addEventListener('click', onListaAtividadesClick);

    // relatórios
    $('#rel-mes').addEventListener('change', renderRelatorio);
    $('#btn-export-csv').addEventListener('click', exportarCSV);
    $('#rel-detalhe').addEventListener('click', e => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const id = Number(btn.dataset.id);
      if (btn.dataset.act === 'edit') editarRegistro(id);
      else excluirRegistro(id, renderRelatorio);
    });
    $('#rel-historico').addEventListener('click', e => {
      const item = e.target.closest('.hist-item');
      if (!item) return;
      $('#rel-mes').value = item.dataset.mes;
      renderRelatorio();
      $('#panel-relatorios').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // dados
    $('#btn-export-db').addEventListener('click', exportarDB);
    $('#file-import').addEventListener('change', e => importarDB(e.target.files[0]));
    $('#btn-limpar').addEventListener('click', limparTudo);
    $('#btn-persist').addEventListener('click', () => solicitarPersistencia(true));

    // solicita armazenamento persistente (reduz risco de perda automática de dados)
    solicitarPersistencia(false);

    // mostra app
    $('#loading').hidden = true;
    $('#app').hidden = false;
    $('#app-nav').hidden = false;

    // service worker
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('service-worker.js').catch(err => console.warn('SW falhou', err));
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
