'use strict';
// Utilitários HTTP: roteador simples, leitura de JSON e respostas padronizadas.

class ErroHttp extends Error {
  constructor(status, mensagem, detalhes) {
    super(mensagem);
    this.status = status;
    this.detalhes = detalhes;
  }
}

const LIMITE_CORPO = 100 * 1024; // 100 KB

function lerJson(req) {
  return new Promise((resolve, reject) => {
    const tipo = req.headers['content-type'] || '';
    if (!tipo.includes('application/json')) {
      return reject(new ErroHttp(415, 'Envie os dados em JSON (Content-Type: application/json).'));
    }
    let tamanho = 0;
    const partes = [];
    req.on('data', (c) => {
      tamanho += c.length;
      if (tamanho > LIMITE_CORPO) {
        reject(new ErroHttp(413, 'Corpo da requisição muito grande.'));
        req.destroy();
      } else partes.push(c);
    });
    req.on('end', () => {
      try {
        const txt = Buffer.concat(partes).toString('utf8');
        const dado = txt ? JSON.parse(txt) : {};
        if (dado === null || typeof dado !== 'object' || Array.isArray(dado)) throw new Error();
        resolve(dado);
      } catch {
        reject(new ErroHttp(400, 'JSON inválido.'));
      }
    });
    req.on('error', reject);
  });
}

function enviarJson(res, status, dado) {
  const corpo = status === 204 ? '' : JSON.stringify(dado);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(corpo);
}

class Roteador {
  constructor() {
    this.rotas = [];
  }
  adicionar(metodo, caminho, ...manipuladores) {
    const nomes = [];
    const padrao = caminho.replace(/:(\w+)/g, (_, n) => {
      nomes.push(n);
      return '([^/]+)';
    });
    this.rotas.push({ metodo, regex: new RegExp(`^${padrao}/?$`), nomes, manipuladores });
  }
  get(c, ...m) { this.adicionar('GET', c, ...m); }
  post(c, ...m) { this.adicionar('POST', c, ...m); }
  put(c, ...m) { this.adicionar('PUT', c, ...m); this.adicionar('PATCH', c, ...m); }
  delete(c, ...m) { this.adicionar('DELETE', c, ...m); }

  encontrar(metodo, caminho) {
    let caminhoExiste = false;
    for (const r of this.rotas) {
      const m = r.regex.exec(caminho);
      if (!m) continue;
      caminhoExiste = true;
      if (r.metodo !== metodo) continue;
      const params = {};
      r.nomes.forEach((n, i) => { params[n] = decodeURIComponent(m[i + 1]); });
      return { rota: r, params };
    }
    return { rota: null, caminhoExiste };
  }
}

module.exports = { ErroHttp, lerJson, enviarJson, Roteador };
