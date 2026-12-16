/* screens/calendar.js */
// 일정 입력·날짜별 식사 및 외출 시간·최근 현장과 월간 달력 연결.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createCalendarScreen = function ({
    $,
    S,
    app,
    store,
    drafts,
    expenses,
    esc,
    COUNTRIES,
    CN,
    today,
    uid,
    dnum,
    shiftDate,
    fmt,
    dateCaption,
    fS,
    editingOriginal,
    toast,
    showTab,
    vibrateStep,
    dirty,
    isManualPay,
  }) {
    let endTouched = false,
      recentPresets = [],
      dateMode = "";
    const { mealNames, hourNames, normalizeStayDays, stayForDay, usesDayHours, savedDayHours, validDate } =
      window.FieldRecordValues;
    const { put, withLatestRecords } = store;
    const { clearDraftData, snapshotDrafts, leaveDraft, parkDraft } = drafts;
    const { editPay, amountPreview, openPayForDate } = expenses;
    const dateParts = [$("s1").parentElement, $("s2").parentElement, $("rangeInfo").parentElement];
    function compactDates(on) {
      dateParts.forEach((el) => (el.hidden = on));
      $("changeDates").hidden = !on;
      if (on)
        $("changeDates").textContent =
          dateCaption(fS.start.value, fS.end.value || fS.start.value) + " · 날짜 변경";
    }
    $("changeDates").onclick = () => compactDates(false);
    function clearStayError() {
      const error = $("stayErr"),
        field = fS.querySelector('[aria-errormessage="stayErr"]');
      if (field) {
        field.removeAttribute("aria-errormessage");
        field.removeAttribute("aria-invalid");
        $("tripReview").before(error);
      }
      error.textContent = "";
    }
    function showStayError(field, message) {
      window.FieldUsage.note("stay_invalid");
      clearStayError();
      if ((field === fS.start || field === fS.end) && !$("changeDates").hidden) compactDates(false);
      const error = $("stayErr");
      field.setAttribute("aria-invalid", "true");
      field.setAttribute("aria-errormessage", error.id);
      field.after(error);
      error.textContent = message;
      field.focus({ preventScroll: true });
      field.scrollIntoView({ block: "center", behavior: "instant" });
    }
    for (const event of ["input", "change"])
      fS.addEventListener(event, (e) => {
        if (e.target.getAttribute("aria-errormessage") === "stayErr") clearStayError();
      });
    function conflict(o) {
      return S.stays.find(
        (s) =>
          s.id !== o.id &&
          s.start <= o.end &&
          o.start <= s.end &&
          !(
            s.kind === "출장" &&
            o.kind === "출장" &&
            ((s.start < s.end && s.end === o.start) || (o.start < o.end && o.end === s.start))
          ),
      );
    }
    function overlapText(o) {
      const s = conflict(o);
      if (!s) return "";
      const first = s.start > o.start ? s.start : o.start,
        last = s.end < o.end ? s.end : o.end;
      const days = first === last ? fmt(first) : fmt(first) + " ~ " + fmt(last);
      return days + " · " + (s.site || s.kind) + " 일정과 겹쳐요.";
    }
    // A trip keeps its original start/end for lodging, travel days and cross-border handovers.
    // Only exceptions to the common answers are stored, keyed by the actual calendar date.
    // The hidden form fields participate in the same tab's draft snapshot, including off-page dates.
    function loadDayAnswers(stay) {
      $("mealPicker").open = false;
      $("mealHelp").open = false;
      const days = stay?.byDay || {};
      $("stayDays").value = JSON.stringify(days);
      $("stayDaysStart").value = stay?.start || "";
      $("dailyHoursToggle").checked = Object.values(days).some((row) => Object.hasOwn(row, "dayHours"));
      $("dailyMealsToggle").checked = Object.values(days).some((row) =>
        Object.keys(mealNames).some((key) => key in row),
      );
      $("dailyHours").dataset.offset = $("dailyMeals").dataset.offset = "0";
    }
    function dayAnswers() {
      const days = JSON.parse($("stayDays").value || "{}");
      const anchor = $("stayDaysStart"),
        start = fS.start.value;
      if (validDate(start)) {
        if (dateMode === "move" && validDate(anchor.value) && anchor.value !== start) {
          const delta = dnum(start) - dnum(anchor.value);
          const moved = Object.fromEntries(
            Object.entries(days).map(([date, row]) => [shiftDate(date, delta), row]),
          );
          $("stayDays").value = JSON.stringify(moved);
          anchor.value = start;
          return moved;
        }
        anchor.value = start;
      }
      return days;
    }
    function saveDayAnswers(stay) {
      if (stay.kind !== "출장") return;
      const days = {};
      for (const [date, answers] of Object.entries(dayAnswers())) {
        if (date < stay.start || date > stay.end) continue;
        for (const [key, v] of Object.entries(answers)) {
          if (
            key === "dayHours"
              ? !$("dailyHoursToggle").checked || stay.lodging !== "숙박없음"
              : !$("dailyMealsToggle").checked
          )
            continue;
          if (stay[key] !== v) (days[date] ??= {})[key] = v;
        }
      }
      const overrides = normalizeStayDays(days, stay.start, stay.end, stay.lodging);
      if (stay.start === stay.end) Object.assign(stay, overrides?.[stay.start]);
      else if (overrides) stay.byDay = overrides;
    }
    function renderDayRows(type, enabled, start, count, days) {
      const hours = type === "Hours",
        box = $("daily" + type),
        toggle = $(box.id + "Toggle");
      toggle.parentElement.hidden = !enabled || (count === 1 && !toggle.checked);
      const active = enabled && toggle.checked;
      $("common" + type).hidden = active;
      box.hidden = !active;
      if (!active) {
        box.replaceChildren();
        return;
      }
      // Render one week at a time even if the date picker briefly spans many years.
      const offset = Math.min(Number(box.dataset.offset) || 0, Math.floor((count - 1) / 7) * 7);
      box.dataset.offset = String(offset);
      const rows = [];
      for (let i = offset; i < Math.min(count, offset + 7); i++) {
        const iso = shiftDate(start, i),
          day = days[iso] || {},
          label = fmt(iso);
        if (hours) {
          const value = day.dayHours ?? fS.dayHours.value;
          rows.push(
            `<label class="daily-line">${label}<select data-stay-day="${iso}" data-stay-field="dayHours" aria-label="${iso} 외출 시간">${Object.entries(
              hourNames,
            )
              .map(([v, title]) => `<option value="${v}"${v === value ? " selected" : ""}>${title}</option>`)
              .join("")}</select></label>`,
          );
        } else {
          rows.push(
            `<div class="daily-line"><b>${label}</b><div class="checks" role="group" aria-label="${iso} 포함된 식사">${Object.entries(
              mealNames,
            )
              .map(
                ([key, title]) =>
                  `<label><input type="checkbox" data-stay-day="${iso}" data-stay-field="${key}"${(day[key] ?? fS[key].checked) ? " checked" : ""}><span>${title}</span></label>`,
              )
              .join("")}</div></div>`,
          );
        }
      }
      if (count > 7)
        rows.unshift(
          `<div class="daily-pager"><button type="button" class="btn small" data-days-page="-7" ${offset ? "" : "disabled"}>이전</button><span role="status">${offset + 1}~${Math.min(count, offset + 7)} / ${count}일</span><button type="button" class="btn small" data-days-page="7" ${offset + 7 >= count ? "disabled" : ""}>다음</button></div>`,
        );
      box.innerHTML = rows.join("");
    }
    function syncMealSummary(days=dayAnswers()) {
      const from=fS.start.value,end=fS.end.value||from;
      const count=validDate(from)&&validDate(end)&&end>=from ? dnum(end)-dnum(from)+1 : 0;
      const exceptions=$("dailyMealsToggle").checked
        ? Object.entries(days).filter(([date])=>date>=from&&date<=end).map(([,row])=>row) : [];
      const selected=[];
      for(const [key,name] of Object.entries(mealNames)){
        const common=fS[key].checked;
        const total=exceptions.reduce((n,row)=>n+Number(row[key]??common)-Number(common),common?count:0);
        if(total>0)selected.push(count>1?name+" "+total+"회":name);
      }
      $("mealPrompt").textContent=selected.length?"포함된 식사":"식사를 제공받으셨나요?";
      $("mealSummary").textContent=selected.join(" · ");
      $("clearMeals").hidden=!selected.length && !$("dailyMealsToggle").checked;
    }
    $("clearMeals").onclick=()=>{
      const days=dayAnswers();
      for(const key of Object.keys(mealNames)) fS[key].checked=false;
      for(const [day,row] of Object.entries(days)){
        for(const key of Object.keys(mealNames))delete row[key];
        if(!Object.keys(row).length)delete days[day];
      }
      $("stayDays").value=JSON.stringify(days);
      $("dailyMealsToggle").checked=false;
      $("dailyMeals").dataset.offset="0";
      syncKind();
      $("mealPicker").open=false;
      drafts.rememberEntry("stays");
      $("mealPicker").querySelector("summary").focus({preventScroll:true});
    };
    $("mealPicker").addEventListener("toggle", () => {
      if (dirty.has("stays") && app.ui.active === "cal") drafts.rememberEntry("stays");
    });
    function syncDailyControls() {
      const start = fS.start.value,
        end = fS.end.value || start;
      const count = validDate(start) && validDate(end) && end >= start ? dnum(end) - dnum(start) + 1 : 0;
      const enabled = kindNow() === "출장" && count > 0,
        days = dayAnswers();
      renderDayRows("Hours", enabled && fS.lodging.value === "숙박없음", start, count, days);
      renderDayRows("Meals", enabled, start, count, days);
      const byDate = count > 1 && $("dailyMealsToggle").checked;
      $("mealLabel").textContent = byDate
        ? "날짜별로 숙박비나 출장비에 포함된 식사를 골라 주세요."
        : "숙박비나 출장비에 포함된 식사만 골라 주세요.";
      syncMealSummary(days);
      $("mealScope").hidden = byDate || count <= 1;
      $("mealScope").textContent = byDate || count <= 1 ? "" : `선택한 ${count}일에 모두 적용돼요.`;
    }
    fS.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-days-page]");
      if (!btn) return;
      const box = btn.closest(".daily-rows");
      box.dataset.offset = String(Number(box.dataset.offset) + Number(btn.dataset.daysPage));
      syncDailyControls();
      box.querySelector("select,input")?.focus({ preventScroll: true });
    });
    function dateNotice() {
      const note = $("overlapNote"),
        s = fS.start.value,
        e = fS.end.value || s,
        orig = editingOriginal.stays;
      const change =
        orig && (orig.start !== s || orig.end !== e)
          ? fmt(orig.start) +
            "~" +
            fmt(orig.end) +
            " → " +
            fmt(s) +
            "~" +
            fmt(e) +
            " (" +
            (dnum(e) - dnum(s) + 1) +
            "일)"
          : "";
      const unknown = (v) => !["over8", "upTo8"].includes(v);
      const base = unknown(fS.dayHours.value);
      let missing = base && s && e >= s ? dnum(e) - dnum(s) + 1 : 0;
      if (!$("dailyHours").hidden) {
        for (const [date, row] of Object.entries(dayAnswers())) {
          if (date >= s && date <= e && row.dayHours) missing += Number(unknown(row.dayHours)) - Number(base);
        }
      }
      note.textContent =
        s && e >= s
          ? [
              change,
              overlapText({ id: S.editStay, start: s, end: e, kind: kindNow() }),
              missing && usesDayHours(kindNow(), s, e, fS.lodging.value)
                ? `외출 시간을 나중에 입력하면 ${missing}일분의 일당을 계산해요.`
                : "",
            ]
              .filter(Boolean)
              .join(" · ")
          : "";
      note.hidden = !note.textContent;
    }
    function kindNow() {
      return fS.kind.value;
    }
    function syncKind() {
      // Calendar taps can change the dates while the date fields are collapsed.
      if (!$("changeDates").hidden) compactDates(!!fS.start.value);
      syncDailyControls();
      dateNotice();
      const kind = kindNow(),
        trip = kind === "출장";
      const sample = window.FieldExamples.stayExamples(kind, fS.country.value);
      $("city").placeholder = sample.city;
      $("m1").placeholder = sample.memo;
      document.querySelectorAll("#fStay .trip-only").forEach((el) => (el.hidden = !trip));
      const dailyReturn = trip && fS.lodging.value === "숙박없음";
      const multipleDailyTrips = dailyReturn && fS.start.value && fS.end.value > fS.start.value;
      $("dayHoursField").hidden = !usesDayHours(kind, fS.start.value, fS.end.value, fS.lodging.value);
      $("dayHoursLabel").textContent = multipleDailyTrips
        ? "출장으로 집을 비운 시간이 매일 8시간을 넘었나요?"
        : "출장으로 집을 비운 시간이 8시간을 넘었나요?";
      $("dayHelp").hidden = trip || kind === "재택";
      const durLabels =
        trip && !dailyReturn ? { 1: "1박2일", 2: "2박3일", 4: "4박5일" } : { 1: "2일", 2: "3일", 4: "5일" };
      const info = $("rangeInfo"),
        s = fS.start.value,
        e = fS.end.value || s;
      const duration = s && e >= s ? dnum(e) - dnum(s) : -1;
      // A duration needs an explicit first day, especially when viewing another month.
      $("dateQuick").hidden = !s;
      document.querySelectorAll("#dateQuick button[data-dur]").forEach((b) => {
        const dur = b.dataset.dur;
        if (durLabels[dur]) b.textContent = durLabels[dur];
        if (dur === "today") {
          b.hidden = s === today();
          b.textContent = "오늘로 변경";
          b.removeAttribute("aria-pressed");
          return;
        }
        if (dur === "0") b.textContent = s === today() ? "오늘 하루" : "첫날 하루만";
        const pressed = duration === Number(dur);
        b.setAttribute("aria-pressed", String(pressed));
      });
      info.classList.remove("is-err");
      if (s && e && e >= s) {
        const n = dnum(e) - dnum(s) + 1;
        const firstDay = new Date(s + "T00:00:00Z").getUTCDay();
        const weekend = kind === "재택" && (firstDay === 0 || firstDay + duration >= 6);
        info.textContent =
          dateCaption(s, e) + " · " + (n === 1 ? "당일" : n + "일") + (weekend && n > 1 ? " · 주말 포함" : "");
      } else if (s && e && e < s) {
        info.textContent = "끝날이 첫날보다 빨라요";
        info.classList.add("is-err");
      } else {
        info.textContent = "";
      }
    }
    function syncDraft(jumpMonth = false) {
      syncKind();
      monthBoard.setDraftRange(fS.start.value, fS.end.value, { jumpMonth });
    }
    function onStartChange() {
      const orig = editingOriginal.stays;
      if (dateMode === "move" && orig && validDate(fS.start.value))
        fS.end.value = shiftDate(fS.start.value, dnum(orig.end) - dnum(orig.start));
      else if (fS.start.value && (!endTouched || !fS.end.value)) fS.end.value = fS.start.value;
      syncDraft(true);
    }
    $("s1").addEventListener("input", onStartChange);
    $("s1").addEventListener("change", onStartChange);
    function onEndChange() {
      endTouched = true;
      syncDraft();
    }
    $("s2").addEventListener("input", onEndChange);
    $("s2").addEventListener("change", onEndChange);
    fS.addEventListener("change", (e) => {
      const el = e.target,
        { stayDay, stayField } = el.dataset;
      if (!stayDay) {
        syncKind();
        return;
      }
      const days = dayAnswers();
      (days[stayDay] ??= {})[stayField] = el.type === "checkbox" ? el.checked : el.value;
      $("stayDays").value = JSON.stringify(days);
      syncMealSummary(days);
      dateNotice();
    });
    $("dateQuick").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-dur]");
      if (!btn) return;
      const dur = btn.dataset.dur;
      if ([fS.start, fS.end].some((x) => x.hasAttribute("aria-errormessage"))) clearStayError();
      if (dur === "today") {
        const t = today();
        fS.start.value = t;
        fS.end.value = t;
        endTouched = false;
      } else {
        const base = fS.start.value || today();
        const d = Number(dur);
        fS.start.value = base;
        fS.end.value = shiftDate(base, d);
        endTouched = d > 0;
      }
      syncDraft(true);
    });
    $("recentSites").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-preset]");
      if (!btn) return;
      const p = recentPresets[Number(btn.dataset.preset)];
      if (!p) return;
      fS.kind.value = "출장";
      fS.country.value = p.country || "DE";
      fS.city.value = p.city || "";
      fS.site.value = p.site || "";
      fS.client.value = p.client || "";
      if (fS.dataset.phase === "1" && (p.city || p.client)) {
        $("extraPlace").setAttribute("aria-expanded", "true");
        $("extraPlace").textContent = "도시와 거래처 접기";
      }
      if (fS.site.hasAttribute("aria-errormessage")) clearStayError();
      syncKind();
      toast(`'${p.site}' 현장 정보를 채웠어요`);
    });
    function resetStay(prefill) {
      S.homeStay = null;
      $("mealHelp").open = false;
      clearStayError();
      app.entry.finishTrip();
      clearDraftData("stays");
      dateMode = "";
      compactDates(false);
      fS.reset();
      S.editStay = null;
      editingOriginal.stays = null;
      endTouched = false;
      $("stayTitle").textContent = "일정 적기";
      $("stayCancel").hidden = true;
      $("stayErr").textContent = "";
      const last = [...S.stays]
        .filter((x) => x.kind === "출장")
        .sort((a, b) => b.start.localeCompare(a.start))[0];
      fS.start.value = prefill?.start || today();
      fS.end.value = prefill?.start || today();
      loadDayAnswers();
      fS.country.value =
        prefill?.country || (app.ui.prefs.country === "recent" ? last?.country || "DE" : app.ui.prefs.country);
      if (app.ui.prefs.lodging !== "ask") fS.lodging.value = app.ui.prefs.lodging;
      else app.entry.prepareLodging();
      syncKind();
    }
    fS.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (app.entry.stage && app.entry.stage < 4) {
        app.entry.tripNext();
        return;
      }
      const kind = kindNow(),
        start = fS.start.value,
        end = fS.end.value || start;
      clearStayError();
      if (!start) return showStayError(fS.start, "첫날을 골라주세요");
      if (!validDate(start) || !validDate(end))
        return showStayError(
          !validDate(start) ? fS.start : fS.end,
          "첫날과 끝날에 연도 네 자리의 날짜를 적어주세요.",
        );
      if (end < start) return showStayError(fS.end, "끝날이 첫날보다 빨라요");
      if (kind === "출장" && !fS.site.value.trim()) return showStayError(fS.site, "현장 이름을 적어주세요");
      if (kind === "출장" && !fS.lodging.value && end !== start)
        return showStayError(fS.lodging, "숙소를 선택해 주세요.");
      const trip = kind === "출장",
        wasEdit = !!S.editStay,
        original = editingOriginal.stays;
      const lodging = trip ? fS.lodging.value || "숙박없음" : "";
      if (wasEdit && original?.id !== S.editStay) {
        $("stayErr").textContent = "편집할 일정을 다시 열어 주세요.";
        return;
      }
      const o = {
        id: S.editStay || uid(),
        kind,
        start,
        end,
        country: trip ? fS.country.value : "DE",
        city: trip ? fS.city.value.trim() : "",
        site: trip ? fS.site.value.trim() : "",
        client: trip ? fS.client.value.trim() : "",
        lodging,
        b: trip && fS.b.checked,
        l: trip && fS.l.checked,
        d: trip && fS.d.checked,
        memo: fS.memo.value.trim(),
        dayHours: savedDayHours(kind, start, end, lodging, fS.dayHours.value),
        saved: new Date().toISOString(),
      };
      const save = $("staySave");
      if (save.disabled) return;
      save.disabled = true;
      try {
        saveDayAnswers(o);
        const check = overlapText(o);
        if (check) window.FieldUsage.note("stay_overlap");
        if (check && !confirm(check + " 그래도 저장할까요?")) return;
        const started = performance.now();
        fS.inert = true;
        $("tab-cal").inert = true;
        await withLatestRecords(() => {
          if (check !== overlapText(o)) throw Error("일정이 달라졌어요. 다시 확인해 주세요.");
          return put("stays", o, { locked: true, expected: original, expectNew: !wasEdit });
        });
        window.FieldUsage.note(wasEdit ? "stay_edited" : "stay_saved");
        if (performance.now() - started > 1000) window.FieldUsage.note("slow_save");
        const todayEntry =
          ((wasEdit && S.homeStay === o.id) ||
            app.entry.stage ||
            $("tab-cal").classList.contains("simple-day")) &&
          o.start <= today() &&
          o.end >= today();
        resetStay();
        fS.hidden = true;
        $("openStay").hidden = false;
        monthBoard.clearDraft();
        monthBoard.showSaved(o.start);
        if (todayEntry && (app.ui.prefs.mode === "record" || app.ui.active === "today")) {
          showTab("today");
          toast(kind + " 일정을 저장했어요.");
          vibrateStep();
          return;
        }
        $("calBoard").scrollIntoView({ block: "start" });
        if ($("calDayDetail").getBoundingClientRect().top > innerHeight - 120)
          $("calDayDetail").scrollIntoView({ block: "center" });
        $("calDayDetail").insertAdjacentHTML(
          "afterbegin",
          '<strong class="savedText" role="status">저장했어요</strong>',
        );
      } catch (error) {
        window.FieldUsage.note("stay_failed");
        $("stayErr").textContent = error.message + (wasEdit && !S.editStay ? "" : " 입력 내용은 그대로예요.");
      } finally {
        fS.inert = false;
        $("tab-cal").inert = false;
        save.disabled = false;
      }
    });
    $("openStay").onclick = () => {
      if (!dirty.has("stays") && !S.editStay) {
        const now = today();
        fS.start.value = fS.end.value = monthBoard.visibleMonth === now.slice(0, 7) ? now : "";
        endTouched = false;
        syncKind();
      }
      compactDates(false);
      $("stayCancel").hidden = false;
      goToStayForm();
    };
    $("stayCancel").onclick = () => {
      const fromToday = !!S.homeStay && S.homeStay === S.editStay && app.ui.active === "cal";
      resetStay();
      fS.hidden = true;
      monthBoard.clearDraft();
      $("openStay").hidden = false;
      if (fromToday) showTab("today");
    };
    $("backYear").onclick = async () => {
      showTab("year");
      $("backYear").hidden = true;
      await window.FieldCalAnnual.run();
      const review = $("aCalendarAudit");
      if (review) {
        review.open = true;
        review.scrollIntoView({ block: "center" });
      }
    };
    function goToStayForm() {
      $("startTrip").hidden = !!S.editStay;
      fS.hidden = false;
      $("openStay").hidden = true;
      $("stayTitle").focus({ preventScroll: true });
      const top = fS.getBoundingClientRect().top;
      fS.scrollIntoView({ behavior: app.ui.motionOff() || Math.abs(top) > innerHeight ? "instant" : "smooth" });
    }
    function editStay(id, mode = "") {
      const o = S.stays.find((x) => x.id === id);
      if (!o) return;
      const keep = dirty.has("stays") && S.editStay === id;
      if (!keep && !leaveDraft("stays")) return;
      app.entry.finishTrip();
      dateMode = mode;
      compactDates(false);
      if (!keep) {
        editingOriginal.stays = o;
        $("stayErr").textContent = "";
        S.editStay = id;
        endTouched = o.end !== o.start;
        fS.kind.value = o.kind;
        fS.start.value = o.start;
        fS.end.value = o.end;
        fS.country.value = o.country || "DE";
        fS.city.value = o.city || "";
        fS.site.value = o.site || "";
        fS.client.value = o.client || "";
        fS.lodging.value = o.lodging || "직접결제";
        fS.b.checked = !!o.b;
        fS.l.checked = !!o.l;
        fS.d.checked = !!o.d;
        fS.memo.value = o.memo || "";
        fS.dayHours.value = o.dayHours || "unknown";
        loadDayAnswers(o);
      }
      $("startTrip").hidden = true;
      $("stayTitle").textContent =
        mode === "move" ? "일정 전체 옮기기" : mode === "end" ? "마지막 날 변경" : "일정 수정";
      $("stayCancel").hidden = false;
      syncDraft(true);
      if (mode) {
        fS.hidden = false;
        $("openStay").hidden = true;
        $("calBoard").scrollIntoView();
        toast(mode === "end" ? "새 마지막 날을 누르세요" : "옮길 첫날을 누르세요");
      } else goToStayForm();
    }
    function nextFrom(id) {
      const o = S.stays.find((x) => x.id === id);
      if (!o) return;
      if (!leaveDraft("stays")) return;
      resetStay({ start: o.end });
      fS.kind.value = "출장";
      fS.client.value = o.client || "";
      $("stayTitle").textContent = `${fmt(o.end)}에 이동한 다음 현장`;
      $("stayCancel").hidden = false;
      syncDraft(true);
      goToStayForm();
      fS.site.focus({ preventScroll: true });
    }

    function payOnSelectedDay(date) {
      const single = !S.editStay && fS.hidden && fS.start.value === date && fS.end.value === date;
      if (openPayForDate(date) && single) {
        // This tap was a payment date. It must not start a range on the next visit.
        clearDraftData("stays");
        endTouched = false;
        monthBoard.clearDraft();
      }
    }
    const monthBoard = window.createMonthBoard({
      getDateMode: () => dateMode,
      getPreferences: () => app.ui.prefs,
      state: S,
      today,
      shiftDate,
      fmt,
      dnum,
      validDate,
      countries: CN,
      esc,
      isManualPay,
      editStay,
      nextFrom,
      openPayForDate: payOnSelectedDay,
      toast,
      vibrateStep,
      stayForDay,
      goToForm() {
        compactDates(!!fS.start.value && !S.editStay);
        $("stayCancel").hidden = false;
        goToStayForm();
      },
      withLatestRecords,
      editPayment(id) {
        showTab("pay");
        editPay(id);
        amountPreview();
      },
      async answer(id, date, value) {
        const row = S.stays.find((r) => r.id === id);
        if (!row || date < row.start || date > row.end) return;
        const updated = { ...row, saved: new Date().toISOString() };
        if (row.start === row.end) {
          const effective = stayForDay(row, date);
          Object.assign(updated, { dayHours: value, b: effective.b, l: effective.l, d: effective.d });
          delete updated.byDay;
        } else updated.byDay = { ...row.byDay, [date]: { ...row.byDay?.[date], dayHours: value } };
        try {
          await put("stays", updated, { expected: row });
          monthBoard.advance();
        } catch (e) {
          toast(e.message);
        }
      },
      newStay(start, end, { scroll = false, fromReview = false } = {}) {
        if (fromReview) {
          if (!leaveDraft("stays")) return;
          resetStay({ start });
        }
        const orig = editingOriginal.stays;
        if (orig && dateMode === "move") end = shiftDate(start, dnum(orig.end) - dnum(orig.start));
        else if (orig && (dateMode === "end" || orig.end !== orig.start) && start === end && end >= orig.start)
          start = orig.start;
        if (dateMode === "end" && orig && end < orig.start) {
          toast("첫날 이후를 골라 주세요");
          return;
        }
        fS.start.value = start;
        fS.end.value = end;
        endTouched = start !== end;
        syncDraft();
        dirty.add("stays");
        snapshotDrafts();
        if (dateMode) goToStayForm();
        if (scroll) goToStayForm();
      },
      clearFormDates() {
        fS.start.value = fS.end.value = "";
        if (!fS.site.value && !fS.memo.value) clearDraftData("stays");
        else snapshotDrafts();
        endTouched = false;
        syncKind();
      },
      saveHome(start, end) {
        return put(
          "stays",
          {
            id: uid(),
            kind: "재택",
            start,
            end,
            country: "DE",
            city: "",
            site: "",
            client: "",
            lodging: "",
            b: false,
            l: false,
            d: false,
            memo: "",
            dayHours: "",
            saved: new Date().toISOString(),
          },
          { locked: true, expectNew: true },
        );
      },
    });

    // An audit link or Back can leave a live form. Retain the draft before resetting it.
    function pauseStay() {
      if (!parkDraft("stays")) return false;
      $("stayCancel").click();
      return true;
    }
    function openCalendarDate(iso) {
      if (!validDate(iso) || (!fS.hidden && !pauseStay())) return;
      showTab("cal");
      $("backYear").hidden = false;
      monthBoard.showSaved(iso, { fromReview: true });
    }
    function openYearCalendar(year) {
      const target = S.stays
        .filter((s) => s.start.slice(0, 4) <= year && s.end.slice(0, 4) >= year)
        .map((s) => (s.start.startsWith(year) ? s.start.slice(0, 7) : year + "-01"))
        .sort()[0];
      showTab("cal");
      if (!dirty.has("stays") && !S.editStay) {
        monthBoard.visitMonth(target || (today().startsWith(year) ? today().slice(0, 7) : year + "-01"));
      }
      $("returnGuide").hidden = false;
      $("backYear").hidden = true;
      app.ui.syncHeader();
    }

    function renderRecent() {
      const frequent = [
        ...new Set(
          S.stays
            .filter((o) => o.kind === "출장" && CN[o.country])
            .sort(
              (a, b) =>
                b.start.localeCompare(a.start) || String(b.saved || "").localeCompare(String(a.saved || "")),
            )
            .map((o) => o.country),
        ),
      ].slice(0, 5);
      const select = fS.country,
        key = frequent.join(",");
      if ((select.dataset.recent || "") !== key) {
        const current = select.value,
          all = COUNTRIES.map(([code, name]) => `<option value="${code}">${esc(name)}</option>`).join("");
        select.innerHTML = frequent.length
          ? `<optgroup label="자주 가는 나라">${frequent.map((code) => `<option value="${code}">${esc(CN[code])}</option>`).join("")}</optgroup><optgroup label="전체 나라">${all}</optgroup>`
          : all;
        select.value = current || "DE";
        select.dataset.recent = key;
      }
      const seen = new Set();
      recentPresets = [];
      const sorted = [...S.stays]
        .filter((x) => x.kind === "출장" && x.site)
        .sort(
          (a, b) =>
            b.start.localeCompare(a.start) || String(b.saved || "").localeCompare(String(a.saved || "")),
        );
      for (const o of sorted) {
        const k = [o.country, o.city || "", o.site.toUpperCase(), o.client || ""].join("|");
        if (seen.has(k)) continue;
        seen.add(k);
        recentPresets.push(o);
        if (recentPresets.length >= 6) break;
      }
      $("recentWrap").hidden = !recentPresets.length;
      $("recentSites").innerHTML = recentPresets
        .map((p, i) => {
          const loc = (CN[p.country] || p.country).replace(/\(.*\)/, "");
          return `<button type="button" class="chip" data-preset="${i}">${esc(loc)}${p.city ? " · " + esc(p.city) : ""} · ${esc(p.site)}</button>`;
        })
        .join("");
    }
    function restoreStayDraft(d) {
      dateMode = d.orig ? d.mode || "" : "";
      endTouched = true;
      syncDraft(true);
      goToStayForm();
    }

    return {
      monthBoard,
      resetStay,
      renderRecent,
      editStay,
      nextFrom,
      openCalendarDate,
      openYearCalendar,
      syncDraft,
      goToStayForm,
      payOnSelectedDay,
      pauseStay,
      clearStayError,
      showStayError,
      syncKind,
      compactDates,
      restoreStayDraft,
      get dateMode() {
        return dateMode;
      },
    };
  };
}

