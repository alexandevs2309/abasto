# AGENTS.md — Gobierno del Repositorio COLMADO OS

> **Autoridad principal del repositorio.** Este documento define la misión, límites, arquitectura base, convenciones y reglas de trabajo para cualquier agente humano o automatizado que opere en este proyecto. Si otro documento contradice a AGENTS.md, prevalece AGENTS.md hasta que se registre una decisión formal (ADR) que lo actualice.

## 1. Misión y alcance

- **Producto:** COLMADO OS (Business Operating System for Retail & Hospitality).
- **Objetivo:** plataforma comercial integral, offline-first, multiempresa y multisucursal para colmados, minimarkets, supermercados pequeños/medianos, tiendas especializadas y restaurantes.
- **Mercado inicial:** República Dominicana. **Expansión:** preparada por diseño, no asumida como implementada.
- **Modalidades:** Desktop (Windows/Linux/macOS), Local Server (LAN sin Internet), Cloud/SaaS (gestión central y sincronización). Todas comparten el mismo núcleo de negocio y contratos.
- **Fase actual:** **FASE 1 — ESQUELETO TÉCNICO Y NÚCLEO CONFIABLE** (autorizada por el propietario el 2026-12-15). Se permite crear esqueleto runnable, CI, identidad/tenancy base, migraciones y pruebas. No se declaran funcionalidades comerciales completas sin evidencia.

## 2. Principios innegociables

1. Una operación comercial confirmada no puede desaparecer silenciosamente.
2. Ventas, pagos, movimientos de inventario y operaciones financieras son trazables.
3. No se modifican existencias directamente como sustituto de movimientos.
4. Documentos confirmados no se eliminan físicamente; se corrigen con operaciones compensatorias auditadas.
5. Dinero: decimal de precisión fija o enteros en unidades menores. **Nunca float**.
6. Toda operación distribuida considera idempotencia, duplicados, reintentos y recuperación.
7. Separación multiempresa estricta y verificable.
8. Reglas fiscales desacopladas del núcleo comercial.
9. Funciona localmente sin Internet.
10. Ningún módulo introduce dependencias innecesarias.
11. Datos exportables y recuperables sin dependencia permanente del proveedor.
12. Funcionalidades críticas no dependen de IA ni proveedores externos.

## 3. Arquitectura (resumen vinculante)

- **Estilo:** Monolito modular con límites de dominio explícitos. Microservicios solo con justificación técnica demostrable registrada en ADR.
- **Núcleo compartido:** reglas de negocio, modelo de dominio, contratos y validaciones en un "core" único; adaptadores por modalidad (desktop/local/cloud).
- **Persistencia:** PostgreSQL (central/cloud/local server), SQLite (terminal/local offline). Modelo de datos canónico definido en `docs/DATABASE_DESIGN.md`.
- **Sincronización:** outbox/inbox, eventos versionados, idempotencia, reconciliación. No last-write-wins para ventas, pagos, caja o movimientos financieros.
- **Fiscal RD:** motor fiscal desacoplado; estados fiscales independientes del estado comercial. Sin afirmaciones de cumplimiento sin verificación DGII.
- **IA:** capa de consulta/recomendación. Prohibido que IA modifique registros financieros, inventario o documentos confirmados.

Detalles: `docs/SYSTEM_ARCHITECTURE.md`, `docs/OFFLINE_FIRST_ARCHITECTURE.md`, `docs/SYNC_PROTOCOL.md`, `docs/DOMINICAN_FISCAL_ARCHITECTURE.md`.

## 4. Stack base (actualizado Fase 1)

| Capa | Selección | Estado |
|---|---|---|
| Frontend | Angular + TypeScript | Aprobado para Fase 1 |
| Desktop shell | Tauri 2 (Rust para integración nativa/servicios bajo nivel) | Aprobado por propietario (Fase 1) |
| Backend | Python + Django + Django REST Framework (núcleo compartido) | Aprobado para Fase 1, sujeto a validación arquitectónica continua |
| DB central | PostgreSQL | Aprobado para Fase 1 |
| DB local | SQLite | Aprobado para Fase 1 |
| Async/tareas | Redis + Celery (cuando aplique) | Condicional |
| API | REST + OpenAPI; WebSocket/SSE cuando aporte valor | Aprobado |
| Empaquetado | Instaladores nativos; contenedores para despliegues compatibles | Propuesto |

Toda desviación requiere ADR. Ver `docs/DECISION_LOG.md` y `docs/adr/`.

## 5. Estructura del repositorio

```
/                     # raíz
  AGENTS.md           # gobierno (este archivo)
  README.md           # entrada del proyecto
  docs/               # documentación de producto, arquitectura, riesgos, reportes
    adr/              # decisiones arquitectónicas
    diagrams/         # diagramas (Mermaid/artefactos)
    risks/            # registros de riesgo
    reports/          # informes de fase
  backend/            # futuro backend Django (núcleo + módulos)
  frontend/           # futuro frontend Angular
  desktop/            # futuro shell Tauri / empaquetado desktop
  infra/              # infraestructura, despliegue, observabilidad
  scripts/            # scripts de desarrollo/operación (no destructivos)
  .github/workflows/  # CI (esqueleto, seguro)
```

