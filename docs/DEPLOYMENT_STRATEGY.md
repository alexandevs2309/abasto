# Estrategia de Despliegue — COLMADO OS

- **Estado:** Borrador (Fase 0)
- **Fecha:** 2026-12-15

## 1. Modalidades

### Desktop (Tauri)
- Instalador por OS (MSI/EXE Windows, .deb/.AppImage Linux, .dmg macOS).
- Incluye UI + backend local sidecar + SQLite.
- Actualizaciones firmadas y verificadas.
- Canal stable/beta.

### Local Server (LAN)
- Docker Compose para servidores compatibles.
- Paquete nativo opcional (systemd) para equipos sin Docker.
- PostgreSQL local, backup programado.
- Acceso por navegador en LAN (HTTPS interno recomendado).

### Cloud/SaaS
- Contenedores (Django API, worker, frontend estático).
- PostgreSQL administrado/self-managed.
- Redis para colas/cache.
- Reverse proxy + TLS.
- Backups, monitoreo, logs centralizados.

## 2. Entornos

- `dev`: local, datos demo.
- `test`: CI, efímero.
- `staging`: preproducción, datos sintéticos.
- `prod`: controlado, con backups y monitoreo.

## 3. CI/CD (propuesto)

CI (seguro, sin despliegue):
- lint/format.
- unit/integration tests.
- OpenAPI validation.
- security scan dependencias.
- build artefactos.

CD (solo con autorización):
- build firmado.
- migraciones controladas.
- deploy staging automático.
- deploy prod manual aprobado.

## 4. Migraciones

- Migraciones versionadas (Django migrations).
- Forward-compatible cuando sea posible.
- Backup antes de migración productiva.
- Plan de rollback (app) + restore (DB) según caso.

## 5. Configuración

- Variables de entorno.
- Secret manager en cloud.
- Archivos de config por entorno, sin secretos.
- Feature flags para rollout.

## 6. Observabilidad

- Logs JSON.
- Métricas Prometheus/OpenTelemetry (futuro).
- Alertas: errores 5xx, lag sync, outbox envejecida, backups fallidos.

## 7. Respaldos

| Componente | Frecuencia | Retención | Prueba |
|---|---|---|---|
| PostgreSQL cloud | Diario + WAL | Definir | Restauración mensual |
| PostgreSQL local server | Diario | Definir | Restauración mensual |
| SQLite desktop | Diario + pre-update | Definir | Restauración por release |

## 8. Distribución y actualizaciones

- Desktop: auto-update con firma; rollback a versión previa.
- Server: actualización manual guiada con backup previo.
- Cloud: rolling/blue-green según madurez.

## 9. Criterio de producción (futuro)

No desplegar a producción sin: backups probados, monitoreo, RBAC, auditoría, pruebas críticas pasando, runbook de incidentes.
