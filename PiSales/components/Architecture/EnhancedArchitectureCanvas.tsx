"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Edge,
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  ConnectionMode,
  MarkerType,
  EdgeProps,
  getSmoothStepPath,
  useReactFlow,
} from '@xyflow/react';
import { createPortal } from 'react-dom';
import '@xyflow/react/dist/style.css';
import dagre from 'dagre';
import { useRouter } from 'next/navigation';

import EnhancedServiceNode from './EnhancedServiceNode';
import type { GCPNode, GCPEdge } from '@/components/ArchitectureCanvas';

// Custom Edge with Tooltip (same as original)
const CustomEdgeWithTooltip = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  markerEnd,
  style,
}: EdgeProps) => {
  const [showTooltip, setShowTooltip] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const { getViewport } = useReactFlow();
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [containerRect, setContainerRect] = useState<DOMRect | null>(null);
  
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const edgeData = data as { label?: string; message?: string } | undefined;
  const message = edgeData?.message || edgeData?.label || 'Connection';
  const label = edgeData?.label;

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const reactFlowContainer = document.querySelector('.react-flow') as HTMLElement;
      if (reactFlowContainer) {
        const rect = reactFlowContainer.getBoundingClientRect();
        setContainerRect(rect);
      }
    }
  }, [showTooltip, isPinned]);

  const iconCenterX = labelX;
  const iconTopY = labelY + (label ? 10 : -10);
  const viewport = getViewport();
  
  const iconScreenX = containerRect ? (iconCenterX * viewport.zoom) + viewport.x + containerRect.left : 0;
  const iconScreenY = containerRect ? (iconTopY * viewport.zoom) + viewport.y + containerRect.top : 0;
  const screenX = iconScreenX;
  const screenY = iconScreenY - 78;

  const handleMouseEnter = () => {
    if (!isPinned) setShowTooltip(true);
  };

  const handleMouseLeave = () => {
    if (!isPinned) setShowTooltip(false);
  };

  const handleIconClick = () => {
    setIsPinned(!isPinned);
    setShowTooltip(!isPinned);
  };

  return (
    <>
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={20}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        style={{ cursor: 'pointer' }}
      />
      <path
        id={id}
        d={edgePath}
        fill="none"
        stroke={(style?.stroke as string) || '#4285F4'}
        strokeWidth={(style?.strokeWidth as number) || 2}
        markerEnd={markerEnd as string}
        className="animated"
        style={{ 
          strokeDasharray: 5,
          animation: 'dashdraw 0.5s linear infinite',
        }}
      />
      {label && (
        <foreignObject
          x={labelX - 40}
          y={labelY - 12}
          width={80}
          height={24}
          style={{ overflow: 'visible' }}
        >
          <div
            className="bg-white/90 backdrop-blur-sm px-2 py-1 rounded-full text-[10px] font-medium text-gray-600 border border-gray-200 shadow-sm text-center truncate cursor-pointer"
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
          >
            {String(label)}
          </div>
        </foreignObject>
      )}
      <foreignObject
        x={labelX - 10}
        y={labelY + (label ? 10 : -10)}
        width={20}
        height={20}
        style={{ overflow: 'visible' }}
      >
        <div
          className="w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center cursor-pointer hover:bg-blue-600 transition-colors shadow-md"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          onClick={handleIconClick}
        >
          <span className="text-white text-[10px] font-bold">i</span>
        </div>
      </foreignObject>
      {showTooltip && typeof window !== 'undefined' && createPortal(
        <div
          ref={tooltipRef}
          className="fixed bg-gray-900 text-white text-xs p-3 rounded-lg shadow-2xl max-w-[240px] z-[9999] pointer-events-none"
          style={{
            left: `${screenX - 120}px`,
            top: `${screenY}px`,
          }}
        >
          <div className="font-semibold mb-1 text-blue-300">💡 Data Flow</div>
          <div className="text-gray-200 leading-relaxed">{String(message)}</div>
        </div>,
        document.body
      )}
    </>
  );
};

// Node types mapping with enhanced node
const nodeTypes = {
  gcpService: EnhancedServiceNode,
};

// Edge types mapping
const edgeTypes = {
  custom: CustomEdgeWithTooltip,
};

