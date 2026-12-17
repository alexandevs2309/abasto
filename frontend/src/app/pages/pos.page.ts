import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';

type Product = { id: string; name: string; sku: string; barcode: string; price: string; stock_qty: string; company: string };
type CartLine = { product: Product; quantity: number; discount_amount: number };
type Sale = { id: string; sale_number: string; status: string; total: string; created_at: string };

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
  <div class="page-header">
    <div>
      <h1 class="page-title">Punto de venta</h1>
      <p class="page-sub">Registra ventas, cobra y gestiona la sesión de caja.</p>
    </div>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
      <span class="badge" [class.badge-success]="cashSessionId" [class.badge-danger]="!cashSessionId">
        {{cashSessionId ? 'Caja abierta' : 'Caja cerrada'}}
      </span>
      <span class="kbd-hint" *ngIf="auth.branchId()">Sucursal activa</span>
    </div>
  </div>

  <div *ngIf="error" class="alert alert-error">{{error}}</div>
  <div *ngIf="notice" class="alert alert-success">{{notice}}</div>

  <div class="pos-grid">
    <div class="pos-col">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Sesión de caja</h2>
          <span class="badge" [class.badge-success]="cashSessionId" [class.badge-danger]="!cashSessionId">{{cashSessionId ? 'Abierta' : 'Cerrada'}}</span>
        </div>
        <div class="card-body">
          <div style="display:grid;gap:10px;margin-bottom:14px;">
            <div style="display:flex;justify-content:space-between;gap:8px;"><span class="muted">Sucursal</span><strong>{{branchName || '—'}}</strong></div>
            <div style="display:flex;justify-content:space-between;gap:8px;"><span class="muted">Terminal</span><strong>{{terminalName || '—'}}</strong></div>
            <div style="display:flex;justify-content:space-between;gap:8px;"><span class="muted">Caja</span><strong>{{cashRegisterName || '—'}}</strong></div>
          </div>
          <div *ngIf="cashSessionId" class="alert alert-success" style="margin-bottom:12px;">Sesión activa. Puedes registrar ventas.</div>
          <div class="field">
            <label class="label">Conteo de cierre</label>
            <input class="input" [(ngModel)]="countedAmount" type="number" min="0">
          </div>
          <button class="btn" (click)="closeCash()" [disabled]="!cashSessionId || loadingCash" style="width:100%;justify-content:center;">{{loadingCash ? 'Procesando...' : 'Cerrar caja'}}</button>
          <button class="btn btn-ghost" (click)="goSetup()" style="width:100%;justify-content:center;margin-top:8px;">Cambiar contexto</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Resumen</h2></div>
        <div class="card-body">
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;"><span class="muted">Artículos</span><strong>{{cart.length}}</strong></div>
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;"><span class="muted">Total</span><strong style="font-size:20px;">{{ total() | number:'1.2-2' }}</strong></div>
          <div style="display:flex;justify-content:space-between;margin-bottom:8px;"><span class="muted">Pagado</span><span>{{ paid() | number:'1.2-2' }}</span></div>
          <div style="display:flex;justify-content:space-between;"><span class="muted">Cambio</span><span>{{ change() | number:'1.2-2' }}</span></div>
          <p *ngIf="lastSale" class="muted" style="margin:12px 0 0;font-size:12px;">Última venta: {{lastSale.sale_number}}</p>
        </div>
      </div>
    </div>

    <div class="pos-col">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Productos</h2>
          <span class="muted" style="font-size:12px;">{{products.length}} resultados</span>
        </div>
        <div class="card-body">
          <div style="display:flex;gap:8px;margin-bottom:12px;">
            <input class="input" [(ngModel)]="search" placeholder="Buscar por nombre, SKU o código" (keyup.enter)="loadProducts()">
            <button class="btn" (click)="loadProducts()">Buscar</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>SKU</th><th>Producto</th><th>Precio</th><th>Stock</th><th></th></tr></thead>
              <tbody>
                <tr *ngFor="let p of products">
                  <td style="font-family:var(--mono);font-size:12px;">{{p.sku}}</td>
                  <td>{{p.name}}</td>
                  <td>{{p.price}}</td>
                  <td>{{p.stock_qty}}</td>
                  <td style="text-align:right;"><button class="btn" (click)="addToCart(p)">Agregar</button></td>
                </tr>
                <tr *ngIf="products.length===0"><td colspan="5" class="empty">Busca productos para agregarlos a la venta.</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card" id="carrito">
        <div class="card-header"><h2 class="card-title">Carrito</h2></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Producto</th><th>Cant.</th><th>Precio</th><th>Desc.</th><th>Subtotal</th><th></th></tr></thead>
            <tbody>
              <tr *ngFor="let l of cart; let i=index">
                <td>{{l.product.name}}</td>
                <td><input class="input" type="number" [(ngModel)]="l.quantity" min="1" style="width:80px;padding:6px 8px;"></td>
                <td>{{l.product.price}}</td>
                <td><input class="input" type="number" [(ngModel)]="l.discount_amount" min="0" style="width:90px;padding:6px 8px;"></td>
                <td>{{ ((+l.product.price * l.quantity) - (+l.discount_amount||0)) | number:'1.2-2' }}</td>
                <td><button class="btn btn-ghost" (click)="removeLine(i)">Quitar</button></td>
              </tr>
              <tr *ngIf="cart.length===0"><td colspan="6" class="empty">No hay productos en el carrito.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="pos-col">
      <div class="card" id="cobro">
        <div class="card-header"><h2 class="card-title">Cobro</h2></div>
        <div class="card-body">
          <div class="field">
            <label class="label">Efectivo</label>
            <input class="input" [(ngModel)]="cashPay" type="number" min="0">
          </div>
          <div class="field">
            <label class="label">Tarjeta</label>
            <input class="input" [(ngModel)]="cardPay" type="number" min="0">
          </div>
          <div class="field">
            <label class="label">Transferencia</label>
            <input class="input" [(ngModel)]="transferPay" type="number" min="0">
          </div>
          <div class="field">
            <label class="label">Crédito (fiado)</label>
            <input class="input" [(ngModel)]="creditPay" type="number" min="0">
          </div>
          <div class="field">
            <label class="label">Cliente (requerido para fiado)</label>
            <select class="input" [(ngModel)]="selectedCustomerId">
              <option value="">Sin cliente</option>
              <option *ngFor="let c of customers" [value]="c.id">{{c.name}} ({{c.phone || 's/tel'}}) - saldo: {{c.balance}}</option>
            </select>
          </div>
          <div style="padding:12px;background:var(--bg-subtle);border-radius:6px;margin-bottom:14px;">
            <div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span class="muted">Total a cobrar</span><strong>{{ total() | number:'1.2-2' }}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span class="muted">Cambio</span><strong>{{ change() | number:'1.2-2' }}</strong></div>
          </div>
          <button class="btn btn-primary" (click)="confirmSale()" [disabled]="submitting || !cashSessionId || cart.length===0" style="width:100%;justify-content:center;padding:12px;">
            {{submitting ? 'Procesando venta...' : 'Confirmar venta'}}
          </button>
          <p class="muted" style="font-size:12px;margin:10px 0 0;">La confirmación y los totales finales se validan en el servidor.</p>
          <div *ngIf="lastSale" style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <span class="badge badge-success">Venta {{lastSale.sale_number}}</span>
            <a class="btn" [routerLink]="['/sales', lastSale.id, 'ticket']">Imprimir ticket</a>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Ventas recientes</h2>
          <button class="btn btn-ghost" (click)="loadSales()">Actualizar</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Número</th><th>Estado</th><th>Total</th></tr></thead>
            <tbody>
              <tr *ngFor="let s of sales" (click)="viewSale(s.id)" style="cursor:pointer;">
                <td style="font-family:var(--mono);font-size:12px;">{{s.sale_number}}</td>
                <td><span class="badge" [class.badge-success]="s.status==='CONFIRMED'" [class.badge-danger]="s.status==='VOIDED'">{{s.status}}</span></td>
                <td>{{s.total}}</td>
              </tr>
              <tr *ngIf="sales.length===0"><td colspan="3" class="empty">No hay ventas registradas.</td></tr>
            </tbody>
          </table>
        </div>
        <div *ngIf="selectedSale" style="padding:14px 16px;border-top:1px solid var(--border);">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
            <div>
              <div class="label" style="margin-bottom:4px;">Detalle de venta</div>
              <div style="font-weight:600;">{{selectedSale.sale_number || selectedSale.id}}</div>
            </div>
            <span class="badge" [class.badge-success]="selectedSale.status==='CONFIRMED'" [class.badge-danger]="selectedSale.status==='VOIDED'">{{selectedSale.status}}</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:13px;margin-bottom:10px;">
            <div><span class="muted">Fecha:</span> {{selectedSale.created_at | date:'short'}}</div>
            <div><span class="muted">Total:</span> <strong>{{selectedSale.total}}</strong></div>
            <div *ngIf="selectedSale.subtotal"><span class="muted">Subtotal:</span> {{selectedSale.subtotal}}</div>
            <div *ngIf="selectedSale.discount_total"><span class="muted">Descuento:</span> {{selectedSale.discount_total}}</div>
            <div *ngIf="selectedSale.tax_total"><span class="muted">Impuesto:</span> {{selectedSale.tax_total}}</div>
            <div *ngIf="selectedSale.amount_paid"><span class="muted">Pagado:</span> {{selectedSale.amount_paid}}</div>
          </div>
          <div *ngIf="selectedSale.lines?.length" style="margin-bottom:10px;">
            <div class="label" style="margin-bottom:6px;">Productos</div>
            <div *ngFor="let l of selectedSale.lines" style="display:flex;justify-content:space-between;gap:8px;font-size:12px;padding:4px 0;border-bottom:1px solid var(--border);">
              <span>{{l.product_name || l.sku || 'Producto'}} x {{l.quantity}}</span>
              <span>{{l.line_total || l.total}}</span>
            </div>
          </div>
          <div *ngIf="selectedSale.payments?.length">
            <div class="label" style="margin-bottom:6px;">Pagos</div>
            <div *ngFor="let p of selectedSale.payments" style="display:flex;justify-content:space-between;gap:8px;font-size:12px;padding:4px 0;">
              <span>{{p.method}}</span>
              <span>{{p.amount}}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <div class="mobile-pos-bar">
    <div>
      <div style="font-size:12px;color:var(--text-muted);">Carrito</div>
      <strong>{{cart.length}} art. · {{ total() | number:'1.2-2' }}</strong>
    </div>
    <div style="display:flex;gap:8px;">
      <button class="btn" (click)="scrollTo('carrito')">Carrito</button>
      <button class="btn btn-primary" (click)="scrollTo('cobro')">Cobrar</button>
    </div>
  </div>
  `,
})
export class PosPage implements OnInit {
  auth = inject(AuthService);
  private http = inject(HttpClient);
  private router = inject(Router);
  apiBase = this.auth.apiBase;
  error=''; notice='';
  terminalId=''; cashRegisterId=''; cashSessionId='';
  terminalName=''; cashRegisterName=''; branchName='';
  openingAmount=1000; countedAmount=0; search=''; products:Product[]=[]; cart:CartLine[]=[]; sales:Sale[]=[]; selectedSale:any=null;
  cashPay=0; cardPay=0; transferPay=0; creditPay=0; submitting=false; loadingCash=false; lastSale:any=null;
  customers:any[]=[]; selectedCustomerId='';

  ngOnInit() { this.applyContext(); this.bootstrap(); }
  private h() { return this.auth.headers(); }
  total() { return this.cart.reduce((s,l)=> s + ((+l.product.price*l.quantity) - (+l.discount_amount||0)), 0); }
  paid() { return (+this.cashPay||0)+(+this.cardPay||0)+(+this.transferPay||0)+(+this.creditPay||0); }
  change() { return Math.max(0, (+this.cashPay||0) - Math.max(0, this.total() - (+this.cardPay||0) - (+this.transferPay||0) - (+this.creditPay||0))); }

  applyContext() {
    this.terminalId = this.auth.terminalId();
    this.cashRegisterId = this.auth.cashRegisterId();
    this.cashSessionId = this.auth.cashSessionId();
    this.terminalName = this.auth.terminalName();
    this.cashRegisterName = this.auth.cashRegisterName();
    const m = this.auth.me()?.memberships.find(x => x.company_id === this.auth.companyId());
    this.branchName = m?.branch_id === this.auth.branchId() ? (m.company_name ? '' : '') : '';
    // resolve branch name from API lazily
    if (this.auth.branchId()) {
      this.http.get<any>(`${this.apiBase}/branches/`, this.h()).subscribe({ next: (r) => {
        const b = (r.results ?? r).find((x:any)=>x.id===this.auth.branchId());
        if (b) this.branchName = b.name;
      }, error: () => {} });
    }
    if (!this.cashSessionId || !this.cashRegisterId) { this.router.navigateByUrl('/setup'); }
  }

  goSetup() { this.router.navigateByUrl('/setup'); }
  logout() { this.auth.logout(); this.router.navigateByUrl('/login'); }
  bootstrap() { if (this.auth.companyId()) { this.loadProducts(); this.loadSales(); } }

  loadProducts() {
    this.error=''; const q = this.search ? `?search=${encodeURIComponent(this.search)}` : '';
    this.http.get<any>(`${this.apiBase}/products/${q}`, this.h()).subscribe({next:(r)=>this.products=r.results??r, error:(e)=>this.error=this.fmtErr(e)});
  }
  addToCart(p:Product) {
    const ex = this.cart.find(l=>l.product.id===p.id);
    if (ex) ex.quantity += 1; else this.cart.push({product:p, quantity:1, discount_amount:0});
    if (!this.cashPay && !this.cardPay && !this.transferPay) this.cashPay = this.total();
  }
  removeLine(i:number){ this.cart.splice(i,1); }

  confirmSale() {
    if (this.submitting || !this.cashSessionId || this.cart.length===0) return;
    const payments:any[] = [];
    if (+this.cashPay>0) payments.push({method:'CASH', amount:+this.cashPay});
    if (+this.cardPay>0) payments.push({method:'CARD', amount:+this.cardPay});
    if (+this.transferPay>0) payments.push({method:'TRANSFER', amount:+this.transferPay});
    if (+this.creditPay>0) payments.push({method:'CREDIT', amount:+this.creditPay});
    const payload = {
      company: this.auth.companyId(), branch: this.auth.branchId(), cash_session: this.cashSessionId,
      lines: this.cart.map(l=>({product:l.product.id, quantity:l.quantity, discount_amount:+l.discount_amount||0})),
      payments, idempotency_key: crypto.randomUUID(), source: 'POS'
    };
    this.submitting=true; this.error=''; this.notice='';
    this.http.post<any>(`${this.apiBase}/sales/confirm/`, payload, this.h()).subscribe({
      next:(s)=>{ this.submitting=false; this.lastSale=s; this.notice=`Venta ${s.sale_number} confirmada.`; this.cart=[]; this.cashPay=0; this.cardPay=0; this.transferPay=0; this.loadProducts(); this.loadSales(); },
      error:(e)=>{ this.submitting=false; this.error=this.fmtErr(e); }
    });
  }

  loadSales() { this.http.get<any>(`${this.apiBase}/sales/`, this.h()).subscribe({next:(r)=>this.sales=r.results??r, error:(e)=>this.error=this.fmtErr(e)}); }
  viewSale(id:string) { this.http.get<any>(`${this.apiBase}/sales/${id}/`, this.h()).subscribe({next:(s)=>this.selectedSale=s, error:(e)=>this.error=this.fmtErr(e)}); }

  closeCash() {
    if (!this.cashSessionId || this.loadingCash) return;
    this.loadingCash=true; this.error=''; this.notice='';
    this.http.post<any>(`${this.apiBase}/cash-sessions/${this.cashSessionId}/close/`, {counted_amount:+this.countedAmount}, this.h()).subscribe({
      next:()=>{ this.loadingCash=false; this.notice='Caja cerrada.'; this.auth.setOperationalContext({cashSessionId:''}); this.cashSessionId=''; this.router.navigateByUrl('/setup'); },
      error:(e)=>{ this.loadingCash=false; this.error=this.fmtErr(e); }
    });
  }

  scrollTo(id: string) { const el = document.getElementById(id); if (el) el.scrollIntoView({behavior:'smooth', block:'start'}); }

  private fmtErr(e:any): string {
    if (e?.status === 401) { this.auth.logout(); this.router.navigateByUrl('/login'); return 'Sesión expirada.'; }
    const err = e?.error;
    if (!err) return `Error de red o servidor (${e?.status || 'sin estado'}).`;
    if (typeof err === 'string') return err;
    if (err.detail) return String(err.detail);
    const parts: string[] = [];
    for (const k of Object.keys(err)) {
      const v = err[k];
      parts.push(`${k}: ${Array.isArray(v) ? v.join(', ') : (typeof v === 'object' ? JSON.stringify(v) : v)}`);
    }
    return parts.join(' | ') || 'Error de validación.';
  }
}