;
/* screens/deletion.js */
// 일정·지출 목록에서 공유하는 제자리 확인. 복구 정보는 현재 목록에만 잠시 보관해요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createRecordDeletion = function ({ $, S, store, app, fmt, isManualPay, toast }) {
    let active = null;
    const listFor = (col) => $(col === "stays" ? "stayList" : "payList");
    function cancel(focus = true) {
      if (!active) return false;
      const { choices, trigger, note, busy } = active;
      if (busy) return true;
      active = null;
      choices.remove();
      note.remove();
      trigger.hidden = false;
      if (focus && trigger.isConnected) trigger.focus({ preventScroll: true });
      window.FieldUsage?.note("delete_cancel");
      return true;
    }
    function onListChange() {
      if (active && !active.choices.isConnected) active = null;
    }
    document.addEventListener("click", (e) => {
      if (active && !active.choices.contains(e.target)) cancel(false);
    }, true);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && active && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        e.stopPropagation();
        cancel();
      }
    }, true);
    function showResult(col, item, label, bank, index, snapshot) {
      const list = listFor(col);
      const row = document.createElement("div");
      row.className = "removed-record";
      const info = document.createElement("span");
      info.setAttribute("role", "status");
      info.textContent = label + (bank ? " · 분류를 해제했어요. 통장 원본은 그대로예요." : " · 삭제했어요");
      const undo = document.createElement("button");
      undo.type = "button";
      undo.className = "btn small tint";
      undo.setAttribute("data-restore-deleted", "");
      undo.textContent = "되돌리기";
      row.append(info, undo);
      const next = list.querySelectorAll(".item[data-id]")[index];
      list.insertBefore(row, next || null);
      undo.onclick = async () => {
        if (undo.disabled) return;
        undo.disabled = true;
        try {
          await store.put(col, item, { expectNew: true, afterDelete: snapshot });
          const restored = [...list.querySelectorAll(".item[data-id]")].find((el) => el.dataset.id === item.id);
          const focus = restored?.querySelector("summary, [data-act=edit]");
          focus?.focus({ preventScroll: true });
          restored?.scrollIntoView({ block: "nearest" });
          toast(bank ? "거래 분류를 되돌렸어요" : "삭제한 기록을 되돌렸어요");
          window.FieldUsage?.note("delete_undo");
        } catch (error) {
          undo.disabled = false;
          if (row.isConnected) info.textContent = error.message;
          else toast(error.message);
        }
      };
      undo.focus({ preventScroll: true });
      row.scrollIntoView({ block: "nearest" });
    }
    function ask(col, it, trigger) {
      if (active && !active.choices.isConnected) active = null;
      if (active?.busy) return;
      cancel(false);
      const item = S[col].find((row) => row.id === it.dataset.id);
      if (!item) return;
      const stay = col === "stays", bank = !stay && !isManualPay(item);
      const label = [fmt(item.date || item.start), item.site || item.merchant || item.kind,
        !stay && app.ui.money(item.amount, item.currency)].filter(Boolean).join(" · ");
      const choices = document.createElement("div");
      choices.className = "confirm";
      choices.setAttribute("role", "group");
      choices.setAttribute("aria-label", label + (bank ? " 분류 해제" : " 삭제"));
      const note = document.createElement("p");
      note.id = "removalImpact";
      note.className = "removal-impact";
      note.textContent = bank ? "통장 원본은 그대로예요." : stay ? "이 일정만 지울까요? 지출 기록은 남아요." : "이 지출을 지울까요?";
      if (bank && item.repeatKey) note.textContent += " 다음 결제부터 직접 확인해요.";
      if (item.photos?.length) note.textContent += " 연결된 영수증 사진 " + item.photos.length + "장도 빠져요.";
      choices.innerHTML = '<button type="button" class="btn small danger" data-yes></button>' +
        '<button type="button" class="btn small" data-no></button>';
      const [yes, no] = choices.children;
      yes.textContent = bank ? "분류 해제" : "삭제 확인";
      no.textContent = bank ? "그대로 두기" : "취소";
      for (const b of [yes, no]) b.setAttribute("aria-describedby", note.id);
      const operation = { choices, trigger, note, busy: false };
      active = operation;
      toast.clear();
      trigger.hidden = true;
      trigger.after(choices);
      if (stay) it.querySelector(".stay-actions").before(note);
      else trigger.parentElement.append(note);
      no.onclick = () => cancel();
      yes.onclick = async () => {
        if (active !== operation || operation.busy) return;
        const list = listFor(col);
        const index = [...list.querySelectorAll(".item[data-id]")].indexOf(it);
        if (index < 0) return;
        operation.busy = yes.disabled = no.disabled = true;
        try {
          const snapshot = await store.del(col, item.id, { expected: item, quiet: true });
          if (active === operation) active = null;
          if (!list.closest("[hidden]")) showResult(col, item, label, bank, index, snapshot);
          window.FieldUsage?.note(bank ? "review_removed" : stay ? "stay_removed" : "pay_removed");
        } catch (error) {
          operation.busy = yes.disabled = no.disabled = false;
          if (note.isConnected) { note.textContent = error.message; no.focus({ preventScroll: true }); }
          else toast(error.message);
        }
      };
      no.focus({ preventScroll: true });
      if (note.getBoundingClientRect().bottom > document.querySelector("nav.tabs").getBoundingClientRect().top)
        note.scrollIntoView({ block: "nearest" });
      app.ui.motion.enter(yes);
      window.FieldUsage?.note("delete_open");
    }
    return { cancel, ask, onListChange };
  };
}

