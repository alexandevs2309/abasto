import os
import json
from urllib.request import Request, urlopen
from urllib.error import HTTPError


class AuronECFClient:
    def __init__(self, base_url=None, token=None, timeout=None):
        self.base_url = ((base_url or os.environ.get('AURON_ECF_BASE_URL') or '')).rstrip('/')
        self.token = token or os.environ.get('AURON_ECF_TOKEN') or ''
        self.timeout = int(timeout or os.environ.get('AURON_ECF_TIMEOUT', '30'))

    def enabled(self):
        return bool(self.base_url)

    def _headers(self):
        h = {'Accept': 'application/json', 'Content-Type': 'application/json'}
        if self.token:
            h['Authorization'] = f'Bearer {self.token}'
        return h

    def _request(self, method, path, payload=None):
        data = None
        if payload is not None:
            data = json.dumps(payload).encode('utf-8')
        req = Request(f'{self.base_url}{path}', data=data, headers=self._headers(), method=method)
        try:
            with urlopen(req, timeout=self.timeout) as resp:
                raw = resp.read().decode('utf-8') or '{}'
                return json.loads(raw)
        except HTTPError as e:
            body = e.read().decode('utf-8', errors='ignore')
            raise RuntimeError(f'HTTP {e.code}: {body[:1000]}')

    def build_document(self, payload: dict):
        # Engine: POST /api/documentos/build/ (crea y persiste borrador)
        return self._request('POST', '/api/documentos/build/', payload)

    def sign_document(self, document_id, certificado_id=None):
        body = {}
        if certificado_id is not None:
            body['certificado_id'] = certificado_id
        return self._request('POST', f'/api/documentos/{document_id}/firmar/', body)

    def send_document(self, document_id, token=''):
        body = {'token': token} if token else {}
        return self._request('POST', f'/api/documentos/{document_id}/enviar/', body)

    def consultar_estado(self, document_id, token=''):
        body = {'token': token} if token else {}
        return self._request('POST', f'/api/documentos/{document_id}/consultar-estado/', body)

    def get_document(self, document_id):
        return self._request('GET', f'/api/documentos/{document_id}/')
