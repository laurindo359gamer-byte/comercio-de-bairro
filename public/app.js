'use strict';
/* Comércio de Bairro – front-end (PWA) em JavaScript puro.
   Rotas por hash: #/  #/negocio/:id  #/entrar  #/painel  #/painel/novo  #/painel/:id/editar */

const conteudo = document.getElementById('conteudo');
const CENTRO_SALVADOR = [-12.9714, -38.5014];

const estado = {
  token: lerArmazenado('token'),
  usuario: JSON.parse(lerArmazenado('usuario') || 'null'),
  categorias: [],
  posicao: null,
  busca: { q: '', categoria: '', bairro: '', raio: '2', pagina: 1, modo: 'lista' },
};

// ---------- utilidades ----------
function lerArmazenado(k) { try { return localStorage.getItem(k); } catch { return null; } }
function gravar(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* sem armazenamento */ } }

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function formatarTelefone(d) {
  if (!d) return '';
  const n = d.startsWith('55') && d.length > 11 ? d.slice(2) : d;
  return n.length === 11 ? `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}` : `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
}
const linkWhatsApp = (d) => `https://wa.me/${d.startsWith('55') ? d : '55' + d}`;
const dinheiro = (v) => (v === null || v === undefined ? 'A combinar' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
const distancia = (km) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`);

function avisar(texto, tipo = 'ok') {
  const el = document.getElementById('mensagem');
  el.textContent = texto;
  el.className = `mensagem ${tipo}`;
  el.hidden = false;
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => { el.hidden = true; }, 5000);
}

async function api(metodo, caminho, corpo) {
  const headers = {};
  if (corpo !== undefined) headers['Content-Type'] = 'application/json';
  if (estado.token) headers.Authorization = `Bearer ${estado.token}`;
  let r;
  try {
    r = await fetch(caminho, { method: metodo, headers, body: corpo !== undefined ? JSON.stringify(corpo) : undefined });
  } catch {
    throw Object.assign(new Error('Sem conexão com a internet. Tente de novo.'), { status: 0 });
  }
  const dados = r.status === 204 ? null : await r.json().catch(() => null);
  if (r.status === 401 && estado.token && caminho !== '/api/auth/login') sair(false);
  if (!r.ok) throw Object.assign(new Error(dados?.erro || 'Algo deu errado.'), { status: r.status, campos: dados?.campos });
  return dados;
}

function entrarComo({ token, usuario }) {
  estado.token = token;
  estado.usuario = usuario;
  gravar('token', token);
  gravar('usuario', JSON.stringify(usuario));
  atualizarMenu();
}
function sair(mostrar = true) {
  estado.token = null;
  estado.usuario = null;
  gravar('token', null);
  gravar('usuario', null);
  atualizarMenu();
  if (mostrar) { avisar('Você saiu da sua conta.'); location.hash = '#/'; }
}
function atualizarMenu() {
  const logado = !!estado.usuario;
  document.getElementById('link-entrar').hidden = logado;
  document.getElementById('botao-sair').hidden = !logado;
}
document.getElementById('botao-sair').addEventListener('click', () => sair());

async function carregarCategorias() {
  estado.categorias = await api('GET', '/api/categorias');
}

function pedirLocalizacao() {
  return new Promise((ok, falha) => {
    if (!navigator.geolocation) return falha(new Error('Seu aparelho não permite localização.'));
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => falha(new Error('Não foi possível obter sua localização. Verifique se a permissão está ativada.')),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}

// ---------- mapa (Leaflet, se disponível) ----------
const mapaDisponivel = () => typeof window.L !== 'undefined';
function criarMapa(elemento, centro = CENTRO_SALVADOR, zoom = 13) {
  if (!mapaDisponivel()) {
    elemento.innerHTML = '<p class="aviso">O mapa não carregou (verifique sua internet). A lista continua funcionando.</p>';
    return null;
  }
  const mapa = L.map(elemento).setView(centro, zoom);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; OpenStreetMap',
  }).addTo(mapa);
  return mapa;
}
function marcador(mapa, lat, lng, cor = '#0b6b3a') {
  return L.circleMarker([lat, lng], { radius: 10, color: '#fff', weight: 2, fillColor: cor, fillOpacity: 1 }).addTo(mapa);
}

// ---------- telas ----------
function cartao(m) {
  const contato = [];
  if (m.whatsapp) contato.push(`<a class="botao whatsapp" href="${linkWhatsApp(m.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>`);
  if (m.telefone) contato.push(`<a class="botao" href="tel:+55${esc(m.telefone)}">Ligar</a>`);
  return `
    <li class="cartao">
      <div class="cartao-icone" aria-hidden="true">${esc(m.categoria_icone)}</div>
      <div class="cartao-corpo">
        <h3><a href="#/negocio/${m.id}">${esc(m.nome)}</a></h3>
        <p class="detalhe">${esc(m.categoria)} · ${esc(m.bairro)}${m.distancia_km !== undefined ? ` · <strong>${distancia(m.distancia_km)}</strong>` : ''}</p>
        ${m.horario ? `<p class="detalhe">🕒 ${esc(m.horario)}</p>` : ''}
        ${m.atende_em_casa ? '<p class="detalhe">🏠 Atende em casa</p>' : ''}
        <div class="acoes">${contato.join('')}<a class="botao secundario" href="#/negocio/${m.id}">Ver detalhes</a></div>
      </div>
    </li>`;
}

async function telaBusca() {
  const b = estado.busca;
  await carregarCategorias();
  const bairros = await api('GET', '/api/bairros').catch(() => []);
  const opcoesCat = estado.categorias.map((c) => `<option value="${c.id}" ${String(c.id) === b.categoria ? 'selected' : ''}>${esc(c.icone)} ${esc(c.nome)}</option>`).join('');
  const opcoesBairro = bairros.map((x) => `<option ${x.bairro === b.bairro ? 'selected' : ''}>${esc(x.bairro)}</option>`).join('');

  conteudo.innerHTML = `
    <section class="cabecalho-busca">
      <h1>Encontre comércio e serviços no seu bairro</h1>
      <p>Quitandas, salões, oficinas, costureiras, feirantes e muito mais, perto de você.</p>
      <form id="form-busca" class="form-busca" role="search">
        <label for="q">O que você procura?</label>
        <div class="linha">
          <input id="q" name="q" type="search" placeholder="Ex.: costureira, acarajé, conserto de moto" value="${esc(b.q)}" autocomplete="off">
          <button type="submit" class="botao">Buscar</button>
        </div>
        <div class="filtros">
          <div><label for="categoria">Categoria</label>
            <select id="categoria" name="categoria"><option value="">Todas</option>${opcoesCat}</select></div>
          <div><label for="bairro">Bairro</label>
            <select id="bairro" name="bairro"><option value="">Todos</option>${opcoesBairro}</select></div>
          <div><label for="raio">Distância</label>
            <select id="raio" name="raio">${['1', '2', '5', '10'].map((r) => `<option value="${r}" ${r === b.raio ? 'selected' : ''}>Até ${r} km</option>`).join('')}</select></div>
        </div>
        <button type="button" id="perto" class="botao ${estado.posicao ? 'ativo' : 'secundario'}" aria-pressed="${!!estado.posicao}">
          📍 ${estado.posicao ? 'Mostrando perto de você (toque para desligar)' : 'Mostrar o que está perto de mim'}
        </button>
      </form>
    </section>
    <nav class="atalhos" aria-label="Atalhos por categoria">
      ${estado.categorias.filter((c) => c.total > 0).map((c) => `<button type="button" class="atalho" data-cat="${c.id}" aria-pressed="${String(c.id) === b.categoria}"><span aria-hidden="true">${esc(c.icone)}</span> ${esc(c.nome)}</button>`).join('')}
    </nav>
    ${b.q || b.categoria || b.bairro ? '<button type="button" id="limpar" class="botao secundario pequeno">✕ Limpar filtros</button>' : ''}
    <div class="alternar" role="group" aria-label="Forma de exibição">
      <button type="button" data-modo="lista" aria-pressed="${b.modo === 'lista'}">Lista</button>
      <button type="button" data-modo="mapa" aria-pressed="${b.modo === 'mapa'}">Mapa</button>
    </div>
    <p id="resumo" class="resumo" aria-live="polite">Carregando…</p>
    <div id="mapa-busca" class="mapa" ${b.modo === 'mapa' ? '' : 'hidden'}></div>
    <ul id="lista" class="lista" ${b.modo === 'lista' ? '' : 'hidden'}></ul>
    <div class="centro"><button type="button" id="mais" class="botao secundario" hidden>Ver mais resultados</button></div>`;

  const form = document.getElementById('form-busca');
  form.addEventListener('submit', (e) => { e.preventDefault(); lerFiltros(); executarBusca(true); });
  ['categoria', 'bairro', 'raio'].forEach((id) => document.getElementById(id).addEventListener('change', () => { lerFiltros(); executarBusca(true); }));
  document.getElementById('perto').addEventListener('click', async () => {
    if (estado.posicao) { estado.posicao = null; return telaBusca(); }
    try {
      avisar('Buscando sua localização…');
      estado.posicao = await pedirLocalizacao();
      telaBusca();
    } catch (e) { avisar(e.message, 'erro'); }
  });
  document.querySelectorAll('[data-modo]').forEach((bt) => bt.addEventListener('click', () => {
    b.modo = bt.dataset.modo;
    document.querySelectorAll('[data-modo]').forEach((x) => x.setAttribute('aria-pressed', x === bt));
    document.getElementById('lista').hidden = b.modo !== 'lista';
    document.getElementById('mapa-busca').hidden = b.modo !== 'mapa';
    if (b.modo === 'mapa') desenharMapaBusca();
  }));
  document.getElementById('mais').addEventListener('click', () => { b.pagina += 1; executarBusca(false); });
  document.querySelectorAll('[data-cat]').forEach((bt) => bt.addEventListener('click', () => {
    b.categoria = b.categoria === bt.dataset.cat ? '' : bt.dataset.cat;
    telaBusca();
  }));
  const limpar = document.getElementById('limpar');
  if (limpar) limpar.addEventListener('click', () => { b.q = ''; b.categoria = ''; b.bairro = ''; telaBusca(); });

  function lerFiltros() {
    b.q = form.q.value.trim();
    b.categoria = form.categoria.value;
    b.bairro = form.bairro.value;
    b.raio = form.raio.value;
  }
  await executarBusca(true);
}

let resultadosAtuais = [];
let mapaBusca = null;

async function executarBusca(reiniciar) {
  const b = estado.busca;
  if (reiniciar) { b.pagina = 1; resultadosAtuais = []; }
  const p = new URLSearchParams({ pagina: b.pagina, limite: 20 });
  if (b.q) p.set('q', b.q);
  if (b.categoria) p.set('categoria', b.categoria);
  if (b.bairro) p.set('bairro', b.bairro);
  if (estado.posicao) { p.set('lat', estado.posicao.lat); p.set('lng', estado.posicao.lng); p.set('raio', b.raio); }
  const resumo = document.getElementById('resumo');
  try {
    const r = await api('GET', `/api/comerciantes?${p}`);
    resultadosAtuais = resultadosAtuais.concat(r.itens);
    const lista = document.getElementById('lista');
    lista.innerHTML = resultadosAtuais.map(cartao).join('') ||
      '<li class="vazio">Nenhum resultado. Tente outra palavra, outra categoria ou aumente a distância.</li>';
    resumo.textContent = r.total === 1 ? '1 resultado encontrado.' : `${r.total} resultados encontrados.`;
    if (estado.posicao) resumo.textContent += ` Até ${b.raio} km de você.`;
    document.getElementById('mais').hidden = r.pagina >= r.paginas;
    if (b.modo === 'mapa') desenharMapaBusca();
  } catch (e) {
    resumo.textContent = e.message;
  }
}

function desenharMapaBusca() {
  const el = document.getElementById('mapa-busca');
  if (!el) return;
  if (mapaBusca) { mapaBusca.remove(); mapaBusca = null; }
  const centro = estado.posicao ? [estado.posicao.lat, estado.posicao.lng] : CENTRO_SALVADOR;
  mapaBusca = criarMapa(el, centro, estado.posicao ? 15 : 12);
  if (!mapaBusca) return;
  const pontos = [];
  if (estado.posicao) marcador(mapaBusca, estado.posicao.lat, estado.posicao.lng, '#1d4ed8').bindPopup('Você está aqui');
  for (const m of resultadosAtuais) {
    if (m.latitude === null || m.longitude === null) continue;
    pontos.push([m.latitude, m.longitude]);
    const popup = document.createElement('div');
    popup.innerHTML = `<strong>${esc(m.nome)}</strong><br>${esc(m.categoria)}<br><a href="#/negocio/${m.id}">Ver detalhes</a>`;
    marcador(mapaBusca, m.latitude, m.longitude).bindPopup(popup);
  }
  if (pontos.length && !estado.posicao) mapaBusca.fitBounds(pontos, { padding: [30, 30], maxZoom: 16 });
}

async function telaNegocio(id) {
  let m;
  try { m = await api('GET', `/api/comerciantes/${encodeURIComponent(id)}`); } catch (e) {
    conteudo.innerHTML = `<section><h1>Não encontrado</h1><p>${esc(e.message)}</p><a class="botao" href="#/">Voltar para a busca</a></section>`;
    return;
  }
  const dono = estado.usuario && (estado.usuario.papel === 'admin' || estado.usuario.id === m.usuario_id);
  const temGeo = m.latitude !== null && m.longitude !== null;
  conteudo.innerHTML = `
    <article class="negocio">
      <a href="#/" class="voltar">← Voltar para a busca</a>
      <h1><span aria-hidden="true">${esc(m.categoria_icone)}</span> ${esc(m.nome)}</h1>
      <p class="detalhe">${esc(m.categoria)} · ${esc(m.bairro)}${m.ativo ? '' : ' · <strong>(oculto da busca)</strong>'}</p>
      ${m.descricao ? `<p>${esc(m.descricao)}</p>` : ''}
      <dl class="info">
        ${m.endereco ? `<dt>Endereço</dt><dd>${esc(m.endereco)}</dd>` : ''}
        ${m.horario ? `<dt>Horário</dt><dd>${esc(m.horario)}</dd>` : ''}
        ${m.telefone ? `<dt>Telefone</dt><dd>${formatarTelefone(m.telefone)}</dd>` : ''}
        ${m.whatsapp ? `<dt>WhatsApp</dt><dd>${formatarTelefone(m.whatsapp)}</dd>` : ''}
        ${m.atende_em_casa ? '<dt>Atendimento</dt><dd>Também atende em casa</dd>' : ''}
      </dl>
      <div class="acoes">
        ${m.whatsapp ? `<a class="botao whatsapp" href="${linkWhatsApp(m.whatsapp)}" target="_blank" rel="noopener">Chamar no WhatsApp</a>` : ''}
        ${m.telefone ? `<a class="botao" href="tel:+55${esc(m.telefone)}">Ligar</a>` : ''}
        ${temGeo ? `<a class="botao secundario" href="https://www.google.com/maps/dir/?api=1&destination=${m.latitude},${m.longitude}" target="_blank" rel="noopener">Como chegar</a>` : ''}
        <button type="button" id="compartilhar" class="botao secundario">Compartilhar</button>
        ${dono ? `<a class="botao secundario" href="#/painel/${m.id}/editar">Editar</a>` : ''}
      </div>
      <h2>Produtos e serviços</h2>
      ${m.servicos.length ? `<table class="tabela"><thead><tr><th scope="col">Item</th><th scope="col">Preço</th></tr></thead><tbody>
        ${m.servicos.map((s) => `<tr><td>${esc(s.nome)}${s.descricao ? `<br><small>${esc(s.descricao)}</small>` : ''}</td><td>${dinheiro(s.preco)}</td></tr>`).join('')}
      </tbody></table>` : '<p>Nenhum serviço cadastrado ainda.</p>'}
      ${temGeo ? '<h2>Localização</h2><div id="mapa-negocio" class="mapa pequeno"></div>' : ''}
    </article>`;
  document.getElementById('compartilhar').addEventListener('click', async () => {
    const dados = { title: m.nome, text: `${m.nome} – ${m.categoria} no ${m.bairro}`, url: location.href };
    if (navigator.share) { try { await navigator.share(dados); } catch { /* cancelado */ } return; }
    try { await navigator.clipboard.writeText(location.href); avisar('Link copiado!'); } catch { avisar(location.href); }
  });
  if (temGeo) {
    const mapa = criarMapa(document.getElementById('mapa-negocio'), [m.latitude, m.longitude], 16);
    if (mapa) marcador(mapa, m.latitude, m.longitude);
  }
}

function mostrarErrosCampos(form, campos = {}) {
  form.querySelectorAll('.erro-campo').forEach((e) => e.remove());
  form.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid'));
  let primeiro = null;
  for (const [nome, msg] of Object.entries(campos)) {
    const input = form.elements[nome];
    if (!input) continue;
    input.setAttribute('aria-invalid', 'true');
    const p = document.createElement('p');
    p.className = 'erro-campo';
    p.id = `erro-${nome}`;
    p.textContent = msg;
    input.setAttribute('aria-describedby', p.id);
    input.insertAdjacentElement('afterend', p);
    primeiro = primeiro || input;
  }
  if (primeiro) primeiro.focus();
}

function telaEntrar() {
  conteudo.innerHTML = `
    <section class="cartao-form">
      <h1>Entrar</h1>
      <p>Para cadastrar ou editar o seu negócio, entre na sua conta ou crie uma.</p>
      <div class="alternar" role="group" aria-label="Escolha">
        <button type="button" data-aba="entrar" aria-pressed="true">Já tenho conta</button>
        <button type="button" data-aba="criar" aria-pressed="false">Criar conta</button>
      </div>
      <form id="form-entrar" novalidate>
        <label for="e-email">E-mail</label><input id="e-email" name="email" type="email" autocomplete="email" required>
        <label for="e-senha">Senha</label><input id="e-senha" name="senha" type="password" autocomplete="current-password" required>
        <button class="botao largo" type="submit">Entrar</button>
      </form>
      <form id="form-criar" novalidate hidden>
        <label for="c-nome">Seu nome</label><input id="c-nome" name="nome" autocomplete="name" required>
        <label for="c-email">E-mail</label><input id="c-email" name="email" type="email" autocomplete="email" required>
        <label for="c-senha">Senha (mínimo 8 caracteres)</label><input id="c-senha" name="senha" type="password" autocomplete="new-password" minlength="8" required>
        <button class="botao largo" type="submit">Criar conta</button>
      </form>
    </section>`;
  const fe = document.getElementById('form-entrar');
  const fc = document.getElementById('form-criar');
  document.querySelectorAll('[data-aba]').forEach((bt) => bt.addEventListener('click', () => {
    document.querySelectorAll('[data-aba]').forEach((x) => x.setAttribute('aria-pressed', x === bt));
    fe.hidden = bt.dataset.aba !== 'entrar';
    fc.hidden = bt.dataset.aba !== 'criar';
  }));
  const enviar = (form, caminho, sucesso) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const dados = Object.fromEntries(new FormData(form));
    try {
      entrarComo(await api('POST', caminho, dados));
      avisar(sucesso(estado.usuario));
      location.hash = '#/painel';
    } catch (err) {
      mostrarErrosCampos(form, err.campos);
      avisar(err.message, 'erro');
    }
  });
  enviar(fe, '/api/auth/login', (u) => `Olá, ${u.nome}!`);
  enviar(fc, '/api/auth/registrar', (u) => `Conta criada. Bem-vindo(a), ${u.nome}!`);
}

