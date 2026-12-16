/* data/record-store.js */
// 기기 기록을 읽고 쓰는 경로와 창 간 쓰기 순서를 한곳에서 관리해요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createFieldStore = function ({
    $,
    S,
    toast,
    showTab,
    render,
    closeDeletedEditors,
    renderLastSend,
    checkSendReminder,
  }) {
    const { validDate } = window.FieldRecordValues;
    const KEY = window.FieldKeys.records;
    const pendingIds = { stays: new Set(), pays: new Set() };
    let deviceIssue = "",
      syncIssue = "",
      recordIssue = "";
    let lastRecordText;
    function validRecords(data) {
      if (!Array.isArray(data?.stays) || !Array.isArray(data?.pays)) return false;
      const unique = (rows) => {
        const ids = rows.map((r) => r?.id).filter((id) => id != null);
        return ids.length === new Set(ids).size;
      };
      if (!unique(data.stays) || !unique(data.pays)) return false;
      for (const row of data.stays) {
        if (!validDate(row?.start) || !validDate(row?.end) || row.start > row.end) return false;
      }
      const keys = new Set();
      for (const row of data.pays) {
        if (
          !validDate(row?.date) ||
          !["number", "string"].includes(typeof row.amount) ||
          !Number.isFinite(Number(row.amount)) ||
          Number(row.amount) <= 0
        )
          return false;
        if (row.photos !== undefined && !window.FieldPhotoStore.validRefs(row.photos)) return false;
        if (row.txKey) {
          if (keys.has(row.txKey)) return false;
          keys.add(row.txKey);
        }
      }
      return true;
    }
    function readLocalRecords() {
      try {
        const text = localStorage.getItem(KEY) || "";
        if (text === lastRecordText && !recordIssue) return null;
        const data = text ? JSON.parse(text) : { stays: [], pays: [] };
        if (!validRecords(data)) throw new Error("record structure");
        recordIssue = "";
        return { stays: data.stays, pays: data.pays, text };
      } catch (error) {
        recordIssue =
          "기기 기록을 읽지 못했어요. 원본 보호를 위해 저장을 중단했어요. 기존 백업과 브라우저 저장 권한을 확인해 주세요.";
        setState();
        throw new Error(recordIssue, { cause: error });
      }
    }
    function syncLocalRecords() {
      if (S.mode !== "local") return false;
      const data = readLocalRecords();
      if (!data) return false;
      S.stays = data.stays;
      S.pays = data.pays;
      lastRecordText = data.text;
      closeDeletedEditors();
      render();
      checkSendReminder(false);
      window.FieldCalAnnual?.invalidate?.(true);
      return true;
    }
    // IndexedDB's exclusive read/write transaction also serializes tabs on browsers without Web Locks.
    let lockDatabase;
    async function withLatestRecords(action) {
      if (S.mode !== "local") return action();
      const run = () => {
        syncLocalRecords();
        return action();
      };
      if (navigator.locks) return navigator.locks.request(KEY, run);
      if (!lockDatabase) {
        lockDatabase = new Promise((resolve, reject) => {
          const open = indexedDB.open(window.FieldKeys.recordLock, 1);
          open.onupgradeneeded = () => open.result.createObjectStore("writes");
          open.onsuccess = () => resolve(open.result);
          open.onerror = () => reject(open.error);
        }).catch((error) => {
          lockDatabase = null;
          throw error;
        });
      }
      const db = await lockDatabase;
      return new Promise((resolve, reject) => {
        const tx = db.transaction("writes", "readwrite"),
          store = tx.objectStore("writes");
        let started = false,
          finished = false,
          value,
          failure;
        tx.oncomplete = () => (failure ? reject(failure) : resolve(value));
        tx.onabort = () => reject(tx.error || new Error("기기 저장을 다시 시도해 주세요."));
        function hold() {
          if (finished) return;
          store.get(KEY).onsuccess = () => {
            if (!started) {
              started = true;
              Promise.resolve()
                .then(run)
                .then(
                  (result) => {
                    value = result;
                  },
                  (error) => {
                    failure = error;
                  },
                )
                .finally(() => {
                  finished = true;
                });
            }
            hold();
          };
        }
        hold();
      });
    }
    function writeStored(key, value) {
      const text = JSON.stringify(value);
      try {
        localStorage.setItem(key, text);
        deviceIssue = "";
      } catch (error) {
        deviceIssue = "기기에 저장하지 못했어요. 저장 공간과 브라우저의 저장 권한을 확인해 주세요.";
        setState();
        throw new Error(deviceIssue, { cause: error });
      }
      return text;
    }
    function saveLocal(stays = S.stays, pays = S.pays) {
      // A remote snapshot must also preserve a damaged local original.
      if (S.mode === "db") readLocalRecords();
      if (!validRecords({ stays, pays }))
        throw Error("기록의 날짜, 금액이나 중복 여부를 확인해 주세요. 기기 기록은 그대로예요.");
      lastRecordText = writeStored(KEY, { stays, pays });
      window.FieldFamily?.recordsChanged();
    }
    let storageProtected = false,
      protectionRequested = false;
    async function checkStorageProtection(request = false) {
      if (storageProtected || (request && protectionRequested)) return;
      if (request) protectionRequested = true;
      try {
        const storage = navigator.storage;
        if (!storage) return;
        const granted = (await storage.persisted?.()) || (request && (await storage.persist?.()));
        if (granted) {
          storageProtected = true;
          setState();
        }
      } catch {
        /* Storage permissions are optional; saving records is independent. */
      }
    }
    function setState() {
      const n = S.stays.length + S.pays.length,
        el = $("state"),
        issue = [recordIssue, deviceIssue, syncIssue].filter(Boolean).join(" ");
      el.classList.toggle("is-db", S.mode === "db");
      el.classList.toggle("has-issue", Boolean(issue));
      el.hidden = !issue;
      if (issue) el.textContent = issue;
      else
        el.innerHTML =
          S.mode === "db"
            ? `<i class="dot" aria-hidden="true"></i><b>자동 동기화</b> · ${n}건`
            : `<i class="dot" aria-hidden="true"></i><b>기기에 저장</b> ${n}건`;
      $("downloadOriginal").hidden = !recordIssue;
      $("storageHint").textContent = recordIssue
        ? "기기 데이터를 지우기 전에 원본을 받아 두세요. 손상된 부분도 그대로 담는 복구용 파일이에요."
        : storageProtected
          ? "기록 자동 삭제 방지가 켜져 있어요. 기기를 바꾸기 전에는 전체 백업 파일을 받아 두세요."
          : "브라우저 데이터를 지우거나 기기를 바꾸기 전에 전체 백업 파일을 받아 두세요.";
    }
    $("state").onclick = () => {
      renderLastSend();
      $("storageTitle").textContent = S.mode === "db" ? "동기화한 기록" : "이 기기에 저장한 기록";
      $("recordCount").textContent = recordIssue
        ? "기기 기록을 읽지 못해 건수를 확인할 수 없어요."
        : "일정 " +
          S.stays.length +
          "건 + 지출·통장 거래 " +
          S.pays.length +
          "건 = 총 " +
          (S.stays.length + S.pays.length) +
          "건";
      $("backupCount").textContent = $("fullStatus").textContent;
      $("storageInfo").returnValue = "";
      $("storageInfo").showModal();
    };
    $("storageInfo").onclose = () => {
      if ($("storageInfo").returnValue === "backup") showTab("send");
    };

    async function changeRecord(col, id, obj, opts) {
      if (S.mode === "local" && !opts?.locked) {
        return withLatestRecords(() => changeRecord(col, id, obj, { ...opts, locked: true }));
      }
      if (pendingIds[col].has(id)) throw new Error("이 기록을 저장하는 중이에요. 잠시 뒤 다시 시도해 주세요.");
      if (opts?.afterDelete !== undefined && opts.afterDelete !== lastRecordText)
        throw Error("삭제 후 기록이 바뀌었어요. 현재 기록을 보호하기 위해 되돌리지 않았어요.");
      const current = S[col].find((row) => row.id === id);
      if (opts?.expected && !current)
        throw new Error("이미 삭제된 기록이에요. 새로 적으려면 다시 저장해 주세요.");
      if (
        (opts?.expected && JSON.stringify(opts.expected) !== JSON.stringify(current)) ||
        (opts?.expectNew && current)
      ) {
        throw new Error("다른 작업에서 기록을 변경했어요. 최신 기록을 다시 열어 주세요.");
      }
      if (col === "pays" && obj?.txKey && S.pays.some((row) => row.id !== id && row.txKey === obj.txKey)) {
        throw new Error("이미 분류된 거래가 있어요. 새 목록을 확인해 주세요.");
      }
      const db = S.mode === "db" ? S.db : null;
      pendingIds[col].add(id);
      try {
        if (db) {
          try {
            const doc = db.collection(col).doc(id);
            if (obj) await doc.set(obj);
            else await doc.delete();
            syncIssue = "";
          } catch (error) {
            syncIssue = "서버에 변경을 저장하지 못했어요. 연결 상태를 확인한 뒤 다시 시도해 주세요.";
            setState();
            throw new Error(syncIssue, { cause: error });
          }
        }
        const next = S[col].slice(),
          index = next.findIndex((row) => row.id === id);
        if (obj) {
          if (index < 0) next.push(obj);
          else next[index] = obj;
        } else if (index >= 0) next.splice(index, 1);
        try {
          saveLocal(col === "stays" ? next : S.stays, col === "pays" ? next : S.pays);
          if (obj) checkStorageProtection(true);
        } catch (error) {
          if (!db) throw error;
          deviceIssue =
            "서버에 저장했어요. 이 기기의 오프라인 사본을 갱신하려면 저장 공간과 권한을 확인해 주세요.";
        }
        const wasEmpty = !S.stays.length && !S.pays.length;
        S[col] = next;
        if (!opts?.deferRender) render();
        if (wasEmpty || (!S.stays.length && !S.pays.length)) checkSendReminder(false);
        if (!opts?.keepAnnual) window.FieldCalAnnual?.invalidate?.();
        return lastRecordText;
      } finally {
        pendingIds[col].delete(id);
      }
    }
    function put(col, obj, opts) {
      return changeRecord(col, obj.id, obj, opts);
    }
    function saveReviewPays(records, isCurrent) {
      return withLatestRecords(async () => {
        const keys = new Set(S.pays.map((m) => m.txKey).filter(Boolean)),
          ids = new Set(S.pays.map((m) => m.id));
        for (const m of records) {
          if (!m.txKey || keys.has(m.txKey) || ids.has(m.id))
            throw new Error("이미 분류된 거래가 있어요. 새 목록을 확인해 주세요.");
          keys.add(m.txKey);
          ids.add(m.id);
        }
        if (!isCurrent()) return;
        if (S.mode === "db") {
          try {
            for (const m of records) {
              if (!isCurrent()) break;
              await put("pays", m, { keepAnnual: true, deferRender: true, expectNew: true });
            }
          } finally {
            render();
          }
          return;
        }
        const wasEmpty = !S.stays.length && !S.pays.length;
        const next = S.pays.concat(records);
        saveLocal(S.stays, next);
        S.pays = next;
        checkStorageProtection(true);
        render();
        if (wasEmpty) checkSendReminder(false);
      });
    }
    async function del(col, id, opts) {
      const snapshot = await changeRecord(col, id, null, opts);
      closeDeletedEditors();
      if (!opts?.quiet) toast("삭제했어요");
      return snapshot;
    }
    function toLocal() {
      S.mode = "local";
      syncIssue = "서버 동기화가 중단됐어요. ‘백업·복원’에서 기록을 백업해 주세요.";
      setState();
    }
    async function connect() {
      const use = window.claude && window.claude.use;
      if (!use) return;
      const [db, user, dl] = await Promise.all(
        [use("db"), use("user"), use("downloads")].map((p) => p.catch(() => null)),
      );
      if (dl) S.dl = dl;
      if (!db) return;
      const can = user ? await user.can("data.write").catch(() => null) : null;
      if (can === false) return;
      S.db = db;
      const got = { stays: null, pays: null };
      const timer = setTimeout(() => {
        if (S.mode !== "db")
          $("state").innerHTML = '<i class="dot" aria-hidden="true"></i><b>기기 저장</b> · 연결 대기 중';
      }, 10000);
      for (const col of ["stays", "pays"]) {
        db.collection(col).onSnapshot(
          (snap) => {
            if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
            clearTimeout(timer);
            const remote = snap.docs.map((d) => d.data());
            let next = remote;
            const firstSnapshot = got[col] === null;
            if (firstSnapshot) {
              const local = col === "stays" ? S.stays : S.pays,
                ids = new Set(remote.map((x) => x.id));
              const only = local.filter((x) => !ids.has(x.id));
              got[col] = true;
              S.mode = "db";
              for (const o of only) db.collection(col).doc(o.id).set(o).catch(toLocal);
              next = remote.concat(only);
            }
            const pending = pendingIds[col];
            if (pending.size)
              next = next
                .filter((row) => !pending.has(row.id))
                .concat(S[col].filter((row) => pending.has(row.id)));
            const old = new Map(S[col].map((o) => [o.id, o]));
            const unchanged =
              next.length === old.size &&
              next.every((o) => {
                const prev = old.get(o.id);
                return (
                  prev &&
                  Object.keys(prev).length === Object.keys(o).length &&
                  Object.keys(o).every((k) => prev[k] === o[k])
                );
              });
            if (unchanged) {
              setState();
              return;
            }
            S[col] = next;
            closeDeletedEditors();
            try {
              saveLocal();
            } catch {
              deviceIssue =
                "서버 기록은 받았어요. 이 기기의 오프라인 사본을 갱신하려면 저장 공간과 권한을 확인해 주세요.";
            }
            render();
            if (firstSnapshot) checkSendReminder(true);
            window.FieldCalAnnual?.invalidate?.();
          },
          () => {
            clearTimeout(timer);
            toLocal();
          },
        );
      }
    }

    return {
      KEY,
      familySource(hadRecords=false) {
        try {
          const text=localStorage.getItem(KEY);
          if (text === null && !lastRecordText && !hadRecords) return { stays:[], pays:[] };
          const data=JSON.parse(text);
          if (!validRecords(data)) throw Error("INVALID");
          return data;
        } catch { throw Error("INVALID"); }
      },
      get lastRecordText() {
        return lastRecordText;
      },
      syncLocalRecords,
      withLatestRecords,
      writeStored,
      saveLocal,
      checkStorageProtection,
      setState,
      put,
      saveReviewPays,
      del,
      connect,
    };
  };
}
