const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const htmlSource = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scriptMatch = htmlSource.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(scriptMatch, 'index.html must contain an inline <script> block');
const inlineScript = scriptMatch[1];

function createMockEnv(initialStorage = {}, options = {}) {
  const store = { ...initialStorage };
  const localStorage = {
    getItem(k) {
      return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null;
    },
    setItem(k, v) {
      store[k] = String(v);
    },
    removeItem(k) {
      delete store[k];
    },
  };

  function makeElement(tag, opts = {}) {
    const attrs = { ...(opts.attrs || {}) };
    const listeners = {};
    const children = [];
    let innerHTMLValue = '';
    let textContentValue = '';
    let contentFragment = null; // for template.content

    function serializeChildren(nodes) {
      return nodes.map(n => {
        if (n.nodeType === 3) return n.textContent || n.data || n.nodeValue || '';
        if (!n.tagName) return '';
        const tag = n.tagName.toLowerCase();
        const attrsStr = Object.entries(n.attrs || {}).map(([k,v]) => ` ${k}="${v}"`).join('');
        const childrenStr = serializeChildren(n.children || []);
        return `<${tag}${attrsStr}>${childrenStr}</${tag}>`;
      }).join('');
    }

    const el = {
      tagName: tag.toUpperCase(),
      id: opts.id || '',
      dataset: { ...(opts.dataset || {}) },
      attrs: attrs,
      children: children,
      get innerHTML() {
        if (innerHTMLValue) return innerHTMLValue;
        // Serialize children for innerHTML
        return serializeChildren(children);
      },
      set innerHTML(v) {
        innerHTMLValue = v;
        // Parse simple HTML to children for textContent extraction
        // For test purposes, we'll just store the raw HTML
      },
      get textContent() {
        if (textContentValue) return textContentValue;
        return children.filter(n => n.nodeType === 3).map(n => n.textContent).join('') +
               children.filter(n => n.tagName).map(n => n.textContent || '').join('');
      },
      set textContent(v) {
        textContentValue = String(v);
        innerHTMLValue = '';
        children.length = 0;
        if (v) children.push({ nodeType: 3, textContent: String(v), data: String(v), nodeValue: String(v) });
      },
      get content() {
        // For <template> elements, return a document fragment-like object
        if (tag.toLowerCase() === 'template') {
          if (!contentFragment) {
            contentFragment = {
              childNodes: [],
              firstChild: null,
              appendChild(child) {
                this.childNodes.push(child);
                this.firstChild = this.childNodes[0] || null;
                return child;
              },
              removeChild(child) {
                const idx = this.childNodes.indexOf(child);
                if (idx >= 0) this.childNodes.splice(idx, 1);
                this.firstChild = this.childNodes[0] || null;
                return child;
              }
            };
          }
          return contentFragment;
        }
        return null;
      },
      value: opts.value || '',
      checked: Boolean(opts.checked),
      classList: {
        _set: new Set(),
        toggle(cls, force) {
          if (force) this._set.add(cls);
          else this._set.delete(cls);
        },
        contains(cls) {
          return this._set.has(cls);
        },
        add(cls) { this._set.add(cls); },
        remove(cls) { this._set.delete(cls); },
      },
      setAttribute(k, v) {
        attrs[k] = String(v);
      },
      getAttribute(k) {
        return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null;
      },
      removeAttribute(k) {
        delete attrs[k];
      },
      appendChild(child) {
        children.push(child);
        innerHTMLValue = '';
        textContentValue = '';
        return child;
      },
      removeChild(child) {
        const idx = children.indexOf(child);
        if (idx >= 0) children.splice(idx, 1);
        innerHTMLValue = '';
        textContentValue = '';
        return child;
      },
      addEventListener(ev, fn) {
        listeners[ev] = listeners[ev] || [];
        listeners[ev].push(fn);
      },
      dispatch(ev, eventObj = {}) {
        (listeners[ev] || []).forEach((fn) => fn(eventObj));
      },
      closest(selector) {
        if (selector === 'button' && this.tagName === 'BUTTON') return this;
        if (selector === '[data-view]' && this.dataset.view) return this;
        if (selector === '[data-a]' && this.dataset.a) return this;
        return null;
      },
    };
    return el;
  }

  const appEl = makeElement('main', { id: 'app' });
  const yrEl = makeElement('span', { id: 'yr' });
  const navButtons = [
    makeElement('button', { dataset: { view: 'create' } }),
    makeElement('button', { dataset: { view: 'library' } }),
    makeElement('button', { dataset: { view: 'keys' } }),
  ];
  const navEl = makeElement('nav');
  const rootEl = makeElement('html');

  function createElement(tag) {
    if (tag === 'documentfragment' || tag === 'DocumentFragment') {
      return {
        childNodes: [],
        appendChild(child) {
          this.childNodes.push(child);
          return child;
        },
        removeChild(child) {
          this.childNodes = this.childNodes.filter((n) => n !== child);
          return child;
        },
      };
    }
    return makeElement(tag);
  }

  function createDocumentFragment() {
    return {
      childNodes: [],
      appendChild(child) {
        this.childNodes.push(child);
        return child;
      },
      removeChild(child) {
        this.childNodes = this.childNodes.filter((n) => n !== child);
        return child;
      },
      firstChild: null,
      get firstChild() { return this.childNodes[0] || null; },
    };
  }

  const document = {
    documentElement: rootEl,
    getElementById(id) {
      if (id === 'app') return appEl;
      if (id === 'yr') return yrEl;
      return null;
    },
    querySelector(sel) {
      if (sel === 'nav') return navEl;
      return null;
    },
    querySelectorAll(sel) {
      if (sel === 'nav button') return navButtons;
      return [];
    },
    createElement,
    createDocumentFragment,
    createTextNode: (text) => ({ nodeType: 3, textContent: String(text), data: String(text), nodeValue: String(text) }),
  };

  const sandbox = {
    document,
    localStorage,
    window: {
      matchMedia: () => ({ matches: false }),
    },
    confirm: () => true,
    fetch: options.fetch || (async () => ({ ok: true, json: async () => ({}) })),
    Boolean,
    Date,
    Math,
    JSON,
    Array,
    Object,
    String,
    Number,
    parseInt,
    Error,
  };

  vm.runInNewContext(inlineScript, sandbox);

  return { appEl, navButtons, navEl, yrEl, rootEl, store };
}

