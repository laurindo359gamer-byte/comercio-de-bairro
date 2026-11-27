-- Plataforma de Mapeamento e Apoio ao Comércio Popular de Bairro
-- Modelo físico (SQLite; compatível com PostgreSQL com pequenos ajustes de tipos)

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS usuarios (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nome          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE,
  senha_hash    TEXT    NOT NULL,
  papel         TEXT    NOT NULL DEFAULT 'comerciante' CHECK (papel IN ('comerciante', 'admin')),
  criado_em     TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categorias (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  nome   TEXT NOT NULL UNIQUE,
  icone  TEXT NOT NULL DEFAULT '🏪'
);

CREATE TABLE IF NOT EXISTS comerciantes (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id     INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  categoria_id   INTEGER NOT NULL REFERENCES categorias(id) ON DELETE RESTRICT,
  nome           TEXT    NOT NULL,
  descricao      TEXT    NOT NULL DEFAULT '',
  telefone       TEXT,
  whatsapp       TEXT,
  endereco       TEXT    NOT NULL DEFAULT '',
  bairro         TEXT    NOT NULL,
  latitude       REAL    CHECK (latitude  BETWEEN -90  AND 90),
  longitude      REAL    CHECK (longitude BETWEEN -180 AND 180),
  horario        TEXT    NOT NULL DEFAULT '',
  atende_em_casa INTEGER NOT NULL DEFAULT 0 CHECK (atende_em_casa IN (0, 1)),
  ativo          INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
  criado_em      TEXT    NOT NULL DEFAULT (datetime('now')),
  atualizado_em  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_comerciantes_categoria ON comerciantes(categoria_id);
CREATE INDEX IF NOT EXISTS idx_comerciantes_bairro    ON comerciantes(bairro);
CREATE INDEX IF NOT EXISTS idx_comerciantes_geo       ON comerciantes(latitude, longitude);

CREATE TABLE IF NOT EXISTS servicos (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  comerciante_id INTEGER NOT NULL REFERENCES comerciantes(id) ON DELETE CASCADE,
  nome           TEXT    NOT NULL,
  descricao      TEXT    NOT NULL DEFAULT '',
  preco          REAL    CHECK (preco IS NULL OR preco >= 0)
);

CREATE INDEX IF NOT EXISTS idx_servicos_comerciante ON servicos(comerciante_id);
