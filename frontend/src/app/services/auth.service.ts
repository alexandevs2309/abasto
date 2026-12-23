import { Injectable, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { tap } from 'rxjs';

export type BusinessType = 'colmado' | 'minimarket' | 'supermarket' | '';
export interface Membership { membership_id?: string; company_id: string; company_name: string; company_business_type?: BusinessType; role: string; branch_id: string | null; branch_name?: string | null; default_cash_register_id?: string | null; default_cash_register_name?: string | null; default_terminal_id?: string | null; default_terminal_name?: string | null; default_register_branch_id?: string | null; }
export interface MeResponse { user: { id: string; username: string; email: string; first_name?: string; last_name?: string }; memberships: Membership[]; capabilities?: string[]; }

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly apiBase = 'http://127.0.0.1:8000/api/v1';
  readonly token = signal<string>(localStorage.getItem('colmado_token') || '');
  readonly me = signal<MeResponse | null>(null);
  readonly capabilities = signal<string[]>([]);
  readonly companyId = signal<string>(localStorage.getItem('colmado_company') || '');
  readonly branchId = signal<string>(localStorage.getItem('colmado_branch') || '');
  readonly terminalId = signal<string>(localStorage.getItem('colmado_terminal') || '');
  readonly cashRegisterId = signal<string>(localStorage.getItem('colmado_register') || '');
  readonly cashSessionId = signal<string>(localStorage.getItem('colmado_session') || '');
  readonly terminalName = signal<string>(localStorage.getItem('colmado_terminal_name') || '');
  readonly cashRegisterName = signal<string>(localStorage.getItem('colmado_register_name') || '');

  constructor(private http: HttpClient) {}

  get isAuthenticated() { return !!this.token(); }

  headers() {
    const h: any = { Authorization: `Token ${this.token()}` };
    if (this.companyId()) h['X-Company-Id'] = this.companyId();
    if (this.branchId()) h['X-Branch-Id'] = this.branchId();
    return { headers: new HttpHeaders(h) };
  }

  login(username: string, password: string) {
    return this.http.post<any>(`${this.apiBase}/auth/login/`, { username, password }).pipe(
      tap((r) => {
        this.token.set(r.token);
        localStorage.setItem('colmado_token', r.token);
        const me: MeResponse = { user: r.user, memberships: r.memberships || [], capabilities: r.capabilities || [] };
        this.me.set(me);
        this.capabilities.set(me.capabilities || []);
        const m = me.memberships[0];
        if (m) this.selectCompany(m.company_id, m.branch_id || '');
      })
    );
  }

  loadMe() {
    return this.http.get<MeResponse>(`${this.apiBase}/auth/me/`, this.headers()).pipe(
      tap((me) => {
        this.me.set(me);
        this.capabilities.set(me.capabilities || []);
        if (!this.companyId() && me.memberships[0]) {
          const m = me.memberships[0];
          this.selectCompany(m.company_id, m.branch_id || '');
        }
      })
    );
  }

  selectCompany(companyId: string, branchId = '') {
    this.companyId.set(companyId);
    this.branchId.set(branchId);
    localStorage.setItem('colmado_company', companyId);
    localStorage.setItem('colmado_branch', branchId);
    this.applyDefaultsForCompany(companyId);
  }

  applyDefaultsForCompany(companyId: string) {
    const m = this.me()?.memberships.find(x => x.company_id === companyId);
    if (!m) return;
    // If membership has branch, prefer it
    if (m.branch_id && !this.branchId()) {
      this.branchId.set(m.branch_id);
      localStorage.setItem('colmado_branch', m.branch_id);
    }
    // Default cash register/terminal from membership
    if (m.default_cash_register_id && !this.cashRegisterId()) {
      if (m.default_register_branch_id) {
        this.branchId.set(m.default_register_branch_id);
        localStorage.setItem('colmado_branch', m.default_register_branch_id);
      }
      this.setOperationalContext({
        terminalId: m.default_terminal_id || '',
        terminalName: m.default_terminal_name || '',
        cashRegisterId: m.default_cash_register_id,
        cashRegisterName: m.default_cash_register_name || '',
        cashSessionId: ''
      });
    }
  }

  setOperationalContext(ctx: {terminalId?:string; terminalName?:string; cashRegisterId?:string; cashRegisterName?:string; cashSessionId?:string}) {
    if (ctx.terminalId !== undefined) { this.terminalId.set(ctx.terminalId); localStorage.setItem('colmado_terminal', ctx.terminalId); }
    if (ctx.terminalName !== undefined) { this.terminalName.set(ctx.terminalName); localStorage.setItem('colmado_terminal_name', ctx.terminalName); }
    if (ctx.cashRegisterId !== undefined) { this.cashRegisterId.set(ctx.cashRegisterId); localStorage.setItem('colmado_register', ctx.cashRegisterId); }
    if (ctx.cashRegisterName !== undefined) { this.cashRegisterName.set(ctx.cashRegisterName); localStorage.setItem('colmado_register_name', ctx.cashRegisterName); }
    if (ctx.cashSessionId !== undefined) { this.cashSessionId.set(ctx.cashSessionId); localStorage.setItem('colmado_session', ctx.cashSessionId); }
  }

  clearOperationalContext() {
    this.setOperationalContext({terminalId:'',terminalName:'',cashRegisterId:'',cashRegisterName:'',cashSessionId:''});
  }

  get hasOperationalContext() { return !!(this.companyId() && this.branchId() && this.terminalId() && this.cashRegisterId() && this.cashSessionId()); }

  currentMembership() {
    const id = this.companyId();
    return this.me()?.memberships.find(m => m.company_id === id) || this.me()?.memberships[0] || null;
  }
  businessType(): BusinessType {
    return (this.currentMembership()?.company_business_type || '') as BusinessType;
  }
  businessTypeLabel(): string {
    const map: Record<string,string> = { colmado:'Colmado', minimarket:'Minimarket', supermarket:'Supermercado' };
    return map[this.businessType()] || 'Sin clasificar';
  }
  hasCapability(cap: string) { return this.capabilities().includes(cap); }

  landingRoute(): string {
    const caps = this.capabilities();
    const has = (c:string) => caps.includes(c);
    const isAdminLike = has('manage_settings') || has('manage_users') || has('manage_branches');
    const isCashierLike = has('create_sales') && !isAdminLike;
    if (isCashierLike) return '/pos';
    if (has('view_reports')) return '/reports';
    if (has('create_sales')) return '/pos';
    if (has('view_sales')) return '/sales';
    if (has('view_inventory')) return '/inventory';
    return '/profile';
  }

  logout() {
    const token = this.token();
    if (token) {
      this.http.post(`${this.apiBase}/auth/logout/`, {}, this.headers()).subscribe({ next: () => {}, error: () => {} });
    }
    this.token.set('');
    this.me.set(null);
    this.capabilities.set([]);
    this.companyId.set('');
    this.branchId.set('');
    localStorage.removeItem('colmado_token');
    localStorage.removeItem('colmado_company');
    localStorage.removeItem('colmado_branch');
    this.clearOperationalContext();
  }
}
