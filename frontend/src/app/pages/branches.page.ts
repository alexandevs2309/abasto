import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../services/auth.service';

type Branch = { id:string; company:string; code:string; name:string; address:string; phone:string; is_active:boolean; };

@Component({ standalone:true, imports:[CommonModule,FormsModule,RouterLink], template:`
<div class="page-header"><div><p class="eyebrow">Configuración</p><h1 class="page-title">Sucursales</h1><p class="page-sub">Sucursales de la empresa. Luego configura terminales y cajas registradoras, y usa <a routerLink="/setup">Contexto operativo</a> para seleccionar dónde operar.</p></div><button class="btn" (click)="load()">Actualizar</button></div>
<div *ngIf="error" class="alert alert-error">{{error}}</div><div *ngIf="notice" class="alert alert-success">{{notice}}</div>
<div class="inventory-grid">
  <div class="card"><div class="card-header"><h2 class="card-title">Listado</h2><span class="muted" style="font-size:12px;">{{items.length}}</span></div>
    <div class="card-body" *ngIf="loading">Cargando...</div>
    <div class="table-wrap" *ngIf="!loading"><table><thead><tr><th>Código</th><th>Nombre</th><th>Teléfono</th><th>Estado</th><th></th></tr></thead><tbody>
      <tr *ngFor="let b of items"><td style="font-family:var(--mono);font-size:12px;">{{b.code}}</td><td>{{b.name}}</td><td>{{b.phone||'—'}}</td><td><span class="badge" [class.badge-success]="b.is_active" [class.badge-danger]="!b.is_active">{{b.is_active?'Activa':'Inactiva'}}</span></td><td><button class="btn" (click)="edit(b)">Editar</button></td></tr>
      <tr *ngIf="items.length===0"><td colspan="5" class="empty">No hay sucursales.</td></tr>
    </tbody></table></div>
  </div>
  <div class="card"><div class="card-header"><h2 class="card-title">{{form.id?'Editar sucursal':'Nueva sucursal'}}</h2></div>
    <div class="card-body">
      <div class="field"><label class="label">Código</label><input class="input" [(ngModel)]="form.code"></div>
      <div class="field"><label class="label">Nombre</label><input class="input" [(ngModel)]="form.name"></div>
      <div class="field"><label class="label">Dirección</label><input class="input" [(ngModel)]="form.address"></div>
      <div class="field"><label class="label">Teléfono</label><input class="input" [(ngModel)]="form.phone"></div>
      <div class="field" style="display:flex;gap:8px;align-items:center;"><input type="checkbox" [(ngModel)]="form.is_active" id="bactive"><label for="bactive" class="label" style="margin:0;">Activa</label></div>
      <div *ngIf="formError" class="alert alert-error">{{formError}}</div>
      <div style="display:flex;gap:8px;"><button class="btn btn-primary" (click)="save()" [disabled]="saving">{{saving?'Guardando...':'Guardar'}}</button><button class="btn" *ngIf="form.id" (click)="reset()">Cancelar</button></div>
    </div>
  </div>
</div>`})
export class BranchesPage implements OnInit {
  auth=inject(AuthService); private http=inject(HttpClient); private router=inject(Router); apiBase=this.auth.apiBase;
  items:Branch[]=[]; loading=false; saving=false; error=''; notice=''; formError=''; form:any={id:'',code:'',name:'',address:'',phone:'',is_active:true};
  ngOnInit(){ this.load(); }
  private h(){ return this.auth.headers(); }
  load(){ this.loading=true; this.error=''; this.http.get<any>(`${this.apiBase}/branches/`,this.h()).subscribe({next:(r)=>{this.items=r.results??r; this.loading=false;}, error:(e)=>{this.loading=false; this.error=this.fmtErr(e);} }); }
  edit(b:Branch){ this.form={...b}; this.formError=''; this.notice=''; }
  reset(){ this.form={id:'',code:'',name:'',address:'',phone:'',is_active:true}; this.formError=''; }
  save(){ if(this.saving) return; if(!this.form.code.trim()||!this.form.name.trim()){ this.formError='Código y nombre son obligatorios.'; return; }
    this.saving=true; this.formError=''; this.notice='';
    const payload={company:this.auth.companyId(), code:this.form.code, name:this.form.name, address:this.form.address||'', phone:this.form.phone||'', is_active:!!this.form.is_active};
    const req=this.form.id?this.http.patch<any>(`${this.apiBase}/branches/${this.form.id}/`,payload,this.h()):this.http.post<any>(`${this.apiBase}/branches/`,payload,this.h());
    req.subscribe({next:()=>{this.saving=false; this.notice=this.form.id?'Sucursal actualizada.':'Sucursal creada.'; this.reset(); this.load();}, error:(e)=>{this.saving=false; this.formError=this.fmtErr(e);} }); }
  private fmtErr(e:any):string{ if(e?.status===401){ this.auth.logout(); this.router.navigateByUrl('/login'); return 'Sesión expirada.';} const err=e?.error; if(!err) return `Error (${e?.status||'red'}).`; if(typeof err==='string') return err; if(err.detail) return String(err.detail); return Object.keys(err).map(k=>`${k}: ${Array.isArray(err[k])?err[k].join(', '):err[k]}`).join(' | '); }
}
