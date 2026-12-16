# SplitIt

React + TypeScript frontend, Node.js + Express + TypeScript backend, Prisma, Supabase PostgreSQL.

## 1. Install

```bash
npm install
```

## 2. Create Supabase database

Create a Supabase project, open **Connect**, and copy the **Supavisor Session Pooler** connection string on port `5432`.

Use it in:

```bash
apps/api/.env
```

Example:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE"
PORT=4000
WEB_ORIGIN="http://localhost:5173"
```

For serverless deployment, use transaction pooler port `6543` and add `?pgbouncer=true`.

Optional:

```env
# Koliko dana vrijedi prijava ako se aplikacija ne koristi (zadano 7). Dok se koristi, obnavlja se sama.
AUTH_TOKEN_DAYS=7
# Broj proxyja/tunela ispred API-ja (zadano 1: devtunnels, Render, Nginx…). "false" ako je API izravno na internetu.
TRUST_PROXY=1
```

## 3. Frontend env

```bash
cp apps/web/.env.example apps/web/.env
```

## 4. Prisma

```bash
cp apps/api/.env.example apps/api/.env
npm run db:generate
npm run db:migrate
```

## Optional: create an administrator

After applying migrations, run the bootstrap script from PowerShell. It creates `splitItAdmin_super` with the supplied password, or resets the password and ensures admin access for an existing matching account. An existing account's email is left unchanged. The default email for a new account is `splititadmin_super@splitit.local`; override it with `SPLITIT_ADMIN_BOOTSTRAP_EMAIL` if needed.

```powershell
$securePassword = Read-Host "Initial admin password" -AsSecureString
$credential = New-Object System.Net.NetworkCredential("", $securePassword)
try {
  $env:SPLITIT_ADMIN_BOOTSTRAP_PASSWORD = $credential.Password
  npm run admin:create -w @splitit/api
} finally {
  Remove-Item Env:\SPLITIT_ADMIN_BOOTSTRAP_PASSWORD -ErrorAction SilentlyContinue
  $securePassword.Dispose()
  $credential = $null
}
```

The script validates the password with the same registration rules and stores only a bcrypt hash. It does not put credentials in a migration or source file. To include the administration pages in a web build, set `VITE_ENABLE_ADMINISTRATION=true` in `apps/web/.env`.

## 5. Run

```bash
npm run dev
```

Frontend: http://localhost:5173  
Backend: http://localhost:4000

## Tests

```bash
npm test            # API + web + Expo + regression, bez baze
```

Testovi u pregledniku (web i Expo) i upute: [e2e/README.md](e2e/README.md). Rade samo na testnoj bazi.

## Features

- Create public group
- Public link sharing
- Add/edit/delete people
- Add/edit/delete payments
- Auto-calculate who pays whom
- Full change history
- Mobile-first green money-style UI
