'use strict';
const path = require('node:path');

const raiz = path.resolve(__dirname, '..');

module.exports = {
  porta: Number(process.env.PORT) || 3000,
  // Caminho do arquivo do banco. Use ":memory:" nos testes.
  banco: process.env.DB_PATH || path.join(raiz, 'dados', 'comercio.db'),
  // Em produção, JWT_SECRET deve ser definido (o servidor recusa iniciar sem ele).
  jwtSegredo: process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? null : 'segredo-apenas-para-desenvolvimento'),
  jwtValidadeSegundos: Number(process.env.JWT_EXPIRES_IN) || 60 * 60 * 8, // 8 horas
  origemPermitida: process.env.CORS_ORIGIN || '*',
  pastaPublica: path.join(raiz, 'public'),
  schema: path.join(raiz, 'db', 'schema.sql'),
};
