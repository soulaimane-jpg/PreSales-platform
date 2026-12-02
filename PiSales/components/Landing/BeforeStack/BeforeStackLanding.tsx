import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowRight, Layers, MessageSquare } from "lucide-react";
import {
  audiences,
  bookingUrl,
  differentiators,
  faqs,
} from "@/lib/marketing/content";
import Brand from "./Brand";
import LandingNavigation from "./LandingNavigation";
import ProductTour from "./ProductTour";
import LandingMotion from "./LandingMotion";

export default function BeforeStackLanding() {
  return (
    <LandingMotion>
      <a className="bs-skip-link" href="#landing-content">
        Skip to content
      </a>
      <LandingNavigation />
      <main id="landing-content" tabIndex={-1}>
        <section className="bs-hero" aria-labelledby="bs-hero-title">
          <div className="bs-container">
            <div className="bs-hero-copy">
              <span className="bs-eyebrow bs-eyebrow-light">
                THE AI WORKSPACE FOR CLOUD PRESALES
              </span>
              <h1 id="bs-hero-title">
                Design the solution.
                <br />
                <span>Make the case.</span>
              </h1>
              <p>
                BeforeStack helps presales teams turn customer requirements into
                editable cloud designs, cost estimates, and proposals they can
                explain.
              </p>
              <div className="bs-hero-actions">
                <Link
                  href="/diana/designer"
                  className="bs-button bs-button-primary"
                >
                  Start designing <ArrowRight size={17} />
                </Link>
                <a href="#product-tour" className="bs-button bs-button-dark">
                  Explore the workflow <ArrowDown size={16} />
                </a>
              </div>
            </div>
            <ProductTour />
            <div className="bs-clouds">
              <p>Design across the clouds your customers use</p>
              <div className="bs-cloud-list">
                <span className="bs-aws">
                  <Image
                    src="/logo-cloud/logos/aws.svg"
                    alt="Amazon Web Services"
                    width={70}
                    height={42}
                  />
                </span>
                <span>
                  <Image
                    src="/logo-cloud/logos/google-cloud.svg"
                    alt=""
                    width={32}
                    height={30}
                  />
                  Google Cloud
                </span>
                <span>
                  <Image
                    src="/logo-cloud/logos/microsoft-azure.svg"
                    alt=""
                    width={29}
                    height={30}
                  />
                  Microsoft Azure
                </span>
              </div>
            </div>
          </div>
        </section>

        <section
          className="bs-problem bs-section"
          id="how-it-works"
          aria-labelledby="bs-problem-title"
        >
          <div className="bs-container bs-split">
            <div>
              <span className="bs-eyebrow">THE WORK BETWEEN THE MEETINGS</span>
              <h2 id="bs-problem-title">
                A proposal is only as clear
                <br className="bs-wide-break" /> as the work behind it.
              </h2>
            </div>
            <div className="bs-problem-story" data-bs-reveal>
              <p className="bs-lead">
                Requirements in one document. An architecture in another. Costs
                in a spreadsheet.
              </p>
              <p>
                Every handoff is another place for the solution story to drift.
                BeforeStack brings the technical work into a shared presales
                workflow, so your next conversation can focus on the decisions
                that matter.
              </p>
              <a href="#why-beforestack" className="bs-text-link">
                See what connects the work <ArrowRight size={16} />
              </a>
            </div>
          </div>
        </section>

        <section
          className="bs-difference bs-section"
          id="why-beforestack"
          aria-labelledby="bs-difference-title"
        >
          <div className="bs-container">
            <div className="bs-split bs-feature-intro">
              <div className="bs-section-heading" data-bs-reveal>
                <span className="bs-eyebrow">WHY BEFORESTACK</span>
                <h2 id="bs-difference-title">
                  Make every design decision
                  <br />
                  easier to explain.
                </h2>
                <p>
                  The value is in the connection between the brief, the design,
                  and the response. Here’s how BeforeStack supports that work.
                </p>
              </div>
              <figure
                className="bs-editorial-image bs-editorial-workflow"
                data-bs-reveal
              >
                <Image
                  src="/brand/presales-workflow.webp"
                  alt="An illustration connecting a customer brief, architecture diagram, and cost sheet"
                  width={1200}
                  height={800}
                  sizes="(max-width: 730px) 100vw, (max-width: 990px) 50vw, 550px"
                />
              </figure>
            </div>
            <div className="bs-differentiators" id="features" data-bs-reveal>
              {differentiators.map((item) => (
                <article key={item.title}>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="bs-rfp bs-section" aria-labelledby="bs-rfp-title">
          <div className="bs-container bs-split">
            <div className="bs-rfp-copy" data-bs-reveal>
              <span className="bs-eyebrow">
                CUSTOMER BRIEF → PROPOSAL RESPONSE
              </span>
              <h2 id="bs-rfp-title">
                Keep the customer’s
                <br className="bs-wide-break" /> requirements in the room.
              </h2>
              <p>
                When an opportunity starts with an RFP, a polished response is
                only part of the job. Your team also needs a way to review what
                the response is based on.
              </p>
              <p>
                BeforeStack analyzes RFP content and helps fill proposal
                templates with references to source sections and pages. That
                gives reviewers a more direct route back to the brief.
              </p>
              <a href="#faq" className="bs-text-link">
                Explore RFP and export questions <ArrowRight size={16} />
              </a>
            </div>
            <figure
              className="bs-editorial-image bs-editorial-rfp"
              data-bs-reveal
            >
              <Image
                src="/brand/rfp-to-proposal.webp"
                alt="An orange line connects a highlighted passage in a customer RFP to the corresponding part of a proposal"
                width={1200}
                height={800}
                sizes="(max-width: 730px) 100vw, (max-width: 990px) 50vw, 550px"
              />
              <figcaption>
                Source references help reviewers trace the proposal back to the
                customer’s brief.
              </figcaption>
            </figure>
          </div>
        </section>

        <section
          className="bs-audiences bs-section"
          id="use-cases"
          aria-labelledby="bs-audiences-title"
        >
          <div className="bs-container">
            <div className="bs-section-heading">
              <span className="bs-eyebrow">BUILT AROUND YOUR WORK</span>
              <h2 id="bs-audiences-title">
                For the people behind
                <br />
                the technical “yes.”
              </h2>
            </div>
            <div className="bs-audience-list">
              {audiences.map((item) => (
                <article key={item.role} data-bs-reveal>
                  <h3>{item.role}</h3>
                  <div>
                    <p className="bs-audience-outcome">{item.outcome}</p>
                    <p>{item.text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section
          className="bs-start bs-section"
          id="pricing"
          aria-labelledby="bs-start-title"
        >
          <div className="bs-container">
            <div className="bs-section-heading">
              <span className="bs-eyebrow">A PRACTICAL PLACE TO START</span>
              <h2 id="bs-start-title">
                Explore the workflow.
                <br />
                Then make it your own.
              </h2>
              <p>
                Start with the designer, or bring your team’s process to a
                conversation.
              </p>
            </div>
            <div className="bs-start-options" data-bs-reveal>
              <article>
                <span className="bs-start-icon">
                  <Layers size={25} />
                </span>
                <h3>Get a feel for the product.</h3>
                <p>
                  Open the visual designer and explore an architecture. Use
                  Diana’s AI capabilities with your available credits.
                </p>
                <Link
                  href="/diana/designer"
                  className="bs-button bs-button-primary"
                >
                  Open the designer <ArrowRight size={17} />
                </Link>
                <small>For hands-on exploration.</small>
              </article>
              <article>
                <span className="bs-start-icon">
                  <MessageSquare size={25} />
                </span>
                <h3>Talk through your use case.</h3>
                <p>
                  Discuss how discovery, architecture, estimates, and proposal
                  preparation could fit your team’s presales process.
                </p>
                <a
                  href={bookingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bs-button bs-button-outline"
                >
                  Book a walkthrough <ArrowRight size={17} />
                </a>
                <small>For team evaluation and commercial terms.</small>
              </article>
            </div>
          </div>
        </section>

        <section
          className="bs-faq bs-section"
          id="faq"
          aria-labelledby="bs-faq-title"
        >
          <div className="bs-container bs-faq-grid">
            <div>
              <span className="bs-eyebrow">A FEW USEFUL ANSWERS</span>
              <h2 id="bs-faq-title">
                Before you
                <br />
                get started.
              </h2>
              <p>
                What BeforeStack does, who it’s for, and how it fits into your
                process.
              </p>
              <a
                href={bookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bs-text-link"
              >
                Have a different question? <ArrowRight size={16} />
              </a>
            </div>
            <div className="bs-faq-list">
              {faqs.map((item, index) => (
                <details key={item.question} open={index === 0}>
                  <summary>
                    {item.question}
                    <span aria-hidden="true" />
                  </summary>
                  <p>{item.answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section
          className="bs-final bs-section"
          aria-labelledby="bs-final-title"
        >
          <div className="bs-container">
            <h2 id="bs-final-title">
              Bring a clearer solution
              <br />
              to your next conversation.
            </h2>
            <p>
              Start with what the customer needs. Build the technical story from
              there.
            </p>
            <div className="bs-hero-actions">
              <Link
                className="bs-button bs-button-primary"
                href="/diana/designer"
              >
                Start designing <ArrowRight size={17} />
              </Link>
              <a
                href={bookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bs-final-booking"
              >
                Book a walkthrough <ArrowRight size={16} />
              </a>
            </div>
          </div>
        </section>
      </main>
      <footer className="bs-footer">
        <div className="bs-container bs-footer-top">
          <div>
            <Link href="/" aria-label="BeforeStack home">
              <Brand />
            </Link>
            <p>AI-assisted cloud presales.</p>
          </div>
          <nav aria-label="Product footer navigation">
            <h2>Explore BeforeStack</h2>
            <a href="#product-tour">Product workflow</a>
            <a href="#why-beforestack">Why BeforeStack</a>
            <a href="#use-cases">For teams</a>
            <a href="#faq">Questions & answers</a>
          </nav>
          <nav aria-label="Get started footer navigation">
            <h2>Take the next step</h2>
            <Link href="/diana/designer">Open the designer</Link>
            <Link href="/diana">Meet Diana</Link>
            <a href={bookingUrl} target="_blank" rel="noopener noreferrer">
              Book a walkthrough
            </a>
            <Link href="/login">Sign in</Link>
          </nav>
        </div>
        <div className="bs-container bs-footer-bottom">
          <small>© {new Date().getFullYear()} BeforeStack</small>
          <div>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </div>
        </div>
      </footer>
    </LandingMotion>
  );
}
