#!/usr/bin/env node
/**
 * Wrap portfolio screenshots in desktop browser + iPhone device wireframes.
 *
 * Usage: node scripts/frame-portfolio-screenshots.mjs
 */
import { chromium } from 'playwright';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DESKTOP_SRC = join(ROOT, 'docs', 'portfolio', 'screenshots');
const MOBILE_SRC = join(ROOT, 'docs', 'portfolio', 'screenshots-mobile');
const OUT_DIR = join(ROOT, 'docs', 'portfolio', 'wireframes');

// iPhone 14 Pro logical viewport (matches capture-mobile-screenshots.mjs)
const IPHONE_SCREEN_W = 393;
const IPHONE_SCREEN_H = 852;

const SCREENSHOTS = [
  { file: '01-login.png', label: 'PIN Login', url: 'masslaundry.app' },
  { file: '02-create-receipt.png', label: 'New Receipt', url: 'masslaundry.app/create' },
  { file: '03-receipts.png', label: 'All Receipts', url: 'masslaundry.app/receipts' },
  { file: '04-reports.png', label: 'Analytics', url: 'masslaundry.app/reports' },
  { file: '05-audit.png', label: 'Audit', url: 'masslaundry.app/audit' },
  { file: '06-clients.png', label: 'Clients', url: 'masslaundry.app/clients' },
  { file: '07-customization.png', label: 'Services', url: 'masslaundry.app/customization' },
  { file: '08-settings.png', label: 'Settings', url: 'masslaundry.app/settings' },
  { file: '09-print-receipt.png', label: 'Print Receipt', url: 'masslaundry.app/receipts/print' },
];

