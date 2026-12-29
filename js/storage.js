/*
 * storage.js
 * Guarda e lê os dados do PFS no próprio aparelho (localStorage).
 * Também cuida do backup (.json) e de converter dados de versões anteriores.
 *
 * Formato dos dados:
 * {
 *   versao: 4,
 *   visualizacoes: [{ id, nome, descricao, criadoEm }],
 *   perfis:    [ ...ver perfis.js... ],
 *   eventos:   [{ id, data, titulo, descricao, importancia,
 *                 visualizacoes: [id], tags: [{ nome, nivel }],
 *                 perfis: [{ perfilId, nivel }] }],
 *   registros: [{ id, visualizacaoId, data, nota, niveis: { idDoPerfil: nivel } }],
 *   atualizadoEm
 * }
 */
const Armazenamento = (() => {
  const CHAVE = 'pfs-dados';
  const VERSAO = 4;

  const vazio = () => ({
    versao: VERSAO, visualizacoes: [], perfis: [], eventos: [], registros: [], atualizadoEm: null,
  });

  function carregar() {
    const texto = localStorage.getItem(CHAVE);
    if (!texto) return vazio();
    try {
      const bruto = JSON.parse(texto);
      const dados = normalizar(bruto);
      if ((bruto.versao || 1) < VERSAO) {
        // Guarda uma cópia do formato antigo antes de gravar no novo
        localStorage.setItem(`${CHAVE}-v${bruto.versao || 1}`, texto);
        localStorage.setItem(CHAVE, JSON.stringify(dados));
      }
      return dados;
    } catch (erro) {
      console.error('Não foi possível ler os dados salvos', erro);
      // Não perde o que estava lá: fica uma cópia para recuperar depois
      try { localStorage.setItem(CHAVE + '-com-erro', texto); } catch { /* sem espaço */ }
      return vazio();
    }
  }

  function salvar(dados) {
    const novo = { ...dados, atualizadoEm: new Date().toISOString() };
    localStorage.setItem(CHAVE, JSON.stringify(novo));
    dados.atualizadoEm = novo.atualizadoEm;
  }

  function apagarTudo() {
    Object.keys(localStorage).filter(c => c.startsWith(CHAVE)).forEach(c => localStorage.removeItem(c));
  }

  // Confere todos os campos e remove ligações que apontam para algo que não existe.
  function normalizar(bruto) {
    if (!bruto || typeof bruto !== 'object' || !Array.isArray(bruto.perfis)) {
      throw new Error('Este arquivo não parece ser um backup do PFS.');
    }
    if (Number(bruto.versao) > VERSAO) {
      throw new Error('Este backup é de uma versão mais nova do PFS. Atualize o site antes de carregar.');
    }
    const lista = v => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') : []);
    const agora = new Date().toISOString();

    const visualizacoes = lista(bruto.visualizacoes).filter(v => v.id !== Perfis.GERAL).map(v => ({
      id: String(v.id || U.novoId()),
      nome: String(v.nome || 'Sem nome').trim(),
      descricao: String(v.descricao || ''),
      criadoEm: v.criadoEm || agora,
    }));

    let perfis = lista(bruto.perfis).map(Perfis.normalizar);

    // Perfis sem visualização (versão 1) vão para uma chamada "Meus perfis"
    const existeVis = new Set([Perfis.GERAL, ...visualizacoes.map(v => v.id)]);
    const soltos = perfis.filter(p => !existeVis.has(p.visualizacaoId));
    if (soltos.length) {
      const v = { id: U.novoId(), nome: 'Meus perfis', descricao: 'Perfis criados na primeira versão do site.', criadoEm: agora };
      visualizacoes.push(v);
      soltos.forEach(p => { p.visualizacaoId = v.id; });
    }

    const porId = new Map(perfis.map(p => [p.id, p]));
    const paiOriginal = new Map(perfis.map(p => [p.id, p.paiId]));
    perfis = perfis.map(p => {
      const pai = porId.get(p.paiId);
      const paiOk = pai && pai !== p && !paiOriginal.get(pai.id) && pai.visualizacaoId === p.visualizacaoId;
      return {
        ...p,
        paiId: paiOk ? p.paiId : null,
        influencias: p.influencias.filter(i => {
          const alvo = porId.get(i.perfilId);
          return alvo && alvo !== p;
        }),
      };
    });

    const visIds = new Set([Perfis.GERAL, ...visualizacoes.map(v => v.id)]);
    const visDoPerfil = new Map(perfis.map(p => [p.id, p.visualizacaoId]));
    const eventos = lista(bruto.eventos).map(e => ({
      id: String(e.id || U.novoId()),
      data: U.ehData(e.data) ? e.data : U.hoje(),
      titulo: String(e.titulo || 'Sem título'),
      descricao: String(e.descricao || ''),
      importancia: ['pequena', 'media', 'grande'].includes(e.importancia) ? e.importancia : 'media',
      tags: lista(e.tags).filter(t => t.nome)
        .map(t => ({ nome: String(t.nome).trim(), nivel: Perfis.limitarInfluencia(t.nivel) })),
      // As marcadas pela pessoa mais as dos perfis impactados (antes só havia os perfis)
      visualizacoes: [...new Set([
        ...(Array.isArray(e.visualizacoes) ? e.visualizacoes : []).filter(v => visIds.has(v)),
        ...lista(e.perfis).map(x => visDoPerfil.get(x.perfilId)).filter(Boolean),
      ])],
      perfis: lista(e.perfis).filter(x => porId.has(x.perfilId))
        .map(x => ({ perfilId: x.perfilId, nivel: Perfis.limitarInfluencia(x.nivel) })),
    }));

    const registros = lista(bruto.registros)
      .filter(r => visIds.has(r.visualizacaoId) && U.ehData(r.data))
      .map(r => ({
        id: String(r.id || U.novoId()),
        visualizacaoId: r.visualizacaoId,
        data: r.data,
        nota: String(r.nota || ''),
        niveis: Object.fromEntries(Object.entries(r.niveis || {})
          .filter(([id, n]) => porId.has(id) && Number.isFinite(n))
          .map(([id, n]) => [id, Math.min(Perfis.MAX, Math.max(Perfis.MIN, n))])),
      }));

    return { versao: VERSAO, visualizacoes, perfis, eventos, registros, atualizadoEm: bruto.atualizadoEm || null };
  }

  // Baixa os dados como arquivo .json
  function exportar(dados) {
    const blob = new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pfs-backup-${U.hoje()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Lê um arquivo escolhido e devolve os dados conferidos (aceita também versões anteriores)
  async function importar(arquivo) {
    let bruto;
    try {
      bruto = JSON.parse(await arquivo.text());
    } catch {
      throw new Error('O arquivo não é um JSON válido.');
    }
    return normalizar(bruto);
  }

  const tamanhoKB = () => Math.round((localStorage.getItem(CHAVE) || '').length / 1024);

  return { carregar, salvar, apagarTudo, exportar, importar, tamanhoKB };
})();
