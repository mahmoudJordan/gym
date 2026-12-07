# LiftDay

A mobile-first, offline-capable PWA that tells a beginner bodybuilder exactly what to lift today, shows each exercise with a looping animation, and remembers the last weight for every exercise. Built from the "Bodybuilding Web App — Build Plan" (Dec 4, 2026), then extended with user-chosen training days, a larger exercise library, and optional accounts with cross-device sync.

Live: **https://ma7moud.net/gym/** (installable PWA) · plain HTTP alias: http://146.190.226.140/

All data lives on the device in IndexedDB and works offline. Signing in (optional) backs it up to the server and syncs it across devices.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # production build in dist/ (includes service worker + manifest)
npm run preview      # serve the production build on http://localhost:4173
npm test             # Vitest unit tests (progression, records, schedule, units)
npm run test:e2e     # Playwright: main flow, training days, account + sync (starts the real server)
npm run server       # API + static server on http://127.0.0.1:3100 (serves dist/ if built)
```

Local development with accounts: run `npm run server` in one terminal and `npm run dev` in another; Vite proxies `/api` to the server. The server needs Node 22.13+ (it uses the built-in `node:sqlite`).

First-time Playwright setup: `npx playwright install chromium`.

Screenshots of every screen: `SCREENSHOTS=1 npx playwright test screenshots` (written to `test-results/`).

## Stack

React 19 + TypeScript + Vite · Tailwind CSS v4 · Framer Motion · React Router (hash routing) · Zustand · Dexie (IndexedDB) · Recharts · vite-plugin-pwa · Vitest · Playwright.

Server: Node 22+ · Express 5 · SQLite via `node:sqlite` · scrypt password hashing · cookie sessions. One process serves the API and the built app.

## Layout

```
src/
  data/           exercises.json, programs.json, workouts.json (+ typed loader)
  db/index.ts     the only module that touches storage (Dexie). Swap/extend here for sync later.
  lib/
    progression.ts   pure: last-time summary, pre-fill suggestion, +step rule, PR detection, 1RM, streak
    schedule.ts      pure: which workout on which date, week strip statuses, missed-day detection
    units.ts         kg stored internally, lb only for display
    device.ts        wake lock, vibration, Web Audio beep (all fail silently)
  store/
    settings.ts      Zustand store over db settings
    workout.ts       active workout: every action persists to IndexedDB immediately
    auth.ts          account + sync: pushes the outbox, pulls server state, reloads stores
  lib/api.ts        fetch wrapper for the server (relative paths, works under /gym/)
