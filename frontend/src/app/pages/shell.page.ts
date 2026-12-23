import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet, NavigationEnd } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { ToastContainerComponent } from '../ui/toast-container.component';
import { ConfirmDialogComponent } from '../ui/confirm-dialog.component';
import { getBusinessProfile } from '../services/business-profile';
import { filter } from 'rxjs/operators';

type NavEntry = { path:string; label:string; icon:string; capability?:string };

@Component({
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, ToastContainerComponent, ConfirmDialogComponent],
  template: `
  <div class="shell" [class.sidebar-collapsed]="sidebarCollapsed">
    <div class="sidebar-overlay" *ngIf="mobileNavOpen" (click)="mobileNavOpen=false"></div>
    <aside class="sidebar" [class.open]="mobileNavOpen" [class.collapsed]="sidebarCollapsed">
      <div class="brand">
        <div class="brand-logo" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M4 7.5 12 3l8 4.5-8 4.5-8-4.5Z" fill="rgba(255,255,255,.95)"/><path d="M4 7.5v9L12 21l8-4.5v-9" stroke="rgba(255,255,255,.55)" stroke-width="1.2"/><path d="m8 9.7 8 4.5" stroke="#0f6a4f" stroke-width="1.2"/></svg>
        </div>
        <div class="brand-name" *ngIf="!sidebarCollapsed">
          <div class="brand-mark">ABASTO</div>
          <div class="brand-sub">Sistema comercial</div>
        </div>
        <button class="btn btn-ghost btn-sm sidebar-collapse-btn" type="button" (click)="toggleSidebar()" [attr.title]="sidebarCollapsed ? 'Expandir menú' : 'Colapsar menú'">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path *ngIf="!sidebarCollapsed" d="M15 18l-6-6 6-6"/><path *ngIf="sidebarCollapsed" d="M9 6l6 6-6 6"/></svg>
        </button>
      </div>

      <nav class="nav" (click)="closeMobile()">
        <ng-container *ngFor="let section of sections">
          <div class="nav-section" *ngIf="section.items.length && !sidebarCollapsed">{{section.label}}</div>
          <a class="nav-item" *ngFor="let item of section.items" [routerLink]="item.path" routerLinkActive="active" [routerLinkActiveOptions]="item.path==='/reports' ? exactMatch : defaultMatch">
            <span class="nav-icon" aria-hidden="true">
              <svg *ngIf="item.icon==='home'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.8V21h13V9.8"/></svg>
              <svg *ngIf="item.icon==='pos'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 7h16l-1.4 9.2a2 2 0 0 1-2 1.8H7.4a2 2 0 0 1-2-1.8L4 7Z"/><path d="M8 7V5.2A2.2 2.2 0 0 1 10.2 3h3.6A2.2 2.2 0 0 1 16 5.2V7"/><path d="M9 11h6"/></svg>
              <svg *ngIf="item.icon==='sales'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>
              <svg *ngIf="item.icon==='cash'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="6.5" width="18" height="11" rx="2"/><circle cx="12" cy="12" r="2.3"/><path d="M7 9h.01M17 15h.01"/></svg>
              <svg *ngIf="item.icon==='catalog'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m20 7-8-4-8 4 8 4 8-4Z"/><path d="m4 7 8 4 8-4M4 7v10l8 4 8-4V7M12 11v10"/></svg>
              <svg *ngIf="item.icon==='inventory'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 7.5 12 3l8 4.5-8 4.5-8-4.5Z"/><path d="M4 7.5V16l8 5 8-5V7.5"/><path d="M12 12v9"/></svg>
              <svg *ngIf="item.icon==='customers'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M16 21v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1"/><circle cx="9" cy="7" r="3.2"/><path d="M22 21v-1a4 4 0 0 0-3-3.87M16.5 3.5a3.2 3.2 0 0 1 0 6.2"/></svg>
              <svg *ngIf="item.icon==='purchases'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M6 7V5.5A2.5 2.5 0 0 1 8.5 3h7A2.5 2.5 0 0 1 18 5.5V7"/><path d="M3.5 7h17l-1 12.5a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 4.5 19.5L3.5 7Z"/><path d="M9 11h6"/></svg>
              <svg *ngIf="item.icon==='suppliers'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 7h11v8H3z"/><path d="M14 10h4l3 3v2h-7v-5Z"/><circle cx="7.5" cy="18" r="1.5"/><circle cx="17.5" cy="18" r="1.5"/></svg>
              <svg *ngIf="item.icon==='payables'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v5h5"/><path d="M9 14h6M9 17h4"/></svg>
              <svg *ngIf="item.icon==='expenses'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
              <svg *ngIf="item.icon==='settings'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"/><path d="M19 12a7 7 0 0 0-.1-1l2.1-1.6-1.8-3.1-2.5 1a7.2 7.2 0 0 0-1.7-1l-.4-2.6h-3.6l-.4 2.6c-.6.2-1.2.6-1.7 1l-2.5-1-1.8 3.1L5.1 11a7 7 0 0 0 0 2l-2.1 1.6 1.8 3.1 2.5-1c.5.4 1.1.8 1.7 1l.4 2.6h3.6l.4-2.6c.6-.2 1.2-.6 1.7-1l2.5 1 1.8-3.1L18.9 13c.1-.3.1-.7.1-1Z"/></svg>
              <svg *ngIf="item.icon==='audit'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3 20 6v6c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6l8-3Z"/><path d="m9 12 2 2 4-5"/></svg>
              <svg *ngIf="item.icon==='building'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3 21h18M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6M9 10h.01M15 10h.01"/></svg>
              <svg *ngIf="item.icon==='users'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M16 21v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1"/><circle cx="9" cy="7" r="3.5"/><path d="M22 21v-1a4 4 0 0 0-3-3.87M16 3.13a3.5 3.5 0 0 1 0 6.75"/></svg>
              <svg *ngIf="item.icon==='terminal'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8"/></svg>
              <svg *ngIf="item.icon==='register'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 7h16v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z"/><path d="M8 7V5h8v2M8 12h3"/></svg>
              <svg *ngIf="item.icon==='category'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v5H4zM13 14h7v5h-7z"/></svg>
            </span>
            <span class="nav-label" *ngIf="!sidebarCollapsed">{{item.label}}</span>
          </a>
        </ng-container>
      </nav>

      <div class="sidebar-foot">
        <div class="sidebar-foot-main" *ngIf="!sidebarCollapsed">
          <span class="sidebar-foot-app">ABASTO</span>
          <span class="sidebar-foot-meta">{{profile.label}}</span>
        </div>
        <div class="sidebar-foot-ver" *ngIf="!sidebarCollapsed">v0.1</div>
      </div>
    </aside>

    <div class="main">
      <header class="topbar">
        <div class="topbar-left">
          <button class="btn btn-ghost mobile-nav-toggle" type="button" (click)="mobileNavOpen=!mobileNavOpen" aria-label="Abrir menú">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
          </button>
          <div class="topbar-title-wrap">
            <div class="topbar-breadcrumb">ABASTO <span class="crumb-sep">/</span> <span>{{profile.label}}</span></div>
            <div class="topbar-title">{{pageTitle()}}</div>
          </div>
        </div>
        <div class="topbar-right">
          <a class="btn btn-primary btn-sm" *ngIf="can('create_sales')" routerLink="/pos">
            Vender
          </a>
          <a class="btn btn-sm" *ngIf="auth.hasCapability('open_cash')" [class.btn-primary]="!auth.cashSessionId()" [class.btn-secondary]="!!auth.cashSessionId()" routerLink="/cash" [queryParams]="auth.cashSessionId() ? {} : {open:'1'}">
            {{auth.cashSessionId() ? 'Caja abierta' : 'Abrir caja'}}
          </a>
          <span class="context-pill context-pill-company" *ngIf="companyName()" title="Empresa activa">
            <span class="context-dot"></span>
            <strong>{{companyName()}}</strong>
          </span>
          <span class="context-pill hide-mobile" *ngIf="roleName()"><span class="muted">Rol</span> <strong>{{roleName()}}</strong></span>
          <button class="btn btn-ghost btn-sm theme-toggle" type="button" (click)="toggleTheme()" [attr.aria-label]="'Cambiar a tema ' + (theme==='dark' ? 'claro':'oscuro')" title="Cambiar apariencia">
            <svg *ngIf="theme!=='dark'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 1 0 9.8 9.8Z"/></svg>
            <svg *ngIf="theme==='dark'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2.5 12H5M19 12h2.5M4.2 19.8 6 18M18 6l1.8-1.8"/></svg>
            <span class="hide-mobile">{{theme==='dark' ? 'Claro' : 'Oscuro'}}</span>
          </button>
          <a class="user-chip" routerLink="/profile" *ngIf="auth.me()" title="Mi perfil">
            <span class="user-avatar">{{(auth.me()?.user?.username || 'U').slice(0,1).toUpperCase()}}</span>
            <span class="user-chip-meta hide-mobile">
              <span class="user-chip-name">{{auth.me()?.user?.username}}</span>
              <span class="user-chip-role">{{roleName() || 'Usuario'}}</span>
            </span>
          </a>
          <button class="btn btn-ghost btn-sm" (click)="logout()">Salir</button>
        </div>
      </header>
      <div class="content">
        <router-outlet />
      </div>
    </div>
    <app-toast-container></app-toast-container>
    <app-confirm-dialog></app-confirm-dialog>
  </div>
  `,
})
export class ShellPage implements OnInit {
  auth = inject(AuthService);
  private router = inject(Router);
  mobileNavOpen = false;
  sidebarCollapsed = localStorage.getItem('abasto.sidebar.collapsed') === '1';
  theme: 'light' | 'dark' = 'light';
  sections: Array<{label:string; items: NavEntry[]}> = [];
  readonly exactMatch = { exact: true as const };
  readonly defaultMatch = { exact: false as const };
  get profile() { return getBusinessProfile(this.auth.businessType()); }
  can(cap: string) { return this.auth.hasCapability(cap); }
  isCashierRole() { return (this.auth.me()?.memberships.find((m:any)=>m.company_id===this.auth.companyId())?.role || '').toLowerCase() === 'cashier'; }

