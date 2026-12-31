// Vercel serverless function: reports which server-side API keys are configured in .env / environment variables.
// Only boolean presence flags are returned; API key values are never exposed.

require('dotenv').config();

const PROVIDER_ENV_VARS = {
  openai: 'OPENAI_API_KEY',
  anthropic: 'ANTHROPIC_API_KEY',
  gemini: 'GEMINI_API_KEY',
  groq: 'GROQ_API_KEY',
  mistral: 'MISTRAL_API_KEY',
  deepseek: 'DEEPSEEK_API_KEY',
  xai: 'XAI_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
  together: 'TOGETHER_API_KEY',
};

// Provider-specific minimum key lengths (based on real API key formats)
const PROVIDER_MIN_LENGTHS = {
  openai: 6,      // sk-... (at least 6 chars)
  groq: 8,        // gsk_... (at least 8 chars)
  anthropic: 10,  // sk-ant-...
  gemini: 10,
  mistral: 10,
  deepseek: 10,
  xai: 10,
  openrouter: 10,
  together: 10,
  tavily: 4,      // tvly-... (at least 4 chars)
};

function hasValidKey(envVar, providerId) {
  const value = String(process.env[envVar] || '').trim();
  if (value.length === 0) return false;
  const minLen = PROVIDER_MIN_LENGTHS[providerId] || 1;
  return value.length >= minLen;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Use GET.' });

  const providers = {};
  for (const [id, envVar] of Object.entries(PROVIDER_ENV_VARS)) {
    providers[id] = hasValidKey(envVar, id);
  }

  if (typeof res.setHeader === 'function') {
    res.setHeader('cache-control', 'no-store');
  }

  return res.status(200).json({
    providers,
    tavily: hasValidKey('TAVILY_API_KEY', 'tavily'),
  });
};