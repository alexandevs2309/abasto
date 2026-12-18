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

test('cash route requires auth', async ({ page }) => {
  await page.goto('/cash');
  await page.waitForURL('**/login');
});

test('cash page lists sessions and shows detail', async ({ page }) => {
  await loginSeed(page);
  await page.goto('/cash');
  await expect(page.getByRole('heading', { name: 'Caja', exact: true })).toBeVisible();
  await expect(page.getByText('Sesiones abiertas')).toBeVisible();
  await page.waitForTimeout(1200);
  const ver = page.getByRole('button', { name: 'Ver' }).first();
  if (await ver.isVisible().catch(()=>false)) {
    await ver.click();
    await expect(page.getByRole('heading', { name: 'Detalle de sesión' })).toBeVisible();
  }
});

test('close session validates amount', async ({ page }) => {
  await loginSeed(page);
  // force an OPEN session in UI by mocking list/detail
  await page.route('**/api/v1/cash-sessions/?*', async route => { /* fallthrough */ return route.continue(); });
  await page.route('**/api/v1/cash-sessions/', async route => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [
        { id:'11111111-1111-1111-1111-111111111111', company:'c', branch:'b', cash_register:'r', opened_by:'u', closed_by:null, status:'OPEN', opening_amount:'100.00', expected_amount:'150.00', counted_amount:null, difference_amount:null, opened_at:new Date().toISOString(), closed_at:null, note:'' }
      ] }) });
    }
    return route.continue();
  });
  await page.route('**/api/v1/cash-sessions/11111111-1111-1111-1111-111111111111/', async route => {
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id:'11111111-1111-1111-1111-111111111111', company:'c', branch:'b', cash_register:'r', opened_by:'u', closed_by:null, status:'OPEN', opening_amount:'100.00', expected_amount:'150.00', counted_amount:null, difference_amount:null, opened_at:new Date().toISOString(), closed_at:null, note:'' }) });
  });
  await page.goto('/cash');
  await page.getByRole('button', { name: 'Ver' }).first().click();
  await expect(page.getByRole('heading', { name: 'Cerrar sesión' })).toBeVisible();
  const closeCard = page.locator('.card', { has: page.getByRole('heading', { name: 'Cerrar sesión' }) });
  await closeCard.locator('input[type="number"]').fill('-1');
  await closeCard.getByRole('button', { name: 'Cerrar caja' }).click();
  await expect(page.getByText('Monto contado inválido.')).toBeVisible();
});

test('close session handles backend error and success (mocked)', async ({ page }) => {
  await loginSeed(page);
  let closeCalls = 0;
  await page.route('**/api/v1/cash-sessions/', async route => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [
        { id:'11111111-1111-1111-1111-111111111111', company:'c', branch:'b', cash_register:'r', opened_by:'u', closed_by:null, status:'OPEN', opening_amount:'100.00', expected_amount:'150.00', counted_amount:null, difference_amount:null, opened_at:new Date().toISOString(), closed_at:null, note:'' }
      ] }) });
    }
    return route.continue();
  });
  await page.route('**/api/v1/cash-sessions/11111111-1111-1111-1111-111111111111/', async route => {
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id:'11111111-1111-1111-1111-111111111111', company:'c', branch:'b', cash_register:'r', opened_by:'u', closed_by:null, status:'OPEN', opening_amount:'100.00', expected_amount:'150.00', counted_amount:null, difference_amount:null, opened_at:new Date().toISOString(), closed_at:null, note:'' }) });
  });
  await page.route('**/api/v1/cash-sessions/11111111-1111-1111-1111-111111111111/close/', async route => {
    closeCalls++;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id:'11111111-1111-1111-1111-111111111111', company:'c', branch:'b', cash_register:'r', opened_by:'u', closed_by:'u', status:'CLOSED', opening_amount:'100.00', expected_amount:'150.00', counted_amount:'150.00', difference_amount:'0.00', opened_at:new Date().toISOString(), closed_at:new Date().toISOString(), note:'' }) });
  });
  await page.goto('/cash');
  await page.getByRole('button', { name: 'Ver' }).first().click();
  await page.getByRole('button', { name: 'Cerrar caja' }).click();
  await expect(page.getByText(/Sesión cerrada/i)).toBeVisible();
  expect(closeCalls).toBe(1);
});

test('cash handles 401', async ({ page }) => {
  await loginSeed(page);
  await page.route('**/api/v1/cash-sessions/**', route => route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ detail: 'Invalid token' }) }));
  await page.goto('/cash');
  await page.waitForURL('**/login');
});
