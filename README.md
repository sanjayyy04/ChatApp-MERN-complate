# ChatMe

ChatMe is a full-stack MERN chat application with direct messages, group conversations, friend requests, presence, typing indicators, delivery/read receipts, profile sharing, media attachments, web push notifications, and browser-based end-to-end encryption for direct messages.

The frontend is also a Progressive Web App (PWA) and can be installed on supported devices.

## Features

- Registration and login with email or phone
- JWT/session authentication with HTTP-only cookies
- User search and friend-request workflow
- One-to-one chat with text and attachment support
- Direct-message end-to-end encryption using Web Crypto (ECDH P-256 + AES-GCM)
- Message delivery and read status
- Typing indicators and online presence
- Private group creation, invite links, phone invites, and member management
- Group text and attachment messages
- Profile details, avatars, cover images, and notification preferences
- Web Push notifications for direct and group messages
- Optional unread-message digest email notifications
- Responsive desktop and mobile interface
- Docker Compose setup for MongoDB, API, and web frontend

## Security notes

- New passwords must contain at least 15 characters and no more than 72 UTF-8 bytes (the bcrypt input limit). Email syntax and phone-number validity are checked on both client and server; these checks do not prove mailbox or phone ownership.
- SMS verification is not configured. Registration does not currently require a phone OTP.
- Direct-message encryption uses the app's current custom Web Crypto implementation. It does not provide verified identity keys, forward secrecy, encrypted groups, or a production-grade recovery flow. Do not treat it as production-ready end-to-end encryption until replaced with an audited protocol and verified key management.

## Technology Stack

### Frontend

- React 19
- Vite 8
- React Router
- Axios
- Socket.IO Client
- React Bootstrap and custom CSS
- Web Crypto API
- vite-plugin-pwa
- Oxlint

### Backend

- Node.js 22
- Express 5
- MongoDB and Mongoose
- Socket.IO
- JWT and bcrypt
- Multer
- Web Push
- Optional Resend email delivery

### Deployment

- Docker and Docker Compose
- Nginx
- Render blueprint for the API
- GitHub Actions and GitHub Pages for the frontend

## Project Structure

```text
ChatMe/
├── client/                 # React/Vite PWA
│   ├── public/             # PWA and static assets
│   └── src/
│       ├── components/     # Chat, group, navigation, and profile UI
│       ├── context/        # Authentication and realtime state
│       ├── hooks/          # Search and UI hooks
│       ├── pages/          # Chats, groups, search, profile, and auth pages
│       └── services/       # API, Socket.IO, push, and E2EE helpers
├── server/                 # Express/Socket.IO API
│   ├── controller/         # HTTP request handlers
│   ├── middleware/         # Authentication, uploads, validation, rate limits
│   ├── models/             # Mongoose models
│   ├── routes/             # REST route definitions
│   ├── services/           # Auth, email, and push services
│   └── utils/              # Realtime, delivery, and shared helpers
├── Dockerfile              # Root API Docker image
├── docker-compose.yml      # Local MongoDB + API + web stack
├── render.yaml             # Render API blueprint
└── .env.example            # Docker Compose environment template
```

## Prerequisites

- Node.js 22 or later
- npm
- MongoDB, or Docker with Docker Compose

## Local Development

### 1. Configure the API

Create `server/.env`:

```dotenv
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017/crud-node
JWT_SECRET=replace-with-a-long-random-secret

NODE_ENV=development
APP_BASE_URL=http://localhost:5173
CLIENT_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://localhost:8080,http://127.0.0.1:8080

EMAIL_PROVIDER=console
LOG_EMAIL=true
```

Optional push-notification variables:

```dotenv
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:you@example.com
```

Generate VAPID keys with:

```bash
cd server
npx web-push generate-vapid-keys
```

Optional Resend email variables:

```dotenv
EMAIL_PROVIDER=resend
RESEND_API_KEY=
EMAIL_FROM=onboarding@resend.dev
```

In development, `EMAIL_PROVIDER=console` logs email payload summaries instead of sending them.

### Google Sign-In setup

Google sign-in uses Google Identity Services in popup mode. The browser first requests a short-lived, single-use nonce from `GET /api/auth/google/nonce`, then sends the returned ID token and nonce to `POST /api/auth/google`; the API verifies the token signature, issuer, audience, expiry, email verification, and nonce before creating or linking an account. Google-only accounts can sign in without a password; email/password registration remains unchanged.

1. In Google Cloud Console, create or select a project and configure the OAuth consent screen.
2. Create an OAuth client ID with application type **Web application**.
3. Add each frontend origin under **Authorized JavaScript origins**:
   - `http://localhost:5173` for Vite development
   - `http://localhost:8080` for Docker Compose
   - The deployed frontend origin, such as `https://sanjayyy04.github.io`
