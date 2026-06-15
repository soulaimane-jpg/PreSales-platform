"use client";
import { useState, useEffect } from "react";
import Image from "next/image";
import GCPComputeCalculator from "./GCPComputeCalculator";
import GCPCloudStorageCalculator from "./GCPCloudStorageCalculator";
import CloudArmorCalculator from "./CloudArmorCalculator";

interface ServiceItem {
  id: number;
  title: string;
  description: string;
  icon: string;
  category: string;
  cloudProvider: string;
  quantity: number;
  usage: string;
  region: string;
  estimatedCost: number;
}

interface GCPComputeConfig {
  specifyUsageTime: boolean;
  numberOfInstances: number;
  totalUsageTime: number;
  operatingSystem: string;
  provisioningModel: string;
  machineFamily: string;
  machineSeries: string;
  machineType: string;
  vCPUs: number;
  memory: number;
  bootDiskType: string;
  bootDiskSize: number;
  addGPUs: boolean;
  region: string;
  committedUseDiscount: string;
}

interface EstimationPopupProps {
  isOpen: boolean;
  onClose: () => void;
  selectedProduct?: {
    id: number;
    title: string;
    description: string;
    icon: string;
    category: string;
    cloudProvider: string;
  };
  cartItems: ServiceItem[];
  onAddToCart: (item: ServiceItem) => void;
  onRemoveFromCart: (id: number) => void;
  onUpdateCartItem: (id: number, updates: Partial<ServiceItem>) => void;
  onClearSelectedProduct: () => void;
  onSelectProduct?: (product: any) => void;
}

