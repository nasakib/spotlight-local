const fs = require('fs');
const { execSync } = require('child_process');

const envContent = fs.readFileSync('.env.local', 'utf-8');
const secretsToSet = [
  'GEMINI_API_KEY',
  'OPENWEATHERMAP_API_KEY',
  'STRIPE_SECRET_KEY',
  'STRIPE_RESTRICTED_KEY',
  'TICKETMASTER_API_KEY',
  'TICKETMASTER_SECRET_KEY',
  'NEXT_PUBLIC_MESSAGE_CONTENT_ENCRYPTION_KEY'
];

const envVars = {};
envContent.split(/\r?\n/).forEach(line => {
  const match = line.match(/^([^=]+)="?(.*?)"?$/);
  if (match) {
    envVars[match[1].trim()] = match[2];
  }
});

for (const secretName of secretsToSet) {
  if (envVars[secretName]) {
    console.log(`Setting secret ${secretName}...`);
    try {
      // Create a temporary file because passing via stdin on windows can be tricky with execSync
      const tempFile = `temp_secret_${secretName}.txt`;
      fs.writeFileSync(tempFile, envVars[secretName]);
      execSync(`firebase apphosting:secrets:set ${secretName} --data-file ${tempFile} --force --project your-firebase-project-id`, { stdio: 'inherit' });
      fs.unlinkSync(tempFile);
      console.log(`Successfully set ${secretName}`);
    } catch (err) {
      console.error(`Failed to set ${secretName}:`, err.message);
    }
  } else {
    console.log(`Secret ${secretName} not found in .env.local!`);
  }
}
