import pytest
from decimal import Decimal
from apps.tenancy.models import Company
from apps.catalog.models import Product
from apps.inventory.models import InventoryMovement
from apps.inventory.services import reconcile_product_stock


@pytest.mark.django_db
def test_reconcile_detects_and_fixes_projection_drift():
    from apps.tenancy.models import Branch
    company = Company.objects.create(name='A')
    branch = Branch.objects.create(company=company, code='S1', name='S1')
    p = Product.objects.create(company=company, sku='X1', name='X', price=Decimal('10.00'), stock_qty=Decimal('5.000'))
    # movements say +10 then -2 = 8, but projection says 5 => drift
    InventoryMovement.objects.create(company=company, branch=branch, product=p, movement_type='IN', quantity=Decimal('10.000'), reference_type='TEST', reference_id='1')
    InventoryMovement.objects.create(company=company, branch=branch, product=p, movement_type='OUT', quantity=Decimal('-2.000'), reference_type='TEST', reference_id='2')

    res = reconcile_product_stock(company=company, product=p)
    assert Decimal(res['expected_from_movements']) == Decimal('8.000')
    assert Decimal(res['current']) == Decimal('5.000')
    assert Decimal(res['difference']) == Decimal('-3.000')
    assert res['fixed'] is False

    fix = reconcile_product_stock(company=company, product=p, fix=True)
    p.refresh_from_db()
    assert fix['fixed'] is True
    assert p.stock_qty == Decimal('8.000')
