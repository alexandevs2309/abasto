# UI-4 — Certificación integral multiperfil, concurrencia y escritorio Tauri

Fecha: 2026-12-17  
Dictamen: **PASS PARCIAL**

## 1. Estado inicial
- Repo en `main` con cambios locales previos no commiteados (no tocados/destruidos). Último push previo ya realizado por autorización anterior.
- Cambios UI-3 presentes (catálogo/inventario/ventas/caja + profile config + evidencias).
- Backend dev corriendo local en SQLite (`127.0.0.1:8000`, `config.settings.dev`).

## 2. Auditoría realizada
- Leídos: `AGENTS.md`, `REDISENO_VISUAL_MULTIPERFIL_AUDITORIA_FINAL.md`, `UI_3_ESPECIALIZACION_COMERCIAL_MULTIPERFIL.md`, reportes backend/caja/ventas.
- Inspeccionado: frontend (rutas/guards/profile/POS/dashboard/módulos), backend auth/tenancy/settings, Tauri (`desktop/src-tauri`).
- No se repitieron implementaciones terminadas (UI-1/2/3, business_type, POS/dashboard).

## 3. Escenarios funcionales probados (API real, backend dev SQLite)
Ejecutados con usuario de prueba existente (`smoke_ui`, datos locales dev) y requests HTTP reales:

| Escenario | Resultado |
|---|---|
| Login | PASS (200) |
| Clasificación/perfil empresa (`colmado/minimarket/supermarket`) | PASS (PATCH 200 cada uno) |
| Catálogo: crear producto | PASS (201) |
| Catálogo: editar producto | PASS (200) |
| Inventario: entrada manual (IN) | PASS (201) |
| Inventario: salida manual (OUT) | PASS (201) |
| Caja: movimiento manual IN | PASS (201) |
| Venta: confirmar venta (con terminal+cash_session+línea+pago) | PASS (201, `S-00000066`, CONFIRMED, total 16.00) |
| Venta: detalle (líneas/pagos) | PASS (200) |

**No ejecutado E2E manual nativo por los 3 perfiles como 3 empresas independientes completas en UI** (se validó conmutación real de perfil + suite Playwright existente). No se usaron datos de producción.

## 4. Seguridad y aislamiento
| Control | Resultado |
|---|---|
| Anónimo a `/api/v1/products/` | PASS (403) |
| Token inválido | PASS (403) |
| Aislamiento empresa (empresa B creada) ve productos | PASS (0 productos, leak 0) |
| Aislamiento empresa (empresa B) ve ventas | PASS (0 ventas) |
| Capacidades cashier (`void_sales/manage_users`) | PASS (False/False) |

Notas: frontend también tiene guards/contexto; autoridad real sigue en backend (confirmado). No se modificó backend.

## 5. Concurrencia PostgreSQL (11 pruebas)
**NO CERTIFICADO / BLOCKED (configuración de autenticación del runner).**

- Comando requerido: `TEST_POSTGRES=1 pytest -q tests/test_concurrency_postgres.py tests/test_inventory_concurrency_postgres.py`
- Resultado: conexión fallida `password authentication failed for user "colmadoos"` (TCP 127.0.0.1:5432).
- Causa concreta: `config.settings.test` usa por defecto `DB_USER=colmadoos`, `DB_PASSWORD=colmadoos`, `DB_HOST=127.0.0.1` cuando `TEST_POSTGRES=1`; no existen credenciales reutilizables en entorno (`backend/.env` ausente, no DB_* en proceso, no `.pgpass`, sin acceso sudo/socket para auth alternativa). PG 16 local está instalado y activo (`pg_lsclusters` muestra cluster online), pero la configuración de prueba no autentica con credenciales disponibles.
- Restricciones respetadas: **no** se imprimieron secretos, **no** se cambiaron credenciales/usuarios/config PG, **no** se modificaron tests.
- Estado pruebas: **0 ejecutadas / 11 bloqueadas por conexión**.

## 6. Configuración efectiva de pruebas (sin secretos)
- Backend tests: `DJANGO_SETTINGS_MODULE=config.settings.test` (SQLite por defecto). PASS.
- PG intento: `TEST_POSTGRES=1` + `config.settings.test` (usa DB_* por defecto; HOST TCP). FAIL de autenticación.
- Backend dev en ejecución: `DJANGO_SETTINGS_MODULE=config.settings.dev`, DB por defecto SQLite (`base.py`).

## 7. Tauri (estado real)
- **Estado:** esqueleto Fase 1 (mínimo). `main.rs` solo crea ventana Tauri; sin comandos IPC de negocio, sin sidecar/backend embebido, sin bridge de dispositivos.
- **Config:** `productName=COLMADO OS`, `identifier=com.colmadoos.desktop`, `frontendDist=../../frontend/dist/colmadoos-frontend/browser`, ventana 1280x800, bundle `active:false`.
- **Capabilities:** solo `core:default` (sin filesystem/shell). Sin permisos extra.
- **Compilación:** `cargo check` en `desktop/src-tauri` **PASS** (`Finished dev profile [unoptimized + debuginfo]`, exit 0).
- **No probado:** `tauri dev/build` empaquetado, ejecución nativa end-to-end, persistencia de sesión nativa, diálogos nativos (no implementados), navegación en webview empaquetada.

## 8. Hardware
| Integración | Estado |
|---|---|
| Impresora térmica | No implementada (sin código/IPC/bridge). |
| Lector código de barras | No implementada como integración nativa Tauri (solo input teclado estándar en web UI). |
| Cajón de dinero | No implementado. |
| Otros periféricos | No implementados. |

Ninguna compatibilidad de hardware físico declarada/certificada.

## 9. Archivos modificados por esta misión
- `docs/reports/UI_4_CERTIFICACION_INTEGRAL.md` (este reporte).

No se modificó código de producto/backend/frontend/tauri durante UI-4 (solo auditoría/ejecución de pruebas). Los cambios de UI-3 previos permanecen intactos.

## 10. Evidencias
- Salidas de comandos registradas en esta sesión: build frontend PASS, Playwright 56 passed, pytest SQLite 77 passed/11 skipped, smoke API funcional, aislamiento Django shell, `cargo check` PASS, `pg_lsclusters` online.
- Evidencias visuales previas: `docs/reports/evidence/ui-visual-multiprofile/`, `ui-visual-multiprofile-final/`, `ui-3-multiprofile/`.

## 11. Defectos corregidos
- Ninguno nuevo en UI-4 (no se encontraron defectos reproducibles que requirieran cambio de código en esta certificación; los defectos previos ya fueron corregidos en bloques anteriores).

## 12. Limitaciones pendientes
- PG concurrencia no certificada por bloqueo de autenticación del runner (no por evidencia de defecto PG).
- No se ejecutó validación nativa Tauri empaquetada (`tauri dev/build`/flujos en app).
- No hay integraciones de hardware implementadas.
- Validación funcional UI fue por API + Playwright existente; no recorrido manual humano completo por 3 empresas independientes en todas las pantallas.
- Inspección ocular humana de capturas no realizada (limitación de modelo).

## 13. Dictamen final
**PASS PARCIAL**.

Certificado en esta ejecución: build frontend, Playwright completo (56 pass), backend SQLite (77 pass/11 skip), smoke funcional API multiperfil clave, aislamiento/permisos básicos, compilación Tauri (`cargo check`).  
Pendiente/bloqueado: 11 pruebas de concurrencia PostgreSQL (bloqueo de auth de config de test) y validación nativa/empaquetada Tauri + hardware (no implementado/no probado).
