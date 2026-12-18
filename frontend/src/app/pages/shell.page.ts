import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet, NavigationEnd } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { getBusinessProfile } from '../services/business-profile';
import { filter } from 'rxjs/operators';

@Component({
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
  <div class="shell">
    <div class="sidebar-overlay" *ngIf="mobileNavOpen" (click)="mobileNavOpen=false"></div>
    <aside class="sidebar" [class.open]="mobileNavOpen">
      <div class="brand">
        <div class="brand-logo">A</div>
        <div>
          <div class="brand-mark">ABASTO</div>
          <div class="brand-sub">Sistema comercial</div>
        </div>
      </div>
      <div style="padding:0 18px 10px;">
        <div class="badge" [class.badge-success]="profile.id==='colmado'" [class.badge-info]="profile.id==='minimarket'" [class.badge-warn]="profile.id==='supermarket'" style="width:100%;justify-content:center;">
          Modo {{profile.label}}
        </div>
      </div>
      <nav class="nav" (click)="closeMobile()">
        <div class="nav-section">Operación ({{profile.label}})</div>
        <a class="nav-item" *ngFor="let item of visibleNavItems()" [routerLink]="item.path" routerLinkActive="active">
          <span class="nav-icon" aria-hidden="true">
            <svg *ngIf="item.icon==='home'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/></svg>
            <svg *ngIf="item.icon==='pos'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16l-1.5 9.5a2 2 0 0 1-2 1.5H7.5a2 2 0 0 1-2-1.5L4 7Z"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            <svg *ngIf="item.icon==='sales'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>
            <svg *ngIf="item.icon==='cash'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M7 9h.01M17 15h.01"/></svg>
            <svg *ngIf="item.icon==='catalog'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 7 12 3 4 7l8 4 8-4Z"/><path d="m4 7 8 4 8-4M4 7v10l8 4 8-4V7M12 11v10"/></svg>
            <svg *ngIf="item.icon==='inventory'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7h18M6 7V5h12v2M6 7l1 12h10l1-12"/><path d="M9 11h6"/></svg>
            <svg *ngIf="item.icon==='customers'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M17 21v-1a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v1"/><circle cx="9" cy="7" r="3.5"/><path d="M23 21v-1a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            <svg *ngIf="item.icon==='settings'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v3M12 18v3M4.2 7.2l2.1 1.2M17.7 15.6l2.1 1.2M3 12h3M18 12h3M4.2 16.8l2.1-1.2M17.7 8.4l2.1-1.2"/><circle cx="12" cy="12" r="3.5"/></svg>
          </span>{{item.label}}
        </a>

        <div class="nav-section" *ngIf="can('manage_settings') || can('manage_branches') || can('manage_users')">Administración</div>
        <a class="nav-item" *ngIf="can('manage_settings')" routerLink="/setup" routerLinkActive="active"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3v3M12 18v3M4.2 7.2l2.1 1.2M17.7 15.6l2.1 1.2M3 12h3M18 12h3M4.2 16.8l2.1-1.2M17.7 8.4l2.1-1.2"/><circle cx="12" cy="12" r="3.5"/></svg></span>Preparación</a>
        <a class="nav-item" *ngIf="can('manage_products')" routerLink="/categories" routerLinkActive="active"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v5H4zM13 14h7v5h-7z"/></svg></span>Categorías</a>
        <a class="nav-item" *ngIf="can('manage_branches')" routerLink="/branches" routerLinkActive="active"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 21h18M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6M9 10h.01M15 10h.01"/></svg></span>Sucursales</a>
        <a class="nav-item" *ngIf="can('manage_terminals')" routerLink="/terminals" routerLinkActive="active"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8"/></svg></span>Terminales</a>
        <a class="nav-item" *ngIf="can('manage_cash_registers')" routerLink="/cash-registers" routerLinkActive="active"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z"/><path d="M8 7V5h8v2M8 12h3"/></svg></span>Cajas registradoras</a>
        <a class="nav-item" *ngIf="can('manage_users')" routerLink="/users" routerLinkActive="active"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M16 21v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1"/><circle cx="9" cy="7" r="3.5"/><path d="M22 21v-1a4 4 0 0 0-3-3.87M16 3.13a3.5 3.5 0 0 1 0 6.75"/></svg></span>Usuarios</a>
        <a class="nav-item" *ngIf="can('manage_settings')" routerLink="/business-setup" routerLinkActive="active"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 9l1-4h16l1 4"/><path d="M3 9a2 2 0 1 0 4 0 2 2 0 1 0 4 0 2 2 0 1 0 4 0 2 2 0 1 0 4 0"/><path d="M5 11v9h14v-9M9 20v-6h6v6"/></svg></span>Tipo de negocio</a>

        <div class="nav-section" *ngIf="can('view_audit')">Análisis</div>
        <a class="nav-item" *ngIf="can('view_audit')" routerLink="/audit" routerLinkActive="active"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3 20 6v6c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6l8-3Z"/><path d="m9 12 2 2 4-5"/></svg></span>Auditoría</a>
      </nav>
      <div class="sidebar-foot">
        <span>ABASTO</span>
        <span>v0.1 · {{profile.label}}</span>
      </div>
    </aside>

    <div class="main">
      <header class="topbar">
        <div class="topbar-left">
          <button class="btn btn-ghost mobile-nav-toggle" type="button" (click)="mobileNavOpen=!mobileNavOpen" aria-label="Abrir menú">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
          </button>
          <div class="topbar-title-wrap">
            <div class="topbar-title">{{pageTitle()}}</div>
            <div class="topbar-breadcrumb">Modo {{profile.label}} · {{profile.variant === 'large' ? 'operación rápida' : (profile.variant==='compact' ? 'alto volumen' : 'operación equilibrada')}}</div>
          </div>
        </div>
        <div class="topbar-right">
          <span class="context-pill" *ngIf="companyName()"><span class="muted">Empresa</span> <strong>{{companyName()}}</strong></span>
          <span class="badge" [class.badge-success]="profile.id==='colmado'" [class.badge-info]="profile.id==='minimarket' || !profile.id" [class.badge-warn]="profile.id==='supermarket'">{{profile.label}}</span>
          <span class="context-pill" *ngIf="roleName()"><span class="muted">Rol</span> <strong>{{roleName()}}</strong></span>
          <button class="btn btn-ghost btn-sm" type="button" (click)="toggleTheme()" [attr.aria-label]="'Cambiar a tema ' + (theme==='dark' ? 'claro':'oscuro')" title="Cambiar apariencia">
            <svg *ngIf="theme!=='dark'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 1 0 9.8 9.8Z"/></svg>
            <svg *ngIf="theme==='dark'" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2.5 12H5M19 12h2.5M4.2 19.8 6 18M18 6l1.8-1.8"/></svg>
            <span class="hide-mobile">{{theme==='dark' ? 'Claro' : 'Oscuro'}}</span>
          </button>
          <a class="btn btn-ghost btn-sm" routerLink="/profile" *ngIf="auth.me()">{{auth.me()?.user?.username}}</a>
          <button class="btn btn-ghost btn-sm" (click)="logout()">Salir</button>
        </div>
      </header>
      <div class="content">
        <router-outlet />
      </div>
    </div>
  </div>
  `,
})
export class ShellPage implements OnInit {
  auth = inject(AuthService);
  private router = inject(Router);
  mobileNavOpen = false;
  theme: 'light' | 'dark' = 'light';
  get profile() { return getBusinessProfile(this.auth.businessType()); }
  can(cap: string) { return this.auth.hasCapability(cap); }
  visibleNavItems() { return this.profile.navItems.filter(i => !i.capability || this.can(i.capability)); }

  constructor() {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.mobileNavOpen = false);
  }

  ngOnInit() {
    this.loadTheme();
    if (this.auth.isAuthenticated && !this.auth.me()) {
      this.auth.loadMe().subscribe({ error: () => this.logout() });
    }
  }

  pageTitle(): string {
    const url = this.router.url.split('?')[0];
    const map: Record<string,string> = {
      '/reports': 'Centro de operaciones',
      '/business-setup': 'Perfil comercial',
      '/pos': 'Punto de venta',
      '/sales': 'Ventas',
      '/cash': 'Caja y sesiones',
      '/catalog': 'Productos',
      '/categories': 'Categorías',
      '/inventory': 'Inventario',
      '/setup': 'Preparación operativa',
      '/branches': 'Sucursales',
      '/terminals': 'Terminales',
      '/cash-registers': 'Cajas registradoras',
      '/users': 'Usuarios y membresías',
      '/customers': 'Clientes y fiado',
      '/audit': 'Auditoría',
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
