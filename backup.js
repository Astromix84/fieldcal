/* data/backup-format.js */
// CSV 열과 예전 백업의 날짜·통화·사진 검증. 저장소에는 쓰지 않아요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createBackupFormat = function ({ isManualPay }) {
    const {
      normalizeStayDays,
      savedDayHours,
      supplierRegions,
      germanRates,
      foreignVat,
      validDate,
      backupCurrency,
      currencyDigits,
      paymentAmount,
    } = window.FieldRecordValues;
    const STAY_H = [
      "시작일",
      "종료일",
      "종류",
      "나라코드",
      "도시",
      "현장",
      "고객",
      "숙소",
      "아침제공",
      "점심제공",
      "저녁제공",
      "메모",
      "당일출장시간",
      "기록ID",
      "수정시각",
      "날짜별설정",
    ];
    const PAY_H = [
      "날짜",
      "금액",
      "통화",
      "가맹점",
      "구분",
      "분류",
      "결제수단",
      "메모",
      "원거래키",
      "원거래부호금액",
      "기록ID",
      "수정시각",
      "영수증",
      "수동환율",
      "공급자지역",
      "부가세율",
      "청구서일",
      "별도결제확인",
      "통장연결메모",
      "교통수단",
      "반복허용조건",
      "최초판정",
      "반복허용일",
    ];
    const stayFields = (o) => [
      o.start,
      o.end,
      o.kind,
      o.country,
      o.city,
      o.site,
      o.client,
      o.lodging,
      o.b ? 1 : "",
      o.l ? 1 : "",
      o.d ? 1 : "",
      o.memo,
      o.dayHours || "",
      o.id,
      o.saved,
      o.byDay ? JSON.stringify(o.byDay) : "",
    ];
    const payFields = (o) => [
      o.date,
      o.amount,
      o.currency,
      o.merchant,
      o.biz,
      o.cat,
      o.method,
      o.memo,
      o.txKey || "",
      o.signedAmount ?? "",
      o.id,
      o.saved,
      o.receipt || "",
    ];
    const photos = window.FieldPhotoStore;
    function restorePayDetails(o, meta) {
      if (o.txKey && ["자동 확정", "추천", "확인 필요", "충돌"].includes(meta.originStage))
        o.originStage = meta.originStage;
      if (o.txKey && o.biz === "업무" && o.memo === "연말 정리에서 표시" &&
          validDate(meta.repeatAfter || "") &&
          typeof meta.repeatKey === "string" && meta.repeatKey.startsWith("[") && meta.repeatKey.length <= 1024) {
        o.repeatKey = meta.repeatKey;
        o.repeatAfter = meta.repeatAfter;
      }
      if (window.FieldLabels.transportTypes.includes(meta.transport) && (o.cat === "교통" || o.biz === "개인"))
        o.transport = meta.transport;
      if (meta.linkedManual === true && o.txKey) o.linkedManual = true;
      if (!["업무", "환불"].includes(o.biz)) return;
      o.region = supplierRegions.includes(meta.region) ? meta.region : "";
      o.regionHint = !o.region && supplierRegions.includes(meta.regionHint) ? meta.regionHint : "";
      const effective = o.region || o.regionHint;
      const allowed = effective === "독일" ? germanRates : effective ? foreignVat : [];
      o.vat = allowed.includes(meta.vat) ? meta.vat : "";
      o.invoiceDate = validDate(meta.invoiceDate || "") ? meta.invoiceDate : "";
      o.separatePayment = meta.separatePayment === true && ["N26", "Wise"].includes(o.method) && !o.txKey;
    }
    function restoredStay(row) {
      if (!row) return null;
      const { start, kind } = row,
        end = row.end || start,
        site = String(row.site || "");
      if (
        !validDate(start) ||
        !validDate(end) ||
        end < start ||
        !["출장", "재택", "휴무"].includes(kind) ||
        (kind === "출장" && !site.trim())
      )
        return null;
      let byDay;
      try {
        byDay = normalizeStayDays(row.byDay, start, end, row.lodging);
      } catch {
        return null;
      }
      if (byDay && kind !== "출장") return null;
      return {
        start,
        end,
        kind,
        country: row.country || "DE",
        city: String(row.city || ""),
        site,
        client: String(row.client || ""),
        lodging: String(row.lodging || ""),
        b: row.b === true,
        l: row.l === true,
        d: row.d === true,
        memo: String(row.memo || ""),
        dayHours: savedDayHours(kind, start, end, row.lodging, row.dayHours),
        ...(byDay ? { byDay } : {}),
      };
    }
    const backupBusinesses = new Set(["업무", "환불", "개인", "수입", "기타수입", "세금", "이체", "이동"]);
    function restoredPay(row) {
      if (!row) return null;
      const currency = backupCurrency(row.currency),
        biz = row.biz || "업무";
      const merchant = String(row.merchant || ""),
        reviewed = Boolean(row.txKey) && !row.linkedManual;
      const bankRow = reviewed && ["N26", "Wise"].includes(row.method);
      const legacyBankRow = bankRow && row.memo === "연말 정리에서 표시";
      const signed = Number(row.signedAmount);
      const precision = currencyDigits(currency);
      const amount = paymentAmount(row.amount, precision);
      if (
        !validDate(row.date) ||
        amount === null ||
        !currency ||
        !backupBusinesses.has(biz) ||
        (!merchant.trim() && !legacyBankRow)
      )
        return null;
      // 통장에서 분류한 행에는 분류 당시의 라벨이 있을 수 있어요.
      const cat = biz === "개인" ? (reviewed ? String(row.cat || "") : "") : row.cat || "기타";
      const o = {
        date: row.date,
        amount,
        currency,
        merchant,
        biz,
        cat,
        method: row.method || "기타",
        memo: String(row.memo || ""),
        receipt: biz !== "개인" && ["있음", "없음"].includes(row.receipt) ? row.receipt : "",
      };
      if (row.txKey) {
        if (!Number.isFinite(signed) || signed === 0) return null;
        o.txKey = String(row.txKey);
        o.signedAmount = signed;
      }
      restorePayDetails(o, row);
      if (row.photos !== undefined) {
        if (!photos.validRefs(row.photos)) return null;
        if (row.photos.length) {
          o.photos = row.photos.slice();
          o.receipt = "있음";
        }
      }
      return o;
    }
    function fromBackup(col, row) {
      if (col === "stays")
        return restoredStay({
          start: row["시작일"],
          end: row["종료일"],
          kind: row["종류"] || "출장",
          country: row["나라코드"],
          city: row["도시"],
          site: row["현장"],
          client: row["고객"],
          lodging: row["숙소"],
          memo: row["메모"],
          b: row["아침제공"] === "1",
          l: row["점심제공"] === "1",
          d: row["저녁제공"] === "1",
          dayHours: row["당일출장시간"],
          byDay: row["날짜별설정"],
        });
      const region = row["공급자지역"] || "";
      return restoredPay({
        date: row["날짜"],
        amount: row["금액"],
        currency: row["통화"],
        merchant: row["가맹점"],
        biz: row["구분"],
        cat: row["분류"],
        method: row["결제수단"],
        memo: row["메모"],
        receipt: row["영수증"],
        txKey: row["원거래키"],
        signedAmount: row["원거래부호금액"],
        region,
        regionHint: region.endsWith("(추정)") ? region.slice(0, -4) : "",
        vat: row["부가세율"],
        invoiceDate: row["청구서일"],
        separatePayment: row["별도결제확인"] === "1",
        linkedManual: row["통장연결메모"] === "1",
        transport: row["교통수단"],
        repeatKey: row["반복허용조건"],
        originStage: row["최초판정"],
        repeatAfter: row["반복허용일"],
      });
    }
    function paymentTotals(records) {
      // Keep each currency and source separate. Amounts in backups are unsigned.
      const sums = new Map();
      for (const o of records) {
        const code = o.currency,
          source = isManualPay(o) ? "직접 기록" : "통장 분류",
          key = code + source;
        if (!sums.has(key))
          sums.set(key, {
            code,
            source,
            digits: currencyDigits(code),
            charges: 0,
            refunds: 0,
            other: new Map(),
          });
        const group = sums.get(key),
          units = Math.round(o.amount * 10 ** group.digits);
        if (o.biz === "업무") group.charges += units;
        else if (o.biz === "환불") group.refunds += units;
        else {
          const direction = o.signedAmount > 0 ? " 입금" : o.signedAmount < 0 ? " 출금" : "";
          const label =
            o.biz === "개인"
              ? "개인" + (direction || " 지출")
              : ["이체", "이동"].includes(o.biz)
                ? "계좌 이체" + direction
                : o.biz === "세금"
                  ? "세금" + direction
                  : o.biz === "기타수입"
                    ? "기타 수입"
                    : o.biz;
          group.other.set(label, (group.other.get(label) || 0) + units);
        }
      }
      return [...sums.keys()]
        .sort()
        .map((key) => {
          const { code, source, charges, refunds, digits, other } = sums.get(key);
          const money = (n) =>
            (n / 10 ** digits).toLocaleString("ko-KR", { maximumFractionDigits: digits }) +
            (code === "EUR" ? "€" : " " + code);
          const parts = [];
          if (charges || refunds) parts.push("업무 지출 " + money(charges));
          if (refunds)
            parts.push(
              "환불 " + money(refunds),
              charges >= refunds
                ? "실제 쓴 돈 " + money(charges - refunds)
                : "지출보다 환불이 " + money(refunds - charges) + " 더 많아요",
            );
          for (const [label, units] of other) parts.push(label + " " + money(units));
          return source + " · " + parts.join(" · ");
        })
        .join("\n");
    }

    return { STAY_H, PAY_H, stayFields, payFields, restoredStay, restoredPay, fromBackup, paymentTotals };
  };
}

