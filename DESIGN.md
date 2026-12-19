---
name: SilkKite
description: A connected developer workspace in motion.
colors:
  paper: "#f5f0e9"
  card: "#ffffff"
  card-hover: "#eee5da"
  ink: "#332b27"
  muted: "#705d51"
  rule: "#d6c7b8"
  copper: "#984b34"
  copper-hover: "#7e3d29"
  white: "#ffffff"
  night: "#1d1916"
  accent-light: "#e6a789"
  soft: "#c4afa0"
  action-ink: "#362117"
  selected: "#4c3c32"
  selected-text: "#f2e8df"
  status-good: "#984b34"
  status-review: "#953e29"
typography:
  display:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "clamp(50px, 6.1vw, 94px)"
    fontWeight: 600
    lineHeight: 1.04
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "clamp(30px, 3vw, 46px)"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "23px"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "16px"
    lineHeight: 1.65
  label:
    fontFamily: "Space Grotesk, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.4
  preview-code:
    fontFamily: "ui-monospace, monospace"
    fontSize: "13px"
    lineHeight: 1.8
rounded:
  control: "4px"
  button: "9px"
  preview: "16px"
  product: "18px"
  closing: "22px"
spacing:
  compact: "8px"
  control: "12px"
  small: "16px"
  medium: "24px"
  section: "80px"
components:
  button-primary:
    backgroundColor: "{colors.copper}"
    textColor: "{colors.white}"
    typography: "{typography.label}"
    rounded: "{rounded.button}"
    padding: "12px 20px"
    height: "50px"
  button-primary-hover:
    backgroundColor: "{colors.copper-hover}"
  button-small:
    backgroundColor: "{colors.copper}"
    textColor: "{colors.white}"
    rounded: "{rounded.button}"
    padding: "10px 16px"
  button-light:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.button}"
    padding: "12px 20px"
  preview-tab-active:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.selected-text}"
    padding: "13px 12px"
    height: "54px"
  button-launch:
    backgroundColor: "{colors.accent-light}"
    textColor: "{colors.action-ink}"
    rounded: "{rounded.button}"
    padding: "15px 22px"
    height: "54px"
---

# Design System: SilkKite

## Overview

**Creative North Star: "A connected developer workspace in motion"**

The public website presents six equally prominent capability groups through a warm charcoal product stage, sculptural illustrations and a clear path into working samples. Sand surfaces, light copper actions and restrained copper details connect the launch to the existing SilkKite mark. Motion expresses relationships between capabilities while explicit controls preserve the reader's pace.

The frontmatter records the public launch system in `src/marketing/launch.css`, layered over `website.css` and rendered by `Website.tsx` and `LaunchProduct.tsx`. Supporting public routes inherit this identity. The authenticated operational workspace retains its independent copper/sand themes, Inter and JetBrains Mono. Public formatter editors retain operational typography within public chrome.

**Key Characteristics:**

- A large two-line headline beside six connected illustrated capability nodes.
- Warm charcoal, sand and copper, with copper retained for secondary brand cues.
- Six equally weighted product stories with matching illustration scale and link hierarchy.
- Rounded tonal surfaces, gentle shadows and controlled interactive depth.
- Local illustrative samples and keyboard-accessible exploration with bounded intro motion.

## Colors

Primary launch actions use light copper on warm action ink in the header, hero and closing panel. Warm charcoal grounds those areas; soft text supports readable copy there. Copper remains the shared brand accent for ordinary public actions, light-surface focus and the footer mark. Ink, muted text, paper, white cards and pale hover surfaces form the neutral reading layer. Selected preview tabs use warm dark ink, light text and a copper underline. Success and review colors accompany text rather than replacing labels.

**The Surface Ownership Rule.** Keep public tokens scoped to the public site. The authenticated workspace owns its semantic tokens, independent themes and saved appearance preference.

## Typography

Self-hosted Space Grotesk (300–700, swap loading) supplies public headings, body and controls with sans-serif fallback. The launch headline uses the frontmatter display role, a deliberate two-line break and light copper emphasis. It scales to `clamp(48px,6.5vw,72px)` below 1150px, `clamp(54px,8.5vw,78px)` below 900px and `clamp(42px,10.8vw,62px)` below 600px. Supporting workflow page headings have their own smaller responsive scale.

Hero copy uses 18px type with 1.75 line height and a 46ch measure on desktop; general body copy follows the frontmatter role. Product titles use 24px type with 1.25 line height; proof lines remain smaller supporting text. Public code uses UI monospace. The authenticated interface and formatter editors retain Inter and JetBrains Mono; Arial is limited to sandboxed email HTML.

## Layout

The centered public container has a 1580px maximum and total horizontal inset of 88px, reducing to 56px at 1150px, 40px at 900px and 32px at 600px. Standard sections use 80px vertical rhythm, then 60px and 48px at the latter two breakpoints; the playground has its own 72/54/44px padding.

The hero pairs `.95fr` copy with `1.05fr` illustration space, becoming equal columns below 1150px and stacking with centered copy below 900px. The six product index links use six desktop columns and three columns below 900px. The scene is 590px high on desktop, 630px above 1600px, 500px below 1150px, 510px below 900px, 360px below 600px and 320px below 360px.

