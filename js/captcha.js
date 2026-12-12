var HCAPTCHA_SITE_KEY = typeof HCaptchaConfig !== 'undefined' ? HCaptchaConfig.siteKey : '';
const _widgetIds = {};

function loadHCaptcha() {
  return new Promise((resolve, reject) => {
    if (window.hcaptcha) { resolve(); return; }
    window.hcaptchaOnload = resolve;
    const s = document.createElement('script');
    s.src = 'https://js.hcaptcha.com/1/api.js?onload=hcaptchaOnload&render=explicit';
    s.async = true;
    s.defer = true;
    s.onerror = () => reject(new Error('Failed to load hCaptcha'));
    document.head.appendChild(s);
  });
}

function getHCaptchaResponse(containerId) {
  if (!window.hcaptcha) return '';
  const widgetId = _widgetIds[containerId] || '';
  return hcaptcha.getResponse(widgetId);
}

function resetHCaptcha(containerId) {
  if (!window.hcaptcha) return;
  const widgetId = _widgetIds[containerId] || '';
  hcaptcha.reset(widgetId);
}

function isHCaptchaSolved(containerId) {
  if (!window.hcaptcha) return true;
  const resp = getHCaptchaResponse(containerId);
  return resp && resp.length > 0;
}

function renderHCaptcha(containerId, theme) {
  if (!window.hcaptcha || !HCAPTCHA_SITE_KEY) return;
  const el = document.getElementById(containerId);
  if (!el) return;
  try {
    const widgetId = hcaptcha.render(containerId, {
      sitekey: HCAPTCHA_SITE_KEY,
      theme: theme || 'dark',
      size: window.innerWidth <= 480 ? 'compact' : 'normal'
    });
    _widgetIds[containerId] = widgetId;
  } catch (e) {
    console.warn('hCaptcha render error:', e);
  }
}
