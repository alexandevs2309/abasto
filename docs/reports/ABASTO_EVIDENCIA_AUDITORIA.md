# ABASTO — Evidencia de auditoría comparativa

- Fecha: 2026-03-13
- Auditoría: solo lectura (sin cambios de código/configuración)
- Rama/commit base: `main` @ `67aaee4`

## 1. Comandos ejecutados (evidencia)

| Comando | Resultado |
|---|---|
| `git status --short` | limpio (sin salida) |
| `ls docs/reports` / `ls docs/reports/evidence` | reportes y evidencia existentes listados |
| `find backend/apps -maxdepth 2 -name models.py` | 10 modelos de app identificados |
| `find backend/tests -maxdepth 1 -type f | sort` | 32 archivos de test (31 tests + `__init__`) |
| `pytest -q` (backend, `DJANGO_SETTINGS_MODULE=config.settings.test`) | **82 passed, 11 skipped in 4.36s** |
| `npx playwright test --list` (frontend) | **56 tests in 10 files** |
| `cargo check` (`desktop/src-tauri`) | **PASS** (`Finished dev profile`) |

## 2. Pruebas no ejecutadas / bloqueadas

| Prueba | Estado | Motivo |
|---|---|---|
| Playwright E2E ejecución completa en esta pasada | NO EJECUTADA | ya existe evidencia reciente (56 passed) y auditoría fue no-destructiva/sin cambios; se usó `--list` + evidencia previa |
| `TEST_POSTGRES=1 pytest -q tests/test_concurrency_postgres.py tests/test_inventory_concurrency_postgres.py` | BLOQUEADA (conocida) | En ejecuciones previas (UI-4) falló auth: `password authentication failed for user "colmadoos"` con settings de test por defecto. No se modificaron credenciales/config. Se requiere ejecutar con credenciales/entorno PG válido del runner/CI. |
| `tauri dev/build` empaquetado | NO EJECUTADA | no requerido para auditoría; runtime desktop es esqueleto y requiere entorno de empaquetado |
| Smoke UI manual en vivo | NO EJECUTADA | no se levantó UI interactiva en esta pasada; se usó código + capturas existentes + Playwright listado/evidencia previa |

## 3. Evidencia de código inspeccionada (muestras clave)

- Backend: `backend/config/urls.py`, settings `base/dev/prod/test`, apps `core/tenancy/identity/catalog/inventory/cash/sales/customers/audit/sync` (models/views/serializers/services).
- Frontend: `frontend/src/app/app.routes.ts`, guards, `services/auth.service.ts`, `services/business-profile.ts`, `services/operational-context.service.ts`, páginas POS/catalog/inventory/sales/cash/reports/customers/admin.
- Desktop: `desktop/src-tauri/src/main.rs`, `desktop/src-tauri/tauri.conf.json`, `desktop/src-tauri/Cargo.toml`.
- Docs: `AGENTS.md`, `README.md`, `docs/ROADMAP.md`, `docs/ROADMAP_COMERCIAL_PRIORIZADO.md`, UI-1/2/3/4, Fase 1, mapa operativo, dictámenes.

## 4. Fuentes externas consultadas (públicas)

| Fuente | URL | Fecha consulta | Tipo | Certeza |
|---|---|---|---|---|
| Garvix home | https://garvix.do/ | 2026-03-13 | Página comercial pública | Media |
| Garvix colmados | https://garvix.do/colmados | 2026-03-13 | Página comercial vertical | Media |
| Nexo home | https://nexo.com.do/ | 2026-03-13 | Página comercial pública | Media |
| Nexo SoftwareAdvice (contexto mercado) | https://www.softwareadvice.com/product/780488-Nexo/ | 2026-03-13 | Perfil de software | Baja-media |
| Nexo G2 seller/profile | https://www.g2.com/products/digital-native-do-s-r-l-nexo/reviews | 2026-03-13 | Perfil de software | Baja |

Notas: no se accedió a demos privadas, cuentas, ni paneles internos. Las capacidades de competidores se tratan como **afirmaciones públicas** salvo evidencia observable en página pública.

## 5. Capturas / evidencia visual

- No se generaron capturas nuevas.
- Se reutilizaron artefactos existentes (no sobrescritos): `docs/reports/evidence/ui-visual-redesign/`, `ui-visual-multiprofile/`, `ui-visual-multiprofile-final/`, `ui-3-multiprofile/`, `ui-2-*`.
- Inspección ocular humana de capturas: **no realizada** en esta sesión (limitación de herramienta/modelo). Se usó inspección de código/DOM esperado por plantillas y evidencia de ejecución previa.

