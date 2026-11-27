# Comércio de Bairro

**Plataforma de Mapeamento e Apoio ao Comércio Popular de Bairro**: Projeto de Extensão IV, Ciência da Computação, UNIJORGE (Salvador, 2026.2).
Autores: **Solon Martinez Padilha** e **Lucas Batista Ferreira**.

Aplicação web responsiva (PWA) que funciona como um catálogo comunitário com mapa. Pequenos comerciantes,
prestadores de serviço e feirantes cadastram seus negócios, e os moradores encontram o que precisam perto de casa.

## O que a plataforma faz

**Para os moradores (sem precisar de conta):**
- buscar por palavra (ex.: "costureira", "acarajé"), ignorando acentos;
- filtrar por categoria e por bairro;
- ver só o que está perto (raio de 1, 2, 5 ou 10 km a partir da localização do celular);
- ver os resultados em lista ou no mapa;
- chamar no WhatsApp, ligar, pedir rota ("Como chegar") e compartilhar o negócio.

**Para os comerciantes (com conta):**
- criar conta e entrar (login com JWT);
- cadastrar um ou mais negócios, com categoria, descrição, contatos, horário e endereço;
- marcar a localização com o GPS do celular ou tocando no mapa;
- cadastrar produtos e serviços com preço de referência;
- ocultar o negócio da busca temporariamente, editar ou excluir.

**Para a associação de moradores (administrador):**
- gerenciar categorias;
- editar ou ocultar qualquer cadastro (moderação).

**PWA:** pode ser instalado na tela inicial do celular e abre mesmo sem internet, mostrando a última busca feita.

## Tecnologias

| Camada | Escolha | Por quê |
|---|---|---|
| Back-end | Node.js 22, módulo `http` nativo | Sem dependências externas: instala e roda com um comando |
| Banco de dados | SQL (SQLite via `node:sqlite`) | Arquivo único, ideal para o piloto; o esquema é compatível com PostgreSQL |
| Autenticação | JWT HS256 + senha com hash scrypt | Implementado com o módulo `crypto` do Node |
| Front-end | HTML, CSS e JavaScript puro, PWA (manifest + service worker) | Leve para celulares simples |
| Mapa | Leaflet + OpenStreetMap | Gratuito, sem chave de API |
| Testes | `node:test` (12 testes automatizados) | Nativo do Node |
| CI/CD | GitHub Actions → Docker → Render | Testa, gera a imagem e publica a cada push na `main` |

## Como rodar no seu computador

Pré-requisito: **Node.js 22.13 ou mais recente** ([nodejs.org](https://nodejs.org)). Não precisa de `npm install`.

```bash
# 1. criar o administrador e os 20 negócios FICTÍCIOS do cenário simulado
ADMIN_SENHA='uma-senha-forte' npm run seed -- --exemplos

# 2. iniciar
npm start
# abra http://localhost:3000
```

No Windows (PowerShell): `$env:ADMIN_SENHA='uma-senha-forte'; npm run seed -- --exemplos`.

O administrador padrão é `admin@comerciodebairro.local` (troque com a variável `ADMIN_EMAIL`).
Os 20 negócios criados com `--exemplos` são fictícios (cenário simulado do projeto, no bairro Cajazeiras). Sem `--exemplos`, só o administrador é criado. Para usar com comerciantes reais, comece com um banco novo, sem `--exemplos`.

### Testes

```bash
npm test
```

## Publicar na nuvem

1. Suba o código para um repositório no GitHub.
2. No [Render](https://render.com), crie um **Web Service** a partir do repositório. O arquivo `render.yaml` e o `Dockerfile` já
   configuram tudo e geram um `JWT_SECRET` aleatório.
3. Copie o *Deploy Hook* do serviço no Render e cadastre como segredo `RENDER_DEPLOY_HOOK` no GitHub
   (*Settings → Secrets and variables → Actions*). A partir daí, cada push na `main` roda os testes e, se passarem, publica.
4. Rode o seed uma vez pelo *Shell* do Render: `ADMIN_SENHA='...' npm run seed`.

> **Atenção:** no plano gratuito do Render o disco é apagado a cada nova publicação. Para manter os dados, adicione um
> *Persistent Disk* montado em `/app/dados` ou migre o banco para PostgreSQL (o esquema em `db/schema.sql` já é compatível).

Variáveis de ambiente: veja `.env.example`. Em produção o servidor **não inicia** sem `JWT_SECRET`.

## Estrutura

```
src/
  server.js      inicia o servidor
  app.js         servidor HTTP, arquivos estáticos e cabeçalhos de segurança
  rotas.js       endpoints da API (auth, categorias, comerciantes, serviços)
  http.js        roteador e leitura de JSON
  validacao.js   regras de validação dos campos
  auth.js        hash de senha e JWT
  geo.js         distância (Haversine) para a busca por proximidade
  db.js          abre o banco e cria as tabelas
db/schema.sql    modelo físico do banco
public/          front-end PWA (index.html, app.js, styles.css, sw.js, manifest)
scripts/seed.js  cria o administrador e o cenário simulado
tests/           testes automatizados
docs/            modelo ER e referência da API
```

## Segurança

- Senhas guardadas apenas como hash scrypt com sal; comparação em tempo constante.
- Token JWT assinado, com validade de 8 h; o algoritmo é conferido na verificação.
- Limite de 10 tentativas de login erradas a cada 15 minutos.
- Todas as consultas SQL são parametrizadas.
- Cada comerciante só altera os próprios cadastros; o admin modera.
- Cabeçalhos `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`.
- O front-end escapa todo texto vindo do banco antes de exibir.
- Requisições limitadas a 100 KB.

## Próximos passos

- Login com Google (OAuth 2.0) para quem não quer criar senha.
- Fotos dos negócios.
- Avaliações dos moradores.
- Painel da associação com estatísticas (buscas, contatos por categoria).

Documentação completa: [`docs/api.md`](docs/api.md) e [`docs/modelo-er.md`](docs/modelo-er.md).
