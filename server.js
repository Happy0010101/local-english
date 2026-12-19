// Local English: serves the practice page and forwards chat requests to an
// OpenAI-compatible model. Users can bring their own API key (stored only in
// their browser), or you can put a key in .env to pay for everyone.
// Needs Node.js 18 or newer. No packages to install. Run: node server.js
const http = require('http');
const fs = require('fs');
const path = require('path');

// ---- read .env (simple KEY=VALUE lines) ----
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}
const E = process.env;
const PORT = Number(E.PORT || 3000);

// ---- providers users can connect with their own key ----
// Only these addresses are ever called, so the server can't be used to reach anything else.
const PRESETS = {
  openrouter: { name: 'OpenRouter', base: 'https://openrouter.ai/api/v1', model: 'deepseek/deepseek-chat', keyPage: 'https://openrouter.ai/settings/keys', oauth: true },
  deepseek: { name: 'DeepSeek', base: 'https://api.deepseek.com', model: 'deepseek-flash', keyPage: 'https://platform.deepseek.com/api_keys' },
  doubao: { name: '豆包 Doubao', base: 'https://ark.cn-beijing.volces.com/api/v3', model: '', keyPage: 'https://console.volcengine.com/ark', needsModel: true },
  qwen: { name: '通义千问 Qwen', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus', keyPage: 'https://bailian.console.aliyun.com/' },
  kimi: { name: 'Kimi', base: 'https://api.moonshot.cn/v1', model: '', keyPage: 'https://platform.moonshot.cn/console/api-keys', needsModel: true },
  zhipu: { name: '智谱 GLM', base: 'https://open.bigmodel.cn/api/paas/v4', model: '', keyPage: 'https://open.bigmodel.cn/usercenter/apikeys', needsModel: true },
};

// ---- optional: your own key in .env, used when a visitor hasn't connected one ----
const SERVER = [
  ['deepseek', E.DEEPSEEK_API_KEY, E.DEEPSEEK_MODEL],
  ['doubao', E.ARK_API_KEY, E.DOUBAO_MODEL],
  ['qwen', E.DASHSCOPE_API_KEY, E.QWEN_MODEL],
  ['openrouter', E.OPENROUTER_API_KEY, E.OPENROUTER_MODEL],
].map(([id, key, model]) => ({ id, key, model: model || PRESETS[id].model, base: PRESETS[id].base, name: PRESETS[id].name }))
  .filter(p => p.key && p.model);
const SERVER_DEFAULT = SERVER.find(p => p.id === E.DEFAULT_PROVIDER) || SERVER[0];

const ACCESS_CODE = E.ACCESS_CODE || '';               // only guards YOUR key; own-key users don't need it
const LIMIT = Number(E.RATE_LIMIT_PER_HOUR || 120);    // requests per IP per hour
const hits = new Map();
function allowed(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (list.length >= LIMIT) { hits.set(ip, list); return false; }
  list.push(now); hits.set(ip, list); return true;
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const sendJSON = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
async function readJSON(req) {
  let body = '';
  for await (const c of req) { body += c; if (body.length > 200e3) throw Object.assign(new Error('too_large'), { status: 413 }); }
  try { return JSON.parse(body); } catch { throw Object.assign(new Error('bad_json'), { status: 400 }); }
}
const ipOf = req => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

// Decide which model and key this request uses.
function target(req, data) {
  const own = data.own;
  if (own && own.key) {
    const p = PRESETS[own.provider];
    if (!p) return { error: 'unknown_provider' };
    const model = String(own.model || p.model || '').trim();
    if (!model) return { error: 'no_model' };
    return { base: p.base, key: String(own.key).trim(), model, provider: own.provider };
  }
  if (!SERVER_DEFAULT) return { error: 'not_connected' };
  if (ACCESS_CODE && req.headers['x-access-code'] !== ACCESS_CODE) return { error: 'access_code' };
  return { base: SERVER_DEFAULT.base, key: SERVER_DEFAULT.key, model: SERVER_DEFAULT.model, provider: SERVER_DEFAULT.id };
}
function upstream(t, messages, extra = {}) {
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t.key };
  if (t.provider === 'openrouter') { headers['HTTP-Referer'] = E.SITE_URL || 'http://localhost'; headers['X-Title'] = 'Local English'; }
  return fetch(t.base + '/chat/completions', { method: 'POST', headers, body: JSON.stringify({ model: t.model, messages, temperature: 0.7, ...extra }) });
}

async function chat(req, res) {
  const data = await readJSON(req);
  if (!allowed(ipOf(req))) return sendJSON(res, 429, { error: 'rate_limited' });
  const t = target(req, data);
  if (t.error) return sendJSON(res, t.error === 'access_code' ? 401 : 400, { error: t.error });
  if (typeof data.prompt !== 'string' || !data.prompt) return sendJSON(res, 400, { error: 'no_prompt' });
  let up;
  try { up = await upstream(t, [{ role: 'user', content: data.prompt }], { stream: true, max_tokens: 900 }); }
  catch (e) { return sendJSON(res, 502, { error: 'upstream_unreachable' }); }
  if (!up.ok || !up.body) {
    const detail = (await up.text().catch(() => '')).slice(0, 300);
    console.error(`[${t.provider}] ${up.status} ${detail.replace(/sk-[\w-]+/g, 'sk-***')}`);
    return sendJSON(res, 502, { error: up.status === 401 || up.status === 403 ? 'bad_key' : up.status === 402 ? 'no_balance' : 'upstream_error', status: up.status });
  }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Accel-Buffering': 'no' });
  const dec = new TextDecoder(); let buf = '';
  for await (const chunk of up.body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') continue;
      try { const x = JSON.parse(payload).choices?.[0]?.delta?.content; if (x) res.write(x); } catch {}
    }
  }
  res.end();
}

