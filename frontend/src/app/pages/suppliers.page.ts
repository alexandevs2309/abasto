import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../services/auth.service';

type Supplier = { id:string; name:string; tax_id:string; contact_name:string; phone:string; email:string; address:string; city:string; notes:string; payment_terms_days:number; is_active:boolean };

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="page-header">
    <div>
      <h1 class="page-title">Proveedores</h1>
      <p class="page-subtitle">Gestiona proveedores para compras y reposición con trazabilidad.</p>
    </div>
    <div class="page-actions" *ngIf="auth.hasCapability('manage_suppliers')">
      <button class="btn btn-primary" (click)="openNew()">+ Nuevo proveedor</button>
    </div>
  </div>

  <div class="card">
    <div class="card-header" style="gap:12px;flex-wrap:wrap;">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;flex:1;">
        <input class="input" style="max-width:320px;" [(ngModel)]="q" (ngModelChange)="load()" placeholder="Buscar nombre, RNC o contacto..." />
        <select class="input" style="max-width:180px;" [(ngModel)]="activeFilter" (change)="load()">
          <option value="">Todos</option><option value="true">Activos</option><option value="false">Inactivos</option>
        </select>
      </div>
      <div class="muted" style="font-size:12px;">{{rows().length}} proveedor(es)</div>
    </div>
    <div class="table-wrap" *ngIf="!loading(); else loadingTpl">
      <table class="table" *ngIf="rows().length; else emptyTpl">
        <thead><tr><th>Proveedor</th><th>RNC / ID</th><th>Contacto</th><th>Teléfono</th><th>Crédito</th><th>Estado</th><th style="width:90px;"></th></tr></thead>
        <tbody>
          <tr *ngFor="let s of rows()">
            <td>
              <div style="display:flex;align-items:center;gap:10px;">
                <div style="width:34px;height:34px;border-radius:10px;background:rgba(37,99,235,.10);color:#2563eb;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;flex:0 0 auto;">{{initials(s.name)}}</div>
                <div><strong>{{s.name}}</strong><div class="muted" style="font-size:12px;">{{s.city || s.address || 'Sin dirección'}}</div></div>
              </div>
            </td>
            <td>{{s.tax_id || '—'}}</td>
            <td>{{s.contact_name || '—'}}<div class="muted" style="font-size:12px;">{{s.email || ''}}</div></td>
            <td>{{s.phone || '—'}}</td>
            <td>{{s.payment_terms_days || 0}} días</td>
            <td><span class="badge" [class.badge-success]="s.is_active" [class.badge-muted]="!s.is_active">{{s.is_active ? 'Activo' : 'Inactivo'}}</span></td>
            <td style="text-align:right;"><button class="btn btn-ghost btn-sm" *ngIf="auth.hasCapability('manage_suppliers')" (click)="edit(s)">Editar</button></td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>

  <ng-template #loadingTpl><div class="card-body muted" style="padding:28px;">Cargando proveedores...</div></ng-template>
  <ng-template #emptyTpl><div class="card-body"><div class="empty-state"><div style="font-size:28px;margin-bottom:8px;">🚚</div><div class="empty-title">Sin proveedores</div><div class="muted" style="margin-bottom:12px;">Registra proveedores para crear órdenes de compra y recepciones.</div><button class="btn btn-primary btn-sm" *ngIf="auth.hasCapability('manage_suppliers')" (click)="openNew()">Crear proveedor</button></div></div></ng-template>

  <div class="modal-backdrop" *ngIf="showForm()" (click)="closeForm()">
    <div class="modal modal-md" (click)="$event.stopPropagation()">
      <div class="modal-header">
        <div><h3 style="margin:0;">{{form.id ? 'Editar proveedor' : 'Nuevo proveedor'}}</h3><p class="muted" style="margin:4px 0 0;font-size:12px;">Información usada en compras y recepciones.</p></div>
        <button class="btn btn-ghost btn-sm" (click)="closeForm()">✕</button>
      </div>
      <div class="modal-body">
        <div class="form-grid">
          <label class="field"><span>Nombre *</span><input class="input" [(ngModel)]="form.name" placeholder="Ej: Distribuidora La Esperanza" /></label>
          <label class="field"><span>RNC / ID fiscal</span><input class="input" [(ngModel)]="form.tax_id" placeholder="Opcional" /></label>
          <label class="field"><span>Contacto</span><input class="input" [(ngModel)]="form.contact_name" /></label>
          <label class="field"><span>Teléfono</span><input class="input" [(ngModel)]="form.phone" /></label>
          <label class="field"><span>Correo</span><input class="input" [(ngModel)]="form.email" type="email" /></label>
          <label class="field"><span>Ciudad</span><input class="input" [(ngModel)]="form.city" /></label>
          <label class="field" style="grid-column:1/-1;"><span>Dirección</span><input class="input" [(ngModel)]="form.address" /></label>
          <label class="field"><span>Días de crédito</span><input class="input" type="number" min="0" [(ngModel)]="form.payment_terms_days" /></label>
          <label class="field" style="display:flex;gap:8px;align-items:center;margin-top:28px;"><input type="checkbox" [(ngModel)]="form.is_active" /> <span>Proveedor activo</span></label>
          <label class="field" style="grid-column:1/-1;"><span>Notas</span><textarea class="input" rows="3" [(ngModel)]="form.notes" placeholder="Condiciones, horarios, observaciones..."></textarea></label>
        </div>
        <div *ngIf="error()" class="alert alert-error" style="margin-top:12px;">{{error()}}</div>
      </div>
      <div class="modal-footer" style="display:flex;justify-content:flex-end;gap:8px;">
        <button class="btn btn-ghost" (click)="closeForm()" [disabled]="saving()">Cancelar</button>
        <button class="btn btn-primary" [disabled]="saving()" (click)="save()">{{saving() ? 'Guardando...' : 'Guardar proveedor'}}</button>
      </div>
    </div>
  </div>
  `
})
export class SuppliersPage {
  auth = inject(AuthService);
  private http = inject(HttpClient);
  rows = signal<Supplier[]>([]);
  loading = signal(false);
  showForm = signal(false);
  saving = signal(false);
  error = signal('');
  q = '';
  activeFilter = '';
  form: any = this.empty();

  ngOnInit() { this.load(); }
  empty() { return { id:'', name:'', tax_id:'', contact_name:'', phone:'', email:'', address:'', city:'', notes:'', payment_terms_days:0, is_active:true }; }
  initials(name: string) { return (name || '?').split(' ').filter(Boolean).slice(0,2).map(p => p[0].toUpperCase()).join(''); }
  openNew() { this.form = this.empty(); this.error.set(''); this.showForm.set(true); }
  edit(s: Supplier) { this.form = { ...s }; this.error.set(''); this.showForm.set(true); }
  closeForm() { if (!this.saving()) this.showForm.set(false); }

  load() {
    this.loading.set(true);
    const params: any = { company: this.auth.companyId() };
    if (this.q.trim()) params.q = this.q.trim();
    if (this.activeFilter) params.is_active = this.activeFilter;
    this.http.get<any>(`${this.auth.apiBase}/suppliers/`, { ...this.auth.headers(), params }).subscribe({
      next: (r) => { this.rows.set(r.results || r || []); this.loading.set(false); },
      error: () => { this.loading.set(false); this.error.set('No se pudieron cargar proveedores.'); }
    });
  }

  save() {
    if (!this.form.name.trim()) { this.error.set('El nombre es obligatorio.'); return; }
    this.saving.set(true); this.error.set('');
    const payload = { ...this.form, company: this.auth.companyId() };
    const req = this.form.id
      ? this.http.patch(`${this.auth.apiBase}/suppliers/${this.form.id}/`, payload, this.auth.headers())
      : this.http.post(`${this.auth.apiBase}/suppliers/`, payload, this.auth.headers());
    req.subscribe({
      next: () => { this.saving.set(false); this.showForm.set(false); this.load(); },
      error: (e) => { this.saving.set(false); this.error.set(e?.error?.detail || e?.error?.name?.[0] || e?.error?.tax_id?.[0] || 'No se pudo guardar.'); }
    });
  }
}
