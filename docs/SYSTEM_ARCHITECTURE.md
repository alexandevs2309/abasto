# Arquitectura del Sistema — COLMADO OS

- **Estado:** Borrador (Fase 0)
- **Fecha:** 2026-12-15

## 1. Resumen

COLMADO OS usa un **monolito modular** con un **núcleo de dominio compartido** y adaptadores por modalidad (Desktop, Local Server, Cloud/SaaS). La prioridad es integridad operativa, operación offline y trazabilidad.

## 2. Decisión de estilo

### Seleccionado: Monolito modular
- Un despliegue por modalidad, con módulos internos de límites explícitos.
- Comunicación interna por interfaces/servicios de aplicación, no por red.
- Extracción a servicios separados solo si hay evidencia (carga, aislamiento, equipo).

### Descartado por ahora: Microservicios
- Motivo: complejidad operativa prematura, consistencia distribuida innecesaria para MVP, costo alto para equipo pequeño.

## 3. Diagrama de contexto

```mermaid
flowchart TB
  subgraph Negocio[Negocio / Sucursal]
    Cajero[Cajero/Vendedor]
    Admin[Administrador]
    Almacen[Encargado almacén]
  end

  subgraph ColmadoOS[COLMADO OS]
    POS[POS / Backoffice UI]
    Core[Núcleo de dominio]
    DBLocal[(SQLite local)]
    DBCentral[(PostgreSQL)]
    Sync[Motor de sincronización]
    Fiscal[Adaptador fiscal]
    HW[Device Bridge]
  end

  DGII[DGII e-CF / Servicios fiscales]
  Printers[Impresoras/Cajón/Báscula/Scanner]
  Cloud[Admin central / SaaS]

  Cajero --> POS
  Admin --> POS
  Almacen --> POS
  POS --> Core
  Core --> DBLocal
  Core --> DBCentral
  Core --> Sync
  Core --> Fiscal
  Core --> HW
  Sync <--> Cloud
  Fiscal --> DGII
  HW --> Printers
```

## 4. Diagrama de contenedores

```mermaid
flowchart LR
  subgraph Desktop[Desktop App]
    Tauri[Tauri Shell]
    AngularD[Angular UI]
    LocalAPI[Backend local embebido / sidecar]
    SQLite[(SQLite)]
    Tauri --> AngularD --> LocalAPI --> SQLite
  end

  subgraph LocalServer[Local Server LAN]
    AngularL[Angular Web]
    DjangoL[Django + DRF]
    PgL[(PostgreSQL)]
    RedisL[(Redis opcional)]
    AngularL --> DjangoL --> PgL
    DjangoL --> RedisL
  end

  subgraph Cloud[Cloud SaaS]
    AngularC[Angular Web Admin]
    DjangoC[Django + DRF Modular Monolith]
    PgC[(PostgreSQL)]
    RedisC[(Redis)]
    Worker[Celery Workers]
    AngularC --> DjangoC --> PgC
    DjangoC --> RedisC --> Worker
  end

  Desktop <-->|sync outbox/inbox| LocalServer
  LocalServer <-->|sync sucursal-central| Cloud
  Desktop <-->|sync opcional directo| Cloud
```

## 5. Módulos del monolito

