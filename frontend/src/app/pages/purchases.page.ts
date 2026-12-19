import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../services/auth.service';

type Line = { product: string; product_name?: string; qty_ordered: string; unit_cost: string; qty_received?: string; id?: string };

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="page-header">
    <div>
      <h1 class="page-title">Compras</h1>
      <p class="page-subtitle">Registra compras a proveedores y recibe mercancía para actualizar inventario.</p>
    </div>
    <div class="page-actions" *ngIf="auth.hasCapability('manage_purchases')">
      <button class="btn btn-primary" (click)="openNew()">+ Nueva orden</button>
    </div>
  </div>

  <div class="stat-row" style="margin-bottom:14px;">
    <div class="stat-pill"><div class="k">Borradores</div><div class="v">{{countBy('DRAFT')}}</div></div>
    <div class="stat-pill"><div class="k">Confirmadas</div><div class="v">{{countBy('CONFIRMED')}}</div></div>
    <div class="stat-pill"><div class="k">Parciales</div><div class="v">{{countBy('PARTIALLY_RECEIVED')}}</div></div>
    <div class="stat-pill"><div class="k">Recibidas</div><div class="v">{{countBy('RECEIVED')}}</div></div>
  </div>

  <div class="card">
    <div class="card-header" style="gap:12px;flex-wrap:wrap;">
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <select class="input" style="max-width:220px;" [(ngModel)]="statusFilter" (change)="load()">
          <option value="">Todos los estados</option>
          <option value="DRAFT">Borrador</option>
          <option value="CONFIRMED">Confirmada</option>
          <option value="PARTIALLY_RECEIVED">Parcial</option>
          <option value="RECEIVED">Recibida</option>
          <option value="CANCELLED">Cancelada</option>
        </select>
      </div>
      <div class="muted" style="font-size:12px;">{{orders().length}} orden(es)</div>
    </div>
    <div class="table-wrap" *ngIf="!loading(); else loadingTpl">
      <table class="table" *ngIf="orders().length; else emptyTpl">
        <thead><tr><th>Orden</th><th>Proveedor</th><th>Estado</th><th>Total</th><th>Fecha</th><th style="width:90px;"></th></tr></thead>
        <tbody>
          <tr *ngFor="let o of orders()">
            <td><strong>{{o.order_number}}</strong><div class="muted" style="font-size:12px;">{{o.branch_name}}</div></td>
            <td>{{o.supplier_name}}</td>
            <td><span class="badge" [class.badge-muted]="o.status==='DRAFT'" [class.badge-info]="o.status==='CONFIRMED'" [class.badge-warn]="o.status==='PARTIALLY_RECEIVED'" [class.badge-success]="o.status==='RECEIVED'" [class.badge-danger]="o.status==='CANCELLED'">{{statusLabel(o.status)}}</span></td>
            <td><strong>RD$ {{o.total}}</strong></td>
            <td>{{o.created_at | date:'dd/MM/yyyy, h:mm a'}}</td>
            <td style="text-align:right;"><button class="btn btn-ghost btn-sm" (click)="openDetail(o)">Ver</button></td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
  <ng-template #loadingTpl><div class="card-body muted" style="padding:28px;">Cargando órdenes...</div></ng-template>
  <ng-template #emptyTpl><div class="card-body"><div class="empty-state"><div style="font-size:28px;margin-bottom:8px;">📦</div><div class="empty-title">Sin órdenes de compra</div><div class="muted" style="margin-bottom:12px;">Crea una orden para reponer inventario con trazabilidad y control de recepción.</div><button class="btn btn-primary btn-sm" *ngIf="auth.hasCapability('manage_purchases')" (click)="openNew()">Crear orden</button></div></div></ng-template>

  <!-- Create -->
  <div class="modal-backdrop" *ngIf="showCreate()" (click)="closeCreate()">
    <div class="modal modal-lg" (click)="$event.stopPropagation()">
      <div class="modal-header"><div><h3 style="margin:0;">Nueva orden de compra</h3><p class="muted" style="margin:4px 0 0;font-size:12px;">La orden no mueve inventario hasta confirmar la recepción.</p></div><button class="btn btn-ghost btn-sm" (click)="closeCreate()">✕</button></div>
      <div class="modal-body">
        <div class="form-grid-3">
          <label class="field"><span>Sucursal *</span><select class="input" [(ngModel)]="form.branch"><option value="">Selecciona</option><option *ngFor="let b of branches()" [value]="b.id">{{b.name}}</option></select></label>
          <label class="field"><span>Proveedor *</span><select class="input" [(ngModel)]="form.supplier"><option value="">Selecciona</option><option *ngFor="let s of suppliers()" [value]="s.id">{{s.name}}</option></select></label>
          <label class="field"><span>Fecha esperada</span><input class="input" type="date" [(ngModel)]="form.expected_date" /></label>
        </div>

        <div style="margin-top:14px;padding:14px;border:1px solid var(--line,#e5e7eb);border-radius:14px;background:var(--surface-alt,#fafafa);">
          <div style="font-weight:600;margin-bottom:10px;font-size:13px;">Agregar producto</div>
          <div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap;">
            <label class="field" style="flex:2;min-width:220px;margin:0;"><span>Producto</span><select class="input" [(ngModel)]="lineDraft.product" (change)="onProductPick()"><option value="">Selecciona producto</option><option *ngFor="let p of products()" [value]="p.id">{{p.name}} ({{p.sku}})</option></select></label>
            <label class="field" style="width:140px;margin:0;"><span>Cantidad</span><input class="input" type="number" min="0.001" step="0.001" [(ngModel)]="lineDraft.qty_ordered" /></label>
            <label class="field" style="width:160px;margin:0;"><span>Costo unitario</span><input class="input" type="number" min="0" step="0.01" [(ngModel)]="lineDraft.unit_cost" /></label>
            <button class="btn btn-secondary" (click)="addLine()">Agregar</button>
          </div>
        </div>

        <div class="table-wrap" style="margin-top:12px;">
          <table class="table" *ngIf="form.lines.length; else noLines">
            <thead><tr><th>Producto</th><th>Cantidad</th><th>Costo</th><th>Total</th><th style="width:70px;"></th></tr></thead>
            <tbody>
              <tr *ngFor="let l of form.lines; let i=index">
                <td>{{productName(l.product)}}</td>
                <td>{{l.qty_ordered}}</td>
                <td>RD$ {{l.unit_cost}}</td>
                <td><strong>RD$ {{lineTotal(l)}}</strong></td>
                <td style="text-align:right;"><button class="btn btn-ghost btn-sm" (click)="form.lines.splice(i,1)">Quitar</button></td>
              </tr>
            </tbody>
          </table>
          <ng-template #noLines><div class="muted" style="padding:16px 0;font-size:13px;">Agrega al menos un producto a la orden.</div></ng-template>
        </div>
        <label class="field" style="margin-top:10px;"><span>Notas</span><textarea class="input" rows="2" [(ngModel)]="form.notes" placeholder="Referencia, condiciones, observaciones..."></textarea></label>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding-top:12px;border-top:1px solid var(--line,#e5e7eb);">
          <div class="muted" style="font-size:13px;">{{form.lines.length}} línea(s)</div>
          <div style="text-align:right;"><div class="muted" style="font-size:12px;">Total estimado</div><div style="font-size:22px;font-weight:800;">RD$ {{orderTotal()}}</div></div>
        </div>
        <div *ngIf="error()" class="alert alert-error" style="margin-top:10px;">{{error()}}</div>
      </div>
      <div class="modal-footer" style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-ghost" (click)="closeCreate()" [disabled]="saving()">Cancelar</button>
        <button class="btn btn-primary" [disabled]="saving() || !form.lines.length" (click)="saveOrder()">{{saving() ? 'Guardando...' : 'Crear orden'}}</button>
      </div>
    </div>
  </div>

  <!-- Detail / Receive -->
  <div class="modal-backdrop" *ngIf="selected()" (click)="closeDetail()">
    <div class="modal modal-lg" (click)="$event.stopPropagation()">
      <div class="modal-header">
        <div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;"><h3 style="margin:0;">{{selected().order_number}}</h3><span class="badge" [class.badge-muted]="selected().status==='DRAFT'" [class.badge-info]="selected().status==='CONFIRMED'" [class.badge-warn]="selected().status==='PARTIALLY_RECEIVED'" [class.badge-success]="selected().status==='RECEIVED'" [class.badge-danger]="selected().status==='CANCELLED'">{{statusLabel(selected().status)}}</span></div>
          <p class="muted" style="margin:4px 0 0;font-size:12px;">{{selected().supplier_name}} · {{selected().branch_name}} · Total RD$ {{selected().total}}</p>
        </div>
        <button class="btn btn-ghost btn-sm" (click)="closeDetail()">✕</button>
      </div>
      <div class="modal-body">
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Producto</th><th>Ordenado</th><th>Recibido</th><th>Pendiente</th><th>Costo</th><th *ngIf="canReceive()" style="width:150px;">Recibir ahora</th></tr></thead>
            <tbody>
              <tr *ngFor="let l of selected().lines">
                <td><strong>{{l.product_name}}</strong><div class="muted" style="font-size:11px;">{{l.product_sku}}</div></td>
                <td>{{l.qty_ordered}}</td>
                <td>{{l.qty_received}}</td>
                <td><span [style.color]="pendingNum(l) > 0 ? '#b45309' : '#16a34a'" style="font-weight:600;">{{pending(l)}}</span></td>
                <td>RD$ {{l.unit_cost}}</td>
                <td *ngIf="canReceive()">
                  <input class="input" type="number" min="0" [max]="pending(l)" step="0.001" style="width:130px;" [(ngModel)]="receiveQty[l.id]" [disabled]="pendingNum(l) <= 0" placeholder="0.000" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div *ngIf="canReceive()" class="muted" style="margin-top:10px;font-size:12px;">Ingresa solo las cantidades recibidas en esta entrega. La recepción actualiza inventario y costo de forma transaccional.</div>
        <div *ngIf="detailError()" class="alert alert-error" style="margin-top:10px;">{{detailError()}}</div>
      </div>
      <div class="modal-footer" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-secondary" *ngIf="selected().status==='DRAFT' && auth.hasCapability('manage_purchases')" (click)="confirmSelected()" [disabled]="saving()">Confirmar orden</button>
          <button class="btn btn-ghost" *ngIf="(selected().status==='DRAFT' || selected().status==='CONFIRMED') && auth.hasCapability('manage_purchases')" (click)="cancelSelected()" [disabled]="saving()">Cancelar orden</button>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-ghost" (click)="closeDetail()" [disabled]="saving()">Cerrar</button>
          <button class="btn btn-primary" *ngIf="canReceive() && auth.hasCapability('manage_purchases')" (click)="receiveSelected()" [disabled]="saving()">{{saving() ? 'Procesando...' : 'Recibir mercancía'}}</button>
        </div>
      </div>
    </div>
  </div>
  `
})
export class PurchasesPage {
  auth = inject(AuthService);
  private http = inject(HttpClient);
  orders = signal<any[]>([]);
  suppliers = signal<any[]>([]);
  branches = signal<any[]>([]);
  products = signal<any[]>([]);
  loading = signal(false);
  showCreate = signal(false);
  saving = signal(false);
  error = signal('');
  detailError = signal('');
  selected = signal<any | null>(null);
  statusFilter = '';
  form: any = { branch:'', supplier:'', expected_date:'', notes:'', lines:[] as Line[] };
  lineDraft: any = { product:'', qty_ordered:'1', unit_cost:'' };
  receiveQty: Record<string, string> = {};

  ngOnInit() { this.load(); this.loadRefs(); }

  countBy(status: string) { return this.orders().filter(o => o.status === status).length; }
  load() {
    this.loading.set(true);
    const params: any = { company: this.auth.companyId() };
    if (this.statusFilter) params.status = this.statusFilter;
    this.http.get<any>(`${this.auth.apiBase}/purchase-orders/`, { ...this.auth.headers(), params }).subscribe({
      next: r => { this.orders.set(r.results || r || []); this.loading.set(false); },
      error: () => this.loading.set(false)
    });
  }
  loadRefs() {
    const params = { company: this.auth.companyId() };
    this.http.get<any>(`${this.auth.apiBase}/suppliers/`, { ...this.auth.headers(), params: { ...params, is_active: 'true' } }).subscribe({ next: r => this.suppliers.set(r.results || r || []) });
    this.http.get<any>(`${this.auth.apiBase}/branches/`, { ...this.auth.headers(), params }).subscribe({ next: r => this.branches.set(r.results || r || []) });
    this.http.get<any>(`${this.auth.apiBase}/products/`, { ...this.auth.headers(), params }).subscribe({ next: r => this.products.set(r.results || r || []) });
  }

  statusLabel(s: string) { return ({DRAFT:'Borrador',CONFIRMED:'Confirmada',PARTIALLY_RECEIVED:'Recibida parcial',RECEIVED:'Recibida',CANCELLED:'Cancelada'} as any)[s] || s; }
  productName(id: string) { return this.products().find(p => p.id === id)?.name || id; }
  lineTotal(l: Line) { const n = Number(l.qty_ordered||0) * Number(l.unit_cost||0); return n.toFixed(2); }
  orderTotal() { return this.form.lines.reduce((sum: number, l: Line) => sum + Number(l.qty_ordered||0)*Number(l.unit_cost||0), 0).toFixed(2); }
  onProductPick() { const p = this.products().find(x => x.id === this.lineDraft.product); if (p && !this.lineDraft.unit_cost) this.lineDraft.unit_cost = p.cost; }
  addLine() {
    if (!this.lineDraft.product || Number(this.lineDraft.qty_ordered) <= 0) { this.error.set('Selecciona producto y cantidad válida.'); return; }
    if (this.form.lines.some((l: Line) => l.product === this.lineDraft.product)) { this.error.set('Producto ya agregado.'); return; }
    this.form.lines.push({ product: this.lineDraft.product, qty_ordered: String(this.lineDraft.qty_ordered), unit_cost: String(this.lineDraft.unit_cost || 0) });
    this.lineDraft = { product:'', qty_ordered:'1', unit_cost:'' }; this.error.set('');
  }

  openNew() { this.form = { branch: this.branches()[0]?.id || '', supplier:'', expected_date:'', notes:'', lines:[] }; this.error.set(''); this.showCreate.set(true); }
  closeCreate() { if (!this.saving()) this.showCreate.set(false); }

  saveOrder() {
    if (!this.form.branch || !this.form.supplier || !this.form.lines.length) { this.error.set('Sucursal, proveedor y al menos una línea son requeridos.'); return; }
    this.saving.set(true); this.error.set('');
    const payload = { company: this.auth.companyId(), ...this.form, idempotency_key: `po-ui-${Date.now()}-${Math.random().toString(36).slice(2)}` };
    this.http.post<any>(`${this.auth.apiBase}/purchase-orders/`, payload, this.auth.headers()).subscribe({
      next: () => { this.saving.set(false); this.showCreate.set(false); this.load(); },
      error: (e) => { this.saving.set(false); this.error.set(e?.error?.detail || JSON.stringify(e?.error || 'No se pudo crear la orden.')); }
    });
  }

  openDetail(o: any) {
    this.detailError.set(''); this.receiveQty = {};
    this.http.get<any>(`${this.auth.apiBase}/purchase-orders/${o.id}/`, this.auth.headers()).subscribe({
      next: (full) => { this.selected.set(full); for (const l of full.lines || []) this.receiveQty[l.id] = ''; },
      error: () => this.selected.set(o)
    });
  }
  closeDetail() { if (!this.saving()) this.selected.set(null); }
  pending(l: any) { return (Number(l.qty_ordered) - Number(l.qty_received)).toFixed(3); }
  pendingNum(l: any) { return Number(l.qty_ordered) - Number(l.qty_received); }
  canReceive() { const s = this.selected()?.status; return s === 'CONFIRMED' || s === 'PARTIALLY_RECEIVED'; }

  confirmSelected() { const o = this.selected(); if (!o) return; this.saving.set(true); this.detailError.set('');
    this.http.post<any>(`${this.auth.apiBase}/purchase-orders/${o.id}/confirm/`, {}, this.auth.headers()).subscribe({
      next: (r) => { this.saving.set(false); this.selected.set(r); this.load(); },
      error: (e) => { this.saving.set(false); this.detailError.set(e?.error?.detail || 'No se pudo confirmar.'); }
    });
  }
  cancelSelected() { const o = this.selected(); if (!o) return; if (!confirm('¿Cancelar esta orden?')) return; this.saving.set(true); this.detailError.set('');
    this.http.post<any>(`${this.auth.apiBase}/purchase-orders/${o.id}/cancel/`, {}, this.auth.headers()).subscribe({
      next: (r) => { this.saving.set(false); this.selected.set(r); this.load(); },
      error: (e) => { this.saving.set(false); this.detailError.set(e?.error?.detail || 'No se pudo cancelar.'); }
    });
  }
  receiveSelected() {
    const o = this.selected(); if (!o) return;
    const lines = (o.lines || [])
      .map((l: any) => ({ purchase_order_line: l.id, qty_received: this.receiveQty[l.id], pending: this.pendingNum(l) }))
      .filter((l: any) => Number(l.qty_received) > 0)
      .map((l: any) => {
        if (Number(l.qty_received) > l.pending) throw new Error(`Cantidad mayor al pendiente en una línea.`);
        return { purchase_order_line: l.purchase_order_line, qty_received: l.qty_received };
      });
    if (!lines.length) { this.detailError.set('Indica cantidad a recibir en al menos una línea.'); return; }
    this.saving.set(true); this.detailError.set('');
    this.http.post<any>(`${this.auth.apiBase}/purchase-orders/${o.id}/receive/`, { idempotency_key: `rc-ui-${o.id}-${Date.now()}`, lines }, this.auth.headers()).subscribe({
      next: () => { this.saving.set(false); this.closeDetail(); this.load(); },
      error: (e) => { this.saving.set(false); this.detailError.set(e?.error?.detail || JSON.stringify(e?.error || 'No se pudo recibir.')); }
    });
  }
}
