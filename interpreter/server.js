// 한국어 ⇄ 스페인어 음성 통역 서버 (의존성 없음, Node 18+)
// 브라우저가 보낸 녹음 → Whisper(언어 자동 감지 + 글자 변환) → 번역 → JSON 응답
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
loadEnvFile();

const PORT = Number(process.env.PORT) || 3000;
const KEY = process.env.OPENAI_API_KEY;
const API = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
const MODEL = process.env.TRANSLATE_MODEL || 'gpt-4o-mini';
const ACCESS_CODE = process.env.ACCESS_CODE || '';
const MAX_BYTES = 12 * 1024 * 1024;
const LANG = { korean: 'ko', spanish: 'es' };
const NAME = { ko: '한국어', es: '스페인어' };

function loadEnvFile() {
  let text = '';
  try { text = readFileSync(path.join(__dirname, '.env'), 'utf8'); } catch { return; }
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readBody(req) {
  const chunks = []; let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BYTES) throw Object.assign(new Error('too_large'), { status: 413 });
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

async function transcribe(audio, mime) {
  const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : mime.includes('wav') ? 'wav' : 'webm';
  const form = new FormData();
  form.append('file', new Blob([audio], { type: mime }), `speech.${ext}`);
  form.append('model', 'whisper-1');
  form.append('response_format', 'verbose_json'); // language, segments 포함
  const r = await fetch(`${API}/audio/transcriptions`, {
    method: 'POST', headers: { authorization: `Bearer ${KEY}` }, body: form,
  });
  if (!r.ok) throw Object.assign(new Error('stt_failed'), { status: 502, detail: await r.text() });
  return r.json();
}

async function translate(text, from, to) {
  const r = await fetch(`${API}/chat/completions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL, temperature: 0.2,
      messages: [
        { role: 'system', content: `You are a professional interpreter. Translate the user's ${NAME[from]} speech into natural spoken ${NAME[to]}. Output only the translation, with no quotes or notes.` },
        { role: 'user', content: text },
      ],
    }),
  });
  if (!r.ok) throw Object.assign(new Error('translate_failed'), { status: 502, detail: await r.text() });
  const data = await r.json();
  return (data.choices?.[0]?.message?.content || '').trim();
}

async function interpret(req, res) {
  if (!KEY) return send(res, 500, { error: 'no_key' });
  if (ACCESS_CODE && req.headers['x-access-code'] !== ACCESS_CODE) return send(res, 401, { error: 'bad_code' });
  const mime = (req.headers['content-type'] || 'audio/webm').split(';')[0];
  const audio = await readBody(req);
  if (audio.length < 2000) return send(res, 200, { empty: true });

  const stt = await transcribe(audio, mime);
  const text = (stt.text || '').trim();
  // 말이 없는 구간에서 Whisper가 지어내는 문장을 걸러냅니다.
  const segs = stt.segments || [];
  const silent = segs.length > 0 && segs.every((s) => s.no_speech_prob > 0.6);
  if (!text || silent) return send(res, 200, { empty: true });

  const lang = LANG[(stt.language || '').toLowerCase()];
  if (!lang) return send(res, 200, { unsupported: stt.language || 'unknown', original: text });
  const to = lang === 'ko' ? 'es' : 'ko';
  const translation = await translate(text, lang, to);
  send(res, 200, { original: text, language: lang, translation });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'GET' && url.pathname === '/api/config') {
      return send(res, 200, { needsCode: Boolean(ACCESS_CODE), ready: Boolean(KEY) });
    }
    if (req.method === 'POST' && url.pathname === '/api/interpret') return await interpret(req, res);
    if (req.method === 'GET') {
      const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      const file = path.join(__dirname, 'public', path.normalize(rel));
      if (!file.startsWith(path.join(__dirname, 'public'))) return send(res, 403, 'forbidden', 'text/plain');
      try {
        return send(res, 200, await readFile(file), TYPES[path.extname(file)] || 'application/octet-stream');
      } catch { return send(res, 404, 'not found', 'text/plain'); }
    }
    send(res, 405, { error: 'method' });
  } catch (e) {
    console.error(e.message, e.detail || '');
    send(res, e.status || 500, { error: e.message });
  }
});

server.listen(PORT, () => {
  console.log(`통역 서버 실행 중: http://localhost:${PORT}`);
  if (!KEY) console.log('경고: OPENAI_API_KEY가 설정되지 않았습니다 (.env 파일을 확인하세요).');
});
