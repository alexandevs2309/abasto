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

async function getSaleId(page: any, data: any) {
  const headers = { Authorization: `Token ${data.token}` };
  const res = await page.request.get(`${api}/sales/`, { headers });
  const d = await res.json();
  const rows = d.results ?? d;
  if (rows.length > 0) return rows[0].id;
  // create one
  const company = data.memberships?.[0]?.company_id;
  const sessionsRes = await page.request.get(`${api}/cash-sessions/?status=OPEN`, { headers });
  const sd = await sessionsRes.json();
  const open = (sd.results ?? sd).find((s: any) => s.status === 'OPEN');
  const branch = open?.branch || data.memberships?.[0]?.branch_id;
  const termsRes = await page.request.get(`${api}/terminals/`, { headers });
  const td = await termsRes.json();
  const terminal = (td.results ?? td).find((t: any) => t.branch === branch) || (td.results ?? td)[0];
  const prods = await page.request.get(`${api}/products/`, { headers });
  const pd = await prods.json();
  const product = (pd.results ?? pd).find((p: any) => p.is_active && Number(p.stock_qty) > 0) || (pd.results ?? pd)[0];
  const saleRes = await page.request.post(`${api}/sales/confirm/`, { headers, data: { company, branch, terminal: terminal.id, cash_session: open.id, idempotency_key: `e2e-ticket-${Date.now()}`, lines:[{product:product.id,quantity:'1',discount_amount:'0.00'}], payments:[{method:'CASH',amount:String(product.price||'10.00')}] } });
  expect(saleRes.ok()).toBeTruthy();
  return (await saleRes.json()).id;
}

test('ticket route requires auth', async ({ page }) => {
  await page.goto('/sales/some-id/ticket');
  await page.waitForURL('**/login');
});

test('ticket page renders sale and prints', async ({ page }) => {
  const data = await loginSeed(page);
  const id = await getSaleId(page, data);
  await page.addInitScript(() => { (window as any).__printed = false; window.print = () => { (window as any).__printed = true; }; });
  await page.goto(`/sales/${id}/ticket`);
  await expect(page.getByRole('heading', { name: 'Ticket de venta' })).toBeVisible();
  const ticket = page.locator('.ticket');
  await expect(ticket.getByText('COLMADO OS')).toBeVisible();
  await expect(ticket.getByText('TOTAL', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Imprimir' }).click();
  const printed = await page.evaluate(() => (window as any).__printed);
  expect(printed).toBe(true);
});

test('sales detail links to ticket', async ({ page }) => {
  const data = await loginSeed(page);
  await getSaleId(page, data);
  await page.goto('/sales');
  await page.waitForTimeout(1200);
  const ver = page.getByRole('button', { name: 'Ver' }).first();
  await ver.click();
  const link = page.getByRole('link', { name: 'Ticket' });
  await expect(link).toBeVisible();
  await link.click();
  await page.waitForURL(/\/sales\/.*\/ticket/);
  await expect(page.getByText('Comprobante de venta')).toBeVisible();
});