const EstimationPopup = ({ 
  isOpen, 
  onClose, 
  selectedProduct, 
  cartItems, 
  onAddToCart, 
  onRemoveFromCart,
  onUpdateCartItem: _onUpdateCartItem,
  onClearSelectedProduct,
  onSelectProduct
}: EstimationPopupProps) => {
  const [quantity, setQuantity] = useState(1);
  const [usage, setUsage] = useState("low");
  const [region, setRegion] = useState("us-central1");
  const [collapsedProviders, setCollapsedProviders] = useState<Record<string, boolean>>({});
  const [calculatedCost, setCalculatedCost] = useState<number | null>(null);
  
  // GCP Compute Engine Configuration
  const [gcpConfig, _setGcpConfig] = useState<GCPComputeConfig>({
    specifyUsageTime: false,
    numberOfInstances: 1,
    totalUsageTime: 730,
    operatingSystem: "Free: Debian, CentOS, CoreOS, Ubuntu or BYOL",
    provisioningModel: "Regular",
    machineFamily: "General Purpose",
    machineSeries: "N4",
    machineType: "n4-standard-2",
    vCPUs: 2,
    memory: 8,
    bootDiskType: "Hyperdisk Balanced",
    bootDiskSize: 10,
    addGPUs: false,
    region: "Iowa (us-central1)",
    committedUseDiscount: "None"
  });

  useEffect(() => {
    if (isOpen && selectedProduct) {
      setQuantity(1);
      setUsage("low");
      setRegion("us-central1");
      setCalculatedCost(null); // Reset calculated cost when product changes
    }
  }, [isOpen, selectedProduct]);

  // Handle Escape key press and body scroll lock
  useEffect(() => {
    if (!isOpen) return;

    // Handle Escape key press
    const handleEscapeKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    // Listen for Escape key
    window.addEventListener('keydown', handleEscapeKey);

    // Lock body scroll when popup is open
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', handleEscapeKey);
      // Restore body scroll when popup closes
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onClose]);

  const calculateEstimate = () => {
    // If calculator components have set their own cost, use that
    if (calculatedCost !== null && (selectedProduct?.title === "Compute Engine" || selectedProduct?.title === "Cloud Storage" || selectedProduct?.title === "Cloud Armor")) {
      return calculatedCost.toFixed(2);
    }

    // If it's a GCP Compute Engine product, use the detailed calculator
    if (selectedProduct?.title === "Compute Engine") {
      return calculateGCPComputeEstimate();
    }

    const basePrices = {
      "Compute Engine": 0.05,
      "Cloud Storage": 0.02,
      "Cloud SQL": 0.10,
      "Kubernetes Engine": 0.15,
      "Cloud Functions": 0.04,
      "BigQuery": 0.08,
      "Cloud Vision API": 0.12,
      "Cloud Translation API": 0.06,
      "Cloud Monitoring": 0.03
    };

    const usageMultipliers = {
      low: 1,
      medium: 2,
      high: 4
    };

    const basePrice = basePrices[selectedProduct?.title as keyof typeof basePrices] || 0.05;
    const multiplier = usageMultipliers[usage as keyof typeof usageMultipliers];

    return (basePrice * quantity * multiplier * 730).toFixed(2);
  };

  const calculateGCPComputeEstimate = () => {
    // GCP Compute Engine pricing (approximate rates per hour)
    const machineTypePricing = {
      "n4-standard-1": { vCPU: 0.031611, memory: 0.004237 },
      "n4-standard-2": { vCPU: 0.031611, memory: 0.004237 },
      "n4-standard-4": { vCPU: 0.031611, memory: 0.004237 },
      "n4-standard-8": { vCPU: 0.031611, memory: 0.004237 },
      "n4-standard-16": { vCPU: 0.031611, memory: 0.004237 },
      "n4-standard-32": { vCPU: 0.031611, memory: 0.004237 },
      "n4-standard-64": { vCPU: 0.031611, memory: 0.004237 },
      "n4-standard-96": { vCPU: 0.031611, memory: 0.004237 }
    };

    const diskPricing = {
      "Hyperdisk Balanced": 0.04, // per GB per month
      "Standard Persistent Disk": 0.04,
      "SSD Persistent Disk": 0.17,
      "Extreme Persistent Disk": 0.20
    };

    const pricing = machineTypePricing[gcpConfig.machineType as keyof typeof machineTypePricing] || machineTypePricing["n4-standard-2"];
    const diskPrice = diskPricing[gcpConfig.bootDiskType as keyof typeof diskPricing] || diskPricing["Hyperdisk Balanced"];

    // Calculate compute cost
    const computeCostPerHour = (pricing.vCPU * gcpConfig.vCPUs) + (pricing.memory * gcpConfig.memory);

    // Calculate total usage hours
    const totalHours = gcpConfig.specifyUsageTime ? gcpConfig.totalUsageTime : 730;

    // Calculate disk cost
    const diskCost = (diskPrice * gcpConfig.bootDiskSize * gcpConfig.numberOfInstances);

    // Calculate total monthly cost
    const totalCost = (computeCostPerHour * gcpConfig.numberOfInstances * totalHours) + diskCost;

    return totalCost.toFixed(2);
  };

  const handleAddToCart = () => {
    if (selectedProduct) {
      const newItem: ServiceItem = {
        id: selectedProduct.id,
        title: selectedProduct.title,
        description: selectedProduct.description,
        icon: selectedProduct.icon,
        category: selectedProduct.category,
        cloudProvider: selectedProduct.cloudProvider,
        quantity,
        usage,
        region,
        estimatedCost: Number.parseFloat(calculateEstimate())
      };
      onAddToCart(newItem);
      onClearSelectedProduct();
    }
  };

  const toggleProvider = (provider: string) => {
    setCollapsedProviders(prev => ({
      ...prev,
      [provider]: !prev[provider]
    }));
  };

  const totalCost = cartItems.reduce((sum, item) => sum + item.estimatedCost, 0);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4"
      style={{
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        backdropFilter: 'none',
        WebkitBackdropFilter: 'none',
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
      }}
      onClick={onClose}
      onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") onClose(); }}
    >
      <div
        className="relative w-full max-w-7xl h-[85vh] max-h-[800px] rounded-xl shadow-2xl border border-[#e5e7eb] flex flex-col overflow-hidden bg-white"
        style={{
          zIndex: 10000,
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-6 right-6 z-10 rounded-full bg-white p-3 text-[#6b7a99] hover:text-red-500 hover:bg-[#f8f9fa] border border-[#e5e7eb] transition-all duration-150 hover:scale-110"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <div className="flex h-full">
          {/* Left Sidebar - Services List */}
          <div className="w-full md:w-1/3 lg:w-1/4 bg-[#f8f9fa] border-r border-[#e5e7eb] flex flex-col">
            {/* Cost Estimation Header */}
            <div className="p-6 border-b border-[#e5e7eb] bg-white">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center space-x-2">
                  <div className="w-10 h-10 rounded-lg bg-[#1e2a4a] flex items-center justify-center">
                    <span className="text-white text-lg">💰</span>
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-[#1e2a4a]">
                      Cost Estimation
                    </h2>
                    <p className="text-sm text-[#6b7a99]">
                      Compare cloud providers
                    </p>
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold text-[#1e2a4a]">
                  ${totalCost.toFixed(2)}
                </div>
                <div className="text-sm text-[#6b7a99]">Monthly Total</div>
              </div>
            </div>

            {/* Cloud Provider Cost Comparison */}
            <div className="flex-1 overflow-y-auto p-4 pb-0">
              {cartItems.length === 0 ? (
                <div className="text-center py-8">
                  <div className="w-16 h-16 mx-auto mb-4 rounded-xl bg-[#f8f9fa] flex items-center justify-center">
                    <span className="text-2xl">📊</span>
                  </div>
                  <h3 className="text-lg font-bold text-[#1e2a4a] mb-2">
                    Cost Comparison
                  </h3>
                  <p className="text-sm text-[#6b7a99]">
                    Add services to compare costs across cloud providers
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {(() => {
                    const groupedItems = cartItems.reduce((acc, item) => {
                      const provider = item.cloudProvider || 'GCP';
                      if (!acc[provider]) {
                        acc[provider] = [];
                      }
                      acc[provider].push(item);
                      return acc;
                    }, {} as Record<string, ServiceItem[]>);

                    const providerColors = {
                      'AWS': 'bg-[#1e2a4a]',
                      'Azure': 'bg-[#1e2a4a]',
                      'GCP': 'bg-[#1e2a4a]'
                    };

                    const providerIcons = {
                      'AWS': '☁️',
                      'Azure': '☁️', 
                      'GCP': '☁️'
                    };

                    return Object.entries(groupedItems).map(([provider, items]) => {
                      const providerTotal = items.reduce((sum, item) => sum + item.estimatedCost, 0);

                      return (
                        <div key={provider} className="space-y-2">
                          {/* Provider Header */}
                          <div 
                            className="flex items-center justify-between p-4 rounded-lg bg-white border border-[#e5e7eb] cursor-pointer hover:bg-[#f8f9fa] transition-all duration-150"
                            role="button"
                            tabIndex={0}
                            aria-expanded={!collapsedProviders[provider]}
                            onClick={() => toggleProvider(provider)}
                            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleProvider(provider); } }}
                          >
                            <div className="flex items-center space-x-3">
                              <div className={`w-12 h-12 rounded-lg ${providerColors[provider as keyof typeof providerColors]} flex items-center justify-center text-white text-lg`}>
                                {providerIcons[provider as keyof typeof providerIcons]}
                              </div>
                              <div>
                                <h3 className="text-lg font-bold text-[#1e2a4a]">
                                  {provider}
                                </h3>
                                <p className="text-sm text-[#6b7a99]">
                                  {items.length} service{items.length !== 1 ? 's' : ''}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center space-x-3">
                              <div className="text-right">
                                <div className="text-xl font-bold text-[#1e2a4a]">
                                  ${providerTotal.toFixed(2)}
                                </div>
                                <div className="text-sm text-[#6b7a99]">Monthly</div>
                              </div>
                              <div className="w-5 h-5 text-gray-500 transition-transform duration-100"
                                   style={{ transform: collapsedProviders[provider] ? 'rotate(-90deg)' : 'rotate(0deg)' }}>
                                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                </svg>
                              </div>
                            </div>
                          </div>

                          {/* Provider Services */}
                          <div 
                            className={`space-y-2 ml-4 transition-all duration-150 overflow-hidden ${
                              collapsedProviders[provider] ? 'max-h-0 opacity-0' : 'max-h-[1000px] opacity-100'
                            }`}
                          >
                            {items.map((item, index) => (
                              <div
                                key={`${provider}-${index}`}
                                role="button"
                                tabIndex={0}
                                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } }}
                                className="group p-3 rounded-lg border border-gray-200/50 bg-white/80 dark:border-gray-600/50 dark:bg-gray-800/80 shadow-sm hover:shadow-lg hover:scale-[1.02] transition-all duration-150 cursor-pointer"
                                onClick={() => {
                                  if (onSelectProduct) {
                                    onSelectProduct({
                                      id: item.id,
                                      title: item.title,
                                      description: item.description,
                                      icon: item.icon,
                                      category: item.category,
                                      cloudProvider: item.cloudProvider
                                    });
                                  }
                                }}
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center space-x-3">
                                    <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center shadow-md p-1.5">
                                      <Image
                                        src={item.icon}
                                        alt={item.title}
                                        width={32}
                                        height={32}
                                        className="object-contain"
                                      />
                                    </div>
                                    <div className="text-left min-w-0 flex-1">
                                      <h4 className="font-medium text-gray-900 dark:text-white text-sm truncate">
                                        {item.title}
                                      </h4>
                                      <p className="text-sm text-green-600 dark:text-green-400 font-bold">
                                        ${item.estimatedCost.toFixed(2)}/mo
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex items-center space-x-1">
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onRemoveFromCart(item.id);
                                      }}
                                      className="w-6 h-6 rounded-full bg-red-500 hover:bg-red-600 flex items-center justify-center text-white transition-colors duration-100 opacity-0 group-hover:opacity-100"
                                    >
                                      <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                        <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                      </svg>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </div>

            {/* Compact Modern Cost Summary */}
            {cartItems.length > 0 && (
              <div className="mt-auto p-3 border-t border-gray-200/30 dark:border-gray-700/30 bg-gradient-to-br from-slate-50 via-white to-indigo-50/30 dark:from-slate-900/90 dark:via-gray-800/90 dark:to-indigo-900/20 shadow-lg">
                <div className="space-y-2">
                  {(() => {
                    const groupedItems = cartItems.reduce((acc, item) => {
                      const provider = item.cloudProvider || 'GCP';
                      if (!acc[provider]) {
                        acc[provider] = [];
                      }
                      acc[provider].push(item);
                      return acc;
                    }, {} as Record<string, ServiceItem[]>);

                    const providerStyles = {
                      'AWS': {
                        gradient: 'bg-gradient-to-r from-orange-500 to-red-500',
                        shadow: 'shadow-orange-500/20'
                      },
                      'Azure': {
                        gradient: 'bg-gradient-to-r from-blue-500 to-indigo-500',
                        shadow: 'shadow-blue-500/20'
                      },
                      'GCP': {
                        gradient: 'bg-gradient-to-r from-green-500 to-emerald-500',
                        shadow: 'shadow-green-500/20'
                      }
                    };

                    return Object.entries(groupedItems).map(([provider, items]) => {
                      const monthlyTotal = items.reduce((sum, item) => sum + item.estimatedCost, 0);
                      const yearlyTotal = monthlyTotal * 12;
                      const style = providerStyles[provider as keyof typeof providerStyles];

                      return (
                        <div key={provider}>
                          <div className={`${style.gradient} ${style.shadow} rounded-lg p-2 shadow-md hover:shadow-lg transition-all duration-100 hover:scale-[1.01] border border-white/20`}>
                            <div className="flex items-center justify-between">
                              <div className="flex items-center space-x-2">
                                <div className="w-6 h-6 rounded bg-white/20 flex items-center justify-center">
                                  <span className="text-white text-xs font-bold">{provider.charAt(0)}</span>
                                </div>
                                <span className="font-bold text-sm text-white">
                                  {provider}
                                </span>
                              </div>
                              <div className="flex items-center space-x-3 text-xs">
                                <span className="text-white/90">
                                  <span className="text-white/70">M:</span> ${monthlyTotal.toFixed(2)}
                                </span>
                                <span className="text-white/90">
                                  <span className="text-white/70">Y:</span> ${yearlyTotal.toFixed(2)}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            )}
          </div>

          {/* Right Side - Service Configuration */}
          <div className="flex-1 p-6 overflow-y-auto bg-gradient-to-br from-gray-50 via-white to-blue-50/30 dark:from-gray-900 dark:via-gray-800 dark:to-gray-900">
            {selectedProduct ? (
              <div>
                {/* Service Header */}
                <div className="mb-6">
                  <div className="flex items-center space-x-4 mb-4">
                    <div className="w-16 h-16 rounded-xl bg-white flex items-center justify-center shadow-lg p-2">
                      <Image
                        src={selectedProduct.icon}
                        alt={selectedProduct.title}
                        width={48}
                        height={48}
                        className="object-contain"
                      />
                    </div>
                    <div>
                      <h2 className="text-3xl font-bold text-gray-900 dark:text-white">
                        {selectedProduct.title}
                      </h2>
                      <p className="text-gray-600 dark:text-gray-400 text-lg">
                        {selectedProduct.description}
                      </p>
                    </div>
                  </div>
                  <div className="sticky top-0 z-20 bg-gradient-to-r from-blue-100 to-purple-100 dark:from-blue-900/20 dark:to-purple-900/20 rounded-xl p-4 border border-blue-200/50 dark:border-blue-800/30 shadow-lg">
                    <div className="text-center">
                      <div className="text-3xl font-bold text-blue-600 dark:text-blue-400">
                        ${calculateEstimate()}
                      </div>
                      <div className="text-sm text-gray-600 dark:text-gray-400">per month</div>
                    </div>
                  </div>
                </div>

                {/* Configuration Form */}
                {selectedProduct?.title === "Compute Engine" ? (
                  <GCPComputeCalculator onCalculate={(cost) => setCalculatedCost(cost)} />
                ) : selectedProduct?.title === "Cloud Storage" ? (
                  <GCPCloudStorageCalculator onCalculate={(cost) => setCalculatedCost(cost)} />
                ) : selectedProduct?.title === "Cloud Armor" ? (
                  <CloudArmorCalculator onCalculate={(cost) => setCalculatedCost(cost)} />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                    <div className="bg-white/80 dark:bg-gray-800/80 rounded-xl p-6 shadow-lg border border-gray-200/50 dark:border-gray-700/50 hover:shadow-xl transition-all duration-150">
                      <label className="block text-base font-bold text-gray-700 dark:text-gray-300 mb-3">
                        Quantity
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={quantity}
                        onChange={(e) => setQuantity(Number.parseInt(e.target.value) || 1)}
                        className="w-full rounded-xl border-2 border-gray-200 bg-gray-50 px-4 py-4 focus:border-blue-500 focus:outline-none focus:bg-white dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:focus:bg-gray-600 transition-all duration-150 text-lg font-medium"
                      />
                    </div>

                    <div className="bg-white/80 dark:bg-gray-800/80 rounded-xl p-6 shadow-lg border border-gray-200/50 dark:border-gray-700/50 hover:shadow-xl transition-all duration-150">
                      <label className="block text-base font-bold text-gray-700 dark:text-gray-300 mb-3">
                        Usage Level
                      </label>
                      <select
                        value={usage}
                        onChange={(e) => setUsage(e.target.value)}
                        className="w-full rounded-xl border-2 border-gray-200 bg-gray-50 px-4 py-4 focus:border-blue-500 focus:outline-none focus:bg-white dark:border-gray-600 dark:bg-gray-700 dark:text-white dark:focus:bg-gray-600 transition-all duration-150 text-lg font-medium"
                      >
                        <option value="low">Low Usage</option>
                        <option value="medium">Medium Usage</option>
                        <option value="high">High Usage</option>
                      </select>
                    </div>
                  </div>
                )}

                {/* Add to Cart Button */}
                <button
                  onClick={handleAddToCart}
                  className="w-full bg-[#1e2a4a] hover:bg-[#2d3a5a] text-white font-bold py-5 px-8 rounded-lg transition-all duration-150 text-lg"
                >
                  Add to Estimation Cart
                </button>
              </div>
            ) : (
              <div className="py-8">
                <div className="text-center">
                  <div className="w-20 h-20 mx-auto mb-4 rounded-xl bg-[#f8f9fa] flex items-center justify-center">
                    <span className="text-3xl">☁️</span>
                  </div>
                  <h3 className="text-xl font-bold text-[#1e2a4a] mb-2">
                    Select a Cloud Service
                  </h3>
                  <p className="text-[#6b7a99] text-sm">
                    Choose a service from the left panel to configure and estimate costs
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default EstimationPopup;