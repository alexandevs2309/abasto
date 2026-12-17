# Visión del Producto — COLMADO OS

- **Estado:** Borrador (Fase 0)
- **Fecha:** 2026-12-15
- **Propietario:** Pendiente de asignación (propietario del proyecto)

## 1. Propósito

COLMADO OS es una plataforma comercial integral (Business Operating System) para operar negocios minoristas y de hospitalidad en República Dominicana, con capacidad de expansión a otros mercados. Su propósito es unificar ventas, inventario, compras, clientes, caja, finanzas, reportes, fiscalidad y operaciones en un sistema confiable, auditable y utilizable en condiciones reales de conectividad.

## 2. Problema que resuelve

Los comercios pequeños y medianos suelen operar con mezclas frágiles de cuadernos, hojas de cálculo, POS limitados, apps desconectadas y procesos manuales. Esto genera:
- pérdidas por descontrol de inventario y fiados;
- cierres de caja inconsistentes;
- dificultad para cumplir obligaciones fiscales;
- dependencia de Internet para operar;
- poca trazabilidad ante errores o fraudes;
- dificultad para escalar a múltiples sucursales.

## 3. Visión

Ser la plataforma operativa estándar para comercios dominicanos, desde un colmado de barrio hasta cadenas de sucursales, ofreciendo operación local confiable y gestión central cuando se necesite, sin sacrificar integridad de datos ni control fiscal.

## 4. Usuarios objetivo

| Perfil | Necesidad principal |
|---|---|
| Dueño/administrador | Visibilidad, control, rentabilidad, cumplimiento, backups |
| Cajero/vendedor | Venta rápida, poco error, interfaz clara |
| Encargado de almacén | Recepciones, conteos, movimientos trazables |
| Encargado de compras | Proveedores, costos, cuentas por pagar |
| Supervisor multi-sucursal | Consolidación, políticas, auditoría |
| Mesero/cocina (restaurante) | Comandas, mesas, KDS, tiempos |
| Contador/fiscal | Reportes, comprobantes, exportaciones, trazabilidad |

## 5. Propuesta de valor

- **Confiable offline:** vende y opera aunque falle Internet.
- **Trazable:** cada movimiento financiero/inventario tiene origen.
- **Modular:** se activa lo que el negocio necesita.
- **Multi-negocio:** soporta colmado, minimarket, tienda, restaurante.
- **Fiscalmente preparado:** arquitectura separada para NCF/e-CF y reglas DGII.
- **Soberanía de datos:** exportación, backups y opción self-hosted.

## 6. Principios de producto

1. Corrección sobre velocidad.
2. Evidencia sobre afirmaciones.
3. Operación real sobre demo.
4. Simplicidad en caja, rigor en backoffice.
5. Offline-first real, no caché cosmética.
6. Extensibilidad por módulos y contratos.
7. Seguridad y auditoría por defecto.

## 7. Alcance inicial (horizonte de producto)

### MVP comercial (futuro, post-Fase 0)
- Tenancy básico (empresa/sucursal/usuarios/roles).
- Catálogo y precios.
- POS ventas contado + pagos mixtos básicos.
- Caja (apertura/cierre/arqueo).
- Inventario por movimientos.
- Clientes básicos y fiado controlado.
- Reportes esenciales.
- Impresión térmica básica.
- Sincronización núcleo local->central.

### Expansión
- Compras completas, cuentas por pagar.
- Multi-almacén avanzado, lotes/vencimientos.
- Restaurante (mesas, KDS, recetas).
- Fiscal e-CF integración certificable.
- BI avanzado e IA asistiva.
- SaaS multi-tenant administrado.

## 8. Fuera de alcance (Fase 0 y MVP temprano)

- Certificación DGII e-CF completada (requiere proceso externo).
- Integración con todos los modelos de hardware del mercado.
- IA autónoma que ejecute acciones financieras/inventario.
- Microservicios distribuidos.
- App móvil nativa completa (evaluar PWA/cliente web responsive primero).
- Contabilidad contable completa (solo interfaces/exportes y bases en etapas tempranas).

## 9. Métricas de éxito (producto)

- Tiempo de cobro en POS: objetivo < 5 segundos para venta simple (por validar en pruebas).
- Pérdida de operaciones confirmadas: 0 tolerado.
- Divergencia de inventario sin movimiento registrado: 0 tolerado.
- Recuperación ante corte eléctrico: estado consistente y auditable.
- Sincronización: 100% de eventos con idempotencia y trazabilidad de estado.
- Adopción: usuario cajero capacitado en < 30 minutos para flujo básico.

## 10. Riesgos de producto

- Complejidad de offline-first y fiscalidad simultáneas.
- Variabilidad de hardware en RD.
- Expectativas de "hacer todo" desde el inicio.
- Cambios normativos DGII.
- Baja conectividad y equipos modestos.

## 11. Supuestos

- Los negocios objetivo aceptan un modelo de instalación local o híbrido.
- Habrá acceso a documentación técnica DGII y proceso de certificación para e-CF cuando se implemente.
- El propietario priorizará MVP auditable sobre amplitud funcional.

## 12. Dependencias externas

- DGII (normas, certificación, ambientes e-CF).
- Proveedores de certificados digitales.
- Fabricantes/drivers de hardware.
- Servicios de hosting/pagos (solo en modalidad cloud).