;
/* data/restore.js */
// CSV·JSON·ZIP 비교, 한 번에 적용하기와 복원 직전 상태로 되돌리기.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.bindFieldRestore = function ({
    $,
    S,
    store,
    settings,
    format,
    esc,
    uid,
    toast,
    render,
    closeDeletedEditors,
    renderLastSend,
    checkSendReminder,
    progress,
    downloadFile,
    stamp,
  }) {
    const { syncLocalRecords, withLatestRecords, writeStored, saveLocal, put } = store;
    const { readDeviceSettings, loadPrivate, saveRates, savePrivate } = settings;
    const photos = window.FieldPhotoStore,
      archives = window.FieldPhotoArchive;
    const recoveryKey = window.FieldKeys.restorePoint;
    const { stayFields, payFields, restoredStay, restoredPay, fromBackup, paymentTotals } = format;
    // Local imports have one commit point per file. A quota failure must not leave a prefix.
    function mergeFile(parts) {
      return withLatestRecords(async () => {
        const local = S.mode === "local";
        const next = local ? { stays: S.stays.slice(), pays: S.pays.slice() } : S;
        const results = [];
        for (const [col, items] of parts) results.push(await mergeLatestRecords(col, items, next));
        if (local && results.some((result) => result.added || result.updated)) {
          saveLocal(next.stays, next.pays);
          Object.assign(S, next);
          closeDeletedEditors();
          render();
          renderLastSend();
          store.checkStorageProtection(true);
          checkSendReminder(false);
          window.FieldCalAnnual?.invalidate?.();
        }
        return results;
      });
    }
    async function mergeLatestRecords(col, items, target, photoBackup = false) {
      const fields = col === "stays" ? stayFields : payFields,
        legacyCount = col === "stays" ? 12 : 8;
      // Earlier exports have no IDs. Consume each matching row once to preserve two identical rides.
      const signature = (o) =>
        JSON.stringify(
          fields(o)
            .slice(0, legacyCount)
            .map((x) => String(x ?? "")),
        );
      const available = new Map(),
        seenIds = new Map(),
        source = [],
        applied = [];
      for (const o of target[col]) {
        const key = signature(o);
        if (!available.has(key)) available.set(key, []);
        available.get(key).push(o);
      }
      let added = 0,
        updated = 0,
        kept = 0,
        invalid = 0,
        error = "";
      for (const { record, id, saved } of items) {
        if (!record) {
          invalid++;
          continue;
        }
        if (id) {
          const repeated = id && seenIds.has(id);
          if (
            typeof id !== "string" ||
            !/^[\w-]+$/.test(id) ||
            (repeated && (!record.txKey || seenIds.get(id) !== record.txKey))
          ) {
            invalid++;
            continue;
          }
          seenIds.set(id, record.txKey);
        }
        const byId = id && target[col].find((x) => x.id === id);
        const byBank = col === "pays" && record.txKey && target.pays.find((x) => x.txKey === record.txKey);
        if (byId && byBank && byId.id !== byBank.id) {
          invalid++;
          continue;
        }
        source.push(record);
        const existing = byId || byBank || (!id && available.get(signature(record))?.pop());
        // CSV/legacy backups carry no pictures. Updating fields from them should
        // never remove a photo. Also allow a ZIP to repair an earlier CSV import.
        if (existing?.photos?.length && !photoBackup) {
          record.photos = existing.photos.slice();
          record.receipt = "있음";
        }
        const sameVersionWithPhotos =
          photoBackup &&
          record.photos?.length &&
          !existing?.photos?.length &&
          byId &&
          Date.parse(saved) === Date.parse(existing.saved) &&
          signature(record) === signature(existing);
        if (
          existing &&
          !sameVersionWithPhotos &&
          ((!id && !byBank) ||
            !Number.isFinite(Date.parse(saved)) ||
            Date.parse(saved) <= (Date.parse(existing.saved) || 0))
        ) {
          applied.push(existing);
          kept++;
          continue;
        }
        record.id = existing?.id || id || uid();
        record.saved = Number.isFinite(Date.parse(saved))
          ? new Date(saved).toISOString()
          : new Date().toISOString();
        if (target !== S) {
          if (existing) target[col][target[col].indexOf(existing)] = record;
          else target[col].push(record);
        } else
          try {
            await put(col, record, { locked: true });
          } catch (failure) {
            error = failure.message;
            break;
          }
        applied.push(record);
        if (existing) updated++;
        else added++;
      }
      return { col, total: items.length, added, updated, kept, invalid, source, applied, saveError: error };
    }
    async function restoreCSVText(text, file = "지출 기록 CSV") {
      const rows = window.FieldCalFiles.parseCSV(text.replace(/^\uFEFF/, ""), ",", true, true);
      if (!rows.length) return { error: "붙여넣은 내용이 없어요" };
      const h = rows[0].cells.map((x) => x.trim());
      if (rows[0].malformed || new Set(h).size !== h.length)
        return { error: "백업 CSV 제목 행을 확인해 주세요." };
      const col = h[0] === "시작일" ? "stays" : h[0] === "날짜" ? "pays" : null;
      if (!col) return { error: "첫 줄이 '시작일,…' 또는 '날짜,…'로 시작해야 해요" };
      const rates = {},
        conflicts = new Set();
      const items = rows.slice(1).map(({ cells, malformed }) => {
        if (malformed || cells.length !== h.length) return { record: null };
        const row = Object.fromEntries(h.map((k, i) => [k, cells[i] ?? ""]));
        const record = fromBackup(col, row),
          raw = row["수동환율"]?.trim();
        if (col === "pays" && record && record.currency !== "EUR" && raw) {
          const cur = record.currency,
            rate = Number(raw.replace(",", "."));
          if (Object.hasOwn(rates, cur) && rates[cur] !== rate) conflicts.add(cur);
          rates[cur] = rate;
        }
        return { record, id: row["기록ID"], saved: row["수정시각"] };
      });
      const [result] = await mergeFile([[col, items]]);
      if (result.saveError) return result;
      for (const cur of conflicts) delete rates[cur];
      const restored = Object.keys(rates).length ? await restoreSettings({ fx: rates }, file) : "";
      const held = conflicts.size ? `같은 파일의 환율이 서로 달라 ${[...conflicts].join(", ")} 환율 보류` : "";
      result.settings = [restored, held].filter(Boolean).join(" / ");
      return result;
    }
    function chooseSettings(file, changes) {
      const area = $("restoreChoice"),
        fields = $("restoreFields");
      fields.replaceChildren();
      $("restoreChoiceTitle").textContent = file + " · 복원할 설정과 환율";
      const boxes = changes.map((change) => {
        const label = document.createElement("label"),
          box = document.createElement("input");
        box.type = "checkbox";
        box.checked = change.before == null || change.before === "";
        label.append(
          box,
          document.createTextNode(
            `${change.label} · 기기 ${change.before || "(비어 있음)"} → 백업 ${change.value}`,
          ),
        );
        fields.append(label);
        return box;
      });
      area.hidden = false;
      return new Promise((resolve) => {
        const finish = (selected) => {
          area.hidden = true;
          fields.replaceChildren();
          $("applyRestoreChoice").onclick = null;
          $("skipRestoreChoice").onclick = null;
          resolve(selected);
        };
        $("applyRestoreChoice").onclick = () => finish(changes.filter((_, i) => boxes[i].checked));
        $("skipRestoreChoice").onclick = () => finish([]);
      });
    }
    async function restoreSettings(data, file) {
      const currentPrivate = loadPrivate(),
        currentFx = readDeviceSettings(window.FieldKeys.rates),
        changes = [];
      let same = 0,
        invalid = 0;
      function add(group, key, label, before, value) {
        if (before === value) same++;
        else changes.push({ group, key, label, before, value });
      }
      const p = data.private || {};
      for (const [key, label] of [
        ["clients", "거래처 이름"],
        ["names", "본인 이름"],
      ]) {
        if (typeof p[key] === "string" && p[key].trim())
          add("private", key, label, currentPrivate[key], p[key].trim());
      }
      for (const [key, value] of Object.entries(p.rules || {})) {
        if (!/^(입금|출금):.+/.test(key) || typeof value !== "string" || !value.trim()) {
          invalid++;
          continue;
        }
        try {
          new RegExp(value, "i");
        } catch {
          invalid++;
          continue;
        }
        add("rule", key, `분류 규칙 ${key}`, currentPrivate.rules?.[key], value);
      }
      for (const [rawKey, v] of Object.entries(data.fx || {})) {
        const key = rawKey.trim().toUpperCase();
        if ((key !== "기타" && !/^[A-Z]{3}$/.test(key)) || !Number.isFinite(Number(v)) || Number(v) <= 0) {
          invalid++;
          continue;
        }
        add(
          "fx",
          key,
          key === "기타" ? "예전 기타 통화 환율 (통화 확인용)" : `환율 ${key}`,
          currentFx[key],
          Number(v),
        );
      }
      if (!changes.length && !same && !invalid) return "";
      const selected = changes.length ? await chooseSettings(file, changes) : [];
      const priv = loadPrivate(),
        fx = readDeviceSettings(window.FieldKeys.rates);
      const next = { ...priv, rules: { ...priv.rules } },
        rates = { ...fx };
      let nPrivate = 0,
        nFx = 0,
        concurrent = 0,
        failed = 0;
      const errors = [];
      for (const c of selected) {
        const target = c.group === "fx" ? rates : c.group === "rule" ? next.rules : next;
        if (target[c.key] !== c.before) {
          concurrent++;
          continue;
        }
        target[c.key] = c.value;
        if (c.group === "fx") nFx++;
        else nPrivate++;
      }
      if (nPrivate) {
        try {
          savePrivate(next, false);
        } catch (error) {
          failed += nPrivate;
          nPrivate = 0;
          errors.push(error.message);
        }
      }
      if (nFx) {
        try {
          saveRates(rates);
          window.FieldCalAnnual?.invalidate?.(true);
        } catch (error) {
          failed += nFx;
          nFx = 0;
          errors.push(error.message);
        }
      }
      const kept = same + changes.length - selected.length + concurrent;
      return (
        `설정 ${nPrivate}개·환율 ${nFx}개 적용, ${kept}개 유지` +
        (concurrent ? ` (검토 중 변경 ${concurrent}개)` : "") +
        (invalid ? `, 형식 오류 ${invalid}개` : "") +
        (failed ? `, 저장 실패 ${failed}개. ${[...new Set(errors)].join(" ")}` : "")
      );
    }
    // A recovery file is valid only for the matching local import. Ordinary backups
    // still merge by modification time; importing an old copy is not an undo.
    async function restoreCheckpoint(token) {
      if (S.mode !== "local") return { error: "이 기기에 저장한 기록에서만 복구할 수 있어요." };
      syncLocalRecords();
      const stored = localStorage.getItem(recoveryKey),
        saved = JSON.parse(stored || "null");
      if (!token || token !== saved?.undoToken)
        return { error: "이 기기의 마지막 복원 직전 파일만 되돌릴 수 있어요." };
      const check = () => {
        if (
          store.lastRecordText !== saved.after ||
          localStorage.getItem(recoveryKey) !== stored ||
          localStorage.getItem(saved.sourceKey) !== saved.sourceAfter
        )
          throw Error("복원 이후 기록이 바뀌었어요. 현재 기록 보호를 위해 되돌리지 않았어요.");
      };
      check();
      const before = JSON.parse(saved.before);
      if (
        !confirm(
          "마지막으로 불러온 기록을 되돌릴까요? 복원 전 일정 " +
            before.stays.length +
            "건, 지출 기록 " +
            before.pays.length +
            "건으로 돌아가요. 설정과 환율은 유지해요.",
        )
      ) {
        return { error: "되돌리기를 취소했어요." };
      }
      await withLatestRecords(() => {
        check();
        saveLocal(before.stays, before.pays);
        S.stays = before.stays;
        S.pays = before.pays;
        if (saved.sourceBefore === null) localStorage.removeItem(saved.sourceKey);
        else localStorage.setItem(saved.sourceKey, saved.sourceBefore);
        localStorage.removeItem(recoveryKey);
        closeDeletedEditors();
        render();
        renderLastSend();
        window.FieldCalAnnual?.invalidate?.(true);
      });
      return { results: [], settings: "복원 직전의 일정과 지출로 되돌렸어요." };
    }

    // Compare full, identified exports outside the lock. Commit both collections in one write.
    async function compareBackup(data, archive) {
      syncLocalRecords();
      const original = store.lastRecordText,
        before = original || JSON.stringify({ stays: [], pays: [] });
      const next = { stays: S.stays.slice(), pays: S.pays.slice() },
        results = [],
        missing = [];
      const key = window.FieldKeys.importPrefix + data.source,
        old = readDeviceSettings(key);
      const sourceBefore = localStorage.getItem(key);
      if (!Number.isFinite(Date.parse(data.exportedAt))) throw Error("전체 백업을 만든 날짜를 확인해 주세요.");
      if (old.date && Date.parse(data.exportedAt) < Date.parse(old.date)) {
        throw Error("이 기기에 이미 반영한 파일보다 오래된 백업이에요. 기록을 바꾸지 않았어요.");
      }
      const newer = Date.parse(data.exportedAt) > Date.parse(old.date);
      const base = { date: data.exportedAt };
      for (const col of ["stays", "pays"]) {
        const items = data[col].map((row) => ({
          record: col === "stays" ? restoredStay(row) : restoredPay(row),
          id: row?.id,
          saved: row?.saved,
        }));
        results.push(await mergeLatestRecords(col, items, next, !!archive));
        base[col] = stamp(items.filter((i) => i.record && i.id));
        if (newer)
          for (const row of S[col]) {
            if (Object.hasOwn(old[col] || {}, row.id) && !Object.hasOwn(base[col], row.id)) {
              missing.push({ row, col, changed: Date.parse(old[col][row.id]) !== Date.parse(row.saved) });
              base[col][row.id] = old[col][row.id];
            }
          }
      }
      if (results.some((r) => r.invalid)) throw Error("읽지 못한 항목이 있어 전체 백업 적용을 중단했어요.");
      if (S.stays.length || S.pays.length) {
        const panel = document.createElement("dialog");
        panel.className = "backupCompare mergePreview";
        panel.setAttribute("aria-labelledby", "mergeTitle");
        panel.innerHTML =
          '<form method="dialog"><h2 id="mergeTitle">전체 백업 비교</h2>' +
          (archive ? "<p>백업에 영수증 사진 " + archive.total + "장이 들어 있어요.</p>" : "") +
          results
            .map(
              (r) =>
                `<p><strong>${r.col === "stays" ? "일정" : "지출 기록"}</strong> · 추가 ${r.added}건 · 수정 ${r.updated}건 예정 · 유지 ${r.kept}건</p>`,
            )
            .join("") +
          (missing.length
            ? "<strong>이전 파일에만 있던 기록</strong><p>선택한 기록만 이 기기에서 삭제해요. 선택하지 않아도 위의 추가와 수정은 적용돼요.</p>"
            : "") +
          missing
            .map(
              ({ row, changed }, i) =>
                '<label><input type="checkbox" value="' +
                i +
                '" ' +
                (changed ? "disabled" : "") +
                "> " +
                esc(
                  [
                    row.date || row.start,
                    row.merchant || row.site || row.kind,
                    row.biz,
                    row.amount,
                    row.currency,
                    changed ? "기기에서 수정됨 · 유지" : "",
                  ]
                    .filter(Boolean)
                    .join(" "),
                ) +
                "</label>",
            )
            .join("") +
          '<p role="status"></p><div class="row"><button value="cancel" class="btn">취소</button><button value="apply" class="btn main"></button></div></form>';
        document.body.append(panel);
        const selected = new Set(),
          apply = panel.querySelector('[value="apply"]');
        function updateComparison() {
          selected.clear();
          for (const input of panel.querySelectorAll(":checked")) selected.add(missing[input.value].row);
          const pays = next.pays.filter((r) => !selected.has(r));
          const stays = next.stays.filter((r) => !selected.has(r));
          const summary = panel.querySelector("[role=status]");
          summary.textContent =
            (selected.size ? "삭제 예정 " + selected.size + "건\n" : "") +
            "합친 뒤 일정 " +
            stays.length +
            "건 · 지출 기록 " +
            pays.length +
            "건\n" +
            paymentTotals(pays);
          apply.classList.toggle("danger", selected.size > 0);
          apply.classList.toggle("main", !selected.size);
          apply.textContent = selected.size ? "합치고 " + selected.size + "건 삭제" : "기록 합치기";
        }
        panel.onchange = updateComparison;
        updateComparison();
        panel.showModal();
        await new Promise((resolve) => {
          panel.onclose = () => resolve(panel.returnValue);
        });
        panel.remove();
        if (panel.returnValue !== "apply") return null;
        for (const { col, row } of missing)
          if (selected.has(row)) {
            next[col] = next[col].filter((o) => o !== row);
            delete base[col][row.id];
            const result = results.find((r) => r.col === col);
            result.deleted = (result.deleted || 0) + 1;
          }
      }
      if (archive) await archive.install(progress($("restoreDone")));
      await withLatestRecords(() => {
        if (store.lastRecordText !== original || localStorage.getItem(key) !== sourceBefore)
          throw Error("다른 창에서 변경했어요. 다시 비교해 주세요.");
        const after = JSON.stringify(next),
          sourceAfter = JSON.stringify(base);
        if (after === before) {
          if (newer || !old.date) {
            writeStored(key, base);
            const previous = readDeviceSettings(recoveryKey);
            if (
              previous.undoToken &&
              previous.after === after &&
              previous.sourceKey === key &&
              previous.sourceAfter === sourceBefore
            ) {
              writeStored(recoveryKey, { ...previous, sourceAfter });
            }
          }
          return;
        }
        const prior = localStorage.getItem(recoveryKey);
        try {
          writeStored(recoveryKey, {
            undoToken: uid(),
            before,
            after,
            sourceKey: key,
            sourceBefore,
            sourceAfter,
          });
          writeStored(key, base);
          saveLocal(next.stays, next.pays);
        } catch (error) {
          for (const [k, v] of [
            [key, sourceBefore],
            [recoveryKey, prior],
          ]) {
            if (v === null) localStorage.removeItem(k);
            else localStorage.setItem(k, v);
          }
          throw error;
        }
        Object.assign(S, next);
        closeDeletedEditors();
        render();
        renderLastSend();
        store.checkStorageProtection(true);
        checkSendReminder(false);
        window.FieldCalAnnual?.invalidate?.();
      });
      return results;
    }
    $("previousBackup").onclick = async () => {
      try {
        const old = readDeviceSettings(recoveryKey);
        if (!old.undoToken && !old.pays) {
          toast("복원 직전 기록이 없어요");
          return;
        }
        const copy = old.undoToken ? { ...JSON.parse(old.before), undoToken: old.undoToken } : old;
        toast(await downloadFile("복원직전.json", JSON.stringify(copy), "application/json"));
      } catch {
        toast("파일을 받지 못했어요");
      }
    };
    async function restoreJSONText(text, file, archive = null) {
      let data;
      try {
        data = JSON.parse(text.replace(/^\uFEFF/, ""));
      } catch (e) {
        return { error: "JSON 백업 파일 형식이 올바르지 않아요" };
      }
      if (data?.undoToken) return restoreCheckpoint(data.undoToken);
      if (!data || (!Array.isArray(data.stays) && !Array.isArray(data.pays)))
        return { error: "현장 달력 전체 백업 JSON 파일이 아니에요" };
      const identified = Object.hasOwn(data, "source");
      if (!archive && (data.version === 2 || data.pays?.some?.((row) => row?.photos !== undefined)))
        return { error: "사진을 복원하려면 압축을 풀지 않은 전체 백업 ZIP을 선택해 주세요." };
      if (archive && (!identified || S.mode !== "local"))
        return { error: "사진 백업은 이 기기에 기록을 저장하는 현장달력에서 열어 주세요." };
      if (data.version != null && String(data.version) !== (archive ? "2" : "1"))
        return { error: "지원하지 않는 백업 버전이에요. 기록은 그대로예요." };
      if (
        identified &&
        (!Array.isArray(data.stays) ||
          !Array.isArray(data.pays) ||
          typeof data.source !== "string" ||
          !/^[\w-]+$/.test(data.source) ||
          !Number.isFinite(Date.parse(data.exportedAt)))
      ) {
        return { error: "전체 백업의 기록이나 파일 정보가 빠져 있어요. 기존 기록은 그대로예요." };
      }
      if (["stays", "pays"].some((col) => Object.hasOwn(data, col) && !Array.isArray(data[col])))
        return { error: "기록 목록 형식이 올바르지 않아요. 원본 파일을 확인해 주세요." };
      let results;
      if (identified && S.mode === "local") results = await compareBackup(data, archive);
      else {
        const parts = [];
        for (const [col, parse] of [
          ["stays", restoredStay],
          ["pays", restoredPay],
        ]) {
          if (data[col]?.length)
            parts.push([col, data[col].map((o) => ({ record: parse(o), id: o?.id, saved: o?.saved }))]);
        }
        results = await mergeFile(parts);
      }
      if (!results) return { error: "복원을 취소했어요." };
      let settings;
      try {
        settings = await restoreSettings(data, file);
      } catch (error) {
        settings = "설정·환율 복원 실패. " + error.message;
      }
      if (archive)
        settings = [settings, "현재 기기에 연결된 영수증 사진 " + photos.count(S.pays) + "장"]
          .filter(Boolean)
          .join("\n");
      return { results, settings };
    }
    function formatRestoreSummary(r) {
      const label = r.col === "stays" ? "현장 달력" : "지출 기록";
      let totals = "";
      if (r.col === "pays" && r.source.length) {
        const from = paymentTotals(r.source),
          to = paymentTotals(r.applied);
        totals = from === to ? "\n" + to : "\n백업 파일\n" + from + "\n이 기기에 반영한 기록\n" + to;
      }
      const remaining = r.total - r.applied.length - r.invalid;
      return (
        `${label} ${r.total}건 중 ${r.applied.length}건 반영 (추가 ${r.added}, 수정 ${r.updated}, 유지 ${r.kept}, 읽지 못함 ${r.invalid})` +
        (r.deleted ? " · 기기에서 " + r.deleted + "건 삭제" : "") +
        (r.saveError ? ` · 미저장 ${remaining}건. ${r.saveError}` : totals)
      );
    }
    function setRestoring(busy) {
      $("doRestore").disabled = busy;
      $("undoRestore").disabled = true;
      $("restoreFile").disabled = busy;
      document.querySelector('[data-pick="restoreFile"]').disabled = busy;
      if (!busy) renderLastSend();
    }
    $("undoRestore").onclick = async () => {
      if ($("undoRestore").disabled) return;
      setRestoring(true);
      try {
        const checkpoint = readDeviceSettings(recoveryKey);
        const result = await restoreCheckpoint(checkpoint.undoToken);
        $("restoreDone").textContent = result.error || result.settings;
        if (!result.error) {
          $("restoreFileN").textContent = "선택된 파일 없음";
          window.FieldUsage?.note("restore_undo");
        }
      } catch (error) {
        $("restoreDone").textContent = error.message;
      } finally {
        setRestoring(false);
        $("restoreDone").focus({ preventScroll: true });
      }
    };
    $("doRestore").onclick = async () => {
      if ($("doRestore").disabled) return;
      setRestoring(true);
      $("doRestore").parentElement.after($("restoreResult"));
      try {
        const r = await restoreCSVText($("restore").value);
        if (r.error) {
          $("restoreDone").textContent = r.error;
          return;
        }
        $("restoreDone").textContent = formatRestoreSummary(r) + (r.settings ? "\n" + r.settings : "");
        if (r.saveError) return;
        if (!r.invalid) {
          $("restore").value = "";
          toast("백업 내용을 불러왔어요");
        }
      } catch (error) {
        $("restoreDone").textContent = error.message;
      } finally {
        setRestoring(false);
      }
    };
    $("restoreFile").onchange = async (e) => {
      const input = e.target,
        files = [...input.files];
      if (!files.length || input.disabled) return;
      setRestoring(true);
      $("restoreFile").closest(".dropzone").after($("restoreResult"));
      const status = $("restoreFileN");
      if (status) status.textContent = files.map((f) => f.name).join(", ");
      const msgs = [];
      let failed = false;
      $("restoreDone").textContent = "백업을 확인하고 있어요.";
      try {
        for (const file of files) {
          try {
            const archive =
              /\.zip$/i.test(file.name) || (await file.slice(0, 2).text()) === "PK"
                ? await archives.open(file)
                : null;
            const text = archive ? archive.text : await file.text();
            if (archive || /\.json$/i.test(file.name) || text.trimStart().startsWith("{")) {
              const res = await restoreJSONText(text, file.name, archive);
              failed ||= !!(res.error || res.results?.some((r) => r.saveError || r.invalid));
              const parts = res.error
                ? [res.error]
                : [...res.results.map(formatRestoreSummary), res.settings].filter(Boolean);
              msgs.push(file.name + " · " + (parts.join("\n") || "복원할 기록과 설정이 없어요"));
            } else {
              const res = await restoreCSVText(text, file.name);
              failed ||= !!(res.error || res.saveError || res.invalid);
              msgs.push(
                file.name +
                  " · " +
                  (res.error || [formatRestoreSummary(res), res.settings].filter(Boolean).join("\n")),
              );
            }
          } catch (error) {
            failed = true;
            msgs.push(file.name + " · 복원 중 오류. " + error.message);
          }
        }
        $("restoreDone").textContent = msgs.join("\n\n");
        const picker = document.querySelector('[data-pick="restoreFile"]');
        picker.textContent = failed ? "다시 선택" : "파일 선택";
        window.FieldUsage?.note(failed ? "restore_failed" : "restore_complete");
        $("restoreDone").scrollIntoView({ block: "nearest" });
      } finally {
        input.value = "";
        setRestoring(false);
      }
    };
  };
}

