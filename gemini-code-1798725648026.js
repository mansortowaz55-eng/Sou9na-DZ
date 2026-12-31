(() => {
  const LOCK_KEY = "sou9na_admin_lock_v1";
  const CHAT_KEYS_STORAGE = "sou9na_chat_keys_v1";
  const LOCK_DURATION_MS = 10 * 60 * 1000;
  const MAX_FAILS = 5;

  function getLockState() {
    try {
      const raw = JSON.parse(localStorage.getItem(LOCK_KEY) || "null");
      if (!raw) return { fails: 0, lockedUntil: 0 };
      if (raw.lockedUntil && Date.now() >= raw.lockedUntil) {
        const clean = { fails: 0, lockedUntil: 0 };
        localStorage.setItem(LOCK_KEY, JSON.stringify(clean));
        return clean;
      }
      return raw;
    } catch (_) {
      return { fails: 0, lockedUntil: 0 };
    }
  }

  function setLockState(st) {
    localStorage.setItem(LOCK_KEY, JSON.stringify(st));
  }

  function bindAdminLock({ formId, pinInputId, errorId, onSuccessVerify }) {
    const form = document.getElementById(formId);
    const pinInput = document.getElementById(pinInputId);
    const errEl = document.getElementById(errorId);
    if (!form || !pinInput) return;

    const submitBtn = form.querySelector("button[type='submit']");
    let timer = null;

    const syncUI = () => {
      const st = getLockState();
      const rem = (st.lockedUntil || 0) - Date.now();
      if (rem > 0) {
        pinInput.disabled = true;
        if (submitBtn) submitBtn.disabled = true;
        const mins = Math.floor(rem / 60000);
        const secs = Math.floor((rem % 60000) / 1000);
        if (errEl) {
          errEl.textContent = `تم قفل الدخول لمدة 10 دقائق. المتبقي: ${mins}:${String(secs).padStart(2, "0")}`;
        }
        if (!timer) timer = setInterval(syncUI, 1000);
      } else {
        pinInput.disabled = false;
        if (submitBtn) submitBtn.disabled = false;
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
      }
    };

    syncUI();

    form.addEventListener("submit", async (e) => {
      const st = getLockState();
      if (st.lockedUntil && Date.now() < st.lockedUntil) {
        e.preventDefault();
        e.stopImmediatePropagation();
        syncUI();
        return;
      }

      if (typeof onSuccessVerify !== "function") return;
      e.preventDefault();
      e.stopImmediatePropagation();

      const ok = await onSuccessVerify(pinInput.value);
      if (ok) {
        setLockState({ fails: 0, lockedUntil: 0 });
        if (errEl) errEl.textContent = "";
        form.dispatchEvent(new CustomEvent("sou9na:auth-ok"));
      } else {
        const fails = (st.fails || 0) + 1;
        if (fails >= MAX_FAILS) {
          setLockState({ fails: 0, lockedUntil: Date.now() + LOCK_DURATION_MS });
          syncUI();
        } else {
          setLockState({ fails, lockedUntil: 0 });
          if (errEl) errEl.textContent = `كلمة المرور غير صحيحة (${fails}/${MAX_FAILS}).`;
        }
      }
    }, true);
  }

  async function getOrCreateThreadKey(peer) {
    const store = JSON.parse(localStorage.getItem(CHAT_KEYS_STORAGE) || "{}");
    if (!store[peer]) {
      const raw = crypto.getRandomValues(new Uint8Array(32));
      store[peer] = btoa(String.fromCharCode(...raw));
      localStorage.setItem(CHAT_KEYS_STORAGE, JSON.stringify(store));
    }
    const bytes = Uint8Array.from(atob(store[peer]), (c) => c.charCodeAt(0));
    return crypto.subtle.importKey("raw", bytes, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
  }

  async function encryptMessage(peer, plainText) {
    const key = await getOrCreateThreadKey(peer);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const cipher = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new TextEncoder().encode(String(plainText ?? ""))
    );
    return {
      v: 1,
      alg: "AES-GCM",
      iv: btoa(String.fromCharCode(...iv)),
      ct: btoa(String.fromCharCode(...new Uint8Array(cipher)))
    };
  }

  async function decryptMessage(peer, payload) {
    if (!payload || typeof payload === "string") return String(payload || "");
    try {
      const key = await getOrCreateThreadKey(peer);
      const iv = Uint8Array.from(atob(payload.iv), (c) => c.charCodeAt(0));
      const ct = Uint8Array.from(atob(payload.ct), (c) => c.charCodeAt(0));
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
      return new TextDecoder().decode(plain);
    } catch (_) {
      return "[رسالة مشفرة]";
    }
  }

  window.Sou9naSecurity = { bindAdminLock, encryptMessage, decryptMessage };
})();