import { create } from 'zustand';

// SKU Recommendation from Diana
export interface SKURecommendation {
  id: string;
  service: string;
  sku: string;
  skuDetails: {
    id: string;
    name: string;
    description: string;
    category?: string;
  };
  inputs: Record<string, any>;
  reasoning: string;
  confidence: number;
  alternatives?: SKURecommendation[];
}

// Calculation result from Calculator
export interface CalculationResult {
  total: number;
  breakdown: Array<{
    service: string;
    cost: number;
    unit: string;
    quantity: number;
    description?: string;
  }>;
  currency: string;
  period: 'monthly' | 'yearly' | 'hourly';
  timestamp: string;
  // Multi-service support
  serviceId?: string;
  serviceName?: string;
}

// Multi-service estimate
export interface ServiceEstimate {
  services: CalculationResult[];
  totalCost: number;
  currency: string;
  period: string;
}

// User modification tracking
export interface UserModification {
  field: string;
  originalValue: any;
  newValue: any;
  timestamp: string;
}

// Panel mode
export type CalculatorMode = 'chat' | 'split' | 'calculator-fullscreen';

// Store state
interface CalculationSyncState {
  // Mode control
  mode: CalculatorMode;
  panelSizes: { diana: number; calculator: number };
  
  // Diana's recommendations
  dianaRecommendations: SKURecommendation[];
  isLoadingRecommendations: boolean;
  
  // Calculator results
  calculationResults: CalculationResult | null;
  isCalculating: boolean;
  
  // User modifications
  userModifications: UserModification[];
  
  // Detected intent
  detectedService: string | null;
  detectedParameters: Record<string, any>;
  
  // Multi-service estimate support
  currentEstimate: ServiceEstimate | null;
  savedCalculations: CalculationResult[];
  
  // Actions
  setMode: (mode: CalculatorMode) => void;
  setPanelSizes: (sizes: { diana: number; calculator: number }) => void;
  setDianaRecommendations: (recommendations: SKURecommendation[]) => void;
  setLoadingRecommendations: (loading: boolean) => void;
  setCalculationResults: (results: CalculationResult | null) => void;
  setIsCalculating: (calculating: boolean) => void;
  trackUserModification: (field: string, originalValue: any, newValue: any) => void;
  clearUserModifications: () => void;
  setDetectedIntent: (service: string | null, parameters: Record<string, any>) => void;
  
  // Trigger split mode with recommendations
  triggerCalculation: (recommendations: SKURecommendation[]) => void;
  
  // Reset to chat mode
  resetToChat: () => void;
  
  // Full reset
  reset: () => void;
  
  // Multi-service estimate actions
  addCalculationToEstimate: (calc: CalculationResult) => void;
  removeFromEstimate: (serviceId: string) => void;
  clearEstimate: () => void;
  getTotalEstimate: () => number;
}

