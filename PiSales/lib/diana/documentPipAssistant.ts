'use client';

export type DianaCalcProvider = 'gcp' | 'aws' | 'azure';

export type DianaArchitectureService = {
  id: string;
  name: string;
  serviceKey?: string;
  provider?: string;
  category?: string;
  config?: Record<string, any>; // User-defined config from architecture
  metadata?: any;
  costTier?: string;
};

const PROVIDER_NAMES: Record<DianaCalcProvider, string> = {
  gcp: 'Google Cloud',
  aws: 'AWS',
  azure: 'Azure',
};

const CALCULATOR_URLS: Record<DianaCalcProvider, string> = {
  gcp: 'https://cloud.google.com/products/calculator?hl=en',
  aws: 'https://calculator.aws/',
  azure: 'https://azure.microsoft.com/en-us/pricing/calculator/',
};

// API endpoint for AI-powered guidance
const DIANA_GUIDE_API = '/api/diana/calculator-guide';

// Cache for AI-generated guides to avoid repeated calls
const guideCache = new Map<string, any>();

async function fetchAIGuide(
  serviceName: string,
  serviceKey: string | undefined,
  provider: DianaCalcProvider,
  config?: Record<string, any>,
  category?: string
): Promise<any> {
  const cacheKey = `${provider}:${serviceKey || serviceName}`;
  if (guideCache.has(cacheKey)) {
    return guideCache.get(cacheKey);
  }

  try {
    const res = await fetch(DIANA_GUIDE_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        serviceName,
        serviceKey,
        provider,
        config,
        category,
      }),
    });

    if (!res.ok) {
      throw new Error(`API error: ${res.status}`);
    }

    const guide = await res.json();
    guideCache.set(cacheKey, guide);
    return guide;
  } catch (err) {
    console.error('Failed to fetch AI guide:', err);
    return null;
  }
}

let pipWindow: Window | null = null;
let popupWindow: Window | null = null;

function getDocumentPiP(): any {
  return (window as any).documentPictureInPicture;
}

function hasPiP(): boolean {
  const dpiP = getDocumentPiP();
  return !!dpiP?.requestWindow;
}

function openPopup(): Window | null {
  const width = 380;
  const height = 640;
  const left = Math.max(0, Math.round((window.screenX || 0) + ((window.outerWidth || width) - width) - 24));
  const top = Math.max(0, Math.round((window.screenY || 0) + 72));

  const w = window.open(
    '',
    'diana-assistant',
    `toolbar=no,location=no,status=no,menubar=no,scrollbars=no,resizable=yes,width=${width},height=${height},left=${left},top=${top}`
  );

  if (!w) return null;
  try {
    w.opener = null;
    w.focus();
  } catch {}
  return w;
}