  constructor() {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => { this.mobileNavOpen = false; this.refreshNav(); });
  }

  ngOnInit() {
    this.loadTheme();
    this.refreshNav();
    if (this.auth.isAuthenticated && !this.auth.me()) {
      this.auth.loadMe().subscribe({ next: () => this.refreshNav(), error: () => this.logout() });
    }
  }

  refreshNav() { this.sections = this.buildNavSections(); }

  buildNavSections(): Array<{label:string; items: NavEntry[]}> {
    const base = this.profile.navItems.filter(i => !i.capability || this.can(i.capability));
    const byPath = (paths: string[]) => paths.map(p => base.find(i => i.path===p)).filter(Boolean) as NavEntry[];
    const used = new Set<string>();
    const pick = (label:string, paths:string[]) => {
      const items = byPath(paths).filter(i => { if (used.has(i.path)) return false; used.add(i.path); return true; });
      return {label, items};
    };

    const isColmado = this.auth.businessType() === 'colmado';
    const isSuper = this.auth.businessType() === 'supermarket';
    const role = (this.auth.me()?.memberships.find((m:any)=>m.company_id===this.auth.companyId())?.role || '').toLowerCase();
    const isCashier = role === 'cashier';
    const sections = (isColmado && isCashier) ? [
      pick('Inicio', ['/reports']),
      pick('Trabajo diario', ['/pos', '/cash', '/customers', '/sales']),
    ] : isColmado ? [
      pick('Inicio', ['/reports']),
      pick('Operación diaria', ['/pos', '/cash', '/customers', '/sales']),
      pick('Productos', ['/catalog', '/inventory']),
      pick('Compras y gastos', ['/purchases', '/suppliers', '/payables', '/expenses']),
    ] : isSuper ? [
      pick('Control', ['/reports']),
      pick('Operación', ['/pos', '/sales', '/cash']),
      pick('Inventario y catálogo', ['/inventory', '/catalog']),
      pick('Compras', ['/purchases', '/suppliers', '/payables']),
      pick('Gastos', ['/expenses']),
      pick('Clientes', ['/customers']),
    ] : [
      pick('Inicio', ['/reports']),
      pick('Operación', ['/pos', '/sales', '/cash']),
      pick('Productos', ['/catalog', '/inventory']),
      pick('Compras', ['/purchases', '/suppliers', '/payables']),
      pick('Gastos', ['/expenses']),
      pick('Clientes', ['/customers']),
    ];

    // Admin
    const admin: NavEntry[] = [];
    const push = (cap:string, item:NavEntry) => { if (this.can(cap)) admin.push(item); };
    if (!this.auth.hasOperationalContext) push('manage_settings', {path:'/setup', label:'Configurar caja', icon:'settings'});
    push('manage_products', {path:'/categories', label:'Categorías', icon:'category'});
    push('manage_branches', {path:'/branches', label:'Sucursales', icon:'building'});
    push('manage_terminals', {path:'/terminals', label:'Terminales / POS', icon:'terminal'});
    push('manage_cash_registers', {path:'/cash-registers', label:'Cajas registradoras', icon:'register'});
    push('manage_users', {path:'/users', label:'Usuarios y permisos', icon:'users'});
    push('manage_settings', {path:'/business-setup', label:'Datos del negocio', icon:'settings'});

    // include profile "settings" if present in base (Ajustes)
    const ajustes = base.find(i => i.path==='/settings');
    // don't duplicate; /settings route may not exist as page - keep only real admin routes

    sections.push({label:'Configuración', items: admin.filter(i=>!used.has(i.path))});

    if (this.can('view_audit')) sections.push({label:'Sistema', items:[{path:'/audit', label:'Registro de actividad', icon:'audit'}]});

    // Any remaining visible base items not mapped
    const rest = base.filter(i => !used.has(i.path) && i.path !== '/settings');
    if (rest.length) sections.push({label:'Más', items: rest});

    return sections.filter(s => s.items.length);
  }

  pageTitle(): string {
    const url = this.router.url.split('?')[0];
    const map: Record<string,string> = {
      '/reports': 'Centro de operaciones',
      '/business-setup': 'Datos del negocio',
      '/pos': 'Punto de venta',
      '/sales': 'Ventas',
      '/cash': 'Caja',
      '/catalog': 'Productos',
      '/categories': 'Categorías',
      '/inventory': 'Inventario',
      '/setup': 'Configurar caja',
      '/branches': 'Sucursales',
      '/terminals': 'Terminales',
      '/cash-registers': 'Cajas registradoras',
      '/users': 'Usuarios y membresías',
      '/customers': 'Clientes y fiado',
      '/purchases': 'Compras',
      '/suppliers': 'Proveedores',
      '/audit': 'Registro de actividad',
      '/profile': 'Mi perfil',
    };
    if (url.startsWith('/sales/') && url.endsWith('/ticket')) return 'Ticket de venta';
    return map[url] || 'ABASTO';
  }

  loadTheme() {
    const saved = localStorage.getItem('abasto-theme');
    if (saved === 'dark' || saved === 'light') this.theme = saved;
    else this.theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    this.applyTheme();
  }
  toggleTheme() { this.theme = this.theme === 'dark' ? 'light' : 'dark'; localStorage.setItem('abasto-theme', this.theme); this.applyTheme(); }
  applyTheme() { document.documentElement.setAttribute('data-theme', this.theme); }
  closeMobile() { this.mobileNavOpen = false; }
  toggleSidebar() {
    this.sidebarCollapsed = !this.sidebarCollapsed;
    localStorage.setItem('abasto.sidebar.collapsed', this.sidebarCollapsed ? '1' : '0');
  }

  companyName() {
    const id = this.auth.companyId();
    return this.auth.me()?.memberships.find(m => m.company_id === id)?.company_name || '';
  }
  roleName() {
    const id = this.auth.companyId();
    const role = this.auth.me()?.memberships.find(m => m.company_id === id)?.role || '';
    const map: Record<string,string> = { owner:'Propietario', admin:'Administrador', manager:'Gerente', cashier:'Cajero', supervisor:'Supervisor' };
    return map[role] || role;
  }

  logout() { this.auth.logout(); this.router.navigateByUrl('/login'); }
}
