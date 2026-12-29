# SilkKite interface audit · 29 December 2026

The baseline is the local checkout including the response divider changes. React 19 and Vite load the marketing entry and lazy application shells. Tailwind utilities reference CSS variables in ui/tokens.css. Website.tsx combines website.css and launch.css. The public prerenderer uses the same React markup. No replacement router, font service or styling dependency is required.

## Priority 1 · Navigation and readability

- On /, MarketingChrome and LaunchProduct use a 1580px frame and an 82px header. Six orbiting links duplicate the product index and WebP cards. Sepia filters erase differences between the images. Replace the orbit with a sample from the existing Orders demo, preserve anchors, align the nav and use white cards.
- On /features, /api-load-testing, /api-security-testing, /api-monitoring, /api-mocking and /email-testing, repeated sand layers, large display type and pale demos obscure hierarchy. Give the interactive panels dark tokens, expose selection and status with text, and make tabs wrap for touch. Check keyboard controls and sticky offsets.
- On /help, /faq, /about, /contact, /privacy, /terms and unknown paths the same two stylesheets override page margins and sizes. Active FAQ padding moves the text and a second click cannot close it. Preserve legal draft labels, unify reading columns and remove obsolete field guide rules.
- /tools/json-formatter and /tools/sql-formatter inherit a separate fluid editor width. Align their public frame while keeping workspace tools fluid. Avoid clipping long code.

## Priority 2 · Workspace

- /home hosts login, registration, account recovery and invitation flows plus the dashboard, collections, environments, history, editor and inspector, tools, monitors, email, mocks, tests, runner, specs, AI, hooks, catalog and team/profile dialogs. /admin has an independent entry and /docs/:id has a separate document view. Use shared controls across these surfaces and keep density preferences and resize handlers.
- At 360px the right-aligned Appearance panel can extend left of the viewport. The 768px desktop toolbar has very little room for account names and search. Avoid fixed widths in popup and toolbar contents. Keep horizontal scrolling local to technical content.
- Both themes mix status and decorative colors. The marketing root even remaps success to copper. Buttons range from 32 to 50px, monospace families differ, and the two marketing files repeat literal colors. Consolidate tokens, use the bundled Inter and JetBrains Mono, retain the logo artwork, and test contrast including active and focus states.

## Priority 3 · Regression

Compare local Chromium captures in workspace output/playwright/before and after. Exercise simulated workflows, account preferences and responsive breakpoints, then check prerendered links, accessibility, asset size and tests. Use isolated API fixtures for signed-in views.