function ensureBaseStyles(targetDoc: Document) {
  const style = targetDoc.createElement('style');
  style.textContent = `
    html, body { width: 100%; height: 100%; margin: 0; padding: 0; overflow: hidden; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 13px; }
    .wrap { height: 100%; display: flex; flex-direction: column; background: #f8fafc; }
    .hdr { padding: 12px 14px; color: #fff; display:flex; align-items:center; justify-content:space-between; }
    .hdr.gcp { background: linear-gradient(135deg, #4285f4, #1a73e8); }
    .hdr.aws { background: linear-gradient(135deg, #ff9900, #ec7211); }
    .hdr.azure { background: linear-gradient(135deg, #0078d4, #005a9e); }
    .ttl { font-size: 14px; font-weight: 700; }
    .sub { font-size: 11px; opacity: .9; }
    .body { flex: 1; overflow: auto; padding: 12px; }
    .intro { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; margin-bottom: 12px; }
    .intro-ttl { font-size: 12px; font-weight: 700; color: #1e293b; margin-bottom: 6px; display: flex; align-items: center; gap: 6px; }
    .intro-txt { font-size: 12px; color: #64748b; line-height: 1.4; }
    .secT { font-size: 10px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: .08em; margin: 12px 0 8px; }
    .svc { border: 1px solid #e2e8f0; border-radius: 10px; background: #fff; margin-bottom: 8px; overflow: hidden; transition: all .15s; }
    .svc:hover { border-color: #cbd5e1; }
    .svc.active { border-color: #3b82f6; box-shadow: 0 0 0 2px rgba(59,130,246,.15); }
    .svcHdr { display:flex; align-items:center; justify-content:space-between; gap: 8px; cursor:pointer; padding: 10px 12px; }
    .svcNm { font-size: 13px; font-weight: 600; color: #1e293b; }
    .badge { font-size: 9px; padding: 2px 6px; border-radius: 999px; background: #dcfce7; color: #166534; border: 1px solid #bbf7d0; white-space: nowrap; font-weight: 600; }
    .badge.search { background: #dbeafe; color: #1d4ed8; border-color: #bfdbfe; }
    .details { display:none; padding: 0 12px 12px; border-top: 1px solid #f1f5f9; }
    .svc.active .details { display:block; }
    .searchBox { background: #f1f5f9; border-radius: 8px; padding: 10px 12px; margin-top: 10px; }
    .searchLbl { font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; margin-bottom: 4px; }
    .searchVal { font-size: 14px; font-weight: 700; color: #0f172a; font-family: 'SF Mono', Monaco, monospace; }
    .fieldList { margin-top: 12px; }
    .field { display: flex; align-items: flex-start; gap: 10px; padding: 8px 0; border-bottom: 1px solid #f1f5f9; }
    .field:last-child { border-bottom: none; }
    .fieldNum { width: 20px; height: 20px; border-radius: 50%; background: #e2e8f0; color: #64748b; font-size: 10px; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .fieldInfo { flex: 1; }
    .fieldName { font-size: 12px; font-weight: 600; color: #1e293b; }
    .fieldDesc { font-size: 11px; color: #64748b; margin-top: 2px; }
    .fieldRec { font-size: 11px; color: #059669; font-weight: 600; margin-top: 4px; display: flex; align-items: center; gap: 4px; }
    .fieldRec::before { content: '→'; }
    .tips { margin-top: 12px; padding: 10px 12px; background: #fffbeb; border: 1px solid #fef3c7; border-radius: 8px; }
    .tipsLbl { font-size: 10px; font-weight: 700; color: #92400e; text-transform: uppercase; margin-bottom: 6px; }
    .tipsList { margin: 0; padding-left: 16px; }
    .tipsList li { font-size: 11px; color: #78350f; margin: 3px 0; line-height: 1.35; }
    .openCalc { padding: 6px 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,.4); background: rgba(255,255,255,.15); color: #fff; cursor: pointer; font-size: 11px; font-weight: 700; transition: background .15s; }
    .openCalc:hover { background: rgba(255,255,255,.25); }
    .empty { padding: 24px 12px; text-align: center; color: #94a3b8; font-size: 12px; }
    .arrow { transition: transform .15s; }
    .svc.active .arrow { transform: rotate(90deg); }
  `;
  targetDoc.head.appendChild(style);
}

function cloneStyles(targetDoc: Document) {
  const nodes = Array.from(document.head.querySelectorAll('link[rel="stylesheet"], style'));
  for (const node of nodes) {
    if (node.tagName.toLowerCase() === 'link') {
      const link = node as HTMLLinkElement;
      const cloned = targetDoc.createElement('link');
      cloned.rel = 'stylesheet';
      cloned.href = link.href;
      targetDoc.head.appendChild(cloned);
    } else {
      targetDoc.head.appendChild(node.cloneNode(true));
    }
  }
}

function ensurePopupShell(targetDoc: Document) {
  targetDoc.open();
  targetDoc.write('<!doctype html><html><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head><body></body></html>');
  targetDoc.close();
  targetDoc.title = 'Diana Assistant';
  cloneStyles(targetDoc);
  ensureBaseStyles(targetDoc);
}

function getServiceKey(svc: DianaArchitectureService): string {
  const base = svc.serviceKey || svc.name || '';
  return base.toLowerCase().replace(/\s+/g, '_');
}

function getConfigRecommendation(svc: DianaArchitectureService, fieldName: string): string | null {
  // Extract recommendations from architecture config
  const config = svc.config || svc.metadata || {};
  const fieldLower = fieldName.toLowerCase();
  
  // Try to match config keys to field names
  for (const [key, value] of Object.entries(config)) {
    const keyLower = key.toLowerCase();
    if (keyLower.includes(fieldLower) || fieldLower.includes(keyLower)) {
      if (value !== null && value !== undefined && value !== '') {
        return String(value);
      }
    }
  }
  
  // Check for common config patterns
  if (fieldLower.includes('region') && config.region) return config.region;
  if (fieldLower.includes('instance') && config.instanceType) return config.instanceType;
  if (fieldLower.includes('machine') && (config.machineType || config.instanceType)) return config.machineType || config.instanceType;
  if (fieldLower.includes('storage') && config.storageSize) return `${config.storageSize} GB`;
  if (fieldLower.includes('memory') && config.memory) return config.memory;
  if (fieldLower.includes('cpu') && config.cpu) return `${config.cpu} vCPUs`;
  
  return null;
}

