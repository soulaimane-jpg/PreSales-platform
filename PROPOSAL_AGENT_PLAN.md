# Proposal-Fill Agent — Next Increment (Plan)

**Date:** 2026-06-30 · **Component:** `claude_chatbot/proposal_fill/` + `PiSales/components/ProposalFill/`
**Status:** design — not yet implemented. Builds on the shipped template-fill agent (`/platform/proposal-fill`).

> Code snippets below are **reference implementations** — concrete enough to check a real implementation against, not necessarily drop-in. All Mermaid diagrams were validated via **mermaid.ink** (each returns HTTP 200).

## Context

The proposal-fill agent (target-arch §5.5) is live: upload a `.docx` template with yellow-highlighted placeholders + an RFP PDF → an isolated Claude tool-loop fills each placeholder, grounded in the RFP, returns Word tracked changes. Three gaps surfaced in use:

1. **No comment-revision capability.** The agent only fills yellow placeholders; it can't take a reviewed proposal back and address Word comments.
2. **The RFP pre-pass is invisible.** `build_rfp_index` (extract → segment → summarize) runs synchronously inside `/prepare`; the GUI sees only the final JSON, and the exact context handed to the agent is never shown.
3. **The agent doesn't fetch RFP sections.** It fills from the section *summaries* already in the system prompt and never calls `get_rfp_section` / `get_rfp_page` / `search_rfp`.

### Root cause of #3 (verified in code)

