from .base import *  # noqa

DEBUG = True
ALLOWED_HOSTS = ["*"]
EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"

# Dev: permitir orígenes Tauri/webview locales variados
CORS_ALLOW_ALL_ORIGINS = True
