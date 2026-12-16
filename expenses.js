/* screens/expenses.js */
// 지출 입력과 수정, 저장 후 되돌리기, 통화와 영수증 세부 항목을 처리해요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createFieldExpenses = function ({
    $,
    S,
    app,
    esc,
    today,
    uid,
    shiftDate,
    fmt,
    toast,
    dirty,
    isManualPay,
    vibrateStep,
    showTab,
    editingOriginal,
    put,
    del,
    parkDraft,
    leaveDraft,
    clearDraftData,
  }) {
    const { supplierRegions, germanRates, foreignVat, validDate, currencyDigits, paymentAmount } =
      window.FieldRecordValues;
    let returnDate = "",
      pendingPay = null;
    /* ── 결제 메모 ── */
    const fP = $("fPay");
    let lodgingOverride = "";
    function clearLodgingMatch() {
      $("lodgingMatch")?.remove();
      lodgingOverride = "";
    }
    // 일정의 ‘내가 냄’은 지출을 만들지 않아요. 같은 금액을 또 적을 때만 기존 기록을 보여 줘요.
    function checkLodgingMatch(o) {
      if (o.biz !== "업무" || o.cat !== "숙박" || S.editPay) return false;
      const matches = S.pays.filter((p) => isManualPay(p) && p.cat === "숙박" && p.biz === o.biz &&
        p.date === o.date && p.currency === o.currency && p.method === o.method && p.amount === o.amount);
      if (!matches.length) return false;
      const key = JSON.stringify([o.date, o.currency, o.method, o.amount, matches.map((m) => [m.id, m.saved])]);
      if (key === lodgingOverride) { clearLodgingMatch(); return false; }
      clearLodgingMatch();
      const block = document.createElement("section");
      block.id = "lodgingMatch";
      block.className = "full";
      block.setAttribute("role", "status");
      const title = document.createElement("strong");
      title.textContent = "같은 날 같은 금액의 숙박비가 있어요";
      block.append(title);
      for (const item of matches) {
        const see = document.createElement("button");
        see.type = "button";
        see.className = "btn small tint";
        see.textContent = item.merchant + " · " + app.ui.money(item.amount, item.currency) + " 보기";
        see.onclick = () => {
          if (!editPay(item.id, true)) return;
          clearLodgingMatch();
          fP.scrollIntoView({ block: "start" });
        };
        block.append(see);
      }
      const separate = document.createElement("button");
      separate.type = "button";
      separate.className = "btn small";
      separate.textContent = "다른 결제로 추가";
      separate.onclick = () => {
        window.FieldUsage.note("duplicate_add");
        lodgingOverride = key;
        fP.requestSubmit();
      };
      // 새 결제는 위쪽에, 처음 저장을 누른 자리는 기존 결제 확인 또는 취소로 둬요.
      block.insertBefore(separate, title.nextElementSibling);
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "btn small";
      cancel.textContent = "금액 다시 적기";
      cancel.onclick = () => {
        clearLodgingMatch();
        if (app.entry.fast) $("quickSave").focus({ preventScroll: true });
        else { fP.amount.focus(); fP.amount.select(); }
      };
      block.append(cancel);
      window.FieldUsage?.note("duplicate_prompt");
      if (app.entry.fast) {
        $("quickSave").disabled = false;
        $("quickSave").before(block);
      } else fP.querySelector(".saveRow").before(block);
      block.scrollIntoView({ block: "center" });
      cancel.focus({ preventScroll: true });
      return true;
    }
    const { purposeLabels, purposeQuestion, category } = window.FieldLabels;
    $("purposeQuestion").textContent = purposeQuestion;
    for (const radio of fP.querySelectorAll('[name="biz"]'))
      radio.nextElementSibling.textContent = purposeLabels[radio.value];
    for (const button of fP.querySelectorAll("[data-pay-cat]"))
      button.textContent = category(button.dataset.payCat);
    for (const option of fP.cat.options) option.textContent = category(option.value);
    const { transportTypes } = window.FieldLabels;
    for (const name of transportTypes) $("pTransport").add(new Option(name, name));
    const payKind = () => (fP.biz.value === "개인" ? "개인" : $("pRefund").checked ? "환불" : "업무");
    function updatePrompts(kind, taxDetails) {
      const personal = kind === "개인",
        refund = kind === "환불";
      const labels = window.FieldLabels.paymentPrompts[kind];
      const sample = window.FieldExamples.paymentExamples(kind, fP.cat.value, payCurrency());
      $("payTitle").textContent = labels.noun + (S.editPay ? " 수정" : " 추가");
      fP.querySelector('label[for="p1"]').textContent = labels.date;
      fP.querySelector('label[for="p2"]').textContent = labels.amount;
      fP.amount.placeholder = sample.amount;
      $("methodLabel").textContent = labels.method;
      fP.merchant.setAttribute(
        "list",
        personal ? "personalMerchants" : refund ? "refundMerchants" : "merchants",
      );
      fP.querySelector('label[for="p5"]').textContent = labels.merchant;
      fP.merchant.placeholder = sample.merchant;
      fP.memo.placeholder = sample.memo;
      $("costQuestion").textContent = labels.cost;
      $("payMoreTitle").textContent = "추가 정보";
      const meal = !personal && fP.cat.value === "본인 식사";
      const selected = category(fP.cat.value);
      $("payPurposeValue").textContent = refund ? "돌려받은 돈" : personal ? "개인 지출" : meal ? "기록용" : "일하면서 쓴 돈";
      fP.querySelector('[name="biz"][value="업무"] + span').textContent = meal ? "내 식사비 · 기록용" : purposeLabels.업무;
      $("payCategoryTitle").textContent = refund ? "환불 항목" : "비용 항목";
      $("payCategoryValue").textContent = selected ? [selected,fP.cat.value==="교통" && $("pTransport").value].filter(Boolean).join(" · ") : "선택해 주세요";
      $("payCategoryValue").classList.toggle("not-picked",!selected);
      const date=fP.date.value;
      const cur=payCurrency() || "통화 선택";
      $("payUnit").textContent=cur;
      $("payTerms").querySelector("summary strong").textContent=refund?"환불 정보":"결제 정보";
      $("payTermsValue").textContent=[!validDate(date)?"날짜 확인":date===today()?"오늘":
        date.slice(0,4)===today().slice(0,4)?fmt(date):date,cur,fP.paymethod.value].filter(Boolean).join(" · ");
      fP.querySelector("label[for=pRegion]").textContent = refund ? "처음 결제한 곳" : "어디에서 샀나요?";
      $("invoiceDateHint").textContent = refund
        ? "환불받은 날과 다를 때만 적어요."
        : "결제일과 다를 때만 적어요.";
      fP.querySelector('[type="submit"]').textContent = S.editPay ? "수정 내용 저장" : labels.noun + " 저장";
    }
    const euCountries = new Set(
      "AT BE BG HR CY CZ DK EE FI FR GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "),
    );
    const currencyRegion = {
      PLN: "EU",
      CZK: "EU",
      HUF: "EU",
      DKK: "EU",
      SEK: "EU",
      RON: "EU",
      SAR: "EU 밖",
      CHF: "EU 밖",
      GBP: "EU 밖",
      USD: "EU 밖",
      KRW: "EU 밖",
      AED: "EU 밖",
      QAR: "EU 밖",
    };
    function payCurrency() {
      return fP.currency.value === "기타" ? $("pCurrencyCode").value.trim().toUpperCase() : fP.currency.value;
    }
    const tripCurrencies = Object.fromEntries(
      Object.entries({
        EUR: "DE FR NL BE LU AT IT ES PT GR HR FI IE",
        SAR: "SA",
        CHF: "CH",
        GBP: "GB",
        PLN: "PL",
        AED: "AE",
        QAR: "QA",
        KRW: "KR",
        USD: "US",
        CZK: "CZ",
        DKK: "DK",
        SEK: "SE",
        NOK: "NO",
        HUF: "HU",
        RON: "RO",
        TRY: "TR",
        JPY: "JP",
        CNY: "CN",
        SGD: "SG",
        INR: "IN",
        KWD: "KW",
        OMR: "OM",
        BHD: "BH",
      }).flatMap(([currency, codes]) => codes.split(" ").map((code) => [code, currency])),
    );
    let currencyTouched = false,
      otherCatExpanded = false;
    function payTripCountry() {
      const stays = S.stays.filter((s) => s.start <= fP.date.value && fP.date.value <= s.end);
      const countries = new Set(
        stays.map((s) => (s.kind === "출장" ? String(s.country || "XX").split("-")[0] : "XX")),
      );
      if (!countries.size) return "";
      const [code] = countries;
      return countries.size === 1 && Object.hasOwn(tripCurrencies, code) ? code : "XX";
    }
    function regionSuggestion() {
      const code = payTripCountry();
      if (code === "XX") return null;
      if (code)
        return { region: code === "DE" ? "독일" : euCountries.has(code) ? "EU" : "EU 밖", source: "출장지" };
      const region = currencyRegion[payCurrency()];
      return region ? { region, source: "통화" } : null;
    }
    function syncTripCurrency() {
      const auto = !S.editPay && !currencyTouched;
      const suggested = auto && tripCurrencies[payTripCountry()];
      if (auto) {
        const currency = suggested || "EUR";
        fP.currency.value = [...fP.currency.options].some((o) => o.value === currency) ? currency : "기타";
        $("pCurrencyCode").value = fP.currency.value === "기타" ? currency : "";
      }
      $("payCurrencyHint").hidden = !suggested;
    }
    function syncPayCategory() {
      const selected = fP.cat.value, toggle = $("payOtherCat");
      const existing = new Map([...fP.querySelectorAll("[data-pay-cat]")].map((b) => [b.dataset.payCat,b]));
      for (const option of fP.cat.options) {
        if (!option.value) continue;
        let b = existing.get(option.value);
        if (!b) {
          b = document.createElement("button");
          b.type = "button";
          b.className = "pay-cat";
          b.dataset.payCat = option.value;
          b.dataset.extra = "true";
          b.textContent = option.text;
          toggle.before(b);
        }
        const active = option.value === selected;
        b.hidden = Boolean(b.dataset.extra) && !otherCatExpanded && !active;
        b.setAttribute("aria-pressed", String(active));
        existing.delete(option.value);
      }
      for (const stale of existing.values()) if (stale.dataset.extra) stale.remove();
      toggle.textContent = otherCatExpanded ? "접기 ▴" : "더 보기 ▾";
      toggle.setAttribute("aria-expanded", String(otherCatExpanded));
    }
    fP.querySelector(".pay-cats").onclick = (e) => {
      const button = e.target.closest("button");
      if (!button) return;
      if (button.id === "payOtherCat") otherCatExpanded = !otherCatExpanded;
      else {
        if (fP.querySelector(".pay-cats[aria-errormessage]")) clearPayError();
        const prior = fP.cat.value;
        fP.cat.value = button.dataset.payCat;
        if (prior !== fP.cat.value) {
          const name = fP.merchant.value;
          if (!S.editPay && name === fP.merchant.dataset.quickName) fP.merchant.value = "";
          delete fP.merchant.dataset.quickName;
          $("pTransport").value = "";
        }
        otherCatExpanded = false;
      }
      syncPayDetails();
    };
    let priorHint = null;
    function setPayOptions(select, choices, selected) {
      const options = select.options;
      if (
        options.length !== choices.length ||
        choices.some(([value, label], i) => options[i].value !== value || options[i].text !== label)
      ) {
        select.replaceChildren(...choices.map(([value, label]) => new Option(label, value)));
      }
      const value = choices.some(([v]) => v === selected) ? selected : choices[0][0];
      if (select.value !== value) select.value = value;
    }
    function syncPayDetails(regionValue = $("pRegion").value, vatValue = $("pVat").value) {
      if ($("lodgingMatch")) clearLodgingMatch();
      syncTripCurrency();
      syncPayCategory();
      const kind = payKind(),
        business = kind !== "개인";
      if (!business) $("payCurrencyHint").hidden = true;
      const ownMeal = business && fP.cat.value === "본인 식사",
        taxDetails = business && !ownMeal;
      for (const el of fP.querySelectorAll("[data-business]")) el.hidden = !business;
      for (const el of fP.querySelectorAll("[data-tax-detail]")) el.hidden = !taxDetails;
      $("payCurrencyField").hidden = fP.currency.value !== "기타";
      $("transportField").hidden = !business || fP.cat.value !== "교통";
      const region = $("pRegion"),
        vat = $("pVat"),
        hint = priorHint || regionSuggestion();
      const choices = hint
        ? [
            ["auto", `${hint.region} · ${hint.source} 추천`],
            ["", "잘 모르겠어요"],
          ]
        : [["auto", "잘 모르겠어요"]];
      setPayOptions(region, choices.concat(supplierRegions.map((r) => [r, r])), regionValue);
      const effective = region.value === "auto" ? hint?.region : region.value;
      const rates = effective === "독일" ? germanRates : effective ? foreignVat : [];
      setPayOptions(
        vat,
        [["", "잘 모르겠어요"], ...rates.map((r) => [r, r.replace("VAT", "부가세")])],
        vatValue,
      );
      vat.disabled = !effective;
      const warnings = [];
      if (!effective) warnings.push("구매한 곳을 고르면 부가세율을 적을 수 있어요.");
      if (effective && effective !== "독일")
        warnings.push("해외 영수증은 연말에 Sorted에서 현지 부가세와 독일 부가세(역과세)를 확인해 주세요.");
      if (fP.receipt.value === "없음") warnings.push("영수증이 없으면 부가세 공제가 어려울 수 있어요.");
      $("ownMealHint").hidden = !ownMeal;
      $("payTaxHint").hidden = !taxDetails || !warnings.length;
      $("payTaxHint").textContent = warnings.join(" ");
      const badge = $("payMoreSummary"),
        refund = kind === "환불";
      updatePrompts(kind, taxDetails);
      app.photos.sync();

      const regionText = region.value === "auto" && hint ? hint.region + "(추천)" : effective || "";
      const vatText = vat.value
        ? germanRates.includes(vat.value)
          ? "부가세 " + vat.value
          : vat.value.replace("VAT", "부가세")
        : "";
      const summary = taxDetails
        ? [region.value!=="auto" && regionText, vatText, $("pInvoiceDate").value && "청구서 " + fmt($("pInvoiceDate").value),
           !app.photos.ids.length && fP.receipt.value && "영수증 " + fP.receipt.value, $("pSeparate").checked && "별도 결제"]
        : [];
      if ($("p7").value.trim()) summary.push("메모 있음");
      badge.textContent = summary.filter(Boolean).join(" · ");
      badge.hidden = !badge.textContent;
      badge.dataset.tone = !business
        ? "private"
        : refund
          ? "refund"
          : supplierRegions.includes(region.value) && vat.value && !ownMeal
            ? "confirmed"
            : "";
      const amount = readAmount();
      const rate = region.value === "독일" && germanRates.includes(vat.value) ? parseInt(vat.value, 10) : null;
      const threshold = rate === null ? 800 : 800 * (1 + rate / 100);
      const asset =
        kind === "업무" &&
        fP.cat.value === "장비·소모품" &&
        payCurrency() === "EUR" &&
        Math.round(amount * 100) > Math.round(threshold * 100);
      $("assetHint").hidden = !asset;
      $("assetHint").textContent = asset
        ? "800€가 넘는 장비는 한 번에 비용 처리할지 나눠서 처리할지 Sorted에서 확인하세요."
        : "";
      const method = fP.paymethod.value,
        bankHint = $("payBankHint");
      const linked = S.editPay && S.pays.some((p) => p.id === S.editPay && p.txKey);
      const bankPayment = taxDetails && ["N26", "Wise"].includes(method) && !linked;
      $("separateField").hidden = !S.editPay || !bankPayment;
      bankHint.hidden = !bankPayment || (!$("separateField").hidden && $("pSeparate").checked);
      bankHint.textContent = bankHint.hidden
        ? ""
        : `연말에 ${method} 통장의 ${refund ? "환불" : "결제"} 내역과 연결해 주세요.`;
      $("separateLabel").textContent = refund
        ? "N26·Wise 통장에 없는 환불이에요"
        : "N26·Wise 통장에 없는 결제예요";
      app.entry.syncChoices();
    }
    function clearPayError() {
      const error = $("payErr"),
        field = fP.querySelector('[aria-errormessage="payErr"]');
      error.textContent = "";
      if (!field) return;
      field.removeAttribute("aria-invalid");
      field.removeAttribute("aria-errormessage");
      fP.querySelector(".saveRow").before(error);
    }
    function showPayError(field, message) {
      window.FieldUsage.note("pay_invalid");
      if (app.entry.fast) {
        app.entry.quickFailed(message);
        return;
      }
      const error = $("payErr");
      const part=field.closest("details.pay-part");
      if (part) part.open=true;
      if (field === fP.amount) field.closest(".money-line").after(error);
      else if (field.closest(".pay-cats")) field.closest(".pay-cats").before(error);
      else field.after(error);
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-errormessage", "payErr");
      error.textContent = message;
      (field.querySelector("[data-pay-cat]") || field).focus({ preventScroll: true });
      field.scrollIntoView({ block: "center" });
    }
    fP.addEventListener("input", (e) => {
      if (e.target === fP.merchant) delete fP.merchant.dataset.quickName;
      if (e.target.name === "biz" && fP.biz.value === "개인") $("pRefund").checked = false;
      if (
        e.target.getAttribute("aria-errormessage") === "payErr" ||
        e.target.name === "biz" ||
        e.target === fP.currency
      )
        clearPayError();
      if (["p3", "pCurrencyCode"].includes(e.target.id)) currencyTouched = true;
      if (["p1", "p3", "pCurrencyCode"].includes(e.target.id)) priorHint = null;
      if (
        ["p1", "p2", "p3", "p4", "p5", "pCurrencyCode", "pRefund"].includes(e.target.id) ||
        e.target.name === "biz"
      )
        $("pSeparate").checked = false;
      syncPayDetails();
    });
    fP.addEventListener("change", (e) => {
      if (["p3", "pCurrencyCode"].includes(e.target.id)) currencyTouched = true;
      if (e.target === $("pTransport") &&
          (!fP.merchant.value || fP.merchant.value === fP.merchant.dataset.quickName)) {
        fP.merchant.value = $("pTransport").value || "교통";
        fP.merchant.dataset.quickName = fP.merchant.value;
      }
      syncPayDetails();
    });
    function resetPay(date = today()) {
      payListOrigin = null;
      $("taxHelp").open = false;
      app.entry.endQuick();
      clearDraftData("pays");
      returnDate = "";
      fP.cat.querySelector("option[data-legacy]")?.remove();
      app.photos.set();
      fP.reset();
      delete fP.merchant.dataset.quickName;
      $("amountHint").textContent = "";
      S.editPay = null;
      editingOriginal.pays = null;
      priorHint = null;
      currencyTouched = false;
      otherCatExpanded = false;
      try {
        const method = localStorage.getItem(window.FieldKeys.lastMethod);
        if ([...fP.paymethod.options].some((o) => o.value === method)) fP.paymethod.value = method;
      } catch {}
      if (app.ui.prefs.method !== "recent") fP.paymethod.value = app.ui.prefs.method;
      $("payCancel").hidden = true;
      clearPayError();
      fP.date.value = date;
      for (const section of fP.querySelectorAll("details.pay-part")) section.open = false;
      syncPayDetails("auto", "");
    }
    function openPayForDate(date) {
      // Starting a separate expense from Today or a calendar day keeps the previous draft.
      if (!parkDraft("pays")) return;
      resetPay(date);
      returnDate = date;
      $("paidNotice").hidden = true;
      showTab("pay");
      return true;
    }
    $("payDateQuick").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-pday]");
      if (!btn) return;
      if (fP.date.hasAttribute("aria-errormessage")) clearPayError();
      fP.date.value = shiftDate(today(), Number(btn.dataset.pday));
      priorHint = null;
      $("pSeparate").checked = false;
      syncPayDetails();
    });
    fP.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (app.photos.pending) {
        toast("사진을 보관하고 있어요. 잠시 뒤 저장해 주세요.");
        return;
      }
      clearPayError();
      let amt = readAmount();
      const raw = fP.amount.value.trim();
      if (
        payCurrency() !== "KRW" &&
        currencyDigits(payCurrency()) === 2 &&
        /^[1-9]\d{0,2}[,.]\d{3}$/.test(raw)
      ) {
        const decimal = paymentAmount(raw);
        const whole = Number(raw.replace(/[,.]/, ""));
        const picker = document.createElement("dialog");
        picker.className = "backupCompare";
        picker.id = "amountChoice";
        picker.setAttribute("aria-labelledby", "amountQuestion");
        picker.innerHTML =
          '<form method="dialog"><h2 id="amountQuestion">어느 금액인가요?</h2><p>' +
          esc(raw + " " + payCurrency()) +
          '</p><div class="row">' +
          [decimal, whole]
            .map(
              (v) =>
                '<button class="btn tint" value="' +
                v +
                '">' +
                v.toLocaleString("ko-KR", { minimumFractionDigits: 2 }) +
                " " +
                esc(payCurrency()) +
                "</button>",
            )
            .join("") +
          '<button value="" class="btn" autofocus>다시 적기</button></div></form>';
        document.body.append(picker);
        window.FieldUsage.note("amount_choice");
        picker.showModal();
        await new Promise((resolve) => (picker.onclose = resolve));
        picker.remove();
        if (!picker.returnValue) {
          fP.amount.focus();
          fP.amount.select();
          return;
        }
        amt = Number(picker.returnValue);
        fP.amount.value = String(amt);
        amountPreview();
      }
      if (!fP.date.value) return showPayError(fP.date, "날짜를 골라 주세요.");
      if (!validDate(fP.date.value))
        return showPayError(
          fP.date,
          (payKind() === "환불" ? "환불일" : "결제일") + "의 연도를 네 자리로 적어 주세요.",
        );
      if (
        fP.biz.value !== "개인" &&
        fP.cat.value !== "본인 식사" &&
        $("pInvoiceDate").value &&
        !validDate($("pInvoiceDate").value)
      ) {
        return showPayError($("pInvoiceDate"), "청구서 날짜의 연도를 네 자리로 적어 주세요.");
      }
      const currency = payCurrency();
      if (amt === null) {
        const tip =
          currency === "EUR"
            ? "0.01유로 이상으로 적어 주세요."
            : currency === "KRW"
              ? "원화는 소수점 없이 적어 주세요."
              : "금액과 소수점 위치를 확인해 주세요.";
        return showPayError(fP.amount, raw ? tip : "금액을 적어 주세요.");
      }
      if (!/^[A-Z]{3}$/.test(currency))
        return showPayError(
          $("pCurrencyCode"),
          "화폐 단위를 영문 세 글자로 적어 주세요. 예를 들어 체코 코루나는 CZK예요.",
        );
      if (!fP.merchant.value.trim())
        return showPayError(
          fP.merchant,
          payKind() === "환불" ? "무엇을 환불받았는지 적어 주세요." : "가게 이름이나 쓴 곳을 적어 주세요.",
        );
      if (payKind() !== "개인" && !fP.cat.value)
        return showPayError(fP.querySelector(".pay-cats"), "비용 항목을 하나 골라 주세요.");
      const wasEdit = !!S.editPay;
      if (wasEdit && editingOriginal.pays?.id !== S.editPay) {
        $("payErr").textContent = "편집할 결제를 다시 열어 주세요.";
        return;
      }
      const o = {
        id: S.editPay || uid(),
        date: fP.date.value,
        amount: amt,
        currency,
        merchant: fP.merchant.value.trim(),
        biz: payKind(),
        cat: fP.cat.value,
        method: fP.paymethod.value,
        memo: fP.memo.value.trim(),
        receipt: fP.receipt ? fP.receipt.value : "",
        saved: new Date().toISOString(),
      };
      if (o.cat === "교통" && transportTypes.includes($("pTransport").value))
        o.transport = $("pTransport").value;
      if (o.biz === "개인") {
        o.cat = "";
        o.receipt = "";
      } else if (o.cat === "본인 식사") {
        Object.assign(o, {
          region: "",
          regionHint: "",
          vat: "",
          invoiceDate: "",
          receipt: "",
          separatePayment: false,
        });
      } else {
        const pick = $("pRegion").value;
        o.region = supplierRegions.includes(pick) ? pick : "";
        o.regionHint = pick === "auto" ? (priorHint || regionSuggestion())?.region || "" : "";
        o.vat = $("pVat").value;
        o.invoiceDate = $("pInvoiceDate").value;
        o.separatePayment = !$("separateField").hidden && $("pSeparate").checked;
      }
      if (app.photos.ids.length) {
        o.photos = app.photos.ids;
        o.receipt = "있음";
      }
      const previous = S.editPay && S.pays.find((m) => m.id === S.editPay);
      if (
        previous?.linkedManual &&
        previous.txKey &&
        ["date", "amount", "currency", "merchant", "biz", "method"].every((k) => o[k] === previous[k])
      ) {
        o.txKey = previous.txKey;
        o.signedAmount = previous.signedAmount;
        o.linkedManual = true;
      }
      const save = fP.querySelector('[type="submit"]');
      if (save.disabled) return;
      if (checkLodgingMatch(o)) return;
      save.disabled = true;
      const rapid = app.entry.fast;
      fP.inert = true;
      if (rapid) $("quickEntry").inert = true;
      try {
        const expected = editingOriginal.pays;
        const started = performance.now();
        if (o.photos) await app.photos.verify(o.photos);
        await put("pays", o, { expected, expectNew: !wasEdit });
        window.FieldUsage.note(wasEdit ? "pay_edited" : "pay_saved");
        if (performance.now() - started > 1000) window.FieldUsage.note("slow_save");
        try {
          localStorage.setItem(window.FieldKeys.lastMethod, o.method);
        } catch {}
        const back = returnDate;
        resetPay();
        pendingPay = { o, previous };
        const notice = $("paidNotice");
        notice.hidden = false;
        const action = o.cat==="본인 식사" ? (o.biz==="환불"?"내 식사비 환불":"내 식사비")+" · 기록용"
          : o.biz === "환불" ? "환불받음" : o.biz === "개인" ? "개인 지출 저장" : "지출 저장";
        const savedMessage =
          fmt(o.date) +
          " · " +
          app.ui.payName(o.merchant) +
          " " +
          app.ui.money(o.amount, o.currency) +
          " " +
          action;
        notice.innerHTML =
          '<strong class="confirmed-pay">' +
          app.ui.icon("CircleCheck", 21) +
          esc(savedMessage) +
          '</strong><div class="row"><button class="btn small tint" data-again>' +
          fmt(o.date) +
          ' 지출 추가</button><button class="btn small" data-back>달력 보기</button><button class="btn small" data-revert>' +
          (previous ? "수정 전으로" : "방금 추가 취소") +
          "</button></div>";
        $("savedResult").replaceChildren(document.createTextNode(savedMessage));
        if (rapid && o.date === today() && app.ui.active === "pay") {
          notice.hidden = true;
          pendingPay = null;
          S.recentPay = o;
          S.previousPay = previous || null;
          showTab("today");
          vibrateStep();
          const line = $("todayBox").querySelector(".just");
          if (line) {
            if (
              line.getBoundingClientRect().bottom >
              innerHeight - document.querySelector("nav.tabs").offsetHeight
            )
              line.scrollIntoView({ block: "center", behavior: "instant" });
            line.querySelector("[data-undo-fast]").focus({ preventScroll: true });
            app.ui.motion.saved(line);
          }
          return;
        }
        if (rapid) app.entry.quickSaved(o, !!previous);
        if (app.ui.active === "pay") {
          app.ui.motion.enter(notice);
          app.ui.motion.saved(notice);
        }
        if (app.ui.active === "pay") window.scrollTo({ top: 0, behavior: "instant" });
        vibrateStep();
        if (back) {
          returnDate = o.date;
          fP.date.value = o.date;
          syncPayDetails();
        }
      } catch (error) {
        window.FieldUsage.note("pay_failed");
        $("payErr").textContent = error.message + (wasEdit && !S.editPay ? "" : " 입력 내용은 그대로예요.");
      } finally {
        fP.inert = false;
        save.disabled = false;
        if (rapid && app.entry.fast) app.entry.quickFailed($("payErr").textContent);
      }
    });
    $("paidNotice").onclick = async (e) => {
      const b = e.target.closest("button");
      if (!b || !pendingPay) return;
      const { o, previous } = pendingPay;
      if (b.hasAttribute("data-fix")) {
        editPay(o.id);
        return;
      }
      if (b.hasAttribute("data-today")) {
        app.entry.endQuick();
        $("paidNotice").hidden = true;
        showTab("today");
        return;
      }
      if (b.hasAttribute("data-again")) openPayForDate(o.date);
      else if (b.hasAttribute("data-back")) {
        showTab("cal");
        app.monthBoard.showSaved(o.date);
        $("calBoard").scrollIntoView();
      } else
        try {
          if (previous) await put("pays", previous, { expected: o });
          else await del("pays", o.id, { expected: o, quiet: true });
          if ($("tab-pay").classList.contains("quick-saved")) {
            app.entry.endQuick();
            showTab("today");
          }
          window.FieldUsage.note("pay_undo");
          toast("방금 저장을 되돌렸어요");
        } catch (err) {
          toast(err.message);
          return;
        }
      $("paidNotice").hidden = true;
    };
    $("todayBox").addEventListener("click", async (e) => {
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      if (validDate(b.dataset.weekDay || b.dataset.homeReview || "")) {
        const d = b.dataset.weekDay || b.dataset.homeReview;
        showTab("cal");
        if (app.entry.stage || $("tab-cal").classList.contains("simple-day")) return;
        $("backYear").hidden = true;
        app.monthBoard.showSaved(d, { fromWeek: true });
        const panel = $("calDayDetail").hidden ? $("calDraftBar") : $("calDayDetail");
        if (!panel.hidden) {
          panel.focus({ preventScroll: true });
          if (
            panel.getBoundingClientRect().bottom >
            innerHeight - document.querySelector("nav.tabs").offsetHeight
          )
            panel.scrollIntoView({ block: "center" });
        }
        return;
      }
      if (b.dataset.fastFix && b.dataset.fastFix === S.recentPay?.id) {
        const origin = b.querySelector(".ride img")?.getBoundingClientRect();
        if (editPay(b.dataset.fastFix, true)) {
          showTab("pay");
          app.entry.showQuick(fP.merchant.value, origin);
        }
        return;
      }
      if (!b.dataset.undoFast || b.dataset.undoFast !== S.recentPay?.id) return;
      const target = S.recentPay,
        previous = S.previousPay;
      const oldRow = b.closest(".line-item");
      const oldHeight = oldRow.offsetHeight;
      b.disabled = true;
      try {
        if (previous) await put("pays", previous, { expected: target });
        else await del("pays", target.id, { expected: target, quiet: true });
        if (S.recentPay === target) {
          S.recentPay = null;
          S.previousPay = null;
          if (app.ui.active === "today") {
            app.ui.render();
            if (previous) app.ui.motion.enter($("todayBox").querySelector(".bill-edit"));
            else app.ui.motion.collapse($("todayBox").querySelector(".rides"), oldHeight);
          }
        }
        window.FieldUsage.note("pay_undo");
        toast(previous ? "수정 전 금액과 내용으로 되돌렸어요" : "방금 적은 지출을 되돌렸어요");
        $("todayBox").querySelector("[data-fast]")?.focus({ preventScroll: true });
      } catch (error) {
        b.disabled = false;
        toast(error.message);
      }
    });

    let payListOrigin = null;
    function cancelPayEdit() {
      const origin = payListOrigin;
      resetPay();
      if (origin?.id) {
        const item = [...$("payList").children].find((el) => el.dataset.id === origin.id);
        if (item) {
          item.open = true;
          window.scrollTo({ top: origin.y, behavior: "instant" });
          item.querySelector("summary").focus({ preventScroll: true });
        }
      }
    }
    $("payCancel").onclick = cancelPayEdit;
    function openReviewPay(id) {
      const row = S.pays.find((o) => o.id === id && isManualPay(o));
      if (!row) {
        toast("지출 기록을 다시 확인해 주세요.");
        return;
      }
      if (!editPay(row.id, true)) return;
      showTab("pay");
      $("payMoreDetails").open = true;
      const check = $("separateField").hidden ? $("choose-p4") || fP.paymethod : $("pSeparate");
      check.focus({ preventScroll: true });
      check.scrollIntoView({ block: "center" });
    }
    function editPay(id, fromReview = false) {
      clearLodgingMatch();
      const o = S.pays.find((x) => x.id === id);
      if (!o) return;
      if ((o.txKey && !o.linkedManual) || o.memo === "연말 정리에서 표시") return;
      if (dirty.has("pays") && id === S.editPay && editingOriginal.pays === o) {
        if (!fromReview) fP.scrollIntoView();
        return true;
      }
      if (!leaveDraft("pays")) return;
      app.entry.endQuick();
      payListOrigin = null;
      returnDate = "";
      $("paidNotice").hidden = true;
      editingOriginal.pays = o;
      clearPayError();
      fP.cat.querySelector("option[data-legacy]")?.remove();
      if (o.cat && ![...fP.cat.options].some((option) => option.value === o.cat)) {
        const legacy = new Option(o.cat, o.cat);
        legacy.dataset.legacy = "true";
        fP.cat.add(legacy);
      }
      S.editPay = id;
      fP.date.value = o.date;
      fP.amount.value = o.amount;
      fP.merchant.value = o.merchant;
      delete fP.merchant.dataset.quickName;
      fP.biz.value = o.biz === "개인" ? "개인" : "업무";
      fP.cat.value = o.cat || "";
      $("pTransport").value = o.transport ||
        (o.cat === "교통" && transportTypes.includes(o.merchant) ? o.merchant : "");
      fP.paymethod.value = o.method;
      fP.memo.value = o.memo || "";
      $("pRefund").checked = o.biz === "환불";
      app.photos.set(o.photos);
      const currency = String(o.currency || "EUR")
        .trim()
        .toUpperCase();
      fP.currency.value = [...fP.currency.options].some((option) => option.value === currency)
        ? currency
        : "기타";
      $("pCurrencyCode").value = fP.currency.value === "기타" && currency !== "기타" ? currency : "";
      priorHint = o.regionHint ? { region: o.regionHint, source: "기존" } : null;
      $("pInvoiceDate").value = o.invoiceDate || "";
      otherCatExpanded = false;
      for (const section of fP.querySelectorAll("details.pay-part")) section.open = false;
      $("pSeparate").checked = !!o.separatePayment;
      fP.receipt.value = o.receipt || "";
      syncPayDetails(o.region || (priorHint ? "auto" : ""), o.vat || "");
      amountPreview();
      $("payCancel").hidden = false;
      if (!fromReview) {
        fP.scrollIntoView({
          behavior:
            app.ui.motionOff() || Math.abs(fP.getBoundingClientRect().top) > innerHeight ? "instant" : "smooth",
        });
        app.ui.motion.enter(fP);
      }
      return true;
    }

    function readAmount() {
      const cur = payCurrency(),
        digits = currencyDigits(cur);
      let text = fP.amount.value.trim();
      if (cur === "KRW") {
        if (!/^(?:\d+|\d{1,3}(?:[,.]\d{3})+)$/.test(text) || (text.includes(",") && text.includes(".")))
          return null;
        text = text.replace(/[,.]/g, "");
      } else if (/^\d{1,3}(?:,\d{3})+\.\d+$/.test(text)) text = text.replaceAll(",", "");
      else if (/^\d{1,3}(?:\.\d{3})+,\d+$/.test(text)) text = text.replaceAll(".", "");
      else if (/^[1-9]\d{0,2}[.,]\d{3}$/.test(text) && digits === 2 && text.endsWith("000")) return null;
      return paymentAmount(text, digits);
    }
    function amountPreview() {
      const v = readAmount();
      const raw=fP.amount.value.trim();
      const exact=/^\d+(?:[.,]\d{1,2})?$/.test(raw) && Number(raw.replace(",","."))===v;
      $("amountHint").textContent = !raw || exact
        ? ""
        : v === null
          ? "통화와 구분자를 확인해 주세요"
          : v.toLocaleString("ko-KR", { maximumFractionDigits: currencyDigits(payCurrency()) }) +
            " " +
            payCurrency();
    }
    fP.addEventListener("input", amountPreview);
    for (const part of fP.querySelectorAll("details.pay-part")) {
      part.addEventListener("toggle",()=>{
        if (part.open && app.ui?.active==="pay") app.ui.motion.enter(part.querySelector(".pay-part-body"));
      });
    }
    function restoreFields(d, val) {
      if (fP.cat.value === "교통" && !val("pTransport") && transportTypes.includes(d.quick))
        $("pTransport").value = d.quick;
      returnDate = d.returnDate || "";
      currencyTouched = true;
      $("payMoreDetails").open = !!d.detailsOpen;
      $("payTerms").open = !!d.termsOpen;
      $("payCategory").open = !!d.categoryOpen;
      // Previous versions put refunds in a third purpose radio.
      if (!d.fields.some(([id]) => id === "pRefund")) {
        const refund = d.fields.some(
          ([, name, value, checked]) => name === "biz" && value === "환불" && checked,
        );
        if (refund) fP.biz.value = "업무";
        $("pRefund").checked = refund;
      }
      app.photos.set(d.photos || d.orig?.photos || [], d.receiptBefore);
      syncPayDetails(val("pRegion"), val("pVat"));
      amountPreview();
    }

    return {
      fP,
      resetPay,
      editPay,
      openReviewPay,
      cancelPayEdit,
      syncPayDetails,
      amountPreview,
      openPayForDate,
      payCurrency,
      readAmount,
      restoreFields,
      get returnDate() {
        return returnDate;
      },
      get hasOrigin() {
        return !!payListOrigin;
      },
      rememberOrigin(id, y) {
        payListOrigin = { id, y };
      },
      closeNotice() {
        pendingPay = null;
        $("paidNotice").hidden = true;
      },
    };
  };
}
