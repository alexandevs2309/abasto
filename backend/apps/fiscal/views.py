from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied, ValidationError

from apps.identity.models import Membership
from apps.core.capability import require_capability
from apps.tenancy.models import Company
from .models import FiscalDocument, FiscalConfig
from .serializers import FiscalDocumentSerializer, CreateFiscalDocumentSerializer
from rest_framework import serializers

class FiscalConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = FiscalConfig
        fields = ['id','company','engine_base_url','engine_token','tenant_id','certificate_id','default_tipo_ecf','enabled','rnc_emisor','razon_social_emisor','nombre_comercial','direccion_emisor','municipio','provincia','correo_emisor']
        read_only_fields = ['id']
from .services import create_fiscal_document_for_sale, send_fiscal_document, refresh_fiscal_document_status


def _scoped_company_ids(user):
    if user.is_superuser:
        return None
    return Membership.objects.filter(user=user, is_active=True).values_list('company_id', flat=True)


class FiscalDocumentViewSet(viewsets.ReadOnlyModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = FiscalDocumentSerializer

    def get_queryset(self):
        qs = FiscalDocument.objects.select_related('company', 'sale').all().order_by('-created_at')
        ids = _scoped_company_ids(self.request.user)
        if ids is not None:
            qs = qs.filter(company_id__in=ids)
        company = self.request.query_params.get('company') or self.request.headers.get('X-Company-Id')
        if company:
            qs = qs.filter(company_id=company)
        sale = self.request.query_params.get('sale')
        if sale:
            qs = qs.filter(sale_id=sale)
        return qs

    def create(self, request, *args, **kwargs):
        s = CreateFiscalDocumentSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        company_id = request.data.get('company') or request.headers.get('X-Company-Id') or request.query_params.get('company')
        if not company_id:
            raise ValidationError({'company': 'Requerido.'})
        company = Company.objects.filter(id=company_id).first()
        if not company:
            raise ValidationError({'company': 'Empresa inválida.'})
        require_capability(request.user, company.id, 'create_sales')
        if not request.user.is_superuser:
            ids = _scoped_company_ids(request.user)
            if ids is None or company.id not in set(ids):
                raise PermissionDenied('No perteneces a esta empresa.')
        doc, created = create_fiscal_document_for_sale(company=company, sale_id=s.validated_data['sale'], tipo_documento=s.validated_data['tipo_documento'], actor=request.user)
        return Response(FiscalDocumentSerializer(doc).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='send')
    def send(self, request, pk=None):
        doc = self.get_object()
        require_capability(request.user, doc.company_id, 'create_sales')
        doc = send_fiscal_document(fiscal_doc=doc, actor=request.user)
        return Response(FiscalDocumentSerializer(doc).data)

    @action(detail=True, methods=['post'], url_path='refresh')
    def refresh_status(self, request, pk=None):
        doc = self.get_object()
        require_capability(request.user, doc.company_id, 'create_sales')
        doc = refresh_fiscal_document_status(fiscal_doc=doc)
        return Response(FiscalDocumentSerializer(doc).data)


from rest_framework.views import APIView

class FiscalConfigView(APIView):
    permission_classes = [IsAuthenticated]
    def get(self, request):
        company_id = request.query_params.get('company') or request.headers.get('X-Company-Id')
        if not company_id: raise ValidationError({'company':'Requerido.'})
        require_capability(request.user, company_id, 'manage_settings')
        cfg = FiscalConfig.objects.filter(company_id=company_id).first()
        if not cfg:
            return Response({'company': company_id, 'enabled': False})
        return Response(FiscalConfigSerializer(cfg).data)
    def put(self, request):
        company_id = request.data.get('company') or request.query_params.get('company') or request.headers.get('X-Company-Id')
        if not company_id: raise ValidationError({'company':'Requerido.'})
        require_capability(request.user, company_id, 'manage_settings')
        company = Company.objects.filter(id=company_id).first()
        if not company: raise ValidationError({'company':'Empresa inválida.'})
        cfg, _ = FiscalConfig.objects.get_or_create(company=company)
        s = FiscalConfigSerializer(cfg, data={**request.data, 'company': str(company.id)}, partial=True)
        s.is_valid(raise_exception=True)
        s.save()
        return Response(s.data)

