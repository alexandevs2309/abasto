import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';

type Sale = { id:string; sale_number:string; status:string; total:string; created_at:string; };
type Product = { id:string; sku:string; name:string; stock_qty:string; track_inventory:boolean; is_active:boolean; };
type CashSession = { id:string; status:string; expected_amount:string; difference_amount:string|null; opened_at:string; };
type Movement = { id:string; created_at:string; product_sku?:string; product_name?:string; movement_type:string; quantity:string; reference_type:string; };

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
  <div class="page-header">
    <div>
      <h1 class="page-title">Reportes</h1>
      <p class="page-sub">Resumen operativo basado en datos reales del backend.</p>
    </div>
    <button class="btn" (click)="loadAll()">Actualizar</button>
  </div>

  <div *ngIf="error" class="alert alert-error">{{error}}</div>

  <div class="card" style="margin-bottom:16px;">
    <div class="card-body inventory-summary">
      <div class="metric"><div class="metric-label">Ventas (total API)</div><div class="metric-value">{{salesCount}}</div></div>
      <div class="metric"><div class="metric-label">Ventas cargadas</div><div class="metric-value">{{sales.length}}</div></div>
      <div class="metric"><div class="metric-label">Monto ventas cargadas</div><div class="metric-value">{{salesLoadedTotal() | number:'1.2-2'}}</div></div>
      <div class="metric"><div class="metric-label">Productos (total API)</div><div class="metric-value">{{productsCount}}</div></div>
    </div>
  </div>
  <div class="card" style="margin-bottom:16px;">
    <div class="card-body inventory-summary">
      <div class="metric"><div class="metric-label">Sesiones abiertas</div><div class="metric-value">{{openSessions()}}</div></div>
      <div class="metric"><div class="metric-label">Productos sin stock (cargados)</div><div class="metric-value">{{outOfStock().length}}</div></div>
      <div class="metric"><div class="metric-label">Productos con seguimiento (cargados)</div><div class="metric-value">{{tracked().length}}</div></div>
      <div class="metric"><div class="metric-label">Movimientos recientes</div><div class="metric-value">{{movements.length}}</div></div>
    </div>
  </div>

  <div class="inventory-grid">
    <div style="display:grid;gap:16px;">
      <div class="card">
        <div class="card-header"><h2 class="card-title">Ventas recientes</h2><span class="muted" style="font-size:12px;">mostrando {{sales.length}}</span></div>
        <div class="card-body" *ngIf="loadingSales">Cargando ventas...</div>
        <div class="table-wrap" *ngIf="!loadingSales">
          <table>
            <thead><tr><th>Número</th><th>Fecha</th><th>Estado</th><th>Total</th><th></th></tr></thead>
            <tbody>
              <tr *ngFor="let s of sales">
                <td style="font-family:var(--mono);font-size:12px;">{{s.sale_number}}</td>
                <td style="font-size:12px;">{{s.created_at | date:'short'}}</td>
                <td><span class="badge" [class.badge-success]="s.status==='CONFIRMED'" [class.badge-danger]="s.status==='VOIDED'">{{s.status}}</span></td>
                <td>{{s.total}}</td>
                <td><a class="btn" [routerLink]="['/sales']">Ver</a></td>
              </tr>
              <tr *ngIf="sales.length===0"><td colspan="5" class="empty">No hay ventas.</td></tr>
            </tbody>
          </table>
        </div>
        <div class="card-body muted" style="font-size:12px;">Totales monetarios mostrados corresponden a los registros cargados en esta vista (página API actual), no a un cierre contable global.</div>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Movimientos de inventario recientes</h2><span class="muted" style="font-size:12px;">{{movements.length}}</span></div>
        <div class="card-body" *ngIf="loadingMovements">Cargando movimientos...</div>
        <div class="table-wrap" *ngIf="!loadingMovements">
          <table>
            <thead><tr><th>Fecha</th><th>Producto</th><th>Tipo</th><th>Cantidad</th><th>Ref</th></tr></thead>
            <tbody>
              <tr *ngFor="let m of movements">
                <td style="font-size:12px;">{{m.created_at | date:'short'}}</td>
                <td><div>{{m.product_name || '—'}}</div><div class="muted" style="font-size:11px;">{{m.product_sku}}</div></td>
                <td>{{m.movement_type}}</td>
                <td>{{m.quantity}}</td>
                <td style="font-size:12px;">{{m.reference_type}}</td>
              </tr>
              <tr *ngIf="movements.length===0"><td colspan="5" class="empty">No hay movimientos.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div style="display:grid;gap:16px;">
      <div class="card">
        <div class="card-header"><h2 class="card-title">Productos sin existencias</h2><span class="muted" style="font-size:12px;">{{outOfStock().length}}</span></div>
        <div class="card-body" *ngIf="loadingProducts">Cargando productos...</div>
        <div class="table-wrap" *ngIf="!loadingProducts">
          <table>
            <thead><tr><th>SKU</th><th>Producto</th><th>Stock</th></tr></thead>
            <tbody>
              <tr *ngFor="let p of outOfStock()">
                <td style="font-family:var(--mono);font-size:12px;">{{p.sku}}</td>
                <td>{{p.name}}</td>
                <td><span class="badge badge-danger">{{p.stock_qty}}</span></td>
              </tr>
              <tr *ngIf="outOfStock().length===0"><td colspan="3" class="empty">No hay productos sin existencias en la página cargada.</td></tr>
            </tbody>
          </table>
        </div>
        <div class="card-body muted" style="font-size:12px;">Calculado sobre productos cargados (página API actual). Para cobertura completa usar Inventario.</div>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Sesiones de caja</h2><span class="muted" style="font-size:12px;">{{sessions.length}}</span></div>
        <div class="card-body" *ngIf="loadingSessions">Cargando sesiones...</div>
        <div class="table-wrap" *ngIf="!loadingSessions">
          <table>
            <thead><tr><th>Estado</th><th>Apertura</th><th>Esperado</th><th>Diferencia</th></tr></thead>
            <tbody>
              <tr *ngFor="let s of sessions">
                <td><span class="badge" [class.badge-success]="s.status==='OPEN'" [class.badge-danger]="s.status==='CLOSED'">{{s.status}}</span></td>
                <td style="font-size:12px;">{{s.opened_at | date:'short'}}</td>
                <td>{{s.expected_amount}}</td>
                <td>{{s.difference_amount ?? '—'}}</td>
              </tr>
              <tr *ngIf="sessions.length===0"><td colspan="4" class="empty">No hay sesiones.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
  `,
})
export class ReportsPage implements OnInit {
  auth = inject(AuthService);
  private http = inject(HttpClient);
  private router = inject(Router);
  apiBase = this.auth.apiBase;

  sales: Sale[] = []; products: Product[] = []; sessions: CashSession[] = []; movements: Movement[] = [];
  salesCount = 0; productsCount = 0;
  loadingSales = false; loadingProducts = false; loadingSessions = false; loadingMovements = false;
  error = '';

  ngOnInit() { this.loadAll(); }
  private h() { return this.auth.headers(); }
  loadAll() { this.loadSales(); this.loadProducts(); this.loadSessions(); this.loadMovements(); }

  loadSales() { this.loadingSales = true; this.http.get<any>(`${this.apiBase}/sales/`, this.h()).subscribe({
    next: (r) => { this.sales = r.results ?? r; this.salesCount = r.count ?? this.sales.length; this.loadingSales = false; },
    error: (e) => { this.loadingSales = false; this.error = this.fmtErr(e); }
  }); }
  loadProducts() { this.loadingProducts = true; this.http.get<any>(`${this.apiBase}/products/`, this.h()).subscribe({
    next: (r) => { this.products = r.results ?? r; this.productsCount = r.count ?? this.products.length; this.loadingProducts = false; },
    error: (e) => { this.loadingProducts = false; this.error = this.fmtErr(e); }
  }); }
  loadSessions() { this.loadingSessions = true; this.http.get<any>(`${this.apiBase}/cash-sessions/`, this.h()).subscribe({
    next: (r) => { this.sessions = r.results ?? r; this.loadingSessions = false; },
    error: (e) => { this.loadingSessions = false; this.error = this.fmtErr(e); }
  }); }
  loadMovements() { this.loadingMovements = true; this.http.get<any>(`${this.apiBase}/inventory-movements/`, this.h()).subscribe({
    next: (r) => { this.movements = r.results ?? r; this.loadingMovements = false; },
    error: (e) => { this.loadingMovements = false; this.error = this.fmtErr(e); }
  }); }

  salesLoadedTotal() { return this.sales.reduce((sum, s) => sum + Number(s.total || 0), 0); }
  openSessions() { return this.sessions.filter(s => s.status === 'OPEN').length; }
  outOfStock() { return this.products.filter(p => p.track_inventory && Number(p.stock_qty) <= 0); }
  tracked() { return this.products.filter(p => p.track_inventory); }

  private fmtErr(e: any): string {
    if (e?.status === 401) { this.auth.logout(); this.router.navigateByUrl('/login'); return 'Sesión expirada.'; }
    const err = e?.error;
    if (!err) return `Error de red o servidor (${e?.status || 'sin estado'}).`;
    if (typeof err === 'string') return err;
    if (err.detail) return String(err.detail);
    return 'Error al cargar reportes.';
  }
}
