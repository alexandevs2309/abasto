# COLMADO OS

**Business Operating System for Retail & Hospitality**  
Plataforma comercial integral para colmados, minimarkets, supermercados pequeños/medianos, tiendas especializadas y restaurantes. Diseñada para República Dominicana con capacidad de expansión.

> **Estado del proyecto: FASE 1 — ESQUELETO TÉCNICO Y NÚCLEO CONFIABLE (en curso, autorizada por el propietario 2026-12-15).**  
> Fase 0 completada documentalmente. El repositorio contiene base documental/arquitectónica y se inició el esqueleto técnico. **No** incluye funcionalidades comerciales completas, integraciones fiscales certificadas ni soporte de hardware verificado.

## Qué es COLMADO OS

COLMADO OS busca ser una plataforma profesional, modular y auditable para operar negocios reales, con:

- **Offline-first real**: operación local con sincronización segura.
- **Multiplataforma**: Desktop (Windows/Linux/macOS), Local Server (LAN) y Cloud/SaaS.
- **Multiempresa y multisucursal**: aislamiento estricto y trazabilidad.
- **Núcleo comercial único**: mismas reglas de negocio en todas las modalidades.
- **Fiscalidad RD desacoplada**: preparada para NCF/e-CF/DGII sin mezclar lógica fiscal con el núcleo comercial.
- **Hardware por adaptadores**: impresoras, cajones, lectores, básculas, pantallas.

## Modalidades

| Modalidad | Propósito | Conectividad |
|---|---|---|
| Desktop | Terminal/POS instalable en tienda | Funciona offline; sincroniza cuando hay enlace |
| Local Server | Servidor en LAN para varios terminales | Opera sin Internet en red local |
| Cloud/SaaS | Administración central, multi-sucursal, servicios | Requiere conexión para funciones cloud; no bloquea operación local ya diseñada |

## Principios clave

- Operaciones confirmadas no desaparecen silenciosamente.
- Dinero en decimal/enteros menores (nunca float).
- Inventario por movimientos (ledger), no edición directa de stock.
- Documentos confirmados: no borrado físico; correcciones compensatorias auditadas.
- Idempotencia, outbox/inbox y reconciliación en sincronización.
- IA solo como recomendación/consulta; nunca modifica datos financieros/inventario/documentos confirmados.

## Estructura del repositorio

```
AGENTS.md                 # Autoridad de gobierno del repo
README.md                 # Este archivo
docs/                     # Visión, arquitectura, dominio, seguridad, fiscal, roadmap, riesgos
  adr/                    # Architecture Decision Records
  diagrams/               # Diagramas Mermaid
  risks/                  # Registro de riesgos
  reports/                # Reportes de fase
backend/                  # (Fase 1+) Núcleo/backend Django
frontend/                 # (Fase 1+) Frontend Angular
desktop/                  # (Fase 1+) Shell Tauri
infra/                    # Despliegue/observabilidad
scripts/                  # Utilidades de desarrollo
.github/workflows/        # CI (esqueleto)
```

## Documentación principal

- [AGENTS.md](AGENTS.md)
- [Visión del producto](docs/PRODUCT_VISION.md)
- [Requisitos](docs/PRODUCT_REQUIREMENTS.md)
- [Arquitectura del sistema](docs/SYSTEM_ARCHITECTURE.md)
- [Modelo de dominio](docs/DOMAIN_MODEL.md)
- [Diseño de base de datos](docs/DATABASE_DESIGN.md)
- [Arquitectura offline-first](docs/OFFLINE_FIRST_ARCHITECTURE.md)
- [Protocolo de sincronización](docs/SYNC_PROTOCOL.md)
- [Seguridad](docs/SECURITY_ARCHITECTURE.md)
- [Fiscalidad dominicana](docs/DOMINICAN_FISCAL_ARCHITECTURE.md)
- [Hardware](docs/HARDWARE_ARCHITECTURE.md)
- [Estrategia API](docs/API_STRATEGY.md)
- [Estrategia de pruebas](docs/TEST_STRATEGY.md)
- [Despliegue](docs/DEPLOYMENT_STRATEGY.md)
- [Roadmap](docs/ROADMAP.md)
- [Decisiones](docs/DECISION_LOG.md)
- [Riesgos iniciales](docs/risks/INITIAL_RISK_REGISTER.md)
- [Expediente Fase 0](docs/reports/FASE_0_EXPEDIENTE.md)

## Estado de verificación

| Área | Estado |
|---|---|
| Documentación de fundación | Implementado (documental) |
| Código de negocio | Pendiente |
| CI ejecutable | Parcial (esqueleto, no validado con código) |
| Integración DGII e-CF | No verificado / Pendiente |
| Compatibilidad hardware | No verificado / Pendiente |
| Certificaciones | No aplica / No verificado |

## Desarrollo (cuando inicie Fase 1)

La Fase 1 será autorizada por el propietario del proyecto. Incluirá esqueleto técnico, migraciones, identidad/tenancy, pruebas y CI real. No se realizarán commits/push sin autorización humana explícita.

## Licencia

Pendiente de definición por el propietario (recomendación a evaluar en Fase 1: licencia propietaria o estrategia open-core; registrar en ADR).
