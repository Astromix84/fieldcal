/* data/device-settings.js */
// 기기에 보관하는 자동 분류 정보, 수동 환율, 설정 링크를 처리해요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createFieldSettings = function ({ $, app, toast, writeStored, setState }) {
    /* ── 이 기기 설정(거래처·본인 이름) ── */
    function readDeviceSettings(key) {
      try {
        const data = JSON.parse(localStorage.getItem(key) || "{}");
        if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
        return data;
      } catch (error) {
        throw new Error(
          "기기에 저장된 설정을 읽지 못했어요. 브라우저의 저장 권한과 백업 파일을 확인해 주세요.",
          { cause: error },
        );
      }
    }
    function loadPrivate() {
      return readDeviceSettings(window.FieldKeys.privateSettings);
    }
    const settingsDialog = $("settingsDialog");
    const settingsBody = settingsDialog.querySelector(".settings-body");
    const settingsConflict = "다른 곳에서 설정이 바뀌었어요. 창을 닫고 다시 열어 최신 내용을 확인해 주세요.";
    let openedSettings = {};
    function settingsValues() {
      return { clients: $("pvClients").value.trim(), names: $("pvNames").value.trim() };
    }
    const sameNames = (a, b) =>
      String(a.clients || "").trim() === String(b.clients || "").trim() &&
      String(a.names || "").trim() === String(b.names || "").trim();
    const settingsChanged = () => !sameNames(openedSettings, settingsValues());
    function settingsError(message) {
      $("pvDone").textContent = message;
      if (settingsDialog.open) settingsBody.scrollTop = settingsBody.scrollHeight;
    }
    function showDeviceSettings(settings) {
      if (settingsDialog.open && settingsChanged()) {
        if (!sameNames(settings, openedSettings)) settingsError(settingsConflict);
        return;
      }
      openedSettings = settings;
      $("pvClients").value = settings.clients || "";
      $("pvNames").value = settings.names || "";
      $("settingsSaved").hidden = !($("pvClients").value.trim() || $("pvNames").value.trim());
      $("pvDone").textContent = "";
    }
    function openSettings(event) {
      if (settingsDialog.open) return;
      $("toast").classList.remove("show");
      try {
        showDeviceSettings(loadPrivate());
      } catch (error) {
        $("pvDone").textContent = error.message;
      }
      app.ui.settings(event?.currentTarget === $("backupSettingsLink") ? "private" : "");
      settingsDialog.showModal();
      app.ui.motion.enter(settingsDialog);
      settingsBody.scrollTop = 0;
    }
    $("settingsLink").onclick = $("backupSettingsLink").onclick = openSettings;
    settingsDialog.onclose = () => {
      if (settingsDialog.open) return;
      try {
        showDeviceSettings(loadPrivate());
      } catch (error) {
        $("pvDone").textContent = error.message;
      }
    };
    $("settingsForm").oninput = () => {
      const { clients, names } = settingsValues();
      $("settingsSaved").hidden = settingsChanged() || !(clients || names);
      $("pvDone").textContent = "";
    };
    $("pvClients").onkeydown = (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        $("pvNames").focus();
      }
    };
    function saveRates(rates) {
      writeStored(window.FieldKeys.rates, rates);
      if (window.FieldCalAnnual?.state) window.FieldCalAnnual.state.fx = { ...rates };
      setState();
    }
    function savePrivate(p, announce = true) {
      const prev = loadPrivate();
      if (announce && !sameNames(prev, openedSettings)) throw Error(settingsConflict);
      const clean = {
        clients: String(p.clients || "").trim(),
        names: String(p.names || "").trim(),
        rules: p.rules && typeof p.rules === "object" ? p.rules : prev.rules || {},
      };
      writeStored(window.FieldKeys.privateSettings, clean);
      setState();
      if (announce) settingsDialog.close();
      else showDeviceSettings(clean);
      window.FieldCalAnnual?.resetRules?.();
      window.FieldCalAnnual?.invalidate?.(true);
      if (announce) toast("자동 분류 기준을 저장했어요");
    }
    $("settingsForm").onsubmit = (e) => {
      e.preventDefault();
      if (!settingsChanged()) {
        settingsDialog.close();
        return;
      }
      try {
        savePrivate(settingsValues());
      } catch (error) {
        settingsError(error.message);
      }
    };
    try {
      showDeviceSettings(loadPrivate());
    } catch (error) {
      $("pvDone").textContent = error.message;
    }
    const isSetupHash = (h) => h.startsWith("#s=") || h.startsWith("#setup=");
    const inAppBrowser = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent || "");
    function checkInAppBanner() {
      const el = $("inappWarn");
      if (!el) return;
      if (!inAppBrowser) {
        el.hidden = true;
        return;
      }
      el.hidden = false;
      el.textContent = isSetupHash(location.hash)
        ? "카카오톡 안에서 열면 설정과 기록이 홈 화면 앱으로 이어지지 않을 수 있어요. 오른쪽 아래(⋮) 또는 공유 버튼에서 'Safari / Chrome으로 열기'를 누른 뒤 홈 화면에 추가해 주세요."
        : "카카오톡 안에서는 기록이 사라질 수 있어요. 오른쪽 아래(⋮)에서 'Safari / Chrome으로 열기'로 열어 홈 화면에 추가해 주세요.";
    }
    // 설정 링크: 짧은 #s=(거래처·이름을 압축) 또는 예전의 긴 #setup=(JSON) 둘 다 받아요.
    const b64bytes = (t) => {
      const b = t.replace(/-/g, "+").replace(/_/g, "/");
      const bin = atob(b + "===".slice((b.length + 3) % 4));
      return Uint8Array.from(bin, (c) => c.charCodeAt(0));
    };
    async function readSetupHash(h) {
      if (h.startsWith("#setup=")) return JSON.parse(new TextDecoder().decode(b64bytes(h.slice(7))));
      const txt = await new Response(
        new Blob([b64bytes(h.slice(3))]).stream().pipeThrough(new DecompressionStream("deflate-raw")),
      ).text();
      const [clients = "", names = ""] = txt.split("\n");
      return { clients: clients.split(",").join(", "), names: names.split(",").join(", ") };
    }
    async function applySetupHash() {
      checkInAppBanner();
      const h = location.hash;
      if (!isSetupHash(h)) return;
      try {
        const p = await readSetupHash(h);
        try {
          savePrivate(p, false);
        } catch (error) {
          $("pvDone").textContent = error.message;
          toast(error.message);
          return;
        }
        if (!inAppBrowser) toast("링크로 받은 설정을 저장했어요");
      } catch (e) {
        toast("설정 링크를 읽지 못했어요");
      }
      // 인앱 브라우저에서는 외부 브라우저(Safari/Chrome)로 넘길 때 설정 링크가 그대로 전달되도록 해시를 남겨둬요.
      if (!inAppBrowser) {
        try {
          history.replaceState(history.state, "", location.pathname + location.search);
        } catch (e) {}
      }
    }
    const setupReady = applySetupHash();
    addEventListener("hashchange", applySetupHash);

    return {
      readDeviceSettings,
      loadPrivate,
      settingsDialog,
      settingsChanged,
      settingsError,
      showDeviceSettings,
      saveRates,
      savePrivate,
      setupReady,
    };
  };
}
