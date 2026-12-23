import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, shareReplay, map, catchError, tap, from, firstValueFrom } from 'rxjs';
import { AuthService } from './auth.service';

export type ContextValidationStatus = 'valid' | 'invalid' | 'network_error' | 'unauthorized' | 'forbidden';
export type ContextResolveStatus = 'ready' | 'needs_cash_session' | 'needs_setup' | 'network_error' | 'unauthorized';

@Injectable({ providedIn: 'root' })
export class OperationalContextService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  readonly message = signal('');
  private inflight$: Observable<ContextValidationStatus> | null = null;
  private resolving$: Observable<ContextResolveStatus> | null = null;

  clearMessage() { this.message.set(''); }

  validate(force = false): Observable<ContextValidationStatus> {
    const terminalId = this.auth.terminalId();
    const registerId = this.auth.cashRegisterId();
    const sessionId = this.auth.cashSessionId();
    const companyId = this.auth.companyId();
    const branchId = this.auth.branchId();

    if (!terminalId || !registerId || !sessionId || !companyId || !branchId) {
      this.auth.clearOperationalContext();
      this.message.set('Falta contexto operativo. Selecciona sucursal/terminal/caja y abre una sesión de caja.');
      return of('invalid');
    }

    if (this.inflight$ && !force) return this.inflight$;

    const req$ = this.http.get<any>(`${this.auth.apiBase}/cash-sessions/${sessionId}/`, this.auth.headers()).pipe(
      map((s) => {
        const ok = s?.status === 'OPEN'
          && String(s?.cash_register) === String(registerId)
          && String(s?.company) === String(companyId)
          && String(s?.branch) === String(branchId);
        if (ok) {
          this.message.set('');
          return 'valid' as const;
        }
        // keep device context; only session is invalid
        this.auth.setOperationalContext({ cashSessionId: '' });
        this.message.set('La sesión de caja ya no es válida. Abre una nueva sesión de caja.');
        return 'invalid' as const;
      }),
      catchError((e) => {
        const status = e?.status;
        if (status === 401) {
          this.message.set('Tu sesión expiró. Inicia sesión nuevamente.');
          this.auth.logout();
          return of('unauthorized' as const);
        }
        if (status === 403) {
          this.auth.clearOperationalContext();
          this.message.set('No tienes acceso al contexto operativo seleccionado.');
          return of('forbidden' as const);
        }
        if (status === 404) {
          this.auth.clearOperationalContext();
          this.message.set('La sesión de caja ya no existe. Abre una nueva sesión.');
          return of('invalid' as const);
        }
        this.message.set('No se pudo validar la sesión de caja por conexión. Intenta nuevamente.');
        return of('network_error' as const);
      }),
      tap(() => { this.inflight$ = null; }),
      shareReplay(1)
    );

    this.inflight$ = req$;
    return req$;
  }

  /**
   * Auto-resolve device context (branch/terminal/register) when possible, then check for open cash session.
   * Does NOT open a cash session (that is an explicit user action).
   */
  ensureReady(force = false): Observable<ContextResolveStatus> {
    if (this.resolving$ && !force) return this.resolving$;
    const req$ = from(this.resolveInternal()).pipe(
      tap(() => { this.resolving$ = null; }),
      shareReplay(1)
    );
    this.resolving$ = req$;
    return req$;
  }

  private async resolveInternal(): Promise<ContextResolveStatus> {
    const api = this.auth.apiBase;
    const h = this.auth.headers();
    try {
      const companyId = this.auth.companyId();
      if (!companyId) {
        this.message.set('No hay empresa seleccionada.');
        return 'needs_setup';
      }

      // Resolve branch
      let branchId = this.auth.branchId();
      if (!branchId) {
        const r: any = await firstValueFrom(this.http.get<any>(`${api}/branches/`, h));
        const branches = (r?.results ?? r ?? []).filter((b: any) => String(b.company) === String(companyId) && b.is_active !== false);
        if (branches.length === 1) { branchId = String(branches[0].id); this.auth.selectCompany(companyId, branchId); }
        else if (branches.length === 0) { this.message.set('No hay sucursales configuradas. Crea una para comenzar.'); return 'needs_setup'; }
        else { this.message.set('Elige la sucursal (solo esta vez).'); return 'needs_setup'; }
      }

      // Resolve terminal
      let terminalId = this.auth.terminalId();
      let terminalName = this.auth.terminalName();
      if (!terminalId) {
        const r: any = await firstValueFrom(this.http.get<any>(`${api}/terminals/`, h));
        const terms = (r?.results ?? r ?? []).filter((t: any) => String(t.branch) === String(branchId) && t.is_active !== false);
        if (terms.length === 1) { terminalId = String(terms[0].id); terminalName = terms[0].name || ''; this.auth.setOperationalContext({ terminalId, terminalName }); }
        else if (terms.length === 0) { this.message.set('No hay terminales configuradas. Crea una para comenzar.'); return 'needs_setup'; }
        else { this.message.set('Elige la caja/terminal que usarás hoy (solo esta vez).'); return 'needs_setup'; }
      }

      // Resolve cash register
      let registerId = this.auth.cashRegisterId();
      let registerName = this.auth.cashRegisterName();
      if (!registerId) {
        const r: any = await firstValueFrom(this.http.get<any>(`${api}/cash-registers/`, h));
        const regs = (r?.results ?? r ?? []).filter((x: any) => String(x.terminal) === String(terminalId) && x.is_active !== false);
        if (regs.length === 1) { registerId = String(regs[0].id); registerName = regs[0].name || ''; this.auth.setOperationalContext({ cashRegisterId: registerId, cashRegisterName: registerName }); }
        else if (regs.length === 0) { this.message.set('No hay cajas registradoras configuradas. Crea una para comenzar.'); return 'needs_setup'; }
        else { this.message.set('Elige la caja registradora (solo esta vez).'); return 'needs_setup'; }
      }

      // Resolve open cash session
      let sessionId = this.auth.cashSessionId();
      if (sessionId) {
        // validate existing
        const status = await firstValueFrom(this.validate(true));
        if (status === 'valid') return 'ready';
        if (status === 'unauthorized') return 'unauthorized';
        if (status === 'network_error') return 'network_error';
        // invalid/forbidden cleared context; fallthrough to find open session
        sessionId = '';
      }

      // find existing open session for register
      const sr: any = await firstValueFrom(this.http.get<any>(`${api}/cash-sessions/?status=OPEN&cash_register=${encodeURIComponent(registerId)}`, h));
      const sessions = (sr?.results ?? sr ?? []).filter((s: any) => String(s.cash_register) === String(registerId) && s.status === 'OPEN');
      if (sessions.length > 0) {
        this.auth.setOperationalContext({ cashSessionId: String(sessions[0].id) });
        this.message.set('');
        return 'ready';
      }

      this.message.set('No hay una sesión de caja abierta. Abre caja para continuar.');
      return 'needs_cash_session';
    } catch (e: any) {
      const status = e?.status;
      if (status === 401) { this.auth.logout(); this.message.set('Tu sesión expiró.'); return 'unauthorized'; }
      this.message.set('No se pudo resolver el contexto operativo por conexión.');
      return 'network_error';
    }
  }
}
