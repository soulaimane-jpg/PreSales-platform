// Diana - STABLE Cloud Calculator Assistant
// Same inputs = Same outputs via caching + deterministic prompts

const CLAUDE_API_URL = 'https://api.anthropic.com/v1/messages';
const CLAUDE_MODEL = 'claude-sonnet-4-20250514';
const API_KEY = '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';

// ============================================================================
// REGION DATABASE - Deterministic region mapping
// ============================================================================
const REGION_MAP = {
  'saudi': { code: 'me-central2', name: 'Dammam, Saudi Arabia' },
  'saudi arabia': { code: 'me-central2', name: 'Dammam, Saudi Arabia' },
  'dammam': { code: 'me-central2', name: 'Dammam, Saudi Arabia' },
  'riyadh': { code: 'me-central2', name: 'Dammam, Saudi Arabia' },
  'jeddah': { code: 'me-central2', name: 'Dammam, Saudi Arabia' },
  'qatar': { code: 'me-central1', name: 'Doha, Qatar' },
  'doha': { code: 'me-central1', name: 'Doha, Qatar' },
  'uae': { code: 'me-central1', name: 'Doha (nearest to UAE)' },
  'dubai': { code: 'me-central1', name: 'Doha (nearest to UAE)' },
  'bahrain': { code: 'me-south1', name: 'Bahrain' },
  'india': { code: 'asia-south1', name: 'Mumbai, India' },
  'mumbai': { code: 'asia-south1', name: 'Mumbai, India' },
  'singapore': { code: 'asia-southeast1', name: 'Singapore' },
  'london': { code: 'europe-west2', name: 'London, UK' },
  'uk': { code: 'europe-west2', name: 'London, UK' },
  'frankfurt': { code: 'europe-west3', name: 'Frankfurt, Germany' },
  'germany': { code: 'europe-west3', name: 'Frankfurt, Germany' },
  'us': { code: 'us-central1', name: 'Iowa, US' },
  'usa': { code: 'us-central1', name: 'Iowa, US' },
};

// ============================================================================
// WORKLOAD RULES - Deterministic sizing
// ============================================================================
const WORKLOAD_RULES = {
  'static_website': {
    storage: '5 GB',
    storageClass: 'Standard',
    dataTransfer: '10 GB',
    machineType: null
  },
  'small_website': {
    storage: '20 GB',
    storageClass: 'Standard',
    dataTransfer: '50 GB',
    machineType: 'e2-micro'
  },
  'web_app': {
    storage: '50 GB',
    storageClass: 'Standard',
    dataTransfer: '100 GB',
    machineType: 'e2-small'
  },
  'ecommerce': {
    storage: '100 GB',
    storageClass: 'Standard',
    dataTransfer: '500 GB',
    machineType: 'e2-medium'
  },
  'api_backend': {
    storage: '50 GB',
    storageClass: 'Standard',
    dataTransfer: '200 GB',
    machineType: 'e2-medium'
  }
};

// ============================================================================
// CACHE SYSTEM - Same inputs = Same outputs
// ============================================================================
let cache = {};
let userContext = {};

async function loadCache() {
  try {
    const data = await chrome.storage.local.get(['dianaCache', 'dianaContext']);
    cache = data.dianaCache || {};
    userContext = data.dianaContext || {};
  } catch (e) {}
}

async function saveCache() {
  try {
    await chrome.storage.local.set({ dianaCache: cache, dianaContext: userContext });
  } catch (e) {}
}

function hashKey(obj) {
  const str = JSON.stringify(obj, Object.keys(obj).sort());
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash = hash & hash;
  }
  return 'h' + Math.abs(hash).toString(36);
}

