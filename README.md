# Ayush Sujit Patel – Quiz Builder

Generate multiple-choice quizzes on any topic with your own LLM API key.
Providers: OpenAI, Anthropic, Google Gemini, Groq, Mistral, DeepSeek, xAI, OpenRouter, Together AI.
Optional: Tavily web search (on by default, switch it off on the Create tab) so quizzes can use current information.

## New Features

### Export Quiz to Multiple Formats
Now you can export your quizzes to **DOCX**, **PPTX**, **PDF**, and **HTML** formats with one click:

- **DOCX**: Microsoft Word compatible document with proper formatting
- **PPTX**: PowerPoint presentation with title slide and question slides
- **PDF**: Print-ready document with all questions and answers
- **HTML**: Interactive web page you can share or open later

The export dropdown appears in both the Library (quiz list) and Results (after taking a quiz) screens.

## Setup

### Install dependencies

```bash
npm install
```

### Configure API keys

1. Copy `.env.example` to `.env` and fill in your API keys:

```bash
cp .env.example .env
```

2. Edit `.env` with your actual keys:

```
OPENAI_API_KEY=sk-your-openai-key
GROQ_API_KEY=gsk-your-groq-key
# etc.
```

**⚠️ Never commit the actual `.env` file to version control** – it's already in `.gitignore`.

### Setting up .env File

Copy `.env.example` to `.env` and fill in your API keys:

```bash
cp .env.example .env
```

Edit `.env` with your actual keys:

```
OPENAI_API_KEY=sk-your-openai-key
GROQ_API_KEY=gsk-your-groq-key
# etc.
```

**⚠️ Never commit the actual `.env` file to version control** – it's already in `.gitignore`.

### Setting up for Vercel deployment

1. Push this folder to a GitHub repository.
2. In Vercel choose **Add New → Project**, import the repository, keep all defaults (Framework: Other), and click **Deploy**.
   Or from this folder run `npx vercel --prod`.

### Deploying with API Keys

**⚠️ CRITICAL: You MUST configure API keys in Vercel's dashboard!** Having a local `.env` file does NOT work on Vercel.

To set up API keys for Vercel deployment:

1. In your Vercel project dashboard, go to **Settings → Environment Variables**
2. Add each key (e.g., `OPENAI_API_KEY`, `GROQ_API_KEY`, etc.) with your actual API key values
3. Set the scope to "All" or "Production"
4. Redeploy your project

**Why 501/502 errors occur:** If you get a 501 or 502 error after deployment, it means:
- API keys are not configured in Vercel's environment variables, OR
- Keys are malformed (must be at least 8 characters, valid format)

You can still override keys by entering them directly in the app's UI (API keys tab) - these will take precedence over any environment variables.

## Run Locally

```bash
# Install dependencies (dotenv is required by the serverless functions)
npm install

# Run unit, rendering, and server tests
npm test

# Start the full-stack local server (serves UI + /api/config + /api/generate)
npm start
# or
npm run dev

# Alternatively, run via Vercel CLI
npx vercel dev

# Then open http://localhost:3000
```

For local development with `.env` keys, create a `.env` file in the project root before running `npm start` or `vercel dev`.

## Privacy

Keys are saved only in the visitor's browser (localStorage) if "Remember keys" is on. They are sent to `/api/generate`, forwarded to the chosen provider for that single request, and never logged or stored on the server.

Server-side `.env` keys (when configured) are loaded once at function initialization and never logged or stored beyond the request lifecycle.