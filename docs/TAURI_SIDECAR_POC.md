# PoC Tauri 2 — Backend local (Fase 1)

- Estado: Diseño/PoC documental (no compilado)
- Fecha: 2026-12-15

## Opción A — Tauri administra sidecar Django
Tauri inicia proceso backend local, monitorea health (`/api/v1/health/`), reinicia en fallo y gestiona puerto.
- Pros: experiencia "todo en uno".
- Contras: empaquetado Python complejo, updates más pesados.

## Opción B — Servicio local independiente (recomendada para MVP)
Backend Django corre como servicio local (systemd/Docker/launcher) en LAN o localhost; Tauri/Angular consume API.
- Pros: mismo núcleo para Desktop y Local Server; depuración simple; múltiples clientes LAN.
- Contras: requiere instalar/gestionar servicio separado.

## Recomendación
Adoptar **B como base** y soportar **A** como modo empaquetado opcional futuro. El contrato es el mismo: HTTP local + healthcheck + auth token.

## Contrato mínimo
- `GET /api/v1/health/` => 200 `{status:"ok"}`
- UI configura `API_BASE_URL` (localhost o servidor LAN).
- Tauri no duplica reglas de negocio.

## Próxima verificación (cuando se compile Tauri)
- Linux: Tauri abre UI y consume backend local en 127.0.0.1:8000.
- Fallo backend: UI muestra estado degradado, no corrupción de datos.
