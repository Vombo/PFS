/*
 * grafico-linhas.js
 * Gráfico de linhas simples em SVG, usado no painel mensal e no anual.
 *
 * desenharLinhas(container, {
 *   titulo,                       // para leitores de tela
 *   colunas: ['Semana 1', ...],   // eixo horizontal
 *   curtas:  ['1–7', ...],        // versão curta para o eixo
 *   series:  [{ nome, cor, traco, valores: [numero ou null, ...] }]
 * })
 */
function desenharLinhas(container, { titulo, colunas, curtas, series }) {
  const { esc, num } = U;
  const temDados = series.some(s => s.valores.some(v => v != null));
  if (!temDados) {
    container.innerHTML = '<p class="vazio">Sem dados para mostrar neste período.</p>';
    return;
  }

  const L = container.clientWidth;
  const A = 260;
  const nomesNoFim = series.length <= 4 && L > 560; // poucos perfis: nome ao lado da linha
  const m = { cima: 12, baixo: 28, esq: 30, dir: nomesNoFim ? 130 : 14 };
  const x = i => m.esq + 14 + i * (L - m.esq - m.dir - 28) / (colunas.length - 1);
  const y = v => A - m.baixo - (v / Perfis.MAX) * (A - m.cima - m.baixo);

  const desenhadas = series.map(s => {
    const pontos = s.valores.map((v, i) => (v == null ? null : { i, v })).filter(Boolean);
    return { ...s, pontos };
  }).filter(s => s.pontos.length);

  // Afasta os nomes que ficariam um em cima do outro
  const nomes = nomesNoFim ? desenhadas.map(s => {
    const fim = s.pontos[s.pontos.length - 1];
    return { s, x: x(fim.i) + 10, y: y(fim.v) };
  }).sort((a, b) => a.y - b.y) : [];
  nomes.forEach((n, i) => { if (i && n.y - nomes[i - 1].y < 15) n.y = nomes[i - 1].y + 15; });
  const sobra = nomes.length ? nomes[nomes.length - 1].y - (A - m.baixo) : 0;
  if (sobra > 0) nomes.forEach(n => { n.y -= sobra; });
  const curto = t => (t.length > 16 ? t.slice(0, 15) + '…' : t);

  container.innerHTML = `
    <svg class="linhas-svg" width="${L}" height="${A}" viewBox="0 0 ${L} ${A}" tabindex="0" role="img" aria-label="${esc(titulo)}. Use as setas para ler os valores.">
      ${[0, 5, 10, 15, 20].map(v => `
        <line class="grade-y${v === 10 ? ' meio' : ''}" x1="${m.esq}" x2="${L - m.dir}" y1="${y(v)}" y2="${y(v)}"/>
        <text class="eixo" x="${m.esq - 8}" y="${y(v)}" dy=".32em" text-anchor="end">${v}</text>`).join('')}
      ${curtas.map((c, i) => `<text class="eixo" x="${x(i)}" y="${A - 8}" text-anchor="middle">${esc(c)}</text>`).join('')}
      <line class="mira" y1="${m.cima}" y2="${A - m.baixo}" visibility="hidden"/>
      ${desenhadas.map(s => `
        <path class="linha-serie" d="${s.pontos.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.v).toFixed(1)}`).join('')}" stroke="${s.cor}" stroke-dasharray="${s.traco}"/>
        ${s.pontos.map(p => `<circle class="ponto-serie" cx="${x(p.i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="4.5" fill="${s.cor}"/>`).join('')}`).join('')}
      ${nomes.map(n => `<text class="nome-serie" x="${n.x}" y="${n.y}" dy=".32em">${esc(curto(n.s.nome))}</text>`).join('')}
    </svg>
    <details class="tabela-extra">
      <summary>Ver em tabela</summary>
      <div class="rolagem"><table>
        <thead><tr><th>Perfil</th>${colunas.map(c => `<th class="n">${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>${series.map(s => `<tr><td>${esc(s.nome)}</td>${s.valores.map(v => `<td class="n">${v == null ? '–' : num(v)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>
    </details>`;

  // ---------- Leitura dos valores: mouse, toque e setas do teclado ----------
  const svg = container.querySelector('svg');
  const mira = svg.querySelector('.mira');
  const comDados = colunas.map((_, i) => i).filter(i => series.some(s => s.valores[i] != null));
  let atual = null;

  function mostrar(i, tela) {
    atual = i;
    mira.setAttribute('x1', x(i));
    mira.setAttribute('x2', x(i));
    mira.setAttribute('visibility', 'visible');
    const caixa = svg.getBoundingClientRect();
    const linhasDica = series.filter(s => s.valores[i] != null)
      .sort((a, b) => b.valores[i] - a.valores[i])
      .map(s => `<div><svg width="18" height="8" aria-hidden="true"><line x1="0" x2="18" y1="4" y2="4" stroke="${s.cor}" stroke-width="3" stroke-dasharray="${s.traco}"/></svg><b>${num(s.valores[i])}</b> ${esc(s.nome)}</div>`);
    U.mostrarDica(`<strong>${esc(colunas[i])}</strong>${linhasDica.join('')}`,
      caixa.left + x(i), tela == null ? caixa.top + A / 2 : tela);
  }
  function esconder() {
    atual = null;
    mira.setAttribute('visibility', 'hidden');
    U.esconderDica();
  }
  const pelaPosicao = e => {
    const px = e.clientX - svg.getBoundingClientRect().left;
    mostrar(comDados.reduce((a, b) => (Math.abs(x(b) - px) < Math.abs(x(a) - px) ? b : a)), e.clientY);
  };
  svg.addEventListener('pointerdown', pelaPosicao);
  svg.addEventListener('pointermove', pelaPosicao);
  svg.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') esconder(); });
  svg.addEventListener('blur', esconder);
  svg.addEventListener('keydown', e => {
    const passo = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!passo) return;
    e.preventDefault();
    const pos = comDados.indexOf(atual);
    mostrar(comDados[Math.min(comDados.length - 1, Math.max(0, pos < 0 ? (passo > 0 ? 0 : comDados.length - 1) : pos + passo))]);
  });
}
