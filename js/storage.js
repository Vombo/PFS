/*
 * storage.js
 * Guarda e lê os dados do PFS no próprio aparelho (localStorage).
 * Também cuida do backup (.json) e de converter dados de versões anteriores.
 *
 * Formato dos dados:
 * {
 *   versao: 5,
 *   visualizacoes: [{ id, nome, descricao, criadoEm }],
 *   perfis:    [ ...ver perfis.js... ],
 *   eventos:   [{ id, data, titulo, descricao, importancia,
 *                 visualizacoes: [id], tags: [{ nome, nivel }],
 *                 perfis: [{ perfilId, nivel }] }],
 *   registros: [{ id, visualizacaoId, data, nota, niveis: { idDoPerfil: nivel } }],
 *   marcas: { 'perfis:ID': data e hora da última mudança },  // também dos excluídos
 *   atualizadoEm
 * }
 */
const Armazenamento = (() => {
  const CHAVE = 'pfs-dados';
  const VERSAO = 5;
  const TIPOS = ['visualizacoes', 'perfis', 'eventos', 'registros'];

  const vazio = () => ({
    versao: VERSAO, visualizacoes: [], perfis: [], eventos: [], registros: [], marcas: {}, atualizadoEm: null,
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

  // Texto igual para objetos iguais, mesmo com os campos em outra ordem
  const canonico = v => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

  // Anota a hora em cada item que mudou desde a última gravação. É assim que a
  // sincronização sabe qual aparelho tem a versão mais nova de cada item.
  function carimbar(dados) {
    let antes = vazio();
    try { antes = { ...antes, ...JSON.parse(localStorage.getItem(CHAVE)) }; } catch { /* começa do zero */ }
    const marcas = { ...antes.marcas, ...dados.marcas };
    TIPOS.forEach(tipo => {
      const velhos = new Map(antes[tipo].map(x => [x.id, canonico(x)]));
      const mudou = id => {
        const chave = `${tipo}:${id}`;
        const ultima = Date.parse(marcas[chave]) || 0; // nunca volta no tempo, mesmo com o relógio errado
        marcas[chave] = new Date(Math.max(Date.now(), ultima + 1)).toISOString();
      };
      dados[tipo].forEach(x => { if (velhos.get(x.id) !== canonico(x)) mudou(x.id); velhos.delete(x.id); });
      velhos.forEach((_, id) => mudou(id)); // os que sobraram foram excluídos
    });
    dados.marcas = marcas;
  }

  // Junta os dados de dois aparelhos: de cada item fica a mudança mais recente,
  // inclusive exclusões. O resultado é o mesmo nos dois lados.
  function mesclar(aqui, la) {
    const junto = { versao: VERSAO, marcas: { ...la.marcas } };
    Object.entries(aqui.marcas).forEach(([k, m]) => { if (!(junto.marcas[k] > m)) junto.marcas[k] = m; });
    const resumo = { novos: 0, alterados: 0, removidos: 0 };

    TIPOS.forEach(tipo => {
      const daqui = new Map(aqui[tipo].map(x => [x.id, x]));
      const dela = new Map(la[tipo].map(x => [x.id, x]));
      junto[tipo] = [...new Set([...daqui.keys(), ...dela.keys()])].map(id => {
        const a = daqui.get(id);
        const b = dela.get(id);
        const hora = (dados, x) => dados.marcas[`${tipo}:${id}`] || (x && x.atualizadoEm) || '';
        const ha = hora(aqui, a);
        const hb = hora(la, b);
        if (ha !== hb) return ha > hb ? a : b;
        if (!a || !b) return a || b;
        // Sem como saber pelo item: vale o aparelho alterado por último
        const [ta, tb] = [canonico(a), canonico(b)];
        const [da, db] = [aqui.atualizadoEm || '', la.atualizadoEm || ''];
        return ta === tb || da > db || (da === db && ta > tb) ? a : b;
      }).filter(Boolean);
    });
    // Perfil que perdeu a visualização (excluída no outro aparelho) fica na Geral
    const vis = new Set(junto.visualizacoes.map(v => v.id));
    junto.perfis = junto.perfis.map(p => (vis.has(p.visualizacaoId) ? p : { ...p, visualizacaoId: Perfis.GERAL }));
    junto.atualizadoEm = [aqui.atualizadoEm || '', la.atualizadoEm || ''].sort()[1] || null;

    const dados = normalizar(junto);
    TIPOS.forEach(tipo => {
      const daqui = new Map(aqui[tipo].map(x => [x.id, canonico(x)]));
      dados[tipo].forEach(x => {
        if (!daqui.has(x.id)) resumo.novos++;
        else if (daqui.get(x.id) !== canonico(x)) resumo.alterados++;
        daqui.delete(x.id);
      });
      resumo.removidos += daqui.size;
    });
    return { dados, resumo };
  }

  // carimbar: false grava sem marcar como mudança (sincronização e backup carregado)
  function salvar(dados, opcoes = {}) {
    if (opcoes.carimbar === false) {
      localStorage.setItem(CHAVE, JSON.stringify(dados));
      return;
    }
    carimbar(dados);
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
      throw new Error('Estes dados são de uma versão mais nova do PFS. Atualize o site e tente de novo.');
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

    const marcas = Object.fromEntries(Object.entries(bruto.marcas || {})
      .filter(([, m]) => typeof m === 'string' && !Number.isNaN(Date.parse(m))));

    return { versao: VERSAO, visualizacoes, perfis, eventos, registros, marcas, atualizadoEm: bruto.atualizadoEm || null };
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

  return { carregar, salvar, normalizar, mesclar, apagarTudo, exportar, importar, tamanhoKB };
})();