| Módulo | Responsabilidad | No debe hacer |
|---|---|---|
| Identity & Access | usuarios, roles, permisos, sesiones, dispositivos | lógica de ventas/inventario |
| Tenancy/Org | empresas, sucursales, terminales, cajas, config | reglas fiscales específicas |
| Catalog | productos, precios, impuestos, UoM, códigos | mover stock directamente |
| Sales/POS | cotización/venta, pagos, devoluciones, caja POS | emitir e-CF directamente |
| Inventory | stock ledger, movimientos, transferencias, conteos | editar saldo sin movimiento |
| Purchasing | proveedores, OC, recepciones, CxP | aplicar stock sin movimiento de inventario |
| Customers/Credit | clientes, créditos, abonos | registrar pagos sin asiento/operación |
| Cash/Finance | sesiones caja, gastos, conciliación, flujo | alterar ventas confirmadas |
| Fiscal | comprobantes, secuencias, e-CF, estados, contingencia | decidir reglas comerciales |
| Reporting | proyecciones de lectura/reportes | ser fuente de verdad transaccional |
| Sync | outbox/inbox, conflictos, reconciliación | resolver con last-write-wins financiero |
| Device Bridge | drivers/adaptadores hardware, colas | lógica de negocio |
| Audit | bitácora inmutable lógica, trazas | modificar operaciones fuente |
| Platform | licencias, feature flags, provisioning | lógica de dominio comercial |

## 6. Límites y dependencias

Reglas:
- Módulos de negocio dependen de `shared kernel` (tipos, IDs, dinero, tiempo, eventos, permisos).
- Módulos no acceden directamente a tablas privadas de otros módulos; usan servicios/consultas públicas.
- `Fiscal` consume eventos/documentos comerciales; no incrusta reglas DGII en POS/Inventory.
- `Reporting` usa proyecciones/read models; la fuente de verdad es transaccional.
- `Device Bridge` se comunica por comandos/trabajos y eventos de resultado.

Dependencias permitidas (ejemplo):
- Sales -> Catalog, Inventory, Customers, Cash, Audit, Sync.
- Inventory -> Catalog, Audit, Sync.
- Fiscal -> Sales (lectura/contrato), Audit, Sync.
- Todos -> Identity/Tenancy/Shared.

## 7. Modelo de despliegue por modalidad

### Desktop
- Tauri empaqueta UI Angular.
- Backend local (sidecar) ejecuta núcleo modular y SQLite.
- Device Bridge local para hardware.
- Sync agent cuando hay conectividad.

### Local Server
- Django + PostgreSQL en LAN.
- Terminales web (navegador/kiosko) consumen API local.
- Sin dependencia de Internet para operación local.

### Cloud/SaaS
- Django + PostgreSQL + Redis/Celery.
- Multi-tenant central, provisioning, sync hub, reportes consolidados.
- Servicios externos (correo, pagos, monitoreo) aislados por adaptadores.

## 8. Contratos internos

- **Comandos:** intención de cambio (`CreateSale`, `PostInventoryMovement`).
- **Consultas:** lectura sin efectos (`GetSale`, `ListStock`).
- **Eventos de dominio:** hecho ocurrido (`SaleConfirmed`, `StockMoved`).
- **Eventos de integración:** versión estable para sync (`sale.confirmed.v1`).

Todos los eventos llevan: `event_id`, `event_type`, `version`, `occurred_at`, `company_id`, `branch_id`, `source_device_id`, `aggregate_type`, `aggregate_id`, `correlation_id`, `causation_id`, `payload`.

## 9. Estrategia de datos

- PostgreSQL: fuente central consolidada.
- SQLite: almacén local transaccional por terminal/instalación local.
- Migraciones versionadas y compatibles hacia adelante cuando sea posible.
- Tablas de outbox/inbox en ambos lados.

## 10. Observabilidad y operación

- Logs estructurados (JSON) con correlation/request/sync IDs.
- Métricas: latencia POS, errores sync, colas pendientes, fallos impresión.
- Trazas para flujos críticos (venta->pago->movimiento->fiscal).
- Health checks locales y cloud.

## 11. Seguridad

- AuthN/AuthZ centralizados.
- Scope por `company_id` obligatorio.
- Cifrado TLS en tránsito.
- Secretos por entorno/secret manager.
- Auditoría de acciones sensibles.

## 12. Decisiones relacionadas

- ADR-0001 Monolito modular.
- ADR-0002 Stack base.
- ADR-0003 Offline-first con outbox/inbox.
- ADR-0004 PostgreSQL central + SQLite local.
- ADR-0005 Fiscal desacoplado.
