'use strict';
// Hash de senha (scrypt) e tokens JWT (HS256) usando apenas o módulo crypto do Node.
const crypto = require('node:crypto');

function gerarHashSenha(senha) {
  const sal = crypto.randomBytes(16);
  const hash = crypto.scryptSync(senha, sal, 64);
  return `scrypt$${sal.toString('base64')}$${hash.toString('base64')}`;
}

function conferirSenha(senha, armazenado) {
  const [alg, salB64, hashB64] = String(armazenado).split('$');
  if (alg !== 'scrypt' || !salB64 || !hashB64) return false;
  const esperado = Buffer.from(hashB64, 'base64');
  const obtido = crypto.scryptSync(senha, Buffer.from(salB64, 'base64'), esperado.length);
  return crypto.timingSafeEqual(esperado, obtido);
}

const b64url = (buf) => Buffer.from(buf).toString('base64url');

function assinarToken(carga, segredo, validadeSegundos) {
  const agora = Math.floor(Date.now() / 1000);
  const cabecalho = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const corpo = b64url(JSON.stringify({ ...carga, iat: agora, exp: agora + validadeSegundos }));
  const assinatura = crypto.createHmac('sha256', segredo).update(`${cabecalho}.${corpo}`).digest('base64url');
  return `${cabecalho}.${corpo}.${assinatura}`;
}

function verificarToken(token, segredo) {
  const partes = String(token).split('.');
  if (partes.length !== 3) return null;
  const [cabecalho, corpo, assinatura] = partes;
  const esperada = crypto.createHmac('sha256', segredo).update(`${cabecalho}.${corpo}`).digest();
  const recebida = Buffer.from(assinatura, 'base64url');
  if (recebida.length !== esperada.length || !crypto.timingSafeEqual(recebida, esperada)) return null;
  try {
    const head = JSON.parse(Buffer.from(cabecalho, 'base64url').toString());
    if (head.alg !== 'HS256') return null;
    const carga = JSON.parse(Buffer.from(corpo, 'base64url').toString());
    if (typeof carga.exp !== 'number' || carga.exp < Math.floor(Date.now() / 1000)) return null;
    return carga;
  } catch {
    return null;
  }
}

module.exports = { gerarHashSenha, conferirSenha, assinarToken, verificarToken };
