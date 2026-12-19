import { Injectable, signal } from '@angular/core';

export type ConfirmState = {
  open: boolean;
  title: string;
  message: string;
  confirmText: string;
  cancelText: string;
  danger?: boolean;
  resolve?: (v: boolean) => void;
};

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  state = signal<ConfirmState>({ open:false, title:'', message:'', confirmText:'Confirmar', cancelText:'Cancelar' });

  ask(opts: {title:string; message:string; confirmText?:string; cancelText?:string; danger?:boolean}): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      this.state.set({ open:true, title:opts.title, message:opts.message, confirmText:opts.confirmText || 'Confirmar', cancelText:opts.cancelText || 'Cancelar', danger: !!opts.danger, resolve });
    });
  }
  answer(v: boolean) {
    const s = this.state();
    s.resolve?.(v);
    this.state.set({ ...s, open:false, resolve: undefined });
  }
}
