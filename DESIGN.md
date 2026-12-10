---
name: SilkKite Marketing
description: A bold release poster for an API development and testing workspace.
colors:
  paper: "#f5f0e9"
  card: "#fffcf8"
  card-hover: "#f0e3d5"
  ink: "#332b27"
  muted: "#705d51"
  rule: "#d6c7b8"
  copper: "#984b34"
  copper-hover: "#7e3d29"
  white: "#ffffff"
  story-paper: "#eddfd1"
  story-muted: "#70513f"
  final-copper: "#593322"
  footer-paper: "#eee5da"
  preview-bg: "#171620"
  preview-tabs: "#25232f"
  preview-rule: "#35323f"
  preview-muted: "#b0aabd"
  preview-control: "#302843"
  preview-control-border: "#67578f"
  preview-control-text: "#efe6ff"
  preview-focus: "#c3b6ff"
  status-good: "#89d5b7"
  status-review: "#f5b59a"
typography:
  display:
    fontFamily: "Space Grotesk, ui-sans-serif, sans-serif"
    fontSize: "clamp(3rem, 6.7vw, 6rem)"
    fontWeight: 600
    lineHeight: 1.03
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Space Grotesk, ui-sans-serif, sans-serif"
    fontSize: "clamp(2rem, 3.3vw, 3rem)"
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.04em"
  title:
    fontFamily: "Space Grotesk, ui-sans-serif, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Space Grotesk, ui-sans-serif, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Space Grotesk, ui-sans-serif, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.4
  preview-code:
    fontFamily: "ui-monospace, monospace"
    fontSize: "11px"
    lineHeight: 1.8
rounded:
  request-row: "4px"
  preview-control: "5px"
  button: "6px"
  preview-mobile: "8px"
  preview: "12px"
spacing:
  compact: "8px"
  control: "12px"
  small: "16px"
  medium: "24px"
  row: "30px"
  section: "100px"
components:
  button-primary:
    backgroundColor: "{colors.copper}"
    textColor: "{colors.white}"
    typography: "{typography.label}"
    rounded: "{rounded.button}"
    padding: "12px 23px"
  button-primary-hover:
    backgroundColor: "{colors.copper-hover}"
  button-small:
    backgroundColor: "{colors.copper}"
    textColor: "{colors.white}"
    rounded: "{rounded.button}"
    padding: "9px 16px"
  button-light:
    backgroundColor: "{colors.paper}"
    textColor: "#302253"
    rounded: "{rounded.button}"
    padding: "12px 23px"
  preview-tab-active:
    backgroundColor: "{colors.copper}"
    textColor: "{colors.white}"
    padding: "13px 24px"
  preview-action:
    backgroundColor: "{colors.preview-control}"
    textColor: "{colors.preview-control-text}"
    rounded: "{rounded.preview-control}"
    padding: "7px 12px"
---

# Design System: SilkKite Marketing

## Overview

**Creative North Star: "Bold release poster"**

The marketing website is a bold release poster: warm white, oversized charcoal typography, copper accents and a wide interactive product preview. Space and thin rules organize the story; the preview supplies concrete API evidence for developers and small teams. The SilkKite name and kite mark remain the identity anchors.

This document owns public marketing surfaces rendered inside `.site`, with implementation in `src/marketing/website.css` and `src/marketing/Website.tsx`. The operational application keeps its existing Inter and JetBrains Mono typography, light/dark themes and `--pp-*` / `--sk-*` tokens in `src/ui/tokens.css`. These marketing tokens do not replace the application theme. Marketing is explicitly light themed, including its dark demonstration panel.

**Key Characteristics:**

- Oversized, tightly tracked Space Grotesk headlines.
- Warm paper, charcoal text and focused copper accents.
- Flat editorial rows with fine dividers.
- Dark, interactive evidence panels with illustrative results.
- Scoped marketing styles that preserve the operational application.

## Colors

The palette pairs warm neutral paper with charcoal ink and a focused copper accent. The frontmatter records reused marketing values, including literal colors from the preview; its names describe roles rather than new CSS variables.

### Primary

- **SilkKite copper:** primary actions, headline emphasis, navigation hover/current state, selected preview tabs and keyboard focus.
- **Deep copper:** primary action hover.
- **Closing copper:** the final account-creation band, paired with a paper action.

### Neutral

- **Warm paper:** page background and light action fill.
- **Charcoal ink:** headings and primary page text.
- **Muted charcoal:** body copy and secondary navigation.
- **Fine rule:** borders separating editorial rows, navigation and FAQ entries.
- **Footer paper:** a slightly darker closing surface.
- **Story paper and story muted:** the tinted access-control section and its supporting copy.
- **Preview background, tabs and rules:** dark nested surfaces and separators inside the demonstration only.
- **Preview muted, control and focus:** secondary evidence, inset controls and visible keyboard interaction within that panel.
- **Status good and status review:** semantic result colors inside the preview, always paired with text or an icon.

