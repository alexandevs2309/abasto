import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastService } from './toast.service';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  imports: [CommonModule],
  template: `
  <div class="toast-wrap" aria-live="polite" aria-atomic="true">
    <div *ngFor="let t of toast.toasts()" class="toast" [class.toast-success]="t.type==='success'" [class.toast-error]="t.type==='error'" [class.toast-warn]="t.type==='warn'" [class.toast-info]="t.type==='info'">
      <span class="toast-msg">{{t.message}}</span>
      <button class="toast-close" (click)="toast.dismiss(t.id)" aria-label="Cerrar">×</button>
    </div>
  </div>
  `,
})
export class ToastContainerComponent {
  toast = inject(ToastService);
}
