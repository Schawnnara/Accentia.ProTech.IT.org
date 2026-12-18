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
  let authUIReady = false;

  const STORE_KEYS = {
    user: 'accentia.single.user',
    files: 'accentia.single.files',
    savedJobs: 'accentia.single.savedJobs',
    applications: 'accentia.single.applications',
    tasks: 'accentia.single.tasks',
    notes: 'accentia.single.notes',
    devForum: 'accentia.single.devForum',
    devForumUser: 'accentia.single.devForumUser',
    mode: 'accentia.single.mode',
    devProfile: 'accentia.single.devProfile',
    backendDatabase: 'accentia.backendLab.database',
    backendSchema: 'accentia.backendLab.schema',
    backendMigrations: 'accentia.backendLab.migrations',
    backendProjects: 'accentia.backendLab.projects',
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
    return { primary: '#d74769', accent: '#f07d91', dot: 'rgba(215, 71, 105, 0.28)' };
  }

  function updateBrowserThemeColor() {
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', document.body.dataset.mode === 'light' ? '#f8f5f6' : '#090608');
  }

  function applyMode(mode, announce = false) {
    const activeMode = mode === 'light' ? 'light' : 'dark';
    const isDark = activeMode === 'dark';
    document.body.setAttribute('data-mode', activeMode);
    document.getElementById('mode-toggle-label').textContent = isDark ? 'Light mode' : 'Dark mode';
    const modeIcon = document.getElementById('mode-toggle-icon');
    modeIcon.classList.toggle('fa-sun', isDark);
    modeIcon.classList.toggle('fa-moon', !isDark);
    document.getElementById('mode-toggle-btn').setAttribute(
      'aria-label',
      isDark ? 'Switch to light mode' : 'Switch to dark mode',
    );
    updateBrowserThemeColor();
    writeJSON(STORE_KEYS.mode, activeMode);
    if (announce) showToast(`Switched to ${activeMode} mode`, '◐');
  }

  document.getElementById('mode-toggle-btn').addEventListener('click', () => {
    applyMode(document.body.dataset.mode === 'dark' ? 'light' : 'dark', true);
  });
  document.body.setAttribute('data-theme', 'burgundy');
  applyMode(readJSON(STORE_KEYS.mode, 'dark'), false);

  (() => {
    const track = document.getElementById('hero-europe-countries');
    if (!track) return;
    const countries = [
      ['Albania', 'AL'], ['Andorra', 'AD'], ['Armenia', 'AM'], ['Austria', 'AT'],
      ['Azerbaijan', 'AZ'], ['Belarus', 'BY'], ['Belgium', 'BE'],
      ['Bosnia and Herzegovina', 'BA'], ['Bulgaria', 'BG'], ['Croatia', 'HR'],
      ['Cyprus', 'CY'], ['Czechia', 'CZ'], ['Denmark', 'DK'], ['Estonia', 'EE'],
      ['Finland', 'FI'], ['France', 'FR'], ['Georgia', 'GE'], ['Germany', 'DE'],
      ['Greece', 'GR'], ['Hungary', 'HU'], ['Iceland', 'IS'], ['Ireland', 'IE'],
      ['Italy', 'IT'], ['Kazakhstan', 'KZ'], ['Kosovo', 'XK'], ['Latvia', 'LV'],
      ['Liechtenstein', 'LI'], ['Lithuania', 'LT'], ['Luxembourg', 'LU'],
      ['Malta', 'MT'], ['Moldova', 'MD'], ['Monaco', 'MC'], ['Montenegro', 'ME'],
      ['Netherlands', 'NL'], ['North Macedonia', 'MK'], ['Norway', 'NO'],
      ['Poland', 'PL'], ['Portugal', 'PT'], ['Romania', 'RO'], ['Russia', 'RU'],
      ['San Marino', 'SM'], ['Serbia', 'RS'], ['Slovakia', 'SK'], ['Slovenia', 'SI'],
      ['Spain', 'ES'], ['Sweden', 'SE'], ['Switzerland', 'CH'], ['Türkiye', 'TR'],
      ['Ukraine', 'UA'], ['United Kingdom', 'GB'], ['Vatican City', 'VA']
    ];
    const createCountryGroup = () => {
      const group = document.createElement('div');
      group.className = 'hero-country-group';
      for (const [name, code] of countries) {
        const item = document.createElement('span');
        item.className = 'hero-country-item';
        const flag = document.createElement('span');
        flag.className = 'hero-country-flag';
        flag.setAttribute('aria-hidden', 'true');
        flag.textContent = [...code].map((letter) =>
          String.fromCodePoint(127397 + letter.charCodeAt(0))
        ).join('');
        const label = document.createElement('span');
        label.textContent = name;
        item.append(flag, label);
        group.append(item);
      }
      return group;
    };
    const firstGroup = createCountryGroup();
    const secondGroup = firstGroup.cloneNode(true);
    secondGroup.setAttribute('aria-hidden', 'true');
    track.append(firstGroup, secondGroup);
  })();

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
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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

    window.addEventListener('resize', () => {
      resize();
      if (prefersReducedMotion) step();
    });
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
      if (!prefersReducedMotion) requestAnimationFrame(step);
    }
    step();
  })();

  /* 2. Line logo shown on the front of the flipping brand card */
  (() => {
    const canvas = document.getElementById('hero-logo-particles');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let targets = [];
    let particles = [];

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
      const s = (u) => ox + ((u - 7) / 100) * size;
      const t = (v) => oy + ((v - 8) / 100) * size;

      const lineSegments = [
        [20, 33, 20, 28], [20, 28, 25, 28], [25, 28, 42, 28],
        [42, 28, 50, 36], [50, 36, 75, 36], [75, 36, 80, 41],
        [80, 41, 80, 63], [80, 63, 75, 68], [75, 68, 25, 68],
        [25, 68, 20, 63], [20, 63, 20, 33],
        [31, 37, 75, 37], [75, 37, 75, 73], [75, 73, 31, 73], [31, 73, 31, 37],
        [40, 37, 40, 32], [53, 37, 53, 32], [66, 37, 66, 32],
        [40, 73, 40, 78], [53, 73, 53, 78], [66, 73, 66, 78],
        [31, 48, 26, 48], [31, 61, 26, 61], [75, 48, 80, 48], [75, 61, 80, 61],
        [46, 48, 40, 55], [40, 55, 46, 62],
        [60, 48, 66, 55], [66, 55, 60, 62],
        [57, 45, 50, 65],
        [66, 74, 86, 74], [86, 74, 86, 87], [86, 87, 66, 87], [66, 87, 66, 74],
        [71, 74, 71, 70], [71, 70, 81, 70], [81, 70, 81, 74],
        [66, 80, 86, 80]
      ];
      const paths = lineSegments.map(([x1, y1, x2, y2]) =>
        sampleSegment(s(x1), t(y1), s(x2), t(y2), 6),
      );
      const badge = [];
      for (let i = 0; i < 24; i++) {
        const angle = (i / 24) * Math.PI * 2;
        badge.push({
          x: s(76 + Math.cos(angle) * 18),
          y: t(76 + Math.sin(angle) * 18)
        });
      }
      paths.push(badge);
      return paths.flatMap((path, group) => path.map((point) => ({
        ...point,
        group,
        isLoop: group === paths.length - 1
      })));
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
        group: tg.group,
        isLoop: tg.isLoop
      }));
    }

    window.addEventListener('resize', () => {
      init();
      if (prefersReducedMotion) {
        particles.forEach((particle) => {
          particle.x = particle.tx;
          particle.y = particle.ty;
        });
        animate();
      }
    });
    init();
    if (prefersReducedMotion) {
      particles.forEach((particle) => {
        particle.x = particle.tx;
        particle.y = particle.ty;
      });
    }

    function animate() {
      const palette = getThemePalette();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.vx += (p.tx - p.x) * 0.045;
        p.vy += (p.ty - p.y) * 0.045;
        p.vx *= 0.84;
        p.vy *= 0.84;
        p.x += p.vx;
        p.y += p.vy;
      }

      const groups = [];
      particles.forEach((particle) => {
        if (!groups[particle.group]) groups[particle.group] = [];
        groups[particle.group].push(particle);
      });
      groups.forEach((group, index) => {
        if (!group || group.length < 2) return;
        ctx.beginPath();
        ctx.moveTo(group[0].x, group[0].y);
        for (let i = 1; i < group.length; i++) {
          ctx.lineTo(group[i].x, group[i].y);
        }
        if (group[0].isLoop) ctx.closePath();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = index % 5 === 0 ? palette.accent : palette.primary;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
      if (!prefersReducedMotion) requestAnimationFrame(animate);
    }
    animate();
  })();

  /* View navigation */
  const VALID_VIEWS = ['home', 'about', 'pricing', 'vault', 'jobs', 'workspace', 'devtools', 'contact'];
  const GUEST_VIEWS = ['home', 'about', 'jobs', 'vault', 'contact'];
  const mobileNavToggle = document.getElementById('mobile-nav-toggle');
  const primaryNavigation = document.getElementById('primary-navigation');
  const mainNavigation = document.getElementById('main-nav');
  const mobileNavBackdrop = document.getElementById('mobile-nav-backdrop');
  function setMobileNavOpen(isOpen) {
    mobileNavToggle.setAttribute('aria-expanded', String(isOpen));
    mobileNavToggle.setAttribute('aria-label', isOpen ? 'Close navigation menu' : 'Open navigation menu');
    mobileNavToggle.querySelector('span').textContent = isOpen ? 'Close' : 'Menu';
    const icon = mobileNavToggle.querySelector('i');
    icon.classList.toggle('fa-bars', !isOpen);
    icon.classList.toggle('fa-xmark', isOpen);
    primaryNavigation.classList.toggle('is-open', isOpen);
    mainNavigation.classList.toggle('is-open', isOpen);
    mobileNavBackdrop.hidden = !isOpen;
    document.body.classList.toggle('mobile-nav-open', isOpen);
  }
  mobileNavToggle.addEventListener('click', () => {
    setMobileNavOpen(mobileNavToggle.getAttribute('aria-expanded') !== 'true');
  });
  mobileNavBackdrop.addEventListener('click', () => setMobileNavOpen(false));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && mobileNavToggle.getAttribute('aria-expanded') === 'true') {
      setMobileNavOpen(false);
      mobileNavToggle.focus();
    }
  });

  function showView(viewName, updateUrl = true) {
    let target = VALID_VIEWS.includes(viewName) ? viewName : 'home';
    if (!currentAuthUser && !GUEST_VIEWS.includes(target) && authUIReady) {
      target = 'home';
      window.history.replaceState(null, '', '#view-home');
      if (authModal) openAuthModal('signup');
    }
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
    document.body.classList.toggle('guest-mode', !loggedIn);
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
  document.getElementById('guest-signup-cta').addEventListener('click', () => openAuthModal('signup'));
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
    canManageJobListings = false;
    document.getElementById('job-moderator-note').hidden = true;
    lastAuthSuccessUserId = null;
    setMobileNavOpen(false);
    syncAuthUI();
    showView('home');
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
          await refreshJobModerationAccess();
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
        await refreshJobModerationAccess();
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
    if (!accentiaSupabase) {
      syncAuthUI();
      syncViewFromLocation();
      return;
    }
    const { data, error } = await accentiaSupabase.auth.getSession();
    if (error) {
      syncAuthUI();
      syncViewFromLocation();
      showToast(`Could not restore your sign-in: ${error.message}`, '!');
      return;
    }
    currentAuthUser = data.session?.user || null;
    syncAuthUI();
    await refreshJobModerationAccess();
    syncViewFromLocation();
    if (isSupabaseAuthRedirect && currentAuthUser) showAuthSuccess(currentAuthUser);
    loadDeveloperForum();
    loadSavedJobs();
    loadWorkspaceData();
    loadVault();
    loadNotificationPreferences();
    accentiaSupabase.auth.onAuthStateChange((event, session) => {
      currentAuthUser = session?.user || null;
      syncAuthUI();
      refreshJobModerationAccess();
      if (event === 'SIGNED_IN') showAuthSuccess(currentAuthUser);
      if (event === 'SIGNED_OUT') {
        lastAuthSuccessUserId = null;
        showView('home');
      }
      loadDeveloperForum();
      loadSavedJobs();
      loadWorkspaceData();
      loadVault();
      loadNotificationPreferences();
    });
  }

  authUIReady = true;
  initializeSupabaseAuth();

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
  const JOB_CATEGORY_LABELS = {
    ai: 'AI / ML', dev: 'Software', devops: 'Cloud / DevOps', data: 'Data', cyber: 'Cybersecurity',
    business: 'Business', finance: 'Finance', healthcare: 'Healthcare', education: 'Education',
    marketing: 'Marketing', sales: 'Sales', customer_service: 'Customer service', design: 'Design',
    engineering: 'Engineering', trades: 'Skilled trades', hospitality: 'Hospitality',
    logistics: 'Logistics', legal: 'Legal', admin_hr: 'Admin & HR',
    public_service: 'Public service', other: 'Other'
  };

  let allJobs = [];
  let accentiaJobs = [];
  let jobsLoaded = false;
  let jobsLoading = false;
  let currentJobFilter = 'all';
  let showSavedJobsOnly = false;
  let canManageJobListings = false;
  let canManageContent = false;
  let savedJobs = accentiaSupabase ? [] : readJSON(STORE_KEYS.savedJobs, []);

  async function refreshJobModerationAccess() {
    const hadManagementAccess = canManageContent;
    canManageJobListings = false;
    canManageContent = false;
    const note = document.getElementById('job-moderator-note');
    const reviewPanel = document.getElementById('job-review-panel');
    const moderationTab = document.getElementById('moderation-tab');
    if (accentiaSupabase && currentAuthUser) {
      const { data, error } = await accentiaSupabase
        .from('profiles')
        .select('role')
        .eq('id', currentAuthUser.id)
        .maybeSingle();
      if (error) {
        console.error('Could not check job moderation access:', error.message);
        showToast(`Could not check job moderation access: ${error.message}`, '!');
      } else {
        canManageContent = data?.role === 'moderator' || data?.role === 'admin';
        canManageJobListings = canManageContent;
      }
    }
    note.hidden = !canManageJobListings;
    reviewPanel.hidden = !canManageJobListings;
    moderationTab.hidden = !canManageContent;
    if (!canManageContent && moderationTab.classList.contains('active')) {
      document.querySelector('[data-wstab="forum"]').click();
    }
    if (hadManagementAccess !== canManageContent) {
      if (jobsLoaded) loadJobs(document.getElementById('job-search').value.trim());
      else renderJobs(allJobs);
    }
    if (canManageContent) {
      await Promise.all([loadPendingJobReviews(), loadModerationDashboard()]);
    } else {
      clearModerationDashboard();
    }
  }

  function clearModerationDashboard() {
    ['jobs', 'posts', 'replies', 'reports'].forEach((kind) => {
      document.getElementById(`moderation-${kind}-list`).replaceChildren();
      document.getElementById(`moderation-${kind}-count`).textContent = '0';
    });
    document.getElementById('moderation-audit-list').replaceChildren();
    document.getElementById('moderation-status').textContent = '';
  }

  function renderModerationItem(kind, item, options = {}) {
    const actionButtons = options.actions.map((action) => `
      <button type="button" class="btn ${action.status === 'approved' || action.status === 'resolved' ? 'primary' : 'ghost'} small"
        data-moderation-kind="${esc(kind)}" data-moderation-id="${esc(item.id)}"
        data-moderation-status="${esc(action.status)}">${esc(action.label)}</button>
    `).join('');
    return `
      <article class="moderation-card">
        <div class="moderation-card-heading">
          <div>
            <span class="moderation-status">${esc(options.status || item.status || 'pending')}</span>
            <h4>${esc(options.title)}</h4>
            <p class="tool-help">${esc(options.meta || '')}</p>
          </div>
        </div>
        ${options.body ? `<p class="moderation-card-body">${esc(options.body)}</p>` : ''}
        ${options.reportReason ? `<p class="moderation-reason-note"><strong>Report reason:</strong> ${esc(options.reportReason)}</p>` : ''}
        <label class="sr-only" for="moderation-reason-${esc(kind)}-${esc(item.id)}">Reason for moderation action</label>
        <textarea class="input moderation-reason" id="moderation-reason-${esc(kind)}-${esc(item.id)}"
          maxlength="500" rows="2" placeholder="${kind === 'report' ? 'Required: explain how this report was handled.' : 'Required when rejecting or hiding; optional when approving.'}"
          data-moderation-reason></textarea>
        <div class="moderation-actions">${actionButtons}</div>
      </article>
    `;
  }

  function renderModerationQueue(kind, items, renderItem, error) {
    const list = document.getElementById(`moderation-${kind}-list`);
    const count = document.getElementById(`moderation-${kind}-count`);
    count.textContent = error ? '!' : String(items.length);
    list.innerHTML = error
      ? `<p class="tool-help">Could not load this queue: ${esc(error.message)}</p>`
      : items.length ? items.map(renderItem).join('') : '<p class="tool-help">Nothing waiting in this queue.</p>';
  }

  async function loadModerationDashboard() {
    const status = document.getElementById('moderation-status');
    if (!accentiaSupabase || !currentAuthUser || !canManageContent) {
      clearModerationDashboard();
      return;
    }
    status.textContent = 'Loading moderation queues and recent actions…';
    const [jobs, posts, replies, reports, audit] = await Promise.all([
      accentiaSupabase.from('jobs').select('id,title,company,location,description,apply_url,status,employer_id,created_at').eq('status', 'pending').order('created_at').limit(50),
      accentiaSupabase.from('forum_posts').select('id,title,body,status,author_id,created_at').eq('status', 'pending').order('created_at').limit(50),
      accentiaSupabase.from('forum_replies').select('id,post_id,body,status,author_id,created_at').eq('status', 'pending').order('created_at').limit(100),
      accentiaSupabase.from('content_reports').select('id,job_id,post_id,reply_id,reason,status,created_at').eq('status', 'open').order('created_at').limit(100),
      accentiaSupabase.from('moderation_audit_log').select('id,moderator_id,content_kind,content_id,external_id,action,previous_status,new_status,reason,created_at').order('created_at', { ascending: false }).limit(50)
    ]);

    const rows = {
      jobs: jobs.data || [],
      posts: posts.data || [],
      replies: replies.data || [],
      reports: reports.data || [],
      audit: audit.data || []
    };
    const errors = [jobs, posts, replies, reports, audit].filter((result) => result.error);
    const ids = [...new Set([
      ...rows.jobs.map((item) => item.employer_id),
      ...rows.posts.map((item) => item.author_id),
      ...rows.replies.map((item) => item.author_id),
      ...rows.audit.map((item) => item.moderator_id)
    ].filter(Boolean))];
    let profileNames = new Map();
    if (ids.length) {
      const { data, error } = await accentiaSupabase.from('profiles').select('id,display_name').in('id', ids);
      if (error) errors.push({ error });
      else profileNames = new Map((data || []).map((profile) => [profile.id, profile.display_name]));
    }
    const replyPostIds = [...new Set(rows.replies.map((reply) => reply.post_id))];
    let parentTitles = new Map();
    if (replyPostIds.length) {
      const { data, error } = await accentiaSupabase.from('forum_posts').select('id,title').in('id', replyPostIds);
      if (error) errors.push({ error });
      else parentTitles = new Map((data || []).map((post) => [post.id, post.title]));
    }

    renderModerationQueue('jobs', rows.jobs, (job) => renderModerationItem('job', job, {
      title: `${job.title} · ${job.company}`,
      body: job.description,
      meta: `${job.location} · Submitted by ${profileNames.get(job.employer_id) || 'Employer'} · ${formatForumDate(job.created_at)}`,
      actions: [{ status: 'approved', label: 'Approve' }, { status: 'rejected', label: 'Reject' }]
    }), jobs.error);
    renderModerationQueue('posts', rows.posts, (post) => renderModerationItem('post', post, {
      title: post.title,
      body: post.body,
      meta: `Posted by ${profileNames.get(post.author_id) || 'Developer'} · ${formatForumDate(post.created_at)}`,
      actions: [{ status: 'approved', label: 'Approve' }, { status: 'hidden', label: 'Hide' }]
    }), posts.error);
    renderModerationQueue('replies', rows.replies, (reply) => renderModerationItem('reply', reply, {
      title: `Reply to: ${parentTitles.get(reply.post_id) || 'Discussion'}`,
      body: reply.body,
      meta: `Posted by ${profileNames.get(reply.author_id) || 'Developer'} · ${formatForumDate(reply.created_at)}`,
      actions: [{ status: 'approved', label: 'Approve' }, { status: 'hidden', label: 'Hide' }]
    }), replies.error);

    const reportTargets = await loadModerationReportTargets(rows.reports);
    renderModerationQueue('reports', rows.reports, (report) => {
      const target = reportTargets.targets.get(report.id) || { type: 'Content', title: 'Target unavailable', status: 'unknown' };
      return renderModerationItem('report', report, {
        status: report.status,
        title: `${target.type}: ${target.title}`,
        body: `Reported item status: ${target.status} · ${formatForumDate(report.created_at)}`,
        reportReason: report.reason,
        actions: [{ status: 'resolved', label: 'Resolve' }, { status: 'dismissed', label: 'Dismiss' }]
      });
    }, reports.error);

    const auditList = document.getElementById('moderation-audit-list');
    auditList.innerHTML = audit.error
      ? `<p class="tool-help">Could not load action history: ${esc(audit.error.message)}</p>`
      : rows.audit.length ? rows.audit.map((entry) => `
        <article class="moderation-audit-item">
          <div><strong>${esc(entry.content_kind)} · ${esc(entry.action)}</strong>
            <span>${esc(profileNames.get(entry.moderator_id) || 'Moderator')} · ${esc(formatForumDate(entry.created_at))}</span></div>
          <p>${esc(entry.previous_status || 'new')} → ${esc(entry.new_status)}${entry.external_id ? ` · Source ID ${esc(entry.external_id)}` : ''}</p>
          <p>${esc(entry.reason || 'No note supplied.')}</p>
        </article>
      `).join('') : '<p class="tool-help">No moderation actions recorded yet.</p>';
    status.textContent = errors.length || reportTargets.errors.length
      ? 'Some dashboard data could not be loaded. Failed sections show an error; refresh after checking access.'
      : 'Moderation queues are up to date.';
    if (reportTargets.errors.length) {
      status.textContent += ` Report target lookup failed: ${reportTargets.errors.map((error) => error.message).join('; ')}`;
    }
  }

  async function loadModerationReportTargets(reports) {
    const targetMap = new Map();
    const errors = [];
    const jobIds = reports.map((report) => report.job_id).filter(Boolean);
    const postIds = reports.map((report) => report.post_id).filter(Boolean);
    const replyIds = reports.map((report) => report.reply_id).filter(Boolean);
    const requests = await Promise.all([
      jobIds.length ? accentiaSupabase.from('jobs').select('id,title,company,status').in('id', jobIds) : Promise.resolve({ data: [], error: null }),
      postIds.length ? accentiaSupabase.from('forum_posts').select('id,title,status').in('id', postIds) : Promise.resolve({ data: [], error: null }),
      replyIds.length ? accentiaSupabase.from('forum_replies').select('id,post_id,body,status').in('id', replyIds) : Promise.resolve({ data: [], error: null })
    ]);
    const [jobs, posts, replies] = requests;
    [jobs, posts, replies].forEach((result) => {
      if (result.error) errors.push(result.error);
    });
    const jobMap = new Map((jobs.data || []).map((job) => [job.id, job]));
    const postMap = new Map((posts.data || []).map((post) => [post.id, post]));
    const replyMap = new Map((replies.data || []).map((reply) => [reply.id, reply]));
    for (const report of reports) {
      if (report.job_id) {
        const job = jobMap.get(report.job_id);
        targetMap.set(report.id, { type: 'Job', title: job ? `${job.title} · ${job.company}` : 'Unavailable job', status: job?.status || 'unknown' });
      } else if (report.post_id) {
        const post = postMap.get(report.post_id);
        targetMap.set(report.id, { type: 'Discussion', title: post?.title || 'Unavailable discussion', status: post?.status || 'unknown' });
      } else if (report.reply_id) {
        const reply = replyMap.get(report.reply_id);
        targetMap.set(report.id, { type: 'Reply', title: reply?.body || 'Unavailable reply', status: reply?.status || 'unknown' });
      }
    }
    return { targets: targetMap, errors };
  }

  async function loadPendingJobReviews() {
    const reviewList = document.getElementById('job-review-list');
    if (!accentiaSupabase || !currentAuthUser || !canManageJobListings) {
      reviewList.replaceChildren();
      document.getElementById('job-review-count').textContent = '0';
      return;
    }

    const { data, error } = await accentiaSupabase
      .from('jobs')
      .select('id,title,company,location,description,apply_url,created_at')
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .limit(50);
    if (error) {
      document.getElementById('job-review-count').textContent = '!';
      reviewList.textContent = 'Could not load pending listings.';
      showToast(`Could not load pending job listings: ${error.message}`, '!');
      return;
    }

    const pending = data || [];
    document.getElementById('job-review-count').textContent = String(pending.length);
    reviewList.innerHTML = pending.length
      ? pending.map((job) => {
        const applyUrl = safeExternalUrl(job.apply_url, '');
        return `
          <article class="job-review-card">
            <div>
              <h3>${esc(job.title)} · ${esc(job.company)}</h3>
              <p>${esc(job.location)} · ${esc(job.description)}</p>
              ${applyUrl
                ? `<p><a href="${esc(applyUrl)}" target="_blank" rel="noopener noreferrer">Check application link</a></p>`
                : '<p>Application link not provided.</p>'}
            </div>
            <div class="job-review-actions">
              <button type="button" class="btn primary small" data-review-job="${esc(job.id)}" data-review-status="approved">Approve</button>
              <button type="button" class="btn ghost small" data-review-job="${esc(job.id)}" data-review-status="rejected">Reject</button>
            </div>
          </article>
        `;
      }).join('')
      : '<p class="tool-help">No employer listings are waiting for review.</p>';
  }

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
      const value = String(url || '').trim();
      if (!value) return fallback;
      const parsed = new URL(value, window.location.origin);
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
                ? 'Could not refresh the live feed; showing previously loaded real listings and approved Accentia listings if available.'
                : 'The live job feed is temporarily unavailable. Showing approved Accentia listings if available; sample jobs are not shown.';
              console.error('Accentia cached job feed request failed:', feedError.message);
              allJobs = refresh ? previousJobs : [...accentiaJobs];
            } else if (feed && Array.isArray(feed.jobs)) {
              const parsed = feed.jobs
                .filter((job) => job && typeof job.position === 'string' && job.position.trim())
                .map((job, i) => ({
                  id: `external-${String(job.id || ('live-' + i))}`,
                  title: job.position.trim(),
                  company: String(job.company || 'Company').trim(),
                  location: String(job.location || 'Remote').trim(),
                  desc: String(job.description || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200),
                  tags: Array.isArray(job.tags) ? job.tags.slice(0, 4).map(String) : [],
                  level: detectLevel(`${job.position} ${job.description || ''}`),
                  category: detectCategory(`${job.position} ${(Array.isArray(job.tags) ? job.tags : []).join(' ')}`),
                  featured: false,
                  link: safeExternalUrl(job.url, 'https://remoteok.com'),
                  sourceName: String(job.sourceName || 'RemoteOK'),
                  sourceUrl: safeExternalUrl(job.sourceUrl, 'https://remoteok.com')
                }));
              allJobs = [
                ...accentiaJobs,
                ...(parsed.length ? parsed : refresh ? previousExternalJobs : [])
              ];
              if (feed.refreshInProgress) {
                feedStatus.textContent = 'A feed refresh is already underway; showing the latest cached roles.';
              } else if (feed.stale) {
                feedStatus.textContent = 'Showing cached external roles while the live feed refreshes.';
              } else if (Array.isArray(feed.sourceErrors) && feed.sourceErrors.length) {
                feedStatus.textContent = `Showing available listings; ${feed.sourceErrors.join(' and ')} could not refresh.`;
              } else if (refresh) {
                feedStatus.textContent = `Job listings refreshed${feed.fetchedAt ? ` at ${new Date(feed.fetchedAt).toLocaleTimeString()}` : ''}.`;
              } else {
                feedStatus.textContent = parsed.length
                  ? ''
                  : 'No live external roles are available right now. Approved Accentia listings will still appear here.';
              }
            } else {
              feedStatus.textContent = refresh
                ? 'The feed returned no usable listings; showing previously loaded real listings and approved Accentia listings if available.'
                : 'The live job feed returned no usable listings. Showing approved Accentia listings if available; sample jobs are not shown.';
              allJobs = [...accentiaJobs, ...(refresh ? previousExternalJobs : [])];
            }
          } catch (error) {
            feedStatus.textContent = refresh
              ? 'Could not refresh the live feed; showing previously loaded real listings and approved Accentia listings if available.'
              : 'The live job feed is temporarily unavailable. Showing approved Accentia listings if available; sample jobs are not shown.';
            console.error('Accentia cached job feed request failed:', error instanceof Error ? error.message : String(error));
            allJobs = refresh ? previousJobs : [...accentiaJobs];
          }
        } else {
          feedStatus.textContent = 'Real job listings are unavailable until Accentia’s backend is configured. Sample jobs are not shown.';
          allJobs = [];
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
      const emptyMessage = showSavedJobsOnly && !savedJobs.length
        ? 'You have not saved any roles yet. Save a job to keep it here.'
        : !showSavedJobsOnly && !allJobs.length
          ? 'No real job listings are available right now. Approved employer listings and live roles will appear here when available.'
          : 'No roles match your current search. Try another keyword or location.';
      grid.innerHTML = `<p style="color:var(--muted);">${emptyMessage}</p>`;
      return;
    }

    grid.innerHTML = jobs.map((job) => {
      const isSaved = savedJobs.some((s) => s.id === job.id);
      const jobKey = String(job.id);
      const isAccentiaListing = jobKey.startsWith('accentia-');
      const isExternalListing = jobKey.startsWith('external-');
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
          ${isExternalListing && job.sourceName ? `<div class="job-source">Source: <a href="${esc(safeExternalUrl(job.sourceUrl, 'https://remoteok.com'))}" target="_blank" rel="noopener noreferrer">${esc(job.sourceName)}</a></div>` : ''}
          <p style="font-size:0.88rem;color:var(--muted);">${esc(job.desc)}</p>
          <div class="job-tags">${job.tags.map((t) => `<span class="job-tag">${esc(t)}</span>`).join('')}</div>
          <div class="job-footer">
            <button type="button" class="btn ghost small" onclick="toggleSaveJob('${jsAttrArg(job.id)}')">
              <i class="fa${isSaved ? 's' : 'r'} fa-bookmark"></i> ${isSaved ? 'Saved' : 'Save'}
            </button>
            ${canManageJobListings && !showSavedJobsOnly && (isAccentiaListing || isExternalListing) ? `<button type="button" class="btn ghost small job-close-action" data-close-job="${esc(job.id)}" data-close-source="${isAccentiaListing ? 'accentia' : 'external'}" aria-label="Remove ${esc(job.title)} from public listings">Remove</button>` : ''}
            ${accentiaSupabase && isAccentiaListing ? `<button type="button" class="btn ghost small" data-report-job="${esc(job.id)}">Report</button>` : ''}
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
    const closeButton = event.target.closest('[data-close-job]');
    if (closeButton) {
      if (!accentiaSupabase || !canManageJobListings) return;
      const jobKey = closeButton.getAttribute('data-close-job');
      const source = closeButton.getAttribute('data-close-source');
      const isAccentiaListing = source === 'accentia';
      const sourceId = jobKey.replace(isAccentiaListing ? /^accentia-/ : /^external-/, '');
      const validId = isAccentiaListing
        ? /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sourceId)
        : source === 'external' && sourceId.length > 0 && sourceId.length <= 160;
      if (!validId) {
        showToast('Could not remove this listing: invalid job ID.', '!');
        return;
      }
      const confirmation = isAccentiaListing
        ? 'Remove this Accentia job from public listings? Its record will be closed, not permanently deleted.'
        : 'Hide this live job from Accentia for everyone? It will remain available at its original source.';
      const reason = window.prompt('Reason for removing this listing (at least five characters):');
      if (reason === null) return;
      if (reason.trim().length < 5) {
        showToast('Add a reason of at least five characters to remove a listing.', '!');
        return;
      }
      if (!window.confirm(confirmation)) return;
      closeButton.disabled = true;
      const result = isAccentiaListing
        ? await accentiaSupabase.rpc('moderate_accentia_content', {
          p_kind: 'job',
          p_content_id: sourceId,
          p_status: 'closed',
          p_reason: reason.trim()
        })
        : await accentiaSupabase.rpc('moderate_accentia_external_job', {
          p_external_job_id: sourceId,
          p_hidden: true,
          p_reason: reason.trim()
        });
      const { error } = result;
      if (error) {
        showToast(`Could not remove the listing: ${error.message}`, '!');
        closeButton.disabled = false;
        return;
      }
      accentiaJobs = accentiaJobs.filter((job) => job.id !== jobKey);
      allJobs = allJobs.filter((job) => job.id !== jobKey);
      savedJobs = savedJobs.filter((job) => job.id !== jobKey);
      if (!accentiaSupabase) writeJSON(STORE_KEYS.savedJobs, savedJobs);
      loadJobs(document.getElementById('job-search').value.trim());
      await loadModerationDashboard();
      showToast(isAccentiaListing
        ? 'Accentia listing closed and removed from public jobs.'
        : 'Live listing hidden from Accentia for everyone.', '✓');
      return;
    }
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

  document.getElementById('job-review-list').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-review-job]');
    if (!button || !accentiaSupabase || !canManageJobListings) return;
    const jobId = button.getAttribute('data-review-job');
    const status = button.getAttribute('data-review-status');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId) ||
        !['approved', 'rejected'].includes(status)) {
      showToast('Could not update this listing: invalid moderation action.', '!');
      return;
    }
    const message = status === 'approved'
      ? 'Approve this employer listing and publish it on Find Work?'
      : 'Reject this employer listing? It will not be published.';
    const reason = status === 'approved' ? '' : window.prompt('Reason for rejecting this listing (at least five characters):');
    if (reason === null) return;
    if (status !== 'approved' && reason.trim().length < 5) {
      showToast('Add a reason of at least five characters to reject this listing.', '!');
      return;
    }
    if (!window.confirm(message)) return;
    button.disabled = true;
    const { error } = await accentiaSupabase.rpc('moderate_accentia_content', {
      p_kind: 'job',
      p_content_id: jobId,
      p_status: status,
      p_reason: reason.trim()
    });
    if (error) {
      showToast(`Could not ${status} the listing: ${error.message}`, '!');
      button.disabled = false;
      return;
    }
    await Promise.all([loadPendingJobReviews(), loadModerationDashboard()]);
    await loadJobs(document.getElementById('job-search').value.trim(), true);
    showToast(status === 'approved' ? 'Job approved and published.' : 'Job rejected and kept out of public listings.', '✓');
  });

  document.getElementById('moderation-refresh-btn').addEventListener('click', loadModerationDashboard);
  document.getElementById('wspanel-moderation').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-moderation-kind][data-moderation-id]');
    if (!button || !accentiaSupabase || !canManageContent) return;
    const kind = button.getAttribute('data-moderation-kind');
    const contentId = button.getAttribute('data-moderation-id');
    const status = button.getAttribute('data-moderation-status');
    const card = button.closest('.moderation-card');
    const reason = card.querySelector('[data-moderation-reason]').value.trim();
    const needsReason = kind === 'report' || ['rejected', 'hidden', 'closed'].includes(status);
    if (needsReason && reason.length < 5) {
      showToast('Add a reason of at least five characters before taking this action.', '!');
      card.querySelector('[data-moderation-reason]').focus();
      return;
    }
    if (reason.length > 500) {
      showToast('Moderation notes must be 500 characters or fewer.', '!');
      return;
    }
    const label = button.textContent.trim().toLowerCase();
    if (!window.confirm(`${button.textContent.trim()} this ${kind}? This action will be recorded.`)) return;
    button.disabled = true;
    const result = kind === 'report'
      ? await accentiaSupabase.rpc('resolve_accentia_report', {
        p_report_id: contentId,
        p_status: status,
        p_reason: reason
      })
      : await accentiaSupabase.rpc('moderate_accentia_content', {
        p_kind: kind,
        p_content_id: contentId,
        p_status: status,
        p_reason: reason
      });
    if (result.error) {
      showToast(`Could not ${label} this ${kind}: ${result.error.message}`, '!');
      button.disabled = false;
      return;
    }
    await Promise.all([
      loadModerationDashboard(),
      loadPendingJobReviews(),
      kind === 'post' || kind === 'reply' ? loadDeveloperForum() : Promise.resolve()
    ]);
    if (kind === 'job') await loadJobs(document.getElementById('job-search').value.trim(), true);
    showToast(`${button.textContent.trim()} action saved to moderation history.`, '✓');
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

    showToast('Could not submit a real listing because Accentia’s backend is not configured.', '!');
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
    document.getElementById('job-feed-status').textContent = 'Loading approved employer listings and the live job feed. Sample jobs are not shown.';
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
                ${accentiaSupabase && reply.status === 'approved'
                  ? `<button type="button" class="copy-btn" data-forum-action="report-reply" data-post-id="${esc(post.id)}" data-reply-id="${esc(reply.id)}">Report reply</button>`
                  : ''}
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
      if (action === 'report' || action === 'report-reply') {
        const reportedType = action === 'report-reply' ? 'reply' : 'discussion';
        const reason = window.prompt(`Briefly explain why you are reporting this ${reportedType}:`);
        if (!reason || reason.trim().length < 5) {
          if (reason !== null) showToast('Add at least five characters to explain this report.', '!');
          return;
        }
        const report = {
          reporter_id: currentAuthUser.id,
          reason: reason.trim().slice(0, 500)
        };
        if (action === 'report-reply') report.reply_id = button.getAttribute('data-reply-id');
        else report.post_id = post.id;
        const { error } = await accentiaSupabase.from('content_reports').insert(report);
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
  const DEV_TOOL_TABS = ['resume', 'assistant', 'stack', 'kata', 'sandbox', 'backend'];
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
  const BACKEND_PANELS = ['api', 'database', 'auth', 'logs', 'blueprints'];
  function selectBackendPanel(name) {
    const target = BACKEND_PANELS.includes(name) ? name : 'api';
    document.querySelectorAll('[data-backend-tab]').forEach((tab) => {
      const active = tab.getAttribute('data-backend-tab') === target;
      tab.setAttribute('aria-selected', String(active));
      tab.classList.toggle('active', active);
    });
    document.querySelectorAll('.backend-subpanel').forEach((panel) => {
      const active = panel.id === 'backend-panel-' + target;
      panel.classList.toggle('active', active);
      panel.hidden = !active;
    });
  }
  document.querySelectorAll('[data-backend-tab]').forEach((tab) => {
    tab.addEventListener('click', () => selectBackendPanel(tab.getAttribute('data-backend-tab')));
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

  let backendPortfolioProjects = readJSON(STORE_KEYS.backendProjects, []);
  if (!Array.isArray(backendPortfolioProjects)) backendPortfolioProjects = [];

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
    const backendProjectMarkup = backendPortfolioProjects
      .filter((project) => project && project.showOnProfile !== false)
      .map((project) => `
        <article class="resume-backend-project">
          <p><strong>${esc(project.name || 'Backend project')}</strong> · ${esc(project.stack || 'Backend starter')}</p>
          <p>${esc(project.summary || 'Backend project created in Accentia Backend Lab.')}</p>
          ${safeLinkMarkup('Project link', project.url)}
        </article>
      `).join('');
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
      ${backendProjectMarkup ? `<section><h3>Backend projects</h3>${backendProjectMarkup}</section>` : ''}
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

  const BACKEND_DEFAULT_DATABASE = {
    users: [
      { id: 1, name: 'Ada Lovelace', email: 'ada@example.test', role: 'admin' },
      { id: 2, name: 'Grace Hopper', email: 'grace@example.test', role: 'developer' }
    ],
    projects: [
      { id: 1, name: 'Career API', stack: 'Node.js + Express', summary: 'A sample API for project practice.' }
    ]
  };
  const BACKEND_DEFAULT_SCHEMA = {
    users: [
      { name: 'id', type: 'integer' }, { name: 'name', type: 'text' },
      { name: 'email', type: 'text' }, { name: 'role', type: 'text' }
    ],
    projects: [
      { name: 'id', type: 'integer' }, { name: 'name', type: 'text' },
      { name: 'stack', type: 'text' }, { name: 'summary', type: 'text' }
    ]
  };
  function cloneBackendValue(value) {
    return JSON.parse(JSON.stringify(value));
  }
  let backendDatabase = readJSON(STORE_KEYS.backendDatabase, null);
  if (!backendDatabase || typeof backendDatabase !== 'object' || Array.isArray(backendDatabase)) {
    backendDatabase = cloneBackendValue(BACKEND_DEFAULT_DATABASE);
  }
  Object.keys(BACKEND_DEFAULT_DATABASE).forEach((table) => {
    if (!Array.isArray(backendDatabase[table])) backendDatabase[table] = cloneBackendValue(BACKEND_DEFAULT_DATABASE[table]);
  });
  let backendSchema = readJSON(STORE_KEYS.backendSchema, null);
  if (!backendSchema || typeof backendSchema !== 'object' || Array.isArray(backendSchema)) {
    backendSchema = cloneBackendValue(BACKEND_DEFAULT_SCHEMA);
  }
  Object.keys(BACKEND_DEFAULT_SCHEMA).forEach((table) => {
    if (!Array.isArray(backendSchema[table])) backendSchema[table] = cloneBackendValue(BACKEND_DEFAULT_SCHEMA[table]);
  });
  let backendMigrations = readJSON(STORE_KEYS.backendMigrations, []);
  if (!Array.isArray(backendMigrations)) backendMigrations = [];
  let backendLogs = [];
  let generatedBackendBlueprint = null;
  let backendDemoSession = null;
  let backendApiDocs = '';

  function persistBackendData() {
    const databaseSaved = writeJSON(STORE_KEYS.backendDatabase, backendDatabase);
    const schemaSaved = writeJSON(STORE_KEYS.backendSchema, backendSchema);
    return databaseSaved && schemaSaved;
  }

  function renderBackendLogs() {
    const list = document.getElementById('backend-log-list');
    if (!backendLogs.length) {
      list.innerHTML = '<li class="backend-empty">No backend events yet. Send a request, run SQL, or trigger a sample error.</li>';
      return;
    }
    list.innerHTML = backendLogs.map((entry) => `
      <li class="backend-log-entry ${entry.level === 'error' ? 'error' : ''}">
        <span class="backend-log-level">${esc(entry.level)}</span>
        <span>${esc(entry.message)}</span>
        <span class="backend-log-duration">${entry.duration === null ? '' : `${esc(entry.duration)} ms`}</span>
        <time class="backend-log-time">${esc(entry.time)}</time>
      </li>
    `).join('');
  }

  function writeBackendLog(level, message, duration = null) {
    backendLogs.unshift({
      level,
      message: String(message),
      duration,
      time: new Date().toLocaleTimeString()
    });
    backendLogs = backendLogs.slice(0, 40);
    renderBackendLogs();
  }

  function renderBackendTables() {
    const list = document.getElementById('backend-table-list');
    const names = Object.keys(backendSchema).filter((name) =>
      /^[a-z][a-z0-9_]*$/.test(name) &&
      Array.isArray(backendDatabase[name]) &&
      Array.isArray(backendSchema[name]) &&
      backendSchema[name].every((column) => column && typeof column.name === 'string' && typeof column.type === 'string')
    );
    list.innerHTML = names.length
      ? names.map((name) => {
        const columns = backendSchema[name].map((column) => `${column.name}:${column.type}`).join(', ');
        return `<span class="backend-table-chip">${esc(name)} · ${esc(columns)}</span>`;
      }).join('')
      : '<p class="backend-empty">No tables yet. Create one above.</p>';
  }

  function renderBackendMigrations() {
    const list = document.getElementById('backend-migration-list');
    const labels = {
      '001-user-role': '001 · Add user role',
      '002-audit-table': '002 · Create audit table'
    };
    list.innerHTML = backendMigrations.length
      ? backendMigrations.map((id) => `<li>${esc(labels[id] || id)} · applied</li>`).join('')
      : '<li class="backend-empty">No migrations applied.</li>';
  }

  function renderBackendProjects() {
    const list = document.getElementById('backend-saved-projects-list');
    if (!backendPortfolioProjects.length) {
      list.innerHTML = '<p class="backend-empty">Generate a starter and add it to your Dev Card to showcase it here.</p>';
      return;
    }
    list.innerHTML = backendPortfolioProjects.map((project) => `
      <article class="backend-project-row">
        <div>
          <strong>${esc(project.name || 'Backend project')}</strong>
          <div class="backend-project-meta">${esc(project.stack || 'Backend starter')}${project.url ? ` · ${safeLinkMarkup('Open project', project.url)}` : ''}</div>
        </div>
        <button type="button" class="btn ghost small" data-backend-remove="${esc(project.id)}">Remove</button>
      </article>
    `).join('');
  }

  async function runBackendRequest(method, path, bodyText = '') {
    const started = performance.now();
    let status = 200;
    let response = null;
    const normalizedPath = String(path || '').trim().replace(/\/+$/, '') || '/';
    const users = backendDatabase.users;
    try {
      if (normalizedPath === '/api/health' && method === 'GET') {
        response = { status: 'ok', service: 'Accentia sample API' };
      } else {
        const match = normalizedPath.match(/^\/api\/users(?:\/(\d+))?$/);
        if (!match) {
          status = 404;
          response = { error: `No local route matches ${normalizedPath}` };
        } else if (method === 'GET' && !match[1]) {
          response = users;
        } else if (method === 'GET' && match[1]) {
          const user = users.find((item) => item.id === Number(match[1]));
          if (!user) {
            status = 404;
            response = { error: 'User not found' };
          } else response = user;
        } else if (method === 'POST' && !match[1]) {
          let input;
          try { input = JSON.parse(bodyText || '{}'); } catch (_) { throw new Error('Request body must be valid JSON.'); }
          if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Request body must be a JSON object.');
          if (!String(input.name || '').trim()) throw new Error('A name is required.');
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(input.email || ''))) throw new Error('Provide a valid email address.');
          const previousUsers = users.slice();
          const created = {
            id: Math.max(0, ...users.map((item) => Number(item.id) || 0)) + 1,
            name: String(input.name).trim().slice(0, 100),
            email: String(input.email).trim().slice(0, 160),
            role: 'developer'
          };
          users.push(created);
          if (!persistBackendData()) {
            backendDatabase.users = previousUsers;
            status = 500;
            response = { error: 'Could not save the demo database in browser storage.' };
          } else {
            status = 201;
            response = created;
          }
        } else if ((method === 'PUT' || method === 'DELETE') && match[1]) {
          const userIndex = users.findIndex((item) => item.id === Number(match[1]));
          if (userIndex < 0) {
            status = 404;
            response = { error: 'User not found' };
          } else if (method === 'DELETE') {
            const [removed] = users.splice(userIndex, 1);
            if (!persistBackendData()) {
              users.splice(userIndex, 0, removed);
              status = 500;
              response = { error: 'Could not save the demo database in browser storage.' };
            } else {
              status = 204;
              response = null;
            }
          } else {
            let input;
            try { input = JSON.parse(bodyText || '{}'); } catch (_) { throw new Error('Request body must be valid JSON.'); }
            if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Request body must be a JSON object.');
            const oldUser = { ...users[userIndex] };
            const nextUser = { ...oldUser };
            if (input.name !== undefined) {
              if (!String(input.name).trim()) throw new Error('Name cannot be empty.');
              nextUser.name = String(input.name).trim().slice(0, 100);
            }
            if (input.email !== undefined) {
              if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(input.email))) throw new Error('Provide a valid email address.');
              nextUser.email = String(input.email).trim().slice(0, 160);
            }
            users[userIndex] = nextUser;
            if (!persistBackendData()) {
              users[userIndex] = oldUser;
              status = 500;
              response = { error: 'Could not save the demo database in browser storage.' };
            } else response = nextUser;
          }
        } else {
          status = 405;
          response = { error: `${method} is not supported for ${normalizedPath}` };
        }
      }
    } catch (error) {
      status = 400;
      response = { error: error.message || 'Invalid request.' };
    }

    const duration = Math.max(1, Math.round(performance.now() - started));
    const badge = document.getElementById('backend-api-status-code');
    badge.textContent = `${status} · ${duration} ms`;
    badge.classList.toggle('success', status < 400);
    badge.classList.toggle('error', status >= 400);
    document.getElementById('backend-api-response').textContent = status === 204
      ? 'No content (204)'
      : JSON.stringify(response, null, 2);
    document.getElementById('backend-api-status').textContent = `${method} ${normalizedPath} completed with ${status}.`;
    writeBackendLog(status >= 400 ? 'error' : 'request', `${method} ${normalizedPath} → ${status}`, duration);
    renderBackendTables();
  }

  document.getElementById('backend-api-form').addEventListener('submit', (event) => {
    event.preventDefault();
    runBackendRequest(
      document.getElementById('backend-api-method').value,
      document.getElementById('backend-api-path').value,
      document.getElementById('backend-api-body').value
    );
  });

  const BACKEND_OPENAPI = {
    openapi: '3.0.3',
    info: { title: 'Accentia Sample API', version: '1.0.0', description: 'Local educational API simulator; no network server is configured.' },
    paths: {
      '/api/health': { get: { summary: 'Check sample API health', responses: { '200': { description: 'Service is available' } } } },
      '/api/users': {
        get: { summary: 'List sample users', responses: { '200': { description: 'Users returned' } } },
        post: { summary: 'Create a sample user', responses: { '201': { description: 'User created' }, '400': { description: 'Invalid body' } } }
      },
      '/api/users/{id}': {
        get: { summary: 'Get one user', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { '200': { description: 'User returned' }, '404': { description: 'User not found' } } },
        put: { summary: 'Update a user', responses: { '200': { description: 'User updated' }, '404': { description: 'User not found' } } },
        delete: { summary: 'Delete a user', responses: { '204': { description: 'User deleted' }, '404': { description: 'User not found' } } }
      }
    }
  };
  function renderBackendApiDocs() {
    backendApiDocs = JSON.stringify(BACKEND_OPENAPI, null, 2);
    document.getElementById('backend-api-doc-output').textContent = backendApiDocs;
    document.getElementById('backend-api-status').textContent = 'OpenAPI 3.0 definition generated for the local sample routes.';
    writeBackendLog('info', 'Generated OpenAPI documentation');
  }
  document.getElementById('backend-api-docs').addEventListener('click', renderBackendApiDocs);
  document.getElementById('backend-copy-docs').addEventListener('click', () => {
    if (!backendApiDocs) renderBackendApiDocs();
    copyText(backendApiDocs);
  });
  document.getElementById('backend-download-docs').addEventListener('click', () => {
    if (!backendApiDocs) renderBackendApiDocs();
    downloadTextFile('accentia-openapi.json', backendApiDocs, 'application/json;charset=utf-8');
  });
  document.getElementById('backend-demo-error').addEventListener('click', () => {
    runBackendRequest('GET', '/api/route-that-does-not-exist');
  });
  document.getElementById('backend-clear-logs').addEventListener('click', () => {
    backendLogs = [];
    renderBackendLogs();
  });

  function parseSqlValues(source) {
    const values = [];
    let value = '';
    let quoted = false;
    for (let index = 0; index < source.length; index++) {
      const character = source[index];
      if (character === "'" && quoted && source[index + 1] === "'") {
        value += "''";
        index++;
      } else if (character === "'") {
        quoted = !quoted;
        value += character;
      } else if (character === ',' && !quoted) {
        values.push(value.trim());
        value = '';
      } else {
        value += character;
      }
    }
    if (quoted) throw new Error('Unclosed string literal.');
    values.push(value.trim());
    return values;
  }

  function parseSqlValue(token) {
    const value = token.trim();
    if (/^'(?:[^']|'')*'$/.test(value)) return value.slice(1, -1).replace(/''/g, "'");
    if (/^-?\d+(?:\.\d+)?$/.test(value)) return Number(value);
    if (/^null$/i.test(value)) return null;
    if (/^(true|false)$/i.test(value)) return value.toLowerCase() === 'true';
    throw new Error(`Unsupported SQL value: ${value}`);
  }

  function runBackendSql() {
    const sql = document.getElementById('backend-sql-editor').value.trim();
    const output = document.getElementById('backend-sql-results');
    const status = document.getElementById('backend-sql-status');
    const started = performance.now();
    try {
      const select = sql.match(/^SELECT\s+(\*|[A-Za-z_][\w,\s]*)\s+FROM\s+([A-Za-z_]\w*)(?:\s+WHERE\s+([A-Za-z_]\w*)\s*=\s*(.+?))?\s*;?$/i);
      if (select) {
        const table = select[2].toLowerCase();
        if (!backendSchema[table] || !Array.isArray(backendDatabase[table])) throw new Error(`Unknown table "${table}".`);
        const columns = select[1] === '*'
          ? backendSchema[table].map((column) => column.name)
          : select[1].split(',').map((column) => column.trim().toLowerCase());
        const validColumns = backendSchema[table].map((column) => column.name);
        if (columns.some((column) => !validColumns.includes(column))) throw new Error('SELECT includes an unknown column.');
        let rows = backendDatabase[table];
        if (select[3]) {
          const field = select[3].toLowerCase();
          if (!validColumns.includes(field)) throw new Error(`Unknown column "${field}".`);
          const expected = parseSqlValue(select[4]);
          rows = rows.filter((row) => String(row[field]) === String(expected));
        }
        const result = rows.map((row) => Object.fromEntries(columns.map((column) => [column, row[column]])));
        output.textContent = JSON.stringify({ rowCount: result.length, rows: result }, null, 2);
        status.textContent = `SELECT returned ${result.length} row${result.length === 1 ? '' : 's'}.`;
      } else {
        const insert = sql.match(/^INSERT\s+INTO\s+([A-Za-z_]\w*)\s*\(([^)]+)\)\s*VALUES\s*\(([\s\S]*)\)\s*;?$/i);
        if (!insert) throw new Error('Supported: SELECT ... FROM table [WHERE column = value]; or INSERT INTO table (column) VALUES (value);');
        const table = insert[1].toLowerCase();
        if (!backendSchema[table] || !Array.isArray(backendDatabase[table])) throw new Error(`Unknown table "${table}".`);
        const columns = insert[2].split(',').map((column) => column.trim().toLowerCase());
        const values = parseSqlValues(insert[3]).map(parseSqlValue);
        const validColumns = backendSchema[table].map((column) => column.name);
        if (columns.length !== values.length || columns.some((column) => !validColumns.includes(column))) {
          throw new Error('INSERT columns must exist in the table and match the number of values.');
        }
        if (new Set(columns).size !== columns.length) throw new Error('INSERT cannot repeat a column.');
        const row = Object.fromEntries(columns.map((column, index) => [column, values[index]]));
        if (validColumns.includes('id') && row.id === undefined) {
          row.id = Math.max(0, ...backendDatabase[table].map((item) => Number(item.id) || 0)) + 1;
        }
        backendDatabase[table].push(row);
        if (!persistBackendData()) {
          backendDatabase[table].pop();
          throw new Error('Could not save this row in browser storage.');
        }
        output.textContent = JSON.stringify({ rowCount: 1, inserted: row }, null, 2);
        status.textContent = 'INSERT completed; sample data saved in this browser.';
      }
      const duration = Math.max(1, Math.round(performance.now() - started));
      writeBackendLog('query', sql.slice(0, 100), duration);
      renderBackendTables();
    } catch (error) {
      output.textContent = error.message || 'Query failed.';
      status.textContent = 'Query failed. Check the message above.';
      writeBackendLog('error', `SQL: ${error.message || 'query failed'}`);
    }
  }

  document.getElementById('backend-run-sql').addEventListener('click', runBackendSql);
  document.querySelectorAll('[data-backend-sql-example]').forEach((button) => {
    button.addEventListener('click', () => {
      const examples = {
        filter: "SELECT name, email FROM users WHERE role = 'developer';",
        insert: "INSERT INTO users (name, email, role) VALUES ('Katherine Johnson', 'katherine@example.test', 'developer');"
      };
      document.getElementById('backend-sql-editor').value = examples[button.getAttribute('data-backend-sql-example')];
    });
  });

  document.getElementById('backend-table-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = document.getElementById('backend-table-name').value.trim().toLowerCase();
    const rawColumns = document.getElementById('backend-table-columns').value;
    const status = document.getElementById('backend-table-status');
    if (!/^[a-z][a-z0-9_]{0,30}$/.test(name)) {
      status.textContent = 'Use a table name starting with a letter; use only letters, numbers, and underscores.';
      return;
    }
    if (backendSchema[name]) {
      status.textContent = `Table "${name}" already exists.`;
      return;
    }
    const columns = [];
    for (const definition of rawColumns.split(',')) {
      const match = definition.trim().match(/^([a-z][a-z0-9_]{0,30})\s*:\s*(text|integer|boolean|date)$/i);
      if (!match) {
        status.textContent = 'Columns must use name:type with text, integer, boolean, or date types.';
        return;
      }
      const columnName = match[1].toLowerCase();
      if (columns.some((column) => column.name === columnName)) {
        status.textContent = `Duplicate column "${columnName}".`;
        return;
      }
      columns.push({ name: columnName, type: match[2].toLowerCase() });
    }
    if (!columns.length) {
      status.textContent = 'Add at least one column.';
      return;
    }
    if (!columns.some((column) => column.name === 'id')) columns.unshift({ name: 'id', type: 'integer' });
    backendSchema[name] = columns;
    backendDatabase[name] = [];
    if (!persistBackendData()) {
      delete backendSchema[name];
      delete backendDatabase[name];
      status.textContent = 'Could not save the new table in browser storage.';
      return;
    }
    status.textContent = `Created table "${name}" with ${columns.length} columns.`;
    writeBackendLog('migration', `Created table ${name}`);
    renderBackendTables();
    document.getElementById('backend-table-name').value = '';
  });

  function applyBackendMigration(migrationId) {
    if (backendMigrations.includes(migrationId)) {
      document.getElementById('backend-migration-status').textContent = 'That migration has already been applied.';
      return;
    }
    const oldDatabase = cloneBackendValue(backendDatabase);
    const oldSchema = cloneBackendValue(backendSchema);
    const oldMigrations = backendMigrations.slice();
    if (migrationId === '001-user-role') {
      if (!backendSchema.users.some((column) => column.name === 'role')) {
        backendSchema.users.push({ name: 'role', type: 'text' });
      }
      backendDatabase.users.forEach((user) => {
        if (!user.role) user.role = 'developer';
      });
    } else if (migrationId === '002-audit-table') {
      if (!backendSchema.audit_events) {
        backendSchema.audit_events = [
          { name: 'id', type: 'integer' }, { name: 'action', type: 'text' }, { name: 'actor', type: 'text' }
        ];
        backendDatabase.audit_events = [];
      }
    } else {
      document.getElementById('backend-migration-status').textContent = 'Unknown migration.';
      return;
    }
    backendMigrations.push(migrationId);
    const migrationsSaved = writeJSON(STORE_KEYS.backendMigrations, backendMigrations);
    if (!migrationsSaved || !persistBackendData()) {
      backendDatabase = oldDatabase;
      backendSchema = oldSchema;
      backendMigrations = oldMigrations;
      writeJSON(STORE_KEYS.backendMigrations, backendMigrations);
      document.getElementById('backend-migration-status').textContent = 'Could not save the migration; local data was restored.';
      return;
    }
    document.getElementById('backend-migration-status').textContent = `${migrationId} applied to the local sample database.`;
    writeBackendLog('migration', `Applied migration ${migrationId}`);
    renderBackendMigrations();
    renderBackendTables();
  }
  document.querySelectorAll('[data-backend-migration]').forEach((button) => {
    button.addEventListener('click', () => applyBackendMigration(button.getAttribute('data-backend-migration')));
  });
  document.getElementById('backend-reset-database').addEventListener('click', () => {
    if (!window.confirm('Reset all Backend Lab tables and migrations in this browser?')) return;
    const oldDatabase = backendDatabase;
    const oldSchema = backendSchema;
    const oldMigrations = backendMigrations;
    backendDatabase = cloneBackendValue(BACKEND_DEFAULT_DATABASE);
    backendSchema = cloneBackendValue(BACKEND_DEFAULT_SCHEMA);
    backendMigrations = [];
    if (!persistBackendData() || !writeJSON(STORE_KEYS.backendMigrations, backendMigrations)) {
      backendDatabase = oldDatabase;
      backendSchema = oldSchema;
      backendMigrations = oldMigrations;
      document.getElementById('backend-migration-status').textContent = 'Could not reset the local sample database.';
      return;
    }
    document.getElementById('backend-migration-status').textContent = 'Sample tables and migration history reset.';
    writeBackendLog('info', 'Reset the sample database');
    renderBackendTables();
    renderBackendMigrations();
  });

  function renderBackendAuth() {
    const session = document.getElementById('backend-auth-session');
    const token = document.getElementById('backend-auth-token');
    if (!backendDemoSession) {
      session.textContent = 'Signed out. Start a demo session to test protected routes.';
      token.value = '';
      return;
    }
    session.textContent = `Demo ${backendDemoSession.mode === 'jwt' ? 'JWT concept' : 'session'} active · role: ${backendDemoSession.role} · expires ${new Date(backendDemoSession.expiresAt).toLocaleTimeString()}.`;
    token.value = backendDemoSession.token || 'Session-based example: the browser stores a session identifier; a real app should keep the cookie HttpOnly, Secure, and SameSite.';
  }
  document.getElementById('backend-auth-login').addEventListener('click', () => {
    const role = document.getElementById('backend-auth-role').value;
    const mode = document.getElementById('backend-auth-mode').value;
    if (role === 'guest') {
      backendDemoSession = null;
      renderBackendAuth();
      document.getElementById('backend-auth-status').textContent = 'Guest is signed out.';
      writeBackendLog('auth', 'Started guest session (signed out)');
      return;
    }
    const expiresAt = Date.now() + 15 * 60 * 1000;
    const payload = btoa(JSON.stringify({ sub: `demo-${role}`, role, exp: Math.floor(expiresAt / 1000) }));
    backendDemoSession = {
      role,
      mode,
      expiresAt,
      token: mode === 'jwt' ? `demo.${payload}.not-a-real-signature` : ''
    };
    renderBackendAuth();
    document.getElementById('backend-auth-status').textContent = `Demo ${mode === 'jwt' ? 'JWT concept' : 'session'} started for ${role}.`;
    writeBackendLog('auth', `Started ${mode} demo session for ${role}`);
  });
  document.getElementById('backend-auth-logout').addEventListener('click', () => {
    backendDemoSession = null;
    renderBackendAuth();
    document.getElementById('backend-auth-status').textContent = 'Demo session ended.';
    writeBackendLog('auth', 'Ended demo session');
  });
  document.getElementById('backend-auth-check').addEventListener('click', () => {
    const route = document.getElementById('backend-auth-route').value;
    let status;
    if (!backendDemoSession) status = 401;
    else if (route === '/api/admin/users' && backendDemoSession.role !== 'admin') status = 403;
    else status = 200;
    const message = status === 200
      ? `200 · Access granted to ${route} for ${backendDemoSession.role}.`
      : status === 401
        ? `401 · Sign in is required for ${route}.`
        : `403 · Your role cannot access ${route}.`;
    document.getElementById('backend-auth-status').textContent = message;
    writeBackendLog(status === 200 ? 'auth' : 'error', message);
  });
  document.getElementById('backend-auth-mode').addEventListener('change', () => {
    if (backendDemoSession) {
      backendDemoSession = null;
      renderBackendAuth();
      document.getElementById('backend-auth-status').textContent = 'Auth mode changed. Start a new demo session.';
    }
  });

  renderBackendTables();
  renderBackendMigrations();
  renderBackendLogs();
  renderBackendAuth();
  renderBackendProjects();

  const BACKEND_BLUEPRINTS = {
    express: {
      label: 'Node.js + Express',
      files: (name) => [
        {
          path: 'package.json',
          contents: JSON.stringify({
            name,
            private: true,
            type: 'module',
            scripts: { start: 'node src/server.js', dev: 'node --watch src/server.js' },
            dependencies: { express: '^4.21.0' }
          }, null, 2)
        },
        {
          path: 'src/server.js',
          contents: `import express from "express";

const app = express();
app.use(express.json());
const users = [];

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.get("/api/users", (_req, res) => res.json(users));
app.post("/api/users", (req, res) => {
  const { name, email } = req.body;
  if (!name || !email) return res.status(400).json({ error: "name and email are required" });
  const user = { id: users.length + 1, name, email };
  users.push(user);
  res.status(201).json(user);
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(\`API listening on port \${port}\`));`
        },
        { path: 'README.md', contents: `# ${name}\n\nInstall dependencies with \`npm install\`, then run \`npm run dev\`.\n\nTry \`GET /api/health\` and \`GET /api/users\` on port 3000.` }
      ]
    },
    fastapi: {
      label: 'Python + FastAPI',
      files: (name) => [
        { path: 'requirements.txt', contents: 'fastapi>=0.115,<1.0\nuvicorn[standard]>=0.30,<1.0' },
        {
          path: 'main.py',
          contents: `from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="${name}", version="1.0.0")
users = []

class UserInput(BaseModel):
    name: str
    email: str

@app.get("/api/health")
def health():
    return {"status": "ok"}

@app.get("/api/users")
def list_users():
    return users

@app.post("/api/users", status_code=201)
def create_user(user: UserInput):
    record = {"id": len(users) + 1, "name": user.name, "email": user.email}
    users.append(record)
    return record`
        },
        { path: 'README.md', contents: `# ${name}\n\nInstall with \`python -m pip install -r requirements.txt\`, then run \`uvicorn main:app --reload\`.\n\nInteractive API docs are available at \`/docs\`.` }
      ]
    },
    spring: {
      label: 'Java + Spring Boot',
      files: (name) => [
        {
          path: 'pom.xml',
          contents: `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>3.3.5</version>
    <relativePath/>
  </parent>
  <groupId>com.accentia</groupId>
  <artifactId>${name}</artifactId>
  <version>0.0.1-SNAPSHOT</version>
  <properties><java.version>17</java.version></properties>
  <dependencies>
    <dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-web</artifactId></dependency>
  </dependencies>
  <build><plugins><plugin><groupId>org.springframework.boot</groupId><artifactId>spring-boot-maven-plugin</artifactId></plugin></plugins></build>
</project>`
        },
        {
          path: 'src/main/java/com/accentia/starter/StarterApplication.java',
          contents: `package com.accentia.starter;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class StarterApplication {
    public static void main(String[] args) {
        SpringApplication.run(StarterApplication.class, args);
    }
}`
        },
        {
          path: 'src/main/java/com/accentia/starter/HealthController.java',
          contents: `package com.accentia.starter;

import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {
    @GetMapping("/api/health")
    public Map<String, String> health() {
        return Map.of("status", "ok");
    }
}`
        },
        { path: 'README.md', contents: `# ${name}\n\nRun with \`mvn spring-boot:run\`. The sample health endpoint is \`GET /api/health\`.` }
      ]
    }
  };

  function getBackendBlueprint() {
    const stackKey = document.getElementById('backend-blueprint-stack').value;
    const stack = BACKEND_BLUEPRINTS[stackKey];
    const safeName = document.getElementById('backend-blueprint-name').value
      .trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'my-backend-api';
    document.getElementById('backend-blueprint-name').value = safeName;
    return { name: safeName, stackKey, label: stack.label, files: stack.files(safeName) };
  }

  function renderBackendBlueprint() {
    generatedBackendBlueprint = getBackendBlueprint();
    const output = [
      `${generatedBackendBlueprint.name} · ${generatedBackendBlueprint.label}`,
      'Educational starter files',
      ...generatedBackendBlueprint.files.flatMap((file) => [`\n--- ${file.path} ---`, file.contents])
    ].join('\n');
    document.getElementById('backend-blueprint-output').textContent = output;
    document.getElementById('backend-blueprint-status').textContent = `${generatedBackendBlueprint.label} blueprint generated.`;
    writeBackendLog('info', `Generated ${generatedBackendBlueprint.label} blueprint`);
  }

  document.getElementById('backend-blueprint-form').addEventListener('submit', (event) => {
    event.preventDefault();
    renderBackendBlueprint();
  });
  document.getElementById('backend-blueprint-download').addEventListener('click', () => {
    if (!generatedBackendBlueprint) renderBackendBlueprint();
    const bundle = {
      format: 'accentia-backend-blueprint-v1',
      projectName: generatedBackendBlueprint.name,
      framework: generatedBackendBlueprint.label,
      files: generatedBackendBlueprint.files
    };
    downloadTextFile(
      `${generatedBackendBlueprint.name}-blueprint.json`,
      JSON.stringify(bundle, null, 2),
      'application/json;charset=utf-8'
    );
    document.getElementById('backend-blueprint-status').textContent = 'Blueprint source bundle downloaded as JSON.';
  });
  document.getElementById('backend-blueprint-showcase').addEventListener('click', () => {
    if (!generatedBackendBlueprint) renderBackendBlueprint();
    const urlInput = document.getElementById('backend-blueprint-url').value.trim();
    let projectUrl = '';
    if (urlInput) {
      try {
        const parsed = new URL(urlInput);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('Use an http or https project URL.');
        projectUrl = parsed.href;
      } catch (error) {
        document.getElementById('backend-blueprint-status').textContent = error.message || 'Enter a valid project URL.';
        return;
      }
    }
    const project = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      name: generatedBackendBlueprint.name,
      stack: generatedBackendBlueprint.label,
      summary: 'Backend project scaffolded with Accentia Backend Lab.',
      url: projectUrl,
      showOnProfile: true
    };
    const updatedProjects = [
      project,
      ...backendPortfolioProjects.filter((item) => String(item.name).toLowerCase() !== project.name.toLowerCase())
    ].slice(0, 20);
    if (!writeJSON(STORE_KEYS.backendProjects, updatedProjects)) {
      document.getElementById('backend-blueprint-status').textContent = 'Could not save this project in browser storage.';
      return;
    }
    backendPortfolioProjects = updatedProjects;
    renderBackendProjects();
    renderDevProfile();
    document.getElementById('backend-blueprint-status').textContent = 'Project added to your Dev Card preview and saved in this browser.';
    writeBackendLog('info', `Added ${project.name} to the Dev Card`);
  });
  document.getElementById('backend-saved-projects-list').addEventListener('click', (event) => {
    const button = event.target.closest('[data-backend-remove]');
    if (!button) return;
    const updatedProjects = backendPortfolioProjects.filter((project) => String(project.id) !== button.getAttribute('data-backend-remove'));
    if (!writeJSON(STORE_KEYS.backendProjects, updatedProjects)) {
      document.getElementById('backend-blueprint-status').textContent = 'Could not update your saved backend projects.';
      return;
    }
    backendPortfolioProjects = updatedProjects;
    renderBackendProjects();
    renderDevProfile();
    writeBackendLog('info', 'Removed a project from the Dev Card');
  });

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
