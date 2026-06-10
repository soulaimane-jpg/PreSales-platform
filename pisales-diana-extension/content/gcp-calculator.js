// Diana - GCP Calculator Content Script
// Stable field detection

(function() {
  'use strict';
  
  console.log('[Diana] Loading...');
  
  let dianaPanel = null;
  let currentService = '';
  let isAnalyzing = false;
  let systemPrompt = '';
  
  setTimeout(init, 1500);
  
  async function init() {
    console.log('[Diana] Initializing');
    
    try {
      const settings = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });
      systemPrompt = settings?.systemPrompt || '';
    } catch (e) {}
    
    createDianaPanel();
    setInterval(detectServiceName, 2000);
  }
  
  function detectServiceName() {
    const h1 = document.querySelector('h1');
    if (h1) {
      const text = h1.textContent?.trim();
      if (text && text.length < 50 && text !== currentService) {
        currentService = text;
        updateServiceDisplay();
      }
    }
  }
  
  function updateServiceDisplay() {
    const el = dianaPanel?.querySelector('.diana-service-name');
    if (el) el.textContent = currentService || 'GCP Calculator';
  }
  
  // STABLE FIELD DETECTION
  function getAllFields() {
    const fields = {};
    const seen = new Set();
    
    // Get the main content area
    const main = document.querySelector('main, [role="main"], .content') || document.body;
    
    // METHOD 1: Find all form-like containers
    main.querySelectorAll('[class*="field"], [class*="form"], [class*="input"], [class*="select"]').forEach(container => {
      if (!isVisible(container)) return;
      
      // Find label
      const labelEl = container.querySelector('label, [class*="label"], legend');
      if (!labelEl) return;
      
      const label = cleanLabel(labelEl.textContent);
      if (!label || label.length > 50 || seen.has(label)) return;
      
      // Find value
      let value = findValue(container, labelEl);
      if (value) {
        fields[label] = value;
        seen.add(label);
      }
    });
    
    // METHOD 2: Direct labeled inputs
    main.querySelectorAll('input, select, [role="listbox"], [role="combobox"]').forEach(el => {
      if (!isVisible(el)) return;
      
      const label = getLabel(el);
      if (!label || seen.has(label)) return;
      
      let value;
      if (el.tagName === 'INPUT') {
        value = el.value?.trim() || '(empty)';
      } else if (el.tagName === 'SELECT') {
        value = el.options?.[el.selectedIndex]?.text || '(not set)';
      } else {
        value = el.textContent?.trim()?.split('\n')[0] || '(not set)';
      }
      
      if (value && value.length < 100) {
        fields[label] = value;
        seen.add(label);
      }
    });
    
    // METHOD 3: Buttons with dropdowns
    main.querySelectorAll('button[aria-haspopup]').forEach(btn => {
      if (!isVisible(btn)) return;
      
      const label = getLabel(btn);
      if (!label || seen.has(label)) return;
      
      const value = btn.textContent?.trim();
      if (value && value.length < 80) {
        fields[label] = value;
        seen.add(label);
      }
    });
    
    console.log('[Diana] Fields detected:', Object.keys(fields).length, fields);
    return fields;
  }
  
  function findValue(container, labelEl) {
    // Input
    const input = container.querySelector('input:not([type="hidden"])');
    if (input && isVisible(input)) {
      return input.value?.trim() || '(empty)';
    }
    
    // Select
    const select = container.querySelector('select');
    if (select && isVisible(select)) {
      return select.options?.[select.selectedIndex]?.text || '(not set)';
    }
    
    // Material select
    const matSelect = container.querySelector('[class*="select-value"], [class*="selected"]');
    if (matSelect && matSelect !== labelEl) {
      const text = matSelect.textContent?.trim();
      if (text && text.length < 80) return text;
    }
    
    // Button dropdown
    const btn = container.querySelector('button');
    if (btn && isVisible(btn)) {
      const text = btn.textContent?.trim();
      if (text && text.length < 80) return text;
    }
    
    return null;
  }
  
  function getLabel(el) {
    // aria-label
    let label = el.getAttribute('aria-label');
    if (label) return cleanLabel(label);
    
    // aria-labelledby
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      const labelEl = document.getElementById(labelledBy);
      if (labelEl) return cleanLabel(labelEl.textContent);
    }
    
    // for attribute
    if (el.id) {
      const labelEl = document.querySelector(`label[for="${el.id}"]`);
      if (labelEl) return cleanLabel(labelEl.textContent);
    }
    
    // Parent search
    let parent = el.parentElement;
    for (let i = 0; i < 4 && parent; i++) {
      const labelEl = parent.querySelector('label, [class*="label"]');
      if (labelEl && labelEl !== el) {
        return cleanLabel(labelEl.textContent);
      }
      parent = parent.parentElement;
    }
    
    // Placeholder
    if (el.placeholder) return cleanLabel(el.placeholder);
    
    return null;
  }
  
  function isVisible(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }
  
  function cleanLabel(text) {
    if (!text) return null;
    return text.replace(/[*:•?]/g, '').replace(/\s+/g, ' ').trim();
  }
  
  function createDianaPanel() {
    if (dianaPanel) return;
    
    dianaPanel = document.createElement('div');
    dianaPanel.id = 'diana-panel';
    dianaPanel.innerHTML = `
      <div class="diana-container">
        <div class="diana-header">
          <div class="diana-title">
            <span class="diana-icon">🤖</span>
            <span>Diana</span>
          </div>
          <div class="diana-controls">
            <button class="diana-btn-minimize" title="Minimize">−</button>
            <button class="diana-btn-close" title="Close">×</button>
          </div>
        </div>
        <div class="diana-body">
          <div class="diana-service-name">${currentService || 'GCP Calculator'}</div>
          
          <div class="diana-prompt-section">
            <label>System Requirements:</label>
            <textarea class="diana-prompt-input" placeholder="e.g.: deploy static website in Saudi Arabia region">${systemPrompt}</textarea>
            <div class="diana-btn-row">
              <button class="diana-save-prompt">💾 Save</button>
              <button class="diana-recommend-btn">🎯 Recommend Services</button>
            </div>
          </div>
          
          <button class="diana-analyze-btn">✨ Analyze Current Config</button>
          
          <div class="diana-results"></div>
        </div>
        <div class="diana-footer">
          <span class="diana-status">🟢 Ready</span>
        </div>
      </div>
    `;
    
    document.body.appendChild(dianaPanel);
    
    dianaPanel.querySelector('.diana-btn-minimize').onclick = () => dianaPanel.classList.toggle('minimized');
    dianaPanel.querySelector('.diana-btn-close').onclick = () => dianaPanel.style.display = 'none';
    
    dianaPanel.querySelector('.diana-save-prompt').onclick = async () => {
      systemPrompt = dianaPanel.querySelector('.diana-prompt-input').value.trim();
      await chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', systemPrompt });
      showStatus('✓ Saved!');
    };
    
    dianaPanel.querySelector('.diana-recommend-btn').onclick = recommendServices;
    dianaPanel.querySelector('.diana-analyze-btn').onclick = analyzeConfig;
    
    makeDraggable();
  }
  
  function showStatus(msg) {
    const status = dianaPanel.querySelector('.diana-status');
    status.textContent = msg;
    setTimeout(() => { status.textContent = '🟢 Ready'; }, 2000);
  }
  
  function makeDraggable() {
    const header = dianaPanel.querySelector('.diana-header');
    let isDragging = false, offsetX, offsetY;
    
    header.onmousedown = (e) => {
      if (e.target.tagName === 'BUTTON') return;
      isDragging = true;
      offsetX = e.clientX - dianaPanel.offsetLeft;
      offsetY = e.clientY - dianaPanel.offsetTop;
    };
    
    document.onmousemove = (e) => {
      if (!isDragging) return;
      dianaPanel.style.left = (e.clientX - offsetX) + 'px';
      dianaPanel.style.top = (e.clientY - offsetY) + 'px';
      dianaPanel.style.right = 'auto';
    };
    
    document.onmouseup = () => isDragging = false;
  }
  
  async function recommendServices() {
    if (isAnalyzing) return;
    
    const prompt = dianaPanel.querySelector('.diana-prompt-input').value.trim();
    if (!prompt) {
      alert('Please enter your system requirements first');
      return;
    }
    
    isAnalyzing = true;
    const btn = dianaPanel.querySelector('.diana-recommend-btn');
    const results = dianaPanel.querySelector('.diana-results');
    
    btn.disabled = true;
    btn.textContent = '⏳ Analyzing...';
    results.innerHTML = '<div class="diana-loading">Analyzing...</div>';
    
    systemPrompt = prompt;
    await chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', systemPrompt });
    
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'RECOMMEND_SERVICES',
        data: { systemPrompt: prompt }
      });
      
      if (response.error) {
        results.innerHTML = `<div class="diana-error">Error: ${response.message}</div>`;
      } else {
        displayServiceRecommendations(response.recommendations, response.fromCache);
      }
    } catch (err) {
      results.innerHTML = `<div class="diana-error">Error: ${err.message}</div>`;
    }
    
    isAnalyzing = false;
    btn.disabled = false;
    btn.textContent = '🎯 Recommend Services';
  }
  
  async function analyzeConfig() {
    if (isAnalyzing) return;
    isAnalyzing = true;
    
    const btn = dianaPanel.querySelector('.diana-analyze-btn');
    const results = dianaPanel.querySelector('.diana-results');
    
    btn.disabled = true;
    btn.textContent = '⏳ Scanning...';
    results.innerHTML = '<div class="diana-loading">Detecting fields...</div>';
    
    const allFields = getAllFields();
    const fieldCount = Object.keys(allFields).length;
    
    if (fieldCount === 0) {
      results.innerHTML = '<div class="diana-error">No fields detected. Try scrolling to load more content.</div>';
      isAnalyzing = false;
      btn.disabled = false;
      btn.textContent = '✨ Analyze Current Config';
      return;
    }
    
    btn.textContent = '⏳ Analyzing...';
    results.innerHTML = `<div class="diana-loading">Found ${fieldCount} fields...</div>`;
    
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'ANALYZE_CONFIG',
        data: {
          serviceName: currentService,
          currentInputs: allFields,
          systemPrompt: systemPrompt
        }
      });
      
      if (response.error) {
        results.innerHTML = `<div class="diana-error">Error: ${response.message}</div>`;
      } else {
        displayConfigAnalysis(response.analysis, fieldCount, response.fromCache);
      }
    } catch (err) {
      results.innerHTML = `<div class="diana-error">Error: ${err.message}</div>`;
    }
    
    isAnalyzing = false;
    btn.disabled = false;
    btn.textContent = '✨ Analyze Current Config';
  }
  
  function displayServiceRecommendations(recs, fromCache = false) {
    const results = dianaPanel.querySelector('.diana-results');
    let html = '';
    
    if (fromCache) {
      html += `<div class="diana-cache-hit">⚡ Cached result</div>`;
    }
    
    if (recs.summary) {
      html += `<div class="diana-section diana-assessment"><h4>🎯 Summary</h4><p>${recs.summary}</p></div>`;
    }
    
    if (recs.region?.suggested) {
      html += `<div class="diana-section"><h4>🌍 Region</h4><p><strong>${recs.region.suggested}</strong> - ${recs.region.reason || ''}</p></div>`;
    }
    
    if (recs.services?.length) {
      html += `<div class="diana-section"><h4>📦 Services</h4>`;
      recs.services.forEach(s => {
        html += `<div class="diana-service-rec">
          <div class="diana-service-name-rec"><strong>${s.name}</strong></div>
          <div class="diana-service-purpose">${s.purpose}</div>`;
        
        if (s.exactSettings?.length) {
          html += `<div class="diana-exact-settings"><strong>Settings:</strong>`;
          s.exactSettings.forEach(setting => {
            html += `<div class="diana-setting">${setting.field}: <span class="diana-value">${setting.value}</span></div>`;
          });
          html += `</div>`;
        }
        html += `</div>`;
      });
      html += '</div>';
    }
    
    results.innerHTML = html || '<div class="diana-empty">No recommendations</div>';
  }
  
  function displayConfigAnalysis(analysis, fieldCount = 0, fromCache = false) {
    const results = dianaPanel.querySelector('.diana-results');
    let html = '';
    
    if (fromCache) {
      html += `<div class="diana-cache-hit">⚡ Cached result</div>`;
    }
    
    html += `<div class="diana-field-count">📊 ${fieldCount} fields analyzed</div>`;
    
    if (analysis.assessment) {
      html += `<div class="diana-section diana-assessment"><h4>📋 Assessment</h4><p>${analysis.assessment}</p></div>`;
    }
    
    const changes = analysis.recommendations?.filter(r => r.needsChange) || [];
    
    if (changes.length > 0) {
      html += `<div class="diana-section"><h4>💡 Changes Needed (${changes.length})</h4>`;
      changes.forEach(r => {
        html += `<div class="diana-rec">
          <div class="diana-rec-field"><strong>${r.field}</strong></div>
          <div class="diana-rec-change">${r.suggestion}</div>
          ${r.reason ? `<div class="diana-rec-reason">${r.reason}</div>` : ''}
        </div>`;
      });
      html += '</div>';
    } else {
      html += `<div class="diana-section"><p>✅ Configuration looks correct!</p></div>`;
    }
    
    results.innerHTML = html;
  }
})();
