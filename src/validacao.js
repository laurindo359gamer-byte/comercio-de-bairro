'use strict';
// Validação dos dados recebidos pela API. Cada regra: { tipo, obrigatorio, max, min, enum }.
const { ErroHttp } = require('./http');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function limparTelefone(v) {
  const digitos = String(v).replace(/\D/g, '');
  return digitos;
}

/**
 * Valida `entrada` conforme `regras`. Com `parcial = true` (atualização), só valida os campos enviados.
 * Retorna apenas os campos conhecidos, já normalizados. Lança ErroHttp 422 com a lista de erros.
 */
function validar(entrada, regras, parcial = false) {
  const dados = {};
  const erros = {};
  for (const [campo, r] of Object.entries(regras)) {
    let v = entrada[campo];
    const vazio = v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
    if (vazio) {
      if (v === undefined && parcial) continue;
      if (r.obrigatorio) erros[campo] = 'Campo obrigatório.';
      else if (v !== undefined) dados[campo] = r.tipo === 'booleano' ? 0 : null;
      continue;
    }
    switch (r.tipo) {
      case 'texto':
        if (typeof v !== 'string') { erros[campo] = 'Deve ser um texto.'; break; }
        v = v.trim();
        if (r.min && v.length < r.min) erros[campo] = `Mínimo de ${r.min} caracteres.`;
        else if (r.max && v.length > r.max) erros[campo] = `Máximo de ${r.max} caracteres.`;
        else if (r.enum && !r.enum.includes(v)) erros[campo] = `Valor deve ser: ${r.enum.join(', ')}.`;
        else dados[campo] = v;
        break;
      case 'email':
        if (typeof v !== 'string' || !EMAIL.test(v.trim()) || v.length > 120) erros[campo] = 'E-mail inválido.';
        else dados[campo] = v.trim().toLowerCase();
        break;
      case 'telefone': {
        const d = limparTelefone(v);
        if (d.length < 10 || d.length > 13) erros[campo] = 'Telefone deve ter DDD e número (10 a 13 dígitos).';
        else dados[campo] = d;
        break;
      }
      case 'numero': {
        const n = Number(v);
        if (!Number.isFinite(n)) erros[campo] = 'Deve ser um número.';
        else if (r.min !== undefined && n < r.min) erros[campo] = `Valor mínimo: ${r.min}.`;
        else if (r.max !== undefined && n > r.max) erros[campo] = `Valor máximo: ${r.max}.`;
        else dados[campo] = n;
        break;
      }
      case 'inteiro': {
        const n = Number(v);
        if (!Number.isInteger(n) || n < 1) erros[campo] = 'Deve ser um número inteiro positivo.';
        else dados[campo] = n;
        break;
      }
      case 'booleano':
        dados[campo] = v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0;
        break;
      default:
        throw new Error(`Tipo de regra desconhecido: ${r.tipo}`);
    }
  }
  if (Object.keys(erros).length) throw new ErroHttp(422, 'Dados inválidos.', erros);
  return dados;
}

const REGRAS = {
  registro: {
    nome: { tipo: 'texto', obrigatorio: true, min: 2, max: 80 },
    email: { tipo: 'email', obrigatorio: true },
    senha: { tipo: 'texto', obrigatorio: true, min: 8, max: 72 },
  },
  login: {
    email: { tipo: 'email', obrigatorio: true },
    senha: { tipo: 'texto', obrigatorio: true, max: 72 },
  },
  categoria: {
    nome: { tipo: 'texto', obrigatorio: true, min: 2, max: 60 },
    icone: { tipo: 'texto', max: 8 },
  },
  comerciante: {
    nome: { tipo: 'texto', obrigatorio: true, min: 2, max: 100 },
    categoria_id: { tipo: 'inteiro', obrigatorio: true },
    descricao: { tipo: 'texto', max: 600 },
    telefone: { tipo: 'telefone' },
    whatsapp: { tipo: 'telefone' },
    endereco: { tipo: 'texto', max: 200 },
    bairro: { tipo: 'texto', obrigatorio: true, min: 2, max: 80 },
    latitude: { tipo: 'numero', min: -90, max: 90 },
    longitude: { tipo: 'numero', min: -180, max: 180 },
    horario: { tipo: 'texto', max: 120 },
    atende_em_casa: { tipo: 'booleano' },
    ativo: { tipo: 'booleano' },
  },
  servico: {
    nome: { tipo: 'texto', obrigatorio: true, min: 2, max: 100 },
    descricao: { tipo: 'texto', max: 300 },
    preco: { tipo: 'numero', min: 0, max: 1000000 },
  },
};

module.exports = { validar, REGRAS };
