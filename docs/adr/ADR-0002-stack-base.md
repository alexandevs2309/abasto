# ADR-0002 — Stack base propuesto

- **Estado:** Aceptado (propuesto para Fase 1)
- **Fecha:** 2026-12-15

## Contexto
Se necesita stack mantenible, apto para CRUD transaccional, offline, desktop multiplataforma y equipo potencialmente pequeño.

## Decisión
- Frontend: Angular + TypeScript
- Desktop: Tauri
- Backend: Python + Django + Django REST Framework
- DB central: PostgreSQL
- DB local: SQLite
- Async: Redis + Celery cuando aplique
- API: REST + OpenAPI; WebSocket cuando aporte valor

## Alternativas consideradas
- **React/Vue**: viables; Angular elegido por estructura opinionada para equipos y formularios grandes.
- **Electron**: más pesado en RAM; Tauri más liviano pero requiere disciplina Rust sidecar (riesgo).
- **.NET**: fuerte opción; se descarta por alineación inicial solicitada y ecosistema Python/Django.
- **NestJS**: viable; Django ofrece admin/ORM/migraciones maduras.
- **MySQL**: viable; PostgreSQL mejor para integridad/JSON/avanzado.
- **CouchDB/PouchDB**: sync nativo interesante, pero menor control para reglas fiscales/financieras complejas.

## Consecuencias
- Positivas: madurez, ORM, migraciones, ecosistema.
- Negativas: dos runtimes en desktop (Python sidecar + webview); necesidad de empaquetado cuidadoso.
- Acción Fase 1: validar empaquetado Tauri+Python sidecar en Win/Linux/macOS con PoC técnica.
