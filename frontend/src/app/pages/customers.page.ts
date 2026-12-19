import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../services/auth.service';

type Customer = { id:string; name:string; phone:string; address:string; credit_limit:string; is_active:boolean; balance?:string };

@Component({
  selector: 'app-customers-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="stack gap-20">
      <div class="page-header-row">
        <div>
          <p class="eyebrow">Comercial</p>
          <h1 class="page-title" style="margin:0;">Clientes / Fiado</h1>
          <p class="page-sub" style="margin-top:6px;">Gestiona clientes y su balance de fiado/crédito. El crédito se origina en ventas (POS).</p>
          <p class="muted">Cuentas por cobrar y abonos.</p>
        </div>
        <div class="cluster">
          <button class="btn btn-secondary" type="button" (click)="load()">Actualizar</button>
          <a class="btn btn-secondary" routerLink="/pos">POS</a>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Nuevo / Editar cliente</h2></div>
        <div class="card-body grid grid-3 gap-12">
          <div class="field"><label class="label">Nombre</label><input class="input" [(ngModel)]="form.name"></div>
          <div class="field"><label class="label">Teléfono</label><input class="input" [(ngModel)]="form.phone"></div>
          <div class="field"><label class="label">Límite crédito (0=sin límite)</label><input class="input" type="number" min="0" step="0.01" [(ngModel)]="form.credit_limit"></div>
          <div class="field" style="grid-column:1/-1;"><label class="label">Dirección</label><input class="input" [(ngModel)]="form.address"></div>
        </div>
        <div class="card-footer cluster">
          <button class="btn" type="button" (click)="save()" [disabled]="saving">{{saving?'Guardando...':(editingId?'Guardar cambios':'Crear cliente')}}</button>
          <button class="btn btn-secondary" type="button" (click)="reset()" *ngIf="editingId">Cancelar</button>
          <span class="muted" *ngIf="notice">{{notice}}</span>
          <span style="color:#b91c1c;" *ngIf="error">{{error}}</span>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Clientes</h2><span class="muted small">{{customers.length}}</span></div>
        <div class="card-body" *ngIf="loading">Cargando...</div>
        <div class="table-wrap" *ngIf="!loading">
          <table class="table">
            <thead><tr><th>Nombre</th><th>Teléfono</th><th>Límite</th><th>Saldo</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              <tr *ngFor="let c of customers">
                <td><strong>{{c.name}}</strong><div class="muted small">{{c.address || '—'}}</div></td>
                <td>{{c.phone || '—'}}</td>
                <td class="mono">{{money(c.credit_limit)}}</td>
                <td class="mono" [style.color]="num(c.balance)>0?'#b45309':'#166534'">{{money(c.balance)}}</td>
                <td><span class="badge" [class.badge-success]="c.is_active" [class.badge-muted]="!c.is_active">{{c.is_active?'Activo':'Inactivo'}}</span></td>
                <td class="cluster">
                  <button class="btn btn-secondary btn-sm" type="button" (click)="edit(c)">Editar</button>
                  <button class="btn btn-secondary btn-sm" type="button" (click)="select(c)">Ver/Abonar</button>
                </td>
              </tr>
              <tr *ngIf="!customers.length"><td colspan="6" class="muted">Sin clientes.</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card" *ngIf="selected">
        <div class="card-header"><h2 class="card-title">Cuenta: {{selected.name}}</h2><span class="muted">Saldo: {{money(selected.balance)}}</span></div>
        <div class="card-body grid grid-3 gap-12">
          <div class="field"><label class="label">Monto abono</label><input class="input" type="number" min="0.01" step="0.01" [(ngModel)]="payAmount"></div>
          <div class="field"><label class="label">Nota</label><input class="input" [(ngModel)]="payNote"></div>
          <div class="field" style="align-self:end;"><button class="btn" type="button" (click)="pay()" [disabled]="paying || num(selected.balance)<=0">{{paying?'Registrando...':'Registrar abono'}}</button></div>
        </div>
        <div class="card-body" *ngIf="payError" style="color:#b91c1c;">{{payError}}</div>
        <div class="card-body" *ngIf="payNotice" style="color:#166534;">{{payNotice}}</div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Fecha</th><th>Tipo</th><th>Monto</th><th>Referencia</th><th>Nota</th></tr></thead>
            <tbody>
              <tr *ngFor="let e of ledger">
                <td class="muted small">{{e.created_at | date:'dd/MM/yyyy HH:mm'}}</td>
                <td><span class="badge" [class.badge-danger]="e.entry_type==='DEBIT'" [class.badge-success]="e.entry_type==='CREDIT'">{{e.entry_type==='DEBIT'?'Cargo':'Abono'}}</span></td>
                <td class="mono">{{money(e.amount)}}</td>
                <td class="muted small">{{e.reference_type}} {{e.reference_id || ''}}</td>
                <td class="muted small">{{e.note || '—'}}</td>
              </tr>
              <tr *ngIf="!ledger.length"><td colspan="5" class="muted">Sin movimientos.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `
})
export class CustomersPage {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly apiBase = this.auth.apiBase;
  customers: Customer[] = [];
  ledger: any[] = [];
  selected: Customer | null = null;
  loading = false; saving = false; paying = false;
  error = ''; notice = ''; payError=''; payNotice='';
  editingId: string | null = null;
  form: any = { name:'', phone:'', address:'', credit_limit:'0.00' };
  payAmount=''; payNote='';

  constructor(){ this.load(); }
    private h(){ return this.auth.headers(); }
  num(v:any){ return Number(v||0); }
  money(v:any){ return '$'+this.num(v).toFixed(2); }

  load(){
    this.loading=true; this.error='';
    this.http.get<any>(`${this.apiBase}/customers/?company=${this.auth.companyId()}`, this.h()).subscribe({
      next:r=>{ this.customers = r.results ?? r; this.loading=false; if(this.selected){ const s=this.customers.find(x=>x.id===this.selected!.id); if(s) this.selected=s; } },
      error:()=>{ this.error='No se pudieron cargar clientes.'; this.loading=false; }
    });
  }
  edit(c:Customer){ this.editingId=c.id; this.form={ name:c.name, phone:c.phone||'', address:c.address||'', credit_limit:c.credit_limit||'0.00' }; this.notice=''; this.error=''; }
  reset(){ this.editingId=null; this.form={ name:'', phone:'', address:'', credit_limit:'0.00' }; }
  save(){
    if(this.saving) return;
    this.error=''; this.notice='';
    if(!this.form.name.trim()){ this.error='Nombre requerido.'; return; }
    this.saving=true;
    const payload:any = { company: this.auth.companyId(), ...this.form, is_active: true };
    const req = this.editingId
      ? this.http.patch<any>(`${this.apiBase}/customers/${this.editingId}/`, payload, this.h())
      : this.http.post<any>(`${this.apiBase}/customers/`, payload, this.h());
    req.subscribe({
      next:()=>{ this.saving=false; this.notice='Cliente guardado.'; this.reset(); this.load(); },
      error:(e)=>{ this.saving=false; this.error=e?.error?.detail || 'No se pudo guardar.'; }
    });
  }
  select(c:Customer){
    this.selected=c; this.payError=''; this.payNotice=''; this.payAmount=''; this.payNote='';
    this.http.get<any>(`${this.apiBase}/customers/${c.id}/ledger/`, this.h()).subscribe({
      next:r=>{ this.ledger = r.results ?? r; },
      error:()=>{ this.ledger=[]; }
    });
  }
  pay(){
    if(!this.selected || this.paying) return;
    this.payError=''; this.payNotice='';
    const amount = Number(this.payAmount);
    if(!(amount>0)){ this.payError='Monto inválido.'; return; }
    this.paying=true;
    this.http.post<any>(`${this.apiBase}/customers/payments/`, {
      customer: this.selected.id, amount: this.payAmount, note: this.payNote, reference_type:'PAYMENT', reference_id:'', idempotency_key: crypto.randomUUID()
    }, this.h()).subscribe({
      next:()=>{ this.paying=false; this.payNotice='Abono registrado.'; this.payAmount=''; this.payNote=''; this.load(); this.select(this.selected!); },
      error:(e)=>{ this.paying=false; const d=e?.error; this.payError = d?.amount?.[0] || d?.detail || 'No se pudo registrar el abono.'; }
    });
  }
}
