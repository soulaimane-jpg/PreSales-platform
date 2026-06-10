import ELK, { ElkNode, ElkExtendedEdge } from 'elkjs/lib/elk.bundled.js';
import { Node, Edge } from '@xyflow/react';

const elk = new ELK();

type Box = { x: number; y: number; width: number; height: number };
type PortSide = 'NORTH' | 'SOUTH' | 'EAST' | 'WEST';

function getBoxCenter(box: Box): { x: number; y: number } {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

function slotFromRatio(ratio: number): 0 | 1 | 2 {
  if (ratio < 1 / 3) return 0;
  if (ratio > 2 / 3) return 2;
  return 1;
}

function chooseFacingSides(source: Box, target: Box): { sourceSide: PortSide; targetSide: PortSide } {
  const s = getBoxCenter(source);
  const t = getBoxCenter(target);
  const dx = t.x - s.x;
  const dy = t.y - s.y;

  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx >= 0) return { sourceSide: 'EAST', targetSide: 'WEST' };
    return { sourceSide: 'WEST', targetSide: 'EAST' };
  }

  if (dy >= 0) return { sourceSide: 'SOUTH', targetSide: 'NORTH' };
  return { sourceSide: 'NORTH', targetSide: 'SOUTH' };
}

function pickSlotForSide(from: Box, to: Box, side: PortSide): 0 | 1 | 2 {
  const toC = getBoxCenter(to);

  if (side === 'EAST' || side === 'WEST') {
    const ratio = (toC.y - from.y) / Math.max(1, from.height);
    return slotFromRatio(ratio);
  }

  const ratio = (toC.x - from.x) / Math.max(1, from.width);
  return slotFromRatio(ratio);
}

function portSuffix(side: PortSide, slot: 0 | 1 | 2): string {
  const prefix =
    side === 'NORTH' ? 'n' :
    side === 'SOUTH' ? 's' :
    side === 'EAST' ? 'e' :
    'w';
  return `${prefix}${slot}`;
}

function allocateSlot(
  usedSlots: Map<string, Set<0 | 1 | 2>>,
  key: string,
  ideal: 0 | 1 | 2
): 0 | 1 | 2 {
  const used = usedSlots.get(key) ?? new Set<0 | 1 | 2>();

  // Always prefer middle first (slot 1)
  if (!used.has(1)) {
    used.add(1);
    usedSlots.set(key, used);
    return 1;
  }

  // Then try an "ideal" slot if available
  if (!used.has(ideal)) {
    used.add(ideal);
    usedSlots.set(key, used);
    return ideal;
  }

  // Finally, try the remaining outer slots
  const order: Array<0 | 2> = [0, 2];
  for (const s of order) {
    if (!used.has(s)) {
      used.add(s);
      usedSlots.set(key, used);
      return s;
    }
  }

  // Worst case, reuse middle
  return 1;
}

function computeEdgePortMap(
  boxesById: Map<string, Box>,
  edges: Edge[]
): Map<string, { sourceHandle: string; targetHandle: string }> {
  const map = new Map<string, { sourceHandle: string; targetHandle: string }>();
  const usedSlots = new Map<string, Set<0 | 1 | 2>>();

  for (const edge of edges) {
    const edgeId = String(edge.id);
    const sourceId = String(edge.source);
    const targetId = String(edge.target);

    const sourceBox = boxesById.get(sourceId);
    const targetBox = boxesById.get(targetId);
    if (!sourceBox || !targetBox) continue;

    const { sourceSide, targetSide } = chooseFacingSides(sourceBox, targetBox);
    const idealSourceSlot = pickSlotForSide(sourceBox, targetBox, sourceSide);
    const idealTargetSlot = pickSlotForSide(targetBox, sourceBox, targetSide);

    const sourceSlot = allocateSlot(usedSlots, `${sourceId}:${sourceSide}:out`, idealSourceSlot);
    const targetSlot = allocateSlot(usedSlots, `${targetId}:${targetSide}:in`, idealTargetSlot);

    map.set(edgeId, {
      sourceHandle: `${sourceId}-${portSuffix(sourceSide, sourceSlot)}`,
      targetHandle: `${targetId}-${portSuffix(targetSide, targetSlot)}`,
    });
  }

  return map;
}

