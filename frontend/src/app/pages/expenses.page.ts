import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../ui/toast.service';
import { ConfirmService } from '../ui/confirm.service';

type Expense = { id:string; description:string; amount:string; status:string; payment_method:string; category_name?:string; branch_name?:string; created_at:string; reference?:string; notes?:string; cash_session?:string|null; };

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="page-header">
    <div>
      <p class="eyebrow">Finanzas · Gastos</p>
      <h1 class="page-title">Gastos operativos</h1>
      <p class="page-sub">Registra gastos del negocio con salida de caja trazable. Separado de compras/CxP.</p>
    </div>
    <div class="cluster">
      <button class="btn btn-primary" (click)="showForm=true">Nuevo gasto</button>
      <button class="btn btn-secondary" (click)="load()">Actualizar</button>
    </div>
  </div>

  <div *ngIf="error" class="alert alert-error">{{error}}</div>
  <div *ngIf="notice" class="alert alert-success">{{notice}}</div>

  <div class="kpi-strip" style="margin-bottom:18px;">
    <div class="kpi-card"><div class="kpi-label">Gastos (cargados)</div><div class="kpi-value">{{expenses.length}}</div><div class="kpi-meta">Registros en la vista actual</div></div>
    <div class="kpi-card kpi-danger"><div class="kpi-label">Total posteado</div><div class="kpi-value">RD$ {{postedTotal() | number:'1.2-2'}}</div><div class="kpi-meta">Suma de gastos POSTED cargados</div></div>
    <div class="kpi-card"><div class="kpi-label">Anulados</div><div class="kpi-value">{{voidedCount()}}</div><div class="kpi-meta">Gastos anulados</div></div>
    <div class="kpi-card"><div class="kpi-label">Caja activa</div><div class="kpi-value" style="font-size:22px;">{{cashSessionId ? 'Disponible' : 'No abierta'}}</div><div class="kpi-meta">{{cashSessionId ? 'Se puede registrar gasto en efectivo' : 'Abre caja para gastos en efectivo'}}</div></div>
  </div>

  <div class="card">
    <div class="card-header">
      <div><h2 class="card-title">Historial de gastos</h2><p class="card-subtitle">Gastos registrados por la operación.</p></div>
      <select class="input" style="width:auto;min-width:150px;" [(ngModel)]="statusFilter" (ngModelChange)="load()">
        <option value="">Todos</option>
        <option value="POSTED">Posteados</option>
        <option value="VOIDED">Anulados</option>
      </select>
    </div>
    <div class="card-body" *ngIf="loading"><div class="skeleton" style="height:100px;"></div></div>
    <div class="table-wrap" *ngIf="!loading">
      <table>
        <thead><tr><th>Fecha</th><th>Descripción</th><th>Categoría</th><th>Método</th><th class="num">Monto</th><th>Estado</th><th></th></tr></thead>
        <tbody>
          <tr *ngFor="let e of expenses">
            <td style="font-size:12px;">{{e.created_at | date:'dd/MM/yyyy, h:mm a'}}</td>
            <td><div style="font-weight:500;">{{e.description}}</div><div class="muted" style="font-size:11px;">{{e.reference || '—'}}</div></td>
            <td class="muted">{{e.category_name || '—'}}</td>
            <td class="muted" style="font-size:12px;">{{e.payment_method}}</td>
            <td class="num mono" style="font-weight:700;">RD$ {{(+e.amount)|number:'1.2-2'}}</td>
            <td><span class="badge" [class.badge-success]="e.status==='POSTED'" [class.badge-muted]="e.status==='VOIDED'">{{e.status==='POSTED' ? 'Posteado' : (e.status==='VOIDED' ? 'Anulado' : e.status)}}</span></td>
            <td class="td-actions"><button class="btn btn-ghost btn-sm" *ngIf="e.status==='POSTED'" (click)="voidExpense(e)" [disabled]="saving">Anular</button></td>
          </tr>
          <tr *ngIf="expenses.length===0"><td colspan="7"><div class="empty-state"><div class="empty-title">Sin gastos registrados</div><p class="empty-text">Registra gastos operativos para controlar salidas de dinero.</p></div></td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <div class="modal-backdrop" *ngIf="showForm" (click)="showForm=false">
    <div class="modal" style="max-width:760px;" (click)="$event.stopPropagation()">
      <div class="modal-header">
        <div><h2 class="card-title" style="margin:0;">Nuevo gasto</h2><p class="card-subtitle">Se registra y queda posteado. Si es efectivo, afecta la caja activa.</p></div>
        <button class="btn btn-ghost btn-sm" (click)="showForm=false">Cerrar</button>
      </div>
      <div class="modal-body">
        <div *ngIf="formError" class="alert alert-error">{{formError}}</div>
        <div class="grid grid-2 gap-12">
          <div class="field" style="margin:0;grid-column:1/-1;"><label class="label">Descripción</label><input class="input" [(ngModel)]="form.description" placeholder="Ej.: Bolsas, delivery, limpieza"></div>
          <div class="field" style="margin:0;"><label class="label">Monto</label><input class="input" type="number" min="0" step="0.01" [(ngModel)]="form.amount"></div>
          <div class="field" style="margin:0;"><label class="label">Método</label>
            <select class="input" [(ngModel)]="form.payment_method">
              <option value="CASH">Efectivo (caja)</option>
              <option value="TRANSFER">Transferencia</option>
              <option value="CARD">Tarjeta</option>
              <option value="OTHER">Otro</option>
            </select>
          </div>
          <div class="field" style="margin:0;"><label class="label">Fecha</label><input class="input" type="date" [(ngModel)]="form.expense_date"></div>
          <div class="field" style="margin:0;"><label class="label">Referencia</label><input class="input" [(ngModel)]="form.reference" placeholder="Opcional"></div>
        </div>
        <div class="field" style="margin-top:12px;"><label class="label">Notas</label><input class="input" [(ngModel)]="form.notes" placeholder="Opcional"></div>
        <div class="alert" [class.alert-warn]="form.payment_method==='CASH' && !cashSessionId" [class.alert-success]="form.payment_method!=='CASH' || !!cashSessionId" style="margin-top:8px;">
          <ng-container *ngIf="form.payment_method==='CASH'"><strong>Caja:</strong> {{cashSessionId ? ('Sesión activa ' + (cashSessionId | slice:0:8) + '…') : 'No hay sesión de caja activa. Abre caja para gasto en efectivo.'}}</ng-container>
          <ng-container *ngIf="form.payment_method!=='CASH'">No moverá caja en efectivo.</ng-container>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" (click)="showForm=false">Cancelar</button>
        <button class="btn btn-primary" (click)="save()" [disabled]="saving || !canSave()">{{saving ? 'Guardando...' : 'Guardar gasto'}}</button>
      </div>
    </div>
  </div>
  `,
})
export class ExpensesPage implements OnInit {
  auth = inject(AuthService);
  toast = inject(ToastService);
  confirm = inject(ConfirmService);
  private http = inject(HttpClient);
  apiBase = this.auth.apiBase;
  get companyId() { return this.auth.companyId(); }
  get branchId() { return this.auth.branchId(); }
  get cashSessionId() { return this.auth.cashSessionId(); }

  expenses: Expense[] = [];
  loading = false; saving = false; error=''; notice=''; formError=''; showForm=false; statusFilter='';
  form: any = { description:'', amount:'', payment_method:'CASH', expense_date:'', reference:'', notes:'' };

  ngOnInit() { this.load(); }
  private h() { return this.auth.headers(); }

  load() {
    if (!this.companyId) return;
    this.loading = true; this.error='';
    const qs = new URLSearchParams({company: this.companyId});
    if (this.statusFilter) qs.set('status', this.statusFilter);
    this.http.get<any>(`${this.apiBase}/expenses/?${qs.toString()}`, this.h()).subscribe({
      next: (r) => { this.expenses = r.results ?? r; this.loading = false; },
      error: (e) => { this.loading = false; this.error = this.fmtErr(e); }
    });
  }

  canSave() {
    if (!this.companyId || !this.branchId) return false;
    if (!this.form.description?.trim() || !(+this.form.amount > 0)) return false;
    if (this.form.payment_method === 'CASH' && !this.cashSessionId) return false;
    return true;
  }

  save() {
    if (!this.canSave() || this.saving) return;
    this.saving = true; this.formError='';
    const payload: any = {
      company: this.companyId, branch: this.branchId,
      description: this.form.description, amount: String(this.form.amount),
      payment_method: this.form.payment_method,
      expense_date: this.form.expense_date || null,
      reference: this.form.reference || '', notes: this.form.notes || '',
      idempotency_key: crypto.randomUUID(),
    };
    if (this.form.payment_method === 'CASH') payload.cash_session = this.cashSessionId;
    this.http.post<any>(`${this.apiBase}/expenses/`, payload, this.h()).subscribe({
      next: () => { this.saving=false; this.showForm=false; this.notice='Gasto registrado.'; this.toast.success('Gasto registrado.'); this.form={description:'',amount:'',payment_method:'CASH',expense_date:'',reference:'',notes:''}; this.load(); },
      error: (e) => { this.saving=false; this.formError=this.fmtErr(e); }
    });
  }

  async voidExpense(e: Expense) {
    if (this.saving) return;
    const ok = await this.confirm.ask({ title:'Anular gasto', message:'Se anulará el gasto. Si fue en efectivo y la sesión sigue abierta, se registrará un reverso en caja.', confirmText:'Anular gasto', cancelText:'Cancelar', danger:true });
    if (!ok) return;
    this.saving = true; this.error='';
    this.http.post<any>(`${this.apiBase}/expenses/${e.id}/void/`, {}, this.h()).subscribe({
      next: () => { this.saving=false; this.notice='Gasto anulado.'; this.toast.success('Gasto anulado.'); this.load(); },
      error: (err) => { this.saving=false; this.error=this.fmtErr(err); this.toast.error('No se pudo anular el gasto.'); }
    });
  }

  postedTotal() { return this.expenses.filter(e=>e.status==='POSTED').reduce((s,e)=>s + (+e.amount||0), 0); }
  voidedCount() { return this.expenses.filter(e=>e.status==='VOIDED').length; }

  private fmtErr(e: any): string {
    const err = e?.error;
    if (!err) return `Error de red o servidor (${e?.status || 'sin estado'}).`;
    if (typeof err === 'string') return err;
    if (err.detail) return String(err.detail);
    const parts: string[] = [];
    for (const k of Object.keys(err)) { const v = err[k]; parts.push(`${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`); }
    return parts.join(' | ') || 'Error inesperado.';
  }
}
