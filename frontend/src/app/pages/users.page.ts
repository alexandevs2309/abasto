import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

type User = { id:string; username:string; email:string; first_name:string; last_name:string; is_active:boolean; };
type Membership = { id:string; user:string; company:string; branch:string|null; role:string; is_active:boolean; created_at:string; };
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
        <div class="card-header"><h2 class="card-title">Nuevo usuario</h2></div>
        <div class="card-body">
          <p class="muted" style="font-size:12px;margin-top:0;">Crea el usuario (cuenta). Luego asigna membresía en la sección derecha.</p>
          <div class="field"><label class="label">Usuario</label><input class="input" [(ngModel)]="userForm.username"></div>
          <div class="field"><label class="label">Contraseña</label><input class="input" type="password" [(ngModel)]="userForm.password"></div>
          <div class="field"><label class="label">Email</label><input class="input" [(ngModel)]="userForm.email"></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div class="field"><label class="label">Nombre</label><input class="input" [(ngModel)]="userForm.first_name"></div>
            <div class="field"><label class="label">Apellido</label><input class="input" [(ngModel)]="userForm.last_name"></div>
          </div>
          <div *ngIf="userFormError" class="alert alert-error">{{userFormError}}</div>
          <div *ngIf="userFormNotice" class="alert alert-success">{{userFormNotice}}</div>
          <button class="btn btn-primary" (click)="saveUser()" [disabled]="savingUser">{{savingUser ? 'Creando...' : 'Crear usuario'}}</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Membresías</h2><span class="muted" style="font-size:12px;">{{memberships.length}}</span></div>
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
        <p class="muted" style="font-size:12px;margin-top:0;">Solo owner/admin puede crear o editar membresías (backend). La empresa se fija al contexto actual.</p>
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
          </select>
        </div>
        <div class="field">
          <label class="label">Sucursal (opcional)</label>
          <select class="input" [(ngModel)]="form.branch">
            <option value="">Todas / sin sucursal fija</option>
            <option *ngFor="let b of branches" [value]="b.id">{{b.name}}</option>
          </select>
        </div>
        <div class="field" style="display:flex;gap:8px;align-items:center;">
          <input type="checkbox" [(ngModel)]="form.is_active" id="mactive">
          <label for="mactive" class="label" style="margin:0;">Membresía activa</label>
        </div>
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
  loadingUsers = false;
  loadingMemberships = false;
  saving = false;
  error = '';
  notice = '';
  formError = '';
  form: any = { id: '', user: '', role: 'cashier', branch: '', is_active: true };
  userForm: any = { username:'', password:'', email:'', first_name:'', last_name:'' };
  savingUser = false; userFormError=''; userFormNotice='';

  ngOnInit() { this.loadAll(); }
  private h() { return this.auth.headers(); }

  loadAll() { this.loadUsers(); this.loadMemberships(); this.loadBranches(); }

  loadUsers() {
    this.loadingUsers = true;
    this.http.get<any>(`${this.apiBase}/users/`, this.h()).subscribe({
      next: (r) => { this.users = r.results ?? r; this.loadingUsers = false; },
      error: (e) => { this.loadingUsers = false; this.error = this.fmtErr(e); }
    });
  }
  loadMemberships() {
    this.loadingMemberships = true;
    this.http.get<any>(`${this.apiBase}/memberships/`, this.h()).subscribe({
      next: (r) => { this.memberships = r.results ?? r; this.loadingMemberships = false; },
      error: (e) => { this.loadingMemberships = false; this.error = this.fmtErr(e); }
    });
  }
  loadBranches() {
    this.http.get<any>(`${this.apiBase}/branches/`, this.h()).subscribe({
      next: (r) => { this.branches = r.results ?? r; },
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
    const map: any = { owner:'Owner', admin:'Admin', supervisor:'Supervisor', cashier:'Cajero' };
    return map[r] || r;
  }

  edit(m: Membership) {
    this.form = { id: m.id, user: m.user, role: m.role, branch: m.branch || '', is_active: m.is_active };
    this.formError = ''; this.notice = '';
  }
  resetForm() { this.form = { id:'', user:'', role:'cashier', branch:'', is_active:true }; this.formError=''; }

  save() {
    if (this.saving) return;
    this.formError = ''; this.notice = '';
    if (!this.form.user) { this.formError = 'Selecciona un usuario.'; return; }
    if (!this.form.role) { this.formError = 'Selecciona un rol.'; return; }
    const payload: any = {
      user: this.form.user,
      company: this.auth.companyId(),
      branch: this.form.branch || null,
      role: this.form.role,
      is_active: !!this.form.is_active,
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
    if (!this.userForm.password || this.userForm.password.length < 8) { this.userFormError='Contraseña mínima 8 caracteres.'; return; }
    this.savingUser = true;
    this.http.post<any>(`${this.apiBase}/users/`, this.userForm, this.h()).subscribe({
      next: (u) => { this.savingUser=false; this.userFormNotice=`Usuario ${u.username} creado.`; this.userForm={username:'',password:'',email:'',first_name:'',last_name:''}; this.loadUsers(); },
      error: (e) => { this.savingUser=false; this.userFormError=this.fmtErr(e); }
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
