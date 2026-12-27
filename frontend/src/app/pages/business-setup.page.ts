import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../ui/toast.service';

type Profile = { id:'colmado'|'minimarket'|'supermarket'; name:string; desc:string; points:string[]; icon:string; };

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
  <div class="page-header">
    <div>
      <p class="eyebrow">Configuración</p>
      <h1 class="page-title">Perfil del negocio</h1>
      <p class="page-sub">Define el tipo de negocio (colmado/minimarket/supermercado) para adaptar la experiencia. No cambia permisos ni datos; solo presentación y enfoque operativo.</p>
    </div>
  </div>

  <div *ngIf="error" class="alert alert-error">{{error}}</div>
  <div *ngIf="notice" class="alert alert-success">{{notice}}</div>

  <div class="card" style="margin-bottom:18px;" *ngIf="!currentCompany()">
    <div class="card-header"><h2 class="card-title">Crear nuevo negocio</h2></div>
    <div class="card-body">
      <div class="field" style="max-width:420px;">
        <label class="label">Nombre del negocio *</label>
        <input class="input" [(ngModel)]="name" placeholder="Ej: Colmado La Esquina">
      </div>

      <div class="label" style="margin-bottom:10px;">¿Qué tipo de negocio estás administrando?</div>
      <div class="biz-type-grid">
        <button type="button" class="biz-type-card" *ngFor="let p of profiles" (click)="selected=p.id" [class.selected]="selected===p.id">
          <div class="biz-type-icon">{{p.icon}}</div>
          <div class="biz-type-name">{{p.name}}</div>
          <div class="biz-type-desc">{{p.desc}}</div>
          <ul class="biz-type-points">
            <li *ngFor="let pt of p.points">{{pt}}</li>
          </ul>
          <div class="biz-type-check">{{selected===p.id ? 'Seleccionado' : 'Seleccionar'}}</div>
        </button>
      </div>

      <div style="margin-top:18px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
        <button class="btn btn-primary" (click)="create()" [disabled]="saving || !name.trim() || !selected">{{saving?'Creando...':'Crear negocio'}}</button>
        <span class="muted" style="font-size:12px;">El tipo se elige al crear el negocio y no se puede cambiar después.</span>
      </div>
    </div>
  </div>

  <div class="card" *ngIf="currentCompany()">
    <div class="card-header"><h2 class="card-title">Empresa actual</h2></div>
    <div class="card-body" style="display:flex;justify-content:space-between;gap:16px;align-items:flex-start;flex-wrap:wrap;">
      <div style="flex:1;min-width:260px;">
        <div class="field" style="margin:0 0 8px;">
          <label class="label">Nombre del negocio</label>
          <input class="input" [(ngModel)]="companyName" placeholder="Nombre del negocio">
        </div>
        <div class="grid grid-2 gap-12" style="margin-top:8px;">
          <div class="field" style="margin:0;"><label class="label">RNC / Cédula</label><input class="input" [(ngModel)]="taxId" placeholder="Ej: 130-00000-1"></div>
          <div class="field" style="margin:0;"><label class="label">Teléfono</label><input class="input" [(ngModel)]="phone" placeholder="Ej: 809-000-0000"></div>
        </div>
        <div class="field" style="margin-top:8px;"><label class="label">Dirección</label><input class="input" [(ngModel)]="address" placeholder="Dirección del negocio"></div>
        <div class="field" style="margin-top:10px;">
          <label class="label">Logo del negocio (para ticket)</label>
          <input class="input" type="file" accept="image/*" (change)="onLogoSelected($event)">
          <div *ngIf="logoUrl" style="margin-top:8px;display:flex;gap:10px;align-items:center;">
            <img [src]="logoUrl" alt="Logo" style="width:64px;height:64px;object-fit:contain;border:1px solid var(--line);border-radius:8px;background:#fff;padding:4px;">
            <button type="button" class="btn btn-ghost btn-sm" (click)="removeLogo()">Quitar logo</button>
          </div>
        </div>
        <div class="muted" style="font-size:13px;margin-top:4px;">Tipo de negocio: <strong>{{auth.businessTypeLabel()}}</strong></div>
        <div class="muted" style="font-size:12px;margin-top:6px;" *ngIf="auth.businessType()">El tipo de negocio se define al crear el negocio y no se puede cambiar. Esto mantiene la configuración y la experiencia consistentes.</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <ng-container *ngIf="!auth.businessType()">
          <select class="input" style="width:auto;min-width:180px;" [(ngModel)]="changeType">
            <option value="colmado">Colmado</option>
            <option value="minimarket">Minimarket</option>
            <option value="supermarket">Supermercado</option>
          </select>
          <span class="muted" style="font-size:12px;">Puedes definirlo una sola vez.</span>
        </ng-container>
        <button class="btn btn-primary" (click)="saveProfile()" [disabled]="savingProfile || (!auth.businessType() && !changeType)">Guardar</button>
      </div>
    </div>
  </div>

  <div class="card" *ngIf="currentCompany()" style="margin-top:18px;">
    <div class="card-header">
      <div>
        <h2 class="card-title">Factura electrónica (e-CF / DGII)</h2>
        <p class="card-subtitle">Conexión con AURON-ECF-ENGINE para emitir comprobantes electrónicos.</p>
      </div>
      <span class="badge" [class.badge-success]="fiscal.enabled" [class.badge-muted]="!fiscal.enabled">{{fiscal.enabled ? 'Habilitado' : 'Deshabilitado'}}</span>
    </div>
    <div class="card-body">
      <div *ngIf="fiscalError" class="alert alert-error">{{fiscalError}}</div>
      <div *ngIf="fiscalNotice" class="alert alert-success">{{fiscalNotice}}</div>
      <div class="grid grid-2 gap-12">
        <div class="field"><label class="label">URL del motor e-CF</label><input class="input" [(ngModel)]="fiscal.engine_base_url" placeholder="http://localhost:8000"></div>
        <div class="field"><label class="label">Token del motor</label><input class="input" [(ngModel)]="fiscal.engine_token" placeholder="Token API"></div>
        <div class="field"><label class="label">ID Certificado (engine)</label><input class="input" [(ngModel)]="fiscal.certificate_id" placeholder="ID certificado"></div>
        <div class="field"><label class="label">Tipo e-CF por defecto</label>
          <select class="input" [(ngModel)]="fiscal.default_tipo_ecf"><option value="32">32 - Consumo</option><option value="31">31 - Crédito Fiscal</option></select>
        </div>
        <div class="field"><label class="label">RNC Emisor</label><input class="input" [(ngModel)]="fiscal.rnc_emisor"></div>
        <div class="field"><label class="label">Razón social emisor</label><input class="input" [(ngModel)]="fiscal.razon_social_emisor"></div>
        <div class="field"><label class="label">Nombre comercial</label><input class="input" [(ngModel)]="fiscal.nombre_comercial"></div>
        <div class="field"><label class="label">Correo emisor</label><input class="input" [(ngModel)]="fiscal.correo_emisor"></div>
        <div class="field"><label class="label">Dirección emisor</label><input class="input" [(ngModel)]="fiscal.direccion_emisor"></div>
        <div class="field"><label class="label">Municipio (código DGII)</label><input class="input" [(ngModel)]="fiscal.municipio" placeholder="010101"></div>
        <div class="field"><label class="label">Provincia (código DGII)</label><input class="input" [(ngModel)]="fiscal.provincia" placeholder="010000"></div>
        <div class="field" style="display:flex;align-items:end;"><label style="display:flex;gap:8px;align-items:center;"><input type="checkbox" [(ngModel)]="fiscal.enabled"> <span>Habilitar facturación electrónica</span></label></div>
      </div>
      <div style="margin-top:14px;display:flex;gap:8px;">
        <button class="btn btn-primary" (click)="saveFiscal()" [disabled]="fiscalSaving">{{fiscalSaving ? 'Guardando...' : 'Guardar configuración fiscal'}}</button>
      </div>
    </div>
  </div>
  `,
  styles: [`
    .biz-type-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;margin-top:8px}
    .biz-type-card{text-align:left;background:var(--surface);border:2px solid var(--border);border-radius:12px;padding:18px;cursor:pointer;transition:all .15s ease;min-height:220px}
    .biz-type-card:hover{border-color:var(--primary-border);background:var(--bg-subtle)}
    .biz-type-card.selected{border-color:var(--primary);background:var(--primary-soft);box-shadow:0 0 0 3px color-mix(in srgb,var(--primary) 10%, transparent)}
    .biz-type-icon{width:44px;height:44px;border-radius:10px;background:var(--bg-subtle);border:1px solid var(--border);display:flex;align-items:center;justify-content:center;font-size:20px;margin-bottom:12px}
    .biz-type-card.selected .biz-type-icon{background:#fff}
    .biz-type-name{font-size:18px;font-weight:800;color:var(--text);margin-bottom:6px}
    .biz-type-desc{font-size:13px;color:var(--text-muted);line-height:1.6;margin-bottom:10px}
    .biz-type-points{margin:0;padding-left:18px;color:var(--text-muted);font-size:12px;line-height:1.8}
    .biz-type-check{margin-top:14px;font-size:12px;font-weight:700;color:var(--text-muted)}
    .biz-type-card.selected .biz-type-check{color:var(--primary)}
    @media (max-width:1000px){.biz-type-grid{grid-template-columns:1fr}}
  `]
})
export class BusinessSetupPage {
  auth = inject(AuthService);
  private toast = inject(ToastService);
  private http = inject(HttpClient);
  private router = inject(Router);
  apiBase = this.auth.apiBase;
  name = '';
  companyName = '';
  taxId = '';
  phone = '';
  address = '';
  logoFile: File | null = null;
  logoUrl = '';
  removeLogoFlag = false;
  selected: 'colmado'|'minimarket'|'supermarket' | '' = '';
  changeType: 'colmado'|'minimarket'|'supermarket' = 'colmado';
  fiscal:any = { enabled:false, engine_base_url:'', engine_token:'', certificate_id:'', default_tipo_ecf:'32', rnc_emisor:'', razon_social_emisor:'', nombre_comercial:'', direccion_emisor:'', municipio:'', provincia:'', correo_emisor:'' };
  fiscalLoading=false; fiscalSaving=false; fiscalError=''; fiscalNotice='';
  saving = false; savingProfile=false; error=''; notice='';

  profiles: Profile[] = [
    { id:'colmado', name:'Colmado', icon:'🏪', desc:'Venta de mostrador, rápida y sencilla para operación diaria.', points:['Búsqueda rápida y cobro directo','Carrito simple y total/cambio claros','Control práctico de inventario y caja','Ideal para dueño y pocos empleados'] },
    { id:'minimarket', name:'Minimarket', icon:'🛒', desc:'Equilibrio entre mostrador y autoservicio con más control.', points:['Escaneo y catálogo más ágil','Más productos y movimientos','Caja e inventario con más detalle','Ideal para operación en crecimiento'] },
    { id:'supermarket', name:'Supermercado', icon:'🏬', desc:'Operación de alto volumen con enfoque en caja y supervisión.', points:['Flujo de caja rápido y continuo','Mayor densidad de información','Más control por sucursal/caja/usuario','Ideal para alto volumen y supervisión'] },
  ];

  constructor() {
    const bt = this.auth.businessType();
    if (bt) this.changeType = bt;
    this.companyName = this.currentCompany()?.company_name || '';
    this.loadCompany();
  }

  loadCompany() {
    const c = this.currentCompany();
    if (!c) return;
    this.http.get<any>(`${this.apiBase}/companies/${c.company_id}/`, this.h()).subscribe({
      next: (co) => {
        this.companyName = co?.name || this.companyName;
        this.taxId = co?.tax_id || '';
        this.phone = co?.phone || '';
        this.address = co?.address || '';
        this.logoUrl = co?.logo || '';
        this.logoFile = null;
        this.removeLogoFlag = false;
      },
      error: () => {}
    });
  }

  ngOnInit() { this.loadCompany(); this.loadFiscal(); }
  currentCompany() { return this.auth.currentMembership(); }
  private h() { return this.auth.headers(); }

  loadFiscal() {
    const company = this.auth.companyId();
    if (!company) return;
    this.fiscalLoading=true; this.fiscalError='';
    this.http.get<any>(`${this.apiBase}/fiscal/config/?company=${company}`, this.h()).subscribe({
      next: (c) => { this.fiscal = { ...this.fiscal, ...c }; this.fiscalLoading=false; },
      error: (e) => { this.fiscalLoading=false; this.fiscalError = e?.error?.detail || 'No se pudo cargar configuración fiscal.'; }
    });
  }
  saveFiscal() {
    const company = this.auth.companyId();
    if (!company || this.fiscalSaving) return;
    this.fiscalSaving=true; this.fiscalError=''; this.fiscalNotice='';
    this.http.put<any>(`${this.apiBase}/fiscal/config/`, { ...this.fiscal, company }, this.h()).subscribe({
      next: (c) => { this.fiscal = { ...this.fiscal, ...c }; this.fiscalSaving=false; this.toast.success('Configuración fiscal guardada.'); this.fiscalNotice=''; },
      error: (e) => { this.fiscalSaving=false; this.fiscalError = e?.error?.detail || 'No se pudo guardar configuración fiscal.'; }
    });
  }

  create() {
    if (!this.name.trim() || !this.selected || this.saving) return;
    this.saving=true; this.error=''; this.notice='';
    this.http.post<any>(`${this.apiBase}/companies/`, { name: this.name.trim(), business_type: this.selected }, this.h()).subscribe({
      next: () => {
        this.saving=false; this.toast.success('Negocio creado. Preparando tu caja...'); this.notice='';
        this.auth.loadMe().subscribe({
          next: () => { this.router.navigateByUrl('/cash?open=1'); },
          error: () => { this.router.navigateByUrl('/cash?open=1'); }
        });
      },
      error: (e) => { this.saving=false; this.error = e?.error?.business_type?.[0] || e?.error?.detail || 'No se pudo crear el negocio.'; }
    });
  }

  onLogoSelected(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.logoFile = file;
    this.removeLogoFlag = false;
    const reader = new FileReader();
    reader.onload = () => this.logoUrl = String(reader.result || '');
    reader.readAsDataURL(file);
  }
  removeLogo() { this.logoFile = null; this.logoUrl = ''; this.removeLogoFlag = true; }

  saveProfile() {
    const company = this.currentCompany();
    if (!company || this.savingProfile) return;
    if (!this.auth.businessType() && !this.changeType) return;
    this.savingProfile=true; this.error=''; this.notice='';
    const fd = new FormData();
    let has = false;
    if (!this.auth.businessType() && this.changeType) { fd.append('business_type', this.changeType); has = true; }
    if (this.companyName.trim()) { fd.append('name', this.companyName.trim()); has = true; }
    fd.append('tax_id', this.taxId.trim()); has = true;
    fd.append('phone', this.phone.trim());
    fd.append('address', this.address.trim());
    if (this.logoFile) { fd.append('logo', this.logoFile); has = true; }
    // quitar logo: por ahora solo reemplazo; para quitar se puede subir uno nuevo.
    if (!has) { this.savingProfile=false; this.notice='No hay cambios para guardar.'; return; }
    this.http.patch<any>(`${this.apiBase}/companies/${company.company_id}/`, fd, this.h()).subscribe({
      next: () => {
        this.savingProfile=false; this.notice='Cambios guardados.';
        this.auth.loadMe().subscribe({ next: ()=>{ this.companyName = this.currentCompany()?.company_name || this.companyName; } });
      },
      error: (e) => { this.savingProfile=false; this.error = e?.error?.name?.[0] || e?.error?.business_type?.[0] || e?.error?.detail || 'No se pudo guardar.'; }
    });
  }
}
