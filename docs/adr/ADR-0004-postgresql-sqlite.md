# ADR-0004 — PostgreSQL central, SQLite local

- **Estado:** Aceptado
- **Fecha:** 2026-12-15

## Contexto
Se necesita DB robusta central y DB embebida local para desktop/offline.

## Decisión
PostgreSQL para servidor/central; SQLite para nodo local/offline.

## Alternativas
- PostgreSQL en todos lados: pesado para desktop offline.
- SQLite en servidor multiusuario: insuficiente.
- Dual con mismo motor embebible: evaluar; no por defecto.

## Consecuencias
- Positivas: encaje natural por modalidad.
- Negativas: diferencias SQL/tipos; requiere capa de compatibilidad y pruebas duales.
