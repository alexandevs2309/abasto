import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { OperationalContextService } from '../services/operational-context.service';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
  <div class="page-header">
    <div>
      <h1 class="page-title">Preparación operativa</h1>
      <p class="page-sub">Configura el contexto de trabajo antes de abrir el punto de venta.</p>
    </div>
  </div>

  <div *ngIf="ctxSvc.message()" class="alert alert-error">{{ctxSvc.message()}}
    <div *ngIf="canRetryValidation()" style="margin-top:8px;"><button class="btn" (click)="retryValidation()">Reintentar validación</button></div>
  </div>
  <div *ngIf="error" class="alert alert-error">{{error}}</div>
  <div *ngIf="notice" class="alert alert-success">{{notice}}</div>
  <div *ngIf="!auth.businessType()" class="alert alert-warn" style="display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap;">
    <span>Tu negocio aún no tiene perfil comercial (colmado/minimarket/supermercado). Selecciónalo para adaptar la experiencia.</span>
    <a class="btn btn-sm" routerLink="/business-setup">Seleccionar perfil</a>
  </div>

  <div class="card" style="max-width:860px;">
    <div class="card-header">
      <h2 class="card-title">Flujo de preparación</h2>
      <span class="muted" style="font-size:12px;">Paso {{step}} de 4</span>
    </div>
    <div class="card-body">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px;">
        <span class="badge" [class.badge-success]="step>=1">1. Sucursal</span>
        <span class="badge" [class.badge-success]="step>=2">2. Terminal</span>
        <span class="badge" [class.badge-success]="step>=3">3. Caja</span>
        <span class="badge" [class.badge-success]="step>=4">4. Apertura</span>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:18px;">
        <div><div class="label">Empresa</div><div>{{companyName() || '—'}}</div></div>
        <div><div class="label">Usuario</div><div>{{auth.me()?.user?.username || '—'}}</div></div>
        <div><div class="label">Sucursal</div><div>{{branchName || 'No seleccionada'}}</div></div>
        <div><div class="label">Terminal / Caja</div><div>{{terminalName || 'No seleccionada'}} / {{registerName || 'No seleccionada'}}</div></div>
      </div>

      <div *ngIf="step===1">
        <p class="muted">Selecciona la sucursal donde vas a operar.</p>
        <div *ngIf="loading" class="muted">Cargando sucursales...</div>
        <div style="display:grid;gap:8px;">
          <button class="btn" *ngFor="let b of branches" (click)="selectBranch(b)" [disabled]="loading" style="justify-content:flex-start;">{{b.name}}</button>
        </div>
        <p *ngIf="!loading && !branches.length" class="muted">No hay sucursales disponibles para tu usuario.</p>
      </div>

      <div *ngIf="step===2">
        <p class="muted">Selecciona la terminal para la sucursal <strong>{{branchName}}</strong>.</p>
        <div *ngIf="loading" class="muted">Cargando terminales...</div>
        <div style="display:grid;gap:8px;">
          <button class="btn" *ngFor="let t of terminals" (click)="selectTerminal(t)" [disabled]="loading" style="justify-content:flex-start;">{{t.name}}</button>
        </div>
        <p *ngIf="!loading && !terminals.length" class="muted">No hay terminales disponibles. Puedes crear una predeterminada.</p>
        <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap;">
          <button class="btn" (click)="step=1">Atrás</button>
          <button class="btn btn-primary" *ngIf="!terminals.length" (click)="createDefaultTerminal()" [disabled]="loading">{{loading?'Creando...':'Crear terminal predeterminada'}}</button>
        </div>
      </div>

      <div *ngIf="step===3">
        <p class="muted">Selecciona la caja para <strong>{{terminalName}}</strong>.</p>
        <div *ngIf="loading" class="muted">Cargando cajas...</div>
        <div style="display:grid;gap:8px;">
          <button class="btn" *ngFor="let r of registers" (click)="selectRegister(r)" [disabled]="loading" style="justify-content:flex-start;">{{r.name}}</button>
        </div>
        <p *ngIf="!loading && !registers.length" class="muted">No hay cajas disponibles. Puedes crear una predeterminada.</p>
        <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap;">
          <button class="btn" (click)="step=2">Atrás</button>
          <button class="btn btn-primary" *ngIf="!registers.length" (click)="createDefaultRegister()" [disabled]="loading">{{loading?'Creando...':'Crear caja predeterminada'}}</button>
        </div>
      </div>

      <div *ngIf="step===4">
        <p class="muted">Confirma el estado de caja antes de entrar al POS.</p>
        <div *ngIf="loading" class="muted">Consultando sesión...</div>

        <div *ngIf="!loading && existingSession" class="alert alert-success">
          Ya existe una sesión de caja abierta para <strong>{{registerName}}</strong>. Puedes continuar al POS.
        </div>

        <div *ngIf="!loading && !existingSession">
          <div class="field" style="max-width:260px;">
            <label class="label">Fondo inicial</label>
            <input class="input" type="number" min="0" [(ngModel)]="openingAmount">
          </div>
          <p class="muted" style="font-size:12px;">La apertura se registra en backend. No se abrirá más de una sesión por caja.</p>
        </div>

        <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap;">
          <button class="btn" (click)="restartSetup()" [disabled]="loading">Cambiar configuración</button>
          <button class="btn btn-primary" *ngIf="!existingSession" (click)="openCash()" [disabled]="loading || openingAmount < 0">{{loading?'Abriendo...':'Abrir caja y continuar'}}</button>
          <button class="btn btn-primary" *ngIf="existingSession" (click)="retryValidation()" [disabled]="loading">Continuar al POS</button>
        </div>
      </div>
    </div>
  </div>
  `,
})
export class SetupPage implements OnInit {
  auth = inject(AuthService);
  ctxSvc = inject(OperationalContextService);
  private http = inject(HttpClient);
  private router = inject(Router);
  apiBase = this.auth.apiBase;
  step = 1; loading = false; error=''; notice='';
  branches:any[]=[]; terminals:any[]=[]; registers:any[]=[];
  branchName=''; terminalName=''; registerName='';
  openingAmount = 0; existingSession:any = null;

  ngOnInit() {
    // If a full context exists (e.g. network validation failure), don't destroy it automatically.
    if (this.auth.hasOperationalContext) {
      this.branchName = this.branchName || '';
      this.terminalName = this.auth.terminalName();
      this.registerName = this.auth.cashRegisterName();
      this.step = 4;
      this.existingSession = { id: this.auth.cashSessionId(), status: 'OPEN' };
      return;
    }
    this.loadBranches();
  }
  canRetryValidation() { return !!(this.auth.cashSessionId() && this.ctxSvc.message()); }
  retryValidation() {
    this.ctxSvc.clearMessage();
    // Navigate to POS; operationalGuard performs the authoritative validation.
    this.router.navigateByUrl('/pos');
  }
  restartSetup() {
    this.ctxSvc.clearMessage();
    this.auth.clearOperationalContext();
    this.existingSession = null; this.terminalName=''; this.registerName=''; this.terminals=[]; this.registers=[];
    this.step = 1;
    this.loadBranches();
  }
  private h() { return this.auth.headers(); }
  companyName() {
    const id = this.auth.companyId();
    return this.auth.me()?.memberships.find(m => m.company_id === id)?.company_name || '';
  }

  loadBranches() {
    const companyId = this.auth.companyId(); if (!companyId) return;
    this.loading=true; this.error='';
    this.http.get<any>(`${this.apiBase}/branches/`, this.h()).subscribe({
      next:(r)=>{ this.branches=r.results??r; this.loading=false;
        const current = this.auth.branchId();
        const found = this.branches.find((b:any)=>b.id===current);
        if (found) { this.selectBranch(found, true); }
        else if (this.branches.length===1) { this.selectBranch(this.branches[0]); }
      },
      error:(e)=>{ this.error=this.fmtErr(e); this.loading=false; }
    });
  }

  selectBranch(b:any, keepStep=false) {
    this.branchName=b.name; this.auth.selectCompany(this.auth.companyId(), b.id);
    this.terminalName=''; this.registerName=''; this.existingSession=null;
    this.auth.setOperationalContext({terminalId:'',terminalName:'',cashRegisterId:'',cashRegisterName:'',cashSessionId:''});
    this.step = 2;
    this.loadTerminals();
  }

  loadTerminals() {
    const branchId=this.auth.branchId(); if(!branchId) return;
    this.loading=true; this.error='';
    this.http.get<any>(`${this.apiBase}/terminals/`, this.h()).subscribe({
      next:(r)=>{ this.terminals=(r.results??r).filter((t:any)=>t.branch===branchId); this.loading=false;
        const found = this.terminals.find((t:any)=>t.id===this.auth.terminalId());
        if (found) this.selectTerminal(found);
      },
      error:(e)=>{ this.error=this.fmtErr(e); this.loading=false; }
    });
  }
  selectTerminal(t:any) {
    this.terminalName=t.name; this.auth.setOperationalContext({terminalId:t.id, terminalName:t.name, cashRegisterId:'',cashRegisterName:'',cashSessionId:''});
    this.registerName=''; this.existingSession=null; this.step=3; this.loadRegisters();
  }
  createDefaultTerminal() {
    const companyId=this.auth.companyId(); const branchId=this.auth.branchId(); if(!companyId||!branchId) return;
    this.loading=true; this.error='';
    this.http.post<any>(`${this.apiBase}/terminals/`, {company:companyId, branch:branchId, code:'T1', name:'Terminal 1'}, this.h()).subscribe({
      next:(t)=>{ this.loading=false; this.terminals=[t]; this.selectTerminal(t); },
      error:(e)=>{ this.error=this.fmtErr(e); this.loading=false; }
    });
  }

  loadRegisters() {
    this.loading=true; this.error='';
    this.http.get<any>(`${this.apiBase}/cash-registers/`, this.h()).subscribe({
      next:(r)=>{ this.registers=(r.results??r).filter((x:any)=>x.terminal===this.auth.terminalId()); this.loading=false;
        const found = this.registers.find((x:any)=>x.id===this.auth.cashRegisterId());
        if (found) this.selectRegister(found);
      },
      error:(e)=>{ this.error=this.fmtErr(e); this.loading=false; }
    });
  }
  selectRegister(r:any) {
    this.registerName=r.name; this.auth.setOperationalContext({cashRegisterId:r.id,cashRegisterName:r.name,cashSessionId:''});
    this.step=4; this.checkOpenSession();
  }
  createDefaultRegister() {
    const companyId=this.auth.companyId(); const branchId=this.auth.branchId(); const terminal=this.auth.terminalId();
    if(!companyId||!branchId||!terminal) return;
    this.loading=true; this.error='';
    this.http.post<any>(`${this.apiBase}/cash-registers/`, {company:companyId, branch:branchId, terminal, name:'Caja 1'}, this.h()).subscribe({
      next:(r)=>{ this.loading=false; this.registers=[r]; this.selectRegister(r); },
      error:(e)=>{ this.error=this.fmtErr(e); this.loading=false; }
    });
  }

  checkOpenSession(preserveError='') {
    this.loading=true; this.error=''; this.existingSession=null;
    this.http.get<any>(`${this.apiBase}/cash-sessions/`, this.h()).subscribe({
      next:(r)=>{ const sessions=r.results??r; this.existingSession = sessions.find((s:any)=>s.cash_register===this.auth.cashRegisterId() && s.status==='OPEN') || null;
        if (this.existingSession) this.auth.setOperationalContext({cashSessionId:this.existingSession.id});
        this.loading=false;
        if (preserveError && !this.existingSession) this.error = preserveError;
      },
      error:(e)=>{ this.error=this.fmtErr(e); this.loading=false; }
    });
  }

  openCash() {
    if (this.loading || this.existingSession) return;
    this.loading=true; this.error=''; this.notice='';
    this.http.post<any>(`${this.apiBase}/cash-sessions/open/`, {cash_register:this.auth.cashRegisterId(), opening_amount:this.openingAmount}, this.h()).subscribe({
      next:(s)=>{ this.loading=false; this.auth.setOperationalContext({cashSessionId:s.id}); this.notice='Caja abierta correctamente.'; this.goToPos(); },
      error:(e)=>{ this.loading=false; const msg=this.fmtErr(e); this.checkOpenSession(msg); }
    });
  }

  goToPos() { this.router.navigateByUrl('/pos'); }

  private fmtErr(e:any): string {
    if (e?.status === 401) { this.auth.logout(); this.router.navigateByUrl('/login'); return 'Sesión expirada.'; }
    const err = e?.error;
    if (!err) return `Error de red o servidor (${e?.status || 'sin estado'}).`;
    if (typeof err === 'string') return err;
    if (err.detail) return String(err.detail);
    return JSON.stringify(err);
  }
}
