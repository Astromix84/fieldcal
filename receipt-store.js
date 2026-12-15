/* data/receipt-store.js */
// Keep image bytes off the record and draft storage paths. A photo is immutable,
// so a saved expense, edit draft and undo snapshot can point to the same picture.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.FieldPhotoStore = (() => {
    const dbName = window.FieldKeys.photos,
      maxEdge = 2400,
      maxBytes = 16 * 1024 * 1024;
    const failed = "사진을 보관할 수 없어요. 기기의 여유 공간과 브라우저 저장 권한을 확인해 주세요.";
    const missing = "사진을 열 수 없어요. 사진이 들어 있는 전체 백업을 다시 불러와 주세요.";
    const unsupported = "이 사진을 읽을 수 없어요. JPG 또는 PNG 사진으로 다시 골라 주세요.";
    const valid = (id) => typeof id === "string" && /^[0-9a-f]{64}$/.test(id);
    const validRefs = (refs) => Array.isArray(refs) && refs.every(valid) && new Set(refs).size === refs.length;
    const count = (rows) => rows.reduce((n, r) => n + (r.photos?.length || 0), 0);
    let connection;
    async function database() {
      if (!connection)
        connection = new Promise((resolve, reject) => {
          const req = indexedDB.open(dbName, 1);
          req.onupgradeneeded = () => {
            req.result.createObjectStore("photos");
            req.result.createObjectStore("unused");
          };
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const db = req.result;
            db.onversionchange = () => {
              db.close();
              connection = null;
            };
            db.onclose = () => {
              connection = null;
            };
            resolve(db);
          };
        }).catch((error) => {
          connection = null;
          throw error;
        });
      return connection;
    }
    async function transact(stores, mode, act) {
      const db = await database();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(stores, mode);
        let request;
        tx.oncomplete = () => resolve(request?.result);
        tx.onabort = () => reject(tx.error || new Error(failed));
        try {
          request = act(tx);
        } catch (error) {
          tx.abort();
          reject(error);
        }
      });
    }
    async function digest(bytes) {
      const value = await crypto.subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(value), (n) => n.toString(16).padStart(2, "0")).join("");
    }
    async function read(id) {
      if (!valid(id)) throw Error(missing);
      let blob;
      try {
        blob = await transact(["photos"], "readonly", (tx) => tx.objectStore("photos").get(id));
      } catch {
        throw Error(failed);
      }
      if (
        !(blob instanceof Blob) ||
        !blob.size ||
        blob.size > maxBytes ||
        (await digest(await blob.arrayBuffer())) !== id
      )
        throw Error(missing);
      return blob;
    }
    async function store(id, blob) {
      if (!valid(id) || !blob.size || blob.size > maxBytes) throw Error(unsupported);
      try {
        await transact(["photos", "unused"], "readwrite", (tx) => {
          tx.objectStore("photos").put(blob, id);
          tx.objectStore("unused").delete(id);
        });
        try {
          localStorage.setItem(window.FieldKeys.photosUsed, "1");
        } catch {}
      } catch {
        throw Error(failed);
      }
    }
    async function decode(file, use) {
      const url = URL.createObjectURL(file),
        image = new Image();
      try {
        image.src = url;
        await image.decode();
        if (!image.naturalWidth || !image.naturalHeight) throw Error();
        return await use(image, image.naturalWidth, image.naturalHeight);
      } catch {
        throw Error(unsupported);
      } finally {
        image.removeAttribute("src");
        URL.revokeObjectURL(url);
      }
    }
    async function prepare(file) {
      if (!file.size || file.size > 48 * 1024 * 1024)
        throw Error("사진이 비어 있거나 너무 커요. 48MB 이하의 사진을 골라 주세요.");
      if (file.type && !/^image\/(jpeg|jpg|pjpeg|png|webp|heic|heif|avif|bmp|gif)$/i.test(file.type))
        throw Error(unsupported);
      // Decode and draw once to apply the camera orientation and strip EXIF/GPS.
      const blob = await decode(file, async (image, w, h) => {
        const scale = Math.min(1, maxEdge / Math.max(w, h));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        try {
          const ctx = canvas.getContext("2d", { alpha: false });
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
          const photo = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
          if (!photo || photo.type !== "image/jpeg" || !photo.size) throw Error();
          return photo;
        } finally {
          canvas.width = canvas.height = 1;
        }
      });
      if (!crypto.subtle) throw Error("현장달력의 보안 연결 주소로 열어서 사진을 추가해 주세요.");
      const id = await digest(await blob.arrayBuffer());
      await store(id, blob);
      return id;
    }
    async function restore(id, blob) {
      if (!valid(id) || !blob.size || blob.size > maxBytes) throw Error(missing);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      if (bytes[0] !== 255 || bytes[1] !== 216 || (await digest(bytes)) !== id)
        throw Error("영수증 사진이 손상됐어요. 원래 백업 파일을 선택해 주세요.");
      await decode(blob, (_, w, h) => {
        if (w > maxEdge || h > maxEdge) throw Error();
      });
      await store(id, new Blob([bytes], { type: "image/jpeg" }));
    }
    // Defer reclaiming pictures after removal, a failed write or a cancelled edit.
    // Read live references again inside the write transaction, including recovery data.
    function liveRefs() {
      const refs = new Set();
      function add(row) {
        if (row?.photos === undefined) return;
        if (!validRefs(row.photos)) throw Error();
        for (const key of row.photos) refs.add(key);
      }
      function records(data) {
        for (const row of data.pays) add(row);
      }
      const raw = localStorage.getItem(window.FieldKeys.records);
      if (raw != null) records(JSON.parse(raw));
      const previous = JSON.parse(localStorage.getItem(window.FieldKeys.restorePoint) || "null");
      if (previous?.before) records(JSON.parse(previous.before));
      else if (previous?.pays) records(previous);
      for (const area of [localStorage, sessionStorage]) {
        for (const key of Object.keys(area).filter((k) =>
          k.startsWith(window.FieldKeys.draftPrefix + "pays"),
        )) {
          const d = JSON.parse(area.getItem(key));
          add(d);
          add(d.orig);
        }
      }
      return refs;
    }
    async function collect() {
      try {
        if (!localStorage.getItem(window.FieldKeys.photosUsed)) return;
        await transact(["photos", "unused"], "readwrite", (tx) => {
          const photos = tx.objectStore("photos"),
            marks = tx.objectStore("unused");
          const request = photos.getAllKeys();
          request.onsuccess = () => {
            if (!request.result.length) return;
            let live;
            try {
              live = liveRefs();
            } catch {
              return;
            }
            const now = Date.now();
            for (const key of request.result) {
              if (live.has(key)) {
                marks.delete(key);
                continue;
              }
              const probe = marks.get(key);
              probe.onsuccess = () => {
                if (!probe.result) marks.put(now, key);
                else if (now - probe.result > 7 * 864e5) {
                  photos.delete(key);
                  marks.delete(key);
                }
              };
            }
          };
        });
      } catch {
        /* Storage cleanup is optional. Never block ordinary entries. */
      }
    }
    return { read, prepare, restore, validRefs, count, collect, maxBytes };
  })();
}
