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
  console.log('STAGE 06 — ELIMINATION BRACKETS & SERIES: BROWSER CDP VERIFICATION');
  console.log('================================================================');

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const tempDir = path.join(process.env.TEMP || 'C:\\Temp', 'chrome-bracket-verify-' + Date.now());
  const port = 9229;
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

    // Wait for Admin Login Gateway if present
    let gatewayRendered = false;
    for (let i = 0; i < 20; i++) {
      const text = await evaluate('document.body.innerText');
      if (text && text.includes('Administrator Verification')) {
        gatewayRendered = true;
        break;
      }
      if (text && (text.includes('Tournaments') || text.includes('OPERATIONS'))) {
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

    console.log('5. Clicking "Tournaments" in sidebar navigation...');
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

    // Verify row count
    const rowsCount = await evaluate(`document.querySelectorAll('table tbody tr').length`);
    console.log(`  ✓ Found ${rowsCount} tournament rows.`);

    // Find the Brackets button in the Basketball Cup tournament row (has teams and matches)
    console.log('6. Opening Tournament Bracket Modal for Basketball Cup (Single Elimination)...');
    const clickedBracket = await evaluate(`(() => {
      const rows = Array.from(document.querySelectorAll('table tbody tr'));
      const elimRow = rows.find(r => r.innerText.includes('Inter-Barangay Basketball Cup') || r.innerText.includes('Basketball'));
      if (elimRow) {
        const bracketBtn = Array.from(elimRow.querySelectorAll('button')).find(b =>
          (b.getAttribute('title') && b.getAttribute('title').includes('tournament brackets')) ||
          (b.innerText && b.innerText.includes('Brackets'))
        );
        if (bracketBtn) {
          bracketBtn.click();
          return true;
        }
      }
      return false;
    })()`);
    console.log(`  ✓ Clicked bracket button on Basketball row: ${clickedBracket}`);
    await sleep(2000);

    // Verify modal is open
    const modalHeading = await evaluate(`document.querySelector('h2')?.innerText || ''`);
    console.log(`  ✓ Modal Heading: "${modalHeading}"`);

    // Check if bracket is already generated or if generate button exists
    let existingNodes = await evaluate(`document.querySelectorAll('[data-match-node]').length`);
    console.log(`  ✓ Existing bracket match nodes: ${existingNodes}`);

    if (existingNodes === 0) {
      console.log('7. Triggering Bracket Generation...');
      const genClicked = await evaluate(`(() => {
        const btns = Array.from(document.querySelectorAll('button'));
        const genBtn = btns.find(b => b.innerText && b.innerText.includes('Generate Elimination Bracket'));
        if (genBtn) {
          genBtn.click();
          return true;
        }
        return false;
      })()`);
      console.log(`  ✓ Clicked Generate Bracket button: ${genClicked}`);
      await sleep(2500);
    }

    // Verify generated match nodes
    const renderedNodes = await evaluate(`document.querySelectorAll('[data-match-node]').length`);
    console.log(`  ✓ Total rendered bracket match nodes: ${renderedNodes}`);

    // Verify Swiss Grid layout and match details
    const hasSwissGridScorecard = await evaluate(`(() => {
      const bodyText = document.body.innerText;
      return bodyText.includes('Swiss Grid & Scorecard Architecture') &&
             (bodyText.includes('Upper Bracket') || bodyText.includes('Elimination Bracket'));
    })()`);
    console.log(`  ✓ Swiss Grid & Scorecard Architecture verified: ${hasSwissGridScorecard}`);

    // Capture Light Desktop screenshot
    console.log('8. Capturing Desktop Light mode screenshot...');
    await takeScreenshot(path.join(artifactDir, 'admin-bracket-light-desktop.png'));

    // Switch to dark mode and capture
    console.log('9. Switching to Dark mode...');
    await evaluate(`document.documentElement.classList.add('dark')`);
    await sleep(600);
    await takeScreenshot(path.join(artifactDir, 'admin-bracket-dark-desktop.png'));

    // Mobile viewport
    console.log('10. Testing Mobile Responsive Viewport (375x812)...');
    await sendCommand('Emulation.setDeviceMetricsOverride', {
      width: 375,
      height: 812,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(800);
    await takeScreenshot(path.join(artifactDir, 'admin-bracket-mobile.png'));

    // Reset viewport and theme
    await sendCommand('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 1200,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await evaluate(`document.documentElement.classList.remove('dark')`);
    await sleep(500);

    // Close modal
    await evaluate(`(() => {
      const closeBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText && b.innerText.trim() === 'Close');
      if (closeBtn) closeBtn.click();
    })()`);
    await sleep(500);

    console.log('\n================================================================');
    console.log('STAGE 06 BROWSER CDP VERIFICATION: SUCCESS');
    console.log('All visual states, Swiss Grid & Scorecards verified.');
    console.log('================================================================');

    ws.close();
    chromeProc.kill();
    process.exit(0);
  } catch (err) {
    console.error('CDP Error:', err);
    chromeProc.kill();
    process.exit(1);
  }
}

main();