// ELK layout options for clean, enterprise-grade architecture diagrams
const elkOptions = {
  'elk.algorithm': 'layered',
  'elk.direction': 'RIGHT',
  // Spacing: Ample space to prevent "spaghetti" look
  'elk.spacing.nodeNode': '120',
  'elk.spacing.edgeNode': '100',
  'elk.spacing.edgeEdge': '50',
  'elk.layered.spacing.nodeNodeBetweenLayers': '250',
  'elk.layered.spacing.edgeNodeBetweenLayers': '100',
  // Orthogonal edge routing with aggressive straightening
  'elk.edgeRouting': 'ORTHOGONAL',
  'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
  'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
  'elk.layered.nodePlacement.favorStraightEdges': 'true',
  // Minimize bends and crossings aggressively
  'elk.layered.unnecessaryBendpoints': 'true',
  'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
  'elk.layered.crossingMinimization.greedySwitch.type': 'TWO_SIDED',
  // Increase minimal distance between bends to force longer straight lines
  'elk.layered.edgeRouting.orthogonal.bendpointMinimalDistance': '100',
  // Avoid bundling/merging edges (can create confusing shared channels)
  'elk.layered.mergeEdges': 'false',
  'elk.layered.mergeHierarchyEdges': 'false',
  // Port constraints: use explicit port coordinates for multi-port routing
  'elk.portConstraints': 'FIXED_POS',
  'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
  // Final compaction for tidiness
  'elk.layered.compaction.postCompaction.strategy': 'EDGE_LENGTH',
};

const elkSmallGraphOverrides = {
  'elk.spacing.nodeNode': '70',
  'elk.spacing.edgeNode': '60',
  'elk.spacing.edgeEdge': '30',
  'elk.layered.spacing.nodeNodeBetweenLayers': '150',
  'elk.layered.spacing.edgeNodeBetweenLayers': '70',
  'elk.layered.edgeRouting.orthogonal.bendpointMinimalDistance': '60',
} as const;

const PORT_SIZE = 8;

function createPorts(nodeId: string, nodeWidth: number, nodeHeight: number) {
  const x1 = Math.round(nodeWidth * 0.25 - PORT_SIZE / 2);
  const x2 = Math.round(nodeWidth * 0.5 - PORT_SIZE / 2);
  const x3 = Math.round(nodeWidth * 0.75 - PORT_SIZE / 2);
  const y1 = Math.round(nodeHeight * 0.25 - PORT_SIZE / 2);
  const y2 = Math.round(nodeHeight * 0.5 - PORT_SIZE / 2);
  const y3 = Math.round(nodeHeight * 0.75 - PORT_SIZE / 2);

  const topY = Math.round(-PORT_SIZE / 2);
  const bottomY = Math.round(nodeHeight - PORT_SIZE / 2);
  const leftX = Math.round(-PORT_SIZE / 2);
  const rightX = Math.round(nodeWidth - PORT_SIZE / 2);

  return [
    { id: `${nodeId}-n0`, x: x1, y: topY, width: PORT_SIZE, height: PORT_SIZE, layoutOptions: { 'elk.port.side': 'NORTH' } },
    { id: `${nodeId}-n1`, x: x2, y: topY, width: PORT_SIZE, height: PORT_SIZE, layoutOptions: { 'elk.port.side': 'NORTH' } },
    { id: `${nodeId}-n2`, x: x3, y: topY, width: PORT_SIZE, height: PORT_SIZE, layoutOptions: { 'elk.port.side': 'NORTH' } },
    { id: `${nodeId}-e0`, x: rightX, y: y1, width: PORT_SIZE, height: PORT_SIZE, layoutOptions: { 'elk.port.side': 'EAST' } },
    { id: `${nodeId}-e1`, x: rightX, y: y2, width: PORT_SIZE, height: PORT_SIZE, layoutOptions: { 'elk.port.side': 'EAST' } },
    { id: `${nodeId}-e2`, x: rightX, y: y3, width: PORT_SIZE, height: PORT_SIZE, layoutOptions: { 'elk.port.side': 'EAST' } },
    { id: `${nodeId}-s0`, x: x1, y: bottomY, width: PORT_SIZE, height: PORT_SIZE, layoutOptions: { 'elk.port.side': 'SOUTH' } },
    { id: `${nodeId}-s1`, x: x2, y: bottomY, width: PORT_SIZE, height: PORT_SIZE, layoutOptions: { 'elk.port.side': 'SOUTH' } },
    { id: `${nodeId}-s2`, x: x3, y: bottomY, width: PORT_SIZE, height: PORT_SIZE, layoutOptions: { 'elk.port.side': 'SOUTH' } },
    { id: `${nodeId}-w0`, x: leftX, y: y1, width: PORT_SIZE, height: PORT_SIZE, layoutOptions: { 'elk.port.side': 'WEST' } },
    { id: `${nodeId}-w1`, x: leftX, y: y2, width: PORT_SIZE, height: PORT_SIZE, layoutOptions: { 'elk.port.side': 'WEST' } },
    { id: `${nodeId}-w2`, x: leftX, y: y3, width: PORT_SIZE, height: PORT_SIZE, layoutOptions: { 'elk.port.side': 'WEST' } },
  ];
}

