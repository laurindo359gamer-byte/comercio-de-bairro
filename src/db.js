'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const config = require('./config');

const CATEGORIAS_PADRAO = [
  ['Alimentação e mercearia', '🛒'],
  ['Feira e hortifrúti', '🥬'],
  ['Beleza e estética', '💇'],
  ['Oficina e conserto', '🔧'],
  ['Costura e reparos de roupa', '🧵'],
  ['Lanchonete e restaurante', '🍲'],
  ['Construção e reforma', '🧱'],
  ['Serviços domésticos', '🧹'],
  ['Outros serviços', '🏪'],
];

function abrirBanco(arquivo = config.banco) {
  if (arquivo !== ':memory:') fs.mkdirSync(path.dirname(arquivo), { recursive: true });
  const db = new DatabaseSync(arquivo);
  // Função usada na busca: ignora acentos e maiúsculas ("salao" encontra "Salão").
  db.function('normalizar', { deterministic: true }, (t) =>
    t === null ? null : String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase());
  db.exec(fs.readFileSync(config.schema, 'utf8'));
  const total = db.prepare('SELECT COUNT(*) AS n FROM categorias').get().n;
  if (total === 0) {
    const ins = db.prepare('INSERT INTO categorias (nome, icone) VALUES (?, ?)');
    for (const [nome, icone] of CATEGORIAS_PADRAO) ins.run(nome, icone);
  }
  return db;
}

module.exports = { abrirBanco, CATEGORIAS_PADRAO };
