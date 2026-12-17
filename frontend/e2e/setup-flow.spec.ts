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
    localStorage.removeItem('colmado_terminal');
    localStorage.removeItem('colmado_register');
    localStorage.removeItem('colmado_session');
    localStorage.removeItem('colmado_terminal_name');
    localStorage.removeItem('colmado_register_name');
  }, data);
  return data;
}

test('pos redirects to setup when no operational context', async ({ page }) => {
  await loginSeed(page);
  await page.goto('/pos');
  await page.waitForURL('**/setup');
  await expect(page.getByRole('heading', { name: 'Preparación operativa' })).toBeVisible();
});

test('setup shows guided steps and loads branches', async ({ page }) => {
  await loginSeed(page);
  await page.goto('/setup');
  await expect(page.getByRole('heading', { name: 'Preparación operativa' })).toBeVisible();
  await expect(page.getByText(/Paso 1 de 4|Paso 2 de 4/)).toBeVisible();
});

test('setup handles branch API error and allows retry', async ({ page }) => {
  await loginSeed(page);
  let calls = 0;
  await page.route('**/api/v1/branches/', async route => {
    calls++;
    if (calls === 1) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ detail: 'Error temporal' }) });
    return route.continue();
  });
  await page.goto('/setup');
  await expect(page.getByText(/Error temporal|Error de red/i)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Preparación operativa' })).toBeVisible();
  await expect(page.getByText(/Paso [12] de 4/)).toBeVisible();
});

test('open cash prevents double submit and surfaces error', async ({ page }) => {
  await loginSeed(page);
  // Mock deterministic resources
  await page.route('**/api/v1/branches/', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [{ id: 'b1', name: 'Sucursal Centro', code: 'S1', company: 'c1' }] }) }));
  await page.route('**/api/v1/terminals/', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [{ id: 't1', name: 'Terminal 1', branch: 'b1', company: 'c1' }] }) }));
  await page.route('**/api/v1/cash-registers/', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [{ id: 'r1', name: 'Caja 1', terminal: 't1', branch: 'b1', company: 'c1' }] }) }));
  await page.route('**/api/v1/cash-sessions/', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [] }) }));
  let openCalls = 0;
  await page.route('**/api/v1/cash-sessions/open/', async route => {
    openCalls++;
    await new Promise(res => setTimeout(res, 800));
    return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ detail: 'Caja ya tiene sesión abierta.' }) });
  });

  await page.goto('/setup');
  await page.waitForTimeout(600);
  // auto-select may happen; if not click
  const branch = page.getByRole('button', { name: 'Sucursal Centro' });
  if (await branch.isVisible().catch(()=>false)) await branch.click();
  await page.waitForTimeout(600);
  const term = page.getByRole('button', { name: 'Terminal 1' });
  if (await term.isVisible().catch(()=>false)) await term.click();
  await page.waitForTimeout(600);
  const reg = page.getByRole('button', { name: 'Caja 1' });
  if (await reg.isVisible().catch(()=>false)) await reg.click();
  await page.waitForTimeout(600);

  const openBtn = page.getByRole('button', { name: 'Abrir caja y continuar' });
  await expect(openBtn).toBeVisible({ timeout: 10000 });
  await openBtn.click();
  await expect(page.getByRole('button', { name: 'Abriendo...' })).toBeDisabled();
  await page.waitForTimeout(1200);
  expect(openCalls).toBe(1);
  await expect(page.getByText(/Caja ya tiene sesión abierta/i)).toBeVisible();
});


test('existing open session allows continue to POS without opening', async ({ page }) => {
  const data = await loginSeed(page);
  const company = data.memberships?.[0]?.company_id;
  const branch = data.memberships?.[0]?.branch_id || 'b1';
  await page.route('**/api/v1/branches/', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [{ id: branch, name: 'Sucursal Centro', code: 'S1', company }] }) }));
  await page.route('**/api/v1/terminals/', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [{ id: 't1', name: 'Terminal 1', branch, company }] }) }));
  await page.route('**/api/v1/cash-registers/', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [{ id: 'r1', name: 'Caja 1', terminal: 't1', branch, company }] }) }));
  await page.route('**/api/v1/cash-sessions/s1/', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 's1', cash_register: 'r1', company, branch, status: 'OPEN' }) }));
  await page.route('**/api/v1/cash-sessions/', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [{ id: 's1', cash_register: 'r1', status: 'OPEN' }] }) }));

  await page.goto('/setup');
  await page.waitForTimeout(800);
  const branchBtn = page.getByRole('button', { name: 'Sucursal Centro' });
  if (await branchBtn.isVisible().catch(()=>false)) await branchBtn.click();
  await page.waitForTimeout(600);
  const term = page.getByRole('button', { name: 'Terminal 1' });
  if (await term.isVisible().catch(()=>false)) await term.click();
  await page.waitForTimeout(600);
  const reg = page.getByRole('button', { name: 'Caja 1' });
  if (await reg.isVisible().catch(()=>false)) await reg.click();
  await page.waitForTimeout(800);
  const continueBtn = page.getByRole('button', { name: 'Continuar al POS' });
  await expect(continueBtn).toBeVisible({ timeout: 10000 });
  await continueBtn.click();
  await page.waitForURL('**/pos');
  await expect(page.getByRole('heading', { name: 'Punto de venta' })).toBeVisible();
});

