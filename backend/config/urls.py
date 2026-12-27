from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static

from rest_framework.routers import DefaultRouter
from apps.core.views import health
from apps.tenancy.views import CompanyViewSet, BranchViewSet
from apps.identity.views import MembershipViewSet
from apps.identity.auth_views import LoginView, RegisterView, me, logout
from apps.identity.password_views import change_password, update_profile
from apps.identity.user_views import UserViewSet
from apps.audit.views import AuditLogViewSet
from apps.catalog.views import CategoryViewSet, ProductViewSet
from apps.cash.views import TerminalViewSet, CashRegisterViewSet, CashSessionViewSet, CashMovementViewSet
from apps.sales.views import SaleViewSet
from apps.inventory.views import InventoryMovementViewSet
from apps.customers.views import CustomerViewSet
from apps.sync.views import SyncPushView, SyncPullView, SyncAckView, DeviceRegisterView, SyncStatusView
from apps.fiscal.views import FiscalDocumentViewSet, FiscalConfigView
from apps.purchases.views import SupplierViewSet, PurchaseOrderViewSet, GoodsReceiptViewSet, SupplierPayableViewSet, SupplierPaymentViewSet
from apps.expenses.views import ExpenseViewSet, ExpenseCategoryViewSet
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

router = DefaultRouter()
router.register(r"companies", CompanyViewSet, basename="company")
router.register(r"branches", BranchViewSet, basename="branch")
router.register(r"memberships", MembershipViewSet, basename="membership")
router.register(r"audit-logs", AuditLogViewSet, basename="audit-log")
router.register(r"users", UserViewSet, basename="user")
router.register(r"categories", CategoryViewSet, basename="category")
router.register(r"products", ProductViewSet, basename="product")
router.register(r"terminals", TerminalViewSet, basename="terminal")
router.register(r"cash-registers", CashRegisterViewSet, basename="cash-register")
router.register(r"cash-sessions", CashSessionViewSet, basename="cash-session")
router.register(r"cash-movements", CashMovementViewSet, basename="cash-movement")
router.register(r"sales", SaleViewSet, basename="sale")
router.register(r"inventory-movements", InventoryMovementViewSet, basename="inventory-movement")
router.register(r"customers", CustomerViewSet, basename="customer")
router.register(r"suppliers", SupplierViewSet, basename="supplier")
router.register(r"purchase-orders", PurchaseOrderViewSet, basename="purchase-order")
router.register(r"goods-receipts", GoodsReceiptViewSet, basename="goods-receipt")
router.register(r"supplier-payables", SupplierPayableViewSet, basename="supplier-payable")
router.register(r"supplier-payments", SupplierPaymentViewSet, basename="supplier-payment")
router.register(r"fiscal-documents", FiscalDocumentViewSet, basename="fiscal-document")
router.register(r"expense-categories", ExpenseCategoryViewSet, basename="expense-category")
router.register(r"expenses", ExpenseViewSet, basename="expense")

urlpatterns = [
    path("admin/", admin.site.urls),
    path("health/", health, name="health-root"),
    path("api/v1/health/", health, name="health"),
    path("api/v1/auth/login/", LoginView.as_view(), name="auth-login"),
    path("api/v1/auth/register/", RegisterView.as_view(), name="auth-register"),
    path("api/v1/auth/logout/", logout, name="auth-logout"),
    path("api/v1/auth/me/", me, name="auth-me"),
    path("api/v1/auth/profile/", update_profile, name="auth-profile"),
    path("api/v1/auth/change-password/", change_password, name="auth-change-password"),
    path("api/v1/sync/push/", SyncPushView.as_view(), name="sync-push"),
    path("api/v1/sync/pull/", SyncPullView.as_view(), name="sync-pull"),
    path("api/v1/sync/ack/", SyncAckView.as_view(), name="sync-ack"),
    path("api/v1/sync/devices/", DeviceRegisterView.as_view(), name="sync-devices"),
    path("api/v1/sync/status/", SyncStatusView.as_view(), name="sync-status"),
    path("api/v1/fiscal/config/", FiscalConfigView.as_view(), name="fiscal-config"),
    path("api/v1/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/v1/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/v1/", include(router.urls)),
    path("api-auth/", include("rest_framework.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

