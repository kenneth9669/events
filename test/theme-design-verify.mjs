import { spawn } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

async function main() {
  console.log('--- SWISS GRID & SCORECARD: THEME & DESIGN SYSTEM AUDIT ---');

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const tempDir = path.join(process.env.TEMP || 'C:\\Temp', 'chrome-theme-audit-' + Date.now());
  const port = 9223;

  console.log(`1. Launching isolated headless Chrome with remote debugging on port ${port}...`);
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${tempDir}`,
    '--disable-gpu',
    '--window-size=1280,1200',
    'http://127.0.0.1:5173',
  ]);

  try {
    let pages = null;
    for (let i = 0; i < 20; i++) {
      await sleep(500);
      try {
        pages = await fetchJson(`http://127.0.0.1:${port}/json`);
        if (pages && pages.length > 0) break;
      } catch {
        // wait
      }
    }

    if (!pages || pages.length === 0) {
      throw new Error('Chrome remote debugging did not respond within 10 seconds');
    }

    const targetPage = pages.find((p) => p.url.includes('5173') || p.type === 'page');
    if (!targetPage || !targetPage.webSocketDebuggerUrl) {
      throw new Error('Could not find active calendar page target in Chrome');
    }

    console.log(`2. Connecting to WebSocket target: ${targetPage.title}`);
    const ws = new WebSocket(targetPage.webSocketDebuggerUrl);

    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = reject;
    });

    let msgId = 1;
    const pendingCalls = new Map();
    const consoleLogs = [];

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && pendingCalls.has(msg.id)) {
        const { resolve, reject } = pendingCalls.get(msg.id);
        pendingCalls.delete(msg.id);
        if (msg.error) reject(msg.error);
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        const text = msg.params.args.map((a) => a.value || a.description || '').join(' ');
        consoleLogs.push({ type: msg.params.type, text });
      }
    };

    function sendCommand(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        pendingCalls.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    await sendCommand('Runtime.enable');
    await sendCommand('Page.enable');

    async function evaluate(expression) {
      const res = await sendCommand('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      return res.result?.value;
    }

    async function captureScreenshot(filename) {
      const { data } = await sendCommand('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(filename, Buffer.from(data, 'base64'));
      console.log(`   Captured screenshot: ${filename} (${fs.statSync(filename).size} bytes)`);
    }

    // Wait for hydration
    console.log('3. Waiting for UI hydration...');
    for (let i = 0; i < 20; i++) {
      const text = await evaluate('document.body.innerText');
      if (text && text.includes('Public Events & Tournaments Calendar')) break;
      await sleep(300);
    }

    // VERIFY 1: Default Light Mode
    const isDarkInitially = await evaluate('document.documentElement.classList.contains("dark")');
    console.log(`4. Initial Theme: ${isDarkInitially ? 'DARK' : 'LIGHT (Default: Verified)'}`);
    if (isDarkInitially) throw new Error('First-visit default should be Light mode!');

    await captureScreenshot('swiss-grid-light-desktop.png');

    // Switch to Mobile Viewport for Light Mode Mobile
    console.log('5. Testing Light Mode mobile viewport (375x812)...');
    await sendCommand('Emulation.setDeviceMetricsOverride', {
      width: 375,
      height: 812,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(300);
    await captureScreenshot('swiss-grid-light-mobile.png');

    // Reset Viewport to Desktop
    await sendCommand('Emulation.clearDeviceMetricsOverride');
    await sleep(200);

    // VERIFY 2: Toggle to Dark Mode
    console.log('6. Toggling theme to Dark Mode...');
    await evaluate(`
      (() => {
        const btn = document.querySelector('button[aria-label*="visual theme"]');
        if (btn) btn.click();
      })()
    `);
    await sleep(300);

    const isDarkAfterToggle = await evaluate('document.documentElement.classList.contains("dark")');
    console.log(`   Dark Mode Active: ${isDarkAfterToggle ? 'YES (Verified)' : 'FAILED'}`);
    if (!isDarkAfterToggle) throw new Error('Theme toggle failed to add "dark" class');

    await captureScreenshot('swiss-grid-dark-desktop.png');

    // Test Dark Mode Mobile
    console.log('7. Testing Dark Mode mobile viewport (375x812)...');
    await sendCommand('Emulation.setDeviceMetricsOverride', {
      width: 375,
      height: 812,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(300);
    await captureScreenshot('swiss-grid-dark-mobile.png');

    // Reset Viewport to Desktop
    await sendCommand('Emulation.clearDeviceMetricsOverride');
    await sleep(200);

    // VERIFY 3: Detail Modal in Dark Mode
    console.log('8. Testing Detail Modal rendering in Dark Mode...');
    await evaluate(`
      (() => {
        const elements = Array.from(document.querySelectorAll('button, div[class*="cursor-pointer"]'));
        const entryBtn = elements.find(b =>
          b.innerText.includes('Agro-Industrial') ||
          b.innerText.includes('Basketball') ||
          b.innerText.includes('Mobile Legends')
        );
        if (entryBtn) entryBtn.click();
      })()
    `);
    await sleep(600);

    const modalOpen = await evaluate(`
      (() => {
        const closeBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Close Details') || b.innerText.trim() === 'Close');
        return !!closeBtn;
      })()
    `);
    console.log(`   Modal opened in Dark Mode: ${modalOpen ? 'YES (Verified)' : 'FAILED'}`);
    if (!modalOpen) throw new Error('Detail modal failed to open upon clicking event entry in Dark Mode');
    await captureScreenshot('swiss-grid-dark-modal.png');

    // Close Modal
    await evaluate(`
      (() => {
        const closeBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Close Details') || b.innerText.trim() === 'Close');
        if (closeBtn) closeBtn.click();
      })()
    `);
    await sleep(300);

    // VERIFY 4: Theme Persistence across Reload
    console.log('9. Testing Dark Mode persistence across page reload...');
    const storedTheme = await evaluate('localStorage.getItem("magsaysay_theme")');
    console.log(`   localStorage "magsaysay_theme": "${storedTheme}"`);
    if (storedTheme !== 'dark') throw new Error('Theme not persisted to localStorage!');

    console.log('   Reloading page to test anti-flash initialization...');
    await sendCommand('Page.reload');
    await sleep(800);

    const isDarkAfterReload = await evaluate('document.documentElement.classList.contains("dark")');
    console.log(`   Dark Mode maintained after reload: ${isDarkAfterReload ? 'YES (Verified)' : 'FAILED'}`);
    if (!isDarkAfterReload) throw new Error('Theme did not persist after page reload!');

    // Toggle back to Light mode
    console.log('10. Switching back to Light Mode & verifying persistence...');
    await evaluate(`
      (() => {
        const btn = document.querySelector('button[aria-label*="visual theme"]');
        if (btn) btn.click();
      })()
    `);
    await sleep(300);

    const storedThemeLight = await evaluate('localStorage.getItem("magsaysay_theme")');
    console.log(`   localStorage after switch: "${storedThemeLight}"`);
    if (storedThemeLight !== 'light') throw new Error('Light mode not persisted to localStorage!');

    // Check Console Errors
    const errorLogs = consoleLogs.filter((l) => l.type === 'error');
    console.log(`11. Console Error Check: ${errorLogs.length} errors.`);
    if (errorLogs.length > 0) {
      console.error('   Errors:', errorLogs);
    } else {
      console.log('   [PASS] Zero browser console errors during theme verification.');
    }

    ws.close();
    console.log('--- SWISS GRID & SCORECARD THEME VERIFICATION PASSED ---');
  } finally {
    try {
      chromeProc.kill('SIGKILL');
    } catch {
      // ignore
    }
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

main().catch((err) => {
  console.error('Theme audit failed:', err);
  process.exit(1);
});
