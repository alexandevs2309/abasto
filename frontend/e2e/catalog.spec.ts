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

test('catalog route requires auth', async ({ page }) => {
  await page.goto('/catalog');
  await page.waitForURL('**/login');
  await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible();
});

test('catalog lists products and supports search/filter', async ({ page }) => {
  await loginSeed(page);
  await page.goto('/catalog');
  await expect(page.getByRole('heading', { name: 'Catálogo de productos' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nuevo producto' })).toBeVisible();
  // wait for table/load
  await page.waitForTimeout(1000);
  await expect(page.locator('.card-title', { hasText: 'Productos' })).toBeVisible();
  // search uses server side
  await page.getByPlaceholder('Nombre, SKU o código').fill('Agua');
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
  await page.waitForTimeout(800);
  await expect(page.locator('tbody')).toBeVisible();
});

test('create, edit and cleanup product', async ({ page }) => {
  const data = await loginSeed(page);
  const company = data.memberships?.[0]?.company_id;
  const sku = `PW-${Date.now()}`;
  const name = `Producto PW ${Date.now()}`;

  await page.goto('/catalog');
  await expect(page.getByRole('heading', { name: 'Catálogo de productos' })).toBeVisible();
  await page.getByRole('button', { name: 'Nuevo producto' }).click();
  await page.getByLabel('Nombre *').fill(name);
  await page.getByLabel('SKU *').fill(sku);
  await page.getByLabel('Precio venta *').fill('123.45');
  await page.getByRole('button', { name: 'Crear producto' }).click();
  await expect(page.getByText('Producto creado.')).toBeVisible();
  await page.getByPlaceholder('Nombre, SKU o código').fill(sku);
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.waitForTimeout(800);
  await expect(page.getByText(name)).toBeVisible();

  // edit
  await page.getByRole('button', { name: 'Editar' }).first().click();
  await expect(page.getByRole('heading', { name: 'Editar producto' })).toBeVisible();
  await page.getByLabel('Nombre *').fill(name + ' Editado');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Producto actualizado.')).toBeVisible();

  // cleanup via API
  const list = await page.request.get(`${api}/products/?search=${encodeURIComponent(sku)}`, { headers: { Authorization: `Token ${data.token}` } });
  const body = await list.json();
  const rows = body.results ?? body;
  for (const p of rows) {
    if (p.sku === sku) {
      await page.request.delete(`${api}/products/${p.id}/`, { headers: { Authorization: `Token ${data.token}` } });
    }
  }
  // ensure company used (avoid lint-like unused)
  expect(company).toBeTruthy();
});

test('form validation and double submit prevention', async ({ page }) => {
  await loginSeed(page);
  let calls = 0;
  await page.route('**/api/v1/products/', async route => {
    if (route.request().method() === 'POST') {
      calls++;
      await new Promise(r => setTimeout(r, 700));
      return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ sku: ['Ya existe.'] }) });
    }
    return route.continue();
  });
  await page.goto('/catalog');
  await page.getByRole('button', { name: 'Nuevo producto' }).click();
  await page.getByRole('button', { name: 'Crear producto' }).click();
  await expect(page.getByText('El nombre es obligatorio.')).toBeVisible();
  await page.getByLabel('Nombre *').fill('Test');
  await page.getByLabel('SKU *').fill('DUP-1');
  await page.getByLabel('Precio venta *').fill('10');
  await page.getByRole('button', { name: 'Crear producto' }).click();
  await expect(page.getByRole('button', { name: 'Guardando...' })).toBeDisabled();
  await page.waitForTimeout(900);
  expect(calls).toBe(1);
  await expect(page.locator('.alert-error', { hasText: /sku|Ya existe/i })).toBeVisible();
});

test('catalog handles 401 and 403', async ({ page }) => {
  await loginSeed(page);
  // 403 on list
  await page.route('**/api/v1/products/**', route => route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ detail: 'Sin permiso.' }) }));
  await page.goto('/catalog');
  await expect(page.getByText(/Sin permiso/i)).toBeVisible();
});

test('catalog redirects to login on 401', async ({ page }) => {
  await loginSeed(page);
  await page.route('**/api/v1/products/**', route => route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ detail: 'Invalid token' }) }));
  await page.goto('/catalog');
  await page.waitForURL('**/login');
});

test('catalog responsive layout', async ({ page }) => {
  await loginSeed(page);
  await page.goto('/catalog');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await expect(page.getByRole('heading', { name: 'Catálogo de productos' })).toBeVisible();
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(page.getByRole('heading', { name: 'Catálogo de productos' })).toBeVisible();
});
