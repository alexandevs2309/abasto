# Seguridad y Backup/Restore (base operativa)

## Configuración por entorno (mínimo)
- `DJANGO_SECRET_KEY` (obligatorio en prod)
- `DJANGO_ALLOWED_HOSTS` (obligatorio en prod)
- `CORS_ALLOWED_ORIGINS` / `CSRF_TRUSTED_ORIGINS`
- `DB_*` (usar PostgreSQL en prod)
- `MEDIA_ROOT` (ruta persistente)
- `DRF_THROTTLE_ANON` / `DRF_THROTTLE_USER`

## Reglas
- No exponer `runserver` en producción.
- No usar SQLite para concurrencia multiusuario real.
- Mantener backups cifrados y probar restauración.

## Backup (PostgreSQL)
```bash
pg_dump -Fc -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -f backup_$(date +%F_%H%M).dump
```

## Restore (PostgreSQL)
```bash
pg_restore --clean --if-exists -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" backup_file.dump
```

## Backup (SQLite local / desktop)
- Copiar archivo DB (`abasto.sqlite3`) y carpeta `media/` juntos, con app detenida.

## Pendiente hardening
- Rotación/expiración de tokens de sesión.
- Bloqueo por intentos fallidos.
- Cifrado en reposo en desktop.
- Auditoría ampliada de login/configuración sensible.
