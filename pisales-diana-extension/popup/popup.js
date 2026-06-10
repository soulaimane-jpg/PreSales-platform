// Diana - Calculator Assistant Popup

document.addEventListener('DOMContentLoaded', async () => {
  const systemPrompt = document.getElementById('system-prompt');
  const btnSavePrompt = document.getElementById('btn-save-prompt');
  const saveStatus = document.getElementById('save-status');
  const btnOpenCalc = document.getElementById('btn-open-calc');

  // Load saved prompt
  const settings = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });
  if (settings.systemPrompt) {
    systemPrompt.value = settings.systemPrompt;
  }

  // Save prompt
  btnSavePrompt.addEventListener('click', async () => {
    const prompt = systemPrompt.value.trim();
    await chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', systemPrompt: prompt });
    saveStatus.textContent = '✓ Saved!';
    saveStatus.className = 'status-msg success';
    setTimeout(() => { saveStatus.textContent = ''; }, 2000);
  });

  // Open GCP Calculator
  btnOpenCalc.addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://cloud.google.com/products/calculator?hl=en' });
  });
});
