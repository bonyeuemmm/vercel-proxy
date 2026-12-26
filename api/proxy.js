// Vercel Serverless Function: chuyển tiếp yêu cầu HTTPS tới bot Wispbyte (HTTP).
// Biến môi trường: BOT_ORIGIN = http://78.154.103.56:9409  (không có / ở cuối)
// vercel.json đưa đường dẫn gốc vào tham số ?p=...
const http = require('http');
const https = require('https');

const BOT = (process.env.BOT_ORIGIN || '').replace(/\/+$/, '');

const HOP_BY_HOP = ['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-connection', 'te', 'trailer'];

module.exports = async function handler(req, res) {
  if (!BOT) {
    res.status(500).json({ success: false, message: 'Thiếu BOT_ORIGIN' });
    return;
  }

  const incoming = new URL(req.url, 'https://proxy.local');
  const path = incoming.searchParams.get('p') || '/';
  incoming.searchParams.delete('p');
  const qs = incoming.searchParams.toString();

  const target = new URL(BOT + path + (qs ? '?' + qs : ''));
  const client = target.protocol === 'https:' ? https : http;

  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (!HOP_BY_HOP.includes(k.toLowerCase())) headers[k] = v;
  }
  headers.host = target.host;
  headers['x-forwarded-proto'] = 'https';
  headers['x-forwarded-host'] = req.headers.host || '';

  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);

  await new Promise(resolve => {
    const upstream = client.request({
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port || (target.protocol === 'https:' ? 443 : 80),
      method: req.method,
      path: target.pathname + target.search,
      headers
    }, up => {
      const outHeaders = {};
      for (const [k, v] of Object.entries(up.headers)) {
        if (!HOP_BY_HOP.includes(k.toLowerCase())) outHeaders[k] = v;
      }
      res.writeHead(up.statusCode || 502, outHeaders);
      up.pipe(res);
      up.on('end', resolve);
      up.on('error', resolve);
    });
    upstream.setTimeout(20000, () => upstream.destroy(new Error('timeout')));
    upstream.on('error', err => {
      console.error('Lỗi proxy:', err.code || err.message);
      if (!res.headersSent) {
        res.status(502).json({ success: false, message: 'Không kết nối được tới máy chủ bot' });
      } else {
        res.end();
      }
      resolve();
    });
    if (body.length) upstream.write(body);
    upstream.end();
  });
};

// Giữ nguyên body (không để Vercel parse JSON/form)
module.exports.config = { api: { bodyParser: false } };
