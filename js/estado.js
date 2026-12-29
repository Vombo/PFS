/*
 * estado.js
 * Os dados que estão abertos agora. Todas as telas leem daqui.
 */
const Estado = {
  dados: Armazenamento.carregar(),

  // Salva no aparelho. Se não couber, desfaz a mudança e devolve false.
  salvar(opcoes) {
    try {
      Armazenamento.salvar(this.dados, opcoes);
      return true;
    } catch (erro) {
      console.error(erro);
      this.dados = Armazenamento.carregar();
      U.avisar('Não foi possível salvar: o espaço do navegador está cheio. Remova alguns ícones e tente de novo.');
      return false;
    }
  },

  // A Geral existe sempre, não é salva nos dados e não pode ser editada nem excluída.
  geral: {
    id: Perfis.GERAL,
    nome: 'Geral',
    descricao: 'Todos os seus perfis, de todas as visualizações, em um só lugar.',
  },

  visualizacao(id) {
    return id === Perfis.GERAL ? this.geral : this.dados.visualizacoes.find(v => v.id === id);
  },
  perfil(id) { return this.dados.perfis.find(p => p.id === id); },
  // Perfis que aparecem na visualização (na Geral, todos)
  perfisDe(vid) { return vid === Perfis.GERAL ? this.dados.perfis : this.perfisSoDe(vid); },
  // Perfis que pertencem a ela (na Geral, só os que não são de nenhuma outra)
  perfisSoDe(vid) { return this.dados.perfis.filter(p => p.visualizacaoId === vid); },
  // Perfis agrupados pela visualização a que pertencem, para listas de escolha
  grupos() {
    return [...[...this.dados.visualizacoes].sort(U.porNome), this.geral]
      .map(v => ({ id: v.id, nome: v.id === Perfis.GERAL ? 'Só na Geral' : v.nome, perfis: Perfis.emOrdem(this.perfisSoDe(v.id)) }))
      .filter(g => g.perfis.length);
  },
  // Nome do perfil; se houver outro igual na lista, junta o nome da visualização
  rotulo(p, lista) {
    return lista.some(x => x !== p && x.nome.toLowerCase() === p.nome.toLowerCase() && x.visualizacaoId !== p.visualizacaoId)
      ? `${p.nome} (${this.visualizacao(p.visualizacaoId).nome})` : p.nome;
  },

  // Registros do mais novo para o mais antigo. Cada registro salvo pertence a uma
  // visualização; na Geral, os da mesma data aparecem juntos como um só.
  // "partes" são os registros salvos que formam cada item.
  registrosDe(vid) {
    const geral = vid === Perfis.GERAL;
    const itens = new Map();
    this.dados.registros.filter(r => geral || r.visualizacaoId === vid).forEach(r => {
      const chave = geral ? r.data : r.id;
      const item = itens.get(chave) || { id: chave, data: r.data, partes: [], niveis: {} };
      item.partes.push(r);
      Object.assign(item.niveis, r.niveis);
      item.nota = [...new Set(item.partes.map(x => x.nota).filter(Boolean))].join('\n');
      itens.set(chave, item);
    });
    return [...itens.values()].sort((a, b) => b.data.localeCompare(a.data));
  },

  // Leva perfis para outra visualização junto com o histórico deles
  mudarVisualizacao(ids, nova) {
    const d = this.dados;
    d.perfis.forEach(p => { if (ids.includes(p.id)) p.visualizacaoId = nova; });
    d.eventos.forEach(e => {
      if (e.perfis.some(x => ids.includes(x.perfilId)) && !e.visualizacoes.includes(nova)) e.visualizacoes.push(nova);
    });
    d.registros.filter(r => r.visualizacaoId !== nova && ids.some(id => id in r.niveis)).forEach(r => {
      let destino = d.registros.find(x => x.visualizacaoId === nova && x.data === r.data);
      if (!destino) {
        destino = { id: U.novoId(), visualizacaoId: nova, data: r.data, nota: r.nota, niveis: {} };
        d.registros.push(destino);
      }
      ids.filter(id => id in r.niveis).forEach(id => { destino.niveis[id] = r.niveis[id]; delete r.niveis[id]; });
    });
    d.registros = d.registros.filter(r => Object.keys(r.niveis).length);
  },

  // Exclui perfis e tudo que aponta para eles (influências, eventos e registros)
  excluirPerfis(ids) {
    const fora = new Set(ids);
    const d = this.dados;
    d.perfis = d.perfis.filter(p => !fora.has(p.id));
    d.perfis.forEach(p => { p.influencias = p.influencias.filter(i => !fora.has(i.perfilId)); });
    d.eventos.forEach(e => { e.perfis = e.perfis.filter(x => !fora.has(x.perfilId)); });
    d.registros.forEach(r => ids.forEach(id => delete r.niveis[id]));
  },
};
