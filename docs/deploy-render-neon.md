# Render Free + Neon Free

O banco `mercavilo` (PostgreSQL 17) existe no Neon, projeto `empty-unit-87914794`, região AWS Ohio. O serviço Render `mercavilo-api` usa a região Ohio e publica `https://mercavilo-api.onrender.com`.

O Render recebe `DATABASE_URL` (string PostgreSQL **pooled** com TLS) e `POSTGRES_PASSWORD` por ambiente protegido, não pelo Git. A API exige também `POSTGRES_USER=mercavilo_owner`, `POSTGRES_DB=mercavilo` e `POSTGRES_PORT=5432`. Não divulgue as credenciais.

No plano gratuito, o banco e o web service podem suspender após inatividade e têm cotas; não mantenha requisições artificiais para impedir a suspensão. A rota `/health` confirma a API, mas **não testa o banco**. Para validar Postgres execute o teste `npm run test:db` usando a conexão apropriada em ambiente autorizado.

Ao criar um serviço via Blueprint, preencha manualmente as duas variáveis `sync: false`. **Já existe um serviço Render com este nome**, criado pelo fluxo de conexão; evite criar uma segunda instância e duplicar recursos. Atualize o buildCommand do serviço existente, caso necessário. A configuração `render.yaml` é referência de infraestrutura, não indica que o serviço existente foi automaticamente adotado por um Blueprint.

No mobile, a URL pública será `EXPO_PUBLIC_API_URL=https://mercavilo-api.onrender.com` em builds de distribuição. Atualizar a configuração JS requer nova compilação do APK.
