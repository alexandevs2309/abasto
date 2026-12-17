import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

type Category = { id: string; name: string; is_active: boolean };
type Product = {
  id: string; company: string; category: string | null; category_name?: string;
  sku: string; barcode: string; name: string; description: string;
  cost: string; price: string; tax_rate: string; stock_qty: string;
  track_inventory: boolean; is_active: boolean;
};

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="page-header">
    <div>
      <h1 class="page-title">Catálogo de productos</h1>
      <p class="page-sub">Consulta y administra los productos usados por el punto de venta.</p>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button class="btn" (click)="loadProducts()">Actualizar</button>
      <button class="btn btn-primary" (click)="startCreate()">Nuevo producto</button>
    </div>
  </div>

  <div *ngIf="error" class="alert alert-error">{{error}}</div>
  <div *ngIf="notice" class="alert alert-success">{{notice}}</div>

  <div class="card" style="margin-bottom:16px;">
    <div class="card-body catalog-filters">
      <div class="field" style="margin:0;">
        <label class="label">Buscar</label>
        <input class="input" [(ngModel)]="search" placeholder="Nombre, SKU o código" (keyup.enter)="applyFilters()">
      </div>
      <div class="field" style="margin:0;">
        <label class="label">Categoría</label>
        <select class="input" [(ngModel)]="categoryFilter">
          <option value="">Todas</option>
          <option *ngFor="let c of categories" [value]="c.id">{{c.name}}</option>
        </select>
      </div>
      <div class="field" style="margin:0;">
        <label class="label">Estado</label>
        <select class="input" [(ngModel)]="statusFilter">
          <option value="">Todos</option>
          <option value="active">Activos</option>
          <option value="inactive">Inactivos</option>
        </select>
      </div>
      <button class="btn" (click)="applyFilters()">Buscar</button>
    </div>
  </div>

  <div class="card" *ngIf="showForm">
    <div class="card-header">
      <h2 class="card-title">{{editingId ? 'Editar producto' : 'Nuevo producto'}}</h2>
      <button class="btn btn-ghost" (click)="cancelForm()">Cerrar</button>
    </div>
    <div class="card-body">
      <div class="catalog-form-grid">
        <div class="field"><label class="label" for="pname">Nombre *</label><input class="input" id="pname" [(ngModel)]="form.name"></div>
        <div class="field"><label class="label" for="psku">SKU *</label><input class="input" id="psku" [(ngModel)]="form.sku"></div>
        <div class="field"><label class="label" for="pbar">Código de barras</label><input class="input" id="pbar" [(ngModel)]="form.barcode"></div>
        <div class="field">
          <label class="label">Categoría</label>
          <select class="input" [(ngModel)]="form.category">
            <option [ngValue]="null">Sin categoría</option>
            <option *ngFor="let c of categories" [ngValue]="c.id">{{c.name}}</option>
          </select>
        </div>
        <div class="field"><label class="label" for="pprice">Precio venta *</label><input class="input" id="pprice" type="number" min="0" step="0.01" [(ngModel)]="form.price"></div>
        <div class="field"><label class="label" for="pcost">Costo</label><input class="input" id="pcost" type="number" min="0" step="0.01" [(ngModel)]="form.cost"></div>
        <div class="field"><label class="label" for="ptax">Impuesto (%)</label><input class="input" id="ptax" type="number" min="0" step="0.01" [(ngModel)]="form.tax_rate"></div>
        <div class="field"><label class="label">Controla inventario</label>
          <select class="input" [(ngModel)]="form.track_inventory">
            <option [ngValue]="true">Sí</option>
            <option [ngValue]="false">No</option>
          </select>
        </div>
        <div class="field"><label class="label">Estado</label>
          <select class="input" [(ngModel)]="form.is_active">
            <option [ngValue]="true">Activo</option>
            <option [ngValue]="false">Inactivo</option>
          </select>
        </div>
      </div>
      <div class="catalog-form-grid">
        <div class="field"><label class="label">Unidad venta</label><select class="input" [(ngModel)]="form.sale_unit"><option value="UND">Unidad</option><option value="LB">Libra</option><option value="KG">Kilogramo</option><option value="LITRO">Litro</option><option value="PAQUETE">Paquete</option><option value="CAJA">Caja</option></select></div>
        <div class="field"><label class="label">Unidad compra</label><select class="input" [(ngModel)]="form.purchase_unit"><option value="UND">Unidad</option><option value="LB">Libra</option><option value="KG">Kilogramo</option><option value="LITRO">Litro</option><option value="PAQUETE">Paquete</option><option value="CAJA">Caja</option></select></div>
        <div class="field"><label class="label">Factor compra→venta</label><input class="input" type="number" min="0.0001" step="0.0001" [(ngModel)]="form.purchase_to_sale_factor"></div>
        <div class="field"><label class="label">Stock mínimo</label><input class="input" type="number" min="0" step="0.001" [(ngModel)]="form.min_stock"></div>
        <div class="field"><label class="label">Pesable</label><select class="input" [(ngModel)]="form.is_weighable"><option [ngValue]="false">No</option><option [ngValue]="true">Sí</option></select></div>
      </div>
      <div class="field"><label class="label" for="pdesc">Descripción</label><textarea class="input" id="pdesc" rows="3" [(ngModel)]="form.description" style="resize:vertical;"></textarea></div>
      <p class="muted" style="font-size:12px;margin:0 0 12px;">La existencia no se edita aquí. El stock actual es controlado por movimientos de inventario (solo lectura).</p>
      <div *ngIf="formError" class="alert alert-error">{{formError}}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary" (click)="save()" [disabled]="saving">{{saving ? 'Guardando...' : (editingId ? 'Guardar cambios' : 'Crear producto')}}</button>
        <button class="btn" (click)="cancelForm()" [disabled]="saving">Cancelar</button>
      </div>
    </div>
  </div>

  <div class="card">
    <div class="card-header">
      <h2 class="card-title">Productos</h2>
      <span class="muted" style="font-size:12px;">{{totalCount}} registros</span>
    </div>
    <div class="card-body" *ngIf="loading">Cargando productos...</div>
    <div class="table-wrap" *ngIf="!loading">
      <table>
        <thead>
          <tr>
            <th>SKU</th><th>Producto</th><th>Categoría</th><th>Precio</th><th>Existencia</th><th>Estado</th><th>Acción</th>
          </tr>
        </thead>
        <tbody>
          <tr *ngFor="let p of filteredProducts()">
            <td style="font-family:var(--mono);font-size:12px;">{{p.sku}}</td>
            <td>
              <div style="font-weight:500;">{{p.name}}</div>
              <div class="muted" style="font-size:11px;" *ngIf="p.barcode">Código: {{p.barcode}}</div>
            </td>
            <td>{{p.category_name || '—'}}</td>
            <td>{{p.price}}</td>
            <td>
              <span *ngIf="!p.track_inventory" class="muted">No aplica</span>
              <span *ngIf="p.track_inventory">{{p.stock_qty}}</span>
              <span *ngIf="p.track_inventory && isOut(p)" class="badge badge-danger" style="margin-left:6px;">Sin existencias</span>
            </td>
            <td><span class="badge" [class.badge-success]="p.is_active" [class.badge-danger]="!p.is_active">{{p.is_active ? 'Activo' : 'Inactivo'}}</span></td>
            <td><button class="btn" (click)="startEdit(p)">Editar</button></td>
          </tr>
          <tr *ngIf="filteredProducts().length===0">
            <td colspan="7" class="empty">No hay productos para mostrar.</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="card-body" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;" *ngIf="!loading">
      <span class="muted" style="font-size:12px;">Página {{page}}<span *ngIf="totalCount"> · {{totalCount}} total</span></span>
      <div style="display:flex;gap:8px;">
        <button class="btn" (click)="prevPage()" [disabled]="!prevUrl">Anterior</button>
        <button class="btn" (click)="nextPage()" [disabled]="!nextUrl">Siguiente</button>
      </div>
    </div>
  </div>
  `,
})
export class CatalogPage implements OnInit {
  auth = inject(AuthService);
  private http = inject(HttpClient);
  private router = inject(Router);
  apiBase = this.auth.apiBase;

  products: Product[] = [];
  categories: Category[] = [];
  loading = false;
  saving = false;
  error = '';
  notice = '';
  formError = '';
  search = '';
  categoryFilter = '';
  statusFilter = '';
  page = 1;
  totalCount = 0;
  nextUrl: string | null = null;
  prevUrl: string | null = null;

  showForm = false;
  editingId: string | null = null;
  form: any = this.emptyForm();

  ngOnInit() { this.loadCategories(); this.loadProducts(); }
  private h() { return this.auth.headers(); }

  emptyForm() {
    return { name: '', sku: '', barcode: '', category: null, description: '', cost: '0.00', price: '0.00', tax_rate: '0.00', track_inventory: true, is_active: true };
  }

  loadCategories() {
    this.http.get<any>(`${this.apiBase}/categories/`, this.h()).subscribe({
      next: (r) => { this.categories = (r.results ?? r).filter((c:any) => c.company === this.auth.companyId() || !this.auth.companyId()); },
      error: () => { /* categories are secondary; product list shows main error */ }
    });
  }

  loadProducts(url?: string) {
    this.loading = true; this.error = '';
    const q = this.search ? `&search=${encodeURIComponent(this.search)}` : '';
    const endpoint = url || `${this.apiBase}/products/?page=${this.page}${q}`;
    this.http.get<any>(endpoint, this.h()).subscribe({
      next: (r) => {
        const rows = r.results ?? r;
        this.products = rows;
        this.totalCount = r.count ?? rows.length;
        this.nextUrl = r.next ?? null;
        this.prevUrl = r.previous ?? null;
        this.loading = false;
      },
      error: (e) => { this.loading = false; this.error = this.fmtErr(e); }
    });
  }

  applyFilters() { this.page = 1; this.loadProducts(); }

  filteredProducts() {
    return this.products.filter(p => {
      if (this.categoryFilter && p.category !== this.categoryFilter) return false;
      if (this.statusFilter === 'active' && !p.is_active) return false;
      if (this.statusFilter === 'inactive' && p.is_active) return false;
      return true;
    });
  }

  nextPage() { if (this.nextUrl) { this.page++; this.loadProducts(this.nextUrl); } }
  prevPage() { if (this.prevUrl) { this.page = Math.max(1, this.page - 1); this.loadProducts(this.prevUrl); } }

  isOut(p: Product) { return Number(p.stock_qty) <= 0; }

  startCreate() {
    this.editingId = null;
    this.form = this.emptyForm();
    this.formError = ''; this.notice = ''; this.showForm = true;
  }
  startEdit(p: any) {
    this.editingId = p.id;
    this.form = { name: p.name, sku: p.sku, barcode: p.barcode || '', category: p.category, description: p.description || '', sale_unit: p.sale_unit||'UND', purchase_unit: p.purchase_unit||'UND', purchase_to_sale_factor: p.purchase_to_sale_factor||'1.0000', is_weighable: !!p.is_weighable, min_stock: p.min_stock||'0.000', cost: p.cost, price: p.price, tax_rate: p.tax_rate, track_inventory: p.track_inventory, is_active: p.is_active };
    this.formError = ''; this.notice = ''; this.showForm = true;
  }
  cancelForm() { this.showForm = false; this.editingId = null; this.formError = ''; }

  save() {
    if (this.saving) return;
    this.formError = ''; this.notice = '';
    const name = (this.form.name || '').trim();
    const sku = (this.form.sku || '').trim();
    if (!name) { this.formError = 'El nombre es obligatorio.'; return; }
    if (!sku) { this.formError = 'El SKU es obligatorio.'; return; }
    if (this.form.price === '' || this.form.price === null || Number(this.form.price) < 0) { this.formError = 'El precio debe ser un valor válido mayor o igual a 0.'; return; }
    const payload: any = {
      company: this.auth.companyId(),
      name,
      sku,
      barcode: (this.form.barcode || '').trim(),
      category: this.form.category || null,
      description: this.form.description || '',
      sale_unit: this.form.sale_unit || 'UND',
      purchase_unit: this.form.purchase_unit || 'UND',
      purchase_to_sale_factor: this.form.purchase_to_sale_factor ?? '1.0000',
      is_weighable: !!this.form.is_weighable,
      min_stock: this.form.min_stock ?? '0.000',
      cost: this.form.cost ?? '0.00',
      price: this.form.price ?? '0.00',
      tax_rate: this.form.tax_rate ?? '0.00',
      track_inventory: !!this.form.track_inventory,
      is_active: !!this.form.is_active,
    };
    this.saving = true;
    const req = this.editingId
      ? this.http.patch<any>(`${this.apiBase}/products/${this.editingId}/`, payload, this.h())
      : this.http.post<any>(`${this.apiBase}/products/`, payload, this.h());
    req.subscribe({
      next: () => {
        this.saving = false;
        this.notice = this.editingId ? 'Producto actualizado.' : 'Producto creado.';
        this.showForm = false;
        this.editingId = null;
        this.loadProducts();
      },
      error: (e) => { this.saving = false; this.formError = this.fmtErr(e); }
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
