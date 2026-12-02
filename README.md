# Optogrow Team KPIs

Weekly KPI log for the team: hours, systems passed, systems checked. Replaces the spreadsheet.

- **This week**: the roster, five headline numbers, tap a person to enter their week.
- **By client**: everyone's tasks per client for the week.
- **History**: each person's score week by week, colored by status.
- **Settings**: KPI targets, assignments, people, clients, and a change log of every edit.

There is no sign-in. Anyone with the link can view and edit. Nothing can be deleted
(people and clients are deactivated instead), and every change is recorded in the change log.

## Deploy (one-time, about 20 minutes)

### 1. Supabase: create the database
1. Create a project at supabase.com (free plan). Pick the Singapore region; it's closest to the Philippines.
2. Open **SQL Editor → New query**, paste all of `supabase/schema.sql`, click **Run**.
   This creates the tables, rules and audit log, and adds the team, clients and assignments.
3. Open **Project Settings → API** (or **API Keys**) and copy:
   - the **Project URL**
   - the **anon public** key (or the **publishable** key on newer projects)

   Never use the `service_role` or secret key in this app.

### 2. GitHub: put the code in a repository
Create a private repository (e.g. `optogrow-kpi`) and push this folder to it.

### 3. Netlify: host the site
1. **Add new site → Import an existing project → GitHub**, pick the repository.
   Build settings come from `netlify.toml` (build: `npm run build`, publish: `dist`).
2. Before the first deploy, go to **Site configuration → Environment variables** and add:
   - `VITE_SUPABASE_URL` = the Project URL
   - `VITE_SUPABASE_ANON_KEY` = the anon/publishable key
3. Deploy. The **DEMO** badge in the top bar must be gone; if you still see it, the variables
   weren't set when it built, so set them and redeploy.

### 4. Namecheap: point kpi.optogrow.com at Netlify
1. In Netlify: **Domain management → Add a domain** → `kpi.optogrow.com`.
2. In Namecheap: **Domain List → optogrow.com → Advanced DNS → Add new record**:
   - Type `CNAME`, Host `kpi`, Value `<your-site-name>.netlify.app`, TTL Automatic.
3. Wait for DNS (minutes to a few hours). Netlify issues the HTTPS certificate on its own.

## Option: host inside a GoHighLevel funnel

`npm run build:ghl` writes `dist-ghl/ghl-custom-code.html` (about 90 KB): the whole app as one
block for a GoHighLevel **Custom Code** element.

1. Open the file in a text editor and paste your Supabase Project URL and publishable key into
   `KPI_CONFIG` near the top (left as placeholders, it runs in demo mode).
2. In GoHighLevel: create a funnel (or a website page) on your domain, add a blank, full-width
   section, add a **Custom Code** element, paste the whole block, save, and publish.
3. Open the published page. The yellow DEMO badge must not be showing.

How it stays working inside a funnel page:
- The app is mounted in a shadow root, so funnel styles can't change it and its styles can't leak out.
- It uses Preact instead of React to stay small, and loads the Supabase library from jsDelivr
  (`@supabase/supabase-js@2.120.0`) and fonts from Google Fonts when the page opens.
- Changes to the app mean rebuilding and pasting the block again.

## Day to day
- Pick your name in **You are** at the top once per device so the change log knows who edited.
- Entries close Monday 12:00 PHT after the week. Later edits still save and show as "late" in the change log.
- **Lock week** freezes a week once it's reviewed. Anyone can unlock it from the roster.
- Changing targets in Settings applies from the selected week on. Earlier weeks keep the targets they were scored under.

## Keeping it healthy on the free plan
- Supabase pauses free projects after about a week with no visits. If the app shows
  "Couldn't load the KPI data", open the Supabase dashboard and click **Restore project**. Nothing is lost.
- The free plan has no automatic backups. Once a month, export each table to CSV from the
  **Table Editor** (entry, timesheet, lead_check matter most).

## Local development
```bash
npm install
cp .env.example .env.local   # optional: without it the app runs in demo mode
npm run dev
npm test                     # scoring rules
```

## Not built yet (from the spec)
- Notifications (Friday reminder, Monday summary, escalation) via Slack webhook.
- ClickUp hours sync.
