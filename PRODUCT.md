# Product

<!-- impeccable:product-schema 1 -->

## Platform
web

## Users
Developers and small engineering teams building and testing applications and websites. Confirmed by the user on 2026-12-06. The marketing website should attract these users and lead to account creation.

## Product Purpose
SilkKite is an API development and testing workspace. Users author requests, run collections, inspect responses, check access decisions, evaluate load and develop against mock services.

## Positioning
Bring an existing API collection into one workspace for functional checks, status-based access checks, load tests, mocks and inspection. Promote concrete working workflows rather than promising complete security.

## Operating Context
Browser frontend, separately deployed backend, saved collections and environments, authorised test targets, test accounts and CI workflows. Production marketing origin: https://silkkite.arogio.com.

## Capabilities and Constraints
HTTP, GraphQL, WebSocket, SSE and unary gRPC; collection imports; response diff and contract checks; QuickJS scripts; collection reports; local load testing up to 50 virtual users; stateful and failure-injected mocks; self-hostable deployment. Access-control testing currently supports saved HTTP GET requests with 2–6 bearer/guest identities, no inherited credentials or scripts, and status-based evidence. Brute-force/OTP resistance testing and API fuzzing are planned, not released. Registration and SSO depend on deployment configuration. The user confirmed that all platform features are free to use. Legal claims and promises about future pricing are not established.

## Brand Commitments
Preserve the SilkKite name and kite mark. The user requested a full marketing website revamp and SEO improvement. The primary conversion is account creation.

## Evidence on Hand
Working source in src/components, src/api and the backend engines. Access-control tests and browser verification from the preceding task. No verified customer logos, testimonials, user counts or benchmark comparisons were supplied; do not invent them. Preview data must be labelled illustrative.

## Product Principles
- Make the supported workflows easy to understand and try.
- Distinguish released capabilities from planned work.
- Show useful evidence and explain the limits of security checks.
- Keep the public website fast, readable and crawlable.

## Free professional workflows

All current platform workflows remain free. Catalog offers 14 configurable starters with search, categories, favorites and selected-operation import, plus team metadata and independent-copy update notices. Specs supports approved baselines, workspace governance and a CI release gate. AI compares safe run measurements and drafts reviewed assertions. Managed runtime secrets, durable collection reviews/audit, monitor policies/history/private workers, Postman migration reports, ownership variants and bounded GET negative checks are supported. These checks provide bounded evidence, not complete security or compatibility assurance. The Local Agent is distributed as an unsigned portable npm package; signed native installers require external release infrastructure.

## Request organisation

Requests can be saved directly in a workspace or optionally inside collections. The sidebar + New menu offers both requests and collections. Moving a request keeps its history/examples and changes inherited authentication/variables to its destination. Folders remain collection-scoped.
