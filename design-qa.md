# BeforeStack landing-page review

Final result: passed in tested states.

## Design changes

The previous landing page placed two architecture previews, pricing controls, and multiple rows of similar cards close together. The revised page uses a single product tour, separate light and dark sections, and copy organized by buyer questions. The two illustrations explain different workflows. The first connects requirements, architecture, and costs. The second shows a source passage connected to a proposal response. Both are conceptual illustrations using sample subject matter.

Desktop, tablet, and phone captures were inspected at 1440, 768, 390, and 320 CSS pixels. The two-column artwork and copy stack in reading order on phones. No horizontal overflow, broken images, or browser console errors were observed. Supporting images are 1200 × 800 WebP files and total 71,014 bytes before responsive image sizing. Both load lazily.

| Asset | Generation brief |
| --- | --- |
| `PiSales/public/brand/presales-workflow.webp` | Built-in ImageGen. Text-free editorial illustration of a customer brief, graphite cloud modules, and a cost sheet joined by an orange path on warm ivory. |
| `PiSales/public/brand/rfp-to-proposal.webp` | Built-in ImageGen. Two ivory documents with highlighted passages linked by an orange line on warm graphite. |

## Interaction and search checks

- Browser checks covered keyboard navigation across all four tour panels, option selection and itemized estimate totals, mobile menu Escape and focus restoration, native keyboard FAQ interaction, illustrated section entrances, and stopping in-progress motion through the shared pause control. System reduced motion turns off the diagram and section animations.
- Checked the homepage response without executing JavaScript. The hero, eight buyer FAQ answers, and factual structured data are in the initial document. Verified the legacy `/llm.txt` endpoint uses the same content and that `/robots.txt`, `/sitemap.xml`, the social image, sign-in, and designer routes return HTTP 200 locally.
- The production build generated 178 pages. Next.js reports 124 kB of first-load JavaScript for the homepage, down from 171 kB on the previous build. Focused TypeScript, ESLint, and four SEO tests passed. The repository has an existing baseline of strict TypeScript errors outside this change.
- Configure the confirmed public origin with `SITE_URL` (or `NEXT_PUBLIC_APP_URL`) at frontend build time to publish absolute canonical and social URLs and a sitemap. With no origin configured, the page omits those URLs and serves an empty sitemap. The URL resolver and configured sitemap values are covered by the SEO tests.

The local browser review covered sample workflows. Search indexing and citation frequency are measured after publication.
