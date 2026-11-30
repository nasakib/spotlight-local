// Spotlight Local - Azure foundation
// NOTE: authored without local az/bicep (not installed on this machine).
// Validate with:  az bicep build --file infra/main.bicep
targetScope = 'resourceGroup'

@description('Short prefix for resource names')
param prefix string = 'sl'

@description('Azure region')
param location string = resourceGroup().location

@description('Container image, e.g. myacr.azurecr.io/spotlight-local:latest')
param image string

@description('ACR login server')
param acrLoginServer string

@description('ACR username')
param acrUsername string

@description('ACR password')
@secure()
param acrPassword string

@description('Azure Maps subscription key (optional)')
@secure()
param azureMapsKey string = ''

@description('Azure OpenAI endpoint (optional)')
param azureOpenAiEndpoint string = ''

@description('Azure OpenAI key (optional)')
@secure()
param azureOpenAiKey string = ''

@description('Blob container SAS URL (optional)')
@secure()
param blobContainerSasUrl string = ''

@description('Public origin, used by the app')
param publicUrl string = 'https://spotlight-local.info'

var cosmosContainers = [
  'users'
  'social_posts'
  'comments'
  'votes'
  'chat_threads'
  'messages'
  'businesses'
  'events'
  'transactions'
  'notifications'
  'communities'
  'plans'
  'tribes'
]

resource logs 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: '${prefix}-logs'
  location: location
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
  }
}

resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: '${prefix}-appi'
  location: location
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: logs.id
  }
}

resource acr 'Microsoft.ContainerRegistry/registries@2023-11-01-preview' = {
  name: replace('${prefix}acr${uniqueString(resourceGroup().id)}', '-', '')
  location: location
  sku: { name: 'Basic' }
  properties: {
    adminUserEnabled: true
  }
}

resource cosmos 'Microsoft.DocumentDB/databaseAccounts@2024-05-15' = {
  name: '${prefix}-cosmos-${uniqueString(resourceGroup().id)}'
  location: location
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    enableFreeTier: true
    consistencyPolicy: { defaultConsistencyLevel: 'Session' }
    locations: [
      {
        locationName: location
        failoverPriority: 0
        isZoneRedundant: false
      }
    ]
    capabilities: []
  }
}

resource cosmosDb 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases@2024-05-15' = {
  parent: cosmos
  name: 'spotlight'
  properties: {
    resource: { id: 'spotlight' }
    options: { throughput: 400 }
  }
}

resource cosmosContainer 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-05-15' = [for name in cosmosContainers: {
  parent: cosmosDb
  name: name
  properties: {
    resource: {
      id: name
      partitionKey: { paths: [ '/id' ], kind: 'Hash' }
    }
  }
}]

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: replace('${prefix}store${uniqueString(resourceGroup().id)}', '-', '')
  location: location
  sku: { name: 'Standard_LRS' }
  kind: 'StorageV2'
  properties: {
    minimumTlsVersion: 'TLS1_2'
    allowBlobPublicAccess: false
    supportsHttpsTrafficOnly: true
  }
}

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
}

resource mediaContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: 'media'
  properties: { publicAccess: 'None' }
}

resource vault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: '${prefix}-kv-${uniqueString(resourceGroup().id)}'
  location: location
  properties: {
    sku: { family: 'A', name: 'standard' }
    tenantId: subscription().tenantId
    enableRbacAuthorization: true
    enableSoftDelete: true
  }
}

resource signalr 'Microsoft.SignalRService/signalR@2023-02-01' = {
  name: '${prefix}-signalr'
  location: location
  sku: { name: 'Free_F1', capacity: 1 }
  properties: {
    features: [ { flag: 'ServiceMode', value: 'Default' } ]
  }
}

resource dns 'Microsoft.Network/dnsZones@2023-07-01-preview' = {
  name: 'spotlight-local.info'
  location: 'global'
}

resource env 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: '${prefix}-env'
  location: location
  properties: {
    appLogsConfiguration: {
      destination: 'log-analytics'
      logAnalyticsConfiguration: {
        customerId: logs.properties.customerId
        sharedKey: logs.listKeys().primarySharedKey
      }
    }
  }
}

resource app 'Microsoft.App/containerApps@2024-03-01' = {
  name: '${prefix}-app'
  location: location
  properties: {
    managedEnvironmentId: env.id
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: true
        targetPort: 3000
        allowInsecure: false
        transport: 'http'
        traffic: [ { latestRevision: true, weight: 100 } ]
      }
      registries: [
        {
          server: acrLoginServer
          username: acrUsername
          passwordSecretRef: 'acr-password'
        }
      ]
      secrets: [
        { name: 'acr-password', value: acrPassword }
        { name: 'azure-maps-key', value: azureMapsKey }
        { name: 'azure-openai-key', value: azureOpenAiKey }
        { name: 'blob-sas', value: blobContainerSasUrl }
      ]
    }
    template: {
      containers: [
        {
          name: 'web'
          image: image
          resources: { cpu: json('0.5'), memory: '1Gi' }
          env: [
            { name: 'NODE_ENV', value: 'production' }
            { name: 'PORT', value: '3000' }
            { name: 'NEXT_PUBLIC_URL', value: publicUrl }
            { name: 'MAPS_PROVIDER', value: 'azure' }
            { name: 'NEXT_PUBLIC_MAP_PROVIDER', value: 'osm' }
            { name: 'AZURE_MAPS_KEY', secretRef: 'azure-maps-key' }
            { name: 'AZURE_OPENAI_ENDPOINT', value: azureOpenAiEndpoint }
            { name: 'AZURE_OPENAI_KEY', secretRef: 'azure-openai-key' }
            { name: 'EMBEDDINGS_PROVIDER', value: 'azure' }
            { name: 'VECTOR_BACKEND', value: 'local' }
            { name: 'LOCAL_VECTOR_PATH', value: '/app/data/vector/vectors.jsonl' }
            { name: 'AZURE_BLOB_CONTAINER_SAS_URL', secretRef: 'blob-sas' }
            { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsights.properties.ConnectionString }
          ]
        }
      ]
      scale: { minReplicas: 0, maxReplicas: 3 }
    }
  }
}

output appFqdn string = app.properties.latestRevisionFqdn
output acrName string = acr.name
output acrLoginServer string = acr.properties.loginServer
output cosmosEndpoint string = cosmos.properties.documentEndpoint
output storageAccount string = storage.name
output keyVaultName string = vault.name
output dnsNameServers array = dns.properties.nameServers
output signalrHost string = signalr.properties.hostName
