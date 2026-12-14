const {test} = require('node:test');
const assert = require('node:assert/strict');
const {Client} = require('pg');
const {databaseUrl} = require('../dist/database-url');

test('Supabase URLs use the bundled CA and verify the server, even with stale Windows paths', () => {
  for (const suffix of ['', '?sslmode=require&pgbouncer=true&sslrootcert=D%3A%2Fold.crt']) {
    const raw='postgresql://test:pass%40word@aws-1-ap-south-1.pooler.supabase.com:6543/postgres'+suffix;
    const url=new URL(databaseUrl(raw));
    assert.equal(url.searchParams.get('sslmode'),'verify-full');
    assert.equal(url.searchParams.get('pgbouncer'),suffix?'true':null);
    const client=new Client({connectionString:url.href});
    assert.equal(client.password,'pass@word');
    assert.match(client.ssl.ca,/BEGIN CERTIFICATE/);
    assert.notEqual(client.ssl.rejectUnauthorized,false);
  }
});
test('Leave local PostgreSQL configuration untouched', () => {
  const local='postgresql://localhost:5432/foodmap?sslmode=disable';
  assert.equal(databaseUrl(local),local);
});
