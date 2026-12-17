# UI Auditoría Visual 1 — COLMADO OS

Fecha: 2026-12-16  
Alcance: auditoría visual de UI-1.1 usando **solo evidencia existente** en `docs/reports/evidence/ui-1-1-2/` (15 PNG).  
Método: inspección directa de artefactos PNG (dimensiones/metadata con Pillow), inspección de DOM/layout en Playwright sobre la misma build/viewport, y revisión del código de estilos/componentes que generan las capturas. **No se usaron servicios externos de visión. No se modificó frontend/backend.**

## Resumen ejecutivo
La UI pasó de prototipo a una base visual profesional y coherente (tokens, shell, login, POS en tarjetas). La dirección es correcta para un POS/ERP sobrio. Sin embargo, aún no alcanza nivel “producto comercial pulido”: hay problemas de jerarquía operativa, exposición de detalles técnicos (UUID/JSON), densidad/scroll en móvil, y falta de patrones POS de alta velocidad (acciones primarias, estados, feedback, navegación móvil).

**Veredicto:** base sólida (7/10 visual estructural), pero requiere una pasada de refinamiento UI (sin nuevas features) antes de venderlo como acabado comercial.

## Evidencia inspeccionada (todas las capturas)
| Captura | Tamaño |
|---|---:|
| 01-login/1920x1080.png | 1920x1080 |
| 01-login/1366x768.png | 1366x768 |
| 01-login/1024x768.png | 1024x768 |
| 01-login/768x1024.png | 768x1024 |
| 02-shell-pos/1920x1080.png | 1920x1080 |
| 02-shell-pos/1366x768.png | 1366x831 |
| 02-shell-pos/1024x768.png | 1024x1489 |
| 02-shell-pos/768x1024.png | 768x2003 |
| 03-pos-catalogo/1920x1080.png | 1920x1080 |
| 04-pos-carrito/1920x1080.png | 1920x1080 |
| 05-cobro/1920x1080.png | 1920x1080 |
| 06-caja-abierta/1920x1080.png | 1920x1080 |
| 07-pos-responsive/1366x768.png | 1366x883 |
| 07-pos-responsive/1024x768.png | 1024x1578 |
| 07-pos-responsive/768x1024.png | 768x2055 |

## Estado por pantalla

### 1) Login (01-login/*)
- **Estado:** Bueno, base comercial.
- **Positivo:** layout split claro, marca visible, formulario limpio, CTA primario claro, jerarquía simple.
- **Problemas:**
  - Marca solo tipográfica; falta isotipo/logo/identidad más memorable (media).
  - El panel derecho es texto genérico; aporta marca pero poco valor operativo (baja).
  - No hay enlace/ayuda de recuperación de acceso ni indicación de entorno (baja, funcionalidad futura; solo considerar UX).
  - En 768 el aside desaparece (correcto) pero queda mucho espacio vertical y poca presencia de marca (baja).

### 2) Shell autenticado / POS vacío (02-shell-pos/*)
- **Estado:** Aceptable.
- **Positivo:** sidebar/topbar claros, navegación agrupada, estado de caja visible.
- **Problemas:**
  - Título topbar fijo “Punto de venta” aunque el área ya lo muestra; redundancia menor (baja).
  - Usuario solo muestra nombre; falta rol/contexto empresa visible fuerte (media).
  - Navegación futura deshabilitada ocupa mucho espacio visual (baja).

### 3) POS con catálogo (03-pos-catalogo/*)
- **Estado:** Aceptable con defectos de usabilidad.
- **Positivo:** estructura 3 columnas, cards, tabla legible.
- **Problemas:**
  - Acción “Preparar terminal/caja” expone flujo técnico/bootstrap al cajero (alta).
  - Terminal se muestra como UUID truncado (`271ce47a…`) — técnico, no comercial (alta).
  - Botón “Buscar” compite con acción principal; falta affordance de Enter/icono (media).
  - Columna de acciones en tabla sin encabezado (baja).

