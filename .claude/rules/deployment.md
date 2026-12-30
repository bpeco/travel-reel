# Deployment & Infrastructure

## Railway (2 projects)

| Project | Service | Stack | Port |
|---------|---------|-------|------|
| **reelify-backend** | api-node | Fastify 5.2.1 (Docker: Node 20 + Python3 + yt-dlp + ffmpeg) | 3000 |
| **reelify-scout** | api-python | FastAPI (Docker: Python 3.11-slim + uvicorn) | 8080 (via Railway PORT) |

| Environment | api-node URL | api-python URL |
|-------------|-------------|----------------|
| **Production** | `https://travel-reel-production.up.railway.app` | `https://travel-reel-production-dd8b.up.railway.app` |
| **Staging** | `https://api-node-staging.up.railway.app` | `https://api-python-staging-74cf.up.railway.app` |

### Node.js Dockerfile (backend/)
```
FROM node:20-slim AS builder     # Build TypeScript
FROM node:20-slim                # Runtime with Python3 + yt-dlp (from GitHub master) + ffmpeg
CMD ["node", "dist/index.js"]
```

### Python Dockerfile (backend-python/)
```
FROM python:3.11-slim
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "3001"]
```
Railway overrides port via `railway.json` startCommand: `uvicorn ... --port ${PORT:-8080}`

## EAS (Expo Application Services)

- **Project ID:** ac39e436-4ff7-4303-a19d-bd9be04619c7
- **CLI version:** >= 16.32.0
- **App scheme:** `reelify`
- **iOS bundle ID:** `com.reelify.app` (Apple Sign-In entitlement)
- **Android package:** `com.reelify.app`
- Auto-increment enabled for production builds

## Supabase (2 projects)

| Environment | Project Ref | URL |
|-------------|-------------|-----|
| **Production** | `kvhpipvfazcoihmjfryq` | `https://kvhpipvfazcoihmjfryq.supabase.co` |
| **Staging** | `nwddgqwahaumaxbycbxm` | `https://nwddgqwahaumaxbycbxm.supabase.co` |

- PostgreSQL with RLS on all tables (both environments)
- Storage: `trip-covers` bucket (public, 5MB, jpeg/jpg/png/webp)
- Auth: email/password + Google OAuth + Apple Sign-In
- Service role key used by backend for admin operations
- Staging is a separate free-tier project with identical schema (synced manually via migration files)

## Environment Variables

### Frontend (travel-reel/.env)
```
EXPO_PUBLIC_SUPABASE_URL
EXPO_PUBLIC_SUPABASE_ANON_KEY
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
EXPO_PUBLIC_GOOGLE_PLACES_API_KEY
EXPO_PUBLIC_GOOGLE_MAPS_API_KEY
EXPO_PUBLIC_API_URL
EXPO_PUBLIC_POSTHOG_API_KEY
EXPO_PUBLIC_POSTHOG_HOST
```

### Backend (backend/.env)
```
PORT
NODE_ENV
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
OPENAI_API_KEY               # Audio transcription only
ANTHROPIC_API_KEY            # Classification, extraction and vision
GOOGLE_PLACES_API_KEY
APPLE_CLIENT_ID              # Apple Sign-In
APPLE_TEAM_ID
APPLE_KEY_ID
APPLE_PRIVATE_KEY
SCOUT_API_URL                # Python service URL for chat proxy (required)
INTERNAL_API_SECRET          # Same value in both services (required)
YTDLP_COOKIES_BASE64         # Optional
DISABLE_REEL_LIMIT           # Leave unset: any non-empty value, even "false", removes the monthly limit
```

### Python Backend (backend-python/.env)
```
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
SUPABASE_JWT_SECRET
ANTHROPIC_API_KEY
GOOGLE_PLACES_API_KEY
INTERNAL_API_SECRET          # Same value as the Node backend
```

## Analytics

- **PostHog** (posthog-react-native 4.34.0)
- Integrated in `_layout.tsx` via PostHogProvider
- Events tracked throughout auth flows and key actions
