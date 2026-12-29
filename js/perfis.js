/*
 * perfis.js
 * Regras do sistema PFS para os perfis (sem nada de tela aqui).
 *
 * Um perfil:
 * {
 *   id, visualizacaoId ("geral" se não for de nenhuma outra), paiId (null se não for subperfil),
 *   nome, cor, icone (imagem pequena em texto "data:image/..." ou null),
 *   nivel (0 a 20), ideal (0 a 20, padrão 10),
 *   visao, caracteristicas [texto],
 *   atividades: { favoraveis [texto], desfavoraveis [texto] },
 *   pensamentos [texto],
 *   exemplos: { hiper [texto], desvalor [texto], antigos [texto] },
 *   influencias [{ perfilId, nivel (-20 a 20) }],   // deste perfil SOBRE os outros
 *   tags [{ nome, grau }],
 *   criadoEm, atualizadoEm
 * }
 */
const Perfis = (() => {
  const GERAL = 'geral'; // id fixo da visualização que mostra todos os perfis
  const MIN = 0;
  const MAX = 20;
  const EQUILIBRIO = 10;
  const TOLERANCIA = 2; // distância do ideal ainda considerada equilíbrio

  // Cores sugeridas para perfis novos, em ordem fácil de distinguir nos gráficos
  const CORES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

  function limitar(n, min, max, padrao) {
    const v = n === null || n === '' ? NaN : Number(n);
    if (!Number.isFinite(v)) return padrao;
    return Math.min(max, Math.max(min, Math.round(v)));
  }
  const limitarNivel = n => limitar(n, MIN, MAX, EQUILIBRIO);
  const limitarInfluencia = n => limitar(n, -MAX, MAX, 0);

  function listaTexto(v) {
    if (!Array.isArray(v)) return [];
    return v.map(x => String(x).trim()).filter(Boolean);
  }

  const iconeValido = v =>
    typeof v === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v);

  function normalizar(p) {
    const agora = new Date().toISOString();
    const ativ = p.atividades || {};
    const ex = p.exemplos || {};
    return {
      id: String(p.id || U.novoId()),
      visualizacaoId: p.visualizacaoId ? String(p.visualizacaoId) : null,
      paiId: p.paiId ? String(p.paiId) : null,
      nome: String(p.nome || 'Sem nome').trim(),
      cor: /^#[0-9a-f]{6}$/i.test(p.cor) ? p.cor : CORES[0],
      icone: iconeValido(p.icone) ? p.icone : null,
      nivel: limitarNivel(p.nivel),
      ideal: limitarNivel(p.ideal),
      visao: String(p.visao || ''),
      caracteristicas: listaTexto(p.caracteristicas),
      atividades: {
        favoraveis: listaTexto(ativ.favoraveis),
        desfavoraveis: listaTexto(ativ.desfavoraveis),
      },
      pensamentos: listaTexto(p.pensamentos),
      exemplos: {
        hiper: listaTexto(ex.hiper),
        desvalor: listaTexto(ex.desvalor),
        // Na versão 1 os exemplos eram uma lista só; ficam aqui até serem separados
        antigos: listaTexto(Array.isArray(ex) ? ex : ex.antigos),
      },
      influencias: (Array.isArray(p.influencias) ? p.influencias : [])
        .filter(i => i && i.perfilId)
        .map(i => ({ perfilId: String(i.perfilId), nivel: limitarInfluencia(i.nivel) })),
      tags: (Array.isArray(p.tags) ? p.tags : [])
        .filter(t => t && t.nome)
        .map(t => ({
          nome: String(t.nome).trim(),
          grau: t.grau == null || !Number.isFinite(Number(t.grau)) ? null : Number(t.grau),
        })),
      criadoEm: p.criadoEm || agora,
      atualizadoEm: p.atualizadoEm || agora,
    };
  }

  const subperfis = (lista, id) => lista.filter(p => p.paiId === id);

  // Perfis principais em ordem alfabética, cada um seguido dos seus subperfis
  function emOrdem(lista) {
    return lista.filter(p => !p.paiId).sort(U.porNome)
      .flatMap(p => [p, ...subperfis(lista, p.id).sort(U.porNome)]);
  }

  // Nível efetivo: se tem subperfis, é a média simples deles (como no documento).
  function nivelEfetivo(lista, perfil) {
    const filhos = subperfis(lista, perfil.id);
    if (!filhos.length) return perfil.nivel;
    return U.umaCasa(U.media(filhos.map(f => f.nivel)));
  }

  // Compara o nível com o ideal do perfil
  function estado(nivel, ideal) {
    const diff = nivel - ideal;
    if (diff < -TOLERANCIA) return { chave: 'baixo', texto: 'Desvalorizado' };
    if (diff > TOLERANCIA) return { chave: 'alto', texto: 'Hipervalorizado' };
    return { chave: 'ok', texto: 'Em equilíbrio' };
  }

  // Sugere a cor menos usada na visualização
  function proximaCor(lista) {
    const usos = c => lista.filter(p => p.cor.toLowerCase() === c).length;
    return CORES.reduce((melhor, c) => (usos(c) < usos(melhor) ? c : melhor));
  }

  // "Social - 3, Saúde" -> [{nome:'Social', grau:3}, {nome:'Saúde', grau:null}]
  function lerTags(texto) {
    return String(texto || '')
      .split(',')
      .map(t => t.trim())
      .filter(Boolean)
      .map(t => {
        const m = t.match(/^(.+?)\s*-\s*(-?\d+(?:\.\d+)?)$/);
        return m ? { nome: m[1].trim(), grau: Number(m[2]) } : { nome: t, grau: null };
      });
  }
  const tagsParaTexto = tags => tags.map(t => (t.grau == null ? t.nome : `${t.nome} - ${t.grau}`)).join(', ');

  return {
    GERAL, MIN, MAX, EQUILIBRIO, normalizar, limitarNivel, limitarInfluencia,
    subperfis, emOrdem, nivelEfetivo, estado, proximaCor,
    lerTags, tagsParaTexto,
  };
})();
