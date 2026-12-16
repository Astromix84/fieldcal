/* screens/receipts.js */
// The same gallery edits a manual entry or just the pictures on a bank row.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createFieldReceipts = function ({ $, app, toast, put, remember, refresh, protect }) {
    const store = window.FieldPhotoStore,
      form = $("fPay");
    const icon = (path) =>
      '<svg class="glyph" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      path +
      "</svg>";
    const camera = icon(
      '<path d="M4 6h3l2-3h6l2 3h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>',
    );
    const album = icon(
      '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="1.4"/><path d="m4 18 5-5 3 3 4-5 5 5"/>',
    );
    function makeDialog(id, title, content) {
      const dlg = document.createElement("dialog");
      dlg.id = id;
      dlg.className = "photo-dialog";
      dlg.dataset.noswipe = "";
      dlg.setAttribute("aria-labelledby", id + "Title");
      dlg.innerHTML =
        `<div class="photo-bar"><h2 id="${id}Title">${title}</h2><button type="button" data-close-photo aria-label="닫기">×</button></div>` +
        content;
      dlg.querySelector("[data-close-photo]").onclick = () => {
        if (!dlg.canLeave || dlg.canLeave()) dlg.close();
      };
      document.querySelector("main").append(dlg);
      return dlg;
    }
    const bank = makeDialog(
      "bankPhotos",
      "영수증 사진",
      `<p id="bankPhotoName"></p><div id="bankPhotoSlot"></div>
    <p id="bankPhotoError" role="alert"></p><button class="btn main" type="button" id="saveBankPhotos">사진 저장</button>`,
    );
    const viewer = makeDialog(
      "receiptViewer",
      "영수증 사진",
      `<div class="photo-stage" tabindex="0"><img alt="영수증" hidden><p role="status"></p></div>
    <div class="photo-tools"><button data-photo-prev type="button">이전</button><button data-zoom type="button" aria-pressed="false">확대</button><button type="button" data-photo-next>다음</button></div>
    <div class="photo-tools" id="photoEdit"><button type="button" data-photo-replace>다른 사진으로 교체</button><button type="button" data-photo-remove>이 기록에서 빼기</button></div>`,
    );
    const busy = makeDialog("photoProgress", "사진을 보관하고 있어요", '<p role="status"></p>');
    busy.querySelector("button").hidden = true;
    busy.oncancel = (e) => e.preventDefault();
    const view = (sel) => viewer.querySelector(sel),
      picture = view("img"),
      stage = view(".photo-stage");
    let gallery = null,
      position = 0,
      version = 0,
      url = "",
      pending = false,
      bankRow = null;
    function release() {
      version++;
      picture.hidden = true;
      picture.removeAttribute("src");
      if (url) URL.revokeObjectURL(url);
      url = "";
    }
    function zoom(on) {
      stage.classList.toggle("zoomed", on);
      view("[data-zoom]").setAttribute("aria-pressed", String(on));
      view("[data-zoom]").textContent = on ? "화면에 맞추기" : "확대";
      if (!on) {
        stage.scrollLeft = 0;
        stage.scrollTop = 0;
      }
    }
    async function preview(target, i) {
      release();
      zoom(false);
      const ticket = version;
      gallery = target;
      position = i;
      $("receiptViewerTitle").textContent = "영수증 사진 " + (i + 1) + " / " + target.ids.length;
      $("photoEdit").hidden = !target.edit;
      for (const [selector, offset] of [
        ["[data-photo-prev]", -1],
        ["[data-photo-next]", 1],
      ]) {
        view(selector).hidden = target.ids.length === 1;
        view(selector).disabled = !target.ids[i + offset];
        view(selector).onclick = () => preview(target, i + offset);
      }
      view("p").textContent = "사진을 열고 있어요.";
      view("[data-zoom]").disabled = true;
      if (!viewer.open) viewer.showModal();
      try {
        const blob = await store.read(target.ids[i]);
        if (ticket !== version || !viewer.open) return;
        url = URL.createObjectURL(blob);
        picture.src = url;
        await picture.decode();
        if (ticket !== version || !viewer.open) return;
        picture.hidden = false;
        view("p").textContent = "";
        view("[data-zoom]").disabled = false;
      } catch {
        if (ticket === version)
          view("p").textContent = "사진을 열 수 없어요. 전체 백업에서 복원하거나 사진을 다시 등록해 주세요.";
      }
    }
    viewer.onclose = () => {
      release();
      gallery = null;
    };
    view("[data-zoom]").onclick = picture.onclick = () => zoom(!stage.classList.contains("zoomed"));
    view("[data-photo-replace]").onclick = () => gallery?.choose(position);
    view("[data-photo-remove]").onclick = () => {
      if (!gallery?.edit || !confirm("이 기록에서 사진 한 장을 뺄까요? 휴대폰 앨범의 사진은 그대로예요."))
        return;
      const g = gallery;
      viewer.close();
      g.remove(position);
    };
    function createEditor(slot, changed) {
      const wrap = document.createElement("div");
      wrap.className = "receipt-editor";
      wrap.innerHTML = `<div class="photo-heading"><strong>영수증 사진</strong><span>선택</span></div>
      <div class="photo-strip" data-noswipe></div>
      <div class="photo-pickers">
        <button type="button" data-camera>${camera}사진 찍기</button>
        <button type="button" data-album>${album}앨범에서 선택</button>
      </div><p class="photo-error" role="alert"></p>`;
      slot.append(wrap);
      const strip = wrap.querySelector(".photo-strip"),
        message = wrap.querySelector("p");
      const restore = document.createElement("button");
      restore.className = "btn small tint";
      restore.type = "button";
      restore.dataset.restorePhoto = "";
      restore.textContent = "뺀 사진 되돌리기";
      restore.hidden = true;
      wrap.append(restore);
      let previous = null;
      restore.onclick = () => {
        if (!previous || pending) return;
        const { id, index } = previous;
        previous = null;
        restore.hidden = true;
        if (!ids.includes(id)) ids.splice(index, 0, id);
        render();
        changed();
        window.FieldUsage.note("photo_undo");
        strip.children[index]?.focus();
      };
      let ids = [],
        cycle = 0,
        renderId = 0;
      const urls = new Set();
      function picker(kind) {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "image/*";
        input.hidden = true;
        input.dataset.photoInput = kind;
        if (kind === "camera") input.setAttribute("capture", "environment");
        if (kind === "album") input.multiple = true;
        // Never include the native file input or its fake path in a draft.
        (kind === "replace" ? viewer : wrap).append(input);
        let openedAt;
        input.addEventListener("click", () => {
          openedAt = cycle;
        });
        input.addEventListener("input", (e) => e.stopPropagation());
        input.addEventListener("change", (e) => {
          e.stopPropagation();
          const files = Array.from(input.files);
          input.value = "";
          if (openedAt != null && openedAt !== cycle) {
            toast("열어 둔 기록이 바뀌었어요. 사진을 다시 선택해 주세요.");
            return;
          }
          if (files.length) load(files, kind === "replace" ? Number(input.dataset.index) : -1);
        });
        return input;
      }
      const capture = picker("camera"),
        albumInput = picker("album"),
        replace = picker("replace");
      wrap.querySelector("[data-camera]").onclick = () => capture.click();
      wrap.querySelector("[data-album]").onclick = () => albumInput.click();
      async function load(files, index) {
        if (pending) return;
        const original = cycle;
        pending = true;
        message.textContent = "";
        busy.showModal();
        const warnings = new Set();
        let done = 0;
        try {
          for (const file of files) {
            busy.querySelector("p").textContent = String(++done) + " / " + files.length;
            try {
              const id = await store.prepare(file);
              if (original !== cycle) {
                toast("입력 중인 기록이 바뀌어 사진을 추가하지 않았어요.");
                return;
              }
              if (ids.includes(id)) {
                warnings.add("같은 사진이 이미 있어요.");
                continue;
              }
              if (index >= 0) {
                ids[index] = id;
                viewer.close();
              } else ids.push(id);
              previous = null;
              restore.hidden = true;
              window.FieldUsage.note("photo_added");
              protect(true);
              render();
              changed();
            } catch (error) {
              warnings.add(error.message || "사진을 보관하지 못했어요. 다시 골라 주세요.");
            }
          }
        } finally {
          pending = false;
          busy.close();
          if (warnings.size && cycle === original) {
            window.FieldUsage.note("photo_failed");
            if (index >= 0 && viewer.open) viewer.close();
            message.textContent = Array.from(warnings).join(" ");
            message.scrollIntoView({ block: "nearest" });
          }
        }
      }
      async function thumbnail(button, id, ticket) {
        try {
          const blob = await store.read(id);
          if (ticket !== renderId) return;
          const src = URL.createObjectURL(blob);
          urls.add(src);
          const img = new Image();
          img.alt = "";
          img.src = src;
          img.decoding = "async";
          img.loading = "lazy";
          img.onerror = () => {
            button.textContent = "다시 등록";
          };
          button.replaceChildren(img);
        } catch {
          if (ticket === renderId) button.textContent = "다시 등록";
        }
      }
      function render() {
        const ticket = ++renderId;
        for (const src of urls) URL.revokeObjectURL(src);
        urls.clear();
        strip.replaceChildren();
        strip.hidden = !ids.length;
        wrap.querySelector(".photo-heading strong").textContent = ids.length
          ? "영수증 사진"
          : "영수증 사진 (선택)";
        wrap.querySelector(".photo-heading span").textContent = ids.length ? ids.length + "장" : "";
        if (slot.id === "bankPhotoSlot") {
          $("bankPhotosTitle").textContent = "영수증 사진" + (ids.length ? " " + ids.length + "장" : "");
          wrap.querySelector(".photo-heading").hidden = true;
        }
        ids.forEach((id, i) => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "photo-tile";
          button.setAttribute("aria-label", "영수증 사진 " + (i + 1) + "번 보기");
          button.onclick = () => preview(editor, i);
          strip.append(button);
          thumbnail(button, id, ticket);
        });
      }
      const editor = {
        edit: true,
        wrap,
        get ids() {
          return ids.slice();
        },
        set(next = []) {
          cycle++;
          previous = null;
          restore.hidden = true;
          message.textContent = "";
          ids = store.validRefs(next) ? next.slice() : [];
          if (gallery === editor && viewer.open) viewer.close();
          render();
        },
        choose(i) {
          replace.dataset.index = i;
          replace.click();
        },
        remove(i) {
          window.FieldUsage.note("photo_removed");
          previous = { index: i, id: ids[i] };
          restore.hidden = false;
          ids.splice(i, 1);
          message.textContent = "";
          render();
          changed();
        },
      };
      return editor;
    }
    let prior = "";
    const current = createEditor($("receiptSlot"), () => {
      if (current.ids.length) {
        if (!form.hasAttribute("data-attached")) prior = form.receipt.value;
        form.receipt.value = "있음";
      } else form.receipt.value = prior;
      refresh();
      remember();
    });
    const bankEdit = createEditor($("bankPhotoSlot"), () => {
      $("bankPhotoError").textContent = "";
      $("saveBankPhotos").disabled = JSON.stringify(bankEdit.ids) === JSON.stringify(bankRow.photos || []);
    });
    function sync() {
      const attached = current.ids.length > 0;
      const personal = form.biz.value === "개인";
      form.toggleAttribute("data-attached", attached);
      if (attached) form.receipt.value = "있음";
      const target = personal && !attached ? $("personalReceiptSlot") : $("receiptSlot");
      if (current.wrap.parentElement !== target) target.append(current.wrap);
      if (attached) $("receiptState").hidden = true;
    }
    function editBank(row) {
      bankRow = row;
      bankEdit.set(row.photos);
      $("bankPhotoError").textContent = "";
      $("bankPhotoName").textContent =
        row.date + " · " + (row.merchant || row.cat) + " · " + app.ui.money(row.amount, row.currency);
      $("saveBankPhotos").disabled = true;
      bank.showModal();
    }
    bank.onclose = () => {
      bankEdit.set();
      bankRow = null;
    };
    bank.canLeave = () =>
      $("saveBankPhotos").disabled || confirm("영수증 사진 변경을 취소할까요? 저장한 사진은 그대로예요.");
    bank.oncancel = (e) => {
      if (!bank.canLeave()) e.preventDefault();
    };
    $("saveBankPhotos").onclick = async () => {
      if (!bankRow || pending) return;
      const ids = bankEdit.ids,
        row = { ...bankRow, saved: new Date().toISOString() };
      if (ids.length) {
        row.photos = ids;
        row.receipt = "있음";
      } else {
        delete row.photos;
        row.receipt = "";
      }
      bank.inert = true;
      try {
        await verify(ids);
        await put("pays", row, { expected: bankRow });
        window.FieldUsage.note("photo_saved");
        bank.close();
        const item = [...$("payList").querySelectorAll("[data-id]")].find((el) => el.dataset.id === row.id);
        if (item) {
          const state = document.createElement("p");
          state.className = "sub record-meta";
          state.setAttribute("role", "status");
          item.querySelector("summary").after(state);
          state.textContent = ids.length ? "영수증 사진 " + ids.length + "장 저장됨" : "이 기록에서 사진을 뺐어요.";
          item.querySelector("[data-act=bankPhotos]")?.focus({ preventScroll: true });
        }
      } catch (error) {
        $("bankPhotoError").textContent = error.message;
      } finally {
        bank.inert = false;
      }
    };
    async function verify(ids) {
      for (const id of ids) await store.read(id);
    }
    return {
      sync,
      editBank,
      get pending() {
        return pending;
      },
      open(row) {
        if (row?.photos?.length) preview({ ids: row.photos, edit: false }, 0);
      },
      set(ids = [], before = "") {
        prior = before;
        current.set(ids);
      },
      draft() {
        return { photos: current.ids, receiptBefore: prior };
      },
      get ids() {
        return current.ids;
      },
      verify,
    };
  };
}
