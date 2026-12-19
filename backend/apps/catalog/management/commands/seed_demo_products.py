from decimal import Decimal
from django.core.management.base import BaseCommand
from apps.tenancy.models import Company
from apps.catalog.models import Category, Product


PRODUCTS = [
    ("BEB-001","Refresco Cola 2L","Bebidas","120.00","85.00"),
    ("BEB-002","Agua Botellón 5G","Bebidas","75.00","50.00"),
    ("BEB-003","Jugo Naranja 1L","Bebidas","95.00","65.00"),
    ("ALI-001","Arroz Selecto 5lb","Alimentos","260.00","190.00"),
    ("ALI-002","Habichuelas Rojas 1lb","Alimentos","95.00","65.00"),
    ("ALI-003","Aceite Vegetal 32oz","Alimentos","210.00","150.00"),
    ("ALI-004","Azúcar Crema 2lb","Alimentos","85.00","58.00"),
    ("LAC-001","Leche Entera 1L","Lácteos","95.00","70.00"),
    ("LAC-002","Queso Blanco 1lb","Lácteos","180.00","130.00"),
    ("LIM-001","Detergente 500g","Limpieza","75.00","48.00"),
    ("LIM-002","Suavizante 1L","Limpieza","110.00","75.00"),
    ("SNK-001","Papas Fritas","Snacks","45.00","28.00"),
    ("SNK-002","Galletas Chocolate","Snacks","35.00","20.00"),
    ("HIG-001","Papel Higiénico 4u","Higiene","160.00","110.00"),
    ("HIG-002","Jabón de Baño","Higiene","55.00","35.00"),
]

class Command(BaseCommand):
    help = "Crea categorías/productos demo (idempotente)."

    def add_arguments(self, parser):
        parser.add_argument('--company-id', dest='company_id', default=None)

    def handle(self, *args, **opts):
        company = None
        if opts['company_id']:
            company = Company.objects.filter(id=opts['company_id']).first()
        if not company:
            company = Company.objects.order_by('created_at').first()
        if not company:
            self.stdout.write(self.style.ERROR('No hay company.'))
            return
        created = 0
        for sku, name, cat_name, price, cost in PRODUCTS:
            cat, _ = Category.objects.get_or_create(company=company, name=cat_name, defaults={'is_active': True})
            obj, was_created = Product.objects.get_or_create(
                company=company, sku=sku,
                defaults={
                    'name': name, 'barcode': sku, 'category': cat, 'description': '',
                    'cost': Decimal(cost), 'price': Decimal(price), 'tax_rate': Decimal('0.00'),
                    'stock_qty': Decimal('25.000'), 'track_inventory': True, 'is_active': True,
                }
            )
            if was_created:
                created += 1
        self.stdout.write(self.style.SUCCESS(f'Company={company.name} ({company.id}) creados={created} total_demo={len(PRODUCTS)}'))
