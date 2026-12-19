import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'info' | 'warn';
export type Toast = { id: number; type: ToastType; message: string };

@Injectable({ providedIn: 'root' })
export class ToastService {
  toasts = signal<Toast[]>([]);
  private seq = 1;

  show(message: string, type: ToastType = 'info', ms = 3200) {
    const id = this.seq++;
    this.toasts.update(t => [...t, { id, type, message }]);
    setTimeout(() => this.dismiss(id), ms);
  }
  success(message: string, ms = 3000) { this.show(message, 'success', ms); }
  error(message: string, ms = 4200) { this.show(message, 'error', ms); }
  info(message: string, ms = 3000) { this.show(message, 'info', ms); }
  warn(message: string, ms = 3500) { this.show(message, 'warn', ms); }
  dismiss(id: number) { this.toasts.update(t => t.filter(x => x.id !== id)); }
}
