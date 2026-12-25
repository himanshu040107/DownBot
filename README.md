# Downbot

A full-stack AI chat app with account registration, login, rotating sessions,
conversation history, streaming AI responses, and a protected account page.
Chat uses Groq for conversation titles, Cohere for responses, and a Tavily MCP
server for search tools. OAuth, email verification, and password reset are not
implemented.

## Features

- Register and sign in with email/password; view and refresh your account profile.
- Secure, HTTP-only refresh-cookie sessions with token rotation and logout.
- Create conversations, revisit message history, and stream assistant replies.
- Use Groq to title new conversations, Cohere to generate replies, and Tavily
  search tools through its remote MCP server.
- Save user-specific context for use across conversations.
- Responsive interface with light and dark color palettes.

## Tech stack

React, Vite, Redux Toolkit, Tailwind CSS, Express, MongoDB/Mongoose, JWT,
bcryptjs, LangChain, Groq, Cohere, and Tavily MCP.

## Run locally

Requirements: Node.js **22.22+**, npm, and MongoDB. MongoDB can run locally or
you can configure a MongoDB Atlas connection string.

```sh
npm ci
cp backend/.env.example backend/.env
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
# Run the command twice. Put different values in ACCESS_TOKEN_SECRET and
# REFRESH_TOKEN_SECRET in backend/.env. Start MongoDB and set MONGODB_URI.
# For AI chat, also configure GROQ_API_KEY, COHERE_API_KEY, and TAVILY_URL.
npm run dev
```

Open **http://127.0.0.1:5173**. The API listens on port **5001** (avoiding macOS AirPlay's port 5000). Keep the same
hostname while testing; switching between localhost and 127.0.0.1 changes cookies.
Do not commit `.env` or use the same signing secret for both token types.
Authentication works without AI settings; sending chat messages requires all
three AI settings above.
`TAVILY_URL` must be a full remote MCP URL, with your Tavily key in the query
string, for example `https://mcp.tavily.com/mcp/?tavilyApiKey=YOUR_TAVILY_API_KEY`.
Replace the placeholder with your own key and keep the URL in `backend/.env`.

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB connection string. |
| `ACCESS_TOKEN_SECRET` | Yes | Signing secret, at least 32 characters. |
| `REFRESH_TOKEN_SECRET` | Yes | A different signing secret, at least 32 characters. |
| `GROQ_API_KEY` | For chat | Generates titles for new conversations. |
| `COHERE_API_KEY` | For chat | Generates assistant responses. |
| `TAVILY_URL` | For chat | Full Tavily remote MCP URL, including its API key query parameter. |
| `FRONTEND_ORIGIN` | For split hosting | Exact HTTPS origin of the deployed static frontend, with no path or trailing slash. |
| `VITE_API_ORIGIN` | For split hosting | Backend origin injected when building the frontend, such as `https://your-api.onrender.com`. |
| `NODE_ENV`, `PORT` | No | Defaults to `development` and `5001`. |

Keep all real credentials in `backend/.env`. The committed
[`backend/.env.example`](./backend/.env.example) is only a placeholder template.

## Architecture

```text
backend/src/
  routes/ -> controller/ -> DAO/ -> models/
  config/       environment validation and database connection
  middleware/   authentication, validation, centralized failures
  validators/   express-validator rules
  utils/        JWT, response helpers, AppError
  types/        shared JavaScript JSDoc domain/response contracts
  services/     AI model, search, and user-context integrations

frontend/src/
  app/          application routing and Redux store
  features/auth/
    API/        Axios requests and single-flight refresh/retry
    State/      Redux Toolkit auth slice
    Hooks/      form state, validation, API orchestration, session lifecycle
    UI/         pages and presentational components
  features/conversation/
    API/        authenticated conversation requests and SSE parsing
    State/      conversation and streaming state
    Hooks/      conversation lifecycle and stream cancellation
    UI/         chat, message history, and composer
```

Each frontend feature owns its API, State, Hooks, and UI layers. UI components
never call APIs or dispatch Redux actions directly. Hooks connect API and State.
The API layer receives session callbacks rather than importing the store.

The backend uses JavaScript ES modules, JSDoc contracts, and Node's native watch
mode. Authentication logic is kept in controllers and DAOs; AI integrations live
in the service layer.

## Proxy, cookies, and sessions

All browser requests use relative `/api/v1/...` URLs. Vite forwards `/api`:

