import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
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
            <div class="brand-logo">A</div>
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

        <div *ngIf="error" class="alert alert-error">{{error}}</div>

        <button class="btn btn-primary btn-block" type="submit" [disabled]="loading || !username || !password" style="min-height:44px;">
          {{loading ? 'Verificando acceso...' : 'Iniciar sesión'}}
        </button>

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
  username = '';
  password = '';
  error = '';
  loading = false;

  constructor() {
    if (this.auth.isAuthenticated) this.router.navigateByUrl(this.auth.hasOperationalContext ? '/pos' : '/setup');
  }

  submit() {
    this.error = '';
    this.loading = true;
    this.auth.login(this.username, this.password).subscribe({
      next: () => { this.loading = false; this.router.navigateByUrl(this.auth.hasOperationalContext ? '/pos' : '/setup'); },
      error: (e) => {
        this.loading = false;
        const msg = e?.error?.non_field_errors?.[0] || e?.error?.detail;
        this.error = msg || (e?.status === 400 ? 'Usuario o contraseña incorrectos.' : 'No se pudo conectar con el servidor.');
      },
    });
  }
}
