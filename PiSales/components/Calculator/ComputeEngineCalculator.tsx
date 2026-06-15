"use client";

import React, { useState, useEffect, useCallback, useMemo } from 'react';

interface ComputeConfig {
  machine_type: string;
  machine_family: string;
  custom_vcpus: number;
  custom_memory_gb: number;
  region: string;
  instance_count: number;
  provisioning_model: 'on-demand' | 'spot' | 'preemptible';
  committed_use: 'none' | '1-year' | '3-year';
  boot_disk_type: string;
  boot_disk_size_gb: number;
  os_type: string;
  os_image: string;
  gpu_enabled: boolean;
  gpu_type: string;
  gpu_count: number;
  hours_per_month: number;
}

interface PricingData {
  vm_types: Array<{
    machine_type: string;
    machine_family: string;
    vcpus: number;
    memory_gb: number;
    price_per_hour: number;
    region: string;
  }>;
  gpu_types: Array<{
    gpu_type: string;
    gpu_memory: string;
    price_per_hour: number;
  }>;
  disk_types: Array<{
    disk_type: string;
    price_per_gb_month: number;
  }>;
  os_types: Array<{
    os_type: string;
    os_version: string;
  }>;
  custom_pricing: Array<{
    machine_family: string;
    vcpu_price_per_hour: number;
    memory_price_per_gb_hour: number;
  }>;
}

interface CostBreakdown {
  label: string;
  quantity: number;
  unit: string;
  unit_price: number;
  subtotal: number;
  details?: string;
}

interface ComputeEngineCalculatorProps {
  onCalculate: (cost: number) => void;
}

