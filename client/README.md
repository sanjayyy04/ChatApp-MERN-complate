# ChatMe Frontend

This directory contains the React 19, Vite, and Socket.IO Progressive Web App for ChatMe.

See the [project README](../README.md) for setup, environment variables, Docker Compose, deployment, and backend documentation.

## Development

```bash
npm install
npm run dev
```

The frontend defaults to `http://localhost:3000` for the API during local development.

## Commands

```bash
npm run dev
npm run build
npm run preview
npm run lint
```

## Environment

Set `VITE_API_URL` to override the API base URL. An empty value uses same-origin `/api` requests, which is useful with the included Docker/Nginx setup.
