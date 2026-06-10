"use client";

import React, { memo } from 'react';
import { Handle, Position, NodeProps } from 'reactflow';
import Image from 'next/image';

// AI Icon paths
const AI_ICONS: Record<string, string> = {
  // Core AI/Agent icons
  'agent': '/icons/ai/agent.svg',
  'coordinator': '/icons/ai/coordinator.svg',
  'subagent': '/icons/ai/subagent.svg',
  'llm': '/icons/ai/llm.svg',
  'brain': '/icons/ai/brain.svg',
  
  // MCP (Model Context Protocol) icons
  'mcp-client': '/icons/ai/mcp-client.svg',
  'mcp-server': '/icons/ai/mcp-server.svg',
  'mcp_client': '/icons/ai/mcp-client.svg',
  'mcp_server': '/icons/ai/mcp-server.svg',
  
  // Agent workflow icons
  'tools': '/icons/ai/tools.svg',
  'agentic-loop': '/icons/ai/agentic-loop.svg',
  'agentic_loop': '/icons/ai/agentic-loop.svg',
  'memory': '/icons/ai/memory.svg',
  'session': '/icons/ai/session.svg',
  'workflow': '/icons/ai/workflow.svg',
  
  // Safety & guardrails
  'guardrails': '/icons/ai/guardrails.svg',
  
  // Data & Knowledge
  'vector-db': '/icons/ai/vector-db.svg',
  'vector_db': '/icons/ai/vector-db.svg',
  'embedding': '/icons/ai/embedding.svg',
  'rag': '/icons/ai/rag.svg',
  'data-pipeline': '/icons/ai/data-pipeline.svg',
  'data_pipeline': '/icons/ai/data-pipeline.svg',
  
  // Chatbot & Conversation
  'chatbot': '/icons/ai/chatbot.svg',
  'conversation': '/icons/ai/conversation.svg',
  
  // Model & Inference
  'inference': '/icons/ai/inference.svg',
  'model-serving': '/icons/ai/model-serving.svg',
  'model_serving': '/icons/ai/model-serving.svg',
  'model-training': '/icons/ai/model-training.svg',
  'model_training': '/icons/ai/model-training.svg',
  'neural-network': '/icons/ai/neural-network.svg',
  'neural_network': '/icons/ai/neural-network.svg',
  'fine-tuning': '/icons/ai/fine-tuning.svg',
  'fine_tuning': '/icons/ai/fine-tuning.svg',
  
  // API & Function calling
  'api-endpoint': '/icons/ai/api-endpoint.svg',
  'api_endpoint': '/icons/ai/api-endpoint.svg',
  'function-calling': '/icons/ai/function-calling.svg',
  'function_calling': '/icons/ai/function-calling.svg',
  'prompt': '/icons/ai/prompt.svg',
};

const ACTOR_ICONS: Record<string, string> = {
  'user': '/icons/actors/user.svg',
  'users-group': '/icons/actors/users-group.svg',
  'developer': '/icons/actors/developer.svg',
  'admin': '/icons/actors/admin.svg',
  'devops': '/icons/actors/devops.svg',
};

// Cluster style configurations
const CLUSTER_STYLES: Record<string, {
  borderColor: string;
  bgColor: string;
  headerBg: string;
  headerText: string;
  borderStyle: string;
}> = {
  'cloud-boundary': {
    borderColor: '#F97316', // Orange
    bgColor: 'rgba(249, 115, 22, 0.05)',
    headerBg: '#F97316',
    headerText: 'white',
    borderStyle: 'solid',
  },
  'region': {
    borderColor: '#78716C', // Stone
    bgColor: 'rgba(0, 0, 0, 0.02)',
    headerBg: '#78716C',
    headerText: 'white',
    borderStyle: 'dashed',
  },
  'logical-group': {
    borderColor: '#16A34A', // Green
    bgColor: 'rgba(22, 163, 74, 0.08)',
    headerBg: '#16A34A',
    headerText: 'white',
    borderStyle: 'solid',
  },
  'runtime-container': {
    borderColor: '#F59E0B', // Amber
    bgColor: 'rgba(245, 158, 11, 0.08)',
    headerBg: '#F59E0B',
    headerText: 'black',
    borderStyle: 'solid',
  },
  'agents-cluster': {
    borderColor: '#78716C', // Stone
    bgColor: 'rgba(120, 113, 108, 0.1)',
    headerBg: '#78716C',
    headerText: 'white',
    borderStyle: 'solid',
  },
  'model-runtime': {
    borderColor: '#EF4444', // Red (was Violet)
    bgColor: 'rgba(239, 68, 68, 0.1)',
    headerBg: '#EF4444',
    headerText: 'white',
    borderStyle: 'solid',
  },
  'tools-cluster': {
    borderColor: '#D97706', // Amber-600
    bgColor: 'rgba(217, 119, 6, 0.1)',
    headerBg: '#D97706',
    headerText: 'white',
    borderStyle: 'solid',
  },
  'data-cluster': {
    borderColor: '#EA580C', // Orange-600 (was Blue)
    bgColor: 'rgba(234, 88, 12, 0.1)',
    headerBg: '#EA580C',
    headerText: 'white',
    borderStyle: 'solid',
  },
};

