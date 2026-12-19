import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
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
      <p class="eyebrow">Inicio · {{profile.label}}</p>
      <h1 class="page-title">Centro de operaciones</h1>
      <p class="page-sub">Lo importante de tu negocio hoy: ventas, caja e inventario.</p>
    </div>
    <div class="cluster">
      <a *ngFor="let a of profile.quickActions" class="btn" [class.btn-primary]="a.kind==='primary'" [class.btn-secondary]="a.kind!=='primary'" [routerLink]="a.path">{{a.label}}</a>
      <button class="btn btn-ghost" type="button" (click)="loadAll()">Actualizar</button>
    </div>
  </div>

  <div *ngIf="error" class="alert alert-error">{{error}}</div>

  <!-- Sync compact status (colapsable, técnico) -->
  <div class="card" style="margin-bottom:18px;">
    <div class="card-body" style="padding:12px 18px;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        <span class="badge" [class.badge-success]="sync.workerState()==='IDLE'" [class.badge-warn]="sync.workerState()==='RETRY_WAIT' || sync.workerState()==='CHECKING'" [class.badge-danger]="sync.workerState()==='ERROR' || sync.workerState()==='AUTH_REQUIRED'">{{sync.workerState()}}</span>
        <strong style="font-size:13px;">Sincronización</strong>
        <span class="muted" style="font-size:12px;">{{sync.online() ? 'Conectado' : 'Sin conexión'}} · {{ sync.desktopMode() ? 'nativa' : 'web' }}</span>
        <span *ngIf="sync.status() as s" class="muted" style="font-size:12px;">Pendientes: {{s.outbox.pending}}</span>
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        <button class="btn btn-ghost btn-sm" (click)="showSync=!showSync">{{showSync ? 'Ocultar' : 'Detalles'}}</button>
        <button class="btn btn-ghost btn-sm" (click)="sync.retryNow()">Reintentar</button>
      </div>
    </div>
    <div *ngIf="showSync" class="card-body" style="padding-top:0;border-top:1px solid var(--line);margin-top:0;">
      <div *ngIf="sync.status() as s" style="display:flex;gap:16px;flex-wrap:wrap;font-size:12px;color:var(--text-muted);padding-top:12px;">
        <span><strong style="color:var(--text);">{{s.outbox.pending}}</strong> pendientes</span>
        <span><strong style="color:var(--text);">{{s.outbox.sent}}</strong> enviados</span>
        <span *ngIf="s.outbox.failed"><strong style="color:var(--danger);">{{s.outbox.failed}}</strong> fallidos</span>
        <span *ngIf="s.outbox.blocked"><strong style="color:var(--warn);">{{s.outbox.blocked}}</strong> bloqueados</span>
        <span>Último intento: {{sync.lastAttemptAt() || '—'}}</span>
      </div>
      <span *ngIf="!sync.status() && !sync.error()" class="muted" style="font-size:12px;display:block;padding-top:12px;">Sin datos de sincronización aún.</span>
      <span *ngIf="sync.error()" style="font-size:12px;color:var(--danger);display:block;padding-top:12px;">{{sync.error()}}</span>
    </div>
  </div>

  <!-- KPIs -->
  <div class="kpi-strip">
    <div class="kpi-card">
      <div class="kpi-label">Ventas</div>
      <div class="kpi-value">{{salesCount}}</div>
      <div class="kpi-meta">{{sales.length}} ventas en la lista</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Total vendido (lista)</div>
      <div class="kpi-value">RD$ {{salesLoadedTotal() | number:'1.2-2'}}</div>
      <div class="kpi-meta">Suma de las ventas mostradas</div>
    </div>
    <div class="kpi-card" [class.kpi-success]="openSessions()>0" [class.kpi-danger]="openSessions()===0">
      <div class="kpi-label">Caja</div>
      <div class="kpi-value">{{openSessions()>0 ? 'Abierta' : 'Cerrada'}}</div>
      <div class="kpi-meta">{{openSessions()}} sesión abierta<span *ngIf="sessions.length>0"> · esperado RD$ {{sessions[0].expected_amount | number:'1.2-2'}}</span></div>
    </div>
    <div class="kpi-card" [class.kpi-danger]="outOfStock().length>0">
      <div class="kpi-label">Faltantes</div>
      <div class="kpi-value">{{outOfStock().length}}</div>
      <div class="kpi-meta">Productos que se acabaron</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Gastos (posteados)</div>
      <div class="kpi-value">RD$ {{expensesTotal() | number:'1.2-2'}}</div>
      <div class="kpi-meta">Gastos registrados</div>
    </div>
    <div class="kpi-card" [class.kpi-danger]="receivablesTotal()>0">
      <div class="kpi-label">Por cobrar (clientes)</div>
      <div class="kpi-value">RD$ {{receivablesTotal() | number:'1.2-2'}}</div>
      <div class="kpi-meta">Clientes que deben</div>
    </div>
    <div class="kpi-card" [class.kpi-danger]="payablesBalanceTotal()>0">
      <div class="kpi-label">Por pagar (proveedores)</div>
      <div class="kpi-value">RD$ {{payablesBalanceTotal() | number:'1.2-2'}}</div>
      <div class="kpi-meta">Deuda con proveedores</div>
    </div>
  </div>

  <div class="panel-grid">
    <div class="panel-stack">
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Ventas recientes</h2>
            <p class="card-subtitle">Últimas ventas.</p>
          </div>
          <a class="btn btn-secondary btn-sm" routerLink="/sales">Ver ventas</a>
        </div>
        <div class="card-body" *ngIf="loadingSales"><div class="skeleton" style="height:120px;"></div></div>
        <div class="table-wrap" *ngIf="!loadingSales">
          <table>
            <thead><tr><th>Número</th><th>Fecha</th><th>Estado</th><th class="num">Total</th></tr></thead>
            <tbody>
              <tr *ngFor="let s of sales.slice(0,10)">
                <td class="mono">{{s.sale_number || '—'}}</td>
                <td class="muted" style="font-size:12px;">{{s.created_at | date:'dd/MM/yyyy, h:mm a'}}</td>
                <td><span class="badge" [class.badge-success]="s.status==='CONFIRMED'" [class.badge-danger]="s.status==='VOIDED'" [class.badge-muted]="s.status!=='CONFIRMED' && s.status!=='VOIDED'">{{s.status}}</span></td>
                <td class="num"><strong>RD$ {{s.total | number:'1.2-2'}}</strong></td>
              </tr>
              <tr *ngIf="sales.length===0">
                <td colspan="4">
                  <div class="empty-state">
                    <div class="empty-title">Sin ventas registradas</div>
                    <p class="empty-text">Las ventas confirmadas aparecerán aquí. Puedes iniciar desde el Punto de venta.</p>
                    <a class="btn btn-primary btn-sm" routerLink="/pos" style="margin-top:10px;">Vender</a>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="card-footer muted" style="font-size:12px;">Montos mostrados corresponden a la página cargada.</div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Movimiento de inventario reciente</h2>
            <p class="card-subtitle">Últimos movimientos registrados.</p>
          </div>
          <a class="btn btn-secondary btn-sm" routerLink="/inventory">Ver inventario</a>
        </div>
        <div class="card-body" *ngIf="loadingMovements"><div class="skeleton" style="height:90px;"></div></div>
        <div class="table-wrap" *ngIf="!loadingMovements">
          <table>
            <thead><tr><th>Fecha</th><th>Producto</th><th>Tipo</th><th class="num">Cantidad</th><th>Referencia</th></tr></thead>
            <tbody>
              <tr *ngFor="let m of movements.slice(0,8)">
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

    <div class="panel-stack">
      <div class="card">
        <div class="card-header">
          <div><h2 class="card-title">Estado de caja</h2><p class="card-subtitle">Sesiones recientes.</p></div>
          <a class="btn btn-secondary btn-sm" routerLink="/cash">Abrir caja</a>
        </div>
        <div class="card-body" *ngIf="loadingCash"><div class="skeleton" style="height:80px;"></div></div>
        <div class="table-wrap" *ngIf="!loadingCash">
          <table>
            <thead><tr><th>Estado</th><th>Abierta</th><th class="num">Esperado</th></tr></thead>
            <tbody>
              <tr *ngFor="let c of sessions.slice(0,6)">
                <td><span class="badge" [class.badge-success]="c.status==='OPEN'" [class.badge-muted]="c.status!=='OPEN'">{{c.status}}</span></td>
                <td class="muted" style="font-size:12px;">{{c.opened_at | date:'dd/MM h:mm a'}}</td>
                <td class="num mono">RD$ {{c.expected_amount | number:'1.2-2'}}</td>
              </tr>
              <tr *ngIf="sessions.length===0"><td colspan="3"><div class="empty-state"><div class="empty-title">Sin sesiones de caja</div><p class="empty-text">Abre una sesión para comenzar a operar.</p></div></td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div><h2 class="card-title">Faltantes de reposición</h2><p class="card-subtitle">Productos en 0 (según carga actual).</p></div>
          <a class="btn btn-secondary btn-sm" routerLink="/inventory">Inventario</a>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Producto</th><th class="num">Stock</th></tr></thead>
            <tbody>
              <tr *ngFor="let p of outOfStock().slice(0,8)">
                <td><div style="font-weight:500;">{{p.name}}</div><div class="muted mono" style="font-size:11px;">{{p.sku}}</div></td>
                <td class="num" style="color:var(--danger);font-weight:700;">{{p.stock_qty}}</td>
              </tr>
              <tr *ngIf="outOfStock().length===0"><td colspan="2"><div class="empty-state"><div class="empty-title">Sin faltantes</div><p class="empty-text">No hay productos en 0 en la página cargada.</p></div></td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><div><h2 class="card-title">Accesos rápidos</h2><p class="card-subtitle">Tareas frecuentes.</p></div></div>
        <div class="card-body" style="display:grid;gap:8px;">
          <a class="btn btn-secondary" routerLink="/pos" style="justify-content:flex-start;">Punto de venta</a>
          <a class="btn btn-secondary" routerLink="/catalog" style="justify-content:flex-start;">Productos</a>
          <a class="btn btn-secondary" routerLink="/purchases" style="justify-content:flex-start;">Compras</a>
          <a class="btn btn-secondary" routerLink="/customers" style="justify-content:flex-start;">Clientes / fiado</a>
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
  apiBase = this.auth.apiBase;
  get profile() { return getBusinessProfile(this.auth.businessType()); }

  sales: Sale[] = []; products: Product[] = []; sessions: CashSession[] = []; movements: Movement[] = [];
  salesCount = 0;
  loadingSales=false; loadingProducts=false; loadingCash=false; loadingMovements=false; error='';
  expenses:any[]=[]; payablesSummary:any[]=[]; customers:any[]=[]; loadingOwner=false;
  showSync=false;

  ngOnInit() { this.loadAll(); }
  private h() { return this.auth.headers(); }

  loadAll() { this.loadSales(); this.loadProducts(); this.loadCash(); this.loadMovements(); this.loadOwner(); }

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

  loadOwner() {
    this.loadingOwner = true;
    const company = this.auth.companyId();
    if (!company) { this.loadingOwner=false; return; }
    this.http.get<any>(`${this.apiBase}/expenses/?company=${company}`, this.h()).subscribe({ next: (r)=>{ this.expenses=(r.results??r); }, error:()=>{} });
    this.http.get<any>(`${this.apiBase}/supplier-payables/summary/?company=${company}`, this.h()).subscribe({ next:(r)=>{ this.payablesSummary=(r.results??r); }, error:()=>{} });
    this.http.get<any>(`${this.apiBase}/customers/?company=${company}`, this.h()).subscribe({ next:(r)=>{ this.customers=(r.results??r); this.loadingOwner=false; }, error:()=>{ this.loadingOwner=false; } });
  }

  expensesTotal() { return this.expenses.filter((e:any)=>e.status==='POSTED').reduce((s:number,e:any)=>s+Number(e.amount||0),0); }
  payablesBalanceTotal() { return this.payablesSummary.reduce((s:number,r:any)=>s+Number(r.balance||0),0); }
  receivablesTotal() { return this.customers.reduce((s:number,c:any)=>s+Number(c.balance||0),0); }

  salesLoadedTotal() { return this.sales.reduce((sum, s) => sum + Number(s.total || 0), 0); }
  outOfStock() { return this.products.filter(p => p.track_inventory && Number(p.stock_qty) <= 0); }
  openSessions() { return this.sessions.filter(s => s.status === 'OPEN').length; }
  fmtErr(e: any): string { return e?.error?.detail || e?.error?.message || e?.message || 'Error cargando datos.'; }
}
