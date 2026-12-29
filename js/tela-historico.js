/*
 * tela-historico.js
 * Registros semanais e o painel (tabela, gráfico mensal e gráfico anual).
 *
 * Como as médias são feitas:
 *  - cada registro entra na semana do mês do seu último dia (1–7, 8–14, 15–21, 22–28, 29–fim);
 *  - dois registros na mesma semana viram uma média;
 *  - o valor do mês é a média das suas semanas.
 */
const TelaHistorico = (() => {
  const { $, esc } = U;
  const janela = U.janela('#janela-registro');
  const form = janela.form;
  const MOSTRAR = 5; // registros visíveis antes de "ver todos"
  const TRACOS = ['', '7 4', '2 4', '10 4 2 4'];

  let vid = null;
  let mes = null;            // "AAAA-MM" mostrado no painel
  let verTodos = false;
  let escondidos = new Set(); // perfis desligados na legenda
  let editando = null;       // registro aberto na janela (null = novo)
  let perfisDaJanela = [];

  const nomeMes = (ano, m, opcoes) => new Date(ano, m - 1, 1).toLocaleDateString('pt-BR', opcoes);
  const mudarMes = (texto, n) => {
    const [a, m] = texto.split('-').map(Number);
    return U.paraISO(new Date(a, m - 1 + n, 1)).slice(0, 7);
  };

  // ---------- Contas ----------
  const semanaDoMes = data => Math.min(4, Math.floor((Number(data.slice(8)) - 1) / 7));

  // Média de cada semana do mês para um perfil (null = sem registro)
  function semanas(registros, id, anoMes) {
    const caixas = [[], [], [], [], []];
    registros.forEach(r => {
      if (r.data.startsWith(anoMes) && r.niveis[id] != null) caixas[semanaDoMes(r.data)].push(r.niveis[id]);
    });
    return caixas.map(c => (c.length ? U.media(c) : null));
  }
  function mediaDoMes(registros, id, anoMes) {
    const v = semanas(registros, id, anoMes).filter(n => n != null);
    return v.length ? U.media(v) : null;
  }

  // ---------- Tela ----------
  function renderizar(novoVid) {
    const registros = Estado.registrosDe(novoVid);
    if (novoVid !== vid) {
      verTodos = false;
      escondidos = new Set();
      mes = null;
    }
    vid = novoVid;
    if (!mes) mes = (registros[0] ? registros[0].data : U.hoje()).slice(0, 7);

    const perfis = Estado.perfisDe(vid);
    $('#area-historico').hidden = !perfis.length;
    $('#vazio-historico').hidden = perfis.length > 0;
    $('#vazio-historico').textContent = 'Adicione perfis para começar os registros semanais.';
    if (!perfis.length) return;

    listaRegistros(registros, perfis);
    $('#painel').hidden = !registros.length;
    if (registros.length) painel(registros, perfis);
  }

  function listaRegistros(registros, perfis) {
    const dias = registros[0] ? U.diasEntre(registros[0].data, U.hoje()) : null;
    $('#situacao-registro').textContent = dias == null
      ? 'Uma vez por semana, defina o nível de cada perfil pensando na semana que passou. O histórico e os gráficos aparecem depois do primeiro registro.'
      : dias >= 7 ? `O último registro foi há ${U.plural(dias, 'dia', 'dias')}. Já dá para registrar esta semana.`
        : 'O registro desta semana está em dia.';

    const visiveis = verTodos ? registros : registros.slice(0, MOSTRAR);
    $('#lista-registros').innerHTML = visiveis.map(r => {
      const niveis = Perfis.emOrdem(perfis).filter(p => !p.paiId && r.niveis[p.id] != null);
      return `
        <li><button class="linha registro" data-registro="${esc(r.id)}">
          <span class="registro-data">${U.diaMes(U.somarDias(r.data, -6))} a ${U.dataCurta(r.data)}</span>
          <span class="evento-ligacoes">${niveis.map(p =>
            `<span class="ligacao">${U.avatar(p, 'mini')}${esc(Estado.rotulo(p, perfis))} <b>${U.num(r.niveis[p.id])}</b></span>`).join('')}</span>
          ${r.nota ? `<span class="visao">${esc(r.nota)}</span>` : ''}
        </button></li>`;
    }).join('');
    const mais = $('#btn-mais-registros');
    mais.hidden = registros.length <= MOSTRAR;
    mais.textContent = verTodos ? 'Mostrar menos' : `Ver todos os ${registros.length} registros`;
  }

  function painel(registros, perfis) {
    const [ano, m] = mes.split('-').map(Number);
    const tituloMes = nomeMes(ano, m, { month: 'long', year: 'numeric' });
    $('#mes-atual').textContent = tituloMes;
    $('#titulo-mensal').textContent = `Gráfico mensal: ${tituloMes}`;
    $('#titulo-anual').textContent = `Gráfico anual: ${ano}`;

    const comSub = $('#com-subperfis').checked;
    $('#com-subperfis').parentElement.hidden = !perfis.some(p => p.paiId);
    const escolhidos = Perfis.emOrdem(perfis).filter(p => comSub || !p.paiId);

    // Perfis com a mesma cor ganham traços diferentes para não se confundirem
    const porCor = {};
    const traco = new Map(Perfis.emOrdem(perfis).map(p => {
      const c = p.cor.toLowerCase();
      porCor[c] = (porCor[c] || 0) + 1;
      return [p.id, TRACOS[(porCor[c] - 1) % TRACOS.length]];
    }));

    ranking(registros, escolhidos);

    const legenda = $('#legenda-linhas');
    legenda.innerHTML = `<span class="dica">Toque para mostrar ou esconder:</span>${escolhidos.map(p => `
      <button class="chip" data-serie="${esc(p.id)}" aria-pressed="${!escondidos.has(p.id)}">
        <svg width="22" height="8" aria-hidden="true"><line x1="0" x2="22" y1="4" y2="4" stroke="${p.cor}" stroke-width="3" stroke-dasharray="${traco.get(p.id)}"/></svg>
        ${esc(Estado.rotulo(p, escolhidos))}</button>`).join('')}`;

    const visiveis = escolhidos.filter(p => !escondidos.has(p.id));
    const serie = (p, valores) => ({ nome: Estado.rotulo(p, escolhidos), cor: p.cor, traco: traco.get(p.id), valores });

    const fim = new Date(ano, m, 0).getDate();
    const faixas = ['1–7', '8–14', '15–21', '22–28', ...(fim > 28 ? [fim > 29 ? `29–${fim}` : '29'] : [])];
    desenharLinhas($('#grafico-mensal'), {
      titulo: `Nível de Valorização por semana em ${tituloMes}`,
      colunas: faixas.map(f => `Dias ${f}`),
      curtas: faixas,
      series: visiveis.map(p => serie(p, semanas(registros, p.id, mes).slice(0, faixas.length))),
    });

    const meses = Array.from({ length: 12 }, (_, i) => i + 1);
    const abrev = meses.map(i => nomeMes(ano, i, { month: 'short' }).replace('.', ''));
    desenharLinhas($('#grafico-anual'), {
      titulo: `Nível de Valorização por mês em ${ano}`,
      colunas: abrev,
      curtas: $('#grafico-anual').clientWidth < 480 ? abrev.map(a => a[0].toUpperCase()) : abrev,
      series: visiveis.map(p => serie(p, meses.map(i => mediaDoMes(registros, p.id, `${ano}-${String(i).padStart(2, '0')}`)))),
    });
  }

  function ranking(registros, perfis) {
    const anterior = mudarMes(mes, -1);
    const linhas = perfis.map(p => ({
      p, atual: mediaDoMes(registros, p.id, mes), antes: mediaDoMes(registros, p.id, anterior),
    })).filter(l => l.atual != null).sort((a, b) => b.atual - a.atual || U.porNome(a.p, b.p));
    $('#tabela-ranking').innerHTML = !linhas.length ? '<p class="vazio">Nenhum registro neste mês.</p>' : `
      <table class="ranking">
        <thead><tr><th class="n">#</th><th>Perfil</th><th class="n">Média</th><th class="n">Variação</th><th class="n opcional">Ideal</th><th class="opcional">Situação</th></tr></thead>
        <tbody>${linhas.map((l, i) => {
          const est = Perfis.estado(l.atual, l.p.ideal);
          const dif = l.antes == null ? null : U.umaCasa(l.atual) - U.umaCasa(l.antes);
          return `<tr>
            <td class="n">${i + 1}</td>
            <td><span class="ligacao">${U.avatar(l.p, 'mini')}${esc(Estado.rotulo(l.p, perfis))}</span><span class="estado ${est.chave} so-celular">${est.texto}</span></td>
            <td class="n"><b>${U.num(l.atual)}</b></td>
            <td class="n">${dif == null ? '–' : U.comSinal(U.umaCasa(dif))}</td>
            <td class="n opcional">${l.p.ideal}</td>
            <td class="opcional"><span class="estado ${est.chave}">${est.texto}</span></td></tr>`;
        }).join('')}</tbody>
      </table>
      <p class="dica">Variação em relação à média do mês anterior.</p>`;
  }

  $('#mes-anterior').addEventListener('click', () => { mes = mudarMes(mes, -1); renderizar(vid); });
  $('#mes-seguinte').addEventListener('click', () => { mes = mudarMes(mes, 1); renderizar(vid); });
  $('#com-subperfis').addEventListener('change', () => renderizar(vid));
  $('#btn-mais-registros').addEventListener('click', () => { verTodos = !verTodos; renderizar(vid); });
  $('#legenda-linhas').addEventListener('click', e => {
    const b = e.target.closest('[data-serie]');
    if (!b) return;
    const id = b.dataset.serie;
    if (!escondidos.delete(id)) escondidos.add(id);
    renderizar(vid);
    const novo = U.$$('[data-serie]').find(x => x.dataset.serie === id);
    if (novo) novo.focus();
  });
  $('#btn-novo-registro').addEventListener('click', () => abrir(null));
  $('#lista-registros').addEventListener('click', e => {
    const b = e.target.closest('[data-registro]');
    if (b) abrir(b.dataset.registro);
  });

  // ---------- Janela do registro ----------
  // O registro mais novo de cada visualização é o que define o nível atual nas cartas.
  const emEdicao = r => !!editando && editando.partes.some(x => x.id === r.id);
  const ehMaisNovo = (visId, data) => Estado.dados.registros
    .every(r => r.visualizacaoId !== visId || emEdicao(r) || r.data <= data);
  const visDaJanela = () => [...new Set(perfisDaJanela.map(p => p.visualizacaoId))];
  const filhosNaJanela = p => perfisDaJanela.filter(f => f.paiId === p.id);

  function abrir(id) {
    const r = id ? Estado.registrosDe(vid).find(x => x.id === id) : null;
    editando = r;
    form.reset();
    $('#titulo-registro').textContent = r ? 'Editar registro' : 'Novo registro semanal';
    form.data.value = r ? r.data : U.hoje();
    form.data.max = U.hoje();
    form.nota.value = r ? r.nota : '';

    // Ao editar um registro antigo, só aparecem os perfis que existiam nele.
    const visDoRegistro = new Set(r ? r.partes.map(x => x.visualizacaoId) : []);
    const grupos = Estado.grupos().filter(g => vid === Perfis.GERAL || g.id === vid).map(g => ({
      ...g,
      perfis: !r ? g.perfis : !visDoRegistro.has(g.id) ? []
        : ehMaisNovo(g.id, r.data) ? g.perfis : g.perfis.filter(p => r.niveis[p.id] != null),
    })).filter(g => g.perfis.length);
    perfisDaJanela = grupos.flatMap(g => g.perfis);

    const linha = p => {
      const nivel = Math.round(r && r.niveis[p.id] != null ? r.niveis[p.id] : p.nivel);
      const controle = filhosNaJanela(p).length
        ? '<span class="dica media-pai">média dos subperfis</span>'
        : `<input type="range" min="0" max="20" step="1" value="${nivel}" aria-label="Nível de ${esc(p.nome)}">`;
      return `
        <div class="linha-nivel${p.paiId ? ' sub' : ''}" data-perfil="${esc(p.id)}">
          ${U.avatar(p, 'medio')}
          <span class="nome">${esc(p.nome)}</span>
          ${controle}
          <output></output>
          <small class="dica eventos-semana"></small>
        </div>`;
    };
    $('#niveis-registro').innerHTML = grupos.map(g =>
      (grupos.length > 1 ? `<h3 class="grupo-nivel">${esc(g.nome)}</h3>` : '') + g.perfis.map(linha).join('')).join('');

    atualizarNiveis();
    atualizarPeriodo();
    $('[data-excluir]', form).hidden = !r;
    janela.abrir();
  }

  function lerNiveis() {
    const niveis = {};
    U.$$('.linha-nivel', form).forEach(l => {
      const controle = $('input', l);
      if (controle) niveis[l.dataset.perfil] = Number(controle.value);
    });
    perfisDaJanela.forEach(p => {
      const filhos = filhosNaJanela(p);
      if (filhos.length) niveis[p.id] = U.umaCasa(U.media(filhos.map(f => niveis[f.id])));
    });
    return niveis;
  }

  function atualizarNiveis() {
    const niveis = lerNiveis();
    U.$$('.linha-nivel', form).forEach(l => { $('output', l).textContent = U.num(niveis[l.dataset.perfil]); });
  }

  // Mostra o período coberto e os eventos do diário que caíram nele
  function atualizarPeriodo() {
    const data = form.data.value;
    if (!U.ehData(data)) return;
    const de = U.somarDias(data, -6);
    $('#periodo-registro').textContent = `Vale para ${U.dataCurta(de)} a ${U.dataCurta(data)}.`;
    const antigas = visDaJanela().filter(v => !ehMaisNovo(v, data));
    $('#efeito-registro').textContent = !antigas.length
      ? 'Ao salvar, o nível atual dos perfis passa a ser o deste registro.'
      : antigas.length === visDaJanela().length
        ? 'Já existe um registro mais novo, então este entra no histórico sem mudar o nível atual dos perfis.'
        : `Já existe um registro mais novo em ${antigas.map(v => Estado.visualizacao(v).nome).join(', ')}. Ali o nível atual não muda.`;
    U.$$('.linha-nivel', form).forEach(l => {
      const eventos = TelaEventos.queAfetam(Estado.perfil(l.dataset.perfil), de, data);
      $('.eventos-semana', l).innerHTML = eventos.length
        ? 'Eventos da semana: ' + eventos.map(e => `${esc(e.titulo)} ${U.nivelInf(e.nivel)}`).join(', ') : '';
    });
  }
  $('#niveis-registro').addEventListener('input', atualizarNiveis);
  form.data.addEventListener('input', atualizarPeriodo);

  form.addEventListener('submit', e => {
    e.preventDefault();
    const data = form.data.value;
    const d = Estado.dados;
    const vis = visDaJanela();
    const niveis = lerNiveis();
    const nota = form.nota.value.trim();
    const notaMudou = !editando || nota !== editando.nota;

    const substituidos = d.registros.filter(r => r.data === data && vis.includes(r.visualizacaoId) && !emEdicao(r));
    const onde = vid === Perfis.GERAL
      ? ` em ${[...new Set(substituidos.map(r => Estado.visualizacao(r.visualizacaoId).nome))].join(', ')}` : '';
    if (substituidos.length && !confirm(`Já existe um registro de ${U.dataCurta(data)}${onde}. Substituir por este?`)) return;

    // Salva um registro para cada visualização (na Geral pode ser mais de uma)
    const atualizam = vis.filter(v => ehMaisNovo(v, data));
    const novos = vis.map(v => {
      const antes = editando && editando.partes.find(r => r.visualizacaoId === v);
      const doGrupo = perfisDaJanela.filter(p => p.visualizacaoId === v);
      return {
        id: antes ? antes.id : U.novoId(),
        visualizacaoId: v,
        data,
        nota: notaMudou || !antes ? nota : antes.nota,
        niveis: Object.fromEntries(doGrupo.map(p => [p.id, niveis[p.id]])),
      };
    });
    d.registros = [...d.registros.filter(r => !emEdicao(r) && !substituidos.includes(r)), ...novos];
    perfisDaJanela.forEach(({ id, visualizacaoId }) => {
      const p = Estado.perfil(id);
      if (atualizam.includes(visualizacaoId) && !Perfis.subperfis(d.perfis, id).length) p.nivel = Perfis.limitarNivel(niveis[id]);
    });
    const atualiza = atualizam.length > 0;
    if (!Estado.salvar()) return;
    mes = data.slice(0, 7);
    janela.fechar();
    App.renderizar();
    U.avisar(atualiza ? 'Registro salvo e níveis dos perfis atualizados.' : 'Registro salvo no histórico.');
  });

  $('[data-excluir]', form).addEventListener('click', () => {
    const nomes = editando.partes.map(r => Estado.visualizacao(r.visualizacaoId).nome);
    const onde = vid === Perfis.GERAL && nomes.length > 1 ? ` em todas as visualizações (${nomes.join(', ')})` : '';
    if (!confirm(`Excluir o registro de ${U.dataCurta(editando.data)}${onde}? O nível atual dos perfis não muda. Isso não pode ser desfeito.`)) return;
    Estado.dados.registros = Estado.dados.registros.filter(r => !emEdicao(r));
    if (!Estado.salvar()) return;
    janela.fechar();
    App.renderizar();
    U.avisar('Registro excluído.');
  });

  return { renderizar };
})();
