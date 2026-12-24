# SignBridge

A React + TypeScript hackathon MVP for making a first conversation across a language barrier feel approachable. The working flow is a small, explicit phrasebook with sign-learning prompts, optional English voice input/output, and a local-only camera preview. It is **not** an automatic ISL translator or sign-recognition system.

## Project map

```text
src/
  app.tsx                 Main responsive experience and demo flows
  main.tsx                React entry point
  styles.css              Design system, layouts, dark theme, responsive states
  components/
    activity-chart.tsx    Lazy-loaded Recharts activity visualization
  lib/
    phrasebook.ts         Curated starter phrases and exact phrase matching
    integrations.ts       Supabase Auth/storage and optional PostHog analytics
supabase/
  schema.sql              Practice-session table, RLS policies, realtime setup
.env.example              Public client configuration template
```

## Run locally

Install Node.js 20+ and npm, then:

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

The app runs in a no-credential demo mode by default. Phrase search, phrasebook filters, theme switch, browser voice input/output, camera preview, and sample impact chart work without an account. Voice recognition depends on browser support and microphone permission; camera access requires `localhost` or HTTPS.

### Optional service setup

1. Create a Supabase project. Put its project URL and **anon/public** key in `.env.local` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Never put a service-role key in the browser app.
2. Run `supabase/schema.sql` in the Supabase SQL editor. Configure Google as an OAuth provider and add the local/deployed redirect URLs in Supabase Auth settings. Email sign-in uses a one-time email link.
3. Optional: create a PostHog project and set `VITE_POSTHOG_KEY` and `VITE_POSTHOG_HOST`. Tracked events are limited to phrase selection, phrase-not-found, voice input, spoken phrase, and camera-preview toggle. No raw camera feed is sent to analytics.
4. Restart the Vite server after changing environment variables.

Supabase stores a signed-in user's selected phrase and input text. The impact chart and initial count are clearly marked demo data; replace them with consented, aggregate product metrics before presenting them as real-world usage.

## What this MVP does / does not do

- **Works now:** curated starter phrase selection, English speech-to-text where supported, spoken phrase playback, email-link/Google sign-in when configured, per-user practice-session storage, optional PostHog events, and browser-local camera preview.
- **Not implemented:** live sign recognition, full-sentence machine translation, or verified ISL video lessons. The current phrase guides are illustrative prompts. Have fluent ISL users validate the signs and replace prompts with licensed, reviewed video assets before claiming sign-language accuracy.
- The camera is only a preview. It does not record, upload, or interpret video.

## Must-complete-before-demo checklist

- [ ] Run `npm run build`; check the app at mobile and desktop widths.
- [ ] Add the Supabase project URL/key, apply the schema, and test email link + Google OAuth redirect; or demo without sign-in.
- [ ] Verify mic and camera permission flows on the actual demo laptop/browser; have typed phrases ready if voice input is unsupported.
- [ ] Review each phrase and sign instruction with a fluent ISL user; use approved/licensed clips if showing actual signs.
- [ ] Replace or clearly keep the sample dashboard labeled **DEMO DATA**.
- [ ] Test one known phrase, an unsupported phrase, browser audio, sign-out, and a denied camera permission.
- [ ] Use HTTPS for a deployed demo; keep `.env.local` out of source control and configure only public client keys.

## 30-second judge walkthrough

1. **Open with the problem:** “A quick everyday question can become a barrier when two people don't share a language.”
2. **Show the core loop:** Type “I need help” (or tap its quick prompt), choose **Show me the sign**, and point out that the result is a phrase-learning prompt—not a claim of automatic interpretation.
3. **Show inclusion in both directions:** Use the microphone if browser speech recognition is available, then tap the speaker on the guide to hear the phrase.
4. **Show trust:** Turn on the camera preview and note that it stays in the browser and is not interpreted or uploaded.
5. **Close on scale:** Point at the phrasebook and demo-labeled activity panel; explain that the next milestone is community-validated ISL video lessons and Deaf-led testing.
