import { genkit } from 'genkit';
import { vertexAI } from '@genkit-ai/google-genai';

/**
 * Genkit instance used inside Cloud Functions. Mirrors the setup in
 * `src/ai/genkit.ts` but lives in the functions package so it can be
 * deployed independently of the Next.js bundle.
 *
 * Authentication is automatic — Cloud Functions run with a Google
 * service account that has Vertex AI access by default.
 */
const aiPlugin = vertexAI({ location: 'us-central1' });

export const ai = genkit({ plugins: [aiPlugin] });

/** Embedding model. 768-dim — match this in your Pinecone index. */
export const EMBEDDER = vertexAI.embedder('text-embedding-005');
