# Ingeniería inversa — Nexo y Garvix (referencias públicas)

- Fecha: 2026-12-18
- Estado: **PARCIAL (solo fuentes públicas accesibles)**
- Tipo: observación pública + traducción a decisiones de diseño ABASTO

## 1. Fuentes consultadas (verificables)
| Fuente | URL | Acceso | Evidencia observada |
|---|---|---|---|
| Nexo (home) | https://nexo.com.do/ | Público | Título: "Punto de venta y facturación electrónica en RD \| Nexo POS". H1: "Sistema POS y facturación electrónica en República Dominicana". Posicionamiento: POS + facturación electrónica, operación comercial. |
| Garvix (home) | https://garvix.do/ | Público | Título: "Punto de venta, facturación electrónica e inventario - Garvix". H1: "Vende, factura y controla tu negocio". Posicionamiento: venta + facturación + control/inventario. |

**No accedido:** demos autenticadas, paneles internos, flujos reales de caja/POS detrás de login, documentación privada. No se inventan pantallas internas.

## 2. Patrones inferidos (nivel público, no certificado interno)

### Nexo (inferencia de posicionamiento/UX pública)
- Mensaje de simplicidad operativa para RD (POS + facturación).
- Promesa de rapidez/claridad para vender y facturar (orientación a mostrador/caja).
- **Traducción a ABASTO:** priorizar flujo de cobro claro, búsqueda rápida, total visible, acciones primarias inequívocas, menos ruido visual.

### Garvix (inferencia de posicionamiento/UX pública)
- Mensaje de amplitud: vender + facturar + controlar inventario/negocio.
- Promesa de suite comercial más completa.
- **Traducción a ABASTO:** navegación por dominios (operación, productos, abastecimiento, clientes, administración), dashboard con estado operativo real, tablas administrativas consistentes.

## 3. Decisiones adoptadas en ABASTO
- **De Nexo:** simplicidad operativa en POS (total dominante, cobro visible, búsqueda prominente, menos decoración), navegación corta y orientada a tareas.
- **De Garvix:** estructura modular por áreas de negocio (Operación/Productos/Abastecimiento/Clientes/Administración/Análisis), panel de control con KPIs y tablas reales.
- **Propio de ABASTO:** identidad verde petróleo + verde marca (no copia de paletas), tema claro/oscuro, modo por perfil de negocio ya existente (`business-profile`), datos reales (sin demo).

## 4. Decisiones descartadas
- Copia literal de layouts/colores/branding de Nexo o Garvix.
- Datos ficticios para "rellenar" dashboard.
- Reescritura total de Angular o introducción de librería UI nueva.
- Cambios de backend/contratos para facilitar UI.

## 5. Limitaciones
- No hubo inspección autenticada de Nexo/Garvix; el análisis profundo de flujos internos queda **NO VERIFICADO**.
- La evidencia de referencia es pública (home/posicionamiento), no captura interna de sus apps.