server/index.js     Express API: /api/auth/*, /api/sync/push, /api/sync/pull, static dist/
deploy/             systemd unit, nginx config, deploy script for the droplet
  components/     AnimationPlayer, Stepper, NumPad, TimerRing, Sheet, WeekStrip, Celebration, ProgressChart…
  screens/        Onboarding, Today, Workout (incl. rest timer, list, edit-set), Summary,
                  ExerciseDetail, ExerciseHistory, Progress, Settings
public/anim/<exercise-id>/0.jpg, 1.jpg   start/end frames, bundled and precached
tests/e2e/        Playwright main flow + screenshot capture
```

## Changes after the plan (Dec 2026)

- **Training days are yours to pick.** Onboarding step 2 is a 7-day picker; Settings has the same picker. A program is now just a rotation of workouts (`programs.json` → `rotation.workoutIds`) applied to your chosen days in order, continuing across weeks. 1–3 days suggests Full Body Starter, 4+ suggests Upper / Lower; both can be overridden. Changing days keeps all history.
- **Exercise library grew from 38 to 81.** Every exercise now lists 2–5 alternatives ordered machine → free weight → bodyweight/band, so there is always a swap when equipment is busy or missing (for example lat pulldown → pull-up, chin-up, straight-arm pulldown, dumbbell pullover, inverted row; leg press → hack squat, goblet squat, Bulgarian split squat, step-up, lunge; leg curl → seated curl, Swiss-ball curl, Nordic curl, Romanian deadlift). The choices follow the consensus of the sources below; the programs themselves stay built on the standard compound lifts (squat, hinge, horizontal press, vertical pull, overhead press) those sources agree on.
- **Accounts and a server database.** Optional email + password account (Settings → Account, or the banner on Today). Every local write goes into an outbox; the app pushes it to the server after each change, on reconnect and when the tab becomes visible, then pulls the server state back. Deletes are soft on the server so other devices drop the record too. Signing in on a new device merges what that device already has into the account. Passwords are hashed with scrypt; sessions are httpOnly cookies valid 180 days. The active in-progress workout is never synced (it is device-local until finished).
- **Deployment.** See "Deploying" below.

Research used for the alternatives (blogs and trainer articles, not primary studies): [Bony to Beastly on the best muscle-building lifts](https://bonytobeastly.com/best-lifts-building-muscle), [Boxrox beginner full body plan](https://www.boxrox.com/?p=235851), [Muscle & Strength machine alternatives](https://www.muscleandstrength.com/articles/upper-body-gym-machine-alternatives), [Garage Gym Reviews lat pulldown alternatives](https://www.garagegymreviews.com/lat-pulldown-alternatives), [Legion leg press alternatives](https://legionathletics.com/leg-press-alternatives), [Healthline leg curl alternatives](https://www.healthline.com/nutrition/leg-curl-alternative), [Healthline leg extension alternatives](https://www.healthline.com/health/exercise-fitness/leg-extension-alternatives), [BarBend leg extension alternatives](https://barbend.com/leg-extension-alternatives/), [Livestrong dumbbell swaps for barbell lifts](https://livestrong.com/article/13732205-barbell-exercises-dumbbell-variations), [Breaking Muscle alternatives to the big 3](https://breakingmuscle.com/fitness/alternatives-to-the-big-3-lifts).

## Decisions the plan left open

These are the "simplest option" choices the plan asked to be noted here.

- **Defaults:** kg, full gym, 3 days/week (Full Body Starter), name "LiftDay", volt lime `#C6FF3D`, open assets, no sync.
- **Animations:** frames from [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (verified licence: **The Unlicense**, public domain, no attribution required). The two stills of each exercise are cross-faded with CSS. `AnimationPlayer` also accepts `gif`, `video` and `lottie` sources so assets can be upgraded by editing `exercises.json` only. Assets total about 4.7 MB and are precached by the service worker, so tutorials work in airplane mode. The dataset has no "hanging knee raise"; the "hanging leg raise" frames are used for it.
- **Rotation rule:** workouts rotate by date, not by history: the cycle index is `(weeks since 1 Jan 2024 × number of training days + training-day index) mod number of workouts`, so with three days Full Body Starter is A B A one week and B A B the next, regardless of what was skipped.
- **Missed day:** the most recent scheduled day earlier this week with no finished session is offered as "Do it today". Earlier weeks are not chased.
- **Pre-fill:** set *n* is pre-filled from set *n* of the last finished session. If every set hit the top of the rep range, the weight goes up one step (+2.5 kg, +5 kg for legs, per `weightStepKg`) and reps reset to the bottom of the range. Bodyweight exercises progress by +1 rep, timed ones by +5 s. Within a session the weight you just lifted carries to the next set.
- **First session loads:** an optional `startWeightKg` per exercise (empty bar, light dumbbells) seeds the very first set. This field is an addition to the plan's exercise record.
- **Records:** heaviest weight and best Epley 1RM (`weight × (1 + reps/30)`), weighted exercises only, strictly greater than every earlier set (ties don't re-celebrate, the first ever set is a baseline).
- **Streak:** counted in weeks: consecutive calendar weeks with at least one finished workout, ending with this week or last week.
- **Rest timer:** per-item `restSeconds` from the workout JSON (120 s compounds, 90 s pulls, 60 s isolation); the Settings default is used only when an item has none. The end time is stored, so a reload or a locked phone resumes the countdown and fires immediately if it already passed. On iOS the beep/vibration cannot fire while Safari is suspended; it plays when the app is reopened.
- **Routing:** `HashRouter` with `base: './'`, so the build works from any static host or sub-path (GitHub Pages included) with no rewrite rules.
- **Units:** kg stored; in lb mode the steppers move by 5 lb (10 lb for leg exercises) so the display stays on round numbers.
- **Swap:** an exercise can be swapped for one of its `alternativeIds` from the list sheet as long as no set has been logged for it. History stays per exercise id.
- **Sessions abandoned with zero sets are deleted**, not kept as `abandoned`.
- **Bundle:** chart-heavy screens (Progress, history, summary) are lazy-loaded.

## Phase status

| Phase | Status |
| --- | --- |
| 1 Foundation | done: tokens, tabs, storage module, typed JSON |
| 2 Today + programs | done: onboarding, week strip, rest card, missed day, choice persists |
| 3 Workout mode | done: steppers, keypad fallback, rest ring, wake lock, resume after reload, summary |
| 4 Progress memory | done: pre-fill, last-time line, +step hint, PR celebration, chart, calendar, streak, unit tests |
| 5 Tutorials | done: player component, 38 exercises with frames, cues and mistakes, detail screen, swap |
| 6 Polish & ship | done: PWA, celebrations, kg/lb, export/import, reduced motion, Playwright, deployed to the droplet |
| + Training days, 81 exercises, accounts + sync | done |

## Deploying

The app runs on the DigitalOcean droplet `146.190.226.140` next to the services that were already there (nginx on 80/443 for ma7moud.net, the Node app on 8080, hala-gallery, fullcontrol-sync). Nothing of theirs was changed except one `include snippets/liftday.conf;` line inside the ma7moud.net 443 server block.

| Piece | Where |
| --- | --- |
| App + server files | `/opt/liftday/dist`, `/opt/liftday/server` |
| SQLite database | `/opt/liftday/data/liftday.sqlite` (back this file up) |
| Service | `liftday.service` (systemd, `Restart=always`, enabled at boot), Node 24 from `/opt/node24`, listens on 127.0.0.1:3100 |
| HTTPS | `https://ma7moud.net/gym/` via the existing Let's Encrypt cert, snippet `/etc/nginx/snippets/liftday.conf` |
| HTTP alias | `http://146.190.226.140/` via `/etc/nginx/sites-enabled/liftday-ip` (no service worker / install over plain HTTP) |

Redeploy from this folder:

```bash
DROPLET_PASS='<root password>' node deploy/deploy.cjs      # or DROPLET_KEY=~/.ssh/<key>
```

It builds, uploads a tarball, installs server dependencies, writes the unit and nginx files, restarts `liftday` and reloads nginx. Useful on the droplet: `systemctl status liftday`, `journalctl -u liftday -f`.

The GitHub Actions workflow for GitHub Pages is still in `.github/workflows/pages.yml` for a static-only mirror; it does not include the server.

Lighthouse (mobile, against `npm run preview`, 4 Dec 2026): performance 94, accessibility 100, best practices 100.

## Content

- Two programs: Full Body Starter (Mon/Wed/Fri, A/B alternating) and Upper / Lower (Mon upper 1, Tue lower 1, Thu upper 2, Fri lower 2).
- 81 exercises: everything the programs use plus 2–5 alternatives each (machine, free-weight and bodyweight/band options) for busy or missing equipment. Each record has muscles, equipment, 3–5 cues, 2 mistakes, animation, weight step and kind (`weighted`, `bodyweight`, `timed`).

Add a program or exercise by editing the JSON in `src/data`; `tsc` type-checks the files and the app warns in dev if a workout references an unknown exercise.
