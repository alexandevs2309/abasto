import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { getBusinessProfile } from '../services/business-profile';

type CashMovement = { id:string; movement_type:string; amount:string; reason:string; reference_type:string; reference_id:string; created_at:string; created_by_username?:string; };
type CashSession = {
  id:string; company:string; branch:string; cash_register:string;
  opened_by:string; closed_by:string|null; status:'OPEN'|'CLOSED';
  opening_amount:string; expected_amount:string; counted_amount:string|null; difference_amount:string|null;
  opened_at:string; closed_at:string|null; note:string;
};

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
  <div class="page-header">
    <div>
      <p class="eyebrow">Caja · {{profile.label}}</p>
      <h1 class="page-title">Caja</h1>
      <p class="page-sub">{{profile.cashSubtitle}}</p>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <a class="btn btn-primary" routerLink="/setup">{{profile.cashMode==='simple' ? 'Abrir / preparar caja' : 'Preparar / abrir caja'}}</a>
      <button class="btn" (click)="loadSessions()">Actualizar</button>
    </div>
  </div>

  <div *ngIf="error" class="alert alert-error">{{error}}</div>
  <div *ngIf="notice" class="alert alert-success">{{notice}}</div>

  <div class="card" style="margin-bottom:16px;" [style.border]="profile.variant==='large' ? '2px solid var(--primary-border)' : ''">
    <div class="card-body inventory-summary" [style.grid-template-columns]="profile.variant==='large' ? 'repeat(2,minmax(0,1fr))' : ''">
      <div class="metric"><div class="metric-label">Sesiones abiertas</div><div class="metric-value" [style.font-size.px]="profile.variant==='large'?42:null" [style.color]="openCount()>0 ? 'var(--success)' : 'var(--danger)'">{{openCount()}}</div></div>
      <div class="metric"><div class="metric-label">Sesiones cerradas</div><div class="metric-value" [style.font-size.px]="profile.variant==='large'?42:null">{{closedCount()}}</div></div>
      <div class="metric" *ngIf="profile.variant!=='large'"><div class="metric-label">Diferencia última cerrada</div><div class="metric-value">{{lastClosedDiff()}}</div></div>
      <div class="metric" *ngIf="profile.variant!=='large'"><div class="metric-label">Sesión activa (contexto)</div><div class="metric-value" [style.font-size.px]="profile.cashMode==='dense' ? 12 : 14" style="font-family:var(--mono);">{{activeContextId() ? (profile.cashShowSessionId ? activeContextId() : (activeContextId() | slice:0:8) + '…') : '—'}}</div></div>
    </div>
  </div>

  <div class="inventory-grid">
    <div class="card">
      <div class="card-header">
        <h2 class="card-title">Sesiones</h2>
        <div style="display:flex;gap:8px;align-items:center;">
          <select class="input" style="width:auto;min-width:140px;" [(ngModel)]="statusFilter" (ngModelChange)="applyFilter()">
            <option value="">Todas</option>
            <option value="OPEN">Abiertas</option>
            <option value="CLOSED">Cerradas</option>
          </select>
          <span class="muted" style="font-size:12px;">{{filtered.length}}</span>
        </div>
      </div>
      <div class="card-body" *ngIf="loading">Cargando sesiones...</div>
      <div class="table-wrap" *ngIf="!loading">
        <table [style.font-size.px]="profile.cashMode==='dense' ? 12 : 13">
          <thead><tr><th>Estado</th><th>Apertura</th><th *ngIf="profile.cashMode!=='simple'">Cierre</th><th>Esperado</th><th>Diferencia</th><th></th></tr></thead>
          <tbody>
            <tr *ngFor="let s of filtered" (click)="selectSession(s.id)" style="cursor:pointer;">
              <td><span class="badge" [class.badge-success]="s.status==='OPEN'" [class.badge-danger]="s.status==='CLOSED'">{{s.status==='OPEN'?'Abierta':'Cerrada'}}</span></td>
              <td style="font-size:12px;">{{s.opened_at | date:(profile.cashMode==='simple' ? 'dd/MM, h:mm a' : 'short')}}</td>
              <td *ngIf="profile.cashMode!=='simple'" style="font-size:12px;">{{s.closed_at ? (s.closed_at | date:'short') : '—'}}</td>
              <td [style.font-weight]="profile.cashMode==='simple' ? '700' : null">{{s.expected_amount}}</td>
              <td>
                <span *ngIf="s.difference_amount !== null" [style.color]="isDiffOk(s) ? '#2a7a2a' : '#b42318'" [style.font-weight]="profile.cashMode==='simple' ? '700' : null">{{s.difference_amount}}</span>
                <span *ngIf="s.difference_amount === null" class="muted">—</span>
              </td>
              <td><button class="btn btn-sm" (click)="selectSession(s.id); $event.stopPropagation()">Ver</button></td>
            </tr>
            <tr *ngIf="filtered.length===0"><td [attr.colspan]="profile.cashMode==='simple' ? 5 : 6" class="empty">No hay sesiones para mostrar.</td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <div style="display:grid;gap:16px;">
      <div class="card">
        <div class="card-header"><h2 class="card-title">Detalle de sesión</h2></div>
        <div class="card-body muted" *ngIf="!selected">Selecciona una sesión.</div>
        <div class="card-body" *ngIf="selected">
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;margin-bottom:10px;">
            <div>
              <div class="label">Sesión</div>
              <strong style="font-family:var(--mono);font-size:12px;">{{selected.id}}</strong>
            </div>
            <span class="badge" [class.badge-success]="selected.status==='OPEN'" [class.badge-danger]="selected.status==='CLOSED'">{{selected.status==='OPEN'?'Abierta':'Cerrada'}}</span>
          </div>
          <div style="display:grid;gap:8px;font-size:13px;">
            <div *ngIf="profile.cashShowSessionId"><span class="muted">Caja:</span> <span style="font-family:var(--mono);font-size:11px;">{{selected.cash_register}}</span></div>
            <div><span class="muted">Abierta:</span> {{selected.opened_at | date:'short'}}</div>
            <div><span class="muted">Cerrada:</span> {{selected.closed_at ? (selected.closed_at | date:'short') : '—'}}</div>
            <div><span class="muted">Monto inicial:</span> <strong>{{selected.opening_amount}}</strong></div>
            <div><span class="muted">Esperado en caja:</span> <strong [style.font-size.px]="profile.cashMode==='simple' ? 18 : null">{{selected.expected_amount}}</strong></div>
            <div><span class="muted">Contado:</span> <strong [style.font-size.px]="profile.cashMode==='simple' ? 18 : null">{{selected.counted_amount ?? '—'}}</strong></div>
            <div><span class="muted">Diferencia:</span>
              <strong *ngIf="selected.difference_amount !== null" [style.color]="isDiffOk(selected) ? '#2a7a2a' : '#b42318'" [style.font-size.px]="profile.cashMode==='simple' ? 18 : null">{{selected.difference_amount}}</strong>
              <span *ngIf="selected.difference_amount === null">—</span>
            </div>
            <div *ngIf="selected.note"><span class="muted">Nota:</span> {{selected.note}}</div>
          </div>
          <div style="margin-top:14px;">
            <div class="label" style="margin-bottom:6px;">Movimientos de caja</div>
            <div *ngIf="loadingMovements" class="muted" style="font-size:12px;">Cargando movimientos...</div>
            <div class="table-wrap" *ngIf="!loadingMovements">
              <table>
                <thead><tr><th>Fecha</th><th>Tipo</th><th>Monto</th><th>Referencia</th></tr></thead>
                <tbody>
                  <tr *ngFor="let m of movements">
                    <td style="font-size:12px;">{{m.created_at | date:'short'}}</td>
                    <td>{{m.movement_type}}</td>
                    <td>{{m.amount}}</td>
                    <td style="font-size:12px;">{{m.reference_type}}<span *ngIf="m.reference_id"> / {{m.reference_id | slice:0:8}}</span></td>
                  </tr>
                  <tr *ngIf="movements.length===0"><td colspan="4" class="empty">Sin movimientos.</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div class="card" *ngIf="selected && selected.status==='OPEN'">
        <div class="card-header"><h2 class="card-title">Movimiento manual</h2></div>
        <div class="card-body">
          <p class="muted" style="font-size:12px;margin-top:0;">Registra ingreso/egreso manual (gasto, retiro, depósito interno). No reemplaza compras ni ventas.</p>
          <div class="field"><label class="label">Tipo</label><select class="input" [(ngModel)]="moveType"><option value="IN">Ingreso (IN)</option><option value="OUT">Egreso (OUT)</option></select></div>
          <div class="field"><label class="label">Monto</label><input class="input" type="number" min="0" step="0.01" [(ngModel)]="moveAmount"></div>
          <div class="field"><label class="label">Motivo</label><input class="input" [(ngModel)]="moveReason" placeholder="Motivo"></div>
          <div *ngIf="moveError" class="alert alert-error">{{moveError}}</div>
          <div *ngIf="moveNotice" class="alert alert-success">{{moveNotice}}</div>
          <button class="btn" (click)="saveMovement()" [disabled]="savingMove">{{savingMove?'Guardando...':'Registrar movimiento'}}</button>
        </div>
      </div>

      <div class="card" *ngIf="selected && selected.status==='OPEN'">
        <div class="card-header"><h2 class="card-title">Cerrar sesión</h2></div>
        <div class="card-body">
          <p class="muted" style="font-size:12px;margin-top:0;">Cuenta el efectivo y registra el monto contado. El backend calcula esperado y diferencia.</p>
          <div class="field">
            <label class="label">Monto contado</label>
            <input class="input" type="number" min="0" step="0.01" [(ngModel)]="countedAmount" placeholder="0.00">
          </div>
          <div class="field">
            <label class="label">Nota de cierre (opcional)</label>
            <input class="input" [(ngModel)]="closeNote" placeholder="Observación">
          </div>
          <div *ngIf="closeError" class="alert alert-error">{{closeError}}</div>
          <div *ngIf="closeNotice" class="alert alert-success">{{closeNotice}}</div>
          <button class="btn btn-primary" (click)="closeSession()" [disabled]="savingClose">{{savingClose ? 'Cerrando...' : 'Cerrar caja'}}</button>
        </div>
      </div>

      <div class="card" *ngIf="selected && selected.status==='CLOSED'">
        <div class="card-header"><h2 class="card-title">Resultado de cierre</h2></div>
        <div class="card-body">
          <div style="display:grid;gap:8px;font-size:13px;">
            <div><span class="muted">Esperado:</span> {{selected.expected_amount}}</div>
            <div><span class="muted">Contado:</span> {{selected.counted_amount ?? '—'}}</div>
            <div><span class="muted">Diferencia:</span> <strong [style.color]="isDiffOk(selected) ? '#2a7a2a' : '#b42318'">{{selected.difference_amount ?? '—'}}</strong></div>
          </div>
        </div>
      </div>
    </div>
  </div>
  `,
})
export class CashPage implements OnInit {
  auth = inject(AuthService);
  private http = inject(HttpClient);
  private router = inject(Router);
  apiBase = this.auth.apiBase;
  profile = getBusinessProfile(this.auth.businessType());

  sessions: CashSession[] = [];
  filtered: CashSession[] = [];
  selected: CashSession | null = null;
  loading = false;
  error = '';
  notice = '';
  statusFilter = '';
  countedAmount = '';
  closeNote = '';
  savingClose = false;
  closeError = '';
  closeNotice = '';
  movements: CashMovement[] = [];
  loadingMovements = false;
  moveType='IN'; moveAmount=''; moveReason=''; savingMove=false; moveError=''; moveNotice='';

  ngOnInit() { this.loadSessions(); }
  private h() { return this.auth.headers(); }

  loadSessions() {
    this.loading = true; this.error = '';
    const params = new URLSearchParams();
    if (this.statusFilter) params.set('status', this.statusFilter);
    const q = params.toString() ? `?${params.toString()}` : '';
    this.http.get<any>(`${this.apiBase}/cash-sessions/${q}`, this.h()).subscribe({
      next: (r) => {
        this.sessions = r.results ?? r;
        this.filtered = this.sessions;
        this.loading = false;
        if (this.selected) {
          const fresh = this.sessions.find(s => s.id === this.selected!.id);
          if (fresh) this.selected = fresh;
        }
      },
      error: (e) => { this.loading = false; this.error = this.fmtErr(e); }
    });
  }

  applyFilter() { this.loadSessions(); }

  selectSession(id: string) {
    this.closeError = ''; this.closeNotice = '';
    this.http.get<CashSession>(`${this.apiBase}/cash-sessions/${id}/`, this.h()).subscribe({
      next: (s) => { this.selected = s; this.countedAmount = s.counted_amount ?? s.expected_amount ?? ''; this.loadMovements(id); },
      error: (e) => { this.error = this.fmtErr(e); }
    });
  }

  loadMovements(sessionId: string) {
    this.loadingMovements = true;
    this.http.get<any>(`${this.apiBase}/cash-movements/?session=${sessionId}`, this.h()).subscribe({
      next: (r) => { this.movements = r.results ?? r; this.loadingMovements = false; },
      error: () => { this.movements = []; this.loadingMovements = false; }
    });
  }

  saveMovement() {
    if (!this.selected || this.savingMove) return;
    this.moveError=''; this.moveNotice='';
    const amount = Number(this.moveAmount);
    if (!this.moveAmount || Number.isNaN(amount) || amount <= 0) { this.moveError='Monto inválido.'; return; }
    if (!this.moveReason.trim()) { this.moveError='Motivo requerido.'; return; }
    this.savingMove = true;
    this.http.post<any>(`${this.apiBase}/cash-movements/`, {
      session: this.selected.id, movement_type: this.moveType, amount: this.moveAmount,
      reason: this.moveReason, reference_type: 'MANUAL', reference_id: '', idempotency_key: crypto.randomUUID()
    }, this.h()).subscribe({
      next: () => { this.savingMove=false; this.moveNotice='Movimiento registrado.'; this.moveAmount=''; this.moveReason=''; this.loadMovements(this.selected!.id); this.selectSession(this.selected!.id); this.loadSessions(); },
      error: (e) => { this.savingMove=false; this.moveError=this.fmtErr(e); }
    });
  }

  closeSession() {
    if (!this.selected || this.savingClose) return;
    const amount = Number(this.countedAmount);
    if (this.countedAmount === '' || Number.isNaN(amount) || amount < 0) { this.closeError = 'Monto contado inválido.'; return; }
    this.savingClose = true; this.closeError = ''; this.closeNotice = '';
    this.http.post<any>(`${this.apiBase}/cash-sessions/${this.selected.id}/close/`, {
      counted_amount: this.countedAmount,
      note: this.closeNote || ''
    }, this.h()).subscribe({
      next: (s) => {
        this.savingClose = false;
        this.closeNotice = `Sesión cerrada. Diferencia: ${s.difference_amount}`;
        this.closeNote = '';
        // if context session was closed, clear it
        if (this.auth.cashSessionId() === s.id) {
          localStorage.removeItem('colmado_cash_session');
        }
        this.loadSessions();
        this.selected = s;
      },
      error: (e) => { this.savingClose = false; this.closeError = this.fmtErr(e); }
    });
  }

  openCount() { return this.sessions.filter(s => s.status === 'OPEN').length; }
  closedCount() { return this.sessions.filter(s => s.status === 'CLOSED').length; }
  lastClosedDiff() {
    const c = this.sessions.find(s => s.status === 'CLOSED' && s.difference_amount !== null);
    return c ? c.difference_amount : '—';
  }
  activeContextId() { return this.auth.cashSessionId(); }
  isDiffOk(s: CashSession) { return Number(s.difference_amount || 0) === 0; }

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
