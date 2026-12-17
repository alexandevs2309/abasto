import { test, expect } from '@playwright/test';

const user = process.env.SMOKE_USER || 'smoke_ui';
const pass = process.env.SMOKE_PASS || '';
const api = 'http://127.0.0.1:8000/api/v1';

async function loginSeed(page: any) {
  const res = await page.request.post(`${api}/auth/login/`, { data: { username: user, password: pass } });
  expect(res.ok()).toBeTruthy();
  const data = await res.json();
  await page.addInitScript((d: any) => {
    localStorage.setItem('colmado_token', d.token);
    localStorage.setItem('colmado_company', d.memberships?.[0]?.company_id || '');
    localStorage.setItem('colmado_branch', d.memberships?.[0]?.branch_id || '');
  }, data);
  return data;
}

test('users route requires auth', async ({ page }) => {
  await page.goto('/users');
  await page.waitForURL('**/login');
});

test('users page lists users and memberships', async ({ page }) => {
  await loginSeed(page);
  await page.goto('/users');
  await expect(page.getByRole('heading', { name: 'Usuarios', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Membresías', exact: true })).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(page.locator('tbody').first()).toBeVisible();
});

test('membership form validates and handles backend error', async ({ page }) => {
  await loginSeed(page);
  await page.goto('/users');
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Crear membresía' }).click();
  await expect(page.getByText('Selecciona un usuario.')).toBeVisible();

  // mock create error
  await page.route('**/api/v1/memberships/', async route => {
    if (route.request().method() === 'POST') {
      return route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ detail: 'Solo owner/admin de la empresa puede crear membresías.' }) });
    }
    return route.continue();
  });
  const form = page.locator('.card', { has: page.getByRole('heading', { name: 'Nueva membresía' }) });
  await form.locator('select').nth(0).selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Crear membresía' }).click();
  await expect(page.locator('.alert.alert-error').getByText(/Solo owner\/admin/i)).toBeVisible();
});

test('create user form validates and submits (mocked)', async ({ page }) => {
  await loginSeed(page);
  let created = 0;
  await page.route('**/api/v1/users/', async route => {
    if (route.request().method() === 'POST') {
      created++;
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id:'u1', username:'nuevo1', email:'', first_name:'', last_name:'', is_active:true }) });
    }
    return route.continue();
  });
  await page.goto('/users');
  await page.waitForTimeout(800);
  const card = page.locator('.card', { has: page.getByRole('heading', { name: 'Nuevo usuario' }) });
  await card.getByRole('button', { name: 'Crear usuario' }).click();
  await expect(page.getByText('Usuario requerido.')).toBeVisible();
  await card.locator('input').nth(0).fill('nuevo1');
  await card.locator('input[type="password"]').fill('pass12345');
  await card.getByRole('button', { name: 'Crear usuario' }).click();
  await expect(page.getByText(/Usuario nuevo1 creado/i)).toBeVisible();
  expect(created).toBe(1);
});

test('edit membership loads form and patch is sent', async ({ page }) => {
  await loginSeed(page);
  let patched = 0;
  await page.route('**/api/v1/memberships/*/', async route => {
    if (route.request().method() === 'PATCH') {
      patched++;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id:'x', user:'u', company:'c', branch:null, role:'cashier', is_active:true }) });
    }
    return route.continue();
  });
  await page.goto('/users');
  await page.waitForTimeout(1200);
  const edit = page.getByRole('button', { name: 'Editar' }).first();
  if (!(await edit.isVisible().catch(()=>false))) test.skip(true, 'No memberships visible');
  await edit.click();
  await expect(page.getByRole('heading', { name: 'Editar membresía' })).toBeVisible();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await page.waitForTimeout(500);
  expect(patched).toBe(1);
});