;
/* screens/history.js */
// 일정·지출 목록과 합계, 개별 기록의 수정 및 삭제.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createRecordHistory = function ({
    $,
    S,
    app,
    store,
    calendar,
    photos,
    expenses,
    esc,
    CN,
    today,
    dnum,
    fmt,
    toast,
    calendarDays,
    monthLabel,
    isManualPay,
  }) {
    const { mealNames, hourNames, usesDayHours, germanRates } = window.FieldRecordValues;
    const { setState } = store;
    const removal = window.createRecordDeletion({ $, S, store, app, fmt, isManualPay, toast });
    const { editPay, openPayForDate } = expenses;
    const { renderRecent, monthBoard, editStay, nextFrom } = calendar;
    /* ── 목록 ── */
    function groupByMonth(arr, key) {
      const g = {};
      for (const x of arr) {
        const m = x[key].slice(0, 7);
        (g[m] = g[m] || []).push(x);
      }
      return Object.entries(g).sort((a, b) => b[0].localeCompare(a[0]));
    }
    let payFilter = "manual";
    function visiblePayRows() {
      const manual = S.pays.filter(isManualPay),
        reviewCount = S.pays.length - manual.length;
      const recent = [...manual].sort((a, b) =>
        String(b.saved || b.date).localeCompare(String(a.saved || a.date)),
      );
      for (const [kind, id] of [
        ["업무", "merchants"],
        ["개인", "personalMerchants"],
        ["환불", "refundMerchants"],
      ]) {
        const names = [
          ...new Set(
            recent
              .filter((o) => o.biz === kind)
              .map((o) => String(o.merchant || "").trim())
              .filter(Boolean),
          ),
        ];
        $(id).replaceChildren(...names.map((name) => new Option(name, name)));
      }
      const bar = $("payFilterBar");
      bar.hidden = !reviewCount;
      const active = !reviewCount ? "manual" : !manual.length && payFilter === "manual" ? "review" : payFilter;
      for (const [key, count, label] of [
        ["manual", manual.length, "직접 입력"],
        ["review", reviewCount, "통장 거래"],
        ["all", S.pays.length, "전체"],
      ]) {
        const button = bar.querySelector('[data-pay-filter="' + key + '"]');
        button.textContent = label + " (" + count + ")";
        button.setAttribute("aria-pressed", String(key === active));
      }
      return (
        active === "all" ? [...S.pays] : active === "review" ? S.pays.filter((o) => !isManualPay(o)) : manual
      ).sort((a, b) => b.date.localeCompare(a.date));
    }
    function payCardMeta(o) {
      const parts = [];
      if (isManualPay(o) && ["업무", "환불"].includes(o.biz) && o.cat !== "본인 식사") {
        parts.push(
          o.region || (o.regionHint ? o.regionHint + "(추천)" : ""),
          o.vat
            ? germanRates.includes(o.vat)
              ? "부가세 " + o.vat
              : String(o.vat).replace("VAT", "부가세")
            : "",
        );
        if (o.invoiceDate && o.invoiceDate !== o.date) parts.push("청구서 " + fmt(o.invoiceDate));
      }
      if (o.memo && o.memo !== "연말 정리에서 표시") parts.push(o.memo);
      return parts.filter(Boolean).map(esc).join(" · ");
    }
    $("payFilterBar").onclick = (e) => {
      const button = e.target.closest("[data-pay-filter]");
      if (!button) return;
      payFilter = button.dataset.payFilter;
      renderPayList();
    };
    function tripPayDate(stay) {
      const now = today();
      return now >= stay.start && now <= stay.end ? now : stay.start;
    }
    function stayActions(stay) {
      const edit = '<button type="button" class="btn small" data-act="edit">일정 수정</button>';
      if (stay.kind !== "출장") return `<div class="stay-actions">${edit}</div>`;
      const payDate = tripPayDate(stay);
      const payDay = payDate === today() ? "오늘" : fmt(payDate);
      return `<div class="stay-actions">
        ${edit}
        <button type="button" class="btn small tint" data-act="pay">${esc(payDay)} 지출 추가</button>
        ${monthBoard.nextSiteButton(stay, true)}
      </div>`;
    }
    function render() {
      renderRecent();
      const daysByDate = calendarDays(S.stays);
      monthBoard.refresh(daysByDate);
      const manualBusiness = S.pays.filter((p) => p.biz === "업무" && isManualPay(p));
      const st = [...S.stays].sort((a, b) => b.start.localeCompare(a.start) || b.end.localeCompare(a.end));
      $("stayList").innerHTML = st.length
        ? groupByMonth(st, "start")
            .map(
              ([m, xs]) =>
                `<h3 class="month"><span>${monthLabel(m)}</span><small>${xs.length}건</small></h3>` +
                xs
                  .map((o) => {
                    const days = dnum(o.end) - dnum(o.start) + 1;
                    const daily = Object.values(o.byDay || {});
                    const meals = daily.some((row) => Object.keys(mealNames).some((key) => key in row))
                      ? "날짜별 선택"
                      : [o.b && "아침", o.l && "점심", o.d && "저녁"].filter(Boolean).join("·");
                    const pillClass = o.kind === "출장" ? "blue" : o.kind === "재택" ? "ok" : "gray";
                    const pillLabel = o.kind === "출장" ? "출장" : o.kind === "재택" ? "재택" : "휴무·개인";
                    const what =
                      o.kind === "출장"
                        ? `${esc(CN[o.country] || o.country)}${o.city ? " · " + esc(o.city) : ""} · <b>${esc(o.site)}</b>${o.client ? " · " + esc(o.client) : ""}`
                        : esc(o.kind === "재택" ? "재택근무" : "휴무·개인 일정");
                    const duration =
                      usesDayHours(o.kind, o.start, o.end, o.lodging) &&
                      (daily.some((row) => row.dayHours)
                        ? "외출 시간 날짜별 선택"
                        : hourNames[o.dayHours] || "외출 시간 미확인");
                    const lodging = {
                      직접결제: "숙박비 내가 냄",
                      회사제공: "회사 제공 숙소",
                      숙박없음: "매일 귀가",
                    }[o.lodging];
                    const sub = [
                      duration,
                      o.kind === "출장" && lodging,
                      meals && "포함된 식사 " + meals,
                      o.memo,
                    ]
                      .filter(Boolean)
                      .map(esc)
                      .join(" · ");
                    const payCount =
                      o.kind === "출장"
                        ? manualBusiness.filter((p) => p.date >= o.start && p.date <= o.end).length
                        : 0;
                    const detail = [sub, payCount ? `지출 ${payCount}건` : ""].filter(Boolean).join(" · ");
                    return `<div class="item k-${esc(o.kind)}" data-id="${esc(o.id)}">
      <div class="item-head">
        <span class="pill ${pillClass}">${pillLabel}</span>
        <span class="when">${fmt(o.start)}${o.end !== o.start ? " – " + fmt(o.end) : ""} <small>(${days}일)</small></span>
        <button type="button" class="stay-delete" data-act="del" aria-label="${esc(fmt(o.start))} ${esc(o.site || pillLabel)} 일정 삭제">삭제</button>
      </div>
      <span class="what">${what}</span>${detail ? `<span class="sub">${detail}</span>` : ""}
      ${stayActions(o)}</div>`;
                  })
                  .join(""),
            )
            .join("")
        : "";
      renderPayList();
      removal.onListChange();
      const names = [...new Set(S.stays.map((x) => x.client).filter(Boolean))];
      const cities = [...new Set(S.stays.map((x) => x.city).filter(Boolean))];
      const sites = [...new Set(S.stays.map((x) => x.site).filter(Boolean))];
      $("clients").innerHTML = names.map((n) => `<option value="${esc(n)}">`).join("");
      $("cities").innerHTML = cities.map((n) => `<option value="${esc(n)}">`).join("");
      $("sites").innerHTML = sites.map((n) => `<option value="${esc(n)}">`).join("");
      stats(daysByDate);
      setState();
      app.ui.render();
    }
    function renderPayList() {
      const ps = visiblePayRows();
      const opened = new Set([...$("payList").querySelectorAll("details[open]")].map((el) => el.dataset.id));
      $("payList").innerHTML = ps.length
        ? groupByMonth(ps, "date")
            .map(
              ([m, xs]) =>
                `<h3 class="month"><span>${monthLabel(m)}</span><small>${xs.length}건</small></h3>` +
                xs
                  .map((o) => {
                    const bizPill =
                      o.biz === "업무"
                        ? "blue"
                        : o.biz === "수입" || o.biz === "기타수입"
                          ? "ok"
                          : o.biz === "환불"
                            ? "warn"
                            : "gray";
                    const rcPill = o.photos?.length
                      ? '<span class="pill ok">사진 ' + o.photos.length + "장</span>"
                      : o.receipt === "있음"
                        ? '<span class="pill ok">영수증 있음</span>'
                        : o.receipt === "없음"
                          ? '<span class="pill bad">영수증 없음</span>'
                          : "";
                    const kindClass =
                      { 업무: "출장", 수입: "수입", 기타수입: "수입", 환불: "환불", 개인: "개인" }[o.biz] ||
                      "휴무";
                    const manual = isManualPay(o);
                    return `<details class="item payment-record k-${kindClass}" data-id="${esc(o.id)}" ${opened.has(o.id) ? "open" : ""}>
      <summary><span class="item-head"><span class="item-meta"><span class="pill ${bizPill}">${esc(app.ui.purpose(o))}</span>${rcPill}${o.separatePayment ? '<span class="pill gray">별도 결제</span>' : ""}${o.linkedManual ? '<span class="pill gray">통장 연결</span>' : ""}</span>
      <span class="when">${fmt(o.date)}</span></span>
      <span class="payment-figures"><span class="what"><b>${esc(manual ? app.ui.payName(o.merchant) : o.merchant)}</b></span><span class="amt">${esc(manual ? app.ui.money(o.amount, o.currency) : app.ui.recordFlow(o))}</span></span>
      <span class="sub">${esc([app.ui.category(o.cat), o.transport && o.transport !== o.merchant ? o.transport : "", o.method, o.repeatKey ? "반복 결제 허용" : ""].filter(Boolean).join(" · "))}</span></summary>
      <span class="sub record-meta">${payCardMeta(o)}</span>
      ${!manual && o.repeatKey ? '<button class="btn small tint" data-act="stopRepeat">다음 결제 자동 확정 끄기</button>' : ""}
      ${o.photos?.length ? '<button type="button" class="btn tint photo-link" data-act="viewPhotos">영수증 사진 ' + o.photos.length + "장 보기</button>" : ""}
      ${!manual && (["업무", "환불"].includes(o.biz) || o.photos?.length) ? '<button type="button" class="btn photo-link" data-act="bankPhotos">영수증 사진 ' + (o.photos?.length ? "수정" : "추가") + "</button>" : ""}
      <div class="acts">${!manual ? '<button class="btn small danger" data-act="del">분류 해제</button>' : '<button class="btn small tint" data-act="edit">지출 수정</button><button class="btn small danger" data-act="del" aria-label="지출 기록 삭제">지출 삭제</button>'}</div></details>`;
                  })
                  .join(""),
            )
            .join("")
        : "";
    }
    function stats(daysByDate) {
      const y = String(new Date().getFullYear());
      let trip = new Set(),
        home = new Set(),
        c = {};
      for (const [date, entry] of daysByDate) {
        if (!date.startsWith(y) || entry.reason) continue;
        if (entry.trip) {
          trip.add(date);
          const cc = entry.trip.country;
          c[cc] = (c[cc] || new Set()).add(date);
        } else if (entry.home) home.add(date);
      }
      const top = Object.entries(c)
        .sort((a, b) => b[1].size - a[1].size)
        .slice(0, 2)
        .map(([k, v]) => `${(CN[k] || k).replace(/\(.*\)/, "")} ${v.size}일`)
        .join(", ");
      const biz = S.pays.filter((p) => p.biz === "업무" && p.date.startsWith(y)).length;
      $("stats").innerHTML =
        `<div><b>${trip.size}일</b><span>${y}년 출장일</span></div><div><b>${home.size}일</b><span>재택일</span></div><div><b>${biz}건</b><span>업무 지출 기록</span></div>` +
        (top ? `<div><b style="font-size:0.9375rem">${esc(top)}</b><span>많이 간 곳</span></div>` : "");
    }
    function listClick(col, e) {
      const b = e.target.closest("button[data-act]");
      if (!b) return;
      const it = b.closest(".item"),
        id = it.dataset.id,
        act = b.dataset.act;
      if (col === "pays" && act === "stopRepeat") {
        const row = S.pays.find((o) => o.id === id);
        if (!row?.repeatKey) return;
        const updated = { ...row, saved: new Date().toISOString() };
        delete updated.repeatKey;
        delete updated.repeatAfter;
        b.disabled = true;
        store.put("pays", updated, { expected: row })
          .then(() => toast("이 결제는 그대로 두고 다음 결제부터 직접 확인해요."))
          .catch((error) => { b.disabled = false; toast(error.message); });
        return;
      }
      if (col === "pays" && (act === "viewPhotos" || act === "bankPhotos")) {
        const row = S.pays.find((o) => o.id === id);
        if (row) act === "viewPhotos" ? photos.open(row) : photos.editBank(row);
        return;
      }
      if (act === "edit") {
        if (col === "stays") return editStay(id);
        const y = window.scrollY;
        if (editPay(id)) expenses.rememberOrigin(id, y);
        return;
      }
      if (act === "linked") return monthBoard.showLinked(b.dataset.linked);
      if (act === "next") return nextFrom(id);
      if (act === "pay" && col === "stays") {
        const stay = S.stays.find((o) => o.id === id);
        if (stay) openPayForDate(tripPayDate(stay));
        return;
      }
      if (act === "del") removal.ask(col, it, b);
    }
    $("stayList").addEventListener("click", (e) => listClick("stays", e));
    $("payList").addEventListener("click", (e) => listClick("pays", e));
    $("payList").addEventListener(
      "toggle",
      (e) => {
        if (!e.target.matches(".payment-record")) return;
        if (!e.target.open) {
          if (e.target.querySelector(".confirm")) removal.cancel(false);
        }
        else app.ui.motion.enter(e.target.querySelector(".acts"));
      },
      true,
    );

    return { render, cancelRemoval: removal.cancel };
  };
}

