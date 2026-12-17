# Infra

- `docker/docker-compose.dev.yml`: Postgres + Redis para desarrollo local (no producción).
- No contiene secretos reales. Usar `.env` local (no commitear).

## Uso (cuando se autorice/instale Docker)

```bash
docker compose -f infra/docker/docker-compose.dev.yml up -d
```
