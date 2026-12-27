from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from apps.sales.models import Sale
from .client import AuronECFClient
from .models import FiscalDocument, FiscalConfig


def _get_config(company):
    return FiscalConfig.objects.filter(company=company).first()


def _client_for_company(company):
    cfg = _get_config(company)
    if cfg and cfg.engine_base_url:
        return AuronECFClient(base_url=cfg.engine_base_url, token=cfg.engine_token), cfg
    client = AuronECFClient()
    return client, cfg


def _money(v):
    return str(Decimal(str(v or '0')).quantize(Decimal('0.01')))


def _sale_to_ecf32_payload(sale: Sale, cfg: FiscalConfig | None) -> dict:
    # Mapeo e-CF 32 (Consumo) al schema de AURON-ECF-ENGINE (/api/documentos/build/).
    items = []
    for i, line in enumerate(sale.lines.all().order_by('id'), start=1):
        qty = Decimal(str(line.quantity))
        unit = Decimal(str(line.unit_price))
        discount = Decimal(str(line.discount_amount or '0'))
        line_total = Decimal(str(line.line_total))
        item = {
            'numero_linea': i,
            'indicador_facturacion': 1,  # gravado ITBIS por defecto
            'nombre_item': (line.product_name or 'ITEM')[:80],
            'indicador_bien_o_servicio': 1,
            'cantidad_item': str(qty),
            'precio_unitario_item': _money(unit),
            'monto_item': _money(line_total),
        }
        if discount > 0:
            item['descuento_monto'] = _money(discount)
        items.append(item)

    subtotal = sum((Decimal(str(l.line_total)) for l in sale.lines.all()), Decimal('0.00'))
    total = Decimal(str(sale.total or subtotal))
    tax = Decimal(str(sale.tax_total or '0.00'))
    paid = Decimal(str(sale.amount_paid or total))

    emisor = {
        'rnc_emisor': (cfg.rnc_emisor if cfg else '') or '',
        'razon_social_emisor': (cfg.razon_social_emisor if cfg else '') or (sale.company.name[:150] if sale.company_id else ''),
        'nombre_comercial': (cfg.nombre_comercial if cfg else '') or (sale.company.name[:150] if sale.company_id else ''),
        'direccion_emisor': (cfg.direccion_emisor if cfg else '') or 'RD',
        'fecha_emision': timezone.localtime(sale.created_at).strftime('%d-%m-%Y') if sale.created_at else timezone.localtime().strftime('%d-%m-%Y'),
    }
    if cfg and cfg.municipio:
        emisor['municipio'] = cfg.municipio
    if cfg and cfg.provincia:
        emisor['provincia'] = cfg.provincia
    if cfg and cfg.correo_emisor:
        emisor['correo_emisor'] = cfg.correo_emisor

    comprador = {}
    if sale.customer_id:
        customer = sale.customer
        if getattr(customer, 'tax_id', ''):
            comprador['rnc_comprador'] = customer.tax_id
        if getattr(customer, 'name', ''):
            comprador['razon_social_comprador'] = customer.name[:150]
        if getattr(customer, 'address', ''):
            comprador['direccion_comprador'] = customer.address[:200]

    # tipo_pago: 1 contado, 2 credito, 3 gratuito
    has_credit = sale.payments.filter(method='CREDIT').exists() if hasattr(sale, 'payments') else False
    tipo_pago = 2 if has_credit else 1

    payload = {
        'tipo': 32,
        'tipo_ingresos': '01',
        'tipo_pago': tipo_pago,
        'fecha_emision': emisor['fecha_emision'],
        'indicador_monto_gravado': 1,
        'emisor': emisor,
        'comprador': comprador,
        'totales': {
            'monto_total': _money(total),
            'monto_gravado_total': _money(subtotal),
            'total_itbis': _money(tax),
            'valor_pagar': _money(total),
        },
        'items': items,
    }
    # formas de pago (opcional) - mapeo simple
    formas = []
    for p in sale.payments.all():
        forma = {'CASH': 1, 'CARD': 3, 'TRANSFER': 4, 'CREDIT': 2}.get(p.method)
        if forma:
            formas.append({'forma_pago': forma, 'monto_pago': _money(p.amount)})
    if formas:
        # engine schema limits to 7
        payload['formas_pago'] = formas[:7]
    return payload


