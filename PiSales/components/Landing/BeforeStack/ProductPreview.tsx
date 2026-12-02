"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  FileText,
  Folder,
  Layers,
  LayoutDashboard,
  ShieldCheck,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import Brand from "./Brand";
import {
  billOfMaterials,
  cloudProviders,
  money,
  type CloudId,
  type PreviewTab,
} from "./demo-data";

export const ArchitectureCanvas = dynamic(
  () => import("./ArchitectureCanvas"),
  {
    ssr: false,
    loading: () => (
      <div className="bs-canvas-loading">
        <Layers size={24} />
        <span>Loading architecture…</span>
      </div>
    ),
  },
);

const tabs: PreviewTab[] = ["Diagram", "BOM", "Validation", "Proposal"];

function exportSample(cloud: CloudId, cost: number) {
  const provider = cloudProviders.find((item) => item.id === cloud)!;
  const sample = {
    name: "BeforeStack e-commerce architecture sample",
    provider: provider.name,
    region: provider.region,
    estimatedMonthlyCost: cost,
    currency: "USD",
    estimateType: "Illustrative demo pricing, not a live quote",
    components: [
      { id: "users", service: "Web and mobile users" },
      { id: "lb", service: "Managed HTTPS load balancer" },
      { id: "compute", service: "Auto-scaling compute", instances: 3 },
      { id: "db", service: "Encrypted managed database" },
      { id: "storage", service: "Object storage" },
    ],
    connections: [
      ["users", "lb"],
      ["lb", "compute"],
      ["compute", "db"],
      ["compute", "storage"],
    ],
  };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(sample, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "beforestack-architecture-sample.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ProductPreview({
  paused,
  activeTab,
  onTabChange,
  cloud,
  onCloudChange,
  cost,
  onOptimize,
}: {
  paused: boolean;
  activeTab: PreviewTab;
  onTabChange: (tab: PreviewTab) => void;
  cloud: CloudId;
  onCloudChange: (cloud: CloudId) => void;
  cost: number;
  onOptimize: () => void;
}) {
  const [optimized, setOptimized] = useState(false);
  const provider = cloudProviders.find((item) => item.id === cloud)!;
  return (
    <div className="bs-product-preview">
      <div className="bs-preview-topbar">
        <div className="bs-preview-brand">
          <Brand compact />
          <span>
            Before<span>Stack</span>
          </span>
        </div>
        <div className="bs-breadcrumb">
          Projects <ChevronRight size={10} /> <span>E-commerce platform</span>
        </div>
        <button
          className="bs-mini-export"
          onClick={() => exportSample(cloud, cost)}
          title="Download this sample architecture as JSON"
        >
          <ArrowDownToLine size={12} /> Sample export
        </button>
      </div>
      <div className="bs-preview-workspace">
        <aside className="bs-preview-sidebar" aria-label="Preview sections">
          {[
            { icon: Layers, label: "Design", tab: "Diagram" as const },
            { icon: Folder, label: "Projects", tab: "Proposal" as const },
            { icon: CircleDollarSign, label: "Estimates", tab: "BOM" as const },
            {
              icon: ShieldCheck,
              label: "Validation",
              tab: "Validation" as const,
            },
          ].map(({ icon: Icon, label, tab }) => (
            <button
              key={label}
              onClick={() => onTabChange(tab)}
              className={activeTab === tab ? "is-active" : ""}
              aria-pressed={activeTab === tab}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          ))}
          <div className="bs-sidebar-bottom">
            <LayoutDashboard size={13} />
            <span>Demo workspace</span>
          </div>
        </aside>
        <div className="bs-preview-main">
          <div className="bs-preview-toolbar">
            <h2>Architecture design</h2>
            <div
              className="bs-preview-tabs"
              role="group"
              aria-label="Architecture preview views"
            >
              {tabs.map((tab) => (
                <button
                  key={tab}
                  onClick={() => onTabChange(tab)}
                  aria-pressed={activeTab === tab}
                  className={activeTab === tab ? "is-active" : ""}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
          <div className="bs-preview-body">
            <div
              className="bs-preview-view"
              aria-label={`${activeTab} sample preview`}
            >
              {activeTab === "Diagram" ? (
                <ArchitectureCanvas paused={paused} />
              ) : (
                <div className="bs-preview-document">
                  {activeTab === "BOM" && (
                    <>
                      <div className="bs-document-icon">
                        <CircleDollarSign size={23} />
                      </div>
                      <h3>Bill of materials</h3>
                      <p>Illustrative monthly estimate</p>
                      <div className="bs-bom-table">
                        {billOfMaterials.map((item, index) => (
                          <div key={item.service}>
                            <span>{item.service}</span>
                            <strong>
                              {money(
                                index === 3
                                  ? cost -
                                      billOfMaterials
                                        .slice(0, 3)
                                        .reduce(
                                          (sum, row) =>
                                            sum +
                                            Math.round(
                                              (row.cost / 1280) * cost,
                                            ),
                                          0,
                                        )
                                  : Math.round((item.cost / 1280) * cost),
                              )}
                            </strong>
                          </div>
                        ))}
                        <div className="bs-bom-total">
                          <span>Estimated total</span>
                          <strong>{money(cost)}</strong>
                        </div>
                      </div>
                    </>
                  )}
                  {activeTab === "Validation" && (
                    <>
                      <div className="bs-document-icon">
                        <ShieldCheck size={23} />
                      </div>
                      <h3>Confidence, built in.</h3>
                      <p>Sample design review</p>
                      {[
                        "HTTPS at the edge",
                        "Managed database encryption",
                        "Auto-scaling compute",
                        "Storage access controls",
                      ].map((check) => (
                        <div className="bs-validation-row" key={check}>
                          <CheckCircle2 size={16} />
                          <span>{check}</span>
                          <small>Passed</small>
                        </div>
                      ))}
                      <small className="bs-preview-disclaimer">
                        Illustrative checks. Validate your own design in the
                        workspace.
                      </small>
                    </>
                  )}
                  {activeTab === "Proposal" && (
                    <>
                      <div className="bs-document-icon">
                        <FileText size={23} />
                      </div>
                      <span className="bs-document-overline">
                        SOLUTION PROPOSAL · SAMPLE
                      </span>
                      <h3>Your next winning proposal.</h3>
                      <p>E-commerce cloud platform</p>
                      <div className="bs-proposal-line">
                        <Check size={14} /> Architecture & technical approach
                      </div>
                      <div className="bs-proposal-line">
                        <Check size={14} /> Cost estimate & bill of materials
                      </div>
                      <div className="bs-proposal-line">
                        <Check size={14} /> Validation & implementation plan
                      </div>
                      <Link href="/diana/designer" className="bs-document-link">
                        Create your own <ArrowRight size={14} />
                      </Link>
                    </>
                  )}
                </div>
              )}
            </div>
            <aside
              className="bs-inspector"
              aria-label="Sample architecture insights"
            >
              <div className="bs-inspector-card bs-diana-card">
                <h3>
                  <Sparkles size={14} /> Diana AI
                </h3>
                <p>
                  {optimized
                    ? "Balanced compute. Smarter spend."
                    : "A better architecture starts with a conversation."}
                </p>
                <button
                  onClick={() => {
                    onOptimize();
                    setOptimized(true);
                  }}
                >
                  <WandSparkles size={12} />{" "}
                  {optimized ? "Compare scenarios" : "Optimize this design"}
                </button>
              </div>
              <div className="bs-inspector-card bs-estimate-card">
                <h3>
                  <CircleDollarSign size={14} /> Monthly estimate
                </h3>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.strong
                    key={cost}
                    initial={paused ? false : { opacity: 0, y: 7 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={paused ? {} : { opacity: 0, y: -7 }}
                    transition={{ duration: 0.18 }}
                  >
                    {money(cost)}
                  </motion.strong>
                </AnimatePresence>
                <span>
                  {provider.name} · {provider.region}
                </span>
                <div className="bs-estimate-meter">
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
                <small>Illustrative demo pricing</small>
              </div>
              <div className="bs-inspector-card bs-checks-card">
                <h3>
                  <CheckCircle2 size={14} /> Validation
                </h3>
                {[
                  "Architecture design",
                  "Security & access",
                  "Cost optimization",
                ].map((text) => (
                  <div key={text}>
                    <Check size={12} />
                    <span>{text}</span>
                    <CheckCircle2 size={10} />
                  </div>
                ))}
                <small>Sample checks</small>
              </div>
            </aside>
          </div>
          <div className="bs-preview-status">
            <span>
              <i /> All changes saved locally
            </span>
            <div aria-label="Preview cloud provider">
              {cloudProviders.map((item) => (
                <button
                  key={item.id}
                  aria-label={`Preview ${item.name}`}
                  aria-pressed={cloud === item.id}
                  onClick={() => onCloudChange(item.id)}
                  className={cloud === item.id ? "is-active" : ""}
                >
                  <Image src={item.logo} alt="" width={16} height={16} />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
