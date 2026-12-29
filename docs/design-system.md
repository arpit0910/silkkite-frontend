# SilkKite design system

The source of truth is [tokens.css](../src/ui/tokens.css). Inter and JetBrains Mono are locally hosted variable fonts with swap loading. The kite artwork keeps its own original colors. Never substitute the accent for the brand foundation.

| Purpose | CSS token | Light | Dark |
|---|---|---|---|
| Brand | --sk-brand | #27211D | #27211D |
| Background | --pp-bg | #F8F7F5 | #27211D |
| Surface | --pp-surface | #FFFFFF | #342C26 |
| Elevated | --pp-surface-elevated | #FFFFFF | #40362E |
| Text | --pp-text | #27211D | #FAF8F5 |
| Secondary | --pp-text-muted | #6B625B | #C4B9AF |
| Accent | --pp-accent | #9C5032 | #EFAB88 |
| Accent hover | --pp-accent-strong | #804028 | #F7C4A8 |
| Primary action | --pp-primary | #27211D | #EFAB88 |
| Primary label | --pp-accent-contrast | #FFFFFF | #27211D |
| Divider | --pp-border | #E2DDD8 | #4B4038 |
| Muted | --pp-muted | #EFEBE7 | #40362E |
| Success | --pp-success | #15803D | #4ADE80 |
| Warning | --pp-warning | #B45309 | #FBBF24 |
| Error | --pp-danger | #B91C1C | #F87171 |
| Information | --pp-info | #6B625B | #C4B9AF |
| Form outline | --pp-control-border | #898078 | #A79B91 |

Use role-specific background tokens with alerts. Use text or icons alongside color. Keep low-contrast dividers decorative. Form boundaries and keyboard focus use stronger colors. Run `node scripts/check-theme.mjs` when changing colors. Check the rendered result too, including actual backgrounds and hover states.

## Composition

The public entry boots light. The header, hero, playground, workflow example, CTA and footer use local dark scopes. Public aliases in marketing/website.css resolve within each scope. Layout and interaction rules in marketing/launch.css build on those shared rules. The workspace, shared docs and admin honor the user's saved light, dark or system preference. Tailwind utilities use the same variables. Use pp-muted for selected and hover fills where white on white would be indistinguishable.

| Role | Desktop | Mobile |
|---|---:|---:|
| Hero | 64 | 36 |
| Page | 48 | 32 |
| Section | 40 | 28 |
| Subheading | 28 | 22 |
| Card | 20 | 18 |
| Lead | 18 | 16 |
| Body | 16 | 15 |
| Code | 13 | 12 |

Sizes are in CSS pixels. Use the responsive type variables for public headings and body text. The editor uses 13px with compact metadata and 1.7–1.8 line spacing for code. Long code scrolls inside its panel. Avoid fixed widths on grid children.

Use the space tokens for 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96 and 128px. The 1280px public frame has gutters of 16px, 24px at 601px, 32px at 1024px and 48px at 1440px. Major sections use 48, 64 and 96px. The hero stacks at 900px. Product cards use three columns above 1150px, two through 601px and one below. Use a 24px grid gap and 24px card padding.

## Component conventions

- Reuse Button, Badge, StatusState and methodTone in src/ui. Buttons use 32, 40 and 48px minimum heights. Use 36px compact inputs, 40px dialog controls, 44px account inputs, 40px editor tabs and 48px comfortable table rows. Controls may grow for translated text or touch. Use 6px compact, 8px standard, 12px card and 16px large panel radii.
- Use native form elements, associated labels and accessible names for icon actions. Preserve Escape dismissal, visible keyboard focus and focus restoration. Use a native modal dialog for authentication. Use details and summary for disclosures. Keep selected and disabled states distinguishable.
- Keep technical layouts fluid. At widths below 768px the sidebar becomes a drawer. Response placement follows available editor width. Below 800px it stacks while preserving the user's preference. PanelDivider supports dragging, arrow keys, Home, End and reset by Enter or double-click.
- Use subtle 150–250ms transitions and honor reduced motion. Keep existing import, execution, permission and session behavior. Keep all public examples local and label simulated content.
