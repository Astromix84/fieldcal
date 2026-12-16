/* data/drafts.js */
// The active editor keeps the old per-tab keys. Parked drafts have separate IDs.
// A draft is removed only after its replacement was written or the user discarded it.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createFieldDrafts = function ({
    $,
    S,
    app,
    uid,
    toast,
    dirty,
    editingOriginal,
    syncLocalRecords,
    extraFields,
    restoreForm,
  }) {
    const prefix = window.FieldKeys.draftPrefix,
      lockPrefix = window.FieldKeys.tabLockPrefix,
      windowKey = window.FieldKeys.tab;
    const forms = { stays: $("fStay"), pays: $("fPay") },
      cols = Object.keys(forms);
    const title = (col) => (col === "stays" ? "일정" : "지출");
    const pending = new Map(),
      box = $("resumeDraft");
    let tab = uid(),
      started = false,
      refreshId = 0,
      failed = false,
      limited = false;
    try {
      tab = sessionStorage.getItem(windowKey) || tab;
      sessionStorage.setItem(windowKey, tab);
    } catch {}
    const slot = (col) => prefix + col + "." + tab;
    const read = (key, session = false) => {
      try {
        return (session ? sessionStorage : localStorage).getItem(key);
      } catch {
        return null;
      }
    };
    function parse(raw, col) {
      try {
        const d = JSON.parse(raw);
        if (
          !Array.isArray(d?.fields) ||
          !d.fields.length ||
          !d.fields.every(
            (f) =>
              Array.isArray(f) &&
              typeof f[0] === "string" &&
              typeof f[1] === "string" &&
              typeof f[2] === "string",
          )
        )
          return null;
        if (!d.fields.some((f) => f[0] === (col === "stays" ? "s1" : "p1"))) return null;
        if (col === "pays" && d.photos !== undefined && !window.FieldPhotoStore.validRefs(d.photos))
          return null;
        if (col === "stays") {
          const days = d.fields.find((f) => f[0] === "stayDays")?.[2];
          const byDay = days ? JSON.parse(days) : {};
          if (!byDay || typeof byDay !== "object" || Array.isArray(byDay)) return null;
        }
        return d;
      } catch {
        return null;
      }
    }
    function capture(col) {
      const fields = Array.from(forms[col].elements)
        .filter((el) => el.tagName !== "BUTTON" && el.type !== "file" && (el.name || el.id))
        .map((el) => [el.id, el.name, el.value, el.checked]);
      return { fields, orig: editingOriginal[col], at: Date.now(), ...extraFields(col) };
    }
    function warn() {
      if (!failed) toast("초안을 보관하지 못했어요. 창을 닫기 전에 기록을 저장해 주세요.");
      failed = true;
      return false;
    }
    function detach(item) {
      pending.delete(item.key);
      item.row.remove();
    }
    function readDraft(key, col) {
      const local = read(key);
      if (key !== slot(col)) return local;
      const session = read(prefix + col, true);
      if (!session || local === session) return local;
      if (!local) return session;
      const copy = parse(session, col);
      return copy?.sessionOnly || !parse(local, col) ? session : local;
    }
    function current(item) {
      return readDraft(item.key, item.col) === item.raw;
    }
    function erase(item) {
      if (!current(item)) return;
      if (item.key === slot(item.col)) sessionStorage.removeItem(prefix + item.col);
      localStorage.removeItem(item.key);
    }
    function persist(col, data) {
      const key = slot(col),
        other = pending.get(key),
        text = JSON.stringify(data);
      if (other) {
        // Do not overwrite the previous tab slot until its parked copy exists.
        const parked = prefix + col + "." + uid(),
          copy = JSON.stringify({ ...other.data, closed: true });
        localStorage.setItem(parked, copy);
        try {
          localStorage.setItem(key, text);
        } catch (error) {
          localStorage.removeItem(parked);
          throw error;
        }
        pending.delete(key);
        Object.assign(other, { key: parked, raw: copy });
        other.row.dataset.key = parked;
        pending.set(parked, other);
      } else {
        try {
          localStorage.setItem(key, text);
        } catch {
          const session = JSON.stringify({ ...data, sessionOnly: true });
          sessionStorage.setItem(prefix + col, session);
          if (!limited) toast("이 탭에만 초안을 보관했어요. 창을 닫기 전에 저장해 주세요.");
          limited = true;
          return session;
        }
      }
      // The device copy is authoritative. A full session cache need not prevent a save.
      try {
        sessionStorage.setItem(prefix + col, text);
      } catch {
        try {
          sessionStorage.removeItem(prefix + col);
        } catch {}
      }
      return text;
    }
    function snapshotDrafts(closed = false) {
      let ok = true;
      for (const col of dirty) {
        try {
          persist(col, { ...capture(col), closed });
        } catch {
          ok = false;
        }
      }
      if (!ok) return warn();
      failed = false;
      return true;
    }
    function finishInput(col) {
      // When another tab removes an open record, blur before resetting its editor.
      // Otherwise the next tap can fire "change" on the already empty field.
      const field = document.activeElement;
      if (field?.form === forms[col] && field.matches("input,textarea,select")) field.blur();
    }
    function clearDraftData(col) {
      finishInput(col);
      if (!dirty.delete(col)) return;
      // An earlier parked record may still occupy this slot if the browser ran out of space.
      if (!pending.has(slot(col))) {
        try {
          sessionStorage.removeItem(prefix + col);
        } catch {}
        try {
          localStorage.removeItem(slot(col));
        } catch {
          warn();
        }
      }
      queueMicrotask(() => {
        app.ui.syncDrafts();
        offerDrafts();
      });
    }
    function leaveDraft(col) {
      if (!dirty.has(col)) return true;
      if (!confirm(col === "stays" ? "작성 중인 일정을 비울까요?" : "작성 중인 지출 기록을 비울까요?"))
        return false;
      clearDraftData(col);
      return true;
    }
    function parkDraft(col) {
      finishInput(col);
      if (!dirty.has(col)) return true;
      const d = capture(col);
      let raw;
      try {
        raw = persist(col, d);
      } catch {
        return warn();
      }
      dirty.delete(col);
      add(col, slot(col), d, raw);
      sync();
      return true;
    }
    function sync() {
      for (const col of cols) {
        const items = [...pending.values()].filter((x) => x.col === col);
        for (const item of items) {
          const { row } = item;
          const date = row.dataset.date;
          const year =
            date && date.slice(0, 4) !== String(new Date().getFullYear()) ? date.slice(0, 4) + "/" : "";
          const when = date ? year + Number(date.slice(5, 7)) + "/" + Number(date.slice(8)) : "";
          const label =
            items.length > 1 ? [when, row.dataset.subject || title(col)].filter(Boolean).join(" ") : title(col);
          row.classList.toggle("draft-option", items.length > 1);
          row.querySelector("[data-resume]").textContent = label + " 이어 쓰기";
          row.querySelector("[data-discard]").setAttribute("aria-label", label + " 초안 버리기");
        }
      }
      app.ui.syncDrafts();
    }
    function add(col, key, data, raw) {
      if (pending.has(key)) return;
      const row = document.createElement("div");
      row.dataset.draft = col;
      row.dataset.key = key;
      const val = (id) => data.fields.find((f) => f[0] === id)?.[2] || "";
      const date = val(col === "stays" ? "s1" : "p1");
      if (window.FieldRecordValues.validDate(date)) row.dataset.date = date;
      row.dataset.subject =
        col === "stays"
          ? val("site").trim() || "일정"
          : app.ui.draftSubject(val) + (data.photos?.length ? " · 사진 " + data.photos.length + "장" : "");
      row.innerHTML =
        '<button type="button" data-resume></button><button type="button" data-discard>초안 버리기</button>';
      const item = { col, key, data, raw, row };
      row.onclick = (e) => {
        if (!e.target.closest("button")) return;
        if (!current(item)) {
          toast("다른 창에서 이 초안이 바뀌었어요.");
          detach(item);
          sync();
          offerDrafts();
          return;
        }
        try {
          if (e.target.closest("[data-discard]")) {
            const what = row.dataset.subject || title(col);
            if (
              !confirm(
                [row.dataset.date, what].filter(Boolean).join(" ") +
                  " 초안을 버릴까요? 저장한 기록은 그대로예요.",
              )
            )
              return;
            window.FieldUsage.note("draft_drop");
            erase(item);
            detach(item);
            sync();
            return;
          }
          syncLocalRecords();
          let restored = data;
          if (data.orig && !S[col].some((o) => JSON.stringify(o) === JSON.stringify(data.orig))) {
            const changed = S[col].some((o) => o.id === data.orig.id);
            if (
              !confirm(
                "원래 기록이 " +
                  (changed ? "수정" : "삭제") +
                  "됐어요. 초안을 새 " +
                  (col === "pays" ? "지출" : "일정") +
                  "로 열까요? 저장하기 전까지 원본은 그대로예요.",
              )
            )
              return;
            restored = { ...data, orig: null, mode: "" };
          }
          if (!parkDraft(col) || !restoreForm(col, restored)) return;
          detach(item);
          dirty.add(col);
          if (snapshotDrafts() && item.key !== slot(col)) erase(item);
          sync();
        } catch (error) {
          toast(error.message || "초안을 열지 못했어요.");
        }
      };
      pending.set(key, item);
      box.append(row);
    }
    function listKeys() {
      try {
        return Object.keys(localStorage).filter((key) => key.startsWith(prefix));
      } catch {
        return [];
      }
    }
    async function offerDrafts() {
      const turn = ++refreshId;
      let live;
      if (navigator.locks?.query) {
        try {
          const { held } = await navigator.locks.query();
          live = new Set(
            held
              .map((l) => l.name)
              .filter((n) => n.startsWith(lockPrefix))
              .map((n) => n.slice(lockPrefix.length)),
          );
          if (turn !== refreshId) return;
          if (!started) {
            // A duplicate tab inherits sessionStorage. It must not write to its opener's slot.
            if (live.has(tab) && !dirty.size) {
              tab = uid();
              try {
                sessionStorage.setItem(windowKey, tab);
                for (const col of cols) sessionStorage.removeItem(prefix + col);
              } catch {}
            }
            navigator.locks.request(lockPrefix + tab, () => new Promise(() => {})).catch(() => {});
          }
        } catch {}
      }
      if (turn !== refreshId) return;
      if (!started && live?.size) setTimeout(() => offerDrafts(), 900);
      started = true;
      const keys = listKeys();
      for (const item of [...pending.values()]) if (!current(item)) detach(item);
      for (const col of cols) {
        const own = slot(col),
          candidates = [];
        for (const key of new Set([own, ...keys.filter((k) => k.startsWith(prefix + col + "."))])) {
          if (pending.has(key) || (key === own && dirty.has(col))) continue;
          const raw = readDraft(key, col);
          if (!raw) continue;
          const data = parse(raw, col);
          if (!data) continue;
          if (key !== own && (live ? live.has(key.split(".").at(-1)) : !data.closed)) continue;
          candidates.push({ key, raw, data });
        }
        candidates.sort(
          (a, b) => Number(b.key === own) - Number(a.key === own) || (b.data.at || 0) - (a.data.at || 0),
        );
        for (const { key, raw, data } of candidates) add(col, key, data, raw);
      }
      sync();
    }
    function rememberEntry(col) {
      dirty.add(col);
      queueMicrotask(() => {
        snapshotDrafts();
        app.ui.syncDrafts();
      });
    }
    function bind() {
      for (const [col, form] of Object.entries(forms)) {
        const remember = () => rememberEntry(col);
        form.addEventListener("input", remember);
        form.addEventListener("change", remember);
        form.addEventListener("click", (e) => {
          if (e.target.closest("[data-dur],[data-pday],[data-pay-cat],[data-preset]")) remember();
        });
      }
      addEventListener("pagehide", (event) => snapshotDrafts(!event.persisted));
      addEventListener("pageshow", (event) => {
        if (event.persisted) offerDrafts();
      });
      addEventListener("storage", (e) => {
        if (e.storageArea === localStorage && (!e.key || e.key.startsWith(prefix))) offerDrafts();
      });
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) offerDrafts();
      });
    }
    return { parkDraft, leaveDraft, clearDraftData, snapshotDrafts, offerDrafts, rememberEntry, bind };
  };
}
