/*
 * app.js
 * Navegação entre telas, backup e instalação do PWA.
 *
 * Endereços usados (depois do #):
 *   #/                      lista de visualizações
 *   #/v/ID/perfis           dentro de uma visualização (perfis, grafico, historico ou eventos)
 *   #/tags                  todas as tags; #/tags/NOME abre uma
 *   #/eventos   #/dados   #/config   #/sobre
 *   #/parear/CODIGO         link do QR Code de sincronização
 */
const VERSAO_SITE = '2.4';

// Links da aba Sobre. Cole o endereço entre as aspas; vazio aparece como "em breve".
const LINKS = {
  site: 'https://github.com/Vombo/PFS',
  referencia: '',
};

const App = (() => {
  const { $, $$ } = U;
  const PARTES = { perfis: TelaPerfis, grafico: TelaGrafico, historico: TelaHistorico, eventos: TelaEventos.daVisualizacao };
  let vidAtual = null;

  // ---------- Menu lateral ----------
  // No computador ele empurra o conteúdo e a escolha fica salva.
  // No celular ele abre por cima e fecha ao escolher uma opção.
  const telaPequena = window.matchMedia('(max-width: 860px)');
  const btnMenu = $('#btn-menu');
  function mostrarMenu(aberto) {
    document.body.classList.toggle('menu-aberto', aberto);
    btnMenu.setAttribute('aria-expanded', aberto);
    btnMenu.setAttribute('aria-label', aberto ? 'Ocultar menu' : 'Mostrar menu');
    $('main').inert = aberto && telaPequena.matches;
  }
  function gaveta(aberta) { if (telaPequena.matches) mostrarMenu(aberta); }
  function menuInicial() { mostrarMenu(!telaPequena.matches && Config.atual.menu); }
  btnMenu.addEventListener('click', () => {
    const abrir = !document.body.classList.contains('menu-aberto');
    mostrarMenu(abrir);
    if (telaPequena.matches) return;
    Config.mudar({ menu: abrir });
    if (vidAtual) renderizar(); // os gráficos dependem da largura
  });
  $('#fundo-menu').addEventListener('click', () => gaveta(false));
  $('#menu').addEventListener('click', e => { if (e.target.closest('a')) gaveta(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && telaPequena.matches && document.body.classList.contains('menu-aberto')) {
      gaveta(false);
      btnMenu.focus();
    }
  });
  telaPequena.addEventListener('change', menuInicial);

  // ---------- Navegação ----------
  function renderizar() {
    U.esconderDica();
    let [secao, id, parteUrl] = location.hash.replace(/^#\/?/, '').split('/');
    if (secao === 'parear') {
      // Tira o código da barra de endereço e do histórico, porque ele é secreto
      history.replaceState(null, '', '#/config');
      setTimeout(() => Sincronizar.abrirLink(id || ''));
      secao = 'config';
    }
    let vis = null;
    if (secao === 'v') {
      try { vis = Estado.visualizacao(decodeURIComponent(id || '')); } catch { /* endereço inválido */ }
    }
    const tela = vis ? 'vis' : ['eventos', 'tags', 'dados', 'config', 'sobre'].includes(secao) ? secao : 'visualizacoes';
    vidAtual = vis ? vis.id : null;

    $$('.tela').forEach(s => s.classList.toggle('ativa', s.id === 'tela-' + tela));
    $$('.aba').forEach(a => {
      const ativa = a.dataset.aba === (vis ? 'visualizacoes' : tela);
      a.classList.toggle('ativa', ativa);
      if (ativa) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });

    if (vis) {
      const parte = PARTES[parteUrl] ? parteUrl : 'perfis';
      $('#btn-editar-vis').hidden = vis.id === Perfis.GERAL;
      $('#vis-nome').textContent = vis.nome;
      $('#vis-descricao').textContent = vis.descricao;
      $('#vis-descricao').hidden = !vis.descricao;
      $$('.subabas a').forEach(a => {
        a.href = `#/v/${encodeURIComponent(vis.id)}/${a.dataset.parte}`;
        a.classList.toggle('ativa', a.dataset.parte === parte);
      });
      $$('.parte').forEach(p => p.classList.toggle('ativa', p.id === 'parte-' + parte));
      PARTES[parte].renderizar(vis.id);
    } else if (tela === 'eventos') TelaEventos.renderizar();
    else if (tela === 'tags') {
      let tag = '';
      try { tag = decodeURIComponent(id || ''); } catch { /* endereço inválido */ }
      TelaTags.renderizar(tag);
    } else if (tela === 'dados') renderizarDados();
    else if (tela === 'config') TelaConfig.renderizar();
    else if (tela === 'sobre') renderizarSobre();
    else TelaVisualizacoes.renderizar();
  }

  window.addEventListener('hashchange', () => {
    gaveta(false);
    $$('dialog[open]').forEach(d => d.close());
    renderizar();
    window.scrollTo(0, 0);
  });
  $('#btn-editar-vis').addEventListener('click', () => TelaVisualizacoes.abrir(vidAtual));

  // Os gráficos são desenhados na largura da tela, então refaz ao girar o celular
  let larguraAntes = window.innerWidth;
  let espera;
  window.addEventListener('resize', () => {
    if (window.innerWidth === larguraAntes) return;
    larguraAntes = window.innerWidth;
    clearTimeout(espera);
    espera = setTimeout(renderizar, 150);
  });
  document.addEventListener('scroll', U.esconderDica, { passive: true });

  // Se o site estiver aberto em outra aba e algo mudar lá, atualiza aqui também
  window.addEventListener('storage', () => {
    Config.carregar();
    Estado.dados = Armazenamento.carregar();
    if (!$('dialog[open]')) renderizar();
  });

  // ---------- Sobre ----------
  function renderizarSobre() {
    $('#sobre-versao').textContent = VERSAO_SITE;
    $$('[data-link]').forEach(el => {
      const endereco = LINKS[el.dataset.link];
      el.innerHTML = endereco
        ? `<a href="${U.esc(endereco)}" target="_blank" rel="noopener">${U.esc(endereco.replace(/^https?:\/\//, ''))}</a>`
        : 'GitHub (em breve)';
    });
  }

  // ---------- Dados: backup ----------
  function renderizarDados() {
    const d = Estado.dados;
    const quando = d.atualizadoEm ? new Date(d.atualizadoEm).toLocaleString('pt-BR') : 'nenhuma ainda';
    $('#info-armazenamento').textContent = [
      U.plural(d.visualizacoes.length, 'visualização', 'visualizações'),
      U.plural(d.perfis.length, 'perfil', 'perfis'),
      U.plural(d.eventos.length, 'evento', 'eventos'),
      U.plural(d.registros.length, 'registro', 'registros'),
      `${Armazenamento.tamanhoKB()} KB de cerca de 5.000 KB`,
      `última alteração: ${quando}`,
    ].join(' · ');
  }

  $('#btn-exportar').addEventListener('click', () => {
    Armazenamento.exportar(Estado.dados);
    U.avisar('Backup baixado.');
  });

  $('#input-importar').addEventListener('change', async e => {
    const arquivo = e.target.files[0];
    e.target.value = '';
    if (!arquivo) return;
    let novos;
    try {
      novos = await Armazenamento.importar(arquivo);
    } catch (erro) {
      U.avisar(erro.message);
      return;
    }
    const conta = d => [
      U.plural(d.perfis.length, 'perfil', 'perfis'), U.plural(d.eventos.length, 'evento', 'eventos'),
      U.plural(d.registros.length, 'registro', 'registros')].join(', ');
    if (!confirm(`O arquivo tem ${conta(novos)}.\n\nEle vai substituir o que está neste aparelho (${conta(Estado.dados)}). Continuar?`)) return;
    Estado.dados = novos;
    if (Estado.salvar({ carimbar: false })) U.avisar('Backup carregado.');
    renderizar();
  });

  $('#btn-apagar-tudo').addEventListener('click', () => {
    if (!confirm('Apagar todos os dados do PFS deste aparelho? Isso não pode ser desfeito.')) return;
    Armazenamento.apagarTudo();
    Estado.dados = Armazenamento.carregar();
    renderizar();
    U.avisar('Dados apagados.');
  });

  // ---------- PWA: instalação e modo offline ----------
  let pedidoInstalacao = null;
  const ehIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const instalado = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  $('#dica-instalar').textContent = instalado ? 'O aplicativo já está instalado.'
    : location.protocol === 'file:' ? 'Disponível só quando o site estiver publicado na internet.'
      : ehIOS ? 'No iPhone ou iPad, toque em Compartilhar e depois em "Adicionar à Tela de Início".'
        : 'Coloca o PFS na tela inicial, sem precisar de internet. Se o botão não ativar, procure "Instalar app" no menu do navegador.';

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    pedidoInstalacao = e;
    $('#btn-instalar').disabled = false;
  });
  $('#btn-instalar').addEventListener('click', async () => {
    if (!pedidoInstalacao) return;
    pedidoInstalacao.prompt();
    await pedidoInstalacao.userChoice;
    pedidoInstalacao = null;
    $('#btn-instalar').disabled = true;
  });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(erro => console.warn('Service worker não registrado', erro));
  }
  // Pede ao navegador para não apagar os dados sozinho
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  menuInicial();
  return { renderizar, vid: () => vidAtual };
})();

App.renderizar();
