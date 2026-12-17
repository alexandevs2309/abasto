# Desktop (Tauri 2)

Estado: **skeleton Fase 1** (no compilado/verificado en este entorno).

## Objetivo
Shell Tauri 2 para COLMADO OS (Windows/Linux/macOS) con:
- Angular UI
- backend local sidecar supervisado (PoC A/B pendiente)
- Device Bridge nativo

## Contenido
- `src-tauri/`: skeleton mínimo Tauri 2 (config, Cargo, main).

## Pendiente PoC
- Definir sidecar backend (Django empaquetado) y supervisión.
- Definir IPC allowlist/capabilities mínimas.
- Probar build en Windows/Linux/macOS.
- Firmado/actualización.

Ver `../docs/adr/ADR-0006-tauri2-desktop-platform.md`.
