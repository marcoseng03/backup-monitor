# Backup Monitor (Web)

Painel web para:
- Monitorar backups dos clientes (online/offline, disco, ultimo backup)
- Gerar, revogar e controlar licencas (1 maquina por licenca)
- Ver detalhes de configuracao de cada cliente

## Stack
- Next.js 14 (App Router)
- Prisma + PostgreSQL
- Auth por cookie JWT (httpOnly) + senha bcrypt

## 1. Banco de dados (gratis)

Opcoes faceis:
1. [Neon](https://neon.tech) → Create project → copiar connection string
2. [Supabase](https://supabase.com) → Project Settings → Database → URI
3. Vercel → Storage → Postgres

## 2. Local

```bash
cd BackupMonitor
cp .env.example .env
# edite DATABASE_URL, AUTH_SECRET, LICENSE_SECRET, ADMIN_*

npm install
npx prisma db push
npm run db:seed
npm run dev
```

Abra http://localhost:3000

## 3. Deploy no Vercel

1. Suba este projeto no GitHub/GitLab
2. Em [vercel.com](https://vercel.com) → New Project → importe o repositorio
3. Root Directory: `BackupMonitor` (se o repo tiver mais pastas)
4. Environment Variables (Production):
   - `DATABASE_URL`
   - `AUTH_SECRET` (gere com: `openssl rand -base64 32`)
   - `LICENSE_SECRET` (igual ao app desktop)
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD` (so para seed local; no Vercel rode seed uma vez)
5. Deploy
6. No terminal local (com DATABASE_URL de producao):
   ```bash
   npx prisma db push
   ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run db:seed
   ```

## 4. App desktop (Backup System)

No app, configure:
- URL do monitor: `https://seu-projeto.vercel.app`
- Nome do cliente (como aparece no painel)

O app envia heartbeat e ativa licenca online para impedir uso em varias maquinas.

## API do agente

| Rota | Uso |
|------|-----|
| `POST /api/agent/activate` | Ativa licenca + machineId |
| `POST /api/agent/validate` | Confere revogacao / multi-uso |
| `POST /api/agent/heartbeat` | Status, disco, config, eventos |

## Seguranca

- Login com senha forte (seed exige 12+ chars, maiuscula, numero, especial)
- Cookie httpOnly, Secure em producao, validade 12h
- LICENSE_SECRET nunca deve ir para o cliente final (so servidor + gerador)
- Nao commite o arquivo `.env`