### 4) POS con carrito (04-pos-carrito/*)
- **Estado:** Funcional, poco pulido.
- **Problemas:**
  - Inputs de cantidad/descuento en tabla se ven crudos; falta alineación numérica a la derecha (media).
  - No hay total por línea destacado ni indicador de stock insuficiente en UI (media, visual).
  - Botón “Quitar” estilo ghost se pierde entre filas (baja).

### 5) Panel de cobro (05-cobro/*)
- **Estado:** Aceptable.
- **Problemas:**
  - “Confirmar venta” depende de scroll/contexto; en desktop está bien pero jerarquía podría ser más fuerte (media).
  - No hay distinción visual entre métodos de pago (iconos/agrupación) (baja).
  - Mensaje de validación servidor es útil pero pequeño (baja).

### 6) Estados de caja (06-caja-abierta/*)
- **Estado:** Aceptable.
- **Problemas:**
  - Badge “Caja abierta” bien, pero bloque de sesión mezcla preparación, apertura y cierre en una sola tarjeta (alta).
  - “Fondo de apertura” y “Conteo de cierre” visibles al mismo tiempo generan ruido cognitivo (media).
  - Falta resumen de sesión (quién abrió, hora, fondo) (media).

### 7) Responsive (02/07 responsive)
- **Estado:** Funcional, con fricción.
- **Métricas:** 768px sin overflow horizontal (`overflowX=0`), sidebar oculto, contenido 768px; altura de página ~2003px.
- **Problemas:**
  - Scroll vertical largo; cobro/confirmación quedan muy abajo (alta).
  - Sin navegación móvil alternativa (sidebar oculto = sin acceso a módulos futuros/navegación) (alta cuando haya más módulos).
  - Tablas en 768px pueden exigir scroll/compresión; acciones por fila pequeñas para táctil (media).

## Problemas visuales detectados (detallado)

| # | Pantalla | Evidencia | Problema concreto | Impacto | Corrección propuesta | Prioridad |
|---|---|---|---|---|---|---|
| 1 | POS/Caja | 03/06, DOM: terminal UUID truncado | Se muestra ID técnico (`271ce47a…`) en “Terminal” | Baja confianza; parece debug | Mostrar nombre/código de terminal/caja (“Caja 1 · Terminal 1”) y ocultar UUID | Alta |
| 2 | POS/Caja | 02/03/06 | “Preparar terminal/caja” expone bootstrap técnico | Confunde flujo operativo real | Separar en flujo de configuración inicial / estado listo; CTA contextual | Alta |
| 3 | POS | 04/05/06, 768px altura 2003px | Cobro/confirmación quedan lejos en móvil/tablet vertical | Lentitud en operación táctil | En móvil: sticky summary/CTA o pestañas “Productos/Carrito/Cobro” | Alta |
| 4 | Shell móvil | 02-shell-pos/768, 07/768 | Sidebar desaparece sin menú alterno | Navegación bloqueada en pantallas pequeñas | Agregar botón hamburguesa/drawer móvil | Alta |
| 5 | Ventas recientes | código/DOM panel detalle | Detalle de venta renderizado como JSON crudo en `<pre>` | No comercial; difícil de leer | Plantilla de detalle (número, estado, líneas, pagos, total) | Alta |
| 6 | Caja | 03/06 | Apertura y cierre visibles simultáneamente con igual peso | Ruido cognitivo | Mostrar bloque según estado (abrir cuando cerrada, cerrar cuando abierta) | Media |
| 7 | Carrito | 04 | Cantidad/descuento sin alineación numérica ni formato | Errores de lectura/captura | Alinear números a la derecha; inputs compactos; step/validación visual | Media |
| 8 | Tablas | 03/04/05 | Encabezado de acciones vacío / botones “Agregar/Quitar” repetitivos | Menor claridad/accesibilidad | Encabezado “Acción”; icono+texto o botón secundario consistente | Media |
| 9 | Topbar/Shell | 02-07 | Contexto empresa/rol poco visible | Usuario no confirma contexto operativo | Mostrar empresa + sucursal + rol en topbar (pill claro) | Media |
| 10 | POS | 03 | Estado vacío de productos depende de “Buscar” manual | Primera carga fría | Auto-cargar productos al entrar o estado con CTA “Cargar productos” | Media |
| 11 | Login | 01 | Marca solo texto, sin símbolo | Identidad menos memorable | Añadir isotipo simple/monograma “CO” consistente | Baja |
| 12 | Navegación | shell | Items futuros deshabilitados ocupan espacio | Ruido para MVP | Colapsar sección “Próximamente” o reducir peso visual | Baja |
| 13 | Tipografía/valores | 02-06 | Métricas/IDs mezclan jerarquías | Lectura irregular | Definir escala (display/heading/body/mono) y usar mono solo para códigos visibles útiles | Baja |

