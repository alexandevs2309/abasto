import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ConfirmService } from './confirm.service';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [CommonModule],
  template: `
  <div class="modal-backdrop" *ngIf="confirm.state().open" (click)="confirm.answer(false)">
    <div class="modal" style="max-width:520px;" (click)="$event.stopPropagation()">
      <div class="modal-header">
        <h3 style="margin:0;font-size:18px;">{{confirm.state().title}}</h3>
      </div>
      <div class="modal-body">
        <p style="margin:0;color:var(--text-muted);font-size:14px;line-height:1.6;">{{confirm.state().message}}</p>
      </div>
      <div class="modal-footer">
        <button class="btn" (click)="confirm.answer(false)">{{confirm.state().cancelText}}</button>
        <button class="btn" [class.btn-primary]="!confirm.state().danger" [class.btn-danger]="confirm.state().danger" (click)="confirm.answer(true)">{{confirm.state().confirmText}}</button>
      </div>
    </div>
  </div>
  `,
})
export class ConfirmDialogComponent {
  confirm = inject(ConfirmService);
}
