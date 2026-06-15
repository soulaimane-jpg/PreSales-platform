"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { X, Sparkles, Save, ExternalLink, Loader2, DollarSign, MessageSquare, ChevronDown, ChevronUp, Link2, Settings, Maximize2, Minimize2 } from 'lucide-react';
import Image from 'next/image';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { ComputeCalculator } from '../Calculator/ComputeCalculator';
import { StorageCalculator } from '../Calculator/StorageCalculator';
import { CloudSQLCalculator } from '../Calculator/CloudSQLCalculator';
import { BigQueryCalculator } from '../Calculator/BigQueryCalculator';
import { openDianaAssistantPiP } from '@/lib/diana/documentPipAssistant';

// Direct Google Cloud Calculator URLs for each service
// These are base URLs - users configure directly in the embedded calculator
const SERVICE_CALCULATOR_URLS: Record<string, string> = {
  // Compute
  'compute_engine': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'gce': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'gke': 'https://cloud.google.com/products/calculator?hl=en&dl=CiRlNzUyMjI2Ny01ZmNjLTQxNmMtYmI5Ni01NjE0ZjE5YzA1ZDkQBhokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'kubernetes_engine': 'https://cloud.google.com/products/calculator?hl=en&dl=CiRlNzUyMjI2Ny01ZmNjLTQxNmMtYmI5Ni01NjE0ZjE5YzA1ZDkQBhokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'cloud_run': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'app_engine': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'cloud_functions': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  
  // Storage
  'cloud_storage': 'https://cloud.google.com/products/calculator?hl=en&dl=CjhDaVF5WVRNMlpqZ3daUzB4WkRCakxUUmhaR1V0T1RRd1pDMWlaREU1Tm1Sa1ptRXlNRFFRQVE9PRAJGiRBQkIzMTgxQS0yMEI0LTQ1N0ItOTQ5Mi00NzE4QzIzRTE4Njk',
  'gcs': 'https://cloud.google.com/products/calculator?hl=en&dl=CjhDaVF5WVRNMlpqZ3daUzB4WkRCakxUUmhaR1V0T1RRd1pDMWlaREU1Tm1Sa1ptRXlNRFFRQVE9PRAJGiRBQkIzMTgxQS0yMEI0LTQ1N0ItOTQ5Mi00NzE4QzIzRTE4Njk',
  'filestore': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  
  // Database
  'cloud_sql': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'cloudsql': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'spanner': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'bigtable': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'firestore': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'memorystore': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  
  // Analytics
  'bigquery': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'dataflow': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'dataproc': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'pub_sub': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'pubsub': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  
  // Networking
  'cloud_load_balancing': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'load_balancing': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'cloud_cdn': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'cloud_armor': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'cloud_vpn': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'cloud_interconnect': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  
  // AI/ML
  'document_ai': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'vertex_ai': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'cloud_vision': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'cloud_translation': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'speech_to_text': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
  'text_to_speech': 'https://cloud.google.com/products/calculator?hl=en&dl=CiQ0ZjQ2NDY0OS0xNzRjLTQ1YjgtYTI5MC1mMGI5NGNmYzZjZjMQCRokQUJCMzE4MUEtMjBCNC00NTdCLTk0OTItNDcxOEMyM0UxODY5',
};

// Default calculator URL if service not found
const DEFAULT_CALCULATOR_URL = 'https://cloud.google.com/products/calculator?hl=en';

interface ServiceConfig {
  name?: string;
  [key: string]: any;
}

interface CostResult {
  totalCost: string;
  shareableLink: string;
}

interface DianaRecommendation {
  id: string;
  title: string;
  description: string;
  impact: 'high' | 'medium' | 'low';
  type: 'cost' | 'performance' | 'security' | 'reliability';
  action?: string;
}

interface ServiceConfigPanelProps {
  isOpen: boolean;
  serviceId: string;
  serviceKey: string;
  serviceName: string;
  provider?: 'gcp' | 'aws' | 'azure' | 'external';
  iconPath?: string;
  initialConfig?: ServiceConfig;
  onClose: () => void;
  onSave: (serviceId: string, config: ServiceConfig, cost?: CostResult) => void;
}

// Diana API URL for recommendations
const DIANA_API_URL = typeof window !== 'undefined' && window.location.port === '3000'
  ? 'http://localhost:8000'
  : '';

