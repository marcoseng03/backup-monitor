# Publicar o Backup Monitor no GitHub + Vercel

O Vercel **nao cria** o codigo sozinho. Ele importa um repositorio que ja existe no GitHub (ou GitLab/Bitbucket).

## Parte 1 — Criar o repositorio no GitHub

1. Entre em https://github.com/new
2. **Repository name:** `backup-monitor` (ou outro nome)
3. Deixe **Public** ou Private
4. **NAO** marque "Add a README" (repo vazio)
5. Clique em **Create repository**
6. Copie a URL que aparecer, exemplo:
   `https://github.com/SEU_USUARIO/backup-monitor.git`

## Parte 2 — Enviar o codigo (no seu PC)

Extraia a pasta `BackupMonitor` do zip e no PowerShell:

```powershell
cd "D:\caminho\para\BackupMonitor"

git init
git add .
git commit -m "Backup Monitor inicial"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/backup-monitor.git
git push -u origin main
```

Se o GitHub pedir login:
- Use um **Personal Access Token** no lugar da senha
  (GitHub → Settings → Developer settings → Personal access tokens)

Confira no GitHub se os arquivos apareceram (`app/`, `package.json`, `prisma/`, etc.).

## Parte 3 — Importar no Vercel

1. https://vercel.com → **Add New… → Project**
2. Conecte a conta GitHub (se ainda nao conectou)
3. Na lista **Import Git Repository**, ache `backup-monitor`
   - Se nao aparecer: clique em **Adjust GitHub App Permissions** e libere o repo
4. **Root Directory:** deixe em branco (o repo e so o monitor)
5. Framework: Next.js (detecta sozinho)
6. **Environment Variables** (antes do Deploy):

| Name | Value |
|------|--------|
| `DATABASE_URL` | URL do PostgreSQL (Neon/Supabase) |
| `AUTH_SECRET` | string longa aleatoria |
| `LICENSE_SECRET` | igual ao do Backup System |

7. **Deploy**

## Parte 4 — Banco de dados (obrigatorio)

Sem `DATABASE_URL` o site sobe, mas login/licencas falham.

1. Crie um projeto em https://neon.tech (gratis)
2. Copie a connection string
3. No Vercel → Project → Settings → Environment Variables → adicione `DATABASE_URL`
4. Redeploy

No PC (com `.env` apontando para o mesmo banco):

```powershell
cd BackupMonitor
npm install
npx prisma db push
npm run db:seed
```

## Problemas comuns

| Sintoma | Causa |
|---------|--------|
| Repo nao aparece no Vercel | Nao fez `git push` ou permissoes do GitHub App |
| Deploy falha no build | Falta `DATABASE_URL` no build as vezes ok; Prisma precisa do generate |
| Pagina 500 no login | Banco nao criado (`prisma db push`) ou URL errada |
| "No Git repositories found" | Autorize a Vercel no GitHub de novo |

## Comandos resumidos

```powershell
git init
git add .
git commit -m "Backup Monitor inicial"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/backup-monitor.git
git push -u origin main
```

Depois: Vercel → Import → esse repositorio → Deploy.

## Erro interno no login apos deploy

### Causa mais comum
As variaveis `ADMIN_EMAIL` e `ADMIN_PASSWORD` **nao criam** o usuario no banco.
Elas so sao usadas pelo comando local `npm run db:seed`.
No Vercel o banco nasce **vazio** → login da erro.

### Passo A — Variaveis no Vercel
Project → Settings → Environment Variables:

| Nome | Obrigatorio |
|------|-------------|
| `DATABASE_URL` | Sim (Prisma Postgres / Neon) |
| `AUTH_SECRET` | Sim (string longa, ex: openssl rand -base64 32) |
| `LICENSE_SECRET` | Sim (igual ao app desktop) |
| `SETUP_SECRET` | Sim (segredo so seu, para criar o 1o admin) |

Depois de alterar variaveis: **Redeploy**.

### Passo B — Criar tabelas
No seu PC, com a **mesma** DATABASE_URL de producao no arquivo `.env`:

```powershell
cd BackupMonitor
npm install
npx prisma db push
```

### Passo C — Criar o admin (uma vez)
PowerShell:

```powershell
$headers = @{
  "Content-Type" = "application/json"
  "x-setup-secret" = "SEU_SETUP_SECRET"
}
$body = @{
  email = "admin@suaempresa.com"
  password = "SenhaForte!2026Abc"
  name = "Administrador"
} | ConvertTo-Json

Invoke-RestMethod -Method POST -Uri "https://SEU-PROJETO.vercel.app/api/setup" -Headers $headers -Body $body
```

Ou com curl:

```bash
curl -X POST "https://SEU-PROJETO.vercel.app/api/setup" \
  -H "Content-Type: application/json" \
  -H "x-setup-secret: SEU_SETUP_SECRET" \
  -d "{\"email\":\"admin@suaempresa.com\",\"password\":\"SenhaForte!2026Abc\",\"name\":\"Administrador\"}"
```

Senha minima: 12 caracteres, maiuscula, minuscula, numero e especial.

### Passo D — Diagnosticar banco
```powershell
Invoke-RestMethod -Method GET -Uri "https://SEU-PROJETO.vercel.app/api/setup" -Headers @{ "x-setup-secret" = "SEU_SETUP_SECRET" }
```

Deve retornar `"database":"connected"` e `"adminCount":1`.

### Depois
Abra o site e faca login com o e-mail/senha do setup.
