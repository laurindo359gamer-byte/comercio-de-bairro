# API RESTful – referência

Base: `/api`. Corpo das requisições e respostas em JSON. Rotas marcadas com 🔒 exigem o cabeçalho
`Authorization: Bearer <token>` obtido no login. Rotas com 👑 exigem usuário `admin`.

## Respostas de erro

```json
{ "erro": "Dados inválidos.", "campos": { "bairro": "Campo obrigatório." } }
```

| Código | Quando |
|---|---|
| 400 | JSON malformado ou parâmetro de busca inválido |
| 401 | Sem login, token inválido/expirado, ou senha incorreta |
| 403 | Logado, mas sem permissão (não é o dono / não é admin) |
| 404 | Recurso não existe |
| 409 | Conflito (e-mail já cadastrado, categoria em uso) |
| 413 / 415 | Corpo maior que 100 KB / Content-Type diferente de JSON |
| 422 | Validação dos campos falhou (veja `campos`) |
| 429 | Mais de 10 tentativas de login erradas em 15 minutos |

## Autenticação

| Método | Rota | Descrição |
|---|---|---|
| POST | `/api/auth/registrar` | `{nome, email, senha}` → `201 {token, usuario}`. Senha com no mínimo 8 caracteres. |
| POST | `/api/auth/login` | `{email, senha}` → `{token, usuario}`. Token JWT (HS256) válido por 8 h. |
| GET 🔒 | `/api/auth/eu` | Dados do usuário logado. |

## Categorias

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/categorias` | Lista com o total de comerciantes ativos em cada uma. |
| POST 👑 | `/api/categorias` | `{nome, icone?}` |
| PUT/PATCH 👑 | `/api/categorias/:id` | Atualização parcial. |
| DELETE 👑 | `/api/categorias/:id` | `409` se houver comerciantes na categoria. |

## Comerciantes

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/comerciantes` | Busca pública (ver parâmetros abaixo). |
| GET | `/api/comerciantes/:id` | Detalhes + lista de serviços. Inativos só aparecem para o dono e o admin. |
| GET | `/api/bairros` | Bairros com comerciantes ativos (para o filtro). |
| GET 🔒 | `/api/meus-negocios` | Negócios do usuário logado (inclusive ocultos). |
| POST 🔒 | `/api/comerciantes` | Cria um negócio; o usuário logado vira o dono. |
| PUT/PATCH 🔒 | `/api/comerciantes/:id` | Atualização parcial; só o dono ou o admin. |
| DELETE 🔒 | `/api/comerciantes/:id` | Exclui o negócio e seus serviços; só o dono ou o admin. |

Campos: `nome`*, `categoria_id`*, `bairro`*, `descricao`, `telefone`, `whatsapp`, `endereco`, `horario`,
`latitude`, `longitude`, `atende_em_casa` (bool), `ativo` (bool). (*) obrigatórios na criação.

### Parâmetros de busca (`GET /api/comerciantes`)

| Parâmetro | Exemplo | Efeito |
|---|---|---|
| `q` | `costura` | Procura no nome, descrição, categoria e serviços (ignora acentos e maiúsculas). |
| `categoria` | `5` | Filtra por categoria. |
| `bairro` | `Cajazeiras` | Filtra por bairro. |
| `lat`, `lng` | `-12.90`, `-38.40` | Ativa a busca por proximidade e ordena pela distância (`distancia_km`). |
| `raio` | `2` | Raio em km (padrão 2, mínimo 0,1, máximo 50). |
| `pagina`, `limite` | `1`, `20` | Paginação (limite máximo 100). |

Resposta: `{ total, pagina, limite, paginas, raio_km, itens: [...] }`.

A busca por proximidade primeiro filtra por um retângulo de latitude/longitude (usa o índice do banco) e
depois calcula a distância exata pela fórmula de Haversine.

## Serviços

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/comerciantes/:id/servicos` | Lista os serviços de um comerciante ativo. |
| POST 🔒 | `/api/comerciantes/:id/servicos` | `{nome*, descricao, preco}`; só o dono ou o admin. |
| PUT/PATCH 🔒 | `/api/servicos/:id` | Atualização parcial. |
| DELETE 🔒 | `/api/servicos/:id` | Remove o serviço. |

## Exemplo com curl

```bash
TOKEN=$(curl -s -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"maria@exemplo.com","senha":"minha-senha"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')

curl -X POST localhost:3000/api/comerciantes -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"nome":"Acarajé da Maria","categoria_id":6,"bairro":"Cajazeiras","whatsapp":"71988887777","latitude":-12.90,"longitude":-38.40}'

curl 'localhost:3000/api/comerciantes?lat=-12.90&lng=-38.40&raio=1'
```