**The Surface Ownership Rule.** Public marketing styles stay within `.site`; operational application tokens retain their own ownership.

**The Evidence Contrast Rule.** Keep the wide product preview dark against the warm page so interactive evidence has its own clear boundary.

## Typography

**Display and Body Font:** locally hosted Space Grotesk, falling back to UI sans-serif and sans-serif. The variable font covers weights 300–700; the recurring hierarchy uses regular body, medium controls and semibold headings.

**Label/Mono Font:** UI monospace for code, HTTP methods, step numbers and numerical status evidence. The operational application’s JetBrains Mono is outside this marketing system.

### Hierarchy

- **Display:** the frontmatter describes the desktop homepage hero. Its tightly tracked, balanced lines carry the opening proposition. At 800px and below it uses `clamp(3.2rem, 8vw, 4.5rem)`; at 540px and below it uses `clamp(2.7rem, 10vw, 3.7rem)` and line-height 1.08.
- **Headline:** fluid section headings. Small screens use 32px and line-height 1.12; tinted story and final sections have their own observed larger heading treatments.
- **Title:** default third-level heading. Editorial feature rows use 28px on desktop and 23px at smaller widths; workflow titles use 22px with line-height 1.2.
- **Body:** the base role is in frontmatter. Section copy commonly uses 14px; the hero uses 17px with line-height 1.65. Paragraph width is capped at 70ch unless the component sets a narrower measure.
- **Label:** action text uses sentence case. Desktop navigation uses 13px and medium weight; preview labels use 9–12px on desktop with component-specific mobile adjustments.
- **Preview code:** monospace content with wrapping for long values; status and latency displays use tabular numerals.

## Layout

The centered desktop container has a maximum width of 1200px and total horizontal inset of 96px. At a viewport of at least 1800px the maximum increases to 1280px. Total inset reduces to 64px at 1100px, 48px at 800px and 40px at 540px.

The page uses broad section spacing (100px vertically), fine horizontal rules and asymmetric editorial columns. Feature rows use an icon rail, heading and explanatory text. Workflow steps use three columns; the story, ownership and FAQ areas use paired columns. Section spacing reduces to 70px at 800px and 55px at 540px. These are observed component rhythms, not an enforced universal spacing grid.

At 800px the desktop navigation becomes a disclosure menu and the preview sidebar disappears. At 540px the preview tabs become a two-column grid, request content and major editorial sections stack, and navigation retains the brand, account action and menu control. Preview controls reflow vertically; long code wraps. Public feature and help pages share the same container and type system, with help navigation stacking into wrapped links on small screens.

## Elevation & Depth

Depth comes from tonal blocks, one-pixel boundaries and the dark product preview. The access-control story uses a pale copper field; the closing action uses a deeper copper field. No box-shadow vocabulary is defined by the marketing stylesheet.

**The Flat Surface Rule.** Use tonal fills and thin dividers for depth; the marketing stylesheet defines no box shadows.

The preview reveals with a clipped inset over 0.65s using `cubic-bezier(.16,1,.3,1)`. Buttons transition background and transform over 0.2s; FAQ indicators rotate over 0.2s. Reduced-motion preferences remove marketing animation and transitions.

## Shapes

Editorial sections remain open and rule-separated rather than enclosed in repeated cards. Primary actions have modest rounded corners; the preview has a more generous clipped frame, reduced on mobile. Small request rows and preview controls use tighter corners. The status dot is circular. Preserve the supplied kite mark rather than substituting a new geometric identity.

## Components

### Buttons

Confident, compact actions with sentence-case labels and directional SVG icons.

- **Primary:** copper fill, white text, transparent one-pixel border, minimum height 52px and an 18px internal gap. Hover deepens the fill and lifts the action by 1px.
- **Small:** header variant with minimum height 40px, 13px type and a 14px internal gap; at narrow widths it uses 11px type and minimum height 36px.
- **Light:** paper fill with deep copper text on the closing copper band; hover uses a pale copper fill.
- **Text link:** unfilled, semibold, usually 14px with a 12px icon gap; hover underlines.
- **Focus:** a two-pixel copper outline offset by 5px; the preview uses a lighter focus color. Disabled controls use a not-allowed cursor and 0.55 opacity.
- **Account action:** “Create your account” links to `/home?auth=register`; a stored session changes this to “Open workspace” linking to `/home`.

### Navigation

A rule-bordered paper header with the kite mark and wordmark, medium-weight text links and a compact account action. Desktop navigation uses copper on hover and for the current page. The mobile disclosure exposes semantic links in ruled rows with minimum height 48px and an expanded-state menu control. A keyboard-visible skip link targets the main content.

### Interactive Product Preview

A wide dark demonstration with four semantic tabs: requests, access, load and mocks. The selected tab uses copper and white. Dark sidebar, URL strip, evidence area and footer are divided with fine rules. The request preview pairs descriptive text with code; access results use tabular rows; load results show three numerical columns; mock scenarios use a select control. All preview data is illustrative and interaction runs locally without sending requests.