// Color palette for edges - slightly more professional tones
const EDGE_COLORS = [
  '#475569', // Slate 600
  '#2563eb', // Blue 600
  '#059669', // Emerald 600
  '#7c3aed', // Violet 600
  '#d97706', // Amber 600
  '#dc2626', // Red 600
  '#0891b2', // Cyan 600
  '#be185d', // Pink 700
];

export interface LayoutedElements {
  nodes: Node[];
  edges: Edge[];
}

export async function getElkLayoutedElements(
  nodes: Node[],
  edges: Edge[],
  direction: 'RIGHT' | 'DOWN' = 'RIGHT'
): Promise<LayoutedElements> {
  const safeNodes = Array.isArray(nodes) ? nodes : [];
  const safeEdges = Array.isArray(edges) ? edges : [];

  if (safeNodes.length === 0) {
    return { nodes: [], edges: [] };
  }

  // Synchronized with AIAgentNode.tsx dimensions for accurate routing
  const nodeWidth = 180;
  const nodeHeight = 100;

  // Build ELK graph structure with explicit port settings for clean side-to-side routing
  const elkNodes: ElkNode[] = safeNodes.map((node) => ({
    id: node.id,
    width: nodeWidth,
    height: nodeHeight,
    ports: createPorts(node.id, nodeWidth, nodeHeight) as any,
  }));

  const buildGraph = (edgePortMap: Map<string, { sourceHandle: string; targetHandle: string }>): ElkNode => {
    const elkEdges: ElkExtendedEdge[] = safeEdges.map((edge) => {
      const edgeId = String(edge.id);
      const mapped = edgePortMap.get(edgeId);
      const fallback = {
        sourceHandle: `${String(edge.source)}-e1`,
        targetHandle: `${String(edge.target)}-w1`,
      };
      const ports = mapped ?? fallback;
      return {
        id: edgeId,
        sources: [ports.sourceHandle],
        targets: [ports.targetHandle],
      };
    });

    return {
      id: 'root',
      layoutOptions: {
        ...elkOptions,
        ...(safeNodes.length <= 12 ? elkSmallGraphOverrides : {}),
        'elk.direction': direction,
      },
      children: elkNodes,
      edges: elkEdges,
    };
  };

  const initialBoxesById = new Map<string, Box>(
    safeNodes.map((n) => [
      String(n.id),
      { x: n.position?.x ?? 0, y: n.position?.y ?? 0, width: nodeWidth, height: nodeHeight },
    ])
  );

  const initialPortMap = computeEdgePortMap(initialBoxesById, safeEdges);

  try {
    const firstPass = await elk.layout(buildGraph(initialPortMap));

    const boxesById = new Map<string, Box>(
      (firstPass.children ?? []).map((n) => [
        String(n.id),
        { x: n.x ?? 0, y: n.y ?? 0, width: nodeWidth, height: nodeHeight },
      ])
    );

    const edgePortMap = computeEdgePortMap(boxesById, safeEdges);
    const layoutedGraph = await elk.layout(buildGraph(edgePortMap));

    // Map ELK positions back to React Flow nodes
    const layoutedNodes = safeNodes.map((node) => {
      const elkNode = layoutedGraph.children?.find((n) => n.id === node.id);
      return {
        ...node,
        position: {
          x: elkNode?.x ?? 0,
          y: elkNode?.y ?? 0,
        },
      };
    });

    // Process edges with ELK's routing information and apply colors
    const layoutedEdges = safeEdges.map((edge, index) => {
      const elkEdge = layoutedGraph.edges?.find((e) => e.id === edge.id);
      const color = EDGE_COLORS[index % EDGE_COLORS.length];
      const mappedHandles = edgePortMap.get(String(edge.id));
      
      // Debug: log ELK edge data
      console.log(`[ELK] Edge ${edge.id}:`, {
        hasElkEdge: !!elkEdge,
        sections: elkEdge?.sections?.length || 0,
        mappedHandles,
      });
      
      // Build SVG path from ELK's bend points for orthogonal routing
      let pathData = '';
      let midX = 0;
      let midY = 0;
      let startX = 0;
      let startY = 0;
      let endX = 0;
      let endY = 0;
      const section = elkEdge?.sections?.[0];
      
      if (section) {
        const points: { x: number; y: number }[] = [];
        
        const start = section.startPoint;
        if (start && typeof start.x === 'number' && typeof start.y === 'number') {
          startX = start.x;
          startY = start.y;
          points.push({ x: start.x, y: start.y });
        }

        if (section.bendPoints) {
          section.bendPoints.forEach(p => {
            if (p && typeof p.x === 'number' && typeof p.y === 'number') {
              points.push({ x: p.x, y: p.y });
            }
          });
        }

        const end = section.endPoint;
        if (end && typeof end.x === 'number' && typeof end.y === 'number') {
          endX = end.x;
          endY = end.y;
          points.push({ x: end.x, y: end.y });
        }

        if (points.length > 0) {
          const first = points[0]!;
          pathData = `M ${first.x} ${first.y}`;
          for (let i = 1; i < points.length; i++) {
            const p = points[i]!;
            pathData += ` L ${p.x} ${p.y}`;
          }

          // Calculate a better label position (middle of the points array)
          const midPointIndex = Math.floor(points.length / 2);
          const midPoint = points[midPointIndex]!;
          midX = midPoint.x;
          midY = midPoint.y;
          
          console.log(`[ELK] Edge ${edge.id} path:`, { points: points.length, pathData: pathData.substring(0, 100) });
        }
      }

      return {
        ...edge,
        // Preserve original type if it exists, otherwise default to 'custom'
        type: edge.type || 'custom',
        animated: true,
        ...(mappedHandles?.sourceHandle ? { sourceHandle: mappedHandles.sourceHandle } : {}),
        ...(mappedHandles?.targetHandle ? { targetHandle: mappedHandles.targetHandle } : {}),
        data: {
          ...((edge.data as object) || {}),
          elkPath: pathData,
          elkMidX: midX,
          elkMidY: midY,
          elkStartX: startX,
          elkStartY: startY,
          elkEndX: endX,
          elkEndY: endY,
        },
        style: {
          stroke: color,
          strokeWidth: 3,
        },
        markerEnd: {
          type: 'arrowclosed',
          color: color || null,
          width: 16,
          height: 16,
        },
      } as any;
    });

    return { nodes: layoutedNodes, edges: layoutedEdges };
  } catch (error) {
    console.error('ELK layout error:', error);
    // Fallback: return nodes with simple grid layout
    const layoutedNodes = safeNodes.map((node, index) => ({
      ...node,
      position: {
        x: (index % 4) * 200 + 100,
        y: Math.floor(index / 4) * 180 + 100,
      },
    }));
    return { nodes: layoutedNodes, edges: safeEdges };
  }
}

// Synchronous wrapper that returns a promise
export function layoutWithElk(
  nodes: Node[],
  edges: Edge[],
  direction: 'RIGHT' | 'DOWN' = 'RIGHT'
): Promise<LayoutedElements> {
  return getElkLayoutedElements(nodes, edges, direction);
}
