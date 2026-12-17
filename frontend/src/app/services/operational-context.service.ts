import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, shareReplay, map, catchError, tap } from 'rxjs';
import { AuthService } from './auth.service';

export type ContextValidationStatus = 'valid' | 'invalid' | 'network_error' | 'unauthorized' | 'forbidden';

@Injectable({ providedIn: 'root' })
export class OperationalContextService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  readonly message = signal('');
  private inflight$: Observable<ContextValidationStatus> | null = null;

  clearMessage() { this.message.set(''); }

  validate(force = false): Observable<ContextValidationStatus> {
    const terminalId = this.auth.terminalId();
    const registerId = this.auth.cashRegisterId();
    const sessionId = this.auth.cashSessionId();
    const companyId = this.auth.companyId();
    const branchId = this.auth.branchId();

    if (!terminalId || !registerId || !sessionId || !companyId || !branchId) {
      this.auth.clearOperationalContext();
      this.message.set('Debes completar la preparación operativa antes de entrar al POS.');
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
        this.auth.clearOperationalContext();
        this.message.set('La sesión de caja ya no es válida. Vuelve a preparar el contexto operativo.');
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
          this.message.set('La sesión de caja ya no existe. Debes abrir una nueva sesión.');
          return of('invalid' as const);
        }
        // network / 5xx / unknown: do NOT clear context
        this.message.set('No se pudo validar la sesión de caja por un problema de conexión. Intenta nuevamente.');
        return of('network_error' as const);
      }),
      tap(() => { this.inflight$ = null; }),
      shareReplay(1)
    );

    this.inflight$ = req$;
    return req$;
  }
}
