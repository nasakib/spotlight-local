const fs = require('fs');
const path = require('path');

async function main() {
  const configPath = path.join(process.env.HOME, '.config', 'configstore', 'firebase-tools.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const token = config.tokens.access_token;

  const url = 'https://cloudbuild.googleapis.com/v1/projects/373164126157/locations/us-central1/builds?pageSize=1';
  const res = await fetch(url, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  
  const buildsData = await res.json();
  const data = buildsData.builds[0];
  
  if (data.failureInfo) {
     console.log('Failure Info:', JSON.stringify(data.failureInfo, null, 2));
  } else {
     console.log('No failureInfo. Status:', data.status);
  }
  
  if (data.steps) {
    data.steps.forEach(step => {
       if (step.status === 'FAILURE') {
         console.log(`Step ${step.name} failed. ID: ${step.id}`);
         console.log(`Args: ${JSON.stringify(step.args)}`);
       }
    });
  }
  
  console.log('Log URL:', data.logUrl);
  console.log('Logs Bucket:', data.logsBucket);
  
  const buildId = data.id;
  try {
    const logReq = await fetch('https://logging.googleapis.com/v2/entries:list', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        resourceNames: ['projects/373164126157'],
        filter: `timestamp >= "${new Date(Date.now() - 30 * 60000).toISOString()}"`,
        orderBy: "timestamp desc",
        pageSize: 100
      })
    });
    
    if (logReq.ok) {
      const logData = await logReq.json();
      console.log('--- CLOUD LOGGING LOGS ---');
      if (logData.entries) {
        logData.entries.reverse().forEach(entry => {
          console.log(`[${entry.timestamp}] ${entry.textPayload}`);
        });
      } else {
        console.log('No log entries found.');
      }
    } else {
      console.log('Failed to fetch Cloud Logging:', logReq.status, await logReq.text());
    }
  } catch (err) {
    console.log('Error fetching Cloud Logging:', err);
  }
}
main().catch(console.error);
