/* 서울마우스 통합 로그인 — index.html · repair.html 공용
   게임사 현황(owner.html)과 같은 Supabase 프로젝트·같은 sessionStorage 키(sm-operations-auth)를 씁니다.
   - 세션 키를 owner.js 와 똑같이 두어, 같은 탭에서 owner.html 로 이동해도 로그인이 유지됩니다.
   - CSP(script-src 'self', style-src 'self')에 맞춰 인라인 스크립트·인라인 스타일 없이 동작합니다. */
import { config } from './owner-config.js';
import './supabase-2.57.4.js';

const mount = document.getElementById('sm-auth');
if (mount && window.supabase) boot(mount);

function boot(mount) {
  const variant = mount.getAttribute('data-auth-variant') === 'repair' ? 'repair' : 'site';
  const supportPhone = String(config.supportPhone || '').replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  /* owner.js 와 동일한 옵션 — 저장 키가 같아야 owner.html 과 세션이 이어집니다. */
  const client = window.supabase.createClient(config.url, config.key, {
    auth: {
      persistSession: true,
      storage: sessionStorage,
      storageKey: 'sm-operations-auth',
      detectSessionInUrl: false,
      autoRefreshToken: true,
      flowType: 'implicit'
    }
  });

  /* ── 공통 도우미 ─────────────────────────────────────────────────────── */
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function input(type, autocomplete, maxLength, placeholder, inputMode) {
    const field = document.createElement('input');
    field.type = type;
    if (autocomplete) field.autocomplete = autocomplete;
    if (maxLength) field.maxLength = maxLength;
    if (placeholder) field.placeholder = placeholder;
    if (inputMode) field.setAttribute('inputmode', inputMode);
    return field;
  }

  /* ── 헤더: 로그인 버튼 + 내 계정 메뉴 ─────────────────────────────────── */
  const wrap = el('div', 'sm-auth-wrap');
  const trigger = el('button', 'sm-auth-btn');
  trigger.type = 'button';
  trigger.id = 'sm-auth-trigger';
  trigger.setAttribute('aria-expanded', 'false');
  const triggerLabel = el('span', 'sm-auth-btn-label', '로그인');
  const caret = el('span', 'sm-auth-caret');
  caret.setAttribute('aria-hidden', 'true');
  trigger.append(triggerLabel, caret);

  const menu = el('div', 'sm-auth-menu');
  menu.id = 'sm-auth-menu';
  menu.hidden = true;
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-labelledby', 'sm-auth-trigger');
  const menuMail = el('p', 'sm-auth-menu-mail');
  const menuOwner = el('a', 'sm-auth-menu-item', '게임사 현황 바로가기');
  menuOwner.href = 'owner.html';
  menuOwner.setAttribute('role', 'menuitem');
  const menuOut = el('button', 'sm-auth-menu-item sm-auth-menu-signout', '로그아웃');
  menuOut.type = 'button';
  menuOut.setAttribute('role', 'menuitem');
  menu.append(menuMail, menuOwner, menuOut);

  wrap.append(trigger, menu);
  mount.append(wrap);

  /* ── 로그인 창 ───────────────────────────────────────────────────────── */
  const overlay = el('div', 'sm-auth-overlay');
  overlay.hidden = true;
  const dialog = el('div', 'sm-auth-dialog');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'sm-auth-title');

  const closeBtn = el('button', 'sm-auth-close', '✕');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', '로그인 창 닫기');

  const title = el('h2', 'sm-auth-title', '로그인');
  title.id = 'sm-auth-title';

  const form = el('form', 'sm-auth-form');
  form.noValidate = true;

  const emailInput = input('email', 'username', 254, 'name@example.com', 'email');
  emailInput.id = 'sm-auth-email';
  const passwordInput = input('password', 'current-password', 128);
  passwordInput.id = 'sm-auth-password';

  const emailField = el('label', 'sm-auth-field');
  emailField.htmlFor = 'sm-auth-email';
  emailField.append(el('span', 'sm-auth-field-label', '이메일'), emailInput);
  const passwordField = el('label', 'sm-auth-field');
  passwordField.htmlFor = 'sm-auth-password';
  passwordField.append(el('span', 'sm-auth-field-label', '비밀번호'), passwordInput);

  const errorBox = el('p', 'sm-auth-error');
  errorBox.id = 'sm-auth-error';
  errorBox.setAttribute('role', 'alert');
  errorBox.hidden = true;

  const submitBtn = el('button', 'sm-auth-submit', '로그인');
  submitBtn.type = 'submit';

  form.append(emailField, passwordField, errorBox, submitBtn);
  form.setAttribute('aria-describedby', 'sm-auth-error');

  const links = el('div', 'sm-auth-links');
  const signupLink = el('a', null, '회원가입');
  signupLink.href = 'owner.html#signup';
  const resetLink = el('a', null, '비밀번호 재설정');
  resetLink.href = 'owner-reset.html';
  links.append(signupLink, resetLink);

  dialog.append(
    closeBtn,
    el('p', 'sm-auth-kicker', 'SEOULMOUSE ACCOUNT'),
    title,
    el('p', 'sm-auth-lead', '게임사 현황·수리 관리와 같은 계정으로 로그인합니다.'),
    form,
    links,
    el('p', 'sm-auth-note', '창을 닫으면 로그인이 종료됩니다. 공용 PC에서는 이용 후 로그아웃하세요.')
  );
  overlay.append(dialog);
  document.body.append(overlay);

  /* ── 알림 줄 ─────────────────────────────────────────────────────────── */
  const toast = el('p', 'sm-auth-toast');
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.hidden = true;
  document.body.append(toast);
  let toastTimer = 0;
  function showToast(text) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.hidden = true;
    }, 4200);
  }

  /* ── 상태 ────────────────────────────────────────────────────────────── */
  let signedIn = false;
  let lastFocus = null;

  function setError(text) {
    if (!text) {
      errorBox.textContent = '';
      errorBox.hidden = true;
      emailInput.removeAttribute('aria-invalid');
      passwordInput.removeAttribute('aria-invalid');
      return;
    }
    errorBox.textContent = text;
    errorBox.hidden = false;
  }

  function openModal() {
    if (!overlay.hidden) return;
    lastFocus = document.activeElement;
    setError('');
    overlay.hidden = false;
    document.body.classList.add('sm-auth-open');
    trigger.setAttribute('aria-expanded', 'true');
    window.setTimeout(function () {
      emailInput.focus();
      if (emailInput.value) passwordInput.focus();
    }, 40);
  }

  function closeModal() {
    if (overlay.hidden) return;
    overlay.hidden = true;
    document.body.classList.remove('sm-auth-open');
    trigger.setAttribute('aria-expanded', String(!menu.hidden));
    passwordInput.value = '';
    setError('');
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    lastFocus = null;
  }

  function openMenu() {
    menu.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
  }
  function closeMenu() {
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  }

  function render(session) {
    const user = session && session.user ? session.user : null;
    const email = user && user.email ? user.email : '';
    signedIn = Boolean(user);
    wrap.classList.toggle('is-signed-in', signedIn);
    if (signedIn) {
      closeMenu();
      trigger.classList.add('sm-auth-btn-account');
      trigger.setAttribute('aria-haspopup', 'menu');
      trigger.setAttribute('aria-controls', 'sm-auth-menu');
      trigger.setAttribute('aria-expanded', 'false');
      trigger.setAttribute('title', variant === 'repair' ? '내 계정 · ' + email : '내 계정 · ' + email);
      trigger.setAttribute('aria-label', '내 계정, ' + email);
      triggerLabel.textContent = variant === 'repair' ? email : '내 계정';
      menuMail.textContent = email;
    } else {
      closeMenu();
      menu.hidden = true;
      trigger.classList.remove('sm-auth-btn-account');
      trigger.setAttribute('aria-haspopup', 'dialog');
      trigger.removeAttribute('aria-controls');
      trigger.setAttribute('aria-expanded', 'false');
      trigger.removeAttribute('title');
      trigger.setAttribute('aria-label', '로그인');
      triggerLabel.textContent = '로그인';
      menuMail.textContent = '';
    }
  }

  /* ── 이벤트 ──────────────────────────────────────────────────────────── */
  trigger.addEventListener('click', function () {
    if (signedIn) {
      if (menu.hidden) openMenu();
      else closeMenu();
      return;
    }
    openModal();
  });

  closeBtn.addEventListener('click', closeModal);

  overlay.addEventListener('click', function (event) {
    if (event.target === overlay) closeModal();
  });

  document.addEventListener('click', function (event) {
    if (menu.hidden) return;
    if (menu.contains(event.target) || trigger.contains(event.target)) return;
    closeMenu();
  });

  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    if (!overlay.hidden) {
      closeModal();
      return;
    }
    if (!menu.hidden) {
      closeMenu();
      trigger.focus();
    }
  });

  dialog.addEventListener('keydown', function (event) {
    if (event.key !== 'Tab') return;
    const items = Array.prototype.filter.call(dialog.querySelectorAll('button, a[href], input'), function (node) {
      return node.offsetParent !== null && !node.disabled;
    });
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  menuOut.addEventListener('click', async function () {
    closeMenu();
    menuOut.disabled = true;
    try {
      await client.auth.signOut({ scope: 'local' });
    } catch (error) {
      /* 서버 응답이 없어도 화면의 세션은 지웁니다. */
      try { sessionStorage.removeItem('sm-operations-auth'); } catch (ignored) {}
    } finally {
      menuOut.disabled = false;
    }
    render(null);
    showToast('로그아웃했습니다.');
  });

  function loginText(error) {
    const code = String((error && error.code) || '');
    const text = String((error && error.message) || '');
    const status = Number((error && error.status) || 0);
    if (code === 'email_not_confirmed' || /email.*not.*confirm/i.test(text)) {
      return '이메일 인증이 아직 끝나지 않은 계정입니다. 가입할 때 받은 메일함(스팸함 포함)의 인증 링크를 누른 뒤 다시 로그인해 주세요.';
    }
    if (code === 'invalid_credentials') return '이메일 또는 비밀번호가 맞지 않습니다. 비밀번호를 잊으셨다면 아래 비밀번호 재설정을 이용해 주세요.';
    if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || status === 429) return '로그인 시도가 너무 많습니다. 1분 정도 기다린 뒤 다시 시도해 주세요.';
    if (code === 'user_banned') return '이용이 정지된 계정입니다. 서울마우스 ' + supportPhone + '로 문의해 주세요.';
    if (code === 'email_provider_disabled' || code === 'provider_disabled' || code === 'signup_disabled') return '지금은 이메일 로그인을 쓸 수 없습니다. 서울마우스 ' + supportPhone + '로 문의해 주세요.';
    if (code === 'weak_password') return '비밀번호가 너무 단순합니다. 비밀번호 재설정에서 12자 이상으로 다시 정해 주세요.';
    if (status >= 500) return '서버가 잠시 응답하지 않습니다. 잠시 후 다시 시도해 주세요.';
    if (!navigator.onLine) return '인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
    return '로그인하지 못했습니다. 잠시 후 다시 시도하거나 서울마우스 ' + supportPhone + '로 문의해 주세요.';
  }

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (submitBtn.disabled) return;
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    setError('');
    if (!email) {
      emailInput.setAttribute('aria-invalid', 'true');
      setError('이메일을 입력해 주세요.');
      emailInput.focus();
      return;
    }
    if (!emailPattern.test(email)) {
      emailInput.setAttribute('aria-invalid', 'true');
      setError('이메일 형식이 올바르지 않습니다.');
      emailInput.focus();
      return;
    }
    if (!password) {
      passwordInput.setAttribute('aria-invalid', 'true');
      setError('비밀번호를 입력해 주세요.');
      passwordInput.focus();
      return;
    }
    submitBtn.disabled = true;
    submitBtn.textContent = '로그인 중…';
    submitBtn.setAttribute('aria-busy', 'true');
    try {
      const result = await client.auth.signInWithPassword({ email: email, password: password });
      if (result.error) {
        setError(loginText(result.error));
        return;
      }
      passwordInput.value = '';
      closeModal();
      const session = result.data ? result.data.session : null;
      render(session || { user: result.data ? result.data.user : null });
      showToast(email + ' 계정으로 로그인했습니다.');
    } catch (error) {
      setError('서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = '로그인';
      submitBtn.removeAttribute('aria-busy');
    }
  });

  client.auth.onAuthStateChange(function (event, session) {
    render(session);
    if (event === 'SIGNED_IN' && !overlay.hidden) closeModal();
  });

  function refresh() {
    client.auth.getSession().then(function (result) {
      render(result && result.data ? result.data.session : null);
    }).catch(function () {
      render(null);
    });
  }

  refresh();
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) refresh();
  });
}