export default function ServiceConfigPanel({
  isOpen,
  serviceId,
  serviceKey,
  serviceName,
  provider = 'gcp',
  iconPath,
  initialConfig = {},
  onClose,
  onSave,
}: ServiceConfigPanelProps) {
  const [config, setConfig] = useState<ServiceConfig>(initialConfig);
  const [recommendations, setRecommendations] = useState<DianaRecommendation[]>([]);
  const [isLoadingRecommendations, setIsLoadingRecommendations] = useState(false);
  const [showDianaChat, setShowDianaChat] = useState(false);
  const [dianaInput, setDianaInput] = useState('');
  const [dianaMessages, setDianaMessages] = useState<{ role: 'user' | 'diana'; content: string }[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [savedCalculatorLink, setSavedCalculatorLink] = useState<string>(initialConfig?.calculatorLink || '');
  const [manualCost, setManualCost] = useState<string>(initialConfig?.cost?.toString() || '');
  const [isExpanded, setIsExpanded] = useState(false);
  const [showCalculateMenu, setShowCalculateMenu] = useState(false);
  const [calculatorDrawerOpen, setCalculatorDrawerOpen] = useState(false);
  const [calculatorDrawerProvider, setCalculatorDrawerProvider] = useState<'gcp' | 'aws' | 'azure' | null>(null);
  
  // Get the calculator URL for this service
  const calculatorUrl = SERVICE_CALCULATOR_URLS[serviceKey.toLowerCase()] || 
                        SERVICE_CALCULATOR_URLS[serviceName.toLowerCase().replace(/\s+/g, '_')] ||
                        DEFAULT_CALCULATOR_URL;

  // Reset state when service changes
  useEffect(() => {
    setConfig(initialConfig);
    setRecommendations([]);
    setDianaMessages([]);
    setSavedCalculatorLink(initialConfig?.calculatorLink || '');
    setManualCost(initialConfig?.cost?.toString() || '');
    setShowCalculateMenu(false);
    setCalculatorDrawerOpen(false);
    setCalculatorDrawerProvider(null);
  }, [serviceId, initialConfig]);

  useEffect(() => {
    if (!showCalculateMenu) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-calc-menu-root="true"]')) return;
      setShowCalculateMenu(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [showCalculateMenu]);

  const handleCalculatedCost = useCallback((cost: number) => {
    if (!Number.isFinite(cost)) return;
    setManualCost(cost.toFixed(2));
  }, []);

  // Fetch Diana recommendations on open
  useEffect(() => {
    if (isOpen) {
      fetchDianaRecommendations();
    }
  }, [isOpen, serviceKey]);

  // Fetch Diana recommendations
  const fetchDianaRecommendations = async () => {
    setIsLoadingRecommendations(true);
    
    // Mock recommendations based on service type - in production, call Diana API
    const mockRecommendations: DianaRecommendation[] = [
      {
        id: '1',
        title: 'Use Committed Use Discounts',
        description: `For ${serviceName}, consider 1-year or 3-year committed use discounts to save up to 57% on costs.`,
        impact: 'high',
        type: 'cost',
        action: 'Apply commitment',
      },
      {
        id: '2',
        title: 'Right-size Resources',
        description: 'Based on typical usage patterns, consider using optimal sizing for cost efficiency.',
        impact: 'medium',
        type: 'cost',
      },
      {
        id: '3',
        title: 'Enable Auto-scaling',
        description: 'Configure auto-scaling to automatically adjust capacity based on demand.',
        impact: 'medium',
        type: 'performance',
      },
    ];
    
    await new Promise(resolve => setTimeout(resolve, 500));
    setRecommendations(mockRecommendations);
    setIsLoadingRecommendations(false);
  };

  const openAssistantForProvider = async (p: 'gcp' | 'aws' | 'azure') => {
    const services = [
      {
        id: serviceId,
        name: serviceName,
        serviceKey,
        provider,
        config: { ...initialConfig, ...config }, // Include saved config for recommendations
      },
    ];

    return openDianaAssistantPiP({
      provider: p,
      services,
    });
  };

  // Open calculator in new tab (fallback if iframe blocked)
  const openCalculatorInNewTab = async () => {
    const pipPromise = openAssistantForProvider('gcp');
    window.open(calculatorUrl, '_blank', 'noopener,noreferrer');
    const didOpen = await pipPromise;
    if (!didOpen) {
      toast.error('Floating assistant was blocked. Allow popups for PiSales to keep Diana floating across tabs.');
    }
  };

  const openProviderCalculatorPopup = async (p: 'gcp' | 'aws' | 'azure') => {
    const url = p === 'gcp'
      ? 'https://cloud.google.com/products/calculator?hl=en'
      : p === 'aws'
        ? 'https://calculator.aws/'
        : 'https://azure.microsoft.com/en-us/pricing/calculator/';

    const pipPromise = openAssistantForProvider(p);

    const width = 1200;
    const height = 900;
    const left = Math.max(0, Math.round((window.screenX || 0) + ((window.outerWidth || width) - width) / 2));
    const top = Math.max(0, Math.round((window.screenY || 0) + ((window.outerHeight || height) - height) / 2));

    const popup = window.open(
      url,
      `${p}-pricing-calculator`,
      `popup=yes,width=${width},height=${height},left=${left},top=${top}`
    );

    if (popup) {
      try {
        popup.opener = null;
        popup.focus();
      } catch {}
      const didOpen = await pipPromise;
      if (!didOpen) {
        toast.error('Floating assistant was blocked. Allow popups for PiSales to keep Diana floating across tabs.');
      }
      return;
    }

    // Popup blocked by browser -> fallback
    window.open(url, '_blank', 'noopener,noreferrer');
    const didOpen = await pipPromise;
    if (!didOpen) {
      toast.error('Floating assistant was blocked. Allow popups for PiSales to keep Diana floating across tabs.');
    }
  };

  const openProviderCalculatorInNewTab = async (p: 'gcp' | 'aws' | 'azure') => {
    const url = p === 'gcp'
      ? 'https://cloud.google.com/products/calculator?hl=en'
      : p === 'aws'
        ? 'https://calculator.aws/'
        : 'https://azure.microsoft.com/en-us/pricing/calculator/';

    const pipPromise = openAssistantForProvider(p);
    window.open(url, '_blank', 'noopener,noreferrer');
    const didOpen = await pipPromise;
    if (!didOpen) {
      toast.error('Floating assistant was blocked. Allow popups for PiSales to keep Diana floating across tabs.');
    }
  };

  const openCalculatorDrawer = async (p: 'gcp' | 'aws' | 'azure') => {
    const electron = typeof window !== 'undefined' && (Boolean((window as any).pisalesElectron?.enabled) || Boolean((window as any).process?.versions?.electron));
    if (!electron) {
      await openProviderCalculatorInNewTab(p);
      setShowCalculateMenu(false);
      return;
    }
    setCalculatorDrawerProvider(p);
    setCalculatorDrawerOpen(true);
    setShowCalculateMenu(false);
  };

  // Handle save with manual cost input
  const handleSave = async () => {
    setIsSaving(true);
    
    const finalConfig = {
      ...config,
      calculatorLink: savedCalculatorLink || calculatorUrl,
      totalCost: manualCost ? `$${manualCost}` : undefined,
      cost: manualCost ? Number.parseFloat(manualCost) : undefined,
    };
    
    const cost = manualCost ? {
      totalCost: `$${manualCost}`,
      shareableLink: savedCalculatorLink || calculatorUrl,
    } : undefined;
    
    onSave(serviceId, finalConfig, cost);
    
    setIsSaving(false);
    onClose();
  };

  // Handle close
  const handleClose = () => {
    onClose();
  };

  // Ask Diana for configuration advice
  const askDiana = async () => {
    if (!dianaInput.trim()) return;
    
    const userMessage = dianaInput.trim();
    setDianaMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setDianaInput('');
    setIsLoadingRecommendations(true);
    
    try {
      // Call Diana API for advice
      const response = await fetch(`${DIANA_API_URL}/diana/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `I'm configuring ${serviceName} on Google Cloud. ${userMessage}`,
          conversation_id: `config-${serviceId}`,
        }),
      });
      
      if (response.ok) {
        const reader = response.body?.getReader();
        let dianaResponse = '';
        
        if (reader) {
          const decoder = new TextDecoder();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const chunk = decoder.decode(value);
            const lines = chunk.split('\n');
            for (const line of lines) {
              if (line.startsWith('data: ')) {
                try {
                  const data = JSON.parse(line.slice(6));
                  if (data.content) {
                    dianaResponse += data.content;
                  }
                } catch {}
              }
            }
          }
        }
        
        setDianaMessages(prev => [...prev, { role: 'diana', content: dianaResponse || 'I can help you configure this service optimally. What specific aspects would you like advice on?' }]);
      } else {
        // Fallback response
        setDianaMessages(prev => [...prev, { 
          role: 'diana', 
          content: `For ${serviceName}, I recommend reviewing the pricing tiers and selecting the configuration that matches your expected usage. Consider committed use discounts for predictable workloads.` 
        }]);
      }
    } catch (err) {
      // Fallback response on error
      setDianaMessages(prev => [...prev, { 
        role: 'diana', 
        content: `For ${serviceName}, consider your usage patterns and select appropriate sizing. Use the calculator to estimate costs based on your expected workload.` 
      }]);
    }
    
    setIsLoadingRecommendations(false);
  };

  // Get impact badge color
  const getImpactColor = (impact: string) => {
    switch (impact) {
      case 'high': return 'bg-green-100 text-green-700';
      case 'medium': return 'bg-yellow-100 text-yellow-700';
      case 'low': return 'bg-gray-100 text-gray-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  // Get type icon
  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'cost': return <DollarSign className="w-4 h-4" />;
      case 'performance': return <Sparkles className="w-4 h-4" />;
      case 'security': return <Settings className="w-4 h-4" />;
      default: return <Settings className="w-4 h-4" />;
    }
  };

  if (!isOpen) return null;

  const normalizedKey = (serviceKey || '').toLowerCase();
  const normalizedName = (serviceName || '').toLowerCase();
  const isGcp = provider === 'gcp';

  let calculatorKind: 'compute' | 'storage' | 'cloudsql' | 'bigquery' | null = null;
  if (isGcp) {
    if (
      normalizedKey.includes('compute') ||
      normalizedKey === 'gce' ||
      normalizedKey === 'compute_engine' ||
      normalizedName.includes('compute')
    ) {
      calculatorKind = 'compute';
    } else if (
      normalizedKey.includes('storage') ||
      normalizedKey === 'gcs' ||
      normalizedKey === 'cloud_storage' ||
      normalizedName.includes('storage')
    ) {
      calculatorKind = 'storage';
    } else if (
      normalizedKey.includes('cloudsql') ||
      normalizedKey.includes('cloud_sql') ||
      normalizedKey.includes('sql') ||
      normalizedName.includes('sql')
    ) {
      calculatorKind = 'cloudsql';
    } else if (normalizedKey.includes('bigquery') || normalizedName.includes('bigquery')) {
      calculatorKind = 'bigquery';
    }
  }

  const calculatorNode = calculatorKind === 'compute'
    ? <ComputeCalculator onCalculate={handleCalculatedCost} />
    : calculatorKind === 'storage'
      ? <StorageCalculator onCalculate={handleCalculatedCost} />
      : calculatorKind === 'cloudsql'
        ? <CloudSQLCalculator onCalculate={handleCalculatedCost} />
        : calculatorKind === 'bigquery'
          ? <BigQueryCalculator onCalculate={handleCalculatedCost} />
          : null;

  const isElectron = typeof window !== 'undefined' && (Boolean((window as any).pisalesElectron?.enabled) || Boolean((window as any).process?.versions?.electron));
  const WebviewTag = 'webview' as any;

  return (
    <div className="h-full flex flex-col bg-white border-l border-gray-200 shadow-xl animate-in slide-in-from-right duration-300">
      {/* Header */}
      <div className="flex-shrink-0 border-b border-gray-200 px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {iconPath && (
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center shadow-sm">
                <Image
                  src={iconPath}
                  alt={serviceName}
                  width={24}
                  height={24}
                  className="object-contain"
                  onError={(e) => {
                    const target = e.target as HTMLImageElement;
                    target.src = '/logo-cloud/gcp_svg/cloud_generic.svg';
                  }}
                />
              </div>
            )}
            <div>
              <h2 className="text-lg font-semibold text-gray-900">{serviceName}</h2>
              <p className="text-xs text-gray-500">Configure pricing & cost estimation</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-gray-400" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Embedded Calculator */}
        <div className={`bg-white rounded-xl border border-gray-200 overflow-hidden transition-all ${isExpanded ? 'fixed inset-4 z-50' : ''}`}>
          <div className="flex items-center justify-between px-3 py-2 bg-gray-50 border-b border-gray-200">
            <span className="text-sm font-medium text-gray-700">Cost Calculator</span>
            <div className="flex items-center gap-2">
              <div className="relative" data-calc-menu-root="true">
                <button
                  type="button"
                  onClick={() => setShowCalculateMenu(v => !v)}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors"
                >
                  Calculate
                  <ChevronDown className="w-4 h-4" />
                </button>
                {showCalculateMenu && (
                  <div className="absolute right-0 top-full mt-2 w-44 rounded-xl border border-gray-200 bg-white shadow-xl overflow-hidden z-50">
                    <button
                      type="button"
                      onClick={() => openCalculatorDrawer('gcp')}
                      className="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      GCP
                    </button>
                    <button
                      type="button"
                      onClick={() => openCalculatorDrawer('aws')}
                      className="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      AWS
                    </button>
                    <button
                      type="button"
                      onClick={() => openCalculatorDrawer('azure')}
                      className="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      Azure
                    </button>
                  </div>
                )}
              </div>
              <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="p-1.5 hover:bg-gray-200 rounded-lg transition-colors"
                title={isExpanded ? 'Minimize' : 'Expand'}
              >
                {isExpanded ? <Minimize2 className="w-4 h-4 text-gray-600" /> : <Maximize2 className="w-4 h-4 text-gray-600" />}
              </button>
              <button
                onClick={openCalculatorInNewTab}
                className="p-1.5 hover:bg-gray-200 rounded-lg transition-colors"
                title="Open Google calculator"
              >
                <ExternalLink className="w-4 h-4 text-gray-600" />
              </button>
            </div>
          </div>

          <div className={`${isExpanded ? 'h-[calc(100%-40px)] overflow-y-auto p-3 bg-white' : 'max-h-[520px] overflow-y-auto p-3 bg-white'}`}>
            {calculatorNode ? (
              <div key={serviceId}>
                {calculatorNode}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center p-6 text-center">
                <p className="text-sm text-gray-600">
                  Cost calculator is not available for this service yet.
                </p>
                <div className="mt-3">
                  <button
                    onClick={openCalculatorInNewTab}
                    className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    Open Google Calculator
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {calculatorDrawerOpen && calculatorDrawerProvider && typeof document !== 'undefined' && createPortal(
          <div className="fixed inset-0 z-[9999]" style={{ pointerEvents: 'none' }}>
            <button
              type="button"
              onClick={() => setCalculatorDrawerOpen(false)}
              className="absolute inset-0 bg-black/30"
              aria-label="Close calculator drawer"
              style={{ pointerEvents: 'auto' }}
            />
            <div
              className="absolute right-0 top-0 h-full w-[min(680px,90vw)] bg-white shadow-2xl border-l border-gray-200 flex flex-col"
              style={{ pointerEvents: 'auto' }}
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
                <div>
                  <div className="text-sm font-semibold text-gray-900">
                    {calculatorDrawerProvider === 'gcp' ? 'GCP Pricing Calculator' : calculatorDrawerProvider === 'aws' ? 'AWS Pricing Calculator' : 'Azure Pricing Calculator'}
                  </div>
                  <div className="text-xs text-gray-500 flex items-center gap-2">
                    Official calculator
                    <span className={`text-[11px] px-2 py-0.5 rounded ${isElectron ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                      {isElectron ? 'Electron Webview' : 'Browser Iframe'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openProviderCalculatorInNewTab(calculatorDrawerProvider)}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Open in new tab
                    <ExternalLink className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalculatorDrawerOpen(false)}
                    className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                    aria-label="Close"
                  >
                    <X className="w-5 h-5 text-gray-400" />
                  </button>
                </div>
              </div>
              <div className="flex-1">
                {isElectron ? (
                  <WebviewTag
                    src={calculatorDrawerProvider === 'gcp' ? 'https://cloud.google.com/products/calculator?hl=en' : calculatorDrawerProvider === 'aws' ? 'https://calculator.aws/' : 'https://azure.microsoft.com/en-us/pricing/calculator/'}
                    partition={`persist:${calculatorDrawerProvider}`}
                    allowpopups="true"
                    style={{ width: '100%', height: '100%', border: 0 }}
                  />
                ) : (
                  <div className="h-full p-6">
                    <div className="max-w-xl">
                      <div className="text-sm text-gray-700">
                        The official calculators block in-page embedding in standard browsers.
                      </div>
                      <div className="mt-4">
                        <button
                          type="button"
                          onClick={() => openProviderCalculatorInNewTab(calculatorDrawerProvider)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
                        >
                          Open official calculator
                          <ExternalLink className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Cost Input Card */}
        <div className="bg-gradient-to-br from-green-50 to-emerald-50 rounded-xl p-4 border border-green-200">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Monthly Cost (from calculator)
          </label>
          <div className="flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-green-600" />
            <input
              type="text"
              value={manualCost}
              onChange={(e) => setManualCost(e.target.value.replace(/[^0-9.]/g, ''))}
              placeholder="0.00"
              className="flex-1 px-4 py-3 bg-white border border-green-300 rounded-xl text-lg font-semibold text-gray-900 focus:ring-2 focus:ring-green-500 focus:border-green-500"
            />
            <span className="text-sm text-gray-500 font-medium">/mo</span>
          </div>
        </div>

        {/* Calculator Link Input */}
        <div className="bg-gray-50 rounded-xl p-4 border border-gray-200">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Shareable Calculator Link
          </label>
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <input
              type="text"
              value={savedCalculatorLink}
              onChange={(e) => setSavedCalculatorLink(e.target.value)}
              placeholder="Paste link from calculator..."
              className="flex-1 px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        {/* Diana Recommendations */}
        <div className="bg-amber-50 rounded-xl border border-amber-200">
          <button
            onClick={() => setShowDianaChat(!showDianaChat)}
            className="w-full flex items-center justify-between p-4"
          >
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              <span className="font-medium text-gray-900">Diana Recommendations</span>
            </div>
            {showDianaChat ? (
              <ChevronUp className="w-5 h-5 text-gray-400" />
            ) : (
              <ChevronDown className="w-5 h-5 text-gray-400" />
            )}
          </button>
          
          {showDianaChat && (
            <div className="px-4 pb-4 space-y-3">
              {/* Recommendations */}
              {isLoadingRecommendations ? (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="w-5 h-5 text-amber-500 animate-spin" />
                </div>
              ) : recommendations.length > 0 ? (
                <div className="space-y-2">
                  {recommendations.map((rec) => (
                    <div key={rec.id} className="p-3 bg-white rounded-lg border border-amber-100">
                      <div className="font-medium text-amber-700 text-sm">{rec.title}</div>
                      <p className="text-xs text-gray-600 mt-1">{rec.description}</p>
                    </div>
                  ))}
                </div>
              ) : null}
              
              {/* Diana Messages */}
              {dianaMessages.length > 0 && (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {dianaMessages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`text-sm p-3 rounded-lg ${
                        msg.role === 'user' 
                          ? 'bg-blue-100 text-blue-800 ml-4' 
                          : 'bg-white text-gray-700 border border-amber-200'
                      }`}
                    >
                      {msg.content}
                    </div>
                  ))}
                </div>
              )}
              
              {/* Ask Diana Input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={dianaInput}
                  onChange={(e) => setDianaInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && askDiana()}
                  placeholder="Ask Diana about pricing, sizing..."
                  className="flex-1 px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
                />
                <button
                  onClick={askDiana}
                  disabled={isLoadingRecommendations || !dianaInput.trim()}
                  className="px-4 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors disabled:opacity-50"
                >
                  <MessageSquare className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Footer - Save/Close */}
      <div className="flex-shrink-0 border-t border-gray-200 px-4 py-4 bg-white">
        <div className="flex gap-3">
          <button
            onClick={handleClose}
            className="flex-1 py-3 px-4 border border-gray-300 text-gray-700 font-medium rounded-xl hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="flex-1 py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-medium rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm"
          >
            {isSaving ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Save className="w-5 h-5" />
            )}
            Save Configuration
          </button>
        </div>
      </div>
    </div>
  );
}
