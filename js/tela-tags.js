/*
 * tela-tags.js
 * A aba Tags: todas as tags usadas em perfis e eventos e a página de cada uma.
 * As tags não são guardadas à parte: a lista é montada a partir dos perfis e eventos,
 * sem diferenciar maiúsculas de minúsculas ("Saúde" e "saúde" são a mesma tag).
 */
const TelaTags = (() => {
  const { $, esc } = U;
  const chaveDe = nome => nome.trim().toLowerCase();

  // [{ chave, nome, perfis: [{ p, grau }], eventos: [{ e, nivel }] }]
  function todas() {
    const mapa = new Map();
    const juntar = (tags, lista, criar) => {
      const vistas = new Set(); // a mesma tag repetida no item conta uma vez
      tags.forEach(t => {
        const chave = chaveDe(t.nome);
        if (!chave || vistas.has(chave)) return;
        vistas.add(chave);
        if (!mapa.has(chave)) mapa.set(chave, { chave, nome: t.nome.trim(), perfis: [], eventos: [] });
        mapa.get(chave)[lista].push(criar(t));
      });
    };
    Estado.dados.perfis.forEach(p => juntar(p.tags, 'perfis', t => ({ p, grau: t.grau })));
    Estado.dados.eventos.forEach(e => juntar(e.tags, 'eventos', t => ({ e, nivel: t.nivel })));
    return [...mapa.values()];
  }

  // Ordem escolhida em Configuração
  const usos = t => t.perfis.length + t.eventos.length;
  const impacto = t => t.eventos.reduce((s, x) => s + Math.abs(x.nivel), 0);
  const ORDENS = {
    usadas: (a, b) => usos(b) - usos(a) || U.porNome(a, b),
    nome: U.porNome,
    impacto: (a, b) => impacto(b) - impacto(a) || U.porNome(a, b),
  };

  const contagem = t => `${U.plural(t.perfis.length, 'perfil', 'perfis')} · ${U.plural(t.eventos.length, 'evento', 'eventos')}`;
  const media = t => U.umaCasa(U.media(t.eventos.map(x => x.nivel)));

  // chave: a tag aberta, ou vazio para a lista
  function renderizar(chave) {
    const tags = todas();
    const aberta = chave && tags.find(t => t.chave === chave);
    // A tag aberta pode ter sido removida do último perfil ou evento
    if (chave && !aberta) history.replaceState(null, '', '#/tags');
    $('#tags-todas').hidden = !!aberta;
    $('#tag-aberta').hidden = !aberta;
    if (aberta) desenharTag(aberta); else desenharLista(tags);
  }

  function desenharLista(tags) {
    const termo = $('#busca-tags').value.trim().toLowerCase();
    const { ordem, exibicao } = Config.atual.tags;
    const lista = tags.filter(t => t.chave.includes(termo)).sort(ORDENS[ordem]);
    $('#lista-tags').className = exibicao === 'linha' ? 'em-linha' : 'grade';
    $('#vazio-tags').hidden = lista.length > 0;
    $('#vazio-tags').textContent = tags.length ? 'Nenhuma tag encontrada com essa busca.'
      : 'Nenhuma tag ainda. Adicione tags ao editar um perfil ou um evento, e elas aparecem aqui.';
    $('#lista-tags').innerHTML = lista.map(t => {
      const perfis = t.perfis.map(x => x.p).sort(U.porNome);
      const resto = perfis.length - 6;
      return `
        <a class="carta carta-vis" href="#/tags/${esc(encodeURIComponent(t.chave))}">
          <h2>${esc(t.nome)}</h2>
          <div class="fila-avatares">${perfis.slice(0, 6).map(p => U.avatar(p, 'medio')).join('')}${resto > 0 ? `<span class="dica">+${resto}</span>` : ''}</div>
          <p class="dica">${contagem(t)}</p>
        </a>`;
    }).join('');
  }

  function desenharTag(t) {
    const todos = Estado.dados.perfis;
    $('#tag-nome').textContent = t.nome;
    $('#tag-resumo').innerHTML = contagem(t) + (t.eventos.length ? ` · influência média dos eventos ${U.nivelInf(media(t))}` : '');

    // Os perfis em que a tag tem maior grau vêm primeiro
    const grau = x => (x.grau == null ? -Infinity : x.grau);
    const perfis = [...t.perfis].sort((a, b) => (grau(a) === grau(b) ? U.porNome(a.p, b.p) : grau(b) - grau(a)));
    $('#tag-perfis').innerHTML = perfis.map(({ p, grau: g }) => {
      const nivel = Perfis.nivelEfetivo(todos, p);
      const est = Perfis.estado(nivel, p.ideal);
      return `
        <li><button class="linha perfil-tag" data-perfil="${esc(p.id)}">
          ${U.avatar(p, 'medio')}
          <span class="evento-texto"><strong>${esc(p.nome)}</strong><small class="dica">${esc(Estado.visualizacao(p.visualizacaoId).nome)}</small></span>
          <span class="estado ${est.chave}">${est.texto}: ${U.num(nivel)}</span>
          <span class="grau">${g == null ? '<small class="dica">sem grau</small>' : `<small class="dica">grau</small> <b>${U.num(g)}</b>`}</span>
        </button></li>`;
    }).join('');
    $('#vazio-tag-perfis').hidden = perfis.length > 0;
    TelaEventos.desenhar($('#lista-eventos-tag'), t.eventos.map(x => x.e));
    $('#vazio-tag-eventos').hidden = t.eventos.length > 0;
  }

  $('#busca-tags').addEventListener('input', () => renderizar());
  $('#tag-perfis').addEventListener('click', e => {
    const b = e.target.closest('[data-perfil]');
    if (b) TelaPerfis.abrir(b.dataset.perfil);
  });

  return { renderizar };
})();
