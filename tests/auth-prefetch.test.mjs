import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';

let authReads = 0;
let oauthStarts = 0;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@/lib/supabase/server' || specifier === '@/lib/auth/postSignInRedirect' || specifier === 'next/server') {
      return { url: `auth-test:${specifier}`, shortCircuit: true };
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.startsWith('auth-test:')) return next(url, context);
    const source = url.endsWith('supabase/server')
      ? 'export const createClient=()=>globalThis.authPrefetchClient;'
      : url.endsWith('postSignInRedirect')
        ? 'export const getSafeNext=()=>"/browse"; export const resolvePostSignInPath=async()=>"/browse";'
        : 'export const NextResponse={redirect:url=>{const r=new Response(null,{status:307,headers:{Location:url}});r.cookies={set:()=>{}};return r;}};';
    return { format: 'module', source, shortCircuit: true };
  },
});
globalThis.authPrefetchClient = { auth: {
  getUser: async () => { authReads++; return { data: { user: null } }; },
  signInWithOAuth: async () => { oauthStarts++; return { data: { url: 'https://example.test/oauth' }, error: null }; },
} };
const { GET } = await import('../src/app/auth/sign-in/route.ts');

test('speculative requests never look up a user, start OAuth, or set cookies', async () => {
  for (const headers of [{ 'next-router-prefetch': '1' }, { purpose: 'prefetch' }, { 'sec-purpose': 'prefetch;prerender' }]) {
    const response = await GET(new Request('https://gopairph.com/auth/sign-in', { headers }));
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('set-cookie'), null);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
  assert.equal(authReads, 0);
  assert.equal(oauthStarts, 0);
});

test('an intentional sign-in still starts OAuth and redirects', async () => {
  const response = await GET(new Request('https://gopairph.com/auth/sign-in'));
  assert.equal(response.status, 307);
  assert.equal(response.headers.get('location'), 'https://example.test/oauth');
  assert.equal(authReads, 1);
  assert.equal(oauthStarts, 1);
});
