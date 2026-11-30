import { initializeApp, cert, getApps, App } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { GoogleGenerativeAI } from '@google/generative-ai';
import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';

// Load environment variables
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

let app: App;
if (!getApps().length) {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT_BASE64) {
        console.error("Missing FIREBASE_SERVICE_ACCOUNT_BASE64 for Admin SDK.");
        process.exit(1);
    }
    const serviceAccount = JSON.parse(Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64, 'base64').toString('utf8'));
    app = initializeApp({
        credential: cert(serviceAccount),
    });
} else {
    app = getApps()[0];
}

const db = getFirestore(app);

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

async function loadPrompt() {
    return fs.readFileSync(path.resolve(process.cwd(), 'docs/AI_ECONOMICS_PROMPT.md'), 'utf-8');
}

async function observeLedger() {
    console.log("Starting Ledger Observer Bot...");
    const systemPrompt = await loadPrompt();

    // Listen for new transactions in the ledger
    const startTime = new Date(Date.now() - 10 * 60 * 1000); 

    db.collection('ledger')
        .where('timestamp', '>', startTime)
        .onSnapshot(async (snapshot) => {
            snapshot.docChanges().forEach(async (change) => {
                if (change.type === 'added') {
                    const data = change.doc.data();
                    console.log(`\n--- New Ledger Entry: ${change.doc.id} ---`);
                    console.log(`Type: ${data.type} | Amount: ${data.amount} | Payer: ${data.payerType}`);

                    try {
                        const prompt = `${systemPrompt}\n\nRecent ledger entry:\n${JSON.stringify(data, null, 2)}\n\nPlease provide a brief background observation of this transaction and its economic impact according to your directives. Note: You are currently operating in observe-only mode, so do not output code patches yet. Just note what you see.`;
                        
                        let responseText = "";
                        const openrouterApiKey = process.env.OPENROUTER_API_KEY;
                        const geminiApiKey = process.env.GEMINI_API_KEY || "";
                        const isOpenRouter = !!(openrouterApiKey || geminiApiKey.startsWith("sk-or-"));

                        if (isOpenRouter) {
                            const apiKey = openrouterApiKey || geminiApiKey;
                            const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                                method: "POST",
                                headers: {
                                    "Authorization": `Bearer ${apiKey}`,
                                    "Content-Type": "application/json",
                                    "HTTP-Referer": "https://github.com/google-gemini/antigravity",
                                },
                                body: JSON.stringify({
                                    model: "google/gemini-2.5-pro",
                                    messages: [{ role: "user", content: prompt }]
                                })
                            });

                            if (!response.ok) {
                                const errorText = await response.text();
                                throw new Error(`OpenRouter Error: ${response.statusText} - ${errorText}`);
                            }

                            const resData = await response.json();
                            responseText = resData.choices[0].message.content;
                        } else {
                            const result = await model.generateContent(prompt);
                            responseText = result.response.text();
                        }

                        console.log(`\n[Bot Observation]:\n${responseText}\n---------------------------------------\n`);
                    } catch (e) {
                        console.error("[Bot Error]: Failed to generate observation", e);
                    }
                }
            });
        }, (error) => {
            console.error("Error listening to ledger:", error);
        });
}

observeLedger().catch(console.error);