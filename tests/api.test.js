const test = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/generate.js');
const configHandler = require('../api/config.js');

function mockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

test('returns 405 for non-POST methods', async () => {
  const res = mockRes();
  await handler({ method: 'GET', body: {} }, res);
  assert.equal(res.statusCode, 405);
  assert.match(res.body.error, /POST/);
});

test('returns 400 for malformed JSON string body', async () => {
  const res = mockRes();
  await handler({ method: 'POST', body: '{not-valid-json' }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /Invalid JSON/i);
});

test('returns 400 for unknown provider', async () => {
  const res = mockRes();
  await handler(
    {
      method: 'POST',
      body: {
        provider: 'unknown-llm',
        apiKey: 'sk-valid-key-123456',
        model: 'gpt-4o-mini',
        topic: 'Solar System',
        count: 5,
      },
    },
    res
  );
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /Unknown provider/i);
});

test('returns 400 for invalid model, topic, and count', async () => {
  const base = {
    provider: 'openai',
    apiKey: 'sk-valid-key-123456',
    model: 'gpt-4o-mini',
    topic: 'Solar System',
    count: 5,
  };

  let res = mockRes();
  await handler({ method: 'POST', body: { ...base, model: 'bad model name!' } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /model/i);

  res = mockRes();
  await handler({ method: 'POST', body: { ...base, topic: 'a' } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /topic/i);

  res = mockRes();
  await handler({ method: 'POST', body: { ...base, count: 3 } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /5 and 20/i);

  res = mockRes();
  await handler({ method: 'POST', body: { ...base, count: 25 } }, res);
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /5 and 20/i);
});

test('returns 200 with validated quiz on successful provider response', async () => {
  const originalFetch = global.fetch;
  const fakeQuiz = {
    title: 'Solar System Quiz',
    questions: [
      {
        q: 'Which planet is closest to the Sun?',
        o: ['Mercury', 'Venus', 'Earth', 'Mars'],
        a: 0,
        explanation: 'Mercury is the innermost planet.',
      },
    ],
  };

  global.fetch = async () => ({
    ok: true,
    status: 200,
    async json() {
      return {
        choices: [{ message: { content: JSON.stringify(fakeQuiz) } }],
      };
    },
  });

  try {
    const res = mockRes();
    await handler(
      {
        method: 'POST',
        body: JSON.stringify({
          provider: 'openai',
          apiKey: 'sk-test-key-12345678',
          model: 'gpt-4o-mini',
          topic: 'Solar System',
          count: 5,
          difficulty: 'easy',
          useSearch: false,
        }),
      },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.title, 'Solar System Quiz');
    assert.equal(res.body.questions.length, 1);
    assert.equal(res.body.questions[0].a, 0);
    assert.equal(res.body.searchStatus, 'off');
  } finally {
    global.fetch = originalFetch;
  }
});

test('returns 502 when provider returns non-JSON content', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    status: 200,
    async json() {
      return { choices: [{ message: { content: 'Not JSON at all' } }] };
    },
  });

  try {
    const res = mockRes();
    await handler(
      {
        method: 'POST',
        body: {
          provider: 'openai',
          apiKey: 'sk-test-key-12345678',
          model: 'gpt-4o-mini',
          topic: 'Solar System',
          count: 5,
        },
      },
      res
    );
    assert.equal(res.statusCode, 502);
    assert.match(res.body.error, /JSON/i);
  } finally {
    global.fetch = originalFetch;
  }
});

test('propagates upstream error status code from provider', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: false,
    status: 401,
    async json() {
      return { error: { message: 'Invalid API key' } };
    },
  });

  try {
    const res = mockRes();
    await handler(
      {
        method: 'POST',
        body: {
          provider: 'openai',
          apiKey: 'sk-invalid-key-12345',
          model: 'gpt-4o-mini',
          topic: 'Solar System',
          count: 5,
        },
      },
      res
    );
    assert.equal(res.statusCode, 401);
    assert.match(res.body.error, /Invalid API key/i);
  } finally {
    global.fetch = originalFetch;
  }
});

test('GET /api/config returns 405 for non-GET methods', async () => {
  const res = mockRes();
  await configHandler({ method: 'POST' }, res);
  assert.equal(res.statusCode, 405);
  assert.match(res.body.error, /GET/i);
});

test('GET /api/config returns booleans for configured env keys without leaking key values', async () => {
  const keysToManage = [
    'OPENAI_API_KEY',
    'ANTHROPIC_API_KEY',
    'GEMINI_API_KEY',
    'GROQ_API_KEY',
    'MISTRAL_API_KEY',
    'DEEPSEEK_API_KEY',
    'XAI_API_KEY',
    'OPENROUTER_API_KEY',
    'TOGETHER_API_KEY',
    'TAVILY_API_KEY',
  ];
  const saved = {};
  for (const k of keysToManage) {
    saved[k] = process.env[k];
    delete process.env[k];
  }

  try {
    process.env.OPENAI_API_KEY = 's12345';
    process.env.GROQ_API_KEY = 'short'; // < 8 chars should be false
    process.env.TAVILY_API_KEY = 't999';

    const res = mockRes();
    await configHandler({ method: 'GET' }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.providers.openai, true);
    assert.equal(res.body.providers.groq, false);
    assert.equal(res.body.providers.anthropic, false);
    assert.equal(res.body.tavily, true);

    const serialized = JSON.stringify(res.body);
    assert.ok(!serialized.includes('s12345'), 'Must never leak LLM key');
    assert.ok(!serialized.includes('t999'), 'Must never leak Tavily key');
  } finally {
    for (const k of keysToManage) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
});