function renderGuideContent(guide: any, svc: DianaArchitectureService): string {
  if (!guide || guide.error) {
    return `
      <div class="searchBox">
        <div class="searchLbl">Search in calculator</div>
        <div class="searchVal">${svc.name.replace(/_/g, ' ')}</div>
      </div>
      <div style="margin-top:12px; color:#64748b; font-size:11px;">
        Search for this service in the calculator and configure based on your architecture requirements.
      </div>
    `;
  }

  const fieldsHtml = (guide.fields || []).map((f: any, i: number) => {
    const recHtml = f.recommended ? `<div class="fieldRec">${f.recommended}</div>` : '';
    const importance = f.importance === 'required' ? ' <span style="color:#dc2626;">*</span>' : '';
    return `
      <div class="field">
        <div class="fieldNum">${i + 1}</div>
        <div class="fieldInfo">
          <div class="fieldName">${f.field}${importance}</div>
          <div class="fieldDesc">${f.description}</div>
          ${recHtml}
        </div>
      </div>
    `;
  }).join('');

  const tipsHtml = (guide.tips || []).length > 0 ? `
    <div class="tips">
      <div class="tipsLbl">💡 Tips</div>
      <ul class="tipsList">
        ${guide.tips.map((t: string) => `<li>${t}</li>`).join('')}
      </ul>
    </div>
  ` : '';

  const costFactorsHtml = (guide.costFactors || []).length > 0 ? `
    <div style="margin-top:10px; padding:8px 10px; background:#fef2f2; border:1px solid #fecaca; border-radius:8px;">
      <div style="font-size:10px; font-weight:700; color:#991b1b; text-transform:uppercase; margin-bottom:4px;">💰 Cost Factors</div>
      <ul style="margin:0; padding-left:16px;">
        ${guide.costFactors.map((c: string) => `<li style="font-size:11px; color:#7f1d1d; margin:2px 0;">${c}</li>`).join('')}
      </ul>
    </div>
  ` : '';

  return `
    <div class="searchBox">
      <div class="searchLbl">Search in calculator</div>
      <div class="searchVal">${guide.searchTerm || svc.name.replace(/_/g, ' ')}</div>
    </div>
    ${guide.calculatorSection ? `<div style="margin-top:6px; font-size:11px; color:#64748b;">Section: ${guide.calculatorSection}</div>` : ''}
    <div class="fieldList">
      ${fieldsHtml}
    </div>
    ${tipsHtml}
    ${costFactorsHtml}
  `;
}

