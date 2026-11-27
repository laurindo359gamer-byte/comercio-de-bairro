'use strict';
// Cria o usuário administrador e, opcionalmente, os 20 negócios do cenário simulado (fictícios).
// Uso:
//   ADMIN_EMAIL=admin@associacao.org ADMIN_SENHA='senha-forte' npm run seed
//   npm run seed -- --exemplos      (inclui os 20 negócios fictícios do cenário simulado)
const config = require('../src/config');
const { abrirBanco } = require('../src/db');
const { gerarHashSenha } = require('../src/auth');

const db = abrirBanco();
const email = (process.env.ADMIN_EMAIL || 'admin@comerciodebairro.local').toLowerCase();
const senha = process.env.ADMIN_SENHA;

let admin = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
if (!admin) {
  if (!senha || senha.length < 8) {
    console.error('Defina ADMIN_SENHA (mínimo 8 caracteres) para criar o administrador.');
    process.exit(1);
  }
  const info = db.prepare("INSERT INTO usuarios (nome, email, senha_hash, papel) VALUES (?, ?, ?, 'admin')")
    .run('Administrador da Associação', email, gerarHashSenha(senha));
  admin = { id: Number(info.lastInsertRowid) };
  console.log(`Administrador criado: ${email}`);
} else {
  console.log(`Administrador já existe: ${email}`);
}