## Consistencia entre módulos
- **Consistente:** paleta, bordes, cards, botones, tipografía base, badges.
- **Inconsistente:** manejo de detalles técnicos (UUID/JSON) vs. resto pulido; topbar título estático; secciones de caja sin estados contextuales.
- **Design system:** buena base CSS tokens; faltan componentes de “table actions”, “key-value summary”, “section state”, “mobile nav drawer”.

## Problemas responsive
- Sin overflow horizontal detectado (0px en 768/1920).
- Sidebar oculto en <=800px sin reemplazo de navegación.
- Contenido largo en móvil (2003–2055px) hace que cobro/confirmación quede lejos.
- Tablas anchas (carrito/productos) en móvil: riesgo de legibilidad/táctil; requiere patrón de cards o scroll interno visible con columnas prioritarias.

## Recomendaciones priorizadas

### Crítica/Alta (primero)
1. Reemplazar UUID/JSON técnico por UI comercial (terminal/caja legible, detalle de venta estructurado).
2. Rediseñar bloque de sesión de caja por estados (Cerrada → Abrir; Abierta → Resumen + Cerrar).
3. Hacer POS usable en 768px (CTA/cobro accesible; drawer de navegación).
4. Eliminar “bootstrap” técnico de la vista principal o convertirlo en asistente de configuración.

### Media
5. Mejorar tabla de carrito (alineación numérica, columnas, acción).
6. Mejorar contexto topbar (empresa/sucursal/rol).
7. Auto-carga/empty state de productos.
8. Refinar jerarquía de acciones en búsqueda/cobro.

### Baja
9. Isotipo/branding.
10. Reducir ruido de navegación futura.
11. Micro-ajustes tipográficos.

## Propuesta de dirección visual unificada
- **Nombre interno:** “Colmado OS Retail Pro”.
- **Principios:** claridad operativa, cero datos técnicos en UI, una acción primaria por bloque, estados explícitos.
- **Layout POS desktop:** barra superior de contexto (empresa/sucursal/caja/usuario) + área de trabajo 2 columnas operativas (Catálogo/Carrito) y panel derecho de cobro fijo/sticky.
- **Layout móvil:** tabs o secciones colapsables (Catálogo / Carrito / Cobro) con barra inferior de total + confirmar.
- **Regla de contenido:** nunca mostrar UUID/JSON al usuario final; usar códigos legibles y vistas estructuradas.
- **Regla de componentes:** cada card debe tener estado (vacío, listo, cargando, error) y una acción principal.

## Limitación de método
El modelo de esta sesión no puede renderizar/ver píxeles de PNG directamente. La auditoría se apoyó en: inspección de todos los PNG existentes (inventario/dimensiones), DOM/layout real con Playwright en las mismas resoluciones, y revisión del código fuente que produce la UI. Para una revisión humana final, abrir las capturas listadas en `docs/reports/evidence/ui-1-1-2/`.
