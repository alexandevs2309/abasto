# Arquitectura Fiscal Dominicana — COLMADO OS

- **Estado:** Borrador (Fase 0, requiere verificación legal/técnica continua)
- **Fecha:** 2026-12-15
- **Advertencia:** Este documento es una base técnica. **No constituye asesoría legal ni fiscal** y **no afirma cumplimiento DGII**. Toda implementación e-CF debe validarse contra documentación oficial vigente y proceso de certificación.

## 1. Principios

- El **núcleo comercial** no depende de detalles de DGII.
- La **emisión fiscal** es un adaptador/módulo desacoplado.
- El estado fiscal es independiente del estado comercial.
- La evidencia fiscal (XML, acuses, respuestas, hashes) se almacena de forma trazable.
- Contingencia y reintentos son idempotentes.

## 2. Fuentes oficiales consultadas (Fase 0)

| Fuente | URL | Observación |
|---|---|---|
| DGII - Comprobantes Fiscales Electrónicos (e-CF) | https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Paginas/default.aspx | Requisitos emisor electrónico / proveedor; consultado 2026-12-15 |
| DGII - Tipos y estructura e-CF | https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Paginas/TipoyEstructurae-CF.aspx | Estructura e-NCF (E + tipo + secuencial) y tipos 31-47 |
| DGII - Marco legal e-CF | https://www.dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Paginas/marcoLegal.aspx | Norma 06-2018, 05-19, 01-20, Decreto 254-06, Ley 32-23, Decreto 587-24, Resoluciones/Avisos |
| DGII - Guía Informativa NCF | https://dgii.gov.do/publicacionesOficiales/bibliotecaVirtual/contribuyentes/facturacion/Documents/Comprobantes%20Fiscales/2-Guia-Informativa-NCF.pdf | Estructura NCF (B + tipo + 8 dígitos), usos; consultado 2026-12-15 |
| DGII - FAQ Facturación Electrónica | https://dgii.gov.do/Preguntafrecuentes/Paginas/FAQS-facturacion-electronica.aspx | Características e-CF, clasificación, funcionamiento |
| DGII - Proceso certificación emisor | https://dgii.gov.do/cicloContribuyente/facturacion/comprobantesFiscalesElectronicosE-CF/Documentacin%20sobre%20eCF/Documentaciones%20Proceso%20de%20Certificaci%C3%B3n%20FE/Proceso-Certificacion-EmisorElectronico-Proveedor-Servicios-FECertificado.pdf | Etapas de postulación/pruebas/certificación |

**Nota:** Existen normas/avisos adicionales en el marco legal (Ley 32-23, Decreto 587-24, Norma 01-2020, Norma 09-2021, etc.). La implementación debe revisar el texto vigente completo antes de codificar.

## 3. Conceptos relevantes

### NCF (serie B, papel/tradicional según régimen aplicable)
- Estructura: `B` + 2 dígitos tipo + 8 dígitos secuencial = 11 caracteres (según guía DGII).
- Tipos comunes: B01 crédito fiscal, B02 consumo, B03 nota débito, B04 nota crédito, B11 compras, B12 único ingreso, B13 gastos menores, B14 regímenes especiales, B15 gubernamental, B16 exportaciones, B17 pagos exterior.

### e-NCF / e-CF (serie E)
- Estructura: `E` + 2 dígitos tipo + 10 dígitos secuencial = 13 caracteres (según DGII e-CF).
- Tipos: E31, E32, E33, E34, E41, E43, E44, E45, E46, E47 (equivalentes electrónicos; B12 no tiene equivalente electrónico según tabla pública consultada).

### Requisitos emisor electrónico (DGII, alto nivel)
- RNC activo y obligaciones tributarias.
- Certificado digital para procesos tributarios.
- Cumplir exigencias técnicas DGII.
- Solicitud vía OFV y aprobar certificación.
- Cumplir Norma 06-2018 y disposiciones aplicables.

