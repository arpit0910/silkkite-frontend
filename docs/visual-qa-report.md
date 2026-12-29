# Visual QA · 29 December 2026

Open [the local comparison gallery](../../output/playwright/silkkite-review.html) in a browser. The gallery, before and after directories live outside both repositories. Keep these together when transferring the handover. The page selector covers 37 views. Some additional views have only an after capture.

## Coverage and findings

Local Chromium with Playwright used the Vite app, isolated account fixtures, empty workspace lists and sample requests. The browser did not send mail or execute a live API, monitor, access check or load test. There are 87 baseline and 109 updated JPEGs. All files decoded successfully. Main captures use 1440, 768 and 360 CSS pixels. Public captures include the full page. Workspace captures show the current viewport.

The responsive sweep measured 29 views at 320, 360, 375, 390, 430, 768, 1024, 1280, 1440 and 1920px plus 844×390 landscape. The 319 records in after/checks.json showed zero document-level horizontal overflow. The sweep preceded final targeted adjustments. A bounding-box heuristic also reported contents of closed details menus. Open Appearance bounds were subsequently asserted at all eleven sizes. Long code, tables and editor tabs may scroll inside their panels.

| Surface | What changed and what was checked |
|---|---|
| Home | Compared the old orbit, card repetition and neutral demo with the Orders preview, white cards and dark playground. Loaded lazy images before the final homepage captures. Checked all six demo controls at 320px, hero headers and tests, keyboard Home in the demo, mobile menu Escape and FAQ collapse and reopen. |
| Features and workflow pages | Reviewed heading, preview, tab and grid positions at desktop, tablet and phone widths. Verified every prerendered internal destination and fragment. |
| Help, FAQ, company, legal and fallback | Checked reading layout, footer groups, draft labels and summary disclosure. Mobile company headings now use the shared page scale. |
| Formatters | Ran both sample formatters and verified output became available. The first JSON check timed out during development loading. Both passed on a repeat run. |
| Login, registration and admin | Captured the forms. Checked login focus and Escape dismissal. No credentials submitted. |
| Shared documentation | The initial fixture showed the unavailable state. A populated Orders fixture exposed a clipped form beside a long cURL example. After the grid fix, the main pane fit at 1440, 768 and 360px. The example retains its own scrollbar. |
| Workspace | Compared dashboard, request editor, inspector, Appearance, profile, tools, monitor list, email and runner. Additional captures include environments, history, mocks, runner load and security modes, workspace settings and team management. Tested the mobile drawer, light and dark themes, Bottom and Right placement, drag, reload, double-click, keyboard resize, Enter reset and narrow fallback. |

## Accessibility and limits

The token suite checks 56 text pairs at 4.5:1 and 12 control and focus pairs at 3:1. A browser calculation sampled visible direct text on solid backgrounds. It caught the selected workflow number at 2.73:1 and the request warning at 4.18:1. Both passed on recheck. The browser samples also covered the guides, catalogue, formatters, login, admin sign-in, shared documentation and light and dark request panes. This check excludes translucent backgrounds, image content, placeholders and disabled controls. Reduced motion was enabled for interaction checks.

These results do not establish full WCAG conformance. Screen-reader use, physical touch devices, Safari and Firefox, all role-specific screens, populated production data, third-party identity flows and every nested dialog state remain unverified. Workspace screenshots are fixture evidence only. No production deployment or production audit was performed.
