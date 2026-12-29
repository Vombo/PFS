/*
 * tela-eventos.js
 * O diário: lista de eventos (de todas as visualizações) e a janela do evento.
 */
const TelaEventos = (() => {
  const { $, esc } = U;
  const janela = U.janela('#janela-evento');
  const form = janela.form;
  const linhasTags = $('#evento-tags');
  const blocosVis = $('#evento-vis');
  const IMPORTANCIA = { pequena: 'Pequena', media: 'Média', grande: 'Grande' };
  let editandoId = null;

  // ---------- Lista ----------
  const nomeVis = id => Estado.visualizacao(id).nome;

  function textoBusca(e) {
    return [e.titulo, e.descricao, ...e.tags.map(t => t.nome), ...e.visualizacoes.map(nomeVis),
      ...e.perfis.map(x => Estado.perfil(x.perfilId).nome)].join(' ').toLowerCase();
  }

  // Ordem escolhida em Configuração; no empate, o mais recente vem antes
  const PESO = { pequena: 1, media: 2, grande: 3 };
  const influencia = e => [...e.perfis, ...e.tags].reduce((s, x) => s + Math.abs(x.nivel), 0);
  const recentes = (a, b) => b.data.localeCompare(a.data);
  const ORDENS = {
    recentes,
    antigos: (a, b) => a.data.localeCompare(b.data),
    importancia: (a, b) => PESO[b.importancia] - PESO[a.importancia] || recentes(a, b),
    impacto: (a, b) => influencia(b) - influencia(a) || recentes(a, b),
  };

  // Desenha a lista. Dentro de uma visualização, mostra só os perfis dela.
  function desenhar(lista, eventos, vid) {
    const { ordem, exibicao } = Config.atual.eventos;
    const geral = !vid || vid === Perfis.GERAL;
    lista.className = exibicao === 'grade' ? 'grade grade-eventos' : 'linhas';
    lista.innerHTML = [...eventos].sort(ORDENS[ordem]).map(e => {
      const d = U.paraData(e.data);
      const mes = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
      const perfis = e.perfis.map(x => ({ p: Estado.perfil(x.perfilId), nivel: x.nivel }))
        .filter(x => geral || x.p.visualizacaoId === vid);
      return `
        <li><button class="linha evento" data-evento="${esc(e.id)}">
          <span class="data-bloco"><b>${d.getDate()}</b><small>${mes} ${d.getFullYear()}</small></span>
          <span class="evento-texto">
            <strong>${esc(e.titulo)}</strong>
            ${e.descricao ? `<span class="visao">${esc(e.descricao)}</span>` : ''}
            <small class="dica">Importância ${IMPORTANCIA[e.importancia].toLowerCase()}${geral && e.visualizacoes.length
              ? ` · ${e.visualizacoes.map(v => esc(nomeVis(v))).join(', ')}` : ''}</small>
          </span>
          <span class="evento-ligacoes">
            ${perfis.map(({ p, nivel }) =>
              `<span class="ligacao">${U.avatar(p, 'mini')}${esc(geral ? Estado.rotulo(p, Estado.dados.perfis) : p.nome)} ${U.nivelInf(nivel)}</span>`).join('')}
            ${e.tags.map(t => `<span class="ligacao tag">${esc(t.nome)} ${U.nivelInf(t.nivel)}</span>`).join('')}
          </span>
        </button></li>`;
    }).join('');
  }

  // Aba geral de Eventos
  function renderizar() {
    const termo = $('#busca-eventos').value.trim().toLowerCase();
    const { eventos } = Estado.dados;
    const lista = eventos.filter(e => !termo || textoBusca(e).includes(termo));
    $('#vazio-eventos').hidden = lista.length > 0;
    $('#vazio-eventos').textContent = eventos.length
      ? 'Nenhum evento encontrado com essa busca.'
      : 'Nenhum evento ainda. Registre algo que aconteceu e marque quais visualizações e perfis foram afetados.';
    desenhar($('#lista-eventos'), lista);
  }

  // Aba Eventos dentro de uma visualização (na Geral, todos)
  const daVisualizacao = {
    renderizar(vid) {
      const lista = Estado.dados.eventos.filter(e => vid === Perfis.GERAL || e.visualizacoes.includes(vid));
      $('#vazio-eventos-vis').hidden = lista.length > 0;
      $('#vazio-eventos-vis').textContent = vid === Perfis.GERAL
        ? 'Nenhum evento ainda.' : 'Nenhum evento associado a esta visualização ainda.';
      desenhar($('#lista-eventos-vis'), lista, vid);
    },
  };

  $('#busca-eventos').addEventListener('input', renderizar);
  $('#btn-novo-evento').addEventListener('click', () => abrir(null));
  $('#btn-novo-evento-vis').addEventListener('click', () => abrir(null, App.vid()));
  ['#lista-eventos', '#lista-eventos-vis', '#lista-eventos-tag'].forEach(l => $(l).addEventListener('click', e => {
    const b = e.target.closest('[data-evento]');
    if (b) abrir(b.dataset.evento);
  }));

  // ---------- Linhas de tags e perfis ----------
  const campoTag = nome =>
    `<input list="tags-conhecidas" maxlength="40" placeholder="Nome da tag" aria-label="Tag" value="${esc(nome || '')}">`;

  function campoPerfil(vid, selecionado) {
    const grupo = { perfis: Perfis.emOrdem(Estado.perfisSoDe(vid)) };
    return `<select aria-label="Perfil impactado"><option value="">Escolha um perfil</option>${U.opcoesPerfis([grupo], selecionado)}</select>`;
  }

  // Um bloco por visualização: ao marcar, aparecem os perfis impactados dela
  function preencherVisualizacoes(marcadas, perfis) {
    const lista = [...Estado.dados.visualizacoes].sort(U.porNome);
    // A Geral só entra aqui quando há perfis que são apenas dela
    if (Estado.perfisSoDe(Perfis.GERAL).length) lista.push({ id: Perfis.GERAL, nome: 'Perfis que estão só na Geral' });
    $('#nota-evento-vis').textContent = lista.length
      ? 'Marque as visualizações ligadas ao evento e escolha quais perfis de cada uma foram impactados, de −20 a +20. Todo evento também aparece na Geral.'
      : 'Crie uma visualização ou um perfil para poder associá-los aqui.';
    blocosVis.innerHTML = lista.map(v => {
      const marcada = marcadas.includes(v.id);
      const linhas = perfis.filter(x => Estado.perfil(x.perfilId).visualizacaoId === v.id);
      const temPerfis = Estado.perfisSoDe(v.id).length > 0;
      return `
        <div class="bloco-vis" data-vis="${esc(v.id)}">
          <label class="marcar"><input type="checkbox"${marcada ? ' checked' : ''}><span>${esc(v.nome)}</span></label>
          <div class="bloco-perfis"${marcada ? '' : ' hidden'}>
            <div class="linhas-perfis">${linhas.map(x => U.linhaInfluencia(campoPerfil(v.id, x.perfilId), x.nivel)).join('')}</div>
            ${temPerfis ? '<button type="button" class="botao" data-add-perfil>+ Adicionar perfil impactado</button>'
              : '<p class="dica">Esta visualização ainda não tem perfis.</p>'}
          </div>
        </div>`;
    }).join('');
  }

  function adicionar(container, htmlAlvo) {
    container.insertAdjacentHTML('beforeend', U.linhaInfluencia(htmlAlvo, 0));
    janela.marcarAlterado();
    $('.alvo select, .alvo input', container.lastElementChild).focus();
  }
  U.ativarLinhas(linhasTags, janela.marcarAlterado);
  U.ativarLinhas(blocosVis, janela.marcarAlterado);
  $('#btn-add-tag').addEventListener('click', () => adicionar(linhasTags, campoTag()));
  blocosVis.addEventListener('change', e => {
    if (e.target.type === 'checkbox') $('.bloco-perfis', e.target.closest('.bloco-vis')).hidden = !e.target.checked;
  });
  blocosVis.addEventListener('click', e => {
    if (!e.target.closest('[data-add-perfil]')) return;
    const bloco = e.target.closest('.bloco-vis');
    adicionar($('.linhas-perfis', bloco), campoPerfil(bloco.dataset.vis));
  });

  // ---------- Janela ----------
  // vid: visualização que já vem marcada em um evento novo
  function abrir(id, vid) {
    const e = id ? Estado.dados.eventos.find(x => x.id === id) : null;
    editandoId = e ? e.id : null;
    form.reset();
    $('#titulo-evento').textContent = e ? 'Editar evento' : 'Novo evento';
    form.titulo.value = e ? e.titulo : '';
    form.data.value = e ? e.data : U.hoje();
    form.importancia.value = e ? e.importancia : 'media';
    form.descricao.value = e ? e.descricao : '';

    // Sugere as tags já usadas em perfis e eventos
    const nomes = new Map();
    [...Estado.dados.perfis, ...Estado.dados.eventos].forEach(x =>
      x.tags.forEach(t => nomes.set(t.nome.toLowerCase(), t.nome)));
    $('#tags-conhecidas').innerHTML = [...nomes.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'))
      .map(n => `<option value="${esc(n)}"></option>`).join('');

    linhasTags.innerHTML = (e ? e.tags : []).map(t => U.linhaInfluencia(campoTag(t.nome), t.nivel)).join('');
    preencherVisualizacoes(e ? e.visualizacoes : vid && vid !== Perfis.GERAL ? [vid] : [], e ? e.perfis : []);
    $('[data-excluir]', form).hidden = !e;
    janela.abrir();
    if (!e) form.titulo.focus();
  }

  form.addEventListener('submit', ev => {
    ev.preventDefault();
    const titulo = form.titulo.value.trim();
    if (!titulo) { form.titulo.value = ''; form.reportValidity(); return; }
    const tags = U.lerLinhas(linhasTags);
    // Só valem os perfis das visualizações marcadas
    const marcados = U.$$('.bloco-vis', blocosVis).filter(b => $('input[type=checkbox]', b).checked);
    const perfis = marcados.flatMap(b => U.lerLinhas(b));
    for (const [lista, nome] of [[tags, 'tag'], [perfis, 'perfil']]) {
      const problema = U.linhaComProblema(lista);
      if (problema) {
        problema.campo.focus();
        U.avisar(problema.motivo === 'vazio' ? `Preencha o campo de ${nome} ou remova a linha.` : `Há ${nome} repetido neste evento.`);
        return;
      }
    }
    const evento = {
      id: editandoId || U.novoId(),
      data: form.data.value,
      titulo,
      descricao: form.descricao.value.trim(),
      importancia: form.importancia.value,
      tags: tags.map(l => ({ nome: l.alvo, nivel: l.nivel })),
      visualizacoes: marcados.map(b => b.dataset.vis),
      perfis: perfis.map(l => ({ perfilId: l.alvo, nivel: l.nivel })),
    };
    const d = Estado.dados;
    d.eventos = [...d.eventos.filter(x => x.id !== evento.id), evento];
    const novo = !editandoId;
    if (!Estado.salvar()) return;
    janela.fechar();
    App.renderizar();
    U.avisar(novo ? 'Evento registrado.' : 'Evento atualizado.');
  });

  $('[data-excluir]', form).addEventListener('click', () => {
    const e = Estado.dados.eventos.find(x => x.id === editandoId);
    if (!confirm(`Excluir o evento "${e.titulo}"? Isso não pode ser desfeito.`)) return;
    Estado.dados.eventos = Estado.dados.eventos.filter(x => x !== e);
    if (!Estado.salvar()) return;
    janela.fechar();
    App.renderizar();
    U.avisar('Evento excluído.');
  });

  // Eventos entre duas datas que afetam um perfil, direto ou por uma tag em comum
  function queAfetam(perfil, de, ate) {
    const tags = new Set(perfil.tags.map(t => t.nome.toLowerCase()));
    return Estado.dados.eventos.filter(e => e.data >= de && e.data <= ate).flatMap(e => {
      const direto = e.perfis.find(x => x.perfilId === perfil.id);
      if (direto) return [{ titulo: e.titulo, nivel: direto.nivel }];
      return e.tags.filter(t => tags.has(t.nome.toLowerCase()))
        .map(t => ({ titulo: `${e.titulo} (${t.nome})`, nivel: t.nivel }));
    });
  }

  return { renderizar, desenhar, daVisualizacao, queAfetam };
})();
