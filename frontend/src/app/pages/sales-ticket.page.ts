import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../services/auth.service';
import * as QRCode from 'qrcode';

type SaleLine = { sku:string; product_name:string; quantity:string; unit_price:string; discount_amount:string; tax_rate:string; tax_amount:string; line_total:string; };
type Payment = { method:string; amount:string; status:string; reference?:string; };
type Sale = { id:string; sale_number:string; status:string; total:string; subtotal:string; discount_total:string; tax_total:string; amount_paid:string; change_amount:string; created_at:string; notes:string; customer?:string; customer_name?:string; lines:SaleLine[]; payments:Payment[]; };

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
      <div *ngIf="companyLogo" style="text-align:center;margin:0 0 6px 0;"><img [src]="companyLogo" alt="Logo" style="max-height:72px;max-width:180px;object-fit:contain;display:block;margin:0 auto;" /></div>
      <div class="ticket-center ticket-brand">{{companyName() || 'ABASTO'}}</div>
      <div class="ticket-center ticket-muted" *ngIf="companyLegalName && companyLegalName !== companyName()">{{companyLegalName}}</div>
      <div class="ticket-center ticket-muted" *ngIf="companyTax">RNC: {{companyTax}}</div>
      <div class="ticket-center ticket-muted" *ngIf="companyAddress">{{companyAddress}}</div>
      <div class="ticket-center ticket-muted" *ngIf="companyPhone">Tel: {{companyPhone}}</div>

      <div class="ticket-hr"></div>
      <div class="ticket-center" style="font-weight:700;">COMPROBANTE DE VENTA</div>
      <div class="ticket-center ticket-muted" style="font-size:10px;">(Documento interno no fiscal)</div>

      <div class="ticket-hr"></div>
      <div class="ticket-row"><span>Factura #</span><strong>{{sale.sale_number || sale.id}}</strong></div>
      <div class="ticket-row"><span>Fecha</span><span>{{sale.created_at | date:'dd/MM/yyyy, h:mm a'}}</span></div>
      <div class="ticket-row" *ngIf="cashierName()"><span>Cajero</span><span>{{cashierName()}}</span></div>
      <div class="ticket-row" *ngIf="sale.customer_name"><span>Cliente</span><span>{{sale.customer_name}}</span></div>
      <div class="ticket-row"><span>Condición</span><strong>{{hasCredit() ? 'FIADO / CRÉDITO' : 'CONTADO'}}</strong></div>

      <div class="ticket-hr"></div>
      <div style="font-weight:700;margin-bottom:6px;">DETALLE DE COMPRA</div>
      <div class="ticket-lines">
        <div *ngFor="let l of (sale.lines || [])" class="ticket-line">
          <div class="ticket-line-name">{{l.product_name || l.sku || 'Producto'}}</div>
          <div class="ticket-row ticket-muted">
            <span>{{fmtQty(l.quantity)}} x {{money(l.unit_price)}}<ng-container *ngIf="+(l.discount_amount||0)>0"> · Desc {{money(l.discount_amount)}}</ng-container><ng-container *ngIf="+(l.tax_amount||0)>0"> · ITBIS {{money(l.tax_amount)}}</ng-container></span>
            <span>{{money(l.line_total)}}</span>
          </div>
        </div>
      </div>

      <div class="ticket-hr"></div>
      <div class="ticket-row"><span>Subtotal</span><span>{{money(sale.subtotal)}}</span></div>
      <div class="ticket-row"><span>Descuento</span><span>{{money(sale.discount_total)}}</span></div>
      <div class="ticket-row"><span>ITBIS / Impuesto</span><span>{{money(sale.tax_total)}}</span></div>
      <div class="ticket-row ticket-total"><span>TOTAL A PAGAR</span><span>RD$ {{money(sale.total)}}</span></div>

      <div class="ticket-hr"></div>
      <div style="font-weight:700;margin-bottom:6px;">FORMA DE PAGO</div>
      <div *ngFor="let p of (sale.payments || [])" class="ticket-row"><span>{{paymentLabel(p.method)}}</span><span>RD$ {{money(p.amount)}}</span></div>
      <div class="ticket-row" *ngIf="cashReceived() !== null"><span>Efectivo recibido</span><span>RD$ {{money(cashReceived()!)}}</span></div>
      <div class="ticket-row ticket-total"><span>Cambio</span><span>RD$ {{money(sale.change_amount)}}</span></div>
      <div class="ticket-row" *ngIf="hasCredit()"><span>Saldo pendiente</span><span>RD$ {{money(creditAmount())}}</span></div>

      <div *ngIf="sale.notes" class="ticket-notes">Nota: {{sale.notes}}</div>
      <div class="ticket-hr"></div>
      <div class="ticket-center" *ngIf="qrDataUrl" style="margin:8px 0;">
        <img [src]="qrDataUrl" alt="QR comprobante" style="width:140px;height:140px;display:inline-block;" />
        <div class="ticket-muted ticket-small" style="margin-top:4px;">QR resumen de venta</div>
      </div>
      <div class="ticket-hr" *ngIf="fiscalDoc?.encf"></div>
      <div class="ticket-center" *ngIf="fiscalDoc?.encf"><strong>e-CF:</strong> {{fiscalDoc.encf}}</div>
      <div class="ticket-center ticket-muted" *ngIf="fiscalDoc?.track_id">Track: {{fiscalDoc.track_id}}</div>
      <div class="ticket-center ticket-muted">¡Gracias por su compra!</div>
      <div class="ticket-center ticket-muted ticket-small">Ref: {{sale.sale_number || sale.id}}</div>
    </div>
  </div>

  <div class="card no-print" *ngIf="sale" style="margin-top:16px;max-width:420px;">
    <div class="card-header"><div><h2 class="card-title">Factura electrónica (e-CF)</h2><p class="card-subtitle">Integración con AURON-ECF-ENGINE</p></div></div>
    <div class="card-body">
      <div *ngIf="fiscalError" class="alert alert-error">{{fiscalError}}</div>
      <div *ngIf="fiscalDoc" style="font-size:13px;display:grid;gap:6px;">
        <div><span class="muted">Estado:</span> <strong>{{fiscalDoc.status}}</strong></div>
        <div *ngIf="fiscalDoc.encf"><span class="muted">eNCF:</span> <strong>{{fiscalDoc.encf}}</strong></div>
        <div *ngIf="fiscalDoc.track_id"><span class="muted">Track ID:</span> <strong>{{fiscalDoc.track_id}}</strong></div>
        <div *ngIf="fiscalDoc.last_error" style="color:var(--danger);font-size:12px;">{{fiscalDoc.last_error}}</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
        <button class="btn btn-secondary btn-sm" (click)="createFiscal()" [disabled]="fiscalLoading">{{fiscalLoading ? 'Procesando...' : 'Generar e-CF'}}</button>
        <button class="btn btn-primary btn-sm" (click)="sendFiscal()" [disabled]="fiscalLoading || !fiscalDoc">{{fiscalLoading ? 'Procesando...' : 'Enviar e-CF'}}</button>
        <button class="btn btn-ghost btn-sm" (click)="refreshFiscal()" [disabled]="fiscalLoading || !fiscalDoc">Actualizar estado</button>
      </div>
    </div>
  </div>
  `,
  styles: [`
    .ticket-wrap{display:flex;justify-content:flex-start;}
    .ticket{width:80mm;max-width:100%;background:#fff;border:1px solid #ddd;padding:10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:#111;}
    .ticket-center{text-align:center;}
    .ticket-brand{font-size:18px;font-weight:800;letter-spacing:.02em;margin-bottom:2px;}
    .ticket-muted{color:#555;}
    .ticket-small{font-size:10px;word-break:break-all;}
    .ticket-hr{border-top:1px dashed #999;margin:8px 0;}
    .ticket-row{display:flex;justify-content:space-between;gap:8px;margin:3px 0;}
    .ticket-total{font-weight:800;font-size:14px;margin-top:4px;}
    .ticket-line{margin:7px 0;}
    .ticket-line-name{font-weight:600;}
    .ticket-notes{margin-top:8px;font-size:11px;color:#444;}
    @page { size: 80mm auto; margin: 0; }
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
  companyTax = '';
  companyAddress = '';
  companyPhone = '';
  companyLogo = '';
  companyLegalName = '';
  qrDataUrl = '';
  fiscalDoc:any=null;
  fiscalLoading=false;
  fiscalError='';
  saleId='';

  companyName() {
    const id = this.auth.companyId();
    return this.auth.me()?.memberships.find(m => m.company_id === id)?.company_name || '';
  }
  cashierName() { return (this.sale as any)?.created_by_name || (this.sale as any)?.created_by_username || this.auth.me()?.user?.username || ''; }
  paymentLabel(m:string){ return ({CASH:'Efectivo', CARD:'Tarjeta', TRANSFER:'Transferencia', CREDIT:'Fiado/Crédito'} as any)[m] || m; }
  hasCredit(){ return (this.sale?.payments||[]).some((p:any)=>p.method==='CREDIT'); }
  creditAmount(){ return (this.sale?.payments||[]).filter((p:any)=>p.method==='CREDIT').reduce((s:number,p:any)=>s + (+p.amount||0), 0); }
  cashReceived(): number | null {
    const cash = (this.sale?.payments||[]).find((p:any)=>p.method==='CASH');
    if (!cash) return null;
    return (+cash.amount || 0) + (+(this.sale?.change_amount ?? 0));
  }
  money(v:any){ const n=+(v ?? 0); return n.toLocaleString('en-US',{minimumFractionDigits:2, maximumFractionDigits:2}); }
  fmtQty(v:any){ const n=+(v??0); return Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/0+$/,'').replace(/\.$/,''); }

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) { this.error = 'Venta no especificada.'; return; }
    this.saleId = id;
    this.loading = true;
    this.loadCompany();
    this.http.get<Sale>(`${this.apiBase}/sales/${id}/`, this.auth.headers()).subscribe({
      next: (s) => {
        this.sale = s; this.loading = false;
        this.buildQr();
        this.loadFiscal();
        if (this.route.snapshot.queryParamMap.get('print') === '1') {
          setTimeout(() => window.print(), 600);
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

  async buildQr() {
    if (!this.sale) return;
    const lines = [
      `NEGOCIO: ${this.companyName() || 'ABASTO'}`,
      `FACTURA: ${this.sale.sale_number || this.sale.id}`,
      `FECHA: ${new Date(this.sale.created_at).toLocaleString()}`,
      `TOTAL: RD$ ${this.money(this.sale.total)}`,
      `PAGADO: RD$ ${this.money(this.sale.amount_paid)}`,
      `CAMBIO: RD$ ${this.money(this.sale.change_amount)}`,
      `ESTADO: ${this.sale.status}`,
    ];
    if (this.sale.customer_name) lines.push(`CLIENTE: ${this.sale.customer_name}`);
    if (this.hasCredit()) lines.push(`CONDICION: FIADO/CREDITO RD$ ${this.money(this.creditAmount())}`);
    try {
      this.qrDataUrl = await QRCode.toDataURL(lines.join('\n'), { width: 180, margin: 1 });
    } catch {
      this.qrDataUrl = '';
    }
  }

  loadCompany() {
    const id = this.auth.companyId();
    if (!id) return;
    this.http.get<any>(`${this.apiBase}/companies/${id}/`, this.auth.headers()).subscribe({
      next: (c) => { this.companyTax = c?.tax_id || ''; this.companyAddress = c?.address || ''; this.companyPhone = c?.phone || ''; this.companyLogo = c?.logo || ''; this.companyLegalName = c?.legal_name || ''; },
      error: () => {}
    });
  }

  loadFiscal() {
    const company = this.auth.companyId();
    if (!company) return;
    this.http.get<any>(`${this.apiBase}/fiscal-documents/?sale=${this.saleId}&company=${company}`, this.auth.headers()).subscribe({
      next: (r) => { const items = r?.results ?? r ?? []; this.fiscalDoc = items[0] || null; },
      error: () => {}
    });
  }
  createFiscal() {
    if (this.fiscalLoading) return;
    this.fiscalLoading=true; this.fiscalError='';
    this.http.post<any>(`${this.apiBase}/fiscal-documents/`, { company: this.auth.companyId(), sale: this.saleId, tipo_documento: '32' }, this.auth.headers()).subscribe({
      next: (d) => { this.fiscalDoc=d; this.fiscalLoading=false; },
      error: (e) => { this.fiscalLoading=false; this.fiscalError = e?.error?.detail || e?.error?.sale?.[0] || 'No se pudo generar e-CF.'; }
    });
  }
  sendFiscal() {
    if (this.fiscalLoading || !this.fiscalDoc) return;
    this.fiscalLoading=true; this.fiscalError='';
    this.http.post<any>(`${this.apiBase}/fiscal-documents/${this.fiscalDoc.id}/send/`, {}, this.auth.headers()).subscribe({
      next: (d) => { this.fiscalDoc=d; this.fiscalLoading=false; },
      error: (e) => { this.fiscalLoading=false; this.fiscalError = e?.error?.detail || 'No se pudo enviar e-CF.'; }
    });
  }
  refreshFiscal() {
    if (this.fiscalLoading || !this.fiscalDoc) return;
    this.fiscalLoading=true; this.fiscalError='';
    this.http.post<any>(`${this.apiBase}/fiscal-documents/${this.fiscalDoc.id}/refresh/`, {}, this.auth.headers()).subscribe({
      next: (d) => { this.fiscalDoc=d; this.fiscalLoading=false; },
      error: (e) => { this.fiscalLoading=false; this.fiscalError = e?.error?.detail || 'No se pudo consultar estado.'; }
    });
  }
}
