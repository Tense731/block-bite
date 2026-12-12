/* BlockBite Firebase Auth Proxy — Netlify Function */
/* Routes Firebase Auth API calls through Netlify's servers so your ISP can't block them */

const FIREBASE_API_KEY = 'AIzaSyByrSiICuHsudJcT51Hz7EDhynvXFV6xOQ';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

exports.handler = async (event) => {
  // CORS preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  const path = event.path.replace(/^\/\.netlify\/functions\/auth-proxy\//, '');
  const target = `https://identitytoolkit.googleapis.com/v1/accounts:${path}?key=${FIREBASE_API_KEY}`;

  try {
    const resp = await fetch(target, {
      method: event.httpMethod,
      headers: { 'Content-Type': 'application/json' },
      body: event.body || null
    });

    const body = await resp.text();

    return {
      statusCode: resp.status,
      headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
      body
    };
  } catch (err) {
    return {
      statusCode: 502,
      headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
      body: JSON.stringify({ error: { message: 'Proxy error: ' + err.message } })
    };
  }
};
