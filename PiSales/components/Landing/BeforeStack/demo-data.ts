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

export const money = (value: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
