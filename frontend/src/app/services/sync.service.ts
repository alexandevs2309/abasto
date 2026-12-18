import { Injectable, signal, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AuthService } from './auth.service';

export type SyncStatus = { outbox: { pending: number; failed: number; sent: number }; inbox: { total: number }; last_sent_at: string | null } | null;

@Injectable({ providedIn: 'root' })
export class SyncService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  readonly status = signal<SyncStatus>(null);
  readonly loading = signal(false);
  readonly error = signal('');

  refresh() {
    const company = this.auth.companyId();
    if (!company) return;
    this.loading.set(true); this.error.set('');
    this.http.get<SyncStatus>(`${this.auth.apiBase}/sync/status/?company=${encodeURIComponent(company)}`, this.auth.headers()).subscribe({
      next: (s) => { this.status.set(s); this.loading.set(false); },
      error: () => { this.error.set('No se pudo cargar estado de sincronización.'); this.loading.set(false); }
    });
  }
}
