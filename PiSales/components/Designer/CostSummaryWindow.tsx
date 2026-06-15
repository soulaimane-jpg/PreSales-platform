"use client";

import React, { useState, useCallback, useMemo } from 'react';
import { 
  ChevronDown, 
  ChevronUp, 
  DollarSign, 
  Calculator, 
  Loader2,
  AlertCircle,
  CheckCircle2,
  Clock,
  RefreshCw,
  Download,
  FileSpreadsheet
} from 'lucide-react';

// ============================================
// TYPES
// ============================================

export type CloudProvider = 'gcp' | 'aws' | 'azure';

export type CostStatus = 'calculated' | 'not_calculated' | 'calculating' | 'error';

export interface ServiceCost {
  nodeId: string;
  serviceName: string;
  serviceKey: string;
  provider: CloudProvider;
  category?: string;
  cost: number | null;
  status: CostStatus;
  lastCalculated?: string;
  configuration?: Record<string, unknown>;
  errorMessage?: string;
}

export interface CostSummaryData {
  services: ServiceCost[];
  totalCost: number;
  byProvider: {
    gcp: number;
    aws: number;
    azure: number;
  };
  pendingCount: number;
  calculatedCount: number;
  errorCount: number;
}

interface CostSummaryWindowProps {
  services: ServiceCost[];
  onCalculateAll: () => Promise<void>;
  onCalculateService?: (nodeId: string) => Promise<void>;
  isCalculatingAll?: boolean;
  platform?: 'custom' | 'enterprise';
}

// ============================================
// PROVIDER CONFIG
// ============================================

const PROVIDER_CONFIG: Record<CloudProvider, { name: string; color: string; bgColor: string; icon: string }> = {
  gcp: { name: 'Google Cloud', color: '#4285F4', bgColor: 'bg-blue-50', icon: '/logo-cloud/gcp_svg/cloud.svg' },
  aws: { name: 'Amazon Web Services', color: '#FF9900', bgColor: 'bg-orange-50', icon: '/logo-cloud/aws/AWS.svg' },
  azure: { name: 'Microsoft Azure', color: '#0078D4', bgColor: 'bg-sky-50', icon: '/logo-cloud/azure/10839-icon-service-Storage-Container.svg' },
};

// ============================================
// HELPER FUNCTIONS
// ============================================

