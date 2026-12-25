# Frontend architecture

- **App Router** with route groups: `(public)` login/register/verify/pending,
  `(app)` authenticated area, `(admin)` admin-only pages.
- **BFF pattern**: the browser only talks to same-origin `/api/*` route handlers.
  `/api/backend/[...path]` forwards allow-listed paths (`auth/`, `recordings`,
  `admin/`) to `API_URL`, attaching the JWT from the `bt_token` httpOnly cookie -
  the token never reaches browser JS. `/api/auth/login` sets the cookie;
  `/api/auth/logout` clears it. `src/middleware.ts` redirects cookie-less visits
  to protected routes.
- **A sign-in that lasts** (`src/lib/session.ts`, backend V6-0011): with "Keep me signed
  in", a second httpOnly cookie, `bt_refresh`, holds a refresh token. The middleware
  (before a page) and the proxy (before a call, or once after a 401 `unauthorized`)
  exchange it for a new access token and write both cookies again. Only the backend's
  `refresh_invalid` clears them; a renewal that could not be asked is a 503 `network`,
  so nobody is sent to the sign-in page for a network's fault. Logout revokes the
  refresh token, best effort. The proxy refuses `auth/login`, `auth/refresh` and
  `auth/logout`: what answers tokens is for the server's own routes.
- **Forms**: react-hook-form + zod (`src/lib/schemas.ts` mirrors backend
  contracts); multi-step registration (account -> demographics -> consent).
- **Data**: TanStack Query provider in `src/app/providers.tsx`.
- **UI**: minimal Tailwind primitives in `src/components/ui.tsx` (shadcn/ui
  deferred until the design settles).
