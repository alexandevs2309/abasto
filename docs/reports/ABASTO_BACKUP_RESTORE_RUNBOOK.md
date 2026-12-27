# ABASTO — Runbook de Backup y Restauración (Borrador operativo)

## Objetivo
Tener respaldo y restauración verificable para SQLite (desktop/local) y PostgreSQL (server/cloud).

## Scripts
- `scripts/backup_db.sh` (no destructivo)
- `scripts/restore_db.sh` (**destructivo en destino**, requiere `CONFIRM_RESTORE=YES`)

## Backup SQLite
```bash
./scripts/backup_db.sh sqlite /ruta/a/db.sqlite3 ./backups
```

## Backup PostgreSQL
```bash
./scripts/backup_db.sh postgres "postgres://user:pass@host:5432/abasto" ./backups
```

## Restauración SQLite (controlada)
1. Detener app/backend.
2. Confirmar archivo destino correcto.
3. Ejecutar:
```bash
CONFIRM_RESTORE=YES ./scripts/restore_db.sh sqlite ./backups/<backup>.sqlite3 /ruta/a/db.sqlite3
```
4. Iniciar app y validar login + venta/caja.

## Restauración PostgreSQL (controlada)
1. Detener servicios que escriben en DB.
2. Confirmar DB destino (nunca productiva por error).
3. Ejecutar:
```bash
CONFIRM_RESTORE=YES ./scripts/restore_db.sh postgres ./backups/<backup>.dump "postgres://user:pass@host:5432/abasto"
```
4. Correr migraciones si aplica y validar flujo crítico.

## Evidencia mínima de prueba
- Fecha/hora
- Archivo backup generado (hash/tamaño)
- DB destino de prueba
- Resultado de restauración
- Validación funcional post-restore (login, abrir caja, venta, abono, cierre)

## Estado
- Backup SQLite: smoke test de script OK (2026-12-27, /tmp).
- Restore: script creado con guard de confirmación; falta prueba real controlada en entorno de prueba.
