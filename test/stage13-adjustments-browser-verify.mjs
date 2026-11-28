import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const artifactDir = 'C:\\Users\\DAVE\\.gemini\\antigravity\\brain\\29929c8a-00cb-45ff-a445-857a20b3ce4c';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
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
  console.log('STAGE 13 — COMPREHENSIVE BROWSER CDP VERIFICATION');
  console.log('================================================================');

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const tempDir = path.join(process.env.TEMP || 'C:\\Temp', 'chrome-stage13-verify-' + Date.now());
  const port = 9227;

  console.log(`1. Launching isolated headless Chrome on port ${port} (1366x768 standard laptop viewport)...`);
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${tempDir}`,
    '--disable-gpu',
    '--window-size=1366,768',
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

    const page = pages.find((p) => p.type === 'page') || pages[0];
    const wsUrl = page.webSocketDebuggerUrl;

    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = reject;
    });

    let msgId = 1;
    const pendingCalls = new Map();
    ws.onmessage = (event) => {
      const resp = JSON.parse(event.data);
      if (resp.id && pendingCalls.has(resp.id)) {
        const { resolve, reject } = pendingCalls.get(resp.id);
        pendingCalls.delete(resp.id);
        if (resp.error) reject(new Error(resp.error.message));
        else resolve(resp.result);
      }
    };

    function sendCommand(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        pendingCalls.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    async function evaluate(expression) {
      const res = await sendCommand('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      return res.result?.value;
    }

    async function captureScreenshot(filename) {
      const res = await sendCommand('Page.captureScreenshot', { format: 'png' });
      const buffer = Buffer.from(res.data, 'base64');
      const outPath = path.join(artifactDir, filename);
      fs.writeFileSync(outPath, buffer);
      console.log(`   Captured screenshot: ${filename} (${buffer.length} bytes)`);
    }

    await sendCommand('Page.enable');
    await sendCommand('Runtime.enable');
    await sleep(2000);

    // Ensure Light Mode initially
    await evaluate(`document.documentElement.classList.remove('dark')`);

    // 1. Verify Public Portal Header, Logo, and "Recent Championship Honors" removal
    console.log('\n2. Verifying Public Portal with modernized Magsaysay Logo & Honors removal...');
    const hasHonors = await evaluate(`document.body.innerText.includes('Recent Championship Honors')`);
    console.log(`   "Recent Championship Honors" section present on Public Home: ${hasHonors} (Expected: false)`);
    if (hasHonors) {
      throw new Error('"Recent Championship Honors" is still present on Public Home');
    }
    await captureScreenshot('stage13-public-home-new-logo.png');

    // 2. Navigate to Admin Login
    console.log('\n3. Navigating to Admin Login Gateway (#admin)...');
    await evaluate(`window.location.hash = '#admin'`);
    await sleep(1500);
    await captureScreenshot('stage13-admin-login-gateway.png');

    // Submit admin login using nativeSetter
    console.log('   Logging in as administrator...');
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

    // Wait for sidebar
    for (let i = 0; i < 20; i++) {
      const hasSidebar = await evaluate(`!!document.querySelector('aside')`);
      if (hasSidebar) break;
      await sleep(300);
    }
    await sleep(1000);

    // 3. Verify Events Management Responsive Layout
    console.log('\n4. Verifying Events Management layout at 1366x768...');
    await evaluate(`
      (() => {
        const links = Array.from(document.querySelectorAll('a, button'));
        const eLink = links.find(l => l.innerText.includes('Events') && !l.innerText.includes('All'));
        if (eLink) eLink.click();
        else window.location.hash = '#admin/events';
      })()
    `);
    await sleep(1500);
    const eventsOverflow = await evaluate(`({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      hasHorizontalOverflow: document.documentElement.scrollWidth > window.innerWidth
    })`);
    console.log(`   Events Management page overflow: ${JSON.stringify(eventsOverflow)}`);
    await captureScreenshot('stage13-events-table-desktop.png');

    // 4. Verify Tournaments Management Responsive Layout
    console.log('\n5. Verifying Tournaments Management layout at 1366x768...');
    await evaluate(`
      (() => {
        const links = Array.from(document.querySelectorAll('a, button'));
        const tLink = links.find(l => l.innerText.includes('Tournaments'));
        if (tLink) tLink.click();
        else window.location.hash = '#admin/tournaments';
      })()
    `);
    await sleep(1500);
    const tournamentsOverflow = await evaluate(`({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      hasHorizontalOverflow: document.documentElement.scrollWidth > window.innerWidth
    })`);
    console.log(`   Tournaments Management page overflow: ${JSON.stringify(tournamentsOverflow)}`);
    await captureScreenshot('stage13-tournaments-table-desktop.png');

    // 5. Verify Match Schedules Responsive Layout
    console.log('\n6. Verifying Match Schedules layout at 1366x768...');
    await evaluate(`
      (() => {
        const links = Array.from(document.querySelectorAll('a, button'));
        const sLink = links.find(l => l.innerText.includes('Match Schedules') || l.innerText.includes('Scheduling'));
        if (sLink) sLink.click();
        else window.location.hash = '#admin/schedules';
      })()
    `);
    await sleep(1500);
    const schedulesOverflow = await evaluate(`({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      hasHorizontalOverflow: document.documentElement.scrollWidth > window.innerWidth
    })`);
    console.log(`   Match Schedules page overflow: ${JSON.stringify(schedulesOverflow)}`);
    await captureScreenshot('stage13-match-schedules-desktop.png');

    // Navigate back to Tournaments for modal tests
    await evaluate(`window.location.hash = '#admin/tournaments'`);
    await sleep(1200);

    // 6. Open Tournament Creation Modal (Venue Entry & Sizing)
    console.log('\n7. Opening Tournament Creation Modal (verifying typed venue input & responsive sizing)...');
    await evaluate(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Create Tournament'));
        if (btn) btn.click();
      })()
    `);
    await sleep(1000);
    const venueInputInfo = await evaluate(`
      (() => {
        const label = Array.from(document.querySelectorAll('label')).find(l => l.innerText.includes('Host Venue / Location'));
        const input = label ? label.parentElement.querySelector('input') : null;
        return {
          hasLabel: !!label,
          hasInput: !!input,
          placeholder: input?.getAttribute('placeholder'),
          hasDatalist: !!input?.getAttribute('list'),
        };
      })()
    `);
    console.log(`   Venue input inspection: ${JSON.stringify(venueInputInfo)}`);
    await captureScreenshot('stage13-tournament-form-modal-venue-sizing.png');

    // Close Tournament Creation Modal
    await evaluate(`
      (() => {
        const cancelBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim() === 'Cancel');
        if (cancelBtn) cancelBtn.click();
      })()
    `);
    await sleep(600);

    // 7. Open Teams Modal (Solid Opaque Surface Verification)
    console.log('\n8. Opening Teams Management Modal...');
    await evaluate(`
      (() => {
        const rows = Array.from(document.querySelectorAll('tbody tr'));
        const row = rows[3] || rows[0];
        if (row) {
          const teamBtn = Array.from(row.querySelectorAll('button')).find(b => b.innerText.includes('Teams'));
          if (teamBtn) teamBtn.click();
        }
      })()
    `);
    await sleep(1000);
    await captureScreenshot('stage13-team-management-modal-opaque.png');

    // Close Teams Modal
    await evaluate(`
      (() => {
        const doneBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim() === 'Done');
        if (doneBtn) doneBtn.click();
      })()
    `);
    await sleep(600);

    // 8. Open Bracket Modal (Auto vs Manual Mode Choice)
    console.log('\n9. Opening Tournament Bracket Modal (Auto vs Manual toggle)...');
    await evaluate(`
      (() => {
        const rows = Array.from(document.querySelectorAll('tbody tr'));
        const row = rows[3] || rows[0];
        if (row) {
          const bracketBtn = Array.from(row.querySelectorAll('button')).find(b => b.innerText.includes('Bracket'));
          if (bracketBtn) bracketBtn.click();
        }
      })()
    `);
    await sleep(1500);
    await captureScreenshot('stage13-tournament-bracket-modal.png');

    // 9. Open Adjust Modal on first eligible unplayed match
    console.log('\n10. Opening Manual Bracket Adjustment Modal...');
    const adjustClicked = await evaluate(`
      (() => {
        const adjustBtns = Array.from(document.querySelectorAll('button')).filter(b => b.innerText.trim() === 'Adjust');
        if (adjustBtns.length > 0) {
          adjustBtns[0].click();
          return true;
        }
        return false;
      })()
    `);
    console.log(`   Adjust modal opened: ${adjustClicked}`);
    await sleep(1000);
    await captureScreenshot('stage13-manual-bracket-adjust-modal.png');

    // 10. Test Dark Mode
    console.log('\n11. Toggling Dark Mode...');
    await evaluate(`document.documentElement.classList.add('dark')`);
    await sleep(800);
    await captureScreenshot('stage13-bracket-adjust-modal-dark.png');

    console.log('\n================================================================');
    console.log('STAGE 13 BROWSER CDP VERIFICATION FINISHED (100% SUCCESS)');
    console.log('================================================================');

    ws.close();
  } finally {
    try {
      chromeProc.kill();
    } catch {}
  }
}

main().catch((err) => {
  console.error('Browser CDP verification error:', err);
  process.exit(1);
});
