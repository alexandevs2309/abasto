# ABASTO P0 Final Gate — Validación Desktop (Tauri)

Fecha: 2026-03-12
HEAD: bf22b22

## Estado entorno
- Display: `:0` (Wayland disponible).
- Binario debug: `desktop/src-tauri/target/debug/colmadoos-desktop` (existe).
- `cargo check`: PASS.
- `cargo test`: PASS (2 tests: sync state persistence, backoff).

## Flujo requerido
Registro/login -> configurar negocio -> sucursal/terminal -> config caja -> abrir sesión -> POS -> buscar producto -> agregar/modificar -> total -> pago -> confirmar -> ticket -> movimientos -> cerrar caja -> arqueo.

## Resultado
**NO VERIFICABLE** (no ejecutado interactivamente por el agente).

## Motivo
No hay automatización GUI confiable en esta sesión para operar Tauri real, validar visualmente y capturar evidencia auténtica sin simulación.

## Evidencia indirecta
- Frontend build PASS.
- Rust compila y tests pasan.
- API backend de ventas/caja/inventario probada por tests (incl. PG).
- UI incluye mejoras: auto-ticket tras confirmar, cierre con esperado/sobra/falta.

## Procedimiento manual asistido (para evidencia real)

### Requisitos
- Backend activo (`python manage.py runserver` o stack local).
- Frontend/Tauri dev o binario desktop.
- DB de prueba (no productiva).

### Comando (ejemplo dev)
```bash
# terminal 1
cd backend && . .venv/bin/activate && DJANGO_SETTINGS_MODULE=config.settings.dev python manage.py runserver
# terminal 2
cd frontend && npm run start
# terminal 3 (desktop)
cd desktop/src-tauri && cargo tauri dev
```

### Pasos
1. Abrir app.
2. Registrar usuario + negocio.
3. Crear sucursal/terminal/caja (si falta).
4. Abrir caja (fondo inicial).
5. Crear/seleccionar producto.
6. Ir a POS, agregar producto, cobrar efectivo.
7. Confirmar venta y verificar ticket/impresión.
8. Ir a Caja, ver esperado, contar, cerrar.
9. Verificar diferencia/sobra/falta.

### Capturas requeridas
Guardar en `docs/reports/evidence/p0-final-gate/desktop/`:
`01-login.png 02-setup.png 03-caja-config.png 04-caja-abierta.png 05-pos.png 06-carrito.png 07-venta-confirmada.png 08-ticket.png 09-cierre.png 10-arqueo.png`

## Dictamen
**NO VERIFICABLE**.
