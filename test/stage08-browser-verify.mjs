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
  console.log('STAGE 08 — RESULTS, SCOREKEEPING & STANDINGS BROWSER VERIFICATION');
  console.log('================================================================');

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const tempDir = path.join(process.env.TEMP || 'C:\\Temp', 'chrome-score-verify-' + Date.now());
  const port = 9231;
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

    console.log('3. Navigating to http://127.0.0.1:5173/#admin...');
    await sendCommand('Page.navigate', { url: 'http://127.0.0.1:5173/#admin' });
    await sleep(2500);

    // Sign in if needed
    let gatewayRendered = false;
    for (let i = 0; i < 20; i++) {
      const text = await evaluate('document.body.innerText');
      if (text && text.includes('Administrator Verification')) {
        gatewayRendered = true;
        break;
      }
      if (text && (text.includes('Match Schedules') || text.includes('Tournaments') || text.includes('OPERATIONS'))) {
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
      await sleep(2000);
    }

    // 5. Navigate to Match Schedules tab
    console.log('5. Navigating to "Match Schedules" view...');
    await evaluate(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Match Schedules'));
        if (btn) btn.click();
      })()
    `);
    await sleep(1500);

    // Capture Match Schedules with Score buttons
    await takeScreenshot(path.join(artifactDir, 'admin-scorekeeping-light-desktop.png'));

    // 6. Click "Score" button to open RecordMatchResultModal
    console.log('6. Clicking "Score" button to open RecordMatchResultModal...');
    const openedScoreModal = await evaluate(`
      (() => {
        const scoreBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim() === 'Score' || b.innerText.includes('Score'));
        if (scoreBtn) {
          scoreBtn.click();
          return true;
        }
        return false;
      })()
    `);
    console.log(`  Modal opened status: ${openedScoreModal}`);
    await sleep(1000);

    await takeScreenshot(path.join(artifactDir, 'admin-record-score-modal.png'));

    // Close modal
    await evaluate(`
      (() => {
        const closeBtn = document.querySelector('button[aria-label="Close"]') || Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Cancel') || b.innerText.includes('Close'));
        if (closeBtn) closeBtn.click();
      })()
    `);
    await sleep(800);

    // 7. Navigate to Tournaments tab
    console.log('7. Navigating to "Tournaments" view...');
    await evaluate(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Tournaments') && !b.innerText.includes('Brackets'));
        if (btn) btn.click();
      })()
    `);
    await sleep(1500);

    // 8. Click "Standings" button on Round Robin / League tournament
    console.log('8. Clicking "Standings" button to open TournamentStandingsModal...');
    const openedStandings = await evaluate(`
      (() => {
        const standingsBtn = document.querySelector('button[title*="Standings"]') || Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Standings'));
        if (standingsBtn) {
          standingsBtn.click();
          return true;
        }
        return false;
      })()
    `);
    console.log(`  Standings opened status: ${openedStandings}`);
    await sleep(1200);

    await takeScreenshot(path.join(artifactDir, 'admin-standings-modal.png'));

    // 9. Switch theme to Dark
    console.log('9. Switching to dark theme...');
    await evaluate(`
      (() => {
        document.documentElement.classList.add('dark');
      })()
    `);
    await sleep(800);
    await takeScreenshot(path.join(artifactDir, 'admin-standings-dark-desktop.png'));

    // 10. Switch to Mobile Viewport (390 x 844)
    console.log('10. Emulating mobile viewport (390x844)...');
    await sendCommand('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(1000);
    await takeScreenshot(path.join(artifactDir, 'admin-standings-mobile.png'));

    console.log('================================================================');
    console.log('STAGE 08 BROWSER VERIFICATION COMPLETE — ALL SCREENSHOTS SAVED!');
    console.log('================================================================');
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
