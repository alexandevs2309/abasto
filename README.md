# ABASTO

> **Nombre comercial:** ABASTO  
> **Nombre técnico/codename del proyecto:** COLMADO OS  
> **Estado:** Fase 1 (esqueleto técnico + núcleo confiable) en consolidación.

ABASTO (COLMADO OS) es una plataforma comercial para colmados, minimarkets y supermercados pequeños/medianos, con enfoque offline-first, multiempresa y trazabilidad operativa.

## Estado real (2026-12-18)
- ✅ Backend Django/DRF con módulos base (tenancy, identity/RBAC, audit, catalog, inventory, cash, sales, customers).
- ✅ `business_type` por empresa (`colmado|minimarket|supermarket`) con selector en UI.
- ✅ Frontend Angular con perfiles comerciales y layouts diferenciados (POS con 3 modos estructurales).
- ✅ Imágenes de producto (upload/preview/quitar, validación básica).
- ✅ Favoritos POS por endpoint real `products/top-sold/` (ventas confirmadas).
- ✅ Tests: backend SQLite 77 passed / 11 skipped (PG concurrencia pendiente por config auth). Frontend Playwright 56 passed.
- ⚠️ Tauri 2: shell esqueleto compilable (`cargo check`), sin empaquetado productivo/sidecar completo.
- ⚠️ PostgreSQL concurrencia: pruebas existen pero bloqueadas por autenticación del runner local.

## Identidad oficial
- **ABASTO**: nombre de producto/marca visible en UI.
- **COLMADO OS**: nombre técnico histórico del repositorio y documentación interna.
- Hasta migración de naming técnico completa, conviven ambos nombres; la UI debe mostrar **ABASTO**.

## Estructura
- `backend/` Django + DRF
- `frontend/` Angular
- `desktop/` Tauri 2 (shell)
- `docs/` documentación, ADRs, reportes y evidencias

## Desarrollo rápido
### Backend
```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements/dev.txt
cp .env.example .env
python manage.py migrate
python manage.py runserver
```

### Frontend
```bash
cd frontend
npm install
npm run start
```

### Tests
```bash
cd backend && . .venv/bin/activate && DJANGO_SETTINGS_MODULE=config.settings.test pytest -q
cd frontend && npx playwright test
```

## Gobernanza
Ver `AGENTS.md`. No se hacen commits/push/deploy sin autorización explícita humana.
