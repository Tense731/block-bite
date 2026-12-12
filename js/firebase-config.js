/* =========================================
   Firebase Configuration
   ---------------------------------------
   REPLACE the placeholder values below with your own Firebase
   project config. Until you do, Firebase features (login/register)
   will be disabled, but the rest of the app still works.
   ========================================= */

var HCAPTCHA_SITE_KEY = '';  // fallback — overridden when captcha.js is loaded

const firebaseConfig = {
  apiKey:            "AIzaSyByrSiICuHsudJcT51Hz7EDhynvXFV6xOQ",
  authDomain:        "blockbite-94497.firebaseapp.com",
  projectId:         "blockbite-94497",
  storageBucket:     "blockbite-94497.firebasestorage.app",
  messagingSenderId: "961275978635",
  appId:             "1:961275978635:web:42563198ae152181e2858e"
};

let fbAuth    = null;
let fbDb      = null;
let fbStorage = null;
let FIREBASE_READY = false;

const isPlaceholder = firebaseConfig.apiKey.startsWith('REPLACE_');

if (!isPlaceholder) {
  try {
    firebase.initializeApp(firebaseConfig);
    fbAuth = firebase.auth();
    fbDb   = firebase.firestore();
    // Storage is optional — only initialised if the SDK is present (e.g. profile.html).
    if (firebase.storage) fbStorage = firebase.storage();
    fbAuth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    FIREBASE_READY = true;
  } catch (err) {
    console.error('[BlockBite] Firebase init failed:', err);
  }
} else {
  console.warn(
    '[BlockBite] Firebase config not set — login/register disabled. ' +
    'Update js/firebase-config.js with your Firebase project credentials.'
  );
}
