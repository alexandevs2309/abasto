# Arquitectura Offline-First — COLMADO OS

- **Estado:** Borrador (Fase 0)
- **Fecha:** 2026-12-15

## 1. Definición

Offline-first en COLMADO OS significa que las operaciones críticas de venta y operación local se ejecutan contra una **base local transaccional** como fuente inmediata, y se sincronizan de forma asíncrona, idempotente y auditable con el servidor local/central cuando hay conectividad. No es una caché pasiva.

## 2. Objetivos

- Continuar vendiendo sin Internet.
- No perder operaciones confirmadas.
- Evitar duplicados en reintentos.
- Reconciliar de forma determinista.
- Mantener trazabilidad completa.

## 3. Escenarios operativos

| Escenario | Descripción | Comportamiento |
|---|---|---|
| S1 | Sin Internet, con servidor local LAN | Terminal opera contra servidor local; sync central diferida. |
| S2 | Sin conexión al servidor local | Terminal desktop usa SQLite local; cola outbox; al volver sincroniza. |
| S3 | Terminal completamente desconectada | Opera solo lo permitido localmente; secuencias/recursos preasignados. |
| S4 | Sucursal desconectada de central | LAN funciona; consolidación diferida a cloud/central. |
| S5 | Recuperación/conciliación | Reintentos, dedupe, replay de outbox, resolución de conflictos. |

## 4. Componentes

- **Local Transaction Store (SQLite/PostgreSQL local):** verdad local inmediata.
- **Outbox:** eventos/operaciones pendientes de publicar, persistidos en la misma transacción.
- **Inbox:** eventos recibidos deduplicados.
- **Sync Agent:** push/pull, backoff, reanudación.
- **Conflict Resolver:** reglas por tipo de agregado.
- **Sequence Allocator:** rangos/secuencias por dispositivo/sucursal.
- **Reconciliation Console:** estados, errores, reprocesos manuales autorizados.

## 5. Flujo de escritura local (patrón)

1. Validar comando (permisos, estado, reglas).
2. Abrir transacción local.
3. Persistir cambio de negocio.
4. Persistir movimiento/auditoría si aplica.
5. Persistir evento en `outbox_events` (misma transacción).
6. Commit.
7. Responder éxito local.
8. Sync agent intenta publicar asíncronamente.

Si falla antes de commit: no se confirma nada. Si falla después de commit: evento queda en outbox.

## 6. Identidad e idempotencia

- IDs globales: UUID/ULID generados en origen.
- `idempotency_key` por operación de negocio (ej. `sale_confirm:{terminal_id}:{local_seq}`).
- `event_id` único global.
- Reintentos seguros: mismo comando con misma key = mismo resultado.
- Servidor responde con estado canónico (`accepted`, `duplicate`, `rejected`, `conflict`).

## 7. Versionado y orden

- `event_version` por tipo.
- `aggregate_version` por agregado.
- Orden local por `local_seq` por dispositivo.
- Orden global aproximado por `occurred_at` + origen; la corrección no depende solo del reloj.
- Relojes: UTC; detectar skew; no usar timestamp como única fuente de verdad.

## 8. Conflictos (reglas)

| Dominio | Regla |
|---|---|
| Ventas confirmadas | No merge automático destructivo. Duplicado por idempotencia; conflicto raro -> cuarentena/revisión. |
| Pagos/caja | No LWW. Append-only de operaciones; reconciliación por balance. |
| Inventario | No LWW sobre saldo. Reproducir movimientos idempotentes; saldo = proyección. |
| Catálogo/config | LWW versionado solo para campos no críticos o merge por campo con auditoría. |
| Clientes (datos contacto) | Merge por campo/version con reglas; crédito/limite requiere control central. |
| Fiscal | Servidor fiscal/central autoritativo para estado de envío/acuse; local solo pendiente/contingencia. |

## 9. Operaciones por escenario

| Operación | S1 LAN local | S2 solo terminal | S3 desconectado total | S4 sucursal sin central |
|---|---|---:|---:|---:|
| Venta contado | Sí | Sí | Sí | Sí |
| Pago mixto | Sí | Sí | Sí | Sí |
| Fiado (cliente existente sincronizado) | Sí | Sí (límite local conocido) | Con límite local preasignado/solo si política lo permite | Sí |
| Fiado nuevo cliente sin sync | Sí local | Limitado | Limitado/bloqueable | Sí local |
| Devolución | Sí | Sí con referencia local | Sí con referencia local | Sí |
| Ajuste inventario | Sí con rol | Sí con rol | Restringido por política | Sí local |
| Transferencia inter-sucursal | Crear/pendiente | Pendiente | Pendiente | Pendiente |
| Emisión e-CF en tiempo real DGII | No (sin Internet) | No | No | No |
| Registro fiscal pendiente/contingencia | Sí | Sí | Sí | Sí |

## 10. Contingencia fiscal

- La venta comercial se confirma localmente si cumple reglas comerciales.
- El documento fiscal queda en estado `PENDING`/`CONTINGENCY` según regla vigente.
- Al recuperar conectividad: envío idempotente, acuse, actualización de estado.
- Nunca marcar "aceptado DGII" sin respuesta verificable.

## 11. Recuperación ante fallos

- Corte eléctrico: transacciones ACID locales; al arrancar, recuperar outbox pendiente.
- Sync interrumpida: cursor/ack; reanudar desde último evento confirmado.
- Duplicado: inbox descarta por `event_id`/idempotency.
- Dispositivo perdido: revocar device key, reconstruir desde central, auditar pendientes.

## 12. Observabilidad

- Panel local: estado conexión, eventos pendientes, últimos errores, último sync exitoso.
- Métricas: lag, retries, conflictos, tasa de duplicados, edad de outbox.
- Alertas: outbox envejecida, secuencias bajas, conflictos no resueltos.

## 13. Riesgos

- Skew de reloj.
- Catálogo desactualizado en terminal aislada.
- Límites de crédito sin consolidación.
- Complejidad de pruebas de reconciliación.

Mitigaciones: IDs origen, idempotencia, preasignación de rangos, políticas por operación, suite de pruebas de caos.
