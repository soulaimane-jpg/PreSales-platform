# BeforeStack positioning and landing-page refinement

## Design and marketing decisions

The user delegates design and content decisions. Retain the supplied BeforeStack logo and orange/black identity, introduce warm light editorial sections, use 96–128px desktop section rhythm, readable 16–20px body text, and a single product tour instead of multiple miniature product panels and card grids. Remove animated glows, equal-weight feature strips, and unsupported plan entitlements.

Narrative: focused category/value proposition → one illustrative discovery/design/review/proposal tour → fragmented-work problem → concrete product differentiators including RFP-grounded document work → role-specific outcomes → self-service/team evaluation → buyer FAQ → final action.

## Product evidence

- Discovery Q&A and extraction: app/api/projects/[id]/qa, app/api/ai/extract-qa and app/api/ai/suggest-answers.
- Editable architecture, recommendations and exports: components/DianaDesignerChat.tsx, app/(marketing)/diana/designer/page.tsx, app/api/architecture/*.
- Cost workflow: app/api/skus/gcp, app/api/export/cost-summary. Do not promise universal live pricing across clouds.
- RFP-grounded DOCX proposal filling: claude_chatbot/proposal_fill/agent.py and rfp_index.py; source section/page verification is implemented.
- Team personas: docs/due-diligence/05-functional-spec-prd.md and 07-use-case-catalog.md, treated as supporting evidence rather than a guarantee of runtime availability.
- Commercial terms/entitlements are not sufficiently consistent to publish an exhaustive Free/Enterprise feature matrix.

## Implementation

- [x] Replace the landing view with server-rendered, semantic editorial sections and shared factual FAQ content.
- [x] Build a single accessible product-tour island with keyboard tabs, illustrative data, manual motion control, and reactive system reduced motion.
- [x] Simplify CSS; remove unused duplicate previews/dialog; preserve existing product/auth/booking routes.
- [x] Move marketing metadata to server layout/page exports; use a configurable verified canonical origin and a branded social image.
- [x] Correct stale robots/sitemap/AI text content; include only public content in sitemap and avoid claiming special AI ranking guarantees.
- [x] Verify desktop/tablet/mobile, keyboard operation, FAQ, navigation, motion controls, HTML without JavaScript, metadata/schema parity, and crawl routes.
- [x] Run focused TypeScript, lint, SEO tests, the production build, and an independent code review.

Two supporting illustrations and one-time section entrances were added after visual feedback. The product tour pause control governs both the diagram and section motion.

## Search rationale

Google Search Central states that useful text content, crawlability, internal links, and structured data matching visible content remain relevant to AI features; no special AI markup or text file is required. Bing recommends clear headings, FAQ/table structure, consistent entities, and evidence-backed claims. See https://developers.google.com/search/docs/appearance/ai-features and https://blogs.bing.com/webmaster/2026/2/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview/ . No ranking or citation outcome is promised.
