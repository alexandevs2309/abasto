import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../services/auth.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="login-wrap">
    <div class="login-panel">
      <form class="login-card" (ngSubmit)="submit()">
        <div class="login-brand">
          <div class="login-brand-mark">
            <img src="assets/abasto-icon.svg" alt="Abasto" style="width:72px;height:72px;flex-shrink:0;">
            <div>
              <h1>ABASTO</h1>
              <p>Sistema de gestión comercial</p>
            </div>
          </div>
          <p class="muted" style="margin:0;font-size:13px;">Inicia sesión para continuar con la operación de tu negocio.</p>
        </div>

        <div class="field">
          <label class="label" for="username">Usuario</label>
          <input class="input" id="username" [(ngModel)]="username" name="username" required autocomplete="username" placeholder="Ingresa tu usuario">
        </div>
        <div class="field">
          <label class="label" for="password">Contraseña</label>
          <input class="input" id="password" [(ngModel)]="password" name="password" type="password" required autocomplete="current-password" placeholder="Ingresa tu contraseña">
        </div>
        <label style="display:flex;gap:8px;align-items:center;margin:6px 0 14px;font-size:13px;color:var(--text-muted);">
          <input type="checkbox" [(ngModel)]="remember" name="remember"> Recordar usuario
        </label>

        <div *ngIf="mode==='register'" style="margin-top:6px;padding-top:10px;border-top:1px solid var(--line);">
          <div class="field"><label class="label">Nombre de tu negocio</label><input class="input" [(ngModel)]="companyName" name="companyName" placeholder="Ej: Colmado La Esquina"></div>
          <div class="field"><label class="label">Tipo de negocio</label>
            <select class="input" [(ngModel)]="businessType" name="businessType">
              <option value="colmado">Colmado</option>
              <option value="minimarket">Minimarket</option>
              <option value="supermarket">Supermercado</option>
            </select>
          </div>
        </div>

        <div *ngIf="error" class="alert alert-error">{{error}}</div>

        <button class="btn btn-primary btn-block" type="submit" [disabled]="loading || !username || !password" style="min-height:44px;">
          {{loading ? 'Verificando acceso...' : (mode==='login' ? 'Iniciar sesión' : 'Crear cuenta y negocio')}}
        </button>

        <div style="margin-top:14px;text-align:center;font-size:13px;">
          <a href="#" (click)="toggleMode($event)" style="color:var(--primary);font-weight:700;text-decoration:none;">
            {{mode==='login' ? '¿Primera vez? Crear cuenta' : 'Ya tengo cuenta'}}
          </a>
        </div>

        <p class="muted" style="margin:16px 0 0;font-size:12px;line-height:1.6;">Acceso autorizado. La actividad puede quedar registrada para auditoría.</p>
      </form>
    </div>
    <div class="login-aside">
      <div>
        <div style="font-size:12px;text-transform:uppercase;letter-spacing:.12em;color:#8ed7b6;margin-bottom:16px;font-weight:700;">Retail Operating System</div>
        <h2>Tu negocio.<br>Todo en orden.</h2>
        <p>ABASTO centraliza ventas, caja, inventario y clientes en una plataforma diseñada para la operación diaria de colmados y comercios en República Dominicana.</p>
        <div class="aside-points">
          <div class="point"><span class="point-dot"></span><span>Punto de venta rápido y claro para la caja.</span></div>
          <div class="point"><span class="point-dot"></span><span>Control de inventario, movimientos y existencias.</span></div>
          <div class="point"><span class="point-dot"></span><span>Sesiones de caja, ventas y trazabilidad operativa.</span></div>
        </div>
      </div>
      <div class="login-aside-foot">
        <span>ABASTO</span>
        <span>Ventas · Caja · Inventario</span>
        <span>Multi-sucursal</span>
      </div>
    </div>
  </div>
  `,
})
export class LoginPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  private http = inject(HttpClient);
  username = localStorage.getItem('colmado_remember_user') || '';
  password = '';
  remember = !!localStorage.getItem('colmado_remember_user');
  error = '';
  loading = false;
  mode: 'login' | 'register' = 'login';
  companyName = '';
  businessType = 'colmado';

  constructor() {
    if (this.auth.isAuthenticated) this.router.navigateByUrl(this.auth.landingRoute());
  }

  toggleMode(e: Event) { e.preventDefault(); this.mode = this.mode === 'login' ? 'register' : 'login'; this.error=''; }

  submit() {
    this.error = '';
    if (this.mode === 'register' && !this.companyName.trim()) { this.error = 'Escribe el nombre de tu negocio.'; return; }
    this.loading = true;
    if (this.remember) localStorage.setItem('colmado_remember_user', this.username);
    else localStorage.removeItem('colmado_remember_user');
    if (this.mode === 'register') {
      this.http.post<any>(`${this.auth.apiBase}/auth/register/`, {
        username: this.username, password: this.password, company_name: this.companyName.trim(), business_type: this.businessType
      }).subscribe({
        next: (r) => {
          localStorage.setItem('colmado_token', r.token);
          this.auth.token.set(r.token);
          this.auth.me.set({ user: r.user, memberships: r.memberships || [], capabilities: r.capabilities || [] });
          this.auth.capabilities.set(r.capabilities || []);
          const m = (r.memberships||[])[0];
          if (m) this.auth.selectCompany(m.company_id, m.branch_id || '');
          this.loading = false;
          this.router.navigateByUrl('/setup');
        },
        error: (e) => { this.loading = false; this.error = e?.error?.detail || 'No se pudo crear la cuenta.'; }
      });
      return;
    }
    this.auth.login(this.username, this.password).subscribe({
      next: () => { this.loading = false; this.router.navigateByUrl(this.auth.landingRoute()); },
      error: (e) => {
        this.loading = false;
        const msg = e?.error?.non_field_errors?.[0] || e?.error?.detail;
        this.error = msg || (e?.status === 400 ? 'Usuario o contraseña incorrectos.' : 'No se pudo conectar con el servidor.');
      },
    });
  }
}
