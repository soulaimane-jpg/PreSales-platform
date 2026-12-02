"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import dynamic from "next/dynamic";
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  FileText,
  Layers,
  MessageSquare,
  Pause,
  Play,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useLandingMotion } from "./LandingMotion";
import { billOfMaterials, money, scenarios } from "./demo-data";

const Canvas = dynamic(() => import("./ArchitectureCanvas"), {
  ssr: false,
  loading: () => (
    <div className="bs-tour-loading">
      <Layers size={30} />
      <span>Loading editable architecture</span>
    </div>
  ),
});
const tabs = [
  {
    name: "Discover",
    icon: MessageSquare,
    title: "Start with the customer’s requirements.",
    text: "Use Diana and structured discovery to turn a broad brief into inputs you can work with.",
    points: [
      "Capture goals and constraints",
      "Extract questions from documents",
      "Give the architecture a clear brief",
    ],
  },
  {
    name: "Design",
    icon: Layers,
    title: "Shape the solution. Keep your judgment.",
    text: "Move from an AI-assisted draft to an architecture your team can refine, explain, and share.",
    points: [
      "Edit services and connections",
      "Explore cloud design choices",
      "Export diagrams and Terraform",
    ],
  },
  {
    name: "Review",
    icon: ShieldCheck,
    title: "Bring the tradeoffs into the conversation.",
    text: "Review design recommendations and cost assumptions before they become part of a customer commitment.",
    points: [
      "Compare illustrative design options",
      "Inspect the bill of materials",
      "Review provider and configuration assumptions",
    ],
  },
  {
    name: "Propose",
    icon: FileText,
    title: "Give the proposal a technical foundation.",
    text: "Prepare proposal material from the brief, architecture, and estimate. The RFP document workflow can reference source sections and pages.",
    points: [
      "Analyze customer RFPs",
      "Work with DOCX proposal templates",
      "Review source-referenced responses",
    ],
  },
] as const;
const subscribeVisibility = (callback: () => void) => {
  document.addEventListener("visibilitychange", callback);
  return () => document.removeEventListener("visibilitychange", callback);
};