// Actor Node - for users/personas outside cloud boundary
export const ActorNode = memo(({ data, selected }: NodeProps) => {
  const iconPath = ACTOR_ICONS[data.icon] || ACTOR_ICONS['user'];
  
  return (
    <div
      className={`flex flex-col items-center p-3 rounded-lg transition-all ${
        selected ? 'ring-2 ring-orange-500' : ''
      }`}
      style={{ minWidth: 80 }}
    >
      <div className="w-16 h-16 mb-2 relative">
        <Image
          src={iconPath}
          alt={data.label}
          fill
          className="object-contain"
        />
      </div>
      <span className="text-xs font-medium text-center text-slate-700 max-w-[100px]">
        {data.label}
      </span>
      <Handle type="source" position={Position.Bottom} className="w-2 h-2 !bg-slate-400" />
      <Handle type="target" position={Position.Top} className="w-2 h-2 !bg-slate-400" />
    </div>
  );
});
ActorNode.displayName = 'ActorNode';

// Agent Node - for AI agents with special styling
export const AgentNode = memo(({ data, selected }: NodeProps) => {
  const agentTypeColors: Record<string, string> = {
    'coordinator': '#EA580C', // Orange-600
    'subagent': '#16A34A',    // Green
    'task': '#F97316',        // Orange-500
    'evaluator': '#F59E0B',   // Amber
    'generator': '#EF4444',   // Red
    'router': '#78716C',      // Stone
    'planner': '#FDBA74',     // Orange-300
    'executor': '#DC2626',    // Red-600
    'critic': '#C2410C',      // Orange-700
  };
  
  const color = agentTypeColors[data.agent_type] || '#16A34A';
  const iconPath = data.agent_type === 'coordinator' ? AI_ICONS['coordinator'] : AI_ICONS['agent'];
  
  return (
    <div
      className={`relative p-3 rounded-lg border-2 transition-all ${
        selected ? 'ring-2 ring-orange-500 shadow-lg' : 'shadow-md'
      }`}
      style={{
        borderColor: color,
        backgroundColor: `${color}15`,
        minWidth: 120,
      }}
    >
      <Handle type="target" position={Position.Top} className="w-2 h-2" style={{ backgroundColor: color }} />
      <Handle type="target" position={Position.Left} className="w-2 h-2" style={{ backgroundColor: color }} />
      
      <div className="flex items-center gap-2 mb-2">
        <div className="w-8 h-8 relative flex-shrink-0">
          <Image src={iconPath} alt={data.label} fill className="object-contain" />
        </div>
        <div className="flex-1 min-w-0">
          <span className="text-sm font-semibold text-slate-800 block truncate">{data.label}</span>
          <span className="text-xs text-slate-500 capitalize">{data.agent_type}</span>
        </div>
      </div>
      
      {data.subagents && data.subagents.length > 0 && (
        <div className="text-xs text-slate-500 mt-1">
          {data.subagents.length} subagent{data.subagents.length > 1 ? 's' : ''}
        </div>
      )}
      
      <Handle type="source" position={Position.Bottom} className="w-2 h-2" style={{ backgroundColor: color }} />
      <Handle type="source" position={Position.Right} className="w-2 h-2" style={{ backgroundColor: color }} />
    </div>
  );
});
AgentNode.displayName = 'AgentNode';

