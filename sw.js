/*
 * sw.js — Service Worker
 * Guarda os arquivos do site no aparelho para funcionar sem internet.
 * Sempre que mudar algum arquivo, aumente o número em VERSAO para
 * que os aparelhos baixem a versão nova.
 */
const VERSAO = 'pfs-v2-4';
const ARQUIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/config.js',
  './js/util.js',
  './js/perfis.js',
  './js/storage.js',
  './js/estado.js',
  './js/tela-visualizacoes.js',
  './js/tela-perfis.js',
  './js/tela-grafico.js',
  './js/tela-eventos.js',
  './js/tela-tags.js',
  './js/grafico-linhas.js',
  './js/tela-historico.js',
  './js/sincronizar.js',
  './js/tela-config.js',
  './js/app.js',
  './js/bibliotecas/peerjs.js',
  './js/bibliotecas/qrcode.js',
  './js/bibliotecas/jsqr.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', evento => {
  evento.waitUntil(caches.open(VERSAO).then(cache => cache.addAll(ARQUIVOS)));
  self.skipWaiting();
});

self.addEventListener('activate', evento => {
  evento.waitUntil(
    caches.keys().then(nomes =>
      Promise.all(nomes.filter(n => n !== VERSAO).map(n => caches.delete(n)))
    )
  );
  self.clients.claim();
});

// Tenta a internet primeiro (para pegar atualizações); se falhar, usa o que está guardado.
self.addEventListener('fetch', evento => {
  // Só os arquivos do próprio site
  if (evento.request.method !== 'GET' || new URL(evento.request.url).origin !== self.location.origin) return;
  evento.respondWith(
    fetch(evento.request)
      .then(resposta => {
        if (resposta.ok) {
          const copia = resposta.clone();
          caches.open(VERSAO).then(cache => cache.put(evento.request, copia));
        }
        return resposta;
      })
      .catch(() => caches.match(evento.request, { ignoreSearch: true }))
  );
});
