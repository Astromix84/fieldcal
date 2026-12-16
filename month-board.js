/* screens/month-board.js */
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createMonthBoard = function ({
    state,
    today,
    shiftDate,
    fmt,
    validDate,
    dnum,
    countries,
    esc,
    isManualPay,
    getDateMode,
    stayForDay,
    answer,
    editPayment,
    newStay,
    clearFormDates,
    goToForm,
    editStay,
    nextFrom,
    openPayForDate,
    saveHome,
    withLatestRecords,
    toast,
    vibrateStep,
  }) {
    const $ = (id) => document.getElementById(id);
    const weekday = (iso) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;
    const longDate = (iso, year = true) =>
      (year ? iso.slice(0, 4) + "년 " : "") + Number(iso.slice(5, 7)) + "월 " + Number(iso.slice(8)) + "일";
    const withYear = (iso, year) => (year ? iso.slice(0, 4) + "년 " + fmt(iso) : fmt(iso));
    function period(a, b) {
      const crosses = a.slice(0, 4) !== b.slice(0, 4);
      return (
        withYear(a, crosses || a.slice(0, 4) !== month.slice(0, 4)) +
        (a === b ? "" : " – " + withYear(b, crosses))
      );
    }
    let month = today().slice(0, 7),
      selected = "",
      homeMode = false,
      saving = false;
    let draft = { start: "", end: "", active: false };
    let schedule = new Map(),
      cells = new Map(),
      warnings = [];
    const picked = new Set();
    const needsHours = (s) =>
      s.kind === "출장" &&
      (s.start === s.end || s.lodging === "숙박없음") &&
      !["over8", "upTo8"].includes(s.dayHours);

    function adjacentMonth(step, base = month) {
      const first = base + "-01";
      return shiftDate(first, step < 0 ? -1 : 31).slice(0, 7);
    }
    function dayInfo(iso, stays, pays) {
      const entry = schedule.get(iso);
      const records = stays.filter((s) => s.start <= iso && iso <= s.end).map((s) => stayForDay(s, iso));
      const trip = entry?.trip;
      const arrival = trip && entry.trips.length === 2 && !entry.reason && records.length === 2;
      let warning = "";
      if (records.length > 1 && !arrival)
        warning = entry?.reason?.includes("겹침") ? entry.reason : "일정이 겹쳐요";
      else if (records.some(needsHours)) warning = `${fmt(iso)}에 8시간 넘게 집을 비웠나요?`;
      const type = warning ? "warn" : entry?.rest ? "rest" : trip ? "trip" : entry?.home ? "home" : "";
      let tag = { warn: "확인", rest: "휴무", home: "재택" }[type] || "";
      if (type === "trip") {
        const country = (trip.country || "XX").split("-")[0];
        const border = arrival && records.some((s) => (s.country || "XX").split("-")[0] !== country);
        tag = (border ? "→" : "") + country;
      }
      return { records, trip, type, tag, warning, payCount: pays.get(iso) || 0 };
    }
    function nextSiteButton(stay, fromList = false) {
      const next = schedule.get(stay.end)?.trips?.find((row) =>
        row.id !== stay.id && row.start === stay.end && row.end > stay.end);
      if (next) {
        if (!fromList && selected === stay.end) return "";
        return `<button type="button" class="stay-next" data-linked="${esc(next.id)}" ${fromList ? 'data-act="linked"' : ""}>
          <span data-destination>다음 현장 · ${esc(next.site || next.city || fmt(next.start))}</span>
          <span>보기 ${window.fieldIcon("ChevronRight", 17)}</span>
        </button>`;
      }
      const action = fromList ? 'data-act="next"' : `data-next="${esc(stay.id)}"`;
      return `<button type="button" class="stay-next" ${action}>
        <span>다음 현장 추가</span>
        <span>${esc(fmt(stay.end))}부터 ${window.fieldIcon("ChevronRight", 17)}</span>
      </button>`;
    }
    function showLinked(id) {
      const stay = state.stays.find((row) => row.id === id);
      if (!stay || !validDate(stay.start)) return;
      month = stay.start.slice(0, 7);
      selected = stay.start;
      render();
      const panel = $("calDayDetail");
      const row = [...panel.querySelectorAll("[data-edit]")].find((el) => el.dataset.edit === id);
      (row || panel).focus({ preventScroll: true });
      (row || panel).scrollIntoView({ block: "center", behavior: "instant" });
    }
    function detail() {
      const panel = $("calDayDetail"),
        day = cells.get(selected);
      panel.hidden = !day || (!day.records.length && !day.payCount) || (homeMode && !day.warning);
      if (panel.hidden) {
        panel.replaceChildren();
        return;
      }
      const oneStay = day.records.length === 1;
      const addPay = `<button class="btn small" type="button" data-pay>${fmt(selected)} 지출 추가</button>`;
      const lines = day.records.map((stay) => {
        const trip = stay.kind === "출장";
        const place = trip
          ? [countries[stay.country] || stay.country, stay.city, stay.site].filter(Boolean).map(esc).join(" · ")
          : "";
        const meals = [stay.b && "아침", stay.l && "점심", stay.d && "저녁"].filter(Boolean).join("·");
        const hours =
          (stay.start === stay.end || stay.lodging === "숙박없음") &&
          (stay.dayHours === "over8" ? "8시간 초과" : stay.dayHours === "upTo8" ? "8시간 이하" : "");
        const info = trip ? [hours, meals && "포함된 식사 " + meals].filter(Boolean).join(" · ") : "";
        return `<p><span class="pill ${trip ? "blue" : stay.kind === "재택" ? "ok" : "gray"}">${esc(stay.kind)}</span> ${period(stay.start, stay.end)} ${place}</p>
        ${info ? `<p>${fmt(selected)} · ${info}</p>` : ""}
        <div class="row day-actions">
          <button class="btn small" type="button" data-edit="${esc(stay.id)}">${oneStay ? "일정" : esc(stay.site || stay.kind)} 수정</button>
          ${oneStay ? addPay : ""}
          ${trip ? `<details class="date-options">
            <summary>기간 변경</summary>
            <div class="row"><button class="btn small" type="button" data-extend="${esc(stay.id)}">마지막 날 변경</button>
            <button class="btn small" type="button" data-move="${esc(stay.id)}">일정 전체 옮기기</button></div>
          </details>
          ${nextSiteButton(stay)}` : ""}
        </div>`;
      });
      const unknown = day.records.length === 1 && day.records.find(needsHours);
      const quick = unknown
        ? `<div class="row"><button class="btn small tint" data-hours="over8">8시간 초과</button><button class="btn small" data-hours="upTo8">8시간 이하</button><button class="btn small" data-later>${fmt(selected)} 건너뛰기</button></div>`
        : "";
      const progress = warnings.includes(selected)
        ? `<br>이달 확인할 날 ${warnings.length}일 중 ${warnings.indexOf(selected) + 1}번째`
        : "";
      const payments = state.pays
        .filter((p) => p.date === selected && isManualPay(p))
        .map(
          (p) =>
            '<button type="button" class="dayBill" data-bill="' +
            esc(p.id) +
            '">' +
            esc(window.FieldCal.ui.payName(p.merchant) + " · " + (p.cat || p.biz)) +
            " <b>" +
            (p.biz === "환불" ? "환불 " : "") +
            esc(window.FieldCal.ui.money(p.amount, p.currency)) +
            "</b></button>",
        )
        .join("");
      const mode = state.editStay && getDateMode();
      const canMoveHere = !homeMode && mode === "move" && day.records.length && selected !== draft.start;
      const canEndHere =
        !homeMode &&
        mode !== "move" &&
        draft.active &&
        selected !== draft.end &&
        (selected > draft.start || (mode === "end" && selected === draft.start && draft.end !== draft.start));
      const showList = state.stays.length && !state.editStay && $("fStay").hidden;
      panel.innerHTML = `<div class="cal-detail-head"><h3>${fmt(selected)} 일정</h3><button class="cal-detail-close" data-close type="button" aria-label="${showList ? "일정 요약 닫고 목록 보기" : "일정 요약 닫기"}">${showList ? '<span class="all-stays">목록 보기</span>' : "×"}</button></div>
      ${day.warning ? `<p class="cal-day-warning">${day.warning}${progress}</p>` : ""}${quick}${lines.join("")}
      ${day.payCount ? `<p>지출 기록 ${day.payCount}건</p>` : ""}${payments}
      ${!oneStay || canMoveHere || canEndHere ? `<div class="row">${oneStay ? "" : addPay}
      ${canMoveHere ? `<button class="btn small main" type="button" data-draft-move="${selected}">이 날로 이동</button>` : ""}
      ${canEndHere ? `<button class="btn small main" type="button" data-draft-end="${selected}">${fmt(selected)}을 마지막 날로</button>` : ""}</div>` : ""}`;
    }
    function setDraftRange(start, end, { active = true, jumpMonth = false } = {}) {
      draft = { start: start || "", end: end || start || "", active: Boolean(active && validDate(start)) };
      if (jumpMonth && validDate(start) && !start.startsWith(month)) {
        month = start.slice(0, 7);
        selected = "";
      }
      render();
    }
    function clearDraft() {
      setDraftRange("", "", { active: false });
    }
    function renderAside(now) {
      const intro = $("calIdle");
      if (!$("calDayDetail").hidden || homeMode || getComputedStyle(intro).display === "none") {
        intro.replaceChildren();
        return;
      }
      const entries = [...cells.entries()].filter(
        ([iso, d]) => iso.startsWith(month) && (d.records.length || d.payCount),
      );
      if (!entries.length) {
        intro.replaceChildren();
        return;
      }
      const upcoming = entries.filter(([iso]) => iso >= now),
        earlier = entries.filter(([iso]) => iso < now).reverse();
      const shortcuts = [...upcoming, ...earlier]
        .slice(0, 4)
        .map(([iso, d]) => {
          const name = d.warning
            ? "확인할 일정"
            : d.records.length
              ? d.trip?.site || d.records[0].kind
              : "지출만 기록";
          return `<button type="button" data-inspect="${iso}"><span>${fmt(iso)}</span><b>${esc(name)}</b>${d.payCount ? `<small>지출 ${d.payCount}건</small>` : ""}</button>`;
        })
        .join("");
      intro.innerHTML = `<h3>날짜별 기록</h3>${shortcuts}`;
    }
    $("calIdle").onclick = (e) => {
      const iso = e.target.closest("[data-inspect]")?.dataset.inspect;
      if (!iso || !cells.has(iso) || homeMode) return;
      selected = iso;
      render();
      $("calDayDetail").focus({ preventScroll: true });
    };
    // The next month's preview must never change the current selection or its records.
    function view(month, preview = false) {
      const first = month + "-01",
        last = shiftDate(adjacentMonth(1, month) + "-01", -1);
      const start = shiftDate(first, -weekday(first)),
        end = shiftDate(last, 6 - weekday(last));
      const stays = state.stays.filter((s) => s.start <= end && s.end >= start);
      const pays = new Map();
      for (const p of state.pays)
        if (p.date >= start && p.date <= end && isManualPay(p)) pays.set(p.date, (pays.get(p.date) || 0) + 1);
      const counts = { trip: 0, home: 0, rest: 0 };
      const buttons = [],
        now = today(),
        cells = new Map(),
        warnings = [];
      const showDraft = !homeMode && draft.active && validDate(draft.end) && draft.end >= draft.start;
      const draftTags = { single: "선택", start: "시작", end: "끝" };
      const draftLabels = { single: "선택한 날짜", start: "선택 시작일", mid: "선택 기간", end: "선택 끝일" };
      for (let iso = start; iso <= end; iso = shiftDate(iso, 1)) {
        const day = dayInfo(iso, stays, pays),
          other = !iso.startsWith(month);
        cells.set(iso, day);
        if (!other) {
          if (day.warning) warnings.push(iso);
          const kinds = new Set(day.records.map((s) => s.kind));
          if (kinds.has("출장")) counts.trip++;
          if (kinds.has("재택")) counts.home++;
          if (kinds.has("휴무")) counts.rest++;
        }
        let position = "";
        if (showDraft && iso >= draft.start && iso <= draft.end) {
          if (draft.start === draft.end) position = "single";
          else if (iso === draft.start) position = "start";
          else if (iso === draft.end) position = "end";
          else position = "mid";
        }
        const weekDay = weekday(iso);
        // Only an actual draft or a multi-day pick is pressed. Inspecting an existing
        // record just expands a separate detail panel, independently of today's date.
        const chosen = homeMode ? picked.has(iso) : Boolean(position);
        const canOpen = !!(day.records.length || day.payCount) && (!homeMode || !!day.warning);
        const expanded = !preview && canOpen && iso === selected;
        const classes = [
          "cal-day",
          day.type && "is-" + day.type,
          other && "is-other",
          now === iso && "is-today",
          expanded && "is-selected",
          homeMode && chosen && "is-picked",
          day.payCount && "has-pay",
          weekDay === 5 && "is-sat",
          weekDay === 6 && "is-sun",
          position && "is-draft-" + position,
        ];
        if (day.type === "trip" && day.trip.start !== day.trip.end)
          classes.push(iso === day.trip.start ? "is-start" : iso === day.trip.end ? "is-end" : "is-between");
        const weekend = homeMode && weekDay >= 5;
        const tag = day.warning
          ? "확인"
          : homeMode && chosen
            ? "✓재택"
            : draftTags[position] || day.tag || (now === iso ? "오늘" : weekend ? "주말" : "");
        const contents = `<span class="cal-num">${Number(iso.slice(-2))}</span><span class="cal-tag">${esc(tag)}</span>`;
        if (preview) {
          buttons.push(`<span class="${classes.filter(Boolean).join(" ")}">${contents}</span>`);
          continue;
        }
        const tripName =
          day.trip &&
          [countries[day.trip.country], day.trip.country, day.tag.startsWith("→") ? "이동" : "출장"]
            .filter(Boolean)
            .join(" ");
        const description = [
          now === iso && "오늘",
          longDate(iso) + " " + "월화수목금토일"[weekDay] + "요일",
          day.warning,
          draftLabels[position],
          homeMode && chosen ? "재택 선택" : tripName || day.tag,
          weekend && "주말은 평일 재택 선택을 취소한 뒤 날짜별로 기록",
          day.payCount && `지출 기록 ${day.payCount}건`,
        ]
          .filter(Boolean)
          .join(" · ");
        const relation = canOpen ? `aria-controls="calDayDetail" aria-expanded="${expanded}"` : "";
        buttons.push(`<button type="button" class="${classes.filter(Boolean).join(" ")}" data-date="${iso}" aria-label="${esc(description)}" aria-pressed="${chosen}" ${relation} ${iso === now ? 'aria-current="date"' : ""}>
        ${contents}</button>`);
      }
      return { now, counts, cells, warnings, pays, showDraft, html: buttons.join("") };
    }
    function render() {
      const oldFocus = document.activeElement?.dataset.date;
      const data = view(month);
      const { now, counts, pays, showDraft } = data;
      cells = data.cells;
      warnings = data.warnings;
      $("calBoard").classList.toggle("is-home-mode", homeMode);
      const heading = month.slice(0, 4) + "년 " + Number(month.slice(5)) + "월";
      if ($("calMonthLabel").textContent !== heading) $("calMonthLabel").textContent = heading;
      $("calNowLabel").textContent =
        "오늘 " +
        longDate(now, month.slice(0, 4) !== now.slice(0, 4)) +
        " (" +
        "월화수목금토일"[weekday(now)] +
        ")";
      $("calMonthSummary").innerHTML =
        `<span>출장 ${counts.trip}일</span><span class="home">재택 ${counts.home}일</span>${counts.rest ? `<span class="rest">휴무 ${counts.rest}일</span>` : ""}${pays.size ? '<span class="pay-key">지출 있음</span>' : ""}${warnings.length ? `<button type="button" id="calCheck">확인할 날 ${warnings.length}일</button>` : ""}`;
      $("calGrid").innerHTML = data.html;
      if (oldFocus) $("calGrid").querySelector(`[data-date="${oldFocus}"]`)?.focus({ preventScroll: true });
      $("calHomeMode").setAttribute("aria-pressed", String(homeMode));
      // The selection bar already has a cancel button.
      $("calHomeMode").hidden = homeMode;
      $("calDraftBar").hidden = homeMode || !draft.active;
      if (!$("calDraftBar").hidden) {
        const single = draft.start === draft.end;
        const dates = period(draft.start, draft.end);
        const days = dnum(draft.end) - dnum(draft.start) + 1;
        let hint;
        if (!showDraft) hint = "끝날이 첫날보다 빨라요.";
        else if (state.editStay) hint = single ? `수정 중 · ${dates}` : `수정 중 · ${dates} (${days}일)`;
        else if (single)
          hint =
            longDate(draft.start, draft.start.slice(0, 4) !== month.slice(0, 4)) +
            " 선택 · 여러 날이면 마지막 날도 눌러 주세요";
        else if (
          draft.start.slice(0, 7) === draft.end.slice(0, 7) &&
          draft.start.slice(0, 4) === month.slice(0, 4)
        ) {
          hint = longDate(draft.start, false) + " ~ " + Number(draft.end.slice(8)) + "일 · " + days + "일간";
        } else hint = dates + " · " + days + "일간";
        if ($("calDraftText").textContent !== hint) $("calDraftText").textContent = hint;
        $("calDraftClear").hidden = Boolean(state.editStay);
      }
      $("calHomeBar").hidden = $("calHomeActions").hidden = !homeMode;
      $("calHomeSave").textContent = picked.size ? `선택한 ${picked.size}일 재택 저장` : "재택 저장";
      $("calHomeSave").disabled = saving || !picked.size;
      $("calBoard").inert = saving;
      detail();
      renderAside(now);
      // Keep just the day's action when its detail is already open within this range.
      $("blankPayment").hidden =
        !showDraft || (!$("calDayDetail").hidden && selected >= draft.start && selected <= draft.end);
      if (showDraft) $("blankPayment").textContent = period(draft.start, draft.start) + " 지출 추가";
    }
    function selectDay(iso) {
      const day = cells.get(iso);
      if (!day) return;
      const nextSelected = day.records.length || day.payCount ? iso : "";
      if (
        !homeMode &&
        !day.records.length &&
        draft.active &&
        draft.start === iso &&
        draft.end === iso &&
        month === iso.slice(0, 7) &&
        selected === nextSelected
      )
        return;
      month = iso.slice(0, 7);
      if (homeMode) {
        selected = "";
        if (day.records.length)
          toast(
            day.records.every((s) => s.kind === "재택")
              ? "이미 재택으로 적혀 있어요"
              : "이미 일정이 있는 날이에요",
          );
        else if (weekday(iso) >= 5) toast("주말 재택은 취소 후 날짜를 눌러 ‘일정 입력’에서 적어 주세요");
        else {
          if (picked.has(iso)) picked.delete(iso);
          else picked.add(iso);
          vibrateStep();
        }
        render();
        return;
      }
      selected = nextSelected;
      if (day.records.length) {
        render();
        window.FieldCal.ui.motion.enter($("calDayDetail"));
        reveal();
        return;
      }
      // 날짜 이동에서는 당일 출장도 누른 날짜가 새 첫날이다.
      const moving = state.editStay && getDateMode() === "move";
      const extend = !moving && draft.active && draft.start === draft.end && iso > draft.start;
      newStay(extend ? draft.start : iso, iso);
    }
    if (window.ResizeObserver) {
      const observer = new ResizeObserver(() => {
        if (!$("calBoard").getClientRects().length) return;
        renderAside(today());
      });
      observer.observe($("calBoard").querySelector(".cal-main"));
    }
    function reveal() {
      const panel = $("calDayDetail");
      if (!panel.hidden && panel.getBoundingClientRect().top > innerHeight - 160)
        panel.scrollIntoView({ block: "center" });
    }
    function advance() {
      if (warnings.length) selected = warnings[(warnings.indexOf(selected) + 1) % warnings.length];
      render();
      reveal();
    }
    function setHomeMode(on) {
      const keyboard = document.activeElement === $(on ? "calHomeMode" : "calHomeCancel");
      homeMode = on;
      if (!on) picked.clear();
      selected = "";
      vibrateStep();
      render();
      if (keyboard) {
        const focus = on
          ? $("calGrid").querySelector('[aria-current="date"]') || $("calGrid").querySelector("button")
          : $("calHomeMode");
        focus?.focus({ preventScroll: true });
      }
    }
    function markSelection(iso) {
      const ui = window.FieldCal.ui;
      if (ui.motionOff() || document.hidden) return;
      const grid = $("calGrid"),
        day = grid.querySelector(`[data-date="${iso}"][aria-pressed="true"]`);
      if (!day) return;
      // The actual value, outline and accessible label are already updated. Animate only the paint.
      const span = day.classList.contains("is-draft-end") ? [...grid.querySelectorAll(".is-draft-mid")] : [];
      const sweep = Math.min(180, span.length * 32);
      span.forEach((cell, i) => {
        ui.motion.animate(
          cell,
          [{ backgroundColor: "var(--card)" }, { backgroundColor: "var(--blue-bg)" }],
          145,
          { delay: (i * sweep) / span.length, fill: "backwards" },
        );
      });
      const wash = document.createElement("span");
      wash.className = "date-wash";
      wash.setAttribute("aria-hidden", "true");
      day.prepend(wash);
      const pulse = ui.motion.animate(
        wash,
        [
          { clipPath: "circle(5% at center)", opacity: 0 },
          { clipPath: "circle(42% at center)", opacity: 0.22, offset: 0.42 },
          { clipPath: "circle(75% at center)", opacity: 0 },
        ],
        260,
        { delay: sweep, fill: "backwards" },
      );
      if (pulse)
        pulse.finished.then(
          () => wash.remove(),
          () => wash.remove(),
        );
      else wash.remove();
    }
    $("calGrid").onclick = (e) => {
      const b = e.target.closest("[data-date]");
      if (!b) return;
      selectDay(b.dataset.date);
      markSelection(b.dataset.date);
    };
    $("calMonthSummary").onclick = (e) => {
      if (!e.target.closest("#calCheck")) return;
      advance();
    };
    $("calDayDetail").onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.hours) {
        const row = cells.get(selected)?.records.find(needsHours);
        if (row) answer(row.id, selected, b.dataset.hours);
      } else if (b.hasAttribute("data-later")) {
        if (selected === warnings.at(-1)) {
          selected = "";
          render();
          $("calCheck")?.focus();
        } else advance();
        toast(`아직 확인할 날이 ${warnings.length}일 있어요. 달력의 ‘확인할 날’에서 다시 볼 수 있어요.`);
      } else if (b.dataset.extend) editStay(b.dataset.extend, "end");
      else if (b.dataset.move) editStay(b.dataset.move, "move");
      else if (b.dataset.bill) editPayment(b.dataset.bill);
      else if (b.dataset.edit) editStay(b.dataset.edit);
      else if (b.dataset.linked) showLinked(b.dataset.linked);
      else if (b.dataset.next) nextFrom(b.dataset.next);
      else if (b.hasAttribute("data-pay")) openPayForDate(selected);
      else if (b.dataset.draftMove) newStay(b.dataset.draftMove, b.dataset.draftMove);
      else if (b.dataset.draftEnd) newStay(draft.start, b.dataset.draftEnd);
      else if (b.hasAttribute("data-close")) {
        const listClick = e.isTrusted && b.querySelector(".all-stays") && $("fStay").hidden;
        const stayId = listClick && cells.get(selected)?.records[0]?.id;
        const iso = selected;
        selected = "";
        render();
        if (listClick) {
          const list = $("stayList");
          const row =
            [...list.querySelectorAll("[data-id]")].find((el) => el.dataset.id === stayId) ||
            list.querySelector("[data-id]");
          if (row) {
            row.tabIndex = -1;
            row.focus({ preventScroll: true });
            row.scrollIntoView({
              block: "center",
              behavior: window.FieldCal.ui.motionOff() ? "instant" : "smooth",
            });
            return;
          }
        }
        $("calGrid").querySelector(`[data-date="${iso}"]`)?.focus({ preventScroll: true });
      }
    };
    $("calGoForm").onclick = goToForm;
    $("calDraftClear").onclick = () => {
      const before = draft.start;
      clearFormDates();
      clearDraft();
      ($("calGrid").querySelector(`[data-date="${before}"]`) || $("calToday")).focus({ preventScroll: true });
    };
    function turnMonth(target, swiping = false) {
      const direction = month === target ? 0 : month < target ? 1 : -1;
      month = target;
      selected = "";
      render();
      if (direction && !swiping) window.FieldCal.ui.motion.enter($("calGrid"), direction);
    }
    $("calPrev").onclick = () => turnMonth(adjacentMonth(-1));
    $("calNext").onclick = () => turnMonth(adjacentMonth(1));
    $("calToday").onclick = () => {
      turnMonth(today().slice(0, 7));
      const day = $("calGrid").querySelector('[aria-current="date"]');
      day?.focus({ preventScroll: true });
      if (day) {
        const r = day.getBoundingClientRect(),
          nav = document.querySelector("nav.tabs");
        if (
          r.top < document.querySelector("header.top").getBoundingClientRect().bottom ||
          r.bottom > (nav.hidden ? innerHeight : nav.getBoundingClientRect().top)
        )
          day.scrollIntoView({
            block: "center",
            behavior: window.FieldCal.ui.motionOff() ? "instant" : "smooth",
          });
      }
    };
    $("calHomeMode").onclick = () => setHomeMode(!homeMode);
    $("calHomeCancel").onclick = () => setHomeMode(false);
    $("calHomeSave").onclick = async () => {
      if (saving || !picked.size) return;
      saving = true;
      render();
      let saved = 0,
        skipped = 0;
      try {
        while (picked.size) {
          await withLatestRecords(async () => {
            const dates = [...picked].sort(),
              first = dates[0];
            if (schedule.has(first)) {
              picked.delete(first);
              skipped++;
              return;
            }
            const group = [first];
            for (const next of dates.slice(1)) {
              if (schedule.has(next) || shiftDate(group.at(-1), 1) !== next) break;
              group.push(next);
            }
            await saveHome(first, group.at(-1));
            for (const date of group) picked.delete(date);
            saved += group.length;
          });
        }
        homeMode = false;
        selected = "";
        toast(
          skipped
            ? `재택 ${saved}일 저장 · 이미 일정이 있는 ${skipped}일 제외`
            : `재택 ${saved}일을 저장했어요`,
        );
      } catch (error) {
        toast(error.message);
      } finally {
        saving = false;
        render();
      }
    };
    return {
      nextSiteButton,
      showLinked,
      get visibleMonth() {
        return month;
      },
      advance,
      setDraftRange,
      clearDraft,
      previewMonth(step) {
        const next = adjacentMonth(step);
        return { html: view(next, true).html, label: next.slice(0, 4) + "년 " + Number(next.slice(5)) + "월" };
      },
      swipeMonth(step) {
        if (!saving) turnMonth(adjacentMonth(step), true);
      },
      visitMonth(value) {
        month = value;
        selected = "";
        render();
      },
      refresh(days) {
        schedule = days;
        render();
      },
      showSaved(iso, { fromReview = false, fromWeek = false } = {}) {
        if (fromReview || fromWeek) {
          homeMode = false;
          picked.clear();
        }
        month = iso.slice(0, 7);
        selected = iso;
        render();
        if (fromWeek && !cells.get(iso).records.length && !cells.get(iso).payCount) {
          newStay(iso, iso, { fromReview: true });
          return;
        }
        if (!fromReview) return;
        if (!cells.get(iso).records.length) {
          newStay(iso, iso, { scroll: true, fromReview: true });
          return;
        }
        const panel = $("calDayDetail");
        panel.focus({ preventScroll: true });
        panel.scrollIntoView({ block: "center" });
      },
    };
  };
}