;
/* app.js */
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  const { COUNTRIES, CN } = window.FieldPlaces;
  for (const [id, value] of Object.entries(window.FieldExamples.fixed)) {
    document.getElementById(id).placeholder = value;
  }

  const $ = (id) => document.getElementById(id);
  const S = { stays: [], pays: [], db: null, mode: "local", dl: null, editStay: null, editPay: null };
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const today = () => {
    const d = new Date();
    return (
      d.getFullYear() +
      "-" +
      String(d.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(d.getDate()).padStart(2, "0")
    );
  };
  const uid = () =>
    globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  const { dnum, calendarDays, monthLabel, isManualPay, validDate, currencyDigits } = window.FieldRecordValues;
  const shiftDate = (iso, days) => new Date((dnum(iso) + days) * 864e5).toISOString().slice(0, 10);
  const fmt = (s) => {
    const [, m, d] = s.split("-");
    return Number(m) + "/" + Number(d);
  };
  function dateCaption(start, end = start) {
    const cross = start.slice(0, 4) !== end.slice(0, 4);
    const label = (d) => {
      const year = cross || d.slice(0, 4) !== today().slice(0, 4) ? d.slice(0, 4) + "년 " : "";
      return (
        year +
        Number(d.slice(5, 7)) +
        "월 " +
        Number(d.slice(-2)) +
        "일 (" +
        "일월화수목금토"[new Date(d + "T12:00:00Z").getUTCDay()] +
        ")"
      );
    };
    return label(start) + (end === start ? "" : " ~ " + label(end));
  }

  let toastTimer = null;
  function toast(msg) {
    if (document.getElementById("removalImpact")) return;
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
  }

  toast.clear = () => {
    clearTimeout(toastTimer);
    $("toast").classList.remove("show");
    $("toast").textContent = "";
  };

  $("cc").innerHTML = COUNTRIES.map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join("");

  const fS = $("fStay");
  const dirty = new Set();
  const editingOriginal = { stays: null, pays: null };
  // These callbacks are used only after all controls have been mounted.
  const app = {
    get ui() {
      return ui;
    },
    get entry() {
      return entry;
    },
    get monthBoard() {
      return monthBoard;
    },
    get photos() {
      return photos;
    },
  };
  const store = window.createFieldStore({
    $,
    S,
    toast,
    showTab,
    render,
    closeDeletedEditors,
    renderLastSend: () => renderLastSend(),
    checkSendReminder: (onOpen) => checkSendReminder(onOpen),
  });
  const { KEY, syncLocalRecords, checkStorageProtection, setState, put, saveReviewPays, del } = store;
  window.FieldFamily = window.createFamilySync(store);
  const settings = window.createFieldSettings({ $, app, toast, writeStored: store.writeStored, setState });
  const {
    readDeviceSettings,
    loadPrivate,
    settingsDialog,
    settingsChanged,
    settingsError,
    showDeviceSettings,
    saveRates,
    setupReady,
  } = settings;
  const { renderLastSend, checkSendReminder, downloadFile, sendHistoryKey, recoveryKey, exportReceipts } =
    window.createFieldBackup({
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
    });
  const drafts = window.createFieldDrafts({
    $,
    S,
    app,
    uid,
    toast,
    dirty,
    editingOriginal,
    syncLocalRecords,
    extraFields: (col) =>
      col === "stays"
        ? { mode: calendar.dateMode, stage: entry.stage, mealsOpen: $("mealPicker").open }
        : {
            returnDate: expenses.returnDate,
            detailsOpen: $("payMoreDetails").open,
            termsOpen: $("payTerms").open,
            categoryOpen: $("payCategory").open,
            quick: entry.fast,
            ...photos.draft(),
          },
    restoreForm: restoreEditor,
  });
  const { parkDraft, leaveDraft, clearDraftData, snapshotDrafts, offerDrafts, rememberEntry } = drafts;
  const photos = window.createFieldReceipts({
    $,
    app,
    toast,
    put,
    protect: checkStorageProtection,
    remember: () => rememberEntry("pays"),
    refresh: () => syncPayDetails(),
  });
  const expenses = window.createFieldExpenses({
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
  });
  const {
    fP,
    resetPay,
    editPay,
    openReviewPay,
    cancelPayEdit,
    syncPayDetails,
    openPayForDate,
    payCurrency,
    readAmount,
  } = expenses;
  const calendar = window.createCalendarScreen({
    $,
    S,
    app,
    store,
    drafts,
    expenses,
    esc,
    COUNTRIES,
    CN,
    today,
    uid,
    dnum,
    shiftDate,
    fmt,
    dateCaption,
    fS,
    editingOriginal,
    toast,
    showTab,
    vibrateStep,
    dirty,
    isManualPay,
  });
  const {
    monthBoard,
    resetStay,
    editStay,
    openCalendarDate,
    openYearCalendar,
    syncDraft,
    goToStayForm,
    payOnSelectedDay,
    pauseStay,
    clearStayError,
    showStayError,
    syncKind,
    compactDates,
    restoreStayDraft,
  } = calendar;
  const historyView = window.createRecordHistory({
    $,
    S,
    app,
    store,
    calendar,
    photos,
    expenses,
    esc,
    CN,
    today,
    dnum,
    fmt,
    toast,
    calendarDays,
    monthLabel,
    isManualPay,
  });
  function render() {
    historyView.render();
  }

  function closeDeletedEditors() {
    let closed = false,
      parked = false;
    if (S.editPay && !S.pays.some((row) => row.id === S.editPay)) {
      parked = dirty.has("pays");
      if (!parkDraft("pays")) return;
      resetPay();
      closed = true;
    }
    if (S.editStay && !S.stays.some((row) => row.id === S.editStay)) {
      parked = parked || dirty.has("stays");
      if (!parkDraft("stays")) return;
      resetStay();
      fS.hidden = true;
      $("openStay").hidden = false;
      monthBoard.clearDraft();
      closed = true;
    }
    if (closed)
      toast(
        parked
          ? "원본이 삭제되어 수정하던 내용은 초안으로 남겼어요."
          : "고치던 기록이 삭제되어 입력칸을 비웠어요",
      );
  }

  // A detail screen never changes the device's preferred navigation.
  function vibrateStep() {
    if (ui.motionOff() || ui.prefs.haptics === "off") return;
    try {
      navigator.vibrate?.(12);
    } catch {}
  }
  function showTab(name, restoring = false, back = false) {
    historyView.cancelRemoval(false);
    if (ui.active !== name && !restoring) {
      if (ui.active === "pay" && dirty.has("pays")) window.FieldUsage.note("pay_left");
      if (ui.active === "cal" && dirty.has("stays")) window.FieldUsage.note("trip_left");
    }
    if (!restoring) {
      refreshDate();
      $("toast").classList.remove("show");
    }
    if (ui.active === "cal" && name !== "cal") $("returnGuide").hidden = true;
    if (name !== "pay" && $("tab-pay").classList.contains("quick-saved")) {
      entry.endQuick();
      expenses.closeNotice();
    }
    if (ui.active === "today" && name !== "today") {
      S.recentPay = null;
      S.previousPay = null;
    }
    const page = ui.show(name, restoring, back);
    window.FieldInstall.refresh(page);
    if (page === "pay") syncPayDetails();
    if (page === "send") renderLastSend();
    if (page === "today" || page === "overview") checkSendReminder(true);
    if (page === "year") window.FieldCalAnnual?.entered?.();
  }
  window.FieldCal = {
    get stays() {
      return S.stays;
    },
    get pays() {
      return S.pays;
    },
    get ui() {
      return ui;
    },
    navigate: showTab,
    addPay: (o, opts) => put("pays", o, opts),
    delPay: (id, opts) => del("pays", id, opts),
    syncLocalRecords,
    saveReviewPays,
    calendarDays,
    openCalendarDate,
    openYearCalendar,
    openReviewPay,
    uid,
    dl: () => S.dl,
    downloadFile,
    exportReceipts,
    toast,
    saveRates,
    vibrateStep,
  };
  function restoreEditor(col, d) {
    const stay = col === "stays";
    if (stay) resetStay();
    else {
      resetPay();
      $("paidNotice").hidden = true;
    }
    showTab(stay ? "cal" : "pay");
    if (d.orig) stay ? editStay(d.orig.id) : editPay(d.orig.id);
    if ((stay ? S.editStay : S.editPay) !== (d.orig?.id ?? null)) {
      toast("기존 기록을 다시 확인해 주세요.");
      return false;
    }
    const form = stay ? fS : fP;
    for (const [id, name, value, checked] of d.fields) {
      const el = id ? $(id) : Array.from(form.elements).find((e) => e.name === name && e.value === value);
      if (!el || el.form !== form || el.tagName === "BUTTON" || el.type === "file") continue;
      if (["radio", "checkbox"].includes(el.type)) el.checked = checked;
      else el.value = value;
    }
    if (stay) {
      restoreStayDraft(d);
      $("mealPicker").open = !!d.mealsOpen;
    } else expenses.restoreFields(d, (id) => d.fields.find((r) => r[0] === id)?.[2]);
    entry.restore(stay ? { stage: d.stage } : { quick: d.quick });
    return true;
  }

  let currentDay = today();
  function refreshDate() {
    if (currentDay === today()) return;
    currentDay = today();
    if (!dirty.has("stays") && !S.editStay && fS.hidden) {
      resetStay();
      monthBoard.clearDraft();
    }
    if (!dirty.has("pays") && !S.editPay && !expenses.returnDate && ui.active !== "pay") resetPay();
    render();
    window.FieldCalAnnual?.refreshYear?.();
  }
  function setupFlow() {
    const stickySave = () =>
      fS.classList.toggle("editing", !$("tab-cal").hidden && fS.getBoundingClientRect().top < 180);
    addEventListener("scroll", stickySave, { passive: true });
    const recent = $("recentSites");
    const more = document.createElement("button");
    more.type = "button";
    more.textContent = "더 보기";
    more.className = "chip";
    $("recentWrap").append(more);
    more.onclick = () => (more.textContent = recent.classList.toggle("expanded") ? "접기" : "더 보기");
    $("lodge").parentElement.after($("dayHoursField"));
    stickySave();

    $("blankPayment").onclick = () => payOnSelectedDay(fS.start.value);
    drafts.bind();
    // Schedule by local midnight (including daylight saving changes). The short
    // recheck also handles a time-zone change without a background/foreground event.
    let clockTimer;
    function checkLocalDay() {
      clearTimeout(clockTimer);
      if (document.hidden) return;
      refreshDate();
      const now = new Date(),
        next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      clockTimer = setTimeout(checkLocalDay, Math.min(60000, Math.max(100, next - now + 80)));
    }
    addEventListener("pageshow", checkLocalDay);
    addEventListener("focus", checkLocalDay);
    addEventListener("pagehide", () => clearTimeout(clockTimer));
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        clearTimeout(clockTimer);
        snapshotDrafts();
      } else checkLocalDay();
    });
    checkLocalDay();
    document.addEventListener(
      "click",
      (e) => {
        const button = e.target.closest("#offlineApply,#appCheckUpdate");
        if (!button || !/지금 업데이트|새로고침/.test(button.textContent)) return;
        const warning =
          settingsDialog.open && settingsChanged()
            ? "업데이트 전에 설정을 저장하거나 취소해 주세요."
            : !snapshotDrafts()
              ? "먼저 작성 중인 기록을 저장해 주세요."
              : "";
        if (!warning) return;
        e.stopImmediatePropagation();
        if (settingsDialog.open) settingsError(warning);
        else toast(warning);
      },
      true,
    );
  }
  // Close a temporary choice before leaving the underlying screen. Preserve any
  // unfinished schedule with the same snapshot mechanism as a page refresh.
  function backWithin(page) {
    if (historyView.cancelRemoval()) return true;
    if ($("staySave").disabled || $("fPay").inert) return true;
    if (page === "round") return window.FieldCalAnnual?.back?.();
    if (page === "transactions" && $("txDetail")) {
      $("txRows").querySelector('[data-tx][aria-expanded="true"]')?.click();
      return true;
    }
    if (page === "pay") {

      const compact = $("quickAdjust");
      if (compact?.getAttribute("aria-expanded") === "true") {
        compact.click();
        return true;
      }
      if (S.editPay && expenses.hasOrigin && !dirty.has("pays")) {
        cancelPayEdit();
        return true;
      }
      const opened = $("payList").querySelector("details[open]");
      if (opened && !S.editPay) {
        opened.open = false;
        opened.querySelector("summary").focus({ preventScroll: true });
        return true;
      }
    }
    if (page !== "cal") return false;
    if (entry.previousStep()) return true;
    if (!fS.hidden) {
      const stayHere =
        entry.startedInCalendar || (!entry.stage && !$("tab-cal").classList.contains("simple-day"));
      if (!pauseStay()) return true;
      if (ui.active === "today") return true;
      if (stayHere) {
        window.scrollTo({ top: 0, behavior: "instant" });
        ui.motion.enter($("calBoard"));
        return true;
      }
      return false;
    }
    if (!$("calHomeActions").hidden) {
      $("calHomeCancel").click();
      return true;
    }
    if (!$("calDayDetail").hidden) {
      $("calDayDetail").querySelector("[data-close]")?.click();
      return true;
    }
    if (!$("calDraftBar").hidden && !S.editStay) {
      $("calDraftClear").click();
      return true;
    }
    return false;
  }
  /* ── 시작 ── */
  const ui = window.createFieldExperience({
    $,
    S,
    esc,
    CN,
    today,
    shiftDate,
    dnum,
    fmt,
    monthLabel,
    isManualPay,
    calendarDays,
    toast,
    viewPhotos: (row) => photos.open(row),
    prepareDraftList(col) {
      if (!dirty.has(col)) return true;
      if (!parkDraft(col)) return false;
      if (col === "stays") $("stayCancel").click();
      else {
        resetPay();
        expenses.closeNotice();
      }
      return true;
    },
    navigate: showTab,
    monthBoard,
    editStay,
    editPay,
    renderLastSend,
    backWithin,
    settingsChanged,
    loadPrivate,
    saveRates,
    readDeviceSettings,
    dirty,
    resetStay,
    resetPay,
  });
  const entry = window.createFieldEntry({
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
    navigate: showTab,
    remember: rememberEntry,
  });
  checkStorageProtection();
  try {
    syncLocalRecords();
  } catch {
    /* The persistent warning keeps damaged records recoverable. */
  }
  setupFlow();
  resetStay();
  resetPay();
  render();
  showTab(ui.startup(), true);
  window.FieldUsage.note("begin");
  if (performance.now() > 3000) window.FieldUsage.note("slow_start");
  setupReady.then(()=>{
    ui.mountBack();
    window.FieldFamily.start();
    ui.familyLink();
    window.addEventListener("hashchange",ui.familyLink);
  });
  offerDrafts();
  checkSendReminder(true);
  window.addEventListener("storage", (event) => {
    if (event.storageArea !== localStorage) return;
    const changed = (key) => event.key === null || event.key === key;
    if (changed(KEY)) {
      try {
        syncLocalRecords();
      } catch {
        window.FieldCalAnnual?.invalidate?.(true);
      }
    }
    if (changed(window.FieldKeys.privateSettings)) {
      try {
        showDeviceSettings(loadPrivate());
      } catch (error) {
        $("pvDone").textContent = error.message;
      }
      window.FieldCalAnnual?.resetRules?.();
    }
    if (changed(window.FieldKeys.rates) && window.FieldCalAnnual?.state) {
      try {
        window.FieldCalAnnual.state.fx = readDeviceSettings(window.FieldKeys.rates);
      } catch (error) {
        window.FieldCalAnnual.state.fx = {};
        $("pvDone").textContent = error.message;
      }
    }
    if (changed(window.FieldKeys.privateSettings) || changed(window.FieldKeys.rates))
      window.FieldCalAnnual?.invalidate?.(true);
    if (changed(sendHistoryKey) || changed(recoveryKey)) {
      renderLastSend();
      checkSendReminder(false);
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkSendReminder(true);
  });
  store.connect();
  setTimeout(() => window.FieldPhotoStore.collect(), 3000);
}
