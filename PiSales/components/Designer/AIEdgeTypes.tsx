"use client";

import React, { memo } from 'react';
import { EdgeProps, getBezierPath, EdgeLabelRenderer, BaseEdge } from 'reactflow';

// Numbered Flow Edge - shows step numbers on connections
export const NumberedFlowEdge = memo(({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  style,
  markerEnd,
}: EdgeProps) => {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const stepNumber = data?.step_number;
  const label = data?.label;
  const flowType = data?.flow_type;

  // Flow type colors
  const flowColors: Record<string, string> = {
    'invocation': '#F97316', // Orange
    'response': '#16A34A',   // Green
    'data': '#F59E0B',       // Amber
    'event': '#EF4444',      // Red
    'prompt': '#78716C',     // Stone
    'inference': '#EA580C',  // Orange-600
  };

  const edgeColor = flowColors[flowType] || style?.stroke || '#64748B';

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          ...style,
          stroke: edgeColor,
          strokeWidth: 2,
        }}
        markerEnd={markerEnd}
      />
      <EdgeLabelRenderer>
        {/* Step number circle */}
        {stepNumber && (
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX - 20}px, ${labelY - 15}px)`,
              pointerEvents: 'all',
            }}
            className="flex items-center justify-center w-6 h-6 rounded-full bg-slate-800 text-white text-xs font-bold shadow-md"
          >
            {stepNumber}
          </div>
        )}
        
        {/* Label */}
        {label && (
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY + 10}px)`,
              pointerEvents: 'all',
            }}
            className="px-2 py-0.5 bg-white rounded text-xs text-slate-600 shadow-sm border border-slate-200 whitespace-nowrap"
          >
            {label}
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  );
});
NumberedFlowEdge.displayName = 'NumberedFlowEdge';

// Enhanced Labeled Edge - with better styling and flow indicators
export const EnhancedLabeledEdge = memo(({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  style,
  markerEnd,
}: EdgeProps) => {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const label = data?.label;
  const flowType = data?.flow_type;
  const edgeStyle = data?.style || 'solid';
  const bidirectional = data?.bidirectional;

  // Flow type colors and icons
  const flowConfig: Record<string, { color: string; icon: string }> = {
    'invocation': { color: '#F97316', icon: '→' },
    'response': { color: '#16A34A', icon: '←' },
    'data': { color: '#F59E0B', icon: '⟷' },
    'event': { color: '#EF4444', icon: '⚡' },
    'prompt': { color: '#78716C', icon: '💬' },
    'inference': { color: '#EA580C', icon: '🧠' },
  };

  const config = flowConfig[flowType] || { color: style?.stroke || '#64748B', icon: '' };
  
  const strokeDasharray = edgeStyle === 'dashed' ? '6 3' : edgeStyle === 'dotted' ? '2 2' : undefined;

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          ...style,
          stroke: config.color,
          strokeWidth: 2,
          strokeDasharray,
        }}
        markerEnd={markerEnd}
      />
      {bidirectional && (
        <BaseEdge
          id={`${id}-reverse`}
          path={edgePath}
          style={{
            stroke: config.color,
            strokeWidth: 2,
            strokeDasharray,
            opacity: 0.5,
          }}
          markerEnd={markerEnd}
        />
      )}
      <EdgeLabelRenderer>
        {label && (
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: 'all',
            }}
            className="flex items-center gap-1 px-2 py-1 bg-white rounded-md text-xs shadow-md border"
            data-label-style={{ borderColor: config.color }}
          >
            {config.icon && <span>{config.icon}</span>}
            <span className="text-slate-700 font-medium">{label}</span>
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  );
});
EnhancedLabeledEdge.displayName = 'EnhancedLabeledEdge';

// Subagent Invocation Edge - special styling for agent-to-subagent connections
export const SubagentEdge = memo(({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  style,
  markerEnd,
}: EdgeProps) => {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const stepNumber = data?.step_number;
  const label = data?.label || 'Subagent invocation';

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          ...style,
          stroke: '#16A34A',
          strokeWidth: 2,
          strokeDasharray: '8 4',
        }}
        markerEnd={markerEnd}
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: 'all',
          }}
          className="flex items-center gap-2"
        >
          {stepNumber && (
            <div className="flex items-center justify-center w-5 h-5 rounded-full bg-orange-500 text-white text-[10px] font-bold">
              {stepNumber}
            </div>
          )}
          <div className="px-2 py-0.5 bg-orange-50 border border-orange-200 rounded text-[10px] text-orange-700 font-medium">
            {label}
          </div>
        </div>
      </EdgeLabelRenderer>
    </>
  );
});
SubagentEdge.displayName = 'SubagentEdge';

// MCP Edge - for MCP client/server connections
export const MCPEdge = memo(({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  style,
  markerEnd,
}: EdgeProps) => {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const operation = data?.label || 'MCP';

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          ...style,
          stroke: '#EA580C',
          strokeWidth: 2,
        }}
        markerEnd={markerEnd}
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: 'all',
          }}
          className="px-2 py-1 bg-orange-50 border border-orange-300 rounded text-[10px] text-orange-700 font-medium"
        >
          {operation}
        </div>
      </EdgeLabelRenderer>
    </>
  );
});
MCPEdge.displayName = 'MCPEdge';

// Export all edge types
export const aiEdgeTypes = {
  numberedFlowEdge: NumberedFlowEdge,
  enhancedLabeledEdge: EnhancedLabeledEdge,
  subagentEdge: SubagentEdge,
  mcpEdge: MCPEdge,
};

export default aiEdgeTypes;
