import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
type Audit={id:string;occurred_at:string;actor_username?:string;action:string;entity_type:string;entity_id:string;source:string;before_json:any;after_json:any;correlation_id:string};
@Component({standalone:true,imports:[CommonModule,FormsModule],template:`
<div class="page-header"><div><p class="eyebrow">Análisis</p><h1 class="page-title">Auditoría</h1><p class="page-sub">Trazabilidad de eventos del sistema (solo lectura). Útil para revisar acciones y cambios.</p></div><button class="btn" (click)="load()">Actualizar</button></div>
<div *ngIf="error" class="alert alert-error">{{error}}</div>
<div class="card" style="margin-bottom:16px;"><div class="card-body" style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;align-items:end;">
  <div class="field" style="margin:0;"><label class="label">Acción</label><input class="input" [(ngModel)]="filters.action" placeholder="sale.confirm"></div>
  <div class="field" style="margin:0;"><label class="label">Entidad</label><input class="input" [(ngModel)]="filters.entity_type" placeholder="Sale"></div>
  <div class="field" style="margin:0;"><label class="label">Desde</label><input class="input" type="date" [(ngModel)]="filters.date_from"></div>
  <div class="field" style="margin:0;"><label class="label">Hasta</label><input class="input" type="date" [(ngModel)]="filters.date_to"></div>
  <div style="display:flex;gap:8px;"><button class="btn" (click)="apply()">Filtrar</button><button class="btn" (click)="clear()">Limpiar</button></div>
</div></div>
<div class="card"><div class="card-header"><h2 class="card-title">Eventos</h2><span class="muted" style="font-size:12px;">{{count}}</span></div>
<div class="card-body" *ngIf="loading">Cargando...</div>
<div class="table-wrap" *ngIf="!loading"><table><thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Entidad</th><th>ID</th><th></th></tr></thead><tbody>
<tr *ngFor="let a of items"><td style="font-size:12px;">{{a.occurred_at|date:'short'}}</td><td>{{a.actor_username||'—'}}</td><td style="font-size:12px;">{{a.action}}</td><td>{{a.entity_type}}</td><td style="font-family:var(--mono);font-size:11px;">{{a.entity_id | slice:0:8}}</td><td><button class="btn" (click)="selected=a">Ver</button></td></tr>
<tr *ngIf="items.length===0"><td colspan="6" class="empty">No hay eventos.</td></tr></tbody></table></div>
<div class="card-body" style="display:flex;justify-content:space-between;align-items:center;gap:8px;"><span class="muted" style="font-size:12px;">Página {{page}}</span><div style="display:flex;gap:8px;"><button class="btn" (click)="prev()" [disabled]="!prevUrl">Anterior</button><button class="btn" (click)="next()" [disabled]="!nextUrl">Siguiente</button></div></div>
</div>
<div class="card" *ngIf="selected" style="margin-top:16px;"><div class="card-header"><h2 class="card-title">Detalle evento</h2><button class="btn" (click)="selected=null">Cerrar</button></div>
<div class="card-body" style="display:grid;gap:8px;font-size:13px;">
<div><span class="muted">Acción:</span> {{selected.action}}</div><div><span class="muted">Entidad:</span> {{selected.entity_type}} / {{selected.entity_id}}</div>
<div><span class="muted">Usuario:</span> {{selected.actor_username||'—'}}</div><div><span class="muted">Source:</span> {{selected.source}}</div>
<div><span class="muted">Antes:</span><pre style="white-space:pre-wrap;font-size:11px;background:var(--bg);padding:8px;border-radius:6px;">{{selected.before_json | json}}</pre></div>
<div><span class="muted">Después:</span><pre style="white-space:pre-wrap;font-size:11px;background:var(--bg);padding:8px;border-radius:6px;">{{selected.after_json | json}}</pre></div>
</div></div>`})
export class AuditPage implements OnInit {
  auth=inject(AuthService); private http=inject(HttpClient); private router=inject(Router); apiBase=this.auth.apiBase;
  items:Audit[]=[]; selected:Audit|null=null; loading=false; error=''; count=0; page=1; nextUrl:string|null=null; prevUrl:string|null=null;
  filters:any={action:'',entity_type:'',date_from:'',date_to:''};
  ngOnInit(){ this.load(); } private h(){ return this.auth.headers(); }
  load(url?:string){ this.loading=true; this.error=''; let endpoint=url; if(!endpoint){ let p=new HttpParams().set('page',String(this.page)); Object.keys(this.filters).forEach(k=>{ if(this.filters[k]) p=p.set(k,this.filters[k]); }); endpoint=`${this.apiBase}/audit-logs/?${p.toString()}`; }
    this.http.get<any>(endpoint,this.h()).subscribe({next:(r)=>{ this.items=r.results??r; this.count=r.count??this.items.length; this.nextUrl=r.next??null; this.prevUrl=r.previous??null; this.loading=false; }, error:(e)=>{ this.loading=false; this.error=this.fmtErr(e);} }); }
  apply(){ this.page=1; this.load(); } clear(){ this.filters={action:'',entity_type:'',date_from:'',date_to:''}; this.page=1; this.load(); }
  next(){ if(this.nextUrl){ this.page++; this.load(this.nextUrl);} } prev(){ if(this.prevUrl){ this.page=Math.max(1,this.page-1); this.load(this.prevUrl);} }
  private fmtErr(e:any):string{ if(e?.status===401){ this.auth.logout(); this.router.navigateByUrl('/login'); return 'Sesión expirada.';} const err=e?.error; return err?.detail || (typeof err==='string'?err:`Error (${e?.status||'red'}).`); }
}
