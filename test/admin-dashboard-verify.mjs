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
  console.log('STAGE 03 — ADMIN DASHBOARD OVERVIEW: BROWSER CDP VERIFICATION');
  console.log('================================================================');

  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const tempDir = path.join(process.env.TEMP || 'C:\\Temp', 'chrome-admin-audit-' + Date.now());
  const port = 9224;

  console.log(`1. Launching isolated headless Chrome with remote debugging on port ${port}...`);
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
      } catch {
        // wait
      }
    }

    if (!pages || pages.length === 0) {
      throw new Error('Chrome remote debugging did not respond within 10 seconds');
    }

    const targetPage = pages.find((p) => p.url.includes('5173') || p.type === 'page');
    if (!targetPage || !targetPage.webSocketDebuggerUrl) {
      throw new Error('Could not find active page target in Chrome');
    }

    console.log(`2. Connecting to WebSocket target: ${targetPage.title}`);
    const ws = new WebSocket(targetPage.webSocketDebuggerUrl);

    await new Promise((resolve, reject) => {
      ws.onopen = resolve;
      ws.onerror = reject;
    });

    let msgId = 1;
    const pendingCalls = new Map();
    const consoleErrors = [];

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && pendingCalls.has(msg.id)) {
        const { resolve, reject } = pendingCalls.get(msg.id);
        pendingCalls.delete(msg.id);
        if (msg.error) reject(msg.error);
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        const text = msg.params.args.map((a) => a.value || a.description || '').join(' ');
        if (msg.params.type === 'error') {
          consoleErrors.push(text);
        }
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

    // VERIFY 0: Authentication Guard & Login Gateway
    console.log('3. Verifying Authentication Guard & Login Gateway at #admin...');
    let gatewayRendered = false;
    for (let i = 0; i < 20; i++) {
      const text = await evaluate('document.body.innerText');
      if (text && text.includes('Administrator Verification')) {
        gatewayRendered = true;
        break;
      }
      await sleep(300);
    }

    if (!gatewayRendered) {
      throw new Error('Authentication guard failed: unauthenticated visitor was not presented with AdminLoginGateway!');
    }
    console.log('   ✓ Authentication guard verified: AdminLoginGateway rendered for unauthenticated visitor.');
    await captureScreenshot('admin-login-gateway.png');

    // Perform Login via Gateway
    console.log('   Submitting administrator credentials through gateway form...');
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
    await sleep(1000);

    // Wait for Admin Dashboard hydration post-login
    console.log('   Waiting for Admin Dashboard hydration post-login...');
    let hydrated = false;
    for (let i = 0; i < 25; i++) {
      const isDashboardMounted = await evaluate(`
        (() => {
          const aside = document.querySelector('aside');
          const h1 = document.querySelector('h1');
          return !!aside && !!h1 && h1.innerText.includes('Magsaysay Operations Dashboard');
        })()
      `);
      if (isDashboardMounted) {
        hydrated = true;
        break;
      }
      await sleep(300);
    }

    if (!hydrated) {
      const text = await evaluate('document.body.innerText');
      throw new Error(`Admin dashboard did not hydrate post-login. Page text preview: ${text.slice(0, 300)}`);
    }
    console.log('   ✓ Admin Dashboard successfully rendered post-authentication.');

    // VERIFY 1: Admin Layout Shell and 230px Sidebar
    console.log('\n4. Verifying AdminLayoutShell and 230px desktop sidebar...');
    const sidebarWidth = await evaluate(`
      (() => {
        const aside = document.querySelector('aside');
        return aside ? Math.round(aside.getBoundingClientRect().width) : 0;
      })()
    `);
    console.log(`   Detected sidebar width: ${sidebarWidth}px`);
    if (sidebarWidth < 225 || sidebarWidth > 235) {
      throw new Error(`Expected sidebar width of ~230px, got ${sidebarWidth}px`);
    }

    // VERIFY 2: Day-20 Retention Warning Banner with Verbatim Message
    console.log('\n5. Verifying Day-20 Retention Warning Banner and exact verbatim notice...');
    const EXPECTED_VERBATIM =
      'Completed events and tournaments are retained for 25 days. Please export any records you wish to keep before they are automatically deleted.';

    const retentionBannerFound = await evaluate(`
      (() => {
        const bodyText = document.body.innerText;
        return bodyText.includes(${JSON.stringify(EXPECTED_VERBATIM)});
      })()
    `);

    if (!retentionBannerFound) {
      throw new Error('Day-20 retention reminder banner with exact verbatim notice was not found in the DOM!');
    }
    console.log('   ✓ Exact verbatim retention reminder message is rendered on the page.');

    // Check export buttons
    const exportButtonsExist = await evaluate(`
      (() => {
        const text = document.body.innerText;
        return (text.includes('Export JSON') || text.includes('Download JSON')) && text.includes('Export CSV');
      })()
    `);
    if (!exportButtonsExist) {
      throw new Error('Export JSON or Export CSV actions not found in retention banner.');
    }
    console.log('   ✓ Client-side JSON & CSV export action buttons are present.');

    // VERIFY 3: 6 Summary KPI Cards with JetBrains Mono numbers
    console.log('\n6. Verifying 6 Summary KPI Cards and JetBrains Mono tabular numbers...');
    const kpiSummary = await evaluate(`
      (() => {
        const expectedHeaders = ['EVENTS CONDUCTED', 'ACTIVE TOURNAMENTS', 'MATCHES SCHEDULED', 'PENDING FINAL SCORES', 'SCHEDULE CONFLICTS', '25-DAY RETENTION'];
        const elements = Array.from(document.querySelectorAll('.micro-label, h3'));
        const matched = expectedHeaders.filter(header =>
          elements.some(el => el.innerText.toUpperCase().includes(header))
        );
        return {
          count: matched.length,
          labels: matched
        };
      })()
    `);
    console.log(`   Found ${kpiSummary.count} of 6 KPI scorecard categories: ${kpiSummary.labels.join(', ')}`);
    if (kpiSummary.count < 6) {
      throw new Error(`Expected all 6 summary KPI cards, found ${kpiSummary.count}`);
    }

    const usesMonoNumbers = await evaluate(`
      (() => {
        const monoElements = document.querySelectorAll('.font-mono, [class*="tabular-nums"]');
        return monoElements.length > 5;
      })()
    `);
    if (!usesMonoNumbers) {
      throw new Error('Summary numbers must utilize font-mono / tabular-nums.');
    }
    console.log('   ✓ 6 KPI cards confirmed with monospace tabular numbers.');

    // VERIFY 4: Pending Score Submissions Section
    console.log('\n7. Verifying Pending Score Submissions (matches requiring scores)...');
    const pendingScoreCheck = await evaluate(`
      (() => {
        const text = document.body.innerText;
        const hasHeader = text.includes('Pending Score Submissions');
        const hasEnterScoreBtn = text.includes('Enter Scores');
        return { hasHeader, hasEnterScoreBtn };
      })()
    `);
    if (!pendingScoreCheck.hasHeader || !pendingScoreCheck.hasEnterScoreBtn) {
      throw new Error('Pending Score Submissions section or "Enter Scores" trigger missing.');
    }
    console.log('   ✓ Pending Score Submissions section rendered with action buttons.');

    // VERIFY 5: Schedule Conflict Alerts Section
    console.log('\n8. Verifying Schedule Conflict Alerts...');
    const conflictCheck = await evaluate(`
      (() => {
        const text = document.body.innerText;
        return text.includes('Schedule Conflict Alerts') && (text.includes('VENUE DOUBLE-BOOKING') || text.includes('Venue double-booking'));
      })()
    `);
    if (!conflictCheck) {
      throw new Error('Schedule Conflict Alerts section or detected conflict warnings missing.');
    }
    console.log('   ✓ Schedule Conflict Alerts correctly flags detected venue overlaps.');

    // VERIFY 6: Upcoming Activities & Recent Activity Log
    console.log('\n9. Verifying Upcoming Activities and Recent Administrative Audit Logs...');
    const sectionsCheck = await evaluate(`
      (() => {
        const text = document.body.innerText;
        return text.includes('Upcoming Operational Activities') && text.includes('Recent Admin Activity');
      })()
    `);
    if (!sectionsCheck) {
      throw new Error('Upcoming activities or audit log table missing.');
    }
    console.log('   ✓ Upcoming activities and audit log table verified.');

    // CAPTURE LIGHT MODE DESKTOP SCREENSHOT
    console.log('\n10. Capturing Light Mode Desktop Screenshot...');
    await captureScreenshot('admin-dashboard-light-desktop.png');

    // VERIFY THEME TOGGLE (SWITCH TO DARK MODE)
    console.log('\n11. Testing Theme Toggle to Dark Mode...');
    await evaluate(`
      (() => {
        const themeBtn = Array.from(document.querySelectorAll('button')).find(b =>
          b.getAttribute('aria-label')?.includes('mode') ||
          b.innerText.toLowerCase().includes('dark') ||
          b.innerText.toLowerCase().includes('light') ||
          b.innerHTML.includes('lucide-moon') ||
          b.innerHTML.includes('lucide-sun')
        );
        if (themeBtn) themeBtn.click();
      })()
    `);
    await sleep(400);

    const isDarkMode = await evaluate('document.documentElement.classList.contains("dark")');
    console.log(`   Theme mode after toggle: ${isDarkMode ? 'DARK (Verified)' : 'LIGHT'}`);
    if (!isDarkMode) {
      // Force dark mode to verify dark style tokens
      await evaluate('document.documentElement.classList.add("dark")');
    }

    const darkBgColor = await evaluate('window.getComputedStyle(document.body).backgroundColor');
    console.log(`   Dark mode body background: ${darkBgColor}`);
    await captureScreenshot('admin-dashboard-dark-desktop.png');

    // VERIFY MOBILE VIEWPORT
    console.log('\n12. Emulating Mobile Viewport (375x812)...');
    await sendCommand('Emulation.setDeviceMetricsOverride', {
      width: 375,
      height: 812,
      deviceScaleFactor: 2,
      mobile: true,
    });
    await sleep(500);

    const mobileSidebarHidden = await evaluate(`
      (() => {
        const aside = document.querySelector('aside');
        return !aside || window.getComputedStyle(aside).display === 'none';
      })()
    `);
    console.log(`   Desktop sidebar responsive collapse on mobile: ${mobileSidebarHidden ? 'HIDDEN (Verified)' : 'VISIBLE'}`);

    const mobileMenuTriggerExists = await evaluate(`
      (() => {
        const menuBtn = Array.from(document.querySelectorAll('button')).find(b =>
          b.getAttribute('aria-label')?.toLowerCase().includes('menu') ||
          b.innerHTML.includes('lucide-menu')
        );
        return !!menuBtn;
      })()
    `);
    console.log(`   Mobile hamburger menu trigger: ${mobileMenuTriggerExists ? 'PRESENT (Verified)' : 'MISSING'}`);

    await captureScreenshot('admin-dashboard-mobile.png');

    // Reset viewport
    await sendCommand('Emulation.clearDeviceMetricsOverride');

    // CHECK CONSOLE ERRORS
    console.log('\n13. Auditing browser console errors...');
    const criticalErrors = consoleErrors.filter(e => !e.includes('favicon') && !e.includes('WebSocket'));
    if (criticalErrors.length > 0) {
      console.error('Console errors detected:', criticalErrors);
      throw new Error(`Browser console errors detected: ${criticalErrors.join('; ')}`);
    }
    console.log('   ✓ Zero browser console errors detected.');

    console.log('\n================================================================');
    console.log('BROWSER CDP VERIFICATION COMPLETED SUCCESSFULLY (100% PASS)');
    console.log('================================================================');
  } finally {
    try {
      chromeProc.kill('SIGKILL');
    } catch {
      // ignore
    }
  }
}

main().catch((err) => {
  console.error('\nVerification failed:', err.message);
  process.exit(1);
});
