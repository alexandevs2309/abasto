from django.core.management.base import BaseCommand, CommandError
from apps.tenancy.models import Company
from apps.inventory.services import reconcile_company_inventory


class Command(BaseCommand):
    help = 'Reconcilia stock_qty (proyección) contra suma de InventoryMovement. Usa --fix para reconstruir proyección (auditada).'

    def add_arguments(self, parser):
        parser.add_argument('--company-id', required=True)
        parser.add_argument('--fix', action='store_true')

    def handle(self, *args, **options):
        company = Company.objects.filter(id=options['company_id']).first()
        if not company:
            raise CommandError('Company no encontrada')
        results = reconcile_company_inventory(company=company, actor=None, fix=options['fix'])
        drifts = [r for r in results if r['difference'] != '0' and r['difference'] != '0.000']
        for r in drifts:
            self.stdout.write(str(r))
        self.stdout.write(self.style.SUCCESS(f'products={len(results)} drifts={len(drifts)} fixed={options["fix"]}'))
