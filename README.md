# mercavilo-backend

Backend do Mercavilo, uma plataforma inteligente de compras e economia doméstica. Responsável futuramente pela API, autenticação, gerenciamento de listas, produtos, preços, orçamentos e sincronização de dados. **Esta etapa implementa apenas a infraestrutura e a rota de saúde.**

## Requisitos

- Node.js **22 LTS** e npm 10+.
- Docker e Docker Compose v2 para o PostgreSQL local.
- Git.

## Instalação local

```bash
npm ci                   # instala pelo package-lock.json versionado
cp .env.example .env
```

Edite `.env` e troque `POSTGRES_PASSWORD` por uma senha local. Atualize também a senha codificada na `DATABASE_URL`. Se contiver caracteres reservados, use percent-encoding na URL. Mantenha usuário, senha, porta e nome do banco coerentes. Nunca faça commit do `.env`.

```bash
docker compose up -d
docker compose ps
npm run prisma:generate
npm run prisma:validate
npm run test:db           # SELECT 1 no PostgreSQL real
npm run start:dev
```

Acesse `http://127.0.0.1:3000/health`. A resposta é HTTP 200 com `{"status":"ok"}`. A rota não depende da conexão do banco.

O `package-lock.json` está versionado. Use `npm ci` para instalação reproduzível. Execute `npm install` apenas quando alterar dependências, revisando as mudanças no lockfile.

## Comandos

| Comando                                   | Finalidade                                     |
| ----------------------------------------- | ---------------------------------------------- |
| `npm run lint`                            | ESLint sem alterações automáticas              |
| `npm run format` / `npm run format:check` | Prettier, escrita / verificação                |
| `npm run typecheck`                       | TypeScript strict, sem emissão                 |
| `npm test`                                | Testes unitários independentes do PostgreSQL   |
| `npm run test:e2e`                        | HTTP real com Supertest, independente do banco |
| `npm run test:db`                         | Consulta Prisma real `SELECT 1`                |
| `npm run build`                           | Compila a aplicação                            |
| `npm run prisma:generate`                 | Gera o Prisma Client                           |

## Estrutura

- `src/config/`: validação da configuração com Joi.
- `src/health/`: módulo e controller `GET /health`.
- `src/prisma/`: integração reutilizável Prisma/NestJS; conexão não é aberta no bootstrap.
- `prisma/schema.prisma`, `prisma.config.ts`: schema sem modelos de negócio e conexão.
- `test/`: testes HTTP e PostgreSQL em arquivos separados.
- `compose.yaml`: somente PostgreSQL em `127.0.0.1`, com volume persistente.
- `.github/workflows/ci.yml`: validação em PR e push na `main`, incluindo HTTP do servidor compilado.

## Solução de problemas

- **Banco indisponível:** execute `docker compose ps`, confira o healthcheck e as portas. Não apague volumes para corrigir o problema.
- **Erro de variáveis:** confira todas as variáveis `POSTGRES_*` e se a `DATABASE_URL` usa os mesmos valores; mensagens não mostram segredos.
- **Prisma Client não encontrado:** execute `npm run prisma:generate` após instalar dependências.
- **Porta em uso:** altere `PORT` para a API e `POSTGRES_PORT` + porta na `DATABASE_URL` para o banco.
- **Mobile em dispositivo físico:** a API escuta `127.0.0.1` por padrão e não ficará visível pela rede. Para testar em aparelho na mesma rede, defina `HOST=0.0.0.0` no `.env` em desenvolvimento e garanta um firewall local; nunca exponha o banco.

## Aplicativo mobile

O projeto separado `mercavilo-mobile` usa `EXPO_PUBLIC_API_URL` e não exige que a API esteja disponível para inicializar. Android Emulator geralmente alcança a API do computador pelo IP `10.0.2.2`. iOS Simulator geralmente usa `127.0.0.1`. Para aparelho físico, use o IP LAN do computador com a API acessível na rede local.

## Limites de conexão local

O adaptador PostgreSQL do Prisma utiliza até **4 conexões por instância**, com timeout de conexão de **5 segundos** e liberação de conexões ociosas após **10 segundos**. Isso evita manter um pool excessivo em máquinas pequenas. A aplicação não abre conexão com o banco para responder a `/health`; a consulta real é exercitada separadamente pelo teste `npm run test:db`. No encerramento do NestJS, o Prisma desconecta pelo gancho do módulo.

## Relação com a publicação Android

O backend executa CI, testes e build de API; não publica APK ou tags Android. A distribuição Android segue o [README do Mercavilo Mobile](https://github.com/pethersonzada/mercavilo-mobile#publicação-android-e-distribuição-de-testes). Manter a API compatível com versões instaladas, preservar backups PostgreSQL e guardar as credenciais de banco e hospedagem em cofre privado do proprietário. Não copiar secrets Android para o backend, não registrar valores no Git e não transformar a CI local em deploy automático.

## Credenciais e continuidade de publicação

Consulte [o procedimento de credenciais e recuperação](docs/credenciais-e-publicacao.md) e [AGENTS.md](AGENTS.md) antes de publicar ou migrar nomes de Secrets/Variables. Referências legadas permanecem compatíveis durante a transição. Nenhuma troca de chave ou remoção de credenciais faz parte da padronização de nomes.
