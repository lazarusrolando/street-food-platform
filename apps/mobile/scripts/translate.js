const fs = require('fs');
const path = require('path');
const translate = require('google-translate-api-x');

// Target languages with their codes
const languages = [
  { code: 'ta', name: 'Tamil', target: 'ta' },
  { code: 'hi', name: 'Hindi', target: 'hi' },
  { code: 'te', name: 'Telugu', target: 'te' },
  { code: 'ml', name: 'Malayalam', target: 'ml' },
  { code: 'kn', name: 'Kannada', target: 'kn' },
  { code: 'bn', name: 'Bengali', target: 'bn' },
  { code: 'mr', name: 'Marathi', target: 'mr' },
  { code: 'gu', name: 'Gujarati', target: 'gu' }
];

// Read English source
const enPath = path.join(__dirname, '../src/i18n/en.json');
const enStrings = JSON.parse(fs.readFileSync(enPath, 'utf-8'));

// Flatten nested objects
function flatten(obj, prefix = '') {
  const result = {};
  for (const key in obj) {
    const value = obj[key];
    const newKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      Object.assign(result, flatten(value, newKey));
    } else {
      result[newKey] = value;
    }
  }
  return result;
}

// Unflatten back to nested structure
function unflatten(obj) {
  const result = {};
  for (const key in obj) {
    const parts = key.split('.');
    let current = result;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!current[parts[i]]) current[parts[i]] = {};
      current = current[parts[i]];
    }
    current[parts[parts.length - 1]] = obj[key];
  }
  return result;
}

const flatEn = flatten(enStrings);
const keys = Object.keys(flatEn);
const values = Object.values(flatEn);

async function translateToLanguage(lang) {
  console.log(`\nTranslating to ${lang.name} (${lang.code})...`);
  const translated = {};

  for (let i = 0; i < values.length; i++) {
    const key = keys[i];
    const text = values[i];

    try {
      const result = await translate(text, { to: lang.target, autoCorrect: true });
      translated[key] = result.text.trim();
    } catch (error) {
      console.error(`  Error translating "${key}":`, error.message);
      translated[key] = text; // Fallback to English
    }

    // Progress
    if ((i + 1) % 20 === 0 || i === values.length - 1) {
      console.log(`  ${i + 1}/${values.length} done`);
    }

    // Small delay to avoid rate limiting
    await new Promise(r => setTimeout(r, 50));
  }

  // Save translated file
  const output = unflatten(translated);
  const outPath = path.join(__dirname, `../src/i18n/${lang.code}.json`);
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2));
  console.log(`  Saved to ${lang.code}.json`);
}

async function main() {
  console.log('Starting translation of', keys.length, 'strings to', languages.length, 'languages');

  for (const lang of languages) {
    await translateToLanguage(lang);
  }

  console.log('\nAll translations complete!');
}

main().catch(console.error);