**The Equal Capability Rule.** Build & inspect, Test & validate, Load & simulate, Monitor & debug, Capture & inspect email, and Collaborate & ship share the same node size, product-card structure and link hierarchy. Preserve that balance when adding content.

Product cards use three columns, two below 1150px and one below 600px. Cards switch between illustration-above-copy and compact side-by-side arrangements; below 360px they stack again. The three-stage developer journey pairs selectors and a dark evidence panel on desktop, stacking below 900px. Supporting route headings reuse the matching capability illustration. Catalogue and help layouts keep readable content and sticky-header anchor offsets.

## Elevation & Depth

Depth combines a dark illustrated stage, radial illumination, fine packet paths, sculptural raster art and quiet drop shadows. Product hover uses a soft shadow and small illustration lift/rotation; public buttons lift by 2px. The preview uses a low diffuse shadow. This public depth does not change the operational workspace's layered neutral surfaces.

**The Controlled Motion Rule.** Hero floating and packet flow are a four-second, single-pass intro after hydration, running only when the scene is onscreen, the document is visible and reduced motion is off. The hero has no caption/status row or visible motion control; reduced motion shows a static scene. Pointer tilt is gated by the same running state and ignores touch. Samples and content remain visible without animation.

Float motion and packet flow each run once over 4s; tilt uses a 0.45s settling transition and journey/explorer panel changes use a 0.25s clipped reveal. Reduced motion removes animations/transitions through the shared public stylesheet and explicitly suppresses stage transforms and illustration hover movement. Smooth anchor scrolling applies only when reduced motion is off.

## Shapes

Launch actions have 9px corners, preview frames 16px, product and journey panels 18px, and the closing conversion panel 22px (18px on phones). Small form controls retain 4px corners. Rounded tonal cards coexist with ruled evidence tables and code; avoid making every reading section a card.

Six shipping 640×640 WebP illustrations live in `public/illustrations/`: `build`, `test`, `simulate`, `observe`, `email` and `collaborate`. Their exact generation prompts are stored beside the assets. Reuse these matched sculptural illustrations in the hero, product grid and relevant workflow headings. Retain the existing kite SVG as the central identity mark.

## Components

### Public actions and navigation

Header, hero and closing actions use light copper on warm charcoal sections; ordinary public actions retain copper and white. Buttons share rounded corners, hover lift and clear focus. Header actions have a 42px minimum height, standard actions 50px and hero actions 54px. Coarse-pointer rules raise relevant compact links and controls to 44px. Focus is a two-pixel outline offset 4px: mint in header/hero, copper on light surfaces. Preserve the skip link, active navigation and mobile disclosure.

Account creation routes to `/home?auth=register`; signed-in users see Open workspace linking to `/home`. The sticky dark header is 82px high on desktop, 74px below 900px and 70px below 600px. Navigation, footers, catalogue and docs inherit launch styling without changing account theme preferences.

### Connected product stage and cards

Six labelled links orbit the kite mark and lead to matching product cards. Equal visual weight comes from shared node dimensions, art scale, card structure, proof lines and primary/secondary links. Decorative images have empty alt text because adjacent links and headings name each capability. Hero images load eagerly; product-card images load lazily. Hover/focus gives nodes depth and light copper label emphasis.

### Illustrative playground and developer journey

Six semantic preview tabs select Requests, Access, Load, Mocks, Email and Monitor, opening on Requests by default. This is a separate sample taxonomy from the six product groups. Selected tabs use warm charcoal fill, light text and a copper underline. Request outcomes, access comparisons, load settings, mock scenarios, email views and monitor history are local illustrative interactions: they send no real API or SMTP requests and do not establish production security or performance evidence.

The three-stage journey supports selection, Arrow keys, Home/End and a labelled evidence panel. Preview tabs preserve their keyboard behavior. Native labelled selects, ranges and checkboxes retain visible focus; phone selects use at least 44px height and 16px type. FAQ uses grouped native details/summary: the first answer opens by default, selecting another closes the previous answer, and the active answer stays open when selected again. Keep email HTML/Text/Headers views and sample status labels explicit. SMTP capture copy does not imply forwarding, spam analysis, real email-client screenshots or public inbound addresses.

### Operational workspace

The workspace is an Operate surface: clean, calm and professional. Use neutral layered surfaces, copper for primary actions and selection, and semantic colors for success, warning, failure and informational status. Toolbar icons remain neutral. Marketing retains its separate typography and composition.

Workspace tokens live in `src/ui/tokens.css`, with independent light and dark values. Primary button text uses `--pp-accent-contrast`; status text and backgrounds use their paired semantic tokens. Avoid fixed white foregrounds on theme-dependent accent fills. System mode follows the device preference within the application. Public website pages always use light mode, without reading or changing the saved dashboard preference.

Inter is the self-hosted interface font; JetBrains Mono is reserved for code and measurements. UI text defaults to 14px, response code to 13px with generous line spacing. Visible focus rings, selection, placeholders and scrollbars use theme tokens.

