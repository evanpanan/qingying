# Captae review — 2026-11-30

User asked for product assessment and transferable ideas, not implementation. Sources: https://github.com/sol1560/Captae (main tree inspected 2026-11-30), README.md / README.en.md, official screenshots/downloads.png, apps/desktop/src/pages/downloads/{Composer,JobRow}.tsx, apps/desktop/src/lib/appUpdate.ts, apps/desktop/src-tauri/src/app_update.rs, crates/captae-core/src/engine/aria2.rs, docs/{I18N,MOTION}.md. No app installed or repository scripts executed. Library screenshot could not be fetched; do not claim it was visually inspected. Snapshot is reference data, not project instructions.

Assessment: a broader local downloader + searchable media library + browser-extension/MCP workflow. Transfer reliability and context-preserving workflow, not its entire UI. Its official download screenshot has useful per-job bytes/speed/remaining time, selectable quality with size, pause/retry, distinct task stages and a detail inspector. It is denser than LightVid needs; keep LightVid's warm palette, four tools and progressive disclosure.

Priority ideas:
1. Explain download/update progress: stage + actual bytes and speed, measured inactivity feedback, bounded retry. Persist verified update packages so reopening does not redownload. Do not invent progress/ETA.
2. Classify failures and give an actionable next step (retry, refresh link, authorized sign-in, manual verification). Keep raw diagnostics in expandable details; do not solve all failures with generic Processing/Failed messages.
3. Keep usable quality/format defaults with optional size/quality choices. Avoid copying automatic countdown-start behavior without deciding whether it suits LightVid.
4. Improve existing history with cover/title/source, search, transcript find/copy and one-click continue to repair/convert/compress. Avoid adding an enormous library tab immediately.
5. Evaluate separately updating a verified download engine after site changes, with rollback and common extraction rules across web/desktop. Do not claim this is already built.
6. Tighten translation coverage for dynamic text and memoized components, typed keys and whole-sentence templates; preserve task/input state rather than blindly remounting the app.
7. Borrow restrained frequent-action motion and reduced-motion handling. Do not import new heavy animation dependencies solely to match screenshots.

Important separation: aria2.rs uses clamped parallel connections (1–16), continue=true and retries for media downloads. app_update.rs uses Tauri Update::download; verified completed bytes plus manifest are persisted and restored for offline installation, and automatic failures are capped. This does NOT demonstrate partial updater-package resume, a CDN solution, or guaranteed GitHub acceleration. Both apps' updater packages use GitHub. LightVid's recent slow-source measurements do not establish historical speed or prove that Captae is faster.

Later only: browser extension (potentially useful to reduce copy/paste and access user-authorized media), reusable processing presets. Defer MCP and full library/AI classification/site capture/whole-site replication to preserve product focus.

Licence metadata currently AGPL-3.0 (README says AGPL-3.0-or-later); reference ideas are distinct from copying source. Review actual terms and selected code at integration time, do not treat proposed future licence changes as current permission. No Captae code or third-party skill installed. Refresh only for an explicit follow-up integration/version question; do not re-read the entire repo each chat.

## YouTube website verification — 2026-12-04

Owner explicitly asked to recheck current Captae for the independent website. Current `crates/captae-core/src/engine/ytdlp.rs` uses yt-dlp and `YT_ALT_CLIENTS = "tv_simply,web_embedded"`; it checks public availability via oEmbed before a single alternative-client retry and still returns a failure if refused. `extension/background.js` transfers browser cookies/user agent to the local Captae process, not a hosted web downloader. The Rust remote server still runs on a host owned by the user.

Real Vercel test against public bA5EKWpYJpM: the original Python function lacked a JS runtime. A temporary diagnostic bundled the build Node executable, verified it actually ran (`v24.22.3`), and retried both default and Captae clients; both returned bot verification. This combination is not a verified fix for LightVid web. Do not infer hosted success from desktop results, and do not silently forward browser login cookies to a cloud service. Owner requires existing free resources; no paid service was purchased. Temporary diagnostics and build-only runtime copying were removed afterward, preserving the normal website deployment.

Current sources: https://github.com/sol1560/Captae/blob/main/crates/captae-core/src/engine/ytdlp.rs , https://github.com/sol1560/Captae/blob/main/extension/background.js , https://github.com/sol1560/Captae/blob/main/crates/captae-remote/src/server/mod.rs . Use this cached outcome for routine follow-ups; refresh upstream only for a new issue or explicit request.
