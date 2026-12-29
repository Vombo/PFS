/*
 * tela-grafico.js
 * Desenha os perfis como círculos ligados pelas influências (em SVG).
 * As posições são calculadas por uma simulação simples: todos os círculos
 * se repelem e as ligações funcionam como molas que os aproximam.
 */
const TelaGrafico = (() => {
  const { $, $$, esc } = U;
  const area = $('#grafico-influencia');
  const RAIO = 28;
  const RAIO_SUB = 20;

  let vid = null;
  let nos = [];      // { id, p, x, y, r }
  let ligacoes = []; // { de, para, nivel }
  let largura = 0;
  let altura = 0;
  let foco = null;   // perfil tocado

  function renderizar(novoVid) {
    if (novoVid !== vid) { foco = null; nos = []; }
    vid = novoVid;
    const perfis = Perfis.emOrdem(Estado.perfisDe(vid));
    const vazio = $('#vazio-grafico');
    vazio.hidden = perfis.length > 0;
    vazio.textContent = 'Adicione perfis para vê-los conectados aqui.';
    $('#area-grafico').hidden = !perfis.length;
    if (!perfis.length) return;

    const novaLargura = area.clientWidth;
    const antigas = new Map(nos.map(n => [n.id, n]));
    const mudou = novaLargura !== largura || perfis.length !== nos.length || perfis.some(p => !antigas.has(p.id));
    largura = novaLargura;
    altura = Math.round(Math.min(900, Math.max(400, perfis.length * 24000 / largura)));

    // Mantém a posição de quem já estava na tela; só recalcula se algo mudou
    nos = perfis.map((p, i) => {
      const ang = (i / perfis.length) * 2 * Math.PI - Math.PI / 2;
      const antes = !mudou && antigas.get(p.id);
      return {
        id: p.id, p, r: p.paiId ? RAIO_SUB : RAIO,
        x: antes ? antes.x : largura / 2 + Math.cos(ang) * largura * 0.32,
        y: antes ? antes.y : altura / 2 + Math.sin(ang) * altura * 0.32,
      };
    });
    const no = new Map(nos.map(n => [n.id, n]));
    ligacoes = perfis.flatMap(p => p.influencias.filter(i => i.nivel !== 0 && no.has(i.perfilId))
      .map(i => ({ de: no.get(p.id), para: no.get(i.perfilId), nivel: i.nivel })));
    if (mudou) melhorArranjo(no);
    if (foco && !no.has(foco)) foco = null;
    desenhar();
    tabela();
  }

  const prender = n => {
    const margem = Math.max(n.r + 4, 48); // espaço para o nome embaixo
    n.x = Math.min(largura - margem, Math.max(margem, n.x));
    n.y = Math.min(altura - n.r - 28, Math.max(n.r + 10, n.y));
  };

  // Testa algumas ordens iniciais e fica com o desenho menos embolado
  function melhorArranjo(no) {
    const inicio = nos.map(n => [n.x, n.y]);
    const total = nos.length;
    let melhor = null;
    for (let t = 0; t < 14; t++) {
      // A cada tentativa, os perfis trocam de lugar no círculo inicial
      nos.forEach((n, i) => { [n.x, n.y] = inicio[t < 7 ? (i * (t + 1) + t) % total : (total * 7 - i * (t - 6)) % total]; n.x += i * 0.7; });
      organizar(no);
      const nota = embolado();
      if (!melhor || nota < melhor.nota) melhor = { nota, pos: nos.map(n => [n.x, n.y]) };
      if (nota === 0) break;
    }
    nos.forEach((n, i) => { [n.x, n.y] = melhor.pos[i]; });
  }

  // Conta linhas que se cruzam e linhas que passam por cima de outro perfil
  function embolado() {
    let nota = 0;
    const elos = ligacoes.map(l => ({ ...l, c: curva(l) }));
    elos.forEach((a, i) => {
      nos.forEach(n => {
        if (n === a.de || n === a.para) return;
        if ([0.2, 0.35, 0.5, 0.65, 0.8].some(t => Math.hypot(a.c.em(t)[0] - n.x, a.c.em(t)[1] - n.y - 8) < n.r + 16)) nota += 5;
      });
      elos.slice(i + 1).forEach(b => {
        if ([a.de, a.para].includes(b.de) || [a.de, a.para].includes(b.para)) return;
        if (cruzam(a.de, a.para, b.de, b.para)) nota += 1;
      });
    });
    return nota;
  }
  function cruzam(a, b, c, d) {
    const lado = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    return lado(a, b, c) * lado(a, b, d) < 0 && lado(c, d, a) * lado(c, d, b) < 0;
  }

  function organizar(no) {
    // Distância ideal conforme o espaço que cada perfil tem na tela
    const passoIdeal = Math.min(230, Math.max(120, Math.sqrt(largura * altura / nos.length) * 0.85));
    const molas = [
      ...ligacoes.map(l => [l.de, l.para, passoIdeal]),
      ...nos.filter(n => n.p.paiId).map(n => [n, no.get(n.p.paiId), passoIdeal * 0.65]),
    ];
    const repulsao = (largura * altura) / nos.length * 0.8;
    for (let passo = 0; passo < 400; passo++) {
      const calor = 1 - passo / 400;
      nos.forEach(n => { n.fx = (largura / 2 - n.x) * 0.006 * Math.min(2, altura / largura + 0.6); n.fy = (altura / 2 - n.y) * 0.012; });
      for (let i = 0; i < nos.length; i++) {
        for (let j = i + 1; j < nos.length; j++) {
          const a = nos[i]; const b = nos[j];
          const dx = a.x - b.x || 0.1; const dy = a.y - b.y || 0.1;
          const d2 = Math.max(100, dx * dx + dy * dy);
          const f = repulsao / d2;
          const d = Math.sqrt(d2);
          a.fx += dx / d * f; a.fy += dy / d * f;
          b.fx -= dx / d * f; b.fy -= dy / d * f;
        }
      }
      molas.forEach(([a, b, ideal]) => {
        const dx = b.x - a.x; const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const f = (d - ideal) * 0.03;
        a.fx += dx / d * f; a.fy += dy / d * f;
        b.fx -= dx / d * f; b.fy -= dy / d * f;
      });
      nos.forEach(n => {
        const limite = 20 * calor + 0.5;
        n.x += Math.max(-limite, Math.min(limite, n.fx));
        n.y += Math.max(-limite, Math.min(limite, n.fy));
        prender(n);
      });
    }
  }

  // Curva de A até B, parando na borda dos círculos. A curva sempre pende para
  // o mesmo lado, então A→B e B→A não ficam uma em cima da outra.
  function curva(l) {
    const { de: a, para: b } = l;
    const dx = b.x - a.x; const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    const dobra = Math.min(46, d * 0.2);
    const cx = (a.x + b.x) / 2 - dy / d * dobra;
    const cy = (a.y + b.y) / 2 + dx / d * dobra;
    const borda = (n, folga) => {
      const vx = cx - n.x; const vy = cy - n.y; const v = Math.hypot(vx, vy) || 1;
      return [n.x + vx / v * (n.r + folga), n.y + vy / v * (n.r + folga)];
    };
    const [x1, y1] = borda(a, 3);
    const [x2, y2] = borda(b, 11);
    return {
      d: `M${x1.toFixed(1)} ${y1.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
      // Ponto da curva em t (0 = começo, 1 = fim)
      em: t => [
        (1 - t) ** 2 * x1 + 2 * t * (1 - t) * cx + t * t * x2,
        (1 - t) ** 2 * y1 + 2 * t * (1 - t) * cy + t * t * y2,
      ],
    };
  }

  function desenhar() {
    const vizinhos = new Set([foco]);
    ligacoes.forEach(l => {
      if (l.de.id === foco) vizinhos.add(l.para.id);
      if (l.para.id === foco) vizinhos.add(l.de.id);
    });
    const apagadoLig = l => foco && l.de.id !== foco && l.para.id !== foco;
    const curvas = ligacoes.map(l => ({ l, c: curva(l), sinal: U.classeSinal(l.nivel), fraco: apagadoLig(l) ? ' fraco' : '' }));
    // Coloca cada número no trecho da linha mais longe dos outros números e círculos
    const ocupados = nos.flatMap(n => [[n.x, n.y, n.r], [n.x, n.y + n.r + 12, 12]]);
    curvas.forEach(item => {
      const folga = ([x, y]) => Math.min(40, ...ocupados.map(([ox, oy, r]) => Math.hypot(x - ox, (y - oy) * 1.3) - r));
      item.pos = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74].map(item.c.em)
        .reduce((melhor, pt) => (folga(pt) > folga(melhor) + 3 ? pt : melhor));
      ocupados.push([...item.pos, 12]);
    });
    const no = new Map(nos.map(n => [n.id, n]));
    const curto = nome => (nome.length > 14 ? nome.slice(0, 13).trimEnd() + '…' : nome);

    area.innerHTML = `
      <svg width="${largura}" height="${altura}" viewBox="0 0 ${largura} ${altura}" role="group" aria-label="Perfis conectados pelos níveis de influência">
        <defs>
          ${['pos', 'neg'].map(s => `<marker id="seta-${s}" class="seta ${s}" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z"/></marker>`).join('')}
          ${nos.map((n, i) => `<clipPath id="corte-${i}"><circle r="${n.r - 3}"/></clipPath>`).join('')}
        </defs>
        ${nos.filter(n => n.p.paiId).map(n => {
          const pai = no.get(n.p.paiId);
          return `<line class="elo-sub" x1="${n.x}" y1="${n.y}" x2="${pai.x}" y2="${pai.y}"/>`;
        }).join('')}
        ${curvas.map(({ l, c, sinal, fraco }) => `
          <path class="elo ${sinal}${fraco}" d="${c.d}" stroke-width="${(1.5 + Math.abs(l.nivel) / 20 * 4).toFixed(1)}" marker-end="url(#seta-${sinal})"/>`).join('')}
        ${nos.map((n, i) => `
          <g class="no${foco && !vizinhos.has(n.id) ? ' fraco' : ''}${n.id === foco ? ' focado' : ''}" data-no="${esc(n.id)}" transform="translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})" tabindex="0" role="button" aria-label="${esc(n.p.nome)}">
            <circle class="anel" r="${n.r}" style="stroke:${n.p.cor};fill:${n.p.icone ? 'var(--superficie)' : n.p.cor}"/>
            ${n.p.icone
              ? `<image href="${esc(n.p.icone)}" x="${3 - n.r}" y="${3 - n.r}" width="${2 * n.r - 6}" height="${2 * n.r - 6}" clip-path="url(#corte-${i})"/>`
              : `<text class="iniciais" dy=".35em" style="fill:${U.corTexto(n.p.cor)}">${esc(U.iniciais(n.p.nome))}</text>`}
            <text class="nome-no" y="${n.r + 16}">${esc(curto(n.p.nome))}</text>
          </g>`).join('')}
        ${curvas.map(({ l, pos, sinal, fraco }) => `
          <text class="valor-elo ${sinal}${fraco}" x="${pos[0].toFixed(1)}" y="${pos[1].toFixed(1)}" dy=".35em">${U.comSinal(l.nivel)}</text>`).join('')}
      </svg>`;
    detalhe();
  }

  // ---------- Detalhe do perfil tocado ----------
  function detalhe() {
    const el = $('#detalhe-no');
    const p = foco && Estado.perfil(foco);
    el.hidden = !p;
    if (!p) return;
    const lista = (titulo, itens) => `<div><h3>${titulo}</h3>${itens.length
      ? `<ul class="tags">${itens.map(([nome, n]) => `<li>${esc(nome)} ${U.nivelInf(n)}</li>`).join('')}</ul>`
      : '<p class="dica">Nenhuma</p>'}</div>`;
    const perfis = nos.map(n => n.p);
    const nome = x => Estado.rotulo(x, perfis);
    el.innerHTML = `
      <div class="detalhe-topo">${U.avatar(p, 'medio')}<h2>${esc(nome(p))}</h2>
        <button class="botao" data-abrir-perfil="${esc(p.id)}">Abrir perfil</button></div>
      <div class="detalhe-listas">
        ${lista('Influencia', ligacoes.filter(l => l.de.id === p.id).map(l => [nome(l.para.p), l.nivel]))}
        ${lista('É influenciado por', ligacoes.filter(l => l.para.id === p.id).map(l => [nome(l.de.p), l.nivel]))}
      </div>`;
  }
  $('#detalhe-no').addEventListener('click', e => {
    const b = e.target.closest('[data-abrir-perfil]');
    if (b) TelaPerfis.abrir(b.dataset.abrirPerfil);
  });

  function tabela() {
    const perfis = nos.map(n => n.p);
    const ordem = [...ligacoes].sort((a, b) => Math.abs(b.nivel) - Math.abs(a.nivel));
    $('#tabela-influencia').innerHTML = !ordem.length
      ? '<p class="dica">Nenhuma influência ainda. Abra um perfil e use a seção Influência, no final da janela.</p>'
      : `<table><thead><tr><th>Perfil</th><th>Influencia</th><th class="n">Nível</th></tr></thead><tbody>${ordem.map(l =>
        `<tr><td>${esc(Estado.rotulo(l.de.p, perfis))}</td><td>${esc(Estado.rotulo(l.para.p, perfis))}</td><td class="n">${U.nivelInf(l.nivel)}</td></tr>`).join('')}</tbody></table>`;
    $('.tabela-extra', $('#parte-grafico')).open = !ordem.length;
  }

  // ---------- Tocar e arrastar ----------
  let arrasto = null;
  const alternarFoco = id => { foco = foco === id ? null : id; desenhar(); };

  area.addEventListener('pointerdown', e => {
    const g = e.target.closest('[data-no]');
    if (!g) return;
    const n = nos.find(x => x.id === g.dataset.no);
    arrasto = { n, x0: e.clientX, y0: e.clientY, nx: n.x, ny: n.y, moveu: false };
    area.setPointerCapture(e.pointerId);
  });
  area.addEventListener('pointermove', e => {
    if (!arrasto) return;
    const dx = e.clientX - arrasto.x0; const dy = e.clientY - arrasto.y0;
    if (!arrasto.moveu && Math.hypot(dx, dy) < 6) return;
    arrasto.moveu = true;
    arrasto.n.x = arrasto.nx + dx;
    arrasto.n.y = arrasto.ny + dy;
    prender(arrasto.n);
    desenhar();
  });
  area.addEventListener('pointerup', () => {
    if (arrasto && !arrasto.moveu) alternarFoco(arrasto.n.id);
    arrasto = null;
  });
  area.addEventListener('pointercancel', () => { arrasto = null; });
  area.addEventListener('keydown', e => {
    const g = e.target.closest('[data-no]');
    if (!g || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    const { no } = g.dataset;
    alternarFoco(no);
    const novo = $$('[data-no]', area).find(x => x.dataset.no === no);
    if (novo) novo.focus();
  });

  return { renderizar };
})();
