// Minimal Cosmos DB (SQL API) REST client - no SDK, no dependencies.
//
// Auth uses the account master key with the documented HMAC-SHA256 scheme.
// Scope is deliberately small: upsert, query, delete.

import crypto from 'node:crypto';

export function createCosmosClient({ endpoint, key, database }) {
  if (!endpoint || !key || !database) throw new Error('endpoint, key and database are required');
  const base = endpoint.replace(/\/+$/, '') + '/';
  const keyBuffer = Buffer.from(key, 'base64');

  function signature(verb, resourceType, resourceLink, date) {
    const payload = verb.toLowerCase() + '\n'
      + resourceType.toLowerCase() + '\n'
      + resourceLink + '\n'
      + date.toLowerCase() + '\n\n';
    return crypto.createHmac('sha256', keyBuffer).update(payload).digest('base64');
  }

  async function call({ method, resourceType, resourceLink, path, headers = {}, body }) {
    const date = new Date().toUTCString();
    const authorization = 'type=master&ver=1.0&sig=' + signature(method, resourceType, resourceLink, date);
    const response = await fetch(base + path, {
      method,
      headers: {
        authorization,
        'x-ms-date': date,
        'x-ms-version': '2018-12-31',
        ...headers,
      },
      body,
    });

    if (!response.ok) {
      const text = await response.text();
      const error = new Error('Cosmos ' + response.status + ': ' + text.slice(0, 300));
      error.status = response.status;
      error.retryAfterMs = Number(response.headers.get('x-ms-retry-after-ms') || 0);
      throw error;
    }
    return response.status === 204 ? null : response.json();
  }

  const docsPath = (container) => 'dbs/' + database + '/colls/' + container + '/docs';
  const docLink = (container) => 'dbs/' + database + '/colls/' + container;
  const docPath = (container, id) => docsPath(container) + '/' + encodeURIComponent(id);

  return {
    async upsert(container, doc) {
      if (!doc.id) throw new Error('document is missing id');
      return call({
        method: 'POST',
        resourceType: 'docs',
        resourceLink: docLink(container),
        path: docsPath(container),
        headers: {
          'content-type': 'application/json',
          'x-ms-documentdb-is-upsert': 'true',
          'x-ms-documentdb-partitionkey': JSON.stringify([doc.id]),
        },
        body: JSON.stringify(doc),
      });
    },

    async query(container, query, parameters = []) {
      const result = await call({
        method: 'POST',
        resourceType: 'docs',
        resourceLink: docLink(container),
        path: docsPath(container),
        headers: {
          'content-type': 'application/query+json',
          'x-ms-documentdb-isquery': 'true',
          'x-ms-documentdb-query-enablecrosspartition': 'true',
          'x-ms-max-item-count': '1000',
        },
        body: JSON.stringify({ query, parameters }),
      });
      return (result?.Documents) || [];
    },

    async remove(container, id) {
      return call({
        method: 'DELETE',
        resourceType: 'docs',
        resourceLink: docLink(container),
        path: docPath(container, id),
        headers: { 'x-ms-documentdb-partitionkey': JSON.stringify([id]) },
      });
    },
  };
}
