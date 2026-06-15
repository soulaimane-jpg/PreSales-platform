// Role-based layered layout for the architecture canvas, following
// arch-clause.md: one consistent left -> right flow by role
// (edge/network -> frontend -> backend/compute -> data) with cross-cutting
// security & observability lifted into their own labelled band so they don't
// thread a line to every node (DC.1, DC.2, DC.7, C2.3). Positions are fully
// computed in a grid (no hand placement, C2.5) with reserved whitespace (DC.15).

import { normalizeServiceKey, TEMPLATE_BY_KEY } from '@/lib/terraform/gcp-services';
import type { TfCategory } from '@/lib/terraform/types';

export type Band = 'edge' | 'frontend' | 'compute' | 'data' | 'crosscut';

export interface LayoutNodeLike {
  id: string;
  data?: { serviceKey?: string; label?: string; cluster?: string };
}

export interface LayoutEdgeLike {
  source: string;
  target: string;
}

export interface BandMeta {
  id: string;
  band: Band;
  label: string;
  sublabel?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayoutResult<N, E> {
  /** service nodes with computed positions */
  nodes: N[];
  /** edges to render (cross-cutting edges removed per DC.7) */
  edges: E[];
  /** labelled band backgrounds, drawn behind the nodes */
  bands: BandMeta[];
}

// Geometry — keep NODE_W/NODE_H in sync with EnhancedServiceNode.
const NODE_W = 160;
const NODE_H = 140;
const COL_W = 280; // horizontal distance between band columns
const ROW_H = 180; // vertical distance between stacked nodes
const PAD = 48; // band box inner padding
const BAND_GAP_Y = 120; // gap between the main flow and the cross-cutting band
const SIDE = (COL_W - NODE_W) / 2; // node side margin inside a column

const MAIN_ORDER: Band[] = ['edge', 'frontend', 'compute', 'data'];

const BAND_LABEL: Record<Band, string> = {
  edge: 'Edge / Network',
  frontend: 'Frontend',
  compute: 'Backend / Compute',
  data: 'Data',
  crosscut: 'Security & Observability',
};

function bandForCategory(cat: TfCategory): Band {
  switch (cat) {
    case 'network':
    case 'dns':
    case 'integration':
      return 'edge';
    case 'compute':
      return 'compute';
    case 'data':
    case 'analytics':
    case 'messaging':
      return 'data';
    case 'security':
    case 'identity':
    case 'monitoring':
      return 'crosscut';
    default:
      return 'compute';
  }
}

const FRONTEND_RE = /front|web\b|webapp|\bui\b|client|spa|portal|dashboard|website/i;
const SEC_RE = /secur|\biam\b|kms|secret|firewall|armor/i;
const OBS_RE = /monitor|logging|observ|trace|operation|metric/i;
const EDGE_RE = /network|edge|cdn|dns|gateway|ingress|load.?balanc|vpc|nat|vpn/i;
const DATA_RE = /data|database|\bdb\b|storage|bucket|cache|queue|messag|analytic|warehouse/i;

/** Classify a node into a layout band. Authoritative signal = the terraform
 *  serviceKey -> category map; Diana's free-text `cluster`/`label` is only a
 *  fallback for keys we don't recognise. */
export function bandForNode(node: LayoutNodeLike): Band {
  const key = normalizeServiceKey(String(node.data?.serviceKey || ''));
  const cat = (TEMPLATE_BY_KEY[key]?.category as TfCategory | undefined) ?? 'other';
  const hint = `${node.data?.cluster || ''} ${node.data?.label || ''}`;

  let band = bandForCategory(cat);

  // Pull obvious frontends out of the generic compute band.
  if (band === 'compute' && FRONTEND_RE.test(hint)) band = 'frontend';

  // Unknown key: lean on Diana's cluster/label hint.
  if (cat === 'other') {
    if (SEC_RE.test(hint) || OBS_RE.test(hint)) band = 'crosscut';
    else if (EDGE_RE.test(hint)) band = 'edge';
    else if (DATA_RE.test(hint)) band = 'data';
    else if (FRONTEND_RE.test(hint)) band = 'frontend';
  }
  return band;
}

/** Lay an architecture out into role bands. Generic over the concrete
 *  node/edge type so the canvas can pass its GCPNode/GCPEdge through. */
export function layoutArchitecture<N extends LayoutNodeLike, E extends LayoutEdgeLike>(
  nodes: N[],
  edges: E[],
): LayoutResult<N, E> {
  if (nodes.length === 0) return { nodes: [], edges: [], bands: [] };

  // 1. classify every node
  const bandOf = new Map<string, Band>();
  nodes.forEach((n) => bandOf.set(n.id, bandForNode(n)));

  const usedMain = MAIN_ORDER.filter((b) => nodes.some((n) => bandOf.get(n.id) === b));
  const crosscut = nodes.filter((n) => bandOf.get(n.id) === 'crosscut');

  // 2. group main-flow nodes into ordered columns
  const columns: { band: Band; nodes: N[] }[] = usedMain.map((b) => ({
    band: b,
    nodes: nodes.filter((n) => bandOf.get(n.id) === b),
  }));

  const colIndexOfNode = new Map<string, number>();
  columns.forEach((c, ci) => c.nodes.forEach((n) => colIndexOfNode.set(n.id, ci)));

  // adjacency among main-flow nodes only (for crossing reduction)
  const neighbors = new Map<string, string[]>();
  nodes.forEach((n) => neighbors.set(n.id, []));
  edges.forEach((e) => {
    if (colIndexOfNode.has(e.source) && colIndexOfNode.has(e.target)) {
      neighbors.get(e.source)!.push(e.target);
      neighbors.get(e.target)!.push(e.source);
    }
  });

  // 3. order within each column: start stable (by label), then a few
  //    barycenter sweeps to reduce edge crossings (light Sugiyama ordering).
  const rowOf = new Map<string, number>();
  const stable = (a: N, b: N) =>
    String(a.data?.label || a.id).localeCompare(String(b.data?.label || b.id));
  columns.forEach((c) => {
    c.nodes.sort(stable);
    c.nodes.forEach((n, i) => rowOf.set(n.id, i));
  });

  const bary = (id: string): number => {
    const nb = neighbors.get(id) || [];
    if (nb.length === 0) return rowOf.get(id) ?? 0;
    let s = 0;
    for (const m of nb) s += rowOf.get(m) ?? 0;
    return s / nb.length;
  };

  for (let iter = 0; iter < 4; iter++) {
    const sweep = iter % 2 === 0 ? columns : [...columns].reverse();
    for (const c of sweep) {
      c.nodes.sort((a, b) => bary(a.id) - bary(b.id));
      c.nodes.forEach((n, i) => rowOf.set(n.id, i));
    }
  }

  // 4. assign positions
  const maxRows = Math.max(1, ...columns.map((c) => c.nodes.length));
  const flowHeight = maxRows * ROW_H;
  const flowWidth = Math.max(1, columns.length) * COL_W;
  const positioned: N[] = [];

  columns.forEach((c, ci) => {
    const startRow = (maxRows - c.nodes.length) / 2; // center each column vertically
    c.nodes.forEach((n, ri) => {
      positioned.push({
        ...n,
        position: { x: ci * COL_W, y: (startRow + ri) * ROW_H },
      } as N);
    });
  });

  const bands: BandMeta[] = columns.map((c, ci) => ({
    id: `band-${c.band}`,
    band: c.band,
    label: BAND_LABEL[c.band],
    x: ci * COL_W - SIDE,
    y: -PAD,
    width: COL_W,
    height: flowHeight + PAD,
  }));

  // 5. cross-cutting band: a full-width row beneath the main flow, edges to it
  //    are dropped from the render so it doesn't connect to everything (DC.7).
  if (crosscut.length > 0) {
    crosscut.sort(stable);
    const ccY = flowHeight + BAND_GAP_Y;
    crosscut.forEach((n, i) => {
      positioned.push({ ...n, position: { x: i * COL_W, y: ccY } } as N);
    });
    bands.push({
      id: 'band-crosscut',
      band: 'crosscut',
      label: BAND_LABEL.crosscut,
      sublabel: 'shared by all services',
      x: -SIDE,
      y: ccY - PAD,
      width: Math.max(flowWidth, crosscut.length * COL_W),
      height: NODE_H + PAD * 1.6,
    });
  }

  // 6. render edges that stay within the main flow
  const isCrosscut = (id: string) => bandOf.get(id) === 'crosscut';
  const renderedEdges = edges.filter((e) => !isCrosscut(e.source) && !isCrosscut(e.target));

  return { nodes: positioned, edges: renderedEdges, bands };
}
