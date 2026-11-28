import https from 'node:https';

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: data,
        });
      });
    }).on('error', reject);
  });
}

async function run() {
  console.log('--- CHECKING LIVE VERCEL PRODUCTION SITE ---');
  const res = await get('https://magsaysay-events.vercel.app');
  console.log('Status code:', res.statusCode);
  console.log('x-vercel-id:', res.headers['x-vercel-id']);
  console.log('age:', res.headers['age']);
  console.log('etag:', res.headers['etag']);

  const scriptMatches = [...res.body.matchAll(/<script[^>]+src=["']([^"']+)["']/g)].map((m) => m[1]);
  const cssMatches = [...res.body.matchAll(/<link[^>]+href=["']([^"']+\.css)["']/g)].map((m) => m[1]);
  console.log('Live Scripts:', scriptMatches);
  console.log('Live CSS:', cssMatches);

  // Check dist output assets
  if (scriptMatches.length > 0) {
    const jsUrl = new URL(scriptMatches[0], 'https://magsaysay-events.vercel.app').href;
    console.log(`Checking live JS bundle: ${jsUrl}...`);
    const jsRes = await get(jsUrl);
    console.log(`Bundle status: ${jsRes.statusCode}, bytes: ${jsRes.body.length}`);

    // Check specific commit 683c792 identifiers:
    const hasCalendarItemLogo = jsRes.body.includes('showCategoryBadge') || jsRes.body.includes('CalendarItemLogo');
    const hasSepakTakraw = jsRes.body.includes('Sepak Takraw');
    const hasUnifiedCalendarText = jsRes.body.includes('Interactive civic calendar of community events');

    console.log('Contains showCategoryBadge / CalendarItemLogo:', hasCalendarItemLogo);
    console.log('Contains "Interactive civic calendar of community events":', hasUnifiedCalendarText);
    console.log('Contains "Sepak Takraw":', hasSepakTakraw);
  }
}

run().catch(console.error);
