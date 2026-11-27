# Modelo Entidade-Relacionamento

```mermaid
erDiagram
    USUARIOS ||--o{ COMERCIANTES : "cadastra"
    CATEGORIAS ||--o{ COMERCIANTES : "classifica"
    COMERCIANTES ||--o{ SERVICOS : "oferece"

    USUARIOS {
        int id PK
        text nome
        text email UK
        text senha_hash
        text papel "comerciante | admin"
        text criado_em
    }
    CATEGORIAS {
        int id PK
        text nome UK
        text icone
    }
    COMERCIANTES {
        int id PK
        int usuario_id FK
        int categoria_id FK
        text nome
        text descricao
        text telefone
        text whatsapp
        text endereco
        text bairro
        real latitude
        real longitude
        text horario
        int atende_em_casa
        int ativo
        text criado_em
        text atualizado_em
    }
    SERVICOS {
        int id PK
        int comerciante_id FK
        text nome
        text descricao
        real preco
    }
```

## Dicionário de dados

| Tabela | Campo | Tipo | Regras |
|---|---|---|---|
| usuarios | email | texto | único, guardado em minúsculas |
| usuarios | senha_hash | texto | hash scrypt com sal aleatório; a senha nunca é guardada |
| usuarios | papel | texto | `comerciante` (padrão) ou `admin` (associação de moradores) |
| categorias | nome | texto | único; 9 categorias criadas automaticamente |
| comerciantes | usuario_id | inteiro | dono do cadastro; se o usuário for removido, o negócio fica sem dono |
| comerciantes | categoria_id | inteiro | obrigatório; não é possível excluir categoria em uso |
| comerciantes | telefone, whatsapp | texto | apenas dígitos, com DDD (10 a 13 dígitos) |
| comerciantes | latitude, longitude | real | opcionais, mas sempre informadas juntas |
| comerciantes | ativo | 0/1 | 0 = oculto da busca pública |
| servicos | comerciante_id | inteiro | excluído junto com o comerciante (cascata) |
| servicos | preco | real | opcional (vazio = "a combinar"), não negativo |

## Relacionamentos

- Um **usuário** pode cadastrar vários **comerciantes** (ex.: quem tem uma banca na feira e um salão).
- Uma **categoria** agrupa vários **comerciantes**; cada comerciante tem exatamente uma categoria.
- Um **comerciante** oferece vários **serviços** ou produtos com preço de referência.
