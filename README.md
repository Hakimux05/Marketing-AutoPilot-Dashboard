# AI-Powered Auto-Content & Ads Scheduler Dashboard

A single-page **Central Command Center** that lets a marketing team prepare, caption,
schedule and monitor social media content for Facebook and TikTok from one screen.

Built with plain HTML, CSS and JavaScript — **no build step, no dependencies, no server**.

---

## Running it

**With the backend (recommended):**

```powershell
python backend-services/server.py
# then open http://localhost:8000
```

Or use the helper script, which starts the server and opens the browser for you:

```powershell
.\scripts\start-dev.ps1              # Windows
./scripts/start-dev.sh               # macOS / Linux
```

**Frontend only:** double-click `frontend-dashboard/index.html`. The dashboard is fully
self-contained and works without the backend running.

Tested on Chrome, Edge and Firefox.

### Backend endpoints

| Method | Path | Response |
|--------|------|----------|
| `GET` | `/api/status` | `{"status": "Backend is running", ...}` |
| `GET` | `/api/health` | `{"status": "ok"}` |
| `GET` | `/` | the dashboard |

---

## The 7 core functions

| # | Function | Where it lives |
|---|----------|----------------|
| 1 | **Media Upload & Preview** — drag & drop images/video, instant thumbnails | `Content Hub` card |
| 2 | **AI Caption Generator** — 3 variations (Urgency / Casual / Professional) | `Copywriting Assistant` card |
| 3 | **Smart Hashtag Generator** — 8–10 relevant tags, click to toggle | Below the caption |
| 4 | **Platform Selection & Scheduling** — Facebook / TikTok / Both + date-time picker | `Platform & Schedule` card |
| 5 | **Post Preview** — popup mockup of the real post before it goes out | `Preview Post` button + live sidebar |
| 6 | **Publish / Schedule** — the glowing green execution button | Action bar |
| 7 | **Status Table** — every scheduled post, its platform, time and status | `Scheduled Posts Monitor` |

---

### 1. Media Upload & Preview

Drag a video or up to **10 images** straight from a folder onto the drop area, or click
to browse. Each file gets an immediate thumbnail. The first file is the **cover** — click
any other thumbnail to promote it, or hover and hit **×** to remove it.

The post name is auto-filled from the first filename (`baju_raya_video.mp4` → "Baju Raya Video").

### 2. AI Caption Generator

Click **Generate AI Caption**. The system reads the filenames to detect what the product is
(Raya, Batik, Kurung, Songket, Tudung, Kain) and writes three variations tuned to different goals:

- **Option A — Urgency / Sales:** *"Raya is coming! Limited stock, order now before it's gone!"*
- **Option B — Casual / Social:** *"Check out this new Batik style! Do you think it looks good for weddings?"*
- **Option C — Professional / Catalog:** *"Premium Batik Collection 2026. Direct from factory. Contact us for wholesale."*

Click a card to load it into the editable **Final caption** box — the AI writes the first
draft, you keep the last word. Hit **Regenerate** for a fresh set.

### 3. Smart Hashtag Generator

Generated alongside the captions, mixing core brand tags, product-specific tags, trending
tags and sales tags (e.g. `#BatikMalaysia #BajuRaya2026 #OOTD #HargaKilang`).
Click any tag to switch it off, or **⟳ Reroll** for a new set.

### 4. Platform Selection & Scheduling

Choose **Facebook**, **TikTok** or **Both**, then pick the exact date and time.
Four **prime-time presets** are one click away (Tonight 8 PM, Tomorrow 8:30 PM,
Friday 9 PM, Saturday 8 PM), and the dashboard tells you whether the slot you picked
is peak scrolling time (8–10 PM) or dead air.

### 5. Post Preview

The right-hand sidebar shows a **live mockup** that updates as you type. Before committing,
**Preview Post** opens a full popup — and if you chose *Both*, it shows the Facebook and
TikTok versions side by side, since they render very differently.

### 6. Publish / Schedule

- **Publish Now** — simulates an immediate upload. The post enters the table as
  ⚠️ *Pending*, then flips to ✅ *Posted* once the simulated API round-trip completes.
- **Schedule Post** — saves it as ✅ *Scheduled*. When the clock reaches the scheduled
  time, the built-in scheduler publishes it automatically and pops a notification.

After either action the composer clears itself, ready for the next post.

### 7. Dashboard Status Table

Every post with its cover thumbnail, name, caption snippet, platform badges, scheduled
time (plus a human-readable *"in 3 hours"*), and status. Filter by
**All / Scheduled / Pending / Posted**, preview any row (👁), force-publish it (⚡)
or delete it (×). Counters in the header give the manager an at-a-glance total.

The queue is saved to **localStorage**, so it survives a browser refresh.

---

## Project structure

```
Marketing-AutoPilot-Dashboard/
├── frontend-dashboard/        the single-page dashboard
│   ├── index.html             structure
│   ├── styles.css             dark theme, layout, animations, responsive rules
│   └── app.js                 all 7 functions — state, simulated AI, scheduler, table
│
├── backend-services/          server-side services
│   └── server.py              health API + static host (Python stdlib only)
│
├── scripts/                   developer tooling
│   ├── start-dev.ps1          start backend + open browser (Windows)
│   └── start-dev.sh           start backend + open browser (macOS/Linux)
│
├── infra-database/            database layer
│   └── schema.sql             posts, media, hashtags, accounts, audit log
│
├── .gitignore
└── README.md                  this file
```

`app.js` is organised in sections that map 1:1 to the seven functions above, so each
feature is easy to find and extend.

### Requirements

- **Python 3.8+** for the backend (no `pip install` needed — standard library only)
- Any modern browser for the frontend

---

## Notes & limitations

- **The AI and the publishing are simulated.** Nothing is uploaded and no post is ever
  sent to Facebook or TikTok. To make it real you would swap the caption generator for a
  call to the Claude API, and `publishNow()` / the scheduler `tick()` for calls to the
  Facebook Graph API and TikTok Content Posting API.
- **The scheduler only runs while the tab is open.** A real deployment needs a server-side
  cron job — the browser cannot wake itself at 8 PM.
- Media files themselves are not saved between sessions (browsers don't allow it without a
  server); the table stores a small baked-in JPEG thumbnail instead so rows still look right
  after a refresh.