// ============================================================================
// PARSE USER REQUIREMENTS - Deterministic extraction
// ============================================================================
function parseRequirements(text) {
  const req = {
    region: null,
    regionName: null,
    workload: 'static_website',
    raw: text
  };
  
  const lower = text.toLowerCase();
  
  // Find region
  for (const [key, val] of Object.entries(REGION_MAP)) {
    if (lower.includes(key)) {
      req.region = val.code;
      req.regionName = val.name;
      break;
    }
  }
  
  // Find workload type
  if (/e-?commerce|shop|store/i.test(text)) {
    req.workload = 'ecommerce';
  } else if (/api|backend|server/i.test(text)) {
    req.workload = 'api_backend';
  } else if (/web\s*app|application/i.test(text)) {
    req.workload = 'web_app';
  } else if (/static|simple|basic/i.test(text)) {
    req.workload = 'static_website';
  }
  
  return req;
}

// ============================================================================
// MESSAGE HANDLERS
// ============================================================================
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message).then(sendResponse);
  return true;
});

async function handleMessage(message) {
  await loadCache();
  
  switch (message.type) {
    case 'RECOMMEND_SERVICES':
      return await recommendServices(message.data);
    case 'ANALYZE_CONFIG':
      return await analyzeConfig(message.data);
    case 'GET_SETTINGS':
      return { systemPrompt: userContext.rawRequirements || '' };
    case 'SAVE_SETTINGS':
      userContext.rawRequirements = message.systemPrompt;
      userContext.parsed = parseRequirements(message.systemPrompt);
      saveCache();
      return { success: true };
    case 'CLEAR_CACHE':
      cache = {};
      saveCache();
      return { success: true };
    default:
      return { error: true, message: 'Unknown' };
  }
}

// ============================================================================
// RECOMMEND SERVICES - Deterministic
// ============================================================================
async function recommendServices(data) {
  const { systemPrompt } = data;
  
  if (!systemPrompt) {
    return { error: true, message: 'Please enter requirements' };
  }
  
  // Parse requirements
  const req = parseRequirements(systemPrompt);
  userContext.rawRequirements = systemPrompt;
  userContext.parsed = req;
  saveCache();
  
  // Check cache
  const cacheKey = hashKey({ type: 'recommend', req });
  if (cache[cacheKey]) {
    console.log('[Diana] Cache hit for recommendations');
    return { success: true, recommendations: cache[cacheKey], fromCache: true };
  }
  
  // Build deterministic prompt
  const workloadRules = WORKLOAD_RULES[req.workload] || WORKLOAD_RULES.static_website;
  
  const prompt = `You are Diana. Give EXACT GCP service recommendations.

USER WANTS: ${systemPrompt}

DETECTED:
- Region: ${req.region ? `${req.region} (${req.regionName})` : 'Not specified - use us-central1'}
- Workload: ${req.workload}

EXACT SIZING RULES FOR ${req.workload.toUpperCase()}:
- Storage: ${workloadRules.storage}
- Storage Class: ${workloadRules.storageClass}
- Data Transfer: ${workloadRules.dataTransfer}
${workloadRules.machineType ? `- Machine Type: ${workloadRules.machineType}` : ''}

GCP REGION CODES:
- Saudi Arabia = me-central2 (Dammam)
- Qatar = me-central1 (Doha)

RESPOND WITH THIS EXACT JSON FORMAT:
{
  "summary": "Brief summary of what user needs",
  "region": {
    "suggested": "${req.region || 'us-central1'}",
    "reason": "${req.regionName || 'Default US region'}"
  },
  "services": [
    {
      "name": "Cloud Storage",
      "purpose": "Store static files",
      "searchTerm": "Cloud Storage",
      "exactSettings": [
        {"field": "Location type", "value": "Region"},
        {"field": "Location", "value": "${req.region || 'us-central1'}"},
        {"field": "Storage class", "value": "${workloadRules.storageClass}"},
        {"field": "Total amount of storage", "value": "${workloadRules.storage.replace(' GB', '')}"},
        {"field": "Data Transfer within Google Cloud", "value": "0"},
        {"field": "Source region", "value": "Same region"},
        {"field": "Destination region", "value": "Same region"}
      ]
    }
  ]
}

Return ONLY valid JSON. Use the exact values I provided above.`;

  try {
    const response = await callClaude(prompt);
    const result = parseJsonResponse(response);
    
    // Store in cache
    cache[cacheKey] = result;
    saveCache();
    
    return { success: true, recommendations: result };
  } catch (error) {
    return { error: true, message: error.message };
  }
}