export default function ProductTour() {
  const [active, setActive] = useState(1);
  const { manualPause, reduced, toggle } = useLandingMotion();
  const hidden = useSyncExternalStore(
    subscribeVisibility,
    () => document.hidden,
    () => false,
  );
  const frame = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    if (!frame.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      const visible = Boolean(entry?.isIntersecting);
      setInView(visible);
      if (visible) setEntered(true);
    });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  const [scenarioId, setScenarioId] = useState("b");
  const scenario = scenarios.find((item) => item.id === scenarioId)!;
  const paused = manualPause || reduced || hidden || !inView;

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft")
      next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    setActive(next);
    tabRefs.current[next]?.focus();
  };
  const exportSample = () => {
    const sample = {
      name: "BeforeStack illustrative architecture",
      estimateType: "Sample values, not a live cloud quote",
      estimatedMonthlyCost: scenario.cost,
      currency: "USD",
      components: [
        "HTTPS load balancer",
        "Auto-scaling compute",
        "Managed database",
        "Object storage",
      ],
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(sample, null, 2)], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "beforestack-example.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div
      ref={frame}
      id="product-tour"
      className={`bs-tour${paused ? " bs-tour-paused" : ""}`}
    >
      <div className="bs-tour-top">
        <span>
          <span className="bs-tour-dot" /> Sample presales workflow
        </span>
        <button
          className="bs-motion-control"
          onClick={toggle}
          disabled={reduced}
          aria-pressed={manualPause}
        >
          {paused ? <Play size={13} /> : <Pause size={13} />}
          {reduced
            ? "Reduced motion"
            : manualPause
              ? "Resume motion"
              : "Pause motion"}
        </button>
      </div>
      <div
        className="bs-tour-tabs"
        role="tablist"
        aria-label="Explore the BeforeStack workflow"
      >
        {tabs.map(({ name, icon: Icon }, index) => (
          <button
            key={name}
            ref={(element) => {
              tabRefs.current[index] = element;
            }}
            id={`bs-tour-tab-${index}`}
            role="tab"
            type="button"
            aria-selected={active === index}
            aria-controls={`bs-tour-panel-${index}`}
            tabIndex={active === index ? 0 : -1}
            onClick={() => setActive(index)}
            onKeyDown={(event) => onTabKey(event, index)}
          >
            <Icon size={17} />
            {name}
          </button>
        ))}
      </div>
      {tabs.map((selected, index) => (
        <div
          className="bs-tour-panel"
          key={selected.name}
          id={`bs-tour-panel-${index}`}
          role="tabpanel"
          aria-labelledby={`bs-tour-tab-${index}`}
          tabIndex={0}
          hidden={active !== index}
        >
          {active === index && (
            <>
              <div className={`bs-tour-visual bs-tour-visual-${active}`}>
                {active === 0 && (
                  <div className="bs-discovery-example">
                    <div className="bs-example-label">
                      EXAMPLE BRIEF · ONLINE RETAIL
                    </div>
                    <div className="bs-customer-message">
                      “We need a cloud design for our online store. Demand
                      changes through the year, and the team wants to understand
                      the cost.”
                    </div>
                    <div className="bs-assistant-caption">
                      <MessageSquare size={18} />
                      <span>Diana · discovery notes</span>
                    </div>
                    <dl>
                      <div>
                        <dt>Business goal</dt>
                        <dd>Support the online retail experience</dd>
                      </div>
                      <div>
                        <dt>Design considerations</dt>
                        <dd>Variable demand, managed data, secure access</dd>
                      </div>
                      <div>
                        <dt>Next step</dt>
                        <dd>Explore the architecture and cost assumptions</dd>
                      </div>
                    </dl>
                  </div>
                )}
                {active === 1 && (
                  <>
                    <div className="bs-tour-canvas-label">
                      <span>E-commerce architecture</span>
                      <span>Editable example</span>
                    </div>
                    {entered ? (
                      <Canvas paused={paused} />
                    ) : (
                      <div className="bs-tour-loading">
                        <Layers size={30} />
                        <span>
                          Load balancer · compute · database · storage
                        </span>
                      </div>
                    )}
                  </>
                )}
                {active === 2 && (
                  <div className="bs-review-example">
                    <div className="bs-example-label">
                      ILLUSTRATIVE MONTHLY ESTIMATE
                    </div>
                    <div className="bs-review-total" aria-live="polite">
                      <strong>{money(scenario.cost)}</strong>
                      <span>{scenario.name}</span>
                    </div>
                    <div
                      className="bs-review-options"
                      role="group"
                      aria-label="Compare sample scenarios"
                    >
                      {scenarios.map((item) => (
                        <button
                          key={item.id}
                          aria-pressed={scenarioId === item.id}
                          onClick={() => setScenarioId(item.id)}
                        >
                          {item.label}
                          <strong>{money(item.cost)}</strong>
                        </button>
                      ))}
                    </div>
                    <div className="bs-tour-bom">
                      {billOfMaterials.map((item, index) => (
                        <div key={item.service}>
                          <span>{item.service}</span>
                          <strong>
                            {money(
                              index === 3
                                ? scenario.cost -
                                    billOfMaterials
                                      .slice(0, 3)
                                      .reduce(
                                        (sum, row) =>
                                          sum +
                                          Math.round(
                                            (row.cost / 1280) * scenario.cost,
                                          ),
                                        0,
                                      )
                                : Math.round(
                                    (item.cost / 1280) * scenario.cost,
                                  ),
                            )}
                          </strong>
                        </div>
                      ))}
                    </div>
                    <p>
                      Sample values to explain the workflow. Actual estimates
                      depend on provider, region, and configuration.
                    </p>
                  </div>
                )}
                {active === 3 && (
                  <div className="bs-proposal-example">
                    <div className="bs-example-label">
                      ILLUSTRATIVE PROPOSAL OUTLINE
                    </div>
                    <div className="bs-document-sheet">
                      <div className="bs-document-heading">
                        <FileText size={23} />
                        <span>
                          Online retail solution
                          <br />
                          <small>Technical proposal · working draft</small>
                        </span>
                      </div>
                      {[
                        "Executive summary",
                        "Recommended architecture",
                        "Cost assumptions",
                        "Implementation approach",
                      ].map((item) => (
                        <div className="bs-outline-row" key={item}>
                          {item}
                          <Check size={14} />
                        </div>
                      ))}
                      <p>Prepared for your team’s review.</p>
                    </div>
                  </div>
                )}
              </div>
              <div className="bs-tour-explanation">
                <span className="bs-eyebrow">
                  {selected.name.toUpperCase()} WITH BEFORESTACK
                </span>
                <h2>{selected.title}</h2>
                <p>{selected.text}</p>
                <ul>
                  {selected.points.map((point) => (
                    <li key={point}>
                      <Check size={16} />
                      {point}
                    </li>
                  ))}
                </ul>
                <Link href="/diana/designer" className="bs-text-link">
                  Explore the designer <ArrowRight size={15} />
                </Link>
              </div>
            </>
          )}
        </div>
      ))}
      <div className="bs-tour-bottom">
        <span>Interactive example · no customer data</span>
        <button onClick={exportSample}>
          <ArrowDownToLine size={13} /> Download example JSON
        </button>
      </div>
    </div>
  );
}
