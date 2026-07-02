Architecture-Setting Clauses

A solution architect's end-to-end playbook for setting and laying out an architecture

Each clause is a rule to follow in order, from framing the work to maintaining it. The bracketed tag names the established framework or standard the clause is drawn from, so this is a synthesis of recognised practice — not an ad-hoc convention.


Reference frameworks: C4 model (Simon Brown) · ISO/IEC/IEEE 42010 (architecture description) · 4+1 view model (Kruchten) · Sugiyama / graph-drawing aesthetics (layered graph drawing) · Cloud Well-Architected Frameworks (AWS / Google / Azure) · ADRs (architecture decision records) · Provider diagramming guidelines & icon sets.




Phase 0 — Frame before you draw

C0.1 — Identify stakeholders and their concerns first. List who will read the architecture (security, ops, finance, dev, compliance) and what each one needs to see. No diagram is drawn until concerns are written down. [ISO/IEC/IEEE 42010]

C0.2 — Capture drivers, constraints, and non-functional requirements before any box. Latency, availability, RTO/RPO, data residency, budget, compliance — these shape the design and must precede it. [ISO 42010 · Well-Architected]

C0.3 — Fix the system boundary explicitly. State what is in scope and what is out. Everything outside the boundary is an external actor or system, drawn as such. [C4 — System Context]

C0.4 — Record assumptions and open questions. Anything unverified is logged, not silently baked into the diagram.


Phase 1 — Decompose into views (this is what kills the chaos)

C1.1 — One abstraction level per diagram. Never mix levels. Follow the C4 ladder: System Context → Container → Component → (optionally Deployment / Code). A single canvas that shows context, containers, and components at once is the primary cause of overload. [C4]

C1.2 — One concern per view. Produce separate views for: logical (what calls what), deployment / network (VPCs, subnets, regions), security / IAM (identities, trust boundaries, data classification), and data-flow (request paths). Decide which view a detail belongs to before placing it. [4+1 · ISO 42010]

C1.3 — Cap node count per diagram. Target 5–9 elements; hard ceiling ~12. If a diagram exceeds it, split it — do not shrink the boxes. [C4 · graph-drawing legibility]

C1.4 — Each view must answer at least one stakeholder concern from C0.1. A view that serves no concern is deleted. [ISO 42010]


Phase 2 — Layout discipline within each diagram

C2.1 — Enforce a single consistent flow direction. Choose top-to-bottom or left-to-right and never reverse it. Ingress enters one edge; egress leaves the opposite edge. Backward-pointing arrows are the main source of crossings. [Sugiyama / layered layout]

C2.2 — Use containment instead of connection. When a resource lives inside a boundary (project → VPC → subnet → resource), nest it inside that boundary's box rather than drawing a line to it. Most "crossing lines" are containment relationships drawn as edges. [Structural diagramming · graph-drawing aesthetics]

C2.3 — Group related resources into labelled zones / swimlanes. Organise by trust zone, tier, or network boundary. The group boundary carries meaning; loose icons do not. [Provider diagramming guidelines · 4+1]

C2.4 — Minimise edge crossings and bends; route orthogonally. Apply the formal aesthetics: fewest crossings, fewest bends, right-angle routing, even spacing. [Graph-drawing aesthetics]

C2.5 — Don't position by hand at scale. Free-hand placement is why icons stack and lines overlap. Lean on grid snapping, alignment, and automatic layout so positions are consistent and computed rather than eyeballed. [Layered layout / graph-drawing aesthetics]

C2.6 — Reserve whitespace. No element touches another or the canvas edge. Crowding is treated as a layout defect, not a cosmetic one.


Phase 3 — Notation and semantics

C3.1 — Use one official icon vocabulary. Adopt the provider's published icon set (Google Cloud / AWS / Azure) and do not mix sets or invent shapes. [Provider diagramming guidelines]

C3.2 — Define a legend and a consistent line grammar. Fix the meaning of each line style up front (e.g. solid = synchronous, dashed = asynchronous / event) and show the legend on the diagram. [Notation standards]

C3.3 — Express security as boundaries, not overlays. Trust zones and security perimeters are drawn as containers/zone edges; do not float security components with their own crossing lines over the whole canvas. [Layered viewpoints]

C3.4 — Label every edge with its intent or protocol — or make it self-evident. No unexplained arrows. If an edge's meaning isn't obvious from its endpoints, label it or move it to a dedicated data-flow view. [Graph-drawing legibility]

C3.5 — Keep naming and casing consistent. One naming convention across all components and all views.


Diagram clarity — design principles for readability

These are tool-agnostic visual-design rules that make a finished diagram clear and easy to understand. They are what turns a "correct but chaotic" diagram into a legible one, independent of which platform you draw it on.

Flow and reading order