function formatCurrency(amount: number | null): string {
  if (amount === null || amount === undefined) return '--';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function getStatusIcon(status: CostStatus) {
  switch (status) {
    case 'calculated':
      return <CheckCircle2 className="w-4 h-4 text-green-500" />;
    case 'not_calculated':
      return <Clock className="w-4 h-4 text-yellow-500" />;
    case 'calculating':
      return <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />;
    case 'error':
      return <AlertCircle className="w-4 h-4 text-red-500" />;
    default:
      return <Clock className="w-4 h-4 text-gray-400" />;
  }
}

function getStatusText(status: CostStatus): string {
  switch (status) {
    case 'calculated':
      return 'Calculated';
    case 'not_calculated':
      return 'Pending calculation';
    case 'calculating':
      return 'Calculating...';
    case 'error':
      return 'Error';
    default:
      return 'Unknown';
  }
}

// ============================================
// COST SUMMARY WINDOW COMPONENT
// ============================================

export default function CostSummaryWindow({
  services,
  onCalculateAll,
  onCalculateService,
  isCalculatingAll = false,
  platform = 'custom',
}: CostSummaryWindowProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [expandedProviders, setExpandedProviders] = useState<Record<CloudProvider, boolean>>({
    gcp: true,
    aws: true,
    azure: true,
  });
  const [isExporting, setIsExporting] = useState(false);

  // Calculate summary data
  const summaryData = useMemo((): CostSummaryData => {
    const byProvider = { gcp: 0, aws: 0, azure: 0 };
    let totalCost = 0;
    let pendingCount = 0;
    let calculatedCount = 0;
    let errorCount = 0;

    services.forEach((service) => {
      if (service.status === 'calculated' && service.cost !== null) {
        byProvider[service.provider] += service.cost;
        totalCost += service.cost;
        calculatedCount++;
      } else if (service.status === 'not_calculated') {
        pendingCount++;
      } else if (service.status === 'error') {
        errorCount++;
      }
    });

    return {
      services,
      totalCost,
      byProvider,
      pendingCount,
      calculatedCount,
      errorCount,
    };
  }, [services]);

  // Group services by provider
  const servicesByProvider = useMemo(() => {
    const grouped: Record<CloudProvider, ServiceCost[]> = {
      gcp: [],
      aws: [],
      azure: [],
    };

    services.forEach((service) => {
      if (grouped[service.provider]) {
        grouped[service.provider].push(service);
      }
    });

    return grouped;
  }, [services]);

  const toggleProvider = useCallback((provider: CloudProvider) => {
    setExpandedProviders((prev) => ({
      ...prev,
      [provider]: !prev[provider],
    }));
  }, []);

  const handleCalculateAll = useCallback(async () => {
    if (!isCalculatingAll) {
      await onCalculateAll();
    }
  }, [onCalculateAll, isCalculatingAll]);

  // Export to xlsx function
  const handleExportToXlsx = useCallback(async () => {
    if (isExporting) return;
    
    setIsExporting(true);
    try {
      // Map services to export format with category mapping
      const categoryMap: Record<string, string> = {
        'compute_engine': 'Compute Resources',
        'cloud_sql_mysql': 'Compute Resources',
        'cloud_sql_postgres': 'Compute Resources',
        'cloud_sql_sqlserver': 'Compute Resources',
        'cloud_storage': 'Storage Resources',
        'cloud_armor': 'Network & Security Resources',
        'cloud_vpn': 'Network & Security Resources',
        'cloud_load_balancing': 'Network & Security Resources',
        'bigquery': 'Data & Analytics Resources',
        'pubsub': 'Data & Analytics Resources',
        'document_ai': 'Data & Analytics Resources',
      };

      const exportServices = services.map(s => ({
        serviceName: s.serviceName,
        serviceKey: s.serviceKey,
        provider: s.provider,
        category: categoryMap[s.serviceKey] || 'Other Resources',
        cost: s.cost,
        status: s.status,
        configuration: s.configuration || {},
      }));

      const response = await fetch('/api/export/cost-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          architecture_name: 'GCP Architecture',
          region: 'Region',
          services: exportServices,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || 'Export failed');
      }

      // Download the file
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `GCP_Cost_Summary_${new Date().toISOString().slice(0,10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Export error:', error);
      alert('Failed to export cost summary. Please try again.');
    } finally {
      setIsExporting(false);
    }
  }, [services, isExporting]);

  const hasServices = services.length > 0;
  const hasPendingServices = summaryData.pendingCount > 0;

  return (
    <div 
      className="absolute top-4 right-4 z-50 w-80 bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden transition-all duration-300"
      style={{ maxHeight: isExpanded ? '70vh' : '52px' }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white cursor-pointer"
        role="button"
        tabIndex={0}
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded(!isExpanded)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setIsExpanded(!isExpanded); } }}
      >
        <div className="flex items-center gap-2">
          <DollarSign className="w-5 h-5" />
          <span className="font-semibold">Cost Summary</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-lg font-bold">
            {formatCurrency(summaryData.totalCost)}
          </span>
          {isExpanded ? (
            <ChevronUp className="w-5 h-5" />
          ) : (
            <ChevronDown className="w-5 h-5" />
          )}
        </div>
      </div>

      {/* Content */}
      {isExpanded && (
        <div className="overflow-y-auto" style={{ maxHeight: 'calc(70vh - 52px)' }}>
          {/* Stats Bar */}
          <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between text-xs">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />
                {summaryData.calculatedCount} calculated
              </span>
              {summaryData.pendingCount > 0 && (
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-yellow-500" />
                  {summaryData.pendingCount} pending
                </span>
              )}
              {summaryData.errorCount > 0 && (
                <span className="flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 text-red-500" />
                  {summaryData.errorCount} errors
                </span>
              )}
            </div>
          </div>

          {/* No Services Message */}
          {!hasServices && (
            <div className="px-4 py-8 text-center text-gray-500">
              <Calculator className="w-10 h-10 mx-auto mb-2 text-gray-300" />
              <p className="text-sm">No services configured yet</p>
              <p className="text-xs mt-1">Add services to the canvas to see cost estimates</p>
            </div>
          )}

          {/* Provider Breakdown */}
          {hasServices && (
            <div className="divide-y divide-gray-100">
              {(Object.keys(PROVIDER_CONFIG) as CloudProvider[]).map((provider) => {
                const providerServices = servicesByProvider[provider];
                const providerConfig = PROVIDER_CONFIG[provider];
                const providerTotal = summaryData.byProvider[provider];
                const isProviderExpanded = expandedProviders[provider];

                if (providerServices.length === 0) return null;

                return (
                  <div key={provider} className="bg-white">
                    {/* Provider Header */}
                    <div
                      className={`flex items-center justify-between px-4 py-2.5 cursor-pointer hover:bg-gray-50 transition-colors ${providerConfig.bgColor}`}
                      role="button"
                      tabIndex={0}
                      aria-expanded={isProviderExpanded}
                      onClick={() => toggleProvider(provider)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleProvider(provider); } }}
                    >
                      <div className="flex items-center gap-2">
                        <img
                          src={providerConfig.icon}
                          alt={providerConfig.name}
                          className="w-5 h-5 object-contain"
                          onError={(e) => {
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                        <span className="font-medium text-sm text-gray-800">
                          {providerConfig.name}
                        </span>
                        <span className="text-xs text-gray-500">
                          ({providerServices.length} services)
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm" style={{ color: providerConfig.color }}>
                          {formatCurrency(providerTotal)}
                        </span>
                        {isProviderExpanded ? (
                          <ChevronUp className="w-4 h-4 text-gray-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-gray-400" />
                        )}
                      </div>
                    </div>

                    {/* Service List */}
                    {isProviderExpanded && (
                      <div className="bg-white">
                        {providerServices.map((service) => (
                          <div
                            key={service.nodeId}
                            className="flex items-center justify-between px-4 py-2 border-t border-gray-50 hover:bg-gray-50 transition-colors"
                          >
                            <div className="flex items-center gap-2 flex-1 min-w-0">
                              {getStatusIcon(service.status)}
                              <div className="flex-1 min-w-0">
                                <p className="text-sm text-gray-800 truncate">
                                  {service.serviceName}
                                </p>
                                {service.status !== 'calculated' && (
                                  <p className="text-xs text-gray-500">
                                    {getStatusText(service.status)}
                                  </p>
                                )}
                                {service.status === 'error' && service.errorMessage && (
                                  <p className="text-xs text-red-500 truncate" title={service.errorMessage}>
                                    {service.errorMessage}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className={`text-sm font-medium ${
                                service.status === 'calculated' ? 'text-gray-800' : 'text-gray-400'
                              }`}>
                                {service.status === 'calculated' 
                                  ? formatCurrency(service.cost)
                                  : '--'
                                }
                              </span>
                              {service.status === 'not_calculated' && onCalculateService && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onCalculateService(service.nodeId);
                                  }}
                                  className="p-1 hover:bg-gray-200 rounded transition-colors"
                                  title="Calculate cost"
                                >
                                  <Calculator className="w-3.5 h-3.5 text-gray-500" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Calculate All Button */}
          {hasServices && hasPendingServices && (
            <div className="p-4 border-t border-gray-200 bg-gray-50">
              <button
                onClick={handleCalculateAll}
                disabled={isCalculatingAll}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 hover:bg-green-700 disabled:bg-green-400 text-white font-medium rounded-lg transition-colors"
              >
                {isCalculatingAll ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Calculating All Services...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    Calculate All Costs ({summaryData.pendingCount})
                  </>
                )}
              </button>
            </div>
          )}

          {/* Total Footer */}
          {hasServices && (
            <div className="sticky bottom-0 px-4 py-3 bg-gradient-to-r from-gray-800 to-gray-900 text-white">
              <div className="flex items-center justify-between">
                <span className="font-medium">Total Estimated Cost</span>
                <span className="text-xl font-bold">
                  {formatCurrency(summaryData.totalCost)}
                </span>
              </div>
              <p className="text-xs text-gray-400 mt-1">
                Monthly estimate based on configured services
              </p>
              {/* Export Button */}
              {summaryData.calculatedCount > 0 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleExportToXlsx();
                  }}
                  disabled={isExporting}
                  className="mt-3 w-full flex items-center justify-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-green-400 text-white font-medium rounded-lg transition-colors"
                >
                  {isExporting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Exporting...
                    </>
                  ) : (
                    <>
                      <FileSpreadsheet className="w-4 h-4" />
                      Export to Excel
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================
// HOOK FOR COST MANAGEMENT
// ============================================

export function useCostSummary(initialServices: ServiceCost[] = []) {
  const [services, setServices] = useState<ServiceCost[]>(initialServices);
  const [isCalculatingAll, setIsCalculatingAll] = useState(false);

  const updateServiceCost = useCallback((
    nodeId: string,
    updates: Partial<ServiceCost>
  ) => {
    setServices((prev) =>
      prev.map((service) =>
        service.nodeId === nodeId
          ? { ...service, ...updates }
          : service
      )
    );
  }, []);

  const addService = useCallback((service: ServiceCost) => {
    setServices((prev) => {
      const existing = prev.find((s) => s.nodeId === service.nodeId);
      if (existing) {
        return prev.map((s) =>
          s.nodeId === service.nodeId ? { ...s, ...service } : s
        );
      }
      return [...prev, service];
    });
  }, []);

  const removeService = useCallback((nodeId: string) => {
    setServices((prev) => prev.filter((s) => s.nodeId !== nodeId));
  }, []);

  const calculateAllCosts = useCallback(async (
    calculator: (service: ServiceCost) => Promise<number>
  ) => {
    setIsCalculatingAll(true);
    
    const pendingServices = services.filter(
      (s) => s.status === 'not_calculated' || s.status === 'error'
    );

    for (const service of pendingServices) {
      updateServiceCost(service.nodeId, { status: 'calculating' });
      
      try {
        const cost = await calculator(service);
        updateServiceCost(service.nodeId, {
          cost,
          status: 'calculated',
          lastCalculated: new Date().toISOString(),
          errorMessage: undefined,
        });
      } catch (error) {
        updateServiceCost(service.nodeId, {
          status: 'error',
          errorMessage: error instanceof Error ? error.message : 'Calculation failed',
        });
      }
    }

    setIsCalculatingAll(false);
  }, [services, updateServiceCost]);

  return {
    services,
    setServices,
    isCalculatingAll,
    updateServiceCost,
    addService,
    removeService,
    calculateAllCosts,
  };
}
