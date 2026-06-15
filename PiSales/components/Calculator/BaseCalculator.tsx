"use client";

import React, { useState } from 'react';

// Types for all calculators
export interface CostBreakdown {
  label: string;
  quantity: number;
  unit: string;
  unit_price: number;
  subtotal: number;
  details?: string;
}

export interface CalculationResult {
  success: boolean;
  monthly_cost: number;
  hourly_cost?: number;
  breakdown: CostBreakdown[];
  pricing_date: string;
  errors?: string[];
}

interface BaseCalculatorProps {
  title: string;
  service: string;
  children: React.ReactNode;
  result: CalculationResult | null;
  isLoading?: boolean;
}

export const BaseCalculator: React.FC<BaseCalculatorProps> = ({
  title,
  service: _service,
  children,
  result,
  isLoading = false
}) => {
  const [showBreakdown, setShowBreakdown] = useState(false);

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden relative">
      {/* Header */}
      <div className="p-6 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold text-gray-900 dark:text-white">{title}</h3>
          {result && (
            <div className="text-right">
              <div className="text-2xl font-bold text-purple-600">
                ${result.monthly_cost.toLocaleString('en-US', { minimumFractionDigits: 2 })}/mo
              </div>
              {result.hourly_cost !== undefined && (
                <div className="text-sm text-gray-500">
                  ${result.hourly_cost.toFixed(4)}/hr
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Configuration Form */}
      <div className="p-6 space-y-6">
        {children}
      </div>

      {/* Cost Breakdown Section */}
      {result && result.breakdown.length > 0 && (
        <div className="border-t border-gray-200 dark:border-gray-700">
          <button
            onClick={() => setShowBreakdown(!showBreakdown)}
            className="w-full p-4 flex items-center justify-between text-left hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
          >
            <span className="font-medium text-gray-900 dark:text-white">
              📊 Cost Breakdown
            </span>
            <span className={`transform transition-transform ${showBreakdown ? 'rotate-180' : ''}`}>
              ▼
            </span>
          </button>
          
          {showBreakdown && (
            <div className="p-4 pt-0 space-y-3">
              {result.breakdown.map((item, index) => (
                <div key={index} className="flex items-start justify-between py-2 border-b border-gray-100 dark:border-gray-700 last:border-0">
                  <div className="flex-1">
                    <div className="font-medium text-gray-900 dark:text-white">
                      {item.label}
                    </div>
                    {item.details && (
                      <div className="text-sm text-gray-500 mt-1">
                        {item.details}
                      </div>
                    )}
                    <div className="text-sm text-gray-500">
                      {item.quantity} {item.unit} × ${item.unit_price.toFixed(4)}/{item.unit}
                    </div>
                  </div>
                  <div className="text-right font-semibold text-gray-900 dark:text-white">
                    ${item.subtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              ))}
              
              {/* Total */}
              <div className="flex items-center justify-between pt-3 border-t-2 border-gray-200 dark:border-gray-600">
                <span className="font-bold text-gray-900 dark:text-white">Total Monthly Cost</span>
                <span className="text-xl font-bold text-purple-600">
                  ${result.monthly_cost.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>
              
              {/* Pricing Date */}
              <div className="text-xs text-gray-400 mt-2">
                Pricing as of: {new Date(result.pricing_date).toLocaleDateString()}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Error Display */}
      {result && result.errors && result.errors.length > 0 && (
        <div className="p-4 bg-red-50 dark:bg-red-900/20 border-t border-red-200 dark:border-red-800">
          <div className="text-red-600 dark:text-red-400 text-sm">
            {result.errors.map((error, index) => (
              <div key={index}>⚠️ {error}</div>
            ))}
          </div>
        </div>
      )}
      
      {/* Loading State */}
      {isLoading && (
        <div className="absolute inset-0 bg-white/50 dark:bg-gray-800/50 flex items-center justify-center z-10">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-600"></div>
        </div>
      )}
    </div>
  );
};

// Hook for fetching pricing data
export function usePricingData<T>(service: string, region?: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    const fetchPricing = async () => {
      setLoading(true);
      try {
        const url = region 
          ? `/api/calculator/pricing/${service}?region=${region}`
          : `/api/calculator/pricing/${service}`;
        const response = await fetch(url);
        const result = await response.json();
        
        if (result.success) {
          setData(result.data);
        } else {
          setError(result.error || 'Failed to fetch pricing');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch pricing');
      } finally {
        setLoading(false);
      }
    };

    fetchPricing();
  }, [service, region]);

  return { data, loading, error };
}

// Hook for calculating costs
export function useCalculator(service: string) {
  const [result, setResult] = useState<CalculationResult | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);

  const calculate = async (config: Record<string, unknown>) => {
    setIsCalculating(true);
    try {
      const response = await fetch(`/api/calculator/calculate/${service}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      });
      const data = await response.json();
      setResult(data);
      return data;
    } catch (err) {
      const errorResult: CalculationResult = {
        success: false,
        monthly_cost: 0,
        breakdown: [],
        pricing_date: new Date().toISOString(),
        errors: [err instanceof Error ? err.message : 'Calculation failed']
      };
      setResult(errorResult);
      return errorResult;
    } finally {
      setIsCalculating(false);
    }
  };

  return { result, isCalculating, calculate };
}

// Reusable form components
export const FormSection: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="space-y-4">
    <h4 className="font-semibold text-gray-900 dark:text-white border-b border-gray-200 dark:border-gray-700 pb-2">
      {title}
    </h4>
    {children}
  </div>
);

export const FormRow: React.FC<{ label: string; children: React.ReactNode; hint?: string }> = ({ label, children, hint }) => (
  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
    <label className="sm:w-1/3 text-sm font-medium text-gray-700 dark:text-gray-300">
      {label}
      {hint && <span className="block text-xs text-gray-400 font-normal">{hint}</span>}
    </label>
    <div className="sm:w-2/3">{children}</div>
  </div>
);

export const SelectInput: React.FC<{
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
}> = ({ value, onChange, options, placeholder }) => (
  <select
    value={value}
    onChange={(e) => onChange(e.target.value)}
    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-purple-500 focus:border-transparent"
  >
    {placeholder && <option value="">{placeholder}</option>}
    {options.map((opt) => (
      <option key={opt.value} value={opt.value}>{opt.label}</option>
    ))}
  </select>
);

export const NumberInput: React.FC<{
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}> = ({ value, onChange, min = 0, max, step = 1, unit }) => (
  <div className="flex items-center gap-2">
    <input
      type="number"
      value={value}
      onChange={(e) => onChange(Number.parseFloat(e.target.value) || 0)}
      min={min}
      max={max}
      step={step}
      className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-purple-500 focus:border-transparent"
    />
    {unit && <span className="text-sm text-gray-500 dark:text-gray-400">{unit}</span>}
  </div>
);

export const ToggleInput: React.FC<{
  value: boolean;
  onChange: (value: boolean) => void;
  label?: string;
}> = ({ value, onChange, label }) => (
  <label className="flex items-center gap-2 cursor-pointer">
    <div
      role="switch"
      aria-checked={value}
      tabIndex={0}
      onClick={() => onChange(!value)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onChange(!value); } }}
      className={`relative w-11 h-6 rounded-full transition-colors ${
        value ? 'bg-purple-600' : 'bg-gray-300 dark:bg-gray-600'
      }`}
    >
      <div
        className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
          value ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </div>
    {label && <span className="text-sm text-gray-700 dark:text-gray-300">{label}</span>}
  </label>
);

export default BaseCalculator;
