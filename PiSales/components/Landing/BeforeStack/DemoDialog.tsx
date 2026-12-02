"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import Link from "next/link";
import ProductPreview from "./ProductPreview";
import { demoSteps, type CloudId, type PreviewTab } from "./demo-data";

export default function DemoDialog({
  open,
  onClose,
  paused,
}: {
  open: boolean;
  onClose: () => void;
  paused: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const [tab, setTab] = useState<PreviewTab>("Diagram");
  const [cloud, setCloud] = useState<CloudId>("aws");
  useEffect(() => {
    const element = dialog.current;
    if (!element || !open) return;
    setStep(0);
    setTab("Diagram");
    element.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);
  const currentStep = demoSteps[step]!;
  const changeStep = (next: number) => {
    setStep(next);
    setTab(demoSteps[next]!.tab);
  };
  return (
    <dialog
      ref={dialog}
      className="bs-demo-dialog"
      onCancel={onClose}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      aria-labelledby="bs-demo-title"
    >
      {open && (
        <div className="bs-demo-inner">
          <div className="bs-demo-heading">
            <span className="bs-eyebrow">A QUICK LOOK INSIDE</span>
            <button
              aria-label="Close demo"
              className="bs-icon-button"
              onClick={onClose}
            >
              <X size={21} />
            </button>
          </div>
          <h2 id="bs-demo-title">{currentStep.title}</h2>
          <p>{currentStep.text}</p>
          <ProductPreview
            paused={paused}
            activeTab={tab}
            onTabChange={setTab}
            cloud={cloud}
            onCloudChange={setCloud}
            cost={cloud === "gcp" ? 1190 : cloud === "azure" ? 1344 : 1280}
            onOptimize={() => setTab("BOM")}
          />
          <div className="bs-demo-controls">
            <button
              className="bs-button bs-button-quiet"
              disabled={step === 0}
              onClick={() => changeStep(step - 1)}
            >
              <ArrowLeft size={16} /> Back
            </button>
            <div
              className="bs-demo-progress"
              aria-label={`Step ${step + 1} of ${demoSteps.length}`}
            >
              {demoSteps.map((item, index) => (
                <button
                  aria-label={`Go to step ${index + 1}: ${item.title}`}
                  aria-current={step === index ? "step" : undefined}
                  onClick={() => changeStep(index)}
                  key={item.title}
                  className={step === index ? "is-active" : ""}
                />
              ))}
            </div>
            {step < demoSteps.length - 1 ? (
              <button
                className="bs-button bs-button-primary"
                onClick={() => changeStep(step + 1)}
              >
                Next <ArrowRight size={16} />
              </button>
            ) : (
              <Link
                className="bs-button bs-button-primary"
                href="/diana/designer"
              >
                Start designing <ArrowRight size={16} />
              </Link>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
