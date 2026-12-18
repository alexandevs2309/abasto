import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { getBusinessProfile } from '../services/business-profile';
import { SyncService } from '../services/sync.service';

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
      <p class="eyebrow">ABASTO · Modo {{profile.label}}</p>
      <h1 class="page-title">Centro de operaciones</h1>
        <p class="muted" style="margin:2px 0 0;font-size:12px;font-weight:700;color:var(--primary);">{{profile.dashboardLayout==='quick' ? 'Modo Colmado · operación rápida' : (profile.dashboardLayout==='control' ? 'Modo Supermercado · control de operación' : 'Modo Minimarket · operación equilibrada')}}</p>
      <p class="page-sub">{{profile.dashboardLayout==='quick' ? 'Lo esencial para vender y reponer rápido.' : (profile.dashboardLayout==='control' ? 'Vista densa para supervisar ventas, caja e inventario.' : 'Resumen equilibrado para operar el día.')}} Sin cifras simuladas.</p>
    </div>
    <div class="cluster">
      <a *ngFor="let a of profile.quickActions" class="btn" [class.btn-primary]="a.kind==='primary'" [class.btn-secondary]="a.kind!=='primary'" [routerLink]="a.path">{{a.label}}</a>
      <button class="btn btn-ghost" type="button" (click)="loadAll()">Actualizar</button>
    </div>
  </div>

  <div *ngIf="error" class="alert alert-error">{{error}}</div>
  <div class="card" style="margin-bottom:12px;">
    <div class="card-header"><div><h2 class="card-title">Sincronización</h2><p class="card-subtitle">Estado local de outbox/inbox.</p></div><button class="btn btn-ghost btn-sm" (click)="sync.refresh()">Actualizar</button></div>
    <div class="card-body" *ngIf="sync.status() as s" style="display:flex;gap:16px;flex-wrap:wrap;font-size:13px;">
      <span><strong>Pendientes:</strong> {{s.outbox.pending}}</span>
      <span><strong>Enviados:</strong> {{s.outbox.sent}}</span>
      <span><strong>Fallidos:</strong> {{s.outbox.failed}}</span>
      <span><strong>Inbox:</strong> {{s.inbox.total}}</span>
      <span class="muted">Último envío: {{s.last_sent_at || '—'}}</span>
    </div>
    <div class="card-body" *ngIf="!sync.status()"><span class="muted" style="font-size:13px;">Sin datos aún.</span></div>
  </div>

  <!-- COLMADO: quick actions + simple KPIs -->
  <div *ngIf="profile.dashboardLayout==='quick'" class="dashboard-quick">
    <div class="grid grid-4 gap-16" style="margin-bottom:18px;">
      <div class="card"><div class="card-body"><div class="metric-label">Ventas (API)</div><div class="metric-value">{{salesCount}}</div><div class="metric-delta">Registros totales</div></div></div>
      <a class="card quick-action-card" routerLink="/pos" style="text-decoration:none;color:inherit;border:2px solid var(--primary-border);">
        <div class="card-body"><div class="metric-label">Acción principal</div><div class="metric-value" style="font-size:26px;color:var(--primary);">Vender ahora</div><div class="metric-delta">Abrir POS y cobrar rápido</div></div>
      </a>
      <a class="card quick-action-card" routerLink="/inventory" style="text-decoration:none;color:inherit;">
        <div class="card-body"><div class="metric-label">Productos sin existencias</div><div class="metric-value" [style.color]="outOfStock().length>0 ? 'var(--danger)' : 'var(--text)'">{{outOfStock().length}}</div><div class="metric-delta">Productos en 0 (cargados)</div></div>
      </a>
      <a class="card quick-action-card" routerLink="/cash" style="text-decoration:none;color:inherit;">
        <div class="card-body"><div class="metric-label">Caja</div><div class="metric-value" [style.color]="openSessions()>0 ? 'var(--success)' : 'var(--danger)'">{{openSessions()>0 ? 'Abierta' : 'Cerrada'}}</div><div class="metric-delta">{{openSessions()}} sesión(es) abierta(s)</div></div>
      </a>
    </div>

    <div class="grid grid-2 gap-16" style="align-items:start;">
      <div class="card">
        <div class="card-header"><div><h2 class="card-title">Ventas recientes</h2><p class="card-subtitle">Lo más reciente.</p></div><a class="btn btn-secondary btn-sm" routerLink="/sales">Ver todas</a></div>
        <div class="table-wrap" *ngIf="!loadingSales">
          <table>
            <thead><tr><th>Número</th><th>Hora</th><th class="num">Total</th></tr></thead>
            <tbody>
              <tr *ngFor="let s of sales.slice(0,5)">
                <td class="mono">{{s.sale_number || '—'}}</td>
                <td class="muted" style="font-size:12px;">{{s.created_at | date:'h:mm a'}}</td>
                <td class="num"><strong>{{s.total | number:'1.2-2'}}</strong></td>
              </tr>
              <tr *ngIf="sales.length===0"><td colspan="3"><div class="empty-state"><div class="empty-title">Sin ventas aún</div><p class="empty-text">Cuando vendas, aparecerán aquí.</p></div></td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><div><h2 class="card-title">Faltantes para reponer</h2><p class="card-subtitle">Productos con existencia 0 (cargados).</p></div><a class="btn btn-secondary btn-sm" routerLink="/inventory">Ir a inventario</a></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Producto</th><th class="num">Existencia</th></tr></thead>
            <tbody>
              <tr *ngFor="let p of outOfStock().slice(0,8)">
                <td><strong>{{p.name}}</strong><div class="muted mono" style="font-size:11px;">{{p.sku}}</div></td>
                <td class="num" style="color:var(--danger);font-weight:700;">{{p.stock_qty}}</td>
              </tr>
              <tr *ngIf="outOfStock().length===0"><td colspan="2"><div class="empty-state"><div class="empty-title">Sin faltantes</div><p class="empty-text">No hay productos en 0 en la página cargada.</p></div></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="card" style="margin-top:16px;">
      <div class="card-header"><div><h2 class="card-title">Estado de caja</h2><p class="card-subtitle">Sesión actual.</p></div><a class="btn btn-secondary btn-sm" routerLink="/cash">Ver caja</a></div>
      <div class="card-body" style="display:flex;gap:16px;flex-wrap:wrap;align-items:center;">
        <div><span class="muted">Sesiones abiertas:</span> <strong>{{openSessions()}}</strong></div>
        <div *ngIf="sessions.length>0"><span class="muted">Última esperada:</span> <strong>{{sessions[0].expected_amount | number:'1.2-2'}}</strong></div>
        <span class="badge" [class.badge-success]="openSessions()>0" [class.badge-danger]="openSessions()===0">{{openSessions()>0 ? 'Caja abierta' : 'Caja cerrada'}}</span>
      </div>
    </div>

    <div class="card" style="margin-top:16px;">
      <div class="card-header"><div><h2 class="card-title">Movimientos de inventario recientes</h2><p class="card-subtitle">Actividad reciente.</p></div><a class="btn btn-secondary btn-sm" routerLink="/inventory">Ver inventario</a></div>
      <div class="table-wrap" *ngIf="!loadingMovements">
        <table><thead><tr><th>Fecha</th><th>Producto</th><th>Tipo</th><th class="num">Cantidad</th></tr></thead>
        <tbody>
          <tr *ngFor="let m of movements.slice(0,5)"><td class="muted" style="font-size:12px;">{{m.created_at | date:'dd/MM h:mm a'}}</td><td>{{m.product_name || m.product_sku || '—'}}</td><td><span class="badge">{{m.movement_type}}</span></td><td class="num mono">{{m.quantity}}</td></tr>
          <tr *ngIf="movements.length===0"><td colspan="4" class="empty">Sin movimientos.</td></tr>
        </tbody></table>
      </div>
    </div>
  </div>

  <!-- MINIMARKET / SUPERMARKET -->
  <div *ngIf="profile.dashboardLayout!=='quick'" [class.dashboard-control]="profile.dashboardLayout==='control'">
    <div class="grid grid-4 gap-16" style="margin-bottom:18px;">
      <div class="card"><div class="card-body"><div class="metric-label">Ventas (API)</div><div class="metric-value">{{salesCount}}</div><div class="metric-delta">Registros totales reportados</div></div></div>
      <div class="card"><div class="card-body"><div class="metric-label">Monto cargado</div><div class="metric-value">{{salesLoadedTotal() | number:'1.2-2'}}</div><div class="metric-delta">Suma página cargada</div></div></div>
      <div class="card"><div class="card-body"><div class="metric-label">Sesiones abiertas</div><div class="metric-value" [style.color]="openSessions() > 0 ? 'var(--success)' : 'var(--text)'">{{openSessions()}}</div><div class="metric-delta">{{openSessions() > 0 ? 'Caja lista' : 'Sin caja abierta'}}</div></div></div>
      <div class="card"><div class="card-body"><div class="metric-label">Productos sin existencias</div><div class="metric-value" [style.color]="outOfStock().length > 0 ? 'var(--danger)' : 'var(--text)'">{{outOfStock().length}}</div><div class="metric-delta">Productos cargados en 0</div></div></div>
    </div>

    <div class="grid" [style.grid-template-columns]="profile.dashboardLayout==='balanced' ? 'minmax(0,1fr) minmax(0,1fr)' : 'minmax(0,1.7fr) minmax(0,1fr)'" style="gap:18px; align-items:start;">
      <div class="stack gap-16">
        <div class="card">
          <div class="card-header"><div><h2 class="card-title">Ventas recientes</h2><p class="card-subtitle">Mostrando {{sales.length}} de {{salesCount}} registros.</p></div><a class="btn btn-secondary btn-sm" routerLink="/sales">Ver ventas</a></div>
          <div class="card-body" *ngIf="loadingSales"><div class="skeleton" style="height:120px;"></div></div>
          <div class="table-wrap" *ngIf="!loadingSales">
            <table>
              <thead><tr><th>Número</th><th>Fecha</th><th>Estado</th><th class="num">Total</th><th></th></tr></thead>
              <tbody>
                <tr *ngFor="let s of sales">
                  <td class="mono">{{s.sale_number || '—'}}</td>
                  <td class="muted" style="font-size:12px;">{{s.created_at | date:'dd/MM/yyyy, h:mm a'}}</td>
                  <td><span class="badge" [class.badge-success]="s.status==='CONFIRMED'" [class.badge-danger]="s.status==='VOIDED'" [class.badge-muted]="s.status!=='CONFIRMED' && s.status!=='VOIDED'">{{s.status}}</span></td>
                  <td class="num"><strong>{{s.total | number:'1.2-2'}}</strong></td>
                  <td class="td-actions"><a class="btn btn-ghost btn-sm" [routerLink]="['/sales']">Abrir</a></td>
                </tr>
                <tr *ngIf="sales.length===0"><td colspan="5"><div class="empty-state"><div class="empty-title">Sin ventas registradas</div><p class="empty-text">Las ventas confirmadas aparecerán aquí.</p></div></td></tr>
              </tbody>
            </table>
          </div>
          <div class="card-footer muted" style="font-size:12px;">Montos de la página cargada (no cierre contable global).</div>
        </div>

        <div class="card" *ngIf="profile.dashboardLayout==='control' || profile.dashboardLayout==='balanced'">
          <div class="card-header"><div><h2 class="card-title">Movimientos de inventario recientes</h2><p class="card-subtitle">Actividad reciente real.</p></div><a class="btn btn-secondary btn-sm" routerLink="/inventory">Ver inventario</a></div>
          <div class="card-body" *ngIf="loadingMovements"><div class="skeleton" style="height:100px;"></div></div>
          <div class="table-wrap" *ngIf="!loadingMovements">
            <table>
              <thead><tr><th>Fecha</th><th>Producto</th><th>Tipo</th><th class="num">Cantidad</th><th>Referencia</th></tr></thead>
              <tbody>
                <tr *ngFor="let m of movements">
                  <td class="muted" style="font-size:12px;">{{m.created_at | date:'dd/MM/yyyy, h:mm a'}}</td>
                  <td><div style="font-weight:500;">{{m.product_name || '—'}}</div><div class="muted mono" style="font-size:11px;">{{m.product_sku}}</div></td>
                  <td><span class="badge" [class.badge-success]="m.movement_type==='IN' || m.movement_type==='SALE_IN'" [class.badge-danger]="m.movement_type==='OUT'" [class.badge-warn]="m.movement_type==='ADJUSTMENT'" [class.badge-muted]="m.movement_type==='SALE'">{{m.movement_type}}</span></td>
                  <td class="num mono">{{m.quantity}}</td>
                  <td class="muted" style="font-size:12px;">{{m.reference_type}}</td>
                </tr>
                <tr *ngIf="movements.length===0"><td colspan="5"><div class="empty-state"><div class="empty-title">Sin movimientos</div><p class="empty-text">No hay movimientos de inventario para mostrar.</p></div></td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="stack gap-16">
        <div class="card">
          <div class="card-header"><div><h2 class="card-title">Estado de caja</h2><p class="card-subtitle">Sesiones recientes.</p></div><a class="btn btn-secondary btn-sm" routerLink="/cash">Ver caja</a></div>
          <div class="card-body" *ngIf="loadingCash"><div class="skeleton" style="height:80px;"></div></div>
          <div class="table-wrap" *ngIf="!loadingCash">
            <table>
              <thead><tr><th>Estado</th><th>Abierta</th><th class="num">Esperado</th></tr></thead>
              <tbody>
                <tr *ngFor="let c of sessions.slice(0,6)">
                  <td><span class="badge" [class.badge-success]="c.status==='OPEN'" [class.badge-muted]="c.status!=='OPEN'">{{c.status}}</span></td>
                  <td class="muted" style="font-size:12px;">{{c.opened_at | date:'dd/MM h:mm a'}}</td>
                  <td class="num mono">{{c.expected_amount | number:'1.2-2'}}</td>
                </tr>
                <tr *ngIf="sessions.length===0"><td colspan="3"><div class="empty-state"><div class="empty-title">Sin sesiones</div><p class="empty-text">No hay sesiones de caja.</p></div></td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div><h2 class="card-title">Faltantes</h2><p class="card-subtitle">Productos en 0 (cargados).</p></div><a class="btn btn-secondary btn-sm" routerLink="/inventory">Inventario</a></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Producto</th><th class="num">Stock</th></tr></thead>
              <tbody>
                <tr *ngFor="let p of outOfStock().slice(0,6)">
                  <td style="font-size:13px;">{{p.name}}</td>
                  <td class="num" style="color:var(--danger);font-weight:700;">{{p.stock_qty}}</td>
                </tr>
                <tr *ngIf="outOfStock().length===0"><td colspan="2" class="empty">Sin faltantes en página cargada.</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>
  `,
})
export class ReportsPage implements OnInit {
  auth = inject(AuthService);
  sync = inject(SyncService);
  private http = inject(HttpClient);
  private router = inject(Router);
  apiBase = this.auth.apiBase;
  get profile() { return getBusinessProfile(this.auth.businessType()); }

  sales: Sale[] = []; products: Product[] = []; sessions: CashSession[] = []; movements: Movement[] = [];
  salesCount = 0;
  loadingSales=false; loadingProducts=false; loadingCash=false; loadingMovements=false; error='';

  ngOnInit() { this.loadAll(); }
  private h() { return this.auth.headers(); }

  loadAll() { this.loadSales(); this.loadProducts(); this.loadCash(); this.loadMovements(); }

  loadSales() {
    this.loadingSales = true;
    this.http.get<any>(`${this.apiBase}/sales/?page=1`, this.h()).subscribe({
      next: (r) => { this.sales = (r.results ?? r).slice(0, 12); this.salesCount = r.count ?? this.sales.length; this.loadingSales=false; },
      error: (e) => { this.loadingSales=false; this.error = this.fmtErr(e); }
    });
  }
  loadProducts() {
    this.loadingProducts = true;
    this.http.get<any>(`${this.apiBase}/products/?page=1`, this.h()).subscribe({
      next: (r) => { this.products = r.results ?? r; this.loadingProducts=false; },
      error: (e) => { this.loadingProducts=false; this.error = this.fmtErr(e); }
    });
  }
  loadCash() {
    this.loadingCash = true;
    this.http.get<any>(`${this.apiBase}/cash-sessions/?page=1`, this.h()).subscribe({
      next: (r) => { this.sessions = r.results ?? r; this.loadingCash=false; },
      error: (e) => { this.loadingCash=false; this.error = this.fmtErr(e); }
    });
  }
  loadMovements() {
    this.loadingMovements = true;
    this.http.get<any>(`${this.apiBase}/inventory-movements/?page=1`, this.h()).subscribe({
      next: (r) => { this.movements = (r.results ?? r).slice(0, 10); this.loadingMovements=false; },
      error: (e) => { this.loadingMovements=false; this.error = this.fmtErr(e); }
    });
  }

  salesLoadedTotal() { return this.sales.reduce((sum, s) => sum + Number(s.total || 0), 0); }
  outOfStock() { return this.products.filter(p => p.track_inventory && Number(p.stock_qty) <= 0); }
  openSessions() { return this.sessions.filter(s => s.status === 'OPEN').length; }

  private fmtErr(e: any): string {
    if (e?.status === 401) { this.auth.logout(); this.router.navigateByUrl('/login'); return 'Sesión expirada.'; }
    const err = e?.error;
    if (!err) return `Error de red o servidor (${e?.status || 'sin estado'}).`;
    if (typeof err === 'string') return err;
    if (err.detail) return String(err.detail);
    return 'Error inesperado.';
  }
}
