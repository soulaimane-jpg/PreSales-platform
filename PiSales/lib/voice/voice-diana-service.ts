/**
 * Voice Diana Service
 * Main entry point that coordinates all voice services
 */

import { SkribbyBot, SkribbyWebhookEvent } from './skribby-bot';
import { DeepgramSTT } from './deepgram-stt';
import { CartesiaTTS } from './cartesia-tts';
import { DianaBrain, ProjectContext } from './diana-brain';
import { TurnTaking, DianaState } from './turn-taking';

export interface VoiceDianaConfig {
  skribbyApiKey: string;
  deepgramApiKey: string;
  cartesiaApiKey: string;
  cartesiaVoiceId: string;
  anthropicApiKey: string;
}

export interface TranscriptEntry {
  speaker: string;
  text: string;
  timestamp: number;
  isDiana: boolean;
}

export type VoiceDianaEventCallback = {
  onStateChange?: (state: DianaState) => void;
  onTranscript?: (entry: TranscriptEntry) => void;
  onDianaSpeaking?: (text: string) => void;
  onError?: (error: Error) => void;
  onMeetingJoined?: () => void;
  onMeetingLeft?: () => void;
};

export class VoiceDianaService {
  private skribbyBot: SkribbyBot;
  private deepgramSTT: DeepgramSTT;
  private cartesiaTTS: CartesiaTTS;
  private dianaBrain: DianaBrain;
  private turnTaking: TurnTaking;
  
  private isInitialized = false;
  private currentBotId: string | null = null;
  private transcript: TranscriptEntry[] = [];
  private callbacks: VoiceDianaEventCallback = {};

  constructor(config: VoiceDianaConfig) {
    // Initialize all services
    this.skribbyBot = new SkribbyBot({ apiKey: config.skribbyApiKey });
    this.deepgramSTT = new DeepgramSTT({ apiKey: config.deepgramApiKey });
    this.cartesiaTTS = new CartesiaTTS({ 
      apiKey: config.cartesiaApiKey, 
      voiceId: config.cartesiaVoiceId 
    });
    this.dianaBrain = new DianaBrain({ apiKey: config.anthropicApiKey });

    // Initialize turn-taking coordinator
    this.turnTaking = new TurnTaking({
      dianaBrain: this.dianaBrain,
      deepgramSTT: this.deepgramSTT,
      cartesiaTTS: this.cartesiaTTS,
      skribbyBot: this.skribbyBot,
    });

    this.setupEventHandlers();
  }

  /**
   * Set up event handlers
   */
  private setupEventHandlers(): void {
    // Turn-taking events
    this.turnTaking.onStateChange((state) => {
      this.callbacks.onStateChange?.(state);
    });

    this.turnTaking.onTranscript((speaker, text, isFinal) => {
      if (isFinal) {
        const entry: TranscriptEntry = {
          speaker,
          text,
          timestamp: Date.now(),
          isDiana: speaker === 'Diana',
        };
        this.transcript.push(entry);
        this.callbacks.onTranscript?.(entry);
      }
    });

    this.turnTaking.onDianaSpeaking((text) => {
      this.callbacks.onDianaSpeaking?.(text);
    });

    this.turnTaking.onError((error) => {
      this.callbacks.onError?.(error);
    });

    // Skribby events
    this.skribbyBot.on('joined', () => {
      this.callbacks.onMeetingJoined?.();
    });

    this.skribbyBot.on('left', () => {
      this.callbacks.onMeetingLeft?.();
      this.currentBotId = null;
    });
  }

  /**
   * Initialize the service
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      return;
    }

    try {
      await this.turnTaking.start();
      this.isInitialized = true;
    } catch (error) {
      throw new Error(`Failed to initialize Voice Diana: ${error}`);
    }
  }

  /**
   * Join a meeting
   */
  async joinMeeting(meetingUrl: string): Promise<string> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    const session = await this.skribbyBot.joinMeeting(meetingUrl);
    this.currentBotId = session.botId;
    
    return session.botId;
  }

  /**
   * Leave the current meeting
   */
  async leaveMeeting(): Promise<void> {
    if (this.skribbyBot.isInMeeting()) {
      await this.skribbyBot.leaveMeeting();
    }
    this.currentBotId = null;
  }

  /**
   * Handle Skribby webhook events
   */
  handleWebhook(event: SkribbyWebhookEvent): void {
    this.skribbyBot.handleWebhook(event);
  }

  /**
   * Set project context for Diana
   */
  setContext(context: ProjectContext): void {
    this.dianaBrain.setContext(context);
    this.turnTaking.setContext(context);
  }

  /**
   * Set event callbacks
   */
  setCallbacks(callbacks: VoiceDianaEventCallback): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  /**
   * Get current state
   */
  getState(): DianaState {
    return this.turnTaking.getState();
  }

  /**
   * Get transcript history
   */
  getTranscript(): TranscriptEntry[] {
    return [...this.transcript];
  }

  /**
   * Clear transcript
   */
  clearTranscript(): void {
    this.transcript = [];
    this.turnTaking.clearHistory();
  }

  /**
   * Check if in a meeting
   */
  isInMeeting(): boolean {
    return this.skribbyBot.isInMeeting();
  }

  /**
   * Get current bot ID
   */
  getBotId(): string | null {
    return this.currentBotId;
  }

  /**
   * Interrupt Diana (stop speaking)
   */
  interruptDiana(): void {
    this.turnTaking.interruptDiana();
  }

  /**
   * Simulate a transcript for testing
   */
  simulateTranscript(speaker: string, text: string): void {
    this.turnTaking.processTranscript(text, speaker, true);
  }

  /**
   * Shutdown the service
   */
  async shutdown(): Promise<void> {
    if (this.isInMeeting()) {
      await this.leaveMeeting();
    }
    this.turnTaking.stop();
    this.isInitialized = false;
  }
}

// Singleton instance
let voiceDianaInstance: VoiceDianaService | null = null;

export function getVoiceDianaService(): VoiceDianaService {
  if (!voiceDianaInstance) {
    const config: VoiceDianaConfig = {
      skribbyApiKey: process.env.SKRIBBY_API_KEY || '',
      deepgramApiKey: process.env.DEEPGRAM_API_KEY || '',
      cartesiaApiKey: process.env.CARTESIA_API_KEY || '',
      cartesiaVoiceId: process.env.CARTESIA_VOICE_ID || '',
      anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
    };

    // Validate required keys
    const missingKeys = [];
    if (!config.skribbyApiKey) missingKeys.push('SKRIBBY_API_KEY');
    if (!config.deepgramApiKey) missingKeys.push('DEEPGRAM_API_KEY');
    if (!config.cartesiaApiKey) missingKeys.push('CARTESIA_API_KEY');
    if (!config.cartesiaVoiceId) missingKeys.push('CARTESIA_VOICE_ID');
    if (!config.anthropicApiKey) missingKeys.push('ANTHROPIC_API_KEY');

    if (missingKeys.length > 0) {
      throw new Error(`Missing environment variables: ${missingKeys.join(', ')}`);
    }

    voiceDianaInstance = new VoiceDianaService(config);
  }
  return voiceDianaInstance;
}
