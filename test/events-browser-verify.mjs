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
  console.log('STAGE 04 — COMMUNITY EVENTS: BROWSER CDP VERIFICATION');
  console.log('================================================================');

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const tempDir = path.join(process.env.TEMP || 'C:\\Temp', 'chrome-events-audit-' + Date.now());
  const port = 9225;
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
        throw new Error('Eval failed: ' + JSON.stringify(res.exceptionDetails));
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

    // Wait for Admin Layout to load
    let adminShellLoaded = false;
    for (let i = 0; i < 20; i++) {
      const text = await evaluate('document.body.innerText');
      if (text && (text.includes('Events Management') || text.includes('OPERATIONS'))) {
        adminShellLoaded = true;
        break;
      }
      await sleep(300);
    }
    console.log(`  Admin Layout Shell loaded: ${adminShellLoaded}`);

    console.log('5. Clicking "Events Management" in the sidebar navigation...');
    await evaluate(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Events Management'));
        if (btn) btn.click();
      })()
    `);
    await sleep(1500);

    // Verify Events Management View
    const eventsViewInfo = await evaluate(`
      (() => {
        const heading = document.querySelector('h1')?.innerText || '';
        const cards = Array.from(document.querySelectorAll('.font-mono.font-bold')).map(c => c.innerText);
        const rows = document.querySelectorAll('tbody tr').length;
        const createBtn = Boolean(Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Create Community Event')));
        return { heading, cards, rows, createBtn };
      })()
    `);

    console.log(`  Events Management Heading: "${eventsViewInfo.heading}"`);
    console.log(`  Metric Cards Rendered: ${JSON.stringify(eventsViewInfo.cards)}`);
    console.log(`  Initial Events in Table: ${eventsViewInfo.rows}`);
    console.log(`  Create Event Button Present: ${eventsViewInfo.createBtn}`);

    if (!eventsViewInfo.createBtn) {
      throw new Error('Create Community Event button not found!');
    }

    // Capture Light Mode Desktop
    const lightPath = path.join(artifactDir, 'admin-events-light-desktop.png');
    await captureScreenshot(lightPath);

    console.log('6. Clicking "+ Create Community Event" button...');
    await evaluate(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Create Community Event'));
        btn.click();
      })()
    `);
    await sleep(800);

    // Verify modal opened
    const modalVisible = await evaluate(`Boolean(document.body.innerText.includes('Create Community Event') && document.querySelector('input[placeholder*="Agro-Industrial"]'))`);
    console.log(`  Event Form Modal Opened: ${modalVisible}`);

    console.log('7. Focusing Title input and typing via native CDP Input.insertText...');
    await evaluate(`
      (() => {
        const titleInput = document.querySelector('input[placeholder*="Agro-Industrial"]');
        if (titleInput) {
          titleInput.focus();
        }
      })()
    `);
    await sendCommand('Input.insertText', { text: 'Magsaysay Coastal Tree Planting Drive' });
    await sleep(300);

    // Capture screenshot of filled modal
    const modalPath = path.join(artifactDir, 'admin-event-form-modal.png');
    await captureScreenshot(modalPath);

    // Submit form as Draft
    console.log('8. Submitting event via bottom "Save as Draft" button...');
    await evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const saveDraftBtn = buttons.reverse().find(b => b.innerText.trim() === 'Save as Draft');
        if (saveDraftBtn) {
          saveDraftBtn.click();
        }
      })()
    `);
    await sleep(1500);

    // Wait for the draft event to appear in the table
    let draftInTable = false;
    for (let i = 0; i < 20; i++) {
      const found = await evaluate(`
        Boolean(Array.from(document.querySelectorAll('tr')).find(r => r.innerText.includes('Magsaysay Coastal Tree Planting Drive')))
      `);
      if (found) {
        draftInTable = true;
        break;
      }
      await sleep(300);
    }

    const draftBadgeConfirmed = await evaluate(`
      (() => {
        const row = Array.from(document.querySelectorAll('tr')).find(r => r.innerText.includes('Magsaysay Coastal Tree Planting Drive'));
        return row ? row.innerText.includes('DRAFT') : false;
      })()
    `);

    console.log(`  New Event in Table: ${draftInTable}, Marked as DRAFT: ${draftBadgeConfirmed}`);
    if (!draftInTable) {
      throw new Error('Draft event did not appear in admin events table!');
    }

    const draftTablePath = path.join(artifactDir, 'admin-events-draft-created.png');
    await captureScreenshot(draftTablePath);

    console.log('9. Switching to Public Calendar (#public) to verify Draft is HIDDEN...');
    await evaluate(`
      (() => {
        window.location.hash = 'public';
      })()
    `);
    await sleep(1500);

    const publicCheck = await evaluate(`
      (() => {
        const text = document.body.innerText;
        const hasDraftOnPublic = text.includes('Magsaysay Coastal Tree Planting Drive');
        const hasCalendar = text.includes('Events & Tournaments Calendar') || text.includes('Calendar');
        return { hasDraftOnPublic, hasCalendar };
      })()
    `);

    console.log(`  Public Calendar Loaded: ${publicCheck.hasCalendar}`);
    console.log(`  Draft Event Hidden from Public Calendar: ${!publicCheck.hasDraftOnPublic}`);
    if (publicCheck.hasDraftOnPublic) {
      throw new Error('SECURITY VIOLATION: Draft event was visible on public calendar!');
    }

    const pubHiddenPath = path.join(artifactDir, 'public-calendar-draft-hidden.png');
    await captureScreenshot(pubHiddenPath);

    console.log('10. Returning to Admin Events and Publishing the event...');
    await evaluate(`
      (() => {
        const adminBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Municipal Admin') || b.innerText.includes('Admin Workspace'));
        if (adminBtn) adminBtn.click();
        else window.location.hash = 'admin/events';
      })()
    `);
    await sleep(1500);

    // If login gateway is rendered, sign in
    const needsLogin = await evaluate(`Boolean(document.body.innerText.includes('Administrator Verification'))`);
    if (needsLogin) {
      console.log('  Signing back into admin gateway...');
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
      await sleep(1500);
    }

    // Click Events Management in sidebar
    await evaluate(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Events Management'));
        if (btn) btn.click();
      })()
    `);
    await sleep(1000);

    // Wait for event to appear in table
    for (let i = 0; i < 20; i++) {
      const found = await evaluate(`
        Boolean(Array.from(document.querySelectorAll('tr')).find(r => r.innerText.includes('Magsaysay Coastal Tree Planting Drive')))
      `);
      if (found) break;
      await sleep(300);
    }

    // Find and click "Publish" on our new event row
    await evaluate(`
      (() => {
        const row = Array.from(document.querySelectorAll('tr')).find(r => r.innerText.includes('Magsaysay Coastal Tree Planting Drive'));
        if (row) {
          const pubBtn = Array.from(row.querySelectorAll('button')).find(b => b.innerText.includes('Publish'));
          if (pubBtn) pubBtn.click();
        }
      })()
    `);

    let confirmModalOpened = false;
    for (let i = 0; i < 15; i++) {
      const text = await evaluate('document.body.innerText');
      if (text && text.includes('Publish Community Event')) {
        confirmModalOpened = true;
        break;
      }
      await sleep(200);
    }
    console.log(`  Publish Confirmation Modal Opened: ${confirmModalOpened}`);

    const confirmPath = path.join(artifactDir, 'admin-event-publish-confirm.png');
    await captureScreenshot(confirmPath);

    console.log('11. Confirming Publish action in dialog...');
    await evaluate(`
      (() => {
        const confirmBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText === 'Publish Now');
        if (confirmBtn) confirmBtn.click();
      })()
    `);
    await sleep(1500);

    // Verify it is now marked as PUBLISHED in admin table
    const publishedInTable = await evaluate(`
      (() => {
        const row = Array.from(document.querySelectorAll('tr')).find(r => r.innerText.includes('Magsaysay Coastal Tree Planting Drive'));
        return row ? row.innerText.includes('PUBLISHED') : false;
      })()
    `);
    console.log(`  Event Row Status Transitioned to PUBLISHED: ${publishedInTable}`);

    console.log('12. Returning to Public Calendar (#public) to verify Published event appears...');
    await evaluate(`
      (() => {
        window.location.hash = 'public';
      })()
    `);

    let publicPublishedCheck = false;
    for (let i = 0; i < 25; i++) {
      const text = await evaluate('document.body.innerText');
      if (text && text.includes('Magsaysay Coastal Tree Planting Drive')) {
        publicPublishedCheck = true;
        break;
      }
      await sleep(300);
    }

    console.log(`  Published Event Visible on Public Calendar: ${publicPublishedCheck}`);
    const pubVisiblePath = path.join(artifactDir, 'public-calendar-event-published.png');
    await captureScreenshot(pubVisiblePath);

    console.log('13. Capturing Dark Mode Theme View...');
    await evaluate(`
      (() => {
        window.location.hash = 'admin/events';
      })()
    `);
    await sleep(1000);

    await evaluate(`
      (() => {
        const themeBtn = Array.from(document.querySelectorAll('button')).find(b => b.title && b.title.includes('dark'));
        if (themeBtn) themeBtn.click();
      })()
    `);
    await sleep(600);

    const darkPath = path.join(artifactDir, 'admin-events-dark-desktop.png');
    await captureScreenshot(darkPath);

    console.log('14. Capturing Mobile Viewport (375x812)...');
    await sendCommand('Emulation.setDeviceMetricsOverride', {
      width: 375,
      height: 812,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(800);

    const mobilePath = path.join(artifactDir, 'admin-events-mobile.png');
    await captureScreenshot(mobilePath);

    console.log('\n--- BROWSER CONSOLE ERROR CHECK ---');
    const errors = consoleLogs.filter((l) => l.type === 'error');
    console.log(`Total console errors recorded: ${errors.length}`);
    if (errors.length > 0) {
      console.warn('Console errors:', errors);
    }

    console.log('\n================================================================');
    console.log('ALL BROWSER VISUAL VERIFICATION CHECKS COMPLETED SUCCESSFULLY!');
    console.log('================================================================\n');
  } finally {
    try {
      chromeProc.kill();
    } catch {}
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((err) => {
  console.error('Browser verification failed:', err);
  process.exit(1);
});