DC.1 — Hold one flow direction. Choose left-to-right or top-to-bottom and never reverse it. A request enters one edge; the deepest dependency (the datastore) sits at the far edge, so the diagram reads in the order traffic flows. Mixed directions are the leading cause of lines that double back and cross. [Sugiyama / graph-drawing aesthetics]

DC.2 — Layer by role. Arrange components in bands — edge/network → frontend → backend/services → data — each band a column or row. The eye should move through the system the way a request does. [4+1 · layered layout]

DC.3 — Start top-left. Readers scan top-left to bottom-right, so the entry point belongs there and the final dependency at the end.

Hierarchy and grouping

DC.4 — Establish a visual hierarchy. The primary request path is the loudest element on the page; supporting services are quieter — smaller, lighter, set aside. When everything is equally prominent, nothing reads as the main story.

DC.5 — Keep related elements close. Proximity signals relationship (Gestalt grouping). A line spanning the whole canvas usually means two related things were placed too far apart. [Information design — proximity]

DC.6 — Enclose groups in labelled boundaries. Network, application, and data zones are drawn as containers; the boundary carries the grouping, not scattered loose icons.

Cross-cutting concerns

DC.7 — Lift cross-cutting services out of the main flow. Observability (logging, monitoring, tracing) and platform/security services (IAM, KMS, secrets) should sit in their own grouped bands — not thread an individual line out to every consumer. Represent "all services emit logs/traces" once, with a single boundary or a short note, rather than one line per node. This is the single highest-impact change for a dense diagram.

DC.8 — Give cross-cutting concerns their own view when needed. If security or observability relationships are essential detail, they belong in a dedicated view, not overlaid on the main flow. [ISO 42010 viewpoints]

Lines and connectors

DC.9 — Route orthogonally and minimise crossings. Right-angle lines read as deliberate; diagonals read as tangled. No edge should cross an unrelated box. [Graph-drawing aesthetics]

DC.10 — Give lines a defined grammar plus a legend. Fix each line style's meaning (e.g. solid = synchronous call, dashed = asynchronous/event) and show the legend. Undifferentiated lines blur into noise.

Visual encoding

DC.11 — Make colour mean something, and cap it. Colour encodes tier, zone, or status — never decoration — with at most two or three in play. Use saturation and weight for emphasis: primary flow bold and saturated, secondary services faded back.

DC.12 — Use one icon vocabulary. The same concept always renders as the same shape, consistently across every diagram.

Labelling and framing

DC.13 — Frame every diagram. A title, a one-line statement of what it shows, and a legend — on every diagram.

DC.14 — Label edges only when intent isn't obvious. Over-labelling clutters as badly as crossing lines. Names are short, consistent, and sentence case.

Breathing room

DC.15 — Align to a grid and protect whitespace. Consistent spacing and box sizes; nothing touches its neighbour or the canvas edge. Crowding is treated as a defect, not a cosmetic detail.


If you change only two things on an existing diagram: enforce one layered flow direction (DC.1–DC.2), and lift observability and security/platform services into their own grouped bands instead of connecting each to everything (DC.7). Those two carry most of the clarity gain without touching the architecture itself.




Phase 4 — Decisions and traceability

C4.1 — Record every significant decision as an ADR. Each choice (managed service vs self-hosted, region topology, sync vs async, datastore selection) gets a short Architecture Decision Record: context, decision, alternatives, consequences. The "why" is the most valuable and most-forgotten artefact. [ADRs]

C4.2 — Maintain traceability from requirement to view. Every NFR and concern from Phase 0 maps to the view(s) and decision(s) that satisfy it. [ISO 42010]


Phase 5 — Validate against quality dimensions

C5.1 — Review the design against the Well-Architected pillars. Pressure-test it on operational excellence, security, reliability, performance efficiency, cost optimisation, and sustainability — explicitly, pillar by pillar. [Well-Architected]

C5.2 — Run a stakeholder walkthrough. Each stakeholder confirms their concern is answered by a view they can read without explanation. If they can't read it, the layout — not the reader — has failed. [ISO 42010]

C5.3 — Check single-points-of-failure and trust boundaries explicitly. Reliability and security review are mandatory passes, not optional. [Well-Architected]


Phase 6 — Maintain as a living artefact

C6.1 — Keep one canonical source of truth. Each diagram derives from a single authoritative version; every view stays consistent with it, so no stale copies drift apart from the real architecture. [Configuration discipline]

C6.2 — Version and review diagram changes. Track how diagrams change over time and review updates deliberately, so the architecture picture never silently diverges from reality. [Change-management discipline]

C6.3 — Re-validate on every significant change. Any new component re-runs Phases 1, 2, and 5 — it does not get bolted onto the existing canvas freehand.


The short version

If you internalise only five clauses: decompose by level and concern (C1), one consistent flow direction (C2.1), containment over connection (C2.2), don't position by hand at scale (C2.5), and record the why as ADRs (C4.1). Those five remove the bulk of the chaos and most of the rework.