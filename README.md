# Ayush Sujit Patel – Quiz Builder

Generate multiple-choice quizzes on any topic with your own LLM API key.
Providers: OpenAI, Anthropic, Google Gemini, Groq, Mistral, DeepSeek, xAI, OpenRouter, Together AI.
Optional: Tavily web search (on by default, switch it off on the Create tab) so quizzes can use current information.

## Structure
- `index.html` – the whole front end (no build step)
- `api/generate.js` – Vercel serverless function that calls the provider
- `vercel.json` – sets a 60 second limit for generation

## Deploy to Vercel
1. Push this folder to a GitHub repository.
2. In Vercel choose **Add New → Project**, import the repository, keep all defaults (Framework: Other), and click **Deploy**.
   Or from this folder run `npx vercel --prod`.

No environment variables are needed. Users enter their own keys in the app.

## Run locally
`npx vercel dev` then open http://localhost:3000

## Privacy
Keys are saved only in the visitor's browser (localStorage) if "Remember keys" is on. They are sent to `/api/generate`, forwarded to the chosen provider for that single request, and never logged or stored on the server.
