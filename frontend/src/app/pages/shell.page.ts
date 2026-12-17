import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
  <div class="shell">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark">COLMADO OS</div>
        <div class="brand-sub">Sistema operativo comercial</div>
      </div>
      <nav class="nav">
        <div class="nav-section">Operación</div>
        <a class="nav-item" routerLink="/setup" routerLinkActive="active">Preparación</a>
        <a class="nav-item" routerLink="/pos" routerLinkActive="active">Punto de venta</a>
        <a class="nav-item" routerLink="/sales" routerLinkActive="active">Ventas</a>
        <div class="nav-section">Inventario</div>
        <a class="nav-item" routerLink="/catalog" routerLinkActive="active">Productos</a>
        <a class="nav-item" routerLink="/categories" routerLinkActive="active">Categorías</a>
        <a class="nav-item" routerLink="/inventory" routerLinkActive="active">Inventario</a>
        <div class="nav-section">Administración</div>
        <a class="nav-item" routerLink="/cash" routerLinkActive="active">Caja</a>
        <a class="nav-item" routerLink="/branches" routerLinkActive="active">Sucursales</a>
        <a class="nav-item" routerLink="/terminals" routerLinkActive="active">Terminales</a>
        <a class="nav-item" routerLink="/cash-registers" routerLinkActive="active">Cajas registradoras</a>
        <a class="nav-item" routerLink="/users" routerLinkActive="active">Usuarios</a>
        <a class="nav-item" routerLink="/customers" routerLinkActive="active">Clientes</a>
        <a class="nav-item" routerLink="/reports" routerLinkActive="active">Reportes</a>
        <a class="nav-item" routerLink="/audit" routerLinkActive="active">Auditoría</a>
      </nav>
      <div class="sidebar-foot">
        <div>Versión MVP · Fase 1</div>
      </div>
    </aside>
    <div class="main">
      <header class="topbar">
        <div class="topbar-left">
          <div class="topbar-title">COLMADO OS</div>
        </div>
        <div class="topbar-right">
          <span class="context-pill" *ngIf="companyName()">{{companyName()}}</span>
          <span class="context-pill" *ngIf="roleName()">{{roleName()}}</span>
          <a class="btn btn-ghost" routerLink="/profile" *ngIf="auth.me()">{{auth.me()?.user?.username}}</a>
          <button class="btn btn-ghost" (click)="logout()">Cerrar sesión</button>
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

  ngOnInit() {
    if (this.auth.isAuthenticated && !this.auth.me()) {
      this.auth.loadMe().subscribe({ error: () => this.logout() });
    }
  }

  companyName() {
    const id = this.auth.companyId();
    return this.auth.me()?.memberships.find(m => m.company_id === id)?.company_name || '';
  }
  roleName() {
    const id = this.auth.companyId();
    return this.auth.me()?.memberships.find(m => m.company_id === id)?.role || '';
  }

  logout() { this.auth.logout(); this.router.navigateByUrl('/login'); }
}
