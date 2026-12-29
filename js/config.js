/*
 * config.js
 * Preferências de aparência deste aparelho. Carrega antes da página para
 * a tela já abrir com as cores certas. A tela fica em tela-config.js.
 *
 * Para criar um esquema de cores novo: adicione aqui em ESQUEMAS e copie
 * um dos blocos "[data-esquema=...]" do css/style.css com as suas cores.
 */
const Config = (() => {
  const CHAVE = 'pfs-config';

  const MODOS = { auto: 'Igual ao aparelho', claro: 'Claro', escuro: 'Escuro' };
  const ESQUEMAS = {
    indigo: 'Índigo', oceano: 'Oceano', floresta: 'Floresta',
    terracota: 'Terracota', ameixa: 'Ameixa', grafite: 'Grafite',
  };
  const EXIBICOES = { grade: 'Em grade', linha: 'Em linha' };
  // Opções de ordem de cada lista; a primeira é a padrão
  const ORDENS = {
    perfis: {
      nome: 'Nome (A a Z)', maior: 'Maior nível primeiro', menor: 'Menor nível primeiro',
      distante: 'Mais longe do ideal primeiro', novos: 'Criados por último primeiro', antigos: 'Criados primeiro',
    },
    eventos: {
      recentes: 'Mais recentes primeiro', antigos: 'Mais antigos primeiro',
      importancia: 'Mais importantes primeiro', impacto: 'Maior influência primeiro',
    },
    tags: { usadas: 'Mais usadas primeiro', nome: 'Nome (A a Z)', impacto: 'Maior influência nos eventos primeiro' },
    visualizacoes: {
      nome: 'Nome (A a Z)', perfis: 'Com mais perfis primeiro',
      novos: 'Criadas por último primeiro', antigos: 'Criadas primeiro',
    },
  };
  const PADRAO = {
    modo: 'auto', esquema: 'indigo', menu: true,
    perfis: { ordem: 'nome', exibicao: 'grade' },
    eventos: { ordem: 'recentes', exibicao: 'linha' },
    visualizacoes: { ordem: 'nome', exibicao: 'grade' },
    tags: { ordem: 'usadas', exibicao: 'grade' },
  };

  const escolha = (valor, opcoes, padrao) => (Object.hasOwn(opcoes, valor) ? valor : padrao);
  function normalizar(c) {
    const b = c && typeof c === 'object' ? c : {};
    const lista = nome => ({
      ordem: escolha((b[nome] || {}).ordem, ORDENS[nome], PADRAO[nome].ordem),
      exibicao: escolha((b[nome] || {}).exibicao, EXIBICOES, PADRAO[nome].exibicao),
    });
    return {
      modo: escolha(b.modo, MODOS, PADRAO.modo),
      esquema: escolha(b.esquema, ESQUEMAS, PADRAO.esquema),
      menu: b.menu !== false,
      perfis: lista('perfis'), eventos: lista('eventos'), visualizacoes: lista('visualizacoes'),
      tags: lista('tags'),
    };
  }

  let atual;
  function carregar() {
    let salvo = null;
    try { salvo = JSON.parse(localStorage.getItem(CHAVE)); } catch { /* usa o padrão */ }
    atual = normalizar(salvo);
    aplicar();
  }

  const sistemaEscuro = window.matchMedia('(prefers-color-scheme: dark)');
  function aplicar() {
    const raiz = document.documentElement;
    const escuro = atual.modo === 'escuro' || (atual.modo === 'auto' && sistemaEscuro.matches);
    raiz.dataset.modo = escuro ? 'escuro' : 'claro';
    raiz.dataset.esquema = atual.esquema;
  }
  sistemaEscuro.addEventListener('change', aplicar);

  // mudar({ modo: 'escuro' }) ou mudar({ perfis: { ordem: 'maior' } })
  function mudar(parte) {
    const novo = { ...atual };
    Object.entries(parte).forEach(([k, v]) => { novo[k] = typeof v === 'object' ? { ...atual[k], ...v } : v; });
    atual = normalizar(novo);
    aplicar();
    try { localStorage.setItem(CHAVE, JSON.stringify(atual)); } catch { return false; }
    return true;
  }
  const restaurar = () => mudar({ ...PADRAO, menu: atual.menu });

  carregar();
  return { MODOS, ESQUEMAS, EXIBICOES, ORDENS, carregar, mudar, restaurar, get atual() { return atual; } };
})();
