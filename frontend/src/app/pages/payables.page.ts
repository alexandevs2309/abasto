import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../ui/toast.service';
import { ConfirmService } from '../ui/confirm.service';

type Supplier = { id:string; name:string };
type Payable = { id:string; supplier:string; supplier_name:string; source_type:string; source_id:string; invoice_number:string; issue_date?:string; due_date?:string; total_amount:string; balance:string; status:string; notes:string; created_at:string; entries?: any[] };
type Payment = { id:string; supplier:string; supplier_name:string; amount:string; method:string; reference:string; status:string; created_at:string };
type DebtSummary = { supplier_id:string; supplier_name:string; total_payable:string; balance:string; open_count:number };

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
  <div class="page-header">
    <div>
      <p class="eyebrow">Abastecimiento · Cuentas por pagar</p>
      <h1 class="page-title">Deudas a proveedores</h1>
      <p class="page-sub">Lo que le debes a proveedores y los pagos que haces.</p>
    </div>
    <div class="cluster">
      <button class="btn btn-primary" (click)="openPayModal()" [disabled]="!companyId">Registrar pago</button>
      <button class="btn btn-secondary" (click)="loadAll()">Actualizar</button>
    </div>
  </div>

  <div *ngIf="error" class="alert alert-error">{{error}}</div>
  <div *ngIf="notice" class="alert alert-success">{{notice}}</div>

  <div class="kpi-strip" style="margin-bottom:18px;">
    <div class="kpi-card"><div class="kpi-label">CxP abiertas</div><div class="kpi-value">{{openCount()}}</div><div class="kpi-meta">OPEN / PARTIAL</div></div>
    <div class="kpi-card" [class.kpi-danger]="totalBalance()>0"><div class="kpi-label">Saldo pendiente</div><div class="kpi-value">RD$ {{totalBalance() | number:'1.2-2'}}</div><div class="kpi-meta">Suma de saldos cargados</div></div>
    <div class="kpi-card"><div class="kpi-label">Pagadas</div><div class="kpi-value">{{paidCount()}}</div><div class="kpi-meta">Cuentas liquidadas</div></div>
    <div class="kpi-card"><div class="kpi-label">Pagos registrados</div><div class="kpi-value">{{payments.length}}</div><div class="kpi-meta">Historial cargado</div></div>
  </div>

  <div class="grid grid-2 gap-16" style="align-items:start;">
    <div class="card">
      <div class="card-header">
        <div><h2 class="card-title">Cuentas por pagar</h2><p class="card-subtitle">Generadas automáticamente al confirmar recepciones.</p></div>
        <div class="cluster">
          <select class="input" style="width:auto;min-width:150px;" [(ngModel)]="statusFilter" (ngModelChange)="loadPayables()">
            <option value="">Todas</option>
            <option value="OPEN">Abiertas</option>
            <option value="PARTIAL">Parciales</option>
            <option value="PAID">Pagadas</option>
          </select>
        </div>
      </div>
      <div class="card-body" *ngIf="loading"><div class="skeleton" style="height:120px;"></div></div>
      <div class="table-wrap" *ngIf="!loading">
        <table>
          <thead><tr><th>Proveedor</th><th>Origen</th><th class="num">Total</th><th class="num">Saldo</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            <tr *ngFor="let p of payables" (click)="selectPayable(p)" class="row-link" [style.background]="selected?.id===p.id ? 'color-mix(in srgb, var(--primary-soft) 45%, transparent)' : null">
              <td><div style="font-weight:600;">{{p.supplier_name}}</div><div class="muted" style="font-size:11px;">{{p.created_at | date:'dd/MM/yyyy'}}</div></td>
              <td class="muted" style="font-size:12px;">{{p.source_type || '—'}}<div class="mono" style="font-size:10px;" *ngIf="p.invoice_number">{{p.invoice_number}}</div></td>
              <td class="num mono">RD$ {{(+p.total_amount)|number:'1.2-2'}}</td>
              <td class="num mono" [style.color]="+p.balance>0 ? 'var(--danger)' : 'var(--success)'" style="font-weight:700;">RD$ {{(+p.balance)|number:'1.2-2'}}</td>
              <td><span class="badge" [class.badge-danger]="p.status==='OPEN'" [class.badge-warn]="p.status==='PARTIAL'" [class.badge-success]="p.status==='PAID'" [class.badge-muted]="p.status==='VOIDED'">{{statusLabel(p.status)}}</span></td>
              <td class="td-actions"><button class="btn btn-ghost btn-sm" (click)="payFor(p); $event.stopPropagation()" [disabled]="p.status==='PAID' || p.status==='VOIDED'">Pagar</button></td>
            </tr>
            <tr *ngIf="payables.length===0"><td colspan="6"><div class="empty-state"><div class="empty-title">Sin cuentas por pagar</div><p class="empty-text">Las CxP se crean automáticamente cuando confirmas una recepción de compra.</p><a class="btn btn-secondary btn-sm" routerLink="/purchases" style="margin-top:10px;">Ir a Compras</a></div></td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="stack gap-16">
      <div class="card">
        <div class="card-header">
          <div><h2 class="card-title">Detalle de CxP</h2><p class="card-subtitle">{{selected ? (selected.supplier_name + ' · saldo RD$ ' + ((+selected.balance)|number:'1.2-2')) : 'Selecciona una cuenta.'}}</p></div>
          <span *ngIf="selected" class="badge" [class.badge-danger]="selected.status==='OPEN'" [class.badge-warn]="selected.status==='PARTIAL'" [class.badge-success]="selected.status==='PAID'">{{statusLabel(selected.status)}}</span>
        </div>
        <div class="card-body" *ngIf="!selected"><div class="empty-state" style="padding:18px 8px;"><div class="empty-title">Ninguna cuenta seleccionada</div><p class="empty-text">El detalle y movimientos aparecerán aquí.</p></div></div>
        <div class="card-body" *ngIf="selected">
          <div class="cash-detail-grid" style="margin-bottom:14px;">
            <div class="cash-detail-item"><span class="label">Proveedor</span><div style="font-weight:600;">{{selected.supplier_name}}</div></div>
            <div class="cash-detail-item"><span class="label">Origen</span><div>{{selected.source_type || '—'}}</div></div>
            <div class="cash-detail-item"><span class="label">Total</span><div class="num" style="font-weight:700;">RD$ {{(+selected.total_amount)|number:'1.2-2'}}</div></div>
            <div class="cash-detail-item"><span class="label">Saldo</span><div class="num" style="font-weight:800;font-size:18px;" [style.color]="+selected.balance>0?'var(--danger)':'var(--success)'">RD$ {{(+selected.balance)|number:'1.2-2'}}</div></div>
          </div>
          <div class="label" style="margin-bottom:6px;">Movimientos (ledger)</div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Fecha</th><th>Tipo</th><th class="num">Monto</th><th>Nota</th></tr></thead>
              <tbody>
                <tr *ngFor="let e of (selected.entries || [])">
                  <td style="font-size:12px;">{{e.created_at | date:'dd/MM h:mm a'}}</td>
                  <td><span class="badge" [class.badge-danger]="e.entry_type==='DEBIT'" [class.badge-success]="e.entry_type==='CREDIT'">{{e.entry_type}}</span></td>
                  <td class="num mono">RD$ {{(+e.amount)|number:'1.2-2'}}</td>
                  <td class="muted" style="font-size:12px;">{{e.note || e.reference_type}}</td>
                </tr>
                <tr *ngIf="!(selected.entries?.length)"><td colspan="4" class="empty">Sin movimientos.</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><div><h2 class="card-title">Resumen deuda por proveedor</h2><p class="card-subtitle">Saldo pendiente consolidado.</p></div></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Proveedor</th><th class="num">Total CxP</th><th class="num">Saldo</th><th class="num">Abiertas</th></tr></thead>
            <tbody>
              <tr *ngFor="let s of summary">
                <td style="font-weight:500;">{{s.supplier_name}}</td>
                <td class="num mono">RD$ {{(+s.total_payable)|number:'1.2-2'}}</td>
                <td class="num mono" [style.color]="(+s.balance)>0 ? 'var(--danger)' : 'var(--success)'">RD$ {{(+s.balance)|number:'1.2-2'}}</td>
                <td class="num">{{s.open_count}}</td>
              </tr>
              <tr *ngIf="summary.length===0"><td colspan="4" class="empty">Sin datos de deuda.</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><div><h2 class="card-title">Pagos recientes</h2><p class="card-subtitle">Pagos a proveedores registrados.</p></div></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Proveedor</th><th>Método</th><th class="num">Monto</th><th>Estado</th><th>Fecha</th><th></th></tr></thead>
            <tbody>
              <tr *ngFor="let p of payments.slice(0,10)">
                <td style="font-weight:500;">{{p.supplier_name}}</td>
                <td class="muted" style="font-size:12px;">{{p.method}}</td>
                <td class="num mono">RD$ {{(+p.amount)|number:'1.2-2'}}</td>
                <td><span class="badge" [class.badge-success]="p.status==='POSTED'" [class.badge-muted]="p.status==='VOIDED'">{{p.status}}</span></td>
                <td class="muted" style="font-size:12px;">{{p.created_at | date:'dd/MM h:mm a'}}</td>
                <td><button class="btn btn-ghost btn-sm" *ngIf="p.status==='POSTED'" (click)="voidPayment(p)">Anular</button></td>
              </tr>
              <tr *ngIf="payments.length===0"><td colspan="6" class="empty">Sin pagos registrados.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>

  <!-- Modal pago -->
  <div class="modal-backdrop" *ngIf="showPay" (click)="showPay=false">
    <div class="modal" style="max-width:760px;" (click)="$event.stopPropagation()">
      <div class="modal-header">
        <div><h2 class="card-title" style="margin:0;">Registrar pago a proveedor</h2><p class="card-subtitle">El pago se aplica a CxP abiertas (FIFO) o a la cuenta seleccionada.</p></div>
        <button class="btn btn-ghost btn-sm" (click)="showPay=false">Cerrar</button>
      </div>
      <div class="modal-body">
        <div *ngIf="payError" class="alert alert-error">{{payError}}</div>
        <div class="grid grid-2 gap-12">
          <div class="field" style="margin:0;"><label class="label">Proveedor</label>
            <select class="input" [(ngModel)]="payForm.supplier">
              <option value="">Seleccionar proveedor</option>
              <option *ngFor="let s of suppliers" [value]="s.id">{{s.name}}</option>
            </select>
          </div>
          <div class="field" style="margin:0;"><label class="label">Monto</label><input class="input" type="number" min="0" step="0.01" [(ngModel)]="payForm.amount" placeholder="0.00"></div>
          <div class="field" style="margin:0;"><label class="label">Método</label>
            <select class="input" [(ngModel)]="payForm.method">
              <option value="CASH">Efectivo (caja)</option>
              <option value="TRANSFER">Transferencia</option>
              <option value="CARD">Tarjeta</option>
              <option value="OTHER">Otro</option>
            </select>
          </div>
          <div class="field" style="margin:0;"><label class="label">Referencia</label><input class="input" [(ngModel)]="payForm.reference" placeholder="No. transferencia / recibo"></div>
        </div>
        <div class="field" style="margin-top:12px;"><label class="label">Nota</label><input class="input" [(ngModel)]="payForm.notes" placeholder="Observación (opcional)"></div>

        <div class="alert" [class.alert-warn]="payForm.method==='CASH' && !cashSessionId" [class.alert-success]="payForm.method!=='CASH' || !!cashSessionId" style="margin-top:8px;">
          <ng-container *ngIf="payForm.method==='CASH'">
            <strong>Caja:</strong> {{cashSessionId ? ('Sesión activa ' + (cashSessionId | slice:0:8) + '…') : 'No hay sesión de caja activa. Abre caja para pagar en efectivo.'}}
          </ng-container>
          <ng-container *ngIf="payForm.method!=='CASH'">El pago no moverá caja en efectivo.</ng-container>
        </div>

        <div *ngIf="selectedForPay" class="card" style="margin-top:12px;background:var(--surface-alt);">
          <div class="card-body" style="padding:12px 14px;font-size:13px;">
            <strong>Aplicar a CxP seleccionada:</strong> {{selectedForPay.supplier_name}} · saldo RD$ {{(+selectedForPay.balance)|number:'1.2-2'}}
            <div class="muted" style="font-size:12px;margin-top:4px;">Se enviará asignación directa a esta cuenta.</div>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" (click)="showPay=false">Cancelar</button>
        <button class="btn btn-primary" (click)="submitPayment()" [disabled]="savingPay || !canSubmitPay()">{{savingPay ? 'Guardando...' : 'Registrar pago'}}</button>
      </div>
    </div>
  </div>
  `,
})
export class PayablesPage implements OnInit {
  auth = inject(AuthService);
  private toast = inject(ToastService);
  private confirm = inject(ConfirmService);
  private http = inject(HttpClient);
  apiBase = this.auth.apiBase;
  get companyId() { return this.auth.companyId(); }
  get branchId() { return this.auth.branchId(); }
  get cashSessionId() { return this.auth.cashSessionId(); }

  payables: Payable[] = [];
  payments: Payment[] = [];
  summary: DebtSummary[] = [];
  suppliers: Supplier[] = [];
  selected: Payable | null = null;
  selectedForPay: Payable | null = null;
  loading = false;
  error = '';
  notice = '';
  statusFilter = '';
  showPay = false;
  savingPay = false;
  payError = '';
  payForm: any = { supplier: '', amount: '', method: 'TRANSFER', reference: '', notes: '' };

  ngOnInit() { this.loadAll(); }
  private h() { return this.auth.headers(); }

  loadAll() { this.loadSuppliers(); this.loadPayables(); this.loadPayments(); this.loadSummary(); }

  loadSuppliers() {
    if (!this.companyId) return;
    this.http.get<any>(`${this.apiBase}/suppliers/?company=${this.companyId}`, this.h()).subscribe({
      next: (r) => this.suppliers = r.results ?? r,
      error: () => {}
    });
  }

  loadPayables() {
    if (!this.companyId) return;
    this.loading = true; this.error = '';
    const qs = new URLSearchParams({ company: this.companyId });
    if (this.statusFilter) qs.set('status', this.statusFilter);
    this.http.get<any>(`${this.apiBase}/supplier-payables/?${qs.toString()}`, this.h()).subscribe({
      next: (r) => { this.payables = r.results ?? r; this.loading = false; if (this.selected) { const f = this.payables.find(x=>x.id===this.selected!.id); if (f) this.selectPayable(f, false); } },
      error: (e) => { this.loading = false; this.error = this.fmtErr(e); }
    });
  }

  loadPayments() {
    if (!this.companyId) return;
    this.http.get<any>(`${this.apiBase}/supplier-payments/?company=${this.companyId}`, this.h()).subscribe({
      next: (r) => this.payments = r.results ?? r,
      error: () => {}
    });
  }

  loadSummary() {
    if (!this.companyId) return;
    this.http.get<any>(`${this.apiBase}/supplier-payables/summary/?company=${this.companyId}`, this.h()).subscribe({
      next: (r) => this.summary = r.results ?? r,
      error: () => {}
    });
  }

  async voidPayment(p: Payment) {
    if (p.status === 'VOIDED') return;
    const ok = await this.confirm.ask({
      title: 'Anular pago a proveedor',
      message: `Se anulará el pago de RD$ ${Number(p.amount).toFixed(2)} a ${p.supplier_name}. Si fue en efectivo y la sesión sigue abierta, se registrará reverso en caja.`,
      confirmText: 'Anular pago',
      cancelText: 'Cancelar',
      danger: true,
    });
    if (!ok) return;
    this.http.post<any>(`${this.apiBase}/supplier-payments/${p.id}/void/`, {}, this.h()).subscribe({
      next: () => { this.toast.success('Pago anulado.'); this.notice='Pago anulado correctamente.'; this.loadPayables(); this.loadPayments(); this.loadSummary(); },
      error: (e) => { this.error = this.fmtErr(e); this.toast.error('No se pudo anular el pago.'); }
    });
  }

  selectPayable(p: Payable, fetch=true) {
    this.selected = p;
    if (!fetch) return;
    this.http.get<Payable>(`${this.apiBase}/supplier-payables/${p.id}/`, this.h()).subscribe({
      next: (d) => { this.selected = d; const idx = this.payables.findIndex(x=>x.id===d.id); if (idx>=0) this.payables[idx] = { ...this.payables[idx], ...d }; },
      error: () => {}
    });
  }

  openPayModal() {
    this.payError = '';
    this.selectedForPay = (this.selected && +this.selected.balance > 0) ? this.selected : null;
    this.payForm = {
      supplier: this.selectedForPay?.supplier || '',
      amount: this.selectedForPay ? this.selectedForPay.balance : '',
      method: this.cashSessionId ? 'CASH' : 'TRANSFER',
      reference: '',
      notes: '',
    };
    this.showPay = true;
  }

  payFor(p: Payable) {
    this.selectPayable(p);
    this.selectedForPay = p;
    this.payError = '';
    this.payForm = { supplier: p.supplier, amount: p.balance, method: this.cashSessionId ? 'CASH' : 'TRANSFER', reference: '', notes: '' };
    this.showPay = true;
  }

  canSubmitPay() {
    if (!this.companyId || !this.branchId) return false;
    if (!this.payForm.supplier || !(+this.payForm.amount > 0)) return false;
    if (this.payForm.method === 'CASH' && !this.cashSessionId) return false;
    return true;
  }

  submitPayment() {
    if (this.savingPay || !this.canSubmitPay()) return;
    this.savingPay = true; this.payError = '';
    const payload: any = {
      company: this.companyId,
      branch: this.branchId,
      supplier: this.payForm.supplier,
      amount: String(this.payForm.amount),
      method: this.payForm.method,
      reference: this.payForm.reference || '',
      notes: this.payForm.notes || '',
      idempotency_key: crypto.randomUUID(),
      allocations: this.selectedForPay ? [{ payable_id: this.selectedForPay.id, amount: String(this.payForm.amount) }] : [],
    };
    if (this.payForm.method === 'CASH') payload.cash_session = this.cashSessionId;
    this.http.post<any>(`${this.apiBase}/supplier-payments/`, payload, this.h()).subscribe({
      next: () => {
        this.savingPay = false;
        this.showPay = false;
        this.notice = 'Pago registrado correctamente.';
        this.toast.success('Pago a proveedor registrado.');
        this.loadPayables();
        this.loadPayments();
        this.loadSummary();
      },
      error: (e) => { this.savingPay = false; this.payError = this.fmtErr(e); }
    });
  }

  openCount() { return this.payables.filter(p => p.status==='OPEN' || p.status==='PARTIAL').length; }
  paidCount() { return this.payables.filter(p => p.status==='PAID').length; }
  totalBalance() { return this.payables.reduce((s,p)=> s + (+p.balance||0), 0); }
  statusLabel(s: string) { return ({OPEN:'Abierta', PARTIAL:'Parcial', PAID:'Pagada', VOIDED:'Anulada'} as any)[s] || s; }

  private fmtErr(e: any): string {
    const err = e?.error;
    if (!err) return `Error de red o servidor (${e?.status || 'sin estado'}).`;
    if (typeof err === 'string') return err;
    if (err.detail) return String(err.detail);
    const parts: string[] = [];
    for (const k of Object.keys(err)) {
      const v = err[k];
      parts.push(`${k}: ${Array.isArray(v) ? v.join(', ') : (typeof v === 'object' ? JSON.stringify(v) : String(v))}`);
    }
    return parts.join(' | ') || 'Error inesperado.';
  }
}