test('initial render outputs real HTML elements, not escaped markup', () => {
  const { appEl, navButtons, yrEl } = createMockEnv();
  assert.ok(appEl.innerHTML.includes('<h1>Create a quiz on any topic</h1>'), 'Expected unescaped <h1> tag');
  assert.ok(appEl.innerHTML.includes('<button class="pri" data-a="gokeys">'), 'Expected unescaped CTA button');
  assert.ok(!appEl.innerHTML.includes('&lt;h1&gt;'), 'HTML tags must not be entity-escaped');
  assert.equal(navButtons[0].getAttribute('aria-current'), 'page');
  assert.equal(navButtons[1].getAttribute('aria-current'), null);
  assert.equal(navButtons[2].getAttribute('aria-current'), null);
  assert.equal(String(yrEl.textContent), String(new Date().getFullYear()));
});

test('create view with API key clamps tampered localStorage count', () => {
  const cfg = {
    active: 'openai',
    keys: { openai: 'sk-test-1234567890' },
    models: { openai: 'gpt-4o-mini' },
    count: '99" onload="alert(1)',
    difficulty: 'medium',
  };
  const { appEl } = createMockEnv({ 'asp-llm-config-v1': JSON.stringify(cfg) });
  assert.ok(appEl.innerHTML.includes('<select id="prov">'), 'Expected provider select');
  assert.ok(appEl.innerHTML.includes('value="20"'), 'Expected tampered count clamped to 20');
  assert.ok(appEl.innerHTML.includes('<span class="num" id="cntv">20</span>'), 'Expected clamped count display');
  assert.ok(!appEl.innerHTML.includes('onload="alert(1)"'), 'Must not interpolate unescaped count');
});

test('library view escapes localStorage quiz id and title and supports play view', () => {
  const quizzes = [
    {
      id: 'q1" onclick="alert(1)',
      title: '<script>alert(1)</script> History',
      provider: 'openai',
      created: Date.now(),
      questions: [
        {
          q: 'What year did <b>Apollo 11</b> land?',
          o: ['1965', '1969', '1971', '1975'],
          a: 1,
          explanation: 'July 20, 1969.',
        },
      ],
    },
  ];
  const { appEl, navEl, navButtons } = createMockEnv({
    'asp-quizzes-v2': JSON.stringify(quizzes),
  });

  // Switch to Library view
  navEl.dispatch('click', { target: navButtons[1] });
  assert.equal(navButtons[1].getAttribute('aria-current'), 'page');
  assert.ok(appEl.innerHTML.includes('<h1>My quizzes</h1>'));
  assert.ok(
    appEl.innerHTML.includes('&lt;script&gt;alert(1)&lt;/script&gt; History'),
    'Quiz title must be HTML-escaped'
  );
  assert.ok(
    appEl.innerHTML.includes('data-id="q1&quot; onclick=&quot;alert(1)"'),
    'Quiz id must be attribute-escaped'
  );

  // Start quiz -> Play view
  const startBtn = {
    tagName: 'BUTTON',
    dataset: { a: 'play', id: quizzes[0].id },
    closest(sel) {
      return sel === 'button' ? this : null;
    },
  };
  appEl.dispatch('click', { target: startBtn });
  assert.ok(appEl.innerHTML.includes('Question 1 of 1'));
  assert.ok(appEl.innerHTML.includes('What year did &lt;b&gt;Apollo 11&lt;/b&gt; land?'));
});