// ============================================================================
// ANALYZE CONFIG - Deterministic field comparison
// ============================================================================
async function analyzeConfig(data) {
  const { serviceName, currentInputs, systemPrompt } = data;
  
  // Get user requirements
  const req = systemPrompt ? parseRequirements(systemPrompt) : (userContext.parsed || {});
  const workloadRules = WORKLOAD_RULES[req.workload] || WORKLOAD_RULES.static_website;
  
  // Check cache
  const cacheKey = hashKey({ type: 'analyze', service: serviceName, inputs: currentInputs, req });
  if (cache[cacheKey]) {
    console.log('[Diana] Cache hit for analysis');
    return { success: true, analysis: cache[cacheKey], fromCache: true };
  }
  
  // Format fields
  const fieldsStr = Object.entries(currentInputs || {})
    .map(([k, v]) => `"${k}": "${v}"`)
    .join('\n');
  
  const prompt = `You are Diana. Analyze this GCP configuration and tell me what to CHANGE.

SERVICE: ${serviceName || 'Unknown'}

USER REQUIREMENTS: ${req.raw || 'Not specified'}
TARGET REGION: ${req.region ? `${req.region} (${req.regionName})` : 'Not specified'}
WORKLOAD TYPE: ${req.workload}

CURRENT CONFIGURATION:
${fieldsStr || '(no fields)'}

CORRECT VALUES FOR THIS WORKLOAD:
- Region: ${req.region || 'us-central1'}
- Storage: ${workloadRules.storage}
- Storage Class: ${workloadRules.storageClass}

TASK: Compare current values to correct values. Return ONLY fields that need to change.

GCP REGIONS:
- Saudi Arabia = me-central2 (Dammam) 
- Qatar = me-central1 (Doha)

RESPOND WITH THIS EXACT JSON:
{
  "assessment": "Brief assessment",
  "recommendations": [
    {
      "field": "Field name exactly as shown above",
      "current": "Current value from above",
      "suggested": "Exact value to change to",
      "reason": "Why"
    }
  ]
}

RULES:
1. ONLY include fields that are WRONG
2. If region is wrong for Saudi Arabia, suggest me-central2 (Dammam)
3. Use exact field names from the configuration above
4. Return empty recommendations array if everything is correct`;

  try {
    const response = await callClaude(prompt);
    const result = parseJsonResponse(response);
    
    // Transform and filter
    if (result.recommendations) {
      result.recommendations = result.recommendations
        .filter(r => r.current && r.suggested && r.current.toLowerCase() !== r.suggested.toLowerCase())
        .map(r => ({
          field: r.field,
          suggestion: `${r.current} → ${r.suggested}`,
          reason: r.reason,
          needsChange: true
        }));
    }
    
    // Store in cache
    cache[cacheKey] = result;
    saveCache();
    
    return { success: true, analysis: result };
  } catch (error) {
    return { error: true, message: error.message };
  }
}

// ============================================================================
// UTILITIES
// ============================================================================
async function callClaude(prompt) {
  const response = await fetch(CLAUDE_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': API_KEY,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      max_tokens: 1500,
      temperature: 0, // Deterministic - no randomness
      messages: [{ role: 'user', content: prompt }]
    })
  });

  if (!response.ok) {
    throw new Error('API Error: ' + response.status);
  }

  const result = await response.json();
  return result.content?.[0]?.text || '';
}

function parseJsonResponse(text) {
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      return JSON.parse(jsonMatch[0]);
    } catch (e) {
      console.error('[Diana] JSON parse error:', e);
    }
  }
  return { summary: 'Parse error', services: [], recommendations: [] };
}

console.log('[Diana BG] Stable recommendations ready');