## 4. Modelo funcional propuesto

```mermaid
flowchart LR
  Sale[Venta confirmada] --> FiscalDoc[Documento fiscal interno]
  FiscalDoc --> Assign[Asignar tipo/secuencia]
  Assign --> Build[Construir payload fiscal]
  Build --> Sign[Firma digital/certificado]
  Sign --> Submit[Enviar a DGII/servicio]
  Submit --> Ack[Acuse/TrackId/Estado]
  Ack --> Store[Guardar evidencia]
  Submit --> Retry[Reintento idempotente]
  Submit --> Contingency[Contingencia]
```

## 5. Separación comercial vs fiscal

| Comercial | Fiscal |
|---|---|
| Venta confirmada | Documento fiscal asociado |
| Total comercial | XML/payload fiscal |
| Cliente/ítems/pagos | Tipo e-CF/NCF, secuencia, firma, trackId |
| Estado: confirmed/returned | Estado: pending/submitted/accepted/rejected/contingency |

Una venta puede existir comercialmente aunque el envío fiscal esté pendiente/rechazado, según política operativa y normativa aplicable. El sistema debe hacerlo visible, no ocultarlo.

## 6. Estados fiscales internos (propuestos)

- `NOT_REQUIRED` (no aplica comprobante fiscal electrónico en ese flujo).
- `PENDING_DATA` (faltan datos).
- `PENDING_SEQUENCE` (sin secuencia asignada).
- `ASSIGNED` (NCF/e-NCF reservado/asignado).
- `BUILT` (payload generado).
- `SIGNED` (firmado).
- `SUBMITTED` (enviado).
- `ACCEPTED` (aceptado por DGII/acuse esperado).
- `REJECTED` (rechazado; requiere acción).
- `CONTINGENCY` (emitido/registrado en contingencia según regla).
- `CANCELLED` (solo si el flujo normativo lo permite antes de aceptación/uso; normalmente usar nota de crédito).

## 7. Datos y evidencia a conservar

- Tipo de comprobante, e-NCF/NCF, secuencia/rango.
- RNC emisor/receptor (cuando aplique), totales, impuestos.
- Hash/integridad del XML.
- XML firmado/enviado y respuesta.
- TrackId/acuse/errores.
- Timestamps UTC y usuario/dispositivo origen.
- Reintentos y resultado por intento.

## 8. Contingencia

- Detectar indisponibilidad DGII/red/certificado.
- Marcar documento en contingencia según reglas vigentes.
- No duplicar envíos: idempotencia por documento/track.
- Reconciliar al recuperar servicio.
- Procedimiento exacto: **verificar con DGII/Norma vigente antes de implementar**.

## 9. Reglas que requieren verificación antes de codificar

- Campos XML exactos por tipo e-CF y versión de formato.
- Reglas de RNC/Cédula/consumidor final.
- Tratamiento ITBIS, exentos, propinas, descuentos.
- Notas de crédito/débito: plazos y referencias obligatorias.
- Representación impresa/QR (si aplica).
- Envío de resúmenes, acuse de recibo y aprobación comercial (B2B e-CF).
- Plazos de contingencia y reenvío.
- Vigencia de secuencias y reglas de vencimiento.
- Alcance de e-CF para clientes no electrónicos / consumidores finales.

## 10. Riesgos fiscales

- Implementar sin certificación: alto.
- Mezclar estado comercial y fiscal: alto.
- No guardar evidencia: alto.
- Reintentos no idempotentes: alto.
- Cambios normativos: medio/alto.

## 11. Próximos pasos (Fase 1+)

1. Levantar matriz normativa completa (Ley 32-23, Decreto 587-24, Norma 01-2020, etc.).
2. Definir modelo de datos fiscal detallado.
3. Crear sandbox de pruebas con DGII (cuando autorizado).
4. Diseñar proveedor de firma digital y gestión de certificados.
5. Definir estrategia de secuencias y contingencia aprobada por experto fiscal.
