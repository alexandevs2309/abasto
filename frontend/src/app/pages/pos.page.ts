import { Component, inject, OnInit, ViewChild, ElementRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../ui/toast.service';
import { getBusinessProfile } from '../services/business-profile';

type Product = { id: string; name: string; sku: string; barcode: string; price: string; stock_qty: string; company: string; category_name?: string; image?: string | null; };
type CartLine = { product: Product; quantity: number; discount_amount: number };
type Sale = { id: string; sale_number: string; status: string; total: string; created_at: string };

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
  <div class="pos-screen" [class.pos-variant-large]="profile.variant==='large'" [class.pos-variant-compact]="profile.variant==='compact'" [class.pos-layout-counter]="profile.posLayout==='counter'" [class.pos-layout-hybrid]="profile.posLayout==='hybrid'" [class.pos-layout-scanner]="profile.posLayout==='scanner'">
    <div class="pos-topbar">
      <div>
        <p class="eyebrow">Operación · POS</p>
        <h1 class="page-title" style="margin:0;">Punto de venta</h1>
        <p class="page-sub" style="margin-top:4px;">Busca productos, arma el carrito y cobra.</p>
      </div>
      <div class="pos-topbar-meta">
        <span class="badge" [class.badge-success]="cashSessionId" [class.badge-danger]="!cashSessionId">{{cashSessionId ? ('Caja abierta' + (cashSessionInfo?.opened_by_name ? ' · ' + cashSessionInfo.opened_by_name : '') + (cashSessionInfo?.opened_at ? ' · ' + (cashSessionInfo.opened_at | date:'dd/MM/yyyy h:mm a') : '')) : 'Caja cerrada'}}</span>
        
        <span class="context-pill" *ngIf="branchName"><span class="muted">Sucursal</span> <strong>{{branchName}}</strong></span>
        <span class="context-pill" *ngIf="terminalName"><span class="muted">Terminal</span> <strong>{{terminalName}}</strong></span>
        <a class="btn btn-ghost btn-sm" routerLink="/cash">Caja</a>
        <button class="btn btn-ghost btn-sm" (click)="goSetup()">Cambiar caja</button>
      </div>
    </div>

    <div *ngIf="error" class="alert alert-error">{{error}}</div>
    <div *ngIf="notice" class="alert alert-success">{{notice}}</div>

    <!-- ==================== COLMADO: MOSTRADOR GRANDE ==================== -->
    <div *ngIf="profile.posLayout==='counter'" class="pos-counter-layout">
      <div class="pos-counter-products">
        <div class="card">
          <div class="card-body" style="padding:14px;">
            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end;">
              <div class="field" style="margin:0;flex:1;min-width:220px;">
                <label class="label">Buscar producto</label>
                <input #searchInput class="input" style="min-height:52px;font-size:18px;" [(ngModel)]="search" [placeholder]="profile.posSearchPlaceholder" (keyup.enter)="loadProducts()" autofocus>
              </div>
              <button class="btn btn-primary" style="min-height:52px;" (click)="loadProducts()">Buscar</button>
              <button class="btn btn-secondary" style="min-height:52px;" (click)="clearSearch()" *ngIf="search || selectedCategory">Limpiar</button>
            </div>
            <div *ngIf="categories.length" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
              <button type="button" class="pos-cat-chip" [class.active]="!selectedCategory" (click)="pickCategory('')">Todos</button>
              <button type="button" class="pos-cat-chip" *ngFor="let c of categories" [class.active]="selectedCategory===c" (click)="pickCategory(c)">{{c}}</button>
            </div>
          </div>
        </div>

        <div class="pos-counter-grid" *ngIf="visibleProducts().length">
          <button type="button" class="pos-big-tile" *ngFor="let p of visibleProducts()" (click)="addToCart(p)">
            <div class="pos-big-tile-icon" *ngIf="!p.image">📦</div>
            <img *ngIf="p.image" [src]="p.image" [alt]="p.name" class="pos-big-tile-img">
            <div class="pos-big-tile-name">{{p.name}}</div>
            <div class="pos-big-tile-price">RD$ {{(+p.price) | number:'1.2-2'}}</div>
            <div class="pos-big-tile-stock" [class.out]="+p.stock_qty<=0">Existencia: {{p.stock_qty}}</div>
            <div class="pos-big-tile-add">AGREGAR</div>
          </button>
        </div>
        <div *ngIf="!visibleProducts().length" class="empty-state" style="margin-top:14px;">
          <div class="empty-title">No hay productos para mostrar</div>
          <p class="empty-text">Crea tu primer producto o limpia el filtro.</p>
          <a class="btn btn-primary btn-sm" routerLink="/catalog" *ngIf="auth.hasCapability('manage_products')">Crear producto</a>
        </div>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
          <button class="btn" (click)="showAllProducts=!showAllProducts">{{showAllProducts ? 'Ver menos' : 'Ver más productos'}}</button>
          <a class="btn btn-secondary" routerLink="/customers">Fiado / Cliente</a>
          <a class="btn btn-ghost" routerLink="/catalog" *ngIf="auth.hasCapability('manage_products')">+ Producto</a>
        </div>
      </div>

      <div class="pos-counter-cart">
        <div class="card" style="height:100%;">
          <div class="card-header"><div><h2 class="card-title" style="font-size:18px;">Carrito y cobro</h2><p class="card-subtitle">{{cart.length}} artículo(s) · total RD$ {{total() | number:'1.2-2'}}</p></div><button class="btn btn-ghost btn-sm" (click)="clearCart()" [disabled]="cart.length===0">Vaciar</button></div>
          <div class="card-body" style="padding:12px;overflow:auto;max-height:320px;">
            <div *ngFor="let l of cart; let i=index" class="pos-counter-line">
              <div style="min-width:0;">
                <div style="font-weight:700;font-size:16px;">{{l.product.name}}</div>
                <div class="muted" style="font-size:12px;">RD$ {{(+l.product.price)|number:'1.2-2'}}</div>
              </div>
              <div style="display:flex;gap:6px;align-items:center;">
                <button class="btn btn-secondary" style="min-width:44px;min-height:44px;" (click)="dec(i)">-</button>
                <strong style="min-width:28px;text-align:center;font-size:18px;">{{l.quantity}}</strong>
                <button class="btn btn-secondary" style="min-width:44px;min-height:44px;" (click)="inc(i)">+</button>
              </div>
              <div style="font-weight:800;font-size:18px;">RD$ {{((+l.product.price*l.quantity)-(+l.discount_amount||0))|number:'1.2-2'}}</div>
              <button class="btn btn-ghost btn-sm" (click)="removeLine(i)">Quitar</button>
            </div>
            <div *ngIf="cart.length===0" class="empty">Toca un producto para agregarlo.</div>
          </div>
          <div class="card-body" style="border-top:1px solid var(--border);padding:16px;">
            <div class="pos-counter-total">
              <div class="muted" style="font-size:13px;font-weight:700;text-transform:uppercase;">Total</div>
              <div class="pos-counter-total-value">RD$ {{ total() | number:'1.2-2' }}</div>
            </div>
            <p class="muted" style="margin:10px 0 0;font-size:12px;"></p>
            <button class="btn btn-primary pos-counter-pay-btn" (click)="openPayModal()" [disabled]="submitting || !cashSessionId || cart.length===0">
              {{submitting ? 'Procesando...' : 'COBRAR'}}
            </button>
            <div *ngIf="lastSale" class="pos-post-sale" style="margin-top:10px;">
              <div><div style="font-weight:800;color:var(--success);">Venta confirmada</div><div style="font-size:20px;font-weight:800;">{{lastSale.sale_number}}</div></div>
              <div style="display:flex;gap:8px;"><a class="btn btn-primary btn-sm" [routerLink]="['/sales', lastSale.id, 'ticket']">Ticket</a><button class="btn btn-secondary btn-sm" (click)="newSale()">Nueva venta</button></div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== MINIMARKET: HÍBRIDO ==================== -->
    <div *ngIf="profile.posLayout==='hybrid'" class="pos-hybrid-layout">
      <div class="pos-hybrid-products">
        <div class="card">
          <div class="card-body" style="padding:14px;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <input #searchInput class="input" style="flex:1;min-width:220px;" [(ngModel)]="search" [placeholder]="profile.posSearchPlaceholder" (keyup.enter)="loadProducts()" autofocus>
              <button class="btn btn-primary" (click)="loadProducts()">Buscar</button>
              <button class="btn" (click)="search=''; loadProducts()">Limpiar</button>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
              <button class="btn btn-sm" [class.btn-primary]="selectedCategory===''" (click)="selectedCategory=''; applyCategoryFilter()">Todas</button>
              <button class="btn btn-sm" *ngFor="let c of categories.slice(0,8)" [class.btn-primary]="selectedCategory===c" (click)="selectedCategory=c; applyCategoryFilter()">{{c}}</button>
            </div>
          </div>
        </div>
        <div class="pos-hybrid-grid">
          <button type="button" class="pos-mid-tile" *ngFor="let p of filteredProductsList()" (click)="addToCart(p)">
            <div class="pos-mid-tile-icon" *ngIf="!p.image">📦</div>
            <img *ngIf="p.image" [src]="p.image" [alt]="p.name" class="pos-mid-tile-img">
            <div class="pos-mid-tile-name">{{p.name}}</div>
            <div class="pos-mid-tile-price">RD$ {{(+p.price)|number:'1.2-2'}}</div>
            <div class="muted" style="font-size:11px;">Stock: {{p.stock_qty}}</div>
          </button>
          <div *ngIf="filteredProductsList().length===0" class="empty" style="grid-column:1/-1;">Busca productos para agregarlos.</div>
        </div>
      </div>
      <div class="pos-hybrid-cart">
        <div class="card">
          <div class="card-header"><div><h2 class="card-title">Carrito y cobro</h2><p class="card-subtitle">{{cart.length}} artículo(s) · RD$ {{total() | number:'1.2-2'}}</p></div><button class="btn btn-ghost btn-sm" (click)="clearCart()">Vaciar</button></div>
          <div class="table-wrap" style="max-height:340px;overflow:auto;">
            <table>
              <thead><tr><th>Producto</th><th>Cant.</th><th class="num">Total</th><th></th></tr></thead>
              <tbody>
                <tr *ngFor="let l of cart; let i=index">
                  <td><div style="font-weight:600;">{{l.product.name}}</div><div class="muted" style="font-size:11px;">{{l.product.sku}}</div></td>
                  <td>
                    <div style="display:flex;gap:4px;align-items:center;">
                      <button class="btn btn-ghost btn-sm" (click)="dec(i)">-</button>
                      <input class="input input-sm" type="number" [(ngModel)]="l.quantity" min="1" (ngModelChange)="syncCash()" style="width:56px;text-align:center;">
                      <button class="btn btn-ghost btn-sm" (click)="inc(i)">+</button>
                    </div>
                  </td>
                  <td class="num"><strong>{{((+l.product.price*l.quantity)-(+l.discount_amount||0))|number:'1.2-2'}}</strong></td>
                  <td><button class="btn btn-ghost btn-sm" (click)="removeLine(i)">×</button></td>
                </tr>
                <tr *ngIf="cart.length===0"><td colspan="4" class="empty">Carrito vacío.</td></tr>
              </tbody>
            </table>
          </div>
          <div class="card-body" style="border-top:1px solid var(--border);">
            <div style="display:flex;justify-content:space-between;font-size:20px;font-weight:800;margin-bottom:6px;"><span>Total</span><span>RD$ {{total()|number:'1.2-2'}}</span></div>
            <p class="muted" style="margin:0 0 12px;font-size:12px;"></p>
            <button class="btn btn-primary pos-confirm-btn" (click)="openPayModal()" [disabled]="submitting || !cashSessionId || cart.length===0">{{submitting ? 'Procesando...' : 'COBRAR / CONFIRMAR VENTA'}}</button>
            <div *ngIf="lastSale" class="pos-post-sale" style="margin-top:10px;"><div><div style="font-weight:800;color:var(--success);">Venta confirmada</div><div>{{lastSale.sale_number}}</div></div><div style="display:flex;gap:8px;"><a class="btn btn-primary btn-sm" [routerLink]="['/sales', lastSale.id, 'ticket']">Ticket</a><button class="btn btn-secondary btn-sm" (click)="newSale()">Nueva venta</button></div></div>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== SUPERMERCADO: CAJA ESCÁNER ==================== -->
    <div *ngIf="profile.posLayout==='scanner'" class="pos-scanner-layout">
      <div class="pos-scanner-main">
        <div class="card">
          <div class="card-body" style="padding:10px 12px;">
            <div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap;">
              <div class="field" style="margin:0;flex:1;min-width:260px;">
                <label class="label">Escanear código de barras / SKU</label>
                <input #searchInput class="input" style="min-height:44px;font-size:16px;font-family:var(--mono);" [(ngModel)]="search" placeholder="Escanee o escriba código y Enter..." (keyup.enter)="loadProducts()" autofocus>
              </div>
              <div class="field" style="margin:0;width:110px;">
                <label class="label">Cantidad</label>
                <input #qtyInput class="input" type="number" min="1" [(ngModel)]="scanQty" style="min-height:44px;">
              </div>
              <button class="btn btn-primary" style="min-height:44px;" (click)="loadProducts()">Agregar</button>
              <button class="btn" style="min-height:44px;" (click)="focusSearch()">F2 Buscar</button>
            </div>
          </div>
        </div>
        <div class="card" style="flex:1;">
          <div class="table-wrap pos-scanner-table-wrap">
            <table class="pos-scan-table">
              <thead><tr><th>#</th><th>Código/SKU</th><th>Descripción</th><th class="num">Cant.</th><th class="num">Precio</th><th class="num">Total</th><th></th></tr></thead>
              <tbody>
                <tr *ngFor="let l of cart; let i=index" (click)="selectedLineIndex=i" [class.selected]="selectedLineIndex===i" style="cursor:pointer;">
                  <td class="mono">{{i+1}}</td>
                  <td class="mono" style="font-size:12px;">{{l.product.barcode || l.product.sku}}</td>
                  <td>{{l.product.name}}</td>
                  <td class="num">
                    <input class="input input-sm" type="number" min="1" [(ngModel)]="l.quantity" (ngModelChange)="syncCash()" style="width:72px;text-align:center;">
                  </td>
                  <td class="num mono">{{(+l.product.price)|number:'1.2-2'}}</td>
                  <td class="num"><strong>{{((+l.product.price*l.quantity)-(+l.discount_amount||0))|number:'1.2-2'}}</strong></td>
                  <td><button class="btn btn-ghost btn-sm" (click)="removeLine(i); $event.stopPropagation()">×</button></td>
                </tr>
                <tr *ngIf="cart.length===0"><td colspan="7" class="empty">Escanee un código de barras para comenzar.</td></tr>
              </tbody>
            </table>
          </div>
          <div class="card-body" style="padding:8px 12px;border-top:1px solid var(--border);display:flex;justify-content:space-between;gap:12px;font-size:12px;color:var(--text-muted);">
            <span>Líneas: <strong>{{cart.length}}</strong></span>
            <span>Artículos: <strong>{{cartItemCount()}}</strong></span>
            <span>Caja: <strong>{{cashSessionId ? ('Abierta' + (cashSessionInfo?.opened_by_name ? ' por ' + cashSessionInfo.opened_by_name : '')) : 'Cerrada'}}</strong></span>
          </div>
        </div>
      </div>

      <div class="pos-scanner-side">
        <div class="card">
          <div class="card-header"><div><h2 class="card-title">Cobro</h2><p class="card-subtitle">Total y confirmación.</p></div><span class="badge" [class.badge-success]="cashSessionId" [class.badge-danger]="!cashSessionId">{{cashSessionId ? 'Caja abierta' : 'Caja cerrada'}}</span></div>
          <div class="card-body" style="padding:14px;">
            <div class="muted" style="font-size:11px;text-transform:uppercase;font-weight:700;">Total a cobrar</div>
            <div style="font-size:38px;font-weight:900;line-height:1;color:var(--text);margin:6px 0 12px;">RD$ {{total()|number:'1.2-2'}}</div>
            <div class="field"><label class="label">Descuento línea seleccionada</label><input #discountInput class="input" type="number" min="0" [ngModel]="selectedLine()?.discount_amount || 0" (ngModelChange)="setSelectedDiscount($event)"></div>
            <p class="muted" style="margin:0 0 12px;font-size:12px;">El método de pago y el cambio se confirman en el modal.</p>
            <button class="btn btn-primary pos-confirm-btn" style="margin-top:4px;" (click)="openPayModal()" [disabled]="submitting || !cashSessionId || cart.length===0">{{submitting ? 'Procesando...' : 'F10 COBRAR'}}</button>
            <div *ngIf="lastSale" class="pos-post-sale" style="margin-top:10px;"><div><div style="font-weight:800;color:var(--success);">Confirmada</div><div class="mono">{{lastSale.sale_number}}</div></div><a class="btn btn-primary btn-sm" [routerLink]="['/sales', lastSale.id, 'ticket']">Ticket</a></div>
          </div>
        </div>
      </div>
    </div>
    <div *ngIf="profile.posLayout==='scanner'" class="pos-scan-shortcuts">
      <span><strong>F2</strong> Buscar</span>
      <span><strong>F4</strong> Cantidad</span>
      <span><strong>F8</strong> Descuento</span>
      <span><strong>F10</strong> Cobrar</span>
      <span><strong>Supr</strong> Quitar línea</span>
      <span><strong>Esc</strong> Limpiar búsqueda</span>
    </div>


    <!-- Modal cobro -->
    <div class="modal-backdrop" *ngIf="showPayModal" (click)="showPayModal=false">
      <div class="modal" style="max-width:760px;" (click)="$event.stopPropagation()">
        <div class="modal-header">
          <div>
            <h2 class="card-title" style="margin:0;font-size:20px;">Cobrar venta</h2>
            <p class="card-subtitle">Confirma montos y método de pago antes de registrar la venta.</p>
          </div>
          <button class="btn btn-ghost btn-sm" (click)="showPayModal=false">Cerrar</button>
        </div>
        <div class="modal-body">
          <div class="pos-total-box" style="margin-bottom:14px;">
            <div class="pos-total-label">Total a cobrar</div>
            <div class="pos-total-value">RD$ {{ total() | number:'1.2-2' }}</div>
            <div class="pos-total-meta"><span>Artículos: <strong>{{cartItemCount()}}</strong></span><span>Pagado: <strong>RD$ {{paid() | number:'1.2-2'}}</strong></span></div>
          </div>

          <div *ngIf="+creditPay<=0" class="grid grid-2 gap-12">
            <div class="field" style="margin:0;"><label class="label">Efectivo recibido</label><input class="input" type="number" min="0" [(ngModel)]="cashPay"></div>
            <div class="field" style="margin:0;display:flex;align-items:end;">
              <button class="btn btn-ghost btn-sm" type="button" (click)="showMorePay=!showMorePay">{{showMorePay ? 'Ocultar otras formas' : 'Tarjeta / transferencia'}}</button>
            </div>
            <ng-container *ngIf="showMorePay">
              <div class="field" style="margin:0;"><label class="label">Tarjeta</label><input class="input" type="number" min="0" [(ngModel)]="cardPay"></div>
              <div class="field" style="margin:0;"><label class="label">Transferencia</label><input class="input" type="number" min="0" [(ngModel)]="transferPay"></div>
            </ng-container>
          </div>

          <div *ngIf="+creditPay>0" class="alert alert-warn" style="margin-bottom:10px;">
            <div style="font-weight:800;">Venta FIADA (a crédito)</div>
            <div style="font-size:12px;margin-top:4px;">No se cobrará efectivo ahora. Se registrará como deuda del cliente.</div>
          </div>
          <div class="field" *ngIf="+creditPay>0" style="margin:0 0 10px 0;">
            <label class="label">Monto fiado</label>
            <input class="input" type="number" min="0" [(ngModel)]="creditPay">
          </div>

          <div class="field" style="margin-top:12px;" *ngIf="showMorePay || creditPay>0">
            <label class="label">Cliente {{(+creditPay>0) ? '(requerido para fiado)' : '(opcional)'}}</label>
            <select class="input" [(ngModel)]="selectedCustomerId">
              <option value="">Consumidor final (sin cliente)</option>
              <option *ngFor="let c of customers" [value]="c.id">{{c.name}}</option>
            </select>
            <div class="muted" style="font-size:12px;margin-top:6px;" *ngIf="+creditPay>0 && !selectedCustomerId">Selecciona un cliente para poder vender fiado.</div>
            <div style="font-size:12px;margin-top:6px;color:var(--text-muted);" *ngIf="selectedCustomerId">Saldo actual: <strong>RD$ {{selectedCustomerBalance() | number:'1.2-2'}}</strong></div>
          </div>

          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
            <ng-container *ngIf="+creditPay<=0">
              <button class="btn btn-secondary btn-sm" type="button" (click)="setExactCash()">Monto exacto</button>
              <button class="btn btn-ghost btn-sm" type="button" (click)="addQuickCash(100)">+100</button>
              <button class="btn btn-ghost btn-sm" type="button" (click)="addQuickCash(200)">+200</button>
              <button class="btn btn-ghost btn-sm" type="button" (click)="addQuickCash(500)">+500</button>
              <button class="btn btn-ghost btn-sm" type="button" (click)="addQuickCash(1000)">+1000</button>
              <button class="btn btn-ghost btn-sm" type="button" (click)="setFiado()">Fiado completo</button>
            </ng-container>
            <ng-container *ngIf="+creditPay>0">
              <button class="btn btn-secondary btn-sm" type="button" (click)="setExactCash()">Volver a efectivo</button>
            </ng-container>
            <button class="btn btn-ghost btn-sm" type="button" (click)="cashPay=0;cardPay=0;transferPay=0;creditPay=0;selectedCustomerId=''">Limpiar</button>
          </div>
          <div class="pos-change-box" [class.positive]="change()>=0" style="margin-top:10px;" *ngIf="+creditPay<=0">
            <span>Cambio</span><strong>RD$ {{ change() | number:'1.2-2' }}</strong>
          </div>
          <div class="alert alert-info" style="margin-top:10px;" *ngIf="+creditPay>0">
            <span>Se quedará debiendo: <strong>RD$ {{(+creditPay) | number:'1.2-2'}}</strong></span>
          </div>

          <div *ngIf="error" class="alert alert-error" style="margin-top:10px;">{{error}}</div>
          <div *ngIf="paid() < total()" class="alert alert-warn" style="margin-top:10px;">Falta pago: RD$ {{(total()-paid()) | number:'1.2-2'}}</div>
        </div>
        <div class="modal-footer">
          <button class="btn" (click)="showPayModal=false" [disabled]="submitting">Volver al carrito</button>
          <button class="btn btn-primary" (click)="confirmSale()" [disabled]="submitting || cart.length===0 || !cashSessionId">{{submitting ? 'Procesando...' : 'Confirmar venta'}}</button>
        </div>
      </div>
    </div>
    <!-- Shared: recent sales / detail (all layouts) -->
    <div class="card" style="margin-top:18px;">
      <div class="card-header">
        <div style="display:flex;align-items:center;gap:10px;"><h2 class="card-title">Ventas recientes</h2><span class="badge badge-muted">{{sales.length}}</span></div>
        <div style="display:flex;gap:8px;"><button class="btn btn-ghost btn-sm" (click)="loadSales()">Actualizar</button><button class="btn btn-ghost btn-sm" (click)="showRecentSales=!showRecentSales">{{showRecentSales ? 'Ocultar' : 'Mostrar'}}</button></div>
      </div>
      <div class="table-wrap" *ngIf="showRecentSales">
        <table>
          <thead><tr><th>Número</th><th>Estado</th><th class="num">Total</th></tr></thead>
          <tbody>
            <tr *ngFor="let s of sales" (click)="viewSale(s.id)" style="cursor:pointer;">
              <td class="mono" style="font-size:12px;">{{s.sale_number}}</td>
              <td><span class="badge" [class.badge-success]="s.status==='CONFIRMED'" [class.badge-danger]="s.status==='VOIDED'">{{s.status}}</span></td>
              <td class="num">{{s.total | number:'1.2-2'}}</td>
            </tr>
            <tr *ngIf="sales.length===0"><td colspan="3" class="empty">No hay ventas registradas.</td></tr>
          </tbody>
        </table>
      </div>
      <div *ngIf="selectedSale && showRecentSales" style="padding:14px 16px;border-top:1px solid var(--border);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
          <div><div class="label" style="margin-bottom:4px;">Detalle de venta</div><div style="font-weight:600;">{{selectedSale.sale_number || selectedSale.id}}</div></div>
          <span class="badge" [class.badge-success]="selectedSale.status==='CONFIRMED'" [class.badge-danger]="selectedSale.status==='VOIDED'">{{selectedSale.status}}</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;font-size:13px;margin-bottom:10px;">
          <div><span class="muted">Fecha:</span> {{selectedSale.created_at | date:'short'}}</div>
          <div><span class="muted">Total:</span> <strong>{{selectedSale.total}}</strong></div>
          <div *ngIf="selectedSale.amount_paid"><span class="muted">Pagado:</span> {{selectedSale.amount_paid}}</div>
        </div>
        <div *ngIf="selectedSale.lines?.length" style="margin-bottom:10px;">
          <div class="label" style="margin-bottom:6px;">Productos</div>
          <div *ngFor="let l of selectedSale.lines" style="display:flex;justify-content:space-between;gap:8px;font-size:12px;padding:4px 0;border-bottom:1px solid var(--border);"><span>{{l.product_name || l.sku || 'Producto'}} x {{l.quantity}}</span><span>{{l.line_total || l.total}}</span></div>
        </div>
      </div>
    </div>


    <div class="modal-backdrop" *ngIf="showCreditLimitModal" (click)="closeCreditLimitModal()">
      <div class="modal" style="max-width:520px;" (click)="$event.stopPropagation()">
        <div class="modal-header">
          <h3 class="modal-title">Límite de fiado excedido</h3>
          <button class="btn btn-ghost btn-sm" (click)="closeCreditLimitModal()">Cerrar</button>
        </div>
        <div class="modal-body">
          <div class="alert alert-warn" style="margin-bottom:12px;">{{creditLimitError}}</div>
          <p class="muted" style="font-size:13px;margin-bottom:12px;">Puedes aumentar el límite de este cliente o cancelar la venta fiada.</p>
          <div class="field" *ngIf="creditLimitCustomerId">
            <label class="label">Nuevo límite (RD$)</label>
            <input class="input" type="number" min="0" step="0.01" [(ngModel)]="creditLimitValue">
            <div class="muted" style="font-size:11px;margin-top:4px;">Usa 0 para dejar sin límite.</div>
          </div>
        </div>
        <div class="modal-footer" style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
          <button class="btn" (click)="closeCreditLimitModal()">Cancelar</button>
          <button class="btn btn-secondary" (click)="useCashInstead()">Cobrar en efectivo</button>
          <button class="btn btn-primary" *ngIf="creditLimitCustomerId" (click)="saveCreditLimitAndRetry()" [disabled]="savingCreditLimit">{{savingCreditLimit ? 'Guardando...' : 'Guardar límite y reintentar'}}</button>
        </div>
      </div>
    </div>
    <div class="mobile-pos-bar">
      <div><div style="font-size:12px;color:var(--text-muted);">Total</div><strong>RD$ {{ total() | number:'1.2-2' }}</strong></div>
      <div style="display:flex;gap:8px;"><button class="btn" (click)="scrollTo('carrito')">Carrito</button><button class="btn btn-primary" (click)="openPayModal()">Cobrar</button></div>
    </div>
  </div>
  `,
})
export class PosPage implements OnInit {
  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;
  @ViewChild('qtyInput') qtyInput?: ElementRef<HTMLInputElement>;
  @ViewChild('discountInput') discountInput?: ElementRef<HTMLInputElement>;
  auth = inject(AuthService);
  private http = inject(HttpClient);
  private router = inject(Router);
  private toast = inject(ToastService);
  apiBase = this.auth.apiBase;
  error=''; notice='';
  terminalId=''; cashRegisterId=''; cashSessionId='';
  cashSessionInfo:any=null;
  terminalName=''; cashRegisterName=''; branchName='';
  openingAmount=1000; countedAmount=0; search=''; products:Product[]=[]; topSold:Product[]=[]; cart:CartLine[]=[]; sales:Sale[]=[]; selectedSale:any=null;
  cashPay=0; cardPay=0; transferPay=0; creditPay=0; submitting=false; loadingCash=false; lastSale:any=null;
  customers:any[]=[]; selectedCustomerId='';
  showPayModal=false;
  showMorePay=false;
  creditLimitError=''; showCreditLimitModal=false; creditLimitCustomerId=''; creditLimitValue:any=''; savingCreditLimit=false;
  showRecentSales=false;
  selectedCategory=''; showAllProducts=true; scanQty=1; selectedLineIndex=0;

  get profile() { return getBusinessProfile(this.auth.businessType()); }
  selectedCustomerBalance() {
    const c = this.customers.find((x:any)=>x.id===this.selectedCustomerId);
    return +(c?.balance || 0);
  }
  get categories(): string[] {
    const set = new Set<string>();
    for (const p of this.products) { if (p.category_name) set.add(p.category_name); }
    return Array.from(set);
  }

  ngOnInit() { this.applyContext(); this.bootstrap(); }
  ngAfterViewInit() { setTimeout(()=>this.focusSearch(), 150); }
  focusSearch() { try { this.searchInput?.nativeElement?.focus(); this.searchInput?.nativeElement?.select(); } catch {} }
  private h() { return this.auth.headers(); }
  total() { return this.cart.reduce((s,l)=> s + ((+l.product.price*l.quantity) - (+l.discount_amount||0)), 0); }
  paid() { return (+this.cashPay||0)+(+this.cardPay||0)+(+this.transferPay||0)+(+this.creditPay||0); }
  change() { return Math.max(0, (+this.cashPay||0) - Math.max(0, this.total() - (+this.cardPay||0) - (+this.transferPay||0) - (+this.creditPay||0))); }
  cartItemCount() { return this.cart.reduce((s,l)=>s + (+l.quantity||0), 0); }

  applyContext() {
    this.terminalId = this.auth.terminalId();
    this.cashRegisterId = this.auth.cashRegisterId();
    this.cashSessionId = this.auth.cashSessionId();
    this.loadCashSessionInfo();
    this.terminalName = this.auth.terminalName();
    this.cashRegisterName = this.auth.cashRegisterName();
    const m = this.auth.me()?.memberships.find(x => x.company_id === this.auth.companyId());
    this.branchName = m?.branch_id === this.auth.branchId() ? (m.company_name ? '' : '') : '';
    if (this.auth.branchId()) {
      this.http.get<any>(`${this.apiBase}/branches/`, this.h()).subscribe({ next: (r) => {
        const b = (r.results ?? r).find((x:any)=>x.id===this.auth.branchId());
        if (b) this.branchName = b.name;
      }, error: () => {} });
    }
    if (!this.cashSessionId || !this.cashRegisterId) { this.router.navigateByUrl('/cash?open=1'); }
  }

  goSetup() { this.router.navigateByUrl('/setup'); }
  logout() { this.auth.logout(); this.router.navigateByUrl('/login'); }
  bootstrap() { if (this.auth.companyId()) { this.loadProducts(); this.loadTopSold(); this.loadSales(); this.loadCustomers(); } }

  loadCashSessionInfo() {
    if (!this.cashSessionId) { this.cashSessionInfo = null; return; }
    this.http.get<any>(`${this.apiBase}/cash-sessions/${this.cashSessionId}/`, this.h()).subscribe({
      next: (s) => { this.cashSessionInfo = s; },
      error: () => { this.cashSessionInfo = null; }
    });
  }
  loadCustomers() {
    if (!this.auth.companyId()) return;
    this.http.get<any>(`${this.apiBase}/customers/?page_size=200`, this.h()).subscribe({
      next:(r)=> this.customers = r.results ?? r,
      error:()=> { this.customers = []; }
    });
  }

  loadProducts() {
    this.error=''; const q = this.search ? `?search=${encodeURIComponent(this.search)}` : '';
    this.http.get<any>(`${this.apiBase}/products/${q}`, this.h()).subscribe({next:(r)=>{
      this.products=r.results??r;
      const term = (this.search||'').trim().toLowerCase();
      if (term) {
        const exact = this.products.find((p:any)=> (p.sku||'').toLowerCase()===term || (p.barcode||'').toLowerCase()===term);
        if (exact) { this.addToCart(exact, this.scanQty || 1); this.search=''; this.scanQty=1; this.focusSearch(); }
      }
    }, error:(e)=>this.error=this.fmtErr(e)});
  }
  loadTopSold() {
    this.http.get<any>(`${this.apiBase}/products/top-sold/`, this.h()).subscribe({
      next:(r)=> { this.topSold = (r.results ?? r ?? []).filter((p:any)=>p && p.id); },
      error:()=> { this.topSold = []; }
    });
  }
  addToCart(p:Product, qty=1) {
    const ex = this.cart.find(l=>l.product.id===p.id);
    const nextQty = (ex ? ex.quantity : 0) + qty;
    const stock = Number(p.stock_qty || 0);
    if (stock > 0 && nextQty > stock) {
      this.notice = `Aviso: ${p.name} tiene ${p.stock_qty} en existencia (vas a vender ${nextQty}).`;
    } else {
      if (this.notice.startsWith('Aviso:')) this.notice = '';
    }
    if (ex) ex.quantity = nextQty; else this.cart.push({product:p, quantity:qty, discount_amount:0});
    this.selectedLineIndex = this.cart.findIndex(l=>l.product.id===p.id);
    if (!this.cashPay && !this.cardPay && !this.transferPay && !this.creditPay) this.cashPay = this.total();
  }
  inc(i:number){ this.cart[i].quantity = (+this.cart[i].quantity||0) + 1; this.syncCash(); }
  dec(i:number){ this.cart[i].quantity = Math.max(1,(+this.cart[i].quantity||0)-1); this.syncCash(); }
  syncCash(){ if (!this.cardPay && !this.transferPay && !this.creditPay) this.cashPay = this.total(); }
  removeLine(i:number){ this.cart.splice(i,1); if(this.selectedLineIndex>=this.cart.length) this.selectedLineIndex=Math.max(0,this.cart.length-1); }
  clearCart(){ this.cart=[]; this.selectedLineIndex=0; this.cashPay=0; this.cardPay=0; this.transferPay=0; this.creditPay=0; }
  newSale(){ this.lastSale=null; this.notice=''; this.focusSearch(); }

  filteredProductsList(): Product[] {
    let list = [...this.products];
    if (this.selectedCategory) list = list.filter(p => (p.category_name||'') === this.selectedCategory);
    list.sort((a:any,b:any)=> (Number((+b.stock_qty)>0) - Number((+a.stock_qty)>0)) || String(a.name||'').localeCompare(String(b.name||'')));
    return list.slice(0, this.profile.posLayout==='hybrid' ? 24 : 36);
  }
  visibleProducts(): Product[] {
    let list = this.filteredProductsList();
    if (this.profile.posLayout==='counter' && !this.showAllProducts && !this.search && !this.selectedCategory) {
      return list;
    }
    return this.showAllProducts ? list : list.slice(0, 12);
  }
  applyCategoryFilter() { /* client-side filter over loaded products */ }
  pickCategory(cat: string) { this.selectedCategory = cat; this.applyCategoryFilter(); }
  clearSearch() { this.search=''; this.selectedCategory=''; this.loadProducts(); }

  selectedLine() { return this.cart[this.selectedLineIndex]; }
  setSelectedDiscount(v:any){ const l=this.selectedLine(); if(l){ l.discount_amount = +v||0; this.syncCash(); } }

  numpadPress(key: string) {
    let s = String(this.cashPay ?? '');
    if (s === '0') s = '';
    if (key === '⌫') { s = s.slice(0,-1); this.cashPay = s ? +s : 0; return; }
    if (key === '.' && s.includes('.')) return;
    s = s + key;
    const n = Number(s);
    this.cashPay = isNaN(n) ? 0 : n;
  }
  numpadClear(){ this.cashPay = 0; }
  setExactCash(){ this.cashPay = this.total(); this.cardPay=0; this.transferPay=0; this.creditPay=0; }
  addQuickCash(n:number){ this.cashPay = (+this.cashPay||0) + n; this.cardPay=0; this.transferPay=0; this.creditPay=0; }
  setFiado(){ this.creditPay = this.total(); this.cashPay=0; this.cardPay=0; this.transferPay=0; this.showMorePay=true; this.error=''; }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(e: KeyboardEvent) {
    if (this.profile.posLayout !== 'scanner') return;
    if (e.key === 'F2') { e.preventDefault(); this.focusSearch(); }
    if (e.key === 'F4') { e.preventDefault(); this.qtyInput?.nativeElement?.focus(); this.qtyInput?.nativeElement?.select(); }
    if (e.key === 'F8') { e.preventDefault(); this.discountInput?.nativeElement?.focus(); this.discountInput?.nativeElement?.select(); }
    if (e.key === 'F10') { e.preventDefault(); this.openPayModal(); }
    if (e.key === 'Escape') { this.search=''; this.focusSearch(); }
    if (e.key === 'Delete') { if (this.cart[this.selectedLineIndex]) this.removeLine(this.selectedLineIndex); }
  }

  openPayModal() {
    if (!this.cashSessionId) { this.error = 'No hay sesión de caja abierta. Ve a Caja/Setup.'; return; }
    if (this.cart.length===0) { this.error = 'Agrega al menos un producto.'; return; }
    if (this.paid() <= 0 || this.paid() < this.total()) { this.setExactCash(); }
    this.error=''; this.showPayModal=true;
  }

  validateSale(): string {
    if (!this.cashSessionId) return 'No hay sesión de caja abierta. Ve a Caja/Setup.';
    if (this.cart.length===0) return 'Agrega al menos un producto.';
    const total = this.total();
    const paid = this.paid();
    if (paid <= 0 && total > 0) return 'Indica el monto de pago.';
    if (+this.creditPay > 0 && !this.selectedCustomerId) return 'Selecciona un cliente para vender a crédito.';
    if (paid < total) return `Falta pago: RD$ ${(total-paid).toFixed(2)}`;
    for (const l of this.cart) {
      if (l.quantity <= 0) return `Cantidad inválida en ${l.product.name}.`;
      if (+l.discount_amount < 0) return `Descuento inválido en ${l.product.name}.`;
    }
    return '';
  }

  confirmSale() {
    if (this.submitting) return;
    const msg = this.validateSale();
    if (msg) { this.error = msg; return; }
    const payments:any[] = [];
    if (+this.cashPay>0) payments.push({method:'CASH', amount:+this.cashPay});
    if (+this.cardPay>0) payments.push({method:'CARD', amount:+this.cardPay});
    if (+this.transferPay>0) payments.push({method:'TRANSFER', amount:+this.transferPay});
    if (+this.creditPay>0) payments.push({method:'CREDIT', amount:+this.creditPay});
    const payload: any = {
      company: this.auth.companyId(),
      branch: this.auth.branchId(),
      terminal: this.auth.terminalId(),
      cash_session: this.cashSessionId,
      customer: this.selectedCustomerId || null,
      lines: this.cart.map(l=>({product:l.product.id, quantity:l.quantity, discount_amount:+l.discount_amount||0})),
      payments,
      idempotency_key: crypto.randomUUID(),
      source: 'POS'
    };
    this.submitting=true; this.error=''; this.notice='';
    this.http.post<any>(`${this.apiBase}/sales/confirm/`, payload, this.h()).subscribe({
      next:(s)=>{
        this.submitting=false; this.showPayModal=false; this.lastSale=s;
        this.toast.success(`Venta ${s.sale_number} confirmada.`); this.notice='';
        this.cart=[]; this.cashPay=0; this.cardPay=0; this.transferPay=0; this.creditPay=0; this.selectedCustomerId='';
        this.loadProducts(); this.loadSales(); this.loadTopSold();
        // imprimir ticket inmediatamente
        this.router.navigate(['/sales', s.id, 'ticket'], { queryParams: { print: '1' } });
      },
      error:(e)=>{
        this.submitting=false;
        const msg = this.fmtErr(e);
        const raw = e?.error?.customer?.[0] || e?.error?.customer || '';
        if (String(raw).includes('Límite de crédito excedido') || String(msg).includes('Límite de crédito excedido')) {
          this.creditLimitError = String(raw || msg);
          this.creditLimitCustomerId = this.selectedCustomerId;
          const c = this.customers.find((x:any)=>x.id===this.selectedCustomerId);
          this.creditLimitValue = c?.credit_limit ?? '';
          this.showCreditLimitModal = true;
          this.error = '';
        } else {
          this.error = msg;
        }
      }
    });
  }

  closeCreditLimitModal(){ this.showCreditLimitModal=false; this.creditLimitError=''; this.savingCreditLimit=false; }
  useCashInstead(){ this.creditPay=0; this.setExactCash(); this.closeCreditLimitModal(); this.error=''; }
  saveCreditLimitAndRetry(){
    if(!this.creditLimitCustomerId || this.savingCreditLimit) return;
    const val = Number(this.creditLimitValue);
    if(Number.isNaN(val) || val < 0){ this.creditLimitError = 'Límite inválido.'; return; }
    this.savingCreditLimit=true;
    this.http.patch<any>(`${this.apiBase}/customers/${this.creditLimitCustomerId}/`, { company: this.auth.companyId(), credit_limit: val }, this.h()).subscribe({
      next: ()=>{
        this.savingCreditLimit=false;
        this.showCreditLimitModal=false;
        this.loadCustomers();
        this.confirmSale();
      },
      error: (e)=>{ this.savingCreditLimit=false; this.creditLimitError = this.fmtErr(e); }
    });
  }

  loadSales() { this.http.get<any>(`${this.apiBase}/sales/`, this.h()).subscribe({next:(r)=>this.sales=r.results??r, error:(e)=>this.error=this.fmtErr(e)}); }
  viewSale(id:string) { this.http.get<any>(`${this.apiBase}/sales/${id}/`, this.h()).subscribe({next:(s)=>this.selectedSale=s, error:(e)=>this.error=this.fmtErr(e)}); }

  closeCash() {
    if (!this.cashSessionId || this.loadingCash) return;
    this.loadingCash=true; this.error=''; this.notice='';
    this.http.post<any>(`${this.apiBase}/cash-sessions/${this.cashSessionId}/close/`, {counted_amount:+this.countedAmount}, this.h()).subscribe({
      next:()=>{ this.loadingCash=false; this.notice='Caja cerrada.'; this.auth.setOperationalContext({cashSessionId:''}); this.cashSessionId=''; this.router.navigateByUrl('/setup'); },
      error:(e)=>{ this.loadingCash=false; this.error=this.fmtErr(e); }
    });
  }

  scrollTo(id: string) { const el = document.getElementById(id); if (el) el.scrollIntoView({behavior:'smooth', block:'start'}); }

  private fmtErr(e:any): string {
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
