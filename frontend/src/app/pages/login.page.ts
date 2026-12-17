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
          <h1>COLMADO OS</h1>
          <p>Accede a tu espacio de trabajo</p>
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

        <button class="btn btn-primary" type="submit" [disabled]="loading || !username || !password" style="width:100%;justify-content:center;">
          {{loading ? 'Verificando...' : 'Iniciar sesión'}}
        </button>

        <p class="muted" style="margin:16px 0 0;font-size:12px;">Uso autorizado. La actividad puede ser auditada.</p>
      </form>
    </div>
    <div class="login-aside">
      <div>
        <div style="font-size:12px;text-transform:uppercase;letter-spacing:.1em;color:#8fb5a8;margin-bottom:14px;font-weight:600;">Enterprise Retail Operating System</div>
        <h2>Control comercial claro, rápido y confiable.</h2>
        <p>COLMADO OS centraliza ventas, caja e inventario en una plataforma diseñada para operación diaria real.</p>
        <div class="aside-points">
          <div><span class="dot"></span>Operación de punto de venta ágil</div>
          <div><span class="dot"></span>Trazabilidad de caja y ventas</div>
          <div><span class="dot"></span>Base preparada para multi-sucursal</div>
        </div>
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
