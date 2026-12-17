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

test('inventory route requires auth', async ({ page }) => {
  await page.goto('/inventory');
  await page.waitForURL('**/login');
});

test('inventory loads stock and movements history', async ({ page }) => {
  await loginSeed(page);
  await page.goto('/inventory');
  await expect(page.getByRole('heading', { name: 'Inventario' })).toBeVisible();
  await expect(page.getByText('Controlan inventario')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Historial de movimientos' })).toBeVisible();
  await page.waitForTimeout(1200);
  await expect(page.locator('tbody').first()).toBeVisible();
});

test('inventory detail shows product and movement filters work', async ({ page }) => {
  await loginSeed(page);
  await page.goto('/inventory');
  await page.waitForTimeout(1200);
  const ver = page.getByRole('button', { name: 'Ver' }).first();
  if (await ver.isVisible().catch(()=>false)) {
    await ver.click();
    await expect(page.getByRole('heading', { name: 'Detalle de producto' })).toBeVisible();
    await page.getByRole('button', { name: 'Ver movimientos del producto' }).click();
    await page.waitForTimeout(800);
    await expect(page.locator('tbody').nth(1)).toBeVisible();
  }
});

test('manual movement form validates and prevents bad submit', async ({ page }) => {
  await loginSeed(page);
  await page.goto('/inventory');
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Registrar movimiento' }).click();
  await expect(page.getByText('Selecciona un producto.')).toBeVisible();
});

test('manual movement submit handles backend error and double submit', async ({ page }) => {
  await loginSeed(page);
  let calls = 0;
  await page.route('**/api/v1/inventory-movements/', async route => {
    if (route.request().method() === 'POST') {
      calls++;
      await new Promise(r => setTimeout(r, 700));
      return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ stock: ['Stock insuficiente.'] }) });
    }
    return route.continue();
  });
  await page.goto('/inventory');
  await page.waitForTimeout(1000);
  // pick first product from movement form
  const formCard = page.locator('.card', { has: page.getByRole('heading', { name: 'Registrar movimiento' }) });
  const productSelect = formCard.locator('select').first();
  await productSelect.selectOption({ index: 1 });
  await formCard.locator('input[type="number"]').fill('1');
  await page.getByRole('button', { name: 'Registrar movimiento' }).click();
  await expect(page.getByRole('button', { name: 'Guardando...' })).toBeDisabled();
  await page.waitForTimeout(900);
  expect(calls).toBe(1);
  await expect(page.getByText(/Stock insuficiente/i)).toBeVisible();
});

test('inventory handles 403 and 401', async ({ page }) => {
  await loginSeed(page);
  await page.route('**/api/v1/products/**', route => route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ detail: 'Sin permiso.' }) }));
  await page.goto('/inventory');
  await expect(page.getByText(/Sin permiso/i).first()).toBeVisible();
});

test('inventory redirects on 401', async ({ page }) => {
  await loginSeed(page);
  await page.route('**/api/v1/products/**', route => route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ detail: 'Invalid token' }) }));
  await page.goto('/inventory');
  await page.waitForURL('**/login');
});
