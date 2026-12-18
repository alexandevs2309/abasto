import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { operationalGuard } from './guards/operational.guard';
import { LoginPage } from './pages/login.page';
import { PosPage } from './pages/pos.page';
import { SetupPage } from './pages/setup.page';
import { BusinessSetupPage } from './pages/business-setup.page';
import { CatalogPage } from './pages/catalog.page';
import { InventoryPage } from './pages/inventory.page';
import { SalesPage } from './pages/sales.page';
import { SalesTicketPage } from './pages/sales-ticket.page';
import { CashPage } from './pages/cash.page';
import { UsersPage } from './pages/users.page';
import { CustomersPage } from './pages/customers.page';
import { ReportsPage } from './pages/reports.page';
import { BranchesPage } from './pages/branches.page';
import { TerminalsPage } from './pages/terminals.page';
import { CashRegistersPage } from './pages/cash-registers.page';
import { CategoriesPage } from './pages/categories.page';
import { AuditPage } from './pages/audit.page';
import { ProfilePage } from './pages/profile.page';
import { ShellPage } from './pages/shell.page';

export const routes: Routes = [
  { path: 'login', component: LoginPage },
  {
    path: '',
    component: ShellPage,
    canActivate: [authGuard],
    children: [
      { path: 'setup', component: SetupPage },
      { path: 'business-setup', component: BusinessSetupPage },
      { path: 'pos', component: PosPage, canActivate: [operationalGuard] },
      { path: 'catalog', component: CatalogPage },
      { path: 'inventory', component: InventoryPage },
      { path: 'sales', component: SalesPage },
      { path: 'sales/:id/ticket', component: SalesTicketPage },
      { path: 'cash', component: CashPage },
      { path: 'users', component: UsersPage, canActivate: [capabilityGuard('manage_users')] },
      { path: 'customers', component: CustomersPage },
      { path: 'reports', component: ReportsPage },
      { path: 'branches', component: BranchesPage, canActivate: [capabilityGuard('manage_branches')] },
      { path: 'terminals', component: TerminalsPage, canActivate: [capabilityGuard('manage_terminals')] },
      { path: 'cash-registers', component: CashRegistersPage, canActivate: [capabilityGuard('manage_cash_registers')] },
      { path: 'categories', component: CategoriesPage, canActivate: [capabilityGuard('manage_products')] },
      { path: 'audit', component: AuditPage, canActivate: [capabilityGuard('view_audit')] },
      { path: 'profile', component: ProfilePage },
      { path: '', pathMatch: 'full', redirectTo: 'setup' },
    ],
  },
  { path: '**', redirectTo: 'setup' },
];
