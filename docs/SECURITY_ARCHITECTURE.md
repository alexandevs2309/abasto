# Arquitectura de Seguridad — COLMADO OS

- **Estado:** Borrador (Fase 0)
- **Fecha:** 2026-12-15

## 1. Objetivos

- Proteger integridad de operaciones comerciales y financieras.
- Aislar datos por empresa (multi-tenant).
- Prevenir accesos no autorizados y abuso.
- Garantizar trazabilidad y recuperabilidad.

## 2. Modelo de confianza

- **Cloud:** zero-trust a nivel de red; autenticación/autorización en cada request.
- **Local server:** red confiable relativa; aun así autenticación y RBAC obligatorios.
- **Desktop offline:** dispositivo físicamente expuesto; controles locales + cifrado de datos sensibles + device binding.

## 3. Identidad y autenticación

- Usuarios con credenciales almacenadas con hash fuerte (Argon2id/bcrypt según soporte; decisión final en implementación).
- MFA opcional para admin/propietario (fase posterior).
- Sesiones con expiración y revocación.
- Dispositivos registrados (`device_id`, clave/credencial rotables).
- Bloqueo por intentos fallidos y auditoría.

## 4. Autorización (RBAC + contexto)

- Permisos por acción/recurso (`sales.void`, `inventory.adjust`, `cash.close`).
- Roles predefinidos: Owner, Admin, Supervisor, Cashier, StockKeeper, Accountant, Support (scoped).
- Contexto obligatorio: `company_id`, y cuando aplique `branch_id`, `terminal_id`.
- Regla: toda consulta/escritura filtra por tenant; fallar cerrado.

## 5. Multiempresa (aislamiento)

- `company_id` en todas las tablas de negocio.
- Índices y constraints por tenant.
- Tests automatizados de acceso cruzado.
- En cloud, opción de DB por tenant para planes enterprise (futuro); MVP: esquema compartido con aislamiento lógico estricto.
- Export/backup por tenant.

## 6. Auditoría

Eventos auditables: login/logout, cambios de permisos, precios, anulaciones, devoluciones, ajustes de inventario, cierres de caja, cambios fiscales, exportaciones, accesos admin.
Campos: actor, tenant, sucursal, terminal, acción, entidad, antes/después, timestamp, IP/device, correlation_id.
Auditoría de operaciones financieras: append-only lógico.

## 7. Protección de datos

- En tránsito: TLS 1.2+.
- En reposo: cifrado de disco/volumen (servidor) y cifrado de secretos locales cuando sea viable.
- Secretos: variables de entorno/secret manager; nunca en git.
- PII: mínimo necesario (nombre, contacto, documento fiscal). Enmascarar en logs.
- Retención y borrado según política y obligaciones legales (validar Ley 172-13 RD).

## 8. Seguridad de aplicación

- Validación de entrada (server-side).
- ORM/queries parametrizadas.
- CSRF para sesiones web; tokens para API.
- CORS estricto.
- Rate limiting en auth/sync/endpoints públicos.
- Headers de seguridad.
- Gestión de dependencias y escaneo de vulnerabilidades en CI.

## 9. Seguridad offline/dispositivo

- DB local protegida por permisos de OS; cifrado en dispositivos de riesgo (fase 1+ evaluar SQLCipher/OS encryption).
- Device binding para sync.
- Revocación remota de dispositivo.
- Modo pérdida/robo: invalidar credenciales y sincronización.

## 10. Backups y recuperación

- Backups automáticos PostgreSQL (diario + WAL/PITR en cloud).
- Backups SQLite (snapshot consistente + verificación).
- Pruebas de restauración periódicas (obligatorias antes de producción).
- RPO/RTO definidos por modalidad (proponer: local RPO 24h, cloud RPO 15min; validar).

## 11. Respuesta a incidentes

- Registro de incidentes.
- Clasificación severidad.
- Procedimiento de contención/erradicación/recuperación.
- Notificación interna y a clientes según aplique.

## 12. Cumplimiento y privacidad

- Considerar Ley 172-13 de Protección de Datos Personales (RD) y normas complementarias: **validación legal requerida**.
- Minimización de datos.
- Derechos de acceso/rectificación/cancelación según aplique.
- Contratos y DPAs para SaaS (fase legal).

## 13. Controles verificables (Fase 1+)

- Prueba de acceso cruzado tenant.
- Prueba de escalamiento de privilegios.
- Prueba de revocación de sesión/dispositivo.
- Prueba de restauración de backup.
- Prueba de idempotencia ante replay.
