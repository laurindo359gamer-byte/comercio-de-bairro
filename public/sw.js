'use strict';
// Service worker: guarda a "casca" do aplicativo para abrir mesmo sem internet
// e mantém a última busca feita em cache (rede primeiro, cache como reserva).
const VERSAO = 'comercio-bairro-v1';
const CASCA = ['/', '/index.html', '/styles.css', '/app.js', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(CASCA)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((chaves) => Promise.all(chaves.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  // Rotas privadas da API (com login) nunca vão para o cache.
  if (url.pathname.startsWith('/api/')) {
    if (req.headers.has('Authorization') || url.pathname.startsWith('/api/auth') || url.pathname.startsWith('/api/meus-negocios')) return;
    e.respondWith(
      fetch(req)
        .then((r) => { const copia = r.clone(); if (r.ok) caches.open(VERSAO).then((c) => c.put(req, copia)); return r; })
        .catch(() => caches.match(req).then((r) => r || new Response(JSON.stringify({ erro: 'Sem conexão com a internet.' }), { status: 503, headers: { 'Content-Type': 'application/json' } }))),
    );
    return;
  }

  // Arquivos do aplicativo: cache primeiro, atualizando em segundo plano.
  e.respondWith(
    caches.match(req).then((emCache) => {
      const rede = fetch(req).then((r) => { const copia = r.clone(); if (r.ok) caches.open(VERSAO).then((c) => c.put(req, copia)); return r; }).catch(() => emCache || caches.match('/index.html'));
      return emCache || rede;
    }),
  );
});