if (process.argv.includes('--exemplos')) {
  const cat = (nome) => db.prepare('SELECT id FROM categorias WHERE nome = ?').get(nome).id;
  // Dados FICTÍCIOS, apenas para demonstração. Remova-os antes de cadastrar os comerciantes reais.
  // CENÁRIO SIMULADO (dados fictícios) usado no projeto, com autorização dos professores.
  // Remova estes cadastros antes de usar a plataforma com comerciantes reais.
  const exemplos = [
    ['Acarajé da Dona Maria', 'Lanchonete e restaurante', 'Acarajé, abará e cocada feitos na hora.', -12.9004, -38.4002, 'Seg a sáb, 15h às 21h', '71988887777', [['Acarajé completo', 12.5], ['Abará', 10]]],
    ['Quitanda Bom Preço', 'Feira e hortifrúti', 'Frutas, verduras e temperos frescos todos os dias.', -12.8996, -38.4046, 'Seg a sáb, 6h às 18h', '71988881001', [['Cesta de verduras', 15], ['Dúzia de banana', 6]]],
    ['Salão Beleza Negra', 'Beleza e estética', 'Tranças, cortes, escova e tratamento capilar.', -12.9012, -38.4021, 'Ter a sáb, 9h às 19h', '71988881002', [['Box braids', 180], ['Corte feminino', 40]]],
    ['Oficina do Neném', 'Oficina e conserto', 'Conserto de motos e bicicletas.', -12.8978, -38.4071, 'Seg a sex, 8h às 17h', '71988881003', [['Troca de óleo (moto)', 35], ['Revisão de bicicleta', 30]]],
    ['Costura da Tia Lúcia', 'Costura e reparos de roupa', 'Ajustes, barras, consertos e reformas de roupas.', -12.9031, -38.4058, 'Seg a sex, 8h às 18h', '71988881004', [['Barra de calça', 15], ['Troca de zíper', 20]]],
    ['Mercadinho Dois Irmãos', 'Alimentação e mercearia', 'Mercearia com frios, bebidas e produtos de limpeza.', -12.8989, -38.4030, 'Todos os dias, 7h às 21h', '71988881005', [['Entrega no bairro', 0]]],
    ['Barbearia Estilo Cajá', 'Beleza e estética', 'Corte masculino, barba e pigmentação.', -12.9020, -38.4065, 'Ter a dom, 9h às 20h', '71988881006', [['Corte', 30], ['Corte e barba', 45]]],
    ['Seu Zé Eletricista', 'Construção e reforma', 'Instalações e reparos elétricos residenciais.', -12.8968, -38.4012, 'Seg a sáb, 7h às 17h', '71988881007', [['Troca de tomada', 25], ['Visita técnica', 50]]],
    ['Banca de Peixe do Rogério', 'Feira e hortifrúti', 'Peixes e mariscos frescos na feira do bairro.', -12.9008, -38.4080, 'Qua a dom, 5h às 13h', '71988881008', [['Kg de tainha', 28]]],
    ['Doces da Cris', 'Lanchonete e restaurante', 'Bolos caseiros, docinhos e tortas por encomenda.', -12.9040, -38.4025, 'Encomendas todos os dias', '71988881009', [['Bolo de aipim (kg)', 35], ['Cento de brigadeiro', 70]]],
    ['Assistência Celular Cajá', 'Oficina e conserto', 'Troca de tela, bateria e conector de celulares.', -12.8992, -38.4058, 'Seg a sáb, 9h às 19h', '71988881010', [['Troca de bateria', 90], ['Película', 20]]],
    ['Faxina com Dona Rita', 'Serviços domésticos', 'Faxina residencial e passadoria.', -12.9050, -38.4040, 'Seg a sex', '71988881011', [['Diária de faxina', 150], ['Passar roupa (cesto)', 50]]],
    ['Manicure da Jéssica', 'Beleza e estética', 'Manicure, pedicure e alongamento de unhas.', -12.9001, -38.4090, 'Ter a sáb, 9h às 18h', '71988881012', [['Mão e pé', 45]]],
    ['Padaria Pão Quentinho', 'Alimentação e mercearia', 'Pão francês, bolos e café da manhã.', -12.8982, -38.4000, 'Todos os dias, 5h30 às 20h', '71988881013', [['Pão francês (unidade)', 0.8]]],
    ['Mestre de Obras Valdo', 'Construção e reforma', 'Pequenas reformas, reboco, piso e pintura.', -12.9060, -38.4070, 'Seg a sáb, 7h às 16h', '71988881014', [['Orçamento', 0]]],
    ['Borracharia do Tonho', 'Oficina e conserto', 'Conserto de pneus de carro, moto e bicicleta.', -12.8960, -38.4050, 'Todos os dias, 7h às 19h', '71988881015', [['Remendo de pneu', 20]]],
    ['Marmitaria Sabor Baiano', 'Lanchonete e restaurante', 'Marmitas com comida caseira baiana.', -12.9025, -38.3995, 'Seg a sáb, 11h às 15h', '71988881016', [['Marmita média', 18], ['Marmita grande', 22]]],
    ['Ateliê de Costura Arte Fina', 'Costura e reparos de roupa', 'Roupas sob medida e fardamento escolar.', -12.9045, -38.4100, 'Seg a sex, 9h às 17h', '71988881017', [['Calça sob medida', 120]]],
    ['Hortifrúti da Feira de Cajazeiras', 'Feira e hortifrúti', 'Legumes, frutas e ovos direto do produtor.', -12.8975, -38.4085, 'Ter a dom, 6h às 14h', '71988881018', [['Bandeja de ovos (30)', 22]]],
    ['Chaveiro e Consertos Rápidos', 'Outros serviços', 'Cópia de chaves, abertura de portas e amolação.', -12.9015, -38.4045, 'Seg a sáb, 8h às 18h', '71988881019', [['Cópia de chave', 10], ['Abertura de porta', 60]]],
  ];
  const insC = db.prepare(`INSERT INTO comerciantes (usuario_id, categoria_id, nome, descricao, telefone, whatsapp,
    endereco, bairro, latitude, longitude, horario) VALUES (?, ?, ?, ?, NULL, ?, '', 'Cajazeiras', ?, ?, ?)`);
  const insS = db.prepare('INSERT INTO servicos (comerciante_id, nome, preco) VALUES (?, ?, ?)');
  let n = 0;
  for (const [nome, categoria, desc, lat, lng, horario, whats, servicos] of exemplos) {
    if (db.prepare('SELECT 1 FROM comerciantes WHERE nome = ?').get(nome)) continue;
    const id = insC.run(admin.id, cat(categoria), nome, desc, whats, lat, lng, horario).lastInsertRowid;
    for (const [s, p] of servicos) insS.run(id, s, p || null);
    n++;
  }
  console.log(`${n} negócios do cenário simulado inseridos em ${config.banco}.`);
}
db.close();
