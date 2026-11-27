'use strict';
// Monta o servidor HTTP: API em /api e arquivos do front-end (PWA) em /.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { ErroHttp, enviarJson } = require('./http');
const { criarRotas } = require('./rotas');

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const CSP = [
  "default-src 'self'",
  "script-src 'self' https://cdn.jsdelivr.net",
  "style-src 'self' https://cdn.jsdelivr.net",
  "img-src 'self' data: https://*.tile.openstreetmap.org https://cdn.jsdelivr.net",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function cabecalhosSeguranca(res, origem) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(), microphone=()');
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('Access-Control-Allow-Origin', origem);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
}

function servirArquivo(res, pasta, caminho) {
  const relativo = path.normalize(decodeURIComponent(caminho)).replace(/^([/\\])+/, '');
  let arquivo = path.join(pasta, relativo);
  if (!arquivo.startsWith(pasta)) return enviarJson(res, 403, { erro: 'Acesso negado.' });
  if (!fs.existsSync(arquivo) || fs.statSync(arquivo).isDirectory()) {
    // Rotas do front-end (SPA): devolve o index.html.
    if (path.extname(relativo)) return enviarJson(res, 404, { erro: 'Arquivo não encontrado.' });
    arquivo = path.join(pasta, 'index.html');
  }
  const ext = path.extname(arquivo);
  res.writeHead(200, {
    'Content-Type': TIPOS[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' || arquivo.endsWith('sw.js') ? 'no-cache' : 'public, max-age=3600',
  });
  fs.createReadStream(arquivo).pipe(res);
}

function criarApp(db, config) {
  if (!config.jwtSegredo) throw new Error('Defina a variável de ambiente JWT_SECRET antes de iniciar em produção.');
  const rotas = criarRotas(db, config);

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    cabecalhosSeguranca(res, config.origemPermitida);
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

    if (!url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') return enviarJson(res, 405, { erro: 'Método não permitido.' });
      return servirArquivo(res, config.pastaPublica, url.pathname);
    }

    try {
      const { rota, params, caminhoExiste } = rotas.encontrar(req.method, url.pathname);
      if (!rota) throw new ErroHttp(caminhoExiste ? 405 : 404, caminhoExiste ? 'Método não permitido.' : 'Rota não encontrada.');
      const ctx = { req, res, url, params };
      let resultado;
      for (const m of rota.manipuladores) resultado = await m(ctx);
      const [status, corpo] = Array.isArray(resultado) && typeof resultado[0] === 'number' && resultado.length === 2
        ? resultado : [200, resultado];
      enviarJson(res, status, corpo);
    } catch (e) {
      if (e instanceof ErroHttp) {
        enviarJson(res, e.status, e.detalhes ? { erro: e.message, campos: e.detalhes } : { erro: e.message });
      } else {
        console.error(e);
        enviarJson(res, 500, { erro: 'Erro interno. Tente novamente.' });
      }
    }
  });
}

module.exports = { criarApp };