@transaction.atomic
def create_fiscal_document_for_sale(*, company, sale_id, tipo_documento='32', actor=None):
    sale = Sale.objects.select_related('company', 'customer').prefetch_related('lines', 'payments').filter(id=sale_id, company=company).first()
    if not sale:
        raise ValidationError({'sale': 'Venta no encontrada para esta empresa.'})
    if sale.status != Sale.STATUS_CONFIRMED:
        raise ValidationError({'sale': 'Solo se puede facturar una venta confirmada.'})
    cfg = _get_config(company)
    tipo_documento = str(tipo_documento or (cfg.default_tipo_ecf if cfg else '32') or '32')
    idempo = f'sale:{sale.id}:ecf:{tipo_documento}'
    existing = FiscalDocument.objects.filter(company=company, idempotency_key=idempo).first()
    if existing:
        return existing, False
    payload = _sale_to_ecf32_payload(sale, cfg) if tipo_documento == '32' else {'tipo': int(tipo_documento)}
    doc = FiscalDocument.objects.create(
        company=company,
        sale=sale,
        tipo_documento=tipo_documento,
        status=FiscalDocument.STATUS_DRAFT,
        idempotency_key=idempo,
        payload_snapshot=payload,
    )
    return doc, True


def send_fiscal_document(*, fiscal_doc: FiscalDocument, actor=None):
    client, cfg = _client_for_company(fiscal_doc.company)
    if not client.enabled():
        fiscal_doc.status = FiscalDocument.STATUS_ERROR
        fiscal_doc.last_error = 'AURON_ECF_BASE_URL no configurado.'
        fiscal_doc.save(update_fields=['status', 'last_error', 'updated_at'])
        return fiscal_doc
    try:
        payload = fiscal_doc.payload_snapshot or {}
        created = client.build_document(payload)
        fiscal_doc.engine_document_id = str(created.get('id') or created.get('documento_id') or '')
        fiscal_doc.encf = str(created.get('encf') or '')
        fiscal_doc.engine_response = {'build': created}
        fiscal_doc.status = FiscalDocument.STATUS_BUILT
        fiscal_doc.last_error = ''
        fiscal_doc.save(update_fields=['engine_document_id', 'encf', 'engine_response', 'status', 'last_error', 'updated_at'])

        if fiscal_doc.engine_document_id:
            cert_id = cfg.certificate_id if cfg and cfg.certificate_id else None
            signed = client.sign_document(fiscal_doc.engine_document_id, certificado_id=cert_id)
            fiscal_doc.engine_response = {'build': created, 'signed': signed}
            fiscal_doc.status = FiscalDocument.STATUS_SIGNED
            fiscal_doc.save(update_fields=['engine_response', 'status', 'updated_at'])

            sent = client.send_document(fiscal_doc.engine_document_id)
            fiscal_doc.engine_response = {'build': created, 'signed': signed, 'sent': sent}
            fiscal_doc.track_id = str(sent.get('track_id') or sent.get('trackId') or '')
            fiscal_doc.status = FiscalDocument.STATUS_SENT
            fiscal_doc.save(update_fields=['engine_response', 'track_id', 'status', 'updated_at'])
        return fiscal_doc
    except Exception as e:
        fiscal_doc.status = FiscalDocument.STATUS_ERROR
        fiscal_doc.last_error = str(e)[:2000]
        fiscal_doc.save(update_fields=['status', 'last_error', 'updated_at'])
        return fiscal_doc


def refresh_fiscal_document_status(*, fiscal_doc: FiscalDocument):
    client, _ = _client_for_company(fiscal_doc.company)
    if not client.enabled() or not fiscal_doc.engine_document_id:
        return fiscal_doc
    try:
        data = client.consultar_estado(fiscal_doc.engine_document_id)
        fiscal_doc.engine_response = data
        estado = str(data.get('estado') or data.get('status') or data.get('dgii_estado') or '').upper()
        map_ = {'ACEPTADO': FiscalDocument.STATUS_ACCEPTED, 'RECHAZADO': FiscalDocument.STATUS_REJECTED, 'OBSERVADO': FiscalDocument.STATUS_OBSERVED, 'ENVIADO': FiscalDocument.STATUS_SENT, 'FIRMADO': FiscalDocument.STATUS_SIGNED}
        fiscal_doc.status = map_.get(estado, fiscal_doc.status)
        fiscal_doc.encf = str(data.get('encf') or fiscal_doc.encf or '')
        fiscal_doc.track_id = str(data.get('track_id') or data.get('trackId') or fiscal_doc.track_id or '')
        fiscal_doc.last_error = ''
        fiscal_doc.save(update_fields=['engine_response','status','encf','track_id','last_error','updated_at'])
    except Exception as e:
        fiscal_doc.last_error = str(e)[:2000]
        fiscal_doc.save(update_fields=['last_error','updated_at'])
    return fiscal_doc
