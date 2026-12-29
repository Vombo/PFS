/*
 * tela-visualizacoes.js
 * Lista de visualizações ("projetos") e a janela para criar e editar.
 */
const TelaVisualizacoes = (() => {
  const { $, esc } = U;
  const janela = U.janela('#janela-vis');
  const form = janela.form;
  let editandoId = null;

  // Ordem escolhida em Configuração (a Geral vem sempre primeiro)
  const criada = (a, b) => a.criadoEm.localeCompare(b.criadoEm);
  const ORDENS = {
    nome: U.porNome,
    perfis: (a, b) => Estado.perfisSoDe(b.id).length - Estado.perfisSoDe(a.id).length || U.porNome(a, b),
    novos: (a, b) => criada(b, a),
    antigos: criada,
  };

  function renderizar() {
    const { visualizacoes } = Estado.dados;
    const { ordem, exibicao } = Config.atual.visualizacoes;
    $('#lista-vis').className = exibicao === 'linha' ? 'em-linha' : 'grade';
    $('#vazio-vis').hidden = visualizacoes.length > 0;
    $('#lista-vis').innerHTML = [Estado.geral, ...[...visualizacoes].sort(ORDENS[ordem])].map(v => {
      const perfis = Estado.perfisDe(v.id);
      const principais = perfis.filter(p => !p.paiId).sort(U.porNome);
      const ultimo = Estado.registrosDe(v.id)[0];
      const resto = principais.length - 6;
      return `
        <a class="carta carta-vis${v === Estado.geral ? ' geral' : ''}" href="#/v/${esc(encodeURIComponent(v.id))}/perfis">
          <div class="vis-texto">
            <h2>${esc(v.nome)}</h2>
            ${v.descricao ? `<p class="visao">${esc(v.descricao)}</p>` : ''}
          </div>
          ${principais.length ? `<div class="fila-avatares">${principais.slice(0, 6).map(p => U.avatar(p, 'medio')).join('')}${resto > 0 ? `<span class="dica">+${resto}</span>` : ''}</div>` : ''}
          <p class="dica">${U.plural(perfis.length, 'perfil', 'perfis')} · ${ultimo ? 'último registro em ' + U.dataCurta(ultimo.data) : 'sem registros'}</p>
        </a>`;
    }).join('');
  }

  function abrir(id) {
    const v = id && Estado.visualizacao(id);
    editandoId = v ? v.id : null;
    form.reset();
    $('#titulo-vis').textContent = v ? 'Editar visualização' : 'Nova visualização';
    form.nome.value = v ? v.nome : '';
    form.descricao.value = v ? v.descricao : '';
    $('[data-excluir]', form).hidden = !v;
    janela.abrir();
    if (!v) form.nome.focus();
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    const nome = form.nome.value.trim();
    if (!nome) { form.nome.value = ''; form.reportValidity(); return; }
    const descricao = form.descricao.value.trim();
    const existente = editandoId && Estado.visualizacao(editandoId);
    let id = editandoId;
    if (existente) {
      Object.assign(existente, { nome, descricao });
    } else {
      id = U.novoId();
      Estado.dados.visualizacoes.push({ id, nome, descricao, criadoEm: new Date().toISOString() });
    }
    if (!Estado.salvar()) return;
    janela.fechar();
    if (existente) App.renderizar();
    else location.hash = `#/v/${encodeURIComponent(id)}/perfis`; // já entra na nova
    U.avisar(existente ? 'Visualização atualizada.' : 'Visualização criada. Agora adicione os perfis.');
  });

  $('[data-excluir]', form).addEventListener('click', () => {
    const v = Estado.visualizacao(editandoId);
    const perfis = Estado.perfisDe(v.id);
    const registros = Estado.registrosDe(v.id);
    if (!confirm(`Excluir "${v.nome}" com ${U.plural(perfis.length, 'perfil', 'perfis')} e ${U.plural(registros.length, 'registro', 'registros')}? Isso não pode ser desfeito. Os eventos continuam no diário.`)) return;
    Estado.excluirPerfis(perfis.map(p => p.id));
    Estado.dados.registros = Estado.dados.registros.filter(r => r.visualizacaoId !== v.id);
    Estado.dados.eventos.forEach(e => { e.visualizacoes = e.visualizacoes.filter(x => x !== v.id); });
    Estado.dados.visualizacoes = Estado.dados.visualizacoes.filter(x => x.id !== v.id);
    if (!Estado.salvar()) return;
    janela.fechar();
    location.hash = '#/';
    U.avisar('Visualização excluída.');
  });

  $('#btn-nova-vis').addEventListener('click', () => abrir(null));

  return { renderizar, abrir };
})();