// Dagre layout function with special handling for Security/Monitoring clusters
const getLayoutedElements = (nodes: GCPNode[], edges: GCPEdge[], direction = 'LR') => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  
  const nodeWidth = 160;
  const nodeHeight = 140;
  
  // Identify Security and Monitoring nodes (standalone services)
  const securityMonitoringCategories = ['Security', 'Monitoring', 'Operations'];
  const securityMonitoringNodes = nodes.filter(node => 
    securityMonitoringCategories.includes(node.data.cluster || '')
  );
  const mainFlowNodes = nodes.filter(node => 
    !securityMonitoringCategories.includes(node.data.cluster || '')
  );
  
  // Layout main flow nodes with Dagre
  dagreGraph.setGraph({ 
    rankdir: direction,
    nodesep: 100,
    ranksep: 150,
    marginx: 50,
    marginy: 50,
  });

  mainFlowNodes.forEach((node) => {
    dagreGraph.setNode(node.id, { width: nodeWidth, height: nodeHeight });
  });

  // Only add edges between main flow nodes
  const mainFlowNodeIds = new Set(mainFlowNodes.map(n => n.id));
  edges.forEach((edge) => {
    if (mainFlowNodeIds.has(edge.source) && mainFlowNodeIds.has(edge.target)) {
      dagreGraph.setEdge(edge.source, edge.target);
    }
  });

  dagre.layout(dagreGraph);

  // Position main flow nodes
  const layoutedNodes = mainFlowNodes.map((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    if (!nodeWithPosition) return node;
    return {
      ...node,
      position: {
        x: nodeWithPosition.x - nodeWidth / 2,
        y: nodeWithPosition.y - nodeHeight / 2,
      },
    };
  });

  // Position Security/Monitoring nodes horizontally at the bottom-left
  if (securityMonitoringNodes.length > 0) {
    // Find the leftmost and bottom-most positions of main flow
    let minX = 50;
    let maxY = 50;
    layoutedNodes.forEach(node => {
      if (node.position.x < minX) minX = node.position.x;
      if (node.position.y > maxY) maxY = node.position.y;
    });
    
    // Place Security/Monitoring nodes horizontally below the main flow
    const startY = maxY + nodeHeight + 80; // Below main flow
    const horizontalSpacing = nodeWidth + 40; // Horizontal spacing between nodes
    
    securityMonitoringNodes.forEach((node, idx) => {
      layoutedNodes.push({
        ...node,
        position: {
          x: minX + (idx * horizontalSpacing), // Horizontal layout
          y: startY,
        },
      });
    });
  }

  return { nodes: layoutedNodes, edges };
};

// Props for EnhancedArchitectureCanvas
interface EnhancedArchitectureCanvasProps {
  nodes: GCPNode[];
  edges: GCPEdge[];
  onNodesChange?: (nodes: GCPNode[]) => void;
  onEdgesChange?: (edges: GCPEdge[]) => void;
  sessionId?: string | null;
  conversationId?: number | null;
  isBuilding?: boolean;
  showLearningPanel?: boolean;
}