function desktopHtml(dataUrl, label, url) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 2400px; height: 1600px;
    background: radial-gradient(ellipse at 50% 0%, #e8ecf4 0%, #d4dae6 45%, #c2cad8 100%);
    display: flex; align-items: center; justify-content: center;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
  }
  .desk-shadow {
    filter: drop-shadow(0 32px 64px rgba(15, 23, 42, 0.18))
            drop-shadow(0 8px 24px rgba(15, 23, 42, 0.10));
  }
  .browser {
    width: 2100px;
    background: #f5f5f7;
    border-radius: 14px;
    overflow: hidden;
    border: 1px solid rgba(0,0,0,0.12);
  }
  .titlebar {
    height: 52px;
    background: linear-gradient(180deg, #ececef 0%, #e3e3e8 100%);
    border-bottom: 1px solid rgba(0,0,0,0.08);
    display: flex; align-items: center;
    padding: 0 18px;
    gap: 14px;
  }
  .dots { display: flex; gap: 8px; }
  .dot { width: 14px; height: 14px; border-radius: 50%; }
  .dot-r { background: #ff5f57; border: 0.5px solid rgba(0,0,0,0.12); }
  .dot-y { background: #febc2e; border: 0.5px solid rgba(0,0,0,0.12); }
  .dot-g { background: #28c840; border: 0.5px solid rgba(0,0,0,0.12); }
  .tab {
    margin-left: 8px;
    background: #fff;
    border-radius: 8px 8px 0 0;
    padding: 8px 20px;
    font-size: 13px;
    color: #333;
    border: 1px solid rgba(0,0,0,0.06);
    border-bottom: none;
    max-width: 220px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .toolbar {
    height: 44px;
    background: #fafafa;
    border-bottom: 1px solid rgba(0,0,0,0.06);
    display: flex; align-items: center;
    padding: 0 16px; gap: 10px;
  }
  .nav-btn {
    width: 28px; height: 28px; border-radius: 6px;
    background: #eee; border: 1px solid rgba(0,0,0,0.06);
  }
  .url-bar {
    flex: 1; height: 30px; border-radius: 8px;
    background: #fff; border: 1px solid rgba(0,0,0,0.1);
    display: flex; align-items: center; padding: 0 12px;
    font-size: 13px; color: #555;
  }
  .lock { color: #28a745; margin-right: 8px; font-size: 11px; }
  .screen {
    background: #fff;
    line-height: 0;
  }
  .screen img {
    width: 100%;
    height: auto;
    display: block;
  }
  .caption {
    position: absolute;
    bottom: 48px;
    left: 50%;
    transform: translateX(-50%);
    font-size: 15px;
    color: rgba(30,41,59,0.45);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    font-weight: 500;
  }
  body { position: relative; }
</style>
</head>
<body>
  <div class="desk-shadow">
    <div class="browser">
      <div class="titlebar">
        <div class="dots">
          <div class="dot dot-r"></div>
          <div class="dot dot-y"></div>
          <div class="dot dot-g"></div>
        </div>
        <div class="tab">${label}</div>
      </div>
      <div class="toolbar">
        <div class="nav-btn"></div>
        <div class="nav-btn"></div>
        <div class="nav-btn"></div>
        <div class="url-bar"><span class="lock">🔒</span>${url}</div>
      </div>
      <div class="screen"><img src="${dataUrl}" alt="${label}"/></div>
    </div>
  </div>
  <div class="caption">${label} · Desktop</div>
</body>
</html>`;
}

function iphoneHtml(dataUrl, label) {
  const screenH = Math.round(492 * (IPHONE_SCREEN_H / IPHONE_SCREEN_W));
  const canvasH = screenH + 320;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1200px; height: ${canvasH}px;
    background: radial-gradient(ellipse at 50% 20%, #e8ecf4 0%, #d0d8e8 50%, #bcc6d8 100%);
    display: flex; align-items: center; justify-content: center;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
    position: relative;
  }
  .phone-shadow {
    filter: drop-shadow(0 40px 80px rgba(15, 23, 42, 0.22))
            drop-shadow(0 12px 32px rgba(15, 23, 42, 0.12));
  }
  .phone {
    width: 520px;
    background: #1a1a1e;
    border-radius: 58px;
    padding: 14px;
    border: 3px solid #3a3a40;
    position: relative;
  }
  .phone::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 58px;
    border: 1.5px solid rgba(255,255,255,0.08);
    pointer-events: none;
  }
  .screen-bezel {
    background: #000;
    border-radius: 46px;
    overflow: hidden;
    position: relative;
  }
  .dynamic-island {
    position: absolute;
    top: 14px;
    left: 50%;
    transform: translateX(-50%);
    width: 126px;
    height: 36px;
    background: #000;
    border-radius: 20px;
    z-index: 10;
    box-shadow: 0 0 0 1px rgba(255,255,255,0.04);
  }
  .screen-content {
    width: 100%;
    height: ${screenH}px;
    overflow: hidden;
    position: relative;
    background: #f8fafc;
  }
  .screen-content img {
    width: 100%;
    height: 100%;
    object-fit: fill;
    display: block;
  }
  .home-indicator {
    position: absolute;
    bottom: 10px;
    left: 50%;
    transform: translateX(-50%);
    width: 140px;
    height: 5px;
    background: rgba(255,255,255,0.35);
    border-radius: 3px;
    z-index: 10;
  }
  .side-btn {
    position: absolute;
    background: #3a3a40;
    border-radius: 2px;
  }
  .btn-power { right: -5px; top: 220px; width: 4px; height: 80px; }
  .btn-vol-up { left: -5px; top: 180px; width: 4px; height: 56px; }
  .btn-vol-down { left: -5px; top: 250px; width: 4px; height: 56px; }
  .btn-silent { left: -5px; top: 130px; width: 4px; height: 36px; }
  .caption {
    position: absolute;
    bottom: 48px;
    left: 50%;
    transform: translateX(-50%);
    font-size: 14px;
    color: rgba(30,41,59,0.45);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    font-weight: 500;
  }
</style>
</head>
<body>
  <div class="phone-shadow">
    <div class="phone">
      <div class="side-btn btn-silent"></div>
      <div class="side-btn btn-vol-up"></div>
      <div class="side-btn btn-vol-down"></div>
      <div class="side-btn btn-power"></div>
      <div class="screen-bezel">
        <div class="dynamic-island"></div>
        <div class="screen-content">
          <img src="${dataUrl}" alt="${label}"/>
        </div>
        <div class="home-indicator"></div>
      </div>
    </div>
  </div>
  <div class="caption">${label} · iPhone</div>
</body>
</html>`;
}

async function toDataUrl(filePath) {
  const buf = await readFile(filePath);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

async function main() {
  await mkdir(join(OUT_DIR, 'desktop'), { recursive: true });
  await mkdir(join(OUT_DIR, 'iphone'), { recursive: true });

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const generated = [];

  for (const shot of SCREENSHOTS) {
    const baseName = shot.file.replace('.png', '');
    const desktopSrc = join(DESKTOP_SRC, shot.file);
    const mobileSrc = join(MOBILE_SRC, shot.file);
    const desktopDataUrl = await toDataUrl(desktopSrc);
    const mobileDataUrl = await toDataUrl(mobileSrc);

    // Desktop wireframe
    {
      const page = await browser.newPage();
      await page.setViewportSize({ width: 2400, height: 1600 });
      await page.setContent(desktopHtml(desktopDataUrl, shot.label, shot.url), { waitUntil: 'load' });
      await page.waitForTimeout(300);
      const outPath = join(OUT_DIR, 'desktop', `${baseName}.png`);
      await page.screenshot({ path: outPath, type: 'png' });
      generated.push(outPath);
      console.log(`✓ desktop/${baseName}.png`);
      await page.close();
    }

    // iPhone wireframe (responsive mobile capture)
    {
      const screenH = Math.round(492 * (IPHONE_SCREEN_H / IPHONE_SCREEN_W));
      const page = await browser.newPage();
      await page.setViewportSize({ width: 1200, height: screenH + 320 });
      await page.setContent(iphoneHtml(mobileDataUrl, shot.label), { waitUntil: 'load' });
      await page.waitForTimeout(300);
      const outPath = join(OUT_DIR, 'iphone', `${baseName}.png`);
      await page.screenshot({ path: outPath, type: 'png' });
      generated.push(outPath);
      console.log(`✓ iphone/${baseName}.png`);
      await page.close();
    }
  }

  await browser.close();

  const manifest = {
    generatedAt: new Date().toISOString(),
    desktopSource: 'docs/portfolio/screenshots',
    mobileSource: 'docs/portfolio/screenshots-mobile',
    outputDir: 'docs/portfolio/wireframes',
    variants: ['desktop', 'iphone'],
    files: generated.map((p) => p.replace(ROOT + '/', '')),
  };
  await writeFile(join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));

  console.log(`\n${generated.length} wireframes saved to docs/portfolio/wireframes/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
