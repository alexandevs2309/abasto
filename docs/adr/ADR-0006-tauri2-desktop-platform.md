# ADR-0006 — Tauri 2 como plataforma desktop principal

- **Estado:** Aceptado (autorizado por propietario, 2026-12-15)
- **Fecha:** 2026-12-15

## Contexto
El propietario autorizó Fase 1 y definió Tauri 2 como plataforma desktop principal de COLMADO OS, con Rust como capa nativa de bajo nivel, Angular+TS como UI, SQLite local y Django+DRF como backend compartido sujeto a validación arquitectónica.

## Decisión
Adoptar **Tauri 2** como contenedor desktop multiplataforma (Windows/Linux/macOS) con las siguientes responsabilidades:

### Tauri/Rust (capa nativa)
- Ciclo de vida, ventanas, integración OS.
- IPC seguro frontend<->nativo (allowlist/capabilities mínimas).
- Inicio/supervisión del backend local cuando corresponda.
- Acceso controlado a recursos locales.
- Instalación/actualizaciones, diagnóstico.
- Capa Rust pequeña y delimitada; **sin duplicar reglas comerciales**.

### Frontend
- Angular + TypeScript, UI única (sin interfaces duplicadas por OS).

### Persistencia local
- SQLite con ACID, migraciones versionadas, FK, índices, WAL cuando aplique, backups consistentes, protección de datos sensibles, outbox/inbox, IDs globales, idempotencia.
- Operaciones críticas persisten antes de confirmarse.

### Backend local
Evaluar dos alternativas (decisión final por PoC Fase 1):
- A: backend local administrado por Tauri.
- B: servicio local independiente utilizable también por clientes web en LAN.
Requisito: mismo núcleo de negocio para Desktop y Local Server, sin implementaciones incompatibles. Prohibido dos DB independientes divergentes para la misma operación sin estrategia explícita de sync.

### Hardware
- `COLMADO Device Bridge` como subsistema independiente (adaptadores).
- Soporte objetivo: impresoras térmicas, cajón, escáner, báscula, pantallas secundarias, USB/serial/red.
- Sin compatibilidad universal declarada sin pruebas reales.

## Alternativas consideradas
- Electron: descartado por mayor consumo (ya descartado en ADR-0002).
- Backend reescrito en Rust: descartado por duplicación de lógica y costo.
- Lógica de negocio en frontend/Tauri: rechazada.

## Consecuencias
- Positivas: app liviana, control nativo, seguridad por capabilities.
- Riesgos: empaquetado Python sidecar + Tauri cross-platform; complejidad de actualización.
- Mitigaciones: PoC temprana, CI multi-OS, contratos claros, no duplicar reglas.