test('valid persisted context allows POS and survives reload', async ({ page }) => {
  const data = await loginSeed(page);
  const company = data.memberships?.[0]?.company_id;
  const branch = data.memberships?.[0]?.branch_id || 'b1';
  await page.route('**/api/v1/cash-sessions/s1/', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 's1', cash_register: 'r1', company, branch, status: 'OPEN' }) }));
  await page.route('**/api/v1/branches/', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [{id:branch,name:'Sucursal Centro'}] }) }));
  await page.addInitScript(({company, branch}) => {
    localStorage.setItem('colmado_company', company);
    localStorage.setItem('colmado_branch', branch);
    localStorage.setItem('colmado_terminal', 't1');
    localStorage.setItem('colmado_terminal_name', 'Terminal 1');
    localStorage.setItem('colmado_register', 'r1');
    localStorage.setItem('colmado_register_name', 'Caja 1');
    localStorage.setItem('colmado_session', 's1');
  }, {company, branch});
  await page.goto('/pos');
  await expect(page.getByRole('heading', { name: 'Punto de venta' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Punto de venta' })).toBeVisible();
});

test('closed session is rejected and context cleared', async ({ page }) => {
  const data = await loginSeed(page);
  const company = data.memberships?.[0]?.company_id;
  const branch = data.memberships?.[0]?.branch_id || 'b1';
  await page.route('**/api/v1/cash-sessions/s1/', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 's1', cash_register: 'r1', company, branch, status: 'CLOSED' }) }));
  await page.addInitScript(({company, branch}) => {
    localStorage.setItem('colmado_company', company);
    localStorage.setItem('colmado_branch', branch);
    localStorage.setItem('colmado_terminal', 't1'); localStorage.setItem('colmado_terminal_name', 'Terminal 1');
    localStorage.setItem('colmado_register', 'r1'); localStorage.setItem('colmado_register_name', 'Caja 1');
    localStorage.setItem('colmado_session', 's1');
  }, {company, branch});
  await page.goto('/pos');
  await page.waitForURL('**/setup');
  await expect(page.getByText(/sesión de caja ya no es válida/i)).toBeVisible();
  const session = await page.evaluate(() => localStorage.getItem('colmado_session'));
  expect(session).toBeFalsy();
});

test('nonexistent session is rejected', async ({ page }) => {
  const data = await loginSeed(page);
  const company = data.memberships?.[0]?.company_id;
  const branch = data.memberships?.[0]?.branch_id || 'b1';
  await page.route('**/api/v1/cash-sessions/s404/', r => r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ detail: 'Not found.' }) }));
  await page.addInitScript(({company, branch}) => {
    localStorage.setItem('colmado_company', company);
    localStorage.setItem('colmado_branch', branch);
    localStorage.setItem('colmado_terminal', 't1'); localStorage.setItem('colmado_terminal_name', 'Terminal 1');
    localStorage.setItem('colmado_register', 'r1'); localStorage.setItem('colmado_register_name', 'Caja 1');
    localStorage.setItem('colmado_session', 's404');
  }, {company, branch});
  await page.goto('/pos');
  await page.waitForURL('**/setup');
  await expect(page.getByText(/ya no existe/i)).toBeVisible();
});

test('mismatched register rejects context', async ({ page }) => {
  const data = await loginSeed(page);
  const company = data.memberships?.[0]?.company_id;
  const branch = data.memberships?.[0]?.branch_id || 'b1';
  await page.route('**/api/v1/cash-sessions/s1/', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 's1', cash_register: 'OTHER', company, branch, status: 'OPEN' }) }));
  await page.addInitScript(({company, branch}) => {
    localStorage.setItem('colmado_company', company);
    localStorage.setItem('colmado_branch', branch);
    localStorage.setItem('colmado_terminal', 't1'); localStorage.setItem('colmado_terminal_name', 'Terminal 1');
    localStorage.setItem('colmado_register', 'r1'); localStorage.setItem('colmado_register_name', 'Caja 1');
    localStorage.setItem('colmado_session', 's1');
  }, {company, branch});
  await page.goto('/pos');
  await page.waitForURL('**/setup');
  await expect(page.getByText(/ya no es válida/i)).toBeVisible();
});