// Component Node - for components with internal structure
export const ComponentNode = memo(({ data, selected }: NodeProps) => {
  return (
    <div
      className={`p-3 rounded-lg border-2 border-slate-300 bg-white transition-all ${
        selected ? 'ring-2 ring-orange-500 shadow-lg' : 'shadow-md'
      }`}
      style={{ minWidth: 160 }}
    >
      <Handle type="target" position={Position.Top} className="w-2 h-2 !bg-slate-400" />
      <Handle type="target" position={Position.Left} className="w-2 h-2 !bg-slate-400" />
      
      <div className="font-semibold text-sm text-slate-800 mb-2 pb-2 border-b border-slate-200">
        {data.label}
      </div>
      
      {data.internal_components && data.internal_components.length > 0 && (
        <div className="space-y-1.5">
          {data.internal_components.map((comp: { key: string; label: string; children?: string[] }, idx: number) => (
            <div key={comp.key || idx} className="bg-slate-50 rounded p-1.5 text-xs">
              <div className="font-medium text-slate-700">{comp.label}</div>
              {comp.children && comp.children.length > 0 && (
                <div className="mt-1 pl-2 space-y-0.5">
                  {comp.children.map((child: string, cIdx: number) => (
                    <div key={cIdx} className="text-slate-500 text-[10px]">• {child}</div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      
      <Handle type="source" position={Position.Bottom} className="w-2 h-2 !bg-slate-400" />
      <Handle type="source" position={Position.Right} className="w-2 h-2 !bg-slate-400" />
    </div>
  );
});
ComponentNode.displayName = 'ComponentNode';

// Alternative Node - for showing OR options
export const AlternativeNode = memo(({ data, selected }: NodeProps) => {
  return (
    <div
      className={`p-3 rounded-lg border-2 border-dashed border-slate-400 bg-slate-50 transition-all ${
        selected ? 'ring-2 ring-orange-500' : ''
      }`}
      style={{ minWidth: 140 }}
    >
      <Handle type="target" position={Position.Top} className="w-2 h-2 !bg-slate-400" />
      <Handle type="target" position={Position.Left} className="w-2 h-2 !bg-slate-400" />
      
      <div className="text-xs font-medium text-slate-500 mb-2">{data.label}</div>
      
      <div className="space-y-1">
        {data.options?.map((option: { key: string; label: string }, idx: number) => (
          <React.Fragment key={option.key || idx}>
            <div className="bg-white rounded px-2 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 text-center">
              {option.label}
            </div>
            {idx < (data.options?.length || 0) - 1 && (
              <div className="text-center text-xs text-slate-400 font-bold">
                {data.connector?.toUpperCase() || 'OR'}
              </div>
            )}
          </React.Fragment>
        ))}
      </div>
      
      <Handle type="source" position={Position.Bottom} className="w-2 h-2 !bg-slate-400" />
      <Handle type="source" position={Position.Right} className="w-2 h-2 !bg-slate-400" />
    </div>
  );
});
AlternativeNode.displayName = 'AlternativeNode';

// Agentic Loop Node - special visualization for agent execution loop
export const AgenticLoopNode = memo(({ data, selected }: NodeProps) => {
  return (
    <div
      className={`p-4 rounded-xl border-2 border-orange-400 transition-all ${
        selected ? 'ring-2 ring-orange-500 shadow-lg' : 'shadow-md'
      }`}
      style={{
        backgroundColor: 'rgba(249, 115, 22, 0.08)',
        minWidth: 180,
      }}
    >
      <Handle type="target" position={Position.Top} className="w-2 h-2 !bg-orange-500" />
      <Handle type="target" position={Position.Left} className="w-2 h-2 !bg-orange-500" />
      
      <div className="text-sm font-bold text-orange-700 mb-3 text-center">{data.label}</div>
      
      <div className="relative">
        {/* Loop visualization */}
        <div className="flex items-center justify-center gap-2 mb-2">
          <div className="w-12 h-12 rounded-full bg-red-100 border-2 border-red-400 flex items-center justify-center">
            <span className="text-[10px] font-bold text-red-600">LLM</span>
          </div>
        </div>
        
        <div className="flex justify-between">
          <div className="w-10 h-10 rounded-lg bg-green-100 border-2 border-green-400 flex items-center justify-center">
            <span className="text-[8px] font-bold text-green-600">Think</span>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-100 border-2 border-amber-400 flex items-center justify-center">
            <span className="text-[8px] font-bold text-amber-600">Tools</span>
          </div>
        </div>
        
        {/* Loop arrows */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ overflow: 'visible' }}>
          <path
            d="M 90 20 C 130 20, 130 60, 100 70"
            fill="none"
            stroke="#EA580C"
            strokeWidth="1.5"
            strokeDasharray="3 2"
            markerEnd="url(#loopArrow)"
          />
          <path
            d="M 40 70 C 10 60, 10 20, 50 20"
            fill="none"
            stroke="#EA580C"
            strokeWidth="1.5"
            strokeDasharray="3 2"
          />
          <defs>
            <marker id="loopArrow" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#EA580C" />
            </marker>
          </defs>
        </svg>
      </div>
      
      <Handle type="source" position={Position.Bottom} className="w-2 h-2 !bg-orange-500" />
      <Handle type="source" position={Position.Right} className="w-2 h-2 !bg-orange-500" />
    </div>
  );
});
AgenticLoopNode.displayName = 'AgenticLoopNode';

// MCP Pattern Node - for MCP client/server visualization
export const MCPPatternNode = memo(({ data, selected }: NodeProps) => {
  return (
    <div
      className={`p-4 rounded-lg border-2 border-stone-400 transition-all ${
        selected ? 'ring-2 ring-orange-500 shadow-lg' : 'shadow-md'
      }`}
      style={{
        backgroundColor: 'rgba(120, 113, 108, 0.08)',
        minWidth: 200,
      }}
    >
      <Handle type="target" position={Position.Top} className="w-2 h-2 !bg-stone-500" />
      <Handle type="target" position={Position.Left} className="w-2 h-2 !bg-stone-500" />
      
      <div className="text-sm font-bold text-stone-700 mb-3">MCP Pattern</div>
      
      {/* Client section */}
      <div className="mb-3">
        <div className="text-xs font-semibold text-slate-600 mb-1">Client</div>
        <div className="bg-orange-100 rounded p-2 text-xs">
          <div className="font-medium text-orange-800">{data.client?.agent || 'Agent'}</div>
          <div className="text-orange-600 mt-1">
            {data.client?.operations?.join(', ') || 'Get Tool, Invoke Tool'}
          </div>
        </div>
      </div>
      
      {/* Servers section */}
      {data.servers && data.servers.length > 0 && (
        <div>
          <div className="text-xs font-semibold text-slate-600 mb-1">Servers</div>
          <div className="space-y-1.5">
            {data.servers.map((server: { key: string; label?: string; tools: string[] }, idx: number) => (
              <div key={server.key || idx} className="bg-stone-100 rounded p-2 text-xs">
                <div className="font-medium text-stone-800">{server.label || server.key}</div>
                <div className="text-stone-600 mt-0.5 text-[10px]">
                  {server.tools?.slice(0, 3).join(', ')}{server.tools?.length > 3 ? '...' : ''}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      
      <Handle type="source" position={Position.Bottom} className="w-2 h-2 !bg-stone-500" />
      <Handle type="source" position={Position.Right} className="w-2 h-2 !bg-stone-500" />
    </div>
  );
});
MCPPatternNode.displayName = 'MCPPatternNode';

// Cluster/Group Node - for nested boundaries
export const ClusterNode = memo(({ data, selected }: NodeProps) => {
  const style = CLUSTER_STYLES[data.style] || CLUSTER_STYLES['logical-group'];
  
  return (
    <div
      className={`group relative ${selected ? 'ring-4 ring-orange-400 ring-opacity-50' : ''}`}
      style={{
        borderWidth: 2,
        borderStyle: style.borderStyle as 'solid' | 'dashed',
        borderColor: style.borderColor,
        backgroundColor: style.bgColor,
        minWidth: data.width || 300,
        minHeight: data.height || 200,
      }}
    >
      {/* Header */}
      <div
        className="px-3 py-2 rounded-t-lg text-sm font-semibold"
        style={{
          backgroundColor: style.headerBg,
          color: style.headerText,
        }}
      >
        {data.provider && (
          <span className="text-xs opacity-80 mr-2">{data.provider.toUpperCase()}</span>
        )}
        {data.label}
      </div>
      
      {/* Content area for nested children */}
      <div className="p-4 relative" style={{ minHeight: (data.height || 200) - 40 }}>
        {/* Children are rendered by React Flow's parenting system */}
      </div>
    </div>
  );
});
ClusterNode.displayName = 'ClusterNode';

// AI Service Node - for AI-specific services
export const AIServiceNode = memo(({ data, selected }: NodeProps) => {
  const iconPath = AI_ICONS[data.serviceKey] || AI_ICONS['agent'];
  
  return (
    <div
      className={`flex flex-col items-center p-3 rounded-lg bg-white border-2 transition-all ${
        selected ? 'ring-2 ring-orange-500 shadow-lg border-orange-400' : 'border-slate-200 shadow-md'
      }`}
      style={{ minWidth: 100 }}
    >
      <Handle type="target" position={Position.Top} className="w-2 h-2 !bg-slate-400" />
      <Handle type="target" position={Position.Left} className="w-2 h-2 !bg-slate-400" />
      
      <div className="w-12 h-12 mb-2 relative">
        <Image src={iconPath} alt={data.label} fill className="object-contain" />
      </div>
      <span className="text-xs font-medium text-center text-slate-700 max-w-[90px] leading-tight">
        {data.label}
      </span>
      {data.role && (
        <span className="text-[10px] text-slate-500 mt-0.5">{data.role}</span>
      )}
      
      <Handle type="source" position={Position.Bottom} className="w-2 h-2 !bg-slate-400" />
      <Handle type="source" position={Position.Right} className="w-2 h-2 !bg-slate-400" />
    </div>
  );
});
AIServiceNode.displayName = 'AIServiceNode';

// Export all node types
export const aiNodeTypes = {
  actorNode: ActorNode,
  agentNode: AgentNode,
  componentNode: ComponentNode,
  alternativeNode: AlternativeNode,
  agenticLoopNode: AgenticLoopNode,
  mcpPatternNode: MCPPatternNode,
  clusterNode: ClusterNode,
  aiServiceNode: AIServiceNode,
};

export default aiNodeTypes;
