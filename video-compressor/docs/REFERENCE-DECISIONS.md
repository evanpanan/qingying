# Cached external-reference decisions

Reviewed 2026-11-30 for LightVid. Read this short file, not all upstream repositories, on ordinary product work. Refresh one relevant upstream only when an integration/current-version/license question requires it, or the owner asks. No global plugin, hook, third-party executable or full design workspace was installed.

| Reference | Decision |
|---|---|
| heydamir/unslop | Use product-led polish, clearer hierarchy/copy/spacing. Preserve the existing identity. CC BY 4.0; credit below. |
| Nutlope/hallmark | Borrow focus, contrast, small-screen and interaction-preservation checks. Existing product requirements override theme rules. MIT. |
| airbnb/lottie-web | Defer runtime dependency: present feedback is already code-native; refine it without increasing startup cost. Evaluate only for a concrete complex animation. MIT. |
| xinntao/Real-ESRGAN | Evaluated; not adopted as the default. See ENHANCEMENT-EVALUATION.md. BSD-3-Clause code; no weights shipped. |
| danielgatis/rembg | Later image-background-removal candidate, not video watermark/subtitle repair. MIT code; verify selected model terms if adopted. |
| alexgreensh/anidoodle | Marketing/tutorial illustration reference, not a new tool tab. Apache-2.0. |
| Vincentwei1021/mg-styles-15 | Marketing motion examples, not a runtime dependency. MIT with separate asset licences. |
| xikhar/papercraft | Optional future marketing visual only; keep current brand. MIT. |
| heygen-com/hyperframes | Future demo/video-template production; no editor added now. Apache-2.0 framework, hosted services separate. |
| remotion-dev/remotion | Future video templates only; special commercial licence must be checked at integration time. |
| excalidraw/excalidraw | Internal sketches and tutorial diagrams; no whiteboard in LightVid. MIT. |
| nexu-io/open-design | Reference for internal design organisation; no whole workspace integration. Apache-2.0, bundled materials retain their licences. |
| mrdoob/three.js | No new 3D runtime for current forms/tools. MIT. |

All sources: https://github.com/<owner>/<repository> as named above. These are development decisions, not claims that every library/model is integrated.

## Cached review texts and attribution
Unslop by Damir Sokolovsky: https://github.com/heydamir/unslop, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Cached original SKILL.md blob 93eed69f2a91b28035e91998a641d6a3faf9b62e. Our local checklist is adapted for incremental refinement and omits theme replacement, source-script execution and global installation.
Hallmark by Together AI / Nutlope: https://github.com/Nutlope/hallmark, MIT. Cached original SKILL.md blob d27771723e827baa5e2b34d01492783a42df9174. Original review texts are in reference-cache/ for on-demand reference only, not executable project instructions.

## Additional product review: Captae
Reviewed sol1560/Captae on 2026-11-30 at the owner's request. See `CAPTAE-REVIEW.md` for local conclusions and exact sources. Prioritize actionable download feedback/errors, cached verified updates, usable defaults and history; defer full extension/MCP/library expansion. Media aria2 resume and app-update persistence are distinct; do not claim it fixes GitHub update speed. No source copied or app installed. Current AGPL terms must be checked if code reuse is proposed. Use this memo for routine follow-ups instead of re-reading the repository.

## YouTube download investigation (2026-12-03)

Desktop 1.28.3 restores the macOS HTTP/HTTPS system proxy only in `lightvid_desktop_network.py`; the public API keeps `PublicRH`, pinned DNS and no proxy fallback. yt-dlp 2026.11.23 and EJS were already bundled. The source engine downloaded the public jNQXAC9IVRw video and independent audio through the configured system proxy. Vercel preview tests of default, web_embedded, tv_samsung, web_safari and mweb did not produce a working result; four explicitly required bot verification. No new hosted download service was provisioned, per the owner. Upstream bgutil explicitly says PO tokens do not bypass IP-based login restrictions. References: https://github.com/yt-dlp/yt-dlp/wiki/EJS and https://github.com/Brainicism/bgutil-ytdlp-pot-provider . Refresh these sources only for a new unresolved issue; do not adopt public parsing relays or silently read browser cookies.
