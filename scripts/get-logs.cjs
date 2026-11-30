const { GoogleAuth } = require('google-auth-library');

async function getCloudBuildLogs() {
  try {
    const auth = new GoogleAuth({
      scopes: ['https://www.googleapis.com/auth/cloud-platform']
    });
    
    const client = await auth.getClient();
    
    // Project number is 373164126157
    const projectId = '373164126157';
    // Get the latest build in the project
    const buildsUrl = `https://cloudbuild.googleapis.com/v1/projects/${projectId}/locations/us-central1/builds?pageSize=1`;
    
    console.log(`Fetching latest build...`);
    const res = await client.request({ url: buildsUrl });
    const builds = res.data.builds;
    
    if (!builds || builds.length === 0) {
      console.log('No builds found.');
      return;
    }
    
    const latestBuild = builds[0];
    console.log(`Latest Build ID: ${latestBuild.id}`);
    console.log(`Status: ${latestBuild.status}`);
    console.log(`Log URL: ${latestBuild.logUrl}`);
    
    // If it failed, try to get the log
    // The logs are stored in Cloud Logging or a Cloud Storage bucket
    if (latestBuild.logsBucket) {
      console.log(`Logs Bucket: ${latestBuild.logsBucket}`);
      // Usually gs://[PROJECT_NUMBER].cloudbuild-logs.googleusercontent.com/log-[BUILD_ID].txt
    }
    
    if (latestBuild?.failureInfo) {
      console.log('Failure Info:', JSON.stringify(latestBuild.failureInfo, null, 2));
    }
    
    if (latestBuild?.steps) {
       for (const step of latestBuild.steps) {
         if (step.status === 'FAILURE') {
            console.log(`Failed Step: ${step.name} (${step.id})`);
            console.log(`Step args:`, step.args);
         }
       }
    }
  } catch (err) {
    console.error('Error fetching logs:', err);
  }
}

getCloudBuildLogs();
