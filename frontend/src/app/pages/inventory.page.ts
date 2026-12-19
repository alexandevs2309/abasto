import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { getBusinessProfile } from '../services/business-profile';

type Category = { id: string; name: string };
type Product = {
  id: string; company: string; category: string | null; category_name?: string;
  sku: string; barcode: string; name: string; description: string;
  cost: string; price: string; stock_qty: string; track_inventory: boolean; is_active: boolean;
};
type Movement = {
  id: string; company: string; branch: string; branch_name?: string; product: string;
  product_sku?: string; product_name?: string; movement_type: string; quantity: string;
  reference_type: string; reference_id: string; note: string; created_by?: string;
  created_by_username?: string; idempotency_key: string; created_at: string; resulting_stock?: string;
};

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="page-header">
    <div>
      <p class="eyebrow">Productos · Inventario</p>
      <h1 class="page-title">Inventario / Existencias</h1>
      <p class="page-sub">Control de existencias y movimientos (entradas, salidas, ajustes). Los precios y datos del producto se editan en Catálogo.</p>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button class="btn" (click)="refreshAll()">Actualizar</button>
    </div>
  </div>

  <div *ngIf="error" class="alert alert-error">{{error}}</div>
  <div *ngIf="notice" class="alert alert-success">{{notice}}</div>

  <div class="card" style="margin-bottom:16px;" [class.pos-mode-supermarket]="profile.inventoryMode==='dense'">
    <div class="card-body inventory-summary">
      <div class="metric"><div class="metric-label">{{profile.inventoryMode==='simple' ? 'Productos controlados' : 'Controlan inventario'}}</div><div class="metric-value">{{trackedCount()}}</div></div>
      <div class="metric"><div class="metric-label">Con existencias</div><div class="metric-value" style="color:var(--success);">{{inStockCount()}}</div></div>
      <div class="metric"><div class="metric-label">{{profile.inventoryMode==='simple' ? 'Faltantes (reponer)' : 'Sin existencias'}}</div><div class="metric-value" [style.color]="outOfStockCount()>0 ? 'var(--danger)' : 'var(--text)'">{{outOfStockCount()}}</div></div>
      <div class="metric" *ngIf="profile.inventoryShowCostValue && auth.hasCapability('view_costs')"><div class="metric-label">Valor estimado (costo)</div><div class="metric-value">{{estimatedCostValue() | number:'1.2-2'}}</div></div>
      <div class="metric" *ngIf="!profile.inventoryShowCostValue"><div class="metric-label">Acción rápida</div><div class="metric-value" style="font-size:14px;color:var(--text-muted);">Revisa faltantes</div></div>
    </div>
  </div>

  <div *ngIf="profile.inventoryMode==='simple' && outOfStockCount()>0" class="alert alert-error" style="margin-bottom:16px;">
    Hay {{outOfStockCount()}} producto(s) sin existencias. Revisa la lista y registra entrada cuando repongas.
  </div>

  <div class="inventory-grid">
    <div style="display:grid;gap:16px;">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Existencias</h2>
          <span class="muted" style="font-size:12px;">{{productCount}} registros</span>
        </div>
        <div class="card-body catalog-filters">
          <div class="field" style="margin:0;">
            <label class="label">Buscar</label>
            <input class="input" [(ngModel)]="search" placeholder="Nombre, SKU o código" (keyup.enter)="applyProductFilters()">
          </div>
          <div class="field" style="margin:0;">
            <label class="label">Categoría</label>
            <select class="input" [(ngModel)]="categoryFilter">
              <option value="">Todas</option>
              <option *ngFor="let c of categories" [value]="c.id">{{c.name}}</option>
            </select>
          </div>
          <div class="field" style="margin:0;">
            <label class="label">Stock</label>
            <select class="input" [(ngModel)]="stockFilter">
              <option value="">Todos</option>
              <option value="in">Con existencias</option>
              <option value="out">Sin existencias</option>
              <option value="no-track">Sin seguimiento</option>
            </select>
          </div>
          <button class="btn" (click)="applyProductFilters()">Buscar</button>
        </div>
        <div class="card-body" *ngIf="loadingProducts">Cargando inventario...</div>
        <div class="table-wrap" *ngIf="!loadingProducts">
          <table [style.font-size.px]="profile.inventoryMode==='dense' ? 12 : 13">
            <thead><tr>
              <th>SKU</th>
              <th>Producto</th>
              <th *ngIf="profile.inventoryMode!=='simple'">Categoría</th>
              <th>Existencia</th>
              <th *ngIf="profile.inventoryMode!=='simple'">Estado</th>
              <th></th>
            </tr></thead>
            <tbody>
              <tr *ngFor="let p of filteredProducts()" [style.background]="(profile.inventoryMode==='simple' && p.track_inventory && isOut(p)) ? 'var(--danger-soft)' : null">
                <td style="font-family:var(--mono);font-size:12px;">{{p.sku}}</td>
                <td>
                  <div [style.font-weight]="profile.inventoryMode==='simple' ? '700' : '500'" [style.font-size.px]="profile.inventoryMode==='simple' ? 15 : null">{{p.name}}</div>
                  <div class="muted" style="font-size:11px;" *ngIf="!p.track_inventory">Sin seguimiento</div>
                  <div class="muted" style="font-size:11px;" *ngIf="profile.inventoryMode==='simple' && p.category_name">{{p.category_name}}</div>
                </td>
                <td *ngIf="profile.inventoryMode!=='simple'">{{p.category_name || '—'}}</td>
                <td>
                  <span *ngIf="!p.track_inventory" class="muted">No aplica</span>
                  <span *ngIf="p.track_inventory" [style.font-weight]="profile.inventoryMode==='simple' ? '800' : null" [style.font-size.px]="profile.inventoryMode==='simple' ? 16 : null">{{p.stock_qty}}</span>
                  <span *ngIf="p.track_inventory && isOut(p)" class="badge badge-danger" style="margin-left:6px;">Falta</span>
                </td>
                <td *ngIf="profile.inventoryMode!=='simple'"><span class="badge" [class.badge-success]="p.is_active" [class.badge-danger]="!p.is_active">{{p.is_active ? 'Activo' : 'Inactivo'}}</span></td>
                <td style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button class="btn btn-sm" (click)="selectProduct(p)">Ver</button>
                  <button class="btn btn-sm" [class.btn-primary]="profile.inventoryMode==='simple'" (click)="prepareMovement(p)">Mover</button>
                </td>
              </tr>
              <tr *ngIf="filteredProducts().length===0"><td [attr.colspan]="profile.inventoryMode==='simple' ? 4 : 6" class="empty">No hay productos para mostrar.</td></tr>
            </tbody>
          </table>
        </div>
        <div class="card-body" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;" *ngIf="!loadingProducts">
          <span class="muted" style="font-size:12px;">Página {{productPage}}<span *ngIf="productCount"> · {{productCount}} total</span></span>
          <div style="display:flex;gap:8px;">
            <button class="btn" (click)="prevProducts()" [disabled]="!prevProductsUrl">Anterior</button>
            <button class="btn" (click)="nextProducts()" [disabled]="!nextProductsUrl">Siguiente</button>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Historial de movimientos</h2>
          <span class="muted" style="font-size:12px;">{{movementCount}} registros</span>
        </div>
        <div class="card-body movement-filters">
          <div class="field" style="margin:0;">
            <label class="label">Producto (ID seleccionado)</label>
            <input class="input" [value]="selectedProduct ? (selectedProduct.sku + ' - ' + selectedProduct.name) : 'Todos'" disabled>
          </div>
          <div class="field" style="margin:0;">
            <label class="label">Tipo</label>
            <select class="input" [(ngModel)]="movementTypeFilter">
              <option value="">Todos</option>
              <option value="IN">Entrada (IN)</option>
              <option value="OUT">Salida (OUT)</option>
              <option value="ADJUSTMENT">Ajuste</option>
              <option value="SALE">Venta</option>
              <option value="RETURN">Devolución</option>
            </select>
          </div>
          <div class="field" style="margin:0;">
            <label class="label">Desde</label>
            <input class="input" type="date" [(ngModel)]="dateFrom">
          </div>
          <div class="field" style="margin:0;">
            <label class="label">Hasta</label>
            <input class="input" type="date" [(ngModel)]="dateTo">
          </div>
        </div>
        <div class="card-body" style="padding-top:0;display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn" (click)="applyMovementFilters()">Aplicar filtros</button>
          <button class="btn" (click)="clearMovementFilters()">Limpiar</button>
        </div>
        <div class="card-body" *ngIf="loadingMovements">Cargando movimientos...</div>
        <div class="table-wrap" *ngIf="!loadingMovements">
          <table>
            <thead><tr><th>Fecha</th><th>Producto</th><th>Tipo</th><th>Cantidad</th><th>Referencia</th><th>Usuario</th></tr></thead>
            <tbody>
              <tr *ngFor="let m of movements">
                <td style="font-size:12px;">{{m.created_at | date:'short'}}</td>
                <td><div>{{m.product_name || '—'}}</div><div class="muted" style="font-size:11px;">{{m.product_sku}}</div></td>
                <td><span class="badge" [class.badge-success]="m.movement_type==='IN' || m.movement_type==='RETURN'" [class.badge-danger]="m.movement_type==='OUT' || m.movement_type==='SALE'">{{m.movement_type}}</span></td>
                <td>{{m.quantity}}</td>
                <td style="font-size:12px;">{{m.reference_type || '—'}}<span *ngIf="m.reference_id"> / {{m.reference_id | slice:0:8}}</span></td>
                <td style="font-size:12px;">{{m.created_by_username || '—'}}</td>
              </tr>
              <tr *ngIf="movements.length===0"><td colspan="6" class="empty">No hay movimientos para los filtros seleccionados.</td></tr>
            </tbody>
          </table>
        </div>
        <div class="card-body" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;" *ngIf="!loadingMovements">
          <span class="muted" style="font-size:12px;">Página {{movementPage}}<span *ngIf="movementCount"> · {{movementCount}} total</span></span>
          <div style="display:flex;gap:8px;">
            <button class="btn" (click)="prevMovements()" [disabled]="!prevMovementsUrl">Anterior</button>
            <button class="btn" (click)="nextMovements()" [disabled]="!nextMovementsUrl">Siguiente</button>
          </div>
        </div>
      </div>
    </div>

    <div style="display:grid;gap:16px;">
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">{{profile.inventoryMode==='simple' ? 'Entrada / salida rápida' : 'Registrar movimiento'}}</h2>
            <p class="card-subtitle" *ngIf="profile.inventoryMode==='simple'">Registra reposición o salida manual.</p>
          </div>
        </div>
        <div class="card-body">
          <p class="muted" style="font-size:12px;margin-top:0;">{{profile.inventoryMode==='simple' ? 'Usa Entrada para reponer y Salida para merma/retiro. El ajuste es para correcciones.' : 'Solo movimientos manuales (IN/OUT/ADJUSTMENT). SALE/RETURN los genera el sistema.'}}</p>
          <div class="field">
            <label class="label">Producto</label>
            <select class="input" [(ngModel)]="moveForm.product">
              <option value="">Selecciona producto</option>
              <option *ngFor="let p of productsForSelect()" [value]="p.id">{{p.sku}} - {{p.name}}</option>
            </select>
          </div>
          <div class="field">
            <label class="label">Tipo</label>
            <select class="input" [(ngModel)]="moveForm.movement_type">
              <option value="IN">Entrada (IN)</option>
              <option value="OUT">Salida (OUT)</option>
              <option value="ADJUSTMENT">Ajuste (ADJUSTMENT)</option>
            </select>
          </div>
          <div class="field">
            <label class="label">Cantidad</label>
            <input class="input" type="number" step="0.001" [(ngModel)]="moveForm.quantity">
            <div class="muted" style="font-size:11px;margin-top:4px;">IN/OUT: cantidad positiva. Ajuste: positivo suma, negativo resta.</div>
          </div>
          <div class="field">
            <label class="label">Motivo / nota</label>
            <textarea class="input" rows="3" [(ngModel)]="moveForm.note" style="resize:vertical;"></textarea>
            <div class="muted" style="font-size:11px;margin-top:4px;">Obligatorio para ajuste.</div>
          </div>
          <div *ngIf="moveError" class="alert alert-error">{{moveError}}</div>
          <div *ngIf="moveNotice" class="alert alert-success">{{moveNotice}}</div>
          <button class="btn btn-primary" (click)="submitMovement()" [disabled]="savingMove" style="width:100%;justify-content:center;">
            {{savingMove ? 'Guardando...' : 'Registrar movimiento'}}
          </button>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Detalle de producto</h2></div>
        <div class="card-body muted" *ngIf="!selectedProduct">Selecciona un producto para ver detalle.</div>
        <div class="card-body" *ngIf="selectedProduct">
          <div style="display:grid;gap:10px;margin-bottom:14px;">
            <div><div class="label">Producto</div><strong>{{selectedProduct.name}}</strong></div>
            <div><div class="label">SKU</div><span style="font-family:var(--mono)">{{selectedProduct.sku}}</span></div>
            <div><div class="label">Categoría</div><span>{{selectedProduct.category_name || '—'}}</span></div>
            <div><div class="label">Seguimiento</div><span>{{selectedProduct.track_inventory ? 'Controla inventario' : 'No controla inventario'}}</span></div>
            <div><div class="label">Existencia actual</div><strong>{{selectedProduct.track_inventory ? selectedProduct.stock_qty : 'No aplica'}}</strong></div>
            <div><div class="label">Estado</div><span>{{selectedProduct.is_active ? 'Activo' : 'Inactivo'}}</span></div>
          </div>
          <button class="btn" (click)="loadMovementsForSelected()" [disabled]="!selectedProduct">Ver movimientos del producto</button>
        </div>
      </div>
    </div>
  </div>
  `,
})
export class InventoryPage implements OnInit {
  auth = inject(AuthService);
  private http = inject(HttpClient);
  private router = inject(Router);
  apiBase = this.auth.apiBase;
  profile = getBusinessProfile(this.auth.businessType());

  products: Product[] = [];
  categories: Category[] = [];
  movements: Movement[] = [];
  selectedProduct: Product | null = null;

  loadingProducts = false;
  loadingMovements = false;
  savingMove = false;
  error = '';
  notice = '';
  moveError = '';
  moveNotice = '';

  search = '';
  categoryFilter = '';
  stockFilter = '';
  productPage = 1;
  productCount = 0;
  nextProductsUrl: string | null = null;
  prevProductsUrl: string | null = null;

  movementTypeFilter = '';
  dateFrom = '';
  dateTo = '';
  movementPage = 1;
  movementCount = 0;
  nextMovementsUrl: string | null = null;
  prevMovementsUrl: string | null = null;

  moveForm = { product: '', movement_type: 'IN', quantity: '1.000', note: '' };

  ngOnInit() { this.loadCategories(); this.loadProducts(); this.loadMovements(); }
  private h() { return this.auth.headers(); }

  refreshAll() { this.loadProducts(); this.loadMovements(); }

  loadCategories() {
    this.http.get<any>(`${this.apiBase}/categories/`, this.h()).subscribe({
      next: (r) => { this.categories = (r.results ?? r); },
      error: () => {}
    });
  }

  loadProducts(url?: string) {
    this.loadingProducts = true; this.error = '';
    const q = this.search ? `&search=${encodeURIComponent(this.search)}` : '';
    const endpoint = url || `${this.apiBase}/products/?page=${this.productPage}${q}`;
    this.http.get<any>(endpoint, this.h()).subscribe({
      next: (r) => {
        const rows = r.results ?? r;
        this.products = rows;
        this.productCount = r.count ?? rows.length;
        this.nextProductsUrl = r.next ?? null;
        this.prevProductsUrl = r.previous ?? null;
        this.loadingProducts = false;
        if (this.selectedProduct) {
          const fresh = this.products.find(p => p.id === this.selectedProduct!.id);
          if (fresh) this.selectedProduct = fresh;
        }
      },
      error: (e) => { this.loadingProducts = false; this.error = this.fmtErr(e); }
    });
  }

  applyProductFilters() { this.productPage = 1; this.loadProducts(); }
  filteredProducts() {
    return this.products.filter(p => {
      if (this.categoryFilter && p.category !== this.categoryFilter) return false;
      if (this.stockFilter === 'in' && (!p.track_inventory || this.isOut(p))) return false;
      if (this.stockFilter === 'out' && (!p.track_inventory || !this.isOut(p))) return false;
      if (this.stockFilter === 'no-track' && p.track_inventory) return false;
      return true;
    });
  }

  trackedCount() { return this.products.filter(p => p.track_inventory).length; }
  inStockCount() { return this.products.filter(p => p.track_inventory && !this.isOut(p)).length; }
  outOfStockCount() { return this.products.filter(p => p.track_inventory && this.isOut(p)).length; }
  estimatedCostValue() {
    return this.products.reduce((sum, p) => {
      if (!p.track_inventory) return sum;
      return sum + (Number(p.stock_qty || 0) * Number(p.cost || 0));
    }, 0);
  }
  isOut(p: Product) { return Number(p.stock_qty) <= 0; }

  nextProducts() { if (this.nextProductsUrl) { this.productPage++; this.loadProducts(this.nextProductsUrl); } }
  prevProducts() { if (this.prevProductsUrl) { this.productPage = Math.max(1, this.productPage - 1); this.loadProducts(this.prevProductsUrl); } }

  selectProduct(p: Product) { this.selectedProduct = p; this.moveForm.product = p.id; }
  prepareMovement(p: Product) { this.selectedProduct = p; this.moveForm.product = p.id; this.moveNotice=''; this.moveError=''; }
  productsForSelect() { return this.products.filter(p => p.is_active); }

  loadMovements(url?: string) {
    this.loadingMovements = true;
    let endpoint = url;
    if (!endpoint) {
      let params = new HttpParams().set('page', String(this.movementPage));
      if (this.selectedProduct) params = params.set('product', this.selectedProduct.id);
      if (this.movementTypeFilter) params = params.set('movement_type', this.movementTypeFilter);
      if (this.dateFrom) params = params.set('date_from', this.dateFrom);
      if (this.dateTo) params = params.set('date_to', this.dateTo);
      endpoint = `${this.apiBase}/inventory-movements/?${params.toString()}`;
    }
    this.http.get<any>(endpoint, this.h()).subscribe({
      next: (r) => {
        const rows = r.results ?? r;
        this.movements = rows;
        this.movementCount = r.count ?? rows.length;
        this.nextMovementsUrl = r.next ?? null;
        this.prevMovementsUrl = r.previous ?? null;
        this.loadingMovements = false;
      },
      error: (e) => { this.loadingMovements = false; this.error = this.fmtErr(e); }
    });
  }
  applyMovementFilters() { this.movementPage = 1; this.loadMovements(); }
  clearMovementFilters() { this.movementTypeFilter=''; this.dateFrom=''; this.dateTo=''; this.movementPage=1; this.loadMovements(); }
  loadMovementsForSelected() { this.movementPage = 1; this.loadMovements(); }
  nextMovements() { if (this.nextMovementsUrl) { this.movementPage++; this.loadMovements(this.nextMovementsUrl); } }
  prevMovements() { if (this.prevMovementsUrl) { this.movementPage = Math.max(1, this.movementPage - 1); this.loadMovements(this.prevMovementsUrl); } }

  submitMovement() {
    if (this.savingMove) return;
    this.moveError = ''; this.moveNotice = '';
    const product = this.products.find(p => p.id === this.moveForm.product) || this.selectedProduct;
    if (!this.moveForm.product) { this.moveError = 'Selecciona un producto.'; return; }
    if (!this.moveForm.movement_type) { this.moveError = 'Selecciona un tipo de movimiento.'; return; }
    const qty = Number(this.moveForm.quantity);
    if (!this.moveForm.quantity || Number.isNaN(qty) || qty === 0) { this.moveError = 'Cantidad inválida.'; return; }
    if (this.moveForm.movement_type !== 'ADJUSTMENT' && qty < 0) { this.moveError = 'Para IN/OUT usa cantidad positiva.'; return; }
    if (this.moveForm.movement_type === 'ADJUSTMENT' && !this.moveForm.note.trim()) { this.moveError = 'El motivo es obligatorio para ajuste.'; return; }
    if (product && !product.track_inventory) { this.moveError = 'El producto no controla inventario.'; return; }
    if (product && !product.is_active) { this.moveError = 'El producto está inactivo.'; return; }

    const payload = {
      company: this.auth.companyId(),
      branch: this.auth.branchId(),
      product: this.moveForm.product,
      movement_type: this.moveForm.movement_type,
      quantity: this.moveForm.quantity,
      note: this.moveForm.note || '',
      reference_type: 'MANUAL',
      reference_id: '',
      idempotency_key: (crypto as any).randomUUID ? crypto.randomUUID() : `inv-${Date.now()}-${Math.random()}`,
    };
    this.savingMove = true;
    this.http.post<any>(`${this.apiBase}/inventory-movements/`, payload, this.h()).subscribe({
      next: (r) => {
        this.savingMove = false;
        this.moveNotice = `Movimiento registrado. Stock resultante: ${r.resulting_stock ?? 'actualizado'}.`;
        this.moveForm.note = '';
        this.loadProducts();
        this.loadMovements();
      },
      error: (e) => { this.savingMove = false; this.moveError = this.fmtErr(e); }
    });
  }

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
