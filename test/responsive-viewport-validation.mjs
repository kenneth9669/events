import { spawn } from 'node:child_process';
import http from 'node:http';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CDP_PORT = 9333;
const BASE_URL = 'http://127.0.0.1:5173';

const VIEWPORTS = [320, 360, 375, 390, 430, 600, 768, 820, 1024, 1280, 1366, 1440, 1600, 1920];

const ROUTES = [
  { name: 'Public Home', hash: '#home' },
  { name: 'Unified Calendar', hash: '#calendar' },
  { name: 'Community Events', hash: '#events' },
  { name: 'Tournaments Directory', hash: '#tournaments' },
  { name: 'Admin Login Gateway', hash: '#admin' },
  { name: 'Admin Dashboard', hash: '#admin/dashboard', admin: true },
  { name: 'Admin Events Manager', hash: '#admin/events', admin: true },
  { name: 'Admin Tournaments Manager', hash: '#admin/tournaments', admin: true },
  { name: 'Admin Match Schedules', hash: '#admin/schedules', admin: true },
  { name: 'Admin Reports & Analytics', hash: '#admin/reports', admin: true },
  { name: 'Admin Team Directory', hash: '#admin/teams', admin: true },
  { name: 'Admin Security Manager', hash: '#admin/security', admin: true },
];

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

