"use client";
import { useState, useEffect } from "react";
import Image from "next/image";
import { X } from "lucide-react";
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

interface EstimationPanelProps {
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

const EstimationPanel = ({ 
  isOpen, 
  onClose, 
  selectedProduct, 
  cartItems, 
  onAddToCart, 
  onRemoveFromCart,
  onUpdateCartItem: _onUpdateCartItem,
  onClearSelectedProduct,
  onSelectProduct
}: EstimationPanelProps) => {
  const [quantity, setQuantity] = useState(1);
  const [usage, setUsage] = useState("low");
  const [region, setRegion] = useState("us-central1");
  const [calculatedCost, setCalculatedCost] = useState<number | null>(null);

  useEffect(() => {
    if (isOpen && selectedProduct) {
      setQuantity(1);
      setUsage("low");
      setRegion("us-central1");
      setCalculatedCost(null);
    }
  }, [isOpen, selectedProduct]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEscapeKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEscapeKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleEscapeKey);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onClose]);

  const calculateEstimate = () => {
    if (calculatedCost !== null && (selectedProduct?.title === "Compute Engine" || selectedProduct?.title === "Cloud Storage" || selectedProduct?.title === "Cloud Armor")) {
      return calculatedCost.toFixed(2);
    }
    const basePrices: Record<string, number> = {
      "Compute Engine": 0.05,
      "Cloud Storage": 0.02,
      "Cloud SQL": 0.10,
      "Kubernetes Engine": 0.15,
      "Cloud Functions": 0.04,
      "BigQuery": 0.08,
    };
    const usageMultipliers: Record<string, number> = { low: 1, medium: 2, high: 4 };
    const basePrice = basePrices[selectedProduct?.title || ''] || 0.05;
    const multiplier = usageMultipliers[usage] || 1;
    return (basePrice * quantity * multiplier * 730).toFixed(2);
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

  const totalCost = cartItems.reduce((sum, item) => sum + item.estimatedCost, 0);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9999]">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/30 transition-opacity"
        onClick={onClose}
        onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") onClose(); }}
      />

      {/* Service Configuration Panel - Slide-out from Right */}
      <div 
        className={`absolute right-0 top-0 bottom-0 w-[500px] bg-white shadow-2xl transform transition-transform duration-300 ease-out flex flex-col ${
          selectedProduct ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {selectedProduct ? (
          <>
            {/* Header */}
            <div className="p-6 border-b border-gray-200">
              <button
                onClick={onClose}
                className="absolute top-4 right-4 p-2 rounded-full hover:bg-gray-100 transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
              
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-lg bg-white shadow-md p-2 flex items-center justify-center">
                  <Image
                    src={selectedProduct.icon}
                    alt={selectedProduct.title}
                    width={32}
                    height={32}
                    className="object-contain"
                  />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900">{selectedProduct.title}</h2>
                  <p className="text-sm text-gray-500">{selectedProduct.description}</p>
                </div>
              </div>
              
              {/* Price Display */}
              <div className="mt-4 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-100">
                <div className="text-center">
                  <span className="text-3xl font-bold text-blue-600">${calculateEstimate()}</span>
                  <span className="text-gray-500 ml-1">/month</span>
                </div>
              </div>
            </div>

            {/* Configuration Form */}
            <div className="flex-1 overflow-y-auto p-6">
              {selectedProduct.title === "Compute Engine" ? (
                <GCPComputeCalculator onCalculate={(cost) => setCalculatedCost(cost)} />
              ) : selectedProduct.title === "Cloud Storage" ? (
                <GCPCloudStorageCalculator onCalculate={(cost) => setCalculatedCost(cost)} />
              ) : selectedProduct.title === "Cloud Armor" ? (
                <CloudArmorCalculator onCalculate={(cost) => setCalculatedCost(cost)} />
              ) : (
                <div className="space-y-6">
                  {/* Quantity */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Quantity</label>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setQuantity(Math.max(1, quantity - 1))}
                        className="w-10 h-10 rounded-lg border border-gray-300 bg-gray-50 hover:bg-gray-100 flex items-center justify-center text-gray-600 font-bold"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min="1"
                        value={quantity}
                        onChange={(e) => setQuantity(Number.parseInt(e.target.value) || 1)}
                        className="w-20 h-10 rounded-lg border border-gray-300 text-center focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none"
                      />
                      <button
                        onClick={() => setQuantity(quantity + 1)}
                        className="w-10 h-10 rounded-lg bg-blue-500 hover:bg-blue-600 flex items-center justify-center text-white font-bold"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Usage Level */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Usage Level</label>
                    <select
                      value={usage}
                      onChange={(e) => setUsage(e.target.value)}
                      className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none"
                    >
                      <option value="low">Low Usage</option>
                      <option value="medium">Medium Usage</option>
                      <option value="high">High Usage</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Add to Estimation Button */}
            <div className="p-6 border-t border-gray-200 bg-gray-50">
              <button
                onClick={handleAddToCart}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 px-8 rounded-lg transition-colors text-lg"
              >
                Add to Estimation
              </button>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="text-center">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-gray-100 flex items-center justify-center">
                <span className="text-2xl">☁️</span>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">Select a Service</h3>
              <p className="text-sm text-gray-500">Choose a cloud service to configure and estimate costs</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default EstimationPanel;