test('keys view renders provider inputs properly', () => {
  const { appEl, navEl, navButtons } = createMockEnv();
  navEl.dispatch('click', { target: navButtons[2] });
  assert.equal(navButtons[2].getAttribute('aria-current'), 'page');
  assert.ok(appEl.innerHTML.includes('<h1>API keys</h1>'));
  assert.ok(appEl.innerHTML.includes('data-k="openai"'));
  assert.ok(appEl.innerHTML.includes('id="tav"'));
  assert.ok(appEl.innerHTML.includes('id="rem"'));
});

test('CSS uses high-contrast --muted for header and footer subtitles', () => {
  assert.match(htmlSource, /\.brand small\{[^}]*color:var\(--muted\)/);
  assert.match(htmlSource, /footer \.footer-brand small\{[^}]*color:var\(--muted\)/);
});

test('header and footer reference assets/logo.jpg and the asset exists on disk', () => {
  assert.match(htmlSource, /<img src="assets\/logo\.jpg"[^>]*class="logo"/);
  assert.match(htmlSource, /<img src="assets\/logo\.jpg"[^>]*class="footer-logo"/);
  const logoPath = path.join(__dirname, '..', 'assets', 'logo.jpg');
  assert.ok(fs.existsSync(logoPath), 'assets/logo.jpg should exist');
  assert.ok(fs.statSync(logoPath).size > 0, 'assets/logo.jpg should be non-empty');
});

test('create view unlocks when server .env has an LLM key and keys view reflects it', async () => {
  const { appEl, navEl, navButtons } = createMockEnv(
    {},
    {
      fetch: async (url) => {
        if (url === '/api/config') {
          return {
            ok: true,
            json: async () => ({ providers: { openai: true }, tavily: false }),
          };
        }
        return { ok: true, json: async () => ({}) };
      },
    }
  );
  await new Promise((r) => setImmediate(r));

  assert.ok(!appEl.innerHTML.includes('Add an API key first'), 'Create view should unlock with server LLM key');
  assert.ok(appEl.innerHTML.includes('<select id="prov">'), 'Provider dropdown should render');
  assert.ok(appEl.innerHTML.includes('<option value="openai" selected>OpenAI</option>'));

  navEl.dispatch('click', { target: navButtons[2] });
  assert.ok(appEl.innerHTML.includes('<span class="dot on"></span>OpenAI'));
  assert.ok(appEl.innerHTML.includes('placeholder="Configured via server (.env)"'));
});

test('create view unlocks when server .env has only a Tavily key', async () => {
  const { appEl, navEl, navButtons } = createMockEnv(
    {},
    {
      fetch: async (url) => {
        if (url === '/api/config') {
          return {
            ok: true,
            json: async () => ({ providers: {}, tavily: true }),
          };
        }
        return { ok: true, json: async () => ({}) };
      },
    }
  );
  await new Promise((r) => setImmediate(r));

  assert.ok(!appEl.innerHTML.includes('Add an API key first'), 'Create view should unlock with server Tavily key');
  assert.ok(appEl.innerHTML.includes('<select id="prov">'), 'Provider dropdown should fall back to PROVIDERS');
  assert.ok(appEl.innerHTML.includes('The quiz will use current web results about your topic.'));

  navEl.dispatch('click', { target: navButtons[2] });
  assert.ok(appEl.innerHTML.includes('<span class="dot on"></span>Tavily web search'));
  assert.ok(appEl.innerHTML.includes('placeholder="Configured via server (.env)"'));
});

test('create view unlocks when browser localStorage has only a Tavily key', async () => {
  const cfg = {
    keys: {},
    tavilyKey: 'tvly-browser-key-12345',
    useSearch: true,
  };
  const { appEl } = createMockEnv({ 'asp-llm-config-v1': JSON.stringify(cfg) });
  await new Promise((r) => setImmediate(r));

  assert.ok(!appEl.innerHTML.includes('Add an API key first'), 'Create view should unlock with browser Tavily key');
  assert.ok(appEl.innerHTML.includes('<select id="prov">'), 'Provider dropdown should fall back to PROVIDERS');
  assert.ok(appEl.innerHTML.includes('The quiz will use current web results about your topic.'));
});