async function telaPainel() {
  if (!estado.usuario) { location.hash = '#/entrar'; return; }
  const lista = await api('GET', '/api/meus-negocios');
  conteudo.innerHTML = `
    <section>
      <h1>Meu negócio</h1>
      <p>Olá, ${esc(estado.usuario.nome)}. Aqui você cadastra e atualiza as informações que os vizinhos vão ver.</p>
      <a class="botao" href="#/painel/novo">+ Cadastrar negócio</a>
      <ul class="lista">
        ${lista.map((m) => `
          <li class="cartao">
            <div class="cartao-icone" aria-hidden="true">${esc(m.categoria_icone)}</div>
            <div class="cartao-corpo">
              <h3>${esc(m.nome)}</h3>
              <p class="detalhe">${esc(m.categoria)} · ${esc(m.bairro)} · ${m.ativo ? 'Visível na busca' : '<strong>Oculto da busca</strong>'}</p>
              <div class="acoes">
                <a class="botao" href="#/painel/${m.id}/editar">Editar</a>
                <a class="botao secundario" href="#/negocio/${m.id}">Ver como o cliente vê</a>
                <button type="button" class="botao perigo" data-excluir="${m.id}" data-nome="${esc(m.nome)}">Excluir</button>
              </div>
            </div>
          </li>`).join('') || '<li class="vazio">Você ainda não cadastrou nenhum negócio.</li>'}
      </ul>
    </section>`;
  conteudo.querySelectorAll('[data-excluir]').forEach((bt) => bt.addEventListener('click', async () => {
    if (!window.confirm(`Excluir "${bt.dataset.nome}"? Essa ação não pode ser desfeita.`)) return;
    try {
      await api('DELETE', `/api/comerciantes/${bt.dataset.excluir}`);
      avisar('Negócio excluído.');
      telaPainel();
    } catch (e) { avisar(e.message, 'erro'); }
  }));
}

