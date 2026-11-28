import { spawn } from 'node:child_process';
import http from 'node:http';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CDP_PORT = 9335;
const BASE_URL = 'http://127.0.0.1:5173';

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
  console.log('--- STARTING HOMEPAGE TOURNAMENT & EVENT SEARCH VERIFICATION SUITE ---');

  const chromeProcess = spawn(
    CHROME_PATH,
    [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--disable-extensions',
      '--user-data-dir=' + process.env.TEMP + '\\chrome_search_profile_' + Date.now(),
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  try {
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
      throw new Error('Failed to connect to headless Chrome');
    }

    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    const client = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await client.connect();

    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('DOM.enable');

    // 1. Navigate to Homepage
    await client.send('Page.navigate', { url: `${BASE_URL}/#home` });
    await delay(500);

    // Helper to evaluate inside page
    const evalJs = async (expr) => {
      const res = await client.send('Runtime.evaluate', {
        expression: expr,
        returnByValue: true,
      });
      return res.result.value;
    };

    // Helper to set input value via CDP native typing
    const setInputValue = async (value) => {
      await evalJs(`
        (() => {
          const input = document.querySelector('input[placeholder*="Search events"]');
          if (!input) throw new Error('Search input not found');
          input.focus();
          input.select();
        })()
      `);
      await delay(50);
      await client.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
      await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
      await delay(50);
      if (value) {
        await client.send('Input.insertText', { text: value });
      }
      await delay(450);
    };

    console.log('✔ Successfully loaded Homepage');

    // TEST CASE 1: Search for a known tournament by its FULL NAME
    console.log('\n--- Test 1: Full tournament name search ("Inter-Barangay Basketball Cup 2026") ---');
    await setInputValue("Inter-Barangay Basketball Cup 2026");

    const test1 = await evalJs(`
      (() => {
        const resultsSection = document.getElementById('search-results-section');
        if (!resultsSection) return { found: false, error: 'No search-results-section element' };
        const cards = Array.from(resultsSection.querySelectorAll('h3')).map(h => h.textContent.trim());
        const hasBasketball = cards.some(c => c.includes('Inter-Barangay Basketball Cup 2026'));
        const badges = Array.from(resultsSection.querySelectorAll('span')).map(s => s.textContent.trim());
        const hasTournBadge = badges.some(b => b.includes('Sports Tournament'));
        return { found: true, cards, hasBasketball, hasTournBadge };
      })()
    `);

    if (!test1.hasBasketball || !test1.hasTournBadge) {
      throw new Error(`Test 1 Failed: ${JSON.stringify(test1)}`);
    }
    console.log('✔ Test 1 Passed: Found tournament by full title with "Sports Tournament" badge.');

    // TEST CASE 2: Partial tournament name search ("Basketball")
    console.log('\n--- Test 2: Partial tournament name search ("Basketball") ---');
    await setInputValue("Basketball");

    const test2 = await evalJs(`
      (() => {
        const resultsSection = document.getElementById('search-results-section');
        const cards = Array.from(resultsSection.querySelectorAll('h3')).map(h => h.textContent.trim());
        const match = cards.some(c => c.toLowerCase().includes('basketball'));
        return { count: cards.length, match, cards };
      })()
    `);

    if (!test2.match) {
      throw new Error(`Test 2 Failed: ${JSON.stringify(test2)}`);
    }
    console.log(`✔ Test 2 Passed: Partial search "Basketball" returned ${test2.count} match(es): ${test2.cards.join(', ')}`);

    // TEST CASE 3: Search esports tournament by discipline ("Mobile Legends")
    console.log('\n--- Test 3: Esports tournament search ("Mobile Legends") ---');
    await setInputValue("  mobile legends  "); // Test leading/trailing spaces & case

    const test3 = await evalJs(`
      (() => {
        const resultsSection = document.getElementById('search-results-section');
        const cards = Array.from(resultsSection.querySelectorAll('h3')).map(h => h.textContent.trim());
        const match = cards.some(c => c.toLowerCase().includes('mobile legends'));
        const badges = Array.from(resultsSection.querySelectorAll('span')).map(s => s.textContent.trim());
        const hasEsportsBadge = badges.some(b => b.includes('Esports Tournament'));
        return { count: cards.length, match, cards, hasEsportsBadge };
      })()
    `);

    if (!test3.match || !test3.hasEsportsBadge) {
      throw new Error(`Test 3 Failed: ${JSON.stringify(test3)}`);
    }
    console.log(`✔ Test 3 Passed: Found esports tournament with "Esports Tournament" badge.`);

    // TEST CASE 4: Confirm Event search still works ("Agro-Industrial")
    console.log('\n--- Test 4: Confirm event search still works ("Agro-Industrial") ---');
    await setInputValue("Agro-Industrial");

    const test4 = await evalJs(`
      (() => {
        const resultsSection = document.getElementById('search-results-section');
        const cards = Array.from(resultsSection.querySelectorAll('h3')).map(h => h.textContent.trim());
        const match = cards.some(c => c.toLowerCase().includes('agro-industrial'));
        const badges = Array.from(resultsSection.querySelectorAll('span')).map(s => s.textContent.trim());
        const hasEventBadge = badges.some(b => b.includes('Community Event'));
        return { count: cards.length, match, cards, hasEventBadge };
      })()
    `);

    if (!test4.match || !test4.hasEventBadge) {
      throw new Error(`Test 4 Failed: ${JSON.stringify(test4)}`);
    }
    console.log(`✔ Test 4 Passed: Community event found with "Community Event" badge.`);

    // TEST CASE 5: Combined search returning BOTH events and tournaments ("Magsaysay")
    console.log('\n--- Test 5: Combined search returning BOTH events and tournaments ("Magsaysay") ---');
    await setInputValue("Magsaysay");

    const test5 = await evalJs(`
      (() => {
        const resultsSection = document.getElementById('search-results-section');
        const badges = Array.from(resultsSection.querySelectorAll('span')).map(s => s.textContent.trim());
        const hasEvent = badges.some(b => b.includes('Community Event'));
        const hasTourn = badges.some(b => b.includes('Tournament'));
        const cards = Array.from(resultsSection.querySelectorAll('h3')).map(h => h.textContent.trim());
        return { total: cards.length, hasEvent, hasTourn, cards };
      })()
    `);

    if (!test5.hasEvent || !test5.hasTourn) {
      throw new Error(`Test 5 Failed: Combined search must return both events and tournaments: ${JSON.stringify(test5)}`);
    }
    console.log(`✔ Test 5 Passed: Combined search returned ${test5.total} total items with both Events and Tournaments clearly identified.`);

    // TEST CASE 6: Category filters filtering the active search results
    console.log('\n--- Test 6: Category filter buttons on active search ---');
    // Click "Traditional Sports" filter
    await evalJs(`
      (() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const sportsBtn = buttons.find(b => b.textContent.includes('Traditional Sports'));
        if (sportsBtn) sportsBtn.click();
      })()
    `);
    await delay(200);

    const test6Sports = await evalJs(`
      (() => {
        const resultsSection = document.getElementById('search-results-section');
        const badges = Array.from(resultsSection.querySelectorAll('span')).map(s => s.textContent.trim());
        const hasEvent = badges.some(b => b.includes('Community Event'));
        const hasTourn = badges.some(b => b.includes('Sports Tournament'));
        return { hasEvent, hasTourn };
      })()
    `);

    if (test6Sports.hasEvent || !test6Sports.hasTourn) {
      throw new Error(`Test 6 Failed: "Traditional Sports" filter must exclude events. Found: ${JSON.stringify(test6Sports)}`);
    }
    console.log('✔ Test 6 Passed: Category filter correctly isolated Traditional Sports tournaments.');

    // TEST CASE 7: Friendly Empty State when nothing matches
    console.log('\n--- Test 7: Friendly Empty State when nothing matches ("NonExistentXYZ999") ---');
    await setInputValue("NonExistentXYZ999");

    const test7 = await evalJs(`
      (() => {
        const resultsSection = document.getElementById('search-results-section');
        const text = resultsSection ? resultsSection.innerText : '';
        const hasNoFound = text.includes('No activities found');
        const hasClearBtn = text.includes('Clear Search');
        return { hasNoFound, hasClearBtn, text: text.slice(0, 200) };
      })()
    `);

    if (!test7.hasNoFound || !test7.hasClearBtn) {
      throw new Error(`Test 7 Failed: Friendly empty state not displayed: ${JSON.stringify(test7)}`);
    }
    console.log('✔ Test 7 Passed: Friendly empty state with "Clear Search" button successfully displayed.');

    // TEST CASE 8: Clearing search restores normal homepage view
    console.log('\n--- Test 8: Clearing search restores standard homepage ---');
    await evalJs(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Clear Search'));
        if (btn) btn.click();
      })()
    `);
    await delay(300);

    const test8 = await evalJs(`
      (() => {
        const resultsSection = document.getElementById('search-results-section');
        const input = document.querySelector('input[placeholder*="Search events"]');
        return { hasResultsSection: Boolean(resultsSection), inputValue: input.value };
      })()
    `);

    if (test8.hasResultsSection || test8.inputValue !== '') {
      throw new Error(`Test 8 Failed: Clearing search should remove results section. Got: ${JSON.stringify(test8)}`);
    }
    console.log('✔ Test 8 Passed: Clearing search cleanly restored standard homepage view.');

    // TEST CASE 9: Mobile & Desktop responsiveness verification during search
    console.log('\n--- Test 9: Responsive layout verification on Mobile (375px) & Desktop (1280px) ---');
    await setInputValue("Basketball");

    for (const width of [320, 375, 768, 1280]) {
      await client.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 800,
        deviceScaleFactor: 1,
        mobile: width < 768,
      });
      await delay(100);

      const overflow = await evalJs(`
        (() => {
          const doc = document.documentElement;
          const maxScroll = Math.max(doc.scrollWidth, document.body ? document.body.scrollWidth : 0);
          return maxScroll - window.innerWidth;
        })()
      `);

      if (overflow > 1) {
        throw new Error(`Test 9 Failed: Overflow detected at ${width}px: +${overflow}px`);
      }
      console.log(`✔ Test 9 Passed: ${width}px viewport has 0px overflow during search.`);
    }

    // Capture screenshot of successful homepage tournament search
    const fs = await import('node:fs');
    const path = await import('node:path');
    const artifactDir = 'C:\\Users\\DAVE\\.gemini\\antigravity\\brain\\29929c8a-00cb-45ff-a445-857a20b3ce4c';

    const snap = await client.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(artifactDir, 'homepage-tournament-search-verified.png'), Buffer.from(snap.data, 'base64'));
    console.log('Saved screenshot: homepage-tournament-search-verified.png');

    client.close();
    console.log('\n======================================================');
    console.log('🎉 ALL 9 HOMEPAGE TOURNAMENT SEARCH TESTS PASSED CLEANLY!');
    console.log('======================================================');
    process.exit(0);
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
