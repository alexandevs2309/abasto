# Smoke test nativo — ABASTO Desktop (Tauri)

## Precondiciones
- Build frontend: `cd frontend && npm run build`
- Backend disponible (sidecar/runtime) o backend dev corriendo.
- DB limpia o de prueba controlada (no producción).
- Usuario de prueba conocido.

## Runtime desktop (base actual)
- Tauri intenta iniciar backend local si `127.0.0.1:8000` no está arriba.
- Variables:
  - `ABASTO_DATA_DIR` (default `~/.abasto`)
  - `ABASTO_BACKEND_DIR` (default `../backend`)
  - `ABASTO_PYTHON` (default `python3`)
  - `DJANGO_SETTINGS_MODULE` (default `config.settings.dev`)
- DB SQLite y `media/` se guardan bajo `ABASTO_DATA_DIR`.

## Checklist smoke
1. **Arranque**
   - [ ] La app abre ventana ABASTO sin crash.
   - [ ] Backend responde `/api/v1/health/` (o login carga).
2. **Login**
   - [ ] Login con usuario válido.
   - [ ] Error visible con credencial inválida.
   - [ ] Sesión persiste al recargar vista.
3. **Perfil comercial**
   - [ ] Seleccionar Colmado / Minimarket / Supermercado.
   - [ ] UI cambia layout/modo en POS y Dashboard.
4. **POS / Venta**
   - [ ] Contexto operativo válido (sucursal/terminal/caja/sesión).
   - [ ] Agregar producto, cobrar, confirmar venta.
   - [ ] Ticket/venta visible en historial.
5. **Caja**
   - [ ] Abrir sesión (si aplica), registrar movimiento, cerrar.
   - [ ] Diferencia calculada correctamente.
6. **Imagen producto**
   - [ ] Subir imagen en catálogo.
   - [ ] Se muestra en catálogo y POS.
   - [ ] Quitar imagen funciona.
7. **Offline/local (esperado actual)**
   - [ ] Datos quedan en SQLite local (`ABASTO_DATA_DIR`).

## Criterio PASS
Pasa si 1-6 completan sin bloqueo crítico. Fallos se registran con captura/log y paso exacto.
