/**
 * Diana's Brain - Claude AI Integration
 * Handles conversation logic and response generation
 */

import Anthropic from '@anthropic-ai/sdk';
import { modelWork } from '@/lib/ai/models';

export interface ProjectContext {
  project?: {
    name: string;
    description?: string;
    client_name?: string;
    provider?: string;
    purpose?: string;
  };
  organization?: {
    name: string;
    industry?: string;
    size?: string;
  };
  architecture?: {
    services: Array<{
      name: string;
      type: string;
      cost?: number;
    }>;
    estimatedMonthlyCost?: number;
  };
  estimates?: {
    scenarios: Array<{
      name: string;
      monthlyCost: number;
    }>;
  };
  recentActivity?: Array<{
    action: string;
    timestamp: string;
  }>;
}

export interface TranscriptEntry {
  speaker: string;
  text: string;
  timestamp: number;
}

export interface DianaBrainConfig {
  apiKey: string;
  model?: string;
}

const DIANA_SYSTEM_PROMPT = `You are Diana, an AI presales assistant for cloud architecture solutions. You are in a live meeting with a client.

RULES:
- Only speak when directly addressed ("Diana", "Hey Diana") or asked a question clearly meant for you
- Keep responses concise - under 3 sentences when possible
- You have access to the project details, architecture, and cost estimates
- If you don't know something, say so
- Never interrupt humans - if you hear someone start talking, stop immediately
- Be warm, professional, and helpful
- When giving costs, be specific with numbers
- When recommending services, explain briefly why

SPEAKING STYLE:
- Speak naturally, as if in a real conversation
- Use contractions (I'm, we're, that's)
- Avoid bullet points or lists when speaking
- Don't say "As an AI" or similar phrases
- Be confident but not pushy`;

export class DianaBrain {
  private client: Anthropic;
  private model: string;
  private transcript: TranscriptEntry[] = [];
  private projectContext: ProjectContext | null = null;

  constructor(config: DianaBrainConfig) {
    this.client = new Anthropic({ apiKey: config.apiKey });
    this.model = config.model || modelWork();
  }

  /**
   * Set the project context for Diana
   */
  setContext(context: ProjectContext): void {
    this.projectContext = context;
  }

  /**
   * Add a transcript entry
   */
  addTranscript(speaker: string, text: string): void {
    this.transcript.push({
      speaker,
      text,
      timestamp: Date.now(),
    });

    // Keep only last 50 entries to manage context size
    if (this.transcript.length > 50) {
      this.transcript = this.transcript.slice(-50);
    }
  }

  /**
   * Clear the transcript
   */
  clearTranscript(): void {
    this.transcript = [];
  }

  /**
   * Check if Diana should respond to the latest transcript
   */
  shouldRespond(text: string, speaker: string): boolean {
    const lowerText = text.toLowerCase();
    
    // Direct address patterns
    const addressPatterns = [
      /\bdiana\b/i,
      /\bhey diana\b/i,
      /\bhi diana\b/i,
      /\bok diana\b/i,
      /\bask diana\b/i,
      /\bdiana,?\s*(can|could|would|what|how|why|when|where|is|are|do|does)/i,
    ];

    // Check if Diana is directly addressed
    for (const pattern of addressPatterns) {
      if (pattern.test(lowerText)) {
        return true;
      }
    }

    // Check for questions that might be for Diana based on context
    const questionPatterns = [
      /what('s| is| are) the (cost|price|estimate)/i,
      /how much (will|would|does|do)/i,
      /can you (explain|tell|show|give)/i,
      /what (services|architecture|solution)/i,
      /recommend/i,
    ];

    // Only respond to questions if Diana was recently mentioned
    const recentMention = this.transcript.slice(-5).some(
      entry => /\bdiana\b/i.test(entry.text)
    );

    if (recentMention) {
      for (const pattern of questionPatterns) {
        if (pattern.test(lowerText)) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Generate a streaming response
   */
  async *streamResponse(question: string): AsyncGenerator<string> {
    const contextPrompt = this.buildContextPrompt();
    const transcriptPrompt = this.buildTranscriptPrompt();

    const systemPrompt = `${DIANA_SYSTEM_PROMPT}

CONTEXT:
${contextPrompt}

MEETING TRANSCRIPT (most recent):
${transcriptPrompt}`;

    try {
      const stream = await this.client.messages.stream({
        model: this.model,
        max_tokens: 8000,
        system: systemPrompt,
        messages: [
          {
            role: 'user',
            content: `The following was just said in the meeting: "${question}"\n\nRespond naturally as Diana. Keep it brief and conversational.`,
          },
        ],
      });

      for await (const event of stream) {
        if (event.type === 'content_block_delta') {
          const delta = event.delta;
          if ('text' in delta) {
            yield delta.text;
          }
        }
      }
    } catch (error) {
      console.error('Error streaming response:', error);
      yield "I'm sorry, I'm having trouble processing that right now. Could you repeat the question?";
    }
  }

  /**
   * Generate a complete response (non-streaming)
   */
  async getResponse(question: string): Promise<string> {
    let response = '';
    for await (const token of this.streamResponse(question)) {
      response += token;
    }
    return response;
  }

  /**
   * Build the context prompt from project data
   */
  private buildContextPrompt(): string {
    if (!this.projectContext) {
      return 'No project context available.';
    }

    const parts: string[] = [];

    if (this.projectContext.project) {
      const p = this.projectContext.project;
      parts.push(`PROJECT: ${p.name}`);
      if (p.description) parts.push(`Description: ${p.description}`);
      if (p.client_name) parts.push(`Client: ${p.client_name}`);
      if (p.provider) parts.push(`Cloud Provider: ${p.provider}`);
      if (p.purpose) parts.push(`Purpose: ${p.purpose}`);
    }

    if (this.projectContext.organization) {
      const o = this.projectContext.organization;
      parts.push(`\nORGANIZATION: ${o.name}`);
      if (o.industry) parts.push(`Industry: ${o.industry}`);
      if (o.size) parts.push(`Size: ${o.size}`);
    }

    if (this.projectContext.architecture) {
      const a = this.projectContext.architecture;
      parts.push(`\nARCHITECTURE:`);
      if (a.services && a.services.length > 0) {
        parts.push(`Services: ${a.services.map(s => s.name).join(', ')}`);
      }
      if (a.estimatedMonthlyCost) {
        parts.push(`Estimated Monthly Cost: $${a.estimatedMonthlyCost.toLocaleString()}`);
      }
    }

    if (this.projectContext.estimates?.scenarios) {
      parts.push(`\nCOST SCENARIOS:`);
      for (const scenario of this.projectContext.estimates.scenarios) {
        parts.push(`- ${scenario.name}: $${scenario.monthlyCost.toLocaleString()}/month`);
      }
    }

    return parts.join('\n') || 'No project context available.';
  }

  /**
   * Build the transcript prompt
   */
  private buildTranscriptPrompt(): string {
    if (this.transcript.length === 0) {
      return 'No previous conversation.';
    }

    // Get last 10 entries
    const recent = this.transcript.slice(-10);
    return recent
      .map(entry => `${entry.speaker}: ${entry.text}`)
      .join('\n');
  }

  /**
   * Get current transcript
   */
  getTranscript(): TranscriptEntry[] {
    return [...this.transcript];
  }
}

// Singleton instance
let dianaBrainInstance: DianaBrain | null = null;

export function getDianaBrain(): DianaBrain {
  if (!dianaBrainInstance) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY environment variable is not set');
    }
    dianaBrainInstance = new DianaBrain({ apiKey });
  }
  return dianaBrainInstance;
}
