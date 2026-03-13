const https = require('https');

const app_id = 'cli_a8f631fb1cf85010';
const app_secret = 'uQmevWCVeFCowcZ1fOHSSenAb0XcqGEh';
const base_token = 'Lnhybef5eaJcEBsyTT9lJo2bgZe';
const table_id = 'tbludamPWJlo7uuI';

// 1. Get Token
const req = https.request('https://open.larksuite.com/open-apis/auth/v3/tenant_access_token/internal', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' }
}, res => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    const token = JSON.parse(data).tenant_access_token;
    console.log("Token:", token);
    
    // 2. Get Data
    const req2 = https.request(`https://open.larksuite.com/open-apis/bitable/v1/apps/${base_token}/tables/${table_id}/records?page_size=1`, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${token}` }
    }, res2 => {
      let data2 = '';
      res2.on('data', chunk => data2 += chunk);
      res2.on('end', () => {
        console.log("Record:", JSON.stringify(JSON.parse(data2).data.items[0], null, 2));
      });
    });
    req2.end();
  });
});
req.write(JSON.stringify({ app_id, app_secret }));
req.end();