// Inner component that uses useReactFlow (must be inside ReactFlowProvider)
function EnhancedArchitectureCanvasInner({
  nodes: initialNodes,
  edges: initialEdges,
  onNodesChange,
  onEdgesChange,
  sessionId,
  conversationId,
  isBuilding: _isBuilding = false,
  showLearningPanel: _initialShowPanel = true,
}: EnhancedArchitectureCanvasProps) {
  // Reserved for future use
  void _isBuilding;
  void _initialShowPanel;
  
  const router = useRouter();
  
  const prevNodesRef = useRef<string>('');
  const prevEdgesRef = useRef<string>('');
  const layoutTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const prevNodeCountRef = useRef<number>(0);
  
  const [displayNodes, setNodes, handleNodesChange] = useNodesState<GCPNode>([]);
  const [displayEdges, setEdges, handleEdgesChange] = useEdgesState<Edge>([]);
  
  // Get reactFlow instance for fitView
  const reactFlowInstance = useReactFlow();
  
  // Layout effect
  useEffect(() => {
    const nodesKey = JSON.stringify(initialNodes.map(n => n.id).sort());
    const edgesKey = JSON.stringify(initialEdges.map(e => `${e.source}-${e.target}`).sort());
    
    if (nodesKey === prevNodesRef.current && edgesKey === prevEdgesRef.current) {
      return;
    }
    
    if (initialNodes.length === 0 && prevNodesRef.current !== '[]') {
      prevNodesRef.current = '[]';
      prevEdgesRef.current = '[]';
      setNodes([]);
      setEdges([]);
      return;
    }
    
    if (initialNodes.length === 0) return;
    
    if (layoutTimeoutRef.current) {
      clearTimeout(layoutTimeoutRef.current);
    }
    
    layoutTimeoutRef.current = setTimeout(() => {
      prevNodesRef.current = nodesKey;
      prevEdgesRef.current = edgesKey;
      
      const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(initialNodes, initialEdges);
      
      const styledEdges = layoutedEdges.map(edge => ({
        ...edge,
        type: 'custom',
        animated: true,
        style: { stroke: '#4285F4', strokeWidth: 2 },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: '#4285F4',
          width: 20,
          height: 20,
        },
      }));
      
      setNodes(layoutedNodes);
      setEdges(styledEdges as Edge[]);
      
      // Auto-fit view when nodes change (with slight delay for render)
      const nodeCountChanged = initialNodes.length !== prevNodeCountRef.current;
      prevNodeCountRef.current = initialNodes.length;
      
      if (nodeCountChanged && initialNodes.length > 0) {
        setTimeout(() => {
          reactFlowInstance.fitView({
            padding: 0.2,
            duration: 300,
            maxZoom: 1.2,
          });
        }, 100);
      }
    }, 50);
    
    return () => {
      if (layoutTimeoutRef.current) {
        clearTimeout(layoutTimeoutRef.current);
      }
    };
  }, [initialNodes, initialEdges, setNodes, setEdges, reactFlowInstance]);

  const onNodesChangeHandler = useCallback(
    (changes: Parameters<typeof handleNodesChange>[0]) => {
      handleNodesChange(changes);
      if (onNodesChange) {
        onNodesChange(displayNodes as GCPNode[]);
      }
    },
    [handleNodesChange, displayNodes, onNodesChange]
  );

  const onEdgesChangeHandler = useCallback(
    (changes: Parameters<typeof handleEdgesChange>[0]) => {
      handleEdgesChange(changes);
      if (onEdgesChange) {
        onEdgesChange(displayEdges as GCPEdge[]);
      }
    },
    [handleEdgesChange, displayEdges, onEdgesChange]
  );

  const handleMoveToCanvas = useCallback(() => {
    if (displayNodes.length === 0) {
      alert('No architecture to move. Please create some services first.');
      return;
    }

    const architectureData = {
      nodes: displayNodes.map(node => ({
        id: node.id,
        type: node.type,
        data: node.data,
        position: node.position,
      })),
      edges: displayEdges.map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        label: (edge as GCPEdge).label,
        data: edge.data,
      })),
      timestamp: new Date().toISOString(),
      // Store session context for returning to chat
      sessionId: sessionId || null,
      conversationId: conversationId || null,
    };

    localStorage.setItem('dianaArchitecture', JSON.stringify(architectureData));
    router.push('/diana/designer?load=diana');
  }, [displayNodes, displayEdges, router, sessionId, conversationId]);

  return (
    <div className="w-full h-full relative">
      {/* ReactFlow Canvas */}
      <ReactFlow
        nodes={displayNodes}
        edges={displayEdges}
        onNodesChange={onNodesChangeHandler}
        onEdgesChange={onEdgesChangeHandler}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionMode={ConnectionMode.Loose}
        fitView
        fitViewOptions={{
          padding: 0.2,
          minZoom: 0.5,
          maxZoom: 1.5,
        }}
        minZoom={0.1}
        maxZoom={2}
        defaultEdgeOptions={{
          type: 'custom',
          animated: true,
          style: { stroke: '#4285F4', strokeWidth: 2 },
        }}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#E5E7EB" gap={20} size={0.5} />
        <Controls showInteractive={false} className="bg-white border border-slate-200 rounded-lg shadow-sm" />
      </ReactFlow>
      
    </div>
  );
}

// Wrapper component with ReactFlowProvider
export default function EnhancedArchitectureCanvas(props: EnhancedArchitectureCanvasProps) {
  return (
    <ReactFlowProvider>
      <EnhancedArchitectureCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
