/*
 * tela-config.js
 * A aba Configuração. As opções ficam em config.js; cada mudança vale na hora.
 */
const TelaConfig = (() => {
  const { $, $$ } = U;
  const LISTAS = ['perfis', 'eventos', 'visualizacoes', 'tags'];

  // Botões de escolha única (radio com aparência de botão)
  const escolhas = (nome, opcoes, atual, extra = () => '') => Object.entries(opcoes).map(([v, texto]) => `
    <label class="escolha"><input type="radio" name="${nome}" value="${v}"${v === atual ? ' checked' : ''}>${extra(v)}<span>${texto}</span></label>`).join('');

  function renderizar() {
    const c = Config.atual;
    Sincronizar.mostrarUltima();
    $('#config-modo').innerHTML = escolhas('modo', Config.MODOS, c.modo);
    $('#config-esquema').innerHTML = escolhas('esquema', Config.ESQUEMAS, c.esquema,
      v => `<i class="amostra" data-esquema="${v}"></i>`);
    LISTAS.forEach(l => {
      $(`#config-${l}-exibicao`).innerHTML = escolhas(`${l}-exibicao`, Config.EXIBICOES, c[l].exibicao);
      $(`#config-${l}-ordem`).innerHTML = Object.entries(Config.ORDENS[l])
        .map(([v, texto]) => `<option value="${v}"${v === c[l].ordem ? ' selected' : ''}>${texto}</option>`).join('');
    });
  }

  $('#tela-config').addEventListener('change', e => {
    const { name, value } = e.target;
    if (!name) return;
    const [lista, campo] = name.split('-');
    const salvou = Config.mudar(campo ? { [lista]: { [campo]: value } } : { [name]: value });
    if (!salvou) U.avisar('A mudança vale agora, mas não coube no espaço do navegador e vai se perder ao fechar.');
  });

  $('#btn-restaurar-config').addEventListener('click', () => {
    Config.restaurar();
    renderizar();
    U.avisar('Configuração padrão restaurada.');
  });

  return { renderizar };
})();