```js
server: {
  proxy: {
    '/api': { target: 'http://127.0.0.1:5001', changeOrigin: true }
  }
}
```

Local development uses Vite's `/api` proxy, so the browser talks to one origin.
If the backend port changes, update the target in
[frontend/vite.config.js](./frontend/vite.config.js). For separate production
origins, set `VITE_API_ORIGIN` on the static frontend and `FRONTEND_ORIGIN` on
the API. The API allows credentialed CORS only from that exact frontend origin.

- Access JWTs expire after 15 minutes and live only in Redux memory, not local or
  session storage. Reload restores the session through the refresh cookie.
- Refresh JWTs expire after seven days. The HTTP-only cookie uses
  `SameSite=Strict` for same-origin hosting, or `SameSite=None` plus `Secure`
  when `FRONTEND_ORIGIN` enables split-origin hosting. Its path is
  `/api/v1/auth`.
- One active refresh session per account. A new login replaces the previous one.
- Rotation checks the stored token and uses an atomic compare-and-swap. Unique
  JWT IDs prevent identical same-second tokens. Old cookies cannot be replayed.
- Logout removes the stored refresh token and browser cookie. Already-issued
  access tokens remain valid until their 15-minute expiry (stateless JWT behavior).
- Concurrent refresh requests in one tab share a promise. Separate tabs/devices
  do not coordinate rotations; a losing tab must sign in again.
- Passwords use bcrypt with 10 rounds. Registration requires 8+ characters,
  a letter, a number, and at most 72 UTF-8 bytes to avoid bcrypt truncation.
- Failed login/registration attempts are rate limited to 30 per IP per 15 minutes.
  The limiter is in-memory; use a shared store for multiple API instances.
- Outages show actionable errors instead of silently appearing signed out.

## Validation

```sh
npm run lint
npm test
npm run build
```

Backend tests launch an isolated MongoDB through `mongodb-memory-server`; the
first run may download a MongoDB binary. An installed binary can be reused:

```sh
MONGOMS_SYSTEM_BINARY="$(command -v mongod)" npm test
```

Tests cover the auth lifecycle, generic credential errors, validation, safe
response shapes, cookie options, token replay/concurrency, session revocation,
Axios retry behavior, route guards, and form failure states.
There is no TypeScript compilation step; ESLint, integration tests, and Vite's
production build validate the JavaScript implementation.

## Production

The backend is an API service; the frontend is a Vite static site. For separate
Render services, use two custom subdomains on the same domain (for example
`app.example.com` and `api.example.com`). The default `*.onrender.com` service
domains are separate sites for browser-cookie purposes; third-party cookie
blocking can prevent refresh sessions from working between them.

1. Create a Render Web Service with build command `npm ci` and start command
   `npm start -w backend`.
2. Set the API environment variables in the Web Service: `NODE_ENV=production`,
   `MONGODB_URI`, two distinct signing secrets, all three AI settings, and
   `FRONTEND_ORIGIN` set to the Static Site's exact HTTPS origin.
3. Create a Render Static Site from the same repository with build command
   `npm ci && npm run build` and publish directory `frontend/dist`.
4. Set `VITE_API_ORIGIN` in the Static Site's build environment to the API's
   HTTPS origin, then redeploy. Add a `/*` to `/index.html` rewrite for client
   routes such as `/login` and `/chat`.

The frontend API origin is public configuration, not a secret. Keep database
credentials and provider keys only in the Web Service's environment settings.
For same-origin hosting instead, route `/api/*` to the API and serve the frontend
from the same HTTPS origin; leave `VITE_API_ORIGIN` and `FRONTEND_ORIGIN` unset.
The Vite development proxy is not a production server. Locally, `dotenv` reads
`backend/.env` when present. Before deploying behind a proxy, configure Express
`trust proxy` for the actual trusted proxy topology so IP rate limiting is
correct; do not blindly trust all proxies.

## Design

The [Google Stitch design](https://stitch.withgoogle.com/projects/11127232767386413252)
provided the off-white canvas, sage editorial panel, forest-green controls,
stacked-card artwork, and generous split layout. Registration and account views
share that visual language. Tailwind CSS styles the implementation; fonts are
self-hosted. AI model names on the account page describe the future direction,
not available integrations.

Light and dark themes follow the operating system's `prefers-color-scheme`
setting automatically. All colors are semantic tokens in
`frontend/src/styles.css`; the dark palette overrides those tokens in one media
query, so components never hard-code colors.

See [backend API documentation](./backend/README.md) for all request/response examples.