test('network error during validation keeps context and allows retry', async ({ page }) => {
  const data = await loginSeed(page);
  const company = data.memberships?.[0]?.company_id;
  const branch = data.memberships?.[0]?.branch_id || 'b1';
  let calls = 0;
  await page.route('**/api/v1/cash-sessions/s1/', async r => {
    calls++;
    if (calls === 1) return r.abort('failed');
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 's1', cash_register: 'r1', company, branch, status: 'OPEN' }) });
  });
  await page.route('**/api/v1/branches/', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [{id:branch,name:'Sucursal Centro'}] }) }));
  await page.addInitScript(({company, branch}) => {
    localStorage.setItem('colmado_company', company);
    localStorage.setItem('colmado_branch', branch);
    localStorage.setItem('colmado_terminal', 't1'); localStorage.setItem('colmado_terminal_name', 'Terminal 1');
    localStorage.setItem('colmado_register', 'r1'); localStorage.setItem('colmado_register_name', 'Caja 1');
    localStorage.setItem('colmado_session', 's1');
  }, {company, branch});
  await page.goto('/pos');
  await page.waitForURL('**/setup');
  await expect(page.getByText(/problema de conexión/i)).toBeVisible();
  const session = await page.evaluate(() => localStorage.getItem('colmado_session'));
  expect(session).toBe('s1');
  await page.getByRole('button', { name: 'Reintentar validación' }).click();
  await page.waitForURL('**/pos');
  await expect(page.getByRole('heading', { name: 'Punto de venta' })).toBeVisible();
});

test('401 during validation logs out and redirects to login', async ({ page }) => {
  const data = await loginSeed(page);
  const company = data.memberships?.[0]?.company_id;
  const branch = data.memberships?.[0]?.branch_id || 'b1';
  await page.route('**/api/v1/cash-sessions/s1/', r => r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ detail: 'Invalid token.' }) }));
  await page.addInitScript(({company, branch}) => {
    localStorage.setItem('colmado_company', company);
    localStorage.setItem('colmado_branch', branch);
    localStorage.setItem('colmado_terminal', 't1'); localStorage.setItem('colmado_register', 'r1'); localStorage.setItem('colmado_session', 's1');
  }, {company, branch});
  await page.goto('/pos');
  await page.waitForURL('**/login');
});

test('403 during validation clears context and goes to setup', async ({ page }) => {
  const data = await loginSeed(page);
  const company = data.memberships?.[0]?.company_id;
  const branch = data.memberships?.[0]?.branch_id || 'b1';
  await page.route('**/api/v1/cash-sessions/s1/', r => r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ detail: 'Forbidden' }) }));
  await page.addInitScript(({company, branch}) => {
    localStorage.setItem('colmado_company', company);
    localStorage.setItem('colmado_branch', branch);
    localStorage.setItem('colmado_terminal', 't1'); localStorage.setItem('colmado_terminal_name', 'Terminal 1');
    localStorage.setItem('colmado_register', 'r1'); localStorage.setItem('colmado_register_name', 'Caja 1');
    localStorage.setItem('colmado_session', 's1');
  }, {company, branch});
  await page.goto('/pos');
  await page.waitForURL('**/setup');
  await expect(page.getByText(/No tienes acceso/i)).toBeVisible();
  const session = await page.evaluate(() => localStorage.getItem('colmado_session'));
  expect(session).toBeFalsy();
});

test('validation call is not duplicated on single navigation', async ({ page }) => {
  const data = await loginSeed(page);
  const company = data.memberships?.[0]?.company_id;
  const branch = data.memberships?.[0]?.branch_id || 'b1';
  let calls = 0;
  await page.route('**/api/v1/cash-sessions/s1/', async r => {
    calls++;
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 's1', cash_register: 'r1', company, branch, status: 'OPEN' }) });
  });
  await page.route('**/api/v1/branches/', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results: [{id:branch,name:'Sucursal Centro'}] }) }));
  await page.addInitScript(({company, branch}) => {
    localStorage.setItem('colmado_company', company);
    localStorage.setItem('colmado_branch', branch);
    localStorage.setItem('colmado_terminal', 't1'); localStorage.setItem('colmado_terminal_name', 'Terminal 1');
    localStorage.setItem('colmado_register', 'r1'); localStorage.setItem('colmado_register_name', 'Caja 1');
    localStorage.setItem('colmado_session', 's1');
  }, {company, branch});
  await page.goto('/pos');
  await expect(page.getByRole('heading', { name: 'Punto de venta' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(calls).toBe(1);
});
