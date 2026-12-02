# BeforeStack landing page implementation plan

**Goal:** Replace the public landing page with the supplied BeforeStack reference and brand assets, adding meaningful, accessible motion.

**Architecture:** Keep the existing Next.js application and designer/authentication routes. Build isolated landing components and scoped CSS; use the existing React Flow library for a working architecture preview and Framer Motion for reveals. Do not change backend contracts or internal application branding in this landing-page change.

**Visual target:** User-supplied `Landing page SaaS BeforeStack futuriste.png`; black canvas, orange highlights, compact product UI, four-step workflow, architecture and cost sections, AI engine, audiences, Free/Enterprise pricing, closing CTA and footer.

- [x] Copy supplied brand assets without alteration; use the logo in navigation and footer.
- [x] Replace landing content with responsive sections matching the reference.
- [x] Add functional preview tabs, cloud selectors, cost scenarios, sample export and guided demo. Preserve existing conversion routes.
- [x] Add sequenced edge animation, staggered reveals and hover feedback. Respect reduced motion and provide a global motion pause.
- [x] Update public metadata/header branding; remove obsolete public structured data claims.
- [x] Verify TypeScript for changed code, production compilation, desktop/mobile rendering, keyboard controls, demo lifecycle, navigation, and reduced motion. Record baseline project failures separately.
- [x] Inspect the final diff and provide a local preview; do not deploy or merge without a request.
