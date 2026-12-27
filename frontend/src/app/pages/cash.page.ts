import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../ui/toast.service';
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
      <p class="eyebrow">Operación</p>
      <h1 class="page-title">Caja</h1>
      <p class="page-sub">Abre la caja, vende y ciérrala al final.</p>
    </div>
    <div class="cluster">
      <a class="btn btn-primary" *ngIf="openCount()>0" routerLink="/pos">Ir a vender</a>
      <button class="btn btn-primary" *ngIf="!openCount() && !showOpenPanel" (click)="openOpenPanel()">Abrir caja</button>
      <button class="btn btn-ghost" (click)="loadSessions()">Actualizar</button>
    </div>
  </div>

  <div *ngIf="error" class="alert alert-error">{{error}}</div>
  <div *ngIf="notice" class="alert alert-success">{{notice}}</div>
  <div *ngIf="lastCloseResult" class="card" style="margin-bottom:16px;border-color:color-mix(in srgb,var(--primary) 30%, var(--line));">
    <div class="card-body" style="padding:14px 16px;display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap;">
      <div>
        <div style="font-weight:800;color:var(--success);">Cierre confirmado</div>
        <div class="muted" style="font-size:12px;margin-top:4px;">La caja quedó cerrada.</div>
      </div>
      <div style="display:flex;gap:16px;flex-wrap:wrap;font-size:13px;">
        <span><span class="muted">Esperado:</span> <strong>RD$ {{(+lastCloseResult.expected_amount)|number:'1.2-2'}}</strong></span>
        <span><span class="muted">Contado:</span> <strong>RD$ {{(+lastCloseResult.counted_amount)|number:'1.2-2'}}</strong></span>
        <span><span class="muted">Diferencia:</span> <strong [style.color]="(+lastCloseResult.difference_amount)===0 ? 'var(--success)' : 'var(--danger)'">RD$ {{(+lastCloseResult.difference_amount)|number:'1.2-2'}}</strong></span>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-secondary btn-sm" (click)="printCloseReceipt()">Imprimir cierre</button>
        <button class="btn btn-ghost btn-sm" (click)="lastCloseResult=null">Ocultar</button>
      </div>
    </div>
  </div>

  <div class="card" *ngIf="showOpenPanel" style="margin-bottom:16px;border-color:color-mix(in srgb,var(--primary) 28%, var(--line));">
    <div class="card-header">
      <div>
        <h2 class="card-title">Abrir caja</h2>
        <p class="card-subtitle">Indica con cuánto dinero empiezas.</p>
      </div>
      <span class="badge" [class.badge-success]="!!auth.cashRegisterId()" [class.badge-warn]="!auth.cashRegisterId()">{{auth.cashRegisterId() ? 'Contexto listo' : 'Falta contexto'}}</span>
    </div>
    <div class="card-body">
      <div *ngIf="!auth.cashRegisterId()" class="alert alert-warn" style="margin-bottom:12px;">
        Falta configurar la caja. <a routerLink="/setup">Configurar</a>
      </div>
      <div *ngIf="auth.cashRegisterId()">
        <div *ngIf="openSessionForActiveRegister() as os" class="alert alert-info" style="margin-bottom:12px;">
          Ya tienes una caja abierta ({{os.opened_at | date:'dd/MM h:mm a'}}). 
          <a href="#" (click)="selectSession(os.id); showOpenPanel=false; $event.preventDefault()">Ver caja abierta</a>
        </div>
        <ng-container *ngIf="!openSessionForActiveRegister()">
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-bottom:12px;">
            <div class="cash-detail-item"><span class="label">Caja</span><div style="font-weight:700;">{{openCashContextLabel()}}</div></div>
            <div class="field" style="margin:0;"><label class="label">Fondo inicial (RD$)</label><input class="input" type="number" min="0" step="0.01" [(ngModel)]="openAmount" placeholder="0.00"></div>
          </div>
          <div *ngIf="openError" class="alert alert-error">{{openError}}</div>
          <div *ngIf="openNotice" class="alert alert-success">{{openNotice}}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <button class="btn btn-primary" (click)="openCashSession()" [disabled]="openingCash">{{openingCash ? 'Abriendo...' : 'Abrir caja'}}</button>
            <a class="btn btn-ghost" routerLink="/setup">{{ isColmado() ? 'Configuración' : 'Cambiar caja' }}</a>
            <span class="muted" style="font-size:12px;">Este monto será tu fondo inicial.</span>
          </div>
        </ng-container>
      </div>
    </div>
  </div>

  <div class="card" style="margin-bottom:16px;" *ngIf="openSessionForActiveRegister() as os">
    <div class="card-body" style="display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap;">
      <div>
        <div style="font-weight:900;font-size:20px;color:var(--success);">Caja abierta</div>
        <div class="muted" style="font-size:13px;margin-top:4px;">Abierta desde {{os.opened_at | date:'dd/MM/yyyy h:mm a'}} · Fondo RD$ {{(+os.opening_amount)|number:'1.2-2'}}</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <a class="btn btn-primary" routerLink="/pos">Ir a vender</a>
        <button class="btn btn-secondary" (click)="selectSession(os.id); showAdvanced=true">Cerrar caja</button>
      </div>
    </div>
  </div>
  <div class="card" style="margin-bottom:16px;" *ngIf="!openSessionForActiveRegister() && !showOpenPanel">
    <div class="card-body" style="display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap;">
      <div>
        <div style="font-weight:900;font-size:20px;">Caja cerrada</div>
        <div class="muted" style="font-size:13px;margin-top:4px;">Abre la caja para empezar a vender.</div>
      </div>
      <button class="btn btn-primary" (click)="openOpenPanel()">Abrir caja</button>
    </div>
  </div>

  <div class="cash-workspace">
    <div class="card cash-sessions-card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Historial de caja</h2>
          <p class="card-subtitle">Selecciona una caja para ver su detalle.</p>
        </div>
        <div class="cluster">
          <select class="input" style="width:auto;min-width:150px;" [(ngModel)]="statusFilter" (ngModelChange)="applyFilter()" *ngIf="showHistory">
            <option value="">Todas</option>
            <option value="OPEN">Abiertas</option>
            <option value="CLOSED">Cerradas</option>
          </select>
          <span class="badge badge-muted" *ngIf="showHistory">{{filtered.length}}</span>
          <button class="btn btn-ghost btn-sm" (click)="showHistory=!showHistory">{{showHistory ? 'Ocultar historial' : 'Ver historial'}}</button>
        </div>
      </div>
      <div class="card-body" *ngIf="loading"><div class="skeleton" style="height:120px;"></div></div>

      <div class="card-body" *ngIf="!loading && !showHistory" style="padding-top:0;">
        <button class="btn btn-ghost btn-sm" (click)="showHistory=true">Ver historial de cajas ({{filtered.length}})</button>
      </div>
      <div class="table-wrap" *ngIf="!loading && showHistory">
        <table>
          <thead><tr><th>Estado</th><th>Apertura</th><th *ngIf="profile.cashMode!=='simple'">Cierre</th><th class="num">Esperado</th><th class="num">Diferencia</th><th></th></tr></thead>
          <tbody>
            <tr *ngFor="let s of filtered" (click)="selectSession(s.id)" class="row-link" [style.background]="selected?.id===s.id ? 'color-mix(in srgb, var(--primary-soft) 45%, transparent)' : null">
              <td><span class="badge" [class.badge-success]="s.status==='OPEN'" [class.badge-muted]="s.status!=='OPEN'">{{s.status==='OPEN'?'Abierta':'Cerrada'}}</span></td>
              <td style="font-size:12px;">{{s.opened_at | date:'dd/MM/yyyy, h:mm a'}}</td>
              <td *ngIf="profile.cashMode!=='simple'" style="font-size:12px;">{{s.closed_at ? (s.closed_at | date:'dd/MM/yyyy, h:mm a') : '—'}}</td>
              <td class="num mono">RD$ {{s.expected_amount | number:'1.2-2'}}</td>
              <td class="num">
                <span *ngIf="s.difference_amount !== null" [style.color]="isDiffOk(s) ? 'var(--success)' : 'var(--danger)'" style="font-weight:700;">{{s.difference_amount | number:'1.2-2'}}</span>
                <span *ngIf="s.difference_amount === null" class="muted">—</span>
              </td>
              <td class="td-actions"><button class="btn btn-ghost btn-sm" (click)="selectSession(s.id); $event.stopPropagation()">{{selected?.id===s.id ? 'Viendo' : 'Ver'}}</button></td>
            </tr>
            <tr *ngIf="filtered.length===0">
              <td [attr.colspan]="profile.cashMode==='simple' ? 5 : 6">
                <div class="empty-state" style="padding:34px 18px;">
                  <div class="empty-title">No hay cajas abiertas todavía</div>
                  <p class="empty-text">Abre una caja para empezar a vender.</p>
                  <button class="btn btn-primary btn-sm" (click)="openOpenPanel()" style="margin-top:12px;">Abrir caja</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="cash-detail-stack">
      <div class="card" *ngIf="showAdvanced || (selected && selected.status==='CLOSED')">
        <div class="card-header">
          <div>
            <h2 class="card-title">Detalle de caja</h2>
            <p class="card-subtitle">{{selected ? (selected.status==='OPEN' ? 'Caja abierta. Puedes registrar movimientos o cerrarla.' : 'Caja cerrada.') : 'Selecciona una caja de la lista.'}}</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <button class="btn btn-secondary btn-sm" *ngIf="selected && selected.status==='CLOSED'" (click)="lastCloseResult = selected; printCloseReceipt()">Imprimir cierre</button>
            <span *ngIf="selected" class="badge" [class.badge-success]="selected.status==='OPEN'" [class.badge-muted]="selected.status!=='OPEN'">{{selected.status==='OPEN'?'Abierta':'Cerrada'}}</span>
          </div>
        </div>
        <div class="card-body" *ngIf="!selected">
          <div class="empty-state" style="padding:24px 8px;">
            <div class="empty-title">Selecciona una caja</div>
            <p class="empty-text">Elige una caja para ver sus movimientos y cierre.</p>
          </div>
        </div>
        <div class="card-body" *ngIf="selected">
          <div class="cash-detail-grid">
            <div class="cash-detail-item"><span class="label">Apertura</span><div>{{selected.opened_at | date:'dd/MM/yyyy, h:mm a'}}</div></div>
            <div class="cash-detail-item"><span class="label">Cierre</span><div>{{selected.closed_at ? (selected.closed_at | date:'dd/MM/yyyy, h:mm a') : '—'}}</div></div>
            <div class="cash-detail-item"><span class="label">Monto inicial</span><div class="num" style="font-weight:700;">RD$ {{selected.opening_amount | number:'1.2-2'}}</div></div>
            <div class="cash-detail-item"><span class="label">Esperado en caja</span><div class="num" style="font-weight:800;font-size:18px;">RD$ {{selected.expected_amount | number:'1.2-2'}}</div></div>
            <div class="cash-detail-item"><span class="label">Contado</span><div class="num" style="font-weight:700;">{{selected.counted_amount !== null ? ('RD$ ' + (selected.counted_amount | number:'1.2-2')) : '—'}}</div></div>
            <div class="cash-detail-item"><span class="label">Diferencia</span>
              <div *ngIf="selected.difference_amount !== null" [style.color]="isDiffOk(selected) ? 'var(--success)' : 'var(--danger)'" style="font-weight:800;font-size:18px;">RD$ {{selected.difference_amount | number:'1.2-2'}}</div>
              <div *ngIf="selected.difference_amount === null" class="muted">—</div>
            </div>
            <div class="cash-detail-item" style="grid-column:1/-1;" *ngIf="selected.note"><span class="label">Nota</span><div>{{selected.note}}</div></div>
          </div>
        </div>
      </div>

      <div class="card" *ngIf="selected">
        <div class="card-header">
          <div><h2 class="card-title">Resumen del turno</h2><p class="card-subtitle">Movimientos de esta caja.</p></div>
          <span class="badge badge-muted" *ngIf="summary">{{summary.status}}</span>
        </div>
        <div class="card-body" *ngIf="loadingSummary"><div class="skeleton" style="height:80px;"></div></div>
        <div class="card-body" *ngIf="!loadingSummary && summary">
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;font-size:13px;">
            <div class="cash-detail-item"><span class="label">Fondo inicial</span><div class="num" style="font-weight:700;">RD$ {{(+summary.opening_amount)|number:'1.2-2'}}</div></div>
            <div class="cash-detail-item"><span class="label">Ventas efectivo (IN)</span><div class="num">RD$ {{(+summary.breakdown.sales_cash_in)|number:'1.2-2'}}</div></div>
            <div class="cash-detail-item"><span class="label">Cobros clientes (IN)</span><div class="num">RD$ {{(+summary.breakdown.customer_payments_in)|number:'1.2-2'}}</div></div>
            <div class="cash-detail-item"><span class="label">Entradas manuales</span><div class="num">RD$ {{(+summary.breakdown.manual_in)|number:'1.2-2'}}</div></div>
            <div class="cash-detail-item"><span class="label">Gastos (OUT)</span><div class="num" style="color:var(--danger);">RD$ {{(+summary.breakdown.expenses_out)|number:'1.2-2'}}</div></div>
            <div class="cash-detail-item"><span class="label">Pagos proveedores (OUT)</span><div class="num" style="color:var(--danger);">RD$ {{(+summary.breakdown.supplier_payments_out)|number:'1.2-2'}}</div></div>
            <div class="cash-detail-item"><span class="label">Salidas manuales</span><div class="num">RD$ {{(+summary.breakdown.manual_out)|number:'1.2-2'}}</div></div>
            <div class="cash-detail-item"><span class="label">Reversos</span><div class="num">RD$ {{((+summary.breakdown.expense_reversals_in)+(+summary.breakdown.supplier_payment_reversals_in))|number:'1.2-2'}}</div></div>
            <div class="cash-detail-item" style="border-color:color-mix(in srgb,var(--primary) 25%, var(--line));"><span class="label">Esperado en caja</span><div class="num" style="font-weight:800;font-size:18px;">RD$ {{(+summary.expected_amount)|number:'1.2-2'}}</div></div>
          </div>
        </div>
      </div>

      <div class="card" *ngIf="selected">
        <div class="card-header">
          <div><h2 class="card-title">Movimientos de caja</h2><p class="card-subtitle">Entradas y salidas registradas en la sesión.</p></div>
          <span class="badge badge-muted">{{movements.length}}</span>
        </div>
        <div class="card-body" *ngIf="loadingMovements"><div class="skeleton" style="height:70px;"></div></div>
        <div class="table-wrap" *ngIf="!loadingMovements">
          <table>
            <thead><tr><th>Fecha</th><th>Tipo</th><th class="num">Monto</th><th>Referencia</th></tr></thead>
            <tbody>
              <tr *ngFor="let m of movements">
                <td style="font-size:12px;">{{m.created_at | date:'dd/MM h:mm a'}}</td>
                <td><span class="badge" [class.badge-success]="m.movement_type==='IN'" [class.badge-danger]="m.movement_type==='OUT'" [class.badge-muted]="m.movement_type!=='IN' && m.movement_type!=='OUT'">{{m.movement_type}}</span></td>
                <td class="num mono">RD$ {{m.amount | number:'1.2-2'}}</td>
                <td class="muted" style="font-size:12px;">{{m.reference_type}}<span *ngIf="m.reference_id"> · {{m.reference_id | slice:0:8}}</span></td>
              </tr>
              <tr *ngIf="movements.length===0"><td colspan="4" class="empty">Sin movimientos registrados.</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div *ngIf="selected && selected.status==='OPEN' && !showManualMove">
        <button class="btn btn-ghost btn-sm" (click)="showManualMove=true">+ Registrar entrada/salida manual</button>
      </div>
      <div class="card" *ngIf="selected && selected.status==='OPEN' && showManualMove">
        <div class="card-header">
          <div><h2 class="card-title">Registrar movimiento</h2><p class="card-subtitle">Solo para entradas/salidas de dinero (no ventas).</p></div>
          <button class="btn btn-ghost btn-sm" (click)="showManualMove=false">Ocultar</button>
        </div>
        <div class="card-body">
          <div class="grid grid-2 gap-12">
            <div class="field" style="margin:0;"><label class="label">Tipo</label><select class="input" [(ngModel)]="moveType"><option value="IN">Ingreso (IN)</option><option value="OUT">Egreso (OUT)</option></select></div>
            <div class="field" style="margin:0;"><label class="label">Monto</label><input class="input" type="number" min="0" step="0.01" [(ngModel)]="moveAmount" placeholder="0.00"></div>
          </div>
          <div class="field" style="margin-top:12px;"><label class="label">Motivo</label><input class="input" [(ngModel)]="moveReason" placeholder="Ej.: Pago de delivery, retiro"></div>
          <div *ngIf="moveError" class="alert alert-error">{{moveError}}</div>
          <div *ngIf="moveNotice" class="alert alert-success">{{moveNotice}}</div>
          <button class="btn btn-secondary" (click)="saveMovement()" [disabled]="savingMove">{{savingMove?'Guardando...':'Registrar movimiento'}}</button>
        </div>
      </div>

      <div class="card" *ngIf="selected && selected.status==='OPEN'" style="border-color:color-mix(in srgb, var(--warn) 35%, var(--line));">
        <div class="card-header">
          <div><h2 class="card-title">Cerrar caja</h2><p class="card-subtitle">Cuenta el efectivo. Al cerrar verás si sobra o falta.</p></div>
          <button class="btn btn-ghost btn-sm" type="button" (click)="useDenominations=!useDenominations">{{useDenominations ? 'Escribir monto' : 'Contar por billetes'}}</button>
        </div>
        <div class="card-body">
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:12px;">
            <div class="cash-detail-item"><span class="label">Esperado en caja</span><div class="num" style="font-weight:800;font-size:20px;">RD$ {{(+selected.expected_amount)|number:'1.2-2'}}</div></div>
            <div class="cash-detail-item"><span class="label">Tú contaste</span><div class="num" style="font-weight:700;">RD$ {{(useDenominations ? denomTotal() : (+countedAmount||0)) | number:'1.2-2'}}</div></div>
            <div class="cash-detail-item"><span class="label">Diferencia</span><div [style.color]="closeDiff()===0 ? 'var(--success)' : 'var(--danger)'" style="font-weight:800;font-size:18px;">RD$ {{closeDiff() | number:'1.2-2'}} <span style="font-size:12px;font-weight:700;">{{closeDiff()===0 ? '(cuadra)' : (closeDiff()>0 ? '(sobra)' : '(falta)')}}</span></div></div>
          </div>
          <div *ngIf="!useDenominations" class="grid grid-2 gap-12">
            <div class="field" style="margin:0;"><label class="label">¿Cuánto contaste?</label><input class="input" type="number" min="0" step="0.01" [(ngModel)]="countedAmount" placeholder="0.00"></div>
            <div class="field" style="margin:0;"><label class="label">Nota (opcional)</label><input class="input" [(ngModel)]="closeNote" placeholder="Observación"></div>
          </div>

          <div *ngIf="useDenominations">
            <div class="table-wrap" style="margin-bottom:10px;">
              <table>
                <thead><tr><th>Denominación</th><th style="width:120px;">Cantidad</th><th class="num">Subtotal</th></tr></thead>
                <tbody>
                  <tr *ngFor="let d of denominations">
                    <td style="font-weight:600;">{{d.label}}</td>
                    <td><input class="input input-sm" type="number" min="0" step="1" [(ngModel)]="d.qty" style="max-width:110px;"></td>
                    <td class="num mono">RD$ {{(num(d.value) * num(d.qty)) | number:'1.2-2'}}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 14px;background:var(--surface-alt);border:1px solid var(--line);border-radius:8px;margin-bottom:12px;">
              <span style="font-weight:700;">Total contado</span>
              <strong style="font-size:22px;font-variant-numeric:tabular-nums;">RD$ {{denomTotal() | number:'1.2-2'}}</strong>
            </div>
            <div class="field" style="margin:0;"><label class="label">Nota (opcional)</label><input class="input" [(ngModel)]="closeNote" placeholder="Observación"></div>
          </div>

          <div *ngIf="closeError" class="alert alert-error" style="margin-top:12px;">{{closeError}}</div>
          <div *ngIf="closeNotice" class="alert alert-success" style="margin-top:12px;">{{closeNotice}}</div>

          <div style="margin-top:14px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <button class="btn btn-primary" (click)="askClose()" [disabled]="savingClose">{{savingClose ? 'Cerrando...' : 'Revisar y cerrar caja'}}</button>
            <span class="muted" style="font-size:12px;">Te pediremos confirmación antes de cerrar.</span>
          </div>

          <div class="modal-backdrop" *ngIf="confirmCloseOpen" (click)="confirmCloseOpen=false">
            <div class="modal" style="max-width:560px;" (click)="$event.stopPropagation()">
              <div class="modal-header">
                <div><h3 style="margin:0;font-size:18px;">Confirmar cierre</h3><p class="card-subtitle">Vas a cerrar la caja.</p></div>
              </div>
              <div class="modal-body">
                <p class="muted" style="margin:0 0 14px;font-size:14px;">Revisa antes de cerrar.</p>
                <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;font-size:14px;">
                  <div><span class="muted">Esperado en caja:</span> <strong>RD$ {{expectedForSelected() | number:'1.2-2'}}</strong></div>
                  <div><span class="muted">Tú contaste:</span> <strong>RD$ {{(useDenominations ? denomTotal() : (+countedAmount||0)) | number:'1.2-2'}}</strong></div>
                  <div><span class="muted">Diferencia:</span> <strong [style.color]="closeDiff()===0 ? 'var(--success)' : 'var(--danger)'">RD$ {{closeDiff() | number:'1.2-2'}}</strong></div>
                  <div><span class="muted">Resultado:</span> <strong [style.color]="closeDiff()===0 ? 'var(--success)' : 'var(--danger)'">{{closeDiff()===0 ? 'Cuadra' : (closeDiff() > 0 ? 'Sobra dinero' : 'Falta dinero')}}</strong></div>
                </div>
                <p class="muted" style="margin:12px 0 0;font-size:12px;">Diferencia = contado - esperado.</p>
              </div>
              <div class="modal-footer">
                <button class="btn" (click)="confirmCloseOpen=false" [disabled]="savingClose">Cancelar</button>
                <button class="btn btn-primary" (click)="confirmClose()" [disabled]="savingClose">{{savingClose ? 'Cerrando...' : 'Confirmar cierre'}}</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="card" *ngIf="selected && selected.status==='CLOSED'" style="border-color:color-mix(in srgb,var(--success) 30%, var(--line));">
        <div class="card-header"><div><h2 class="card-title">Resultado de cierre</h2><p class="card-subtitle">Cierre registrado y confirmado.</p></div><span class="badge badge-success">Cerrada</span></div>
        <div class="card-body">
          <div class="cash-detail-grid">
            <div class="cash-detail-item"><span class="label">Esperado</span><div class="num" style="font-weight:700;">RD$ {{selected.expected_amount | number:'1.2-2'}}</div></div>
            <div class="cash-detail-item"><span class="label">Contado</span><div class="num" style="font-weight:700;">{{selected.counted_amount !== null ? ('RD$ ' + (selected.counted_amount | number:'1.2-2')) : '—'}}</div></div>
            <div class="cash-detail-item"><span class="label">Diferencia</span><div [style.color]="isDiffOk(selected) ? 'var(--success)' : 'var(--danger)'" style="font-weight:800;font-size:20px;">{{selected.difference_amount !== null ? ('RD$ ' + (selected.difference_amount | number:'1.2-2')) : '—'}}</div></div>
          </div>
        </div>
      </div>
    </div>
  </div>
  `,
})
export class CashPage implements OnInit {
  auth = inject(AuthService);
  private toast = inject(ToastService);
  private http = inject(HttpClient);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  apiBase = this.auth.apiBase;
  profile = getBusinessProfile(this.auth.businessType());
  isColmado() { return this.auth.businessType() === 'colmado'; }
  openOpenPanel() { this.showOpenPanel = true; this.openError=''; this.openNotice=''; }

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
  summary:any=null; loadingSummary=false;

  confirmCloseOpen=false;
  lastCloseResult:any=null;
  lastCloseSummary:any=null;
  lastCloseMovements:any[]=[];
  lastCloseMovementsSessionId='';
  lastCloseSales:any[]=[];
    useDenominations=false;
  // open cash (turno)
  showOpenPanel=false;
  openingCash=false;
  openAmount: any = null;
  openError='';
  openNotice='';
  showAllRegisters=false;
  showHistory=false;
  showManualMove=false;
  showMoves=false;
  showAdvanced=false;
  denominations=[
    {label:'RD$2000', value:2000, qty:0},
    {label:'RD$1000', value:1000, qty:0},
    {label:'RD$500', value:500, qty:0},
    {label:'RD$200', value:200, qty:0},
    {label:'RD$100', value:100, qty:0},
    {label:'RD$50', value:50, qty:0},
    {label:'RD$25', value:25, qty:0},
    {label:'RD$10', value:10, qty:0},
    {label:'RD$5', value:5, qty:0},
    {label:'RD$1', value:1, qty:0},
  ];

  ngOnInit() {
    this.showOpenPanel = this.route.snapshot.queryParamMap.get('open') === '1';
    this.loadSessions();
  }
  private h() { return this.auth.headers(); }

  canOpenCash() {
    const reg = this.auth.cashRegisterId();
    return !!(this.auth.companyId() && this.auth.branchId() && reg) && !this.sessions.some(s=>s.status==='OPEN' && s.cash_register===reg);
  }
  openCashContextLabel() {
    const reg = this.auth.cashRegisterName() || 'Caja';
    const term = this.auth.terminalName() || 'Terminal';
    return `${reg} · ${term}`;
  }
  openCashSession() {
    if (this.openingCash) return;
    const cash_register = this.auth.cashRegisterId();
    if (!cash_register) { this.openError = 'Falta seleccionar caja registradora. Ve a Configurar caja.'; return; }
    const existing = this.sessions.find(s => s.status==='OPEN' && s.cash_register === cash_register);
    if (existing) {
      this.openError = 'Ya hay una caja abierta para esta caja registradora. Usa esa sesión.';
      this.selectSession(existing.id);
      this.showOpenPanel = false;
      return;
    }
    if (this.openAmount === null || this.openAmount === '' || this.openAmount === undefined) { this.openError = 'Indica el fondo inicial (puede ser 0).'; return; }
    const amount = Number(this.openAmount);
    if (Number.isNaN(amount) || amount < 0) { this.openError = 'Monto inicial inválido.'; return; }
    this.openingCash = true; this.openError=''; this.openNotice='';
    this.http.post<any>(`${this.apiBase}/cash-sessions/open/`, { cash_register, opening_amount: amount }, this.h()).subscribe({
      next: (s) => {
        this.openingCash=false;
        this.auth.setOperationalContext({ cashSessionId: s.id });
        this.openNotice='Caja abierta correctamente.';
        this.notice='Caja abierta correctamente.';
        this.toast.success('Caja abierta correctamente.');
        this.showOpenPanel=false;
        this.loadSessions();
      },
      error: (e) => {
        this.openingCash=false;
        this.openError=this.fmtErr(e);
        // if session already exists, refresh list
        this.loadSessions();
      }
    });
  }

  loadSessions() {
    this.loading = true; this.error = '';
    const params = new URLSearchParams();
    if (this.statusFilter) params.set('status', this.statusFilter);
    if (!this.showAllRegisters && this.auth.cashRegisterId()) params.set('cash_register', this.auth.cashRegisterId());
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
        const regId = this.auth.cashRegisterId();
        const openForRegister = regId ? this.sessions.find(s=>s.status==='OPEN' && s.cash_register===regId) : null;
        const anyOpen = this.sessions.find(s=>s.status==='OPEN');
        if (openForRegister) {
          this.auth.setOperationalContext({ cashSessionId: openForRegister.id });
          if (!this.selected) this.selectSession(openForRegister.id);
          this.showOpenPanel = false;
        } else if (!anyOpen && regId) {
          this.showOpenPanel = true;
        } else if (anyOpen && !this.selected) {
          this.selectSession(anyOpen.id);
        }
      },
      error: (e) => { this.loading = false; this.error = this.fmtErr(e); }
    });
  }

  applyFilter() { this.loadSessions(); }

  selectSession(id: string) {
    this.closeError = ''; this.closeNotice = '';
    this.http.get<CashSession>(`${this.apiBase}/cash-sessions/${id}/`, this.h()).subscribe({
      next: (s) => { this.selected = s; this.countedAmount = s.counted_amount ?? ''; this.useDenominations=false; this.denominations.forEach(d=>d.qty=0); this.loadMovements(id); this.loadSummary(id); },
      error: (e) => { this.error = this.fmtErr(e); }
    });
  }

  printCloseReceipt() {
    const r = this.lastCloseResult || this.selected;
    if (!r) return;
    const company = this.auth.me()?.memberships.find((m:any)=>m.company_id===this.auth.companyId())?.company_name || 'ABASTO';
    const cashier = this.auth.me()?.user?.username || '';
    const summary = (this.lastCloseSummary && this.lastCloseSummary.session_id === r.id) ? this.lastCloseSummary : (this.summary?.session_id === r.id ? this.summary : null);
    const moves = (this.lastCloseMovements && this.lastCloseMovementsSessionId === r.id) ? this.lastCloseMovements : (this.selected?.id === r.id ? this.movements : []);
    const money = (n:any)=> 'RD$ ' + Number(n||0).toFixed(2);
    const esc = (s:any)=> String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    const rows = (moves||[]).map((m:any)=>`<div class='r'><span>${esc(m.movement_type)} ${esc((m.reason||'').slice(0,24))}</span><span>${money(m.amount)}</span></div>`).join('');
    const sales = (this.lastCloseResult?.id === r.id ? this.lastCloseSales : []) || [];
    const saleRows = sales.map((x:any)=>`<div class='r'><span>${esc(x.sale_number || (x.id||'').slice(0,8))}</span><span>${money(x.total)}</span></div>`).join('');
    const salesTotal = sales.reduce((acc:number,x:any)=> acc + Number(x.total||0), 0);
    const bd = summary?.breakdown;
    const html = `<!doctype html><html><head><meta charset='utf-8'><title>Cierre de caja</title>
      <style>body{font-family:ui-monospace,monospace;font-size:12px;padding:10px;width:80mm} .c{text-align:center} .r{display:flex;justify-content:space-between;gap:8px;margin:3px 0} hr{border:none;border-top:1px dashed #999;margin:8px 0} .t{font-weight:800} .s{font-size:11px}</style>
      </head><body>
      <div class='c t'>${esc(company)}</div>
      <div class='c'>Comprobante de cierre de caja</div>
      <hr/>
      <div class='r'><span>Fecha:</span><span>${new Date().toLocaleString()}</span></div>
      <div class='r'><span>Cajero:</span><span>${esc(cashier)}</span></div>
      <div class='r'><span>Caja:</span><span>${esc(this.auth.cashRegisterName() || 'Caja')}</span></div>
      <hr/>
      <div class='r'><span>Fondo inicial:</span><span>${money(r.opening_amount)}</span></div>
      ${bd ? `<div class='r'><span>Ventas efectivo:</span><span>${money(bd.sales_cash_in)}</span></div>
      <div class='r'><span>Cobros clientes:</span><span>${money(bd.customer_payments_in)}</span></div>
      <div class='r'><span>Entradas manuales:</span><span>${money(bd.manual_in)}</span></div>
      <div class='r'><span>Gastos:</span><span>${money(bd.expenses_out)}</span></div>
      <div class='r'><span>Pagos prov.:</span><span>${money(bd.supplier_payments_out)}</span></div>
      <div class='r'><span>Salidas manuales:</span><span>${money(bd.manual_out)}</span></div>` : ''}
      <hr/>
      <div class='r'><span>Esperado:</span><span>${money(r.expected_amount)}</span></div>
      <div class='r'><span>Contado:</span><span>${money(r.counted_amount)}</span></div>
      <div class='r t'><span>Diferencia:</span><span>${money(r.difference_amount)}</span></div>
      <hr/>
      <div class='c t'>${Number(r.difference_amount||0)===0 ? 'CAJA CUADRADA' : (Number(r.difference_amount||0)>0 ? 'SOBRA DINERO' : 'FALTA DINERO')}</div>
      ${saleRows ? `<hr/><div class='c t s'>VENTAS DEL TURNO</div>${saleRows}<div class='r t'><span>Total ventas</span><span>${money(salesTotal)}</span></div>` : ''}
      ${rows ? `<hr/><div class='c t s'>MOVIMIENTOS</div>${rows}` : ''}
      <script>window.print();</script></body></html>`;
    const w = window.open('', '_blank', 'width=420,height=700');
    if (!w) return;
    w.document.write(html); w.document.close();
  }

  expectedForSelected(): number {
    if (this.summary && this.summary.session_id === this.selected?.id) return +this.summary.expected_amount || 0;
    return +(this.selected?.expected_amount || 0);
  }

  loadSummary(sessionId: string) {
    this.loadingSummary = true; this.summary = null;
    this.http.get<any>(`${this.apiBase}/cash-sessions/${sessionId}/summary/`, this.h()).subscribe({
      next: (r) => { this.summary = r; this.loadingSummary = false; },
      error: () => { this.loadingSummary = false; }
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

  num(v:any){ return Number(v||0); }
  denomTotal() { return this.denominations.reduce((s,d)=> s + (Number(d.value||0) * Number(d.qty||0)), 0); }
  closeDiff() {
    const expected = this.expectedForSelected();
    const counted = this.useDenominations ? this.denomTotal() : Number(this.countedAmount || 0);
    return Number((counted - expected).toFixed(2));
  }
  openSessionForActiveRegister() {
    const reg = this.auth.cashRegisterId();
    if (!reg) return null;
    return this.sessions.find(s => s.status==='OPEN' && s.cash_register===reg) || null;
  }

  closePayload(): any | null {
    if (!this.selected) return null;
    let amount = Number(this.countedAmount);
    const payload: any = { note: this.closeNote || '' };
    if (this.useDenominations) {
      amount = this.denomTotal();
      payload.denominations = this.denominations.filter(d=>Number(d.qty)>0).map(d=>({value:d.value, qty:Number(d.qty)}));
      payload.counted_amount = amount;
    } else {
      if (this.countedAmount === '' || Number.isNaN(amount) || amount < 0) { this.closeError = 'Monto contado inválido.'; return null; }
      payload.counted_amount = this.countedAmount;
    }
    return payload;
  }

  askClose() {
    this.closeError=''; this.closeNotice='';
    const p = this.closePayload();
    if (!p) return;
    this.confirmCloseOpen = true;
  }

  confirmClose() {
    if (!this.selected || this.savingClose) return;
    const payload = this.closePayload();
    if (!payload) return;
    this.savingClose = true; this.closeError = ''; this.closeNotice = '';
    this.http.post<any>(`${this.apiBase}/cash-sessions/${this.selected.id}/close/`, payload, this.h()).subscribe({
      next: (s) => {
        this.savingClose = false;
        this.closeNote = '';
        if (this.auth.cashSessionId() === s.id) {
          localStorage.removeItem('colmado_cash_session');
        }
        this.confirmCloseOpen = false;
        this.lastCloseResult = s;
        this.lastCloseSummary = this.summary;
        this.lastCloseMovements = [...this.movements];
        this.lastCloseMovementsSessionId = s.id;
        this.lastCloseSales = [];
        this.closeNotice = 'Caja cerrada correctamente.';
        this.notice = `Cierre completado. Diferencia: RD$ ${Number(s.difference_amount ?? 0).toFixed(2)}`;
        this.toast.success('Caja cerrada correctamente.');
        this.loadSessions();
        this.selected = s;
        this.loadSummary(s.id);
        // cargar ventas del turno y abrir comprobante
        this.http.get<any>(`${this.apiBase}/sales/?cash_session=${s.id}&company=${this.auth.companyId()}`, this.h()).subscribe({
          next: (r) => { this.lastCloseSales = r?.results ?? r ?? []; this.printCloseReceipt(); },
          error: () => { this.printCloseReceipt(); }
        });
      },
      error: (e) => { this.savingClose = false; this.closeError = this.fmtErr(e); }
    });
  }

  openCount() { return this.sessions.filter(s => s.status === 'OPEN').length; }
  closedCount() { return this.sessions.filter(s => s.status === 'CLOSED').length; }
  lastClosedDiff() {
    const c = this.sessions.find(s => s.status === 'CLOSED' && s.difference_amount !== null);
    return c ? ('RD$ ' + Number(c.difference_amount).toFixed(2)) : '—';
  }
  hasDiffIssue() {
    const c = this.sessions.find(s => s.status === 'CLOSED' && s.difference_amount !== null);
    return !!c && Number(c.difference_amount) !== 0;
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