export const useCalculationSync = create<CalculationSyncState>((set, get) => ({
  // Initial state
  mode: 'chat',
  panelSizes: { diana: 100, calculator: 0 },
  dianaRecommendations: [],
  isLoadingRecommendations: false,
  calculationResults: null,
  isCalculating: false,
  userModifications: [],
  detectedService: null,
  detectedParameters: {},
  currentEstimate: null,
  savedCalculations: [],
  
  // Actions
  setMode: (mode) => set({ 
    mode,
    panelSizes: mode === 'chat' 
      ? { diana: 100, calculator: 0 }
      : mode === 'split'
        ? { diana: 40, calculator: 60 }
        : { diana: 0, calculator: 100 }
  }),
  
  setPanelSizes: (sizes) => set({ panelSizes: sizes }),
  
  setDianaRecommendations: (recommendations) => set({ 
    dianaRecommendations: recommendations 
  }),
  
  setLoadingRecommendations: (loading) => set({ 
    isLoadingRecommendations: loading 
  }),
  
  setCalculationResults: (results) => set({ 
    calculationResults: results 
  }),
  
  setIsCalculating: (calculating) => set({ 
    isCalculating: calculating 
  }),
  
  trackUserModification: (field, originalValue, newValue) => set((state) => ({
    userModifications: [
      ...state.userModifications.filter(m => m.field !== field),
      { field, originalValue, newValue, timestamp: new Date().toISOString() }
    ]
  })),
  
  clearUserModifications: () => set({ userModifications: [] }),
  
  setDetectedIntent: (service, parameters) => set({
    detectedService: service,
    detectedParameters: parameters
  }),
  
  // Trigger split mode with recommendations
  triggerCalculation: (recommendations) => set({
    mode: 'split',
    panelSizes: { diana: 40, calculator: 60 },
    dianaRecommendations: recommendations,
    calculationResults: null,
    userModifications: []
  }),
  
  // Reset to chat mode
  resetToChat: () => set({
    mode: 'chat',
    panelSizes: { diana: 100, calculator: 0 },
    calculationResults: null,
    userModifications: []
  }),
  
  // Full reset
  reset: () => set({
    mode: 'chat',
    panelSizes: { diana: 100, calculator: 0 },
    dianaRecommendations: [],
    isLoadingRecommendations: false,
    calculationResults: null,
    isCalculating: false,
    userModifications: [],
    detectedService: null,
    detectedParameters: {},
    currentEstimate: null,
    savedCalculations: []
  }),
  
  // Multi-service estimate actions
  addCalculationToEstimate: (calc) => {
    const current = get().currentEstimate;
    const services = current ? [...current.services, calc] : [calc];
    const totalCost = services.reduce((sum, s) => sum + s.total, 0);
    
    set({
      currentEstimate: {
        services,
        totalCost,
        currency: calc.currency,
        period: calc.period
      },
      savedCalculations: [...get().savedCalculations, calc]
    });
  },
  
  removeFromEstimate: (serviceId) => {
    const current = get().currentEstimate;
    if (!current) return;
    
    const services = current.services.filter(s => s.serviceId !== serviceId);
    const totalCost = services.reduce((sum, s) => sum + s.total, 0);
    
    set({
      currentEstimate: services.length > 0 ? {
        services,
        totalCost,
        currency: current.currency,
        period: current.period
      } : null,
      savedCalculations: get().savedCalculations.filter(s => s.serviceId !== serviceId)
    });
  },
  
  clearEstimate: () => set({ 
    currentEstimate: null, 
    savedCalculations: [] 
  }),
  
  getTotalEstimate: () => {
    const current = get().currentEstimate;
    return current ? current.totalCost : 0;
  }
}));