## 6. Cambios realizados por esta auditoría

- Ningún cambio de código, migración, configuración, dependencia ni credencial.
- Archivos nuevos creados (únicos entregables):
  - `docs/reports/ABASTO_AUDITORIA_FUNCIONAL_COMPARATIVA.md`
  - `docs/reports/ABASTO_AUDITORIA_VISUAL.md`
  - `docs/reports/ABASTO_AUDITORIA_ARQUITECTURA.md`
  - `docs/reports/ABASTO_MATRIZ_BRECHAS.md`
  - `docs/reports/ABASTO_ROADMAP_ESTRATEGICO.md`
  - `docs/reports/ABASTO_EVIDENCIA_AUDITORIA.md`

## 7. Hallazgos de validación (resumen)
- Backend SQLite: **82 passed, 11 skipped**.
- Playwright: **56 tests** listados; evidencia previa reciente de 56 passed.
- Tauri: `cargo check` **PASS** (esqueleto compilable).
- PG concurrencia: **NO CERTIFICADA en auditoría previa** (bloqueo auth entorno local). **CERTIFICADA en Misión P0** (ver sección 8).

## 13. Actualización Misión P1 (2026-12-18)
- Backend: app `purchases` (suppliers/purchase orders/goods receipts) + API + RBAC + integración InventoryMovement.
- Pruebas: `tests/test_purchases.py` 2 passed; SQLite 89 passed/11 skipped; PG aislado 100 passed/0 failed/0 skipped.
- Frontend: páginas `/suppliers` y `/purchases`, build PASS.
- Sin evidencia visual automatizada de capturas en esta ejecución.

## 12. Actualización Misión P0-B.3 (2026-12-18)
- Rust: ciclo pull->push->ack implementado, persistencia local atómica `sync_state.json`, `cargo test` 2 passed, `cargo check` PASS.
- Backend: SQLite 87 passed / 11 skipped; PostgreSQL aislado 98 passed / 0 failed / 0 skipped.
- Frontend: build PASS.
- Pendiente: cert keyring OS real, E2E desktop/reinicio real, cursor commit-order PG, rotación credenciales.

## 11. Actualización Misión P0-B.2 (2026-12-18)
- Rust/Tauri: `cargo check` PASS. Se agregó coordinador nativo sync (`sync.rs`) + comandos/evento `sync://state` + keyring para token de dispositivo.
- Angular: integrado con Tauri (sin motor paralelo en desktop); web en modo degradado explícito.
- Backend suites: SQLite 87 passed, 11 skipped; PostgreSQL aislado 98 passed, 0 failed, 0 skipped.
- Frontend build: PASS.
- Pendiente: pruebas Rust/E2E, certificar keyring por OS, cursor commit-order, push remoto completo.

## 10. Actualización Misión P0-B.1 (2026-03-13)
- SQLite final: **87 passed, 11 skipped**.
- PostgreSQL temporal aislado (`scripts/test_postgres_temp.sh`): **98 passed, 0 failed, 0 skipped** (35.08s, resumen visible).
- Frontend build: PASS.
- Cambios: cursor pull compuesto `created_at|id` (base64url), device token hash + `X-Device-Token`, status con `blocked/last_error`, Angular sync polling automático con backoff.
- Migración aditiva: `sync/0003_device_revoked_at_device_token_hash_and_more.py`.
- No validado: worker Tauri/Rust, E2E Playwright, secure storage de token en desktop.

## 9. Actualización Misión P0-B (2026-03-13)
- SQLite final: **86 passed, 11 skipped**.
- PG aislado (scripts/test_postgres_temp.sh): ejecución completa con **EXIT 0**.
- Frontend build: PASS.
- Endpoints sync: devices/push/pull/ack/status implementados.
- Migración aditiva: `sync/0002_syncinbox_payload_hash_syncinbox_schema_version_and_more.py`.

## 8. Actualización Misión P0 (2026-03-13)
- PostgreSQL real (temporal aislado, PG16, DB separada, sin tocar credenciales del sistema): **93 passed, 0 failed, 0 skipped**.
- Concurrencia PG (2 archivos, 11 tests): **11 passed**.
- Verificación conexión: `connection.vendor=postgresql`.
- Reproducible por: `scripts/test_postgres_temp.sh` (usa binarios PG locales, crea cluster temporal en `/tmp`, limpia al salir).
- CI: `.github/workflows/ci.yml` ya contiene job `backend-postgres` con PostgreSQL service + migrate + full suite + concurrencia explícita.
- Bloqueo local original: runner apuntaba a PG del sistema con credenciales no disponibles; no se modificaron credenciales/config del sistema.
