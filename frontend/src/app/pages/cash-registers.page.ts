import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';
type Branch={id:string;name:string}; type Terminal={id:string;name:string;branch:string}; type CashRegister={id:string;company:string;branch:string;terminal:string;name:string;is_active:boolean};
@Component({standalone:true,imports:[CommonModule,FormsModule,RouterLink],template:`
<div class="page-header"><div><p class="eyebrow">Configuración</p><h1 class="page-title">Cajas registradoras (configuración)</h1><p class="page-sub">Define las cajas físicas/lógicas de cada terminal. Para abrir o cerrar una sesión de caja, usa <a routerLink="/cash">Caja</a> o <a routerLink="/setup">Contexto operativo</a>.</p></div><button class="btn" (click)="load()">Actualizar</button></div>
<div *ngIf="error" class="alert alert-error">{{error}}</div><div *ngIf="notice" class="alert alert-success">{{notice}}</div>
<div class="inventory-grid">
<div class="card"><div class="card-header"><h2 class="card-title">Listado</h2></div><div class="table-wrap"><table><thead><tr><th>Nombre</th><th>Sucursal</th><th>Terminal</th><th>Estado</th><th></th></tr></thead><tbody>
<tr *ngFor="let c of items"><td>{{c.name}}</td><td>{{branchName(c.branch)}}</td><td>{{terminalName(c.terminal)}}</td><td><span class="badge" [class.badge-success]="c.is_active" [class.badge-danger]="!c.is_active">{{c.is_active?'Activa':'Inactiva'}}</span></td><td><button class="btn" (click)="edit(c)">Editar</button></td></tr>
<tr *ngIf="items.length===0"><td colspan="5" class="empty">No hay cajas.</td></tr></tbody></table></div></div>
<div class="card"><div class="card-header"><h2 class="card-title">{{form.id?'Editar caja':'Nueva caja'}}</h2></div><div class="card-body">
<div class="field"><label class="label">Sucursal</label><select class="input" [(ngModel)]="form.branch" (ngModelChange)="onBranchChange()"><option value="">Selecciona</option><option *ngFor="let b of branches" [value]="b.id">{{b.name}}</option></select></div>
<div class="field"><label class="label">Terminal</label><select class="input" [(ngModel)]="form.terminal"><option value="">Selecciona</option><option *ngFor="let t of filteredTerminals()" [value]="t.id">{{t.name}}</option></select></div>
<div class="field"><label class="label">Nombre</label><input class="input" [(ngModel)]="form.name"></div>
<div class="field" style="display:flex;gap:8px;align-items:center;"><input type="checkbox" [(ngModel)]="form.is_active" id="cactive"><label for="cactive" class="label" style="margin:0;">Activa</label></div>
<div *ngIf="formError" class="alert alert-error">{{formError}}</div>
<div style="display:flex;gap:8px;"><button class="btn btn-primary" (click)="save()" [disabled]="saving">{{saving?'Guardando...':'Guardar'}}</button><button class="btn" *ngIf="form.id" (click)="reset()">Cancelar</button></div>
</div></div></div>`})
export class CashRegistersPage implements OnInit {
  auth=inject(AuthService); private http=inject(HttpClient); private router=inject(Router); apiBase=this.auth.apiBase;
  items:CashRegister[]=[]; branches:Branch[]=[]; terminals:Terminal[]=[]; saving=false; error=''; notice=''; formError=''; form:any={id:'',branch:'',terminal:'',name:'',is_active:true};
  ngOnInit(){ this.load(); this.loadBranches(); this.loadTerminals(); } private h(){ return this.auth.headers(); }
  load(){ this.http.get<any>(`${this.apiBase}/cash-registers/`,this.h()).subscribe({next:(r)=>this.items=r.results??r, error:(e)=>this.error=this.fmtErr(e)}); }
  loadBranches(){ this.http.get<any>(`${this.apiBase}/branches/`,this.h()).subscribe({next:(r)=>this.branches=r.results??r}); }
  loadTerminals(){ this.http.get<any>(`${this.apiBase}/terminals/`,this.h()).subscribe({next:(r)=>this.terminals=r.results??r}); }
  branchName(id:string){ return this.branches.find(b=>b.id===id)?.name || id.slice(0,8); }
  terminalName(id:string){ return this.terminals.find(t=>t.id===id)?.name || id.slice(0,8); }
  filteredTerminals(){ return this.terminals.filter(t=>!this.form.branch || t.branch===this.form.branch); }
  onBranchChange(){ if(this.form.terminal && !this.filteredTerminals().find(t=>t.id===this.form.terminal)) this.form.terminal=''; }
  edit(c:CashRegister){ this.form={...c}; this.formError=''; this.notice=''; }
  reset(){ this.form={id:'',branch:'',terminal:'',name:'',is_active:true}; this.formError=''; }
  save(){ if(this.saving) return; if(!this.form.branch||!this.form.terminal||!this.form.name.trim()){ this.formError='Sucursal, terminal y nombre son obligatorios.'; return; }
    this.saving=true; this.formError=''; this.notice=''; const payload={company:this.auth.companyId(),branch:this.form.branch,terminal:this.form.terminal,name:this.form.name,is_active:!!this.form.is_active};
    const req=this.form.id?this.http.patch<any>(`${this.apiBase}/cash-registers/${this.form.id}/`,payload,this.h()):this.http.post<any>(`${this.apiBase}/cash-registers/`,payload,this.h());
    req.subscribe({next:()=>{this.saving=false; this.notice='Guardado.'; this.reset(); this.load();}, error:(e)=>{this.saving=false; this.formError=this.fmtErr(e);} }); }
  private fmtErr(e:any):string{ if(e?.status===401){ this.auth.logout(); this.router.navigateByUrl('/login'); return 'Sesión expirada.';} const err=e?.error; if(!err) return `Error (${e?.status||'red'}).`; if(typeof err==='string') return err; if(err.detail) return String(err.detail); return Object.keys(err).map(k=>`${k}: ${Array.isArray(err[k])?err[k].join(', '):err[k]}`).join(' | '); }
}
