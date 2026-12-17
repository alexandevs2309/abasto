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

async function ensureSale(page: any, data: any) {
  const company = data.memberships?.[0]?.company_id;
  const headers = { Authorization: `Token ${data.token}` };
  const sessionsRes = await page.request.get(`${api}/cash-sessions/?status=OPEN`, { headers });
  const sd = await sessionsRes.json();
  const rows = sd.results ?? sd;
  let open = rows.find((s: any) => s.status === 'OPEN');
  let branch = data.memberships?.[0]?.branch_id || open?.branch;
  if (!open) {
    // open one
    const termsRes = await page.request.get(`${api}/terminals/`, { headers });
    const td = await termsRes.json();
    const terminal = (td.results ?? td).find((t: any) => !branch || t.branch === branch) || (td.results ?? td)[0];
    branch = branch || terminal.branch;
    const regsRes = await page.request.get(`${api}/cash-registers/`, { headers });
    const rd = await regsRes.json();
    const register = (rd.results ?? rd).find((r: any) => r.branch === branch) || (rd.results ?? rd)[0];
    const openRes = await page.request.post(`${api}/cash-sessions/open/`, { headers, data: { company, branch, cash_register: register.id, opening_amount: '100.00' } });
    expect(openRes.ok()).toBeTruthy();
    open = await openRes.json();
  }
  branch = open.branch || branch;
  const termsRes = await page.request.get(`${api}/terminals/`, { headers });
  const td = await termsRes.json();
  const terminal = (td.results ?? td).find((t: any) => t.branch === branch) || (td.results ?? td)[0];
  const prods = await page.request.get(`${api}/products/`, { headers });
  const pd = await prods.json();
  const product = (pd.results ?? pd).find((p: any) => p.is_active && p.track_inventory && Number(p.stock_qty) > 0) || (pd.results ?? pd).find((p:any)=>p.is_active) || (pd.results ?? pd)[0];
  const amount = String(product.price || '10.00');
  const saleRes = await page.request.post(`${api}/sales/confirm/`, {
    headers,
    data: {
      company, branch, terminal: terminal.id, cash_session: open.id,
      idempotency_key: `e2e-sale-${Date.now()}-${Math.random()}`,
      lines: [{ product: product.id, quantity: '1', discount_amount: '0.00' }],
      payments: [{ method: 'CASH', amount }],
      notes: 'e2e ui-2.4'
    }
  });
  if (!saleRes.ok()) console.log('sale create failed', saleRes.status(), await saleRes.text());
  expect(saleRes.ok()).toBeTruthy();
  return await saleRes.json();
}

test('sales route requires auth', async ({ page }) => {
  await page.goto('/sales');
  await page.waitForURL('**/login');
});

test('sales page lists and shows detail', async ({ page }) => {
  const data = await loginSeed(page);
  await ensureSale(page, data);
  await page.goto('/sales');
  await expect(page.getByRole('heading', { name: 'Ventas', exact: true })).toBeVisible();
  await page.waitForTimeout(1200);
  const ver = page.getByRole('button', { name: 'Ver' }).first();
  await expect(ver).toBeVisible();
  await ver.click();
  await expect(page.getByRole('heading', { name: 'Detalle de venta' })).toBeVisible();
  await expect(page.getByText('Líneas')).toBeVisible();
});

test('void and return validate input', async ({ page }) => {
  const data = await loginSeed(page);
  await ensureSale(page, data);
  await page.goto('/sales');
  await page.waitForTimeout(1200);
  const ver = page.getByRole('button', { name: 'Ver' }).first();
  await expect(ver).toBeVisible();
  await ver.click();
  await page.getByRole('button', { name: 'Anular venta' }).click();
  await expect(page.getByText('El motivo es obligatorio.')).toBeVisible();
  await page.getByRole('button', { name: 'Registrar devolución' }).click();
  await expect(page.getByText('Indica al menos una cantidad a devolver.')).toBeVisible();
});

test('void handles backend error safely', async ({ page }) => {
  const data = await loginSeed(page);
  await ensureSale(page, data);
  await page.route('**/api/v1/sales/*/void/', route => route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ detail: 'Solo owner/admin puede anular ventas.' }) }));
  await page.goto('/sales');
  await page.waitForTimeout(1200);
  const ver = page.getByRole('button', { name: 'Ver' }).first();
  await expect(ver).toBeVisible();
  await ver.click();
  await page.getByPlaceholder('Motivo de anulación').fill('Prueba');
  await page.getByRole('button', { name: 'Anular venta' }).click();
  await expect(page.getByText(/Solo owner\/admin/i)).toBeVisible();
});
