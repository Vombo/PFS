/*
 * tela-perfis.js
 * Cartas dos perfis de uma visualização e a janela para criar e editar.
 */
const TelaPerfis = (() => {
  const { $, esc } = U;
  const janela = U.janela('#janela-perfil');
  const form = janela.form;
  const linhasInf = $('#linhas-influencia');
  const LADO_ICONE = 256; // px guardados; suficiente para telas de alta resolução

  let vid = null;        // visualização aberta (pode ser a Geral)
  let editandoId = null; // perfil aberto na janela (null = novo)
  let icone = null;      // ícone escolhido na janela

  // ---------- Cartas ----------
  function barraNivel(nivel, ideal, cor) {
    return `
      <div class="barra-nivel" role="img" aria-label="Nível ${U.num(nivel)} de 20, ideal ${ideal}">
        <div class="preenchido" style="width:${(nivel / Perfis.MAX) * 100}%;background:${cor}"></div>
        <div class="marca-ideal" style="left:${(ideal / Perfis.MAX) * 100}%" title="Ideal: ${ideal}"></div>
      </div>`;
  }

  const htmlTags = tags => (!tags.length ? '' : `<ul class="tags">${tags.map(t =>
    `<li>${esc(t.nome)}${t.grau == null ? '' : ` <b>${t.grau}</b>`}</li>`).join('')}</ul>`);

  function combina(p, termo) {
    return !termo || [p.nome, ...p.tags.map(t => t.nome)].join(' ').toLowerCase().includes(termo);
  }

  // Ordem escolhida em Configuração. Cada uma recebe a lista (para calcular as
  // médias dos subperfis) e devolve a função de comparação.
  const comparar = valor => todos => (a, b) => valor(todos, b) - valor(todos, a) || U.porNome(a, b);
  const criado = (a, b) => a.criadoEm.localeCompare(b.criadoEm);
  const ORDENS = {
    nome: () => U.porNome,
    maior: comparar((t, p) => Perfis.nivelEfetivo(t, p)),
    menor: comparar((t, p) => -Perfis.nivelEfetivo(t, p)),
    distante: comparar((t, p) => Math.abs(Perfis.nivelEfetivo(t, p) - p.ideal)),
    novos: () => (a, b) => criado(b, a),
    antigos: () => criado,
  };

  function renderizar(novoVid) {
    if (novoVid !== vid) $('#busca').value = '';
    vid = novoVid;
    const termo = $('#busca').value.trim().toLowerCase();
    const todos = Estado.perfisDe(vid);
    const principais = todos.filter(p => !p.paiId)
      .filter(p => combina(p, termo) || Perfis.subperfis(todos, p.id).some(f => combina(f, termo)))
      .sort(ORDENS[Config.atual.perfis.ordem](todos));
    $('#lista-perfis').className = Config.atual.perfis.exibicao === 'linha' ? 'em-linha' : 'grade';

    const vazio = $('#vazio-perfis');
    vazio.hidden = principais.length > 0;
    vazio.textContent = todos.length
      ? 'Nenhum perfil encontrado com essa busca.'
      : vid === Perfis.GERAL ? 'Você ainda não tem perfis. Pense em uma "pequena versão de si" e comece pelo botão + Novo perfil.'
        : 'Esta visualização ainda não tem perfis. Pense em uma "pequena versão de si" e comece pelo botão + Novo perfil.';

    $('#lista-perfis').innerHTML = principais.map(p => {
      const nivel = Perfis.nivelEfetivo(todos, p);
      const est = Perfis.estado(nivel, p.ideal);
      const filhos = Perfis.subperfis(todos, p.id).sort(U.porNome);
      return `
        <article class="carta" style="--cor:${p.cor}">
          <button class="carta-corpo" data-abrir="${esc(p.id)}">
            <span class="carta-topo">
              ${U.avatar(p, 'grande')}
              <span class="carta-nome">${esc(p.nome)}</span>
              <span class="nivel-num">${U.num(nivel)}</span>
            </span>
            ${barraNivel(nivel, p.ideal, p.cor)}
            <span class="estado ${est.chave}">${est.texto}${filhos.length ? '<span class="so-grade"> · média dos subperfis</span>' : ''}</span>
            ${vid === Perfis.GERAL && p.visualizacaoId !== vid ? `<span class="dica">Visualização: ${esc(Estado.visualizacao(p.visualizacaoId).nome)}</span>` : ''}
            ${p.visao ? `<span class="visao">${esc(p.visao)}</span>` : ''}
            ${htmlTags(p.tags)}
          </button>
          ${filhos.length ? `<ul class="subperfis">${filhos.map(f => {
            const ef = Perfis.estado(f.nivel, f.ideal);
            return `<li><button data-abrir="${esc(f.id)}">
              ${U.avatar(f, 'mini')}<span class="sub-nome">${esc(f.nome)}</span>
              <span class="estado ${ef.chave}" title="${ef.texto}">${f.nivel}</span>
            </button></li>`;
          }).join('')}</ul>` : ''}
          <button class="add-sub" data-novo-sub="${esc(p.id)}">+ Subperfil</button>
        </article>`;
    }).join('');

    renderizarResumo(todos);
  }

  function renderizarResumo(todos) {
    const principais = todos.filter(p => !p.paiId);
    const cont = { ok: 0, baixo: 0, alto: 0 };
    principais.forEach(p => { cont[Perfis.estado(Perfis.nivelEfetivo(todos, p), p.ideal).chave]++; });
    $('#resumo').innerHTML = !principais.length ? '' : `
      <span class="estado">${U.plural(principais.length, 'perfil principal', 'perfis principais')}</span>
      <span class="estado ok">${cont.ok} em equilíbrio</span>
      <span class="estado baixo">${U.plural(cont.baixo, 'desvalorizado', 'desvalorizados')}</span>
      <span class="estado alto">${U.plural(cont.alto, 'hipervalorizado', 'hipervalorizados')}</span>`;
  }

  $('#busca').addEventListener('input', () => renderizar(vid));
  $('#btn-novo-perfil').addEventListener('click', () => abrir(null));
  $('#lista-perfis').addEventListener('click', e => {
    const carta = e.target.closest('[data-abrir]');
    const sub = e.target.closest('[data-novo-sub]');
    if (carta) abrir(carta.dataset.abrir);
    else if (sub) abrir(null, sub.dataset.novoSub);
  });

  // ---------- Ícone ----------
  function mostrarIcone() {
    $('#previa-icone').innerHTML = U.avatar({ nome: form.nome.value.trim() || '?', cor: form.cor.value, icone }, 'enorme');
    $('#btn-tirar-icone').hidden = !icone;
  }

  // Recorta o centro e reduz, para caber muitos ícones no armazenamento do navegador
  async function prepararIcone(arquivo) {
    const url = URL.createObjectURL(arquivo);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const { naturalWidth: w, naturalHeight: h } = img;
      const lado = Math.min(w, h);
      const tela = document.createElement('canvas');
      tela.width = tela.height = Math.min(LADO_ICONE, lado);
      const ctx = tela.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, (w - lado) / 2, (h - lado) / 2, lado, lado, 0, 0, tela.width, tela.height);
      // Navegadores que não geram WebP devolvem PNG, que também serve
      return { imagem: tela.toDataURL('image/webp', 0.88), w, h };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  $('#input-icone').addEventListener('change', async e => {
    const arquivo = e.target.files[0];
    e.target.value = '';
    if (!arquivo) return;
    const aviso = $('#aviso-icone');
    try {
      const { imagem, w, h } = await prepararIcone(arquivo);
      icone = imagem;
      janela.marcarAlterado();
      mostrarIcone();
      const notas = [];
      if (Math.min(w, h) < LADO_ICONE) notas.push(`A imagem tem só ${w} × ${h} px e pode ficar borrada.`);
      if (Math.abs(w - h) > Math.max(w, h) * 0.02) notas.push('Ela não é quadrada, então as bordas foram cortadas.');
      aviso.textContent = notas.join(' ');
    } catch {
      aviso.textContent = 'Não foi possível abrir esta imagem. Tente um arquivo PNG, JPG ou WebP.';
    }
  });
  $('#btn-tirar-icone').addEventListener('click', () => {
    icone = null;
    $('#aviso-icone').textContent = '';
    janela.marcarAlterado();
    mostrarIcone();
  });
  form.cor.addEventListener('input', mostrarIcone);
  form.nome.addEventListener('input', mostrarIcone);

  // ---------- Seção Influência ----------
  function seletorPerfil(selecionado) {
    // Na Geral dá para ligar perfis de visualizações diferentes; dentro de uma
    // visualização aparecem só os dela (e os de fora que já estavam ligados).
    const grupos = Estado.grupos().map(g => ({
      ...g,
      perfis: g.perfis.filter(p => p.id !== editandoId && (vid === Perfis.GERAL || g.id === vid || p.id === selecionado)),
    })).filter(g => g.perfis.length);
    return `<select aria-label="Perfil influenciado"><option value="">Escolha um perfil</option>${U.opcoesPerfis(grupos, selecionado)}</select>`;
  }
  function contarInfluencias() {
    const n = linhasInf.children.length;
    $('#conta-influencia').textContent = n ? `(${n})` : '';
  }
  U.ativarLinhas(linhasInf, () => { janela.marcarAlterado(); contarInfluencias(); });

  $('#btn-add-influencia').addEventListener('click', () => {
    linhasInf.insertAdjacentHTML('beforeend', U.linhaInfluencia(seletorPerfil(), 0));
    janela.marcarAlterado();
    contarInfluencias();
    $('select', linhasInf.lastElementChild).focus();
  });

  function preencherInfluencia(p) {
    const outros = Estado.perfisDe(vid).filter(x => x.id !== editandoId);
    linhasInf.innerHTML = (p ? p.influencias : [])
      .map(i => U.linhaInfluencia(seletorPerfil(i.perfilId), i.nivel)).join('');
    contarInfluencias();
    $('#btn-add-influencia').hidden = !outros.length;
    const recebidas = !p ? [] : Estado.dados.perfis.flatMap(o =>
      o.influencias.filter(i => i.perfilId === p.id && i.nivel).map(i => ({ de: o, nivel: i.nivel })));
    $('#influencia-recebida').innerHTML = !outros.length
      ? '<p class="dica">Crie outro perfil para poder ligar os dois.</p>'
      : !recebidas.length ? '' : `
        <p class="dica">Influência que ele recebe (para mudar, abra o outro perfil):</p>
        <ul class="tags">${recebidas.map(r => `<li>${esc(Estado.rotulo(r.de, Estado.dados.perfis))} ${U.nivelInf(r.nivel)}</li>`).join('')}</ul>`;
    $('#secao-influencia').open = false;
  }

  // ---------- Janela ----------
  const temSubperfis = p => !!p && Perfis.subperfis(Estado.dados.perfis, p.id).length > 0;

  function preencherVisualizacoes(selecionada) {
    const { visualizacoes } = Estado.dados;
    form.visualizacaoId.innerHTML = `<option value="${Perfis.GERAL}">Só na Geral</option>` +
      [...visualizacoes].sort(U.porNome).map(v => `<option value="${esc(v.id)}">${esc(v.nome)}</option>`).join('');
    form.visualizacaoId.value = selecionada;
    $('#bloco-visualizacao').hidden = !visualizacoes.length;
  }
  // Ao trocar a visualização, os perfis-pai possíveis também mudam
  form.visualizacaoId.addEventListener('change', () => {
    preencherPais(editandoId && Estado.perfil(editandoId), '');
  });

  function preencherPais(p, paiId) {
    const opcoes = Estado.perfisSoDe(form.visualizacaoId.value).filter(x => !x.paiId && (!p || x.id !== p.id)).sort(U.porNome);
    form.paiId.innerHTML = '<option value="">Nenhum (perfil principal)</option>' +
      opcoes.map(x => `<option value="${esc(x.id)}">${esc(x.nome)}</option>`).join('');
    form.paiId.value = paiId || '';
    form.paiId.disabled = temSubperfis(p);
    $('#nota-pai').textContent = temSubperfis(p)
      ? 'Este perfil já tem subperfis, então precisa ser principal.'
      : 'Escolha um perfil se este for um subperfil.';
  }

  function atualizarSaidas() {
    $('#saida-ideal').textContent = form.ideal.value;
    const p = editandoId && Estado.perfil(editandoId);
    $('#saida-nivel').textContent = temSubperfis(p)
      ? U.num(Perfis.nivelEfetivo(Estado.dados.perfis, p)) : form.nivel.value;
  }
  form.nivel.addEventListener('input', atualizarSaidas);
  form.ideal.addEventListener('input', atualizarSaidas);

  function abrir(id, paiId) {
    const p = id ? Estado.perfil(id) : null;
    if (id && !p) return;
    vid = App.vid() || Perfis.GERAL; // fora de uma visualização (aba Tags), vale a Geral
    editandoId = p ? p.id : null;
    icone = p ? p.icone : null;
    form.reset();

    const pai = paiId && Estado.perfil(paiId);
    $('#titulo-perfil').textContent = p ? p.nome : pai ? `Novo subperfil de ${pai.nome}` : 'Novo perfil';
    preencherVisualizacoes(p ? p.visualizacaoId : pai ? pai.visualizacaoId : vid);
    preencherPais(p, p ? p.paiId : paiId);

    form.nome.value = p ? p.nome : '';
    form.cor.value = p ? p.cor : pai ? pai.cor : Perfis.proximaCor(Estado.perfisDe(vid));
    form.nivel.value = p ? Math.round(Perfis.nivelEfetivo(Estado.dados.perfis, p)) : Perfis.EQUILIBRIO;
    form.nivel.disabled = temSubperfis(p);
    form.ideal.value = p ? p.ideal : Perfis.EQUILIBRIO;
    $('#nota-nivel').textContent = temSubperfis(p)
      ? 'Este perfil tem subperfis, então o nível é a média deles.'
      : 'Também é atualizado pelo registro semanal, na aba Histórico.';

    const v = p || Perfis.normalizar({});
    form.visao.value = v.visao;
    form.caracteristicas.value = v.caracteristicas.join('\n');
    form.atividadesFav.value = v.atividades.favoraveis.join('\n');
    form.atividadesDesfav.value = v.atividades.desfavoraveis.join('\n');
    form.pensamentos.value = v.pensamentos.join('\n');
    form.exemplosHiper.value = v.exemplos.hiper.join('\n');
    form.exemplosDesvalor.value = v.exemplos.desvalor.join('\n');
    form.exemplosAntigos.value = v.exemplos.antigos.join('\n');
    $('#bloco-antigos').hidden = !v.exemplos.antigos.length;
    form.tags.value = Perfis.tagsParaTexto(v.tags);

    $('#aviso-icone').textContent = '';
    mostrarIcone();
    preencherInfluencia(p);
    atualizarSaidas();
    $('[data-excluir]', form).hidden = !p;
    janela.abrir();
    if (!p) form.nome.focus();
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    const nome = form.nome.value.trim();
    if (!nome) { form.nome.value = ''; form.reportValidity(); return; }

    const influencias = U.lerLinhas(linhasInf);
    const problema = U.linhaComProblema(influencias);
    if (problema) {
      $('#secao-influencia').open = true;
      problema.campo.focus();
      U.avisar(problema.motivo === 'vazio'
        ? 'Escolha o perfil desta influência ou remova a linha.'
        : 'Este perfil já está na lista de influências.');
      return;
    }

    const existente = editandoId && Estado.perfil(editandoId);
    const comFilhos = temSubperfis(existente);
    const perfil = Perfis.normalizar({
      ...(existente || {}),
      visualizacaoId: existente ? existente.visualizacaoId : form.visualizacaoId.value,
      paiId: comFilhos ? null : form.paiId.value,
      nome,
      cor: form.cor.value,
      icone,
      nivel: comFilhos ? existente.nivel : form.nivel.value,
      ideal: form.ideal.value,
      visao: form.visao.value.trim(),
      caracteristicas: U.linhas(form.caracteristicas.value),
      atividades: {
        favoraveis: U.linhas(form.atividadesFav.value),
        desfavoraveis: U.linhas(form.atividadesDesfav.value),
      },
      pensamentos: U.linhas(form.pensamentos.value),
      exemplos: {
        hiper: U.linhas(form.exemplosHiper.value),
        desvalor: U.linhas(form.exemplosDesvalor.value),
        antigos: U.linhas(form.exemplosAntigos.value),
      },
      influencias: influencias.map(l => ({ perfilId: l.alvo, nivel: l.nivel })),
      tags: Perfis.lerTags(form.tags.value),
      atualizadoEm: new Date().toISOString(),
    });

    const d = Estado.dados;
    if (existente) d.perfis = d.perfis.map(x => (x.id === perfil.id ? perfil : x));
    else d.perfis.push(perfil);
    if (perfil.visualizacaoId !== form.visualizacaoId.value) {
      Estado.mudarVisualizacao([perfil.id, ...Perfis.subperfis(d.perfis, perfil.id).map(f => f.id)], form.visualizacaoId.value);
    }
    if (!Estado.salvar()) return; // a janela continua aberta para a pessoa ajustar
    janela.fechar();
    App.renderizar();
    U.avisar(existente ? 'Perfil atualizado.' : 'Perfil criado.');
  });

  $('[data-excluir]', form).addEventListener('click', () => {
    const p = Estado.perfil(editandoId);
    const filhos = Perfis.subperfis(Estado.dados.perfis, p.id);
    const extra = filhos.length ? ` e ${U.plural(filhos.length, 'subperfil', 'subperfis')}` : '';
    if (!confirm(`Excluir "${p.nome}"${extra}, com seu histórico e suas influências? Isso não pode ser desfeito.`)) return;
    Estado.excluirPerfis([p.id, ...filhos.map(f => f.id)]);
    if (!Estado.salvar()) return;
    janela.fechar();
    App.renderizar();
    U.avisar('Perfil excluído.');
  });

  return { renderizar, abrir };
})();
