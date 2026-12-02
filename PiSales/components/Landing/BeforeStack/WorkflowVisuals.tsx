import {
  Check,
  Cloud,
  Database,
  FileCheck2,
  FileText,
  GitBranch,
  Layers,
  Server,
  ShieldCheck,
} from "lucide-react";

export function HeroWorkflow() {
  return (
    <div className="bs-hero-workflow">
      <div className="bs-workflow-top">
        <span>
          <GitBranch size={16} /> Solution workspace
        </span>
      </div>
      <div
        className="bs-workflow-scene"
        role="group"
        aria-label="Example workflow for an online retail platform"
      >
        <div className="bs-workflow-grid" aria-hidden="true" />
        <div className="bs-workflow-rail" aria-hidden="true">
          <i />
        </div>
        <div className="bs-scene-card bs-scene-brief">
          <span className="bs-scene-icon">
            <FileText size={17} />
          </span>
          <span>
            <small>DISCOVERY BRIEF</small>
            <strong>Online retail platform</strong>
          </span>
          <span className="bs-scene-chip">Variable demand</span>
        </div>
        <div className="bs-scene-card bs-scene-model">
          <div className="bs-model-heading">
            <Layers size={17} />
            <strong>Architecture</strong>
            <span>Editable draft</span>
          </div>
          <div className="bs-model-nodes">
            <span>
              <Cloud size={18} />
              <small>Load balancer</small>
            </span>
            <span>
              <Server size={18} />
              <small>Compute</small>
            </span>
            <span>
              <Database size={18} />
              <small>Database</small>
            </span>
          </div>
        </div>
        <div className="bs-scene-card bs-scene-review">
          <span className="bs-scene-icon">
            <ShieldCheck size={17} />
          </span>
          <span>
            <small>REVIEW PACKAGE</small>
            <strong>Estimate and proposal</strong>
          </span>
          <span className="bs-scene-chip">Review assumptions</span>
        </div>
      </div>
      <div className="bs-workflow-footer">
        <span>Illustrative workflow</span>
        <span>
          Brief <b>→</b> Design <b>→</b> Review
        </span>
      </div>
    </div>
  );
}

const estimates = [
  { name: "Balanced", cost: "$1,280", fill: "70%" },
  { name: "High availability", cost: "$1,820", fill: "100%" },
  { name: "Performance", cost: "$1,560", fill: "86%" },
];

export function EstimateVisual() {
  return (
    <div className="bs-proof bs-estimate-visual">
      <div className="bs-proof-head">
        <span>
          <Layers size={17} /> Solution review
        </span>
      </div>
      <div className="bs-proof-body">
        <div className="bs-estimate-heading">
          <div>
            <small>ONLINE RETAIL PLATFORM</small>
            <strong>Monthly estimates</strong>
          </div>
          <span>USD / mo</span>
        </div>
        <div
          className="bs-estimate-options"
          aria-label="Illustrative cost estimates"
        >
          {estimates.map(({ name, cost, fill }, index) => (
            <div className="bs-estimate-option" key={name}>
              <div>
                <span>{name}</span>
                <strong>{cost}</strong>
              </div>
              <div className="bs-estimate-track" aria-hidden="true">
                <i
                  style={{ width: fill, animationDelay: `${index * 0.18}s` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="bs-proof-footer">
        <span>
          Illustrative estimates. Actual costs depend on region and
          configuration.
        </span>
      </div>
    </div>
  );
}

export function ProposalVisual() {
  return (
    <div className="bs-proof bs-proposal-visual">
      <div className="bs-proof-head">
        <span>
          <FileCheck2 size={17} /> Proposal review
        </span>
      </div>
      <div className="bs-source-flow">
        <div className="bs-source-card">
          <span className="bs-source-label">
            <FileText size={15} /> Customer RFP
          </span>
          <strong>04 · Data protection</strong>
          <p>Describe how customer data is protected at rest.</p>
        </div>
        <div className="bs-source-connector" aria-hidden="true">
          <i />
        </div>
        <div className="bs-source-card bs-response-card">
          <span className="bs-source-label">
            <FileCheck2 size={15} /> Proposal draft
          </span>
          <strong>Database encryption</strong>
          <p>
            Use managed database encryption and review key ownership with the
            client.
          </p>
          <span className="bs-source-tag">Source · RFP §04</span>
        </div>
      </div>
      <div className="bs-proof-footer">
        <Check size={15} />
        <span>Illustrative example. Trace the answer back to the brief.</span>
      </div>
    </div>
  );
}
