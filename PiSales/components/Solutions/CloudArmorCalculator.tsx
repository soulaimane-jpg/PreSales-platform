"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { Info } from 'lucide-react';

interface CloudArmorCalculatorProps {
  onCalculate: (cost: number) => void;
}

type ServiceTier = 'standard' | 'enterprise';
type PricingModel = 'paygo' | 'annual';

interface CloudArmorConfig {
  tier: ServiceTier;
  pricingModel: PricingModel;
  // Standard tier
  requestsGlobalMillions: number;
  requestsRegionalMillions: number;
  numPolicies: number;
  numRules: number;
  // Enterprise tier
  numProtectedResources: number;
  cloudLoadBalancingGib: number;
  cloudCdnGib: number;
  networkLoadBalancerGib: number;
}

const CloudArmorCalculator: React.FC<CloudArmorCalculatorProps> = ({ onCalculate }) => {
  const [config, setConfig] = useState<CloudArmorConfig>({
    tier: 'standard',
    pricingModel: 'paygo',
    requestsGlobalMillions: 10,
    requestsRegionalMillions: 0,
    numPolicies: 5,
    numRules: 10,
    numProtectedResources: 2,
    cloudLoadBalancingGib: 0,
    cloudCdnGib: 0,
    networkLoadBalancerGib: 0,
  });

  const [loading, setLoading] = useState(true);

  const calculateCost = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch('/api/calculator/calculate/cloud-armor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tier: config.tier,
          pricing_model: config.pricingModel,
          requests_global_millions: config.requestsGlobalMillions,
          requests_regional_millions: config.requestsRegionalMillions,
          num_policies: config.numPolicies,
          num_rules: config.numRules,
          num_protected_resources: config.numProtectedResources,
          cloud_load_balancing_gib: config.cloudLoadBalancingGib,
          cloud_cdn_gib: config.cloudCdnGib,
          network_load_balancer_gib: config.networkLoadBalancerGib,
        }),
      });

      const data = await response.json();
      onCalculate(data.success ? data.monthly_cost : 0);
    } catch (err) {
      console.error('Cloud Armor calculation error:', err);
      onCalculate(0);
    } finally {
      setLoading(false);
    }
  }, [config, onCalculate]);

  // Calculate cost from database via API - NO hardcoded prices
  useEffect(() => {
    const debounce = setTimeout(() => {
      calculateCost();
    }, 300);
    return () => clearTimeout(debounce);
  }, [calculateCost]);

  const handleIncrement = (field: keyof CloudArmorConfig, step: number = 1) => {
    setConfig(prev => ({
      ...prev,
      [field]: Math.max(0, (prev[field] as number) + step)
    }));
  };

  const handleDecrement = (field: keyof CloudArmorConfig, step: number = 1, min: number = 0) => {
    setConfig(prev => ({
      ...prev,
      [field]: Math.max(min, (prev[field] as number) - step)
    }));
  };

  const handleInputChange = (field: keyof CloudArmorConfig, value: number, min: number = 0) => {
    setConfig(prev => ({
      ...prev,
      [field]: Math.max(min, value)
    }));
  };

  return (
    <div className="space-y-6">
      {/* Service Tier Selection */}
      <div className="bg-white rounded-xl p-5 border-2 border-blue-500 shadow-sm">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Service tier<span className="text-red-500">*</span>
        </label>
        <div className="relative">
          <select
            value={config.tier}
            onChange={(e) => setConfig(prev => ({ ...prev, tier: e.target.value as ServiceTier }))}
            className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 pr-10 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition-all text-gray-900"
          >
            <option value="standard">Standard</option>
            <option value="enterprise">Cloud Armor Enterprise</option>
          </select>
          <Info className="absolute right-10 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
        </div>
      </div>

      {/* Enterprise Pricing Model */}
      {config.tier === 'enterprise' && (
        <div className="bg-white rounded-xl p-5 border-2 border-blue-500 shadow-sm">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Pricing model<span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <select
              value={config.pricingModel}
              onChange={(e) => setConfig(prev => ({ ...prev, pricingModel: e.target.value as PricingModel }))}
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 pr-10 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none transition-all text-gray-900"
            >
              <option value="paygo">Pay-as-you-go</option>
              <option value="annual">Annual</option>
            </select>
            <Info className="absolute right-10 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          </div>
        </div>
      )}

      {/* Standard Tier Inputs */}
      {config.tier === 'standard' && (
        <div className="space-y-4">
          {/* Global Requests */}
          <div className="flex items-center justify-between py-3">
            <div className="flex items-center gap-2">
              <span className="text-gray-700">Number of requests (globally-scoped)</span>
              <Info className="w-4 h-4 text-gray-400" />
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleDecrement('requestsGlobalMillions')}
                className="w-10 h-10 rounded-lg border border-gray-300 bg-gray-50 hover:bg-gray-100 flex items-center justify-center text-gray-600 font-bold"
              >
                −
              </button>
              <input
                type="number"
                value={config.requestsGlobalMillions}
                onChange={(e) => handleInputChange('requestsGlobalMillions', Number.parseInt(e.target.value) || 0)}
                className="w-24 h-10 rounded-lg border border-gray-300 text-center focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none"
              />
              <button
                onClick={() => handleIncrement('requestsGlobalMillions')}
                className="w-10 h-10 rounded-lg bg-blue-500 hover:bg-blue-600 flex items-center justify-center text-white font-bold"
              >
                +
              </button>
              <span className="text-gray-500 ml-2 w-16">Million</span>
            </div>
          </div>

          {/* Regional Requests */}
          <div className="flex items-center justify-between py-3">
            <div className="flex items-center gap-2">
              <span className="text-gray-700">Number of requests (regionally-scoped)</span>
              <Info className="w-4 h-4 text-gray-400" />
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleDecrement('requestsRegionalMillions')}
                className="w-10 h-10 rounded-lg border border-gray-300 bg-gray-50 hover:bg-gray-100 flex items-center justify-center text-gray-600 font-bold"
              >
                −
              </button>
              <input
                type="number"
                value={config.requestsRegionalMillions}
                onChange={(e) => handleInputChange('requestsRegionalMillions', Number.parseInt(e.target.value) || 0)}
                className="w-24 h-10 rounded-lg border border-gray-300 text-center focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none"
              />
              <button
                onClick={() => handleIncrement('requestsRegionalMillions')}
                className="w-10 h-10 rounded-lg bg-blue-500 hover:bg-blue-600 flex items-center justify-center text-white font-bold"
              >
                +
              </button>
              <span className="text-gray-500 ml-2 w-16">Million</span>
            </div>
          </div>

          {/* Security Policies */}
          <div className="flex items-center justify-between py-3">
            <div className="flex items-center gap-2">
              <span className="text-gray-700">Number of security policies</span>
              <Info className="w-4 h-4 text-gray-400" />
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleDecrement('numPolicies', 1, 1)}
                className="w-10 h-10 rounded-lg border border-gray-300 bg-gray-50 hover:bg-gray-100 flex items-center justify-center text-gray-600 font-bold"
              >
                −
              </button>
              <input
                type="number"
                value={config.numPolicies}
                onChange={(e) => handleInputChange('numPolicies', Number.parseInt(e.target.value) || 1, 1)}
                className="w-24 h-10 rounded-lg border border-gray-300 text-center focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none"
              />
              <button
                onClick={() => handleIncrement('numPolicies')}
                className="w-10 h-10 rounded-lg bg-blue-500 hover:bg-blue-600 flex items-center justify-center text-white font-bold"
              >
                +
              </button>
            </div>
          </div>

          {/* Rules */}
          <div className="flex items-center justify-between py-3">
            <div className="flex items-center gap-2">
              <span className="text-gray-700">Number of rules</span>
              <Info className="w-4 h-4 text-gray-400" />
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleDecrement('numRules', 1, 1)}
                className="w-10 h-10 rounded-lg border border-gray-300 bg-gray-50 hover:bg-gray-100 flex items-center justify-center text-gray-600 font-bold"
              >
                −
              </button>
              <input
                type="number"
                value={config.numRules}
                onChange={(e) => handleInputChange('numRules', Number.parseInt(e.target.value) || 1, 1)}
                className="w-24 h-10 rounded-lg border border-gray-300 text-center focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none"
              />
              <button
                onClick={() => handleIncrement('numRules')}
                className="w-10 h-10 rounded-lg bg-blue-500 hover:bg-blue-600 flex items-center justify-center text-white font-bold"
              >
                +
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Enterprise Tier Inputs */}
      {config.tier === 'enterprise' && (
        <div className="space-y-4">
          {/* Protected Resources */}
          <div className="flex items-center justify-between py-3">
            <div className="flex items-center gap-2">
              <span className="text-gray-700">Number of protected resources</span>
              <Info className="w-4 h-4 text-gray-400" />
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleDecrement('numProtectedResources', 1, 2)}
                className="w-10 h-10 rounded-lg border border-gray-300 bg-gray-50 hover:bg-gray-100 flex items-center justify-center text-gray-600 font-bold"
              >
                −
              </button>
              <input
                type="number"
                value={config.numProtectedResources}
                onChange={(e) => handleInputChange('numProtectedResources', Number.parseInt(e.target.value) || 2, 2)}
                className="w-24 h-10 rounded-lg border border-gray-300 text-center focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none"
              />
              <button
                onClick={() => handleIncrement('numProtectedResources')}
                className="w-10 h-10 rounded-lg bg-blue-500 hover:bg-blue-600 flex items-center justify-center text-white font-bold"
              >
                +
              </button>
            </div>
          </div>

          {/* Cloud Load Balancing */}
          <div className="flex items-center justify-between py-3">
            <div className="flex items-center gap-2">
              <span className="text-gray-700">Cloud Load Balancing</span>
              <Info className="w-4 h-4 text-gray-400" />
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleDecrement('cloudLoadBalancingGib')}
                className="w-10 h-10 rounded-lg border border-gray-300 bg-gray-50 hover:bg-gray-100 flex items-center justify-center text-gray-600 font-bold"
              >
                −
              </button>
              <input
                type="number"
                value={config.cloudLoadBalancingGib}
                onChange={(e) => handleInputChange('cloudLoadBalancingGib', Number.parseInt(e.target.value) || 0)}
                className="w-24 h-10 rounded-lg border border-gray-300 text-center focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none"
              />
              <button
                onClick={() => handleIncrement('cloudLoadBalancingGib')}
                className="w-10 h-10 rounded-lg bg-blue-500 hover:bg-blue-600 flex items-center justify-center text-white font-bold"
              >
                +
              </button>
              <span className="text-gray-500 ml-2 w-12">GiB</span>
            </div>
          </div>

          {/* Cloud CDN & Media CDN */}
          <div className="flex items-center justify-between py-3">
            <div className="flex items-center gap-2">
              <span className="text-gray-700">Cloud CDN & Media CDN</span>
              <Info className="w-4 h-4 text-gray-400" />
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleDecrement('cloudCdnGib')}
                className="w-10 h-10 rounded-lg border border-gray-300 bg-gray-50 hover:bg-gray-100 flex items-center justify-center text-gray-600 font-bold"
              >
                −
              </button>
              <input
                type="number"
                value={config.cloudCdnGib}
                onChange={(e) => handleInputChange('cloudCdnGib', Number.parseInt(e.target.value) || 0)}
                className="w-24 h-10 rounded-lg border border-gray-300 text-center focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none"
              />
              <button
                onClick={() => handleIncrement('cloudCdnGib')}
                className="w-10 h-10 rounded-lg bg-blue-500 hover:bg-blue-600 flex items-center justify-center text-white font-bold"
              >
                +
              </button>
              <span className="text-gray-500 ml-2 w-12">GiB</span>
            </div>
          </div>

          {/* Network Load Balancer */}
          <div className="flex items-center justify-between py-3">
            <div className="flex items-center gap-2">
              <span className="text-gray-700">Network Load Balancer/Instance</span>
              <Info className="w-4 h-4 text-gray-400" />
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleDecrement('networkLoadBalancerGib')}
                className="w-10 h-10 rounded-lg border border-gray-300 bg-gray-50 hover:bg-gray-100 flex items-center justify-center text-gray-600 font-bold"
              >
                −
              </button>
              <input
                type="number"
                value={config.networkLoadBalancerGib}
                onChange={(e) => handleInputChange('networkLoadBalancerGib', Number.parseInt(e.target.value) || 0)}
                className="w-24 h-10 rounded-lg border border-gray-300 text-center focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none"
              />
              <button
                onClick={() => handleIncrement('networkLoadBalancerGib')}
                className="w-10 h-10 rounded-lg bg-blue-500 hover:bg-blue-600 flex items-center justify-center text-white font-bold"
              >
                +
              </button>
              <span className="text-gray-500 ml-2 w-12">GiB</span>
            </div>
          </div>
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div className="text-center text-gray-500 text-sm">Calculating...</div>
      )}
    </div>
  );
};

export default CloudArmorCalculator;