function delay(ms) {
  return new Promise((res) => setTimeout(res, ms));
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.id = 1;
    this.callbacks = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });

    this.ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.callbacks.has(msg.id)) {
        const { resolve, reject } = this.callbacks.get(msg.id);
        this.callbacks.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    };
  }

  send(method, params = {}) {
    const id = this.id++;
    return new Promise((resolve, reject) => {
      this.callbacks.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

async function run() {
  console.log('--- STARTING COMPREHENSIVE RESPONSIVE VIEWPORT TEST SUITE ---');

  // Spawn Headless Chrome
  const chromeProcess = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--disable-extensions',
      '--user-data-dir=' + process.env.TEMP + '\\chrome_test_profile_' + Date.now(),
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  try {
    // Wait for Chrome CDP to be available
    let targets = null;
    for (let i = 0; i < 20; i++) {
      try {
        targets = await fetchJson(`http://127.0.0.1:${CDP_PORT}/json`);
        if (targets && targets.length > 0) break;
      } catch {
        await delay(300);
      }
    }

    if (!targets || targets.length === 0) {
      throw new Error('Failed to connect to headless Chrome CDP');
    }

    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    const client = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await client.connect();

    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('DOM.enable');

    console.log(`Connected to Chrome CDP. Testing ${VIEWPORTS.length} viewports across ${ROUTES.length} routes...`);

    const results = [];
    let totalChecks = 0;
    let passedChecks = 0;

    for (const route of ROUTES) {
      console.log(`\nTesting Route: ${route.name} (${route.hash})`);

      // Navigate to target
      await client.send('Page.navigate', { url: `${BASE_URL}/${route.hash}` });
      await delay(400);

      if (route.admin) {
        // Set mock admin session in sessionStorage so admin pages render
        await client.send('Runtime.evaluate', {
          expression: `
            sessionStorage.setItem('magsaysay_admin_session', JSON.stringify({
              adminId: 'admin-1',
              email: 'admin@magsaysaycity.gov.ph',
              fullName: 'Municipal Administrator',
              sessionToken: 'test-session-token',
              expiresAt: new Date(Date.now() + 86400000).toISOString(),
              role: 'system_admin'
            }));
            window.location.hash = '${route.hash.replace('#', '')}';
          `,
        });
        await delay(300);
      }

      for (const theme of ['light', 'dark']) {
        // Set theme
        await client.send('Runtime.evaluate', {
          expression: `
            document.documentElement.classList.toggle('dark', ${theme === 'dark'});
            document.documentElement.setAttribute('data-theme', '${theme}');
          `,
        });

        for (const width of VIEWPORTS) {
          totalChecks++;
          const height = 800;

          // Resize viewport
          await client.send('Emulation.setDeviceMetricsOverride', {
            width,
            height,
            deviceScaleFactor: 1,
            mobile: width < 768,
          });

          await delay(80);

          // Measure layout overflow
          const evalResult = await client.send('Runtime.evaluate', {
            expression: `
              (() => {
                const doc = document.documentElement;
                const scrollWidth = doc.scrollWidth;
                const innerWidth = window.innerWidth;
                const bodyScrollWidth = document.body ? document.body.scrollWidth : scrollWidth;
                const maxScrollWidth = Math.max(scrollWidth, bodyScrollWidth);
                const overflow = maxScrollWidth - innerWidth;
                return {
                  scrollWidth: maxScrollWidth,
                  innerWidth: innerWidth,
                  overflow: overflow > 1 ? overflow : 0,
                  isZeroOverflow: overflow <= 1
                };
              })()
            `,
            returnByValue: true,
          });

          const data = evalResult.result.value;
          const passed = data.isZeroOverflow;

          if (passed) {
            passedChecks++;
          } else {
            console.error(
              `❌ FAIL [${theme.toUpperCase()}] ${route.name} @ ${width}px: scrollWidth=${data.scrollWidth} > innerWidth=${data.innerWidth} (overflow: +${data.overflow}px)`
            );
          }

          results.push({
            route: route.name,
            hash: route.hash,
            theme,
            width,
            scrollWidth: data.scrollWidth,
            innerWidth: data.innerWidth,
            overflow: data.overflow,
            passed,
          });
        }
      }
    }

    // Take screenshot of key viewports for artifacts
    console.log('\nCapturing representative responsive verification screenshots...');
    const screenshots = [
      { name: 'home-mobile-375', route: '#home', width: 375, height: 750, theme: 'light' },
      { name: 'home-mobile-320', route: '#home', width: 320, height: 600, theme: 'light' },
      { name: 'calendar-mobile-375-dark', route: '#calendar', width: 375, height: 750, theme: 'dark' },
      { name: 'calendar-tablet-768', route: '#calendar', width: 768, height: 900, theme: 'light' },
      { name: 'calendar-desktop-1440', route: '#calendar', width: 1440, height: 900, theme: 'light' },
      { name: 'admin-dashboard-mobile-375', route: '#admin/dashboard', width: 375, height: 750, theme: 'dark', admin: true },
      { name: 'admin-events-desktop-1280', route: '#admin/events', width: 1280, height: 850, theme: 'light', admin: true },
    ];

    const fs = await import('node:fs');
    const path = await import('node:path');
    const artifactDir = 'C:\\Users\\DAVE\\.gemini\\antigravity\\brain\\29929c8a-00cb-45ff-a445-857a20b3ce4c';

    for (const snap of screenshots) {
      await client.send('Page.navigate', { url: `${BASE_URL}/${snap.route}` });
      await delay(350);

      if (snap.admin) {
        await client.send('Runtime.evaluate', {
          expression: `
            sessionStorage.setItem('magsaysay_admin_session', JSON.stringify({
              adminId: 'admin-1',
              email: 'admin@magsaysaycity.gov.ph',
              fullName: 'Municipal Administrator',
              sessionToken: 'test-session-token',
              expiresAt: new Date(Date.now() + 86400000).toISOString(),
              role: 'system_admin'
            }));
            window.location.hash = '${snap.route.replace('#', '')}';
          `,
        });
        await delay(250);
      }

      await client.send('Runtime.evaluate', {
        expression: `
          document.documentElement.classList.toggle('dark', ${snap.theme === 'dark'});
          document.documentElement.setAttribute('data-theme', '${snap.theme}');
        `,
      });

      await client.send('Emulation.setDeviceMetricsOverride', {
        width: snap.width,
        height: snap.height,
        deviceScaleFactor: 1,
        mobile: snap.width < 768,
      });

      await delay(150);

      const screenshot = await client.send('Page.captureScreenshot', { format: 'png' });
      const filePath = path.join(artifactDir, `responsive-${snap.name}.png`);
      fs.writeFileSync(filePath, Buffer.from(screenshot.data, 'base64'));
      console.log(`Saved screenshot: responsive-${snap.name}.png`);
    }

    client.close();

    console.log(`\n========================================`);
    console.log(`RESPONSIVE VIEWPORT TEST RESULTS SUMMARY:`);
    console.log(`Total Layout Checks: ${totalChecks}`);
    console.log(`Passed Checks:       ${passedChecks} / ${totalChecks} (${((passedChecks / totalChecks) * 100).toFixed(1)}%)`);
    console.log(`Failed Checks:       ${totalChecks - passedChecks}`);
    console.log(`========================================`);

    if (passedChecks === totalChecks) {
      console.log('🎉 ALL 14 VIEWPORTS ACROSS ALL ROUTES & THEMES ZERO-OVERFLOW VERIFIED!');
      process.exit(0);
    } else {
      console.error('Some viewport checks failed.');
      process.exit(1);
    }
  } catch (err) {
    console.error('Test execution failed:', err);
    process.exit(1);
  } finally {
    try {
      chromeProcess.kill();
    } catch {}
  }
}

run();
