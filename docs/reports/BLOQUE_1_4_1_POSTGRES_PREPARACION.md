# BLOQUE 1.4.1 — Preparación entorno PostgreSQL para certificación (auditoría)

Fecha: 2026-12-16  
Modo: **solo auditoría/preparación** (sin instalaciones, sin cambios de sistema, sin cambios de backend/tests, sin commits/push, sin publicar repo).

## 1. Auditoría real del entorno

### Sistema
- OS: Zorin OS 18.2 (base Ubuntu 24.04 noble), `PRETTY_NAME="Zorin OS 18.2"`
- Kernel/arch: Linux x86_64 (`auron-MS-7788 7.0.0-44-generic ... x86_64`)
- RAM: 15Gi total, ~12Gi disponible.
- Disco: `/` ( /dev/sda2 ) 109G total, 90G usados, **15G disponibles (87% uso)**. Riesgo: espacio justo para instalar paquetes/cluster y logs.

### Python / proyecto
- Python sistema: 3.12.3
- Python venv backend: 3.12.3 (`backend/.venv/bin/python`)
- pytest configurado en `backend/pyproject.toml`: `DJANGO_SETTINGS_MODULE=config.settings.test`, `testpaths=["tests"]`.
- Dependencia PostgreSQL declarada: `backend/requirements/base.txt` incluye `psycopg[binary]>=3.2,<4.0`.
- En venv: `psycopg==3.3.10` y `psycopg-binary==3.3.10` instalados (driver disponible).

### PostgreSQL / contenedores
- Binarios PG: **no encontrados** (`psql`, `postgres`, `pg_ctl`, `pg_isready`, `initdb`, `pg_lsclusters`).
- Paquetes PG instalados: ninguno (solo referencias "no instalados").
- Directorio datos PG: `/var/lib/postgresql` no existe.
- Docker/Podman: **no disponibles** (`docker`/`podman` no encontrados).
- Snap: presente (`/usr/bin/snap`).
- APT: candidato disponible `postgresql 16+257build1.1` (noble-updates/main). **No instalado**.

