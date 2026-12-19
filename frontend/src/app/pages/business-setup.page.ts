import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../services/auth.service';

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
        <span class="muted" style="font-size:12px;">Podrás cambiar el perfil luego desde configuración (autorizado).</span>
      </div>
    </div>
  </div>

  <div class="card" *ngIf="currentCompany()">
    <div class="card-header"><h2 class="card-title">Empresa actual</h2></div>
    <div class="card-body" style="display:flex;justify-content:space-between;gap:16px;align-items:center;flex-wrap:wrap;">
      <div style="flex:1;min-width:260px;">
        <div class="field" style="margin:0 0 8px;">
          <label class="label">Nombre del negocio</label>
          <input class="input" [(ngModel)]="companyName" placeholder="Nombre del negocio">
        </div>
        <div class="muted" style="font-size:13px;margin-top:4px;">Tipo actual: <strong>{{auth.businessTypeLabel()}}</strong></div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <select class="input" style="width:auto;min-width:180px;" [(ngModel)]="changeType">
          <option value="colmado">Colmado</option>
          <option value="minimarket">Minimarket</option>
          <option value="supermarket">Supermercado</option>
        </select>
        <button class="btn btn-primary" (click)="saveProfile()" [disabled]="savingProfile || !changeType">Guardar cambios</button>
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
  private http = inject(HttpClient);
  private router = inject(Router);
  apiBase = this.auth.apiBase;
  name = '';
  companyName = '';
  selected: 'colmado'|'minimarket'|'supermarket' | '' = '';
  changeType: 'colmado'|'minimarket'|'supermarket' = 'colmado';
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
  }

  currentCompany() { return this.auth.currentMembership(); }
  private h() { return this.auth.headers(); }

  create() {
    if (!this.name.trim() || !this.selected || this.saving) return;
    this.saving=true; this.error=''; this.notice='';
    this.http.post<any>(`${this.apiBase}/companies/`, { name: this.name.trim(), business_type: this.selected }, this.h()).subscribe({
      next: () => {
        this.saving=false; this.notice='Negocio creado. Recargando perfil...';
        this.auth.loadMe().subscribe({ next: () => { this.router.navigateByUrl('/setup'); }, error: () => { this.router.navigateByUrl('/setup'); } });
      },
      error: (e) => { this.saving=false; this.error = e?.error?.business_type?.[0] || e?.error?.detail || 'No se pudo crear el negocio.'; }
    });
  }

  saveProfile() {
    const company = this.currentCompany();
    if (!company || !this.changeType || this.savingProfile) return;
    this.savingProfile=true; this.error=''; this.notice='';
    const payload:any = { business_type: this.changeType };
    if (this.companyName.trim()) payload.name = this.companyName.trim();
    this.http.patch<any>(`${this.apiBase}/companies/${company.company_id}/`, payload, this.h()).subscribe({
      next: () => {
        this.savingProfile=false; this.notice='Cambios guardados.';
        this.auth.loadMe().subscribe({ next: ()=>{ this.companyName = this.currentCompany()?.company_name || this.companyName; } });
      },
      error: (e) => { this.savingProfile=false; this.error = e?.error?.name?.[0] || e?.error?.business_type?.[0] || e?.error?.detail || 'No se pudo guardar.'; }
    });
  }
}