;
/* data/backup.js */
// 백업 파일 만들기, 공유 및 백업 날짜 표시. 복원은 restore.js에서 처리해요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createFieldBackup = function ({
    $,
    S,
    app,
    store,
    settings,
    esc,
    today,
    uid,
    toast,
    showTab,
    isManualPay,
    render,
    closeDeletedEditors,
  }) {
    const { backupCurrency } = window.FieldRecordValues;
    const { syncLocalRecords } = store;
    const { readDeviceSettings, loadPrivate } = settings;
    const format = window.createBackupFormat({ isManualPay });
    const { STAY_H, PAY_H, stayFields, payFields } = format;
    const photos = window.FieldPhotoStore,
      archives = window.FieldPhotoArchive;
    let exporting = false;
    const progress = (el) => (what, n, total) => {
      el.textContent = what + " · " + n + " / " + total;
    };
    function photoYears() {
      const years = new Map();
      for (const row of S.pays) {
        if (!row.photos?.length) continue;
        const year = row.date.slice(0, 4);
        years.set(year, (years.get(year) || 0) + row.photos.length);
      }
      const select = $("photoYear"),
        prior = select.value;
      $("exportPhotos").hidden = !years.size;
      select.replaceChildren(
        ...[...years.keys()]
          .sort()
          .reverse()
          .map((y) => new Option(y + "년", y)),
      );
      if (years.has(prior)) select.value = prior;
      photoSelection();
    }
    function photoSelection() {
      const year = $("photoYear").value;
      const rows = S.pays.filter((r) => r.photos?.length && r.date.startsWith(year + "-"));
      const others = rows.some((r) => r.biz === "개인");
      $("includePersonalRow").hidden = !others;
      const chosen = rows.filter((r) => r.biz !== "개인" || $("includePersonal").checked);
      $("dlPhotos").textContent = chosen.length
        ? "영수증 사진 " + photos.count(chosen) + "장 받기"
        : "개인 지출 사진만 있어요";
      $("dlPhotos").disabled = exporting || !chosen.length;
      return chosen;
    }
    $("photoYear").onchange = () => {
      $("includePersonal").checked = false;
      photoSelection();
    };
    $("includePersonal").onchange = photoSelection;
    $("sendMoreDetails").addEventListener("toggle", () => {
      if (!$("sendMoreDetails").open) {
        $("includePersonal").checked = false;
        photoSelection();
      }
    });
    /* ── 백업과 복원 ── */
    const sendHistoryKey = window.FieldKeys.exports;
    const recoveryKey = window.FieldKeys.restorePoint;
    const sendInterval = 30 * 864e5;
    const stamp = (rows) => Object.fromEntries(rows.map((r) => [r.id, r.saved || ""]));
    const recordStamp = () =>
      Object.fromEntries(
        ["stays", "pays"].flatMap((col) => S[col].map((r) => [col + ":" + r.id, r.saved || ""])),
      );
    function exportDate(time) {
      const d = new Date(time);
      return today() ===
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
        ? "오늘"
        : d.toLocaleDateString("ko-KR");
    }
    function exportLabel(history, scope) {
      const action = history.actions?.[scope];
      const what =
        scope === "full"
          ? "전체 백업"
          : (scope === "일정" ? "일정" : "지출") + (action === "copy" ? "만" : " 파일만");
      const how =
        action === "copy"
          ? "복사 완료"
          : action === "share"
            ? "공유 요청"
            : action === "save"
              ? "파일 저장"
              : action === "download"
                ? "다운로드 요청"
                : "내보내기 요청";
      return exportDate(history[scope]) + " " + what + " " + how;
    }
    function backupScope(history) {
      const now = history.snapshotVersion === 2 ? recordStamp() : stamp(S.stays.concat(S.pays)),
        prior = history.snapshot || {};
      const changes = [...new Set([...Object.keys(now), ...Object.keys(prior)])].filter(
        (k) => now[k] !== prior[k],
      ).length;
      const dates = [...S.stays.flatMap((o) => [o.start, o.end]), ...S.pays.map((o) => o.date)].sort();
      const count = photos.count(S.pays);
      $("backupScope").textContent =
        (dates.length ? dates[0] + " ~ " + dates.at(-1) + " · " : "") +
        "일정 " +
        S.stays.length +
        "건 · 지출 기록 " +
        S.pays.length +
        "건" +
        (count ? " · 영수증 사진 " + count + "장" : "");
      $("fullStatus").textContent = history.full
        ? exportLabel(history, "full") + " · 이후 변경 " + changes + "건"
        : "전체 백업 기록 없음";
      return changes;
    }
    function renderLastSend() {
      let available = false, checkpoint = null;
      try {
        checkpoint = readDeviceSettings(recoveryKey);
        available = !!(checkpoint.undoToken || checkpoint.pays);
      } catch {} // 손상된 이전 사본은 내려받지 않아요.
      $("recoveryActions").hidden = $("previousBackup").hidden = $("undoHint").hidden = !available;
      const canRevert = S.mode === "local" && !!checkpoint?.undoToken;
      $("undoRestore").hidden = !canRevert;
      $("undoRestore").disabled = $("restoreFile").disabled || !canRevert || checkpoint.after !== store.lastRecordText;
      $("undoHint").textContent = canRevert
        ? checkpoint.after === store.lastRecordText
          ? "같은 기기와 브라우저에서만 복원 전으로 돌아가요. 이후 기록이 바뀌면 되돌릴 수 없어요."
          : "복원 후 기록이 바뀌어 이전 상태로 되돌릴 수 없어요."
        : "복원 직전 기록은 파일을 받아 확인할 수 있어요.";
      const attached = photos.count(S.pays) > 0;
      photoYears();
      $("sendMoreDetails").querySelector("summary").textContent = attached
        ? "영수증·일정·지출 따로 받기"
        : "일정이나 지출만 받기";
      const share = attached
        ? shareableFile("전체백업.zip", new Blob(["PK"], { type: "application/zip" }))
        : shareableFile("전체백업.json", new Blob(["{}"], { type: "application/json;charset=utf-8" }));
      $("dlAll").textContent = attached
        ? share
          ? "사진 포함 전체 백업 공유"
          : "사진 포함 전체 백업 받기"
        : share
          ? "전체 기록 공유하기"
          : "전체 백업 파일 받기";
      $("dlAll").classList.toggle("export-btn", !share);
      const csvShare = shareableFile("지출.csv", new Blob(["CSV"], { type: "text/csv;charset=utf-8" }));
      for (const [id, label] of [
        ["dlStay", "일정"],
        ["dlPay", "지출"],
      ]) {
        $(id).textContent = label + (csvShare ? " CSV 공유" : " CSV 받기");
        $(id).classList.toggle("export-btn", !csvShare);
      }
      $("sendHint").textContent =
        (attached ? "사진·일정·지출·자동 분류 설정·환율 포함" : "일정·지출·자동 분류 설정·환율 포함") +
        " · 초안과 통장 원본 파일 제외" + (share ? ". 공유할 상대를 확인해 주세요." : "");
      const status = $("lastSendStatus");
      try {
        const history = readDeviceSettings(sendHistoryKey),
          changes = backupScope(history);
        const partial = ["일정", "결제"].filter((k) => history[k]).sort((a, b) => history[b] - history[a]);
        $("partialStatus").textContent =
          partial.map((k) => exportLabel(history, k)).join(" · ") ||
          "일부만 내보내면 전체 백업 날짜는 바뀌지 않아요.";
        const lines = [];
        if (partial.length && history[partial[0]] > (history.full || 0))
          lines.push(exportLabel(history, partial[0]));
        else if (history.lastSentAt && !history.full && !partial.length)
          lines.push(exportDate(history.lastSentAt) + " 내보내기 요청 · 이전 버전이라 범위를 알 수 없어요.");
        const due = changes > 0 && Date.now() - (history.full || history.firstRecordAt) >= sendInterval;
        if (due) lines.push("30일이 지났어요. 변경된 기록을 전체 백업해 주세요.");
        status.textContent = lines.join("\n");
        status.classList.toggle("is-overdue", due);
      } catch {
        $("fullStatus").textContent = $("partialStatus").textContent = "";
        status.textContent = "백업 날짜를 확인할 수 없어요.";
        status.classList.remove("is-overdue");
      }
    }
    function checkSendReminder(onOpen) {
      const button = $("monthlySendReminder");
      const records = S.stays.concat(S.pays);
      try {
        if (!records.length && !localStorage.getItem(sendHistoryKey)) {
          button.hidden = true;
          return;
        }
        const history = readDeviceSettings(sendHistoryKey);
        const now = Date.now();
        if (!history.firstRecordAt && !history.full) {
          // Older records may predate the reminder, or lack an edit timestamp.
          history.firstRecordAt = records.reduce(
            (first, row) => Math.min(first, Date.parse(row.saved) || now),
            now,
          );
          localStorage.setItem(sendHistoryKey, JSON.stringify(history));
        }
        const due = now - (history.full || history.firstRecordAt) >= sendInterval;
        const changed = backupScope(history) > 0;
        if (!due || !changed) {
          button.hidden = true;
          return;
        }
        if (
          !onOpen ||
          history.shownOn === today() ||
          document.hidden ||
          !["today", "overview"].includes(app.ui.active)
        )
          return;
        button.textContent = history.full
          ? "백업 후 30일이 지났어요 · 변경된 기록 백업하기"
          : "첫 기록 후 30일이 지났어요 · 전체 백업하기";
        history.shownOn = today();
        localStorage.setItem(sendHistoryKey, JSON.stringify(history));
        button.hidden = false;
      } catch {
        button.hidden = true;
      } // Optional device metadata must not interrupt record storage.
    }
    $("monthlySendReminder").onclick = () => {
      $("monthlySendReminder").hidden = true;
      showTab("send");
    };
    function recordSuccessfulSend(startedAt, scope, action, snapshot) {
      if (startedAt === null) return; // A header-only CSV contains no records.
      if (scope === "full") $("monthlySendReminder").hidden = true;
      const now = Date.now();
      try {
        const history = readDeviceSettings(sendHistoryKey);
        history.lastSentAt = now;
        history.actions = { ...history.actions, [scope]: action };
        // Records edited while the share sheet is open were not in this export.
        history[scope] = now;
        if (scope === "full") {
          history.snapshot = snapshot;
          history.snapshotVersion = 2;
        }
        localStorage.setItem(sendHistoryKey, JSON.stringify(history));
        renderLastSend();
      } catch {} // A completed export stays successful if its reminder date cannot be saved.
    }
    const q = (v) => {
      const s = String(v ?? "");
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const stayCSV = () =>
      [STAY_H.join(",")]
        .concat(
          [...S.stays]
            .sort((a, b) => a.start.localeCompare(b.start))
            .map((o) => stayFields(o).map(q).join(",")),
        )
        .join("\n");
    function payCSV() {
      let rates = {};
      try {
        rates = readDeviceSettings(window.FieldKeys.rates);
      } catch (error) {
        $("pvDone").textContent = error.message;
      }
      const rows = [...S.pays]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((o) => {
          const code = backupCurrency(o.currency),
            rate = code && code !== "EUR" ? Number(rates[code]) : 0;
          return [
            ...payFields(o),
            Number.isFinite(rate) && rate > 0 ? rate : "",
            o.region || (o.regionHint ? o.regionHint + "(추정)" : ""),
            o.vat || "",
            o.invoiceDate || "",
            o.separatePayment ? "1" : "",
            o.linkedManual ? "1" : "",
            o.transport || "",
            o.repeatKey || "",
            o.originStage || "",
            o.repeatAfter || "",
          ]
            .map(q)
            .join(",");
        });
      return [PAY_H.join(","), ...rows].join("\n");
    }
    async function copy(text, scope, recordCount) {
      const startedAt = recordCount ? Date.now() : null;
      const label = scope === "일정" ? "일정" : "지출 기록";
      try {
        await navigator.clipboard.writeText(text);
        recordSuccessfulSend(startedAt, scope, "copy");
        $("sendDone").textContent = `${label}을 복사했어요. 보낼 곳을 열어 붙여넣으세요.`;
        toast(`${label}을 복사했어요`);
      } catch (e) {
        $("restore").value = text;
        $("sendDone").textContent =
          "자동 복사가 안 돼서 아래 칸에 넣어뒀어요. 길게 눌러 전체 선택 후 복사해주세요.";
      }
    }
    function beforeExport(action) {
      return () => {
        try {
          syncLocalRecords();
          return action();
        } catch (error) {
          $("sendDone").textContent = error.message;
          toast(error.message);
        }
      };
    }
    $("cpStay").onclick = beforeExport(() => copy(stayCSV(), "일정", S.stays.length));
    $("cpPay").onclick = beforeExport(() => copy(payCSV(), "결제", S.pays.length));
    const isMobile = () =>
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "") ||
      Boolean(window.matchMedia?.("(pointer:coarse)")?.matches);
    function shareableFile(name, blob) {
      if (S.dl || !isMobile() || !navigator.share || !navigator.canShare || typeof File !== "function")
        return null;
      try {
        const file = new File([blob], name, { type: blob.type || "application/octet-stream" });
        return navigator.canShare({ files: [file] }) ? file : null;
      } catch {
        return null;
      }
    }
    async function downloadFile(name, data, mime, opts) {
      return (await requestFile(name, data, mime, opts)).message;
    }
    async function requestFile(name, data, mime, opts) {
      if (S.dl) {
        await S.dl.save({ filename: name, data });
        return { action: "save", message: "파일을 저장했어요." };
      }
      const blob = data instanceof Blob ? data : new Blob([data], { type: mime || "text/csv;charset=utf-8" });
      const file = opts?.share && shareableFile(name, blob);
      if (file) {
        try {
          await navigator.share({ files: [file], title: name });
          return { action: "share", message: "파일 공유를 요청했어요." };
        } catch (e) {
          if (e?.name === "AbortError") throw { code: "declined" };
        }
      }
      const url = URL.createObjectURL(blob),
        link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      return {
        action: "download",
        message: file ? "공유 창을 열 수 없어 파일 다운로드를 요청했어요." : "파일 다운로드를 요청했어요.",
      };
    }
    async function save(name, text, scope, trackSend = true) {
      const mime = scope === "full" ? "application/json;charset=utf-8" : null;
      const startedAt = trackSend ? Date.now() : null,
        snapshot = scope === "full" ? recordStamp() : null;
      try {
        const { action, message } = await requestFile(name, mime ? text : "\uFEFF" + text, mime, {
          share: true,
        });
        recordSuccessfulSend(startedAt, scope, action, snapshot);
        $("sendDone").textContent = message;
        toast(message);
      } catch (e) {
        $("sendDone").textContent =
          e?.code === "declined"
            ? "공유를 취소했어요."
            : "파일 저장에 실패했어요. 기기의 저장 공간과 권한을 확인해 주세요.";
      }
    }
    $("dlStay").onclick = beforeExport(() =>
      save(`현장달력_${today()}.csv`, stayCSV(), "일정", S.stays.length > 0),
    );
    $("dlPay").onclick = beforeExport(() =>
      save(`결제메모_${today()}.csv`, payCSV(), "결제", S.pays.length > 0),
    );
    async function exportArchive(data, full, filename, status = $("sendDone")) {
      if (exporting) return;
      const snapshot = full ? recordStamp() : null,
        started = Date.now();
      status.hidden = false;
      exporting = true;
      $("dlPhotos").disabled = $("dlAll").disabled = $("aPhotos").disabled = true;
      try {
        const blob = await archives.pack(data, full, progress(status));
        const { action, message } = await requestFile(filename, blob, "application/zip", { share: full });
        if (full) recordSuccessfulSend(started, "full", action, snapshot);
        status.textContent = message + (full ? "" : " 압축을 풀면 영수증목록.xlsx에서 사진을 열 수 있어요.");
        if (status.getBoundingClientRect().top > innerHeight - 120) status.scrollIntoView({ block: "center" });
      } catch (error) {
        status.textContent =
          error?.code === "declined" ? "공유를 취소했어요." : error.message || "사진 파일을 만들지 못했어요.";
        status.scrollIntoView({ block: "center" });
      } finally {
        exporting = false;
        $("dlAll").disabled = $("aPhotos").disabled = false;
        photoSelection();
      }
    }
    function exportReceipts(year) {
      const pays = S.pays
        .filter((r) => r.photos?.length && r.date.startsWith(year + "-") && ["업무", "환불"].includes(r.biz))
        .sort((a, b) => a.date.localeCompare(b.date));
      if (!pays.length) {
        toast("이 해에는 등록한 업무 영수증 사진이 없어요.");
        return;
      }
      return exportArchive({ pays }, false, `현장달력_업무영수증_${year}.zip`, $("annualPhotoStatus"));
    }
    $("dlPhotos").onclick = beforeExport(() => {
      const year = $("photoYear").value;
      const pays = photoSelection().sort((a, b) => a.date.localeCompare(b.date));
      if (pays.length) return exportArchive({ pays }, false, `현장달력_영수증_${year}.zip`);
    });
    $("dlAll").onclick = beforeExport(() => {
      let fx, priv;
      try {
        fx = readDeviceSettings(window.FieldKeys.rates);
        priv = loadPrivate();
      } catch {
        throw Error(
          "설정이나 환율을 읽지 못해 전체 백업을 만들지 못했어요. 일정과 지출은 아래에서 CSV로 따로 받을 수 있어요.",
        );
      }
      let source = localStorage.getItem(window.FieldKeys.origin);
      if (!source || !/^[\w-]+$/.test(source)) {
        source = uid();
        // A full browser store must not prevent the user from rescuing a readable backup.
        try {
          localStorage.setItem(window.FieldKeys.origin, source);
        } catch {}
      }
      const payload = {
        version: 1,
        source,
        exportedAt: new Date().toISOString(),
        stays: S.stays,
        pays: S.pays,
        fx,
        private: priv,
      };
      if (photos.count(S.pays)) return exportArchive(payload, true, `현장달력_전체백업_${today()}.zip`);
      save(`현장달력_전체백업_${today()}.json`, JSON.stringify(payload, null, 2), "full");
    });
    $("downloadOriginal").onclick = async () => {
      const hint = $("storageHint");
      try {
        const raw = localStorage.getItem(store.KEY);
        if (!raw) throw Error();
        hint.textContent = await downloadFile(`현장달력_복구용원본_${today()}.json`, raw, "application/json");
      } catch {
        hint.textContent = "원본을 가져올 수 없어요. 브라우저의 저장 권한을 확인해 주세요.";
      }
    };

    window.bindFieldRestore({
      $,
      S,
      store,
      settings,
      format,
      esc,
      uid,
      toast,
      render,
      closeDeletedEditors,
      renderLastSend,
      checkSendReminder,
      progress,
      downloadFile,
      stamp,
    });
    // 파일 선택은 '파일 선택' 버튼을 눌렀을 때만 열고, 카드 위 드래그앤드롭만 추가 지원해요.
    document.querySelectorAll("button[data-pick]").forEach((btn) => {
      btn.onclick = () => $(btn.dataset.pick)?.click();
    });
    document.querySelectorAll("[data-drop]").forEach((box) => {
      const id = box.dataset.drop;
      box.addEventListener("dragover", (e) => {
        e.preventDefault();
        box.classList.add("is-drag");
      });
      box.addEventListener("dragleave", (e) => {
        if (!box.contains(e.relatedTarget)) box.classList.remove("is-drag");
      });
      box.addEventListener("drop", (e) => {
        e.preventDefault();
        box.classList.remove("is-drag");
        const input = $(id),
          files = e.dataTransfer?.files;
        if (!input || input.disabled || !files?.length) return;
        const dt = new DataTransfer();
        for (const f of files) {
          dt.items.add(f);
          if (!input.multiple) break;
        }
        input.files = dt.files;
        input.dispatchEvent(new Event("change"));
      });
    });

    document.querySelector(".backup-switch").onclick = (e) => {
      const target = e.target.closest("[data-backup-to]")?.dataset.backupTo;
      if (!target) return;
      $(target).focus({ preventScroll: true });
      $(target).scrollIntoView({ block: "start", behavior: app.ui.motionOff() ? "instant" : "smooth" });
    };

    return { renderLastSend, checkSendReminder, downloadFile, sendHistoryKey, recoveryKey, exportReceipts };
  };
}
