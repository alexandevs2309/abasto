import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { getBusinessProfile } from '../services/business-profile';

type SaleLine = { id:string; product:string; sku:string; product_name:string; quantity:string; unit_price:string; discount_amount:string; tax_amount:string; line_total:string; };
type Payment = { id:string; method:string; amount:string; reference:string; status:string; };
type Sale = { id:string; sale_number:string; status:string; total:string; subtotal:string; discount_total:string; tax_total:string; amount_paid:string; change_amount:string; created_at:string; notes:string; lines:SaleLine[]; payments:Payment[]; };

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
  <div class="page-header">
    <div>
      <p class="eyebrow">Ventas · {{profile.label}}</p>
      <h1 class="page-title">Ventas</h1>
      <p class="page-sub">{{profile.salesSubtitle}}</p>
    </div>
    <div class="cluster">
      <a class="btn btn-primary" routerLink="/pos">Ir al POS</a>
      <button class="btn" (click)="loadSales()">Actualizar</button>
    </div>
  </div>

  <div *ngIf="error" class="alert alert-error">{{error}}</div>
  <div *ngIf="notice" class="alert alert-success">{{notice}}</div>

  <div class="inventory-grid">
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Historial de ventas</h2>
        <span class="muted" style="font-size:12px;">{{count}} registros</span>
      </div>
      <div class="card-body movement-filters" [style.grid-template-columns]="profile.salesMode==='simple' ? '2fr 1fr auto' : ''">
        <div class="field" style="margin:0;"><label class="label">Buscar</label><input class="input" [(ngModel)]="search" [placeholder]="profile.salesMode==='simple' ? 'Número de venta...' : 'Número/nota'" (keyup.enter)="applyFilters()"></div>
        <div class="field" style="margin:0;"><label class="label">Estado</label><select class="input" [(ngModel)]="statusFilter"><option value="">Todos</option><option value="CONFIRMED">Confirmada</option><option value="VOIDED">Anulada</option></select></div>
        <div class="field" style="margin:0;" *ngIf="profile.salesMode!=='simple'"><label class="label">Desde</label><input class="input" type="date" [(ngModel)]="dateFrom"></div>
        <div class="field" style="margin:0;" *ngIf="profile.salesMode!=='simple'"><label class="label">Hasta</label><input class="input" type="date" [(ngModel)]="dateTo"></div>
        <div *ngIf="profile.salesMode==='simple'" style="display:flex;align-items:end;"><button class="btn btn-primary" (click)="applyFilters()">Buscar</button></div>
      </div>
      <div class="card-body" style="padding-top:0;display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn" *ngIf="profile.salesMode!=='simple'" (click)="applyFilters()">Filtrar</button>
        <button class="btn" (click)="clearFilters()">Limpiar</button>
        <button class="btn btn-ghost btn-sm" *ngIf="profile.salesMode==='simple'" (click)="showAdvanced=!showAdvanced">{{showAdvanced ? 'Ocultar filtros' : 'Más filtros'}}</button>
      </div>
      <div class="card-body" *ngIf="profile.salesMode==='simple' && showAdvanced" style="padding-top:0;">
        <div class="movement-filters" style="grid-template-columns:1fr 1fr;">
          <div class="field" style="margin:0;"><label class="label">Desde</label><input class="input" type="date" [(ngModel)]="dateFrom"></div>
          <div class="field" style="margin:0;"><label class="label">Hasta</label><input class="input" type="date" [(ngModel)]="dateTo"></div>
        </div>
      </div>
      <div class="card-body" *ngIf="loading">Cargando ventas...</div>
      <div class="card-body" *ngIf="loading">Cargando ventas...</div>
      <div *ngIf="!loading && profile.variant==='large'" style="padding:12px;display:grid;gap:10px;">
        <div *ngFor="let s of sales" (click)="selectSale(s.id)" style="cursor:pointer;border:1px solid var(--border);border-radius:14px;padding:14px;background:var(--surface);display:flex;justify-content:space-between;gap:12px;align-items:center;">
          <div>
            <div style="font-size:20px;font-weight:800;">{{s.sale_number}}</div>
            <div class="muted" style="font-size:12px;">{{s.created_at | date:'dd/MM, h:mm a'}}</div>
            <span class="badge" [class.badge-success]="s.status==='CONFIRMED'" [class.badge-danger]="s.status==='VOIDED'">{{s.status==='CONFIRMED' ? 'Confirmada' : s.status}}</span>
          </div>
          <div style="text-align:right;">
            <div style="font-size:28px;font-weight:900;color:var(--primary);">RD$ {{s.total}}</div>
            <button class="btn btn-primary btn-sm" (click)="selectSale(s.id); $event.stopPropagation()">Ver detalle</button>
          </div>
        </div>
        <div *ngIf="sales.length===0" class="empty">No hay ventas registradas.</div>
      </div>
      <div class="table-wrap" *ngIf="!loading && profile.variant!=='large'">
        <table [style.font-size.px]="profile.salesMode==='dense' ? 12 : 13">
          <thead><tr><th>Número</th><th>Fecha</th><th>Estado</th><th>Total</th><th></th></tr></thead>
          <tbody>
            <tr *ngFor="let s of sales" (click)="selectSale(s.id)" style="cursor:pointer;">
              <td style="font-family:var(--mono);font-size:12px;">{{s.sale_number}}</td>
              <td style="font-size:12px;">{{s.created_at | date:(profile.salesMode==='simple' ? 'dd/MM, h:mm a' : 'short')}}</td>
              <td><span class="badge" [class.badge-success]="s.status==='CONFIRMED'" [class.badge-danger]="s.status==='VOIDED'">{{s.status==='CONFIRMED' ? 'Confirmada' : (s.status==='VOIDED' ? 'Anulada' : s.status)}}</span></td>
              <td [style.font-weight]="profile.salesMode==='simple' ? '800' : '600'" [style.font-size.px]="profile.salesMode==='simple' ? 16 : null">{{s.total}}</td>
              <td><button class="btn btn-sm" (click)="selectSale(s.id); $event.stopPropagation()">Ver</button></td>
            </tr>
            <tr *ngIf="sales.length===0"><td colspan="5" class="empty">No hay ventas registradas.</td></tr>
          </tbody>
        </table>
      </div>
      <div class="card-body" style="display:flex;justify-content:space-between;align-items:center;gap:8px;"><span class="muted" style="font-size:12px;">Página {{page}}</span><div style="display:flex;gap:8px;"><button class="btn" (click)="prevPage()" [disabled]="!prevUrl">Anterior</button><button class="btn" (click)="nextPage()" [disabled]="!nextUrl">Siguiente</button></div></div>
    </div>

    <div style="display:grid;gap:16px;">
      <div class="card">
        <div class="card-header" style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
          <h2 class="card-title">Detalle de venta</h2>
          <a *ngIf="selected" class="btn" [routerLink]="['/sales', selected.id, 'ticket']">Ticket</a>
        </div>
        <div class="card-body muted" *ngIf="!selected">Selecciona una venta.</div>
        <div class="card-body" *ngIf="selected">
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:10px;">
            <div>
              <div class="label">Número</div>
              <strong>{{selected.sale_number}}</strong>
            </div>
            <span class="badge" [class.badge-success]="selected.status==='CONFIRMED'" [class.badge-danger]="selected.status==='VOIDED'">{{selected.status}}</span>
          </div>
          <div style="display:grid;gap:6px;font-size:13px;margin-bottom:12px;">
            <div><span class="muted">Fecha:</span> {{selected.created_at | date:'short'}}</div>
            <div><span class="muted">Subtotal:</span> {{selected.subtotal}}</div>
            <div><span class="muted">Descuento:</span> {{selected.discount_total}}</div>
            <div><span class="muted">Impuesto:</span> {{selected.tax_total}}</div>
            <div><span class="muted">Total:</span> <strong>{{selected.total}}</strong></div>
            <div><span class="muted">Pagado:</span> {{selected.amount_paid}}</div>
            <div><span class="muted">Cambio:</span> {{selected.change_amount}}</div>
          </div>

          <div class="label" style="margin-bottom:6px;">Líneas</div>
          <div *ngFor="let l of selected.lines" style="padding:6px 0;border-bottom:1px solid var(--border);font-size:12px;">
            <div style="display:flex;justify-content:space-between;gap:8px;"><span>{{l.product_name || l.sku}} x {{l.quantity}}</span><strong>{{l.line_total}}</strong></div>
            <div class="muted">{{l.sku}} · Precio {{l.unit_price}}</div>
          </div>

          <div class="label" style="margin:10px 0 6px;">Pagos</div>
          <div *ngFor="let p of selected.payments" style="display:flex;justify-content:space-between;gap:8px;font-size:12px;padding:4px 0;">
            <span>{{p.method}} <span class="muted">({{p.status}})</span></span>
            <span>{{p.amount}}</span>
          </div>
          <div *ngIf="selected.notes" style="margin-top:10px;font-size:12px;"><span class="muted">Notas:</span> {{selected.notes}}</div>
        </div>
      </div>

      <div *ngIf="selected && profile.salesMode==='simple'" class="card">
        <div class="card-body" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div>
            <strong>Acciones avanzadas</strong>
            <div class="muted" style="font-size:12px;">Anulación y devolución (requieren motivo).</div>
          </div>
          <button class="btn" (click)="showAdvancedActions=!showAdvancedActions">{{showAdvancedActions ? 'Ocultar' : 'Mostrar'}}</button>
        </div>
      </div>

      <div class="card" *ngIf="selected && (profile.salesMode!=='simple' || showAdvancedActions)">
        <div class="card-header"><h2 class="card-title">Anulación</h2></div>
        <div class="card-body">
          <p class="muted" style="font-size:12px;margin-top:0;">Solo ventas confirmadas. Requiere motivo. (Permiso admin/owner en backend).</p>
          <div class="field">
            <label class="label">Motivo</label>
            <input class="input" [(ngModel)]="voidReason" placeholder="Motivo de anulación">
          </div>
          <div *ngIf="voidError" class="alert alert-error">{{voidError}}</div>
          <div *ngIf="voidNotice" class="alert alert-success">{{voidNotice}}</div>
          <button class="btn" (click)="voidSale()" [disabled]="savingVoid || selected.status!=='CONFIRMED'">{{savingVoid ? 'Procesando...' : 'Anular venta'}}</button>
        </div>
      </div>

      <div class="card" *ngIf="selected && (profile.salesMode!=='simple' || showAdvancedActions)">
        <div class="card-header"><h2 class="card-title">Devolución</h2></div>
        <div class="card-body">
          <p class="muted" style="font-size:12px;margin-top:0;">Devuelve cantidades por línea. El backend valida límites y stock/caja.</p>
          <div *ngFor="let r of returnLines" style="display:grid;grid-template-columns:1fr 100px;gap:8px;align-items:end;margin-bottom:8px;">
            <div style="font-size:12px;"><strong>{{r.name}}</strong><div class="muted">Vendido: {{r.max}}</div></div>
            <input class="input" type="number" min="0" [max]="r.max" step="0.001" [(ngModel)]="r.qty">
          </div>
          <div class="field">
            <label class="label">Motivo</label>
            <input class="input" [(ngModel)]="returnReason" placeholder="Motivo de devolución">
          </div>
          <div class="field">
            <label class="label">Método de reembolso</label>
            <select class="input" [(ngModel)]="refundMethod">
              <option value="CASH">Efectivo</option>
              <option value="CARD">Tarjeta</option>
              <option value="TRANSFER">Transferencia</option>
              <option value="OTHER">Otro</option>
            </select>
          </div>
          <div *ngIf="returnError" class="alert alert-error">{{returnError}}</div>
          <div *ngIf="returnNotice" class="alert alert-success">{{returnNotice}}</div>
          <button class="btn btn-primary" (click)="submitReturn()" [disabled]="savingReturn || selected.status!=='CONFIRMED'">{{savingReturn ? 'Procesando...' : 'Registrar devolución'}}</button>
        </div>
      </div>
    </div>
  </div>
  `,
})
export class SalesPage implements OnInit {
  auth = inject(AuthService);
  private http = inject(HttpClient);
  private router = inject(Router);
  apiBase = this.auth.apiBase;
  profile = getBusinessProfile(this.auth.businessType());
  showAdvanced = false;
  showAdvancedActions = false;

  sales: Sale[] = [];
  selected: Sale | null = null;
  loading = false;
  error = '';
  notice = '';
  search=''; statusFilter=''; dateFrom=''; dateTo=''; page=1; count=0; nextUrl:string|null=null; prevUrl:string|null=null;
  voidReason = '';
  savingVoid = false;
  voidError = '';
  voidNotice = '';
  returnLines: { sale_line: string; name: string; max: string; qty: number }[] = [];
  returnReason = '';
  refundMethod = 'CASH';
  savingReturn = false;
  returnError = '';
  returnNotice = '';

  ngOnInit() { this.loadSales(); }
  private h() { return this.auth.headers(); }

  loadSales(url?: string) {
    this.loading = true; this.error = '';
    let endpoint = url;
    if (!endpoint) {
      const params = new URLSearchParams();
      params.set('page', String(this.page));
      if (this.search) params.set('search', this.search);
      if (this.statusFilter) params.set('status', this.statusFilter);
      if (this.dateFrom) params.set('date_from', this.dateFrom);
      if (this.dateTo) params.set('date_to', this.dateTo);
      endpoint = `${this.apiBase}/sales/?${params.toString()}`;
    }
    this.http.get<any>(endpoint, this.h()).subscribe({
      next: (r) => { this.sales = r.results ?? r; this.count=r.count??this.sales.length; this.nextUrl=r.next??null; this.prevUrl=r.previous??null; this.loading = false; },
      error: (e) => { this.loading = false; this.error = this.fmtErr(e); }
    });
  }
  applyFilters(){ this.page=1; this.loadSales(); }
  clearFilters(){ this.search=''; this.statusFilter=''; this.dateFrom=''; this.dateTo=''; this.page=1; this.loadSales(); }
  nextPage(){ if(this.nextUrl){ this.page++; this.loadSales(this.nextUrl);} }
  prevPage(){ if(this.prevUrl){ this.page=Math.max(1,this.page-1); this.loadSales(this.prevUrl);} }

  selectSale(id: string) {
    this.voidError=''; this.voidNotice=''; this.returnError=''; this.returnNotice='';
    this.http.get<Sale>(`${this.apiBase}/sales/${id}/`, this.h()).subscribe({
      next: (s) => {
        this.selected = s;
        this.returnLines = (s.lines || []).map(l => ({ sale_line: l.id, name: `${l.product_name || l.sku} (${l.sku})`, max: l.quantity, qty: 0 }));
      },
      error: (e) => { this.error = this.fmtErr(e); }
    });
  }

  voidSale() {
    if (!this.selected || this.savingVoid) return;
    if (!this.voidReason.trim()) { this.voidError = 'El motivo es obligatorio.'; return; }
    this.savingVoid = true; this.voidError=''; this.voidNotice='';
    this.http.post<any>(`${this.apiBase}/sales/${this.selected.id}/void/`, { reason: this.voidReason, idempotency_key: crypto.randomUUID() }, this.h()).subscribe({
      next: () => { this.savingVoid=false; this.voidNotice='Venta anulada.'; this.voidReason=''; this.loadSales(); this.selectSale(this.selected!.id); },
      error: (e) => { this.savingVoid=false; this.voidError=this.fmtErr(e); }
    });
  }

  submitReturn() {
    if (!this.selected || this.savingReturn) return;
    const lines = this.returnLines.filter(l => Number(l.qty) > 0).map(l => ({ sale_line: l.sale_line, quantity: String(l.qty) }));
    if (lines.length === 0) { this.returnError = 'Indica al menos una cantidad a devolver.'; return; }
    if (!this.returnReason.trim()) { this.returnError = 'El motivo es obligatorio.'; return; }
    this.savingReturn = true; this.returnError=''; this.returnNotice='';
    this.http.post<any>(`${this.apiBase}/sales/${this.selected.id}/returns/`, {
      idempotency_key: crypto.randomUUID(), reason: this.returnReason, refund_method: this.refundMethod, lines
    }, this.h()).subscribe({
      next: (r) => { this.savingReturn=false; this.returnNotice=`Devolución registrada. Reembolso: ${r.total_refund ?? ''}`; this.returnReason=''; this.loadSales(); this.selectSale(this.selected!.id); },
      error: (e) => { this.savingReturn=false; this.returnError=this.fmtErr(e); }
    });
  }

  private fmtErr(e: any): string {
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
