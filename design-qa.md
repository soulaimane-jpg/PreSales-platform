# BeforeStack landing-page review

## Design direction

The redesign uses charcoal, cream, and orange. Better Stack provided a reference for strong visual hierarchy and product previews beside the relevant copy. The layout, workflow graphics, and product examples are specific to BeforeStack.

The hero shows an illustrative retail engagement from discovery to architecture and review. A pulse travels along the rail and the active stage glows. The product tour follows in a light section and retains its editable diagram, keyboard tabs, and example estimates. Two readable examples replace the earlier raster illustrations. A highlight passes over the cost bars and a pulse connects the RFP requirement to the cited proposal response. Example prices and proposal content are labeled as illustrative.

Motion plays automatically. The landing page has no pause or resume buttons. The page respects the visitor’s system-level reduced-motion preference. The summary diagrams and cost figures remain readable in that mode. The tour’s graph still loads on demand.

## Verification

- Checked the page at 1440, 768, 390, and 320 CSS pixels. Measured the hero pulse changing position on initial load at all four widths. Confirmed cost motion runs when opened directly at `#why-beforestack`, the proposal pulse plays, and the landing page contains no manual motion controls.
- Confirmed the product tour heading has a light foreground on its dark panel. Verified keyboard movement between tour tabs, selection of a sample scenario, and the reduced-motion behavior.
- Verified focused TypeScript, ESLint, four SEO tests, and whitespace checks. The production marketing page retains server-rendered copy, its eight buyer FAQ answers, and matching structured data.
- Build-time canonical and sitemap URLs use the confirmed production origin via `SITE_URL` or `NEXT_PUBLIC_APP_URL`. Search indexing and citation frequency are measured after publication.
