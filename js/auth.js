/* Firebase-backed auth pages: login + register + wallet login */

const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const walletLoginBtn = document.getElementById('walletLogin');

// Capture ?ref=CODE from referral links so the friend's code auto-applies at first checkout.
(function captureReferral() {
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = (params.get('ref') || '').trim().toUpperCase();
    if (ref) localStorage.setItem('bb_pending_ref', ref);
  } catch {}
})();

// If already logged in, bounce to menu (or admin for admins)
Auth.onReady().then(user => {
  if (user) {
    window.location.href = user.role === 'admin' ? 'admin.html' : 'menu.html';
  } else if (Wallet.get()) {
    window.location.href = 'menu.html';
  }
});

// ---------- Login ----------
if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    if (!email || !password) {
      showToast('Please fill in all fields', 'error');
      return;
    }
    if (HCAPTCHA_SITE_KEY && typeof isHCaptchaSolved === 'function' && !isHCaptchaSolved('hcaptcha-login')) {
      showToast('Please complete the captcha verification', 'error');
      return;
    }
    const btn = loginForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Signing in...';
    try {
      await Auth.login(email, password);
      // Wait briefly for the user doc to load, then route by role
      const user = await Auth.onReady();
      showToast('Logged in successfully');
      setTimeout(() => {
        window.location.href = user?.role === 'admin' ? 'admin.html' : 'menu.html';
      }, 600);
    } catch (err) {
      showToast(mapAuthError(err), 'error');
      btn.disabled = false;
      btn.textContent = 'Log In';
    }
  });
}

// ---------- Register ----------
if (registerForm) {
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('name').value.trim();
    const email = document.getElementById('email').value.trim();
    const phone = document.getElementById('phone').value.trim();
    const password = document.getElementById('password').value;
    const confirmPassword = document.getElementById('confirmPassword').value;

    if (password !== confirmPassword) {
      showToast('Passwords do not match', 'error');
      return;
    }
    if (password.length < 6) {
      showToast('Password must be at least 6 characters', 'error');
      return;
    }
    if (HCAPTCHA_SITE_KEY && typeof isHCaptchaSolved === 'function' && !isHCaptchaSolved('hcaptcha-register')) {
      showToast('Please complete the captcha verification', 'error');
      return;
    }
    const btn = registerForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Creating account...';
    try {
      await Auth.register(name, email, phone, password);
      showToast('Account created!');
      setTimeout(() => window.location.href = 'menu.html', 700);
    } catch (err) {
      showToast(mapAuthError(err), 'error');
      btn.disabled = false;
      btn.textContent = 'Create Account';
    }
  });
}

// ---------- Forgot Password ----------
const forgotLink   = document.getElementById('forgotLink');
const forgotModal  = document.getElementById('forgotModal');
const forgotEmail  = document.getElementById('forgotEmail');
const forgotSubmit = document.getElementById('forgotSubmit');
const forgotCancel = document.getElementById('forgotCancel');

if (forgotLink && forgotModal) {
  forgotLink.addEventListener('click', (e) => {
    e.preventDefault();
    const emailField = document.getElementById('email');
    if (emailField?.value) forgotEmail.value = emailField.value;
    forgotModal.classList.add('active');
    forgotEmail.focus();
  });

  forgotCancel.addEventListener('click', () => forgotModal.classList.remove('active'));

  forgotSubmit.addEventListener('click', async () => {
    const email = forgotEmail.value.trim();
    if (!email) {
      showToast('Please enter your email', 'error');
      return;
    }
    if (!FIREBASE_READY || !fbAuth) {
      showToast('Firebase is not configured', 'error');
      return;
    }
    forgotSubmit.disabled = true;
    forgotSubmit.innerHTML = 'Sending...';
    try {
      await fbAuth.sendPasswordResetEmail(email);
      showToast('Reset link sent! Check your inbox.');
      forgotModal.classList.remove('active');
    } catch (err) {
      showToast(mapAuthError(err), 'error');
    } finally {
      forgotSubmit.disabled = false;
      forgotSubmit.innerHTML = '<i data-lucide="mail" class="icon-sm"></i> Send Reset Link';
      renderIcons();
    }
  });
}

// ---------- Wallet login (real MetaMask via Web3Service) ----------
if (walletLoginBtn) {
  walletLoginBtn.addEventListener('click', async () => {
    walletLoginBtn.disabled = true;
    const original = walletLoginBtn.innerHTML;
    walletLoginBtn.innerHTML = '<i data-lucide="loader" class="icon-sm spinning"></i> Connecting...';
    renderIcons();
    try {
      const addr = await Wallet.connect();
      showToast('Wallet connected: ' + Wallet.short(addr));
      setTimeout(() => window.location.href = 'menu.html', 700);
    } catch (err) {
      showToast(Wallet.errorMessage(err), 'error');
      walletLoginBtn.disabled = false;
      walletLoginBtn.innerHTML = original;
      renderIcons();
    }
  });
}

// ---------- Map Firebase error codes to readable messages ----------
function mapAuthError(err) {
  const code = err?.code || '';
  const map = {
    'auth/email-already-in-use': 'This email is already registered.',
    'auth/invalid-email':        'Invalid email address.',
    'auth/weak-password':        'Password is too weak (min 6 characters).',
    'auth/user-not-found':       'No account found with that email.',
    'auth/wrong-password':       'Incorrect password.',
    'auth/invalid-credential':   'Invalid email or password.',
    'auth/too-many-requests':    'Too many attempts. Please try again later.',
    'auth/network-request-failed': 'Network error. Check your connection.'
  };
  return map[code] || (err?.message || 'Authentication failed');
}

// ---------- Render hCaptcha widgets ----------
if (HCAPTCHA_SITE_KEY && typeof loadHCaptcha === 'function') {
  loadHCaptcha().then(() => {
    console.log('hCaptcha loaded, rendering widgets');
    if (loginForm) renderHCaptcha('hcaptcha-login');
    if (registerForm) renderHCaptcha('hcaptcha-register');
  }).catch(err => {
    console.warn('hCaptcha failed to load, forms will work without captcha:', err);
  });
}
