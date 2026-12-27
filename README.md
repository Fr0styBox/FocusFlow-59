# FocusFlow-59

English · [简体中文](README.zh.md)

A browser timer for **50 minutes of focus followed by a 10-minute break**. Built with React 19, TypeScript and Vite. The default experience uses bundled quotes, local CSS and system fonts. It requires no API key or external service.

## Run locally

Use Node.js 20.19+ on the 20.x line, 22.13+ on the 22.x line, or Node 24. The first install needs registry access or a populated npm cache.

```sh
npm ci
npm run dev
```

Open the URL Vite prints, normally <http://127.0.0.1:3000>. For an offline session, build once and serve the files locally with `npm run preview`. Keep the local server running to reload the page. There is no service worker, Windows installer or background process after closing the tab.

## Timer behavior

- **Settings** accept whole minutes. Saving clamps focus to 1–120 and breaks to 1–60. Blank or fractional values require correction. Idle phases update immediately. Running and paused phases retain their original duration until reset or transition. Escape discards edits and returns focus to the settings button.
- **Reset** stops the current phase at its full configured duration. **Skip** switches phases without counting or playing a completion reminder. Each phase has its own auto-start setting, including after a skip.
- **Background tabs and sleep** use a wall-clock deadline. The timer checks on each heartbeat, visibility change, page show and focus. A clock rollback cannot increase the last recorded time left. At expiry the next phase waits unless auto-start is enabled. With auto-start, a short delay consumes part of that phase. If the delay covers the entire next phase, the app credits only the original completion, sends at most one reminder and waits at the start of the next phase.
- **Reminders** use the tab title, a phase announcement and optional audio. Enable desktop notifications in settings to request browser permission on a secure origin. If blocked or unsupported, the timer and page reminders still work. A suspended browser can delay reminders until it wakes.
- **Today's count** includes only naturally completed focus sessions, using the local date of the deadline. The count resets at local midnight, or on wake. Settings, date and count are stored in `localStorage` under `focusflow-59` with `schemaVersion: 1`. Open tabs listen for changes. Concurrent writes are last-write-wins. Corrupt or unavailable storage falls back to defaults or in-memory operation. Reloading starts an idle focus phase.

## Optional AI quotes

Leave `VITE_GEMINI_PROXY_URL` unset for offline mode. To opt in, provide your own server route and set this **public path** in `.env.local`, then restart Vite or rebuild.

```dotenv
VITE_GEMINI_PROXY_URL=/api/motivation
```

Only same-origin paths with slash-separated letters (ASCII), digits, underscores and hyphens are accepted. Absolute URLs, double slashes, credentials, query strings, escapes and redirects are rejected. The CSP restricts scripts, styles and connections to the same origin. Serve the static files and the optional route on that origin. For production, also set a CSP response header with `frame-ancestors 'none'`.

The client sends a JSON POST with `{"mode":"WORK"}` or `{"mode":"BREAK"}`. Return JSON such as `{"message":"Take a short walk.","author":"FocusFlow"}`. After trimming, the message must be 1–200 characters and the optional author 1–60. A phase change cancels the previous request. Errors, invalid responses and a six-second timeout fall back to local quotes.

The proxy is outside this repository. Keep provider credentials exclusively on the server, validate origin and input, and rate-limit requests. Never put secrets in frontend environment files, paths or build variables.

## Verification

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Strict application, test and Vite config checks |
| `npm run lint` | ESLint, React Hooks and JSX accessibility rules, zero warnings |
| `npm test` | Offline Vitest and Testing Library suite with mocked browser and network APIs |
| `npm run test:coverage` | V8 coverage, minimum 90% statements and lines, 85% branches |
| `npm run build` | Create static files in `dist/` |
| `npm run check:build` | Check local module and CSS assets, CSP, CDN and key markers |
| `npm run preview` | Serve the build on loopback |

GitHub Actions runs the checks on Node 20 and 22 for pushes and pull requests. Builds use synthetic key markers to detect accidental injection.
