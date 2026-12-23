import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

type User = { id:string; username:string; email:string; first_name:string; last_name:string; is_active:boolean; };
type Membership = { id:string; user:string; company:string; branch:string|null; role:string; is_active:boolean; capability_overrides?: any; created_at:string; };
type Branch = { id:string; name:string; };

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="page-header">
    <div>
      <h1 class="page-title">Usuarios</h1>
      <p class="page-sub">Usuarios y membresías de la empresa activa.</p>
    </div>
    <button class="btn" (click)="loadAll()">Actualizar</button>
  </div>

  <div *ngIf="error" class="alert alert-error">{{error}}</div>
  <div *ngIf="notice" class="alert alert-success">{{notice}}</div>

  <div class="inventory-grid">
    <div style="display:grid;gap:16px;">
      <div class="card">
        <div class="card-header"><h2 class="card-title">Usuarios</h2><span class="muted" style="font-size:12px;">{{users.length}}</span></div>
        <div class="card-body" *ngIf="loadingUsers">Cargando usuarios...</div>
        <div class="table-wrap" *ngIf="!loadingUsers">
          <table>
            <thead><tr><th>Usuario</th><th>Nombre</th><th>Email</th><th>Estado</th></tr></thead>
            <tbody>
              <tr *ngFor="let u of users">
                <td style="font-family:var(--mono);font-size:12px;">{{u.username}}</td>
                <td>{{(u.first_name || '') + ' ' + (u.last_name || '')}}</td>
                <td>{{u.email || '—'}}</td>
                <td><span class="badge" [class.badge-success]="u.is_active" [class.badge-danger]="!u.is_active">{{u.is_active?'Activo':'Inactivo'}}</span></td>
              </tr>
              <tr *ngIf="users.length===0"><td colspan="4" class="empty">No hay usuarios visibles.</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">{{userForm.id ? 'Editar usuario' : 'Nuevo usuario'}}</h2></div>
        <div class="card-body">
          <p class="muted" style="font-size:12px;margin-top:0;">{{userForm.id ? 'Edita los datos de la cuenta.' : 'Crea la cuenta y asígnale acceso a este negocio en un solo paso.'}}</p>
          <div class="field"><label class="label">Usuario</label><input class="input" [(ngModel)]="userForm.username" [disabled]="!!userForm.id"></div>
          <div class="field"><label class="label">Contraseña {{userForm.id ? '(dejar vacío para no cambiar)' : ''}}</label><input class="input" type="password" [(ngModel)]="userForm.password"></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div class="field"><label class="label">Nombre</label><input class="input" [(ngModel)]="userForm.first_name"></div>
            <div class="field"><label class="label">Apellido</label><input class="input" [(ngModel)]="userForm.last_name"></div>
          </div>
          <div class="field"><label class="label">Teléfono</label><input class="input" [(ngModel)]="userForm.phone" placeholder="809-000-0000"></div>
          <div class="field"><label class="label">Email</label><input class="input" [(ngModel)]="userForm.email"></div>
          <div *ngIf="!userForm.id" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div class="field">
              <label class="label">Rol</label>
              <select class="input" [(ngModel)]="userForm.role">
                <option value="admin">Administrador</option>
                <option value="supervisor">Supervisor</option>
                <option value="cashier">Cajero</option>
                <option value="auditor">Auditor (solo lectura)</option>
                <option value="warehouse">Almacén</option>
              </select>
            </div>
            <div class="field">
              <label class="label">Sucursal (opcional)</label>
              <select class="input" [(ngModel)]="userForm.branch">
                <option value="">Todas / sin asignar</option>
                <option *ngFor="let b of branches" [value]="b.id">{{b.name}}</option>
              </select>
            </div>
          </div>
          <div class="field" style="display:flex;gap:8px;align-items:center;"><input type="checkbox" [(ngModel)]="userForm.is_active" id="uactive"><label for="uactive" class="label" style="margin:0;">Usuario activo</label></div>
          <div *ngIf="userFormError" class="alert alert-error">{{userFormError}}</div>
          <div *ngIf="userFormNotice" class="alert alert-success">{{userFormNotice}}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary" (click)="saveUser()" [disabled]="savingUser">{{savingUser ? 'Guardando...' : (userForm.id ? 'Guardar cambios' : 'Crear usuario')}}</button>
            <button class="btn" *ngIf="userForm.id" (click)="resetUserForm()">Cancelar</button>
          </div>

          <div style="margin-top:16px;border-top:1px solid var(--line);padding-top:12px;">
            <div class="muted" style="font-size:12px;font-weight:700;margin-bottom:8px;">Usuarios existentes</div>
            <div *ngFor="let u of users" style="display:flex;justify-content:space-between;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);font-size:13px;">
              <div>
                <div style="font-weight:600;">{{u.username}} <span class="muted" *ngIf="!u.is_active">(inactivo)</span></div>
                <div class="muted" style="font-size:11px;">{{u.first_name || ''}} {{u.last_name || ''}} <span *ngIf="u.phone">· {{u.phone}}</span></div>
              </div>
              <div style="display:flex;gap:6px;">
                <button class="btn btn-ghost btn-sm" (click)="editUser(u)">Editar</button>
                <button class="btn btn-ghost btn-sm" (click)="deleteUser(u)">Eliminar</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Usuarios del negocio</h2><span class="muted" style="font-size:12px;">{{memberships.length}}</span></div>
        <div class="card-body" *ngIf="loadingMemberships">Cargando membresías...</div>
        <div class="table-wrap" *ngIf="!loadingMemberships">
          <table>
            <thead><tr><th>Usuario</th><th>Rol</th><th>Sucursal</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              <tr *ngFor="let m of memberships">
                <td>{{userName(m.user)}}</td>
                <td>{{roleLabel(m.role)}}</td>
                <td>{{branchName(m.branch)}}</td>
                <td><span class="badge" [class.badge-success]="m.is_active" [class.badge-danger]="!m.is_active">{{m.is_active?'Activa':'Inactiva'}}</span></td>
                <td><button class="btn" (click)="edit(m)">Editar</button></td>
              </tr>
              <tr *ngIf="memberships.length===0"><td colspan="5" class="empty">No hay membresías.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2 class="card-title">{{form.id ? 'Editar membresía' : 'Nueva membresía'}}</h2></div>
      <div class="card-body">
        <p class="muted" style="font-size:12px;margin-top:0;">Solo owner/admin puede crear o editar membresías. Roles fijos (código): permisos granulares por rol; editor RBAC por permiso queda pendiente.</p>
        <div class="alert alert-info" style="margin-bottom:12px;font-size:12px;">
          <strong>Permisos por rol (resumen):</strong>
          <div style="margin-top:6px;display:grid;gap:4px;">
            <div><strong>Admin/Owner:</strong> gestión total.</div>
            <div><strong>Supervisor:</strong> ventas, caja, inventario, compras, gastos, reportes (sin usuarios/config estructural).</div>
            <div><strong>Cajero:</strong> vender, ver inventario, abrir/cerrar caja, clientes.</div>
            <div><strong>Almacén:</strong> productos/inventario/compras/recepciones (sin ventas/caja).</div>
            <div><strong>Auditor:</strong> solo lectura (ventas, inventario, caja, compras, gastos, reportes, auditoría).</div>
          </div>
        </div>
        <div class="field">
          <label class="label">Usuario</label>
          <select class="input" [(ngModel)]="form.user" [disabled]="!!form.id">
            <option value="">Selecciona usuario</option>
            <option *ngFor="let u of users" [value]="u.id">{{u.username}} ({{u.email || 'sin email'}})</option>
          </select>
        </div>
        <div class="field">
          <label class="label">Rol</label>
          <select class="input" [(ngModel)]="form.role">
            <option value="owner">Owner</option>
            <option value="admin">Admin</option>
            <option value="supervisor">Supervisor</option>
            <option value="cashier">Cajero</option>
            <option value="warehouse">Almacén / Inventario</option>
            <option value="auditor">Auditor (solo lectura)</option>
          </select>
        </div>
        <div class="field">
          <label class="label">Sucursal (opcional)</label>
          <select class="input" [(ngModel)]="form.branch">
            <option value="">Todas / sin sucursal fija</option>
            <option *ngFor="let b of branches" [value]="b.id">{{b.name}}</option>
          </select>
        </div>
        <div class="field">
          <label class="label">Caja por defecto (opcional)</label>
          <select class="input" [(ngModel)]="form.default_cash_register">
            <option value="">Sin caja por defecto</option>
            <option *ngFor="let r of cashRegisters" [value]="r.id">{{r.name}}</option>
          </select>
          <div class="muted" style="font-size:11px;margin-top:4px;">El cajero entrará directo a esta caja.</div>
        </div>
        <div class="field" style="display:flex;gap:8px;align-items:center;">
          <input type="checkbox" [(ngModel)]="form.is_active" id="mactive">
          <label for="mactive" class="label" style="margin:0;">Membresía activa</label>
        </div>
        <details style="margin:10px 0 12px;">
          <summary class="muted" style="cursor:pointer;font-size:12px;font-weight:700;">Permisos granulares (overrides)</summary>
          <div style="margin-top:10px;border:1px solid var(--line);border-radius:8px;padding:10px;background:var(--surface-alt);">
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:8px;">
              <div class="muted" style="font-size:11px;">Marca <strong>Permitir</strong> o <strong>Denegar</strong> para sobreescribir el rol. Si no marcas nada, aplica el rol.</div>
              <button type="button" class="btn btn-ghost btn-sm" (click)="resetOverrides()">Restablecer al rol</button>
            </div>
            <div style="display:grid;grid-template-columns:1.4fr 70px 70px;gap:6px;align-items:center;font-size:12px;">
              <div class="muted" style="font-weight:700;">Permiso</div><div class="muted" style="font-weight:700;">Permitir</div><div class="muted" style="font-weight:700;">Denegar</div>
              <ng-container *ngFor="let c of capCatalog">
                <div>{{c.l}}</div>
                <div><input type="checkbox" [checked]="overrideAllow[c.k]" (change)="toggleOverride('allow', c.k, $any($event.target).checked)"></div>
                <div><input type="checkbox" [checked]="overrideDeny[c.k]" (change)="toggleOverride('deny', c.k, $any($event.target).checked)"></div>
              </ng-container>
            </div>
          </div>
        </details>
        <div *ngIf="formError" class="alert alert-error">{{formError}}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-primary" (click)="save()" [disabled]="saving">{{saving ? 'Guardando...' : (form.id ? 'Guardar cambios' : 'Crear membresía')}}</button>
          <button class="btn" *ngIf="form.id" (click)="resetForm()">Cancelar</button>
        </div>
      </div>
    </div>
  </div>
  `,
})
export class UsersPage implements OnInit {
  auth = inject(AuthService);
  private http = inject(HttpClient);
  private router = inject(Router);
  apiBase = this.auth.apiBase;

  users: User[] = [];
  memberships: Membership[] = [];
  branches: Branch[] = [];
  cashRegisters: any[] = [];
  loadingUsers = false;
  loadingMemberships = false;
  saving = false;
  error = '';
  notice = '';
  formError = '';
  form: any = { id: '', user: '', role: 'cashier', branch: '', is_active: true, capability_overrides: '{"allow":[],"deny":[]}' };
  capCatalog = [
    {k:'view_sales',l:'Ver ventas'},{k:'create_sales',l:'Crear ventas'},{k:'void_sales',l:'Anular ventas'},
    {k:'view_cash',l:'Ver caja'},{k:'open_cash',l:'Abrir caja'},{k:'close_cash',l:'Cerrar caja'},
    {k:'view_inventory',l:'Ver inventario'},{k:'manage_inventory',l:'Ajustar inventario'},
    {k:'manage_products',l:'Gestionar productos'},{k:'view_customers',l:'Ver clientes'},{k:'manage_customers',l:'Gestionar clientes'},
    {k:'view_purchases',l:'Ver compras'},{k:'manage_purchases',l:'Gestionar compras'},{k:'void_purchases',l:'Anular compras/pagos'},
    {k:'view_expenses',l:'Ver gastos'},{k:'manage_expenses',l:'Gestionar gastos'},
    {k:'view_reports',l:'Ver reportes'},{k:'view_audit',l:'Ver auditoría'},{k:'view_costs',l:'Ver costos'},
    {k:'manage_users',l:'Gestionar usuarios'},{k:'manage_settings',l:'Gestionar configuración'},
  ];
  overrideAllow: Record<string, boolean> = {};
  overrideDeny: Record<string, boolean> = {};
  userForm: any = { id:'', username:'', password:'', email:'', first_name:'', last_name:'', phone:'', is_active:true, role:'cashier', branch:'' };
  savingUser = false; userFormError=''; userFormNotice='';

  ngOnInit() { this.loadAll(); }
  private h() { return this.auth.headers(); }

  loadAll() { this.loadUsers(); this.loadMemberships(); this.loadBranches(); this.loadCashRegisters(); }

  private companyParam() {
    const cid = this.auth.companyId();
    return cid ? `?company=${encodeURIComponent(cid)}` : '';
  }

  loadUsers() {
    this.loadingUsers = true;
    this.http.get<any>(`${this.apiBase}/users/${this.companyParam()}`, this.h()).subscribe({
      next: (r) => { this.users = r.results ?? r; this.loadingUsers = false; },
      error: (e) => { this.loadingUsers = false; this.error = this.fmtErr(e); }
    });
  }
  loadMemberships() {
    this.loadingMemberships = true;
    this.http.get<any>(`${this.apiBase}/memberships/${this.companyParam()}`, this.h()).subscribe({
      next: (r) => { this.memberships = r.results ?? r; this.loadingMemberships = false; },
      error: (e) => { this.loadingMemberships = false; this.error = this.fmtErr(e); }
    });
  }
  loadBranches() {
    this.http.get<any>(`${this.apiBase}/branches/${this.companyParam()}`, this.h()).subscribe({
      next: (r) => { this.branches = r.results ?? r; },
      error: () => {}
    });
  }
  loadCashRegisters() {
    this.http.get<any>(`${this.apiBase}/cash-registers/${this.companyParam()}`, this.h()).subscribe({
      next: (r) => { this.cashRegisters = r.results ?? r; },
      error: () => {}
    });
  }

  userName(id: string) {
    const u = this.users.find(x => x.id === id);
    return u ? `${u.username}` : id.slice(0, 8);
  }
  branchName(id: string | null) {
    if (!id) return 'Todas';
    return this.branches.find(b => b.id === id)?.name || id.slice(0, 8);
  }
  roleLabel(r: string) {
    const map: any = { owner:'Owner', admin:'Admin', supervisor:'Supervisor', cashier:'Cajero', warehouse:'Almacén / Inventario', auditor:'Auditor (solo lectura)' };
    return map[r] || r;
  }

  edit(m: Membership) {
    const ov = m.capability_overrides || {allow:[],deny:[]};
    this.form = { id: m.id, user: m.user, role: m.role, branch: m.branch || '', default_cash_register: (m as any).default_cash_register || '', is_active: m.is_active, capability_overrides: JSON.stringify(ov) };
    this.syncOverrideMaps(ov);
    this.formError = ''; this.notice = '';
  }
  resetForm() { this.form = { id:'', user:'', role:'cashier', branch:'', default_cash_register:'', is_active:true, capability_overrides: '{"allow":[],"deny":[]}' }; this.overrideAllow={}; this.overrideDeny={}; this.formError=''; }
  syncOverrideMaps(ov:any){
    this.overrideAllow={}; this.overrideDeny={};
    for(const k of (ov?.allow||[])) this.overrideAllow[k]=true;
    for(const k of (ov?.deny||[])) this.overrideDeny[k]=true;
  }
  resetOverrides(){ this.overrideAllow={}; this.overrideDeny={}; this.form.capability_overrides='{"allow":[],"deny":[]}'; }
  toggleOverride(kind:'allow'|'deny', cap:string, checked:boolean){
    const map = kind==='allow' ? this.overrideAllow : this.overrideDeny;
    map[cap]=checked;
    if(checked){ const other = kind==='allow'?this.overrideDeny:this.overrideAllow; other[cap]=false; }
    const allow = Object.keys(this.overrideAllow).filter(k=>this.overrideAllow[k]);
    const deny = Object.keys(this.overrideDeny).filter(k=>this.overrideDeny[k]);
    this.form.capability_overrides = JSON.stringify({allow, deny});
  }

  save() {
    if (this.saving) return;
    this.formError = ''; this.notice = '';
    if (!this.form.user) { this.formError = 'Selecciona un usuario.'; return; }
    if (!this.form.role) { this.formError = 'Selecciona un rol.'; return; }
    const payload: any = {
      user: this.form.user,
      company: this.auth.companyId(),
      branch: this.form.branch || null,
      default_cash_register: this.form.default_cash_register || null,
      role: this.form.role,
      is_active: !!this.form.is_active,
      capability_overrides: (()=>{ try { return JSON.parse(this.form.capability_overrides || '{"allow":[],"deny":[]}'); } catch { return {allow:[],deny:[]}; } })(),
    };
    this.saving = true;
    const req = this.form.id
      ? this.http.patch<any>(`${this.apiBase}/memberships/${this.form.id}/`, payload, this.h())
      : this.http.post<any>(`${this.apiBase}/memberships/`, payload, this.h());
    req.subscribe({
      next: () => {
        this.saving = false;
        this.notice = this.form.id ? 'Membresía actualizada.' : 'Membresía creada.';
        this.resetForm();
        this.loadMemberships();
      },
      error: (e) => { this.saving = false; this.formError = this.fmtErr(e); }
    });
  }

  saveUser() {
    if (this.savingUser) return;
    this.userFormError=''; this.userFormNotice='';
    if (!this.userForm.username.trim()) { this.userFormError='Usuario requerido.'; return; }
    if (!this.userForm.id && (!this.userForm.password || this.userForm.password.length < 8)) { this.userFormError='Contraseña mínima 8 caracteres.'; return; }
    if (this.userForm.id && this.userForm.password && this.userForm.password.length < 8) { this.userFormError='Contraseña mínima 8 caracteres.'; return; }
    this.savingUser = true;
    const payload:any = { username:this.userForm.username, email:this.userForm.email, first_name:this.userForm.first_name, last_name:this.userForm.last_name, phone:this.userForm.phone, is_active:this.userForm.is_active };
    if (this.userForm.password) payload.password = this.userForm.password;
    const isEdit = !!this.userForm.id;
    const req = isEdit
      ? this.http.patch<any>(`${this.apiBase}/users/${this.userForm.id}/`, payload, this.h())
      : this.http.post<any>(`${this.apiBase}/users/`, { ...payload, password: this.userForm.password }, this.h());
    req.subscribe({
      next: (u) => {
        if (isEdit) {
          this.savingUser=false;
          this.userFormNotice='Usuario actualizado.';
          this.resetUserForm();
          this.loadUsers();
          return;
        }
        // create membership in active company (single-step flow)
        const memPayload:any = {
          user: u.id,
          company: this.auth.companyId(),
          role: this.userForm.role || 'cashier',
          is_active: true,
          branch: this.userForm.branch || null,
        };
        if (!memPayload.branch) memPayload.branch = null;
        this.http.post<any>(`${this.apiBase}/memberships/`, memPayload, this.h()).subscribe({
          next: () => {
            this.savingUser=false;
            this.userFormNotice=`Usuario ${u.username} creado y agregado al negocio.`;
            this.resetUserForm(false);
            this.loadUsers();
            this.loadMemberships();
          },
          error: (e) => {
            this.savingUser=false;
            // user was created but membership failed
            if (!this.users.find(x=>x.id===u.id)) this.users = [u, ...this.users];
            this.form.user = u.id;
            this.userFormError = 'Usuario creado, pero no se pudo asignar el rol: ' + this.fmtErr(e);
            this.resetUserForm(false);
          }
        });
      },
      error: (e) => { this.savingUser=false; this.userFormError=this.fmtErr(e); }
    });
  }

  editUser(u:any) {
    this.userForm = { id:u.id, username:u.username||'', password:'', email:u.email||'', first_name:u.first_name||'', last_name:u.last_name||'', phone:u.phone||'', is_active: u.is_active!==false };
    this.userFormError=''; this.userFormNotice='';
  }
  resetUserForm(clearNotice=true){ this.userForm = { id:'', username:'', password:'', email:'', first_name:'', last_name:'', phone:'', is_active:true, role:'cashier', branch:'' }; this.userFormError=''; if (clearNotice) this.userFormNotice=''; }

  deleteUser(u:any) {
    if (!confirm(`¿Eliminar/desactivar usuario ${u.username}?`)) return;
    this.http.delete(`${this.apiBase}/users/${u.id}/`, this.h()).subscribe({
      next: () => { this.userFormNotice='Usuario eliminado/desactivado.'; this.loadUsers(); this.loadMemberships(); },
      error: (e) => { this.userFormError=this.fmtErr(e); }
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
