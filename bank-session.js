/* annual/bank-session.js */
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createBankSession = function ({ $, FC, A, loadN26, loadWise, loadSorted, invalidate, run, markStep }) {
    // Files stay in this browser tab's session, separate from records and exported backups.
    const fileSlots = { aN26: "n26", aWise: "wise", aSorted: "sorted" };
    const fileIds = Object.keys(fileSlots);
    const sessionKey = window.FieldKeys.bankPrefix + location.pathname.replace(/index\.html$/, "");
    const fileStatus = $("fileSessionStatus");
    const noFiles = "파일은 이 탭에만 보관해요. 공용 기기에서는 사용 후 목록에서 빼 주세요.";
    let fileVersion = 0;
    // Retain the name and position of an unreadable input, never its rejected contents.
    // Its empty placeholder continues to block a complete result until replaced or removed.
    const reselect = new WeakSet();
    const slotFiles = (id) =>
      id === "aSorted" ? (A.files.sorted ? [A.files.sorted] : []) : A.files[fileSlots[id]];
    function assignFiles(id, files) {
      A.files[fileSlots[id]] = id === "aSorted" ? files[0] || null : files;
      const input = $(id);
      if (!files.length) {
        input.value = "";
        return;
      }
      // A reconstructed file is still usable if the browser forbids replacing FileList.
      try {
        const transfer = new DataTransfer();
        for (const file of files) transfer.items.add(file);
        input.files = transfer.files;
      } catch {
        input.value = "";
      }
    }
    function showFileState(id, files, problem = "", checking = false) {
      const label = $(id + "n"),
        clear = document.querySelector('[data-clear="' + id + '"]');
      const upload = document.querySelector('[data-pick="' + id + '"]'),
        bank = id.slice(1);
      const multiple = files.length > 1;
      upload.hidden = !!problem && !multiple;
      upload.textContent = multiple ? "전체 교체" : "파일 선택";
      upload.setAttribute("aria-label", bank + (id === "aSorted" ? " ZIP" : " CSV") + " " + upload.textContent);
      clear.textContent = multiple ? files.length + "개 모두 빼기" : "목록에서 빼기";
      clear.setAttribute("aria-label", bank + " 파일 " + clear.textContent);
      const has = files.length > 0;
      label.textContent = has
        ? (files.length > 1 ? files.length + "개 · " : "") +
          files.map((f) => f.name).join(", ") +
          (checking ? " · 확인 중" : "")
        : "선택된 파일 없음";
      label.classList.toggle("has-files", has && !problem && !checking);
      if (has && !problem && !checking) {
        label.insertAdjacentHTML(
          "afterbegin",
          `<svg class="imported-file" viewBox="0 0 28 26" aria-hidden="true">
      <path fill="#164cb7" d="M1 7a3 3 0 0 1 3-3h6l3 3h11a3 3 0 0 1 3 3v11H1Z"/>
      <g class="sheet-in-folder"><rect x="7" y="2" width="15" height="18" rx="2" fill="#fff"/><path d="M10 6h9M10 9h7" stroke="#72aeff" stroke-width="1.5" stroke-linecap="round"/></g>
      <rect x="1" y="11" width="26" height="14" rx="3" fill="#2272eb"/>
      <path class="motion-check" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m10 18 2.5 2.5L18 15"/>
    </svg>`,
        );
      }
      clear.hidden = !has;
      const alert = $(id + "Problem");
      alert.textContent = problem;
      alert.hidden = !problem;
      $(id).setAttribute("aria-invalid", String(!!problem));
      $(id + "Move")?.setAttribute("hidden", "");
      $(id + "Fixes").replaceChildren();
      $(id + "Fixes").hidden = true;
    }
    function repairFiles(id, files, indices, version, optional = false) {
      const host = $(id + "Fixes");
      const box = optional ? document.createElement("details") : host;
      if (optional) {
        const summary = document.createElement("summary");
        summary.textContent = "한 파일만 바꾸거나 빼기";
        box.append(summary);
        host.append(box);
        host.hidden = false;
      }
      for (const index of indices) {
        const file = files[index],
          group = document.createElement("div");
        const picker = document.createElement("input"),
          button = document.createElement("button");
        picker.type = "file";
        picker.hidden = true;
        picker.accept = $(id).accept;
        picker.multiple = files.length === 1 && $(id).multiple;
        picker.dataset.replaceIndex = String(index);
        button.type = "button";
        button.className = "btn tint small";
        button.dataset.retryFile = id;
        const title = id.slice(1) + " " + (files.length > 1 ? index + 1 + "번째 " : "") + file.name;
        button.textContent = files.length === 1 ? "이 파일 다시 선택" : "이 파일만 다시 선택";
        button.setAttribute("aria-label", title + " " + button.textContent);
        if (!optional) button.setAttribute("aria-describedby", id + "Problem");
        if (files.length > 1) {
          const label = document.createElement("span");
          label.textContent = index + 1 + ". " + file.name;
          group.append(label);
        }
        const update = (replacements) => {
          // The tab may have been reset while the system file picker was open.
          if (fileVersion !== version || slotFiles(id)[index] !== file) return;
          const next = [...files];
          next.splice(index, 1, ...(replacements || []));
          assignFiles(id, next);
          updateSelection(false, id);
          document.querySelector('[data-pick="' + id + '"]').focus({ preventScroll: true });
        };
        button.onclick = () => picker.click();
        picker.onchange = () => {
          if (picker.files.length) update([...picker.files]);
        };
        group.append(button, picker);
        if (files.length > 1) {
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "btn small";
          remove.setAttribute("aria-label", title + " 이 파일만 빼기");
          remove.textContent = "이 파일만 빼기";
          remove.onclick = () => { window.FieldUsage.note("file_remove"); update(null); };
          group.append(remove);
        }
        box.append(group);
      }
      box.hidden = !box.childElementCount;
    }
    function readBankFiles(id, texts, files, year) {
      const audit = [],
        names = files.map((f) => f.name);
      if (id === "aN26") loadN26(texts, year, audit, names);
      else loadWise(texts, year, new Set(), A.fx, audit, names);
      return audit.filter((r) => r[2] === "파일 오류");
    }
    async function validateSlot(id, year, version) {
      const files = slotFiles(id);
      showFileState(id, files, "", true);
      if (!files.length) return [];
      let problem = "",
        move = false,
        invalid = [];
      const other = id === "aN26" ? "aWise" : "aN26";
      try {
        if (id === "aSorted") {
          if (reselect.has(files[0])) problem = "장부 ZIP을 다시 선택해 주세요.";
          else await loadSorted(files[0], year);
        } else {
          const reads = await Promise.allSettled(files.map((f) => f.text()));
          if (version !== fileVersion) return [];
          const texts = reads.map((r) => (r.status === "fulfilled" ? r.value : ""));
          // Index each input separately for repairs, even if two CSVs have the same name.
          const issues = files.flatMap((file, i) => {
            const errors = reselect.has(file)
              ? [[file.name, 0, "파일 오류", "다시 선택해 주세요."]]
              : reads[i].status === "rejected"
                ? [[file.name, 0, "파일 오류", "파일을 열지 못했어요."]]
                : readBankFiles(id, [texts[i]], [file], year);
            if (errors.length) invalid.push(i);
            return errors;
          });
          if (issues.length) {
            move =
              invalid.length === files.length &&
              reads.every((r) => r.status === "fulfilled") &&
              !readBankFiles(other, texts, files, year).length;
            const name = other.slice(1);
            problem = move
              ? name + " 파일이에요. " + name + " 칸으로 옮겨 주세요."
              : issues
                  .map((r) => r[0] + " · " + r[3].replace("파일을 제외했어요.", "이 파일은 계산에서 빠져요."))
                  .join(" ");
          }
        }
      } catch (error) {
        problem =
          id === "aSorted"
            ? "장부 ZIP을 확인해 주세요. " + String(error.message || "").slice(0, 180)
            : "파일을 읽지 못했어요. 원본 CSV를 다시 골라 주세요.";
      }
      if (version !== fileVersion) return [];
      showFileState(id, files, problem);
      if (problem) window.FieldUsage.note("file_failed");
      if (problem) repairFiles(id, files, invalid.length ? invalid : files.map((_, i) => i), version);
      else if (files.length > 1) repairFiles(id, files, files.map((_, i) => i), version, true);
      if (move) $(id + "Move").hidden = false;
      return problem && !move ? (invalid.length ? invalid : files.map((_, i) => i)) : [];
    }
    function sessionMessage(text, failed = false, retention = "") {
      fileStatus.textContent = text;
      fileStatus.classList.toggle("session-failed", failed);
      for (const id of fileIds) {
        const note = $(id + "Retention"),
          has = slotFiles(id).length > 0;
        note.hidden = !has || !retention;
        note.textContent = has ? retention : "";
        note.classList.toggle("file-error", failed);
      }
    }
    function forgetFiles() {
      try {
        sessionStorage.removeItem(sessionKey);
      } catch {}
    }
    async function encodeAnnualFile(file) {
      let blob = file,
        compressed = false;
      if (
        file.size > 65536 &&
        file.size <= 32 * 1024 * 1024 &&
        window.CompressionStream &&
        window.DecompressionStream &&
        !/\.zip$/i.test(file.name)
      ) {
        const smaller = await new Response(file.stream().pipeThrough(new CompressionStream("gzip"))).blob();
        if (smaller.size < file.size) {
          blob = smaller;
          compressed = true;
        }
      }
      if (blob.size > 4 * 1024 * 1024) throw Error("quota");
      const content = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(reader.error);
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.readAsDataURL(blob);
      });
      return { name: file.name, type: file.type, modified: file.lastModified, compressed, content };
    }
    function retryFile(name) {
      const file = new File([], name);
      reselect.add(file);
      return file;
    }
    async function decodeAnnualFile({ name, type, modified, compressed, content, retry }) {
      if (retry) return retryFile(name);
      const bytes = Uint8Array.from(atob(content), (c) => c.charCodeAt(0));
      const data = compressed
        ? await new Response(
            new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),
          ).arrayBuffer()
        : bytes;
      return new File([data], name, { type, lastModified: modified });
    }
    async function updateSelection(restored = false, changed = "") {
      const version = ++fileVersion,
        year = $("aYear").value;
      invalidate(true);
      if (!restored) forgetFiles();
      const count = fileIds.reduce((n, id) => n + slotFiles(id).length, 0);
      $("clearAnnualFiles").hidden = fileIds.filter((id) => slotFiles(id).length).length < 2;
      sessionMessage(count ? "파일을 확인하고 있어요." : noFiles, false, count ? "확인 중…" : "");
      const reports = await Promise.all(fileIds.map((id) => validateSlot(id, year, version)));
      if (version !== fileVersion) return;
      if (changed && !restored && FC.ui.active === "year") {
        const folder = $(changed + "n").querySelector(".imported-file");
        if (folder) {
          FC.ui.motion.animate(
            folder.querySelector(".sheet-in-folder"),
            [
              { transform: "translate(1px,-7px) rotate(5deg)", opacity: 0.4 },
              { transform: "translateY(1px)", opacity: 1, offset: 0.72 },
              { transform: "none" },
            ],
            390,
          );
          FC.ui.motion.saved(folder);
        }
      }
      const failed = reports.reduce((n, errors) => n + errors.length, 0);
      if (!count && !restored && year === String(new Date().getFullYear())) return;
      try {
        if (!restored) {
          const groups = await Promise.all(
            fileIds.map((id, index) =>
              Promise.all(
                slotFiles(id).map((file, i) =>
                  reports[index].includes(i) ? { name: file.name, retry: true } : encodeAnnualFile(file),
                ),
              ),
            ),
          );
          if (version !== fileVersion) return;
          if (!history.state?.fieldcalFiles)
            history.replaceState({ ...history.state, fieldcalFiles: true }, "");
          FC.ui.markFiles();
          const saved = JSON.stringify({ year, groups });
          // Leave room for forms and calendar drafts in the same session storage.
          if (saved.length > 4 * 1024 * 1024) throw Error("quota");
          sessionStorage.setItem(sessionKey, saved);
        }
        if (failed) {
          const kept = count - failed;
          sessionMessage(
            (kept ? "정상 파일 " + kept + "개는 이 탭에 보관했어요. " : "") +
              "오류 파일 " +
              failed +
              "개를 다시 선택하거나 빼 주세요.",
            true,
          );
          for (const [i, id] of fileIds.entries()) {
            const n = slotFiles(id).length - reports[i].length,
              note = $(id + "Retention");
            note.hidden = !n;
            note.textContent = n ? "선택 " + slotFiles(id).length + "개 중 정상 파일 " + n + "개 보관됨" : "";
            note.classList.remove("file-error");
          }
        } else if (count)
          sessionMessage(
            (restored
              ? year + "년 파일 " + count + "개를 다시 불러왔어요. 분류를 시작하면 다시 계산해요."
              : "파일 " + count + "개는 이 탭을 새로고침해도 유지돼요.") + " 목록에서 빼도 원본은 남아요.",
            false,
            restored ? "다시 불러옴" : "이 탭에 보관됨",
          );
      } catch {
        if (version !== fileVersion) return;
        forgetFiles();
        sessionMessage(
          "브라우저의 저장 공간이나 권한이 부족해요. 지금은 쓸 수 있지만 새로고침하면 파일과 연도를 다시 선택해야 해요.",
          true,
          "임시 보관 실패 · 새로고침하면 다시 선택",
        );
      }
    }
    async function resumeAnnualFiles() {
      let raw;
      try {
        raw = sessionStorage.getItem(sessionKey);
      } catch {}
      if (!raw) return;
      // A newly opened tab can inherit a copy of sessionStorage, but not this history entry.
      if (!history.state?.fieldcalFiles) {
        forgetFiles();
        return;
      }
      sessionMessage("이전에 선택한 파일을 불러오고 있어요.");
      const version = ++fileVersion;
      try {
        const { year, groups } = JSON.parse(raw);
        if (!/^\d{4}$/.test(year) || !Array.isArray(groups) || groups.length !== fileIds.length)
          throw Error("invalid");
        const selections = await Promise.all(
          groups.map((group) =>
            Promise.all(
              group.map(async (file) => {
                try {
                  return await decodeAnnualFile(file);
                } catch {
                  return retryFile(file?.name || "읽지 못한 파일");
                }
              }),
            ),
          ),
        );
        if (version !== fileVersion) return;
        if (![...$("aYear").options].some((o) => o.value === year)) $("aYear").add(new Option(year, year));
        $("aYear").value = year;
        showN26Period();
        fileIds.forEach((id, i) => assignFiles(id, selections[i]));
        await updateSelection(true);
      } catch {
        if (version !== fileVersion) return;
        forgetFiles();
        sessionMessage("이전 선택을 불러오지 못했어요. 통장 파일과 장부를 다시 골라 주세요.", true);
      }
    }
    for (const id of fileIds) {
      const out = $(id + "n"),
        pick = out.parentElement;
      const alert = document.createElement("p");
      alert.id = id + "Problem";
      alert.className = "file-error";
      alert.hidden = true;
      alert.setAttribute("role", "alert");
      pick.after(alert);
      const fixes = document.createElement("div");
      fixes.id = id + "Fixes";
      fixes.className = "file-repairs";
      fixes.hidden = true;
      alert.after(fixes);
      const upload = document.querySelector('[data-pick="' + id + '"]');
      const described = out.id + " " + alert.id + " " + id + "Retention";
      $(id).setAttribute("aria-describedby", described);
      upload.setAttribute("aria-describedby", described);
      if (id !== "aSorted") {
        const other = id === "aN26" ? "aWise" : "aN26";
        const move = document.createElement("button");
        move.type = "button";
        move.id = id + "Move";
        move.hidden = true;
        move.className = "btn small tint";
        move.textContent = other.slice(1) + " 칸으로 옮기기";
        move.onclick = () => {
          const chosen = [...slotFiles(other), ...slotFiles(id)];
          assignFiles(other, chosen);
          assignFiles(id, []);
          updateSelection(false, other);
          $(other + "n")
            .closest(".file")
            .scrollIntoView({ block: "center" });
        };
        alert.after(move);
      }
      $(id).onchange = (e) => {
        const files = [...e.target.files];
        A.files[fileSlots[id]] = id === "aSorted" ? files[0] || null : files;
        updateSelection(false, id);
      };
      document.querySelector('[data-clear="' + id + '"]').onclick = () => {
        assignFiles(id, []);
        updateSelection();
        upload.focus({ preventScroll: true });
        FC.toast(id.slice(1) + " 파일을 목록에서 뺐어요. 원본은 그대로예요.");
      };
      showFileState(id, slotFiles(id));
    }
    $("clearAnnualFiles").onclick = () => {
      for (const id of fileIds) assignFiles(id, []);
      updateSelection();
      sessionMessage("이 탭의 파일을 모두 뺐어요. 기기의 원본 파일과 저장한 기록은 그대로예요.");
      document.querySelector('[data-pick="aN26"]').focus({ preventScroll: true });
    };
    $("aGo").onclick = run;
    const y = new Date().getFullYear();
    $("aYear").innerHTML = [y, y - 1, y - 2].map((v) => `<option>${v}</option>`).join("");
    function showN26Period() {
      const year = $("aYear").value;
      const now = new Date();
      const end = Number(year) === now.getFullYear() ? now : new Date(Number(year), 11, 31);
      const day = String(end.getDate()).padStart(2, "0"),
        month = String(end.getMonth() + 1).padStart(2, "0");
      $("aN26Period").textContent = `01.01.${year} – ${day}.${month}.${year}`;
    }
    showN26Period();
    $("aYear").onchange = () => {
      showN26Period();
      updateSelection();
    };
    sessionMessage(noFiles);
    function fileCount() {
      return fileIds.reduce((n, id) => n + slotFiles(id).length, 0);
    }
    function focusFile(id) {
      if (!fileIds.includes(id)) return;
      const file = $(id).closest(".file");
      const target = file.querySelector("[data-retry-file]") || file.querySelector("[data-pick]");
      markStep("aYear");
      target.scrollIntoView({ block: "center" });
      target.focus({ preventScroll: true });
    }
    return {
      fileCount,
      showN26Period,
      focusFile,
      resumeAnnualFiles,
      get version() {
        return fileVersion;
      },
      firstProblem: () => fileIds.find((key) => !$(key + "Problem").hidden),
    };
  };
}