async function telaFormulario(id) {
  if (!estado.usuario) { location.hash = '#/entrar'; return; }
  if (!estado.categorias.length) await carregarCategorias();
  let m = { nome: '', categoria_id: '', descricao: '', telefone: '', whatsapp: '', endereco: '', bairro: '', latitude: null, longitude: null, horario: '', atende_em_casa: false, ativo: true, servicos: [] };
  if (id) m = await api('GET', `/api/comerciantes/${encodeURIComponent(id)}`);
  const v = (x) => esc(x ?? '');
  conteudo.innerHTML = `
    <section class="cartao-form largo">
      <a href="#/painel" class="voltar">← Voltar</a>
      <h1>${id ? 'Editar negócio' : 'Cadastrar negócio'}</h1>
      <form id="form-negocio" novalidate>
        <label for="f-nome">Nome do negócio *</label>
        <input id="f-nome" name="nome" required maxlength="100" value="${v(m.nome)}">
        <label for="f-cat">Categoria *</label>
        <select id="f-cat" name="categoria_id" required>
          <option value="">Escolha…</option>
          ${estado.categorias.map((c) => `<option value="${c.id}" ${c.id === m.categoria_id ? 'selected' : ''}>${esc(c.icone)} ${esc(c.nome)}</option>`).join('')}
        </select>
        <label for="f-desc">O que você faz ou vende</label>
        <textarea id="f-desc" name="descricao" rows="3" maxlength="600">${v(m.descricao)}</textarea>
        <div class="duas-colunas">
          <div><label for="f-whats">WhatsApp (com DDD)</label><input id="f-whats" name="whatsapp" inputmode="tel" placeholder="(71) 99999-9999" value="${v(m.whatsapp && formatarTelefone(m.whatsapp))}"></div>
          <div><label for="f-tel">Telefone (com DDD)</label><input id="f-tel" name="telefone" inputmode="tel" value="${v(m.telefone && formatarTelefone(m.telefone))}"></div>
        </div>
        <label for="f-end">Endereço ou ponto de referência</label>
        <input id="f-end" name="endereco" maxlength="200" value="${v(m.endereco)}">
        <div class="duas-colunas">
          <div><label for="f-bairro">Bairro *</label><input id="f-bairro" name="bairro" required maxlength="80" value="${v(m.bairro)}"></div>
          <div><label for="f-hor">Horário de funcionamento</label><input id="f-hor" name="horario" maxlength="120" placeholder="Seg a sáb, 8h às 18h" value="${v(m.horario)}"></div>
        </div>
        <label class="marcar"><input type="checkbox" name="atende_em_casa" ${m.atende_em_casa ? 'checked' : ''}> Também atendo na casa do cliente</label>
        <label class="marcar"><input type="checkbox" name="ativo" ${m.ativo ? 'checked' : ''}> Mostrar meu negócio na busca</label>
        <fieldset>
          <legend>Localização no mapa</legend>
          <p class="detalhe">Esteja no local do negócio e toque no botão, ou toque no mapa para marcar o ponto.</p>
          <button type="button" id="usar-local" class="botao secundario">📍 Usar minha localização atual</button>
          <input type="hidden" name="latitude" value="${v(m.latitude)}"><input type="hidden" name="longitude" value="${v(m.longitude)}">
          <p id="coords" class="detalhe" aria-live="polite"></p>
          <div id="mapa-form" class="mapa pequeno"></div>
        </fieldset>
        <button class="botao largo" type="submit">${id ? 'Salvar alterações' : 'Cadastrar'}</button>
      </form>
      ${id ? `
      <h2>Produtos e serviços</h2>
      <ul id="lista-servicos" class="servicos">
        ${m.servicos.map((s) => `<li><span>${esc(s.nome)} – ${dinheiro(s.preco)}</span><button type="button" class="botao perigo pequeno" data-servico="${s.id}">Remover</button></li>`).join('') || '<li>Nenhum serviço ainda.</li>'}
      </ul>
      <form id="form-servico" class="duas-colunas" novalidate>
        <div><label for="s-nome">Novo item</label><input id="s-nome" name="nome" required maxlength="100" placeholder="Ex.: Barra de calça"></div>
        <div><label for="s-preco">Preço (R$, opcional)</label><input id="s-preco" name="preco" inputmode="decimal" placeholder="15,00"></div>
        <button class="botao" type="submit">Adicionar</button>
      </form>` : '<p class="detalhe">Depois de cadastrar, você poderá adicionar seus produtos e serviços.</p>'}
    </section>`;

  const form = document.getElementById('form-negocio');
  const coords = document.getElementById('coords');
  let mapa = null; let ponto = null;
  function definirPonto(lat, lng, centralizar) {
    form.latitude.value = lat.toFixed(6);
    form.longitude.value = lng.toFixed(6);
    coords.textContent = 'Ponto marcado no mapa.';
    if (mapa) {
      if (ponto) ponto.setLatLng([lat, lng]); else ponto = marcador(mapa, lat, lng);
      if (centralizar) mapa.setView([lat, lng], 17);
    }
  }
  const temPonto = m.latitude !== null && m.longitude !== null;
  mapa = criarMapa(document.getElementById('mapa-form'), temPonto ? [m.latitude, m.longitude] : CENTRO_SALVADOR, temPonto ? 17 : 12);
  if (mapa) mapa.on('click', (e) => definirPonto(e.latlng.lat, e.latlng.lng, false));
  if (temPonto) definirPonto(m.latitude, m.longitude, false);
  else coords.textContent = 'Nenhum ponto marcado ainda.';

  document.getElementById('usar-local').addEventListener('click', async () => {
    try { const p = await pedirLocalizacao(); definirPonto(p.lat, p.lng, true); } catch (e) { avisar(e.message, 'erro'); }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = form.elements;
    const dados = {
      nome: f.nome.value, categoria_id: f.categoria_id.value ? Number(f.categoria_id.value) : null,
      descricao: f.descricao.value, whatsapp: f.whatsapp.value || null, telefone: f.telefone.value || null,
      endereco: f.endereco.value, bairro: f.bairro.value, horario: f.horario.value,
      atende_em_casa: f.atende_em_casa.checked, ativo: f.ativo.checked,
      latitude: f.latitude.value ? Number(f.latitude.value) : null,
      longitude: f.longitude.value ? Number(f.longitude.value) : null,
    };
    try {
      const salvo = id ? await api('PUT', `/api/comerciantes/${id}`, dados) : await api('POST', '/api/comerciantes', dados);
      avisar(id ? 'Alterações salvas.' : 'Negócio cadastrado! Agora adicione seus produtos e serviços.');
      estado.categorias = [];
      location.hash = `#/painel/${salvo.id}/editar`;
      if (id) telaFormulario(id);
    } catch (err) {
      mostrarErrosCampos(form, err.campos);
      avisar(err.message, 'erro');
    }
  });

  if (id) {
    const fs = document.getElementById('form-servico');
    fs.addEventListener('submit', async (e) => {
      e.preventDefault();
      const preco = fs.preco.value.trim() ? Number(fs.preco.value.replace(/\./g, '').replace(',', '.')) : null;
      try {
        await api('POST', `/api/comerciantes/${id}/servicos`, { nome: fs.nome.value, preco });
        avisar('Item adicionado.');
        telaFormulario(id);
      } catch (err) { mostrarErrosCampos(fs, err.campos); avisar(err.message, 'erro'); }
    });
    conteudo.querySelectorAll('[data-servico]').forEach((bt) => bt.addEventListener('click', async () => {
      try { await api('DELETE', `/api/servicos/${bt.dataset.servico}`); telaFormulario(id); } catch (err) { avisar(err.message, 'erro'); }
    }));
  }
}

