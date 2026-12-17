import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const user = process.env.SMOKE_USER || 'smoke_ui';
const pass = process.env.SMOKE_PASS || '';
const evidence = path.resolve(__dirname, '../../docs/reports/evidence/ui-2-0');

function ensureDir(p: string) { fs.mkdirSync(p, { recursive: true }); }
async function shot(page: any, name: string, viewport: string) {
  const dir = path.join(evidence, name);
  ensureDir(dir);
  await page.screenshot({ path: path.join(dir, `${viewport}.png`), fullPage: true });
}

test('login invalid shows error', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Usuario').fill('nope');
  await page.getByLabel('Contraseña').fill('bad');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page.getByText(/credenciales proporcionadas|incorrectos|No se pudo/i)).toBeVisible();
});

test('guided setup, pos flow and captures', async ({ page }) => {
  const viewports = [
    { name: '1920x1080', width: 1920, height: 1080 },
    { name: '1366x768', width: 1366, height: 768 },
    { name: '1024x768', width: 1024, height: 768 },
    { name: '768x1024', width: 768, height: 1024 },
  ];

  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/login');
    await shot(page, '01-login', vp.name);
  }

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(user);
  await page.getByLabel('Contraseña').fill(pass);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await page.waitForURL('**/setup');
  await expect(page.getByRole('heading', { name: 'Preparación operativa' })).toBeVisible();
  await shot(page, '02-setup', '1920x1080');

  // Step 1: branch (may auto-select)
  await page.waitForTimeout(800);
  const branchBtn = page.locator('button.btn', { hasText: /Sucursal/i }).first();
  if (await branchBtn.isVisible().catch(() => false)) { await branchBtn.click(); await page.waitForTimeout(800); }

  // Step 2: terminal
  const createTerminal = page.getByRole('button', { name: 'Crear terminal predeterminada' });
  if (await createTerminal.isVisible().catch(() => false)) { await createTerminal.click(); await page.waitForTimeout(800); }
  else {
    const termBtn = page.locator('.card-body button.btn:not(.btn-primary)', { hasText: /Terminal|T1/i }).first();
    if (await termBtn.isVisible().catch(() => false)) { await termBtn.click(); await page.waitForTimeout(800); }
  }

  // Step 3: register
  const createRegister = page.getByRole('button', { name: 'Crear caja predeterminada' });
  if (await createRegister.isVisible().catch(() => false)) { await createRegister.click(); await page.waitForTimeout(800); }
  else {
    const regBtn = page.locator('.card-body button.btn:not(.btn-primary)', { hasText: /Caja/i }).first();
    if (await regBtn.isVisible().catch(() => false)) { await regBtn.click(); await page.waitForTimeout(800); }
  }

  // Step 4: open cash or continue
  const continueBtn = page.getByRole('button', { name: 'Continuar al POS' });
  const openBtn = page.getByRole('button', { name: 'Abrir caja y continuar' });
  if (await openBtn.isVisible().catch(() => false)) {
    await shot(page, '03-preparacion-apertura', '1920x1080');
    await openBtn.click();
    await page.waitForTimeout(1200);
  } else if (await continueBtn.isVisible().catch(() => false)) {
    await shot(page, '03-preparacion-sesion-abierta', '1920x1080');
    await continueBtn.click();
    await page.waitForTimeout(800);
  }

  await page.waitForURL('**/pos');
  await expect(page.getByRole('heading', { name: 'Punto de venta' })).toBeVisible();

  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.waitForTimeout(1000);
  await shot(page, '04-pos-catalogo', '1920x1080');

  const addButtons = page.getByRole('button', { name: 'Agregar' });
  if (await addButtons.count() > 0) { await addButtons.first().click(); await page.waitForTimeout(300); }
  await shot(page, '05-pos-carrito', '1920x1080');
  await shot(page, '06-caja-abierta', '1920x1080');

  for (const vp of viewports) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/pos');
    await page.waitForTimeout(500);
    await shot(page, '07-pos-responsive', vp.name);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/pos');
  await page.waitForTimeout(500);
  await shot(page, '08-mobile', '390x844');
});

test('route protection redirects to login', async ({ page }) => {
  await page.goto('/pos');
  await page.waitForURL('**/login');
  await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeVisible();
});