- `ProposalFillAgent._system()` ([agent.py:150-154](claude_chatbot/proposal_fill/agent.py#L150)) bakes every section's LLM **summary** into the `SECTION INDEX`. The model sees enough to answer and skips the fetch tools.
- `apply_fill` takes only `{id, text}` — **no citation required** — and `_dispatch` never passes `source_pages` ([agent.py:201](claude_chatbot/proposal_fill/agent.py#L201)), so `placeholder.filled.source_pages` is always `[]` (why the GUI "pp. X" never shows).

### Decisions (from product)

- **Comments** are a **separate revision pass** — own mode + inputs, no placeholders expected.
- After a comment is addressed: **mark it resolved (`w:done`) + add a reply note**; the edit stays a tracked change.
- **#3 grounding:** show in the interface (never in the `.docx`) the **RFP requirement(s) a fill responds to** — an *optional* tag, not a "source", since synthesis fields (e.g. the executive summary) draw on the whole RFP and point at nothing specific. The forcing function for fetching moves to its root cause: the prompt's SECTION INDEX carries **titles + page ranges only (no summaries)**, so the model must fetch section content to fill anything. The tag is optional and never rejected.

### Two modes, one page

```mermaid
flowchart TD
    U["User at /platform/proposal-fill"] --> MODE{Mode}
    MODE -->|Fill| F1["Upload template .docx + RFP .pdf"]
    MODE -->|Comments| C1["Upload reviewed .docx + optional RFP"]
    F1 --> PREP["prepare/stream: build RFP index + extract placeholders"]
    C1 --> PREP2["prepare/stream: build RFP index + extract comments"]
    PREP --> RUN["run/stream: agent fills placeholders"]
    PREP2 --> RUN2["run/stream: agent addresses comments"]
    RUN --> DL["download .docx with tracked changes"]
    RUN2 --> DL
```

---

## Workstream P1 — Grounding & citations (fixes #3)

**Idea.** Two moves. (1) **Trim the prompt** — the SECTION INDEX carries titles + page ranges only; dropping the summary text (which let the model answer blind) means it must call the RFP tools to get content. (2) **Optional requirement tag** — `apply_fill` accepts an *optional* `requirements` field naming the RFP requirement(s) the fill responds to; when present it's validated against an in-run **fetch ledger** so displayed tags are honest, and surfaced in the UI only (never the doc). Synthesis fields (the executive summary) simply omit it. **No hard reject** — a fill is never blocked for lacking a tag.

**Touches.** [agent.py](claude_chatbot/proposal_fill/agent.py) (tool schema, ledger, dispatch validation, prompt), [placeholders.py](claude_chatbot/proposal_fill/placeholders.py) (`apply_fill` already accepts `source_pages`), [ProposalActivity.tsx](PiSales/components/ProposalFill/ProposalActivity.tsx) + [ProposalFillPage.tsx](PiSales/components/ProposalFill/ProposalFillPage.tsx).

### Grounding model (trimmed index forces the fetch; requirement tag is optional)

```mermaid
flowchart TD
    IDX["SECTION INDEX in prompt: titles + page ranges only, no summaries"]
    IDX --> NEED["Model cannot answer from titles alone"]
    NEED --> FETCH["Fetch RFP: get_rfp_section / get_rfp_page / search_rfp → ledger"]
    FETCH --> FILL["apply_fill(id, text, requirements?)"]
    FILL --> Q{requirements provided?}
    Q -->|yes| V{refs in ledger?}
    V -->|no| WARN["drop unverified refs; keep the fill"]
    V -->|yes| OK["write tracked change; show requirements in UI"]
    Q -->|no| OK2["write tracked change; synthesis field, nothing shown"]
```

### `agent.py` — tool schema (optional `requirements` tag)

```python
{
    "name": "apply_fill",
    "description": (
        "Write the finished text for a placeholder as a Word tracked change. "
        "OPTIONALLY tag the RFP requirement(s) this field responds to in `requirements` — "
        "each a section_id/pages you actually fetched plus a short paraphrase. Omit it for "
        "synthesis fields (e.g. an executive summary) that draw on the whole RFP. The tag is "
        "shown to the reviewer, never written into the document."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "id": {"type": "string"},
            "text": {"type": "string"},
            "requirements": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "section_id": {"type": "string"},
                        "pages": {"type": "array", "items": {"type": "integer"}},
                        "summary": {"type": "string"},   # short paraphrase of the requirement
                    },
                },
            },
        },
        "required": ["id", "text"],   # requirements is optional
    },
}
```

### `agent.py` — fetch ledger (init + updated on every RFP read)

```python
# __init__
self._fetched_secs: set[str] = set()
self._fetched_pages: set[int] = set()

# inside _dispatch — record what the model actually retrieved
if name == "get_rfp_section":
    sid = args.get("section_id")
    text = self.index.get("_section_text", {}).get(sid, "")
    sec = next((s for s in self.index.get("sections", []) if s["section_id"] == sid), None)
    pages = sec["pages"] if sec else []
    if text:
        self._fetched_secs.add(sid)
        self._fetched_pages.update(pages)
    return {"model_text": wrap_untrusted(text, source=f"rfp:{sid}"),
            "section_id": sid, "pages": pages, "chars": len(text)}

if name == "get_rfp_page":
    pg = int(args.get("page", 0) or 0)
    page_text = self.index.get("page_text", [])
    text = page_text[pg - 1] if 1 <= pg <= len(page_text) else ""
    if text:
        self._fetched_pages.add(pg)
    return {"model_text": wrap_untrusted(text, source=f"rfp:p{pg}"), "page": pg, "chars": len(text)}

if name == "search_rfp":
    res = keyword_search(self.index.get("page_text", []), args.get("query", ""))
    self._fetched_pages.update(res["pages"])   # snippets count as grounding for those pages
    body = "\n\n".join(f'[p{h["page"]}] {h["snippet"]}' for h in res["hits"]) or "(no matches)"
    return {"model_text": wrap_untrusted(body, source="rfp:search"),
            "query": res["query"], "matches": len(res["hits"]), "pages": res["pages"]}
```

### `agent.py` — `apply_fill` dispatch (always fills; tag is verified, never blocking)

```python
def _verify_requirements(self, reqs):
    """Keep only requirement refs whose section/pages were actually fetched this run,
    so the UI never shows a tag the model didn't ground. Returns (verified, dropped)."""
    verified, dropped = [], []
    for r in reqs or []:
        sid = r.get("section_id")
        pages = {int(p) for p in (r.get("pages") or [])}
        sec_pages = set(next((x["pages"] for x in self.index["sections"] if x["section_id"] == sid), []))
        grounded = (sid in self._fetched_secs) or bool(pages & self._fetched_pages) or bool(sec_pages & self._fetched_pages)
        (verified if grounded else dropped).append(r)
    return verified, dropped

if name == "apply_fill":
    pid = args.get("id")
    text = _strip_control(str(args.get("text", "")))[:8000]
    verified, _dropped = self._verify_requirements(args.get("requirements"))
    display_pages = sorted({int(p) for r in verified for p in (r.get("pages") or [])})

    when = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    rec = self.doc.apply_fill(pid, text, when=when, source_pages=display_pages)  # text only -> tracked change
    return {"model_text": json.dumps({"ok": True, "remaining": rec["remaining"]}),
            "id": pid, "remaining": rec["remaining"], "chars": len(text),
            "instruction": rec["instruction"], "text": text,
            "requirements": verified}   # [] for synthesis fields -> nothing shown
```

The fill is never blocked; unverified refs are silently dropped so the UI only shows grounded tags. The `placeholder.filled` emit ([agent.py:266-272](claude_chatbot/proposal_fill/agent.py#L266)) gains `"requirements": out.get("requirements")`.

### `agent.py` — prompt (trim summaries; tag requirements when there is one)

The SECTION INDEX now lists titles + page ranges only — no summary text — so the model has to fetch to learn what a section says.

```python
SYSTEM = (
    "... (unchanged preamble) ...\n\n"
    "GROUNDING: the SECTION INDEX gives only section titles and page ranges. To fill a field you "
    "MUST fetch the actual text with get_rfp_section / get_rfp_page / search_rfp. When a field "
    "answers a specific RFP requirement, tag it in apply_fill.requirements (section_id/pages you "
    "fetched + a short paraphrase). For synthesis fields like an executive summary, omit it.\n\n"
    "... (unchanged SAFETY block) ..."
)
```

### Sequence (the loop that results)

```mermaid
sequenceDiagram
    participant M as Claude
    participant A as Agent
    participant D as DocState
    M->>A: get_rfp_section s03
    A->>A: ledger += s03
    A-->>M: section text (untrusted-wrapped)
    M->>A: apply_fill id, text, requirements=[s03]
    A->>A: verify s03 in ledger? yes
    A->>D: tracked replace (text only, no tag)
    A-->>M: ok, remaining N
    Note over A: emit placeholder.filled with requirements to UI
```

### Frontend — show the requirement(s) on filled rows (interface only)

```tsx
// ProposalActivity.tsx — extend the "filled" entry + render requirement chips
| { kind: "filled"; placeholderId: string; instruction: string; preview: string;
    requirements?: { section_id?: string; pages?: number[]; summary?: string }[] };

{e.requirements?.length ? (
  <span className="ml-auto flex flex-wrap gap-1">
    {e.requirements.map((r, i) => (
      <span key={i} title={r.summary}
            className="rounded-full bg-blue-50 px-1.5 text-[10px] text-blue-700">
        {r.section_id ?? ""}{r.pages?.length ? ` · p${r.pages.join(",")}` : ""}
      </span>
    ))}
  </span>
) : null}   {/* synthesis fields (exec summary) show no chip — that's expected */}
```

```tsx
// ProposalFillPage.tsx — carry requirements through the placeholder.filled handler
} else if (event === "placeholder.filled") {
  pushEntry({ kind: "filled",
    placeholderId: String(data.placeholder_id),
    instruction: String(data.instruction || ""),
    preview: String(data.preview || ""),
    requirements: (data.requirements as any) ?? [] });
}
```

**Acceptance.** Because the prompt index has no summaries, each fill is preceded by ≥1 RFP fetch; requirement-backed fills show a requirement chip (section/pages), synthesis fields (exec summary) show none; the downloaded `.docx` contains no requirement/citation text.

---

## Workstream P2 — Stream the RFP pre-pass + show agent context (fixes #2)

**Idea.** Stream `build_rfp_index` so the GUI shows the RFP read pass-by-pass, and surface the **exact context handed to the agent** (the `SECTION INDEX` from `_system()`) in a panel — sharing one helper so prompt and UI can't drift.

**Touches.** [rfp_index.py](claude_chatbot/proposal_fill/rfp_index.py), [router.py](claude_chatbot/proposal_fill/router.py) (new SSE endpoint), [agent.py](claude_chatbot/proposal_fill/agent.py) (extract `section_index_text`), [ProposalFillPage.tsx](PiSales/components/ProposalFill/ProposalFillPage.tsx) + [ProposalActivity.tsx](PiSales/components/ProposalFill/ProposalActivity.tsx).

### Pre-pass pipeline & events

```mermaid
flowchart LR
    PDF["RFP PDF"] --> EX["extract_pages → rfp.extract.done"]
    EX --> SEG["segment_sections → rfp.segment.done"]
    SEG --> SUM["summarize each → rfp.summarize (n events)"]
    SUM --> CTX["context.ready: system + SECTION INDEX"]
    CTX --> UI["GUI: live steps + Context panel"]
```

### `agent.py` — single source of the injected context (refactor)

```python
def section_index_text(index: Dict[str, Any]) -> str:
    # titles + page ranges only — summaries are intentionally NOT injected (P1 forcing function)
    lines = [f'- {s["section_id"]} "{s["title"]}" (pages {s["pages"]})'
             for s in index.get("sections", [])]
    return "SECTION INDEX:\n" + "\n".join(lines)

# ProposalFillAgent._system() now reuses it -> prompt and the "Context" panel render the same string
def _system(self) -> str:
    return SYSTEM + "\n\n" + section_index_text(self.index)
```

The pre-pass still **computes and streams** per-section summaries (`rfp.summarize`) so the human sees what the RFP contains — but they are not injected into the prompt, so the "Context given to the agent" panel honestly shows the lean titles-only index the model actually receives.

### `rfp_index.py` — streaming build (one event per pass)

```python
async def build_rfp_index_streaming(pdf_bytes, emit, *, client=None, summarize=True):
    await emit("rfp.extract.start", {})
    pages = extract_pages(pdf_bytes)
    await emit("rfp.extract.done", {"pages": len(pages)})

    sections = segment_sections(pages)
    await emit("rfp.segment.done", {
        "count": len(sections),
        "sections": [{"section_id": s["section_id"], "title": s["title"], "pages": s["pages"]} for s in sections]})

    if summarize:
        for sec in sections:
            _summarize_one(sec, client=client)        # factored out of summarize_sections()
            await emit("rfp.summarize", {"section_id": sec["section_id"],
                                         "title": sec["title"], "summary": sec.get("summary", "")})

    index = {"pages": len(pages), "page_text": pages,
             "sections": [{k: s[k] for k in ("section_id", "title", "pages")} | {"summary": s.get("summary", "")}
                          for s in sections],
             "_section_text": {s["section_id"]: s.get("text", "") for s in sections}}
    await emit("context.ready", {"system_preamble": SYSTEM, "section_index": section_index_text(index)})
    return index
```

`summarize_sections` stays for the non-streaming `/run`; extract its per-section body into `_summarize_one(sec, client)` so both call one implementation.

### `router.py` — `POST /prepare/stream` (mirrors `run/stream`)

```python
@router.post("/prepare/stream")
async def prepare_stream(template: UploadFile = File(...), rfp: Optional[UploadFile] = File(None),
                         mode: str = Form("fill"), user=Depends(require_auth_user)):
    _validate_template(template)                       # 415s factored out of prepare()
    pdf_bytes = await _resolve_rfp_bytes(rfp, None)
    template_bytes = await template.read()
    bus = StreamBus()

    async def _build():
        try:
            index = await build_rfp_index_streaming(pdf_bytes, bus.emit)
            doc = DocState(template_bytes)             # placeholders OR comments per mode (P3)
            run_id = store.new_run_id()
            store.put(store.RunState(run_id=run_id, user_email=user.get("email"),
                                     tenant_id=user.get("tenant_id"), index=index, doc=doc, mode=mode))
            await bus.emit("prepared", {"run_id": run_id, "pages": index["pages"],
                                        "sections": index["sections"], "placeholders": doc.placeholders})
        except Exception as exc:
            await bus.emit("run.error", {"message": str(exc)})
        finally:
            await bus.close()

    asyncio.create_task(_build())
    return StreamingResponse(bus.stream(), media_type="text/event-stream")
```

### `/prepare/stream` event flow

```mermaid
sequenceDiagram
    participant UI as ProposalFillPage
    participant R as prepare/stream
    participant IDX as build_rfp_index_streaming
    UI->>R: POST template + rfp
    R->>IDX: run with emit
    IDX-->>UI: rfp.extract.done {pages}
    IDX-->>UI: rfp.segment.done {sections}
    loop each section
        IDX-->>UI: rfp.summarize {summary}
    end
    IDX-->>UI: context.ready {system, section_index}
    R-->>UI: prepared {run_id}
```

### Frontend — pre-pass entries + "Context given to the agent" panel

```tsx
// ProposalActivity.tsx — new entry kinds
| { kind: "rfp"; label: string; detail?: string }
| { kind: "context"; systemPreamble: string; sectionIndex: string };

// ProposalFillPage.tsx — prepare via SSE (replaces the JSON fetch in prepare())
if (event === "rfp.extract.done")  pushEntry({ kind: "rfp", label: "Extracted RFP", detail: `${data.pages} pages` });
if (event === "rfp.segment.done")  pushEntry({ kind: "rfp", label: "Segmented", detail: `${data.count} sections` });
if (event === "rfp.summarize")     pushEntry({ kind: "rfp", label: `Summarized ${data.section_id}`, detail: String(data.title) });
if (event === "context.ready")     setAgentContext({ systemPreamble: String(data.system_preamble), sectionIndex: String(data.section_index) });
if (event === "prepared")          { setPrepared(data); setPhase("prepared"); }
```

```tsx
// collapsible panel rendering the literal agent context
{agentContext && (
  <details className="rounded-lg border border-gray-200 p-4">
    <summary className="cursor-pointer text-sm font-medium text-gray-700">Context given to the agent</summary>
    <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap text-[11px] text-gray-600">
      {agentContext.systemPreamble}{"\n\n"}{agentContext.sectionIndex}
    </pre>
  </details>
)}
```

**Acceptance.** Preparing streams extract → segment → per-section summary into the activity panel; a panel shows the exact system preamble + section index the agent receives; the run still ends with the same `run_id`/placeholder list.

---

## Workstream P3 — Comment-revision pass (fixes #1)

**Idea.** A second mode: upload a **reviewed `.docx`** (Word comments) + optional RFP. The agent reads each comment, revises the anchored text as a tracked change (reusing [tracked_changes.py](claude_chatbot/proposal_fill/tracked_changes.py)`.apply_tracked_replacement`), then marks the comment resolved with a reply.

**Touches.** new `proposal_fill/comments.py`; [agent.py](claude_chatbot/proposal_fill/agent.py) (mode + 3 tools); [router.py](claude_chatbot/proposal_fill/router.py) (`mode`); [store.py](claude_chatbot/proposal_fill/store.py) (carry `mode`); frontend mode selector + comments list.

### How Word stores a comment (what the parser maps)

```mermaid
flowchart TB
    subgraph doc["document.xml"]
        CRS["w:commentRangeStart id=1"]
        RUNS["w:r runs = target text"]
        CRE["w:commentRangeEnd id=1"]
        REF["w:commentReference id=1"]
        CRS --> RUNS --> CRE --> REF
    end
    subgraph cmts["comments.xml"]
        C["w:comment id=1 = author, text"]
    end
    subgraph ext["commentsExtended.xml"]
        E["w15:commentEx done=1"]
    end
    REF -.id.-> C
    C -.paraId.-> E
```

### `comments.py` — parse comments + anchored runs (lxml; python-docx has no API)

```python
from lxml import etree

W   = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
W15 = "http://schemas.microsoft.com/office/word/2012/wordml"
NS  = {"w": W, "w15": W15}
COMMENTS_RELTYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments"

def _qn(tag: str) -> str:
    p, local = tag.split(":"); return f"{{{NS[p]}}}{local}"

def _find_part(document, reltype):
    for rel in document.part.rels.values():
        if rel.reltype == reltype:
            return rel.target_part
    return None

def _runs_in_range(body, cid: str):
    """v1: collect <w:r> in document order strictly between the start/end markers for `cid`."""
    start = body.find(f".//{_qn('w:commentRangeStart')}[@{_qn('w:id')}='{cid}']")
    end   = body.find(f".//{_qn('w:commentRangeEnd')}[@{_qn('w:id')}='{cid}']")
    if start is None or end is None:
        return None, []
    runs, inside = [], False
    for el in body.iter():
        if el is start: inside = True; continue
        if el is end:   break
        if inside and el.tag == _qn("w:r"):
            runs.append(el)
    return (start.getparent(), runs)

def extract_comments(document):
    """Return (comments_json, locations). locations[id] = {paragraph_p, run_elems}."""
    part = _find_part(document, COMMENTS_RELTYPE)
    meta = {}
    if part is not None:
        root = etree.fromstring(part.blob)
        for c in root.findall(_qn("w:comment")):
            cid = c.get(_qn("w:id"))
            meta[cid] = {"author": c.get(_qn("w:author")) or "",
                         "text": "".join(t.text or "" for t in c.iter(_qn("w:t"))).strip()}

    body = document.element.body
    comments, locations = [], {}
    for cid, info in meta.items():
        para_p, run_elems = _runs_in_range(body, cid)
        target = "".join("".join(t.text or "" for t in r.findall(_qn("w:t"))) for r in run_elems)
        comments.append({"comment_id": cid, "author": info["author"], "text": info["text"],
                         "target_text": target, "status": "pending"})
        if run_elems:
            locations[cid] = {"paragraph_p": para_p, "run_elems": run_elems}
    return comments, locations
```

### `comments.py` — resolve + reply (best-effort threading)

```python
def resolve_comment(document, comment_id: str, *, reply_text: str, author: str, when: str) -> None:
    """Mark the comment done in commentsExtended.xml and append a reply comment.
    If commentsExtended is absent, fall back to a standalone reply anchored at the same range."""
    # 1) set w15:done="1" for this comment's commentEx (matched via the comment paragraph's w14:paraId)
    ext = _find_part(document, "http://schemas.microsoft.com/office/2011/relationships/commentsExtended")
    if ext is not None:
        root = etree.fromstring(ext.blob)
        para_id = _comment_para_id(document, comment_id)          # w14:paraId of the comment's <w:p>
        for cx in root.findall(_qn("w15:commentEx")):
            if cx.get(_qn("w15:paraIdParent")) == para_id or cx.get(_qn("w15:paraId")) == para_id:
                cx.set(_qn("w15:done"), "1")
        ext._blob = etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True)
    # 2) append a reply <w:comment> to comments.xml (author = Diana), linked to the same range
    _append_reply_comment(document, comment_id, reply_text=reply_text, author=author, when=when)
```

> Reply-threading (`w15:paraIdParent`) and `w:done` are the fiddly bits; mark this module's threading path **best-effort** and unit-test on a fixture `.docx` exported from Word. If threading can't be established, a standalone reply comment + `w:done` is acceptable for v1.

### `agent.py` — comment-mode tools + dispatch (same optional `requirements` tag as P1)

```python
COMMENT_TOOLS = [
    {"name": "list_comments", "description": "List reviewer comments still pending. Call first.",
     "input_schema": {"type": "object", "properties": {}}},
    {"name": "get_comment", "description": "One comment: instruction text + the document text it points to.",
     "input_schema": {"type": "object", "properties": {"comment_id": {"type": "string"}}, "required": ["comment_id"]}},
    # get_rfp_section / get_rfp_page / search_rfp reused unchanged
    {"name": "apply_comment_fix",
     "description": ("Revise the text a comment points to, as a Word tracked change, then resolve the "
                     "comment with a reply. OPTIONALLY tag the RFP requirement(s) you used in "
                     "`requirements` (shown to the reviewer, not written to the doc)."),
     "input_schema": {"type": "object", "properties": {
         "comment_id": {"type": "string"}, "new_text": {"type": "string"},
         "requirements": {"type": "array", "items": {"type": "object"}}},
       "required": ["comment_id", "new_text"]}},
]

# dispatch (abridged): verify the optional tag (same _verify_requirements as P1), then:
if name == "apply_comment_fix":
    cid, new_text = args["comment_id"], _strip_control(str(args["new_text"]))[:8000]
    verified, _ = self._verify_requirements(args.get("requirements"))
    when = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    rec = self.doc.apply_comment_fix(cid, new_text, when=when)        # tracked replace anchored runs
    resolve_comment(self.doc.document, cid,
                    reply_text=f"Addressed: {new_text[:200]}", author=self.doc.author, when=when)
    return {"model_text": json.dumps({"ok": True, "remaining": rec["remaining"]}),
            "comment_id": cid, "remaining": rec["remaining"], "requirements": verified}
```

`DocState.apply_comment_fix(cid, new_text, when)` mirrors `apply_fill`: look up `locations[cid]`, call `apply_tracked_replacement(para_p, run_elems, new_text, ...)`, set the comment status to `addressed`.

### `agent.py` — mode switch

```python
class ProposalFillAgent:
    def __init__(self, index, doc, *, run_id, mode: str = "fill", client=None, ...):
        self.mode = mode
        ...
    def _tools(self):  return TOOLS if self.mode == "fill" else COMMENT_TOOLS
    def _system(self): return (SYSTEM if self.mode == "fill" else SYSTEM_COMMENTS) + "\n\n" + section_index_text(self.index)
    # _create() uses self._tools(); the loop's first user message branches on mode
    #   fill     -> "Fill every placeholder ... Start by calling list_placeholders."
    #   comments -> "Address every reviewer comment ... Start by calling list_comments."
```

`store.RunState` gains `mode: str = "fill"`; `router.run_stream` passes `mode=st.mode` into `ProposalFillAgent`.

### Comment-revision sequence

```mermaid
sequenceDiagram
    participant U as User
    participant A as Agent in comments mode
    participant D as DocState
    U->>A: upload reviewed.docx + optional RFP
    A->>A: list_comments / get_comment
    opt RFP provided
        A->>A: get_rfp_section / search_rfp for grounding
    end
    A->>D: apply_comment_fix id, new_text, requirements?
    D->>D: tracked replace anchored runs
    D->>D: set w:done=1 + add reply note
    A-->>U: comment.addressed, requirements shown in UI
```

### Frontend — mode selector + comments list

```tsx
// ProposalFillPage.tsx — two entry cards; mode drives inputs + which list renders
const [mode, setMode] = useState<"fill" | "comments">("fill");
// Fill:     FilePick template(.docx) + rfp(.pdf)      -> prepare/stream (mode=fill)
// Comments: FilePick reviewed(.docx) + optional rfp   -> prepare/stream (mode=comments)
// "Detected" panel: placeholders list (fill) OR comments list (comments), same pending/done dots
// run/stream handler also listens for "comment.addressed" -> mark its dot green + citation chip
```

**v1 scope.** Single-paragraph comment ranges only (multi-paragraph deferred); point comments with no anchored runs → skip with a surfaced note; reply-threading best-effort per above.

**Acceptance.** Uploading a `.docx` with comments lists them; running revises each anchored span as a tracked change, marks it resolved with a reply, and shows the citation in the UI (not the doc); the download opens in Word with tracked edits + resolved comments.

---

## Cross-cutting

- **Store/persistence.** All three reuse in-memory `RunState` ([store.py](claude_chatbot/proposal_fill/store.py)); the GCS/DB-rehydrate limitation is unchanged (note, not in scope).
- **Isolation & safety.** Unchanged — agent imports nothing from Diana/agents; RFP/comment text stays wrapped as untrusted via [guards/injection.py](claude_chatbot/guards/injection.py); injection flags still surface per tool result.
- **Tests.** Extend [tests/test_proposal_fill.py](claude_chatbot/tests/test_proposal_fill.py): P1 grounding-rejection path; P2 streaming pre-pass events; P3 comment parse + tracked-fix + resolve on a fixture `.docx` with comments.

## Suggested order

**P1** (small, high-impact, unblocks trustworthy fills) → **P2** (reuses the streaming pattern) → **P3** (largest, new OOXML surface).

## Verification (end-to-end)

1. `docker compose up -d`; open `/platform/proposal-fill`.
2. **P1:** run a fill; confirm the stream shows `get_rfp_section`/`search_rfp` before fills, citation chips on filled rows, and a citation-free downloaded `.docx`.
3. **P2:** upload an RFP; watch extract → segment → summarize stream; open "Context given to the agent".
4. **P3:** switch to "Address review comments", upload a `.docx` with comments; confirm each is revised as a tracked change, resolved with a reply, and cited in the UI.
5. `bash scripts/verify.sh` (proposal-fill tests green).

*Diagrams validated via mermaid.ink (HTTP 200 each).*
