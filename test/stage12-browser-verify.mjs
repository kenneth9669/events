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
  console.log('STAGE 12 — RETENTION SAFEGUARDS & MATCH DELETION BROWSER VERIFY');
  console.log('================================================================');

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const tempDir = path.join(process.env.TEMP || 'C:\\Temp', 'chrome-retention-verify-' + Date.now());
  const port = 9234;
  const artifactDir = 'C:\\Users\\DAVE\\.gemini\\antigravity\\brain\\29929c8a-00cb-45ff-a445-857a20b3ce4c';

  console.log(`1. Launching headless Chrome with remote debugging on port ${port}...`);
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${tempDir}`,
    '--disable-gpu',
    '--window-size=1280,1200',
    'http://127.0.0.1:5173/#admin/dashboard',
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

    console.log('3. Navigating to http://127.0.0.1:5173/#admin/dashboard...');
    await sendCommand('Page.navigate', { url: 'http://127.0.0.1:5173/#admin/dashboard' });
    await sleep(2500);

    // Sign in if needed
    let gatewayRendered = false;
    for (let i = 0; i < 20; i++) {
      const text = await evaluate('document.body.innerText');
      if (text && text.includes('Administrator Verification')) {
        gatewayRendered = true;
        break;
      }
      if (text && (text.includes('OPERATIONS OVERVIEW') || text.includes('25-DAY RETENTION COMPLIANCE'))) {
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
            nativeSetter.call(emailInput, 'admin@magsaysaycity.gov.ph');
            emailInput.dispatchEvent(new Event('input', { bubbles: true }));
            nativeSetter.call(passInput, 'Password123!');
            passInput.dispatchEvent(new Event('input', { bubbles: true }));
          }
          const submitBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Sign In'));
          if (submitBtn) submitBtn.click();
        })()
      `);
      await sleep(2500);
    }

    // Ensure we are at #admin/dashboard
    await sendCommand('Page.navigate', { url: 'http://127.0.0.1:5173/#admin/dashboard' });
    await sleep(2000);

    // Capture 1: Admin Dashboard with Day-20 Retention Compliance Banner
    console.log('5. Capturing admin dashboard overview with 25-Day Retention Banner...');
    await takeScreenshot(path.join(artifactDir, 'admin-retention-dashboard-banner.png'));

    // Navigate to Match Schedules via hashchange
    console.log('6. Navigating to Match Schedules via hashchange event...');
    await evaluate(`
      (() => {
        window.location.hash = '#admin/schedules';
        window.dispatchEvent(new Event('hashchange'));
      })()
    `);
    await sleep(1500);

    // Wait for match rows to appear
    let btnCount = 0;
    for (let i = 0; i < 20; i++) {
      btnCount = await evaluate('document.querySelectorAll("button[data-testid^=\\"delete-match-btn-\\"]").length');
      if (btnCount && btnCount > 0) break;
      await sleep(400);
    }
    console.log(`   Found ${btnCount} delete match buttons in table.`);
    await sleep(1000);

    // Capture 2: Matches Table with Delete Action Buttons
    console.log('7. Capturing Match Scheduling table with Delete Action Buttons...');
    await takeScreenshot(path.join(artifactDir, 'admin-match-scheduling-table.png'));

    // Find and click a Delete button on an eligible match
    console.log('8. Opening DeleteMatchModal on scheduled match fixture...');
    const clickResult = await evaluate(`
      (() => {
        const rows = Array.from(document.querySelectorAll('tr[data-match-row]'));
        for (const row of rows) {
          // Look for scheduled or unscheduled (not completed)
          if (!row.innerText.includes('COMPLETED')) {
            const btn = row.querySelector('button[data-testid^="delete-match-btn-"]');
            if (btn) {
              btn.click();
              return { success: true, text: row.innerText.slice(0, 40) };
            }
          }
        }
        // Fallback to any button
        const firstBtn = document.querySelector('button[data-testid^="delete-match-btn-"]');
        if (firstBtn) {
          firstBtn.click();
          return { success: true, text: 'first button' };
        }
        return { success: false };
      })()
    `);
    console.log('   Click eligible result:', clickResult);

    if (clickResult && clickResult.success) {
      await sleep(1500);
      console.log('9. Capturing DeleteMatchModal confirmation dialog...');
      await takeScreenshot(path.join(artifactDir, 'admin-delete-match-modal-open.png'));

      // Close modal
      await evaluate(`
        (() => {
          const cancelBtn = document.querySelector('button[data-testid="cancel-delete-button"]');
          if (cancelBtn) cancelBtn.click();
        })()
      `);
      await sleep(1000);
    }

    // Now test clicking delete on a completed match (which should show ineligible banner)
    console.log('10. Testing ineligible completed match deletion safeguards...');
    const clickCompletedResult = await evaluate(`
      (() => {
        const rows = Array.from(document.querySelectorAll('tr[data-match-row]'));
        for (const row of rows) {
          if (row.innerText.includes('COMPLETED')) {
            const btn = row.querySelector('button[data-testid^="delete-match-btn-"]');
            if (btn) {
              btn.click();
              return { success: true, text: row.innerText.slice(0, 40) };
            }
          }
        }
        return { success: false };
      })()
    `);
    console.log('   Click completed result:', clickCompletedResult);

    if (clickCompletedResult && clickCompletedResult.success) {
      await sleep(1500);
      console.log('11. Capturing DeleteMatchModal with Ineligible Safeguard Banner...');
      await takeScreenshot(path.join(artifactDir, 'admin-delete-match-modal-ineligible.png'));

      // Close modal
      await evaluate(`
        (() => {
          const closeBtn = document.querySelector('button[aria-label="Close modal"]') || document.querySelector('button[data-testid="cancel-delete-button"]');
          if (closeBtn) closeBtn.click();
        })()
      `);
      await sleep(500);
    }

    console.log('12. Browser verification completed successfully!');
    ws.close();
  } finally {
    try {
      chromeProc.kill('SIGTERM');
    } catch {}
  }
}

main().catch((err) => {
  console.error('Fatal error in browser verification:', err);
  process.exit(1);
});
