import { NextRequest, NextResponse } from 'next/server';

interface CalculateIntentRequest {
  message: string;
  conversationHistory?: Array<{ role: string; content: string }>;
}

interface CalculateIntentResponse {
  needsCalculation: boolean;
  service: string | null;
  confidence: number;
  parameters: Record<string, any>;
  suggestedPrompt?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body: CalculateIntentRequest = await request.json();
    const { message } = body;

    if (!message) {
      return NextResponse.json(
        { error: 'Message is required' },
        { status: 400 }
      );
    }

    const lowerMessage = message.toLowerCase();

    // Keywords that indicate calculation intent
    const calcKeywords = [
      'calculate', 'cost', 'price', 'estimate', 'how much', 
      'pricing', 'budget', 'spend', 'expense', 'monthly cost',
      'yearly cost', 'annual cost', 'total cost'
    ];
    const hasCalcIntent = calcKeywords.some(kw => lowerMessage.includes(kw));

    if (!hasCalcIntent) {
      return NextResponse.json({
        needsCalculation: false,
        service: null,
        confidence: 0,
        parameters: {}
      } as CalculateIntentResponse);
    }

    // Detect service type - ordered by specificity (more specific patterns first)
    const servicePatterns: Record<string, { patterns: RegExp[]; name: string; priority: number }> = {
      'cloud-storage': { 
        patterns: [/cloud storage/i, /storage/i, /bucket/i, /gcs/i, /object storage/i, /file storage/i, /blob/i, /s3/i],
        name: 'Cloud Storage',
        priority: 10
      },
      'compute-engine': { 
        patterns: [/compute engine/i, /compute/i, /vm/i, /virtual machine/i, /instance/i, /gce/i, /server/i],
        name: 'Compute Engine',
        priority: 9
      },
      'bigquery': { 
        patterns: [/bigquery/i, /bq/i, /data warehouse/i, /dwh/i],
        name: 'BigQuery',
        priority: 8
      },
      'cloud-sql': { 
        patterns: [/cloud sql/i, /cloudsql/i, /mysql/i, /postgres/i, /postgresql/i],
        name: 'Cloud SQL',
        priority: 7
      },
      'gke': { 
        patterns: [/gke/i, /kubernetes/i, /k8s/i, /cluster/i],
        name: 'Google Kubernetes Engine',
        priority: 6
      },
      'cloud-run': { 
        patterns: [/cloud run/i, /cloudrun/i],
        name: 'Cloud Run',
        priority: 5
      },
      'cloud-functions': { 
        patterns: [/cloud function/i, /functions/i, /faas/i],
        name: 'Cloud Functions',
        priority: 4
      },
    };

    let detectedService: string | null = null;
    let serviceName: string | null = null;
    let confidence = 50;
    let bestMatchScore = 0;

    // Find the best matching service based on number of pattern matches and priority
    for (const [service, config] of Object.entries(servicePatterns)) {
      const matches = config.patterns.filter(p => p.test(lowerMessage));
      if (matches.length > 0) {
        // Score = number of matches * 10 + priority
        const score = matches.length * 10 + config.priority;
        if (score > bestMatchScore) {
          bestMatchScore = score;
          detectedService = service;
          serviceName = config.name;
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
      const gbMultipliers: Record<string, number> = { 'MB': 0.001, 'GB': 1, 'TB': 1000, 'PB': 1000000 };
      parameters.capacity_gb = value * (gbMultipliers[unit] ?? 1);
      confidence += 10;
    }

    // Instance count extraction
    const instanceMatch = lowerMessage.match(/(\d+)\s*(vm|instance|server|node)/i);
    if (instanceMatch && instanceMatch[1]) {
      parameters.instances = Number.parseInt(instanceMatch[1]);
      confidence += 5;
    }

    // Region extraction
    const regionPatterns = [
      'us-central1', 'us-east1', 'us-west1', 'us-east4',
      'europe-west1', 'europe-west2', 'europe-west3',
      'asia-east1', 'asia-southeast1', 'asia-northeast1'
    ];
    for (const region of regionPatterns) {
      if (lowerMessage.includes(region)) {
        parameters.region = region;
        confidence += 5;
        break;
      }
    }

    // Generate suggested prompt for Diana
    let suggestedPrompt = '';
    if (detectedService && serviceName) {
      suggestedPrompt = `I'll help you calculate ${serviceName} costs. `;
      if (parameters.capacity_gb) {
        suggestedPrompt += `For ${parameters.capacity_gb >= 1000 ? (parameters.capacity_gb / 1000) + 'TB' : parameters.capacity_gb + 'GB'} of storage`;
      }
      if (parameters.instances) {
        suggestedPrompt += `For ${parameters.instances} instance(s)`;
      }
      if (parameters.region) {
        suggestedPrompt += ` in ${parameters.region}`;
      }
      suggestedPrompt += ', let me set up the calculator for you.';
    }

    return NextResponse.json({
      needsCalculation: hasCalcIntent,
      service: detectedService,
      confidence: Math.min(confidence, 100),
      parameters,
      suggestedPrompt
    } as CalculateIntentResponse);

  } catch (error) {
    console.error('Calculate intent error:', error);
    return NextResponse.json(
      { error: 'Failed to analyze intent' },
      { status: 500 }
    );
  }
}