4. This integration uses the Google Identity Services popup flow; it does not use a redirect callback URL. Do not configure or expose a client secret for this flow.
5. Set the same client ID in the server `GOOGLE_CLIENT_ID` and frontend `VITE_GOOGLE_CLIENT_ID` variables.
6. For Render, add `GOOGLE_CLIENT_ID` to the API service environment and add `VITE_GOOGLE_CLIENT_ID` to GitHub repository **Settings → Secrets and variables → Actions → Variables** so Pages can embed the public client ID at build time.
7. For Docker Compose, set both variables in the root `.env` before building. For local development, set `GOOGLE_CLIENT_ID` in `server/.env` and `VITE_GOOGLE_CLIENT_ID` in `client/.env`.

The client ID is public by design; the backend uses it as the required token audience. Never put a Google client secret in frontend variables. Authentication continues to use the existing seven-day JWT session cookie and logout/session-revocation flow.

> Security: if MongoDB credentials have been committed or shared previously, rotate the database password and replace `MONGODB_URI` before running or deploying the application.

### 2. Start MongoDB

Use a local MongoDB installation or start it through Docker:

```bash
docker run --name chatme-mongo -p 27017:27017 -d mongo:7
```

### 3. Start the API

```bash
cd server
npm install
npm run dev
```

The API listens on `http://localhost:3000` by default.

Health check:

```text
GET http://localhost:3000/api/hello
```

### 4. Start the frontend

In another terminal:

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`.

By default, the frontend calls `http://localhost:3000`. To use a different API URL, set `VITE_API_URL` before starting or building Vite:

```dotenv
VITE_API_URL=http://localhost:3000
```

Use an empty value when Vite or Nginx should use same-origin API proxying.

## Docker Compose

Create a root `.env` based on `.env.example`, replace `JWT_SECRET` with a long random value, then run:

```bash
docker compose up --build
```

The stack exposes:

- Web app: `http://localhost:8080`
- API: `http://localhost:3000`
- MongoDB: `localhost:27017`

MongoDB and uploaded files are stored in Docker volumes.

Stop the stack with:

```bash
docker compose down
```

Add `-v` to also remove the MongoDB and uploads volumes.

## Frontend Commands

Run from `client/`:

```bash
npm run dev
npm run build
npm run preview
npm run lint
```

The production build is written to `client/dist/`.

## Backend Commands

Run from `server/`:

```bash
npm run dev
npm test
npm start
```

The server entry point is `server/index.js`.

## Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB connection URI |
| `JWT_SECRET` | Yes | JWT signing secret |
| `GOOGLE_CLIENT_ID` | For Google sign-in | Google OAuth Web client ID used to verify token audience |
| `PORT` | No | API port; defaults to `3000` |
| `NODE_ENV` | No | Runtime mode; affects cookies and email behavior |
| `CLIENT_ORIGINS` | No | Comma-separated CORS and Socket.IO origins |
| `APP_BASE_URL` | No | Public frontend URL used in emails and push links |
| `EMAIL_PROVIDER` | No | `console` or `resend`; defaults to `console` |
| `LOG_EMAIL` | No | Set to `false` to suppress console email logs |
| `RESEND_API_KEY` | For Resend | API key for email delivery |
| `EMAIL_FROM` | No | Sender address for Resend |
| `VAPID_PUBLIC_KEY` | For push | Web Push public VAPID key |
| `VAPID_PRIVATE_KEY` | For push | Web Push private VAPID key |
| `VAPID_SUBJECT` | No | VAPID contact subject |
| `UNREAD_EMAIL_BATCH_MS` | No | Unread-email batching delay |
| `UNREAD_EMAIL_MIN_INTERVAL_MS` | No | Minimum interval between digest emails |
| `VITE_API_URL` | No | Frontend API base URL |
| `VITE_GOOGLE_CLIENT_ID` | For Google sign-in | Public Google OAuth Web client ID rendered into the frontend |

## API Overview

The main API groups are:

- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/google/nonce`
- `POST /api/auth/google`
- `GET /api/profile`
- `GET/PUT/PATCH /api/users...`
- `GET/POST/PATCH/DELETE /api/friend-requests...`
- `GET/POST/DELETE /api/messages...`
- `GET/POST/PATCH/DELETE /api/groups...`
- `GET/POST/DELETE /api/push...`

Socket.IO handles realtime direct messages, group messages, typing, presence, delivery/read updates, friend requests, and social updates.

## Deployment

### Render API

`render.yaml` defines a Docker web service for the API.

Configure these environment variables in Render:

- `MONGODB_URI`
- `JWT_SECRET`
- `CLIENT_ORIGINS`
- `GOOGLE_CLIENT_ID` (when enabling Google sign-in)
- `APP_BASE_URL`
- optional email and VAPID variables

The service health check uses `GET /api/hello`.

### GitHub Pages Frontend

`.github/workflows/deploy-pages.yml` builds the frontend from `client/` on pushes to `main`.

The frontend uses:

- `/ChatApp-MERN-complate/` as the GitHub Pages base path
- a Render API URL, configurable through the `VITE_API_URL` repository variable
- `VITE_GOOGLE_CLIENT_ID` from the matching GitHub Actions repository variable
- `404.html` as the SPA route fallback