// ---------- roteamento ----------
async function rotear() {
  if (mapaBusca) { mapaBusca.remove(); mapaBusca = null; }
  const h = location.hash.replace(/^#/, '') || '/';
  const partes = h.split('/').filter(Boolean);
  document.querySelectorAll('[data-nav]').forEach((a) => a.removeAttribute('aria-current'));
  const nav = partes[0] === 'painel' ? 'painel' : partes[0] === 'entrar' ? 'entrar' : partes.length === 0 ? 'busca' : null;
  if (nav) document.querySelector(`[data-nav="${nav}"]`).setAttribute('aria-current', 'page');
  try {
    if (partes.length === 0) await telaBusca();
    else if (partes[0] === 'negocio' && partes[1]) await telaNegocio(partes[1]);
    else if (partes[0] === 'entrar') telaEntrar();
    else if (partes[0] === 'painel' && partes[1] === 'novo') await telaFormulario(null);
    else if (partes[0] === 'painel' && partes[2] === 'editar') await telaFormulario(partes[1]);
    else if (partes[0] === 'painel') await telaPainel();
    else location.hash = '#/';
  } catch (e) {
    conteudo.innerHTML = `<section><h1>Ops!</h1><p>${esc(e.message)}</p><a class="botao" href="#/">Voltar ao início</a></section>`;
  }
  if (rotear.jaCarregou) conteudo.focus();
  rotear.jaCarregou = true;
}

window.addEventListener('hashchange', rotear);
atualizarMenu();
rotear();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
