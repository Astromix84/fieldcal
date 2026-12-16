/* ui/dialogs.js */
// 통화·결제 수단·용도·영수증을 고르는 선택창.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createFieldChoices = function ({ $, fP, icon, ui, amountLabel, remember }) {
    const { currencies, pickers, receipts, paymentPrompts, purposeQuestion } = window.FieldLabels;
    // Keep the original form values as the single source for drafts, validation,
    // native fallback and exports. The sheet commits only on an explicit option tap.
    const sheet = $("choiceSheet"),
      grip = $("choiceGrip"),
      list = $("choiceList");
    let choice = null,
      drag = null;
    const getValue = (key) => (key === "quickReceipt" ? fP.receipt.value : $(key).value);
    function syncChoices() {
      for (const [key, title] of Object.entries(pickers)) {
        const button = $("choose-" + key);
        if (!button) continue;
        const value = getValue(key);
        let label;
        if (key === "quickReceipt") {
          button.closest("label").hidden = fP.biz.value === "개인" || fP.cat.value === "본인 식사" ||
            fP.hasAttribute("data-attached");
          label = value || "아직 몰라요";
        } else {
          const source = $(key);
          button.disabled = source.disabled;
          label = source.selectedOptions[0]?.text || value;
          if (key === "p3" && currencies[value]) label = currencies[value] + " (" + value + ")";
        }
        const field = button.querySelector(".choice-value");
        if (field.textContent !== label) field.textContent = label;
        button.setAttribute(
          "aria-label",
          (key === "p4" ? $("methodLabel").textContent : title) + " · " + label,
        );
      }
    }
    function useChoices(keys) {
      if (!sheet?.showModal) return;
      for (const key of keys) {
        const source = $(key);
        if (!source || $("choose-" + key)) continue;
        const receipt = key === "quickReceipt",
          button = document.createElement("button");
        button.type = "button";
        button.id = "choose-" + key;
        button.dataset.choiceFor = key;
        button.className = "choice-value-button";
        button.setAttribute("aria-haspopup", "dialog");
        button.setAttribute("aria-controls", sheet.id);
        button.setAttribute("aria-expanded", "false");
        button.innerHTML = '<span class="choice-value"></span>' + icon("ChevronDown", 18);
        if (receipt) source.replaceWith(button);
        else {
          const label = source.labels[0];
          source.before(button);
          if (label) {
            if (label.contains(source)) label.after(source);
            label.htmlFor = button.id;
          }
          source.classList.add("choice-source", "sr-only");
          source.tabIndex = -1;
          source.setAttribute("aria-hidden", "true");
        }
        button.onclick = () => openChoices(key, button);
      }
      syncChoices();
    }
    function openChoices(key, button) {
      if (sheet.open || button.disabled) return;
      const receipt = key === "quickReceipt",
        currency = key === "p3" || key === "quickCurrency";
      const values = receipt
        ? receipts
        : [...$(key).options]
            .filter((o) => !o.disabled)
            .map((o) => [
              o.value,
              currency && currencies[o.value]
                ? currencies[o.value] + " (" + o.value + ")"
                : o.value === "기타" && currency
                  ? "통화 코드 직접 입력"
                  : o.text,
            ]);
      choice = { key, button, values };
      const refund = $("pRefund").checked && fP.biz.value === "업무";
      const labels = paymentPrompts[refund ? "환불" : "업무"];
      $("choiceTitle").textContent = receipt
        ? "영수증을 가지고 있나요?"
        : currency
          ? labels.currencyQuestion
          : key === "quickUse"
            ? purposeQuestion
            : labels.methodQuestion;
      list.replaceChildren();
      for (const [i, [value, label]] of values.entries()) {
        const row = document.createElement("button");
        const current = value === getValue(key);
        row.type = "button";
        row.dataset.choiceIndex = i;
        row.setAttribute("aria-pressed", String(current));
        const name = document.createElement("span");
        name.textContent = label;
        row.append(name);
        if (current) row.insertAdjacentHTML("beforeend", icon("Check", 22));
        list.append(row);
      }
      button.setAttribute("aria-expanded", "true");
      sheet.style.removeProperty("translate");
      sheet.showModal();
      const current = list.querySelector('[aria-pressed="true"]') || list.firstElementChild;
      current?.focus({ preventScroll: true });
      list.scrollTop = current ? Math.max(0, current.offsetTop - list.offsetTop - list.clientHeight / 2) : 0;
      ui.motion.animate(
        sheet,
        [
          { transform: "translateY(28px)", opacity: 0.72 },
          { transform: "none", opacity: 1 },
        ],
        225,
      );
    }
    function resetChoice() {
      drag = null;
      sheet.style.removeProperty("translate");
      if (!choice) return;
      const opener = choice.button;
      choice = null;
      opener.setAttribute("aria-expanded", "false");
      if (opener.isConnected && opener.getClientRects().length) opener.focus({ preventScroll: true });
    }
    function closeChoices() {
      if (sheet.open) sheet.close();
      resetChoice();
    }
    sheet.addEventListener("close", () => {
      if (!sheet.open) resetChoice();
    });
    $("choiceClose").onclick = closeChoices;
    sheet.addEventListener("click", (e) => {
      if (e.target !== sheet) return;
      const r = sheet.getBoundingClientRect();
      if (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right || e.clientY > r.bottom)
        closeChoices();
    });
    list.onclick = (e) => {
      const target = e.target.closest("button[data-choice-index]");
      if (!target || !choice || !sheet.open) return;
      const { key, values } = choice;
      const [value] = values[Number(target.dataset.choiceIndex)];
      const same = value === getValue(key);
      closeChoices();
      if (same) return;
      if (key === "quickReceipt") {
        const radio = [...fP.querySelectorAll('[name="receipt"]')].find((r) => r.value === value);
        radio?.click();
        amountLabel();
        remember("pays");
      } else {
        const source = $(key);
        source.value = value;
        source.dispatchEvent(new Event("input", { bubbles: true }));
        source.dispatchEvent(new Event("change", { bubbles: true }));
        if (key === "p3" && value === "기타") $("pCurrencyCode").focus();
      }
      syncChoices();
    };
    list.onkeydown = (e) => {
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      const last = list.children.length - 1,
        i = Number(e.target.closest("button")?.dataset.choiceIndex || 0);
      const to =
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? last
            : Math.min(last, Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)));
      list.children[to]?.focus();
    };
    grip.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0 || e.target.closest("button")) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dy: 0 };
      grip.setPointerCapture?.(e.pointerId);
    };
    grip.onpointermove = (e) => {
      if (e.pointerId !== drag?.id) return;
      drag.dy = Math.max(0, e.clientY - drag.y);
      if (!ui.motionOff()) sheet.style.translate = "0 " + drag.dy + "px";
    };
    grip.onpointerup = (e) => {
      if (e.pointerId !== drag?.id) return;
      const { dy, x } = drag;
      drag = null;
      sheet.style.removeProperty("translate");
      if (dy >= 65 && dy > Math.abs(e.clientX - x) * 1.5) closeChoices();
      else if (dy) ui.motion.animate(sheet, [{ translate: "0 " + dy + "px" }, { translate: "0 0" }], 145);
    };
    grip.onlostpointercapture = grip.onpointercancel = () => {
      drag = null;
      sheet.style.removeProperty("translate");
    };
    useChoices(["p3", "p4"]);

    return {
      syncChoices,
      useChoices,
      dismiss() {
        if (choice) closeChoices();
      },
    };
  };
}

