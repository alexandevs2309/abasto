# ABASTO P0 — Caja / Terminales / Sesiones

Fecha: 2026-03-12
HEAD: bf22b22

## Modelo real (código)

- **Branch (Sucursal):** ubicación operativa de la empresa.
- **Terminal:** punto de venta físico/lógico dentro de sucursal.
- **CashRegister (Caja registradora):** entidad administrativa asociada a terminal/sucursal. Tiene constraint de una sesión OPEN por register.
- **CashSession (Sesión/turno):** apertura/cierre operativo con fondo inicial, esperado, contado, diferencia, movimientos.
- **CashMovement:** entradas/salidas (ventas, gastos, pagos proveedor, manual).

## Confusión detectada
- UI exponía "Cajas (config.)", "Ajustes de caja", "Terminales", "Caja / Turno" como conceptos similares.
- Usuarios podían ver sesiones de varias registradoras y abrir otra sin entender contexto.

## Simplificación aplicada (compatible, sin migración)
- POS redirige a `/cash?open=1` cuando falta sesión (no a setup).
- Caja filtra por caja registradora activa por defecto; opción "Ver todas las cajas".
- Si ya hay sesión abierta para la caja activa: muestra aviso y bloquea abrir otra.
- Cierre muestra esperado/contado/diferencia con etiqueta sobra/falta/cuadra.
- Menú oculta "Elegir caja de trabajo" cuando contexto ya está configurado.
- Topbar: acceso rápido a estado de caja.

## Sin cambios (requiere decisión)
- No se eliminaron entidades Terminal/CashRegister/CashSession.
- No se cambiaron contratos API.
- No se migraron datos.

## Propuesta pendiente (autorización)
- Unificar UI en 2 niveles: **Operación > Caja** (turno) y **Configuración > Puntos de venta** (admin).
- Auto-crear terminal/caja por defecto en onboarding de negocio pequeño.
- Mostrar nombre de caja/terminal en sesión/listado (no solo fecha/ID).

## Dictamen
**PASS PARCIAL** (flujo más claro; modelo conceptual aún complejo en admin).
