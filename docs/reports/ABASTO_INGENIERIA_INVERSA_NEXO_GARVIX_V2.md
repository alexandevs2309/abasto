# Ingeniería inversa Nexo + Garvix (V2, evidencia pública)

- Fecha: 2026-12-18
- Alcance: **solo web pública** (sin acceso autenticado a apps internas)
- Fuentes consultadas:
  - https://nexo.com.do/ (home, contenido público extraído)
  - https://garvix.do/ (home, contenido público extraído)

## Evidencia observada (real)

### Nexo (público)
- Propuesta: "Sistema POS y facturación electrónica..." / "La caja cuadra. La DGII acepta. Tú vendes."
- Enfoque operativo: cobro rápido, e-CF en la misma venta, cuadre por turno/cajero, acta de cierre, POS web/app móvil, "sin instalaciones".
- Módulos/áreas visibles en messaging: ventas, inventario, cuentas por cobrar, reportes, caja por turno, facturación e-CF, multi-dispositivo.
- Caso real mostrado (Vanya): operación simple desde iPad, pedidos/precio/fecha en un lugar.

### Garvix (público)
- Propuesta: "Vende, factura y controla tu negocio en un solo lugar."
- Sidebar de producto mostrado: Panel, Punto de venta, Facturación, Inventario, Clientes, Caja, Contabilidad.
- KPIs mostrados: Ventas de hoy, Facturas e-CF aceptadas, Por cobrar.
- POS móvil/desktop mostrado; mensaje "funciona sin internet", listo para DGII.

## Matriz comparativa (con nivel de certeza)

| Área | Nexo (público) | Garvix (público) | Decisión ABASTO | Certeza |
|---|---|---|---|---|
| Identidad | Clara, comercial, orientada a confianza/operación | Suite comercial "todo en uno" | Identidad propia verde petróleo + verde ABASTO | Alta (público) |
| Navegación | Messaging por tareas/industrias | Sidebar por módulos (Panel/POS/Facturación/Inventario/Clientes/Caja/Contabilidad) | Sidebar por dominios operativos + admin | Media |
| Dashboard | "Dashboard" con ventas/por cobrar/stock crítico | Panel con KPIs y últimas ventas | KPIs reales + paneles operativos (sin simulación) | Media |
| POS | Cobro rápido, escáner, turno/cajero, cuadre | POS visible (items/total) | Mantener 3 modos existentes pero mejorar jerarquía/total/estado caja | Media |
| Caja | Cuadre por turno, ciego, acta | Módulo Caja en navegación | Workspace de caja: estado, sesiones, detalle, movimientos, cierre | Media |
| Ventas | Parte de POS/dashboard | Módulo facturación/ventas | Tabla + acciones existentes, estilo consistente | Baja |
| Inventario | Control inventario/reposición | Módulo inventario | Mantener funcionalidad, mejorar legibilidad | Baja |
| Compras | No destacado en home | No destacado en home | Módulo ABASTO P1 ya existente, integrado en Abastecimiento | Baja |
| Clientes | Cuentas por cobrar mencionadas | Clientes/por cobrar | Mantener módulo existente | Baja |
| Tablas | No verificable interno | No verificable interno | Tablas empresariales con jerarquía/numéricos/estados | Baja (inferencia) |
| Formularios | No verificable interno | No verificable interno | Formularios por clases globales, sin cambio backend | Baja |
| Estados vacíos | No verificable interno | No verificable interno | Empty states explicativos + CTA real | Media (mejor práctica) |
| Interacciones | Énfasis rapidez/caja | Énfasis control unificado | Botones reales, estados loading/error/success, tema dark/light | Media |

## Patrones adoptados
- **Nexo:** claridad operativa, caja/cuadre como tarea central, lenguaje directo.
- **Garvix:** estructura modular por áreas de negocio, panel con KPIs y módulo de caja separado.
- **ABASTO:** combinar ambos sin copiar UI; respetar contratos y datos reales.

## Limitaciones
- No se inspeccionaron apps autenticadas de Nexo/Garvix. No se afirma paridad funcional interna.
- Observaciones de UI interna: **NO VERIFICADAS**.

## Evidencia adicional capturada (público, 2026-12-18)
Capturas en `docs/reports/evidence/design-revolution/references/`:
- `nexo-home.png` (hero/posición)
- `nexo-features.png` (características)
- `nexo-pricing.png` (planes)
- `nexo-ecf.png` (facturación electrónica)
- `garvix-home.png` (hero/panel)
- `garvix-funciones.png` (funciones)
- `garvix-planes.png` (planes)
- `garvix-tutoriales.png` (tutoriales)

## Observaciones útiles para ABASTO (derivadas de evidencia pública)
- **Nexo:** lenguaje operativo simple ("La caja cuadra…"), foco en turno/cajero/cuadre, escaneo/venta rápida, precios visibles por plan; CTA claro "Probar gratis".
- **Garvix:** propuesta "todo en un solo lugar", módulos de negocio visibles, panel con KPIs (ventas/facturas e-CF/por cobrar), énfasis en control + POS.
- **Aplicación a ABASTO (ya hecha/parcial):** shell por dominios, dashboard con KPIs reales, caja como workspace con estado vacío accionable, POS con total/cobro prioritarios.

## No verificado
- Flujos internos autenticados, comportamiento real de POS/caja interno, validaciones UI internas, rendimiento real en operación.
