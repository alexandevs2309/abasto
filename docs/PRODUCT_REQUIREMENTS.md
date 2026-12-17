# Requisitos del Producto — COLMADO OS

- **Estado:** Borrador (Fase 0)
- **Fecha:** 2026-12-15

## 1. Convenciones

- Prioridad: **P0** (bloqueante núcleo), **P1** (alto), **P2** (medio), **P3** (futuro).
- Estado: Pendiente en Fase 0 (solo definido).
- "Debe" = requisito obligatorio; "Debería" = recomendado; "Podrá" = opcional.

## 2. Requisitos funcionales por dominio

### A. Organización y configuración (P0/P1)
| ID | Requisito | Prioridad |
|---|---|---|
| ORG-001 | El sistema debe soportar empresas, sucursales, almacenes, terminales y cajas. | P0 |
| ORG-002 | Debe manejar moneda, zona horaria, idioma y formato regional por empresa/país. | P0 |
| ORG-003 | Debe permitir políticas comerciales/fiscales por empresa y overrides controlados por sucursal. | P1 |
| ORG-004 | Debe registrar parámetros operativos (impresión, redondeo, stock negativo, etc.). | P1 |

### B. Identidad y seguridad (P0)
| ID | Requisito | Prioridad |
|---|---|---|
| SEC-001 | Usuarios, roles y permisos granulares por empresa/sucursal/terminal/módulo. | P0 |
| SEC-002 | Autenticación con sesiones y dispositivos registrados. | P0 |
| SEC-003 | Autorización para operaciones sensibles (anular, descuento alto, ajuste, reabrir caja). | P0 |
| SEC-004 | Auditoría inmutable a nivel lógico de acciones sensibles. | P0 |

### C. Catálogo (P0/P1)
| ID | Requisito | Prioridad |
|---|---|---|
| CAT-001 | Productos simples, variantes, servicios, combos/kits y compuestos. | P1 |
| CAT-002 | Códigos de barras múltiples, SKU, categorías y marcas. | P0 |
| CAT-003 | Unidades de medida y conversiones (unidad, libra, kg, etc.). | P1 |
| CAT-004 | Precios, costos, márgenes e impuestos configurables. | P0 |
| CAT-005 | Promociones/reglas de precio versionadas. | P2 |

### D. POS (P0)
| ID | Requisito | Prioridad |
|---|---|---|
| POS-001 | Venta rápida con teclado, táctil y lector de código de barras. | P0 |
| POS-002 | Pagos múltiples/parciales (efectivo, tarjeta, transferencia, crédito). | P0 |
| POS-003 | Suspender/recuperar ventas, reimpresión, descuentos autorizados. | P1 |
| POS-004 | Devoluciones/anulaciones como operaciones compensatorias trazables. | P0 |
| POS-005 | Venta por peso/ fraccionada con precio calculado por unidad. | P1 |
| POS-006 | Cierre/arqueo de caja con diferencias registradas. | P0 |
| POS-007 | Modo offline local con cola de sincronización. | P0 |

### E. Inventario (P0/P1)
| ID | Requisito | Prioridad |
|---|---|---|
| INV-001 | Existencias por sucursal/almacén. | P0 |
| INV-002 | Ledger de movimientos (entrada, salida, venta, devolución, ajuste, transferencia). | P0 |
| INV-003 | Recepciones, conteos y ajustes auditados. | P0 |
| INV-004 | Transferencias entre almacenes/sucursales con estados. | P1 |
| INV-005 | Lotes, vencimientos, mermas, daños. | P2 |
| INV-006 | Reservas y mercancía en tránsito. | P2 |
| INV-007 | Kardex y valorización. | P1 |
| INV-008 | Alertas de reposición. | P2 |

### F. Compras y suplidores (P1)
| ID | Requisito | Prioridad |
|---|---|---|
| PUR-001 | Proveedores, órdenes de compra, recepciones parciales. | P1 |
| PUR-002 | Facturas de proveedor y cuentas por pagar. | P1 |
| PUR-003 | Devoluciones a proveedor y costos de adquisición. | P2 |