;
/* screens/quick-entry.js */
// 오늘 바로가기와 일반 지출 입력은 같은 양식을 사용해요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createQuickExpense = function ({
    $,
    fP,
    S,
    ui,
    icon,
    money,
    esc,
    expenses,
    today,
    fmt,
    openPayForDate,
    payCurrency,
    readAmount,
    currencyDigits,
    syncPayDetails,
    remember,
    validDate,
    leaveDraft,
    navigate,
  }) {
    let fast = "";
    const { transportTypes, rideIcon } = window.FieldLabels;
    const quick = $("quickEntry"),
      pay = $("tab-pay");
    const { useChoices, syncChoices, dismiss } = window.createFieldChoices({
      $,
      fP,
      icon,
      ui,
      amountLabel,
      remember,
    });
    function endQuick() {
      dismiss();
      fast = "";
      quick.inert = false;
      quick.replaceChildren();
      quick.hidden = true;
      fP.hidden = false;
      pay.classList.remove("quick-mode", "quick-saved");
      ui.syncHeader();
    }
    function amountLabel(typed = false) {
      $("lodgingMatch")?.remove();
      const s = fP.amount.value;
      const [left, right] = s.split(".");
      const cur = payCurrency();
      const value = Number(left || 0).toLocaleString("ko-KR") + (right != null ? "." + right : "");
      const unit = { EUR: "€", GBP: "£", KRW: "원" }[cur] || " " + cur;
      const output = $("quickAmount");
      if (typed && !ui.motionOff()) {
        const digit = document.createElement("span");
        digit.className = "new-digit";
        digit.textContent = value.slice(-1);
        output.replaceChildren(value.slice(0, -1), digit, unit);
        ui.motion.animate(digit, [{ opacity: 0.84 }, { opacity: 1 }], 95);
      } else output.textContent = value + unit;
      $("quickAmount").classList.toggle("lengthy", $("quickAmount").textContent.length > 9);
      $("quickAmount").classList.toggle("empty-value", !s);
      const n = readAmount(),
        places = cur === "KRW" ? 0 : currencyDigits(cur);
      const bad = right != null && (!places || right.length > places);
      $("quickError").textContent = bad
        ? places
          ? "소수점 아래 " + places + "자리까지만 적어 주세요."
          : "원화는 소수점을 지워 주세요."
        : "";
      $("quickSave").disabled = !n || bad || fP.querySelector("[type=submit]").disabled;
      $("quickSave").textContent =
        (n && !bad ? money(n, cur) + " " : "") + (S.editPay ? "수정하기" : "저장하기");
      quick.querySelector('[data-digit="."]').disabled = !places || s.includes(".");
      const own = fP.cat.value === "본인 식사";
      $("bankNote").hidden = fP.biz.value === "개인" || (!own && !["Wise", "N26"].includes(fP.paymethod.value));
      $("bankNote").textContent = own ? "내 식사비는 기록만 하고 업무비에 따로 더하지 않아요."
        : "통장 거래와 연결하면 한 번만 반영돼요.";
      $("quickInfo").textContent = [
        fP.date.value === today() ? "오늘" : fmt(fP.date.value),
        { EUR: "유로", KRW: "원", GBP: "파운드", USD: "달러" }[cur] || cur,
        fP.paymethod.value,
        ui.purpose({ biz: fP.biz.value, cat: fP.cat.value }),
        fP.hasAttribute("data-attached")
          ? "영수증 사진"
          : fP.biz.value !== "개인" && fP.receipt.value && "영수증 " + fP.receipt.value,
      ]
        .filter(Boolean)
        .join(" · ");
      syncChoices();
    }
    const opt = (key, title, values, current) =>
      `<label><span>${title}</span><select aria-label="${title}" id="${key}">${values.map(([v, t]) => `<option value="${esc(v)}" ${v === current ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
    function showQuick(name, origin) {
      if (!Object.hasOwn(expenses, name)) return;
      fast = name;
      fP.merchant.dataset.quickName = name;
      pay.classList.add("quick-mode");
      ui.syncHeader();
      fP.hidden = true;
      quick.hidden = false;
      const currency = payCurrency();
      const units = [...new Set(["EUR", "KRW", "USD", "CHF", "GBP", "PLN", "SAR", "AED", currency])].filter(
        (x) => /^[A-Z]{3}$/.test(x),
      );
      const methods = [...fP.paymethod.options].map((o) => [o.value, o.text]);
      const ride = rideIcon(name);
      const transport = expenses[name][1] === "교통";
      if (transport) $("pTransport").value = transportTypes.includes(name) ? name : "";
      const types = transport ? `<div class="transport-types" role="group" aria-label="교통수단 선택">
        ${transportTypes.map((mode) => `<button type="button" data-fast="${mode}" aria-pressed="${mode === name}">${mode}</button>`).join("")}</div>` : "";
      quick.innerHTML = `<div class="quick-head">
    <div class="q-top"><span class="ride ${ride}"><img src="${window.FcArt[ride]}" width="32" height="32" alt=""></span>
    <div class="quick-actions"><button type="button" class="btn small tint" data-quick-photo>${icon("Camera",18)} 영수증 촬영</button>
    <button type="button" class="text-link" data-full>상세 입력 ${icon("ChevronRight", 16)}</button></div></div>
    <h2 id="quickTitle">${expenses[name][0]}, 얼마였어요?</h2>
    ${types}
    <output id="quickAmount" aria-label="금액"></output></div>
    <button type="button" id="quickAdjust" aria-expanded="false" aria-controls="quickFields"><span id="quickInfo"></span><b id="changeLabel">결제 정보 변경</b></button>


    <div class="quick-fields" id="quickFields">
      <label><span>쓴 날짜</span><input id="quickDate" aria-label="쓴 날짜" type="date" required value="${esc(fP.date.value)}"></label>
      ${opt("quickCurrency", "돈의 단위", units.map((u) => [u, { EUR: "유로", KRW: "원", USD: "미국 달러", GBP: "영국 파운드" }[u] || u]).concat([["other", "다른 화폐"]]), currency)}
      ${opt("quickMethod", "결제 수단", methods, fP.paymethod.value)}
      ${opt("quickUse", "용도", Object.entries(window.FieldLabels.purposeLabels), fP.biz.value)}
      <label class="quick-receipt" hidden><span>영수증 보관</span><span id="quickReceipt"></span></label>
      <button type="button" class="btn tint quick-done" data-close-fields>금액 입력으로 돌아가기</button>
    </div>
    <p id="bankNote" class="sub-hint">연말에 통장과 연결한 뒤 업무비에 넣어요.</p>
    <p id="quickError" class="err" role="alert"></p>
    <div class="quick-pad" role="group" aria-label="금액 입력">${["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "delete"].map((k) => `<button type="button" data-digit="${k}" ${k === "delete" ? 'aria-label="한 자리 지우기"' : ""}>${k === "delete" ? icon("Delete", 25) : k}</button>`).join("")}</div>
    <button class="btn main" id="quickSave"></button>`;
      useChoices(["quickCurrency", "quickMethod", "quickUse", "quickReceipt"]);
      amountLabel();
      window.scrollTo({ top: 0, behavior: "instant" });
      const vehicle = quick.querySelector(".q-top img");
      ui.motion.carry(origin, vehicle);
    }
    function startQuick(name, button) {
      const origin = button?.querySelector(".ride img")?.getBoundingClientRect();
      if (!Object.hasOwn(expenses, name) || !openPayForDate(today())) return;
      fP.merchant.value = name;
      fP.cat.value = expenses[name][1];
      syncPayDetails();
      showQuick(name, origin);
    }
    function digit(value) {
      if (!fast || ($("quickSave").disabled && fP.querySelector("[type=submit]").disabled)) return;
      let s = fP.amount.value;
      const maxFraction = payCurrency() === "KRW" ? 0 : currencyDigits(payCurrency());
      if (value === "delete") s = s.slice(0, -1);
      else if (value === "." && !s.includes(".") && maxFraction) s = (s || "0") + ".";
      else if (/^\d$/.test(value) && (s.includes(".") ? s.split(".")[1].length < maxFraction : s.length < 10))
        s = s === "0" ? value : s + value;
      else return;
      fP.amount.value = s;
      amountLabel(value !== "delete");
      remember("pays");
    }
    function toFull(action="details") {
      endQuick();
      $("payTerms").open=action==="currency";
      ui.motion.enter(fP, 1);
      const camera = fP.querySelector("[data-camera]");
      window.scrollTo({top:0,behavior:"instant"});
      if(action==="camera") {
        camera.focus({preventScroll:true});
        camera.click();
      } else if(action==="details") {
        $("payTitle").tabIndex=-1;
        $("payTitle").focus({preventScroll:true});
      }
      remember("pays");
    }
    quick.onchange = (e) => {
      const { id, value } = e.target;
      if (id === "quickDate") {
        if (!validDate(value)) {
          e.target.value = fP.date.value;
          return;
        }
        fP.date.value = value;
        fP.date.dispatchEvent(new Event("input", { bubbles: true }));
        const cur = payCurrency();
        if (![...$("quickCurrency").options].some((o) => o.value === cur))
          $("quickCurrency").add(new Option(cur, cur));
        $("quickCurrency").value = cur;
      }
      if (id === "quickCurrency") {
        if (value === "other") {
          toFull("currency");
          ($("choose-p3") || fP.currency).focus();
          return;
        }
        const custom = ![...fP.currency.options].some((o) => o.value === value);
        fP.currency.value = custom ? "기타" : value;
        $("pCurrencyCode").value = custom ? value : "";
        fP.currency.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (id === "quickMethod") fP.paymethod.value = value;
      if (id === "quickUse") {
        fP.biz.value = value;
        $("pRefund").checked = false;
      }
      syncPayDetails();
      amountLabel();
      remember("pays");
    };
    quick.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b || b.disabled) return;
      if (transportTypes.includes(b.dataset.fast)) {
        const next = fast === b.dataset.fast ? "교통" : b.dataset.fast;
        if (!fP.merchant.value || fP.merchant.value === fast) fP.merchant.value = next;
        fast = next;
        fP.merchant.dataset.quickName = next;
        $("pTransport").value = next === "교통" ? "" : next;
        for (const el of quick.querySelectorAll("[data-fast]"))
          el.setAttribute("aria-pressed", String(el.dataset.fast === next));
        $("quickTitle").textContent = expenses[next][0] + ", 얼마였어요?";
        const ride = rideIcon(next);
        quick.querySelector(".ride").className = "ride " + ride;
        quick.querySelector(".ride img").src = window.FcArt[ride];
        ui.motion.enter(quick.querySelector(".ride"));
        if (fP.amount.value || S.editPay) remember("pays");
        return;
      }
      if (b.dataset.digit) return digit(b.dataset.digit);
      if (b.hasAttribute("data-close-fields")) {
        $("quickAdjust").click();
        $("quickAdjust").focus({ preventScroll: true });
        return;
      }
      if (b.id === "quickAdjust") {
        const expand = b.getAttribute("aria-expanded") !== "true";
        b.setAttribute("aria-expanded", String(expand));
        const types = quick.querySelector(".transport-types");
        if (types) types.hidden = expand;
        $("changeLabel").textContent = expand ? "접기" : "결제 정보 변경";
        if (expand) {
          ui.motion.enter($("quickFields"));
          $("quickFields").scrollIntoView({ block: "nearest", behavior: "instant" });
        } else {
          const pad = quick.querySelector(".quick-pad");
          if (pad.getBoundingClientRect().top < 0 || $("quickSave").getBoundingClientRect().bottom > innerHeight)
            $("quickSave").scrollIntoView({ block: "nearest", behavior: "instant" });
        }
        return;
      }
      if (b.hasAttribute("data-quick-photo")) return toFull("camera");
      if (b.hasAttribute("data-full")) return toFull();
      if (b.hasAttribute("data-quit-quick")) {
        if (leaveDraft("pays")) {
          $("payCancel").click();
          navigate("today");
        }
        return;
      }
      if (b.id === "quickSave" && readAmount()) {
        b.disabled = true;
        fP.requestSubmit();
      }
    };
    document.addEventListener("keydown", (e) => {
      if (
        !fast ||
        ui.active !== "pay" ||
        document.querySelector("dialog[open]") ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        e.target.matches("input,select,textarea")
      )
        return;
      if (/^[0-9.,]$/.test(e.key) || e.key === "Backspace") {
        e.preventDefault();
        digit(e.key === "Backspace" ? "delete" : e.key === "," ? "." : e.key);
      } else if (e.key === "Enter" && !e.target.closest("button")) {
        e.preventDefault();
        $("quickSave").click();
      }
    });
    function quickFailed(message) {
      if (!fast) return;
      quick.inert = false;
      amountLabel();
      $("quickError").textContent = message;
    }
    function quickSaved(row, editing = false) {
      pay.classList.add("quick-saved");
      ui.syncHeader();
      $("paidNotice").innerHTML = `<div class="success-icon">${icon("Check", 32)}</div>
    <h2>${esc(row.merchant)} ${esc(money(row.amount, row.currency))}<br>기록했어요</h2>
    <p>${esc(fmt(row.date) + " · " + row.method + " · " + ui.purpose(row) + (row.cat && row.cat!=="본인 식사" ? " · " + ui.category(row.cat) : ""))}</p>
    ${row.cat!=="본인 식사" && row.biz!=="개인" && ["N26", "Wise"].includes(row.method) ? '<p class="hint">연말 정리에서 통장 거래와 연결해 주세요.</p>' : ""}
    <button class="btn main" data-today>오늘 기록 보기</button>
    <div class="row"><button class="btn" data-fix>금액·날짜 수정</button><button class="btn" data-revert>${editing ? "수정 전으로" : "방금 추가 취소"}</button></div>`;
    }

    return {
      startQuick,
      showQuick,
      endQuick,
      quickSaved,
      quickFailed,
      syncChoices,
      get fast() {
        return fast;
      },
    };
  };
}

