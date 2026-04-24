import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

/**
 * Smoke test for Contract Importer wizard.
 *
 * We mock all backend calls so this runs purely against the static HTML.
 * The goals are:
 *   1. Page loads, header + upload zone render.
 *   2. Selecting a file adds a badge.
 *   3. /api/status is fetched to auto-seed spreadsheet_id + auth flag.
 *   4. Clicking "ดึงข้อมูล" hits /api/extract/stream and transitions to step 2.
 *   5. Preview table renders extracted items with editable fields.
 *   6. "Export CSV" produces a BOM-prefixed CSV file.
 */

test.beforeEach(async ({ page, context }) => {
  // Seed localStorage so the app auto-runs checkStatus() on load.
  await context.addInitScript(() => {
    try { localStorage.setItem('contract_importer_api_url', 'http://localhost:3000'); } catch (e) {}
  });
  // Mock /api/status
  await page.route('**/api/status', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        openai_configured: true,
        google_configured: true,
        auth_required: false,
        rate_limit: { max: 10, window_seconds: 60, backend: 'memory' },
        metrics_enabled: true,
        model: 'gpt-4o-2024-08-06',
        max_upload_mb: 25,
        spreadsheet_id: '1ABC_test_seeded_from_backend_status_12345',
        sheet_gid: 0,
        cors_origins: ['*'],
      }),
    });
  });

  // Mock /api/extract/stream with a small NDJSON payload
  await page.route('**/api/extract/stream', async (route) => {
    const body = [
      JSON.stringify({ event: 'start', pages: 1, filename: 'sample.pdf' }),
      JSON.stringify({ event: 'page', page: 1, total: 1 }),
      JSON.stringify({
        event: 'items',
        page: 1,
        items: [
          { product_name: 'Phi Phi Day Trip', departure_time: 'DEP 08:00', net_rate: 1200, selling_rate: 1500, notes: 'Includes lunch' },
        ],
      }),
      JSON.stringify({
        event: 'done',
        company_name: 'Noah Cruise Co.',
        items: [
          { product_name: 'Phi Phi Day Trip', departure_time: 'DEP 08:00', net_rate: 1200, selling_rate: 1500, notes: 'Includes lunch' },
        ],
      }),
    ].join('\n') + '\n';
    await route.fulfill({
      status: 200,
      contentType: 'application/x-ndjson',
      body,
    });
  });
});

test('wizard loads and shows header', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle(/Contract Importer/);
  await expect(page.locator('.header')).toBeVisible();
});

test('auto-seeds spreadsheet_id from /api/status', async ({ page }) => {
  await page.goto('/');
  // Let checkStatus run
  await page.waitForTimeout(500);
  const val = await page.locator('#spreadsheet-id').inputValue();
  expect(val).toBe('1ABC_test_seeded_from_backend_status_12345');
});

test('select file → shows badge + enables extract', async ({ page }) => {
  await page.goto('/');
  const tmp = path.join(test.info().outputDir, 'sample.pdf');
  fs.mkdirSync(test.info().outputDir, { recursive: true });
  fs.writeFileSync(tmp, '%PDF-1.4\n%fake\n');
  const input = page.locator('input[type="file"]');
  await input.setInputFiles(tmp);
  // a badge or filename element should show the filename
  await expect(page.getByText('sample.pdf')).toBeVisible();
  // Extract button should be enabled
  await expect(page.locator('#extract-btn')).toBeEnabled();
});

test('extract → preview renders mocked items and allows CSV export', async ({ page }) => {
  await page.goto('/');
  const tmp = path.join(test.info().outputDir, 'sample.pdf');
  fs.mkdirSync(test.info().outputDir, { recursive: true });
  fs.writeFileSync(tmp, '%PDF-1.4\n%fake\n');
  await page.locator('input[type="file"]').setInputFiles(tmp);
  await page.locator('#extract-btn').click();

  // Wait for step 2 to become active — preview tbody rendered
  await expect(page.locator('#preview-tbody tr').first()).toBeVisible({ timeout: 10_000 });
  // Company name should have been populated
  await expect(page.locator('#company-name')).toHaveValue('Noah Cruise Co.');
  // First row product name
  const firstProduct = page.locator('#preview-tbody tr').first().locator('input').first();
  await expect(firstProduct).toHaveValue('Phi Phi Day Trip');

  // Click Export CSV and verify a download fires
  const downloadPromise = page.waitForEvent('download', { timeout: 5_000 });
  await page.getByRole('button', { name: /Export CSV/i }).click();
  const download = await downloadPromise;
  const suggestedName = download.suggestedFilename();
  expect(suggestedName).toMatch(/^contract-preview-.*\.csv$/);

  // Read the bytes — must start with UTF-8 BOM and contain our product
  const savedPath = await download.path();
  const bytes = fs.readFileSync(savedPath!);
  expect(bytes[0]).toBe(0xEF);
  expect(bytes[1]).toBe(0xBB);
  expect(bytes[2]).toBe(0xBF);
  expect(bytes.toString('utf8')).toContain('Phi Phi Day Trip');
});
