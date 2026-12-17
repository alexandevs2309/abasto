#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../backend"
if [ ! -d .venv ]; then
  python3 -m venv .venv
  . .venv/bin/activate
  pip install -r requirements/dev.txt
else
  . .venv/bin/activate
fi
export DJANGO_SETTINGS_MODULE=${DJANGO_SETTINGS_MODULE:-config.settings.dev}
python manage.py migrate --noinput
python manage.py runserver 127.0.0.1:8000
