"use client";

import {
  useState,
  useSyncExternalStore,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, MotionConfig } from "framer-motion";
import {
  ArrowDown,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Database,
  FileText,
  Handshake,
  Laptop,
  Layers,
  Menu,
  MessageSquare,
  Network,
  Pause,
  Play,
  Plug,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import Brand from "./Brand";
import ProductPreview, { ArchitectureCanvas } from "./ProductPreview";
import DemoDialog from "./DemoDialog";
import {
  cloudProviders,
  money,
  scenarios,
  type CloudId,
  type PreviewTab,
} from "./demo-data";

const calendarUrl =
  "https://cal.com/soulaimane-hgbko1/30min?overlayCalendar=true";
const motionQuery = "(prefers-reduced-motion: reduce)";
const subscribeToMotion = (onChange: () => void) => {
  const query = window.matchMedia(motionQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const workflow = [
  {
    icon: MessageSquare,
    name: "Discover",
    text: "Capture requirements with Diana through a natural conversation.",
  },
  {
    icon: Layers,
    name: "Design",
    text: "Generate a multi-cloud architecture and refine it visually.",
  },
  {
    icon: ShieldCheck,
    name: "Validate",
    text: "Check technical feasibility, security, and cost before you commit.",
  },
  {
    icon: FileText,
    name: "Propose",
    text: "Create a professional proposal, BOM, and Terraform ready to deploy.",
  },
];
const capabilities = [
  {
    icon: Network,
    title: "Multi-Agent Design",
    text: "Specialist agents for architecture, security, cost, and implementation.",
    color: "purple",
  },
  {
    icon: Database,
    title: "RAG Knowledge",
    text: "Grounded recommendations from documentation, best practices, and your own knowledge.",
    color: "purple",
  },
  {
    icon: Plug,
    title: "MCP Integration",
    text: "Connect with external tools and data sources through Model Context Protocol.",
    color: "cyan",
  },
];
const audiences = [
  {
    icon: Users,
    title: "Presales Teams",
    text: "Turn opportunities into winning proposals faster.",
  },
  {
    icon: Laptop,
    title: "Cloud Architects",
    text: "Design, validate, and document architectures across clouds.",
  },
  {
    icon: Handshake,
    title: "Technology Partners",
    text: "Align on requirements, solutions, and estimates with your clients.",
  },
];
const freeFeatures = [
  "AI requirements gathering with Diana",
  "Visual cloud architecture designer",
  "Basic cost estimation (BOM)",
  "Export diagrams (PNG, PDF)",
];
const enterpriseFeatures = [
  "Everything in Free, plus:",
  "Advanced cost & scenario simulation",
  "Proposal generation & templates",
  "Terraform export",
  "Team workspace, roles & governance",
];

function Reveal({
  children,
  className = "",
  delay = 0,
  paused,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  paused: boolean;
}) {
  return (
    <motion.div
      className={className}
      initial={paused ? false : { opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{
        duration: paused ? 0 : 0.55,
        delay: paused ? 0 : delay,
        ease: [0.2, 0.65, 0.3, 1],
      }}
    >
      {children}
    </motion.div>
  );
}

export default function BeforeStackLanding() {
  const reducedMotion = useSyncExternalStore(
    subscribeToMotion,
    () => window.matchMedia(motionQuery).matches,
    () => false,
  );
  const [motionPaused, setMotionPaused] = useState(false);
  const paused = Boolean(reducedMotion) || motionPaused;
  const [mobileMenu, setMobileMenu] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<PreviewTab>("Diagram");
  const [cloud, setCloud] = useState<CloudId>("aws");
  const [scenarioId, setScenarioId] = useState("b");
  const [designCloud, setDesignCloud] = useState<CloudId>("aws");
  const { isAuthenticated } = useAuth();
  const scenario = scenarios.find((item) => item.id === scenarioId)!;
  const cost = Math.round(
    scenario.cost *
      (cloud === "gcp" ? 1190 / 1280 : cloud === "azure" ? 1.05 : 1),
  );
  const closeMenu = () => setMobileMenu(false);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      document
        .querySelectorAll<HTMLDetailsElement>(".bs-nav-dropdown[open]")
        .forEach((dropdown) => {
          dropdown.open = false;
        });
      if (mobileMenu) {
        setMobileMenu(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileMenu]);

  return (
    <MotionConfig reducedMotion="user">
      <div className={`bs-site${paused ? " bs-motion-paused" : ""}`}>
        <a className="bs-skip-link" href="#landing-content">
          Skip to content
        </a>
        <header className="bs-header">
          <div className="bs-container bs-header-inner">
            <Link href="/" aria-label="BeforeStack home" className="bs-home">
              <Brand />
            </Link>
            <nav className="bs-desktop-nav" aria-label="Main navigation">
              <details className="bs-nav-dropdown">
                <summary>
                  Product <ChevronDown size={13} />
                </summary>
                <div>
                  <a href="#features">
                    Architecture designer <Layers size={15} />
                  </a>
                  <a href="#how-it-works">
                    How it works <ArrowRight size={15} />
                  </a>
                  <a href="#ai-engine">
                    AI architecture engine <Sparkles size={15} />
                  </a>
                </div>
              </details>
              <a href="#use-cases">Use Cases</a>
              <a href="#pricing">Pricing</a>
              <details className="bs-nav-dropdown">
                <summary>
                  Resources <ChevronDown size={13} />
                </summary>
                <div>
                  <button onClick={() => setDemoOpen(true)}>
                    Interactive demo <Play size={14} />
                  </button>
                  <a href="/diana">
                    Meet Diana <MessageSquare size={15} />
                  </a>
                  <a
                    href={calendarUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Talk to our team <ArrowRight size={15} />
                  </a>
                </div>
              </details>
            </nav>
            <div className="bs-header-actions">
              <Link
                className="bs-signin"
                href={isAuthenticated ? "/platform" : "/login"}
              >
                {isAuthenticated ? "Workspace" : "Sign in"}
              </Link>
              <Link
                href="/diana/designer"
                className="bs-button bs-button-primary bs-header-cta"
              >
                Start designing <ArrowRight size={15} />
              </Link>
              <button
                className="bs-mobile-toggle bs-icon-button"
                ref={menuButton}
                aria-label={mobileMenu ? "Close navigation" : "Open navigation"}
                aria-expanded={mobileMenu}
                aria-controls="bs-mobile-nav"
                onClick={() => setMobileMenu(!mobileMenu)}
              >
                {mobileMenu ? <X size={23} /> : <Menu size={23} />}
              </button>
            </div>
          </div>
          {mobileMenu && (
            <nav
              id="bs-mobile-nav"
              className="bs-mobile-nav"
              aria-label="Mobile navigation"
            >
              <a href="#features" onClick={closeMenu}>
                Product
              </a>
              <a href="#use-cases" onClick={closeMenu}>
                Use Cases
              </a>
              <a href="#pricing" onClick={closeMenu}>
                Pricing
              </a>
              <button
                onClick={() => {
                  closeMenu();
                  setDemoOpen(true);
                }}
              >
                Watch demo <Play size={15} />
              </button>
              <Link
                href="/diana/designer"
                className="bs-button bs-button-primary"
                onClick={closeMenu}
              >
                Start designing <ArrowRight size={15} />
              </Link>
            </nav>
          )}
        </header>

        <div id="landing-content">
          <section className="bs-hero" aria-labelledby="bs-hero-title">
            <div className="bs-hero-glow" aria-hidden="true" />
            <div className="bs-container bs-hero-grid">
              <Reveal className="bs-hero-copy" paused={paused}>
                <span className="bs-eyebrow bs-hero-eyebrow">
                  <span className="bs-status-dot" /> THE AI WORKSPACE FOR CLOUD
                  PRESALES
                </span>
                <h1 id="bs-hero-title">
                  Design with
                  <br />
                  confidence.
                  <br />
                  <span>Before you deploy.</span>
                </h1>
                <p>
                  The AI-powered presales workspace for cloud architects, cost
                  estimation, validation, and proposals.
                </p>
                <div className="bs-hero-actions">
                  <Link
                    href="/diana/designer"
                    className="bs-button bs-button-primary"
                  >
                    Start designing <ArrowRight size={17} />
                  </Link>
                  <button
                    className="bs-button bs-button-outline"
                    onClick={() => setDemoOpen(true)}
                  >
                    <Play size={16} /> Watch demo
                  </button>
                </div>
                <div className="bs-hero-assurances">
                  {[
                    "Requirements to architecture",
                    "Cost & validation",
                    "Proposal & Terraform",
                  ].map((item) => (
                    <span key={item}>
                      <CheckCircle2 size={14} />
                      {item}
                    </span>
                  ))}
                </div>
              </Reveal>
              <Reveal className="bs-hero-product" paused={paused} delay={0.12}>
                <ProductPreview
                  paused={paused}
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                  cloud={cloud}
                  onCloudChange={setCloud}
                  cost={cost}
                  onOptimize={() => {
                    setScenarioId("b");
                    setActiveTab("BOM");
                  }}
                />
              </Reveal>
            </div>
          </section>

          <section
            className="bs-clouds bs-container"
            aria-label="Supported cloud providers"
          >
            <p>Build across your preferred cloud</p>
            <div className="bs-cloud-list">
              <div className="bs-cloud-brand bs-aws">
                <Image
                  src="/logo-cloud/logos/aws.svg"
                  alt="Amazon Web Services"
                  width={76}
                  height={46}
                />
              </div>
              <div className="bs-cloud-brand">
                <Image
                  src="/logo-cloud/logos/google-cloud.svg"
                  alt=""
                  width={38}
                  height={34}
                />
                <span>Google Cloud</span>
              </div>
              <div className="bs-cloud-brand">
                <Image
                  src="/logo-cloud/logos/microsoft-azure.svg"
                  alt=""
                  width={34}
                  height={34}
                />
                <span>Microsoft Azure</span>
              </div>
            </div>
          </section>

          <section
            id="how-it-works"
            className="bs-workflow bs-container"
            aria-labelledby="bs-workflow-title"
          >
            <Reveal paused={paused} className="bs-section-heading">
              <h2 id="bs-workflow-title">
                From idea to <span>winning proposal</span>
              </h2>
              <p>
                A simple, AI-powered workflow for cloud presales and solution
                design.
              </p>
            </Reveal>
            <div className="bs-workflow-grid">
              {workflow.map(({ icon: Icon, name, text }, index) => (
                <Reveal
                  key={name}
                  paused={paused}
                  delay={index * 0.07}
                  className="bs-workflow-item"
                >
                  <div className="bs-workflow-card">
                    <Icon size={28} strokeWidth={1.6} />
                    <div>
                      <span className="bs-step-number">0{index + 1}</span>
                      <h3>{name}</h3>
                      <p>{text}</p>
                    </div>
                  </div>
                  {index < 3 && (
                    <ArrowRight
                      size={21}
                      className="bs-workflow-arrow"
                      aria-hidden="true"
                    />
                  )}
                </Reveal>
              ))}
            </div>
          </section>

          <section
            id="features"
            className="bs-features bs-divider"
            aria-label="Architecture and cost tools"
          >
            <div className="bs-container bs-feature-grid">
              <Reveal paused={paused} className="bs-design-copy">
                <span className="bs-eyebrow">ARCHITECTURE DESIGN</span>
                <h2>
                  Visual, multi-cloud
                  <br />
                  architecture design
                </h2>
                <p>
                  Design, customize, and validate architectures across AWS,
                  Google Cloud, and Azure within an intuitive visual workspace.
                </p>
                <ul className="bs-check-list">
                  {[
                    "50+ cloud services and components",
                    "Real-time validation and best practices",
                    "Export to PNG, PDF, and Terraform",
                  ].map((text) => (
                    <li key={text}>
                      <Check size={19} />
                      {text}
                    </li>
                  ))}
                </ul>
                <Link href="/diana/designer" className="bs-text-link">
                  Explore the designer <ArrowRight size={15} />
                </Link>
              </Reveal>
              <Reveal
                paused={paused}
                delay={0.1}
                className="bs-feature-designer"
              >
                <div className="bs-window-bar">
                  <div className="bs-window-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </div>
                  <span>E-commerce platform</span>
                  <div
                    className="bs-cloud-switch"
                    aria-label="Architecture cloud selection"
                  >
                    {cloudProviders.map((item) => (
                      <button
                        key={item.id}
                        aria-label={`Design with ${item.name}`}
                        aria-pressed={designCloud === item.id}
                        className={designCloud === item.id ? "is-active" : ""}
                        onClick={() => setDesignCloud(item.id)}
                      >
                        <Image src={item.logo} alt="" width={22} height={20} />
                      </button>
                    ))}
                  </div>
                </div>
                <ArchitectureCanvas key={designCloud} compact paused={paused} />
                <div className="bs-feature-designer-caption">
                  <span>
                    <span className="bs-status-dot" />{" "}
                    {
                      cloudProviders.find((item) => item.id === designCloud)!
                        .name
                    }{" "}
                    workspace
                  </span>
                  <Layers size={13} /> 7 components
                </div>
              </Reveal>
              <Reveal paused={paused} delay={0.2} className="bs-cost-copy">
                <span className="bs-eyebrow">SCENARIO & COST SIMULATION</span>
                <h2>
                  Compare scenarios.
                  <br />
                  Optimize costs.
                </h2>
                <p>
                  Run different design options, compare costs, and choose the
                  best fit for your requirements and budget.
                </p>
                <div
                  className="bs-cost-chart"
                  aria-label="Compare illustrative monthly cost scenarios"
                >
                  <div className="bs-cost-bars">
                    {scenarios.map((item) => (
                      <button
                        key={item.id}
                        className={`bs-scenario${scenarioId === item.id ? " is-active" : ""}`}
                        aria-pressed={scenarioId === item.id}
                        aria-label={`${item.label}: ${item.name}, ${money(item.cost)} per month`}
                        onClick={() => setScenarioId(item.id)}
                      >
                        <span className="bs-scenario-check">
                          <Check size={12} />
                        </span>
                        <span className="bs-bar-track">
                          <motion.span
                            className="bs-scenario-bar"
                            initial={false}
                            animate={{
                              height: item.height,
                              opacity: scenarioId === item.id ? 1 : 0.58,
                            }}
                            transition={{ duration: paused ? 0 : 0.4 }}
                          />
                        </span>
                        <strong>{money(item.cost)}</strong>
                        <small>{item.label}</small>
                      </button>
                    ))}
                  </div>
                  <div className="bs-cost-chart-caption" aria-live="polite">
                    <span>{scenario.name}</span>
                    <small>Sample / month</small>
                  </div>
                </div>
                <p className="bs-cost-description" aria-live="polite">
                  {scenario.description}
                </p>
              </Reveal>
            </div>
          </section>

          <section
            id="ai-engine"
            className="bs-engine bs-divider"
            aria-labelledby="bs-engine-title"
          >
            <div className="bs-container bs-engine-grid">
              <Reveal paused={paused} className="bs-engine-intro">
                <h2 id="bs-engine-title">
                  AI <span>Architecture Engine</span>
                </h2>
                <p>
                  Diana brings a multi-agent approach to design, validate, and
                  document production-ready architectures.
                </p>
              </Reveal>
              {capabilities.map(({ icon: Icon, title, text, color }, index) => (
                <Reveal
                  paused={paused}
                  delay={index * 0.06}
                  className="bs-capability"
                  key={title}
                >
                  <span className={`bs-capability-icon bs-icon-${color}`}>
                    <Icon size={24} strokeWidth={1.6} />
                  </span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </Reveal>
              ))}
            </div>
          </section>

          <section
            id="use-cases"
            className="bs-audiences bs-divider"
            aria-labelledby="bs-audiences-title"
          >
            <div className="bs-container bs-audiences-grid">
              <Reveal paused={paused} className="bs-audiences-intro">
                <h2 id="bs-audiences-title">
                  Built for <span>real-world teams</span>
                </h2>
                <p>
                  A flexible workspace for everyone involved in cloud solution
                  design and presales.
                </p>
              </Reveal>
              {audiences.map(({ icon: Icon, title, text }, index) => (
                <Reveal
                  paused={paused}
                  delay={index * 0.06}
                  className="bs-audience-card"
                  key={title}
                >
                  <Icon size={27} strokeWidth={1.6} />
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </section>

          <section
            id="pricing"
            className="bs-pricing bs-divider"
            aria-labelledby="bs-pricing-title"
          >
            <div className="bs-container">
              <Reveal paused={paused} className="bs-section-heading">
                <h2 id="bs-pricing-title">
                  Simple, flexible <span>pricing</span>
                </h2>
                <p>Start for free and scale as your team and needs grow.</p>
              </Reveal>
              <div className="bs-pricing-grid">
                <Reveal paused={paused} className="bs-price-card">
                  <h3>Free</h3>
                  <div className="bs-price">
                    <strong>$0</strong>
                    <span>/ month</span>
                  </div>
                  <p>
                    Get started with the essential features
                    <br className="bs-desktop-break" /> to design and validate
                    architectures.
                  </p>
                  <ul className="bs-check-list">
                    {freeFeatures.map((text) => (
                      <li key={text}>
                        <Check size={19} />
                        {text}
                      </li>
                    ))}
                  </ul>
                  <Link href="/diana" className="bs-button bs-button-outline">
                    Start for free <ArrowRight size={16} />
                  </Link>
                </Reveal>
                <Reveal
                  paused={paused}
                  delay={0.1}
                  className="bs-price-card bs-enterprise-card"
                >
                  <span className="bs-plan-tag">BUILT TO SCALE</span>
                  <h3>Enterprise</h3>
                  <div className="bs-price">
                    <strong>Custom</strong>
                  </div>
                  <p>
                    For teams and organizations that need scale,
                    <br className="bs-desktop-break" /> control, and advanced
                    capabilities.
                  </p>
                  <ul className="bs-check-list">
                    {enterpriseFeatures.map((text) => (
                      <li key={text}>
                        <Check size={19} />
                        {text}
                      </li>
                    ))}
                  </ul>
                  <a
                    href={calendarUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bs-button bs-button-primary"
                  >
                    Talk to our team <ArrowRight size={16} />
                  </a>
                </Reveal>
              </div>
            </div>
          </section>

          <section
            className="bs-final-section bs-container"
            aria-labelledby="bs-final-title"
          >
            <Reveal paused={paused} className="bs-final-cta">
              <span className="bs-eyebrow">
                YOUR NEXT GREAT ARCHITECTURE STARTS HERE
              </span>
              <h2 id="bs-final-title">Ready to design your next solution?</h2>
              <p>
                Turn requirements into validated architectures and winning
                proposals.
              </p>
              <Link
                href="/diana/designer"
                className="bs-button bs-button-primary"
              >
                Start designing <ArrowRight size={17} />
              </Link>
              <ArrowDown
                size={24}
                className="bs-cta-arrow"
                aria-hidden="true"
              />
            </Reveal>
          </section>
        </div>

        <footer className="bs-footer bs-divider">
          <div className="bs-container bs-footer-inner">
            <Link href="/" aria-label="BeforeStack home">
              <Brand />
            </Link>
            <nav aria-label="Footer navigation">
              <a href="#features">Product</a>
              <a href="#use-cases">Use Cases</a>
              <a href="#pricing">Pricing</a>
              <a href="#ai-engine">Resources</a>
            </nav>
            <small>
              © {new Date().getFullYear()} BeforeStack. All rights reserved.
            </small>
          </div>
          <div className="bs-container bs-footer-bottom">
            <span>
              Clarity before complexity. Confidence before deployment.
            </span>
            <div>
              <Link href="/privacy">Privacy</Link>
              <Link href="/terms">Terms</Link>
              <button
                onClick={() => setMotionPaused(!motionPaused)}
                aria-pressed={motionPaused}
                disabled={Boolean(reducedMotion)}
              >
                {paused ? <Play size={12} /> : <Pause size={12} />}
                {reducedMotion
                  ? "Reduced motion"
                  : motionPaused
                    ? "Resume motion"
                    : "Pause motion"}
              </button>
            </div>
          </div>
        </footer>
        <DemoDialog
          open={demoOpen}
          onClose={() => setDemoOpen(false)}
          paused={paused}
        />
      </div>
    </MotionConfig>
  );
}