function render(pipDoc: Document, provider: DianaCalcProvider, services: DianaArchitectureService[]) {
  console.log('[Diana Popup] Rendering with provider:', provider);
  console.log('[Diana Popup] All services received:', services);
  
  // Filter services - include services with matching provider OR no provider set
  const relevant = services.filter(s => {
    const p = (s.provider || '').toLowerCase();
    const match = !p || p === provider;
    console.log(`[Diana Popup] Service "${s.name}" provider="${p}" match=${match}`);
    return match;
  });
  
  console.log('[Diana Popup] Relevant services after filter:', relevant);

  const itemsHtml = relevant.length
    ? relevant
        .map((s, idx) => {
          return `
            <div class="svc" data-svc="${s.id}" data-idx="${idx}" data-service-key="${getServiceKey(s)}" data-service-name="${s.name}" data-category="${s.category || ''}">
              <div class="svcHdr">
                <div class="svcNm">${s.name}</div>
                <div style="display:flex; align-items:center; gap:6px;">
                  <span class="badge">AI Guide</span>
                  <span class="arrow">▶</span>
                </div>
              </div>
              <div class="details" id="details-${idx}">
                <div class="loading" style="padding:20px; text-align:center; color:#64748b;">
                  <div style="font-size:12px;">🤖 Diana is analyzing this service...</div>
                  <div style="font-size:11px; margin-top:4px; opacity:0.7;">Getting personalized calculator guidance</div>
                </div>
              </div>
            </div>
          `;
        })
        .join('')
    : `<div class="empty">No ${PROVIDER_NAMES[provider]} services in your architecture.<br/>Add services to the canvas first.</div>`;

  pipDoc.body.innerHTML = `
    <div class="wrap">
      <div class="hdr ${provider}">
        <div>
          <div class="ttl">Diana Pricing Guide</div>
          <div class="sub">${PROVIDER_NAMES[provider]} Calculator Assistant</div>
        </div>
        <div style="display:flex; align-items:center; gap: 8px;">
          <button class="openCalc" id="openCalc">Open Calculator</button>
        </div>
      </div>
      <div class="body">
        <div class="intro">
          <div class="intro-ttl">📋 How to use</div>
          <div class="intro-txt">Click a service below to see what to fill in the ${PROVIDER_NAMES[provider]} calculator. Search terms and field guidance are based on your architecture.</div>
        </div>
        <div class="secT">Your Services (${relevant.length})</div>
        <div id="svcList">${itemsHtml}</div>
      </div>
    </div>
  `;

  // Toggle service details on click and fetch AI guidance
  const svcEls = Array.from(pipDoc.querySelectorAll('.svc'));
  for (const el of svcEls) {
    const header = el.querySelector('.svcHdr') as HTMLElement | null;
    if (!header) continue;
    
    let guideLoaded = false;
    
    header.addEventListener('click', async () => {
      const wasActive = el.classList.contains('active');
      // Close all others
      svcEls.forEach(s => s.classList.remove('active'));
      
      // Toggle current
      if (!wasActive) {
        el.classList.add('active');
        
        // Fetch AI guide if not already loaded
        if (!guideLoaded) {
          const idx = el.getAttribute('data-idx');
          const serviceKey = el.getAttribute('data-service-key') || '';
          const serviceName = el.getAttribute('data-service-name') || '';
          const category = el.getAttribute('data-category') || '';
          const detailsEl = pipDoc.getElementById(`details-${idx}`);
          
          if (detailsEl) {
            // Find the service from our list
            const svc = relevant.find((_s, i) => i === Number(idx));
            
            // Call AI API for dynamic guidance
            const guide = await fetchAIGuide(
              serviceName,
              serviceKey,
              provider,
              svc?.config,
              category
            );
            
            // Render the guide content
            if (svc) {
              detailsEl.innerHTML = renderGuideContent(guide, svc);
            }
            guideLoaded = true;
          }
        }
      }
    });
  }

  // Open calculator button
  const openCalc = pipDoc.getElementById('openCalc') as HTMLButtonElement | null;
  if (openCalc) {
    openCalc.addEventListener('click', () => {
      try {
        (pipDoc.defaultView || window).open(CALCULATOR_URLS[provider], '_blank', 'noopener,noreferrer');
      } catch {}
    });
  }
}

export async function openDianaAssistantPiP(args: {
  provider: DianaCalcProvider;
  services: DianaArchitectureService[];
}): Promise<boolean> {
  // Prefer Document Picture-in-Picture when supported (Chrome/Edge).
  if (hasPiP()) {
    try {
      if (!pipWindow || pipWindow.closed) {
        const dpiP = getDocumentPiP();
        pipWindow = await dpiP.requestWindow({ width: 380, height: 640 });

        const targetDoc = pipWindow.document;
        targetDoc.title = 'Diana Assistant';
        cloneStyles(targetDoc);
        ensureBaseStyles(targetDoc);

        pipWindow.addEventListener('pagehide', () => {
          pipWindow = null;
        });
        pipWindow.addEventListener('unload', () => {
          pipWindow = null;
        });
      }

      render(pipWindow.document, args.provider, args.services);
      return true;
    } catch (e) {
      console.error('Document PiP failed:', e);
      // Fall through to popup fallback.
    }
  }

  // Cross-browser fallback (e.g., Brave): a small persistent popup window.
  try {
    if (!popupWindow || popupWindow.closed) {
      popupWindow = openPopup();
      if (!popupWindow) {
        console.warn('Diana assistant popup was blocked. Allow popups for this site (PiSales) to keep the assistant floating across tabs.');
        return false;
      }
      ensurePopupShell(popupWindow.document);
      popupWindow.addEventListener('beforeunload', () => {
        popupWindow = null;
      });
    }

    render(popupWindow.document, args.provider, args.services);
    try {
      popupWindow.focus();
    } catch {}
    return true;
  } catch (e) {
    console.error('Popup assistant failed:', e);
    return false;
  }
}
