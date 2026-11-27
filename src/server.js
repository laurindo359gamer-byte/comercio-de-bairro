'use strict';
const config = require('./config');
const { abrirBanco } = require('./db');
const { criarApp } = require('./app');

const db = abrirBanco();
const servidor = criarApp(db, config);

servidor.listen(config.porta, () => {
  console.log(`Comércio de Bairro rodando em http://localhost:${config.porta}`);
});

function encerrar() {
  servidor.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', encerrar);
process.on('SIGTERM', encerrar);
