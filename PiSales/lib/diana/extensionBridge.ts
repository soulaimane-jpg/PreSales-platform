/**
 * PiSales Diana Extension Bridge
 * Handles communication between PiSales app and the Diana Chrome extension
 */

export type DianaProvider = 'gcp' | 'aws' | 'azure';

export interface DianaService {
  id: string;
  name: string;
  serviceKey?: string;
  provider?: DianaProvider;
  category?: string;
  config?: Record<string, any>;
  metadata?: any;
  costTier?: string;
}

export interface DianaExtensionState {
  isInstalled: boolean;
  isConnected: boolean;
  version?: string;
  servicesCount?: number;
}

// Check if Diana extension is installed
export function isDianaExtensionInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  return !!(window as any).__dianaExtension?.isInstalled;
}

// Get extension state
export async function getDianaExtensionState(): Promise<DianaExtensionState> {
  if (typeof window === 'undefined') {
    return { isInstalled: false, isConnected: false };
  }

  const ext = (window as any).__dianaExtension;
  if (!ext?.isInstalled) {
    return { isInstalled: false, isConnected: false };
  }

  try {
    const state = await ext.getState();
    return {
      isInstalled: true,
      isConnected: state.authState?.isLoggedIn || false,
      version: ext.version,
      servicesCount: state.architectureState?.services?.length || 0,
    };
  } catch {
    return { isInstalled: true, isConnected: false, version: ext.version };
  }
}

// Connect to Diana extension with user credentials
export async function connectDianaExtension(user: { name?: string; email?: string }, token?: string): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  const ext = (window as any).__dianaExtension;
  if (!ext?.connect) {
    // Try event-based connection
    return new Promise((resolve) => {
      const timeout = setTimeout(() => resolve(false), 3000);
      
      window.addEventListener('diana-extension-response', (e: any) => {
        if (e.detail?.type === 'LOGIN_RESPONSE') {
          clearTimeout(timeout);
          resolve(e.detail.success);
        }
      }, { once: true });

      window.dispatchEvent(new CustomEvent('pisales-diana-connect', {
        detail: { user, token }
      }));
    });
  }

  try {
    const response = await ext.connect(user, token);
    return response?.success || false;
  } catch {
    return false;
  }
}

// Disconnect from Diana extension
export async function disconnectDianaExtension(): Promise<void> {
  if (typeof window === 'undefined') return;

  const ext = (window as any).__dianaExtension;
  if (ext?.logout) {
    await ext.logout();
  } else {
    window.dispatchEvent(new CustomEvent('pisales-diana-logout'));
  }
}

// Send architecture services to Diana extension
export async function sendServicesToDiana(
  services: DianaService[],
  provider?: DianaProvider,
  projectName?: string
): Promise<{ success: boolean; servicesCount?: number }> {
  if (typeof window === 'undefined') {
    return { success: false };
  }

  const ext = (window as any).__dianaExtension;
  
  if (ext?.updateArchitecture) {
    try {
      const response = await ext.updateArchitecture(services, provider, projectName);
      return { success: response?.success || false, servicesCount: response?.servicesCount };
    } catch {
      return { success: false };
    }
  }

  // Fallback to event-based communication
  return new Promise((resolve) => {
    const timeout = setTimeout(() => resolve({ success: false }), 3000);
    
    window.addEventListener('diana-extension-response', (e: any) => {
      if (e.detail?.type === 'ARCHITECTURE_RESPONSE') {
        clearTimeout(timeout);
        resolve({ 
          success: e.detail.success, 
          servicesCount: e.detail.servicesCount 
        });
      }
    }, { once: true });

    window.dispatchEvent(new CustomEvent('pisales-diana-architecture', {
      detail: { services, provider, projectName }
    }));
  });
}

// Open calculator and send services to Diana
export async function openCalculatorWithDiana(
  provider: DianaProvider,
  services: DianaService[]
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  // First, send services to extension
  const result = await sendServicesToDiana(services, provider);
  
  if (!result.success) {
    console.warn('[Diana Bridge] Failed to send services to extension');
  }

  // Open calculator
  const urls: Record<DianaProvider, string> = {
    gcp: 'https://cloud.google.com/products/calculator?hl=en',
    aws: 'https://calculator.aws/',
    azure: 'https://azure.microsoft.com/en-us/pricing/calculator/',
  };

  window.open(urls[provider], '_blank', 'noopener,noreferrer');
  
  return result.success;
}

// Listen for extension ready event
export function onDianaExtensionReady(callback: (version: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handler = (e: any) => {
    callback(e.detail?.version || 'unknown');
  };

  window.addEventListener('diana-extension-ready', handler);
  
  // Check if already ready
  if ((window as any).__dianaExtension?.isInstalled) {
    callback((window as any).__dianaExtension.version || 'unknown');
  }

  return () => window.removeEventListener('diana-extension-ready', handler);
}

// Check extension availability with retry
export async function waitForDianaExtension(timeoutMs: number = 2000): Promise<boolean> {
  if (isDianaExtensionInstalled()) return true;

  return new Promise((resolve) => {
    const timeout = setTimeout(() => resolve(false), timeoutMs);
    
    const handler = () => {
      clearTimeout(timeout);
      resolve(true);
    };

    window.addEventListener('diana-extension-ready', handler, { once: true });
  });
}