### Preview Controls

Inset actions use a copper-dark fill, lighter border and compact monospace-adjacent labels. The mock select uses a four-pixel corner, 11px type and `7px 10px` padding. The range and checkbox retain native semantics with copper accent colors. Controls have associated labels; changing evidence uses polite live regions.

### FAQ Rows

Native details and summary elements sit between fine rules. Summary text is medium weight with a copper chevron that rotates when open. Supporting copy remains muted and inset from the right edge. Keyboard focus uses the shared marketing outline.

## Do's and Don'ts

### Do:

- Do keep marketing styling inside `.site` and preserve the operational application theme.
- Do retain SilkKite’s name and kite mark.
- Do use copper for actions, selected states and deliberate headline emphasis.
- Do label preview evidence as illustrative and distinguish status evidence from complete security.
- Do preserve visible keyboard focus, semantic controls and reduced-motion behavior.

### Don't:

- Keep marketing typography and editorial spacing separate from the operational application. Both surfaces share the copper-and-sand palette; the workspace also supports dark mode.
- Don't add decorative shadows to the flat marketing surfaces.
- Don't present sample metrics, customer proof or planned features as measured or released facts.

## Operational workspace

The workspace is an Operate surface: clean, calm and professional. Use neutral layered surfaces, copper for primary actions and selection, and semantic colors for success, warning, failure and informational status. Toolbar icons remain neutral. Marketing retains its separate typography and composition.

Workspace tokens live in `src/ui/tokens.css`, with independent light and dark values. Primary button text uses `--pp-accent-contrast`; status text and backgrounds use their paired semantic tokens. Avoid fixed white foregrounds on theme-dependent accent fills. System mode follows the device preference within the application. Public website pages always use light mode, without reading or changing the saved dashboard preference.

Inter is the self-hosted interface font; JetBrains Mono is reserved for code and measurements. UI text defaults to 14px, response code to 13px with generous line spacing. Visible focus rings, selection, placeholders and scrollbars use theme tokens.

The response inspector separates status and measurements from content tabs. Pretty/Raw, wrapping, search and filtering remain close to the response; secondary operations live in the Actions menu. JSON uses themed syntax colors, readable line numbers and wrapping. On narrow screens the request URL takes a full row alongside the method, and completed local-agent pairing closes automatically.

Body forms use a shared ruled Key / Value / Description grid with enable checkboxes, a trailing entry row and add/remove actions. Multipart type selectors sit alongside keys; file actions occupy the value cell. Content type is an optional column. Keep the grid horizontally scrollable within the editor at narrow widths. Bulk Edit and Key-Value Edit switch presentation while retaining file rows and field metadata.

`npm test` checks 42 foreground/background combinations against a minimum 4.5:1 contrast ratio before running the test suite. Verify desktop, laptop and phone layouts in both themes when changing these foundations.

Free professional workflows use the existing neutral/copper workspace tokens in both themes. Catalog uses a searchable workflow list and one configuration preview, collapsing to a selector on narrow screens. Setup requirements precede import; importing never sends requests. Rules, vault and monitor forms label their scope and side effects. Report tables and code use readable tabular data and explicit outcome labels. Runtime credentials are masked inputs, with saved references shown separately from secret values.


## Copper and sand workspace — 2026-12-10

The public website and operational workspace share a muted copper brand (`#984B34`), sand surfaces (`#F5F0E9`), warm ink (`#332B27`) and a consistent kite mark. Marketing retains Space Grotesk, its release-poster composition and light appearance. The app retains Inter/JetBrains Mono and supports light, dark and system themes; dark mode uses warm charcoal surfaces and a lighter copper accent. Semantic green, amber, red and blue retain their outcome meanings.

Send is the dominant request action; Save, Import, Invite and variable saves use quieter neutral controls. Essential labels are at least 12px; compact tree rows are 34px, comfortable rows 42px, and coarse-pointer controls have 44px targets. Appearance preferences expose theme, density and side-by-side/stacked response layouts and follow the account. Side-by-side uses equal request/response columns from 1200px; smaller screens stack and retain response resizing.

Variable cards show effective value and scope together, with environment-over-collection-over-global precedence. Secrets are masked and managed references direct users to workspace settings. A persistent inline editor owns Saving/Saved/Retry feedback; errors remain beside that edit. Global variables are explicitly identified as device-local. Request save errors stay beside Save; appearance sync failures stay in the appearance menu.

Ctrl/Cmd+Enter sends, Ctrl/Cmd+S saves, Ctrl/Cmd+PageUp/PageDown switch open requests, and Ctrl/Cmd+K opens the command palette. The palette supports arrow navigation, Enter, Escape and contained Tab navigation, prioritizes open requests, and includes appearance actions. Shortcuts honor disabled controls and do not act behind dialogs or inside variable editors.
