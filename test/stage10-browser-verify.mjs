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
  console.log('STAGE 10 — PUBLIC PORTAL & UNIFIED CALENDAR BROWSER VERIFICATION');
  console.log('================================================================');

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const tempDir = path.join(process.env.TEMP || 'C:\\Temp', 'chrome-stage10-verify-' + Date.now());
  const port = 9232;
  const artifactDir = 'C:\\Users\\DAVE\\.gemini\\antigravity\\brain\\29929c8a-00cb-45ff-a445-857a20b3ce4c';

  console.log(`1. Launching headless Chrome with remote debugging on port ${port}...`);
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${tempDir}`,
    '--disable-gpu',
    '--window-size=1280,1200',
    'http://127.0.0.1:5173/',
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
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`CDP command ${method} (id=${id}) timed out after 10000ms`));
        }, 10000);
        pending.set(id, {
          resolve: (val) => {
            clearTimeout(timer);
            resolve(val);
          },
          reject: (err) => {
            clearTimeout(timer);
            reject(err);
          },
        });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    async function evaluate(expression) {
      const result = await sendCommand('Runtime.evaluate', {
        expression,
        returnByValue: true,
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

    console.log('3. Navigating to Public Portal root http://127.0.0.1:5173/#home...');
    await sendCommand('Page.navigate', { url: 'http://127.0.0.1:5173/#home' });
    await sleep(2000);

    // 4. Capture Public Homepage (Desktop Light)
    console.log('4. Capturing Public Homepage (Desktop Light)...');
    await takeScreenshot(path.join(artifactDir, 'public-home-light-desktop.png'));

    // 5. Navigate to Events Directory
    console.log('5. Navigating to Public Events Directory (#events)...');
    await sendCommand('Page.navigate', { url: 'http://127.0.0.1:5173/#events' });
    await sleep(1500);
    await takeScreenshot(path.join(artifactDir, 'public-events-directory.png'));

    // Click on first event to open PublicEventDetailModal
    console.log('6. Opening PublicEventDetailModal...');
    const openedEventModal = await evaluate(`
      (() => {
        const cards = Array.from(document.querySelectorAll('h3'));
        if (cards.length > 0) {
          cards[0].click();
          return true;
        }
        return false;
      })()
    `);
    console.log(`  Event modal opened: ${openedEventModal}`);
    await sleep(1000);
    await takeScreenshot(path.join(artifactDir, 'public-event-detail-modal.png'));

    // Close event modal
    await evaluate(`
      (() => {
        const closeBtn = document.querySelector('button[aria-label="Close"]') || Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Close'));
        if (closeBtn) closeBtn.click();
      })()
    `);
    await sleep(800);

    // 7. Navigate to Tournaments Directory
    console.log('7. Navigating to Public Tournaments Directory (#tournaments)...');
    await sendCommand('Page.navigate', { url: 'http://127.0.0.1:5173/#tournaments' });
    await sleep(1500);
    await takeScreenshot(path.join(artifactDir, 'public-tournaments-directory.png'));

    // Click on first tournament to open PublicTournamentDetailModal
    console.log('8. Opening PublicTournamentDetailModal...');
    const openedTournModal = await evaluate(`
      (() => {
        const cards = Array.from(document.querySelectorAll('h3'));
        if (cards.length > 0) {
          cards[0].click();
          return true;
        }
        return false;
      })()
    `);
    console.log(`  Tournament modal opened: ${openedTournModal}`);
    await sleep(1000);
    await takeScreenshot(path.join(artifactDir, 'public-tournament-detail-modal.png'));

    // Close tournament modal
    await evaluate(`
      (() => {
        const closeBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim() === 'Close');
        if (closeBtn) closeBtn.click();
      })()
    `);
    await sleep(800);

    // 9. Navigate to Unified Calendar
    console.log('9. Navigating to Unified Public Calendar (#calendar)...');
    await sendCommand('Page.navigate', { url: 'http://127.0.0.1:5173/#calendar' });
    await sleep(1500);
    await takeScreenshot(path.join(artifactDir, 'public-unified-calendar-month.png'));

    // Switch to Week view
    console.log('10. Switching calendar to Week view...');
    await evaluate(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim() === 'Week');
        if (btn) btn.click();
      })()
    `);
    await sleep(1000);
    await takeScreenshot(path.join(artifactDir, 'public-unified-calendar-week.png'));

    // 11. Switch to Dark Theme & Homepage
    console.log('11. Switching to Dark Theme...');
    await evaluate(`
      (() => {
        document.documentElement.classList.add('dark');
      })()
    `);
    await sendCommand('Page.navigate', { url: 'http://127.0.0.1:5173/#home' });
    await sleep(1000);
    await takeScreenshot(path.join(artifactDir, 'public-home-dark-desktop.png'));

    // 12. Switch to Mobile Viewport (390 x 844)
    console.log('12. Emulating mobile viewport (390x844)...');
    await sendCommand('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(1000);
    await takeScreenshot(path.join(artifactDir, 'public-home-mobile.png'));

    console.log('================================================================');
    console.log('STAGE 10 BROWSER VERIFICATION COMPLETE — ALL SCREENSHOTS SAVED!');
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
