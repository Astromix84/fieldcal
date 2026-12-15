/* annual/files.js */
/* 통장 CSV 읽기·중복 대조 및 로컬 ZIP·엑셀 파일 형식 */
if (!document.currentScript?.dataset.expired)
  window.FieldCalFiles = (() => {
    document.currentScript.dataset.started = "true";
    /* ── 기본 도구 ── */
    // Round half cents away from zero on both sides of a refund.
    function cents(x) {
      const [significand, exponent = "0"] = String(Math.abs(x)).split("e");
      const units = Math.round(Number(significand + "e" + (Number(exponent) + 2)));
      return x < 0 && units ? -units : units;
    }
    const eur = (c) =>
      (c < 0 ? "-" : "") +
      (Math.abs(c) / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const plain = (c) => (c / 100).toFixed(2);
    function num(t) {
      let s = String(t ?? "")
        .trim()
        .replace(/^€\s*|\s*€$/g, "");
      if (
        !/^[+-]?(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d+)?$/.test(s) &&
        !/^[+-]?\d{1,3}(?:,\d{3})+\.\d+$/.test(s) &&
        !/^[+-]?\d{1,3}(?:\.\d{3})+,\d+$/.test(s)
      )
        return null;
      s = s.replace(/\s/g, "");
      if (s.includes(",") && s.includes("."))
        s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "") : s.replace(/,/g, "");
      const value = Number(s.replace(",", "."));
      return Number.isSafeInteger(Math.round(value * 100)) ? value : null;
    }
    function currencyAmount(raw, currency) {
      if (currency !== "KRW") return num(raw);
      let text = String(raw ?? "").trim();
      if (/^[+-]?\d{1,3}(?:(?:,\d{3})+|(?:\.\d{3})+)$/.test(text)) text = text.replace(/[.,]/g, "");
      const value = num(text);
      return Number.isSafeInteger(value) ? value : null;
    }
    function day(t) {
      const s = String(t ?? "")
        .trim()
        .split(/[T ](?=\d{2}:\d{2})/, 1)[0];
      let m = s.match(/^(\d{4})([-/])(\d{2})\2(\d{2})$/);
      if (!m) {
        const d = s.match(/^(\d{2})([-./])(\d{2})\2(\d{4})$/);
        if (!d) return null;
        m = [s, d[4], d[2], d[3], d[1]];
      }
      const iso = `${m[1]}-${m[3]}-${m[4]}`,
        date = new Date(iso + "T00:00:00Z");
      return Number(m[1]) > 0 && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso
        ? iso
        : null;
    }
    const dn = (s) => {
      const [y, m, d] = s.split("-").map(Number);
      return Date.UTC(y, m - 1, d) / 864e5;
    };
    const ds = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
    function addMonths(s, n) {
      const [y, m, d] = s.split("-").map(Number);
      const t = m - 1 + n,
        yy = y + Math.floor(t / 12),
        mm = t % 12;
      const last = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
      return ds(Date.UTC(yy, mm, Math.min(d, last)) / 864e5);
    }
    function parseCSV(text, del, withLines = false, preserveLineEndings = false) {
      const rows = [];
      let cells = [],
        value = "",
        quoted = false,
        closed = false,
        malformed = false,
        line = 1,
        start = 1;
      const finish = () => {
        cells.push(value);
        if (cells.some((s) => s.trim()) || cells.length > 1 || malformed) {
          rows.push(withLines ? { cells, line: start, malformed } : cells);
        }
        cells = [];
        value = "";
        closed = false;
        malformed = false;
      };
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (c === "\r" || c === "\n") {
          const crlf = c === "\r" && text[i + 1] === "\n";
          if (crlf) i++;
          if (quoted) value += preserveLineEndings ? (crlf ? "\r\n" : c) : "\n";
          else {
            finish();
            start = line + 1;
          }
          line++;
          continue;
        }
        if (quoted) {
          if (c !== '"') value += c;
          else if (text[i + 1] === '"') {
            value += '"';
            i++;
          } else {
            quoted = false;
            closed = true;
          }
        } else if (c === del) {
          cells.push(value);
          value = "";
          closed = false;
        } else if (c === '"' && !value && !closed) quoted = true;
        else {
          if (closed || c === '"') malformed = true;
          value += c;
        }
      }
      if (quoted) malformed = true;
      if (value || cells.length || malformed || closed) finish();
      return rows;
    }
    function readTable(text) {
      text = text.replace(/^﻿/, "");
      const header = text.trimStart().split(/[\r\n]/, 1)[0];
      const del = [",", ";", "\t"].sort((a, b) => header.split(b).length - header.split(a).length)[0];
      const rows = parseCSV(text, del);
      if (!rows.length) return [];
      const h = rows[0].map((x) => x.trim());
      return rows.slice(1).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ""])));
    }
    function pick(r, ...names) {
      const low = {};
      for (const k in r) low[k.trim().toLowerCase()] = r[k];
      for (const n of names) {
        const v = low[n.toLowerCase()];
        if (v != null && String(v).trim()) return String(v).trim();
      }
      return "";
    }

    /* ── ZIP 읽기(Sorted 내보내기) · 쓰기(엑셀) ── */
    async function unzip(buf, want) {
      const v = new DataView(buf),
        u = new Uint8Array(buf);
      let e = -1;
      for (let i = u.length - 22; i >= Math.max(0, u.length - 70000); i--)
        if (v.getUint32(i, true) === 0x06054b50) {
          e = i;
          break;
        }
      if (e < 0) throw new Error("zip");
      const n = v.getUint16(e + 10, true);
      let p = v.getUint32(e + 16, true);
      const out = {};
      const dec = new TextDecoder();
      for (let k = 0; k < n; k++) {
        if (v.getUint32(p, true) !== 0x02014b50) throw new Error("ZIP directory");
        const meth = v.getUint16(p + 10, true),
          cs = v.getUint32(p + 20, true),
          size = v.getUint32(p + 24, true),
          checksum = v.getUint32(p + 16, true),
          nl = v.getUint16(p + 28, true),
          el = v.getUint16(p + 30, true),
          cl = v.getUint16(p + 32, true),
          off = v.getUint32(p + 42, true);
        const name = dec.decode(u.subarray(p + 46, p + 46 + nl));
        p += 46 + nl + el + cl;
        if (!want.includes(name)) continue;
        if (Object.hasOwn(out, name) || v.getUint32(off, true) !== 0x04034b50 || ![0, 8].includes(meth))
          throw new Error("ZIP entry");
        const st = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true),
          raw = u.subarray(st, st + cs);
        const body =
          meth === 0
            ? raw
            : new Uint8Array(
                await new Response(
                  new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw")),
                ).arrayBuffer(),
              );
        if (body.length !== size || crc32(body) !== checksum) throw new Error("ZIP checksum");
        out[name] = dec.decode(body);
      }
      return out;
    }
    const CRC = (() => {
      const t = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
      }
      return t;
    })();
    const crc32 = (b) => {
      let c = 0xffffffff;
      for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    };
    function zip(files) {
      const enc = new TextEncoder(),
        parts = [],
        cd = [];
      let off = 0;
      const tooLarge = () => {
        throw Error("사진이 많아 파일 하나에 담을 수 없어요. 해마다 영수증을 따로 받아 주세요.");
      };
      if (files.length >= 65535) tooLarge();
      for (const [name, text, checksum] of files) {
        const nm = enc.encode(name),
          binary = text instanceof Blob,
          d = binary ? text : enc.encode(text),
          c = binary ? checksum : crc32(d);
        if (!Number.isInteger(c)) throw Error("파일 내용을 확인할 수 없어요.");
        const size = binary ? d.size : d.length;
        if (off + 30 + nm.length + size >= 0xffffffff || nm.length >= 65535) tooLarge();
        const h = new DataView(new ArrayBuffer(30));
        h.setUint32(0, 0x04034b50, true);
        h.setUint16(4, 20, true);
        h.setUint16(6, 0x0800, true);
        h.setUint16(12, 33, true);
        h.setUint32(14, c, true);
        h.setUint32(18, size, true);
        h.setUint32(22, size, true);
        h.setUint16(26, nm.length, true);
        const g = new DataView(new ArrayBuffer(46));
        g.setUint32(0, 0x02014b50, true);
        g.setUint16(4, 20, true);
        g.setUint16(6, 20, true);
        g.setUint16(8, 0x0800, true);
        g.setUint16(14, 33, true);
        g.setUint32(16, c, true);
        g.setUint32(20, size, true);
        g.setUint32(24, size, true);
        g.setUint16(28, nm.length, true);
        g.setUint32(42, off, true);
        parts.push(h.buffer, nm, d);
        cd.push(g.buffer, nm);
        off += 30 + nm.length + size;
      }
      if (off + cd.reduce((n, b) => n + b.byteLength, 0) + 22 >= 0xffffffff) tooLarge();
      const cdSize = cd.reduce((a, x) => a + (x.byteLength ?? x.length), 0),
        e = new DataView(new ArrayBuffer(22));
      e.setUint32(0, 0x06054b50, true);
      e.setUint16(8, files.length, true);
      e.setUint16(10, files.length, true);
      e.setUint32(12, cdSize, true);
      e.setUint32(16, off, true);
      return new Blob([...parts, ...cd, e.buffer]);
    }
    function xlsx(sheets) {
      const col = (n) => {
        let s = "";
        while (n) {
          const r = (n - 1) % 26;
          s = String.fromCharCode(65 + r) + s;
          n = Math.floor((n - 1) / 26);
        }
        return s;
      };
      const x = (v) =>
        String(v)
          .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
          .replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
      const cell = (ref, v, st) =>
        typeof v === "number"
          ? `<c r="${ref}" s="${st || 2}"><v>${v}</v></c>`
          : v == null || v === ""
            ? ""
            : `<c r="${ref}" t="inlineStr" s="${st || 0}"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
      const f = [];
      sheets.forEach(([, head, rows, photoLinks], i) => {
        const w = head.map((h, k) =>
          Math.max(
            8,
            Math.min(
              60,
              Math.max(String(h).length * 2, ...rows.slice(0, 300).map((r) => String(r[k] ?? "").length + 2)),
            ),
          ),
        );
        let links = "";
        if (photoLinks?.length) {
          const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
          const names = photoLinks.map(([ref, file], k) => {
            if (
              !/^[A-Z]+[0-9]+$/.test(ref) ||
              !/^영수증\/\d{4}-\d{2}\/[^\\/:]+\.jpg$/.test(file) ||
              file.includes("..")
            )
              throw Error("사진 경로를 확인해 주세요.");
            return `<Relationship Id="rId${k + 1}" Type="${rel}/hyperlink" Target="${x(encodeURI(file))}" TargetMode="External"/>`;
          });
          f.push([
            `xl/worksheets/_rels/sheet${i + 1}.xml.rels`,
            '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
              names.join("") +
              "</Relationships>",
          ]);
          links =
            `<hyperlinks xmlns:r="${rel}">` +
            photoLinks.map(([ref], k) => `<hyperlink ref="${ref}" r:id="rId${k + 1}"/>`).join("") +
            "</hyperlinks>";
        }
        f.push([
          `xl/worksheets/sheet${i + 1}.xml`,
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
            w.map((v, k) => `<col min="${k + 1}" max="${k + 1}" width="${v}" customWidth="1"/>`).join("") +
            '</cols><sheetData><row r="1">' +
            head.map((h, k) => cell(col(k + 1) + 1, h, 1)).join("") +
            "</row>" +
            rows
              .map(
                (r, j) =>
                  `<row r="${j + 2}">` + r.map((v, k) => cell(col(k + 1) + (j + 2), v)).join("") + "</row>",
              )
              .join("") +
            "</sheetData>" +
            (rows.length ? `<autoFilter ref="A1:${col(head.length)}${rows.length + 1}"/>` : "") +
            links +
            "</worksheet>",
        ]);
      });
      const n = sheets.length;
      f.push([
        "[Content_Types].xml",
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
          sheets
            .map(
              (_, i) =>
                `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
            )
            .join("") +
          "</Types>",
      ]);
      f.push([
        "_rels/.rels",
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      ]);
      f.push([
        "xl/workbook.xml",
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
          sheets
            .map((s, i) => `<sheet name="${x(s[0].slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
            .join("") +
          "</sheets></workbook>",
      ]);
      f.push([
        "xl/_rels/workbook.xml.rels",
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          sheets
            .map(
              (_, i) =>
                `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
            )
            .join("") +
          `<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      ]);
      f.push([
        "xl/styles.xml",
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Malgun Gothic"/></font><font><b/><sz val="11"/><name val="Malgun Gothic"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFE699"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
      ]);
      return zip(f);
    }
    const csvq = (v) => {
      const s = String(v ?? "");
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const toCSV = (h, rows) => "﻿" + [h, ...rows].map((r) => r.map(csvq).join(",")).join("\r\n");

    /* ── 통장 읽기 ── */
    function tx(source, when, c, party, text, cur = "EUR", orig = null) {
      return {
        source,
        when,
        c,
        party,
        text,
        cur,
        orig,
        kind: "확인필요",
        label: "",
        sorted: "",
        note: "",
        inSorted: "",
      };
    }
    function nativeMoney(t) {
      if (t.cur === "EUR" || t.orig == null) return { currency: "EUR", amount: t.c / 100 };
      return { currency: t.cur, amount: Math.sign(t.c || t.orig) * Math.abs(t.orig) };
    }
    function bankId(row) {
      return pick(
        row,
        "Transaction ID",
        "TransactionID",
        "Transaktions-ID",
        "Transaktionsnummer",
        "TransferWise ID",
        "Wise ID",
        "Transfer ID",
        "ID",
      );
    }
    function mergeStatements(files) {
      const unique = new Map(),
        groups = new Map();
      for (const file of files) {
        const counts = new Map(),
          idsInFile = new Set();
        for (const t of file) {
          const { currency, amount } = nativeMoney(t);
          const base = [
            t.source,
            "row",
            t.when,
            currency,
            amount,
            t.source === "N26" ? t.c : null,
            t.party,
            t.text,
          ];
          const signature = JSON.stringify(base);
          let group = groups.get(signature);
          if (!group) {
            group = { base, ids: new Set(), sample: t, max: 0 };
            groups.set(signature, group);
          }
          if (t.bankId) {
            // Wise 이체번호를 공유하는 서로 다른 통화·금액의 행도 보존해요.
            t.txKey = JSON.stringify([t.source, "id", t.bankId, currency, amount]);
            if (idsInFile.has(t.txKey)) continue;
            idsInFile.add(t.txKey);
            group.ids.add(t.txKey);
            if (!unique.has(t.txKey)) unique.set(t.txKey, t);
          }
          const count = (counts.get(signature) || 0) + 1;
          counts.set(signature, count);
          group.max = Math.max(group.max, count);
        }
      }
      // 겹치는 명세서의 행 수를 더하지 않고 한 파일에 실제로 있는 최대 횟수를 보존해요.
      for (const { base, ids, sample, max } of groups.values()) {
        if (ids.size === 1 && max === 1) {
          const known = unique.get([...ids][0]);
          (known.aliasKeys ??= []).push(JSON.stringify([...base, 1]));
        }
        for (let n = ids.size + 1; n <= max; n++) {
          const txKey = JSON.stringify([...base, n]);
          unique.set(txKey, { ...sample, bankId: "", txKey });
        }
      }
      return [...unique.values()];
    }
    const bankDates = ["Booking Date", "Date", "Value Date", "Buchungsdatum", "Datum", "Wertstellungsdatum"];
    const n26Amounts = ["Amount (EUR)", "Betrag (EUR)", "Amount", "Betrag"];
    const wiseBooking = ["Booking Date", "Booked on", "Value Date", "Buchungsdatum"];
    const wiseFinished = ["Finished on", "Completed on", "Completed at", "Finished at"];
    const wiseCreated = ["Created on", "Created at"];
    function bankTable(text, file, kind, audit) {
      text = text.replace(/^\uFEFF/, "");
      const first = text.trimStart().split(/[\r\n]/, 1)[0];
      const delimiter = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
      const records = parseCSV(text, delimiter, true),
        header = records.shift();
      const keys = (header?.cells || []).map((s) => s.trim().toLowerCase());
      const has = (names) => names.some((s) => keys.includes(s.toLowerCase()));
      const dates = kind === "N26" ? bankDates : ["Date", ...wiseBooking, ...wiseFinished, ...wiseCreated];
      const amounts =
        kind === "N26"
          ? n26Amounts
          : has(["Direction"])
            ? ["Source amount (after fees)", "Target amount (after fees)"]
            : ["Amount"];
      if (
        kind === "N26" &&
        (has(["TransferWise ID", "Wise ID", "Source amount (after fees)"]) ||
          (has(["Currency"]) && !has(["Amount (EUR)", "Betrag (EUR)"])))
      ) {
        audit.push([
          file,
          header?.line || 1,
          "파일 오류",
          "N26 유로 명세가 아니에요. Wise 명세는 Wise 칸에 넣어 주세요.",
        ]);
        return [];
      }
      if (!header || header.malformed || new Set(keys).size !== keys.length || !has(dates) || !has(amounts)) {
        audit.push([
          file,
          header?.line || 1,
          "파일 오류",
          "날짜·금액 열 또는 CSV 제목 행을 확인해 주세요. 파일을 제외했어요.",
        ]);
        return [];
      }
      const rows = [];
      for (const { cells, line, malformed } of records) {
        if (malformed || cells.length !== keys.length) {
          audit.push([file, line, "제외", "따옴표 또는 열 개수가 제목 행과 맞지 않아요."]);
        } else rows.push({ file, line, row: Object.fromEntries(keys.map((key, i) => [key, cells[i]])) });
      }
      return rows;
    }
    function wiseDates(row) {
      const created = pick(row, ...wiseCreated),
        finished = pick(row, ...wiseFinished);
      const booking = pick(row, ...wiseBooking) || (!pick(row, "Direction") ? pick(row, "Date") : "");
      const source = booking ? "기장일" : finished ? "완료일" : pick(row, "Date") ? "거래일" : "생성일";
      const raw = booking || finished || pick(row, "Date") || created;
      return { when: day(raw), source, raw, created: day(created), finished: day(finished) };
    }
    function wiseFields(row) {
      const direction = pick(row, "Direction").toUpperCase(),
        out = direction === "OUT";
      const amountText = pick(
        row,
        direction ? (out ? "Source amount (after fees)" : "Target amount (after fees)") : "Amount",
      );
      const currency = pick(
        row,
        direction ? (out ? "Source currency" : "Target currency") : "Currency",
      ).toUpperCase();
      let amount = currencyAmount(amountText, currency);
      if (direction && amount !== null) amount = out ? -Math.abs(amount) : Math.abs(amount);
      return { direction, out, amountText, amount, currency };
    }
    const wiseDateRank = { 기장일: 4, 완료일: 3, 거래일: 2, 생성일: 1 };
    function indexWiseDates(tables, settled) {
      const index = new Map(),
        oldKeys = new Map();
      for (const table of tables)
        for (const entry of table) {
          const r = entry.row;
          entry.dates = wiseDates(r);
          entry.cash = wiseFields(r);
          const { when, source } = entry.dates,
            { amount, currency, direction } = entry.cash,
            id = bankId(r);
          if (
            !when ||
            amount === null ||
            !settled(r) ||
            !/^[A-Z]{3}$/.test(currency) ||
            ("direction" in r && !["IN", "OUT"].includes(direction))
          )
            continue;
          const previous = day(pick(r, "Date", "Created on", "Finished on"));
          if (previous) {
            const party = direction
              ? pick(r, direction === "OUT" ? "Target name" : "Source name")
              : pick(r, "Merchant", "Payee Name", "Payer Name");
            const detail = direction
              ? pick(r, "Reference", "Category", "Note")
              : pick(r, "Description", "Payment Reference", "Note");
            const key = JSON.stringify(["Wise", "row", previous, currency, amount, null, party, detail, 1]);
            // 과거 날짜로 저장된 무번호 판정은 전체 입력에서 한 행만 대응할 때만 이어받는다.
            if (oldKeys.has(key)) oldKeys.set(key, null);
            else oldKeys.set(key, previous !== when ? entry : null);
          }
          if (!id) continue;
          const key = JSON.stringify([id, currency, amount]),
            rank = wiseDateRank[source];
          if (!index.has(key)) index.set(key, { all: new Set(), best: new Set(), rank: 0 });
          const group = index.get(key);
          entry.dateGroup = group;
          group.all.add(when);
          if (rank > group.rank) {
            group.rank = rank;
            group.best.clear();
          }
          if (rank === group.rank) group.best.add(when);
        }
      for (const [key, entry] of oldKeys) if (entry) entry.legacyKey = key;
    }
    function loadN26(texts, year, audit = [], names = []) {
      return mergeStatements(
        texts.map((text, i) => {
          const rows = [];
          for (const { row: r, line, file } of bankTable(text, names[i] || "N26 CSV", "N26", audit)) {
            const rawDate = pick(r, ...bankDates),
              when = day(rawDate);
            if (!when) {
              audit.push([file, line, "제외", `유효하지 않은 거래 날짜 (${rawDate || "빈 값"})`]);
              continue;
            }
            if (!when.startsWith(year)) continue;
            const rawAmount = pick(r, ...n26Amounts),
              amount = num(rawAmount);
            if (amount === null) {
              audit.push([file, line, "제외", `유효하지 않은 유로 금액 (${rawAmount || "빈 값"})`]);
              continue;
            }
            const party = pick(r, "Partner Name", "Partnername", "Payee", "Empfänger", "Zahlungsempfänger");
            const details = [
              pick(r, "Payment Reference", "Verwendungszweck", "Zahlungsreferenz"),
              pick(r, "Type", "Transaction type", "Transaktionstyp", "Typ"),
            ]
              .filter(Boolean)
              .join(" ");
            const currency =
              pick(
                r,
                "Original Currency",
                "Type Foreign Currency",
                "Original Currency Code",
                "Originalwährung",
              ).toUpperCase() || "EUR";
            const original = currencyAmount(
              pick(r, "Original Amount", "Amount (Foreign Currency)", "Originalbetrag"),
              currency,
            );
            const t = tx("N26", when, cents(amount), party, details, currency, original);
            t.bankId = bankId(r);
            rows.push(t);
          }
          return rows;
        }),
      );
    }
    function loadWise(texts, year, warn, manualRates, audit = [], names = []) {
      const files = [],
        conv = {};
      const tables = texts.map((t, i) => bankTable(t, names[i] || "Wise CSV", "Wise", audit));
      const settled = (r) =>
        !pick(r, "Status") ||
        ["COMPLETED", "OUTGOING_PAYMENT_SENT", "FUNDS_CONVERTED"].includes(pick(r, "Status").toUpperCase());
      indexWiseDates(tables, settled);
      for (const table of tables)
        for (const { row: r, dates, dateGroup, cash, file, line } of table) {
          if (!settled(r)) continue;
          if (dateGroup && (dateGroup.best.size !== 1 || !dateGroup.best.has(dates.when))) continue;
          const m = pick(r, "Description", "Reference").match(
            /converted\s+([\d.,]+)\s+EUR\s+to\s+([\d.,]+)\s+([A-Z]{3})/i,
          );
          if (!m) continue;
          const { when } = dates,
            foreign = currencyAmount(m[2], m[3].toUpperCase());
          let eur = num(m[1]);
          // A grouped EUR total like "1,000" needs evidence from the debit column.
          if (/^[1-9]\d{0,2}(?:,\d{3})+$|^[1-9]\d{0,2}(?:\.\d{3})+$/.test(m[1])) {
            const grouped = Number(m[1].replace(/[,.]/g, ""));
            if (cash.currency === "EUR" && cash.amount === -grouped) eur = grouped;
            else {
              audit.push([file, line, "제외", "Wise 환전 문구의 유로 금액이 모호해서 이 환율을 제외했어요."]);
              continue;
            }
          }
          if (when && eur > 0 && foreign > 0) (conv[m[3].toUpperCase()] ??= []).push([when, foreign / eur]);
        }
      for (const k in conv) conv[k].sort((a, b) => a[0].localeCompare(b[0]));
      function rate(cur, when) {
        const history = (conv[cur] || []).filter(
          ([date, value]) => date <= when && Number.isFinite(value) && value > 0,
        );
        const latest = history.at(-1)?.[0];
        const rates = new Set(history.filter(([date]) => date === latest).map(([, value]) => value));
        if (rates.size === 1) return [[...rates][0], `Wise 환전 ${latest}`];
        const manual = Number(manualRates[cur]);
        if (/^[A-Z]{3}$/.test(cur) && Number.isFinite(manual) && manual > 0) {
          return [manual, rates.size > 1 ? `직접 입력 (Wise ${latest} 복수 환율)` : "직접 입력"];
        }
        return null;
      }
      for (const table of tables) {
        const rows = [];
        files.push(rows);
        for (const { row: r, file, line, dates, cash, dateGroup, legacyKey } of table) {
          if (!settled(r)) continue;
          const { when: w, source, raw, created, finished } = dates;
          if (!w) {
            audit.push([file, line, "제외", `유효하지 않은 Wise ${source} (${raw || "빈 값"})`]);
            continue;
          }
          if (dateGroup?.all.size > 1) {
            if (dateGroup.best.size > 1) {
              if (w.startsWith(year))
                audit.push([
                  file,
                  line,
                  "제외",
                  `같은 Wise 거래번호의 날짜가 충돌해요 (${[...dateGroup.best].sort().join(", ")}). 계좌 명세를 확인해 주세요.`,
                ]);
              continue;
            }
            if (!dateGroup.best.has(w)) {
              const chosen = [...dateGroup.best][0],
                crossYear = w.slice(0, 4) !== chosen.slice(0, 4);
              if (w.startsWith(year) || chosen.startsWith(year))
                audit.push([
                  file,
                  line,
                  crossYear ? "연도 경계" : "날짜 확인",
                  `같은 Wise 거래의 더 직접적인 날짜 ${chosen}를 사용해 한 번만 집계했어요. 이전 표기 ${w}와 계좌 거래일을 대조해 주세요.`,
                ]);
              continue;
            }
          }
          const observed = [w, created, finished].filter(Boolean);
          if (
            observed.some((d) => d.startsWith(year)) &&
            observed.some((d) => d.slice(0, 4) !== w.slice(0, 4))
          ) {
            const dates = [created && "생성일 " + created, finished && "완료일 " + finished]
              .filter(Boolean)
              .join(", ");
            audit.push([
              file,
              line,
              "연도 경계",
              `${dates}. ${source} ${w} 기준으로 집계했어요. 계좌의 실제 거래일과 대조해 주세요.`,
            ]);
          }
          if (!w.startsWith(year)) continue;
          if (source === "생성일")
            audit.push([
              file,
              line,
              "날짜 확인",
              `기장일·완료일이 없어 생성일 ${w} 기준으로 임시 집계했어요. 계좌 거래일을 확인해 주세요.`,
            ]);
          const { direction, out, amountText, amount: a, currency: cur } = cash;
          if ("direction" in r && !["IN", "OUT"].includes(direction)) {
            audit.push([file, line, "제외", "입출금 방향(IN/OUT)을 확인해 주세요."]);
            continue;
          }
          let party, text;
          if (a === null) {
            audit.push([file, line, "제외", `유효하지 않은 Wise 금액 (${amountText || "빈 값"})`]);
            continue;
          }
          if (direction) {
            party = pick(r, out ? "Target name" : "Source name");
            text = pick(r, "Reference", "Category", "Note");
          } else {
            party = pick(r, "Merchant", "Payee Name", "Payer Name");
            text = pick(r, "Description", "Payment Reference", "Note");
          }
          if (!/^[a-z]{3}$/i.test(cur)) {
            audit.push([file, line, "제외", "Wise 거래 통화 코드가 비어 있거나 유효하지 않아요."]);
            continue;
          }
          if (
            /^(converted|exchanged|balance cashback)|^(sent|received) money (to|from) (yourself|your)/i.test(
              text,
            )
          )
            continue;
          const t2 = tx("Wise", w, 0, party, text, cur, a);
          t2.bankId = bankId(r);
          if (legacyKey) t2.aliasKeys = [legacyKey];
          if (cur === "EUR") t2.c = cents(a);
          else {
            const rr = rate(cur, w);
            if (rr) {
              t2.c = cents(a / rr[0]);
              t2.fxInfo = `${rr[1]} · 1 EUR = ${rr[0]} ${cur}`;
            } else {
              t2.note = "환율 없음";
              warn.add(cur);
            }
          }
          rows.push(t2);
        }
      }
      return mergeStatements(files);
    }

    return {
      cents,
      eur,
      plain,
      num,
      day,
      dn,
      ds,
      addMonths,
      parseCSV,
      readTable,
      pick,
      unzip,
      zip,
      crc32,
      xlsx,
      toCSV,
      tx,
      nativeMoney,
      loadN26,
      loadWise,
    };
  })();
