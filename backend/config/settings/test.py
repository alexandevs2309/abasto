from .base import *  # noqa
import os

DEBUG = False
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

# Para concurrencia real: TEST_POSTGRES=1 y DB_* según instalación local.
# Ejemplos:
#   TEST_POSTGRES=1 DB_NAME=colmadoos_test DB_USER=postgres DB_HOST=/var/run/postgresql DB_PORT=5432 pytest ...
#   TEST_POSTGRES=1 DB_NAME=colmadoos_test DB_USER=<usuario> DB_PASSWORD=<secreto> DB_HOST=127.0.0.1 DB_PORT=5432 pytest ...
if os.environ.get("TEST_POSTGRES") == "1" or os.environ.get("DB_ENGINE", "").endswith("postgresql"):
    DATABASES = {
        "default": {
            "ENGINE": os.environ.get("DB_ENGINE", "django.db.backends.postgresql"),
            "NAME": os.environ.get("DB_NAME", "colmadoos_test"),
            "USER": os.environ.get("DB_USER", os.environ.get("USER", "")),
            "PASSWORD": os.environ.get("DB_PASSWORD", ""),
            "HOST": os.environ.get("DB_HOST", "127.0.0.1"),
            "PORT": os.environ.get("DB_PORT", "5432"),
            "TEST": {"NAME": os.environ.get("DB_TEST_NAME", "test_" + os.environ.get("DB_NAME", "colmadoos_test"))},
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": ":memory:",
        }
    }


REST_FRAMEWORK = {
    **globals().get('REST_FRAMEWORK', {}),
    'DEFAULT_THROTTLE_CLASSES': [],
    'DEFAULT_THROTTLE_RATES': {},
}

DISABLE_LOGIN_THROTTLE = True
