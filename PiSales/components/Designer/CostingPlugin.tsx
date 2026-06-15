"use client";

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X, Calculator, Loader2, AlertCircle,
  ChevronDown, ChevronUp, Sparkles, RefreshCw,
  Info, Zap,
} from 'lucide-react';
import {
  analyzeArchitecture,
  calculateArchitectureCost,
  resolveServiceSpecKey,
  calculateServiceCost,
  CONFIDENCE_THRESHOLD,
  GCP_SERVICE_SPECS,
  WORKLOAD_PRESETS,
  type CanvasNode,
  type ServiceSpecs,
  type ServiceCostResult,
  type ArchitectureCostResult,
  type SpecField,
  type InferredSpec,
} from '@/lib/costingEngine';

// ============================================
// TYPES
// ============================================

export interface CostingPluginProps {
  isOpen: boolean;
  onClose: () => void;
  /** Current canvas nodes */
  nodes: CanvasNode[];
  /** Whether Diana designed this architecture */
  dianaDesigned: boolean;
  /** Callback to push cost results back to canvas nodes */
  onCostUpdate: (results: ServiceCostResult[]) => void;
  /** Callback when user changes a spec (for bidirectional sync) */
  onSpecChange?: (nodeId: string, specs: Record<string, string | number | boolean>) => void;
}

type PluginPhase = 'analyzing' | 'form' | 'calculating' | 'results';

// ============================================
// HELPER FUNCTIONS
// ============================================

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function getCategoryColor(category: string): string {
  const colors: Record<string, string> = {
    'Compute': '#3B82F6',
    'Storage': '#10B981',
    'Database': '#8B5CF6',
    'Analytics': '#F59E0B',
    'Networking': '#6366F1',
    'AI/ML': '#EC4899',
    'Security': '#EF4444',
    'Monitoring': '#F97316',
    'DevOps': '#14B8A6',
  };
  return colors[category] || '#6B7280';
}

// ============================================
// SPEC FIELD RENDERER
// ============================================