## 6. Convenciones

- **Idioma:** documentación y comunicación del proyecto en español; identificadores de código en inglés cuando se implemente (convención a confirmar en ADR de estilo de código).
- **Documentación:** Markdown, fechada, con estado (Borrador/Aceptado/Obsoleto) y referencias.
- **ADR:** un ADR por decisión estructural. Formato: contexto, decisión, alternativas, consecuencias, estado.
- **Cambios:** pequeños, trazables, revisables. No refactors masivos sin justificación.
- **Dependencias:** mínimo necesario; licencia compatible; evaluación de mantenimiento/seguridad antes de agregar.
- **Secretos:** nunca en el repo. Usar variables de entorno/secret managers.
- **Datos:** no usar datos reales de clientes. Datos demo separados y etiquetados.

## 7. Seguridad y privacidad

- Aislamiento multiempresa por diseño (tenant/company scope en toda consulta/escritura).
- RBAC con contexto (empresa, sucursal, terminal, módulo).
- Auditoría para operaciones sensibles y financieras.
- Cifrado en tránsito (TLS) y protección de datos locales.
- Backups y pruebas de restauración obligatorias antes de declarar madurez operativa.
- Cumplimiento de protección de datos: considerar Ley 172-13 (RD) y buenas prácticas; validar obligaciones aplicables con asesoría legal cuando corresponda.

## 8. Calidad y definición de terminado

Una característica solo se considera terminada cuando:
- Tiene diseño/reglas documentadas.
- Tiene implementación (si aplica a la fase).
- Tiene pruebas automatizadas pertinentes pasando.
- Tiene manejo de errores y auditoría cuando aplica.
- Tiene evidencia reproducible.

Estados permitidos: **Implementado, Parcial, Simulado, Pendiente, No verificado**. Prohibido inventar resultados.

## 9. Protocolo de trabajo para agentes

Antes de actuar:
1. Inspeccionar árbol, docs, AGENTS.md y trabajo local.
2. Identificar si hay cambios no confirmados; no tocarlos sin necesidad.
3. Planificar cambios mínimos y seguros.

Prohibido sin autorización humana explícita:
- `git commit`, `git push`, cambiar de rama.
- comandos destructivos (`rm -rf`, reset hard, checkout destructivo, sobrescritura masiva).
- eliminar/modificar trabajo ajeno no comprendido.
- despliegues, publicación de paquetes, cambios en infraestructura productiva.
- declarar fase cerrada o certificaciones/compliance.

Obligatorio:
- preservar trabajo existente.
- documentar supuestos, riesgos y decisiones pendientes.
- citar fuentes oficiales para afirmaciones fiscales/normativas.
- ejecutar solo verificaciones no destructivas.

## 10. Gestión de fases y metodología

- **Fase 0:** fundación e ingeniería del producto. Entregables: docs/ADRs/estructura/roadmap.
- **Fase 1:** esqueleto técnico + núcleo comercial transaccional (en curso). No se avanza a Fase 2 sin aprobación humana.
- Avance de fase requiere revisión del propietario y checklist de cierre cumplido.

### Metodología oficial (obligatoria): secuencial por capas
Trabajar una capa a la vez, en este orden:
1. **Backend** (autoridad de reglas): modelos, restricciones, servicios, transacciones, validaciones, permisos, aislamiento tenant/sucursal, idempotencia, endpoints, serializers, OpenAPI, pruebas.
2. **Auditoría/estabilización de contratos API**: OpenAPI actualizado, requests/responses, errores/códigos HTTP, campos, estados/transiciones, permisos, compatibilidad.
3. **Frontend**: solo sobre contratos estables; maneja carga/éxito/error; no calcula importes comerciales; no duplica validaciones críticas; no simula datos.
4. **Integración/pruebas de aceptación**: E2E, regresión, permisos, consistencia, reintentos.

Reglas:
- No desarrollar backend y frontend simultáneamente.
- No avanzar de capa sin criterios de aceptación y reporte verificable.
- Si frontend exige cambio backend: detener, documentar, volver a backend, probar, actualizar contrato, reanudar.
- Endpoint no está terminado por responder 200; debe cumplir contrato e integridad.

## 11. Política Git (cuando exista repo)

- No commits/push automáticos.
- Commits pequeños, convencionales, con contexto.
- Nunca reescribir historia compartida sin autorización.
- No incluir secretos, dumps con datos reales ni artefactos generados innecesarios.

## 12. Criterios de aceptación Fase 0

Ver sección 12 del mandato de Fase 0 y `docs/reports/FASE_0_EXPEDIENTE.md`. La fase se cierra solo con evidencia y aprobación humana.

## 13. Referencias

- `docs/PRODUCT_VISION.md`
- `docs/SYSTEM_ARCHITECTURE.md`
- `docs/OFFLINE_FIRST_ARCHITECTURE.md`
- `docs/DOMINICAN_FISCAL_ARCHITECTURE.md`
- `docs/ROADMAP.md`
- `docs/DECISION_LOG.md`
- `docs/reports/FASE_0_EXPEDIENTE.md`