### Configuración DB Django (auditada, sin secretos)
- `backend/config/settings/base.py`: DB por env (`DB_ENGINE`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT`), default SQLite (`db.sqlite3`).
- `backend/config/settings/test.py`: si `TEST_POSTGRES=1` o `DB_ENGINE` termina en `postgresql`, usa PostgreSQL con defaults de test (`colmadoos_test` / host 127.0.0.1 / puerto 5432). Si no, usa SQLite en memoria.
- `TEST_POSTGRES` no está definido en el entorno actual (comprobación por ausencia; no se mostraron valores secretos).

## 2. Auditoría de pruebas de concurrencia

Archivo: `backend/tests/test_concurrency_postgres.py` (6 tests recolectados).

### Inventario de pruebas (6)
1. `test_sale_number_sequence_concurrent_same_company` (línea ~36)
2. `test_inventory_oversell_prevented_concurrent` (línea ~71)
3. `test_cash_open_concurrent_only_one_open_session` (línea ~109)
4. `test_return_concurrent_same_qty_does_not_over_return` (línea ~138)
5. `test_idempotent_sale_confirm_concurrent_same_key_same_payload` (línea ~185)
6. `test_cash_close_concurrent_only_one_wins` (línea ~220)

### Verificaciones solicitadas
- **Se ejecutan realmente con `TEST_POSTGRES=1`**: SÍ por diseño. Tienen `pytestmark = skipif(os.environ.get('TEST_POSTGRES','0') != '1')` a nivel módulo; con `TEST_POSTGRES=1` no se omiten. Actualmente se omiten (2 skips observados en suite cuando no se incluye explícitamente; 6 recolectables).
- **Usan PostgreSQL y no SQLite**: CONDICIONAL. Usan la BD configurada por Django; `config.settings.test` selecciona PostgreSQL solo cuando `TEST_POSTGRES=1` o `DB_ENGINE` PostgreSQL. Por tanto, la certificación PG requiere ejecutar con `TEST_POSTGRES=1` (o DB_ENGINE PG) apuntando a PG real. Si se ejecutan sin eso, no correrían (skip). Riesgo residual: alguien podría forzar DB_ENGINE PG sin TEST_POSTGRES pero con otra config; la práctica recomendada es usar `TEST_POSTGRES=1`.
- **Conexiones/transacciones independientes**: PARCIAL/ACEPTABLE. Usan `threading.Thread`, `threading.Barrier`, `close_old_connections()` en cada worker, y `@pytest.mark.django_db(transaction=True)` (comportamiento TransactionTestCase: transacciones reales, no atomic envolvente). Adecuado para concurrencia real en PG. No usan procesos separados; hilos son válidos con Django + PG para este nivel.
- **Migraciones necesarias**: dependen del esquema migrado. En CI se ejecuta `migrate --noinput` antes de tests. Localmente se debe ejecutar migraciones contra la BD PG de test.
- **No comparten datos entre pruebas**: ACEPTABLE con `transaction=True` (Django limpia tablas entre tests). Cada test crea sus propios datos con nombres/IDs distintos.
- **Limpieza**: manejada por el test harness de Django (`transaction=True`).
- **Falsos positivos por sincronización**: RIESGO BAJO. Usan `Barrier` para arranque simultáneo y joins con timeout. Observaciones menores (no cambian tests, solo auditoría): `test_inventory_oversell_prevented_concurrent` no aserta errores explícitos (solo invariantes finales); algunos tests no asertan el código del "perdedor" más allá del conteo de éxitos. Aun así validan invariantes críticos (no sobreventa, no duplicado, una sola sesión abierta/cerrada).

## 3. Auditoría workflow CI

Archivo: `.github/workflows/ci.yml` (job `backend-postgres`).
- Service: `postgres:16` con DB/usuario/password de test, healthcheck `pg_isready`.
- Env: `DJANGO_SETTINGS_MODULE=config.settings.test`, `DB_ENGINE=django.db.backends.postgresql`, host `127.0.0.1`, puerto `5432`, `TEST_POSTGRES=1`.
- Pasos: checkout, setup Python 3.12, instalar deps, `manage.py check`, `manage.py migrate --noinput`, `pytest -q` (suite completa), luego `pytest -q tests/test_concurrency_postgres.py` (ejecución explícita).
- Evaluación: **cumple lo requerido** para certificación PG en CI. No se ha ejecutado aquí (no hay remoto/CI ejecutado).

## 4. Alternativas evaluadas (sin instalar/modificar)

### A. PostgreSQL instalado localmente (APT)
- **Viabilidad técnica**: alta (paquete candidato disponible para noble).
- **Pros**: reproduce bien producción; rápido para iterar; no depende de Docker; usa driver ya instalado en venv.
- **Contras**: requiere instalación de paquetes del sistema (sudo) y configuración local; disco al 87% (15G libres, riesgo medio); deja servicios/paquetes en el sistema; requiere crear usuario/DB de test local.
- **Seguridad**: aceptable si se usa BD local solo para test, sin exponer puerto, credenciales de test aisladas.
- **Reproducibilidad**: media (depende del estado local).
- **Compatibilidad**: alta (Django + psycopg ya listos).

### B. PostgreSQL mediante Docker/Podman
- **Viabilidad actual**: **no viable ahora** (Docker/Podman no instalados).
- **Pros**: aislado y reproducible; fácil limpiar.
- **Contras**: requiere instalar Docker/Podman (cambio de sistema) y espacio de imágenes; no disponible.
- **Reproducibilidad**: alta.

### C. PostgreSQL temporal externo (sin publicar repo)
- **Viabilidad**: depende de que exista un servidor PG accesible (local/red) provisto por humano.
- **Pros**: no instala PG local; puede usarse el venv actual.
- **Contras**: requiere credenciales/endpoint confiable; riesgo de exponer datos si se usa mal; no disponible por defecto.
- **Reproducibilidad**: media/baja.

### D. GitHub Actions (CI remoto)
- **Viabilidad**: workflow listo, pero **bloqueado** por regla de no publicar repo/no push/no crear remoto.
- **Pros**: evidencia oficial reproducible, ambiente limpio, ya configurado.
- **Contras**: requiere autorización para publicar/push (fuera de esta misión).

## 5. Alternativa recomendada

**Recomendada (para certificación real): D. GitHub Actions** cuando exista autorización humana para publicar/push. Da evidencia CI limpia y ya está preparada.

**Recomendada (para validación local inmediata, si se autoriza instalación): A. PostgreSQL local por APT** en máquina, con BD/usuario de test efímeros y sin exponer servicio fuera de localhost. Requiere autorización explícita por ser instalación/configuración de sistema.

No se recomienda Docker/Podman ahora porque no están instalados y el disco está justo.

## 6. Comandos necesarios (para ejecutar certificación) — NO EJECUTADOS

### Opción A (local, requiere autorización previa de instalación/configuración)
```bash
# 1) (requiere autorización) instalar PostgreSQL
sudo apt update
sudo apt install -y postgresql postgresql-contrib

# 2) crear usuario/DB de test locales (ajustar credenciales localmente; no commitear)
sudo -u postgres createuser -s colmadoos_test || true
sudo -u postgres psql -c "ALTER USER colmadoos_test WITH PASSWORD '<LOCAL_TEST_PASSWORD>';" 
sudo -u postgres createdb -O colmadoos_test colmadoos_test_db || true

# 3) ejecutar suite PG
cd /home/auron/Escritorio/ColmadoDO/backend
. .venv/bin/activate
export DJANGO_SETTINGS_MODULE=config.settings.test
export TEST_POSTGRES=1
export DB_ENGINE=django.db.backends.postgresql
export DB_NAME=colmadoos_test_db
export DB_USER=colmadoos_test
export DB_PASSWORD='<LOCAL_TEST_PASSWORD>'
export DB_HOST=127.0.0.1
export DB_PORT=5432
python manage.py migrate --noinput
pytest -q
pytest -q tests/test_concurrency_postgres.py
```

### Opción D (CI GitHub Actions, requiere autorización de publicación/push)
```bash
# requiere autorización humana explícita para remoto/push
# luego ejecutar workflow CI (push/PR/workflow_dispatch) y capturar evidencia del job backend-postgres
```

## 7. Riesgos y limitaciones
- No se ejecutó ninguna prueba PG real en este bloque (auditoría solamente).
- Disco al 87%: instalación local de PG puede agravar espacio.
- Sin Docker/Podman: opción contenedor no disponible.
- Sin remoto/CI ejecutado: no hay evidencia externa.
- Las 6 pruebas parecen válidas para PG+transaction=True, pero la certificación sigue **BLOCKED** hasta ejecución real.
- Observación menor no bloqueante (no modificada): import duplicado en test y aserciones de errores poco estrictas en un caso.

## 8. Estado
- Auditoría entorno: **PASS (realizada)**
- Auditoría pruebas PG: **PASS (realizada, estática)**
- Auditoría CI PG: **PASS (realizada, estática)**
- Ejecución certificación PG: **BLOCKED** (falta autorización/infra)

## 9. Resultado de ejecución real (post-auditoría)
- Se ejecutó certificación PG real tras instalación/configuración local de PostgreSQL 16.
- Evidencia:
  - `ENGINE=django.db.backends.postgresql`, `VENDOR=postgresql`, `PG_VERSION=PostgreSQL 16.16 (Ubuntu 16.16-0ubuntu0.24.04.1)`, `TEST_POSTGRES_ENV=1`.
  - `pytest -q` (TEST_POSTGRES=1) → **41 passed in 7.87s** (0 skipped).
  - `pytest -q tests/test_concurrency_postgres.py` → **6 passed in 5.64s**.
- Los 6 tests PG corrieron con `@pytest.mark.django_db(transaction=True)` y helper de hilos (`Barrier` + `close_old_connections`).
- Conteo: la suite general (41) ya incluye los 6 tests PG; la ejecución separada (6) es la misma validación explícita, no 47 pruebas distintas.
