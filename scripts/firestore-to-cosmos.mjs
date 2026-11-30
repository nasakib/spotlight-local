#!/usr/bin/env node
/**
 * Convert the Firestore REST export into Cosmos DB-friendly JSONL.
 *
 *   node scripts/firestore-to-cosmos.mjs <inputDir> <outputDir> [partitionKey]
 *
 * Input:  the *.jsonl files produced by the Firestore REST export
 *         (each line is a raw Firestore document: { name, fields, createTime, updateTime })
 * Output: one JSONL per collection with a top-level "id" and, for subcollections,
 *         "_parentPath". Import with the Cosmos DB Data Migration tool or
 *         "cosmosdb-migration" (bulk), using /id as the partition key.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export function unwrapValue(value) {
  if (!value || typeof value !== 'object') return null;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('booleanValue' in value) return value.booleanValue;
  if ('timestampValue' in value) return value.timestampValue;
  if ('nullValue' in value) return null;
  if ('geoPointValue' in value) {
    return { lat: value.geoPointValue.latitude, lon: value.geoPointValue.longitude };
  }
  if ('referenceValue' in value) return value.referenceValue;
  if ('bytesValue' in value) return value.bytesValue;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(unwrapValue);
  if ('mapValue' in value) return unwrapFields(value.mapValue.fields || {});
  return null;
}

export function unwrapFields(fields) {
  const out = {};
  for (const [key, value] of Object.entries(fields || {})) out[key] = unwrapValue(value);
  return out;
}

export function convertDocument(wrapper) {
  // Some export passes wrote the runQuery wrapper ({ document: {...} }) instead of the document.
  const doc = wrapper && wrapper.document ? wrapper.document : wrapper;
  if (!doc || typeof doc.name !== 'string') throw new Error('document is missing name');
  const relative = doc.name.split('/documents/')[1];
  const segments = relative.split('/');
  const id = segments[segments.length - 1];
  const collection = segments[segments.length - 2];
  const parentPath = segments.slice(0, -2).join('/');

  const data = unwrapFields(doc.fields);
  const converted = {
    ...data,
    id,
    _collection: collection,
    _path: relative,
    _createTime: doc.createTime,
    _updateTime: doc.updateTime,
  };
  if (parentPath) converted._parentPath = parentPath;
  return converted;
}

function main() {
  const [inputDir, outputDir] = process.argv.slice(2);
  if (!inputDir || !outputDir) {
    console.error('usage: node firestore-to-cosmos.mjs <inputDir> <outputDir>');
    process.exit(1);
  }
  fs.mkdirSync(outputDir, { recursive: true });

  const totals = {};
  for (const file of fs.readdirSync(inputDir)) {
    if (!file.endsWith('.jsonl')) continue;
    const lines = fs.readFileSync(path.join(inputDir, file), 'utf8').split('\n').filter(Boolean);
    if (!lines.length) continue;

    const byCollection = new Map();
    for (const line of lines) {
      const converted = convertDocument(JSON.parse(line));
      const bucket = byCollection.get(converted._collection) || [];
      bucket.push(converted);
      byCollection.set(converted._collection, bucket);
    }

    for (const [collection, docs] of byCollection) {
      const outFile = path.join(outputDir, collection + '.jsonl');
      fs.appendFileSync(outFile, docs.map((doc) => JSON.stringify(doc)).join('\n') + '\n', 'utf8');
      totals[collection] = (totals[collection] || 0) + docs.length;
    }
  }

  const summary = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  for (const [collection, count] of summary) console.log(String(count).padStart(5), collection);
  console.log('converted', summary.reduce((sum, [, n]) => sum + n, 0), 'documents');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
