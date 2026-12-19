import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../services/auth.service';

type SaleLine = { sku:string; product_name:string; quantity:string; unit_price:string; discount_amount:string; line_total:string; };
type Payment = { method:string; amount:string; status:string; };
type Sale = { id:string; sale_number:string; status:string; total:string; subtotal:string; discount_total:string; tax_total:string; amount_paid:string; change_amount:string; created_at:string; notes:string; lines:SaleLine[]; payments:Payment[]; };

@Component({
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
  <div class="page-header no-print">
    <div>
      <h1 class="page-title">Ticket de venta</h1>
      <p class="page-sub">Vista imprimible del comprobante.</p>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <a class="btn" routerLink="/pos">Nueva venta</a>
      <a class="btn" routerLink="/sales">Ventas</a>
      <button class="btn btn-primary" (click)="print()" [disabled]="!sale">Imprimir</button>
    </div>
  </div>

  <div *ngIf="error" class="alert alert-error no-print">{{error}}</div>
  <div *ngIf="loading" class="card"><div class="card-body">Cargando ticket...</div></div>

  <div *ngIf="sale" class="ticket-wrap">
    <div class="ticket">
      <div class="ticket-center ticket-brand">ABASTO</div>
      <div class="ticket-center ticket-muted">Comprobante de venta</div>
      <div class="ticket-hr"></div>
      <div class="ticket-row"><span>Número:</span><strong>{{sale.sale_number}}</strong></div>
      <div class="ticket-row"><span>Fecha:</span><span>{{sale.created_at | date:'short'}}</span></div>
      <div class="ticket-row"><span>Estado:</span><span>{{sale.status}}</span></div>
      <div class="ticket-hr"></div>
      <div class="ticket-lines">
        <div *ngFor="let l of sale.lines" class="ticket-line">
          <div class="ticket-line-name">{{l.product_name || l.sku}}</div>
          <div class="ticket-row ticket-muted"><span>{{l.quantity}} x {{l.unit_price}} <ng-container *ngIf="+l.discount_amount>0">(-{{l.discount_amount}})</ng-container></span><span>{{l.line_total}}</span></div>
        </div>
      </div>
      <div class="ticket-hr"></div>
      <div class="ticket-row"><span>Subtotal</span><span>{{sale.subtotal}}</span></div>
      <div class="ticket-row"><span>Descuento</span><span>{{sale.discount_total}}</span></div>
      <div class="ticket-row"><span>Impuesto</span><span>{{sale.tax_total}}</span></div>
      <div class="ticket-row ticket-total"><span>TOTAL</span><span>{{sale.total}}</span></div>
      <div class="ticket-hr"></div>
      <div *ngFor="let p of sale.payments" class="ticket-row"><span>{{p.method}}</span><span>{{p.amount}}</span></div>
      <div class="ticket-row"><span>Total pagado</span><span>{{sale.amount_paid}}</span></div>
      <div class="ticket-row ticket-total"><span>Cambio</span><span>{{sale.change_amount}}</span></div>
      <div *ngIf="sale.notes" class="ticket-notes">Nota: {{sale.notes}}</div>
      <div class="ticket-hr"></div>
      <div class="ticket-center ticket-muted">Gracias por su compra</div>
      <div class="ticket-center ticket-muted ticket-small">{{sale.id}}</div>
    </div>
  </div>
  `,
  styles: [`
    .ticket-wrap{display:flex;justify-content:flex-start;}
    .ticket{width:320px;max-width:100%;background:#fff;border:1px solid #ddd;padding:16px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:#111;}
    .ticket-center{text-align:center;}
    .ticket-brand{font-size:16px;font-weight:700;letter-spacing:.04em;}
    .ticket-muted{color:#555;}
    .ticket-small{font-size:10px;word-break:break-all;}
    .ticket-hr{border-top:1px dashed #999;margin:8px 0;}
    .ticket-row{display:flex;justify-content:space-between;gap:8px;margin:2px 0;}
    .ticket-total{font-weight:700;font-size:14px;margin-top:4px;}
    .ticket-line{margin:6px 0;}
    .ticket-line-name{font-weight:600;}
    .ticket-notes{margin-top:8px;font-size:11px;color:#444;}
    @media print {
      :host { display:block; }
      .no-print { display:none !important; }
      body * { visibility: hidden; }
      .ticket, .ticket * { visibility: visible; }
      .ticket { position: absolute; left: 0; top: 0; border:none; width:80mm; padding:0; margin:0; }
      .ticket-wrap { display:block; }
    }
  `]
})
export class SalesTicketPage implements OnInit {
  auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private http = inject(HttpClient);
  private router = inject(Router);
  apiBase = this.auth.apiBase;
  sale: Sale | null = null;
  loading = false;
  error = '';

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) { this.error = 'Venta no especificada.'; return; }
    this.loading = true;
    this.http.get<Sale>(`${this.apiBase}/sales/${id}/`, this.auth.headers()).subscribe({
      next: (s) => {
        this.sale = s; this.loading = false;
        if (this.route.snapshot.queryParamMap.get('print') === '1') {
          setTimeout(() => window.print(), 300);
        }
      },
      error: (e) => {
        this.loading = false;
        if (e?.status === 401) { this.auth.logout(); this.router.navigateByUrl('/login'); return; }
        this.error = e?.error?.detail || 'No se pudo cargar la venta.';
      }
    });
  }
  print() { window.print(); }
}