// Helper function to detect calculation intent from message
export function detectCalculationIntent(message: string): {
  needsCalculation: boolean;
  service: string | null;
  confidence: number;
  parameters: Record<string, any>;
} {
  const lowerMessage = message.toLowerCase();
  
  // Keywords that indicate calculation intent
  const calcKeywords = ['calculate', 'cost', 'price', 'estimate', 'how much', 'pricing', 'budget', 'spend', 'expense'];
  const hasCalcIntent = calcKeywords.some(kw => lowerMessage.includes(kw));
  
  if (!hasCalcIntent) {
    return { needsCalculation: false, service: null, confidence: 0, parameters: {} };
  }
  
  // Detect service type - ordered by specificity with priority scoring
  const servicePatterns: Record<string, { patterns: RegExp[]; priority: number }> = {
    'cloud-storage': { 
      patterns: [/cloud storage/i, /storage/i, /bucket/i, /gcs/i, /object storage/i, /file storage/i, /blob/i, /s3/i],
      priority: 10
    },
    'compute-engine': { 
      patterns: [/compute engine/i, /compute/i, /vm/i, /virtual machine/i, /instance/i, /gce/i, /server/i],
      priority: 9
    },
    'bigquery': { 
      patterns: [/bigquery/i, /bq/i, /data warehouse/i, /dwh/i],
      priority: 8
    },
    'cloud-sql': { 
      patterns: [/cloud sql/i, /cloudsql/i, /mysql/i, /postgres/i, /postgresql/i],
      priority: 7
    },
    'gke': { 
      patterns: [/gke/i, /kubernetes/i, /k8s/i, /cluster/i],
      priority: 6
    },
    'cloud-run': { 
      patterns: [/cloud run/i, /cloudrun/i],
      priority: 5
    },
    'cloud-functions': { 
      patterns: [/cloud function/i, /functions/i, /faas/i],
      priority: 4
    },
    'pubsub': { 
      patterns: [/pub\s*\/?\s*sub/i, /pubsub/i, /pub-sub/i, /messaging/i, /message queue/i, /event streaming/i],
      priority: 5
    },
    // AWS Services
    'ec2': { 
      patterns: [/\bec2\b/i, /aws.*instance/i, /aws.*vm/i, /aws.*server/i, /aws.*compute/i],
      priority: 10
    },
    's3': { 
      patterns: [/\bs3\b/i, /aws.*storage/i, /aws.*bucket/i],
      priority: 10
    },
    'rds': { 
      patterns: [/\brds\b/i, /aws.*database/i, /aws.*mysql/i, /aws.*postgres/i, /aws.*sql/i],
      priority: 9
    },
    'lambda': { 
      patterns: [/\blambda\b/i, /aws.*function/i, /aws.*serverless/i],
      priority: 8
    },
    'eks': { 
      patterns: [/\beks\b/i, /aws.*kubernetes/i, /aws.*k8s/i],
      priority: 7
    },
    'sqs': { 
      patterns: [/\bsqs\b/i, /aws.*queue/i],
      priority: 6
    },
    'sns': { 
      patterns: [/\bsns\b/i, /aws.*notification/i],
      priority: 5
    },
    'dynamodb': { 
      patterns: [/dynamodb/i, /aws.*nosql/i],
      priority: 8
    },
    // Azure Services
    'azure-vm': { 
      patterns: [/azure.*vm/i, /azure.*virtual machine/i, /azure.*instance/i, /azure.*compute/i],
      priority: 10
    },
    'azure-blob': { 
      patterns: [/azure.*blob/i, /azure.*storage/i],
      priority: 10
    },
    'azure-sql': { 
      patterns: [/azure.*sql/i, /azure.*database/i],
      priority: 9
    },
    'azure-functions': { 
      patterns: [/azure.*function/i, /azure.*serverless/i],
      priority: 8
    },
    'aks': { 
      patterns: [/\baks\b/i, /azure.*kubernetes/i, /azure.*k8s/i],
      priority: 7
    },
    'service-bus': { 
      patterns: [/service bus/i, /azure.*queue/i, /azure.*messaging/i],
      priority: 6
    },
    'cosmos-db': { 
      patterns: [/cosmos/i, /cosmosdb/i, /azure.*nosql/i],
      priority: 8
    },
  };
  
  let detectedService: string | null = null;
  let confidence = 50;
  let bestMatchScore = 0;
  
  // Find the best matching service based on number of pattern matches and priority
  for (const [service, config] of Object.entries(servicePatterns)) {
    const matches = config.patterns.filter(p => p.test(lowerMessage));
    if (matches.length > 0) {
      const score = matches.length * 10 + config.priority;
      if (score > bestMatchScore) {
        bestMatchScore = score;
        detectedService = service;
        confidence = Math.min(70 + matches.length * 10, 95);
      }
    }
  }
  
  // Extract parameters
  const parameters: Record<string, any> = {};
  
  // Capacity extraction (e.g., "5TB", "100GB", "1PB")
  const capacityMatch = lowerMessage.match(/(\d+(?:\.\d+)?)\s*(tb|gb|pb|mb)/i);
  if (capacityMatch && capacityMatch[1] && capacityMatch[2]) {
    const value = Number.parseFloat(capacityMatch[1]);
    const unit = capacityMatch[2].toUpperCase();
    // Convert to GB
    const gbMultipliers: Record<string, number> = { 'MB': 0.001, 'GB': 1, 'TB': 1000, 'PB': 1000000 };
    parameters.capacity_gb = value * (gbMultipliers[unit] ?? 1);
    confidence += 10;
  }
  
  // Region extraction
  const regionPatterns = [
    /us-central1/i, /us-east1/i, /us-west1/i,
    /europe-west1/i, /europe-west2/i,
    /asia-east1/i, /asia-southeast1/i
  ];
  for (const pattern of regionPatterns) {
    const match = lowerMessage.match(pattern);
    if (match && match[0]) {
      parameters.region = match[0].toLowerCase();
      confidence += 5;
      break;
    }
  }
  
  return {
    needsCalculation: hasCalcIntent,
    service: detectedService,
    confidence: Math.min(confidence, 100),
    parameters
  };
}
