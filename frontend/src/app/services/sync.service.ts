import { Injectable, signal, inject, NgZone, OnDestroy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { AuthService } from './auth.service';

export type SyncStatus = {
  outbox: { pending: number; failed: number; sent: number; blocked?: number };
  inbox: { total: number };
  last_sent_at: string | null;
  last_error?: string;
} | null;

type WorkerState = 'STOPPED' | 'STARTING' | 'IDLE' | 'CHECKING' | 'SYNCING' | 'RETRY_WAIT' | 'OFFLINE' | 'AUTH_REQUIRED' | 'SECURE_STORAGE_UNAVAILABLE' | 'ERROR' | 'WEB_MODE';

function isTauri(): boolean {
  const w = window as any;
  return typeof window !== 'undefined' && !!(w.__TAURI_INTERNALS__ || w.__TAURI__);
}

async function tauriInvoke<T>(cmd: string, args?: any): Promise<T> {
  const w = window as any;
  if (w.__TAURI_INTERNALS__?.invoke) return w.__TAURI_INTERNALS__.invoke(cmd, args ?? {});
  if (w.__TAURI__?.core?.invoke) return w.__TAURI__.core.invoke(cmd, args ?? {});
  throw new Error('Tauri invoke no disponible');
}

async function tauriListen(event: string, handler: (payload: any) => void): Promise<() => void> {
  const w = window as any;
  if (w.__TAURI__?.event?.listen) return await w.__TAURI__.event.listen(event, (e: any) => handler(e.payload));
  if (w.__TAURI_INTERNALS__?.listen) return await w.__TAURI_INTERNALS__.listen(event, (e: any) => handler(e.payload));
  // fallback: no-op listener
  return () => {};
}

@Injectable({ providedIn: 'root' })
export class SyncService implements OnDestroy {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private zone = inject(NgZone);

  readonly status = signal<SyncStatus>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly workerState = signal<WorkerState>('STOPPED');
  readonly lastAttemptAt = signal<string | null>(null);
  readonly nextRetryAt = signal<string | null>(null);
  readonly online = signal(typeof navigator !== 'undefined' ? navigator.onLine : true);
  readonly desktopMode = signal(isTauri());

  private timer: any = null;
  private running = false;
  private failures = 0;
  private destroyed = false;
  private unlisten: (() => void) | null = null;
  private boundOnline = () => this.zone.run(() => { this.online.set(true); this.failures = 0; if (!this.desktopMode()) this.schedule(1000); });
  private boundOffline = () => this.zone.run(() => { this.online.set(false); this.workerState.set('OFFLINE'); this.error.set('Sin conexión.'); });

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.boundOnline);
      window.addEventListener('offline', this.boundOffline);
    }
  }

  async start() {
    if (this.destroyed) return;
    if (this.desktopMode()) {
      await this.startDesktop();
      return;
    }
    this.workerState.set('WEB_MODE');
    this.error.set('Sincronización automática nativa requiere la app de escritorio (Tauri).');
  }

  private async startDesktop() {
    try {
      if (!this.unlisten) {
        this.unlisten = await tauriListen('sync://state', (payload: any) => {
          this.zone.run(() => {
            if (!payload) return;
            this.workerState.set((payload.state || 'IDLE') as WorkerState);
            this.lastAttemptAt.set(payload.last_attempt_at || null);
            this.error.set(payload.last_error || '');
            if (payload.pending_count !== null && payload.pending_count !== undefined) {
              const cur = this.status() || { outbox: { pending: 0, failed: 0, sent: 0, blocked: 0 }, inbox: { total: 0 }, last_sent_at: null };
              this.status.set({ ...cur, outbox: { ...cur.outbox, pending: payload.pending_count } });
            }
          });
        });
      }
      const company = this.auth.companyId();
      const token = this.auth.token();
      if (!company || !token) { this.workerState.set('AUTH_REQUIRED'); return; }
      await tauriInvoke('sync_start', {
        config: {
          api_base: this.auth.apiBase,
          company_id: company,
          auth_token: token,
          device_id: localStorage.getItem('abasto_device_id') || null,
          interval_ms: 15000
        }
      });
      await this.refreshStatus();
    } catch (e: any) {
      this.error.set(String(e?.message || e || 'No se pudo iniciar sync nativo.'));
      this.workerState.set('ERROR');
    }
  }

  async stop() {
    if (this.desktopMode()) {
      try { await tauriInvoke('sync_stop'); } catch {}
    }
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (!this.desktopMode()) this.workerState.set('STOPPED');
  }

  async retryNow() {
    this.error.set('');
    if (this.desktopMode()) {
      try { await tauriInvoke('sync_trigger_now'); await this.refreshStatus(); } catch (e: any) { this.error.set(String(e?.message || e)); }
      return;
    }
    await this.refreshStatus();
  }

  async refreshStatus() {
    const company = this.auth.companyId();
    if (!company) return;
    this.loading.set(true);
    try {
      const s = await firstValueFrom(this.http.get<SyncStatus>(`${this.auth.apiBase}/sync/status/?company=${encodeURIComponent(company)}`, this.auth.headers()));
      this.status.set(s || null);
    } catch (e: any) {
      this.error.set(e?.status === 401 ? 'Sesión expirada.' : 'No se pudo cargar estado de sincronización.');
    } finally {
      this.loading.set(false);
    }
  }

  // Web fallback: no background motor. Only manual status refresh (no fake auto-sync).
  private schedule(_delayMs: number) { /* intentionally no-op in web mode */ }

  ngOnDestroy() {
    this.destroyed = true;
    if (this.timer) clearTimeout(this.timer);
    if (this.unlisten) { try { this.unlisten(); } catch {} this.unlisten = null; }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.boundOnline);
      window.removeEventListener('offline', this.boundOffline);
    }
  }
}
