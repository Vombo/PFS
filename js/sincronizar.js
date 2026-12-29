/*
 * sincronizar.js
 * Troca os dados entre dois aparelhos com um QR Code, sem guardar nada na nuvem.
 *
 * Como funciona:
 *  1. Um aparelho mostra um QR Code com um link. Depois do "#/parear/" há um código
 *     de uso único: metade é o endereço da conversa e metade é uma chave secreta.
 *  2. O outro lê o código. O servidor público do PeerJS apresenta um ao outro;
 *     depois a conversa é direta (WebRTC) ou, se a rede impedir, repassada por ele.
 *  3. Tudo é criptografado com a chave do QR Code (AES-GCM), que o servidor não conhece.
 *  4. Cada aparelho junta os dados do outro com os seus (Armazenamento.mesclar).
 */
const Sincronizar = (() => {
  const { $, esc } = U;
  const SITE = 'https://vombo.github.io/PFS/'; // usado no QR Code quando o site é aberto fora da internet
  const SERVIDOR = {};                         // opções do PeerJS; vazio usa o servidor público deles
  const VALIDADE = 5 * 60 * 1000;              // o QR Code vale 5 minutos
  const ESPERA = 25 * 1000;                    // tempo máximo para os aparelhos se acharem
  const CHAVE_ULTIMA = 'pfs-ultima-sincronizacao';

  const el = $('#janela-sinc');
  const corpo = $('#corpo-sinc');
  let sessao = null; // { fechar: [funções], ... } da troca em andamento

  // ---------- Apoio ----------
  const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  const deHex = t => Uint8Array.from(t.match(/../g), p => parseInt(p, 16));
  const CODIGO = /#\/parear\/([0-9a-f]{52})$/; // 20 do endereço + 32 da chave

  const bibliotecas = {};
  function biblioteca(nome) {
    bibliotecas[nome] = bibliotecas[nome] || new Promise((ok, falha) => {
      const s = document.createElement('script');
      s.src = `js/bibliotecas/${nome}.js`;
      s.onload = ok;
      s.onerror = () => { delete bibliotecas[nome]; s.remove(); falha(new Error('Não foi possível carregar uma parte do site. Verifique a internet e tente de novo.')); };
      document.head.append(s);
    });
    return bibliotecas[nome];
  }

  function nomeAparelho() {
    const a = navigator.userAgent;
    if (/iphone/i.test(a)) return 'iPhone';
    if (/ipad/i.test(a)) return 'iPad';
    if (/android/i.test(a)) return /mobile/i.test(a) ? 'Celular Android' : 'Tablet Android';
    if (/windows/i.test(a)) return 'Computador com Windows';
    if (/mac os/i.test(a)) return 'Mac';
    return 'Computador';
  }

  async function criarCifra(codigo) {
    const chave = await crypto.subtle.importKey('raw', deHex(codigo.slice(20)), 'AES-GCM', false, ['encrypt', 'decrypt']);
    // "de" entra na conta para uma mensagem não poder ser devolvida a quem a enviou
    const extra = de => new TextEncoder().encode(`${de}:${codigo.slice(0, 20)}`);
    return {
      async fechar(de, objeto) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const texto = new TextEncoder().encode(JSON.stringify(objeto));
        const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: extra(de) }, chave, texto);
        const junto = new Uint8Array(12 + cifrado.byteLength);
        junto.set(iv);
        junto.set(new Uint8Array(cifrado), 12);
        return junto;
      },
      async abrir(de, dados) {
        const b = new Uint8Array(dados);
        const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: extra(de) }, chave, b.slice(12));
        return JSON.parse(new TextDecoder().decode(claro));
      },
    };
  }

  // ---------- Janela ----------
  function mostrarNaJanela(html) {
    corpo.innerHTML = html;
    if (!el.open) el.showModal();
  }
  const aguardando = texto => mostrarNaJanela(`<div class="sinc-estado"><span class="girando" aria-hidden="true"></span><p>${esc(texto)}</p></div>`);

  function novaSessao() {
    encerrar();
    sessao = { fechar: [], relogios: [] };
    return sessao;
  }
  function encerrar() {
    if (!sessao) return;
    const s = sessao;
    sessao = null;
    s.relogios.forEach(clearTimeout);
    s.fechar.forEach(f => { try { f(); } catch { /* já estava fechado */ } });
  }
  function depois(s, ms, fn) {
    const r = setTimeout(() => { if (sessao === s) fn(); }, ms);
    s.relogios.push(r);
    return r;
  }
  // Mostra o erro só se a troca ainda for a que está na tela
  function falhar(s, mensagem) {
    if (sessao !== s || s.pronto) return;
    encerrar();
    mostrarNaJanela(`
      <h3>Não deu certo</h3>
      <p>${esc(s.motivo || mensagem)}</p>
      <p class="dica">Seus dados continuam neste aparelho. Se o problema seguir, use o backup, na aba Dados.</p>
      <div class="botoes"><button class="botao primario" data-acao="mostrar">Mostrar QR Code</button><button class="botao" data-acao="ler">Ler QR Code</button></div>`);
  }
  const textoErro = erro => ({
    'peer-unavailable': 'O outro aparelho não foi encontrado. O código pode ter vencido ou a janela pode ter sido fechada. Gere um código novo.',
    'browser-incompatible': 'Este navegador não permite a conexão direta entre aparelhos.',
    network: 'Sem conexão com o serviço que apresenta os aparelhos. Verifique a internet dos dois.',
    'server-error': 'O serviço que apresenta os aparelhos está fora do ar. Tente mais tarde.',
    'socket-error': 'A conexão com o serviço caiu. Tente de novo.',
    'socket-closed': 'A conexão com o serviço caiu. Tente de novo.',
  }[erro && erro.type] || (erro && !erro.type && erro.message) || 'A conexão entre os aparelhos falhou. Tente com os dois na mesma rede Wi-Fi.');

  function podeUsar() {
    if (window.RTCPeerConnection && window.crypto && crypto.subtle) return true;
    mostrarNaJanela('<h3>Não disponível aqui</h3><p>Este navegador não permite a sincronização direta. Abra o site pelo endereço publicado, em um navegador atualizado.</p>');
    return false;
  }

  async function abrirPeer(s, id) {
    await biblioteca('peerjs');
    if (sessao !== s) return null;
    const peer = id ? new Peer(id, SERVIDOR) : new Peer(SERVIDOR);
    s.fechar.push(() => peer.destroy());
    peer.on('error', e => {
      // Depois que os aparelhos se acharam, o serviço de apresentação não faz falta
      if (s.con && s.con.open && ['network', 'disconnected', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) return;
      falhar(s, textoErro(e));
    });
    return peer;
  }

  // Junta o que chegou com o que há aqui e salva
  function receberDados(recebidos) {
    const { dados, resumo } = Armazenamento.mesclar(Estado.dados, Armazenamento.normalizar(recebidos));
    Estado.dados = dados;
    if (!Estado.salvar({ carimbar: false })) {
      throw new Error('Não há espaço neste navegador para guardar os dados dos dois aparelhos. Remova alguns ícones e tente de novo.');
    }
    App.renderizar();
    return resumo;
  }

  function concluir(s, resumo) {
    if (sessao !== s) return;
    try { localStorage.setItem(CHAVE_ULTIMA, new Date().toISOString()); } catch { /* só informativo */ }
    const partes = [
      resumo.novos && U.plural(resumo.novos, 'item novo', 'itens novos'),
      resumo.alterados && U.plural(resumo.alterados, 'item atualizado', 'itens atualizados'),
      resumo.removidos && U.plural(resumo.removidos, 'item removido', 'itens removidos'),
    ].filter(Boolean);
    mostrarNaJanela(`
      <div class="sinc-estado"><span class="feito" aria-hidden="true">✓</span>
      <h3>Aparelhos sincronizados</h3>
      <p>${partes.length ? `Mudou neste aparelho: ${partes.join(', ')}.` : 'Este aparelho já tinha tudo. Nada mudou aqui.'}</p>
      <button class="botao primario" data-acao="fechar">Concluir</button></div>`);
    mostrarUltima();
  }

  // ---------- Aparelho que mostra o QR Code ----------
  async function mostrar() {
    if (!podeUsar()) return;
    const s = novaSessao();
    aguardando('Preparando o QR Code…');
    try {
      const codigo = hex(crypto.getRandomValues(new Uint8Array(26)));
      const cifra = await criarCifra(codigo);
      await biblioteca('qrcode');
      const peer = await abrirPeer(s, 'pfs' + codigo.slice(0, 20));
      if (!peer) return;
      const semServico = depois(s, ESPERA, () => falhar(s, textoErro({ type: 'network' })));

      peer.on('open', () => {
        if (sessao !== s || s.aberto) return;
        s.aberto = true;
        clearTimeout(semServico);
        const base = location.protocol === 'https:' ? location.origin + location.pathname : SITE;
        const link = `${base}#/parear/${codigo}`;
        const qr = qrcode(0, 'M');
        qr.addData(link);
        qr.make();
        mostrarNaJanela(`
          <p>No outro aparelho, abra <strong>Configuração</strong>, toque em <strong>Ler QR Code</strong> e aponte a câmera para esta tela. A câmera do celular também serve.</p>
          <div class="qr">${qr.createSvgTag({ cellSize: 6, margin: 24, scalable: true, alt: 'QR Code para sincronizar' })}</div>
          <div class="botoes centro"><button class="botao" data-acao="copiar" data-link="${esc(link)}">Copiar link</button></div>
          <p class="dica">Deixe esta janela aberta. O código vale 5 minutos e serve para uma sincronização. Não mostre a outras pessoas: ele dá acesso aos seus perfis.</p>`);
        s.vencimento = depois(s, VALIDADE, () => falhar(s, 'O código venceu. Gere um novo para continuar.'));
      });

      peer.on('connection', con => {
        con.on('data', async bruto => {
          if (sessao !== s || (s.con && s.con !== con)) { con.close(); return; }
          let m;
          try { m = await cifra.abrir('visita', bruto); } catch { con.close(); return; } // não tem a chave do QR Code
          if (sessao !== s) return;
          try {
            if (m.tipo === 'ola' && !s.con) {
              s.con = con;
              clearTimeout(s.vencimento);
              con.on('close', () => { if (!s.pronto) falhar(s, 'O outro aparelho saiu antes do fim. Tente de novo.'); });
              if (!await confirmar(s, `“${String(m.nome).slice(0, 40)}” leu o código e quer sincronizar. Os dois aparelhos ficarão com os mesmos dados.`)) {
                con.send(await cifra.fechar('dono', { tipo: 'erro', mensagem: 'A sincronização foi recusada no outro aparelho.' }));
                s.pronto = true;
                depois(s, 500, () => el.close());
                return;
              }
              aguardando('Trocando os dados…');
              con.send(await cifra.fechar('dono', { tipo: 'dados', dados: Estado.dados }));
            } else if (m.tipo === 'dados' && s.con) {
              const resumo = receberDados(m.dados);
              s.pronto = true;
              con.send(await cifra.fechar('dono', { tipo: 'fim' }));
              concluir(s, resumo);
            } else if (m.tipo === 'erro') falhar(s, String(m.mensagem));
          } catch (erro) {
            s.motivo = erro.message; // vale mais que o aviso genérico se a conexão cair agora
            await avisarErro(con, cifra, 'dono', erro);
            falhar(s, erro.message);
          }
        });
      });
    } catch (erro) { falhar(s, textoErro(erro)); }
  }

  // Manda o motivo da falha e dá tempo de ele chegar antes de a conexão fechar
  async function avisarErro(con, cifra, de, erro) {
    try {
      con.send(await cifra.fechar(de, { tipo: 'erro', mensagem: `No outro aparelho: ${erro.message}` }));
      await new Promise(ok => { setTimeout(ok, 400); });
    } catch { /* a conexão já caiu */ }
  }

  function confirmar(s, texto, detalhe = '') {
    return new Promise(ok => {
      mostrarNaJanela(`
        <h3>Sincronizar agora?</h3><p>${esc(texto)}</p>${detalhe ? `<p class="dica">${esc(detalhe)}</p>` : ''}
        <div class="botoes"><button class="botao primario" data-acao="sim">Sincronizar</button><button class="botao" data-acao="nao">Recusar</button></div>`);
      s.responder = ok;
    });
  }

  // ---------- Aparelho que lê o QR Code ----------
  async function ler() {
    if (!podeUsar()) return;
    const s = novaSessao();
    mostrarNaJanela(`
      <p>No outro aparelho, abra <strong>Configuração</strong> e toque em <strong>Mostrar QR Code</strong>. Depois aponte a câmera para ele.</p>
      <div class="camera"><video playsinline muted></video><p id="aviso-camera" class="dica">Abrindo a câmera…</p></div>
      <form id="form-link" class="colar"><label for="link-sinc">Sem câmera? Copie o link no outro aparelho e cole aqui</label>
        <div><input id="link-sinc" autocomplete="off" placeholder="https://…"><button class="botao">Usar link</button></div></form>`);
    const usar = texto => {
      const achado = String(texto).trim().match(CODIGO);
      if (achado) conectar(achado[1]);
      return !!achado;
    };
    $('#form-link').addEventListener('submit', e => {
      e.preventDefault();
      if (!usar($('#link-sinc').value)) U.avisar('Este link não é de sincronização do PFS.');
    });
    const aviso = $('#aviso-camera');
    try {
      if (!navigator.mediaDevices) throw Object.assign(new Error(), { name: 'SemSuporte' });
      const camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
      const parar = () => camera.getTracks().forEach(t => t.stop());
      if (sessao !== s) { parar(); return; }
      s.fechar.push(parar);
      const video = $('video', corpo);
      video.srcObject = camera;
      await video.play();
      aviso.textContent = 'Procurando o QR Code…';
      const decodificar = await criarLeitor();
      while (sessao === s) {
        const texto = await decodificar(video);
        if (sessao !== s) return;
        if (texto && usar(texto)) return;
        if (texto) aviso.textContent = 'Este QR Code não é do PFS.';
        await new Promise(ok => { setTimeout(ok, 150); });
      }
    } catch (erro) {
      if (sessao !== s) return;
      $('video', corpo).hidden = true;
      aviso.textContent = {
        NotAllowedError: 'A câmera não foi liberada. Permita o uso nas configurações do navegador ou use o link abaixo.',
        NotFoundError: 'Nenhuma câmera encontrada neste aparelho. Use o link abaixo ou mostre o QR Code aqui e leia no celular.',
      }[erro.name] || 'Não foi possível abrir a câmera aqui. Use o link abaixo.';
    }
  }

  // Usa o leitor do próprio navegador quando existe; senão, a biblioteca jsQR
  async function criarLeitor() {
    if (window.BarcodeDetector && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
      const detector = new BarcodeDetector({ formats: ['qr_code'] });
      return async video => ((await detector.detect(video).catch(() => []))[0] || {}).rawValue;
    }
    await biblioteca('jsqr');
    const tela = document.createElement('canvas');
    const ctx = tela.getContext('2d', { willReadFrequently: true });
    return async video => {
      const escala = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
      if (!video.videoWidth) return null;
      tela.width = video.videoWidth * escala;
      tela.height = video.videoHeight * escala;
      ctx.drawImage(video, 0, 0, tela.width, tela.height);
      const img = ctx.getImageData(0, 0, tela.width, tela.height);
      return (jsQR(img.data, img.width, img.height) || {}).data;
    };
  }

  async function conectar(codigo) {
    const s = novaSessao();
    aguardando('Procurando o outro aparelho…');
    try {
      const cifra = await criarCifra(codigo);
      const peer = await abrirPeer(s);
      if (!peer) return;
      const limite = depois(s, ESPERA, () => falhar(s, 'Os aparelhos não conseguiram se conectar. Algumas redes bloqueiam isso: tente com os dois na mesma rede Wi-Fi.'));
      peer.on('open', () => {
        if (sessao !== s || s.con) return;
        const con = peer.connect('pfs' + codigo.slice(0, 20), { reliable: true });
        s.con = con;
        con.on('open', async () => {
          clearTimeout(limite);
          con.send(await cifra.fechar('visita', { tipo: 'ola', nome: nomeAparelho() }));
          if (sessao === s) aguardando('Conectado. Confirme no outro aparelho para continuar.');
        });
        con.on('error', e => falhar(s, textoErro(e)));
        con.on('close', () => falhar(s, 'O outro aparelho saiu antes do fim. Tente de novo.'));
        con.on('data', async bruto => {
          let falha;
          try {
            const m = await cifra.abrir('dono', bruto);
            if (sessao !== s) return;
            if (m.tipo === 'dados') {
              aguardando('Trocando os dados…');
              s.resumo = receberDados(m.dados);
              con.send(await cifra.fechar('visita', { tipo: 'dados', dados: Estado.dados }));
            } else if (m.tipo === 'fim' && s.resumo) {
              concluir(s, s.resumo);
              encerrar();
            } else if (m.tipo === 'erro') falhar(s, String(m.mensagem));
          } catch (erro) { falha = erro; }
          if (falha && sessao === s) {
            s.motivo = falha.message;
            await avisarErro(con, cifra, 'visita', falha);
            falhar(s, falha.message || 'Os dados recebidos não puderam ser lidos.');
          }
        });
      });
    } catch (erro) { falhar(s, textoErro(erro)); }
  }

  // Chamado quando o site é aberto pelo link do QR Code. Pergunta antes, porque
  // um link assim também poderia ter sido enviado por outra pessoa.
  async function abrirLink(codigo) {
    if (!/^[0-9a-f]{52}$/.test(codigo)) { U.avisar('Este link de sincronização não é válido.'); return; }
    if (!podeUsar()) return;
    const s = novaSessao();
    const sim = await confirmar(s, 'Este aparelho vai trocar os dados com o que está mostrando o QR Code. Os dois ficarão com os mesmos perfis, eventos e registros.',
      'Só continue se foi você quem abriu o QR Code. Se alguém mandou este link, recuse: a pessoa receberia seus perfis.');
    if (sessao !== s) return;
    if (sim) conectar(codigo); else el.close();
  }

  // ---------- Botões ----------
  corpo.addEventListener('click', async e => {
    const b = e.target.closest('[data-acao]');
    if (!b) return;
    const { acao } = b.dataset;
    if (acao === 'mostrar') mostrar();
    else if (acao === 'ler') ler();
    else if (acao === 'fechar') el.close();
    else if ((acao === 'sim' || acao === 'nao') && sessao && sessao.responder) sessao.responder(acao === 'sim');
    else if (acao === 'copiar') {
      try {
        await navigator.clipboard.writeText(b.dataset.link);
        U.avisar('Link copiado. Abra-o no outro aparelho e não o envie a outras pessoas.');
      } catch { U.avisar('O navegador não deixou copiar. Use o QR Code.'); }
    }
  });
  $('#fechar-sinc').addEventListener('click', () => el.close());
  el.addEventListener('close', () => { encerrar(); corpo.innerHTML = ''; });
  $('#btn-mostrar-qr').addEventListener('click', mostrar);
  $('#btn-ler-qr').addEventListener('click', ler);

  function mostrarUltima() {
    let quando = null;
    try { quando = localStorage.getItem(CHAVE_ULTIMA); } catch { /* sem acesso */ }
    $('#ultima-sinc').textContent = quando
      ? `Última sincronização: ${new Date(quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.`
      : 'Este aparelho ainda não foi sincronizado.';
  }

  return { abrirLink, mostrarUltima };
})();
