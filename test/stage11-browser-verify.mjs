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
  console.log('================================================================');
  console.log('STAGE 11 — REPORTS & ANALYTICS ENGINE BROWSER VERIFICATION');
  console.log('================================================================');

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const tempDir = path.join(process.env.TEMP || 'C:\\Temp', 'chrome-reports-verify-' + Date.now());
  const port = 9233;
  const artifactDir = 'C:\\Users\\DAVE\\.gemini\\antigravity\\brain\\29929c8a-00cb-45ff-a445-857a20b3ce4c';

  console.log(`1. Launching headless Chrome with remote debugging on port ${port}...`);
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${tempDir}`,
    '--disable-gpu',
    '--window-size=1280,1200',
    'http://127.0.0.1:5173/#admin/reports',
  ]);

  try {
    let pages = null;
    for (let i = 0; i < 20; i++) {
      await sleep(500);
      try {
        pages = await fetchJson(`http://127.0.0.1:${port}/json`);
        if (pages && pages.length > 0) break;
      } catch {}
    }

    if (!pages || pages.length === 0) {
      throw new Error('Chrome remote debugging did not respond within 10 seconds');
    }

    const targetPage = pages.find((p) => p.url.includes('5173') || p.type === 'page');
    if (!targetPage || !targetPage.webSocketDebuggerUrl) {
      throw new Error('Could not find active page target in Chrome');
    }

    console.log(`2. Connecting to Chrome DevTools WebSocket: ${targetPage.title || 'page'}...`);
    const ws = new WebSocket(targetPage.webSocketDebuggerUrl);

    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = reject;
    });

    let msgId = 1;
    const pending = new Map();

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    };

    function sendCommand(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    async function evaluate(expression) {
      const result = await sendCommand('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (result.exceptionDetails) {
        throw new Error('Eval failed: ' + JSON.stringify(result.exceptionDetails));
      }
      return result.result?.value;
    }

    async function takeScreenshot(filePath) {
      const screenshot = await sendCommand('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(filePath, Buffer.from(screenshot.data, 'base64'));
      console.log(`  📸 Saved screenshot: ${path.basename(filePath)}`);
    }

    await sendCommand('Page.enable');
    await sendCommand('DOM.enable');
    await sendCommand('Runtime.enable');

    console.log('3. Navigating to http://127.0.0.1:5173/#admin/reports...');
    await sendCommand('Page.navigate', { url: 'http://127.0.0.1:5173/#admin/reports' });
    await sleep(2500);

    // Sign in if needed
    let gatewayRendered = false;
    for (let i = 0; i < 20; i++) {
      const text = await evaluate('document.body.innerText');
      if (text && text.includes('Administrator Verification')) {
        gatewayRendered = true;
        break;
      }
      if (text && (text.includes('Reports & Analytics') || text.includes('OPERATIONS'))) {
        break;
      }
      await sleep(300);
    }

    if (gatewayRendered) {
      console.log('4. Entering administrator credentials & signing in...');
      await evaluate(`
        (() => {
          const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
          const emailInput = document.querySelector('input[type="email"]');
          const passInput = document.querySelector('input[type="password"]');
          if (emailInput && passInput) {
            nativeSetter.call(emailInput, 'admin@magsaysay.gov.ph');
            emailInput.dispatchEvent(new Event('input', { bubbles: true }));
            nativeSetter.call(passInput, 'AdminPass123!Secure');
            passInput.dispatchEvent(new Event('input', { bubbles: true }));
          }
        })()
      `);
      await sleep(500);
      await evaluate(`
        (() => {
          const submitBtn = document.querySelector('button[type="submit"]');
          if (submitBtn) submitBtn.click();
        })()
      `);
      await sleep(2500);
    }

    // Ensure we are at #admin/reports
    await sendCommand('Page.navigate', { url: 'http://127.0.0.1:5173/#admin/reports' });
    await sleep(2000);

    // 1. Capture Executive Overview (Desktop Light)
    console.log('5. Capturing Reports Executive Overview (Desktop Light)...');
    await takeScreenshot(path.join(artifactDir, 'admin-reports-overview-light-desktop.png'));

    // 2. Switch to Community Events Report
    console.log('6. Switching to Community Events Report tab...');
    await evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const evBtn = buttons.find(b => b.textContent && b.textContent.includes('Community Events'));
        if (evBtn) evBtn.click();
      })()
    `);
    await sleep(1500);
    await takeScreenshot(path.join(artifactDir, 'admin-reports-events-desktop.png'));

    // 3. Switch to Tournament Activity Report
    console.log('7. Switching to Tournament Activity Report tab...');
    await evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const tournBtn = buttons.find(b => b.textContent && b.textContent.includes('Tournament Activity'));
        if (tournBtn) tournBtn.click();
      })()
    `);
    await sleep(1500);
    await takeScreenshot(path.join(artifactDir, 'admin-reports-tournaments-desktop.png'));

    // 4. Switch to Match Results Report
    console.log('8. Switching to Match Results Report tab...');
    await evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const matchBtn = buttons.find(b => b.textContent && b.textContent.includes('Match Results'));
        if (matchBtn) matchBtn.click();
      })()
    `);
    await sleep(1500);
    await takeScreenshot(path.join(artifactDir, 'admin-reports-matches-desktop.png'));

    // 5. Switch to Standings & Performance
    console.log('9. Switching to Standings & Performance Report tab...');
    await evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const stdBtn = buttons.find(b => b.textContent && b.textContent.includes('Standings & Performance'));
        if (stdBtn) stdBtn.click();
      })()
    `);
    await sleep(1500);
    await takeScreenshot(path.join(artifactDir, 'admin-reports-standings-desktop.png'));

    // 6. Switch back to overview and toggle Dark Theme
    console.log('10. Switching to Dark Theme...');
    await evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const ovBtn = buttons.find(b => b.textContent && b.textContent.includes('Executive Overview'));
        if (ovBtn) ovBtn.click();
      })()
    `);
    await sleep(500);
    await evaluate(`
      (() => {
        const themeBtn = document.querySelector('button[aria-label*="theme" i]') || document.querySelector('button[title*="theme" i]');
        if (themeBtn) {
          themeBtn.click();
        } else {
          document.documentElement.classList.toggle('dark');
        }
      })()
    `);
    await sleep(1200);
    await takeScreenshot(path.join(artifactDir, 'admin-reports-overview-dark-desktop.png'));

    // 7. Emulate Mobile Viewport
    console.log('11. Emulating mobile viewport (390x844)...');
    await sendCommand('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(1000);
    await takeScreenshot(path.join(artifactDir, 'admin-reports-overview-mobile.png'));

    console.log('================================================================');
    console.log('STAGE 11 BROWSER VERIFICATION COMPLETE — ALL SCREENSHOTS SAVED!');
    console.log('================================================================');
  } finally {
    try {
      chromeProc.kill('SIGKILL');
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((err) => {
  console.error('Fatal verification error:', err);
  process.exit(1);
});
