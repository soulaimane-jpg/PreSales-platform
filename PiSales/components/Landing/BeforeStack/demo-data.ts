export const cloudProviders = [
  {
    id: "aws",
    name: "AWS",
    logo: "/logo-cloud/logos/aws.svg",
    region: "us-east-1",
  },
  {
    id: "gcp",
    name: "Google Cloud",
    logo: "/logo-cloud/logos/google-cloud.svg",
    region: "us-central1",
  },
  {
    id: "azure",
    name: "Microsoft Azure",
    logo: "/logo-cloud/logos/microsoft-azure.svg",
    region: "East US",
  },
] as const;

export type CloudId = (typeof cloudProviders)[number]["id"];
export type PreviewTab = "Diagram" | "BOM" | "Validation" | "Proposal";

export const scenarios = [
  {
    id: "a",
    label: "Option A",
    name: "High availability",
    cost: 1820,
    description: "Extra capacity for demanding workloads.",
    height: 85,
  },
  {
    id: "b",
    label: "Option B",
    name: "Balanced",
    cost: 1280,
    description: "A balanced design for your requirements and budget.",
    height: 59,
  },
  {
    id: "c",
    label: "Option C",
    name: "Performance",
    cost: 1560,
    description: "More compute for latency-sensitive applications.",
    height: 73,
  },
] as const;

export const billOfMaterials = [
  { service: "Compute · 3 instances", cost: 684 },
  { service: "Managed database", cost: 384 },
  { service: "Object storage", cost: 128 },
  { service: "Load balancer & network", cost: 84 },
];

export const demoSteps = [
  {
    title: "Start with a conversation",
    text: "Describe your e-commerce platform. Diana turns your goals into architecture requirements.",
    tab: "Diagram",
  },
  {
    title: "See your architecture take shape",
    text: "Explore a multi-cloud design. Drag the nodes, zoom in, or switch your cloud provider.",
    tab: "Diagram",
  },
  {
    title: "Understand every decision",
    text: "Review the sample bill of materials, compare scenarios, and check the design before deployment.",
    tab: "BOM",
  },
  {
    title: "Turn the design into a proposal",
    text: "Bring the architecture, estimated costs, and implementation plan into one clear client deliverable.",
    tab: "Proposal",
  },
] as const;

export const money = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
