/* annual/guide.js */
// Year-end guidance uses the same calculated transactions and memo IDs as the full list.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createFieldGuide = function ({
    $,
    esc,
    FC,
    A,
    D,
    eur,
    reviewMemo,
    reviewType,
    reviewCategories,
    reviewLabel,
    changeReview,
    resultsCurrent,
    open,
    run,
    fileCount,
  }) {
    const { ui } = FC,
      { icon, yearPicker } = ui;
    const box = $("tab-guide"),
      host = $("tab-round");
    const stateKey = window.FieldKeys.progressPrefix;
    let last = null,
      saveFailed = false,
      asking = "",
      running = false;
    // Persist only irreversible identifiers for ordering. Original bank rows remain in the tab.
    let keys = new Map(),
      year = "",
      progress = {};
    const key = (t) => keys.get(t.txKey);
    const saved = () => stateKey + year;
    const validId = (v) => typeof v === "string" && /^[0-9a-f]{40}$/.test(v);
    const safeList = (value) => (Array.isArray(value) ? value.filter(validId) : []);
    function read(y) {
      let p = {};
      try {
        p = JSON.parse(localStorage.getItem(stateKey + y) || "{}") || {};
      } catch {}
      return {
        size: p.size === 10 ? 10 : 5,
        queue: safeList(p.queue).slice(0, 10),
        later: new Set(safeList(p.later)),
        held: new Set(safeList(p.held)),
      };
    }
    function write() {
      if (!year || !globalThis.crypto?.subtle) {
        saveFailed = true;
        return;
      }
      try {
        localStorage.setItem(
          saved(),
          JSON.stringify({ ...progress, held: [...progress.held], later: [...progress.later] }),
        );
        saveFailed = false;
      } catch {
        saveFailed = true;
      }
    }
    async function keysFor(rows) {
      const pairs = new Map(),
        encoder = new TextEncoder();
      const ids = [...new Set(rows.map((t) => t.txKey).filter(Boolean))];
      for (let n = 0; n < ids.length; n += 250) {
        await Promise.all(
          ids.slice(n, n + 250).map(async (id) => {
            if (keys.has(id)) {
              pairs.set(id, keys.get(id));
              return;
            }
            if (!globalThis.crypto?.subtle) {
              pairs.set(id, FC.uid());
              return;
            }
            const digest = await crypto.subtle.digest("SHA-256", encoder.encode(id));
            pairs.set(
              id,
              Array.from(new Uint8Array(digest, 0, 20), (b) => b.toString(16).padStart(2, "0")).join(""),
            );
          }),
        );
      }
      return pairs;
    }
    const eligible = (t) => !!(t.txKey && t.c && !t.memoConflict && !t.bankCandidates && !t.linkPending);
    const todo = () => A.out?.chk.filter(eligible) || [];
    function restore(out, ids) {
      keys = ids;
      if (out.year !== year) {
        year = out.year;
        progress = read(year);
        last = null;
        asking = "";
      }
      D.held.clear();
      for (const t of out.pending) if (progress.held.has(key(t))) D.held.add(t.txKey);
    }
    function reset() {
      keys.clear();
      last = null;
      asking = "";
      year = "";
      progress = {};
      saveFailed = false;
    }
    function toggleHeld(t, held) {
      if (held) progress.held.add(key(t));
      else progress.held.delete(key(t));
      write();
    }
    function queueStatus() {
      const all = todo(),
        map = new Map(all.map((t) => [key(t), t]));
      const ids = new Set(keys.values()),
        queue = progress.queue || [],
        later = progress.later || new Set();
      const compatible = queue.length > 0 && queue.every((k) => ids.has(k));
      const remaining = compatible ? queue.map((k) => map.get(k)).filter(Boolean) : [];
      const available = all.filter((t) => !later.has(key(t))),
        parked = all.length - available.length;
      const next = remaining.find((t) => !later.has(key(t)));
      const done = compatible
        ? queue.filter(
            (k) => !map.has(k) && A.out.rows.some((t) => key(t) === k && t.memoRef && t.kind !== "확인필요"),
          ).length
        : 0;
      return { all, available, parked, remaining, next, done, compatible, queue };
    }
    const action = (v, label, css = "") =>
      `<button type="button" class="btn ${css}" data-guide="${v}">${esc(label)}</button>`;
    function sizeButtons(q) {
      const n = q.available.length;
      const sameQueue = q.next && n === q.remaining.filter((t) => !progress.later.has(key(t))).length;
      let buttons = "";
      if (n > 5)
        buttons = action("5", "5건씩 보기", q.next ? "" : "main") + action("10", "10건씩 보기", "tint");
      else if (n && !sameQueue) buttons = action("5", n + "건 분류하기", q.next ? "wide" : "main wide");
      buttons += action("list", "전체 목록 보기", n ? "wide" : "main wide");
      const controls = `<div class="round-buttons">${buttons}</div>`;
      return q.next
        ? `<details class="round-options"><summary>다른 방식으로 보기</summary>${controls}</details>`
        : controls;
    }
    function guide() {
      const yr = $("aYear").value,
        out = A.out,
        s = out?.summary,
        files = fileCount();
      const count = FC.stays.filter((r) => r.start.slice(0, 4) <= yr && r.end.slice(0, 4) >= yr).length;
      const q = queueStatus(),
        waiting = s ? s.left - q.all.length : 0;
      const backup = !!out?.compared;
      const issues = s ? s.omissions + out.calendarIssues.length : 0;
      const hasRecords = count || FC.pays.some((r) => r.date.startsWith(yr) && (!r.txKey || r.linkedManual));
      const hasResults = s && !s.empty;
      const steps = [
        ["일정", "출장 일정 확인", count ? "일정 " + count + "건 · 달력에서 날짜 확인" : "달력 열기"],
        ["자료", "통장 자료 불러오기", files ? "선택한 파일 " + files + "개" : "N26 · Wise · Sorted 장부"],
        [
          "분류",
          "거래 분류",
          hasResults
            ? "미분류 " +
              s.left +
              "건" +
              (q.parked ? " · 미룬 거래 " + q.parked + "건" : "") +
              " · 추천 " +
              out.pending.length +
              "건"
            : "파일 확인 후 진행",
        ],
        [
          "누락",
          "빠진 기록 확인",
          hasResults
            ? issues
              ? "확인할 항목 " + issues + "건"
              : s.missingMonths
                ? "N26 거래가 없는 달 " + s.missingMonths + "개월"
                : "일정과 통장 내역 점검"
            : "외출 시간과 통장 파일 점검",
        ],
        [
          "중복",
          "중복 지출 확인",
          hasResults
            ? backup
              ? "장부 일치 후보 " + s.dupes + "건"
              : "장부 대조 전 · 이미 올린 내역 확인"
            : "기존 장부와 대조",
        ],
        ["검토", "최종 금액 검토", hasResults ? "확정 업무비 " + eur(s.cost) + "€" : "수입과 확정 비용 확인"],
        [
          "파일",
          "파일 만들기",
          hasResults
            ? "업로드용 " + Object.keys(out.groups).length + "개 · 보관용 엑셀"
            : "엑셀과 장부용 파일 받기",
        ],
      ];
      const pending = s?.left || out?.pending.length;
      const target = !hasResults || s.errors ? 1 : pending ? 2 : issues ? 3 : s.dupes ? 4 : 5;
      const stepsOpen = !!box.querySelector(".outline[open]");
      let head;
      if (!s) {
        const saved = FC.pays.some((p) => p.txKey && p.date.startsWith(yr));
        const title = files
          ? yr + "년 파일 " + files + "개를 골랐어요"
          : hasRecords
            ? yr + "년 통장 내역도<br>같이 정리할까요?"
            : yr + "년 통장 내역을<br>불러올까요?";
        head = `<img src="${window.FcArt.task}" class="guide-art" width="63" height="63" alt=""><h3>${title}</h3>
      ${saved ? '<p class="fineprint">저장한 거래 분류는 그대로예요.</p>' : ""}
      ${action(files ? "run" : "자료", files ? "선택한 자료로 이어서 정리" : "통장 파일 불러오기", "main")}
      ${!files && hasRecords ? action("run", "앱에 적은 일정과 지출만 정리", "tint") : ""}`;
      } else if (s.errors)
        head = `<h3>자료를 모두 읽지 못했어요</h3>${action("오류", "파일 다시 확인", "main")}`;
      else if (s.empty)
        head = `<h3>${yr}년에 정리할 기록이 없어요</h3><p class="fineprint">통장 파일의 거래 기간을 확인하거나 다른 연도를 골라 주세요.</p>${action("자료", "연도와 파일 확인", "main")}`;
      else if (q.all.length) {
        const notes = [
          q.parked && "미룬 거래 " + q.parked + "건 포함",
          waiting && "목록에서 직접 비교할 거래 " + waiting + "건",
        ].filter(Boolean);
        head = `<h3>분류할 거래가 ${s.left}건 있어요</h3>${notes.length ? '<p class="fineprint">' + notes.join(" · ") + "</p>" : ""}
       ${q.next ? action("resume", "이어서 하기 · 이번 묶음 " + q.done + "/" + q.queue.length + "건 저장", "main") : ""}
       ${sizeButtons(q)}
       ${q.parked ? action("later", "미룬 거래 " + q.parked + "건 다시 보기", "tint") : ""}`;
      } else if (waiting)
        head = `<h3>직접 확인할 거래가 ${waiting}건 있어요</h3>${action("list", "목록에서 비교하기", "main")}`;
      else if (out.pending.length)
        head = `<h3>추천 비용 ${out.pending.length}건을 확인해 주세요</h3><p class="fineprint">추천 비용은 확인한 뒤에만 장부 파일에 들어가요.</p>${action("추천", "추천 비용 검토하기", "main")}`;
      else
        head = `<h3>${issues ? "빠진 기록을 확인해 주세요" : s.dupes ? "장부와 겹칠 수 있는 거래가 있어요" : "금액을 확인하고 파일을 받으세요"}</h3>
      ${backup ? "" : '<p class="fineprint">이미 올린 거래가 있으면 장부 ZIP으로 중복을 확인해 주세요.</p>'}${action(steps[target][0], steps[target][1], "main")}`;
      const course = steps
        .map(([id, title, note], i) => {
          const content = `<span class="num">${i + 1}</span><span class="line-copy"><b>${title}</b><small>${esc(note)}</small></span>`;
          if (!hasResults && i > 1) return `<div class="course-item waiting">${content}</div>`;
          return `<button type="button" class="course-item ${target === i ? "active" : ""}" data-guide="${id}">${content}${icon("ChevronRight", 18)}</button>`;
        })
        .join("");
      box.innerHTML = `<div class="page-title"><h2>연말 정리</h2>${yearPicker()}</div>
      <div class="course-meter">
        <span>${target+1} / ${steps.length}단계</span><b>${steps[target][1]}</b>
        <progress value="${target+1}" max="${steps.length}" aria-label="현재 정리 단계"></progress>
      </div>
      <div class="panel guide-head">${head}${saveFailed ? '<p class="err">기기 저장 공간이 부족해 이번 묶음 순서를 보관하지 못했어요.</p>' : ""}</div>
      <details class="panel outline" ${stepsOpen ? "open" : ""}><summary>전체 정리 순서 ${icon("ChevronRight", 19)}</summary><div class="course">${course}</div></details>
      <div class="course-links"><button class="text-link" data-go="year">연말 정리 도구 전체 보기 ${icon("ArrowRight", 17)}</button>
        <button class="text-link" data-guide="leave" type="button">${hasResults&&!pending&&!issues?"정리 마치기":"나중에 이어서 하기"}</button></div>`;
    }
    function begin(which) {
      if (!A.out || !resultsCurrent()) return;
      const q = queueStatus();
      if (which !== "resume") {
        const later = which === "later";
        const next = (later ? q.all.filter((t) => progress.later.has(key(t))) : q.available).slice(
          0,
          later ? progress.size : Number(which),
        );
        if (!next.length) {
          guide();
          return;
        }
        progress.queue = next.map(key);
        if (!later && q.available.length > 5) progress.size = Number(which);
        if (later) next.forEach((t) => progress.later.delete(key(t)));
        last = null;
      }
      asking = "";
      write();
      FC.navigate("round");
    }
    function round() {
      if (running) return;
      const q = queueStatus(),
        t = q.next;
      const previous = host.querySelector("progress")?.value;
      const earlier = host.querySelector(".round-hero h2")?.textContent;
      const categoryOpen = !!$("roundCat");
      const issue = saveFailed
        ? '<p class="err">이 기기에 순서를 저장하지 못했어요. 나중에 전체 목록에서도 확인할 수 있어요.</p>'
        : "";
      if (!A.out || !q.compatible) {
        host.innerHTML =
          '<div class="panel guide-head"><h3>거래 자료를 다시 확인해 주세요</h3>' +
          action("return", "단계별 정리로", "main") +
          "</div>";
        return;
      }
      const skipped = q.remaining.filter((r) => progress.later.has(key(r))).length;
      const meta = `<div class="line-title round-head"><b>이번 묶음 · ${q.done} / ${q.queue.length}건 저장</b>${t ? '<button class="text-link" data-guide="return">여기서 멈추기</button>' : ""}</div>
     <progress aria-label="이번 묶음에서 저장한 거래" value="${q.done}" max="${q.queue.length}"></progress>${issue}`;
      if (!t) {
        host.innerHTML = `<section class="panel guide-head">${meta}
        <h2>${q.done ? q.done + "건을 분류했어요" : "아직 분류한 거래가 없어요"}</h2>
        <p class="round-note">${skipped ? "이번에 미룬 " + skipped + "건을 포함해 " : ""}전체 미분류 ${A.out.chk.length}건 · 추천 ${A.out.pending.length}건</p>
        ${q.available.length ? action(String(progress.size), "다음 " + Math.min(progress.size, q.available.length) + "건 보기", "main") : ""}
        ${q.parked ? action("later", "미룬 거래 다시 보기", "tint") : ""}
        ${action("return", "단계별 정리로", q.available.length ? "" : "main")}
        ${last ? action("undo", "방금 한 작업 되돌리기") : ""}<p id="roundIssue" class="err" role="alert"></p></section>`;
        ui.motion.progress(host.querySelector("progress"), previous);
        ui.motion.enter(host.querySelector("h2"));
        return;
      }
      const type = reviewType(t),
        income = type === "in",
        tax = type === "tax";
      const trip = FC.calendarDays(FC.stays).get(t.when);
      const context =
        trip && !trip.reason && trip.trip?.site
          ? "이날은 " + trip.trip.site + " 출장 중이었어요."
          : trip?.home
            ? "이날은 재택근무를 했어요."
            : "";
      const label = tax ? "어떤 세금을 냈나요?" : income ? "어떤 돈을 받았나요?" : "업무에 쓴 돈인가요?";
      const category = asking === "업무" || asking === "환불";
      const categories = category ? reviewCategories(type) : [];
      const opts = categories.map((c) => `<option value="${esc(c)}">${esc(ui.category(c))}</option>`).join("");
      const settle = (biz, label, cls = "") =>
        `<button class="btn ${cls}" data-answer="${biz}">${label}</button>`;
      const choices = tax
        ? settle("부가세", "부가세 납부") + settle("개인", "소득세·기타")
        : income
          ? (t.refundHint ? settle("환불", "일할 때 쓴 돈을 돌려받았어요", "main") : "") +
            settle("수입", "매출이에요") +
            settle("기타수입", "기타 사업수입") +
            (t.refundHint ? "" : settle("환불", "일할 때 쓴 돈을 돌려받았어요")) +
            settle("개인", "개인 입금")
          : settle("업무", "업무에 썼어요") + settle("개인", "개인 지출이에요");
      host.innerHTML = `<section class="panel">${meta}<div class="round-hero">
      <div class="date-line"><b>${esc(t.when)} · ${esc(t.source)}</b><span class="tagline">${income ? "입금" : "출금"}</span></div>
      <h2>${esc(t.party || t.text || "이름 없는 거래")}</h2>
      <strong class="figure">${esc(!t.c && t.orig ? FC.ui.flow(t.orig, t.cur) : FC.ui.flow(t.c / 100))}</strong>
      <p class="fineprint">${esc([t.cur !== "EUR" && t.orig != null && t.c ? FC.ui.flow(t.orig, t.cur) : "", reviewLabel(t), t.note, context].filter(Boolean).join(" · "))}</p></div>
      <h3>${asking === "환불" ? "어떤 비용을 돌려받았나요?" : category ? "어떤 비용인가요?" : label}</h3><div class="round-actions">
      ${category ? '<select id="roundCat" aria-label="비용 분류"><option value="">비용 항목을 골라 주세요</option>' + opts + '</select><button class="btn main" data-answer="confirm" disabled>분류 저장</button>' + action("back", "다시 고르기") : choices + (tax ? "" : settle("이동", "내 계좌끼리 이체"))}
      ${action("skip", "이 거래 미루기", "tint")}</div>
      <p id="roundIssue" class="err" role="alert"></p>
      <div class="line-title">${last ? `<button class="text-link" data-guide="undo">${last.memo ? esc(last.memo.merchant) + " · " : ""}되돌리기</button>` : ""}<button class="text-link" data-guide="list">전체 목록 보기</button></div>
      <p class="fineprint">${skipped ? "이번 묶음에서 미룬 거래 " + skipped + "건 · " : ""}미분류 총 ${A.out.chk.length}건</p>
    </section>`;
      if (earlier && ui.active === "round") {
        ui.motion.progress(host.querySelector("progress"), previous);
        if (categoryOpen !== category) ui.motion.enter(host.querySelector(".round-actions"), category ? 1 : -1);
        if (earlier !== host.querySelector(".round-hero h2").textContent || q.done !== previous) {
          const distance = previous > q.done ? -8 : 8;
          ui.motion.animate(
            host.querySelector(".round-hero"),
            [
              { opacity: 0.54, transform: "translateY(" + distance + "px)" },
              { opacity: 1, transform: "none" },
            ],
            215,
          );
        }
      }
      if (category)
        $("roundCat").onchange = (e) => {
          const b = host.querySelector("[data-answer=confirm]");
          b.disabled = !e.target.value;
          b.textContent = e.target.value
            ? ui.category(e.target.value) + (asking === "환불" ? " 환불 저장" : " 저장")
            : "분류 저장";
        };
      if (category && categories.includes(t.suggested)) {
        $("roundCat").value = t.suggested;
        $("roundCat").dispatchEvent(new Event("change"));
      }
    }

    async function decide(biz) {
      const t = queueStatus().next;
      if (!t || running || D.busy || !resultsCurrent()) return;
      if (biz === "업무" || biz === "환불") {
        asking = biz;
        round();
        $("roundCat").focus({ preventScroll: true });
        return;
      }
      const cat =
        biz === "confirm"
          ? $("roundCat").value
          : biz === "부가세"
            ? "부가세 납부"
            : biz === "이동"
              ? "본인 이체"
              : biz === "수입"
                ? "매출"
                : biz === "기타수입"
                  ? "기타 사업수입"
                  : "개인";
      if (!cat) return;
      const kind = biz === "confirm" ? asking : biz === "부가세" ? "업무" : biz;
      const previous = FC.pays.find((m) => m.txKey === t.txKey);
      const memo = reviewMemo(t, previous, kind, cat),
        id = key(t);
      await commit(async () => {
        await FC.addPay(memo, { keepAnnual: true, expected: previous, expectNew: !previous });
        last = { id, memo, previous };
        window.FieldUsage.note("step_saved");
      });
    }
    async function commit(task) {
      if (running || !A.out || D.busy) return;
      running = true;
      host.inert = true;
      host.setAttribute("aria-busy", "true");
      let ok = false;
      try {
        ok = await changeReview(task);
      } finally {
        running = false;
        host.inert = false;
        host.removeAttribute("aria-busy");
      }
      asking = "";
      write();
      if (ui.active === "round") {
        round();
        if (!ok && $("roundIssue"))
          $("roundIssue").textContent = $("aMsg").textContent || "저장되지 않았어요. 다시 확인해 주세요.";
        window.scrollTo({ top: 0, behavior: "instant" });
      }
      if (ok) FC.vibrateStep();
    }
    async function undo() {
      if (!last || !A.out) return;
      const h = last;
      if (!h.memo) {
        progress.later.delete(h.id);
        last = null;
        write();
        round();
        return;
      }
      await commit(async () => {
        if (h.previous) await FC.addPay(h.previous, { keepAnnual: true, expected: h.memo });
        else await FC.delPay(h.memo.id, { keepAnnual: true, quiet: true, expected: h.memo });
        last = null;
        window.FieldUsage.note("review_undo");
      });
    }
    function pause() {
      asking = "";
    }
    function handle(e) {
      const b = e.target.closest("button");
      if (!b || running || b.disabled) return;
      const value = b.dataset.guide;
      if (b.dataset.answer) return decide(b.dataset.answer);
      if (!value) return;
      if (value === "leave") return FC.ui.finishCourse();
      if (value === "back") {
        asking = "";
        round();
        return;
      }
      if (value === "return") {
        FC.navigate("guide");
        return;
      }
      if (value === "run") {
        b.disabled = true;
        run().finally(() => {
          if (!A.out && ui.active === "guide") open("aYear", true);
          b.disabled = false;
        });
        return;
      }
      if (value === "undo") return undo();
      if (value === "skip") {
        const row = queueStatus().next;
        if (!row || !resultsCurrent()) return;
        last = { id: key(row) };
        progress.later.add(last.id);
        asking = "";
        write();
        round();
        window.scrollTo({ top: 0, behavior: "instant" });
        return;
      }
      if (["resume", "later", "5", "10"].includes(value)) return begin(value);
      if (value === "일정") {
        FC.openYearCalendar($("aYear").value);
        return;
      }
      if (value === "오류") return open("fileError", true);
      if (!A.out || value === "자료") {
        open("aYear", true);
        if (value !== "자료") FC.toast("자료를 먼저 불러오면 이 단계를 확인할 수 있어요.");
        return;
      }
      if (value === "분류") {
        const q = queueStatus();
        if (q.next) return begin("resume");
        if (q.available.length) return begin("5");
        if (!A.out.chk.length) return open(A.out.pending.length ? "aApprove" : "aSum", true);
      }
      const id = {
        list: "aChk",
        분류: "aChk",
        누락: A.out.calendarIssues.length ? "aCalendarAudit" : "aSum",
        중복: A.out.compared ? "aCats" : "aSorted",
        검토: "aSum",
        파일: "aXlsx",
        추천: "aApprove",
      }[value];
      if (id) open(id, true);
    }
    host.onclick = box.onclick = handle;
    function back() {
      if (!asking || running) return false;
      asking = "";
      round();
      return true;
    }
    return { restore, keysFor, reset, toggleHeld, guide, round, pause, back };
  };
}
