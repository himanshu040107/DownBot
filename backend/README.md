# Downbot backend API

JavaScript ESM, Express, MongoDB/Mongoose, bcryptjs, and JWT. Run `npm ci` from
the project root, copy `backend/.env.example` to `backend/.env`, configure
MongoDB and distinct 32+ character token secrets, then run
`npm run dev -w backend` from the root.
`npm start -w backend` runs without watch mode. MongoDB connects before HTTP starts.
Authentication works without AI settings. Chat additionally requires
`GROQ_API_KEY`, `COHERE_API_KEY`, and `TAVILY_URL`; see the root README for setup.

Use the [frontend Vite proxy](../frontend/vite.config.js) for development:

```js
server: {
  proxy: {
    '/api': { target: 'http://127.0.0.1:5001', changeOrigin: true }
  }
}
```

Local development uses the Vite proxy, so no CORS configuration is needed.
For a separately hosted frontend, set `FRONTEND_ORIGIN` to its exact HTTPS
origin. The API enables credentialed CORS only for that origin and uses secure
`SameSite=None` refresh cookies in production. Set `VITE_API_ORIGIN` to the API
origin when building the static frontend. With separate Render services, use
custom frontend and API subdomains on the same registrable domain; the default
`*.onrender.com` hostnames may be treated as third-party sites, and browsers can
block their cookies. See the [root README](../README.md) for deployment steps.

## Conversations

All conversation routes require `Authorization: Bearer <access-jwt>`.

- `POST /api/v1/conversation` accepts a non-blank `content` string and an
  optional `conversation` MongoDB id:

  ```json
  {"content":"Help me plan a study schedule"}
  ```

  To continue an existing conversation, include `"conversation":"<id>"`.
  The response is a server-sent event stream. It first sends conversation
  metadata, then assistant response chunks:

  ```text
  data: {"conversationId":"<id>","title":"Study Schedule"}

  data: {"chunk":"Let's start by..."}
  ```

- `GET /api/v1/conversation` returns the signed-in user's conversations in the
  standard success envelope.
- `GET /api/v1/conversation/messages/:conversationId` returns that conversation's
  messages in the standard success envelope. Requests for another user's
  conversation return `404`.

Sending messages requires valid Groq, Cohere, and Tavily configuration. The
Tavily setting must be a full HTTP(S) MCP URL, for example
`https://mcp.tavily.com/mcp/?tavilyApiKey=YOUR_TAVILY_API_KEY`. Keep the URL
private because it contains the API key.

## Contract

Base path: `/api/v1/auth`. JSON requests use `Content-Type: application/json`.
Requests are plain objects; responses always use the success/error envelope.
All auth responses are `Cache-Control: no-store`.

The `user` object always contains only `id`, `name`, `email`, and `createdAt`.
Passwords and refresh tokens are never returned in JSON.

### POST /register

Request:

```json
{"name":"Alex Morgan","email":"alex@example.com","password":"thoughtful1"}
```

Response: `201`, with an HTTP-only `refreshToken` cookie:

```json
{
  "success": true,
  "message": "Account created",
  "data": {
    "user": {"id":"507f1f77bcf86cd799439011","name":"Alex Morgan","email":"alex@example.com","createdAt":"2026-01-02T00:00:00.000Z"},
    "accessToken": "<access-jwt>"
  }
}
```

Validation failure: `422`:

```json
{"success":false,"message":"Validation failed","errors":[{"field":"email","message":"Enter a valid email address"}]}
```

Duplicate email: `409`, with an `email` field error.

### POST /login

Request:

```json
{"email":"alex@example.com","password":"thoughtful1"}
```

Response: `200`, replacing the refresh cookie and the previous refresh session:

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {"id":"507f1f77bcf86cd799439011","name":"Alex Morgan","email":"alex@example.com","createdAt":"2026-01-02T00:00:00.000Z"},
    "accessToken": "<access-jwt>"
  }
}
```

Malformed input, unknown email, and wrong password all return `401`:

```json
{"success":false,"message":"Invalid credentials","errors":[]}
```

### POST /refresh

No request body. Send the `refreshToken` cookie (Axios uses `withCredentials`).
Response: `200`, with a rotated refresh cookie:

```json
{
  "success": true,
  "message": "Session refreshed",
  "data": {
    "user": {"id":"507f1f77bcf86cd799439011","name":"Alex Morgan","email":"alex@example.com","createdAt":"2026-01-02T00:00:00.000Z"},
    "accessToken": "<new-access-jwt>"
  }
}
```

Missing/revoked cookie: `401`:

```json
{"success":false,"message":"Session expired. Please sign in again.","errors":[]}
```

Invalid/expired JWTs return `401`, `"Invalid or expired token"`, and `errors: []`.

### POST /logout

No body. Send the refresh cookie. Response: `200`, with the same cookie path cleared:

```json
{"success":true,"message":"Logged out","data":{}}
```

No cookie is an idempotent success. A malformed/expired cookie returns `401`
and is still cleared. Stale cookies cannot invalidate newer sessions.

### GET /me

No body. Header: `Authorization: Bearer <access-jwt>`.

Response: `200`:

```json
{
  "success": true,
  "message": "Profile retrieved",
  "data": {
    "user": {"id":"507f1f77bcf86cd799439011","name":"Alex Morgan","email":"alex@example.com","createdAt":"2026-01-02T00:00:00.000Z"}
  }
}
```

Missing bearer token: `401`:

```json
{"success":false,"message":"Authentication required","errors":[]}
```

## Other failures

Unknown routes return `404`; malformed JSON `400`; bodies over 16 KB `413`;
excess failed credential attempts `429`. All failures include `errors`, even if
empty. Unknown failures are logged and return `500` / `"Internal server error"`.
Only non-production failure responses include `stack`.

Controllers own authentication decisions. DAOs encapsulate persistence.
AI model, MCP search, and user-context integrations live in `src/services/ai/`.
Shared domain and response contracts use JSDoc in `src/types/`, not TypeScript.
