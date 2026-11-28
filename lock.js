/* Photosint.io — access gate
   Step 1: honor-system Instagram follow confirmation (cannot be verified server-side,
           since this page has no backend / Instagram API access).
   Step 2: ID/password check (client-side only — visible in source, not real security). */

(() => {
  const VALID_ID = 'RUthere';
  const VALID_PASS = 'Diablo';
  const IG_HANDLE = 'lone_crypton';
  const SESSION_KEY = 'photosint_unlocked';

  // If already unlocked this tab session, don't show the gate again.
  if (sessionStorage.getItem(SESSION_KEY) === 'true') return;

  // Hide the real app until unlocked.
  const appRoot = document.body;
  appRoot.style.visibility = 'hidden';

  const overlay = document.createElement('div');
  overlay.id = 'accessGate';
  overlay.style.cssText = `
    position:fixed; inset:0; z-index:9999; visibility:visible;
    background:#020617; color:#e2e8f0; display:flex; align-items:center; justify-content:center;
    font-family:ui-sans-serif,system-ui,sans-serif; padding:1rem;
  `;

  overlay.innerHTML = `
    <div style="width:100%; max-width:380px; background:#0f172a; border:1px solid #1e293b; border-radius:1rem; padding:2rem; box-shadow:0 20px 60px rgba(0,0,0,0.5);">
      <h1 style="font-size:1.25rem; font-weight:800; margin:0 0 .25rem; background:linear-gradient(90deg,#60a5fa,#c084fc); -webkit-background-clip:text; background-clip:text; color:transparent;">Photosint.io — Restricted</h1>
      <p style="font-size:.8rem; color:#94a3b8; margin:0 0 1.5rem;">Complete both steps to unlock the console.</p>

      <div id="gateStep1">
        <p style="font-size:.85rem; margin-bottom:.75rem;">
          Step 1 — Follow
          <a href="https://www.instagram.com/${IG_HANDLE}/" target="_blank" rel="noopener"
             style="color:#60a5fa; text-decoration:underline;">@${IG_HANDLE}</a>
          on Instagram.
        </p>
        <label style="display:flex; align-items:flex-start; gap:.5rem; font-size:.8rem; color:#cbd5e1; margin-bottom:1.25rem; cursor:pointer;">
          <input type="checkbox" id="gateFollowCheck" style="margin-top:3px;" />
          <span>I've followed @${IG_HANDLE}</span>
        </label>
      </div>

      <div id="gateStep2" style="opacity:.4; pointer-events:none; transition:opacity .2s;">
        <p style="font-size:.85rem; margin-bottom:.5rem;">Step 2 — Sign in</p>
        <input id="gateUser" type="text" placeholder="ID" autocomplete="off"
               style="width:100%; box-sizing:border-box; background:#020617; border:1px solid #334155; border-radius:.5rem; padding:.6rem .75rem; margin-bottom:.6rem; color:#e2e8f0; font-size:.85rem;" />
        <input id="gatePass" type="password" placeholder="Password" autocomplete="off"
               style="width:100%; box-sizing:border-box; background:#020617; border:1px solid #334155; border-radius:.5rem; padding:.6rem .75rem; margin-bottom:.75rem; color:#e2e8f0; font-size:.85rem;" />
        <button id="gateSubmit"
                style="width:100%; background:#7c3aed; border:none; border-radius:.5rem; padding:.65rem; color:white; font-weight:700; font-size:.8rem; letter-spacing:.03em; text-transform:uppercase; cursor:pointer;">
          Unlock
        </button>
        <p id="gateError" style="color:#f87171; font-size:.75rem; margin-top:.6rem; min-height:1em;"></p>
      </div>
    </div>
  `;

  document.documentElement.appendChild(overlay);

  const followCheck = overlay.querySelector('#gateFollowCheck');
  const step2 = overlay.querySelector('#gateStep2');
  const userInput = overlay.querySelector('#gateUser');
  const passInput = overlay.querySelector('#gatePass');
  const submitBtn = overlay.querySelector('#gateSubmit');
  const errorEl = overlay.querySelector('#gateError');

  followCheck.addEventListener('change', () => {
    const unlocked = followCheck.checked;
    step2.style.opacity = unlocked ? '1' : '.4';
    step2.style.pointerEvents = unlocked ? 'auto' : 'none';
    if (unlocked) userInput.focus();
  });

  function attemptUnlock() {
    if (!followCheck.checked) {
      errorEl.textContent = 'Please confirm the follow step first.';
      return;
    }
    if (userInput.value === VALID_ID && passInput.value === VALID_PASS) {
      sessionStorage.setItem(SESSION_KEY, 'true');
      overlay.remove();
      appRoot.style.visibility = 'visible';
    } else {
      errorEl.textContent = 'Incorrect ID or password.';
      passInput.value = '';
    }
  }

  submitBtn.addEventListener('click', attemptUnlock);
  passInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') attemptUnlock(); });
  userInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') passInput.focus(); });
})();