### G. Clientes y crédito (P1)
| ID | Requisito | Prioridad |
|---|---|---|
| CRM-001 | Clientes ocasionales y registrados. | P1 |
| CRM-002 | Fiado/cuentas por cobrar, abonos, límites y estados de cuenta. | P1 |
| CRM-003 | Historial comercial y fidelización. | P2 |

### H. Caja y finanzas (P0/P1)
| ID | Requisito | Prioridad |
|---|---|---|
| FIN-001 | Sesiones de caja, aperturas, cierres, ingresos/egresos. | P0 |
| FIN-002 | Gastos, cuentas bancarias, conciliaciones. | P2 |
| FIN-003 | CxC/CxP, flujo de efectivo, rentabilidad. | P1 |

### I. Fiscalidad RD (P1, desacoplada)
| ID | Requisito | Prioridad |
|---|---|---|
| FIS-001 | Configurar tipos de comprobantes (NCF/e-CF) por reglas de negocio. | P1 |
| FIS-002 | Mantener estado fiscal independiente del documento comercial. | P0 |
| FIS-003 | Soportar contingencia y reintentos idempotentes de envío fiscal. | P1 |
| FIS-004 | Almacenar evidencia de solicitudes/respuestas/acuse cuando aplique. | P1 |
| FIS-005 | No afirmar cumplimiento DGII sin verificación/certificación. | P0 |

### J. Restaurantes (P2)
| ID | Requisito | Prioridad |
|---|---|---|
| RST-001 | Mesas, comandas, KDS, modificadores, división de cuenta. | P2 |
| RST-002 | Recetas/ingredientes y consumo de inventario. | P3 |

### K. Empleados (P1)
| ID | Requisito | Prioridad |
|---|---|---|
| HR-001 | Perfiles, permisos, actividad, turnos básicos. | P1 |

### L. Reportes (P1)
| ID | Requisito | Prioridad |
|---|---|---|
| RPT-001 | Ventas, inventario, caja, márgenes, impuestos, CxC/CxP. | P1 |
| RPT-002 | Exportación (CSV/PDF) y filtros por fecha/sucursal. | P1 |

### M. IA (P3)
| ID | Requisito | Prioridad |
|---|---|---|
| AI-001 | Asistencia consultiva (demanda, reposición, anomalías) sin permisos de escritura transaccional. | P3 |

### N. Hardware (P1)
| ID | Requisito | Prioridad |
|---|---|---|
| HW-001 | Abstracción Device Bridge para impresora, cajón, escáner, báscula, pantalla. | P1 |
| HW-002 | Cola local de trabajos de impresión con reintentos y estado. | P1 |

## 3. Requisitos no funcionales

| ID | Requisito | Prioridad |
|---|---|---|
| NFR-001 | Offline-first: operación local transaccional sin Internet. | P0 |
| NFR-002 | Consistencia: no pérdida de operaciones confirmadas. | P0 |
| NFR-003 | Multi-tenancy estricto (company_id en datos de negocio). | P0 |
| NFR-004 | Seguridad: RBAC, auditoría, cifrado en tránsito, secretos fuera del repo. | P0 |
| NFR-005 | Rendimiento: POS usable en equipos modestos; consultas paginadas. | P1 |
| NFR-006 | Observabilidad: logs estructurados, métricas, trazas de sync/jobs. | P1 |
| NFR-007 | Portabilidad: PostgreSQL/SQLite; despliegue local y cloud. | P1 |
| NFR-008 | Mantenibilidad: monolito modular, contratos claros, ADRs. | P0 |
| NFR-009 | Accesibilidad: UI operable por teclado y legible en mostrador. | P1 |
| NFR-010 | Recuperación: backups y restauración probada. | P0 |
| NFR-011 | Compatibilidad: Windows/Linux/macOS (desktop), navegadores modernos (web). | P1 |

## 4. Restricciones

- No usar float para dinero.
- No usar last-write-wins para dominios financieros/inventario/ventas.
- No implementar microservicios en Fase 0/1.
- No afirmar cumplimiento fiscal/hardware sin evidencia.

## 5. Criterios de aceptación globales (base)

- Toda operación crítica genera evento/auditoría trazable.
- Toda escritura de negocio incluye alcance tenant.
- Toda sincronización es idempotente y observable.
- Todo documento confirmado tiene estado y transición válida.
- Toda corrección financiera/inventario usa operación compensatoria.
