#!/usr/bin/env node
/**
 * Interactive verification of the POS hot path against the running stack:
 *   UI PIN login → client select → receipt create → list shows new receipt
 *   → status transition (optimistic) → print modal opens.
 * Prereqs: backend :3001 + frontend :5173, demo data seeded.
 *
 * Usage: node scripts/verify-pos-flow.mjs
 * Exits non-zero on the first failure and screenshots the failure state.
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.DEMO_URL ?? 'http://localhost:5173';
const SHOT_DIR = join(__dirname, '..', 'docs', 'portfolio', 'screenshots');

const fail = async (page, name, msg) => {
  try { await page.screenshot({ path: join(SHOT_DIR, `verify-fail-${name}.png`), fullPage: true }); } catch {}
  console.error(`✗ ${name}: ${msg}`);
  process.exit(1);
};

await mkdir(SHOT_DIR, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

// ── 1. Login via the UI ─────────────────────────────────────────────────────
await page.goto(BASE, { waitUntil: 'networkidle' });
const pinInput = page.locator('#pin-input');
if (!(await pinInput.count())) await fail(page, 'login', 'PIN input not found');
await pinInput.fill('1234');
await page.locator('button[type="submit"]').click();
await page.waitForURL('**/create', { timeout: 10_000 }).catch(
  async () => await fail(page, 'login', 'did not navigate to /create after PIN login'),
);
console.log('✓ UI login with PIN 1234');

// ── 2. Client selection ─────────────────────────────────────────────────────
// The selector lists the first 10 clients — "Agus Prasetyo" sorts first.
const clientButton = page.getByRole('button', { name: /Agus Prasetyo/ }).first();
await clientButton.waitFor({ timeout: 10_000 }).catch(
  async () => await fail(page, 'client-select', 'client "Agus Prasetyo" not shown'),
);
await clientButton.click();
// ReceiptForm shows skeletons while services load (Neon cold start can take
// a few seconds) — the "Buat Bon" submit button only renders once loaded.
await page.getByRole('button', { name: 'Buat Bon' }).waitFor({ timeout: 30_000 }).catch(
  async () => await fail(page, 'client-select', 'receipt form did not finish loading'),
);
console.log('✓ Client selected, receipt form visible');

// ── 3. Receipt form: qty + create ───────────────────────────────────────────
const qty = page.locator('input[aria-label*="Jumlah"]').first();
await qty.fill('2');
await page.getByRole('button', { name: 'Buat Bon' }).click();

// After creation we navigate to /receipts and the new receipt is first.
await page.waitForURL('**/receipts', { timeout: 15_000 }).catch(
  async () => await fail(page, 'create', 'did not navigate to /receipts after creating'),
);
await page.waitForSelector('text=Agus Prasetyo', { timeout: 10_000 }).catch(
  async () => await fail(page, 'create', 'new receipt for Agus Prasetyo not in list'),
);
console.log('✓ Receipt created via UI and visible in list');

// ── 4. Optimistic status transition ─────────────────────────────────────────
const readyBtn = page.getByRole('button', { name: 'Tandai Siap' }).first();
if (await readyBtn.count()) {
  await readyBtn.click();
  // Badge flips without a full reload — wait for "Siap" badge on that card
  await page.waitForSelector('text=Siap', { timeout: 5_000 }).catch(
    async () => await fail(page, 'status', 'status did not flip to Siap'),
  );
  console.log('✓ Status transition pending → ready (optimistic)');
} else {
  console.log('• First receipt not pending — skipping status check');
}

// ── 5. Print modal ──────────────────────────────────────────────────────────
await page.getByRole('button', { name: 'Cetak' }).first().click();
await page.waitForSelector('text=Cetak Bon', { timeout: 10_000 }).catch(
  async () => await fail(page, 'print', 'print modal did not open'),
);
await page.screenshot({ path: join(SHOT_DIR, 'verify-print-modal.png'), fullPage: false });
console.log('✓ Print modal renders the receipt');

await browser.close();
console.log('\nALL POS FLOW CHECKS PASSED');