function SpecFieldInput({
  field,
  value,
  inferred,
  onChange,
}: {
  field: SpecField;
  value: string | number | boolean | undefined;
  inferred?: InferredSpec | undefined;
  onChange: (key: string, value: string | number | boolean) => void;
}) {
  const isAutoFilled = inferred && inferred.confidence >= CONFIDENCE_THRESHOLD && value === undefined;
  const displayValue = value !== undefined ? value : inferred?.value ?? field.defaultValue;

  switch (field.type) {
    case 'select':
      return (
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-600 flex items-center gap-1.5">
            {field.label}
            {isAutoFilled && (
              <span className="inline-flex items-center gap-0.5 text-[10px] text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded-full">
                <Sparkles className="w-2.5 h-2.5" /> Diana
              </span>
            )}
          </label>
          <select
            value={String(displayValue)}
            onChange={(e) => onChange(field.key, e.target.value)}
            className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
          >
            {field.options?.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      );

    case 'number':
      return (
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-gray-600 flex items-center gap-1.5">
            {field.label}
            {field.unit && <span className="text-gray-400">({field.unit})</span>}
            {isAutoFilled && (
              <span className="inline-flex items-center gap-0.5 text-[10px] text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded-full">
                <Sparkles className="w-2.5 h-2.5" /> Diana
              </span>
            )}
          </label>
          <input
            type="number"
            value={typeof displayValue === 'number' ? displayValue : Number(displayValue) || 0}
            min={field.min}
            max={field.max}
            step={field.step}
            onChange={(e) => onChange(field.key, Number.parseFloat(e.target.value) || 0)}
            className="w-full px-2.5 py-1.5 text-sm border border-gray-200 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
          />
          {field.description && (
            <p className="text-[10px] text-gray-400">{field.description}</p>
          )}
        </div>
      );

    case 'toggle':
      return (
        <div className="flex items-center justify-between gap-2">
          <label className="text-xs font-medium text-gray-600 flex items-center gap-1.5">
            {field.label}
            {isAutoFilled && (
              <span className="inline-flex items-center gap-0.5 text-[10px] text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded-full">
                <Sparkles className="w-2.5 h-2.5" /> Diana
              </span>
            )}
          </label>
          <button
            type="button"
            onClick={() => onChange(field.key, !displayValue)}
            className={`relative w-9 h-5 rounded-full transition-colors ${
              displayValue ? 'bg-blue-500' : 'bg-gray-300'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${
                displayValue ? 'translate-x-4' : ''
              }`}
            />
          </button>
        </div>
      );

    default:
      return null;
  }
}

// ============================================
// SERVICE SPEC CARD
// ============================================

function ServiceSpecCard({
  svc,
  userSpecs,
  costResult,
  onSpecChange,
  isCalculating,
}: {
  svc: ServiceSpecs;
  userSpecs: Record<string, string | number | boolean>;
  costResult?: ServiceCostResult | undefined;
  onSpecChange: (nodeId: string, key: string, value: string | number | boolean) => void;
  isCalculating: boolean;
}) {
  const [expanded, setExpanded] = useState(svc.missingFields.length > 0);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const specKey = resolveServiceSpecKey(svc.serviceKey);
  const category = specKey ? GCP_SERVICE_SPECS[specKey]?.category || 'Other' : 'Other';
  const catColor = getCategoryColor(category);

  const hasAutoFilled = svc.inferredSpecs.some((i) => i.confidence >= CONFIDENCE_THRESHOLD);
  const hasMissing = svc.missingFields.length > 0;

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden bg-white transition-all duration-200 hover:shadow-sm">
      {/* Service Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-gray-50 transition-colors"
      >
        {/* Category badge */}
        <div
          className="w-2 h-8 rounded-full flex-shrink-0"
          style={{ backgroundColor: catColor }}
        />

        {/* Service icon */}
        {svc.iconPath && (
          <img
            src={svc.iconPath}
            alt=""
            className="w-6 h-6 object-contain flex-shrink-0"
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
        )}

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-sm text-gray-900 truncate">
              {svc.serviceName}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 uppercase tracking-wider flex-shrink-0">
              {category}
            </span>
          </div>
          {hasMissing && (
            <span className="text-[10px] text-amber-600 flex items-center gap-0.5 mt-0.5">
              <AlertCircle className="w-2.5 h-2.5" />
              {svc.missingFields.length} field{svc.missingFields.length > 1 ? 's' : ''} need input
            </span>
          )}
        </div>

        {/* Cost display */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {isCalculating ? (
            <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
          ) : costResult ? (
            <span className="font-semibold text-sm text-gray-900">
              {formatCurrency(costResult.monthlyCost)}
              <span className="text-[10px] text-gray-400 font-normal">/mo</span>
            </span>
          ) : (
            <span className="text-xs text-gray-400">--</span>
          )}
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-gray-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-gray-400" />
          )}
        </div>
      </button>

      {/* Expanded Content */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 space-y-3 border-t border-gray-100 pt-3">
              {/* Auto-filled notice */}
              {hasAutoFilled && (
                <div className="flex items-start gap-2 p-2 bg-purple-50 rounded-lg">
                  <Sparkles className="w-3.5 h-3.5 text-purple-500 mt-0.5 flex-shrink-0" />
                  <p className="text-[11px] text-purple-700">
                    Some values were auto-completed by Diana. You can review and override them.
                  </p>
                </div>
              )}

              {/* Spec Fields */}
              <div className="grid grid-cols-1 gap-2.5">
                {svc.allFields.map((field) => {
                  const inf = svc.inferredSpecs.find((i) => i.key === field.key);
                  return (
                    <SpecFieldInput
                      key={field.key}
                      field={field}
                      value={userSpecs[field.key] ?? svc.knownSpecs[field.key]}
                      inferred={inf ?? undefined}
                      onChange={(key, val) => onSpecChange(svc.nodeId, key, val)}
                    />
                  );
                })}
              </div>

              {/* Cost Breakdown */}
              {costResult && costResult.breakdown.length > 0 && (
                <div className="mt-2">
                  <button
                    onClick={() => setShowBreakdown(!showBreakdown)}
                    className="text-xs text-blue-600 hover:text-blue-700 flex items-center gap-1"
                  >
                    {showBreakdown ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    Cost Breakdown
                  </button>
                  {showBreakdown && (
                    <div className="mt-2 space-y-1.5">
                      {costResult.breakdown.map((item, i) => (
                        <div key={i} className="flex justify-between text-[11px] text-gray-600">
                          <div className="flex-1">
                            <span>{item.label}</span>
                            {item.details && (
                              <span className="text-gray-400 ml-1">({item.details})</span>
                            )}
                          </div>
                          <span className="font-medium text-gray-800">
                            {formatCurrency(item.subtotal)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ============================================
// MAIN COSTING PLUGIN COMPONENT
// ============================================

export default function CostingPlugin({
  isOpen,
  onClose,
  nodes,
  dianaDesigned,
  onCostUpdate,
  onSpecChange: onSpecChangeProp,
}: CostingPluginProps) {
  const [phase, setPhase] = useState<PluginPhase>('analyzing');
  const [serviceSpecs, setServiceSpecs] = useState<ServiceSpecs[]>([]);
  const [userSpecOverrides, setUserSpecOverrides] = useState<Record<string, Record<string, string | number | boolean>>>({});
  const [costResults, setCostResults] = useState<ArchitectureCostResult | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [hasAutoFilled, setHasAutoFilled] = useState(false);
  // Workload profile drives usage-scaled estimates (requests, egress, node counts).
  const [workloadId, setWorkloadId] = useState<string>('startup');
  const workload = useMemo(
    () =>
      WORKLOAD_PRESETS.find((w) => w.id === workloadId) ?? {
        id: 'startup',
        label: 'Startup · 100k MAU',
        monthlyActiveUsers: 100_000,
        environment: 'production' as const,
      },
    [workloadId]
  );
  const prevNodesRef = useRef<string>('');

  // Stable key for the current set of service nodes (avoids recalc on every render)
  const serviceNodesKey = useMemo(() => {
    const serviceNodes = nodes.filter(
      (n) => n.data?.serviceKey && n.data.serviceKey !== ''
    );
    return JSON.stringify(serviceNodes.map((n) => ({ id: n.id, key: n.data.serviceKey, label: n.data.label })));
  }, [nodes]);

  // Analyze architecture when plugin opens or nodes change
  useEffect(() => {
    if (!isOpen) return;

    // Filter to only service nodes (not shapes, text, etc.)
    const serviceNodes = nodes.filter(
      (n) => n.data?.serviceKey && n.data.serviceKey !== ''
    );

    // If no services, go straight to empty form — do NOT loop
    if (serviceNodes.length === 0) {
      prevNodesRef.current = `${serviceNodesKey}::${workload.id}`;
      setServiceSpecs([]);
      setPhase('form');
      return;
    }

    // Skip if nodes and workload haven't changed
    const analysisKey = `${serviceNodesKey}::${workload.id}`;
    if (analysisKey === prevNodesRef.current && serviceSpecs.length > 0) return;
    prevNodesRef.current = analysisKey;

    setPhase('analyzing');

    // Slight delay for the analyzing animation
    const timer = setTimeout(() => {
      const specs = analyzeArchitecture(serviceNodes, dianaDesigned, workload);
      setServiceSpecs(specs);

      const anyAutoFilled = specs.some((s) =>
        s.inferredSpecs.some((i) => i.confidence >= CONFIDENCE_THRESHOLD)
      );
      setHasAutoFilled(anyAutoFilled);

      const hasMissingRequired = specs.some((s) => s.missingFields.length > 0);

      if (hasMissingRequired) {
        setPhase('form');
      } else {
        // All specs resolved — auto-calculate
        runCalculation(specs);
      }
    }, 600);

    return () => clearTimeout(timer);
  }, [isOpen, serviceNodesKey, dianaDesigned, workload]);

  // Handle spec change from user input
  const handleSpecChange = useCallback(
    (nodeId: string, key: string, value: string | number | boolean) => {
      setUserSpecOverrides((prev) => ({
        ...prev,
        [nodeId]: { ...(prev[nodeId] || {}), [key]: value },
      }));

      // Notify parent for bidirectional sync
      onSpecChangeProp?.(nodeId, { ...userSpecOverrides[nodeId], [key]: value });

      // If we already have results, recalculate in real-time
      if (costResults) {
        requestAnimationFrame(() => {
          recalculateService(nodeId, key, value);
        });
      }
    },
    [userSpecOverrides, costResults, onSpecChangeProp],
  );

  // Recalculate a single service in real-time
  const recalculateService = useCallback(
    (nodeId: string, _changedKey: string, _changedValue: string | number | boolean) => {
      const svc = serviceSpecs.find((s) => s.nodeId === nodeId);
      if (!svc) return;

      const specKey = resolveServiceSpecKey(svc.serviceKey);
      if (!specKey) return;

      // Merge all specs
      const mergedSpecs: Record<string, string | number | boolean> = { ...svc.knownSpecs };
      for (const inf of svc.inferredSpecs) {
        if (mergedSpecs[inf.key] === undefined) {
          mergedSpecs[inf.key] = inf.value;
        }
      }
      const overrides = { ...userSpecOverrides[nodeId], [_changedKey]: _changedValue };
      Object.assign(mergedSpecs, overrides);

      const { monthlyCost, breakdown } = calculateServiceCost(specKey, mergedSpecs);

      setCostResults((prev) => {
        if (!prev) return prev;
        const updatedServices = prev.services.map((s) =>
          s.nodeId === nodeId
            ? { ...s, monthlyCost, breakdown, specs: mergedSpecs }
            : s
        );
        const newTotal = updatedServices.reduce((sum, s) => sum + s.monthlyCost, 0);
        const updated = {
          ...prev,
          services: updatedServices,
          totalMonthlyCost: Math.round(newTotal * 100) / 100,
          calculatedAt: new Date().toISOString(),
        };

        // Push updated results to canvas
        onCostUpdate(updated.services);
        return updated;
      });
    },
    [serviceSpecs, userSpecOverrides, onCostUpdate],
  );

  // Run full calculation
  const runCalculation = useCallback(
    (specs?: ServiceSpecs[]) => {
      setIsCalculating(true);
      setPhase('calculating');

      const targetSpecs = specs || serviceSpecs;

      // Apply user overrides to service specs
      const withOverrides = targetSpecs.map((svc) => {
        const overrides = userSpecOverrides[svc.nodeId] || {};
        return {
          ...svc,
          knownSpecs: { ...svc.knownSpecs, ...overrides },
        };
      });

      // Calculate with slight delay for UX
      setTimeout(() => {
        const results = calculateArchitectureCost(withOverrides);
        setCostResults(results);
        setIsCalculating(false);
        setPhase('results');

        // Push results to canvas
        onCostUpdate(results.services);
      }, 800);
    },
    [serviceSpecs, userSpecOverrides, onCostUpdate],
  );

  // Handle calculate button
  const handleCalculate = useCallback(() => {
    runCalculation();
  }, [runCalculation]);

  // Handle recalculate
  const handleRecalculate = useCallback(() => {
    runCalculation();
  }, [runCalculation]);

  // Count services with and without pricing
  const { unpricedCount, totalServices } = useMemo(() => {
    let priced = 0;
    let unpriced = 0;
    for (const svc of serviceSpecs) {
      if (resolveServiceSpecKey(svc.serviceKey)) priced++;
      else unpriced++;
    }
    return { unpricedCount: unpriced, totalServices: priced + unpriced };
  }, [serviceSpecs]);

  // Group services by category for display
  const groupedServices = useMemo(() => {
    const groups: Record<string, ServiceSpecs[]> = {};
    for (const svc of serviceSpecs) {
      const specKey = resolveServiceSpecKey(svc.serviceKey);
      const def = specKey ? GCP_SERVICE_SPECS[specKey] : undefined;
      const category = def?.category || 'Other';
      if (!groups[category]) groups[category] = [];
      groups[category]!.push(svc);
    }
    return groups;
  }, [serviceSpecs]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ x: 420, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 420, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        className="fixed top-16 bottom-4 right-4 z-50 w-[400px] flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white/98 shadow-2xl backdrop-blur-xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 text-white">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-base">Cost Calculator</h2>
              <p className="text-[11px] text-white/70">
                {totalServices} service{totalServices !== 1 ? 's' : ''} • GCP
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Total Cost Banner (when results available) */}
        {costResults && phase === 'results' && (
          <div className="px-5 py-3 bg-gradient-to-r from-gray-900 to-gray-800 text-white flex items-center justify-between">
            <div>
              <p className="text-[10px] text-gray-400 uppercase tracking-wider">Total Monthly Cost</p>
              <p className="text-2xl font-bold">{formatCurrency(costResults.totalMonthlyCost)}</p>
            </div>
            <button
              onClick={handleRecalculate}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-xs font-medium transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Recalculate
            </button>
          </div>
        )}

        {/* Auto-fill notice */}
        {hasAutoFilled && (phase === 'form' || phase === 'results') && (
          <div className="px-5 py-2 bg-purple-50 border-b border-purple-100 flex items-start gap-2">
            <Sparkles className="w-4 h-4 text-purple-500 mt-0.5 flex-shrink-0" />
            <p className="text-[11px] text-purple-700">
              Some configuration values were automatically completed by Diana.
              You can review and override them below.
            </p>
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          {/* Analyzing Phase */}
          {phase === 'analyzing' && (
            <div className="flex flex-col items-center justify-center h-full gap-4 p-8">
              <div className="relative">
                <div className="w-16 h-16 rounded-2xl bg-blue-50 flex items-center justify-center">
                  <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
                </div>
                <div className="absolute -top-1 -right-1 w-5 h-5 bg-purple-500 rounded-full flex items-center justify-center">
                  <Sparkles className="w-3 h-3 text-white" />
                </div>
              </div>
              <div className="text-center">
                <p className="font-semibold text-gray-900">Analyzing Architecture</p>
                <p className="text-sm text-gray-500 mt-1">
                  Diana is reading the canvas and identifying services...
                </p>
              </div>
            </div>
          )}

          {/* Calculating Phase */}
          {phase === 'calculating' && (
            <div className="flex flex-col items-center justify-center h-full gap-4 p-8">
              <div className="w-16 h-16 rounded-2xl bg-green-50 flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-green-500 animate-spin" />
              </div>
              <div className="text-center">
                <p className="font-semibold text-gray-900">Calculating Costs</p>
                <p className="text-sm text-gray-500 mt-1">
                  Computing monthly estimates for {totalServices} services...
                </p>
              </div>
            </div>
          )}

          {/* Form / Results Phase */}
          {(phase === 'form' || phase === 'results') && (
            <div className="p-4 space-y-3">
              {/* Workload profile — drives usage-scaled estimates */}
              <div className="p-3 bg-blue-50 rounded-xl border border-blue-100">
                <div className="flex items-center gap-2 mb-2">
                  <Zap className="w-4 h-4 text-blue-500" />
                  <span className="text-xs font-semibold text-blue-900">Workload Profile</span>
                </div>
                <select
                  value={workloadId}
                  onChange={(e) => setWorkloadId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-400"
                >
                  {WORKLOAD_PRESETS.map((w) => (
                    <option key={w.id} value={w.id}>{w.label}</option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] text-blue-700">
                  Request volumes, egress and instance counts are scaled from this profile. Override any value below.
                </p>
              </div>

              {/* Service cards grouped by category */}
              {Object.entries(groupedServices).map(([category, services]) => (
                <div key={category}>
                  <div className="flex items-center gap-2 mb-2 px-1">
                    <div
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: getCategoryColor(category) }}
                    />
                    <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
                      {category}
                    </span>
                    <span className="text-[10px] text-gray-400">
                      ({services.length})
                    </span>
                  </div>
                  <div className="space-y-2">
                    {services.map((svc) => (
                      <ServiceSpecCard
                        key={svc.nodeId}
                        svc={svc}
                        userSpecs={userSpecOverrides[svc.nodeId] || {}}
                        costResult={costResults?.services.find((r) => r.nodeId === svc.nodeId)}
                        onSpecChange={handleSpecChange}
                        isCalculating={isCalculating}
                      />
                    ))}
                  </div>
                </div>
              ))}

              {/* Unpriced services info */}
              {unpricedCount > 0 && (
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-100">
                  <div className="flex items-start gap-2">
                    <Info className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-xs font-medium text-amber-800">
                        {unpricedCount} service{unpricedCount > 1 ? 's' : ''} without pricing data
                      </p>
                      <p className="text-[11px] text-amber-600 mt-0.5">
                        These services don&apos;t have automated pricing yet. You can configure them manually.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* No services */}
              {totalServices === 0 && (
                <div className="flex flex-col items-center justify-center py-16 gap-3">
                  <Calculator className="w-12 h-12 text-gray-300" />
                  <p className="text-sm text-gray-500">No services found on the canvas</p>
                  <p className="text-xs text-gray-400">Add services to the canvas to calculate costs</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer / Action Bar */}
        {(phase === 'form' || phase === 'results') && totalServices > 0 && (
          <div className="border-t border-gray-200 bg-gray-50 px-5 py-4 space-y-2">
            {/* Calculate / Recalculate button */}
            {phase === 'form' && (
              <button
                onClick={handleCalculate}
                disabled={isCalculating}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:from-blue-400 disabled:to-indigo-400 text-white font-semibold rounded-xl transition-all shadow-lg shadow-blue-500/20"
              >
                {isCalculating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Calculating...
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    Calculate All Costs
                  </>
                )}
              </button>
            )}

            {/* Results summary */}
            {phase === 'results' && costResults && (
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-white rounded-lg p-2 border border-gray-200">
                  <p className="text-[10px] text-gray-400 uppercase">Services</p>
                  <p className="text-sm font-bold text-gray-900">{costResults.services.length}</p>
                </div>
                <div className="bg-white rounded-lg p-2 border border-gray-200">
                  <p className="text-[10px] text-gray-400 uppercase">Monthly</p>
                  <p className="text-sm font-bold text-blue-600">{formatCurrency(costResults.totalMonthlyCost)}</p>
                </div>
                <div className="bg-white rounded-lg p-2 border border-gray-200">
                  <p className="text-[10px] text-gray-400 uppercase">Annual</p>
                  <p className="text-sm font-bold text-indigo-600">{formatCurrency(costResults.totalMonthlyCost * 12)}</p>
                </div>
              </div>
            )}
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