// Quick check that a key works: asks for a one-word reply.
async function test(req, res) {
  const data = await readJSON(req);
  if (!allowed(ipOf(req))) return sendJSON(res, 429, { error: 'rate_limited' });
  const t = target(req, { own: data.own });
  if (t.error) return sendJSON(res, 400, { error: t.error });
  try {
    const up = await upstream(t, [{ role: 'user', content: 'Reply with the single word OK.' }], { max_tokens: 20 });
    if (up.ok) return sendJSON(res, 200, { ok: true });
    return sendJSON(res, 200, { ok: false, error: up.status === 401 || up.status === 403 ? 'bad_key' : up.status === 402 ? 'no_balance' : up.status === 404 ? 'bad_model' : 'upstream_error', status: up.status });
  } catch { return sendJSON(res, 200, { ok: false, error: 'upstream_unreachable' }); }
}

// OpenRouter one-click connect: swap the code from the redirect for the user's own key.
async function openrouterExchange(req, res) {
  const data = await readJSON(req);
  if (!allowed(ipOf(req))) return sendJSON(res, 429, { error: 'rate_limited' });
  try {
    const up = await fetch('https://openrouter.ai/api/v1/auth/keys', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: data.code, code_verifier: data.verifier, code_challenge_method: 'S256' }),
    });
    const j = await up.json().catch(() => ({}));
    if (!up.ok || !j.key) return sendJSON(res, 400, { error: 'exchange_failed' });
    return sendJSON(res, 200, { key: j.key });
  } catch { return sendJSON(res, 502, { error: 'upstream_unreachable' }); }
}

const ROUTES = { '/api/chat': chat, '/api/test': test, '/api/openrouter-exchange': openrouterExchange };
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/config') {
    return sendJSON(res, 200, {
      presets: Object.entries(PRESETS).map(([id, p]) => ({ id, name: p.name, model: p.model, keyPage: p.keyPage, oauth: !!p.oauth, needsModel: !!p.needsModel })),
      server: SERVER_DEFAULT ? { name: SERVER_DEFAULT.name, model: SERVER_DEFAULT.model, needsCode: !!ACCESS_CODE } : null,
    });
  }
  const fn = ROUTES[url.pathname];
  if (fn && req.method === 'POST') {
    return fn(req, res).catch(e => { if (!res.headersSent) sendJSON(res, e.status || 500, { error: e.message || 'server' }); else res.end(); });
  }
  const pub = path.join(__dirname, 'public');
  const file = path.normalize(path.join(pub, url.pathname === '/' ? 'index.html' : url.pathname));
  if (!file.startsWith(pub)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(buf);
  });
}).listen(PORT, () => {
  console.log(`Local English is running: http://localhost:${PORT}`);
  console.log(SERVER_DEFAULT ? `Your key is set: ${SERVER_DEFAULT.name} (${SERVER_DEFAULT.model}) is used for visitors who haven't connected their own.` : 'Visitors connect their own AI key in Settings (no server key set).');
});
