import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

console.log('🚀 Starting Spotlight Local Prerequisites Setup...\n');

// ------------------------------------------------------------------
// 1. Clean Up Git Tracking & .gitignore
// ------------------------------------------------------------------
console.log('🧹 [1/5] Cleaning up Git tracking...');
try {
    execSync('git rm -r --cached functions/node_modules/', { cwd: ROOT_DIR, stdio: 'ignore' });
    console.log('   ✅ Removed functions/node_modules/ from git cache.');
} catch (e) {
    console.log('   ℹ️ functions/node_modules/ not tracked or not found. Skipping.');
}

const gitignorePath = path.join(ROOT_DIR, '.gitignore');
if (fs.existsSync(gitignorePath)) {
    const ignoreContent = fs.readFileSync(gitignorePath, 'utf8');
    if (!ignoreContent.includes('functions/node_modules')) {
        fs.appendFileSync(gitignorePath, '\n# Ignored by setup script\nfunctions/node_modules\n');
        console.log('   ✅ Added functions/node_modules to .gitignore.');
    }
}

// ------------------------------------------------------------------
// 2. Setup Firestore TTL Policy
// ------------------------------------------------------------------
console.log('\n🔥 [2/5] Configuring Firestore TTL Policy...');
const firestoreIndexPath = path.join(ROOT_DIR, 'firestore.indexes.json');
if (fs.existsSync(firestoreIndexPath)) {
    try {
        const data = JSON.parse(fs.readFileSync(firestoreIndexPath, 'utf8'));
        if (!data.fieldOverrides) data.fieldOverrides = [];

        const hasTtl = data.fieldOverrides.some(
            (override) => override.collectionGroup === 'users' && override.fieldPath === 'statusExpiresAt'
        );

        if (!hasTtl) {
            data.fieldOverrides.push({
                collectionGroup: "users",
                fieldPath: "statusExpiresAt",
                ttl: true
            });
            fs.writeFileSync(firestoreIndexPath, JSON.stringify(data, null, 2) + '\n');
            console.log('   ✅ Added statusExpiresAt TTL policy to firestore.indexes.json.');
            console.log('   ⚠️ Remember to run `firebase deploy --only firestore:indexes` later.');
        } else {
            console.log('   ℹ️ TTL policy already exists in firestore.indexes.json.');
        }
    } catch (error) {
        console.error('   ❌ Failed to parse firestore.indexes.json:', error.message);
    }
} else {
    console.log('   ⚠️ firestore.indexes.json not found. Skipping.');
}

// ------------------------------------------------------------------
// 3. Install Framer Motion
// ------------------------------------------------------------------
console.log('\n📦 [3/5] Installing framer-motion...');
try {
    execSync('npm install framer-motion', { cwd: ROOT_DIR, stdio: 'inherit' });
    console.log('   ✅ Installed framer-motion.');
} catch (e) {
    console.error('   ❌ Failed to install framer-motion.');
}

// ------------------------------------------------------------------
// 4. Scaffold Environment Variables
// ------------------------------------------------------------------
console.log('\n🔐 [4/5] Scaffolding environment variables...');
const envPath = path.join(ROOT_DIR, '.env');
let envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
let appendedEnv = false;

if (!envContent.includes('NEXT_PUBLIC_FIREBASE_VAPID_KEY')) {
    fs.appendFileSync(envPath, '\nNEXT_PUBLIC_FIREBASE_VAPID_KEY="YOUR_VAPID_KEY_HERE"\n');
    appendedEnv = true;
}
if (!envContent.includes('PINECONE_API_KEY')) {
    fs.appendFileSync(envPath, 'PINECONE_API_KEY="YOUR_PINECONE_API_KEY_HERE"\n');
    appendedEnv = true;
}
if (!envContent.includes('PINECONE_HOST')) {
    fs.appendFileSync(envPath, 'PINECONE_HOST="YOUR_PINECONE_HOST_HERE"\n');
    appendedEnv = true;
}

if (appendedEnv) {
    console.log('   ✅ Appended placeholder API keys to .env');
} else {
    console.log('   ℹ️ Environment variables already exist.');
}

// ------------------------------------------------------------------
// 5. Create PWA Manifest & Placeholder Icons
// ------------------------------------------------------------------
console.log('\n📱 [5/5] Generating PWA Assets...');
const publicDir = path.join(ROOT_DIR, 'public');
if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir);

const manifestPath = path.join(publicDir, 'manifest.json');
if (!fs.existsSync(manifestPath)) {
    const manifest = {
        name: "Spotlight Local",
        short_name: "sL",
        description: "Discover, connect, and plan your local life.",
        start_url: "/",
        display: "standalone",
        background_color: "#000000",
        theme_color: "#000000",
        icons: [
            { src: "/icon-192x192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
            { src: "/icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" }
        ]
    };
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    console.log('   ✅ Created public/manifest.json');
} else {
    console.log('   ℹ️ manifest.json already exists.');
}

// 1x1 base64 transparent PNG to prevent Next.js image parsing/build errors
const transparentPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGMAAQAABQABDQottAAAAABJRU5ErkJggg==', 'base64');
['icon-192x192.png', 'icon-512x512.png'].forEach(file => {
    const iconPath = path.join(publicDir, file);
    if (!fs.existsSync(iconPath)) {
        fs.writeFileSync(iconPath, transparentPng);
        console.log(`   ✅ Created placeholder for public/${file}`);
    }
});

console.log('\n======================================================');
console.log('🎉 Setup Script Complete!');
console.log('⚠️  FINAL DASHBOARD ACTIONS STILL REQUIRED:');
console.log('1. Get your VAPID key from Firebase (Project Settings -> Cloud Messaging).');
console.log('2. Get your API key and Host URL from your Pinecone Dashboard.');
console.log('3. Paste those actual keys into your `.env` file, replacing the script placeholders.');
console.log('4. Run `firebase deploy --only firestore:indexes` to deploy your new TTL policy to Google Cloud.');
console.log('======================================================\n');