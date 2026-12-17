import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
@Component({standalone:true,imports:[CommonModule,FormsModule],template:`
<div class="page-header"><div><h1 class="page-title">Perfil</h1><p class="page-sub">Cuenta y seguridad.</p></div><button class="btn" (click)="load()">Actualizar</button></div>
<div *ngIf="error" class="alert alert-error">{{error}}</div><div *ngIf="notice" class="alert alert-success">{{notice}}</div>
<div class="inventory-grid">
  <div class="card"><div class="card-header"><h2 class="card-title">Mi cuenta</h2></div><div class="card-body">
    <div style="display:grid;gap:8px;font-size:13px;margin-bottom:12px;">
      <div><span class="muted">Usuario:</span> <strong>{{auth.me()?.user?.username}}</strong></div>
      <div><span class="muted">ID:</span> <span style="font-family:var(--mono);font-size:11px;">{{auth.me()?.user?.id}}</span></div>
    </div>
    <div class="field"><label class="label">Nombre</label><input class="input" [(ngModel)]="profile.first_name"></div>
    <div class="field"><label class="label">Apellido</label><input class="input" [(ngModel)]="profile.last_name"></div>
    <div class="field"><label class="label">Email</label><input class="input" [(ngModel)]="profile.email"></div>
    <div *ngIf="profileError" class="alert alert-error">{{profileError}}</div>
    <div *ngIf="profileNotice" class="alert alert-success">{{profileNotice}}</div>
    <button class="btn btn-primary" (click)="saveProfile()" [disabled]="savingProfile">{{savingProfile?'Guardando...':'Guardar perfil'}}</button>
  </div></div>
  <div style="display:grid;gap:16px;">
    <div class="card"><div class="card-header"><h2 class="card-title">Membresías</h2></div><div class="card-body">
      <div *ngFor="let m of auth.me()?.memberships || []" style="padding:8px 0;border-bottom:1px solid var(--border);font-size:13px;">
        <div><strong>{{m.company_name || m.company_id}}</strong></div>
        <div class="muted">Rol: {{m.role}} <span *ngIf="m.branch_name">· Sucursal: {{m.branch_name}}</span></div>
      </div>
      <div *ngIf="!(auth.me()?.memberships?.length)" class="muted">Sin membresías.</div>
    </div></div>
    <div class="card"><div class="card-header"><h2 class="card-title">Cambiar contraseña</h2></div><div class="card-body">
      <div class="field"><label class="label">Contraseña actual</label><input class="input" type="password" [(ngModel)]="pw.current_password"></div>
      <div class="field"><label class="label">Nueva contraseña</label><input class="input" type="password" [(ngModel)]="pw.new_password"></div>
      <div class="field"><label class="label">Confirmar nueva contraseña</label><input class="input" type="password" [(ngModel)]="pw.confirm"></div>
      <div *ngIf="pwError" class="alert alert-error">{{pwError}}</div>
      <div *ngIf="pwNotice" class="alert alert-success">{{pwNotice}}</div>
      <button class="btn btn-primary" (click)="changePassword()" [disabled]="savingPw">{{savingPw?'Guardando...':'Cambiar contraseña'}}</button>
    </div></div>
  </div>
</div>`})
export class ProfilePage implements OnInit {
  auth=inject(AuthService); private http=inject(HttpClient); private router=inject(Router); apiBase=this.auth.apiBase;
  profile:any={first_name:'',last_name:'',email:''}; pw:any={current_password:'',new_password:'',confirm:''};
  savingProfile=false; savingPw=false; error=''; notice=''; profileError=''; profileNotice=''; pwError=''; pwNotice='';
  ngOnInit(){ this.load(); }
  private h(){ return this.auth.headers(); }
  load(){ this.auth.loadMe().subscribe({ next:(me)=>{ this.profile={first_name:me.user.first_name||'', last_name:me.user.last_name||'', email:me.user.email||''}; }, error:(e)=>this.error=this.fmtErr(e) }); }
  saveProfile(){ if(this.savingProfile) return; this.savingProfile=true; this.profileError=''; this.profileNotice=''; this.http.patch<any>(`${this.apiBase}/auth/profile/`, this.profile, this.h()).subscribe({ next:()=>{ this.savingProfile=false; this.profileNotice='Perfil actualizado.'; this.load(); }, error:(e)=>{ this.savingProfile=false; this.profileError=this.fmtErr(e);} }); }
  changePassword(){ if(this.savingPw) return; this.pwError=''; this.pwNotice=''; if(!this.pw.current_password||!this.pw.new_password){ this.pwError='Completa los campos.'; return; } if(this.pw.new_password!==this.pw.confirm){ this.pwError='La confirmación no coincide.'; return; }
    this.savingPw=true; this.http.post<any>(`${this.apiBase}/auth/change-password/`, {current_password:this.pw.current_password,new_password:this.pw.new_password}, this.h()).subscribe({ next:(r)=>{ this.savingPw=false; this.pwNotice=r.detail||'Contraseña actualizada.'; this.pw={current_password:'',new_password:'',confirm:''}; }, error:(e)=>{ this.savingPw=false; this.pwError=this.fmtErr(e);} }); }
  private fmtErr(e:any):string{ if(e?.status===401){ this.auth.logout(); this.router.navigateByUrl('/login'); return 'Sesión expirada.';} const err=e?.error; if(!err) return `Error (${e?.status||'red'}).`; if(typeof err==='string') return err; if(err.detail) return String(err.detail); return Object.keys(err).map(k=>`${k}: ${Array.isArray(err[k])?err[k].join(', '):err[k]}`).join(' | '); }
}
