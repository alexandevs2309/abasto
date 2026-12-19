# Sistema de Diseño ABASTO V2 (implementado base)

- Fecha: 2026-12-18
- Estado: Implementado (base) / en expansión por módulos
- Fuente: `frontend/src/styles.css`

## Identidad
- Marca ABASTO: verde (`--brand #1f7a5c`) + petróleo (`--sidebar #142435`).
- Objetivo: producto comercial serio, operativo, legible (no plantilla admin genérica).

## Tokens principales
- Color: `--brand`, `--primary`, `--bg`, `--surface`, `--line`, `--text`, semánticos success/warn/danger/accent.
- Dark: mapeo equivalente en `:root[data-theme="dark"]`.
- Tipografía: Inter/Segoe/Roboto; tabulares para montos (`.num/.mono`).
- Espaciado/radio: escala compacta, radios 6/8/10.

## Componentes
- Botones: primary/secondary/ghost/danger/sm.
- Formularios: input/select/textarea/label/field con focus visible.
- Superficies: card/header/body/footer.
- Datos: tablas con sticky header, hover, alineación numérica.
- Estados: badges, alerts, empty-state, skeleton.
- KPI: `.kpi-strip`, `.kpi-card` (acento/éxito/peligro).
- Layout: `.page-header`, `.panel-grid`, `.cash-workspace`, grids responsive.

## Patrones UX
- CTA principal por pantalla.
- Estados vacíos con explicación + siguiente acción.
- Caja: estado + sesiones + detalle + movimientos + cierre (por tarea).
- Dashboard: métricas reales + paneles operativos.
- Sidebar agrupada por dominio de negocio.

## Accesibilidad/UX
- Focus visible.
- Contraste reforzado en dark/light.
- `prefers-reduced-motion` soportado.
- Responsive (sidebar overlay móvil, grids colapsables).

## Pendiente
- Extraer componentes Angular standalone reutilizables (table shell/filter bar/modal shell) para reducir inline styles.
- Pasada de accesibilidad formal (teclado/ARIA por modal/form complejos).
