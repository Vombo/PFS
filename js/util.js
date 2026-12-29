/*
 * util.js
 * Pequenas funções usadas por todas as telas.
 */
const U = (() => {
  const $ = (sel, raiz = document) => raiz.querySelector(sel);
  const $$ = (sel, raiz = document) => Array.from(raiz.querySelectorAll(sel));

  // Todo texto digitado pela pessoa passa por aqui antes de ir para o HTML.
  function esc(texto) {
    return String(texto == null ? '' : texto).replace(/[&<>"']/g, c => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  function novoId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  const linhas = texto => String(texto || '').split('\n').map(l => l.trim()).filter(Boolean);
  const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');
  const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  // ---------- Datas (sempre como texto "AAAA-MM-DD", no fuso do aparelho) ----------
  function paraISO(d) {
    const dois = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
  }
  const paraData = iso => new Date(iso + 'T12:00:00');
  const hoje = () => paraISO(new Date());
  function somarDias(iso, n) {
    const d = paraData(iso);
    d.setDate(d.getDate() + n);
    return paraISO(d);
  }
  const ehData = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(paraData(v).getTime());
  const dataCurta = iso => paraData(iso).toLocaleDateString('pt-BR');
  const diaMes = iso => paraData(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const diasEntre = (a, b) => Math.round((paraData(b) - paraData(a)) / 86400000);

  // ---------- Números ----------
  const num = n => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  function comSinal(n) {
    if (n > 0) return '+' + num(n);
    if (n < 0) return '\u2212' + num(-n);
    return '0';
  }
  const media = lista => lista.reduce((s, n) => s + n, 0) / lista.length;
  const umaCasa = n => Math.round(n * 10) / 10;

  // ---------- Avatar do perfil: ícone enviado ou as iniciais ----------
  function iniciais(nome) {
    const partes = nome.trim().split(/\s+/).filter(p => p.length > 2 || /^[A-ZÀ-Ý]/.test(p));
    const letras = partes.length > 1 ? partes[0][0] + partes[1][0] : nome.trim().slice(0, 2);
    return letras.toUpperCase();
  }
  // Preto ou branco, o que for mais legível sobre a cor escolhida
  function corTexto(hex) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#111111' : '#ffffff';
  }
  function avatar(p, classe = '') {
    const dentro = p.icone
      ? `<img src="${esc(p.icone)}" alt="">`
      : `<span>${esc(iniciais(p.nome))}</span>`;
    return `<span class="avatar ${classe}" style="--cor:${esc(p.cor)};--sobre:${corTexto(p.cor)}" aria-hidden="true">${dentro}</span>`;
  }

  const classeSinal = n => (n > 0 ? 'pos' : n < 0 ? 'neg' : 'zero');
  const nivelInf = n => `<b class="inf ${classeSinal(n)}">${comSinal(n)}</b>`;

  // ---------- Aviso rápido no rodapé ----------
  let tempoAviso;
  function avisar(msg) {
    const el = $('#aviso');
    el.textContent = msg;
    // "popover" coloca o aviso por cima até das janelas abertas
    if (el.showPopover) {
      if (el.matches(':popover-open')) el.hidePopover();
      el.showPopover();
    }
    el.classList.add('visivel');
    clearTimeout(tempoAviso);
    tempoAviso = setTimeout(() => {
      el.classList.remove('visivel');
      if (el.hidePopover && el.matches(':popover-open')) el.hidePopover();
    }, 3500);
  }

  // ---------- Janelas (dialog) ----------
  // Pergunta antes de fechar se algo foi alterado e ainda não foi salvo.
  function janela(seletor) {
    const el = $(seletor);
    const form = $('form', el);
    let alterado = false;
    const fechar = () => { alterado = false; el.close(); };
    const tentarFechar = () => {
      if (!alterado || confirm('Descartar as alterações que ainda não foram salvas?')) fechar();
    };
    form.addEventListener('input', () => { alterado = true; });
    el.addEventListener('cancel', e => { if (e.target === el) { e.preventDefault(); tentarFechar(); } });
    el.addEventListener('mousedown', e => { if (e.target === el) tentarFechar(); });
    $$('[data-fechar]', el).forEach(b => b.addEventListener('click', tentarFechar));
    return {
      el, form, fechar,
      marcarAlterado() { alterado = true; },
      abrir() {
        alterado = false;
        el.showModal();
        $('.campos', el).scrollTop = 0;
      },
    };
  }

  // ---------- Linhas "alvo + nível de influência (-20 a 20)" ----------
  // Usadas na seção Influência do perfil e nos eventos.
  function linhaInfluencia(htmlAlvo, nivel) {
    return `
      <div class="linha-inf">
        <div class="alvo">${htmlAlvo}</div>
        <input type="range" class="nivel-inf" min="-20" max="20" step="1" value="${Number(nivel) || 0}" aria-label="Nível de influência">
        <output class="inf ${classeSinal(nivel)}">${comSinal(Number(nivel) || 0)}</output>
        <button type="button" class="remover-linha" aria-label="Remover">×</button>
      </div>`;
  }
  // Mantém o número ao lado do controle atualizado e faz o botão × funcionar
  function ativarLinhas(container, aoRemover) {
    container.addEventListener('input', e => {
      if (!e.target.classList.contains('nivel-inf')) return;
      const n = Number(e.target.value);
      const saida = e.target.nextElementSibling;
      saida.textContent = comSinal(n);
      saida.className = 'inf ' + classeSinal(n);
    });
    container.addEventListener('click', e => {
      if (!e.target.classList.contains('remover-linha')) return;
      e.target.closest('.linha-inf').remove();
      aoRemover();
    });
  }
  function lerLinhas(container) {
    return $$('.linha-inf', container).map(l => ({
      campo: $('.alvo select, .alvo input', l),
      alvo: $('.alvo select, .alvo input', l).value.trim(),
      nivel: Number($('.nivel-inf', l).value),
    }));
  }
  // Devolve a primeira linha com problema (vazia ou repetida), ou null
  function linhaComProblema(lista) {
    const vistos = new Set();
    for (const l of lista) {
      const chave = l.alvo.toLowerCase();
      if (!chave) return { ...l, motivo: 'vazio' };
      if (vistos.has(chave)) return { ...l, motivo: 'repetido' };
      vistos.add(chave);
    }
    return null;
  }

  // Opções de um <select> de perfis, separadas por visualização quando há mais de uma
  function opcoesPerfis(grupos, selecionado) {
    const opcoes = g => g.perfis.map(p =>
      `<option value="${esc(p.id)}"${p.id === selecionado ? ' selected' : ''}>${p.paiId ? '– ' : ''}${esc(p.nome)}</option>`).join('');
    return grupos.length === 1 ? opcoes(grupos[0])
      : grupos.map(g => `<optgroup label="${esc(g.nome)}">${opcoes(g)}</optgroup>`).join('');
  }

  // ---------- Dica flutuante dos gráficos ----------
  function mostrarDica(html, x, y) {
    const el = $('#dica-flutuante');
    el.innerHTML = html;
    el.hidden = false;
    const { width, height } = el.getBoundingClientRect();
    let px = x + 14;
    if (px + width > window.innerWidth - 8) px = x - width - 14;
    el.style.left = Math.max(8, px) + 'px';
    el.style.top = Math.min(window.innerHeight - height - 8, Math.max(8, y - height / 2)) + 'px';
  }
  function esconderDica() { $('#dica-flutuante').hidden = true; }

  return {
    $, $$, esc, novoId, linhas, porNome, plural,
    hoje, paraData, paraISO, somarDias, ehData, dataCurta, diaMes, diasEntre,
    num, comSinal, media, umaCasa, avatar, iniciais, corTexto, nivelInf, classeSinal,
    avisar, janela, linhaInfluencia, ativarLinhas, lerLinhas, linhaComProblema, opcoesPerfis,
    mostrarDica, esconderDica,
  };
})();