;
/* screens/trip-entry.js */
// The compact entry screens reuse the regular forms, their validators and draft storage.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createFieldEntry = function ({
    $,
    ui,
    esc,
    fS,
    fP,
    S,
    CN,
    today,
    fmt,
    dnum,
    dateCaption,
    clearStayError,
    showStayError,
    validDate,
    syncKind,
    syncDraft,
    resetStay,
    compactDates,
    leaveDraft,
    openPayForDate,
    syncPayDetails,
    payCurrency,
    readAmount,
    currencyDigits,
    goToStayForm,
    navigate,
    remember,
  }) {
    const { icon, money } = ui;
    const cal = $("tab-cal");
    let stage = 0,
      startedInCalendar = false;
    const expenses = Object.fromEntries(
      Object.entries(window.FieldLabels.rideLabels).map(([name, label]) =>
        [name, [label, window.FieldLabels.quickCats[name] || "교통"]]),
    );
    const actions = window.createQuickExpense({
      $,
      fP,
      S,
      ui,
      icon,
      money,
      esc,
      expenses,
      today,
      fmt,
      openPayForDate,
      payCurrency,
      readAmount,
      currencyDigits,
      syncPayDetails,
      remember,
      validDate,
      leaveDraft,
      navigate,
    });
    const { startQuick, showQuick, endQuick, quickSaved, quickFailed, syncChoices } = actions;
    // The standard form stays available for direct entry and editing existing trips.
    const host = $("tripActions"),
      review = $("tripReview"),
      progress = $("tripProgress");
    const groups = [
      [$("recentWrap"), ...["site", "cc", "city", "client"].map((k) => $(k).parentElement)],
      [$("s1").parentElement, $("s2").parentElement, $("rangeInfo").parentElement],
      [$("lodge").parentElement, $("dayHoursField"), $("mealPicker"), $("m1").parentElement],
      [review],
    ];
    const common = [fS.querySelector('[aria-label="종류"]'), $("changeDates"), $("dayHelp")];
    const extra = $("extraPlace");
    extra.onclick = () => {
      const open = extra.getAttribute("aria-expanded") !== "true";
      extra.setAttribute("aria-expanded", String(open));
      extra.textContent = open ? "도시와 거래처 접기" : "도시와 거래처 추가";
      if (open) ui.motion.enter($("city").parentElement);
    };
    function finishTrip() {
      dockForm();
      extra.hidden = true;
      extra.setAttribute("aria-expanded", "false");
      extra.textContent = "도시와 거래처 추가";
      delete fS.dataset.phase;
      stage = 0;
      startedInCalendar = false;
      cal.classList.remove("guided-trip", "simple-day");
      ui.syncHeader();
      progress.hidden = review.hidden = host.hidden = $("tripPrevious").hidden = true;
      $("staySave").textContent = "일정 저장";
      if (fS.lodging.value === "") fS.lodging.value = "직접결제";
      fS.lodging.querySelector("[data-ask]")?.remove();
      for (const part of [...groups.flat(), ...common, $("overlapNote"), fS.querySelector(".saveRow")])
        part.classList.remove("offstage");
      if (!S.editStay) $("stayTitle").textContent = "일정 적기";
    }
    function reviewContent() {
      const from = fS.start.value,
        end = fS.end.value || from;
      const count = dnum(end) - dnum(from) + 1;
      const dates = dateCaption(from, end);
      const line = (title, value, step, editMeals=false) =>
        `<button type="button" class="summary-line" data-stage="${step}" ${editMeals ? "data-edit-meals" : ""}><span>${title}</span><b>${esc(value)}</b>${icon("ChevronRight", 17)}</button>`;
      const daily = Object.entries(JSON.parse($("stayDays").value || "{}"))
        .filter(([d]) => d >= from && d <= end)
        .map(([, answers]) => answers);
      const meals = $("mealSummary").textContent;
      const hours = fS.lodging.value === "숙박없음" || count === 1;
      const hourNames = { over8: "8시간 초과", upTo8: "8시간 이하", unknown: "아직 모름" };
      const base = fS.dayHours.value || "unknown";
      const duration = $("dailyHoursToggle").checked
        ? Object.entries(hourNames)
            .map(([id, name]) => {
              const days = daily.reduce(
                (sum, d) => sum + Number((d.dayHours || base) === id) - Number(base === id),
                base === id ? count : 0,
              );
              return days ? name + " " + days + "일" : "";
            })
            .filter(Boolean)
            .join(" · ")
        : hourNames[base];
      review.innerHTML =
        line(
          "현장",
          [CN[fS.country.value], fS.city.value, fS.site.value.trim(), fS.client.value]
            .filter(Boolean)
            .join(" · "),
          1,
        ) +
        line("기간", dates + " (" + count + "일)", 2) +
        (count > 1 ? line("숙소", fS.lodging.selectedOptions[0].textContent, 3) : "") +
        (hours ? line("외출 시간", duration, 3) : "") +
        (meals ? line("포함된 식사", meals, 3, true) : "") +
        (fS.memo.value ? line("메모", fS.memo.value, 3) : "");
    }
    function tripStage(n) {
      const prev = stage;
      stage = n;
      window.FieldUsage.note("trip_" + n);
      fS.dataset.phase = String(n);
      extra.hidden = n !== 1;
      if (n === 1 && (fS.city.value.trim() || fS.client.value.trim())) {
        extra.setAttribute("aria-expanded", "true");
        extra.textContent = "도시와 거래처 접기";
      }
      cal.classList.add("guided-trip");
      progress.hidden = host.hidden = false;
      review.hidden = n !== 4;
      ui.syncHeader();
      clearStayError();
      $("stayTitle").textContent = [
        "",
        "어느 현장에 가세요?",
        "언제부터 언제까지인가요?",
        "숙소를 알려 주세요",
        "출장 내용을 확인해 주세요",
      ][n];
      const single = fS.start.value === (fS.end.value || fS.start.value);
      if (n === 3 && single) $("stayTitle").textContent = "외출 시간을 알려 주세요";
      progress.innerHTML = `<div class="line-title"><b>출장 ${n} / 4</b><button type="button" class="text-link" data-direct>한 화면에서 입력</button></div><progress value="${n}" max="4" aria-label="출장 입력 단계"></progress>`;
      for (const el of common) el.classList.add("offstage");
      for (const [i, group] of groups.entries())
        for (const el of group) el.classList.toggle("offstage", i + 1 !== n);
      if (single) $("lodge").parentElement.classList.add("offstage");
      $("overlapNote").classList.toggle("offstage", n < 3);
      fS.querySelector(".saveRow").classList.toggle("offstage", n !== 4);
      $("stayCancel").hidden = true;
      $("staySave").textContent = "출장 저장";
      if (n === 4) reviewContent();
      host.innerHTML = `<button class="btn" type="button" data-stage="${n - 1}">${n === 1 ? "취소" : "이전"}</button>${n < 4 ? '<button class="btn main" type="button" data-next-step>다음</button>' : ""}`;
      host.hidden = n === 4;
      $("tripPrevious").hidden = n !== 4;
      if (prev && prev !== n) {
        const way = n > prev ? 1 : -1;
        ui.motion.enter($("stayTitle"), way);
        ui.motion.enter(n === 4 ? review : fS.querySelector(".grid"), way);
        ui.motion.progress(progress.querySelector("progress"), prev);
      }
      $("stayTitle").focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    }

    const previous = document.createElement("button");
    previous.id = "tripPrevious";
    previous.type = "button";
    previous.className = "btn";
    previous.dataset.stage = "3";
    previous.textContent = "이전";
    previous.hidden = true;
    $("staySave").before(previous);
    function tripNext() {
      const error = showStayError;
      if (stage === 1 && !fS.site.value.trim()) return error(fS.site, "현장 이름을 적어 주세요.");
      if (stage === 2) {
        if (!validDate(fS.start.value)) return error(fS.start, "첫날을 확인해 주세요.");
        if (fS.end.value && (!validDate(fS.end.value) || fS.end.value < fS.start.value))
          return error(fS.end, "마지막 날은 첫날과 같거나 뒤여야 해요.");
        if (!fS.end.value) fS.end.value = fS.start.value;
      }
      if (stage === 3 && fS.end.value !== fS.start.value && !fS.lodging.value)
        return error(fS.lodging, "숙소를 어떻게 했는지 골라 주세요.");
      syncKind();
      tripStage(stage + 1);
      remember("stays");
    }
    function prepareLodging() {
      if (ui.prefs.lodging !== "ask" || fS.lodging.querySelector("[data-ask]")) return;
      const ask = new Option("선택해 주세요", "");
      ask.dataset.ask = "";
      ask.disabled = true;
      fS.lodging.add(ask);
      fS.lodging.value = "";
    }
    function startTrip(keepDates = false) {
      if (!keepDates) {
        if (!leaveDraft("stays")) return;
        resetStay();
      }
      startedInCalendar = ui.active === "cal";
      compactDates(false);
      fS.kind.value = "출장";
      if (!fS.lodging.value) prepareLodging();
      fS.hidden = false;
      $("openStay").hidden = true;
      navigate("cal");
      syncDraft(true);
      tripStage(1);
      if (startedInCalendar) ui.motion.enter(fS);
    }
    function direct() {
      const old = fS.lodging.value;
      finishTrip();
      if (!old) {
        prepareLodging();
        fS.lodging.value = "";
      }
      $("stayCancel").hidden = false;
      syncKind();
      goToStayForm();
    }
    // This is the same validated form used by the calendar, temporarily shown above Today.
    const daySheet = document.createElement("dialog");
    daySheet.id = "daySheet";
    daySheet.setAttribute("aria-labelledby", "stayTitle");
    daySheet.setAttribute("data-noswipe", "");
    const whereFormGoes = document.createComment("day editor");
    fS.before(whereFormGoes);
    daySheet.innerHTML = '<img class="art" width="54" height="54" alt=""><div class="day-date"></div>';
    document.querySelector("main").append(daySheet);
    function dockForm() {
      if (fS.parentNode !== daySheet) return;
      whereFormGoes.after(fS);
      fS.hidden = true;
      if (daySheet.open) daySheet.close();
    }
    daySheet.addEventListener("close", () => {
      if (fS.parentNode !== daySheet || daySheet.open) return;
      if ($("staySave").disabled) {
        daySheet.showModal();
        return;
      }
      if (fS.memo.value.trim()) {
        dockForm();
        cal.classList.remove("simple-day");
        $("stayTitle").textContent = "일정 적기";
        $("staySave").textContent = "일정 저장";
        fS.hidden = false;
        $("openStay").hidden = true;
        remember("stays");
        toastDay("메모는 일정 이어 쓰기에 남겨뒀어요");
        return;
      }
      $("stayCancel").click();
    });
    function toastDay(msg) {
      window.FieldCal?.toast(msg);
    }
    daySheet.addEventListener("cancel", (e) => {
      if ($("staySave").disabled) e.preventDefault();
    });
    daySheet.addEventListener("click", (e) => {
      if (e.target !== daySheet || $("staySave").disabled) return;
      const rect = daySheet.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
        daySheet.close();
    });
    function startDay(kind) {
      if (kind === "출장") {
        startTrip();
        return;
      }
      if (!leaveDraft("stays") || daySheet.open) return;
      resetStay();
      fS.kind.value = kind;
      syncKind();
      cal.classList.add("simple-day");
      daySheet.querySelector("img").src = window.FcArt[kind === "재택" ? "laptop" : "beach"];
      daySheet.querySelector(".day-date").textContent = new Date(today() + "T12:00").toLocaleDateString(
        "ko-KR",
        { month: "long", day: "numeric", weekday: "long" },
      );
      $("stayTitle").textContent = kind === "재택" ? "재택근무를 기록할까요?" : "휴무로 기록할까요?";
      $("staySave").textContent = kind + " 저장";
      $("stayCancel").hidden = false;
      daySheet.append(fS);
      fS.hidden = false;
      daySheet.showModal();
      $("stayTitle").focus({ preventScroll: true });
      daySheet.scrollTop = 0;
    }

    $("startTrip").onclick = () => startTrip(true);
    $("todayBox").onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.kind) startDay(b.dataset.kind);
      if (b.dataset.fast) startQuick(b.dataset.fast, b);
      if (b.hasAttribute("data-today-pay") && openPayForDate(today())) {
        fP.cat.value = "기타";
        syncPayDetails();
      }
    };
    fS.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b || !stage) return;
      if (b.hasAttribute("data-direct")) return direct();
      if (b.hasAttribute("data-next-step")) return tripNext();
      if (b.dataset.stage) {
        const n = Number(b.dataset.stage);
        if (!n) {
          if (leaveDraft("stays")) {
            const stayHere = startedInCalendar;
            $("stayCancel").click();
            if (!stayHere) ui.goBack();
          }
        } else {
          tripStage(n);
          if (b.hasAttribute("data-edit-meals")) {
            $("mealPicker").open = true;
            const summary = $("mealPicker").querySelector("summary");
            summary.focus({preventScroll:true});
            summary.scrollIntoView({block:"center"});
          }
          remember("stays");
        }
      }
    });
    function restore(d) {
      if (d.quick && Object.hasOwn(expenses, d.quick) && fP.merchant.value === d.quick) showQuick(d.quick);
      if (d.stage >= 1 && d.stage <= 4 && fS.kind.value === "출장") {
        compactDates(false);
        if (!fS.lodging.value) prepareLodging();
        tripStage(Number(d.stage));
      }
    }
    function previousStep() {
      if (stage <= 1) return false;
      tripStage(stage - 1);
      remember("stays");
      return true;
    }
    return {
      endQuick,
      startQuick,
      showQuick,
      quickSaved,
      quickFailed,
      finishTrip,
      startTrip,
      prepareLodging,
      tripNext,
      restore,
      previousStep,
      syncChoices,
      get startedInCalendar() {
        return startedInCalendar;
      },
      get stage() {
        return stage;
      },
      get fast() {
        return actions.fast;
      },
    };
  };
}
