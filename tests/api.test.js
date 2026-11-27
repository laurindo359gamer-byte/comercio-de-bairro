'use strict';
// Testes de integração da API (executar com: npm test)
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { abrirBanco } = require('../src/db');
const { criarApp } = require('../src/app');
const { gerarHashSenha, verificarToken, assinarToken } = require('../src/auth');
const { distanciaKm } = require('../src/geo');
const config = require('../src/config');

const cfg = { ...config, jwtSegredo: 'segredo-de-teste', banco: ':memory:' };
let servidor, base, db;

async function api(metodo, caminho, { corpo, token } = {}) {
  const headers = {};
  if (corpo !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(base + caminho, { method: metodo, headers, body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
  const texto = await r.text();
  return { status: r.status, dados: texto ? JSON.parse(texto) : null };
}

let tokenAna, tokenBia, tokenAdmin, idQuitanda, idSalao, idServico;

before(async () => {
  db = abrirBanco(':memory:');
  db.prepare("INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES ('Admin', 'admin@teste.org', ?, 'admin')")
    .run(gerarHashSenha('senha-admin-123'));
  servidor = criarApp(db, cfg);
  await new Promise((ok) => servidor.listen(0, ok));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => { servidor.close(); db.close(); });

test('geo: distância entre dois pontos conhecidos', () => {
  // ~1,11 km por 0,01 grau de latitude
  assert.ok(Math.abs(distanciaKm(-12.9, -38.4, -12.91, -38.4) - 1.11) < 0.01);
});

test('auth: token adulterado ou expirado é rejeitado', () => {
  const t = assinarToken({ sub: 1 }, 'x', 60);
  assert.equal(verificarToken(t, 'x').sub, 1);
  assert.equal(verificarToken(t, 'outro-segredo'), null);
  assert.equal(verificarToken(assinarToken({ sub: 1 }, 'x', -10), 'x'), null);
});

test('saúde da API', async () => {
  const r = await api('GET', '/api/saude');
  assert.equal(r.status, 200);
  assert.equal(r.dados.status, 'ok');
});

test('registro e login', async () => {
  let r = await api('POST', '/api/auth/registrar', { corpo: { nome: 'Ana', email: 'ANA@teste.org', senha: 'senha-da-ana' } });
  assert.equal(r.status, 201);
  assert.equal(r.dados.usuario.email, 'ana@teste.org');
  assert.equal(r.dados.usuario.papel, 'comerciante');
  tokenAna = r.dados.token;

  r = await api('POST', '/api/auth/registrar', { corpo: { nome: 'Ana 2', email: 'ana@teste.org', senha: 'outra-senha' } });
  assert.equal(r.status, 409);

  r = await api('POST', '/api/auth/registrar', { corpo: { nome: 'B', email: 'invalido', senha: '123' } });
  assert.equal(r.status, 422);
  assert.ok(r.dados.campos.email && r.dados.campos.senha && r.dados.campos.nome);

  r = await api('POST', '/api/auth/login', { corpo: { email: 'ana@teste.org', senha: 'errada' } });
  assert.equal(r.status, 401);

  r = await api('POST', '/api/auth/registrar', { corpo: { nome: 'Bia', email: 'bia@teste.org', senha: 'senha-da-bia' } });
  tokenBia = r.dados.token;
  r = await api('POST', '/api/auth/login', { corpo: { email: 'admin@teste.org', senha: 'senha-admin-123' } });
  assert.equal(r.status, 200);
  tokenAdmin = r.dados.token;

  r = await api('GET', '/api/auth/eu', { token: tokenAna });
  assert.equal(r.dados.nome, 'Ana');
  r = await api('GET', '/api/auth/eu', { token: 'abc.def.ghi' });
  assert.equal(r.status, 401);
});

test('categorias: listagem pública e CRUD só para admin', async () => {
  let r = await api('GET', '/api/categorias');
  assert.equal(r.status, 200);
  assert.ok(r.dados.length >= 9);

  r = await api('POST', '/api/categorias', { corpo: { nome: 'Pet shop' }, token: tokenAna });
  assert.equal(r.status, 403);
  r = await api('POST', '/api/categorias', { corpo: { nome: 'Pet shop', icone: '🐶' }, token: tokenAdmin });
  assert.equal(r.status, 201);
  const id = r.dados.id;
  r = await api('PUT', `/api/categorias/${id}`, { corpo: { nome: 'Pet shop e banho' }, token: tokenAdmin });
  assert.equal(r.dados.nome, 'Pet shop e banho');
  r = await api('DELETE', `/api/categorias/${id}`, { token: tokenAdmin });
  assert.equal(r.status, 204);
});

test('comerciantes: criar exige login e dados válidos', async () => {
  const cats = (await api('GET', '/api/categorias')).dados;
  const feira = cats.find((c) => c.nome.startsWith('Feira')).id;
  const beleza = cats.find((c) => c.nome.startsWith('Beleza')).id;

  let r = await api('POST', '/api/comerciantes', { corpo: { nome: 'X', categoria_id: feira, bairro: 'Cajazeiras' } });
  assert.equal(r.status, 401);

  r = await api('POST', '/api/comerciantes', { token: tokenAna, corpo: { nome: 'Quitanda', categoria_id: 999, bairro: 'Cajazeiras' } });
  assert.equal(r.status, 422);

  r = await api('POST', '/api/comerciantes', { token: tokenAna, corpo: { nome: 'Quitanda', categoria_id: feira, bairro: 'Cajazeiras', latitude: -12.9 } });
  assert.equal(r.status, 422, 'latitude sem longitude deve falhar');

  r = await api('POST', '/api/comerciantes', {
    token: tokenAna,
    corpo: { nome: 'Quitanda da Ana', categoria_id: feira, bairro: 'Cajazeiras', whatsapp: '(71) 99999-0000',
      latitude: -12.9000, longitude: -38.4000, descricao: 'Verduras fresquinhas' },
  });
  assert.equal(r.status, 201);
  assert.equal(r.dados.whatsapp, '71999990000');
  assert.equal(r.dados.categoria, 'Feira e hortifrúti');
  idQuitanda = r.dados.id;

  r = await api('POST', '/api/comerciantes', {
    token: tokenBia,
    corpo: { nome: 'Salão da Bia', categoria_id: beleza, bairro: 'Cajazeiras', latitude: -12.9300, longitude: -38.4000 },
  });
  idSalao = r.dados.id;
});

test('comerciantes: busca por texto, categoria e proximidade', async () => {
  let r = await api('GET', '/api/comerciantes?q=verdura');
  assert.deepEqual(r.dados.itens.map((m) => m.id), [idQuitanda]);

  r = await api('GET', '/api/comerciantes?q=SALAO');
  assert.deepEqual(r.dados.itens.map((m) => m.id), [idSalao], 'busca ignora acentos e maiúsculas');

  // A 1 km da quitanda: só ela aparece; o salão está a ~3,3 km.
  r = await api('GET', '/api/comerciantes?lat=-12.905&lng=-38.4&raio=1');
  assert.deepEqual(r.dados.itens.map((m) => m.id), [idQuitanda]);
  assert.ok(r.dados.itens[0].distancia_km < 1);

  r = await api('GET', '/api/comerciantes?lat=-12.905&lng=-38.4&raio=5');
  assert.deepEqual(r.dados.itens.map((m) => m.id), [idQuitanda, idSalao], 'ordenado pela distância');

  r = await api('GET', '/api/comerciantes?lat=abc&lng=1');
  assert.equal(r.status, 400);

  r = await api('GET', '/api/bairros');
  assert.deepEqual(r.dados, [{ bairro: 'Cajazeiras', total: 2 }]);
});

test('comerciantes: só o dono ou o admin altera e exclui', async () => {
  let r = await api('PUT', `/api/comerciantes/${idQuitanda}`, { token: tokenBia, corpo: { nome: 'Invasão' } });
  assert.equal(r.status, 403);

  r = await api('PATCH', `/api/comerciantes/${idQuitanda}`, { token: tokenAna, corpo: { horario: 'Seg a sáb, 6h às 18h' } });
  assert.equal(r.status, 200);
  assert.equal(r.dados.horario, 'Seg a sáb, 6h às 18h');
  assert.equal(r.dados.nome, 'Quitanda da Ana', 'atualização parcial mantém os outros campos');

  r = await api('PUT', `/api/comerciantes/${idSalao}`, { token: tokenAdmin, corpo: { ativo: false } });
  assert.equal(r.dados.ativo, false);
  r = await api('GET', `/api/comerciantes/${idSalao}`);
  assert.equal(r.status, 404, 'inativo não aparece para o público');
  r = await api('GET', `/api/comerciantes/${idSalao}`, { token: tokenBia });
  assert.equal(r.status, 200, 'mas aparece para a dona');

  r = await api('GET', '/api/meus-negocios', { token: tokenBia });
  assert.equal(r.dados.length, 1);
});

test('serviços: CRUD pelo dono', async () => {
  let r = await api('POST', `/api/comerciantes/${idQuitanda}/servicos`, { token: tokenAna, corpo: { nome: 'Cesta de verduras', preco: 15 } });
  assert.equal(r.status, 201);
  idServico = r.dados.id;

  r = await api('POST', `/api/comerciantes/${idQuitanda}/servicos`, { token: tokenBia, corpo: { nome: 'Intruso' } });
  assert.equal(r.status, 403);

  r = await api('POST', `/api/comerciantes/${idQuitanda}/servicos`, { token: tokenAna, corpo: { nome: 'Preço negativo', preco: -1 } });
  assert.equal(r.status, 422);

  r = await api('PUT', `/api/servicos/${idServico}`, { token: tokenAna, corpo: { preco: 18 } });
  assert.equal(r.dados.preco, 18);
  assert.equal(r.dados.nome, 'Cesta de verduras');

  r = await api('GET', `/api/comerciantes/${idQuitanda}`);
  assert.equal(r.dados.servicos.length, 1);

  r = await api('GET', '/api/comerciantes?q=cesta');
  assert.equal(r.dados.total, 1, 'busca também encontra pelo nome do serviço');

  r = await api('DELETE', `/api/servicos/${idServico}`, { token: tokenAna });
  assert.equal(r.status, 204);
});

test('exclusão de comerciante remove os serviços (cascata)', async () => {
  await api('POST', `/api/comerciantes/${idQuitanda}/servicos`, { token: tokenAna, corpo: { nome: 'Temperos' } });
  const r = await api('DELETE', `/api/comerciantes/${idQuitanda}`, { token: tokenAna });
  assert.equal(r.status, 204);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM servicos WHERE comerciante_id = ?').get(idQuitanda).n, 0);
});

test('erros: JSON inválido, rota e método inexistentes', async () => {
  const r1 = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  assert.equal(r1.status, 400);
  assert.equal((await api('GET', '/api/nao-existe')).status, 404);
  assert.equal((await api('DELETE', '/api/saude')).status, 405);
});

test('front-end: index e manifest são servidos com cabeçalhos de segurança', async () => {
  const r = await fetch(`${base}/`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/html/);
  assert.ok(r.headers.get('content-security-policy'));
  const m = await fetch(`${base}/manifest.webmanifest`);
  assert.equal(m.status, 200);
  const t = await fetch(`${base}/../package.json`);
  assert.notEqual(t.status, 200);
});
