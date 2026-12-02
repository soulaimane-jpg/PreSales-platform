/** Public product claims shared by visible copy, structured data and crawler text. */
export const productDescription =
  "BeforeStack is an AI-assisted cloud presales workspace for solution engineers, cloud architects, and technology partners. It brings requirements discovery, editable architecture design, cost estimation, and proposal preparation into one workflow.";

export const bookingUrl =
  "https://cal.com/soulaimane-hgbko1/30min?overlayCalendar=true";

export const faqs = [
  { question: "What is BeforeStack?", answer: productDescription },
  {
    question: "Who is BeforeStack designed for?",
    answer:
      "BeforeStack is designed for presales and solution engineering teams, cloud architects, and technology partners preparing customer solutions. It supports the work between an initial brief and a technical proposal.",
  },
  {
    question: "Which cloud providers can I design for?",
    answer:
      "The visual designer includes services from AWS, Microsoft Azure, and Google Cloud. Pricing data and live cloud operations depend on the provider, connected services, and available integration. A design estimate should be reviewed against the intended region and configuration.",
  },
  {
    question: "How does Diana help with solution design?",
    answer:
      "Diana is BeforeStack’s AI assistant. It helps capture requirements, draft architectures, and suggest design improvements. Your team can edit the architecture and review recommendations, assumptions, and estimates before using them in a customer proposal.",
  },
  {
    question: "Can I work from a customer’s RFP?",
    answer:
      "Yes. BeforeStack can analyze an RFP, extract questions, and help fill a DOCX proposal template using the source document. The proposal workflow supports references to source sections and pages so your team can review the response against the brief.",
  },
  {
    question: "What can I export?",
    answer:
      "Depending on the workflow, BeforeStack supports architecture images, architecture JSON, Terraform configurations, cost summaries, and proposal documents. Exported material remains available for your team’s review, documentation, and implementation process.",
  },
  {
    question: "Does BeforeStack replace an architect’s review?",
    answer:
      "No. BeforeStack assists with discovery, design, analysis, and documentation. Your team remains responsible for confirming requirements, reviewing AI-generated work and cost assumptions, and deciding what to deploy.",
  },
  {
    question: "How can my team evaluate BeforeStack?",
    answer:
      "Open the visual designer to explore the architecture workflow, or book a walkthrough to discuss your team’s opportunities, RFPs, and delivery process. Diana’s AI capabilities use available credits; discuss current commercial terms and team access with the BeforeStack team.",
  },
] as const;

export const differentiators = [
  {
    title: "Context before output.",
    text: "Start with structured discovery and customer documents. Give the architecture a brief that spells out what it needs to address.",
  },
  {
    title: "A design you can work with.",
    text: "Refine the AI draft on an editable canvas. Review architecture recommendations and cost assumptions, then export material for the next step.",
  },
  {
    title: "A response grounded in the brief.",
    text: "Use RFP analysis and document templates to prepare a response with references to source sections and pages for your reviewers.",
  },
] as const;

export const audiences = [
  {
    role: "Presales & solution engineers",
    outcome: "Keep the technical story connected to the opportunity.",
    text: "Turn discovery inputs into an architecture, an estimate, and material you can bring to the next customer conversation.",
  },
  {
    role: "Cloud architects",
    outcome: "Make your decisions easier to explain.",
    text: "Explore AWS, Azure, and Google Cloud services, refine the design, and document the assumptions behind the recommended approach.",
  },
  {
    role: "Technology & services partners",
    outcome: "Give each engagement a clearer starting point.",
    text: "Work from the client’s brief and RFP, prepare a solution response, and carry the design into proposal and implementation planning.",
  },
] as const;

export function buildProductText() {
  return `# BeforeStack\n\n${productDescription}\n\n## Product workflow\n\n- Capture requirements through structured discovery and Diana-assisted conversation.\n- Draft and edit cloud architectures using the visual designer.\n- Review design recommendations, estimates, and cost assumptions.\n- Prepare RFP-grounded proposal content and export deliverables.\n\n## Questions and answers\n\n${faqs.map((item) => `### ${item.question}\n\n${item.answer}`).join("\n\n")}\n\n## Public navigation\n\n- Homepage: /\n- Visual designer: /diana/designer\n- Diana workspace: /diana\n- Privacy: /privacy\n- Terms: /terms\n- Team walkthrough: ${bookingUrl}\n\n`;
}
