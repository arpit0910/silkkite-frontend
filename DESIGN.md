---
name: SilkKite
description: Developer workspace and public product guide.
colors:
  paper: "#F8F7F5"
  card: "#FFFFFF"
  card-hover: "#EFEBE7"
  ink: "#27211D"
  muted: "#6B625B"
  rule: "#E2DDD8"
  copper: "#9C5032"
  copper-hover: "#804028"
  white: "#FFFFFF"
  night: "#27211D"
  accent-light: "#EFAB88"
  soft: "#C4B9AF"
  action-ink: "#27211D"
  selected: "#40362E"
  selected-text: "#EFAB88"
  status-good: "#15803D"
  status-review: "#B91C1C"
typography:
  display:
    fontFamily: "Inter, sans-serif"
    fontSize: "clamp(36px, 5vw, 64px)"
    fontWeight: 600
    lineHeight: 1.05
    letterSpacing: "-0.045em"
  headline:
    fontFamily: "Inter, sans-serif"
    fontSize: "clamp(28px, 3.4vw, 40px)"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Inter, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Inter, sans-serif"
    fontSize: "16px"
    lineHeight: 1.6
  label:
    fontFamily: "Inter, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.4
  preview-code:
    fontFamily: "JetBrains Mono, monospace"
    fontSize: "13px"
    lineHeight: 1.8
rounded:
  control: "8px"
  button: "8px"
  preview: "16px"
  product: "12px"
  closing: "0px"
spacing:
  compact: "8px"
  control: "12px"
  small: "16px"
  medium: "24px"
  section: "96px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    typography: "{typography.label}"
    rounded: "{rounded.button}"
    padding: "12px 20px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.selected}"
  button-small:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    rounded: "{rounded.button}"
    padding: "10px 16px"
  button-light:
    backgroundColor: "{colors.accent-light}"
    textColor: "{colors.ink}"
    rounded: "{rounded.button}"
    padding: "12px 20px"
  preview-tab-active:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.selected-text}"
    padding: "8px"
    height: "48px"
  button-launch:
    backgroundColor: "{colors.accent-light}"
    textColor: "{colors.action-ink}"
    rounded: "{rounded.button}"
    padding: "12px 20px"
    height: "48px"
---

# SilkKite design

The [design system](docs/design-system.md) defines the current colors, typography, component sizes, layout and responsive behavior for the public site and workspace. See the [audit](docs/ui-ux-audit.md), [revamp report](docs/ui-ux-revamp-report.md) and [visual QA](docs/visual-qa-report.md).

## Product presentation

Keep the original SilkKite mark and #27211D foundation. Keep the header Sign up action linked to registration. Pair a light Orders request with a dark response and a Copy action for the selected sample. Follow the hero directly with supported imports. Give all six capabilities equal space and preserve the working sample controls, import links, free offering and legal draft labels. Never imply that simulated examples are live traffic. Do not add unsupported performance or security claims.

Use the local React, Tailwind and CSS variable system. Keep the workspace fluid and compact. Check light, dark, keyboard, reduced motion, mobile and landscape behavior. Validate the production prerender and keep existing route metadata.

### Email testing workspace — 19 December 2026

The Email testing Operate surface uses one connected, ruled frame rather than three separated cards. Its compact workspace-inbox rail, bounded-width message list and flexible reader share the app’s existing semantic light and dark tokens, Inter typography and neutral controls. At wide sizes the inbox rail is 224–240px and the message list 360–400px; the reader owns remaining space. The reader shows practical connection/send/inspection steps when an inbox is empty, and a simple selection prompt when messages exist. No live SMTP-connection status is inferred from an empty inbox.

Operational type uses a 24px page title, 20–22px reader heading, 13–14px content and 12px metadata. The connected frame has 12px corners, selected inbox items 8px, and compact control outlines 6–8px. These are workspace dimensions, independent from public marketing typography/radii. Email HTML remains isolated with its own Arial fallback. Keep token-based focus outlines, scrollbars, storage progress and disabled/loading/error states. Tablet selection exchanges the message list for the reader, with Back to emails; phones replace the rail with the inbox selector.
