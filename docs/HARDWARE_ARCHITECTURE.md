# Arquitectura de Hardware — COLMADO OS

- **Estado:** Borrador (Fase 0)
- **Fecha:** 2026-12-15

## 1. Objetivo

Integrar hardware de punto de venta sin acoplar el núcleo comercial a modelos o protocolos específicos.

## 2. Principio

`Core comercial -> Device Bridge API -> Adapter -> Driver/SDK/OS -> Dispositivo`

El núcleo emite trabajos de dispositivo (print, open drawer, read weight), no comandos de marca.

## 3. Componente: COLMADO Device Bridge

Responsabilidades:
- Descubrir y registrar dispositivos.
- Exponer capacidades (print, cut, cash drawer, scan, weight, display).
- Normalizar comandos.
- Encolar trabajos y confirmar resultado.
- Reintentar de forma segura.
- Registrar diagnósticos.

No responsabilidades:
- calcular totales;
- decidir impuestos;
- modificar ventas.

## 4. Dispositivos objetivo

| Dispositivo | Modo | Prioridad | Riesgo |
|---|---|---|---|
| Impresora térmica 58/80mm (ESC/POS) | USB/Red/Serial | P0 | Medio |
| Cajón de efectivo (vía impresora) | RJ11/impresora | P1 | Medio |
| Lector código de barras | USB HID/Serial | P0 | Bajo |
| Báscula | Serial/USB | P1 | Alto (calibración/protocolo) |
| Pantalla cliente | USB/HDMI/Web | P2 | Medio |
| KDS/pantalla cocina | Web/local | P2 | Bajo |

## 5. Modelo de adaptadores

Interfaz común (conceptual):
- `PrinterAdapter.print(document)`
- `CashDrawerAdapter.open()`
- `ScaleAdapter.readWeight()`
- `ScannerAdapter.subscribe()` (o input HID)
- `DisplayAdapter.show(order)`

Adaptadores iniciales propuestos:
- `escpos-network`
- `escpos-usb`
- `escpos-serial` (evaluar)
- `hid-barcode` (teclado wedge/HID)
- `serial-scale-generic` (driver configurable)

## 6. Cola de trabajos

- Tabla local `device_jobs`.
- Estados: `queued`, `processing`, `succeeded`, `failed`, `retrying`, `cancelled`.
- Idempotencia por `job_id`.
- Reintentos con backoff para errores transitorios.
- Errores permanentes: requieren acción del operador.

## 7. Impresión

- Plantillas de recibo versionadas.
- Render a formato intermedio (HTML/JSON template) -> adaptador ESC/POS.
- Reimpresión autorizada y auditada.
- Cola offline local.
- Confirmación visual en POS: impreso / pendiente / error.

## 8. Estrategia por plataforma

- **Windows:** drivers vendor + impresión red/USB; spooler local.
- **Linux:** CUPS/raw socket ESC/POS; permisos USB/serial.
- **macOS:** CUPS/red; firmar/notarizar app (fase distribución).
- **Web local:** impresión vía Device Bridge local, no directo desde navegador salvo fallback limitado.

## 9. Diagnóstico

- Test print.
- Test open drawer.
- Lectura de peso en vivo.
- Log de dispositivo (último error, latencia, reconexiones).
- Export de diagnóstico.

## 10. Certificación/compatibilidad

No se declara compatibilidad universal. Se debe mantener matriz:

| Modelo | Tipo | Conexión | OS | Estado | Evidencia |
|---|---|---|---|---|---|
| TBD | TBD | TBD | TBD | No verificado | N/A |

## 11. Riesgos

- Drivers propietarios inconsistentes.
- Dispositivos baratos con protocolos variantes.
- Básculas con formatos distintos.
- Permisos USB/serial en desktop.

Mitigación: empezar por ESC/POS de red y scanners HID; matriz de pruebas real.
