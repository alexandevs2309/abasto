# Sistema de diseño ABASTO (implementado)

- Fecha: 2026-12-18
- Estado: **Implementado base (v1) / parcial por pantallas**
- Fuente: `frontend/src/styles.css`, `frontend/src/app/pages/shell.page.ts`

## 1. Dirección
- Identidad: **comercial profesional, clara, operativa** (no plantilla genérica).
- Mezcla: simplicidad operativa (Nexo) + estructura modular comercial (Garvix).
- Prioridad: legibilidad, rapidez, jerarquía, densidad controlada.

## 2. Tokens (CSS variables)
- Marca: `--brand #1f7a5c`, `--brand-strong #17624a`, soft/border.
- Superficies: `--bg`, `--bg-subtle`, `--surface`, `--surface-alt`, `--surface-muted`.
- Texto: `--text`, `--text-muted`, `--text-soft`.
- Semánticos: success/warn/danger/accent + soft/border.
- Sidebar: gradiente petróleo (`--sidebar/#142435`, `--sidebar-2/#102030`), activo con acento verde.
- Radios: 6/8/10px. Sombras suaves (`--shadow-sm`, `--shadow`).
- Tipografía: Inter/Segoe/Roboto/Arial; números tabulares (`.num`, `.mono`).

## 3. Tema oscuro
- Implementado por `:root[data-theme="dark"]` con equivalentes semánticos (no inversión cruda).
- Persistencia existente: `localStorage` clave `abasto-theme` (respetada).
- Componentes cubiertos: shell, cards, tablas, inputs, badges, alerts, POS, dashboard.

## 4. Componentes/patrones
- Botones: `.btn`, `.btn-primary`, `.btn-secondary`, `.btn-ghost`, `.btn-danger`, `.btn-sm`.
- Inputs: `.input`, `.select`, `.label`, `.field`.
- Superficies: `.card`, `.card-header`, `.card-body`, `.card-footer`.
- Tablas: `.table-wrap`, `table/th/td`, hover, sticky header, números alineados.
- Estados: `.badge-*`, `.alert-*`, `.empty-state`, `.skeleton`.
- Layout: `.page-header`, `.grid-*`, `.kpi-strip`, `.panel-grid`.
- Shell: sidebar agrupada, topbar con contexto/tema/usuario, mobile overlay.

## 5. Navegación (IA)
Agrupación real implementada en shell:
- Inicio
- Operación (POS/Ventas/Caja)
- Productos (Catálogo/Inventario)
- Abastecimiento (Compras/Proveedores)
- Clientes
- Administración (según capacidades)
- Análisis (Auditoría)

## 6. Responsive
- Sidebar colapsable móvil con overlay.
- Grids KPI/paneles colapsan a 1-2 columnas.
- POS y tablas con overflow controlado.
- Breakpoints: 1200/1100/980/800/700px.

## 7. Reglas de uso
- No usar color como único indicador de estado (badge + texto).
- Totales/importes siempre tabulares y destacados.
- Primaria solo para acción principal del contexto.
- No crear tarjetas decorativas sin dato/acción real.
- Mantener datos reales; estados vacíos explicativos.

## 8. Pendiente
- Unificar componentes Angular reutilizables (extraer botones/tablas/modales a componentes TS) si se decide en fase siguiente.
- Revisar pantalla por pantalla admin y formularios largos para paneles/pasos.
