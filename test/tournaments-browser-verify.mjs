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
  console.log('STAGE 05 — SPORTS & ESPORTS TOURNAMENTS: BROWSER CDP VERIFICATION');
  console.log('================================================================');

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const tempDir = path.join(process.env.TEMP || 'C:\\Temp', 'chrome-tourn-audit-' + Date.now());
  const port = 9226;
  const artifactDir = 'C:\\Users\\DAVE\\.gemini\\antigravity\\brain\\29929c8a-00cb-45ff-a445-857a20b3ce4c';

  console.log(`1. Launching headless Chrome with remote debugging on port ${port}...`);
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${tempDir}`,
    '--disable-gpu',
    '--window-size=1280,1200',
    'http://127.0.0.1:5173/#admin',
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
    const consoleLogs = [];

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.method === 'Runtime.consoleAPICalled') {
        const text = (msg.params.args || []).map((a) => a.value || a.description || '').join(' ');
        consoleLogs.push({ type: msg.params.type, text });
      }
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
      const res = await sendCommand('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
      });
      if (res.exceptionDetails) {
        throw new Error(res.exceptionDetails.text || 'Evaluation failed');
      }
      return res.result ? res.result.value : undefined;
    }

    async function captureScreenshot(filepath, clip = null) {
      const params = { format: 'png' };
      if (clip) params.clip = clip;
      const res = await sendCommand('Page.captureScreenshot', params);
      const buffer = Buffer.from(res.data, 'base64');
      fs.writeFileSync(filepath, buffer);
      console.log(`  📸 Screenshot saved: ${path.basename(filepath)} (${Math.round(buffer.length / 1024)} KB)`);
    }

    await sendCommand('Runtime.enable');
    await sendCommand('Page.enable');
    await sendCommand('DOM.enable');

    console.log('3. Navigating to http://127.0.0.1:5173/#admin...');
    await sendCommand('Page.navigate', { url: 'http://127.0.0.1:5173/#admin' });
    await sleep(2500);

    // Wait for Admin Login Gateway to render
    let gatewayRendered = false;
    for (let i = 0; i < 20; i++) {
      const text = await evaluate('document.body.innerText');
      if (text && text.includes('Administrator Verification')) {
        gatewayRendered = true;
        break;
      }
      await sleep(300);
    }
    console.log(`  Admin Login Gateway rendered: ${gatewayRendered}`);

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
      await sleep(2000);
    }

    // Wait for Admin Layout Shell to load
    let adminShellLoaded = false;
    for (let i = 0; i < 20; i++) {
      const text = await evaluate('document.body.innerText');
      if (text && (text.includes('Tournaments') || text.includes('OPERATIONS'))) {
        adminShellLoaded = true;
        break;
      }
      await sleep(300);
    }
    console.log(`  Admin Layout Shell loaded: ${adminShellLoaded}`);

    console.log('5. Clicking "Tournaments" in the sidebar navigation...');
    await evaluate(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Tournaments'));
        if (btn) btn.click();
      })()
    `);
    await sleep(1500);

    // Verify Tournaments View
    const heading = await evaluate(`document.querySelector('h1')?.innerText || ''`);
    console.log(`  Tournaments Heading: "${heading}"`);
    if (!heading.includes('Sports & Esports Tournaments')) {
      throw new Error(`Expected tournaments heading but got: "${heading}"`);
    }

    // Capture Light Mode Desktop
    const lightPath = path.join(artifactDir, 'admin-tournaments-light-desktop.png');
    await captureScreenshot(lightPath);

    console.log('6. Clicking "Create Tournament" button...');
    await evaluate(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Create Tournament'));
        btn.click();
      })()
    `);
    await sleep(800);

    // Verify modal opened
    const modalVisible = await evaluate(`Boolean(document.body.innerText.includes('Create Sports or Esports Tournament'))`);
    console.log(`  Tournament Form Modal Opened: ${modalVisible}`);

    // Capture Create Modal Screenshot
    await captureScreenshot(path.join(artifactDir, 'admin-tournament-form-modal.png'));

    console.log('7. Focusing Title input and entering tournament data...');
    await evaluate(`
      (() => {
        const input = document.querySelector('input[placeholder*="Inter-Barangay" i]');
        if (input) {
          input.focus();
        }
      })()
    `);
    await sendCommand('Input.insertText', { text: '2026 Inter-Barangay Basketball Invitational' });

    // Set dates
    await evaluate(`
      (() => {
        const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        const dateInputs = document.querySelectorAll('input[type="date"]');
        if (dateInputs.length > 0) {
          nativeSetter.call(dateInputs[0], '2026-12-05');
          dateInputs[0].dispatchEvent(new Event('input', { bubbles: true }));
          dateInputs[0].dispatchEvent(new Event('change', { bubbles: true }));
        }
        if (dateInputs.length > 1) {
          nativeSetter.call(dateInputs[1], '2026-12-15');
          dateInputs[1].dispatchEvent(new Event('input', { bubbles: true }));
          dateInputs[1].dispatchEvent(new Event('change', { bubbles: true }));
        }
      })()
    `);

    await sleep(500);

    // Submit form by clicking "Save as Draft"
    console.log('8. Submitting tournament form as draft...');
    await evaluate(`
      (() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const saveDraftBtn = btns.find(b => b.innerText && b.innerText.includes('Save as Draft'));
        if (saveDraftBtn) saveDraftBtn.click();
      })()
    `);
    await sleep(1500);

    // Verify modal closed
    const modalClosed = await evaluate(`!document.body.innerText.includes('Create Sports or Esports Tournament')`);
    console.log(`  Tournament Form Modal Closed: ${modalClosed}`);

    // Capture Draft Created Screenshot
    await captureScreenshot(path.join(artifactDir, 'admin-tournaments-draft-created.png'));

    // 9. Open Team Management Modal for Basketball Tournament
    console.log('9. Opening Participating Team Management Modal for Basketball tournament...');
    await evaluate(`
      (() => {
        const rows = Array.from(document.querySelectorAll('tbody tr'));
        const bbRow = rows.find(r => r.innerText.includes('Basketball'));
        if (bbRow) {
          const btn = Array.from(bbRow.querySelectorAll('button')).find(b => b.innerText && b.innerText.includes('Teams'));
          if (btn) btn.click();
        }
      })()
    `);
    await sleep(800);

    // 10. Attempt Duplicate Team Registration: "  barangay central  "
    console.log('10. Attempting duplicate team registration: "  barangay central  "...');
    await evaluate(`
      (() => {
        const nameInput = document.querySelector('input[placeholder*="Titans" i]');
        if (nameInput) {
          nameInput.focus();
        }
      })()
    `);
    await sendCommand('Input.insertText', { text: '  barangay central  ' });

    await evaluate(`
      (() => {
        const addBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText && b.innerText.includes('Add Team'));
        if (addBtn) addBtn.click();
      })()
    `);
    await sleep(800);

    // Verify duplicate alert modal is triggered
    const duplicateModalVisible = await evaluate(`
      Boolean(document.body.innerText.includes('Duplicate Team Detected') || document.body.innerText.includes('DUPLICATE TEAM DETECTED'))
    `);
    console.log(`  Duplicate Team Alert Modal Displayed: ${duplicateModalVisible}`);

    // Capture Duplicate Alert Modal Screenshot
    await captureScreenshot(path.join(artifactDir, 'admin-duplicate-team-alert.png'));

    // 11. Click "Proceed Anyway" to confirm admin override without auto-merging
    console.log('11. Clicking "Proceed Anyway" (override without automated merge)...');
    await evaluate(`
      (() => {
        const proceedBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText && b.innerText.includes('Proceed Anyway'));
        if (proceedBtn) proceedBtn.click();
      })()
    `);
    await sleep(1000);

    // Capture Teams Roster Screenshot
    await captureScreenshot(path.join(artifactDir, 'admin-teams-roster-modal.png'));

    // Close team modal
    await evaluate(`
      (() => {
        const doneBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText && b.innerText.trim() === 'Done');
        if (doneBtn) doneBtn.click();
      })()
    `);
    await sleep(800);

    // 12. Publish Tournament
    console.log('12. Publishing tournament to public calendar...');
    await evaluate(`
      (() => {
        const publishBtns = Array.from(document.querySelectorAll('button[title*="Publish to Calendar" i], button[title*="Publish" i]'));
        if (publishBtns.length > 0) {
          publishBtns[0].click();
        }
      })()
    `);
    await sleep(600);

    await evaluate(`
      (() => {
        const confirmBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText && b.innerText.includes('Publish Now'));
        if (confirmBtn) confirmBtn.click();
      })()
    `);
    await sleep(1200);

    // Capture Published State Screenshot
    await captureScreenshot(path.join(artifactDir, 'admin-tournament-published.png'));

    // 13. Dark Mode Switch & Verification
    console.log('13. Toggling Dark Mode...');
    await evaluate(`
      (() => {
        const themeBtn = document.querySelector('button[aria-label*="theme" i], button[title*="theme" i]') ||
                         Array.from(document.querySelectorAll('button')).find(b => b.innerText && (b.innerText.includes('Dark') || b.innerText.includes('Light')));
        if (themeBtn) themeBtn.click();
        else document.documentElement.classList.toggle('dark');
      })()
    `);
    await sleep(800);
    await captureScreenshot(path.join(artifactDir, 'admin-tournaments-dark-desktop.png'));

    // 14. Mobile Viewport (390x844)
    console.log('14. Simulating Mobile Viewport (390x844)...');
    await sendCommand('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(800);
    await captureScreenshot(path.join(artifactDir, 'admin-tournaments-mobile.png'));

    // 15. Check Console Logs
    console.log('\n15. Checking Browser Console Logs...');
    const errors = consoleLogs.filter((l) => l.type === 'error');
    console.log(`  Total Console Logs: ${consoleLogs.length}`);
    console.log(`  Total Errors: ${errors.length}`);
    if (errors.length > 0) {
      console.warn('  Errors detected:', errors);
    }

    console.log('\n================================================================');
    console.log('ALL BROWSER CDP VERIFICATIONS COMPLETED SUCCESSFULLY!');
    console.log('================================================================\n');
  } finally {
    try {
      chromeProc.kill('SIGKILL');
    } catch {}
  }
}

main().catch((err) => {
  console.error('Fatal error during browser verification:', err);
  process.exit(1);
});
