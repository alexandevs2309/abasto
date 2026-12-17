import { test, expect } from '@playwright/test';
const user = process.env.SMOKE_USER || 'smoke_ui';
const pass = process.env.SMOKE_PASS || '';
const api = 'http://127.0.0.1:8000/api/v1';
async function loginSeed(page:any){ const res = await page.request.post(`${api}/auth/login/`, { data: { username:user, password:pass } }); expect(res.ok()).toBeTruthy(); const data = await res.json(); await page.addInitScript((d:any)=>{ localStorage.setItem('colmado_token', d.token); localStorage.setItem('colmado_company', d.memberships?.[0]?.company_id||''); localStorage.setItem('colmado_branch', d.memberships?.[0]?.branch_id||''); }, data); return data; }

test('branches page loads and validates', async ({page})=>{ await loginSeed(page); await page.goto('/branches'); await expect(page.getByRole('heading',{name:'Sucursales', exact:true})).toBeVisible(); await page.getByRole('button',{name:'Guardar'}).click(); await expect(page.getByText('Código y nombre son obligatorios.')).toBeVisible(); });
test('terminals page loads', async ({page})=>{ await loginSeed(page); await page.goto('/terminals'); await expect(page.getByRole('heading',{name:'Terminales', exact:true})).toBeVisible(); });
test('cash registers page loads', async ({page})=>{ await loginSeed(page); await page.goto('/cash-registers'); await expect(page.getByRole('heading',{name:'Cajas registradoras', exact:true})).toBeVisible(); });
test('categories page loads and validates', async ({page})=>{ await loginSeed(page); await page.goto('/categories'); await expect(page.getByRole('heading',{name:'Categorías', exact:true})).toBeVisible(); await page.getByRole('button',{name:'Guardar'}).click(); await expect(page.getByText('Nombre requerido.')).toBeVisible(); });
test('audit page loads', async ({page})=>{ await loginSeed(page); await page.goto('/audit'); await expect(page.getByRole('heading',{name:'Auditoría', exact:true})).toBeVisible(); await expect(page.getByRole('heading',{name:'Eventos', exact:true})).toBeVisible(); });
test('profile page loads and validates password', async ({page})=>{ await loginSeed(page); await page.goto('/profile'); await expect(page.getByRole('heading',{name:'Perfil', exact:true})).toBeVisible(); await page.getByRole('button',{name:'Cambiar contraseña'}).click(); await expect(page.getByText('Completa los campos.')).toBeVisible(); });
