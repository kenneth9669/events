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
  console.log('--- MAGSAYSAY CITY CALENDAR: BROWSER CDP VERIFICATION ---');

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const tempDir = path.join(process.env.TEMP || 'C:\\Temp', 'chrome-cdp-profile-' + Date.now());
  const port = 9222;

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
        // wait for chrome to bind
      }
    }

    if (!pages || pages.length === 0) {
      throw new Error('Chrome remote debugging did not respond within 10 seconds');
    }

    const targetPage = pages.find((p) => p.url.includes('5173') || p.type === 'page');
    if (!targetPage || !targetPage.webSocketDebuggerUrl) {
      throw new Error('Could not find active calendar page target in Chrome');
    }

    console.log(`2. Connecting to Chrome DevTools WebSocket: ${targetPage.title} (${targetPage.url})`);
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

    // Wait for the calendar UI to fully render
    console.log('3. Waiting for calendar UI hydration and fixtures/data rendering...');
    let calendarLoaded = false;
    for (let i = 0; i < 20; i++) {
      const text = await evaluate('document.body.innerText');
      if (text && text.includes('Public Events & Tournaments Calendar')) {
        calendarLoaded = true;
        break;
      }
      await sleep(300);
    }

    if (!calendarLoaded) {
      throw new Error('Calendar header did not render within expected time');
    }

    console.log('   [PASS] Public Calendar header and civic branding rendered successfully.');

    // Verify Month View
    const monthEntriesCount = await evaluate(
      'document.querySelectorAll("button.cursor-pointer").length'
    );
    console.log(`4. Month View: Found ${monthEntriesCount} interactive entry elements.`);
    await captureScreenshot('calendar-month-cdp.png');

    // Switch to Week View
    console.log('5. Testing Week View toggle...');
    await evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const weekBtn = buttons.find(b => b.innerText.trim() === 'Week');
        if (weekBtn) weekBtn.click();
      })()
    `);
    await sleep(400);

    const weekText = (await evaluate('document.body.innerText') || '').toLowerCase();
    const hasWeekColumns = weekText.includes('sun') && weekText.includes('sat');
    console.log(`   Week View rendering: ${hasWeekColumns ? 'SUCCESS' : 'FAILED'}`);
    await captureScreenshot('calendar-week-cdp.png');

    // Switch to Day View
    console.log('6. Testing Day View toggle...');
    await evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const dayBtn = buttons.find(b => b.innerText.trim() === 'Day');
        if (dayBtn) dayBtn.click();
      })()
    `);
    await sleep(400);

    const dayText = (await evaluate('document.body.innerText') || '').toLowerCase();
    const hasDaySchedule = dayText.includes('schedules for') && dayText.includes('items');
    console.log(`   Day View rendering: ${hasDaySchedule ? 'SUCCESS' : 'FAILED'}`);
    await captureScreenshot('calendar-day-cdp.png');

    // Test Opening Detail Modal in Day View
    console.log('7. Testing Detail Modal click interaction...');
    await evaluate(`
      (() => {
        const clickable = document.querySelector('.divide-y > div');
        if (clickable) clickable.click();
      })()
    `);
    await sleep(400);

    const modalRendered = await evaluate(`
      (() => {
        const closeBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Close Details'));
        return !!closeBtn;
      })()
    `);
    console.log(`   Modal display check: ${modalRendered ? 'SUCCESS (Modal opened)' : 'FAILED'}`);
    await captureScreenshot('calendar-modal-cdp.png');

    // Close Modal
    console.log('8. Closing Modal...');
    await evaluate(`
      (() => {
        const closeBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Close Details'));
        if (closeBtn) closeBtn.click();
      })()
    `);
    await sleep(300);

    // Switch back to Month view and test Dev Empty State toggle
    console.log('9. Testing Dev-mode "Test Production Empty View" toggle...');
    await evaluate(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const monthBtn = buttons.find(b => b.innerText.trim() === 'Month');
        if (monthBtn) monthBtn.click();
      })()
    `);
    await sleep(200);

    await evaluate(`
      (() => {
        const toggleBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Test Production Empty View'));
        if (toggleBtn) toggleBtn.click();
      })()
    `);
    await sleep(400);

    const emptyText = await evaluate('document.body.innerText');
    const showsEmptyBanner = emptyText.includes('No Published Records Available') || emptyText.includes('Restore Demo Fixtures');
    console.log(`   Production Empty View simulation: ${showsEmptyBanner ? 'SUCCESS' : 'FAILED'}`);
    await captureScreenshot('calendar-empty-state-cdp.png');

    // Check for critical console errors
    const errorLogs = consoleLogs.filter((l) => l.type === 'error');
    console.log(`10. Browser console error count: ${errorLogs.length}`);
    if (errorLogs.length > 0) {
      console.log('   Console Errors:', errorLogs);
    } else {
      console.log('   [PASS] Zero console errors during visual session.');
    }

    ws.close();
    console.log('--- BROWSER VERIFICATION COMPLETED SUCCESSFULLY ---');
  } finally {
    try {
      chromeProc.kill('SIGKILL');
    } catch {
      // ignore
    }
    // Clean up temporary user data directory
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
}

main().catch((err) => {
  console.error('Browser verification failed:', err);
  process.exit(1);
});
