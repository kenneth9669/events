import https from 'node:https';

https.get('https://magsaysay-events.vercel.app/assets/index-BC9B4dpl.js', (res) => {
  let js = '';
  res.on('data', (c) => (js += c));
  res.on('end', () => {
    const urls = js.match(/https:\/\/[a-z0-9-]+\.supabase\.co/g);
    console.log('Supabase URLs found in bundle:', urls ? [...new Set(urls)] : 'NONE');
    
    // Check what VITE_SUPABASE_URL was replaced with
    const supabaseMatch = js.match(/"(https:\/\/[^"]+\.supabase\.co)"/g);
    console.log('Supabase full matches:', supabaseMatch ? [...new Set(supabaseMatch)] : 'NONE');

    // Check anon key
    const anonMatches = js.match(/eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/g);
    console.log('JWT Anon Key found:', anonMatches ? 'YES, found ' + anonMatches.length + ' keys' : 'NO');

    // Check functions invoke
    const invokeIndex = js.indexOf('admin-login');
    if (invokeIndex !== -1) {
      console.log('Context around admin-login:', js.slice(Math.max(0, invokeIndex - 100), invokeIndex + 150));
    }
  });
});
