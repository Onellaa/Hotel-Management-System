# Mud & Leaf PMS — Installation & Deployment Guide

## 1. Prerequisites
- **Node.js** 20+ (`npm` 10+)
- **PostgreSQL 16** (local installation via Homebrew `brew install postgresql@16` OR Docker)
- Optional: **Docker & Docker Compose** for containerized deployment

## 2. Quick Start with Docker Compose
```bash
cp .env.example .env
# Edit .env to set a strong 64-char SESSION_SECRET
docker compose up -d --build
docker compose exec api npx prisma migrate deploy
docker compose exec api npm run db:seed
```
- Staff PMS Web App: `http://localhost:3000`
- REST API: `http://localhost:4000/api/v1`
- Swagger API Docs: `http://localhost:4000/api/docs`

## 3. Local Development Setup (Without Docker)
1. Install dependencies:
   ```bash
   cp .env.example .env
   npm install
   ```
2. Start PostgreSQL 16 and create the database `mudandleaf_pms` matching `DATABASE_URL` in `.env`.
3. Generate Prisma client, push/migrate schema, and seed demonstration data:
   ```bash
   npm run build --workspace=@mudandleaf/shared
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```
4. Start the API and Web App in separate terminals:
   ```bash
   npm run dev:api
   npm run dev:web
   ```

## 4. Running Automated Tests
- **Unit tests** (Pricing Engine, occupancy validation, child meals, extra adult BB, channel adjustments):
  ```bash
  npm test
  ```
- **Full Database & Concurrency Integration Tests** (requires running PostgreSQL with seeded data):
  ```bash
  RUN_DB_TESTS=true npm test
  ```

## 5. Production Backup & Recovery
- Schedule daily logical backups (`pg_dump --format=custom --file=mudandleaf_$(date +%F).dump "$DATABASE_URL"`) at 02:00 `Asia/Colombo`.
- Verify restoration monthly into an isolated staging database using `pg_restore --clean --if-exists`.
- Always set `COOKIE_SECURE=true`, strong `SESSION_SECRET`, and HTTPS termination in production.
