/* data/receipt-archive.js */
// A full backup with attachments is a standard uncompressed ZIP. Read one file
// at a time, so restoring a year does not materialize every photo in JS memory.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.FieldPhotoArchive = (() => {
    const manifest = "전체기록.json",
      sheet = "영수증목록.xlsx";
    const bad =
      "사진이 포함된 전체 백업 ZIP을 그대로 선택해 주세요. 파일이 손상됐거나 일부 내용이 빠져 있어요.";
    const safe = (name) =>
      Array.from(
        String(name || "")
          .normalize("NFC")
          .replace(/[^\p{L}\p{N}_-]+/gu, "_"),
      )
        .slice(0, 28)
        .join("") || "지출";
    function entries(pays) {
      const result = [];
      for (const row of pays) {
        if (row.photos === undefined) continue;
        if (!window.FieldPhotoStore.validRefs(row.photos) || !window.FieldRecordValues.validDate(row.date))
          throw Error(bad);
        row.photos.forEach((id, i) => {
          const amount = Number(row.amount).toFixed(window.FieldRecordValues.currencyDigits(row.currency));
          const num = String(result.length + 1).padStart(5, "0");
          const file = `영수증/${row.date.slice(0, 7)}/${row.date}_${safe(row.merchant)}_${amount}${safe(row.currency)}_${num}.jpg`;
          result.push({ id, row, file, index: i + 1 });
        });
      }
      return result;
    }
    async function pack(data, full, progress) {
      const { crc32, zip, xlsx } = window.FieldCalFiles,
        store = window.FieldPhotoStore;
      const parts = [],
        list = entries(data.pays),
        rows = [],
        links = [];
      if (!list.length) throw Error("등록한 영수증 사진이 없어요.");
      if (full)
        parts.push([manifest, JSON.stringify({ ...data, version: 2, photoCount: list.length }, null, 2)]);
      async function add(file, blob) {
        parts.push([file, blob, crc32(new Uint8Array(await blob.arrayBuffer()))]);
      }
      for (const { id, row, file, index } of list) {
        progress("사진을 담고 있어요", rows.length + 1, list.length);
        let photo;
        try {
          photo = await store.read(id);
        } catch {
          throw Error(
            row.date +
              " " +
              row.merchant +
              "의 " +
              index +
              "번째 사진을 읽지 못해 파일을 만들지 않았어요. 이 지출에서 사진을 다시 등록해 주세요.",
          );
        }
        await add(file, photo);
        // Show the total once, even if a receipt spans multiple photos.
        rows.push([
          row.date,
          row.merchant,
          row.biz,
          index === 1 ? Number(row.amount) : "",
          row.currency,
          row.method,
          row.cat,
          "사진 " + index + " 열기",
          file,
        ]);
        links.push(["H" + (rows.length + 1), file]);
      }
      await add(
        sheet,
        xlsx([
          [
            "영수증",
            ["날짜", "사용처", "구분", "금액", "통화", "결제 수단", "분류", "사진 열기", "파일 위치"],
            rows,
            links,
          ],
        ]),
      );
      return zip(parts).slice(0, undefined, "application/zip");
    }
    async function open(file) {
      const { crc32 } = window.FieldCalFiles,
        store = window.FieldPhotoStore;
      const read = async (start, size) => {
        if (start < 0 || start + size > file.size) throw Error(bad);
        return new DataView(await file.slice(start, start + size).arrayBuffer());
      };
      const decode = (bytes) => new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      const end = await read(file.size - 22, 22),
        n = end.getUint16(10, true);
      const dirSize = end.getUint32(12, true),
        start = end.getUint32(16, true);
      if (
        end.getUint32(0, true) !== 0x06054b50 ||
        n < 2 ||
        dirSize > 32 * 1024 * 1024 ||
        start + dirSize + 22 !== file.size
      )
        throw Error(bad);
      const directory = await read(start, dirSize),
        files = new Map();
      let pos = 0;
      for (let i = 0; i < n; i++) {
        const u16 = (k) => directory.getUint16(pos + k, true),
          u32 = (k) => directory.getUint32(pos + k, true);
        if (u32(0) !== 0x02014b50 || u16(10) !== 0 || u32(20) !== u32(24) || u16(8) !== 0x800 || u16(28) > 512)
          throw Error(bad);
        const name = decode(new Uint8Array(directory.buffer, pos + 46, u16(28)));
        if (files.has(name)) throw Error(bad);
        files.set(name, { offset: u32(42), crc: u32(16), size: u32(24), length: u16(28) });
        pos += 46 + u16(28) + u16(30) + u16(32);
      }
      if (!files.has(manifest) && files.has(sheet))
        throw Error("이 파일은 영수증만 모은 파일이에요. 기록을 옮기려면 전체 백업 파일을 골라 주세요.");
      if (pos !== dirSize || !files.has(manifest) || !files.has(sheet)) throw Error(bad);
      async function contents(name, limit) {
        const entry = files.get(name);
        if (!entry || entry.size > limit) throw Error(bad);
        const { offset, crc, size, length } = entry,
          header = await read(offset, 30 + length);
        const first = offset + 30 + length;
        if (
          header.getUint32(0, true) !== 0x04034b50 ||
          header.getUint16(8, true) !== 0 ||
          header.getUint32(14, true) !== crc ||
          header.getUint32(18, true) !== size ||
          header.getUint32(22, true) !== size ||
          header.getUint16(26, true) !== length ||
          header.getUint16(28, true) !== 0 ||
          first + size > start ||
          decode(new Uint8Array(header.buffer, 30)) !== name
        )
          throw Error(bad);
        const data = new Uint8Array((await read(first, size)).buffer);
        if (crc32(data) !== crc) throw Error(bad);
        return data;
      }
      const text = decode(await contents(manifest, 32 * 1024 * 1024)),
        data = JSON.parse(text);
      if (
        data?.version !== 2 ||
        !Array.isArray(data.pays) ||
        !data.source ||
        data.undoToken ||
        data.photoCount !== n - 2
      )
        throw Error(bad);
      const photos = entries(data.pays);
      if (!photos.length || photos.length !== data.photoCount || photos.some((v) => !files.has(v.file)))
        throw Error(bad);
      return {
        text,
        total: photos.length,
        async install(progress) {
          let i = 0;
          for (const { id, file: name } of photos) {
            progress("사진을 확인하고 있어요", ++i, photos.length);
            const bytes = await contents(name, store.maxBytes);
            await store.restore(id, new Blob([bytes], { type: "image/jpeg" }));
          }
        },
      };
    }
    return { pack, open };
  })();
}
