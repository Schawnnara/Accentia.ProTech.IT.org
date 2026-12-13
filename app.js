  const isSupabaseAuthRedirect = (() => {
    const url = new URL(window.location.href);
    const hashParams = new URLSearchParams(url.hash.slice(1));
    return url.searchParams.has('code') || hashParams.has('access_token');
  })();
  const supabaseSettings = window.ACCENTIA_SUPABASE_CONFIG || {};
  let accentiaSupabase = null;
  let supabaseSetupError = '';
  if (supabaseSettings.url || supabaseSettings.anonKey) {
    try {
      const projectUrl = new URL(supabaseSettings.url);
      if (projectUrl.protocol !== 'https:' || !supabaseSettings.anonKey || !window.supabase?.createClient) {
        throw new Error('Use an HTTPS Supabase project URL, its public anon key, and a working network connection.');
      }
      accentiaSupabase = window.supabase.createClient(projectUrl.href, supabaseSettings.anonKey);
    } catch (error) {
      supabaseSetupError = error.message || 'Invalid Supabase configuration.';
      console.error(`Accentia Supabase setup: ${supabaseSetupError}`);
    }
  }
  let currentAuthUser = null;

  const STORE_KEYS = {
    user: 'accentia.single.user',
    files: 'accentia.single.files',
    savedJobs: 'accentia.single.savedJobs',
    applications: 'accentia.single.applications',
    paidJobs: 'accentia.single.paidJobs',
    tasks: 'accentia.single.tasks',
    notes: 'accentia.single.notes',
    devForum: 'accentia.single.devForum',
    devForumUser: 'accentia.single.devForumUser',
    theme: 'accentia.single.theme',
    devProfile: 'accentia.single.devProfile',
    kataProgress: 'accentia.single.kataProgress',
    kataAnswers: 'accentia.single.kataAnswers',
    cookieNotice: 'accentia.cookie-notice.acknowledged'
  };

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }

  function showToast(message, icon = '✓') {
    const wrap = document.getElementById('toast-wrap');
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span>${esc(icon)}</span><span>${esc(message)}</span>`;
    wrap.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  const cookieNotice = document.getElementById('cookie-notice');
  const cookieNoticeAccept = document.getElementById('cookie-notice-accept');
  if (readJSON(STORE_KEYS.cookieNotice, false) === true) cookieNotice.hidden = true;
  cookieNoticeAccept.addEventListener('click', () => {
    const saved = writeJSON(STORE_KEYS.cookieNotice, true);
    cookieNotice.hidden = true;
    if (!saved) showToast('Could not save this choice; the notice may appear again next visit.', '!');
  });
  document.getElementById('cookie-settings-link').addEventListener('click', () => {
    cookieNotice.hidden = false;
    cookieNoticeAccept.focus();
  });

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        showToast('Copied: ' + text, '📋');
        return true;
      }
    } catch (_) {}
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    showToast(ok ? 'Copied: ' + text : 'Copy manually: ' + text, ok ? '📋' : '⚠');
    return ok;
  }

  function getThemePalette() {
    const theme = document.body.getAttribute('data-theme') || 'lavender';
    if (theme === 'crimson') return { primary: '#dc2626', accent: '#e11d48', dot: 'rgba(220, 38, 38, 0.28)' };
    if (theme === 'skyblue') return { primary: '#0284c7', accent: '#0ea5e9', dot: 'rgba(2, 132, 199, 0.28)' };
    if (theme === 'lemon') return { primary: '#ca8a04', accent: '#eab308', dot: 'rgba(202, 138, 4, 0.30)' };
    return { primary: '#7c3aed', accent: '#9333ea', dot: 'rgba(124, 58, 237, 0.28)' };
  }

  /* Theme Switcher */
  const THEMES = [
    { id: 'lavender', label: 'Lavender', color: '#151311' },
    { id: 'crimson', label: 'Crimson', color: '#151311' },
    { id: 'skyblue', label: 'Sky Blue', color: '#151311' },
    { id: 'lemon', label: 'Lemon Yellow', color: '#151311' }
  ];

  let currentThemeIdx = 0;
  function applyTheme(themeId, announce = false) {
    const idx = THEMES.findIndex((t) => t.id === themeId);
    currentThemeIdx = idx >= 0 ? idx : 0;
    const active = THEMES[currentThemeIdx];
    document.body.setAttribute('data-theme', active.id);
    document.getElementById('theme-label').textContent = active.label;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', active.color);
    writeJSON(STORE_KEYS.theme, active.id);
    if (announce) showToast(`Theme switched to ${active.label}`, '🎨');
  }

  document.getElementById('theme-toggle-btn').addEventListener('click', () => {
    const nextIdx = (currentThemeIdx + 1) % THEMES.length;
    applyTheme(THEMES[nextIdx].id, true);
  });
  applyTheme(readJSON(STORE_KEYS.theme, 'lavender'), false);

  /* Loading Splash Typewriter (runs on initial page load) */
  window.addEventListener('DOMContentLoaded', () => {
    const splash = document.getElementById('intro-splash');
    const target = document.getElementById('intro-typewriter');
    const statusEl = document.getElementById('intro-status-line');
    if (!splash || !target) return;

    target.innerHTML = '<span class="type-cursor"></span>';
    if (statusEl) statusEl.textContent = 'Initializing career hub...';

    const statusTimer = setTimeout(() => {
      if (statusEl) statusEl.textContent = 'Syncing roles & workspace...';
    }, 600);

    const fullText = 'Accentia ProTechIT';
    let idx = 0;

    function typeNext() {
      idx += 1;
      const typed = fullText.slice(0, idx);
      const sp = typed.indexOf(' ');
      const formatted = sp === -1
        ? esc(typed)
        : `${esc(typed.slice(0, sp))}<span class="highlight">${esc(typed.slice(sp))}</span>`;
      target.innerHTML = `${formatted}<span class="type-cursor"></span>`;

      if (idx < fullText.length) {
        setTimeout(typeNext, 75);
      } else {
        clearTimeout(statusTimer);
        if (statusEl) statusEl.textContent = 'Ready.';
        setTimeout(() => {
          splash.classList.add('hide');
        }, 650);
      }
    }

    setTimeout(typeNext, 220);
  });

  /* 1. Site-wide ambient particles */
  (() => {
    const canvas = document.getElementById('site-particles-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const pointer = { x: -9999, y: -9999 };
    let pts = [];

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const count = Math.min(75, Math.max(28, Math.floor((canvas.width * canvas.height) / 26000)));
      pts = Array.from({ length: count }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.45,
        vy: (Math.random() - 0.5) * 0.45,
        r: 1.6 + Math.random() * 2.2
      }));
    }

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; });
    resize();

    function step() {
      const palette = getThemePalette();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 110 && dist > 0.1) {
          p.vx += (dx / dist) * 0.08;
          p.vy += (dy / dist) * 0.08;
        }
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = canvas.width;
        if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height;
        if (p.y > canvas.height) p.y = 0;

        ctx.fillStyle = palette.dot;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();

        for (let j = i + 1; j < pts.length; j++) {
          const q = pts[j];
          const d = Math.hypot(p.x - q.x, p.y - q.y);
          if (d < 115) {
            ctx.strokeStyle = palette.dot;
            ctx.lineWidth = (1 - d / 115) * 0.9;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }
      }
      requestAnimationFrame(step);
    }
    step();
  })();

  /* 2. Particles forming the Circuit-T logo on the Home page */
  (() => {
    const canvas = document.getElementById('hero-logo-particles');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let targets = [];
    let particles = [];
    const mouse = { x: -9999, y: -9999 };

    function sampleSegment(x1, y1, x2, y2, step) {
      const len = Math.hypot(x2 - x1, y2 - y1);
      const n = Math.max(2, Math.floor(len / step));
      const out = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        out.push({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t });
      }
      return out;
    }

    function buildLogoTargets(w, h) {
      const size = Math.min(126, Math.max(92, h * 0.72));
      const ox = w / 2 - size / 2;
      const oy = (h - 14) / 2 - size / 2;
      const s = (u) => ox + (u / 100) * size;
      const t = (v) => oy + (v / 100) * size;

      return [
        ...sampleSegment(s(22), t(28), s(78), t(28), 6),
        ...sampleSegment(s(50), t(28), s(50), t(78), 6),
        ...sampleSegment(s(28), t(28), s(28), t(18), 7),
        ...sampleSegment(s(28), t(18), s(38), t(18), 7),
        ...sampleSegment(s(72), t(28), s(72), t(18), 7),
        ...sampleSegment(s(72), t(18), s(62), t(18), 7),
        ...sampleSegment(s(50), t(52), s(68), t(52), 7),
        ...sampleSegment(s(68), t(52), s(76), t(60), 7),
        { x: s(22), y: t(28) },
        { x: s(78), y: t(28) },
        { x: s(50), y: t(78) },
        { x: s(76), y: t(60) }
      ];
    }

    function init() {
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(200, Math.floor(rect.width));
      canvas.height = Math.max(120, Math.floor(rect.height));
      targets = buildLogoTargets(canvas.width, canvas.height);
      particles = targets.map((tg, i) => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: 0,
        vy: 0,
        tx: tg.x,
        ty: tg.y,
        r: i >= targets.length - 4 ? 3.4 : 2.1,
        accent: i % 5 === 0
      }));
    }

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    });
    canvas.addEventListener('mouseleave', () => { mouse.x = -9999; mouse.y = -9999; });
    canvas.addEventListener('click', () => {
      particles.forEach((p) => {
        p.vx += (Math.random() - 0.5) * 10;
        p.vy += (Math.random() - 0.5) * 10;
      });
    });
    window.addEventListener('resize', init);
    init();

    function animate() {
      const palette = getThemePalette();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const d = Math.hypot(dx, dy);
        if (d < 46 && d > 0.1) {
          p.vx += (dx / d) * 1.1;
          p.vy += (dy / d) * 1.1;
        }
        p.vx += (p.tx - p.x) * 0.045;
        p.vy += (p.ty - p.y) * 0.045;
        p.vx *= 0.84;
        p.vy *= 0.84;
        p.x += p.vx;
        p.y += p.vy;

        ctx.fillStyle = p.accent ? palette.accent : palette.primary;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      requestAnimationFrame(animate);
    }
    animate();
  })();

  /* View navigation */
  const VALID_VIEWS = ['home', 'about', 'pricing', 'vault', 'jobs', 'workspace', 'devtools', 'contact'];
  const mobileNavToggle = document.getElementById('mobile-nav-toggle');
  const primaryNavigation = document.getElementById('primary-navigation');
  function setMobileNavOpen(isOpen) {
    mobileNavToggle.setAttribute('aria-expanded', String(isOpen));
    mobileNavToggle.setAttribute('aria-label', isOpen ? 'Close navigation menu' : 'Open navigation menu');
    mobileNavToggle.querySelector('span').textContent = isOpen ? 'Close' : 'Menu';
    const icon = mobileNavToggle.querySelector('i');
    icon.classList.toggle('fa-bars', !isOpen);
    icon.classList.toggle('fa-xmark', isOpen);
    primaryNavigation.classList.toggle('is-open', isOpen);
  }
  mobileNavToggle.addEventListener('click', () => {
    setMobileNavOpen(mobileNavToggle.getAttribute('aria-expanded') !== 'true');
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && mobileNavToggle.getAttribute('aria-expanded') === 'true') {
      setMobileNavOpen(false);
      mobileNavToggle.focus();
    }
  });

  function showView(viewName, updateUrl = true) {
    const target = VALID_VIEWS.includes(viewName) ? viewName : 'home';
    document.querySelectorAll('.app-view').forEach((v) => v.classList.remove('active'));
    document.getElementById('view-' + target)?.classList.add('active');
    document.querySelectorAll('.nav-link[data-view]').forEach((link) => {
      link.classList.toggle('active', link.getAttribute('data-view') === target);
    });
    setMobileNavOpen(false);
    if (updateUrl && window.location.hash !== '#view-' + target) {
      window.history.pushState(null, '', '#view-' + target);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function syncViewFromLocation() {
    const view = window.location.hash.replace(/^#(?:view-)?/, '');
    showView(VALID_VIEWS.includes(view) ? view : 'home', false);
  }

  window.addEventListener('popstate', syncViewFromLocation);
  window.addEventListener('hashchange', syncViewFromLocation);
  syncViewFromLocation();

  document.querySelectorAll('[data-view]').forEach((el) => {
    el.addEventListener('click', (e) => {
      const v = el.getAttribute('data-view');
      if (v) {
        e.preventDefault();
        showView(v);
      }
    });
  });

  window.addEventListener('scroll', () => {
    const doc = document.documentElement;
    const max = doc.scrollHeight - doc.clientHeight;
    const pct = max > 0 ? (window.scrollY / max) * 100 : 0;
    document.getElementById('scroll-progress').style.width = pct + '%';
  });

  /* Sign Up / Login Modal & Header button removal when logged in */
  const authModal = document.getElementById('auth-modal');
  const navAuthBtn = document.getElementById('nav-auth-btn');
  const navLogoutBtn = document.getElementById('nav-logout-btn');
  const footerAuthLink = document.getElementById('footer-auth-link');
  const modeLoginBtn = document.getElementById('mode-login-btn');
  const modeSignupBtn = document.getElementById('mode-signup-btn');
  const authNameInput = document.getElementById('auth-name');
  const authTitle = document.getElementById('auth-modal-title');
  const authSub = document.getElementById('auth-modal-sub');
  const authSubmitBtn = document.getElementById('auth-submit-btn');
  const wsSessionBar = document.getElementById('ws-session-bar');
  const wsUserBadge = document.getElementById('ws-user-badge');
  let authMode = 'login';
  let lastAuthSuccessUserId = null;

  function showAuthSuccess(user) {
    if (!user?.id || lastAuthSuccessUserId === user.id) return;
    const metadataName = user.user_metadata?.display_name;
    const displayName = typeof metadataName === 'string' && metadataName.trim()
      ? metadataName.trim()
      : user.email?.split('@')[0] || 'your account';
    lastAuthSuccessUserId = user.id;
    showToast(`Successfully signed in as ${displayName}`, '✓');
  }

  function setAuthMode(mode) {
    authMode = mode === 'signup' ? 'signup' : 'login';
    const isSignup = authMode === 'signup';
    modeLoginBtn.classList.toggle('active', !isSignup);
    modeSignupBtn.classList.toggle('active', isSignup);
    authNameInput.style.display = isSignup ? 'block' : 'none';
    authNameInput.required = isSignup;
    authTitle.textContent = isSignup ? 'Create your account' : 'Welcome back';
    authSub.textContent = isSignup
      ? 'Create an Accentia account to share job listings and developer discussions.'
      : 'Log in to manage your Accentia account and contributions.';
    if (!accentiaSupabase) {
      authSub.textContent = supabaseSetupError || 'Backend is not configured yet. Add your Supabase project URL and anon key to supabase-config.js to enable accounts.';
    }
    authSubmitBtn.textContent = isSignup ? 'Sign Up' : 'Log In';
  }

  function openAuthModal(mode = 'login') {
    setAuthMode(mode);
    authModal.classList.add('open');
  }

  function syncAuthUI() {
    const user = currentAuthUser;
    const loggedIn = Boolean(user && user.email);
    navAuthBtn.style.display = loggedIn ? 'none' : 'inline-flex';
    navLogoutBtn.style.display = loggedIn ? 'inline-flex' : 'none';
    if (footerAuthLink) footerAuthLink.style.display = loggedIn ? 'none' : 'block';
    if (wsSessionBar && wsUserBadge) {
      wsSessionBar.style.display = loggedIn ? 'flex' : 'none';
      if (loggedIn) wsUserBadge.textContent = `Signed in: ${user.user_metadata?.display_name || user.email}`;
    }
  }

  modeLoginBtn.addEventListener('click', () => setAuthMode('login'));
  modeSignupBtn.addEventListener('click', () => setAuthMode('signup'));
  navAuthBtn.addEventListener('click', () => openAuthModal('login'));
  footerAuthLink.addEventListener('click', () => openAuthModal('signup'));
  document.getElementById('auth-modal-close').addEventListener('click', () => authModal.classList.remove('open'));
  authModal.addEventListener('click', (e) => { if (e.target === authModal) authModal.classList.remove('open'); });

  async function logOutCurrentUser() {
    if (accentiaSupabase) {
      const { error } = await accentiaSupabase.auth.signOut();
      if (error) {
        showToast(`Could not log out: ${error.message}`, '!');
        return;
      }
    }
    currentAuthUser = null;
    lastAuthSuccessUserId = null;
    setMobileNavOpen(false);
    syncAuthUI();
    loadDeveloperForum();
    loadSavedJobs();
    loadWorkspaceData();
    loadVault();
    loadNotificationPreferences();
    showToast('Logged out', '✓');
  }

  document.getElementById('ws-logout-btn').addEventListener('click', logOutCurrentUser);
  navLogoutBtn.addEventListener('click', logOutCurrentUser);

  document.getElementById('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('auth-email').value.trim();
    const name = authNameInput.value.trim();
    if (!email) return;
    if (!accentiaSupabase) {
      authSub.textContent = supabaseSetupError || 'Configure Supabase first. No account or secure session is created in demo mode.';
      showToast('Supabase is not configured yet', '!');
      return;
    }

    authSubmitBtn.disabled = true;
    authSub.textContent = authMode === 'signup' ? 'Creating your account…' : 'Signing you in…';
    try {
      if (authMode === 'signup') {
        const { data, error } = await accentiaSupabase.auth.signUp({
          email,
          password: document.getElementById('auth-pass').value,
          options: {
            data: { display_name: name },
            emailRedirectTo: `${window.location.origin}${window.location.pathname}`
          }
        });
        if (error) throw error;
        if (data.session) {
          currentAuthUser = data.user;
          syncAuthUI();
          authModal.classList.remove('open');
          loadDeveloperForum();
          loadSavedJobs();
          loadWorkspaceData();
          loadVault();
          loadNotificationPreferences();
          showAuthSuccess(data.user);
        } else {
          authSub.textContent = 'Check your email to confirm your account, then log in.';
        }
      } else {
        const { data, error } = await accentiaSupabase.auth.signInWithPassword({
          email,
          password: document.getElementById('auth-pass').value
        });
        if (error) throw error;
        currentAuthUser = data.user;
        syncAuthUI();
        authModal.classList.remove('open');
        loadDeveloperForum();
        loadSavedJobs();
        loadWorkspaceData();
        loadVault();
        loadNotificationPreferences();
        showAuthSuccess(data.user);
      }
    } catch (error) {
      authSub.textContent = error.message || 'Authentication failed. Please try again.';
    } finally {
      authSubmitBtn.disabled = false;
    }
  });

  async function initializeSupabaseAuth() {
    if (!accentiaSupabase) return;
    const { data, error } = await accentiaSupabase.auth.getSession();
    if (error) {
      showToast(`Could not restore your sign-in: ${error.message}`, '!');
      return;
    }
    currentAuthUser = data.session?.user || null;
    syncAuthUI();
    if (isSupabaseAuthRedirect && currentAuthUser) showAuthSuccess(currentAuthUser);
    loadDeveloperForum();
    loadSavedJobs();
    loadWorkspaceData();
    loadVault();
    loadNotificationPreferences();
    accentiaSupabase.auth.onAuthStateChange((event, session) => {
      currentAuthUser = session?.user || null;
      syncAuthUI();
      if (event === 'SIGNED_IN') showAuthSuccess(currentAuthUser);
      if (event === 'SIGNED_OUT') lastAuthSuccessUserId = null;
      loadDeveloperForum();
      loadSavedJobs();
      loadWorkspaceData();
      loadVault();
      loadNotificationPreferences();
    });
  }

  initializeSupabaseAuth();
  syncAuthUI();

  /* Vault logic */
  const VAULT_BUCKET = 'accentia-private-documents';
  const VAULT_MAX_BYTES = 25 * 1024 * 1024;
  const VAULT_MIME_TYPES = {
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    odt: 'application/vnd.oasis.opendocument.text',
    txt: 'text/plain',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png'
  };
  let vaultFiles = accentiaSupabase ? [] : readJSON(STORE_KEYS.files, []);
  let vaultSearch = '';
  const fileUpload = document.getElementById('file-upload');
  const uploadZone = document.getElementById('upload-zone');
  const vaultStorageHint = document.getElementById('vault-storage-hint');
  const newFolderButton = document.getElementById('new-folder-btn');

  function formatBytes(bytes) {
    if (!bytes) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(1) + ' MB';
  }

  vaultFiles = (Array.isArray(vaultFiles) ? vaultFiles : []).map((f, i) => ({
    id: f.id || `vault-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
    name: String(f.name || 'Untitled'),
    size: Number(f.size) || 0,
    folder: Boolean(f.folder),
    cloud: false
  }));
  if (!accentiaSupabase) writeJSON(STORE_KEYS.files, vaultFiles);

  function updateVaultStorageHint() {
    if (!accentiaSupabase) {
      vaultStorageHint.textContent = 'Demo mode: only file names and sizes are saved in this browser; file contents are not uploaded.';
      fileUpload.disabled = false;
      return;
    }
    if (!currentAuthUser) {
      vaultStorageHint.textContent = 'Sign in to upload private files. Each account can access only its own Vault documents.';
      fileUpload.disabled = true;
      return;
    }
    vaultStorageHint.textContent = 'Private cloud storage: only your signed-in account can access these files. PDF, Word, ODT, TXT, JPG, and PNG files up to 25 MB are supported.';
    fileUpload.disabled = false;
  }

  async function loadVault() {
    updateVaultStorageHint();
    if (!accentiaSupabase) {
      renderVault();
      return;
    }
    if (!currentAuthUser) {
      vaultFiles = [];
      renderVault();
      return;
    }
    const { data, error } = await accentiaSupabase
      .from('vault_items')
      .select('id,name,is_folder,storage_path,size_bytes,mime_type')
      .eq('user_id', currentAuthUser.id)
      .order('created_at', { ascending: false });
    if (error) {
      showToast(`Could not load your private Vault: ${error.message}`, '!');
      return;
    }
    vaultFiles = (data || []).map((item) => ({
      id: item.id,
      name: item.name,
      size: Number(item.size_bytes) || 0,
      folder: item.is_folder,
      cloud: !item.is_folder,
      storagePath: item.storage_path,
      mimeType: item.mime_type
    }));
    renderVault();
  }

  function renderVault() {
    const grid = document.getElementById('repo-grid');
    const items = vaultSearch
      ? vaultFiles.filter((f) => f.name.toLowerCase().includes(vaultSearch.toLowerCase()))
      : vaultFiles;

    const totalBytes = vaultFiles.reduce((sum, f) => sum + (f.size || 0), 0);
    document.getElementById('file-count').textContent = String(vaultFiles.length);
    document.getElementById('total-size').textContent = formatBytes(totalBytes);

    if (!items.length) {
      grid.innerHTML = `<div class="repo-empty">
        <i class="fas fa-folder-open" style="font-size:2rem;margin-bottom:10px;display:block;color:var(--primary);"></i>
        <p>${vaultSearch ? 'No matching files found.' : accentiaSupabase && !currentAuthUser ? 'Sign in to see and manage your private Vault.' : 'Your vault is empty. Upload files or add a folder above.'}</p>
      </div>`;
      return;
    }

    grid.innerHTML = items.map((f) => `
      <div class="file-card">
        <div class="card-icon"><i class="fas ${f.folder ? 'fa-folder' : 'fa-file-lines'}"></i></div>
        <div class="card-title">${esc(f.name)}</div>
        <div class="card-meta">${f.folder ? 'Folder' : `${formatBytes(f.size || 0)}${f.cloud ? ' · Private' : ''}`}</div>
        <div class="devtool-actions" style="margin-top:10px;">
          ${f.cloud ? `<button type="button" class="btn ghost small" onclick="downloadVaultItem('${esc(f.id)}')">Download</button>` : ''}
          <button type="button" class="btn ghost small" onclick="deleteVaultItem('${esc(f.id)}')" aria-label="Remove ${esc(f.name)}">Remove</button>
        </div>
      </div>
    `).join('');
  }

  async function deleteVaultItem(id) {
    const item = vaultFiles.find((file) => file.id === id);
    if (!item) return;
    if (accentiaSupabase) {
      if (!currentAuthUser) {
        openAuthModal('login');
        showToast('Sign in to manage private Vault files', '!');
        return;
      }
      if (item.storagePath) {
        const { error: storageError } = await accentiaSupabase.storage
          .from(VAULT_BUCKET)
          .remove([item.storagePath]);
        if (storageError) {
          showToast(`Could not remove the private file: ${storageError.message}`, '!');
          return;
        }
      }
      const { error } = await accentiaSupabase.from('vault_items')
        .delete().eq('id', id).eq('user_id', currentAuthUser.id);
      if (error) {
        showToast(`The file was removed from storage, but its Vault record could not be deleted: ${error.message}`, '!');
        return;
      }
      vaultFiles = vaultFiles.filter((file) => file.id !== id);
      renderVault();
      showToast('Removed item from your private Vault', '🗑');
      return;
    }
    vaultFiles = vaultFiles.filter((f) => f.id !== id);
    writeJSON(STORE_KEYS.files, vaultFiles);
    renderVault();
    showToast('Removed item from Vault', '🗑');
  }

  async function downloadVaultItem(id) {
    const item = vaultFiles.find((file) => file.id === id);
    if (!item?.storagePath || !accentiaSupabase || !currentAuthUser) {
      showToast('Sign in to download your private document', '!');
      return;
    }
    const { data, error } = await accentiaSupabase.storage
      .from(VAULT_BUCKET)
      .createSignedUrl(item.storagePath, 60, { download: item.name });
    if (error) {
      showToast(`Could not create a private download link: ${error.message}`, '!');
      return;
    }
    const link = document.createElement('a');
    link.href = data.signedUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  }

  async function addUploadedFiles(fileList) {
    const filesArr = Array.from(fileList || []);
    if (!filesArr.length) return;
    if (accentiaSupabase) {
      if (!currentAuthUser) {
        openAuthModal('login');
        showToast('Sign in before uploading private documents', '!');
        fileUpload.value = '';
        return;
      }
      let uploaded = 0;
      const failures = [];
      fileUpload.disabled = true;
      try {
        for (const file of filesArr) {
          let storagePath = '';
          let objectUploaded = false;
          try {
            const extension = file.name.split('.').pop().toLowerCase();
            const mimeType = VAULT_MIME_TYPES[extension];
            if (!mimeType || (file.type && file.type !== mimeType)) {
              failures.push(`${file.name}: unsupported file type`);
              continue;
            }
            if (file.size > VAULT_MAX_BYTES) {
              failures.push(`${file.name}: exceeds 25 MB`);
              continue;
            }
            const id = crypto.randomUUID();
            const safeName = file.name.replace(/[\\/:*?"<>|]/g, '_').trim().slice(0, 200) || 'document';
            storagePath = `${currentAuthUser.id}/${id}--${safeName}`;
            const { error: uploadError } = await accentiaSupabase.storage
              .from(VAULT_BUCKET)
              .upload(storagePath, file, { contentType: mimeType, upsert: false });
            if (uploadError) {
              failures.push(`${file.name}: ${uploadError.message}`);
              continue;
            }
            objectUploaded = true;
            const { error: recordError } = await accentiaSupabase.from('vault_items').insert({
              id,
              user_id: currentAuthUser.id,
              name: file.name.slice(0, 255),
              storage_path: storagePath,
              size_bytes: file.size,
              mime_type: mimeType
            });
            if (recordError) {
              const { error: cleanupError } = await accentiaSupabase.storage
                .from(VAULT_BUCKET)
                .remove([storagePath]);
              objectUploaded = false;
              failures.push(`${file.name}: ${recordError.message}${cleanupError ? `; cleanup also failed: ${cleanupError.message}` : ''}`);
              continue;
            }
            objectUploaded = false;
            uploaded += 1;
          } catch (error) {
            let message = error.message || 'unexpected upload failure';
            if (objectUploaded && storagePath) {
              const { error: cleanupError } = await accentiaSupabase.storage
                .from(VAULT_BUCKET)
                .remove([storagePath]);
              if (cleanupError) message += `; cleanup also failed: ${cleanupError.message}`;
            }
            failures.push(`${file.name}: ${message}`);
          }
        }
      } finally {
        fileUpload.disabled = false;
        fileUpload.value = '';
      }
      await loadVault();
      if (uploaded) showToast(`Uploaded ${uploaded} private document${uploaded === 1 ? '' : 's'}`, '✓');
      if (failures.length) showToast(failures.join('; '), '!');
      return;
    }
    filesArr.forEach((file, i) => {
      vaultFiles.unshift({
        id: `vault-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        size: file.size || 0,
        folder: false
      });
    });
    writeJSON(STORE_KEYS.files, vaultFiles);
    renderVault();
    showToast(`Added ${filesArr.length} file(s) to Vault`, '📁');
  }

  fileUpload.addEventListener('change', () => addUploadedFiles(fileUpload.files));
  uploadZone.addEventListener('dragover', (e) => { e.preventDefault(); uploadZone.classList.add('drag-over'); });
  uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
  uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadZone.classList.remove('drag-over');
    addUploadedFiles(e.dataTransfer.files);
  });

  newFolderButton.addEventListener('click', async () => {
    const name = prompt('Folder name:');
    if (name && name.trim() && accentiaSupabase) {
      if (!currentAuthUser) {
        openAuthModal('login');
        showToast('Sign in to create a private Vault folder', '!');
        return;
      }
      const { data, error } = await accentiaSupabase.from('vault_items').insert({
        id: crypto.randomUUID(),
        user_id: currentAuthUser.id,
        name: name.trim().slice(0, 255),
        is_folder: true
      }).select('id,name,is_folder,size_bytes,storage_path,mime_type').single();
      if (error) {
        showToast(`Could not create folder: ${error.message}`, '!');
        return;
      }
      vaultFiles.unshift({
        id: data.id,
        name: data.name,
        size: 0,
        folder: true,
        cloud: false,
        storagePath: null
      });
      await loadVault();
      showToast('Private Vault folder created', '📁');
      return;
    }
    if (name && name.trim()) {
      vaultFiles.unshift({
        id: `vault-folder-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: name.trim(),
        size: 0,
        folder: true
      });
      writeJSON(STORE_KEYS.files, vaultFiles);
      loadVault();
      showToast('Folder created', '📁');
    }
  });

  document.getElementById('vault-search').addEventListener('input', (e) => {
    vaultSearch = e.target.value.trim();
    renderVault();
  });
  document.getElementById('vault-search-btn').addEventListener('click', () => {
    vaultSearch = document.getElementById('vault-search').value.trim();
    renderVault();
  });
  renderVault();

  /* Jobs & Business Pricing/Banking logic */
  const SAMPLE_JOBS = [
    { id: '1', title: 'Frontend Engineer (React / TypeScript)', company: 'Northstar Cloud', location: 'Remote', desc: 'Build accessible interfaces and design systems for developer tools.', tags: ['React', 'TypeScript', 'UI'], level: 'Mid', category: 'dev', featured: true, link: 'https://remoteok.com' },
    { id: '2', title: 'LLM & RAG Systems Engineer', company: 'Vektor Labs', location: 'Remote', desc: 'Design retrieval pipelines, evaluations, and API services in Python.', tags: ['Python', 'LLM', 'RAG', 'APIs'], level: 'Senior', category: 'ai', featured: false, link: 'https://remoteok.com' },
    { id: '3', title: 'Cloud & Kubernetes Engineer', company: 'HarborGrid', location: 'Cape Town · Hybrid', desc: 'Manage Terraform modules, CI/CD pipelines, and observability.', tags: ['AWS', 'Kubernetes', 'Terraform'], level: 'Senior', category: 'devops', featured: false, link: 'https://remoteok.com' },
    { id: '4', title: 'Junior Full-Stack Developer', company: 'BrightPath Digital', location: 'Remote', desc: 'Ship web features and work alongside senior engineers.', tags: ['JavaScript', 'Node.js', 'SQL'], level: 'Junior', category: 'dev', featured: false, link: 'https://remoteok.com' },
    { id: '5', title: 'Data & Analytics Engineer', company: 'MetricFlow', location: 'Remote', desc: 'Build warehouse models and automated data quality checks.', tags: ['SQL', 'dbt', 'Python'], level: 'Mid', category: 'data', featured: false, link: 'https://remoteok.com' },
    { id: '6', title: 'Application Security Analyst', company: 'ShieldOps', location: 'Remote', desc: 'Review auth flows, threat models, and security controls.', tags: ['Security', 'OWASP', 'Cloud'], level: 'Mid', category: 'cyber', featured: false, link: 'https://remoteok.com' }
  ];
  const JOB_CATEGORY_LABELS = {
    ai: 'AI / ML', dev: 'Software', devops: 'Cloud / DevOps', data: 'Data', cyber: 'Cybersecurity',
    business: 'Business', finance: 'Finance', healthcare: 'Healthcare', education: 'Education',
    marketing: 'Marketing', sales: 'Sales', customer_service: 'Customer service', design: 'Design',
    engineering: 'Engineering', trades: 'Skilled trades', hospitality: 'Hospitality',
    logistics: 'Logistics', legal: 'Legal', admin_hr: 'Admin & HR',
    public_service: 'Public service', other: 'Other'
  };

  let paidJobs = readJSON(STORE_KEYS.paidJobs, []);
  let allJobs = [...paidJobs, ...SAMPLE_JOBS];
  let accentiaJobs = [];
  let jobsLoaded = false;
  let jobsLoading = false;
  let currentJobFilter = 'all';
  let showSavedJobsOnly = false;
  let savedJobs = accentiaSupabase ? [] : readJSON(STORE_KEYS.savedJobs, []);

  async function loadSavedJobs() {
    if (!accentiaSupabase) return;
    if (!currentAuthUser) {
      savedJobs = [];
      loadJobs(document.getElementById('job-search').value.trim());
      return;
    }
    const { data, error } = await accentiaSupabase
      .from('saved_jobs')
      .select('job_key,title,company,location,description,apply_url,category')
      .eq('user_id', currentAuthUser.id)
      .order('created_at', { ascending: false });
    if (error) {
      showToast(`Could not load saved roles: ${error.message}`, '!');
      return;
    }
    savedJobs = (data || []).map((job) => ({
      id: job.job_key,
      title: job.title,
      company: job.company,
      location: job.location,
      desc: job.description,
      tags: [],
      level: 'Mid',
      category: job.category || 'other',
      featured: false,
      link: safeExternalUrl(job.apply_url)
    }));
    loadJobs(document.getElementById('job-search').value.trim());
  }

  function detectCategory(text) {
    const s = text.toLowerCase();
    if (/(ai|ml|llm|machine learning)/.test(s)) return 'ai';
    if (/(cyber|security|pentest|soc|infosec)/.test(s)) return 'cyber';
    if (/(devops|cloud|aws|gcp|azure|kubernetes|terraform)/.test(s)) return 'devops';
    if (/(data|analytics|dbt|sql|spark)/.test(s)) return 'data';
    if (/(software|frontend|front-end|backend|back-end|full.?stack|developer|programmer|javascript|typescript)/.test(s)) return 'dev';
    if (/(healthcare|medical|nurse|nursing|doctor|clinical|pharmacy|life sciences)/.test(s)) return 'healthcare';
    if (/(teacher|teaching|education|educator|instructor|academic|tutor)/.test(s)) return 'education';
    if (/(finance|accountant|accounting|bookkeeper|banking|financial)/.test(s)) return 'finance';
    if (/(marketing|communications|public relations|content strategist)/.test(s)) return 'marketing';
    if (/(sales|account executive|business development)/.test(s)) return 'sales';
    if (/(customer service|customer support|call center|client support)/.test(s)) return 'customer_service';
    if (/(designer|design|creative|illustrator|animator)/.test(s)) return 'design';
    if (/(engineer|mechanical|electrical|civil engineering)/.test(s)) return 'engineering';
    if (/(electrician|plumber|carpenter|welder|technician|construction|skilled trade)/.test(s)) return 'trades';
    if (/(hospitality|hotel|restaurant|chef|tourism|travel)/.test(s)) return 'hospitality';
    if (/(logistics|supply chain|warehouse|shipping|procurement|delivery)/.test(s)) return 'logistics';
    if (/(legal|lawyer|attorney|compliance|paralegal)/.test(s)) return 'legal';
    if (/(human resources|\bhr\b|administrative|administrator|office manager|receptionist)/.test(s)) return 'admin_hr';
    if (/(public service|nonprofit|non-profit|government|social worker)/.test(s)) return 'public_service';
    if (/(business|operations|project manager|management|consultant)/.test(s)) return 'business';
    return 'other';
  }

  function detectLevel(text) {
    const s = text.toLowerCase();
    if (/(senior|sr\.|lead|principal)/.test(s)) return 'Senior';
    if (/(junior|jr\.|entry|intern)/.test(s)) return 'Junior';
    return 'Mid';
  }

  function handleLinkKey(e, action) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      action();
    }
  }

  function safeExternalUrl(url, fallback = 'https://remoteok.com') {
    try {
      const parsed = new URL(String(url || ''), window.location.origin);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.href;
      }
    } catch (_) {}
    return fallback;
  }

  function jsAttrArg(val) {
    return String(val ?? '')
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/"/g, '&quot;');
  }

  function withTimeout(promise, timeoutMs, message) {
    let timeoutId;
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
      })
    ]).finally(() => clearTimeout(timeoutId));
  }

  async function loadJobs(query = '', refresh = false) {
    if ((!jobsLoaded || refresh) && !jobsLoading) {
      const previousJobs = [...allJobs];
      const previousExternalJobs = previousJobs.filter((job) =>
        !String(job.id).startsWith('accentia-') && !String(job.id).startsWith('paid-')
      );
      jobsLoading = true;
      document.getElementById('refresh-jobs-btn').disabled = true;
      try {
        if (accentiaSupabase) {
          try {
            const { data, error } = await withTimeout(accentiaSupabase
              .from('jobs')
              .select('id,title,company,location,description,tags,experience_level,category,apply_url,plan,created_at')
              .eq('status', 'approved')
              .order('created_at', { ascending: false })
              .limit(100), 10000, 'Loading approved listings timed out.');
            if (error) {
              showToast(`Could not load Accentia listings: ${error.message}`, '!');
              accentiaJobs = [];
            } else {
              accentiaJobs = (data || []).map((job) => ({
                id: `accentia-${job.id}`,
                title: job.title,
                company: job.company,
                location: job.location,
                desc: job.description,
                tags: Array.isArray(job.tags) ? job.tags : [],
                level: job.experience_level,
                category: job.category,
                featured: job.plan === 'featured',
                link: safeExternalUrl(job.apply_url)
              }));
            }
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            showToast(`Could not load Accentia listings: ${message}`, '!');
            console.error('Accentia listings request failed:', message);
            accentiaJobs = [];
          }
        }
        const feedStatus = document.getElementById('job-feed-status');
        if (accentiaSupabase) {
          try {
            const functionName = refresh
              ? `jobs-feed?refresh=1&request=${Date.now()}`
              : 'jobs-feed';
            const { data: feed, error: feedError } = await withTimeout(
              accentiaSupabase.functions.invoke(functionName, { method: 'GET' }),
              10000,
              'The cached job feed request timed out.'
            );
            if (feedError) {
              feedStatus.textContent = refresh
                ? 'Could not refresh the live feed; showing the previous listings.'
                : 'The live job feed is temporarily unavailable; showing example listings and other available roles.';
              console.error('Accentia cached job feed request failed:', feedError.message);
              allJobs = refresh ? previousJobs : [...paidJobs, ...accentiaJobs, ...SAMPLE_JOBS];
            } else if (feed && Array.isArray(feed.jobs)) {
              const parsed = feed.jobs
                .filter((job) => job && typeof job.position === 'string' && job.position.trim())
                .slice(0, 24)
                .map((job, i) => ({
                  id: String(job.id || ('live-' + i)),
                  title: job.position.trim(),
                  company: String(job.company || 'Company').trim(),
                  location: String(job.location || 'Remote').trim(),
                  desc: String(job.description || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200),
                  tags: Array.isArray(job.tags) ? job.tags.slice(0, 4).map(String) : [],
                  level: detectLevel(`${job.position} ${job.description || ''}`),
                  category: detectCategory(`${job.position} ${(Array.isArray(job.tags) ? job.tags : []).join(' ')}`),
                  featured: false,
                  link: safeExternalUrl(job.url, 'https://remoteok.com')
                }));
              allJobs = [
                ...paidJobs,
                ...accentiaJobs,
                ...(parsed.length ? parsed : refresh ? previousExternalJobs : SAMPLE_JOBS)
              ];
              if (feed.refreshInProgress) {
                feedStatus.textContent = 'A feed refresh is already underway; showing the latest cached roles.';
              } else if (feed.stale) {
                feedStatus.textContent = 'Showing cached external roles while the live feed refreshes.';
              } else if (refresh) {
                feedStatus.textContent = `Job listings refreshed${feed.fetchedAt ? ` at ${new Date(feed.fetchedAt).toLocaleTimeString()}` : ''}.`;
              } else {
                feedStatus.textContent = parsed.length ? '' : 'No live roles are available right now; showing example listings.';
              }
            } else {
              feedStatus.textContent = refresh
                ? 'The feed returned no usable listings; showing the previous roles.'
                : 'The live job feed returned no usable listings; showing example listings and other available roles.';
              allJobs = [...paidJobs, ...accentiaJobs, ...(refresh ? previousExternalJobs : SAMPLE_JOBS)];
            }
          } catch (error) {
            feedStatus.textContent = refresh
              ? 'Could not refresh the live feed; showing the previous listings.'
              : 'The live job feed is temporarily unavailable; showing example listings and other available roles.';
            console.error('Accentia cached job feed request failed:', error instanceof Error ? error.message : String(error));
            allJobs = refresh ? previousJobs : [...paidJobs, ...accentiaJobs, ...SAMPLE_JOBS];
          }
        } else {
          feedStatus.textContent = 'Live roles require the configured Supabase job-feed function; demo roles are shown here.';
          allJobs = [...paidJobs, ...SAMPLE_JOBS];
        }
        if (!allJobs.some((job) => String(job.id).startsWith('accentia-'))) {
          allJobs = [...paidJobs, ...accentiaJobs, ...(allJobs.filter((job) => !String(job.id).startsWith('paid-')))];
        }
        jobsLoaded = true;
      } finally {
        jobsLoading = false;
        document.getElementById('refresh-jobs-btn').disabled = false;
      }
    }
    if (jobsLoading) return;
    query = document.getElementById('job-search').value.trim();

    let list = showSavedJobsOnly ? [...savedJobs] : [...allJobs];
    if (query) {
      const q = query.toLowerCase();
      list = list.filter((j) =>
        j.title.toLowerCase().includes(q) ||
        j.company.toLowerCase().includes(q) ||
        j.location.toLowerCase().includes(q) ||
        j.desc.toLowerCase().includes(q) ||
        j.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    const locationQuery = document.getElementById('job-location-search').value.trim().toLowerCase();
    if (locationQuery) {
      list = list.filter((j) => j.location.toLowerCase().includes(locationQuery));
    }
    if (currentJobFilter !== 'all') {
      list = list.filter((j) =>
        currentJobFilter === 'remote'
          ? j.location.toLowerCase().includes('remote')
          : j.category === currentJobFilter
      );
    }
    if (document.getElementById('sort-select').value === 'alpha') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else {
      list.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    }
    renderJobs(list);
  }

  function renderJobs(jobs) {
    document.getElementById('results-count').textContent = `${jobs.length} ${jobs.length === 1 ? 'role' : 'roles'}${showSavedJobsOnly ? ' saved' : ''}`;
    document.getElementById('cnt-sr').textContent = jobs.filter((j) => j.level === 'Senior').length;
    document.getElementById('cnt-mid').textContent = jobs.filter((j) => j.level === 'Mid').length;
    document.getElementById('cnt-jr').textContent = jobs.filter((j) => j.level === 'Junior').length;
    document.getElementById('saved-jobs-summary').textContent = `${savedJobs.length} saved ${savedJobs.length === 1 ? 'role' : 'roles'}`;
    document.getElementById('show-saved-jobs').innerHTML = showSavedJobsOnly
      ? 'Show all roles <i class="fas fa-arrow-right"></i>'
      : 'View saved roles <i class="fas fa-arrow-right"></i>';

    const grid = document.getElementById('jobs-grid');
    if (!jobs.length) {
      grid.innerHTML = `<p style="color:var(--muted);">${showSavedJobsOnly && !savedJobs.length ? 'You have not saved any roles yet. Save a job to keep it here.' : 'No roles match your current search. Try another keyword or location.'}</p>`;
      return;
    }

    grid.innerHTML = jobs.map((job) => {
      const isSaved = savedJobs.some((s) => s.id === job.id);
      return `
        <article class="job-card ${job.featured ? 'featured' : ''}">
          <div class="job-card-header">
            <div>
              <div class="job-title">${esc(job.title)}</div>
              <div class="job-company">${esc(job.company)}</div>
            </div>
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
              ${job.featured ? '<span class="badge featured-badge">Featured</span>' : ''}
              <span class="badge">${esc(JOB_CATEGORY_LABELS[job.category] || 'Other')}</span>
              <span class="badge">${esc(job.level)}</span>
            </div>
          </div>
          <div style="font-size:0.82rem;color:var(--muted);">${esc(job.location)}</div>
          <p style="font-size:0.88rem;color:var(--muted);">${esc(job.desc)}</p>
          <div class="job-tags">${job.tags.map((t) => `<span class="job-tag">${esc(t)}</span>`).join('')}</div>
          <div class="job-footer">
            <button type="button" class="btn ghost small" onclick="toggleSaveJob('${jsAttrArg(job.id)}')">
              <i class="fa${isSaved ? 's' : 'r'} fa-bookmark"></i> ${isSaved ? 'Saved' : 'Save'}
            </button>
            ${accentiaSupabase && String(job.id).startsWith('accentia-') ? `<button type="button" class="btn ghost small" data-report-job="${esc(job.id)}">Report</button>` : ''}
            <a href="${esc(safeExternalUrl(job.link))}" target="_blank" rel="noopener noreferrer" class="btn primary small">Apply →</a>
          </div>
        </article>
      `;
    }).join('');
  }

  async function toggleSaveJob(id) {
    const job = allJobs.find((j) => j.id === id) || savedJobs.find((j) => j.id === id);
    if (!job) return;
    const exists = savedJobs.some((s) => s.id === id);
    if (accentiaSupabase) {
      if (!currentAuthUser) {
        openAuthModal('login');
        showToast('Sign in to save roles across your devices', '!');
        return;
      }
      const result = exists
        ? await accentiaSupabase.from('saved_jobs').delete().eq('user_id', currentAuthUser.id).eq('job_key', String(id))
        : await accentiaSupabase.from('saved_jobs').insert({
          user_id: currentAuthUser.id,
          job_key: String(id),
          title: job.title,
          company: job.company,
          location: job.location,
          description: job.desc,
          apply_url: safeExternalUrl(job.link),
          category: job.category || 'other'
        });
      if (result.error) {
        showToast(`Could not update saved roles: ${result.error.message}`, '!');
        return;
      }
      await loadSavedJobs();
      showToast(exists ? 'Removed saved role' : 'Saved role to your account', '🔖');
      return;
    }
    savedJobs = exists ? savedJobs.filter((s) => s.id !== id) : [...savedJobs, job];
    writeJSON(STORE_KEYS.savedJobs, savedJobs);
    loadJobs(document.getElementById('job-search').value.trim());
    showToast(exists ? 'Removed saved job' : 'Saved job', '🔖');
  }

  document.getElementById('jobs-grid').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-report-job]');
    if (!button || !accentiaSupabase) return;
    if (!currentAuthUser) {
      openAuthModal('login');
      showToast('Sign in to report a listing', '!');
      return;
    }
    const reason = window.prompt('Briefly explain why you are reporting this listing:');
    if (!reason || reason.trim().length < 5) {
      if (reason !== null) showToast('Please enter at least five characters', '!');
      return;
    }
    const { error } = await accentiaSupabase.from('content_reports').insert({
      reporter_id: currentAuthUser.id,
      job_id: button.getAttribute('data-report-job').replace(/^accentia-/, ''),
      reason: reason.trim().slice(0, 500)
    });
    if (error) {
      showToast(`Could not submit report: ${error.message}`, '!');
      return;
    }
    showToast('Report sent to Accentia moderators', '✓');
  });

  /* Redirect Post Now to Business Pricing & Banking */
  function openPostNow() {
    showView('pricing');
  }

  document.getElementById('open-post-job-btn').addEventListener('click', openPostNow);
  document.getElementById('hero-post-job-btn').addEventListener('click', openPostNow);
  document.getElementById('jobs-post-job-btn').addEventListener('click', openPostNow);

  let selectedPlan = { plan: 'standard', price: 'R299 ($19)', label: 'Standard Listing (30 Days)' };
  const pricingSummary = document.getElementById('pricing-selected-summary');
  const bpSubmitBtn = document.getElementById('bp-submit-btn');
  const paymentReferenceInput = document.getElementById('bp-ref');
  function updatePricingSubmissionNotice() {
    if (!accentiaSupabase) return;
    pricingSummary.textContent = 'Payments are not connected yet. Listings are submitted for manual review; no payment is processed.';
    bpSubmitBtn.textContent = 'Submit Listing for Review';
    paymentReferenceInput.disabled = true;
    paymentReferenceInput.placeholder = 'Payment reference unavailable until payment integration is added';
  }
  updatePricingSubmissionNotice();

  document.querySelectorAll('.pricing-card').forEach((card) => {
    const pick = () => {
      document.querySelectorAll('.pricing-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      selectedPlan = {
        plan: card.getAttribute('data-plan') || 'standard',
        price: card.getAttribute('data-price') || 'R299 ($19)',
        label: card.getAttribute('data-label') || 'Standard Listing (30 Days)'
      };
      if (accentiaSupabase) {
        pricingSummary.textContent = `Requested: ${selectedPlan.label}. Payments are not connected; listings remain pending review.`;
        bpSubmitBtn.textContent = 'Submit Listing for Review';
      } else {
        pricingSummary.textContent = `Selected: ${selectedPlan.label} — ${selectedPlan.price}`;
        bpSubmitBtn.textContent = `Confirm Payment & Publish — ${selectedPlan.price}`;
      }
    };
    card.addEventListener('click', pick);
    card.querySelector('.select-plan-btn')?.addEventListener('click', (e) => { e.stopPropagation(); pick(); });
  });

  document.getElementById('pricing-checkout-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('bp-title').value.trim();
    const company = document.getElementById('bp-company').value.trim();
    const location = document.getElementById('bp-location').value.trim();
    const category = document.getElementById('bp-category').value;
    const level = document.getElementById('bp-level').value;
    const tags = document.getElementById('bp-tags').value.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4);
    const link = safeExternalUrl(document.getElementById('bp-link').value.trim(), 'https://remoteok.com');
    const desc = document.getElementById('bp-desc').value.trim();
    if (!title || !company || !location || !desc) return;

    if (accentiaSupabase) {
      if (!currentAuthUser) {
        openAuthModal('login');
        showToast('Sign in before submitting a job listing', '!');
        return;
      }

      const { error } = await accentiaSupabase.from('jobs').insert({
        employer_id: currentAuthUser.id,
        title,
        company,
        location,
        description: desc,
        tags,
        experience_level: level,
        category,
        apply_url: link
      });
      if (error) {
        showToast(`Could not submit the listing: ${error.message}`, '!');
        return;
      }
      e.currentTarget.reset();
      showToast('Job submitted and is waiting for moderator approval', '✓');
      return;
    }

    const newJob = {
      id: `paid-${Date.now()}`,
      title,
      company,
      location,
      desc,
      tags,
      level,
      category,
      featured: selectedPlan.plan === 'featured',
      link
    };

    paidJobs = [newJob, ...paidJobs];
    writeJSON(STORE_KEYS.paidJobs, paidJobs);
    allJobs = [...paidJobs, ...allJobs.filter((j) => !String(j.id).startsWith('paid-'))];
    e.currentTarget.reset();
    showView('jobs');
    loadJobs(document.getElementById('job-search').value.trim());
    showToast(`Published ${selectedPlan.label} (${selectedPlan.price})`, '💼');
  });

  document.getElementById('show-saved-jobs').addEventListener('click', () => {
    showSavedJobsOnly = !showSavedJobsOnly;
    if (showSavedJobsOnly) {
      document.getElementById('job-search').value = '';
      document.getElementById('job-location-search').value = '';
      currentJobFilter = 'all';
      document.getElementById('job-category-filter').value = 'all';
    }
    loadJobs(document.getElementById('job-search').value.trim());
  });

  function searchJobs(query) {
    const search = String(query || '').trim();
    document.getElementById('job-search').value = search;
    currentJobFilter = 'all';
    document.getElementById('job-category-filter').value = 'all';
    showSavedJobsOnly = false;
    showView('jobs');
    loadJobs(search);
  }

  document.getElementById('home-job-search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    searchJobs(document.getElementById('home-job-search').value);
  });

  document.getElementById('card-starts-here-form').addEventListener('submit', (e) => {
    e.preventDefault();
    searchJobs(document.getElementById('card-starts-here-input').value);
  });

  document.querySelectorAll('[data-job-search]').forEach((button) => {
    button.addEventListener('click', () => searchJobs(button.getAttribute('data-job-search')));
  });

  document.getElementById('job-category-filter').addEventListener('change', (event) => {
    currentJobFilter = event.currentTarget.value;
    loadJobs(document.getElementById('job-search').value.trim());
  });

  document.getElementById('job-search-btn').addEventListener('click', () => loadJobs(document.getElementById('job-search').value.trim()));
  document.getElementById('job-search').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') loadJobs(document.getElementById('job-search').value.trim());
  });
  document.getElementById('job-location-search').addEventListener('input', () => loadJobs(document.getElementById('job-search').value.trim()));
  document.getElementById('refresh-jobs-btn').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const originalContent = button.innerHTML;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.innerHTML = '<i class="fas fa-sync-alt fa-spin"></i> Refreshing';
    document.getElementById('job-feed-status').textContent = 'Refreshing live job listings...';
    try {
      await loadJobs(document.getElementById('job-search').value.trim(), true);
    } finally {
      button.innerHTML = originalContent;
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  });
  document.getElementById('sort-select').addEventListener('change', () => loadJobs(document.getElementById('job-search').value.trim()));
  if (accentiaSupabase) {
    document.getElementById('job-feed-status').textContent = 'Loading approved listings and the cached feed; example roles are shown until results arrive.';
  }
  renderJobs(allJobs);
  loadJobs();

  /* Workspace logic */
  let wsTasks = accentiaSupabase ? [] : readJSON(STORE_KEYS.tasks, [
    { id: '1', title: 'Update resume PDF in Vault', status: 'todo' },
    { id: '2', title: 'Shortlist remote engineering roles', status: 'doing' },
    { id: '3', title: 'Set up project checklist', status: 'done' }
  ]);
  let wsNotes = accentiaSupabase ? [] : readJSON(STORE_KEYS.notes, [
    { title: 'Interview Prep', body: 'Review portfolio projects and system design notes.' }
  ]);
  let wsApplications = accentiaSupabase ? [] : readJSON(STORE_KEYS.applications, []);
  const defaultNotificationPreferences = {
    email_replies: false,
    email_application_reminders: false,
    job_digest_frequency: 'off',
    job_categories: ['ai', 'dev', 'devops', 'data', 'cyber', 'business', 'finance', 'healthcare', 'education', 'marketing', 'sales', 'customer_service', 'design', 'engineering', 'trades', 'hospitality', 'logistics', 'legal', 'admin_hr', 'public_service', 'other'],
    job_location: ''
  };
  let notificationPreferences = { ...defaultNotificationPreferences };
  const notificationPreferencesForm = document.getElementById('notification-preferences-form');
  let devForumPosts = readJSON(STORE_KEYS.devForum, []);
  if (!Array.isArray(devForumPosts)) devForumPosts = [];
  const forumUserId = (() => {
    const user = readJSON(STORE_KEYS.user, null);
    return user && user.email ? String(user.email).trim().toLowerCase() : 'local-developer';
  })();
  const createLocalId = (prefix) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

  function renderNotificationPreferences() {
    document.getElementById('notify-forum-replies').checked = notificationPreferences.email_replies;
    document.getElementById('notify-application-reminders').checked = notificationPreferences.email_application_reminders;
    document.getElementById('job-digest-frequency').value = notificationPreferences.job_digest_frequency;
    document.getElementById('job-alert-location').value = notificationPreferences.job_location || '';
    document.querySelectorAll('input[name="job-category"]').forEach((input) => {
      input.checked = notificationPreferences.job_categories.includes(input.value);
    });

    const signedIn = Boolean(accentiaSupabase && currentAuthUser);
    notificationPreferencesForm.querySelectorAll('input,select').forEach((input) => {
      input.disabled = !signedIn;
    });
    notificationPreferencesForm.querySelector('button[type="submit"]').disabled = !accentiaSupabase;
    if (!accentiaSupabase) {
      document.getElementById('notification-preferences-status').textContent = 'Connect Supabase to save account notification preferences.';
    } else if (!currentAuthUser) {
      document.getElementById('notification-preferences-status').textContent = 'Sign in to manage your email notification preferences.';
    }
  }

  async function loadNotificationPreferences() {
    if (!accentiaSupabase || !currentAuthUser) {
      notificationPreferences = { ...defaultNotificationPreferences };
      renderNotificationPreferences();
      return;
    }
    const { data, error } = await accentiaSupabase
      .from('notification_preferences')
      .select('email_replies,email_application_reminders,job_digest_frequency,job_categories,job_location')
      .eq('user_id', currentAuthUser.id)
      .maybeSingle();
    if (error) {
      document.getElementById('notification-preferences-status').textContent = `Could not load notification preferences: ${error.message}`;
      renderNotificationPreferences();
      return;
    }
    notificationPreferences = data
      ? { ...defaultNotificationPreferences, ...data, job_categories: data.job_categories || [] }
      : { ...defaultNotificationPreferences };
    document.getElementById('notification-preferences-status').textContent = '';
    renderNotificationPreferences();
  }

  notificationPreferencesForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const status = document.getElementById('notification-preferences-status');
    if (!accentiaSupabase) {
      status.textContent = 'Notification preferences require the connected Supabase backend.';
      return;
    }
    if (!currentAuthUser) {
      openAuthModal('login');
      showToast('Sign in to save notification preferences', '!');
      return;
    }

    const jobCategories = [...document.querySelectorAll('input[name="job-category"]:checked')]
      .map((input) => input.value);
    const preferences = {
      user_id: currentAuthUser.id,
      email_replies: document.getElementById('notify-forum-replies').checked,
      email_application_reminders: document.getElementById('notify-application-reminders').checked,
      job_digest_frequency: document.getElementById('job-digest-frequency').value,
      job_categories: jobCategories,
      job_location: document.getElementById('job-alert-location').value.trim()
    };
    if (preferences.job_digest_frequency !== 'off' && !jobCategories.length) {
      status.textContent = 'Select at least one job category or turn matching job emails off.';
      return;
    }

    const { data, error } = await accentiaSupabase.from('notification_preferences')
      .upsert(preferences, { onConflict: 'user_id' })
      .select('email_replies,email_application_reminders,job_digest_frequency,job_categories,job_location')
      .single();
    if (error) {
      status.textContent = `Could not save notification preferences: ${error.message}`;
      return;
    }
    notificationPreferences = { ...defaultNotificationPreferences, ...data };
    status.textContent = 'Preferences saved. Email delivery still needs an email provider and a secure server-side dispatcher/scheduler.';
    renderNotificationPreferences();
    showToast('Notification preferences saved', '✓');
  });

  document.querySelectorAll('.ws-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.getAttribute('data-wstab');
      document.querySelectorAll('.ws-tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.ws-panel').forEach((p) => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById('wspanel-' + target)?.classList.add('active');
    });
  });

  async function loadWorkspaceData() {
    if (!accentiaSupabase) return;
    if (!currentAuthUser) {
      wsTasks = [];
      wsNotes = [];
      wsApplications = [];
      renderWorkspace();
      return;
    }

    const userId = currentAuthUser.id;
    const [taskResult, noteResult, applicationResult] = await Promise.all([
      accentiaSupabase.from('workspace_tasks').select('id,title,status').eq('user_id', userId).order('created_at', { ascending: false }),
      accentiaSupabase.from('workspace_notes').select('id,title,body').eq('user_id', userId).order('created_at', { ascending: false }),
      accentiaSupabase.from('applications').select('id,role_title,company,status,notes').eq('user_id', userId).order('created_at', { ascending: false })
    ]);
    const error = taskResult.error || noteResult.error || applicationResult.error;
    if (error) {
      showToast(`Could not load workspace data: ${error.message}`, '!');
      return;
    }
    wsTasks = taskResult.data || [];
    wsNotes = noteResult.data || [];
    wsApplications = applicationResult.data || [];
    renderWorkspace();
  }

  function renderWorkspace() {
    const cols = [
      { key: 'todo', label: 'To Do' },
      { key: 'doing', label: 'In Progress' },
      { key: 'done', label: 'Done' }
    ];

    if (!Array.isArray(wsTasks)) wsTasks = [];
    if (!Array.isArray(wsNotes)) wsNotes = [];
    if (!Array.isArray(wsApplications)) wsApplications = [];

    document.getElementById('ws-board-grid').innerHTML = cols.map((col) => {
      const items = wsTasks.filter((t) => t.status === col.key);
      return `
        <div class="board-col">
          <strong>${col.label} (${items.length})</strong>
          ${items.map((t) => `
            <div class="task-card">
              <div style="font-weight:500;font-size:0.9rem;margin-bottom:8px;">${esc(t.title)}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${col.key !== 'todo' ? `<button type="button" class="copy-btn" onclick="moveTask('${jsAttrArg(t.id)}','todo')">To Do</button>` : ''}
                ${col.key !== 'doing' ? `<button type="button" class="copy-btn" onclick="moveTask('${jsAttrArg(t.id)}','doing')">Doing</button>` : ''}
                ${col.key !== 'done' ? `<button type="button" class="copy-btn" onclick="moveTask('${jsAttrArg(t.id)}','done')">Done</button>` : ''}
                <button type="button" class="copy-btn" onclick="deleteTask('${jsAttrArg(t.id)}')">Delete</button>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }).join('');

    document.getElementById('ws-notes-grid').innerHTML = wsNotes.map((n, i) => `
      <div class="note-card">
        <div style="font-weight:500;margin-bottom:6px;">${esc(n.title)}</div>
        <p style="font-size:0.88rem;color:var(--muted);">${esc(n.body)}</p>
        <button type="button" class="copy-btn" style="margin-top:10px;" onclick="deleteNote(${i})">Delete</button>
      </div>
    `).join('');
    document.getElementById('applications-grid').innerHTML = wsApplications.length
      ? wsApplications.map((application) => `
        <article class="note-card application-card">
          <div style="font-weight:500;margin-bottom:4px;">${esc(application.role_title || application.title)}</div>
          <p style="font-size:0.88rem;color:var(--muted);">${esc(application.company)}</p>
          <label class="devtool-field">Status
            <select class="input" data-application-status="${esc(application.id)}">
              ${[['interested', 'Interested'], ['applied', 'Applied'], ['interview', 'Interview'], ['offer', 'Offer'], ['rejected', 'Rejected']]
                .map(([value, label]) => `<option value="${value}" ${application.status === value ? 'selected' : ''}>${label}</option>`).join('')}
            </select>
          </label>
          ${application.notes ? `<p style="font-size:0.88rem;color:var(--muted);white-space:pre-wrap;">${esc(application.notes)}</p>` : ''}
          <button type="button" class="copy-btn" style="margin-top:10px;" data-delete-application="${esc(application.id)}">Delete</button>
        </article>
      `).join('')
      : '<div class="forum-empty">No applications tracked yet. Add a role to keep your follow-ups organized.</div>';
  }

  async function moveTask(id, status) {
    if (accentiaSupabase) {
      if (!currentAuthUser) return;
      const { error } = await accentiaSupabase.from('workspace_tasks')
        .update({ status }).eq('id', id).eq('user_id', currentAuthUser.id);
      if (error) {
        showToast(`Could not update task: ${error.message}`, '!');
        return;
      }
    }
    wsTasks = wsTasks.map((t) => (t.id === id ? { ...t, status } : t));
    if (!accentiaSupabase) writeJSON(STORE_KEYS.tasks, wsTasks);
    renderWorkspace();
  }

  async function deleteTask(id) {
    if (accentiaSupabase) {
      if (!currentAuthUser) return;
      const { error } = await accentiaSupabase.from('workspace_tasks').delete()
        .eq('id', id).eq('user_id', currentAuthUser.id);
      if (error) {
        showToast(`Could not delete task: ${error.message}`, '!');
        return;
      }
    }
    wsTasks = wsTasks.filter((t) => t.id !== id);
    if (!accentiaSupabase) writeJSON(STORE_KEYS.tasks, wsTasks);
    renderWorkspace();
  }

  async function deleteNote(idx) {
    const note = wsNotes[idx];
    if (accentiaSupabase) {
      if (!currentAuthUser || !note) return;
      const { error } = await accentiaSupabase.from('workspace_notes').delete()
        .eq('id', note.id).eq('user_id', currentAuthUser.id);
      if (error) {
        showToast(`Could not delete note: ${error.message}`, '!');
        return;
      }
    }
    wsNotes.splice(idx, 1);
    if (!accentiaSupabase) writeJSON(STORE_KEYS.notes, wsNotes);
    renderWorkspace();
  }

  async function createTaskFromInput() {
    const input = document.getElementById('new-task-input');
    const title = input.value.trim();
    if (!title) {
      showToast('Enter a task title first', '!');
      input.focus();
      return;
    }
    if (accentiaSupabase) {
      if (!currentAuthUser) {
        openAuthModal('login');
        showToast('Sign in to save workspace tasks', '!');
        return;
      }
      const { data, error } = await accentiaSupabase.from('workspace_tasks')
        .insert({ user_id: currentAuthUser.id, title }).select('id,title,status').single();
      if (error) {
        showToast(`Could not add task: ${error.message}`, '!');
        return;
      }
      wsTasks.unshift(data);
      input.value = '';
      renderWorkspace();
      showToast('Task saved to your account', '✓');
      return;
    }
    wsTasks.unshift({ id: createLocalId('task'), title, status: 'todo' });
    const saved = writeJSON(STORE_KEYS.tasks, wsTasks);
    input.value = '';
    renderWorkspace();
    showToast(saved ? 'Task added' : 'Task added, but could not be saved in this browser', saved ? '✓' : '!');
  }

  document.getElementById('add-task-form').addEventListener('submit', (event) => {
    event.preventDefault();
    createTaskFromInput();
  });

  async function createNoteFromInputs() {
    const titleEl = document.getElementById('new-note-title');
    const bodyEl = document.getElementById('new-note-body');
    const title = titleEl.value.trim();
    const body = bodyEl.value.trim();
    if (!title && !body) {
      showToast('Add a title or note before saving', '!');
      titleEl.focus();
      return;
    }
    if (accentiaSupabase) {
      if (!currentAuthUser) {
        openAuthModal('login');
        showToast('Sign in to save workspace notes', '!');
        return;
      }
      const { data, error } = await accentiaSupabase.from('workspace_notes')
        .insert({
          user_id: currentAuthUser.id,
          title: title || 'Untitled Note',
          body
        }).select('id,title,body').single();
      if (error) {
        showToast(`Could not add note: ${error.message}`, '!');
        return;
      }
      wsNotes.unshift(data);
      titleEl.value = '';
      bodyEl.value = '';
      renderWorkspace();
      showToast('Note saved to your account', '✓');
      return;
    }
    wsNotes.unshift({ title: title || 'Untitled Note', body });
    const saved = writeJSON(STORE_KEYS.notes, wsNotes);
    titleEl.value = '';
    bodyEl.value = '';
    renderWorkspace();
    showToast(saved ? 'Note added' : 'Note added, but could not be saved in this browser', saved ? '📝' : '!');
  }

  document.getElementById('add-note-form').addEventListener('submit', (event) => {
    event.preventDefault();
    createNoteFromInputs();
  });

  document.getElementById('add-application-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const roleTitle = document.getElementById('application-role').value.trim();
    const company = document.getElementById('application-company').value.trim();
    const status = document.getElementById('application-status').value;
    const notes = document.getElementById('application-notes').value.trim();
    if (!roleTitle || !company) return;

    if (accentiaSupabase) {
      if (!currentAuthUser) {
        openAuthModal('login');
        showToast('Sign in to track applications', '!');
        return;
      }
      const { data, error } = await accentiaSupabase.from('applications')
        .insert({ user_id: currentAuthUser.id, role_title: roleTitle, company, status, notes })
        .select('id,role_title,company,status,notes').single();
      if (error) {
        showToast(`Could not track application: ${error.message}`, '!');
        return;
      }
      wsApplications.unshift(data);
    } else {
      wsApplications.unshift({
        id: createLocalId('application'),
        role_title: roleTitle,
        company,
        status,
        notes
      });
      writeJSON(STORE_KEYS.applications, wsApplications);
    }

    form.reset();
    renderWorkspace();
    showToast(accentiaSupabase ? 'Application saved to your account' : 'Application tracked on this browser', '✓');
  });

  document.getElementById('applications-grid').addEventListener('change', async (event) => {
    const select = event.target.closest('[data-application-status]');
    if (!select) return;
    const application = wsApplications.find((item) => item.id === select.getAttribute('data-application-status'));
    if (!application) return;
    const previousStatus = application.status;
    if (accentiaSupabase) {
      if (!currentAuthUser) return;
      const { error } = await accentiaSupabase.from('applications')
        .update({ status: select.value }).eq('id', application.id).eq('user_id', currentAuthUser.id);
      if (error) {
        showToast(`Could not update application: ${error.message}`, '!');
        renderWorkspace();
        return;
      }
    }
    application.status = select.value;
    if (!accentiaSupabase) writeJSON(STORE_KEYS.applications, wsApplications);
    if (previousStatus !== application.status) showToast('Application status updated', '✓');
  });

  document.getElementById('applications-grid').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-delete-application]');
    if (!button) return;
    const id = button.getAttribute('data-delete-application');
    if (accentiaSupabase) {
      if (!currentAuthUser) return;
      const { error } = await accentiaSupabase.from('applications').delete()
        .eq('id', id).eq('user_id', currentAuthUser.id);
      if (error) {
        showToast(`Could not delete application: ${error.message}`, '!');
        return;
      }
    }
    wsApplications = wsApplications.filter((application) => application.id !== id);
    if (!accentiaSupabase) writeJSON(STORE_KEYS.applications, wsApplications);
    renderWorkspace();
  });

  function getForumAuthor() {
    if (currentAuthUser) {
      const displayName = currentAuthUser.user_metadata?.display_name;
      return typeof displayName === 'string' && displayName.trim()
        ? displayName.trim().slice(0, 60)
        : currentAuthUser.email;
    }
    const user = readJSON(STORE_KEYS.user, null);
    return user && typeof user.name === 'string' && user.name.trim()
      ? user.name.trim().slice(0, 60)
      : 'Developer';
  }

  function saveForumPosts() {
    const saved = writeJSON(STORE_KEYS.devForum, devForumPosts);
    if (!saved) showToast('Could not save forum changes in this browser', '!');
    return saved;
  }

  function formatForumDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Recently' : date.toLocaleString();
  }

  function renderDeveloperForum() {
    const feed = document.getElementById('dev-forum-feed');
    const status = document.getElementById('dev-forum-status');
    if (!accentiaSupabase && status && !status.textContent) {
      status.textContent = supabaseSetupError || 'Demo mode: discussions stay in this browser. Configure Supabase to share them across users.';
    }
    if (!devForumPosts.length) {
      feed.innerHTML = '<div class="forum-empty">No discussions yet. Share a question or coding problem to start the conversation.</div>';
      return;
    }

    feed.innerHTML = devForumPosts.map((post) => {
      const replies = Array.isArray(post.replies) ? post.replies : [];
      const likes = Array.isArray(post.likes) ? post.likes : [];
      const liked = likes.includes(currentAuthUser ? currentAuthUser.id : forumUserId);
      const approved = !accentiaSupabase || post.status === 'approved';
      return `
        <article class="forum-post">
          <div class="forum-post-header">
            <div>
              <h3>${esc(post.title)}</h3>
              <span class="forum-meta">Posted by ${esc(post.author || 'Developer')} · ${esc(formatForumDate(post.createdAt))}</span>
            </div>
          </div>
          <p class="forum-post-body">${esc(post.body)}</p>
          <div class="forum-post-actions">
            ${approved ? `
              <button type="button" class="copy-btn" data-forum-action="like" data-post-id="${esc(post.id)}" aria-pressed="${liked}">
                <i class="fas fa-heart" aria-hidden="true"></i> ${liked ? 'Liked' : 'Like'} · ${likes.length}
              </button>
              <button type="button" class="copy-btn" data-forum-action="reply" data-post-id="${esc(post.id)}" aria-expanded="false" aria-controls="reply-form-${esc(post.id)}">
                <i class="fas fa-reply" aria-hidden="true"></i> Reply · ${replies.length}
              </button>
              ${accentiaSupabase ? `<button type="button" class="copy-btn" data-forum-action="report" data-post-id="${esc(post.id)}">Report</button>` : ''}
            ` : '<span class="forum-meta">Waiting for moderator approval</span>'}
          </div>
          <div class="forum-replies">
            ${replies.map((reply) => `
              <div class="forum-reply">
                <span class="forum-meta">${esc(reply.author || 'Developer')} · ${esc(formatForumDate(reply.createdAt))}${reply.status === 'pending' ? ' · Pending review' : ''}</span>
                <p>${esc(reply.body)}</p>
              </div>
            `).join('')}
          </div>
          <form class="forum-reply-form" id="reply-form-${esc(post.id)}" data-forum-reply="${esc(post.id)}" hidden>
            <label class="sr-only" for="reply-input-${esc(post.id)}">Write a reply</label>
            <textarea class="input" id="reply-input-${esc(post.id)}" name="reply" rows="2" maxlength="1200" placeholder="Write a helpful reply..." required></textarea>
            <div><button type="submit" class="btn secondary">Post reply</button></div>
          </form>
        </article>
      `;
    }).join('');
  }

  async function loadDeveloperForum() {
    const status = document.getElementById('dev-forum-status');
    if (!accentiaSupabase) {
      renderDeveloperForum();
      return;
    }

    status.textContent = currentAuthUser
      ? 'Loading shared developer discussions…'
      : 'Sign in to post, reply, like, or report. Approved discussions are visible to everyone.';
    const { data: posts, error: postError } = await accentiaSupabase
      .from('forum_posts')
      .select('id,author_id,title,body,status,created_at')
      .order('created_at', { ascending: false })
      .limit(100);
    if (postError) {
      status.textContent = `Could not load discussions: ${postError.message}`;
      devForumPosts = [];
      renderDeveloperForum();
      return;
    }

    const postIds = (posts || []).map((post) => post.id);
    const authorIds = [...new Set((posts || []).map((post) => post.author_id))];
    let profiles = [];
    let replies = [];
    let likes = [];
    if (authorIds.length) {
      const { data, error } = await accentiaSupabase.from('profiles').select('id,display_name').in('id', authorIds);
      if (error) {
        status.textContent = `Could not load discussion authors: ${error.message}`;
        return;
      }
      profiles = data || [];
    }
    if (postIds.length) {
      const [replyResult, likeResult] = await Promise.all([
        accentiaSupabase.from('forum_replies').select('id,post_id,author_id,body,status,created_at').in('post_id', postIds).order('created_at'),
        accentiaSupabase.from('forum_likes').select('post_id,user_id').in('post_id', postIds)
      ]);
      if (replyResult.error || likeResult.error) {
        status.textContent = `Could not load discussion replies or likes: ${(replyResult.error || likeResult.error).message}`;
        return;
      }
      replies = replyResult.data || [];
      likes = likeResult.data || [];
      const replyAuthorIds = [...new Set(replies.map((reply) => reply.author_id).filter((id) => !authorIds.includes(id)))];
      if (replyAuthorIds.length) {
        const { data, error } = await accentiaSupabase.from('profiles').select('id,display_name').in('id', replyAuthorIds);
        if (error) {
          status.textContent = `Could not load reply authors: ${error.message}`;
          return;
        }
        profiles = profiles.concat(data || []);
      }
    }

    const profileNames = new Map(profiles.map((profile) => [profile.id, profile.display_name]));
    devForumPosts = (posts || []).map((post) => ({
      id: post.id,
      author: profileNames.get(post.author_id) || 'Developer',
      title: post.title,
      body: post.body,
      status: post.status,
      createdAt: post.created_at,
      likes: likes.filter((like) => like.post_id === post.id).map((like) => like.user_id),
      replies: replies.filter((reply) => reply.post_id === post.id).map((reply) => ({
        id: reply.id,
        author: profileNames.get(reply.author_id) || 'Developer',
        body: reply.body,
        status: reply.status,
        createdAt: reply.created_at
      }))
    }));
    status.textContent = `${devForumPosts.length} shared discussion${devForumPosts.length === 1 ? '' : 's'} loaded. New posts and replies are reviewed before appearing publicly.`;
    renderDeveloperForum();
  }

  document.getElementById('dev-forum-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const title = form.elements.title.value.trim();
    const body = form.elements.body.value.trim();
    const status = document.getElementById('dev-forum-status');
    if (!title || !body) {
      status.textContent = 'Add both a topic and details before posting.';
      return;
    }
    if (accentiaSupabase) {
      if (!currentAuthUser) {
        status.textContent = 'Sign in to share a discussion.';
        openAuthModal('login');
        return;
      }
      const { error } = await accentiaSupabase.from('forum_posts').insert({
        author_id: currentAuthUser.id,
        title,
        body
      });
      if (error) {
        status.textContent = `Could not post your discussion: ${error.message}`;
        return;
      }
      form.reset();
      status.textContent = 'Posted. Your discussion will appear publicly after moderator approval.';
      await loadDeveloperForum();
      return;
    }
    devForumPosts.unshift({
      id: createLocalId('post'),
      author: getForumAuthor(),
      title,
      body,
      createdAt: Date.now(),
      likes: [],
      replies: []
    });
    if (saveForumPosts()) {
      form.reset();
      status.textContent = 'Your discussion has been posted on this browser.';
    } else {
      status.textContent = 'Your post is visible here, but browser storage could not save it.';
    }
    renderDeveloperForum();
  });

  const developerForumFeed = document.getElementById('dev-forum-feed');
  developerForumFeed.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-forum-action]');
    if (!button) return;
    const post = devForumPosts.find((item) => item.id === button.getAttribute('data-post-id'));
    if (!post) return;

    if (accentiaSupabase) {
      if (!currentAuthUser) {
        showToast('Sign in to react to discussions', '!');
        openAuthModal('login');
        return;
      }
      const action = button.getAttribute('data-forum-action');
      if (action === 'report') {
        const reason = window.prompt('Briefly explain why you are reporting this discussion:');
        if (!reason || !reason.trim()) return;
        const { error } = await accentiaSupabase.from('content_reports').insert({
          reporter_id: currentAuthUser.id,
          post_id: post.id,
          reason: reason.trim().slice(0, 500)
        });
        if (error) {
          showToast(`Could not submit report: ${error.message}`, '!');
          return;
        }
        showToast('Report sent to Accentia moderators', '✓');
        return;
      }
      if (button.getAttribute('data-forum-action') === 'like') {
        const alreadyLiked = post.likes.includes(currentAuthUser.id);
        const query = accentiaSupabase.from('forum_likes');
        const result = alreadyLiked
          ? await query.delete().eq('post_id', post.id).eq('user_id', currentAuthUser.id)
          : await query.insert({ post_id: post.id, user_id: currentAuthUser.id });
        if (result.error) {
          showToast(`Could not update like: ${result.error.message}`, '!');
          return;
        }
        await loadDeveloperForum();
        return;
      }
    }

    if (button.getAttribute('data-forum-action') === 'reply') {
      const form = document.getElementById(`reply-form-${post.id}`);
      const open = form.hidden;
      form.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      if (open) form.querySelector('textarea').focus();
      return;
    }

    if (!Array.isArray(post.likes)) post.likes = [];
    post.likes = post.likes.includes(forumUserId)
      ? post.likes.filter((id) => id !== forumUserId)
      : [...post.likes, forumUserId];
    saveForumPosts();
    renderDeveloperForum();
  });

  developerForumFeed.addEventListener('submit', async (event) => {
    const form = event.target.closest('form[data-forum-reply]');
    if (!form) return;
    event.preventDefault();
    const post = devForumPosts.find((item) => item.id === form.getAttribute('data-forum-reply'));
    const body = form.elements.reply.value.trim();
    if (!post || !body) return;
    if (accentiaSupabase) {
      if (!currentAuthUser) {
        showToast('Sign in to reply to discussions', '!');
        openAuthModal('login');
        return;
      }
      const { error } = await accentiaSupabase.from('forum_replies').insert({
        post_id: post.id,
        author_id: currentAuthUser.id,
        body
      });
      if (error) {
        showToast(`Could not post reply: ${error.message}`, '!');
        return;
      }
      await loadDeveloperForum();
      showToast('Reply submitted for review', '✓');
      return;
    }
    if (!Array.isArray(post.replies)) post.replies = [];
    post.replies.push({ id: createLocalId('reply'), author: getForumAuthor(), body, createdAt: Date.now() });
    if (!saveForumPosts()) return;
    renderDeveloperForum();
  });

  renderDeveloperForum();
  renderWorkspace();
  renderNotificationPreferences();

  /* Developer and career toolkit */
  const DEV_TOOL_TABS = ['resume', 'assistant', 'stack', 'kata', 'sandbox'];
  function selectDevTool(name) {
    const target = DEV_TOOL_TABS.includes(name) ? name : 'resume';
    document.querySelectorAll('[data-devtool-tab]').forEach((tab) => {
      const active = tab.getAttribute('data-devtool-tab') === target;
      tab.setAttribute('aria-selected', String(active));
      tab.classList.toggle('active', active);
    });
    document.querySelectorAll('.devtool-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === 'tool-panel-' + target);
    });
  }

  function openDevTool(name) {
    showView('devtools');
    selectDevTool(name);
  }

  document.querySelectorAll('[data-devtool-tab]').forEach((tab) => {
    tab.addEventListener('click', () => selectDevTool(tab.getAttribute('data-devtool-tab')));
  });
  document.querySelectorAll('[data-ai-question]').forEach((button) => {
    button.addEventListener('click', () => {
      if (typeof window.askAccentiaAI === 'function') window.askAccentiaAI(button.getAttribute('data-ai-question') || '');
    });
  });
  document.getElementById('open-ai-assistant').addEventListener('click', () => {
    if (typeof window.askAccentiaAI === 'function') window.askAccentiaAI('How can you help with my career and code?');
  });

  function safeLinkMarkup(label, url) {
    const value = String(url || '').trim();
    if (!value) return '';
    let href = '';
    try {
      const parsed = new URL(value);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') href = parsed.href;
    } catch (_) {}
    return href
      ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`
      : `<span>${esc(label)}: ${esc(value)}</span>`;
  }

  const devProfileForm = document.getElementById('dev-profile-form');
  function getDevProfile() {
    return Object.fromEntries(new FormData(devProfileForm).entries());
  }

  function renderDevProfile() {
    const profile = getDevProfile();
    const skills = String(profile.skills || '').split(',').map((skill) => skill.trim()).filter(Boolean).slice(0, 18);
    const links = [
      safeLinkMarkup('GitHub', profile.github),
      safeLinkMarkup('Portfolio', profile.portfolio)
    ].filter(Boolean);
    document.getElementById('dev-profile-preview').innerHTML = `
      <header>
        <h2>${esc(profile.name || 'Your name')}</h2>
        <div class="resume-role">${esc(profile.headline || 'Developer · Your next role')}</div>
        <div class="resume-meta">
          ${profile.location ? `<span>${esc(profile.location)}</span>` : ''}
          ${profile.email ? `<a href="mailto:${esc(profile.email)}">${esc(profile.email)}</a>` : ''}
        </div>
        ${links.length ? `<div class="resume-links">${links.join('')}</div>` : ''}
      </header>
      <section><h3>Profile</h3><p>${esc(profile.summary || 'Add a short summary of your experience, interests, and the problems you like solving.')}</p></section>
      <section><h3>Skills</h3><div class="resume-skills">${(skills.length ? skills : ['Your skills']).map((skill) => `<span class="resume-skill">${esc(skill)}</span>`).join('')}</div></section>
      <section><h3>Featured project</h3><p><strong>${esc(profile.project || 'Your project title')}</strong></p><p>${esc(profile.projectSummary || 'Describe what you built, the tools you used, and the impact.')}</p></section>
    `;
  }

  for (const [key, value] of Object.entries(readJSON(STORE_KEYS.devProfile, {}))) {
    const field = devProfileForm.elements.namedItem(key);
    if (field && typeof value === 'string') field.value = value;
  }
  devProfileForm.addEventListener('input', renderDevProfile);
  devProfileForm.addEventListener('submit', (event) => {
    event.preventDefault();
    writeJSON(STORE_KEYS.devProfile, getDevProfile());
    document.getElementById('dev-profile-status').textContent = 'Profile saved in this browser.';
    showToast('Dev profile saved', '✓');
  });
  document.getElementById('clear-dev-profile').addEventListener('click', () => {
    devProfileForm.reset();
    localStorage.removeItem(STORE_KEYS.devProfile);
    document.getElementById('dev-profile-status').textContent = 'Profile cleared.';
    renderDevProfile();
  });
  renderDevProfile();

  function downloadTextFile(filename, contents, type) {
    const blob = new Blob([contents], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function makeProfileDocument(profile) {
    const body = document.getElementById('dev-profile-preview').innerHTML;
    const closingBody = String.fromCharCode(60) + '/body>';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(profile.name || 'Developer')} · Dev Card</title><style>
      *{box-sizing:border-box}body{font:16px/1.6 system-ui,sans-serif;color:#202034;background:#f4f0ff;margin:0;padding:40px}
      main{max-width:760px;margin:auto;padding:36px;background:#fff;border:1px solid #e8e2f5;border-radius:20px}
      h2{font-size:2rem;margin:0}h3{font-size:.82rem;text-transform:uppercase;letter-spacing:.08em;color:#7c3aed;margin:22px 0 6px}
      p{white-space:pre-wrap;color:#554e73}.resume-role{color:#7c3aed;font-weight:600}.resume-meta,.resume-links{display:flex;gap:14px;flex-wrap:wrap;font-size:.85rem;color:#554e73}
      .resume-skills{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.resume-skill{background:#f2eaff;color:#6d28d9;padding:3px 9px;border-radius:99px;font-size:.8rem}
      a{color:#6d28d9}@media print{body{padding:0;background:#fff}main{border:0;box-shadow:none}}
    </style></head><body><main>${body}</main>${closingBody}</html>`;
  }

  document.getElementById('download-dev-profile').addEventListener('click', () => {
    const profile = getDevProfile();
    const filename = `${String(profile.name || 'developer').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-dev-card.html`;
    downloadTextFile(filename, makeProfileDocument(profile), 'text/html;charset=utf-8');
    document.getElementById('dev-profile-status').textContent = 'Standalone Dev Card downloaded.';
  });

  const STACK_STARTERS = {
    'vite-react': {
      label: 'React + Vite + TypeScript',
      files: {
        'src/App.tsx': `export default function App() {
  return <main><h1>It works!</h1><p>Start building your next idea.</p></main>;
}`,
        'src/index.css': `:root { font-family: system-ui, sans-serif; color: #202034; }
body { margin: 0; min-height: 100vh; display: grid; place-items: center; }
main { max-width: 42rem; padding: 2rem; }`
      }
    },
    nextjs: {
      label: 'Next.js + TypeScript',
      files: {
        'app/page.tsx': `export default function Home() {
  return <main><h1>Welcome</h1><p>Your Next.js starter is ready.</p></main>;
}`,
        'app/globals.css': `body { margin: 0; font-family: system-ui, sans-serif; }
main { max-width: 48rem; margin: 10vh auto; padding: 2rem; }`
      }
    },
    'node-express': {
      label: 'Node.js + Express API',
      files: {
        'server.js': `import express from "express";
const app = express();
app.use(express.json());
app.get("/health", (_req, res) => res.json({ status: "ok" }));
app.listen(process.env.PORT || 3000, () => console.log("API ready"));`,
        'package.json': `{
  "type": "module",
  "scripts": { "start": "node server.js" },
  "dependencies": { "express": "latest" }
}`
      }
    },
    fastapi: {
      label: 'Python + FastAPI',
      files: {
        'main.py': `from fastapi import FastAPI

app = FastAPI(title="Starter API")

@app.get("/health")
def health():
    return {"status": "ok"}`,
        'requirements.txt': `fastapi
uvicorn[standard]`
      }
    }
  };

  let generatedStackBundle = '';
  let generatedStackCommands = '';
  function renderStackStarter() {
    const selected = document.getElementById('stack-choice').value;
    const manager = document.getElementById('stack-package-manager').value;
    const safeName = document.getElementById('stack-project-name').value.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'my-starter-app';
    document.getElementById('stack-project-name').value = safeName;
    const starter = STACK_STARTERS[selected];
    let commands;
    if (selected === 'fastapi') {
      commands = [`mkdir ${safeName}`, `cd ${safeName}`, 'python -m venv .venv', '.venv\\Scripts\\python -m pip install -r requirements.txt', '.venv\\Scripts\\python -m uvicorn main:app --reload'];
    } else if (selected === 'node-express') {
      commands = [`mkdir ${safeName}`, `cd ${safeName}`, 'npm init -y', 'npm install express', 'npm start'];
    } else if (selected === 'nextjs') {
      commands = manager === 'pnpm'
        ? [`pnpm create next-app ${safeName}`, `cd ${safeName}`, 'pnpm dev']
        : [`npx create-next-app@latest ${safeName}`, `cd ${safeName}`, 'npm run dev'];
    } else {
      commands = manager === 'pnpm'
        ? [`pnpm create vite ${safeName} --template react-ts`, `cd ${safeName}`, 'pnpm install', 'pnpm dev']
        : [`npm create vite@latest ${safeName} -- --template react-ts`, `cd ${safeName}`, 'npm install', 'npm run dev'];
    }

    generatedStackCommands = commands.join('\n');
    generatedStackBundle = [
      `# ${starter.label} · ${safeName}`,
      '## Setup commands',
      generatedStackCommands,
      ...Object.entries(starter.files).flatMap(([path, source]) => [`## ${path}`, source])
    ].join('\n\n');
    document.getElementById('stack-output').textContent = generatedStackBundle;
    document.getElementById('stack-status').textContent = `${starter.label} starter generated.`;
  }

  document.getElementById('stack-generator-form').addEventListener('submit', (event) => {
    event.preventDefault();
    renderStackStarter();
  });
  document.getElementById('stack-choice').addEventListener('change', renderStackStarter);
  document.getElementById('stack-package-manager').addEventListener('change', renderStackStarter);
  document.getElementById('stack-project-name').addEventListener('change', renderStackStarter);
  document.getElementById('copy-stack-commands').addEventListener('click', () => {
    if (generatedStackCommands) copyText(generatedStackCommands);
  });
  document.getElementById('download-stack-starter').addEventListener('click', () => {
    if (!generatedStackBundle) renderStackStarter();
    downloadTextFile('accentia-starter-notes.txt', generatedStackBundle, 'text/plain;charset=utf-8');
    document.getElementById('stack-status').textContent = 'Starter notes downloaded as a text file.';
  });
  renderStackStarter();

  const DAILY_KATAS = [
    {
      id: 'sum-array',
      title: 'Sum it up',
      description: 'Write solve(input) to return the sum of all numbers in the input array.',
      starter: 'function solve(input) {\n  // Return the sum of the numbers\n}',
      tests: [{ input: [1, 2, 3], expected: 6 }, { input: [-4, 10], expected: 6 }, { input: [], expected: 0 }]
    },
    {
      id: 'reverse-text',
      title: 'Reverse the string',
      description: 'Write solve(input) to return the input string in reverse order.',
      starter: 'function solve(input) {\n  // Return the reversed string\n}',
      tests: [{ input: 'accentia', expected: 'aitnec ca'.replace(/ /g, '') }, { input: 'code', expected: 'edoc' }, { input: '', expected: '' }]
    },
    {
      id: 'count-vowels',
      title: 'Count the vowels',
      description: 'Write solve(input) to count a, e, i, o, and u in a string. Treat uppercase letters as vowels too.',
      starter: 'function solve(input) {\n  // Count vowels in the string\n}',
      tests: [{ input: 'Accentia', expected: 4 }, { input: 'rhythm', expected: 0 }, { input: 'AEIOU', expected: 5 }]
    }
  ];

  function getTodayKata() {
    const dayNumber = Math.floor(Date.now() / 86400000);
    return DAILY_KATAS[dayNumber % DAILY_KATAS.length];
  }

  function renderTodayKata() {
    const kata = getTodayKata();
    const answers = readJSON(STORE_KEYS.kataAnswers, {});
    const completed = readJSON(STORE_KEYS.kataProgress, []);
    document.getElementById('kata-title').textContent = kata.title;
    document.getElementById('kata-description').textContent = kata.description;
    document.getElementById('kata-editor').value = answers[kata.id] || kata.starter;
    document.getElementById('kata-test-cases').innerHTML = kata.tests.map((test, index) =>
      `<div class="kata-case">Test ${index + 1} · input: ${esc(JSON.stringify(test.input))} · expected: ${esc(JSON.stringify(test.expected))}</div>`
    ).join('');
    document.getElementById('kata-progress').textContent = `${completed.length} of ${DAILY_KATAS.length} daily challenges completed in this browser.`;
  }

  renderTodayKata();
  document.getElementById('kata-editor').addEventListener('input', (event) => {
    const answers = readJSON(STORE_KEYS.kataAnswers, {});
    answers[getTodayKata().id] = event.target.value;
    writeJSON(STORE_KEYS.kataAnswers, answers);
  });
  document.getElementById('reset-kata-answer').addEventListener('click', () => {
    const kata = getTodayKata();
    const answers = readJSON(STORE_KEYS.kataAnswers, {});
    delete answers[kata.id];
    writeJSON(STORE_KEYS.kataAnswers, answers);
    renderTodayKata();
    document.getElementById('kata-status').textContent = 'Starter code restored.';
  });

  function safeScriptJson(value) {
    return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  }

  function makeIsolatedRunnerDocument(options) {
    const literals = {
      runId: safeScriptJson(options.runId),
      mode: safeScriptJson(options.mode),
      html: safeScriptJson(options.html || ''),
      css: safeScriptJson(options.css || ''),
      code: safeScriptJson(options.code || ''),
      tests: safeScriptJson(options.tests || [])
    };
    const runner = `
      (() => {
        const runId = ${literals.runId};
        const mode = ${literals.mode};
        const html = ${literals.html};
        const css = ${literals.css};
        const code = ${literals.code};
        const tests = ${literals.tests};
        const send = (type, payload) => parent.postMessage({ channel: 'accentia-devtools', runId, mode, type, payload }, '*');
        const format = (value) => {
          try { const json = JSON.stringify(value); return json === undefined ? String(value) : json; }
          catch (_) { return String(value); }
        };
        if (mode === 'sandbox') {
          document.getElementById('user-styles').textContent = css;
          document.getElementById('sandbox-root').innerHTML = html;
          console.log = (...args) => send('console', args.map(format).join(' '));
          console.warn = (...args) => send('console', args.map(format).join(' '));
          console.error = (...args) => send('error', args.map(format).join(' '));
          window.onerror = (message) => { send('error', String(message)); };
          window.addEventListener('unhandledrejection', (event) => send('error', format(event.reason)));
          send('ready', 'Preview running in an isolated frame.');
          try { if (code.trim()) new Function(code)(); send('complete', 'Preview finished.'); }
          catch (error) { send('error', error && error.message ? error.message : String(error)); }
        } else {
          try {
            const factory = new Function(code + '\\n;return typeof solve === "function" ? solve : null;');
            const solve = factory();
            if (typeof solve !== 'function') throw new Error('Declare a function named solve(input).');
            const results = tests.map((test) => {
              const actual = solve(test.input);
              return {
                passed: JSON.stringify(actual) === JSON.stringify(test.expected),
                input: format(test.input),
                expected: format(test.expected),
                actual: format(actual)
              };
            });
            send('tests', results);
          } catch (error) {
            send('test-error', error && error.message ? error.message : String(error));
          }
        }
      })();
    `;
    const closingScript = String.fromCharCode(60) + '/script>';
    const closingBody = String.fromCharCode(60) + '/body>';
    return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'"><style id="user-styles"></style></head><body><main id="sandbox-root"></main><script>${runner}${closingScript}${closingBody}</html>`;
  }

  let activeKataRunId = 0;
  let activeSandboxRunId = 0;
  window.addEventListener('message', (event) => {
    const kataFrame = document.getElementById('kata-runner-frame');
    const sandboxFrame = document.getElementById('sandbox-preview-frame');
    const data = event.data;
    if (!data || data.channel !== 'accentia-devtools') return;

    if (event.source === kataFrame.contentWindow && data.mode === 'kata' && data.runId === activeKataRunId) {
      if (data.type === 'test-error') {
        document.getElementById('kata-status').textContent = `Could not run tests: ${String(data.payload)}`;
        return;
      }
      if (data.type === 'tests') {
        const results = Array.isArray(data.payload) ? data.payload : [];
        const passed = results.filter((result) => result.passed).length;
        const kata = getTodayKata();
        document.getElementById('kata-status').textContent = `${passed}/${results.length} tests passed. ${results.map((result, index) => `Test ${index + 1}: ${result.passed ? 'pass' : `expected ${result.expected}, got ${result.actual}`}`).join(' · ')}`;
        if (results.length && passed === results.length) {
          const progress = readJSON(STORE_KEYS.kataProgress, []);
          if (!progress.includes(kata.id)) {
            progress.push(kata.id);
            writeJSON(STORE_KEYS.kataProgress, progress);
          }
          renderTodayKata();
          document.getElementById('kata-status').textContent = `${passed}/${results.length} tests passed. Challenge complete!`;
          showToast('Daily kata completed', '✓');
        }
      }
      return;
    }

    if (event.source === sandboxFrame.contentWindow && data.mode === 'sandbox' && data.runId === activeSandboxRunId) {
      const consoleOutput = document.getElementById('sandbox-console');
      if (data.type === 'console' || data.type === 'error') {
        const prefix = data.type === 'error' ? 'Error: ' : '';
        const lines = consoleOutput.textContent === 'Run your code to see console output here.' ? [] : consoleOutput.textContent.split('\n');
        lines.push(prefix + String(data.payload));
        consoleOutput.textContent = lines.slice(-80).join('\n');
      }
      if (data.type === 'ready') document.getElementById('sandbox-status').textContent = String(data.payload);
      if (data.type === 'complete') document.getElementById('sandbox-status').textContent = String(data.payload);
      if (data.type === 'error') document.getElementById('sandbox-status').textContent = 'Finished with an error; see the console.';
    }
  });

  document.getElementById('run-kata-tests').addEventListener('click', () => {
    const kata = getTodayKata();
    const runId = ++activeKataRunId;
    document.getElementById('kata-status').textContent = 'Running tests in an isolated frame…';
    document.getElementById('kata-runner-frame').srcdoc = makeIsolatedRunnerDocument({
      runId,
      mode: 'kata',
      code: document.getElementById('kata-editor').value,
      tests: kata.tests
    });
  });

  const DEFAULT_SANDBOX = {
    html: '<h1>Hello, developer!</h1>\n<p>Make a change and run the preview.</p>',
    css: 'body { font-family: system-ui; padding: 1.5rem; }\nh1 { color: #7c3aed; }',
    js: 'console.log("Sandbox ready");'
  };

  function runCodeSandbox() {
    const runId = ++activeSandboxRunId;
    document.getElementById('sandbox-console').textContent = '';
    document.getElementById('sandbox-status').textContent = 'Starting isolated preview…';
    document.getElementById('sandbox-preview-frame').srcdoc = makeIsolatedRunnerDocument({
      runId,
      mode: 'sandbox',
      html: document.getElementById('sandbox-html').value,
      css: document.getElementById('sandbox-css').value,
      code: document.getElementById('sandbox-js').value
    });
  }

  document.getElementById('run-sandbox').addEventListener('click', runCodeSandbox);
  document.getElementById('reset-sandbox').addEventListener('click', () => {
    document.getElementById('sandbox-html').value = DEFAULT_SANDBOX.html;
    document.getElementById('sandbox-css').value = DEFAULT_SANDBOX.css;
    document.getElementById('sandbox-js').value = DEFAULT_SANDBOX.js;
    document.getElementById('sandbox-console').textContent = 'Run your code to see console output here.';
    document.getElementById('sandbox-status').textContent = 'Example restored.';
  });

  /* Contact form */
  document.getElementById('contact-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const status = document.getElementById('contact-status');
    const payload = Object.fromEntries(new FormData(form));
    if (!accentiaSupabase) {
      status.textContent = 'Contact messages are unavailable until the Supabase backend is configured. Your message was not sent.';
      status.className = 'form-status error';
      return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    status.textContent = 'Sending securely...';
    status.className = 'form-status';
    try {
      const { data, error } = await accentiaSupabase.functions.invoke('contact', { body: payload });
      if (error) {
        const statusCode = Number(error.context?.status || error.status || 0);
        status.textContent = statusCode === 429
          ? 'Too many messages were sent from this connection. Please try again later.'
          : `Could not send your message: ${error.message}`;
        status.className = 'form-status error';
        showToast(status.textContent, '!');
        return;
      }
      if (!data?.stored || !data.reference) {
        throw new Error('The contact service did not confirm that your message was saved.');
      }

      form.reset();
      if (data.urgent && !data.emailForwarded) {
        status.textContent = `Urgent message saved (reference ${data.reference}), but team email forwarding is not configured yet.`;
      } else if (data.urgent) {
        status.textContent = `Urgent message forwarded to the team (reference ${data.reference}).`;
      } else {
        status.textContent = `Message received (reference ${data.reference}).`;
      }
      status.className = 'form-status success';
      showToast(data.urgent && !data.emailForwarded ? 'Message saved; email forwarding is pending' : 'Message received', '✓');
    } catch (error) {
      status.textContent = `Could not send your message: ${error.message || 'Contact service unavailable.'}`;
      status.className = 'form-status error';
      showToast('Could not send your message', '!');
    } finally {
      submitButton.disabled = false;
    }
  });

  /* AI Inquiry Agent */
  (() => {
    const fab = document.getElementById('ai-fab');
    const panel = document.getElementById('ai-panel');
    const closeBtn = document.getElementById('ai-close-btn');
    const form = document.getElementById('ai-form');
    const input = document.getElementById('ai-input');
    const messages = document.getElementById('ai-messages');

    function togglePanel(force) {
      const open = typeof force === 'boolean' ? force : !panel.classList.contains('open');
      panel.classList.toggle('open', open);
      fab.setAttribute('aria-expanded', String(open));
      if (open) input.focus();
    }

    function appendMsg(text, who) {
      const div = document.createElement('div');
      div.className = `ai-msg ${who}`;
      div.textContent = text;
      messages.appendChild(div);
      messages.scrollTop = messages.scrollHeight;
    }

    function answerInquiry(q) {
      const s = q.toLowerCase();
      if (/resume|dev.?card|profile|portfolio|cv/.test(s)) {
        return 'Open Dev tools → Resume / Dev Card to build a live profile preview. Save your profile in this browser or download a standalone HTML card to share.';
      }
      if (/stack|boilerplate|starter|scaffold|framework|project setup/.test(s)) {
        return 'Open Dev tools → Stack Generator, choose React + Vite, Next.js, Express, or FastAPI, then generate setup commands and starter files. You can copy commands or download the notes.';
      }
      if (/kata|challenge|byte.?sized|coding warm.?up/.test(s)) {
        return 'Open Dev tools → Daily Katas for today’s small coding prompt. Write solve(input), run the sample tests, and your completion is remembered in this browser.';
      }
      if (/sandbox|scratchpad|run code|code idea|code editor/.test(s)) {
        return 'Open Dev tools → Code Sandbox to try HTML, CSS, and JavaScript. The preview runs in a sandboxed iframe with network access disabled.';
      }
      if (/assistant|help me|career and code/.test(s)) {
        return 'I can give guided help with your Dev Card, project stack, today’s kata, code sandbox, job search, career vault, and employer pricing. Ask about one of those or use the quick prompts.';
      }
      if (/about|accentia|founder|who|what do you do/.test(s)) {
        return 'Accentia ProTechIT helps job seekers search roles, save opportunities, organize career files in the Vault, and track tasks in Workspace. It was founded by Schawnn Arm with roots in Cape Town and global reach.';
      }
      if (/pric|bank|pay|post|cost|fee|r299|r699/.test(s)) {
        return 'Clicking Post now opens the Business Pricing & Banking page: Standard is R299 ($19) for 30 days and Featured is R699 ($45) for 30 days. You can copy the business bank details or jump straight to the pricing page.';
      }
      if (/job|remote|search|apply|save/.test(s)) {
        return 'Head to Find a job to filter by AI/ML, Software Dev, DevOps/Cloud, Data Science, Cybersecurity, or Remote Only, or type a query in "Your search starts here" on the Home page.';
      }
      if (/vault|file|resume|upload|folder/.test(s)) {
        return 'Career Vault lets you upload files or create folders and search your career documents in one place.';
      }
      if (/theme|color|lavender|crimson|sky|lemon/.test(s)) {
        return 'Use the Theme button in the top bar to switch between Lavender, Crimson, Sky Blue, and Lemon Yellow—particles, borders, and glows update automatically.';
      }
      return 'I can guide you through the Dev Card builder, stack generator, daily coding challenges, code sandbox, job search, Career Vault, or employer pricing. This browser preview uses guided responses, not a hosted AI model.';
    }

    function openToolForPrompt(q) {
      const s = q.toLowerCase();
      if (/^open\b.*(resume|dev.?card|profile)/.test(s)) openDevTool('resume');
      else if (/^open\b.*(stack|starter)/.test(s)) openDevTool('stack');
      else if (/^open\b.*(kata|challenge)/.test(s)) openDevTool('kata');
      else if (/^open\b.*(sandbox|scratchpad)/.test(s)) openDevTool('sandbox');
    }

    function submitQuestion(q) {
      const question = String(q || '').trim();
      if (!question) return;
      togglePanel(true);
      appendMsg(question, 'user');
      input.value = '';
      setTimeout(() => {
        openToolForPrompt(question);
        appendMsg(answerInquiry(question), 'bot');
      }, 180);
    }

    fab.addEventListener('click', () => togglePanel());
    closeBtn.addEventListener('click', () => togglePanel(false));
    window.askAccentiaAI = submitQuestion;

    document.querySelectorAll('.ai-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const q = chip.getAttribute('data-q') || '';
        submitQuestion(q);
      });
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = input.value.trim();
      submitQuestion(q);
    });
  })();


//