const ComputeEngineCalculator: React.FC<ComputeEngineCalculatorProps> = ({ onCalculate }) => {
  // State
  const [config, setConfig] = useState<ComputeConfig>({
    machine_type: 'e2-medium',
    machine_family: 'e2',
    custom_vcpus: 2,
    custom_memory_gb: 8,
    region: 'us-central1',
    instance_count: 1,
    provisioning_model: 'on-demand',
    committed_use: 'none',
    boot_disk_type: 'pd-balanced',
    boot_disk_size_gb: 10,
    os_type: 'linux',
    os_image: 'debian-12',
    gpu_enabled: false,
    gpu_type: 'NVIDIA_T4',
    gpu_count: 1,
    hours_per_month: 730
  });
  
  const [pricing, setPricing] = useState<PricingData | null>(null);
  const [breakdown, setBreakdown] = useState<CostBreakdown[]>([]);
  const [totalCost, setTotalCost] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [pricingDate, setPricingDate] = useState<string>('');

  // Fetch pricing data from database on mount and when region changes
  useEffect(() => {
    const fetchPricing = async () => {
      setIsLoading(true);
      try {
        const response = await fetch(`/api/calculator/pricing/compute?region=${config.region}`);
        const data = await response.json();
        if (data.success) {
          setPricing(data.data);
        }
      } catch (error) {
        console.error('Error fetching pricing:', error);
      } finally {
        setIsLoading(false);
      }
    };
    
    fetchPricing();
  }, [config.region]);

  // Calculate costs whenever config changes
  const calculateCost = useCallback(async () => {
    if (!pricing) return;
    
    try {
      const response = await fetch('/api/calculator/calculate/compute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      });
      
      const result = await response.json();
      
      if (result.success) {
        setBreakdown(result.breakdown);
        setTotalCost(result.monthly_cost);
        setPricingDate(result.pricing_date);
        onCalculate(result.monthly_cost);
      }
    } catch (error) {
      console.error('Error calculating cost:', error);
    }
  }, [config, pricing, onCalculate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      calculateCost();
    }, 300);
    return () => clearTimeout(timer);
  }, [calculateCost]);

  // Group machine types by family
  const machineTypesByFamily = useMemo(() => {
    if (!pricing?.vm_types) return {};
    
    return pricing.vm_types.reduce((acc: Record<string, typeof pricing.vm_types>, vm) => {
      const family = vm.machine_family;
      if (!acc[family]) acc[family] = [];
      acc[family].push(vm);
      return acc;
    }, {});
  }, [pricing]);

  // Get available regions from pricing data
  const regions = useMemo(() => {
    if (!pricing?.vm_types) return ['us-central1', 'us-east1', 'us-west1', 'europe-west1', 'asia-east1'];
    
    const regionSet = new Set(pricing.vm_types.map((vm) => vm.region));
    return Array.from(regionSet).sort((a, b) => String(a).localeCompare(String(b)));
  }, [pricing]);

  const updateConfig = (updates: Partial<ComputeConfig>) => {
    setConfig(prev => ({ ...prev, ...updates }));
  };

  if (isLoading && !pricing) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-xl p-6 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
        <span className="ml-3 text-gray-600">Loading pricing data...</span>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
      {/* Header with Total Cost */}
      <div className="p-6 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900 dark:text-white">
            Compute Engine Configuration
          </h3>
          <div className="text-right">
            <div className="text-2xl font-bold text-purple-600">
              ${totalCost.toLocaleString('en-US', { minimumFractionDigits: 2 })}/mo
            </div>
            <div className="text-sm text-gray-500">
              ${(totalCost / config.hours_per_month).toFixed(4)}/hr
            </div>
          </div>
        </div>
      </div>

      {/* Configuration Form */}
      <div className="p-6 space-y-6">
        {/* Region Selection */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Region
          </label>
          <select
            value={config.region}
            onChange={(e) => updateConfig({ region: e.target.value })}
            className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 dark:bg-gray-700 dark:text-white"
          >
            {regions.map((region: string) => (
              <option key={region} value={region}>{region}</option>
            ))}
          </select>
        </div>

        {/* Instance Count */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Number of Instances
          </label>
          <input
            type="number"
            min="1"
            value={config.instance_count}
            onChange={(e) => updateConfig({ instance_count: Number.parseInt(e.target.value) || 1 })}
            className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 dark:bg-gray-700 dark:text-white"
          />
        </div>

        {/* Machine Family Selection */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Machine Family
          </label>
          <select
            value={config.machine_family}
            onChange={(e) => {
              const family = e.target.value;
              const firstMachine = machineTypesByFamily[family]?.[0];
              updateConfig({ 
                machine_family: family,
                machine_type: firstMachine?.machine_type || 'custom'
              });
            }}
            className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 dark:bg-gray-700 dark:text-white"
          >
            {Object.keys(machineTypesByFamily).length > 0 ? (
              Object.keys(machineTypesByFamily).map((family) => (
                <option key={family} value={family}>
                  {family.toUpperCase()} - {getFamilyDescription(family)}
                </option>
              ))
            ) : (
              <>
                <option value="e2">E2 - Cost-optimized</option>
                <option value="n2">N2 - Balanced</option>
                <option value="n4">N4 - Latest generation</option>
                <option value="c2">C2 - Compute-optimized</option>
                <option value="m2">M2 - Memory-optimized</option>
              </>
            )}
          </select>
        </div>

        {/* Machine Type Selection */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Machine Type
          </label>
          <select
            value={config.machine_type}
            onChange={(e) => updateConfig({ machine_type: e.target.value })}
            className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 dark:bg-gray-700 dark:text-white"
          >
            <option value="custom">Custom Machine Type</option>
            {machineTypesByFamily[config.machine_family]?.map((vm) => (
              <option key={vm.machine_type} value={vm.machine_type}>
                {vm.machine_type} ({vm.vcpus} vCPU, {vm.memory_gb} GB) - ${vm.price_per_hour}/hr
              </option>
            ))}
          </select>
        </div>

        {/* Custom Machine Type Options */}
        {config.machine_type === 'custom' && (
          <div className="grid grid-cols-2 gap-4 p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                vCPUs
              </label>
              <input
                type="number"
                min="1"
                value={config.custom_vcpus}
                onChange={(e) => updateConfig({ custom_vcpus: Number.parseInt(e.target.value) || 1 })}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Memory (GB)
              </label>
              <input
                type="number"
                min="1"
                value={config.custom_memory_gb}
                onChange={(e) => updateConfig({ custom_memory_gb: Number.parseInt(e.target.value) || 1 })}
                className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
              />
            </div>
          </div>
        )}

        {/* Provisioning Model */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Provisioning Model
          </label>
          <div className="flex space-x-4">
            {(['on-demand', 'spot', 'preemptible'] as const).map((model) => (
              <label key={model} className="flex items-center">
                <input
                  type="radio"
                  name="provisioning"
                  value={model}
                  checked={config.provisioning_model === model}
                  onChange={(e) => updateConfig({ 
                    provisioning_model: e.target.value as typeof model,
                    committed_use: model === 'on-demand' ? config.committed_use : 'none'
                  })}
                  className="mr-2"
                />
                <span className="capitalize text-gray-700 dark:text-gray-300">{model.replace('-', ' ')}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Committed Use Discount (only for on-demand) */}
        {config.provisioning_model === 'on-demand' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Committed Use Discount
            </label>
            <select
              value={config.committed_use}
              onChange={(e) => updateConfig({ committed_use: e.target.value as 'none' | '1-year' | '3-year' })}
              className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 dark:bg-gray-700 dark:text-white"
            >
              <option value="none">No commitment (Sustained Use Discount applied)</option>
              <option value="1-year">1 Year Commitment (~37% discount)</option>
              <option value="3-year">3 Year Commitment (~55% discount)</option>
            </select>
          </div>
        )}

        {/* Boot Disk */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Boot Disk Type
            </label>
            <select
              value={config.boot_disk_type}
              onChange={(e) => updateConfig({ boot_disk_type: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-purple-500 dark:bg-gray-700 dark:text-white"
            >
              {pricing?.disk_types && pricing.disk_types.length > 0 ? (
                pricing.disk_types.map((disk) => (
                  <option key={disk.disk_type} value={disk.disk_type}>
                    {disk.disk_type} - ${disk.price_per_gb_month}/GB/mo
                  </option>
                ))
              ) : (
                <>
                  <option value="pd-standard">pd-standard</option>
                  <option value="pd-balanced">pd-balanced</option>
                  <option value="pd-ssd">pd-ssd</option>
                  <option value="pd-extreme">pd-extreme</option>
                </>
              )}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Disk Size (GB)
            </label>
            <input
              type="number"
              min="10"
              value={config.boot_disk_size_gb}
              onChange={(e) => updateConfig({ boot_disk_size_gb: Number.parseInt(e.target.value) || 10 })}
              className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
            />
          </div>
        </div>

        {/* GPU Configuration */}
        <div className="border-t border-gray-200 dark:border-gray-700 pt-4">
          <label className="flex items-center mb-4">
            <input
              type="checkbox"
              checked={config.gpu_enabled}
              onChange={(e) => updateConfig({ gpu_enabled: e.target.checked })}
              className="mr-2 rounded"
            />
            <span className="font-medium text-gray-700 dark:text-gray-300">Add GPU</span>
          </label>
          
          {config.gpu_enabled && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  GPU Type
                </label>
                <select
                  value={config.gpu_type}
                  onChange={(e) => updateConfig({ gpu_type: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                >
                  {pricing?.gpu_types && pricing.gpu_types.length > 0 ? (
                    pricing.gpu_types.map((gpu) => (
                      <option key={gpu.gpu_type} value={gpu.gpu_type}>
                        {gpu.gpu_type} ({gpu.gpu_memory}) - ${gpu.price_per_hour}/hr
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="NVIDIA_T4">NVIDIA T4 (16 GB)</option>
                      <option value="NVIDIA_L4">NVIDIA L4 (24 GB)</option>
                      <option value="NVIDIA_A100">NVIDIA A100 (40 GB)</option>
                      <option value="NVIDIA_A100_80GB">NVIDIA A100 (80 GB)</option>
                      <option value="NVIDIA_H100">NVIDIA H100 (80 GB)</option>
                    </>
                  )}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Number of GPUs
                </label>
                <select
                  value={config.gpu_count}
                  onChange={(e) => updateConfig({ gpu_count: Number.parseInt(e.target.value) })}
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                >
                  {[1, 2, 4, 8].map((count) => (
                    <option key={count} value={count}>{count}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Usage Hours */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Hours per Month
          </label>
          <input
            type="number"
            min="1"
            max="730"
            value={config.hours_per_month}
            onChange={(e) => updateConfig({ hours_per_month: Number.parseInt(e.target.value) || 730 })}
            className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
          />
          <p className="text-xs text-gray-500 mt-1">730 hours = 24/7 usage for a month</p>
        </div>
      </div>

      {/* Cost Breakdown Section */}
      <div className="border-t border-gray-200 dark:border-gray-700">
        <button
          onClick={() => setShowBreakdown(!showBreakdown)}
          className="w-full p-4 flex items-center justify-between text-left hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
        >
          <span className="font-medium text-gray-900 dark:text-white">📊 View Cost Breakdown</span>
          <span className={`transform transition-transform ${showBreakdown ? 'rotate-180' : ''}`}>▼</span>
        </button>
        
        {showBreakdown && (
          <div className="p-4 pt-0 space-y-3">
            {breakdown.map((item, index) => (
              <div key={index} className="flex justify-between py-2 border-b border-gray-100 dark:border-gray-700 last:border-0">
                <div>
                  <div className="font-medium text-gray-900 dark:text-white">{item.label}</div>
                  {item.details && <div className="text-sm text-gray-500">{item.details}</div>}
                  <div className="text-sm text-gray-500">
                    {item.quantity} {item.unit} × ${item.unit_price.toFixed(4)}/{item.unit}
                  </div>
                </div>
                <div className="font-semibold text-gray-900 dark:text-white">
                  ${item.subtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
              </div>
            ))}
            
            <div className="flex justify-between pt-3 border-t-2 border-gray-200 dark:border-gray-600">
              <span className="font-bold text-gray-900 dark:text-white">Total Monthly Cost</span>
              <span className="text-xl font-bold text-purple-600">
                ${totalCost.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>
            
            <div className="text-xs text-gray-400">
              Pricing as of: {pricingDate ? new Date(pricingDate).toLocaleDateString() : 'N/A'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// Helper function
function getFamilyDescription(family: string): string {
  const descriptions: Record<string, string> = {
    'e2': 'Cost-optimized',
    'n2': 'Balanced',
    'n4': 'Latest generation balanced',
    'c2': 'Compute-optimized',
    'c4': 'Latest compute-optimized',
    'm2': 'Memory-optimized',
    'm3': 'Latest memory-optimized',
    'a2': 'Accelerator-optimized',
    't2d': 'Scale-out optimized'
  };
  return descriptions[family] || 'General purpose';
}

export default ComputeEngineCalculator;
