/* BlockBite Firebase Auth Proxy — deploy to Cloudflare Workers */
/* This proxies Auth API calls so your ISP can't block identitytoolkit.googleapis.com */

const FIREBASE_API_KEY = 'AIzaSyByrSiICuHsudJcT51Hz7EDhynvXFV6xOQ';

export default {
  async fetch(request) {
    const url  = new URL(request.url);
    const path = url.pathname.replace(/^\/+/, '');         // e.g. "signInWithPassword"

    if (!path) {
      return new Response('BlockBite Firebase Auth Proxy is running', { status: 200 });
    }

    const target = `https://identitytoolkit.googleapis.com/v1/accounts:${path}?key=${FIREBASE_API_KEY}`;

    const body = request.method === 'POST' ? await request.text() : null;

    const resp = await fetch(target, {
      method: request.method,
      headers: {
        'Content-Type': 'application/json'
      },
      body
    });

    const text = await resp.text();

    return new Response(text, {
      status: resp.status,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });
  }
};
