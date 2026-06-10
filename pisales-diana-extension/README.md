# Diana - Cloud Calculator Assistant

AI-powered Chrome/Brave extension that provides real-time recommendations while you configure GCP Pricing Calculator.

## Features

- 🤖 **AI-Powered Analysis** - Uses Claude AI to analyze your calculator configuration
- 👁️ **Real-time Detection** - Automatically detects inputs as you fill the calculator
- 💡 **Smart Recommendations** - Provides field-specific suggestions
- 💰 **Cost Optimization Tips** - Highlights ways to reduce costs
- ⚠️ **Warnings** - Alerts you about expensive options

## Installation (Brave/Chrome)

1. Download or clone this extension folder
2. Open Brave and go to `brave://extensions/` (or `chrome://extensions/`)
3. Enable **"Developer mode"** (toggle in top right)
4. Click **"Load unpacked"**
5. Select the `pisales-diana-extension` folder
6. The Diana icon should appear in your toolbar

## Setup

1. Click the Diana extension icon
2. Enter your **Anthropic API key** (get one at https://console.anthropic.com/)
3. Click **Save**
4. Click **"Open GCP Calculator"** or navigate to https://cloud.google.com/products/calculator

## How to Use

1. Open the GCP Pricing Calculator
2. Diana panel appears in the top-right corner
3. Start configuring a service (Compute Engine, BigQuery, etc.)
4. Diana automatically detects your inputs
5. Click **"✨ Analyze with AI"** to get recommendations
6. Diana will provide:
   - Assessment of your current configuration
   - Specific field recommendations
   - Cost optimization tips
   - Warnings about expensive options

## Extension Structure

```
pisales-diana-extension/
├── manifest.json           # Extension configuration
├── background/
│   └── background.js       # Service worker - handles Claude API calls
├── popup/
│   ├── popup.html          # Extension popup UI
│   ├── popup.css           # Popup styles
│   └── popup.js            # Popup logic (API key management)
├── content/
│   ├── gcp-calculator.js   # Content script for GCP Calculator
│   └── diana-overlay.css   # Diana panel styles
└── icons/
    └── icon*.png           # Extension icons
```

## API Key

This extension requires an Anthropic API key to function. Your key is:
- Stored locally in your browser (never sent anywhere except Anthropic)
- Used only for Claude API calls
- Can be removed by clearing extension storage

Get an API key: https://console.anthropic.com/

## Troubleshooting

### Diana panel doesn't appear
- Make sure you're on `https://cloud.google.com/products/calculator`
- Try refreshing the page
- Check that the extension is enabled in `brave://extensions/`

### "API key needed" error
- Click the Diana extension icon and enter your Anthropic API key
- Make sure the key starts with `sk-ant-`

### Analysis fails
- Check your API key is valid
- Check your Anthropic account has credits
- Check browser console for error details (F12 → Console)

## Privacy

- Your API key is stored locally only
- Calculator inputs are sent to Claude API for analysis
- No data is stored on external servers
- No analytics or tracking

## License

MIT - Use freely
