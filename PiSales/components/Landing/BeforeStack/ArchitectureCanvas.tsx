"use client";

import { memo, useMemo } from "react";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  useNodesState,
  type Node,
  type NodeProps,
  type Edge,
} from "@xyflow/react";
import { Users, Network, Server, Database, HardDrive } from "lucide-react";
import "@xyflow/react/dist/style.css";

type ServiceNode = Node<
  {
    label: string;
    detail: string;
    kind: "users" | "balancer" | "compute" | "database" | "storage";
  },
  "service"
>;
const icons = {
  users: Users,
  balancer: Network,
  compute: Server,
  database: Database,
  storage: HardDrive,
};

const CloudNode = memo(function CloudNode({ data }: NodeProps<ServiceNode>) {
  const Icon = icons[data.kind];
  return (
    <div className={`bs-service-node bs-node-${data.kind}`}>
      {data.kind !== "users" && (
        <Handle type="target" position={Position.Top} />
      )}
      <Icon size={21} strokeWidth={1.6} aria-hidden="true" />
      <span>
        {data.label}
        <small>{data.detail}</small>
      </span>
      {data.kind !== "database" && data.kind !== "storage" && (
        <Handle type="source" position={Position.Bottom} />
      )}
    </div>
  );
});

const nodeTypes = { service: CloudNode };
const initialNodes: ServiceNode[] = [
  {
    id: "users",
    type: "service",
    position: { x: 150, y: 0 },
    data: { label: "Users", detail: "Web & mobile", kind: "users" },
  },
  {
    id: "lb",
    type: "service",
    position: { x: 150, y: 90 },
    data: {
      label: "Load balancer",
      detail: "HTTPS · managed",
      kind: "balancer",
    },
  },
  {
    id: "compute-1",
    type: "service",
    position: { x: 0, y: 205 },
    data: { label: "Compute", detail: "Auto-scaling", kind: "compute" },
  },
  {
    id: "compute-2",
    type: "service",
    position: { x: 150, y: 205 },
    data: { label: "Compute", detail: "Auto-scaling", kind: "compute" },
  },
  {
    id: "compute-3",
    type: "service",
    position: { x: 300, y: 205 },
    data: { label: "Compute", detail: "Auto-scaling", kind: "compute" },
  },
  {
    id: "db",
    type: "service",
    position: { x: 55, y: 325 },
    data: {
      label: "Database",
      detail: "Managed · encrypted",
      kind: "database",
    },
  },
  {
    id: "storage",
    type: "service",
    position: { x: 245, y: 325 },
    data: { label: "Storage", detail: "Object storage", kind: "storage" },
  },
];
const connections = [
  ["users", "lb"],
  ["lb", "compute-1"],
  ["lb", "compute-2"],
  ["lb", "compute-3"],
  ["compute-1", "db"],
  ["compute-2", "db"],
  ["compute-2", "storage"],
  ["compute-3", "storage"],
];

export default function ArchitectureCanvas({
  paused = false,
  compact = false,
}: {
  paused?: boolean;
  compact?: boolean;
}) {
  const [nodes, , onNodesChange] = useNodesState(initialNodes);
  const edges = useMemo<Edge[]>(
    () =>
      connections.map(([source, target], index) => ({
        id: `connection-${index}`,
        source: source!,
        target: target!,
        type: "smoothstep",
        animated: !paused,
        style: { stroke: index < 4 ? "#f88627" : "#6e8588", strokeWidth: 1.4 },
      })),
    [paused],
  );

  return (
    <div
      className={`bs-architecture-canvas${compact ? " is-compact" : ""}`}
      aria-label="Interactive sample cloud architecture. Drag nodes to rearrange; use the zoom controls to explore."
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: compact ? 0.13 : 0.2 }}
        minZoom={0.3}
        maxZoom={1.4}
        nodesConnectable={false}
        elementsSelectable={false}
        zoomOnScroll={false}
        preventScrolling={false}
        proOptions={{ hideAttribution: true }}
        colorMode="dark"
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={16}
          size={1}
          color="#293035"
          bgColor="#090d0f"
        />
        {!compact && <Controls showInteractive={false} />}
      </ReactFlow>
      <span className="bs-canvas-hint">
        {compact ? "Designed to work together" : "Live demo · drag to explore"}
      </span>
    </div>
  );
}
