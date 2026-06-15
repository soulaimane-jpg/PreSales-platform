/**
 * Diana Calculator Guide API
 * 
 * AI-powered endpoint that generates dynamic field guidance for any cloud service
 * in the pricing calculator. Diana understands the service context and provides
 * personalized recommendations based on the architecture config.
 */

import { NextRequest, NextResponse } from 'next/server';
import { modelWork } from '@/lib/ai/models';

const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const CLAUDE_MODEL = modelWork();

type CalculatorGuideRequest = {
  serviceName: string;
  serviceKey?: string;
  provider: 'gcp' | 'aws' | 'azure';
  config?: Record<string, any>;
  category?: string;
  // Extension-specific fields
  systemPrompt?: string;
  currentInputs?: Record<string, any>;
  pageContext?: string;
  autoAnalyze?: boolean;
};

type FieldGuide = {
  field: string;
  description: string;
  recommended?: string;
  importance: 'required' | 'recommended' | 'optional';
};

type CalculatorGuideResponse = {
  searchTerm: string;
  calculatorSection: string;
  fields: FieldGuide[];
  tips: string[];
  costFactors: string[];
  summary?: string; // For extension auto-analyze
};

const PROVIDER_NAMES: Record<string, string> = {
  gcp: 'Google Cloud Platform',
  aws: 'Amazon Web Services',
  azure: 'Microsoft Azure',
};

async function callClaudeForGuide(prompt: string): Promise<string> {
  if (!ANTHROPIC_API_KEY) {
    throw new Error('ANTHROPIC_API_KEY not configured');
  }

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      max_tokens: 2048,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Claude API error: ${res.status} - ${errText}`);
  }

  const data = await res.json();
  const textBlock = data.content?.find((b: any) => b.type === 'text');
  return textBlock?.text || '';
}

function buildPrompt(req: CalculatorGuideRequest): string {
  const providerName = PROVIDER_NAMES[req.provider] || req.provider?.toUpperCase() || 'GCP';
  
  // Use currentInputs if available (from extension), otherwise use config
  const inputData = req.currentInputs && Object.keys(req.currentInputs).length > 0
    ? req.currentInputs
    : req.config;
  
  const configStr = inputData && Object.keys(inputData).length > 0
    ? `\n\nCurrent calculator inputs:\n${JSON.stringify(inputData, null, 2)}`
    : '';

  // Include user's system prompt if provided (from extension)
  const systemContext = req.systemPrompt
    ? `\n\nUser's system requirements:\n${req.systemPrompt}`
    : '';

  return `You are Diana, an expert cloud pricing assistant from PiSales. Analyze the ${providerName} pricing calculator configuration for: "${req.serviceName}".
${req.category ? `Service category: ${req.category}` : ''}
${systemContext}
${configStr}

Return a JSON object with this exact structure:
{
  "summary": "Brief 1-2 sentence assessment of the current configuration",
  "searchTerm": "exact text to search in the calculator",
  "calculatorSection": "which section of the calculator",
  "fields": [
    {
      "field": "Field name",
      "description": "What this field means",
      "recommended": "Recommended value with reason",
      "importance": "required" | "recommended" | "optional"
    }
  ],
  "tips": ["Cost optimization tip"],
  "costFactors": ["Key cost factor warning"]
}

Focus on:
1. Analyze the CURRENT inputs and suggest improvements
2. Highlight any expensive or suboptimal choices
3. Recommend cost-effective alternatives
4. Consider the user's system requirements (if provided)

Be specific and actionable. If inputs look good, say so. If there are issues, be direct.`;
}

export async function POST(request: NextRequest) {
  try {
    const body: CalculatorGuideRequest = await request.json();

    // Default provider to 'gcp' if not provided (for extension compatibility)
    if (!body.provider) {
      body.provider = 'gcp';
    }
    
    if (!body.serviceName) {
      body.serviceName = 'GCP Service';
    }

    const prompt = buildPrompt(body);
    const rawResponse = await callClaudeForGuide(prompt);

    let guide: CalculatorGuideResponse;
    try {
      guide = JSON.parse(rawResponse);
    } catch {
      // If JSON parsing fails, return a basic structure
      guide = {
        searchTerm: body.serviceName.replace(/_/g, ' '),
        calculatorSection: 'Search for the service',
        fields: [
          {
            field: 'Region',
            description: 'Select the region closest to your users',
            importance: 'required',
          },
        ],
        tips: ['Start with the smallest configuration that meets your needs'],
        costFactors: ['Region selection', 'Usage duration'],
      };
    }

    return NextResponse.json(guide);
  } catch (error) {
    console.error('Diana calculator guide error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to generate guide' },
      { status: 500 }
    );
  }
}