The response inspector separates status and measurements from content tabs. Pretty/Raw, wrapping, search and filtering remain close to the response; secondary operations live in the Actions menu. JSON uses themed syntax colors, readable line numbers and wrapping. On narrow screens the request URL takes a full row alongside the method, and completed local-agent pairing closes automatically.

Body forms use a shared ruled Key / Value / Description grid with enable checkboxes, a trailing entry row and add/remove actions. Multipart type selectors sit alongside keys; file actions occupy the value cell. Content type is an optional column. Keep the grid horizontally scrollable within the editor at narrow widths. Bulk Edit and Key-Value Edit switch presentation while retaining file rows and field metadata.

`npm test` checks 42 foreground/background combinations against a minimum 4.5:1 contrast ratio before running the test suite. Verify desktop, laptop and phone layouts in both themes when changing these foundations.

Free professional workflows use the existing neutral/copper workspace tokens in both themes. Catalog uses a searchable workflow list and one configuration preview, collapsing to a selector on narrow screens. Setup requirements precede import; importing never sends requests. Rules, vault and monitor forms label their scope and side effects. Report tables and code use readable tabular data and explicit outcome labels. Runtime credentials are masked inputs, with saved references shown separately from secret values.


### Copper and sand workspace — 2026-12-10

The operational workspace retains a muted copper brand (`#984B34`), sand surfaces (`#F5F0E9`) and warm ink (`#332B27`). The public website shares copper and the kite mark, while using its own charcoal stage, sand surfaces and copper actions and Space Grotesk launch composition. The app retains Inter/JetBrains Mono and supports light, dark and system themes; dark mode uses warm charcoal surfaces and a lighter copper accent. Semantic green, amber, red and blue retain their outcome meanings.

Send is the dominant request action; Save, Import, Invite and variable saves use quieter neutral controls. Essential labels are at least 12px; compact tree rows are 34px, comfortable rows 42px, and coarse-pointer controls have 44px targets. Appearance preferences expose theme, density and side-by-side/stacked response layouts and follow the account. Side-by-side uses equal request/response columns from 1200px; smaller screens stack and retain response resizing.

Variable cards show effective value and scope together, with environment-over-collection-over-global precedence. Secrets are masked and managed references direct users to workspace settings. A persistent inline editor owns Saving/Saved/Retry feedback; errors remain beside that edit. Global variables are explicitly identified as device-local. Request save errors stay beside Save; appearance sync failures stay in the appearance menu.

Ctrl/Cmd+Enter sends, Ctrl/Cmd+S saves, Ctrl/Cmd+PageUp/PageDown switch open requests, and Ctrl/Cmd+K opens the command palette. The palette supports arrow navigation, Enter, Escape and contained Tab navigation, prioritizes open requests, and includes appearance actions. Shortcuts honor disabled controls and do not act behind dialogs or inside variable editors.


Email inbox management uses native dialogs for settings and destructive confirmation, themed with workspace tokens. Responsive inbox list/reader layouts keep message selection, return navigation and controls accessible without introducing marketing tokens into the app.

## Do's and Don'ts

- Do preserve the public illustrated launch identity across marketing routes and formatter chrome.
- Do preserve the operational copper/sand themes, Inter/JetBrains Mono, semantic outcomes and focus tokens.
- Do give all six product groups equal visual weight and retain visible labels.
- Do use the six shipping illustrations with their prompt provenance and retain the kite mark.
- Do keep samples explicitly illustrative and honor visibility and reduced-motion states.
- Don't invent customer proof, benchmark evidence or promises about unreleased capabilities.
- Don't apply the public scheme to the authenticated workspace or alter its saved appearance preference.
- Don't replace the illustrated launch with the superseded static field-guide composition.

### Website palette correction — 18 December 2026

The public website uses the existing SilkKite copper/sand/charcoal palette. Teal and mint surfaces, actions, preview accents and illustration presentation have been replaced with warm theme colours. Public tokens remain scoped to `.site`; authenticated workspace theme preferences and semantic status colours are unchanged. The six illustrations retain their original files and prompt provenance; a scoped CSS colour treatment aligns their presentation with the theme.

### Email testing workspace — 19 December 2026

The Email testing Operate surface uses one connected, ruled frame rather than three separated cards. Its compact workspace-inbox rail, bounded-width message list and flexible reader share the app’s existing copper/sand light and dark tokens, Inter typography and neutral controls. At wide sizes the inbox rail is 224–240px and the message list 360–400px; the reader owns remaining space. The reader shows practical connection/send/inspection steps when an inbox is empty, and a simple selection prompt when messages exist. No live SMTP-connection status is inferred from an empty inbox.

Operational type uses a 24px page title, 20–22px reader heading, 13–14px content and 12px metadata. The connected frame has 12px corners, selected inbox items 8px, and compact control outlines 6–8px. These are workspace dimensions, independent from public marketing typography/radii. Email HTML remains isolated with its own Arial fallback. Keep token-based focus outlines, scrollbars, storage progress and disabled/loading/error states. Tablet selection exchanges the message list for the reader, with Back to emails; phones replace the rail with the inbox selector.
