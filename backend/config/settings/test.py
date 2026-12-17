from .base import *  # noqa
import os

DEBUG = False
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

if os.environ.get("TEST_POSTGRES") == "1" or os.environ.get("DB_ENGINE", "").endswith("postgresql"):
    DATABASES = {
        "default": {
            "ENGINE": os.environ.get("DB_ENGINE", "django.db.backends.postgresql"),
            "NAME": os.environ.get("DB_NAME", "colmadoos_test"),
            "USER": os.environ.get("DB_USER", "colmadoos"),
            "PASSWORD": os.environ.get("DB_PASSWORD", "colmadoos"),
            "HOST": os.environ.get("DB_HOST", "127.0.0.1"),
            "PORT": os.environ.get("DB_PORT", "5432"),
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": ":memory:",
        }
    }
