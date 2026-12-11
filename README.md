# FixMyUnit - Frontend (KH5041CMD)

The website for FixMyUnit, a building maintenance tracker. Residents report repairs and follow
them to completion; the building manager (admin) manages units, residents, technicians and requests.
It is plain HTML, CSS and JavaScript (no build step) on top of the Bootstrap 5.3 stylesheet,
and talks to the JSON API in the `fixmyunit-backend` repository. Status changes arrive live
over a WebSocket, so a resident sees a notification the moment the manager updates a request.
A resident can also attach one PNG or JPEG photo (up to 2 MB) to a request.

## Pages

| Page | Who | What it does |
|---|---|---|
| `index.html` | everyone | landing page |
| `signup.html`, `login.html` | everyone | create an account and log in (checked in the browser and again on the server) |
| `resident.html` | resident | report a problem, list / filter / edit / cancel own requests, notifications |
| `admin.html` | building manager | requests with status and technician updates, units, residents, technicians, security log |
| `profile.html` | logged in | change name and password |

## Run it

1. Start the backend (see its README: `npm install`, set `.env`, `npm run db:setup`, `npm start`).
2. Put this folder next to the backend folder as `fixmyunit-frontend`. The backend serves it, so open
   `http://localhost:5000` (or `https://localhost:5000` when the backend runs with HTTPS).

Alternatively open the folder with VS Code Live Server on port 5500; the pages then call the backend on
port 5000 (`js/config.js`), and `http://localhost:5500` must be in the backend `CORS_ORIGINS`.

## Third-party plugins

| Resource | Used for |
|---|---|
| Bootstrap 5.3.3 (CSS and JS bundle, jsDelivr CDN, pinned with SRI hashes) | layout, forms, modals, tabs, toasts, dark theme |

No npm packages are needed for the frontend.

## Structure

```
css/style.css     colours and small tweaks
js/config.js      API address, WebSocket address, esc() HTML escaping
js/api.js         fetch wrapper (cookies, JSON, errors)
js/ui.js          navbar, toasts, form errors, theme cookie, WebSocket client, pagination
js/*.js           one script per page
```

## Security notes

- User text is always passed through `esc()` before it is put into HTML (XSS).
- The login token is an HttpOnly cookie, so page scripts can never read it.
- Pages use no inline scripts or styles, so the backend's Content-Security-Policy can block injected code.
- The theme and last filter are kept in an HttpOnly preferences cookie set by the backend.
