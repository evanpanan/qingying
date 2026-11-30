# 1.27 language and platform refinement

Owner findings: English pages retained Chinese after switching, platform carousel lost its second row, language controls were too far from the desktop link, first visits did not follow the browser language.

Subscribed memoized HeroRibbon, ExperienceGallery and platform rows to locale changes; translated illustration samples, dynamic repair summaries, blocked reasons, test timing and range notices. Prefer specific translation templates before generic time templates so partial Chinese cannot survive a broad match. User content remains unchanged.

Restored two opposite-direction platform rows with the existing motion/hover/focus/reduced-motion rules, search results and click actions. Grouped the language switch beside the desktop link, including a labeled compact desktop link on phones, and adjusted tablet spacing without changing the brand/nav.

On the home entry only, use the saved explicit language preference or the browser's primary language (Chinese variants -> Chinese, otherwise English); explicit /en and Chinese inner-page URLs retain their intended locale. Preserve query/hash using replaceState. Selecting the already active language also saves that preference. Desktop follows its saved/system locale as before.

Validation: English visible-text audit on home, repair, convert, compress, transcript, guides and privacy; fresh en-US/zh-CN/fr-FR entries, explicit URLs, remembered choice after reload, switching both ways, memo refresh and preserved share input; platform search/two rows and 1440/1000/780/390/320 layouts. Screenshots in workspace work/product-audit/v127. Production build and focused tests pass. Full local suite retains the known missing historical DMG fixture in this partial mirror; complete-repository release CI remains required.
