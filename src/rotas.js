'use strict';
// Endpoints da API RESTful.
const { ErroHttp, lerJson, Roteador } = require('./http');
const { validar, REGRAS } = require('./validacao');
const { gerarHashSenha, conferirSenha, assinarToken, verificarToken } = require('./auth');
const { distanciaKm, caixaDelimitadora } = require('./geo');

function criarRotas(db, config) {
  const r = new Roteador();

  // ---------- autenticação ----------
  function usuarioDoToken(req) {
    const h = req.headers.authorization || '';
    if (!h.startsWith('Bearer ')) return null;
    const carga = verificarToken(h.slice(7), config.jwtSegredo);
    if (!carga) return null;
    return db.prepare('SELECT id, nome, email, papel FROM usuarios WHERE id = ?').get(carga.sub) || null;
  }
  const exigirLogin = (ctx) => {
    ctx.usuario = usuarioDoToken(ctx.req);
    if (!ctx.usuario) throw new ErroHttp(401, 'Faça login para continuar.');
  };
  const exigirAdmin = (ctx) => {
    exigirLogin(ctx);
    if (ctx.usuario.papel !== 'admin') throw new ErroHttp(403, 'Apenas administradores podem fazer isso.');
  };
  const emitirToken = (u) => ({
    token: assinarToken({ sub: u.id, papel: u.papel }, config.jwtSegredo, config.jwtValidadeSegundos),
    usuario: { id: u.id, nome: u.nome, email: u.email, papel: u.papel },
  });

  // Limite simples de tentativas de login (por IP + e-mail), em memória.
  const tentativas = new Map();
  const JANELA_MS = 15 * 60 * 1000;
  const MAX_TENTATIVAS = 10;
  function controlarTentativas(chave, falhou) {
    const agora = Date.now();
    const t = tentativas.get(chave);
    if (!t || agora - t.inicio > JANELA_MS) {
      if (falhou) tentativas.set(chave, { inicio: agora, n: 1 });
      else tentativas.delete(chave);
      return;
    }
    if (falhou) t.n += 1;
    else tentativas.delete(chave);
  }
  function bloqueado(chave) {
    const t = tentativas.get(chave);
    return t && Date.now() - t.inicio <= JANELA_MS && t.n >= MAX_TENTATIVAS;
  }

  r.get('/api/saude', () => ({ status: 'ok', horario: new Date().toISOString() }));

  r.post('/api/auth/registrar', async (ctx) => {
    const d = validar(await lerJson(ctx.req), REGRAS.registro);
    if (db.prepare('SELECT 1 FROM usuarios WHERE email = ?').get(d.email)) {
      throw new ErroHttp(409, 'Este e-mail já está cadastrado.');
    }
    const info = db.prepare('INSERT INTO usuarios (nome, email, senha_hash) VALUES (?, ?, ?)')
      .run(d.nome, d.email, gerarHashSenha(d.senha));
    const u = db.prepare('SELECT id, nome, email, papel FROM usuarios WHERE id = ?').get(info.lastInsertRowid);
    return [201, emitirToken(u)];
  });

  r.post('/api/auth/login', async (ctx) => {
    const d = validar(await lerJson(ctx.req), REGRAS.login);
    const chave = `${ctx.req.socket.remoteAddress}|${d.email}`;
    if (bloqueado(chave)) throw new ErroHttp(429, 'Muitas tentativas. Aguarde 15 minutos e tente de novo.');
    const u = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(d.email);
    const ok = u && conferirSenha(d.senha, u.senha_hash);
    controlarTentativas(chave, !ok);
    if (!ok) throw new ErroHttp(401, 'E-mail ou senha incorretos.');
    return emitirToken(u);
  });

  r.get('/api/auth/eu', (ctx) => {
    exigirLogin(ctx);
    return ctx.usuario;
  });

  // ---------- categorias ----------
  const contarPorCategoria = `
    SELECT c.id, c.nome, c.icone, COUNT(m.id) AS total
    FROM categorias c LEFT JOIN comerciantes m ON m.categoria_id = c.id AND m.ativo = 1
    GROUP BY c.id ORDER BY c.nome`;

  r.get('/api/categorias', () => db.prepare(contarPorCategoria).all());

  r.post('/api/categorias', async (ctx) => {
    exigirAdmin(ctx);
    const d = validar(await lerJson(ctx.req), REGRAS.categoria);
    if (db.prepare('SELECT 1 FROM categorias WHERE nome = ?').get(d.nome)) throw new ErroHttp(409, 'Categoria já existe.');
    const info = db.prepare('INSERT INTO categorias (nome, icone) VALUES (?, ?)').run(d.nome, d.icone || '🏪');
    return [201, db.prepare('SELECT * FROM categorias WHERE id = ?').get(info.lastInsertRowid)];
  });

  r.put('/api/categorias/:id', async (ctx) => {
    exigirAdmin(ctx);
    const atual = db.prepare('SELECT * FROM categorias WHERE id = ?').get(Number(ctx.params.id));
    if (!atual) throw new ErroHttp(404, 'Categoria não encontrada.');
    const d = validar(await lerJson(ctx.req), REGRAS.categoria, true);
    const novo = { ...atual, ...d };
    if (d.nome && db.prepare('SELECT 1 FROM categorias WHERE nome = ? AND id <> ?').get(d.nome, atual.id)) {
      throw new ErroHttp(409, 'Já existe outra categoria com esse nome.');
    }
    db.prepare('UPDATE categorias SET nome = ?, icone = ? WHERE id = ?').run(novo.nome, novo.icone || '🏪', atual.id);
    return db.prepare('SELECT * FROM categorias WHERE id = ?').get(atual.id);
  });

  r.delete('/api/categorias/:id', (ctx) => {
    exigirAdmin(ctx);
    const id = Number(ctx.params.id);
    if (!db.prepare('SELECT 1 FROM categorias WHERE id = ?').get(id)) throw new ErroHttp(404, 'Categoria não encontrada.');
    if (db.prepare('SELECT 1 FROM comerciantes WHERE categoria_id = ?').get(id)) {
      throw new ErroHttp(409, 'Há comerciantes nesta categoria. Mova-os antes de excluir.');
    }
    db.prepare('DELETE FROM categorias WHERE id = ?').run(id);
    return [204, null];
  });

  // ---------- comerciantes ----------
  const SELECT_COMERCIANTE = `
    SELECT m.*, c.nome AS categoria, c.icone AS categoria_icone
    FROM comerciantes m JOIN categorias c ON c.id = m.categoria_id`;

  const formatar = (m) => m && { ...m, ativo: !!m.ativo, atende_em_casa: !!m.atende_em_casa };

  function buscarComerciante(id) {
    return db.prepare(`${SELECT_COMERCIANTE} WHERE m.id = ?`).get(Number(id));
  }
  function podeEditar(ctx, m) {
    exigirLogin(ctx);
    if (ctx.usuario.papel !== 'admin' && m.usuario_id !== ctx.usuario.id) {
      throw new ErroHttp(403, 'Você só pode alterar os seus próprios negócios.');
    }
  }
  function conferirCategoria(id) {
    if (id !== undefined && !db.prepare('SELECT 1 FROM categorias WHERE id = ?').get(id)) {
      throw new ErroHttp(422, 'Dados inválidos.', { categoria_id: 'Categoria não existe.' });
    }
  }
  function conferirCoordenadas(d) {
    const temLat = d.latitude !== undefined && d.latitude !== null;
    const temLon = d.longitude !== undefined && d.longitude !== null;
    if (temLat !== temLon) {
      throw new ErroHttp(422, 'Dados inválidos.', { latitude: 'Informe latitude e longitude juntas.' });
    }
  }

  r.get('/api/comerciantes', (ctx) => {
    const q = ctx.url.searchParams;
    const filtros = ['m.ativo = 1'];
    const valores = [];
    const texto = (q.get('q') || '').trim().slice(0, 80);
    if (texto) {
      filtros.push(`(normalizar(m.nome) LIKE ? OR normalizar(m.descricao) LIKE ? OR normalizar(c.nome) LIKE ?
        OR EXISTS (SELECT 1 FROM servicos s WHERE s.comerciante_id = m.id AND normalizar(s.nome) LIKE ?))`);
      const semAcento = texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
      const like = `%${semAcento.replace(/[%_]/g, '')}%`;
      valores.push(like, like, like, like);
    }
    if (q.get('categoria')) { filtros.push('m.categoria_id = ?'); valores.push(Number(q.get('categoria'))); }
    if (q.get('bairro')) { filtros.push('m.bairro = ?'); valores.push(q.get('bairro')); }

    const lat = q.get('lat') !== null ? Number(q.get('lat')) : null;
    const lng = q.get('lng') !== null ? Number(q.get('lng')) : null;
    const usarGeo = lat !== null && lng !== null;
    let raio = null;
    if (usarGeo) {
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        throw new ErroHttp(400, 'Parâmetros lat/lng inválidos.');
      }
      raio = Math.min(Math.max(Number(q.get('raio')) || 2, 0.1), 50);
      const cx = caixaDelimitadora(lat, lng, raio);
      filtros.push('m.latitude BETWEEN ? AND ? AND m.longitude BETWEEN ? AND ?');
      valores.push(cx.latMin, cx.latMax, cx.lonMin, cx.lonMax);
    }

    let lista = db.prepare(`${SELECT_COMERCIANTE} WHERE ${filtros.join(' AND ')} ORDER BY m.nome`).all(...valores);
    if (usarGeo) {
      lista = lista
        .map((m) => ({ ...m, distancia_km: Math.round(distanciaKm(lat, lng, m.latitude, m.longitude) * 100) / 100 }))
        .filter((m) => m.distancia_km <= raio)
        .sort((a, b) => a.distancia_km - b.distancia_km);
    }
    const limite = Math.min(Math.max(Number(q.get('limite')) || 20, 1), 100);
    const pagina = Math.max(Number(q.get('pagina')) || 1, 1);
    const total = lista.length;
    const itens = lista.slice((pagina - 1) * limite, pagina * limite).map(formatar);
    return { total, pagina, limite, paginas: Math.max(Math.ceil(total / limite), 1), raio_km: raio, itens };
  });

  r.get('/api/bairros', () =>
    db.prepare('SELECT bairro, COUNT(*) AS total FROM comerciantes WHERE ativo = 1 GROUP BY bairro ORDER BY bairro').all());

  r.get('/api/meus-negocios', (ctx) => {
    exigirLogin(ctx);
    return db.prepare(`${SELECT_COMERCIANTE} WHERE m.usuario_id = ? ORDER BY m.nome`).all(ctx.usuario.id).map(formatar);
  });

  r.get('/api/comerciantes/:id', (ctx) => {
    const m = buscarComerciante(ctx.params.id);
    if (!m) throw new ErroHttp(404, 'Comerciante não encontrado.');
    if (!m.ativo) {
      const u = usuarioDoToken(ctx.req);
      if (!u || (u.papel !== 'admin' && u.id !== m.usuario_id)) throw new ErroHttp(404, 'Comerciante não encontrado.');
    }
    const servicos = db.prepare('SELECT * FROM servicos WHERE comerciante_id = ? ORDER BY nome').all(m.id);
    return { ...formatar(m), servicos };
  });

  r.post('/api/comerciantes', async (ctx) => {
    exigirLogin(ctx);
    const d = validar(await lerJson(ctx.req), REGRAS.comerciante);
    conferirCategoria(d.categoria_id);
    conferirCoordenadas(d);
    const info = db.prepare(`
      INSERT INTO comerciantes (usuario_id, categoria_id, nome, descricao, telefone, whatsapp, endereco, bairro,
        latitude, longitude, horario, atende_em_casa, ativo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      ctx.usuario.id, d.categoria_id, d.nome, d.descricao || '', d.telefone ?? null, d.whatsapp ?? null,
      d.endereco || '', d.bairro, d.latitude ?? null, d.longitude ?? null, d.horario || '',
      d.atende_em_casa ?? 0, d.ativo ?? 1);
    return [201, formatar(buscarComerciante(info.lastInsertRowid))];
  });

  r.put('/api/comerciantes/:id', async (ctx) => {
    const m = buscarComerciante(ctx.params.id);
    if (!m) throw new ErroHttp(404, 'Comerciante não encontrado.');
    podeEditar(ctx, m);
    const d = validar(await lerJson(ctx.req), REGRAS.comerciante, true);
    conferirCategoria(d.categoria_id);
    const novo = { ...m, ...d };
    conferirCoordenadas(novo);
    db.prepare(`
      UPDATE comerciantes SET categoria_id = ?, nome = ?, descricao = ?, telefone = ?, whatsapp = ?, endereco = ?,
        bairro = ?, latitude = ?, longitude = ?, horario = ?, atende_em_casa = ?, ativo = ?, atualizado_em = datetime('now')
      WHERE id = ?`).run(
      novo.categoria_id, novo.nome, novo.descricao ?? '', novo.telefone, novo.whatsapp, novo.endereco ?? '',
      novo.bairro, novo.latitude, novo.longitude, novo.horario ?? '', novo.atende_em_casa ? 1 : 0, novo.ativo ? 1 : 0, m.id);
    return formatar(buscarComerciante(m.id));
  });

  r.delete('/api/comerciantes/:id', (ctx) => {
    const m = buscarComerciante(ctx.params.id);
    if (!m) throw new ErroHttp(404, 'Comerciante não encontrado.');
    podeEditar(ctx, m);
    db.prepare('DELETE FROM comerciantes WHERE id = ?').run(m.id);
    return [204, null];
  });

  // ---------- serviços ----------
  r.get('/api/comerciantes/:id/servicos', (ctx) => {
    const m = buscarComerciante(ctx.params.id);
    if (!m || !m.ativo) throw new ErroHttp(404, 'Comerciante não encontrado.');
    return db.prepare('SELECT * FROM servicos WHERE comerciante_id = ? ORDER BY nome').all(m.id);
  });

  r.post('/api/comerciantes/:id/servicos', async (ctx) => {
    const m = buscarComerciante(ctx.params.id);
    if (!m) throw new ErroHttp(404, 'Comerciante não encontrado.');
    podeEditar(ctx, m);
    const d = validar(await lerJson(ctx.req), REGRAS.servico);
    const info = db.prepare('INSERT INTO servicos (comerciante_id, nome, descricao, preco) VALUES (?, ?, ?, ?)')
      .run(m.id, d.nome, d.descricao || '', d.preco ?? null);
    return [201, db.prepare('SELECT * FROM servicos WHERE id = ?').get(info.lastInsertRowid)];
  });

  function servicoComDono(ctx) {
    const s = db.prepare('SELECT * FROM servicos WHERE id = ?').get(Number(ctx.params.id));
    if (!s) throw new ErroHttp(404, 'Serviço não encontrado.');
    podeEditar(ctx, buscarComerciante(s.comerciante_id));
    return s;
  }

  r.put('/api/servicos/:id', async (ctx) => {
    const s = servicoComDono(ctx);
    const d = validar(await lerJson(ctx.req), REGRAS.servico, true);
    const novo = { ...s, ...d };
    db.prepare('UPDATE servicos SET nome = ?, descricao = ?, preco = ? WHERE id = ?')
      .run(novo.nome, novo.descricao ?? '', novo.preco, s.id);
    return db.prepare('SELECT * FROM servicos WHERE id = ?').get(s.id);
  });

  r.delete('/api/servicos/:id', (ctx) => {
    const s = servicoComDono(ctx);
    db.prepare('DELETE FROM servicos WHERE id = ?').run(s.id);
    return [204, null];
  });

  return r;
}

module.exports = { criarRotas };
