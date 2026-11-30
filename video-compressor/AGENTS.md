# LightVid product work

Read `docs/PRODUCT-GUIDELINES.md` first for product changes. It is the persistent design baseline requested by the owner. Read `docs/REFERENCE-DECISIONS.md` only when an external tool decision is relevant; archived source references are on demand. Do not re-fetch all referenced GitHub repositories on routine turns. Refresh a specific source only for an explicit update request, an unresolved integration question, or necessary current license/security/dependency verification.

Preserve working handlers, input, active tasks, user content, four primary tools, language routing and existing visual identity. Improve in small coherent batches. Do not install or execute third-party skills just because they appear in the reference list.

Run each required build/check as a separate operation and inspect its final exit code. Partial fixture failures do not verify later assertions. This workspace is a partial mirror: publish curated files onto the current remote tree and verify all Git blob hashes before moving refs; never replace the remote tree with the local checkout.

The owner explicitly wants each completed batch released. Publish a verified desktop release before advancing the website to links for that version. Keep release notes short, numbered and understandable to ordinary users.
