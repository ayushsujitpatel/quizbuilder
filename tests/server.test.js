const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../server');

async function startTestServer() {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

test('GET / serves index.html with 200', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/html/i);
    const html = await res.text();
    assert.match(html, /Quiz Builder/i);
    assert.match(html, /\/api\/config/);
  } finally {
    await close();
  }
});

test('GET /assets/logo.jpg serves image asset with 200', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/assets/logo.jpg`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /image\/jpeg/i);
    const buf = await res.arrayBuffer();
    assert.ok(buf.byteLength > 0);
  } finally {
    await close();
  }
});

test('GET /assets path traversal is blocked', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/assets/%2e%2e/.env`);
    assert.ok(res.status === 403 || res.status === 404);
  } finally {
    await close();
  }
});

test('GET /api/config returns 200 with provider and tavily boolean flags', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/config`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /application\/json/i);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const body = await res.json();
    assert.equal(typeof body.providers, 'object');
    assert.equal(typeof body.tavily, 'boolean');
    for (const key of ['openai', 'anthropic', 'gemini', 'groq', 'mistral', 'deepseek', 'xai', 'openrouter', 'together']) {
      assert.equal(typeof body.providers[key], 'boolean', `providers.${key} should be boolean`);
    }
  } finally {
    await close();
  }
});

test('POST /api/generate parses JSON body and validates input (400)', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ provider: 'unknown-provider', topic: 'Math' }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.match(body.error, /Unknown provider/i);
  } finally {
    await close();
  }
});

test('GET /api/unknown returns 404 JSON', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/unknown`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.ok(body.error);
  } finally {
    await close();
  }
});
