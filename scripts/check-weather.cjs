#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const ENV_CANDIDATES = ['.env.local', '.env'];

function applyEnvFile(file) {
  const fullPath = path.resolve(process.cwd(), file);
  if (!fs.existsSync(fullPath)) {
    return;
  }

  const contents = fs.readFileSync(fullPath, 'utf8');
  contents.split(/\r?\n/).forEach((line) => {
    if (!line || line.trim().startsWith('#')) return;
    const idx = line.indexOf('=');
    if (idx === -1) return;
    const key = line.slice(0, idx).trim();
    if (!key || Object.prototype.hasOwnProperty.call(process.env, key)) return;
    const rawValue = line.slice(idx + 1).trim();
    const value = rawValue.replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
    process.env[key] = value;
  });
}

ENV_CANDIDATES.forEach(applyEnvFile);

const apiKey = process.env.OPENWEATHERMAP_API_KEY;
if (!apiKey) {
  console.error('Missing OPENWEATHERMAP_API_KEY. Add it to .env.local and rerun this script.');
  process.exit(1);
}

const locationArg = process.argv.slice(2).join(' ').trim();
const location = locationArg || 'Atlanta, GA';

const isLatLng = (value) => {
  if (!value) return false;
  const normalized = value.replace(/\s/g, '');
  const regex = /^-?([1-8]?\d(\.\d+)?|90(\.0+)?),-?(180(\.0+)?|((1[0-7]\d)|([1-9]?\d))(\.\d+)?)$/;
  return regex.test(normalized);
};

let query = '';
if (isLatLng(location)) {
  const [lat, lon] = location.split(',');
  query = `lat=${lat.trim()}&lon=${lon.trim()}`;
} else {
  query = `q=${encodeURIComponent(location)}`;
}

const url = `https://api.openweathermap.org/data/2.5/weather?${query}&appid=${apiKey}&units=imperial`;

(async () => {
  try {
    const response = await fetch(url);
    const body = await response.json();

    if (!response.ok) {
      console.error(`[${response.status}] ${body.message ?? 'Unknown error from OpenWeatherMap.'}`);
      process.exit(response.status === 401 ? 2 : 3);
    }

    const summary = body.weather?.[0];
    const temperature = body.main?.temp;
    console.log(`✔ Weather API check succeeded for "${location}".`);
    if (summary && typeof temperature === 'number') {
      console.log(`   → ${summary.description} · ${Math.round(temperature)}°F`);
    }
    process.exit(0);
  } catch (error) {
    console.error('Request to OpenWeatherMap failed:', error?.message ?? error);
    process.exit(4);
  }
})();
