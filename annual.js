/* annual/merchant.js */
// 가맹점·거래 적요로 종류를 찾고, 용도까지 확인된 경우만 자동 확정해요.
// 패턴과 허용 목록은 PC 정리 도구와 같은 연간정리_규칙.json을 사용해요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.FieldMerchant = (() => {
    const clean = (x) => String(x || "").normalize("NFKC").trim().replace(/\s+/g, " ").toUpperCase();
    // 은행의 원래 상대명, 적요, 거래 키는 바꾸지 않아요.
    const identity = (x) => clean(x).replace(/^(?:PAYPAL|SUMUP|ZETTLE|SQUARE|STRIPE|ADYEN)\s*[*:/-]\s*/, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    function hold(t, reason, conflict = false) {
      t.kind = "확인필요";
      t.stage = conflict ? "충돌" : "확인 필요";
      t.note = [t.note, reason].filter(Boolean).join(" · ");
      t.autoRule = "";
      if (conflict) t.single = true;
    }
    function classify(rows, R, schedule) {
      const policy = R["판정"];
      const re = (s) => new RegExp(s || "(?!)", "i");
      const is = Object.fromEntries(Object.entries(policy).filter(([,v]) => typeof v === "string")
        .map(([k,v]) => [k, re(v)]));
      const clients = re(R["고객"].split("|").filter((p) => !["INVOICE NO", "\\bINVOICE\\s*NO\\b"].includes(p)).join("|"));
      const self = re(R["본인_이름"]), invoice = re(R["송장번호"]);
      const compile = (list) => list.map((rule) => ({ ...rule, regex: re(rule["패턴"]) }));
      const incoming = compile(R["입금"]), outgoing = compile(R["출금"]);
      for (const t of rows) {
        t.stage = "확인 필요";
        if (t.note === "환율 없음" || !t.c) continue;
        const party = clean(t.party), full = clean(party + " " + (t.text || ""));
        const agency = is.예약처.test(party);
        const merchant = !party || agency || is.결제대행.test(party) ? full : party;
        const credit = t.c > 0, known = clients.test(merchant), numbered = invoice.test(full);
        const customer = credit && (known || numbered), owner = self.test(party);
        const matches = (rules) => rules.filter((r) => r.regex.test(r.범위 === "전체" ? full : merchant));
        let hits = matches(credit ? incoming : outgoing);
        const refund = credit && !hits.length && !customer && !owner;
        if (refund) hits = matches(outgoing);
        if (owner && customer) {
          t.label = "본인 이체·매출 표시 겹침";
          hold(t, "고객 입금과 내 계좌 이체 표시가 함께 있어요. 보낸 곳을 확인해 주세요.", true);
          continue;
        }
        const parents = new Set(hits.map((r) => r.상위분류).filter(Boolean));
        hits = hits.filter((r) => !parents.has(r.분류));
        if (owner) hits.unshift({ 구분: "이동", 분류: "본인 계좌 이동", reason: "본인 이름 일치" });
        if (customer) hits.unshift({ 구분: "수입", 분류: "고객 입금", reason: known ? "등록 거래처 일치" : "송장번호 일치" });
        // 소프트웨어 이름과 같은 단어가 포함된 식당, 대행사 뒤의 자유 문구는 단독 근거로 쓰지 않아요.
        if (is.상호한정.test(merchant)) {
          t.label = "상호 일부 일치";
          hold(t, "상호의 일부만 서비스 이름과 같아요. 결제 항목을 확인해 주세요.");
          continue;
        }
        const hit = hits[0];
        if (!hit) {
          if (agency || is.예약처.test(merchant)) {
            t.label = "예약 내역 확인";
            t.single = true;
            hold(t, "예약처 이름만 있어요. 항공권·숙소·기차·렌터카 중 실제 결제한 항목을 확인해 주세요.");
          } else if (is.약한단서.test(merchant)) {
            t.label = "상호 일부 일치";
            hold(t, "짧은 단어만으로 결제 종류를 알기 어려워요. 영수증을 확인해 주세요.");
          } else {
            t.label = credit ? "입금(고객 목록에 없음)" : "처음 보는 가맹점";
          }
          continue;
        }
        if (hits.some((r) => r.구분 !== hit.구분 || (r.Sorted || "") !== (hit.Sorted || "") ||
            (r.분류 !== hit.분류 && (r.Sorted === "Transportation" || credit)))) {
          t.label = "규칙 겹침 · 확인 필요";
          hold(t, "후보 " + [...new Set(hits.map((r) => r.분류))].join(" / ") + " · 실제 용도를 확인해 주세요.", true);
          continue;
        }
        const label = hit.분류;
        t.kind = hit.구분;
        t.label = label + (refund ? " 환불" : "");
        t.sorted = hit.Sorted || "";
        t.transport = policy.수단[label] || "";
        t.suggested = Object.keys(R["아빠_분류_Sorted"]).find((k) =>
          t.sorted && R["아빠_분류_Sorted"][k] === t.sorted) || "";
        const reason = hit.reason || (hit.regex.test(party) ? "가맹점 일치" : "거래 적요 일치");
        t.matchReason = reason + " · " + label;
        const travel = ["Transportation", "Business trip accommodation"].includes(t.sorted);
        const rest = schedule?.get(t.when)?.rest;
        const blocked = is.비업무.test(full) || is.거주.test(full) || is.수하물.test(full);
        if (refund) {
          t.refundCandidate = true;
          t.single = true;
          hold(t, "환불인지 원래 결제와 비교해 주세요.");
        } else if (travel && rest && t.kind === "업무") {
          t.label += " (휴무·개인 기간)";
          hold(t, "결제일이 휴무·개인 일정과 겹쳐요. 실제 이용일과 출장 목적을 확인해 주세요.", true);
        } else if (blocked && (travel || customer || t.kind === "업무")) {
          hold(t, is.거주.test(full) ? "거주비나 보증금일 수 있어요. 숙박 영수증을 확인해 주세요."
            : is.수하물.test(full) ? "짐을 부친 비용이에요. 출장용인지 확인해 주세요."
              : "개인 용도를 나타내는 문구가 있어요. 실제 사용 목적을 확인해 주세요.", true);
        } else if (is.취소.test(full) && !is.세무서.test(party) && (t.kind === "업무" || customer)) {
          hold(t, "취소·반환 단서가 있어요. 원래 거래를 확인해 주세요.", true);
        } else if (policy.자동구분[label] && !blocked && (
          (label === "고객 입금" && known && numbered && !agency && party && !is.결제대행.test(party)) ||
          (label === "부가세 환급" && is.세무서.test(party) && !/\b(?:EST|EINKOMMEN|SOLI)/i.test(full)) ||
          (label === "현금 인출" && t.source === "N26" && (is.인출확인.test(full) || /\bATM$/.test(party)))
        )) {
          t.stage = "자동 확정";
          t.autoRule = label;
          t.matchReason = policy.자동구분[label];
          if (label === "현금 인출") t.note = "인출한 현금의 사용처는 별도 지출로 확인해요.";
        } else if (t.kind === "업무") {
          t.stage = "추천";
          t.single = agency;
          t.canRemember = !agency && !rest && policy.반복허용.includes(label) &&
            identity(party).length >= 4 && !is.결제대행.test(party);
          t.matchReason += travel ? " · 출장용인지 확인" : " · 업무용인지 확인";
          t.note = hit.메모 || "";
        } else if (t.kind !== "확인필요") {
          t.suggestedKind = t.kind;
          t.kind = "확인필요";
          t.stage = "추천";
          t.single = credit || owner || label === "Wise 충전";
          t.note = label === "카드 캐시백" ? "카드 리워드예요. 원래 결제 용도를 확인해 주세요."
            : label === "식비" ? "내 식사인지 거래처와 함께한 식사인지 확인해 주세요."
            : customer ? "거래처와 청구번호를 함께 확인해 주세요."
            : t.suggestedKind === "이동" ? "내 계좌 사이에서 옮긴 돈인지 확인해 주세요."
            : "가맹점 이름만으로 개인 지출을 확정하지 않아요.";
        } else t.note = hit.메모 || "";
      }
    }
    return { classify, identity, hold };
  })();
}

;
/* annual/decisions.js */
// 검토를 마친 뒤에도 최초 자동 판정을 바꾸지 않아요. 장부·영수증은 따로 보관해요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createDecisionHistory = function () {
    const prefix = window.FieldKeys.decisionPrefix;
    const cache = new Map();
    const codes = ["자동 확정", "추천", "확인 필요", "충돌", "직접 확인", "직접 기록"];
    const valid = (s) => /^[0-9a-f]{40}$/.test(s);
    function read(year) {
      const values = cache.get(year) || {};
      try {
        const raw = JSON.parse(localStorage.getItem(prefix + year) || "{}");
        for (const [id, value] of Object.entries(raw)) {
          if (valid(id) && Array.isArray(value) && codes[value[0]] &&
            typeof value[1] === "string" && value[1].length < 128) values[id] = value;
        }
      } catch {}
      cache.set(year, values);
      return values;
    }
    function write(year, values) {
      if (!globalThis.crypto?.subtle) return false;
      try {
        localStorage.setItem(prefix + year, JSON.stringify(values));
        return true;
      } catch { return false; }
    }
    // 저장한 사용자 선택이 최우선이에요. 다시 분류 중인 거래는 합계에서 빼요.
    function prepare(year, rows, keys) {
      const values = read(year);
      for (const t of rows) {
        const id = keys.get(t.txKey);
        if (!id) continue;
        t.decisionId = id;
        if (values[id]?.[2] !== 2 || t.memoRef || t.linkPending || !t.c) continue;
        window.FieldMerchant.hold(t, "자동 분류를 다시 확인하는 중이에요. 실제 용도를 골라 주세요.");
        t.single = true;
        t.recheck = true;
      }
    }
    function record(year, rows, sum) {
      const values = read(year);
      let changed = false;
      const info = { auto: [], first: {}, reviewed: 0, corrections: 0, unverified: 0, stored: true };
      for (const t of rows) {
        if (!t.decisionId || t.source === "결제 메모") continue;
        const key = t.decisionId;
        const stage = codes.indexOf(t.stage);
        // 유형·판정 상태 이외에 금액, 고객 이름, 적요, 거래 원문을 저장하지 않아요.
        const mark = [t.kind, t.sorted || t.label, t.transport || ""].join("|");
        let first = values[key];
        if (!first) {
          first = [stage < 0 ? 2 : stage, stage === 0 ? mark : "", 0];
          if (valid(key)) { values[key] = first; changed = true; }
        }
        const name = codes[first[0]];
        // 기기 간 복원은 이전 표시만 복구하고 새 자동 확정이나 검산 실적으로 넣지 않아요.
        t.initialStage = name === "직접 확인" && codes.includes(t.memoRef?.originStage)
          ? t.memoRef.originStage : name;
        info.first[name] = (info.first[name] || 0) + 1;
        if (name !== "자동 확정") continue;
        info.auto.push(t);
        if (t.memoRef && !t.autoLink && t.kind !== "확인필요" && first[1] !== mark && first[2] !== 3) {
          first[2] = 3;
          changed = true;
        }
        if (first[2] === 3) { t.auditState = "수정"; info.corrections++; }
        else if (first[2] === 1 && first[1] === mark && !t.recheck) {
          t.auditState = "직접 대조"; info.reviewed++;
        } else { t.auditState = "미확인"; info.unverified++; }
      }
      if (changed) info.stored = write(year, values);
      if (!globalThis.crypto?.subtle) info.stored = false;
      const total = info.auto.length;
      if (rows.some((t) => t.decisionId))
        sum.push(["최초 자동 확정", "", total + "건 · 직접 대조 " + info.reviewed + "건 · 수정 " +
          info.corrections + "건 · 미확인 " + info.unverified + "건"]);
      return info;
    }
    function check(year, t, mode) {
      const state = read(year), first = state[t.decisionId];
      if (!first || first[0] !== 0) return false;
      if (mode === "correct" && (first[2] === 3 || first[1] !== [t.kind,t.sorted || t.label,t.transport || ""].join("|")))
        return false;
      first[2] = mode === "correct" ? 1 : mode === "review" ? 2 : 0;
      return write(year, state);
    }
    return { prepare, record, check };
  };
}

;
/* annual/classification.js */
// 통장 거래의 분류와 직접 입력한 지출의 연결.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createAnnualClassification = function ({ A, MATCH }) {
    const { cents, nativeMoney, dn, tx } = window.FieldCalFiles;
    const { classify, identity, hold } = window.FieldMerchant;

    function setDecision(t, m, categories) {
      if (t.note === "환율 없음" || t.memoConflict) return;
      const review = m.memo === "연말 정리에서 표시" || (m.txKey && !m.linkedManual);
      const manualKind =
        review &&
        t.memoRef &&
        t.memoRef.memo !== "연말 정리에서 표시" &&
        (!t.memoRef.txKey || t.memoRef.linkedManual)
          ? t.kind
          : null;
      const previousCat = t.memoRef?.cat || "";
      if (review) t.autoLink = false;
      const cat = m.cat || "기타";
      if ((m.biz === "업무" && t.c < 0) || (m.biz === "환불" && t.c > 0)) {
        t.label = m.biz === "환불" ? cat + " 환불" : cat;
        t.sorted = Object.hasOwn(categories, cat) ? categories[cat] : "";
        t.kind = cat === "본인 식사" ? "개인" : t.sorted ? "업무" : "확인필요";
      } else if ((m.biz === "수입" || m.biz === "기타수입") && t.c > 0) {
        t.kind = "수입";
        t.label = m.biz === "수입" ? "고객 입금" : "기타 사업수입";
        t.sorted = "";
      } else if (["개인", "이동", "이체"].includes(m.biz)) {
        t.kind = m.biz === "이체" ? "이동" : m.biz;
        t.label = t.kind === "이동" ? "본인 계좌 이동" : "개인";
        t.sorted = "";
      } else return;
      if (manualKind && (manualKind !== t.kind || (manualKind === "업무" && previousCat && previousCat !== cat))) {
        t.stage = "충돌";
        t.single = true;
        t.autoRule = "";
        t.memoConflict = true;
        t.label = "직접 메모 " + (manualKind === t.kind ? previousCat : manualKind) +
          " · 연말 분류 " + (manualKind === t.kind ? cat : t.kind) + " 불일치";
        t.kind = "확인필요";
        t.sorted = "";
        t.note = [
          t.memoRef.memo,
          "합계와 업로드에서 보류했어요. 지출 기록에서 연말 분류를 취소하거나 직접 적은 지출을 수정한 뒤 다시 정리해 주세요.",
        ]
          .filter(Boolean)
          .join(" · ");
        return;
      }
      if (!t.memoRef || m.memo !== "연말 정리에서 표시") t.memoRef = m;
      t.autoRule = "";
      t.stage = t.kind === "확인필요" ? "확인 필요" : review ? "직접 확인" : "직접 기록";
      t.matchReason = review ? "저장한 분류" : "직접 적은 결제";
      t.transport = t.memoRef.transport || (cat === "교통" ? t.transport : "");
      const notes = [t.memoRef.merchant, t.memoRef.memo];
      if (t.kind === "확인필요") notes.push("지출 기록에서 비용 분류를 확인해 주세요");
      if (cat === "본인 식사") notes.push("개별 식비 합산 제외 · 출장 일당은 일정에서 계산");
      if (t.memoRef.receipt === "없음") notes.push("영수증 없음 · 증빙 확인");
      t.note = notes.filter(Boolean).join(" · ");
    }
    function amountMatches(t, amount, currency) {
      if (currency === "EUR") return Math.abs(Math.abs(t.c) - cents(amount)) <= MATCH;
      return currency === t.cur && t.orig != null && Math.abs(Math.abs(t.orig) - amount) < 0.021;
    }
    // 먼저 양쪽 후보 수를 세야 입력 순서에 따라 한 거래를 먼저 차지하지 않아요.
    function memoPlans(rows, memos, byKey, year) {
      const plans = new Map(), counts = new Map();
      for (const m of memos) {
        if (!m.date?.startsWith(year) || m.memo === "연말 정리에서 표시" ||
          (m.txKey && (!m.linkedManual || byKey.has(m.txKey)))) continue;
        const amount = Math.abs(Number(m.amount)), currency = (m.currency || "EUR").toUpperCase();
        if (!Number.isFinite(amount) || !amount) continue;
        const sign = m.biz === "환불" ? 1 : -1, bankMemo = ["N26", "Wise"].includes(m.method);
        const independent = bankMemo && m.separatePayment === true;
        const candidates = independent || ["현금", "한국카드"].includes(m.method) ? [] :
          rows.filter((t) => (!bankMemo || t.source === m.method) &&
            Math.sign(nativeMoney(t).amount) === sign && Math.abs(dn(t.when) - dn(m.date)) <= 7 &&
            amountMatches(t, amount, currency));
        const merchant = identity(m.merchant);
        const same = (t) => Boolean(merchant && merchant === identity(t.party));
        const rank = (t) => (same(t) ? 100 : 0) + (t.transport && t.transport === (m.transport || m.merchant) ? 30 : 0) +
          (t.suggested && t.suggested === m.cat ? 10 : 0) - Math.abs(dn(t.when) - dn(m.date));
        candidates.sort((a,b) => rank(b) - rank(a));
        const nearby = candidates.filter((t) => Math.abs(dn(t.when) - dn(m.date)) <= 3);
        const hits = nearby.filter((t) => {
          const native = nativeMoney(t);
          return bankMemo && t.c && t.when === m.date && same(t) && merchant.length >= 3 &&
            native.currency === currency && Math.abs(Math.abs(native.amount) - amount) < 1e-8 &&
            !/^(?:교통|택시|기차|렌터카|주차|기타 교통|항공권|숙박비|내 식사비|TAXI|HOTEL|PAYPAL|SUMUP|STRIPE|SQUARE)$/.test(merchant) &&
            t.stage !== "충돌" && !t.autoRule && (!t.transport || !m.transport || t.transport === m.transport);
        });
        for (const candidate of candidates) counts.set(candidate, (counts.get(candidate) || 0) + 1);
        plans.set(m, { amount, currency, sign, bankMemo, independent, candidates, nearby, hits });
      }
      return { plans, counts };
    }

    // 환불은 금액과 통화가 맞아도 원래 결제가 확인되기 전에는 비용에서 빼지 않아요.
    function refundHints(rows) {
      const key = (t) => {
        const name = identity(t.party).replace(/\b(?:REFUND|REVERSAL|ERSTATTUNG)\b/g, " ").trim();
        return name.length >= 3 && !/^(?:PAYPAL|SUMUP|ADYEN|STRIPE|SQUARE|ZETTLE)$/.test(name)
          ? JSON.stringify([t.source, name, nativeMoney(t).currency]) : "";
      };
      const paid = new Map(), claims = new Map();
      for (const t of rows) {
        const k = key(t);
        if (!k || t.c >= 0) continue;
        if (!paid.has(k)) paid.set(k, []);
        paid.get(k).push(t);
      }
      for (const t of rows) {
        if (t.c <= 0 || t.memoRef || t.stage === "충돌" || t.autoRule) continue;
        const value = nativeMoney(t).amount;
        const hits = (paid.get(key(t)) || []).filter((p) => p.when <= t.when && -nativeMoney(p).amount + 1e-8 >= value);
        if (!hits.length) continue;
        if (!t.refundCandidate && !/입금\(고객 목록에 없음\)/.test(t.label)) continue;
        t.single = true;
        t.refundCandidate = true;
        if (hits.length > 1) {
          hold(t, "원래 결제 후보가 " + hits.length + "건이에요. 영수증의 날짜와 금액을 확인해 주세요.", true);
          continue;
        }
        const debit = hits[0];
        if (!claims.has(debit)) claims.set(debit, []);
        claims.get(debit).push(t);
        const full = Math.abs(value + nativeMoney(debit).amount) < 1e-8;
        t.refundHint = (full ? "전액" : "부분") + " 환불 후보 · " + debit.when + " 결제 " +
          Math.abs(nativeMoney(debit).amount) + " " + nativeMoney(debit).currency;
        t.suggested = debit.memoRef?.cat || debit.suggested || t.suggested;
        t.matchReason = t.refundHint;
        t.note = t.refundHint + " · 같은 거래인지 확인해 주세요.";
        t.stage = "추천";
      }
      for (const [debit, items] of claims) {
        if (items.reduce((n,t) => n + nativeMoney(t).amount, 0) > -nativeMoney(debit).amount + 1e-8)
          for (const item of items) {
            item.refundHint = "";
            hold(item, "여러 입금의 합계가 원래 결제액보다 커요.", true);
          }
      }
    }
    function repeatKey(t) {
      const { amount, currency } = nativeMoney(t);
      return JSON.stringify([t.source, identity(t.party), identity(t.text), currency, String(amount), t.label]);
    }
    function repeatChoices(rows, memos, categories) {
      const choices = memos.filter((m) => m.repeatKey && m.txKey && !m.linkedManual &&
        m.memo === "연말 정리에서 표시" && m.biz === "업무");
      if (!choices.length) return;
      for (const t of rows) {
        if (t.memoRef || !t.canRemember || t.stage !== "추천" || t.c >= 0) continue;
        const prior = choices.filter((m) => m.date < t.when && m.repeatAfter && m.repeatAfter < t.when &&
          m.repeatKey === repeatKey(t) &&
          t.sorted === categories[m.cat] && identity(m.merchant) === identity(t.party) &&
          m.method === t.source && m.currency === nativeMoney(t).currency &&
          Math.abs(m.signedAmount - nativeMoney(t).amount) < 1e-8);
        if (!prior.length) continue;
        if (memos.some((m) => m.date < t.when && m.method === t.source &&
            identity(m.merchant) === identity(t.party) && (m.biz !== "업무" || categories[m.cat] !== t.sorted))) {
          hold(t, "이전에 다른 용도로 적은 거래가 있어요. 이번 용도를 확인해 주세요.", true);
          continue;
        }
        t.stage = "자동 확정";
        t.autoRule = "직접 허용한 반복 거래";
        t.matchReason = "직접 허용한 가맹점·적요·계좌·통화·금액·종류가 모두 같아요.";
      }
    }
    function applyMemos(rows, memos, R, year) {
      const categories = R["아빠_분류_Sorted"],
        byKey = new Map(rows.map((t) => [t.txKey, t]));
      for (const t of rows) for (const key of t.aliasKeys || []) byKey.set(key, t);
      const linked = [],
        legacy = [],
        extra = [];
      const used = new Set(
        memos.filter((m) => m.linkedManual && byKey.has(m.txKey)).map((m) => byKey.get(m.txKey)),
      );
      const hasWise = rows.some((t) => t.source === "Wise");
      const { plans, counts } = memoPlans(rows, memos, byKey, year);
      for (const m of memos) {
        // Explicitly linked manual notes are still visible for review if this
        // import no longer contains their bank row (e.g. a missing statement).
        if (m.txKey && (!m.linkedManual || byKey.has(m.txKey))) {
          linked.push(m);
          continue;
        }
        if (!m.date || !m.date.startsWith(year)) continue;
        if (m.memo === "연말 정리에서 표시") {
          legacy.push(m);
          continue;
        }
        if (!plans.has(m)) continue;
        const { amount, currency, sign, bankMemo, independent, candidates, nearby, hits } = plans.get(m);
        if (!m.txKey && candidates.length === 1 && hits.length === 1 && counts.get(hits[0]) === 1 && !used.has(hits[0])) {
          const t = hits[0];
          used.add(t);
          setDecision(t, m, categories);
          if (t.kind !== "확인필요") {
            t.autoLink = true;
            t.matchReason = "직접 적은 계좌·결제일·가맹점·원통화·금액이 한 건과 일치해요.";
          }
          continue;
        }
        const manual = Number(A.fx[currency]),
          hasRate = /^[A-Z]{3}$/.test(currency) && Number.isFinite(manual) && manual > 0;
        const euro = currency === "EUR" ? amount : hasRate ? amount / manual : null;
        const item = tx(
          "결제 메모",
          m.date,
          euro == null ? 0 : sign * cents(euro),
          m.merchant || "",
          m.method || "",
          currency,
          sign * amount,
        );
        item.memoRef = m;
        item.stage = "확인 필요";
        if (currency !== "EUR" && hasRate) item.fxInfo = `직접 입력 · 1 EUR = ${manual} ${currency}`;
        extra.push(item);
        if (!/^[A-Z]{3}$/.test(currency)) {
          item.label = "통화 코드 확인";
          item.note = "지출 기록에서 화폐 단위를 지정해 주세요.";
        } else if ((bankMemo && !independent && m.biz !== "개인") || nearby.length) {
          item.label = "메모와 통장 거래 연결 확인";
          item.note = "N26·Wise 통장 내역과 겹칠 수 있어 합계와 올릴 CSV에서 빼뒀어요.";
          if (bankMemo) {
            item.bankCandidates = candidates;
            if (candidates.length > 1 || candidates.some((t) => counts.get(t) > 1)) {
              item.stage = "충돌";
              item.note += " 연결 후보가 여러 건이에요.";
            }
          }
        } else if (euro == null) {
          item.label = m.cat || "기타";
          item.note = "환율 없음";
        } else setDecision(item, m, categories);
      }
      // 예전 연말 판정은 출금으로 복원하지 않고 출처·날짜·금액·거래처가 모두 같은 은행 행에만 적용해요.
      for (const m of legacy) {
        const hits = rows.filter(
          (t) =>
            t.source === m.method &&
            t.when === m.date &&
            (t.party || t.text) === m.merchant &&
            amountMatches(t, Number(m.amount), m.currency || "EUR"),
        );
        if (hits.length === 1 && !used.has(hits[0])) setDecision(hits[0], m, categories);
      }
      // 재분류는 같은 은행 거래의 원래 부호와 금액을 그대로 사용해요.
      for (const m of linked.sort((a, b) => Number(!!b.linkedManual) - Number(!!a.linkedManual) ||
          String(a.saved || "").localeCompare(String(b.saved || "")))) {
        const t = byKey.get(m.txKey);
        if (t) {
          used.add(t);
          setDecision(t, m, categories);
        }
      }
      for (const t of extra)
        if (t.bankCandidates) {
          t.bankCandidates = t.bankCandidates.filter((candidate) => !used.has(candidate));
          for (const candidate of t.bankCandidates) {
            if (candidate.memoRef || candidate.note === "환율 없음" || candidate.linkPending) continue;
            candidate.linkPending = true;
            hold(candidate, "직접 적은 지출과 금액이 같아요. 지출을 먼저 연결하거나 별도 결제인지 확인해 주세요.", true);
          }
          if (t.memoRef.method === "Wise" && !hasWise) {
            t.note += " Wise 거래내역 CSV가 없어요. 파일을 불러오거나 통장에 없는 별도 지출인지 확인해 주세요.";
            continue;
          }
          t.note += t.bankCandidates.length
            ? " 같은 거래를 연결하거나 별도 지출인지 확인해 주세요."
            : " 통장 파일을 불러오거나 통장에 없는 별도 지출인지 확인해 주세요.";
        }
      repeatChoices(rows, memos, categories);
      refundHints(rows);
      return rows.concat(extra);
    }

    return { classify, applyMemos, repeatKey };
  };
}

;
/* annual/allowances.js */
// 날짜별 출장·재택 일당과 숙박비 대조. 도구/연간정리.py와 같은 기준을 사용해요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createAnnualAllowances = function ({ FC, HO_MAX, HO_RATE, normalizedName }) {
    const { dn, ds, addMonths, plain } = window.FieldCalFiles;
    /* ── 일당·재택·숙소 ── */
    function isoWeekStart(d) {
      const n = dn(d),
        dow = (new Date(n * 864e5).getUTCDay() + 6) % 7;
      return ds(n - dow);
    }
    function needsPriorSiteHistory(siteDays, year, schedule) {
      const first = siteDays.findIndex((d) => d >= `${year}-01-01`);
      if (first < 0 || siteDays[first] > `${year}-01-28`) return false;
      const day = dn(siteDays[first]);
      if (first > 0 && siteDays[first - 1] >= `${Number(year) - 1}-10-01`) return false;
      // 빈 칸은 근무 중단의 증거가 아니다. 직전 28일이 다른 일정으로 채워졌을 때만 중단을 확인할 수 있다.
      for (let offset = 1; offset <= 28; offset++) {
        const entry = schedule.get(ds(day - offset));
        if (!entry || (!entry.rest && (entry.reason || entry.trips.length > 1))) return true;
      }
      return false;
    }
    function perDiem(stays, year, rates, schedule = FC.calendarDays(stays)) {
      const trips = stays.filter((s) => s.kind === "출장");
      const keys = [...schedule.keys()].filter((d) => schedule.get(d).trip).sort(),
        chains = [];
      let cur = [];
      for (const d of keys) {
        const prev = cur.at(-1);
        if (
          prev &&
          (dn(d) - dn(prev) > 1 ||
            schedule.get(prev).trip.lodging === "숙박없음" ||
            schedule.get(d).trip.lodging === "숙박없음" ||
            !trips.some((t) => t.start <= prev && t.end >= d))
        ) {
          chains.push(cur);
          cur = [];
        }
        cur.push(d);
      }
      if (cur.length) chains.push(cur);
      // BMF 3개월 규칙: 같은 현장에 주 3일 이상 방문한 주만 3개월 시계를 돌리고, 4주(29일) 이상 비면 새로 센다.
      const win = {},
        bySite = new Map();
      for (const d of keys) {
        const { trip, reason } = schedule.get(d);
        if (reason || !trip.site || !trip.country) continue;
        const key = JSON.stringify(
          [trip.country, trip.site, trip.city || ""].map((value) =>
            value.trim().replace(/\s+/g, " ").toUpperCase(),
          ),
        );
        if (!bySite.has(key)) bySite.set(key, []);
        bySite.get(key).push(d);
      }
      const historyHold = new Set(),
        historyIssues = [];
      for (const siteDays of bySite.values()) {
        const needsHistory = needsPriorSiteHistory(siteDays, year, schedule);
        const weeks = new Map();
        for (const d of siteDays) {
          const wk = isoWeekStart(d);
          (weeks.get(wk) || weeks.set(wk, []).get(wk)).push(d);
        }
        let st = null,
          pv = null,
          hasJanuaryWorkweek = false;
        for (const wDays of [...weeks.entries()].sort((a, b) => a[0].localeCompare(b[0])).map((x) => x[1])) {
          if (st !== null && dn(wDays[0]) - dn(pv) >= 29) {
            st = null;
            pv = null;
          }
          if (wDays.length >= 3) {
            if (st === null) st = wDays[0];
            for (const d of wDays) {
              win[d] = st;
              if (needsHistory && d >= `${year}-01-01` && d <= `${year}-01-28`) {
                hasJanuaryWorkweek = true;
              }
            }
            pv = wDays[wDays.length - 1];
          } else if (st !== null) {
            for (const d of wDays) win[d] = st;
            pv = wDays[wDays.length - 1];
          }
        }
        if (hasJanuaryWorkweek) {
          const dates = siteDays.filter((d) => d >= `${year}-01-01` && d <= `${year}-01-28`);
          for (const d of dates) historyHold.add(d);
          const s = schedule.get(dates[0]).trip;
          historyIssues.push([dates[0], [s.site, s.city, s.country].filter(Boolean).join(" · ")]);
        }
      }
      const out = [],
        warnings = [];
      if (historyIssues.length)
        warnings.push(
          `1월 현장(${historyIssues.map(([, site]) => site).join(", ")})의 전년 근무 여부를 확인해 주세요. 작년부터 이어진 현장이면 같은 현장의 10~12월 일정을 추가해 주세요. 확인 전에는 올릴 일당 CSV에서 보류해요.`,
        );
      for (const chain of chains)
        chain.forEach((d, i) => {
          if (!d.startsWith(year)) return;
          const entry = schedule.get(d),
            s = entry.trip,
            code = s.country,
            r = rates[code];
          let why = entry.reason;
          let typ = i === 0 ? "출발일" : i === chain.length - 1 ? "도착일" : "24시간";
          if (chain.length === 1) {
            const known = s.dayHours === "over8" || s.dayHours === "upTo8";
            typ = known
              ? s.dayHours === "over8"
                ? "당일(8시간 넘음)"
                : "당일(8시간 이하)"
              : "당일(시간 미확인)";
            if (!why && s.dayHours !== "over8") why = known ? "당일 출장 8시간 이하" : "당일 출장 시간 미확인";
          }
          if (!why && !r) why = `${year}년 일당표에 ${code} 없음`;
          if (!why && win[d] && d >= addMonths(win[d], 3)) why = `같은 현장 3개월 지남(${win[d]}부터)`;
          const base = r ? (typ === "24시간" ? r.full : r.part) * 100 : 0;
          const cut = r ? r.full * ((s.b ? 20 : 0) + (s.l ? 40 : 0) + (s.d ? 40 : 0)) : 0;
          const amt = why ? 0 : Math.max(0, base - cut);
          out.push({
            d,
            name: r?.name || code,
            bmf: r?.bmf || "",
            code,
            site: s.site || "",
            client: s.client || "",
            typ,
            base,
            cut,
            amt,
            why,
            src: r?.src || "",
            historyHold: historyHold.has(d),
          });
          if (why.includes("겹침") || why.includes("미확인") || why.includes("일당표"))
            warnings.push(`${d} · ${why} — 일당 보류`);
        });
      return [
        out,
        warnings,
        historyIssues.map(([date, site]) => [date, `${site} · 전년 근무 이력 확인 · 일당 CSV 보류`]),
      ];
    }
    function homeOffice(schedule, year) {
      const list = [...schedule]
        .filter(([d, entry]) => d.startsWith(year) && entry.home && !entry.reason && !entry.trip)
        .map(([d]) => d)
        .sort();
      return [list, Math.min(list.length, HO_MAX) * HO_RATE];
    }
    function lodging(stays, rows, year, readOtherYear) {
      const trips = stays
        .filter((s) => s.kind === "출장" && s.end > s.start)
        .map((s) => ({
          stay: s,
          from: dn(s.start) - 60,
          to: dn(s.end) + 7,
          places: [s.city, s.site].map(normalizedName).filter(Boolean),
          linked: [],
          pending: [],
        }));
      const visible = trips
        .filter(({ stay }) => stay.start.slice(0, 4) <= year && stay.end.slice(0, 4) >= year)
        .sort((a, b) => a.stay.start.localeCompare(b.stay.start) || a.stay.end.localeCompare(b.stay.end));
      const otherYears = new Set();
      for (const trip of visible) {
        for (let y = Number(ds(trip.from).slice(0, 4)); y <= Number(ds(trip.to).slice(0, 4)); y++) {
          if (String(y) !== year) otherYears.add(String(y));
        }
      }
      // 지급연도는 손익에서 유지하고, 출장숙소 시트만 인접 연도의 자료까지 읽는다.
      const context = rows.concat(...Array.from(otherYears, readOtherYear));
      const ignored = new Set(
        ["hotel", "guest house", "site", "plant", "project", "출장", "현장", "숙소", "호텔", "미정"].map(
          normalizedName,
        ),
      );
      for (const t of context) {
        const uncertain = t.label === "예약 내역 확인";
        if (!t.c || (!uncertain && (t.kind !== "업무" || t.sorted !== "Business trip accommodation"))) continue;
        const date = dn(t.when),
          nearby = trips.filter((trip) => trip.from <= date && date <= trip.to);
        const text = " " + normalizedName([t.party, t.text, t.note].join(" ")) + " ";
        const matches = nearby.filter((trip) =>
          trip.places.some(
            (place) =>
              place.length >= 2 &&
              !ignored.has(place) &&
              /\p{L}/u.test(place) &&
              text.includes(" " + place + " "),
          ),
        );
        if (!uncertain && matches.length === 1 && !["회사제공", "숙박없음"].includes(matches[0].stay.lodging)) {
          matches[0].linked.push(t);
        } else {
          const candidates = matches.length
            ? matches
            : nearby.filter((trip) => !["회사제공", "숙박없음"].includes(trip.stay.lodging));
          for (const trip of candidates) trip.pending.push(t);
        }
      }
      return visible.map(({ stay: s, linked, pending }) => {
        const total = -linked.reduce((sum, t) => sum + t.c, 0) / 100;
        let status = "결제 미확인 · 영수증 또는 다른 결제수단 확인";
        if (["회사제공", "숙박없음"].includes(s.lodging)) status = "숙소 " + s.lodging;
        if (linked.length)
          status = total > 0 ? "도시·현장 일치 · 숙박 기간 확인" : "환불 반영 후 순지출 없음 · 정산 확인";
        if (pending.length) status += (linked.length ? " / " : " · ") + `연결 보류 ${pending.length}건`;
        if (s.start.slice(0, 4) !== s.end.slice(0, 4)) status += " · 양쪽 연도 명세서 확인";
        const describe = (tag, t) => `${tag} ${t.when} · ${t.party || t.text || t.source} · ${plain(-t.c)} EUR`;
        const evidence = linked
          .map((t) => describe("연결", t))
          .concat(pending.map((t) => describe("후보", t)))
          .join("\n");
        return [
          s.start,
          s.end,
          dn(s.end) - dn(s.start),
          s.country,
          s.site || "",
          s.lodging || "",
          total,
          status,
          evidence,
        ];
      });
    }

    return { perDiem, homeOffice, lodging };
  };
}

;
/* annual/ledger.js */
// 장부 내역 읽기와 중복·환불·출장비 확인.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createAnnualLedger = function ({ FLAT, MATCH }) {
    const { unzip, parseCSV, day, num, cents, dn, ds, eur: reportEur } = window.FieldCalFiles;
    /* ── Sorted 대조 ── */
    async function loadSorted(file, year) {
      const paths = {
        expenses: "expenses/expenses.csv",
        income: "income/income.csv",
        pending: "pending/expenses/expenses.csv",
      };
      const files = await unzip(await file.arrayBuffer(), Object.values(paths));
      const result = { file: file.name, pending: [] };
      let otherYearRows = false;
      for (const [kind, path] of Object.entries(paths)) {
        const text = files[path];
        if (kind === "pending" && !Object.hasOwn(files, path)) continue;
        if (!text) throw new Error(path + " 파일이 없어요");
        const parsedRows = parseCSV(text.replace(/^\uFEFF/, ""), ",", true);
        const bad = parsedRows.find((r) => r.malformed);
        if (bad) throw new Error(path + "의 " + bad.line + "행 따옴표를 확인해 주세요.");
        const table = parsedRows.map((r) => r.cells);
        const header = (table.shift() || []).map((h) => h.trim());
        const required = [
          "Date",
          "Description",
          "Converted gross amount",
          kind === "income" ? "Payment date" : "Category",
        ];
        if (!required.every((h) => header.includes(h)) || new Set(header).size !== header.length)
          throw new Error(path + " 열 이름이 Sorted 원본과 달라요");
        result[kind] = [];
        for (const [index, fields] of table.entries()) {
          const row = Object.fromEntries(header.map((h, i) => [h, fields[i]]));
          const date = day(kind === "income" && row["Payment date"] ? row["Payment date"] : row.Date);
          const amount = num(row["Converted gross amount"]);
          if (fields.length !== header.length || !date || amount === null)
            throw new Error(path + "의 " + parsedRows[index + 1].line + "행 날짜·금액·열 수를 확인해주세요");
          if (date.startsWith(year))
            result[kind].push({
              ...row,
              _w: date,
              _c: cents(amount),
              _pending: kind === "pending",
              _unpaid:
                kind === "income" &&
                !!row["Payment status"]?.trim() &&
                !/^paid$/i.test(row["Payment status"].trim()),
            });
          else otherYearRows = true;
        }
      }
      if (otherYearRows && !Object.keys(paths).some((kind) => result[kind].length))
        throw new Error(`expenses.csv · 선택한 ${year}년 자료가 없고 다른 연도만 들어 있어요.`);
      return result;
    }
    const normalizedName = (value) =>
      String(value || "")
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
    function merchantInDescription(t, description) {
      const party = normalizedName(t.party),
        label = " " + normalizedName(description) + " ";
      if (!party || /^(hotel|taxi|train|card|transfer|payment|restaurant|booking)$/.test(party)) return false;
      return (party.length >= 3 || party === "db") && label.includes(" " + party + " ");
    }
    function sharedReference(t, description) {
      const tokens = (value) =>
        String(value || "")
          .toUpperCase()
          .match(/[A-Z0-9]+(?:-[A-Z0-9]+)*/g) || [];
      const refs = new Set(tokens(description));
      return tokens([t.bankId, t.party, t.text].filter(Boolean).join(" ")).some(
        (id) => id.length >= 6 && /\d/.test(id) && !/^\d{4}-\d{2}-\d{2}$/.test(id) && refs.has(id),
      );
    }
    const reportHeaders = [
      "결과",
      "통장 날짜",
      "통장 금액(EUR, 입금+)",
      "통장 가맹점·메모",
      "통장 분류",
      "Sorted 날짜",
      "Sorted 금액(EUR)",
      "Sorted 설명",
      "Sorted 분류",
    ];
    function sortedCategoryKey(category) {
      const key = String(category || "")
        .trim()
        .replace(/^ExpenseCategory\s*-\s*/i, "")
        .toLowerCase();
      return key === "legal" ? "legal and accounting" : key;
    }
    function homeAllowance(row) {
      const category = sortedCategoryKey(row.Category);
      if (category && category !== "other expenses") return false;
      return /tagespauschale|home\s*office[\s-]*pauschale|pauschale.*home\s*office|home\s*office(?:\s*[:\-]?\s*|.*(?:tage?|days?|[x×*])\s*)6\s*(?:eur\b|€)/i.test(
        row.Description,
      );
    }
    function otherInvoiceYear(t) {
      return t.memoRef?.invoiceDate && t.memoRef.invoiceDate.slice(0, 4) !== t.when.slice(0, 4);
    }

    function reconcileAllowances(pd, ledger, rates, rec, issues) {
      const travel = ledger.filter((r) => sortedCategoryKey(r.Category) === FLAT.toLowerCase());
      const maxFull = Math.max(0, ...Object.values(rates).map((r) => r.full * 100));
      const aggregate = travel.some((r) => !maxFull || Math.abs(r._c) > maxFull);
      const total = (list) => list.reduce((sum, r) => sum + r._c, 0);
      const rent = ledger.filter(
        (r) => sortedCategoryKey(r.Category) === "rent" && /home\s*office|arbeitszimmer/i.test(r.Description),
      );
      const totals = {
        aggregate,
        travel: total(travel),
        home: total(ledger.filter(homeAllowance)),
        rent: total(rent),
        rentCount: rent.length,
      };
      if (aggregate) {
        for (const row of pd) row.sortedStatus = "합산 입력";
        return totals;
      }
      const calendar = new Map(pd.map((r) => [r.d, r])),
        byDate = new Map();
      for (const r of travel) {
        if (!byDate.has(r._w)) byDate.set(r._w, []);
        byDate.get(r._w).push(r);
      }
      function matchesAdjacentDays(date, amount, step) {
        let sum = 0;
        const bookedDay = dn(date);
        for (let count = 1; sum < amount + MATCH; count++) {
          const next = ds(bookedDay + step * count),
            day = calendar.get(next);
          if (!day || day.amt <= 0 || byDate.has(next)) break;
          sum += day.amt;
          if (count >= 2 && Math.abs(sum - amount) <= MATCH) return true;
        }
        return false;
      }
      // Small grouped entries can still fit under a single country's daily maximum.
      const groupedDays = /(?:^|[^\d.,/\-])(?:[2-9]|[1-9]\d+)\s*(?:[x×*]\s*\d|(?:tagen?|days)\b|일분)/i;
      totals.partialAggregate = [...byDate].some(([date, entries]) => {
        if (entries.some((r) => groupedDays.test(r.Description))) return true;
        const amount = total(entries),
          day = calendar.get(date);
        if (day) return amount > day.amt + MATCH;
        return matchesAdjacentDays(date, amount, -1) || matchesAdjacentDays(date, amount, 1);
      });
      for (const d of [...new Set([...calendar.keys(), ...byDate.keys()])].sort()) {
        const row = calendar.get(d),
          matches = byDate.get(d) || [],
          amount = total(matches);
        let status = "";
        if (!matches.length) {
          if (row.amt > 0) status = totals.partialAggregate ? "부분 합산 확인" : "달력에만 있음";
        } else if (!row?.amt) status = "Sorted에만 있음";
        else if (matches.length > 1) status = "중복 확인";
        else if (Math.abs(row.amt - amount) > MATCH) status = "금액 다름";
        else status = matches[0]._pending ? "승인 대기" : "일치";
        if (row) {
          row.sortedStatus = status;
          if (matches.length) row.sortedAmount = amount / 100;
        }
        if (["금액 다름", "Sorted에만 있음", "중복 확인"].includes(status)) {
          rec.push([
            "출장 일당 · " + status,
            row ? d : "",
            row ? row.amt / 100 : "",
            "",
            row ? FLAT : "",
            d,
            amount / 100,
            matches.map((r) => r.Description).join(" · "),
            FLAT,
          ]);
          issues.push([
            d,
            `출장 일당 · ${status} (달력 ${reportEur(row?.amt || 0)}€ · Sorted ${reportEur(amount)}€${matches.length > 1 ? ", " + matches.length + "건" : ""})`,
          ]);
        }
      }
      return totals;
    }

    function bankScheduleIssues(bank, schedule) {
      const dates = new Map();
      for (const t of bank) {
        if (t.c >= 0 || t.kind === "이동" || dates.has(t.when)) continue;
        const foreign = t.cur !== "EUR" && !["Software", "Communication"].includes(t.sorted);
        const lodging = t.sorted === "Business trip accommodation",
          entry = schedule.get(t.when);
        if (entry?.home && !entry.trip && (foreign || lodging || /항공|렌터카/.test(t.label)))
          dates.set(t.when, "재택으로 적힌 날에 출장·해외 결제가 있어요 (사전 결제라면 무시해도 돼요)");
        else if (!entry && (foreign || lodging))
          dates.set(t.when, "달력이 비어 있는데 숙박·해외 결제가 있어요 (사전 결제라면 무시해도 돼요)");
      }
      return [...dates];
    }

    function compareLedger(transactions, ledger, income, report, reportUnmatched) {
      const strongCounts = new Map(),
        seen = new Set();
      const candidates = transactions.map((t) =>
        ledger.flatMap((r) => {
          const expected = income ? t.c : -t.c,
            delta = Math.abs(r._c - expected);
          if (Math.sign(expected) !== Math.sign(r._c)) return [];
          const daysApart = Math.abs(dn(r._w) - dn(t.when));
          const close = daysApart <= 7 || (!income && r._w === t.memoRef?.invoiceDate);
          const reference = sharedReference(t, r.Description);
          const merchant = merchantInDescription(t, r.Description);
          const comparableAmount = delta <= MATCH && (income || close || (merchant && daysApart <= 14));
          const possibleFee = close && merchant && delta <= Math.max(200, Math.abs(expected) * 0.02);
          if (!reference && !comparableAmount && !possibleFee) return [];
          const categoryOK = income || sortedCategoryKey(r.Category) === sortedCategoryKey(t.sorted);
          const paid = !income || !r._unpaid;
          const strong = delta === 0 && categoryOK && paid && (reference || (merchant && (income || close)));
          if (strong) strongCounts.set(r, (strongCounts.get(r) || 0) + 1);
          return [{ r, strong }];
        }),
      );
      function record(status, t, r) {
        report.push([
          status,
          t?.when || "",
          t ? t.c / 100 : "",
          t ? [t.party, t.text].filter(Boolean).join(" ") : "",
          t?.label || "",
          r?._w || "",
          r ? r._c / 100 : "",
          r?.Description || "",
          r?.Category || r?.["Payment status"] || "",
        ]);
      }
      transactions.forEach((t, i) => {
        const options = candidates[i],
          strong = options.filter((x) => x.strong);
        if (strong.length === 1 && strongCounts.get(strong[0].r) === 1) {
          const r = strong[0].r;
          t.inSorted = r._pending ? "승인 대기" : "있음";
          seen.add(r);
          if (r._pending) record("Sorted 승인 대기 · 재업로드 제외", t, r);
          if (income && r._w.slice(0, 7) !== t.when.slice(0, 7)) record("수금월 다름", t, r);
        } else if (options.length) {
          t.inSorted = "일치 후보";
          for (const { r } of options) {
            seen.add(r);
            record(r._pending ? "승인 대기 후보 · 재업로드 보류" : "일치 후보 · 확인 필요", t, r);
          }
        } else {
          t.inSorted = "없음";
        }
      });
      // A ledger may contain just the cancellation fee, after netting a charge and its refund.
      // Hold both bank lines for review if their net amount is already present.
      if (!income) {
        const debits = transactions.filter((t) => t.c < 0 && ["없음", "일치 후보"].includes(t.inSorted));
        for (const refund of transactions.filter((t) => t.c > 0 && t.inSorted === "없음")) {
          for (const debit of debits) {
            if (debit.sorted !== refund.sorted || debit.when > refund.when) continue;
            const net = -debit.c - refund.c;
            if (net <= 0) continue;
            const sameRef = sharedReference(debit, refund.party + " " + refund.text);
            if (!sameRef && (!debit.party || normalizedName(debit.party) !== normalizedName(refund.party)))
              continue;
            for (const r of ledger) {
              if (r._c !== net || sortedCategoryKey(r.Category) !== sortedCategoryKey(refund.sorted)) continue;
              // 환불까지 걸린 기간 대신 장부가 원결제 또는 환불과 관련되는지 확인해요.
              const nearRefund = Math.abs(dn(r._w) - dn(refund.when)) <= 7;
              const nearCharge =
                Math.abs(dn(r._w) - dn(debit.when)) <= 14 || r._w === debit.memoRef?.invoiceDate;
              const related =
                sharedReference(refund, r.Description) ||
                sharedReference(debit, r.Description) ||
                (merchantInDescription(refund, r.Description) && (nearCharge || nearRefund || sameRef)) ||
                (nearRefund && (sameRef || dn(refund.when) - dn(debit.when) <= 14));
              if (!related) continue;
              debit.inSorted = refund.inSorted = "일치 후보";
              seen.add(r);
              const status = r._pending ? "승인 대기 · 결제·환불 순액 후보" : "결제·환불 순액 후보";
              record(status, debit, r);
              record(status, refund, r);
            }
          }
        }
      }
      for (const t of transactions)
        if (t.inSorted === "없음")
          record(
            income ? "통장 입금만 있음" : t.source === "결제 메모" ? "메모에만 있음" : "통장에만 있음",
            t,
            null,
          );
      if (reportUnmatched)
        for (const r of ledger)
          if (!seen.has(r))
            record(
              r._pending ? "Sorted 승인 대기만 있음" : r._unpaid ? "Sorted 미수금(미입금)" : "Sorted에만 있음",
              null,
              r,
            );
    }
    function reconcile(rows, S, hasBank) {
      const report = [],
        expenses = S.expenses
          .concat(S.pending)
          .filter((r) => sortedCategoryKey(r.Category) !== FLAT.toLowerCase() && !homeAllowance(r));
      compareLedger(
        rows.filter((t) => t.kind === "업무" && t.c !== 0 && !otherInvoiceYear(t)),
        expenses,
        false,
        report,
        hasBank,
      );
      for (const t of rows.filter((t) => t.kind === "업무" && otherInvoiceYear(t))) {
        t.inSorted = "청구서 연도 확인";
        report.push([
          "청구서 연도 확인 · 올릴 CSV 보류",
          t.when,
          t.c / 100,
          [t.party, t.text].filter(Boolean).join(" "),
          t.label,
          "",
          "",
          "",
          "",
        ]);
      }
      if (hasBank)
        compareLedger(
          rows.filter((t) => t.kind === "수입"),
          S.income,
          true,
          report,
          true,
        );
      const seen = new Set();
      for (const r of expenses) {
        const key = JSON.stringify([r._w, r._c, r.Description.trim().toLowerCase()]);
        if (seen.has(key))
          report.push(["Sorted 중복 의심", "", "", "", "", r._w, r._c / 100, r.Description, r.Category]);
        seen.add(key);
      }
      return report;
    }

    return {
      normalizedName,
      loadSorted,
      reconcile,
      otherInvoiceYear,
      bankScheduleIssues,
      reconcileAllowances,
      reportHeaders,
    };
  };
}

;
/* annual/totals.js */
// 금액·증빙 표시 기준과 연말 합계. 금액 계산의 기본 단위는 센트예요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createAnnualTotals = function ({ HO_MAX, otherInvoiceYear }) {
    const { eur: reportEur } = window.FieldCalFiles;
    function supplierRegion(m) {
      return m.region || (m.regionHint ? m.regionHint + "(추천·미확인)" : "미확인");
    }
    function vatLabel(m) {
      const region = m.region || m.regionHint;
      if (region === "독일" && ["0%", "7%", "19%"].includes(m.vat)) return "독일 VAT " + m.vat;
      if ((region === "EU" || region === "EU 밖") && ["현지 VAT 있음", "현지 VAT 없음"].includes(m.vat))
        return m.vat;
      return "VAT 미확인";
    }
    function manualReason(t) {
      if (t.sorted === "Business meals") return "거래처 접대 · 참석자·업무 목적 및 공제액 확인";
      if (t.sorted === "Tools") {
        const m = t.memoRef || {};
        const rate = m.region === "독일" && ["0%", "7%", "19%"].includes(m.vat) ? parseInt(m.vat, 10) : 0;
        if (Math.abs(t.c) > 800 * (100 + rate)) return "장비·소모품 · 개별 자산 금액과 자산 처리 여부 확인";
      }
      return "";
    }
    function approvalCheck(t) {
      const m = t.memoRef || {},
        checks = [];
      if (manualReason(t)) checks.push(manualReason(t));
      if (!m.region) checks.push("공급자 지역 확인");
      if (vatLabel(m) === "VAT 미확인") checks.push("VAT 확인");
      if (["EU", "EU 밖"].includes(m.region || m.regionHint)) checks.push("현지 VAT·역과세 여부 확인");
      if (m.receipt === "없음") checks.push("증빙 확인");
      return checks.join(" · ");
    }
    function desc(t) {
      const m = t.memoRef;
      const foreign = m?.currency && m.currency !== "EUR" ? [m.currency, m.amount] : [t.cur, t.orig];
      const tags = [];
      if (foreign[0] && foreign[0] !== "EUR" && foreign[1] != null)
        tags.push(foreign[0] + " " + Math.abs(foreign[1]));
      const parts = [
        `${t.source === "결제 메모" ? "메모" : t.source} ${t.when.slice(8, 10)}.${t.when.slice(5, 7)}. ${t.party || t.text}`,
      ];
      if (m) {
        if (m.merchant && m.merchant !== t.party && m.merchant !== t.text) parts.push(m.merchant);
        if (m.memo && m.memo !== "연말 정리에서 표시") parts.push(m.memo);
        tags.push(supplierRegion(m), vatLabel(m));
        if (m.receipt === "없음") tags.push("영수증 없음");
      }
      return parts.join(" · ") + (tags.length ? " [" + tags.join(" · ") + "]" : "");
    }

    function totals({
      rows,
      fresh,
      warn,
      pd,
      hoC,
      ho,
      allowance,
      S,
      compared,
      rec,
      fxMiss,
      errors,
      missingMonths,
      bankIssues,
      extraOverlaps,
    }) {
      const inc = rows.filter((t) => t.kind === "수입"),
        biz = rows.filter((t) => t.kind === "업무"),
        chk = rows.filter((t) => t.kind === "확인필요"),
        per = rows.filter((t) => t.kind === "개인" || t.kind === "이동");
      for (const t of rows) {
        if ((t.autoLink && t.kind !== "확인필요") || (!t.memoRef && t.kind === "업무" && t.inSorted === "있음")) {
          t.stage = "자동 확정";
          t.autoRule ||= t.autoLink ? "직접 기록 연결" : "기존 장부 일치";
          if (!t.autoLink) t.matchReason = "금액·분류와 거래처 또는 참조번호가 기존 장부 한 건과 일치해요.";
        }
        t.confirmed = t.kind !== "확인필요" && Boolean(t.memoRef || t.autoRule);
      }
      const uploadable = biz.filter(
        (t) =>
          (fresh || t.inSorted === "없음") &&
          !otherInvoiceYear(t) &&
          t.sorted &&
          t.sorted !== "vat payment to tax office" &&
          t.c &&
          !manualReason(t),
      );
      const pending = uploadable.filter((t) => !t.confirmed);
      // 세무서 납부도 사용자가 분류할 수 있게 두되 비용 업로드에는 넣지 않아요.
      for (const t of biz) if (!t.confirmed && t.sorted === "vat payment to tax office" &&
        (fresh || t.inSorted === "없음")) pending.push(t);
      const pendingC = pending.reduce((net, t) => net - t.c, 0);
      const confirmedC = biz.reduce((net, t) => (t.confirmed && !manualReason(t) ? net - t.c : net), 0);
      const manual = biz.filter((t) => manualReason(t));
      if (manual.length)
        warn.push(
          `접대·자산 처리 확인 ${manual.length}건은 Sorted에 올릴 CSV와 예상 이익 계산에서 빼뒀어요. 엑셀 ‘업무비용’의 원금액과 검토 사유를 확인해 주세요.`,
        );
      const byCat = {};
      for (const t of biz) {
        if (!t.confirmed || manualReason(t)) continue;
        const k = t.label.replace(" 환불", "");
        byCat[k] = (byCat[k] || 0) - t.c;
      }
      const pdC = pd.reduce((a, r) => a + r.amt, 0),
        bizC = Object.values(byCat).reduce((a, b) => a + b, 0),
        incC = inc.reduce((a, t) => a + t.c, 0),
        cost = bizC + pdC + hoC;
      const sum = [
        ["수입 합계", incC / 100, `${inc.length}건`],
        [
          "업무비용(통장·메모, 환불 차감)",
          bizC / 100,
          `확정 ${biz.filter((t) => t.confirmed && !manualReason(t)).length}건 · 추천·수동 검토 제외`,
        ],
        ...Object.entries(byCat)
          .sort((a, b) => b[1] - a[1])
          .map(([k, v]) => ["  · " + k, v / 100, ""]),
        ["출장 일당", pdC / 100, `${pd.filter((r) => r.amt > 0).length}일`],
        ["재택 일당", hoC / 100, `${ho.length}일 (최대 ${HO_MAX}일)`],
        ["예상 이익(확인필요 제외)", (incC - cost) / 100, "확인필요가 업무로 바뀌면 줄어요"],
        ["확인필요", chk.reduce((a, t) => a + (t.bankCandidates?.length ? 0 : Math.abs(t.c)), 0) / 100,
          `${chk.length}건 · 통장 후보가 있는 메모 금액은 제외`],
      ];
      sum.push(
        ["확정 업무비용(통장·메모, 환불 차감)", confirmedC / 100, "직접 기록·분류 확정·기존 장부 일치"],
        ["미확정 추천 업무비용", pendingC / 100, `${pending.length}건 · 합계·업로드 제외`],
        [
          "확정 비용 반영 이익",
          (incC - confirmedC - pdC - hoC) / 100,
          "수입에서 확정 업무비용과 달력 일당을 뺀 금액",
        ],
      );
      if (pd.some((r) => r.why))
        sum.push([
          "보류·제외한 출장 일당",
          "",
          `${pd.filter((r) => r.why).length}일 · 일당 시트에 날짜별 사유 표시`,
        ]);
      const allowanceNotes = [];
      if (allowance) {
        for (const [label, cal, book, summaryLabel] of [
          ["출장 일당", pdC, allowance.travel, "Sorted 일당 합계(비교용)"],
          ["재택 일당", hoC, allowance.home, "Sorted 재택 일당 합계(비교용)"],
        ]) {
          const detail = `달력 ${reportEur(cal)}€ · Sorted ${reportEur(book)}€ · 차액 ${reportEur(cal - book)}€`;
          sum.push([summaryLabel, book / 100, detail]);
          allowanceNotes.push(label + " · " + detail);
        }
        sum.push(["Sorted 대조 파일", "", S.file]);
      }
      sum.push(["Sorted 거래 대조", "", compared ? `차이·후보 ${rec.length}행` : "대조 안 함"]);
      for (const c of fxMiss)
        warn.push(`${c} 환율이 없어서 그 결제는 확인필요로 뒀어요 — 아래에서 환율을 넣어주세요`);
      sum.push(...[...errors, ...warn].map((w) => ["주의", "", w]));
      if (missingMonths.length)
        sum.push([
          "주의",
          "",
          `N26 거래가 0건인 달은 ${missingMonths.map((m) => m + "월").join(", ")}이에요. 명세서 조회 기간을 확인해 주세요.`,
        ]);
      sum.push(...bankIssues.concat(extraOverlaps).map(([date, text]) => ["주의", "", date + " · " + text]));
      return { sum, inc, biz, chk, per, uploadable, incC, confirmedC, pdC, pending, pendingC, allowanceNotes };
    }

    return { totals, manualReason, supplierRegion, vatLabel, approvalCheck, desc };
  };
}

;
/* annual/export.js */
// 엑셀 시트·장부용 CSV 구성, 다운로드와 내보낸 항목 표시.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createAnnualExport = function ({
    $,
    FC,
    A,
    resultsCurrent,
    session,
    FLAT,
    HO_MAX,
    HO_RATE,
    reportHeaders,
    supplierRegion,
    vatLabel,
    approvalCheck,
    desc,
  }) {
    const { dn, plain, xlsx, toCSV } = window.FieldCalFiles;
    // Keep a mark only for the contents actually exported, even after a card reclassification.
    const downloadedCSVs = new Set();
    const sortedCSV = (items) => toCSV(["Date", "Description", "Amount"], items);
    const csvMark = (category, content) => category + "\n" + content;
    function exportRows({
      year,
      sum,
      inc,
      biz,
      pd,
      compared,
      ho,
      chk,
      per,
      lodge,
      rec,
      inputAudit,
      uploadable,
      fresh,
    }) {
      const H = [
          "날짜",
          "출처",
          "금액(EUR)",
          "상대·가맹점",
          "내용",
          "원통화",
          "원금액",
          "분류",
          "Sorted 분류",
          "Sorted에",
          "메모",
          "판정",
          "판정 근거",
          "교통수단",
          "최초 판정",
          "직접 대조",
        ],
        T = (ts) =>
          ts.map((t) => [
            t.when,
            t.source,
            t.c / 100,
            t.party,
            t.text,
            t.cur,
            t.cur !== "EUR" && t.orig != null ? t.orig : "",
            t.label,
            t.sorted,
            t.inSorted,
            [t.note, t.fxInfo].filter(Boolean).join(" · "),
            t.stage || "",
            t.matchReason || "",
            t.transport || "",
            t.initialStage || "",
            t.auditState || "",
          ]);
      const expenseHeaders = [...H, "청구서일", "공급자 지역", "부가세율", "영수증", "Sorted 승인 시 확인"];
      const expenseRows = (ts) =>
        T(ts).map((row, i) => {
          const t = ts[i],
            m = t.memoRef || {};
          return [
            ...row,
            m.invoiceDate || "",
            supplierRegion(m),
            vatLabel(m),
            m.receipt || "미확인",
            approvalCheck(t),
          ];
        });
      const sheets = [
        ["요약", ["항목", "금액(EUR)", "설명"], sum],
        ["수입", H, T(inc)],
        [
          "업무비용",
          [...expenseHeaders, "확정여부"],
          expenseRows(biz).map((row, i) => [...row, biz[i].confirmed ? "확정" : "자동 추천"]),
        ],
        [
          "일당",
          [
            "날짜",
            "나라",
            "BMF 표기",
            "코드",
            "현장",
            "고객",
            "구분",
            "기본",
            "식사차감",
            "금액",
            "제외사유",
            "일당표 출처",
            "Sorted에",
            "Sorted 금액(EUR)",
          ],
          pd.map((r) => [
            r.d,
            r.name,
            r.bmf,
            r.code,
            r.site,
            r.client,
            r.typ,
            r.base / 100,
            r.cut / 100,
            r.amt / 100,
            r.why,
            r.src,
            compared ? r.sortedStatus : "대조 안 함",
            r.sortedAmount ?? "",
          ]),
        ],
        [
          "재택",
          ["날짜", "요일", "금액"],
          ho.map((d, i) => [
            d,
            "일월화수목금토"[new Date(dn(d) * 864e5).getUTCDay()],
            i < HO_MAX ? HO_RATE / 100 : 0,
          ]),
        ],
        ["확인필요", expenseHeaders, expenseRows(chk)],
        ["개인·이동", H, T(per)],
        [
          "출장숙소",
          ["시작", "끝", "박", "나라", "현장", "숙소", "연결한 숙박 결제(EUR)", "판단", "결제 근거"],
          lodge,
        ],
      ];
      if (compared) sheets.push(["Sorted대조", reportHeaders, rec]);
      if (inputAudit.length) sheets.push(["통장 입력 점검", ["파일", "CSV 행", "구분", "내용"], inputAudit]);
      const groups = {};
      for (const t of uploadable) {
        if (!t.confirmed) continue;
        (groups[t.sorted] ||= []).push([
          t.memoRef?.invoiceDate || t.when,
          (t.c > 0 ? "환불 · " : "") + desc(t),
          plain(-t.c),
        ]);
      }
      const de = {
        "당일(8시간 넘음)": "eintägig >8h",
        출발일: "Anreisetag",
        도착일: "Abreisetag",
        "24시간": "24h",
      };
      const pdRows = [];
      for (const r of pd.filter((r) => r.amt > 0)) {
        const description = `Verpflegungspauschale ${year} ${r.bmf} (${de[r.typ]}, ${r.cut ? "Mahlzeiten gestellt, gekürzt" : "keine Mahlzeiten gestellt"})`;
        pdRows.push([r.d, plain(r.amt), r.code.split("-")[0], r.bmf, description]);
        if (!r.historyHold && (fresh || r.sortedStatus === "달력에만 있음"))
          (groups[FLAT] ||= []).push([r.d, description, plain(r.amt)]);
      }
      return { sheets, groups, pdRows };
    }
    async function save(name, data) {
      try {
        $("aMsg").textContent = await FC.downloadFile(name, data);
      } catch (error) {
        $("aMsg").textContent =
          error?.code === "declined" || error?.name === "AbortError"
            ? "저장을 취소했어요"
            : "파일을 저장하지 못했어요. 브라우저 다운로드 권한을 확인해 주세요.";
        return false;
      }
      // A browser download request isn't proof the file has been written. Keep the actual message.
      if (FC.ui.active === "year") {
        FC.toast($("aMsg").textContent);
        const toast = $("toast");
        toast.insertAdjacentHTML(
          "afterbegin",
          '<svg class="file-confirm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM14 2v6h5"/><path class="motion-check" d="m8 14 2.5 2.5L16 11"/></svg>',
        );
        FC.ui.motion.saved(toast);
      }
      return true;
    }
    $("aXlsx").onclick = () => resultsCurrent() && save(`${A.out.year}_연간정리.xlsx`, xlsx(A.out.sheets));
    $("aPd").onclick = () => resultsCurrent() && save(`일당_전체계산_검토용_${A.out.year}.csv`, A.out.pdCSV);
    $("aCats").onclick = async (e) => {
      const button = e.target.closest("button[data-g]");
      if (!button || button.disabled || !resultsCurrent()) return;
      const category = button.dataset.g,
        content = sortedCSV(A.out.groups[category]),
        current = session.revision;
      button.disabled = true;
      try {
        if (
          !(await save(`Sorted에_올릴_${category.replace(/ /g, "_")}.csv`, content)) ||
          session.revision !== current
        )
          return;
        downloadedCSVs.add(csvMark(category, content));
        const active = A.out?.groups[category];
        if (active && sortedCSV(active) === content) {
          const visible = $("aCats").querySelector(`button[data-g="${CSS.escape(category)}"]`);
          if (visible) {
            visible.classList.add("is-done");
            visible.querySelector("[data-received]").hidden = false;
          }
        }
      } finally {
        button.disabled = false;
      }
    };

    return { exportRows, downloadedCSVs, sortedCSV, csvMark };
  };
}

;
/* annual/review.js */
// 추천 확정, 카드 분류와 되돌리기.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createAnnualReview = function ({
    repeatKey,
    $,
    A,
    esc,
    refreshInputs,
    invalidate,
    session,
    calculate,
    FC,
    eur,
    jump,
  }) {
    const { nativeMoney } = window.FieldCalFiles;
    /* ── 확인필요 카드 넘기기: 오른쪽 = 업무(입금은 매출) · 왼쪽 = 개인 · 위 = 나중에 ──
   같은 가맹점은 한 장으로 묶고, 결정은 목록 버튼과 같은 방식(원거래키 결제 메모)으로 저장해요. */
    const modeToggle = () =>
      `<span class="mode" role="group" aria-label="보기 방식"><button type="button" data-mode="deck" aria-pressed="${A.reviewMode !== "list"}">카드</button><button type="button" data-mode="list" aria-pressed="${A.reviewMode === "list"}">목록</button></span>`;
    function categoryHint(t) {
      const type = reviewType(t);
      if (type === "tax") return "부가세 납부";
      return reviewCategories(type).includes(t.suggested) ? t.suggested : "";
    }
    const CHOICE = {
      out: { right: ["업무", "업무"], left: ["개인", "개인"], extra: [["이동", "본인 이체"]] },
      in: {
        right: ["수입", "매출"],
        left: ["개인", "개인 입금"],
        extra: [
          ["기타수입", "기타 사업수입"],
          ["환불", "돌려받은 돈"],
          ["이동", "본인 이체"],
        ],
      },
      tax: { right: ["업무", "부가세"], left: ["개인", "소득세·기타"], extra: [] },
    };
    function cardChoice(c) {
      if (!c.ts[0].refundHint) return CHOICE[c.type];
      return {
        right: ["환불", "환불"], left: CHOICE.in.left,
        extra: [["수입", "매출"], ...CHOICE.in.extra.filter(([k]) => k !== "환불")],
      };
    }
    function reviewType(t) {
      if (t.c < 0 && /세무서/.test(t.label)) return "tax";
      return t.c > 0 ? "in" : "out";
    }
    function reviewCategories(type) {
      return Object.keys(A.rules["아빠_분류_Sorted"]).filter(
        (k) => A.rules["아빠_분류_Sorted"][k] && (k !== "부가세 납부" || type === "tax"),
      );
    }
    const D = {
      cards: [],
      states: new Map(),
      next: 0,
      hist: [],
      later: 0,
      busy: false,
      checked: new Set(),
      bulkCat: "",
      held: new Set(),
      repeat: new Set(),
    };
    function reviewLabel(t) {
      const subject = t.label === "본인 이체·매출 표시 겹침" ? "내 계좌끼리 이체인지 매출인지 확인" : t.label;
      return (t.stage === "충돌" ? "충돌 · " : t.stage === "추천" ? "추천 · " : "") + subject;
    }
    function manualReviewActions(t) {
      const file = t.memoRef.method === "Wise" ? "aWise" : "aN26";
      return `<button type="button" class="btn small tint" data-open-pay="${esc(t.memoRef.id)}">이 지출 확인</button>
    <button type="button" class="btn small" data-open-file="${file}">통장 파일 불러오기</button>`;
    }
    function resultsCurrent() {
      if (!A.out) return false;
      let message;
      try {
        if (!refreshInputs()) return true;
        message = "기기 기록이나 설정이 바뀌었어요. ‘파일 확인하고 거래 분류 시작’을 다시 눌러 주세요.";
      } catch (error) {
        message = error.message;
      }
      invalidate(true);
      $("aMsg").textContent = message;
      return false;
    }
    // 파일에 쓸 결과와 화면의 합계를 동일한 저장 완료 상태에서 함께 교체해요.
    async function changeReview(change) {
      if (D.busy || !resultsCurrent()) return false;
      const current = session.revision;
      D.busy = true;
      A.out = null;
      $("aChk").inert = true;
      $("aOut").inert = true;
      $("aGo").disabled = true;
      $("aOut").setAttribute("aria-busy", "true");
      $("aMsg").textContent = "분류를 저장하고 결과에 반영하는 중…";
      let failure = "";
      try {
        try {
          await change(current);
        } catch (error) {
          failure = error.message || "분류를 저장하지 못했어요.";
        }
        if (current !== session.revision) return false;
        // 여러 건 중 일부만 저장됐다면 실제 저장된 결제로 큐와 합계를 다시 구성해요.
        await calculate(current, true);
        if (current !== session.revision) return false;
        if (failure) {
          window.FieldUsage.note("review_failed");
          $("aMsg").textContent = failure + " 저장된 거래를 기준으로 다시 표시했어요.";
          FC.toast?.(failure);
        }
        return Boolean(A.out) && !failure;
      } catch (error) {
        if (current === session.revision) {
          invalidate();
          $("aMsg").textContent =
            "최신 결과를 계산하지 못했어요. ‘파일 확인하고 거래 분류 시작’을 다시 눌러 주세요.";
        }
        return false;
      } finally {
        D.busy = false;
        $("aChk").inert = false;
        $("aOut").inert = false;
        $("aGo").disabled = false;
        $("aOut").removeAttribute("aria-busy");
      }
    }
    const normKey = (t) => {
      const name = window.FieldMerchant.identity(t.party || t.text);
      if (!name || /^(PAYPAL|SUMUP|SQUARE|STRIPE|ZETTLE|ADYEN)$/.test(name)) return t.txKey;
      return JSON.stringify([t.source, name, t.cur, t.label, t.stage, Math.sign(t.c)]);
    };
    function showApprovals(pending) {
      const panel = $("aApprove"),
        list = $("aApproveGroups");
      panel.hidden = !pending.length;
      list.replaceChildren();
      const scope = $("repeatScope");
      scope.hidden = true;
      scope.textContent = "";
      if (!pending.length) { D.repeat.clear(); return; }
      const ready = (rows) => rows.filter((t) => !D.held.has(t.txKey));
      const active = ready(pending),
        held = pending.length - active.length;
      $("aApproveTitle").textContent =
        `확인할 추천 비용 ${pending.length}건 · 순액 ${eur(A.out.pendingC)}€${held ? " · 미룬 거래 " + held + "건" : ""}`;
      $("aApproveAll").textContent = active.length
        ? `${held ? "미룬 거래 제외 · " : ""}추천 ${active.length}건 ${held ? "" : "모두 "}확정 · ${eur(active.reduce((n, t) => n - t.c, 0))}€`
        : "모두 미뤄 뒀어요";
      const byCategory = new Map(
        Object.entries(A.rules["아빠_분류_Sorted"]).map(([cat, sorted]) => [sorted, cat]),
      );
      const buckets = new Map();
      for (const t of pending) {
        const key = JSON.stringify([t.single ? t.txKey : normKey(t), t.sorted]);
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(t);
      }
      const groups = [...buckets.values()];
      // A held group does not add a second scope for "all".
      const multipleGroups = groups.filter((group) => group.some((t) => !D.held.has(t.txKey))).length > 1;
      const allowAll = multipleGroups && !active.some((t) => t.single || t.stage === "충돌");
      $("aApproveAll").hidden = !allowAll;
      $("aApproveAll").disabled = !allowAll;
      const positions = new Map(pending.map((t, index) => [t, index]));
      list.innerHTML = groups
        .map((group, i) => {
          const first = group[0],
            name = first.party || first.text || "이름 없는 거래";
          const cat = byCategory.get(first.sorted) || first.sorted,
            net = group.reduce((n, t) => n - t.c, 0);
          const reasons = [...new Set(group.map((t) => t.matchReason || t.label))].join(" / ");
          const eligible = ready(group),
            count = eligible.length;
          const confirmText =
            count +
            "건 확정" +
            (multipleGroups ? "" : " · " + eur(eligible.reduce((n, t) => n - t.c, 0)) + "€");
          const dates = group
            .map(
              (
                t,
                j,
              ) => `<div class="approve-entry" data-approve-row="${j}" data-pending-index="${positions.get(t)}">
      <span><b>${esc(t.when)}</b> · ${t.c > 0 ? "환불 " : ""}${esc(eur(Math.abs(t.c)))}€
      <small>${esc([t.party, t.text].filter(Boolean).join(" · "))}${D.held.has(t.txKey) ? " · 미뤄 둠" : ""}</small></span>
      ${group.length > 1 ? `<button class="btn small" data-row-hold type="button">${D.held.has(t.txKey) ? "다시 포함" : "나중에 결정"}</button>` : ""}
      ${group.length === 1 || (count === 1 && eligible[0] === t) ? "" : `<button class="btn small" data-row-private type="button">${t.c > 0 ? "개인 입금으로" : "개인 지출로"} 저장</button>`}</div>`,
            )
            .join("");
          return `<div data-approve-group="${i}"><div class="approve-info"><strong>${esc(name)}</strong><span class="pill blue">${esc(cat)}</span></div>
      <p class="approve-meta">${group.length}건 · 순액 ${esc(eur(net))}€ · ${esc(reasons)}</p>
      ${count === 1 && eligible[0].canRemember && repeatKey(eligible[0]).length <= 1024 ?
        '<label class="repeat-choice"><input type="checkbox" data-repeat="' + positions.get(eligible[0]) + '">다음에도 이 가게의 계좌·적요·통화·금액이 모두 같으면 업무로 자동 확정</label>' : ""}
      ${count !== group.length ? `<p class="approve-meta">미룬 ${group.length - count}건은 묶음 처리에서 빠져요.</p>` : ""}
      <div class="approve-actions" ${count || group.length === 1 ? "" : "hidden"}>
      ${count ? `<button class="btn small ${multipleGroups ? "tint" : "main"}" type="button" data-group-action="confirm">${confirmText}</button><button class="btn small" type="button" data-group-action="personal">${count}건 개인으로 저장</button>` : ""}
      ${group.length === 1 ? `<button class="btn small" data-row-hold type="button">${count ? "나중에 결정" : "다시 포함"}</button>` : ""}</div>
      <details ${count !== group.length ? "open" : ""}><summary>거래별로 보기</summary>${dates}</details></div>`;
        })
        .join("");
      // 약속한 범위는 거래별로만 유지하고, 미룬 건이나 개인 거래에는 적용하지 않아요.
      const inputs = [...list.querySelectorAll("[data-repeat]")];
      const rowFor = (el) => pending[Number(el.dataset.repeat)];
      function updateScope() {
        const selected = inputs.filter((el) => el.checked).map(rowFor);
        D.repeat = new Set(selected.map((t) => t.txKey));
        scope.textContent = selected.length
          ? "다음에도 자동 확정할 곳 · " + selected.map((t) => t.party || t.text).join(", ")
          : "";
        scope.hidden = !selected.length;
      }
      for (const input of inputs) {
        input.checked = D.repeat.has(rowFor(input).txKey);
        input.onchange = updateScope;
      }
      updateScope();
      panel.onclick = async (e) => {
        const button = e.target.closest("button");
        if (!button || button.disabled || D.busy || A.out?.pending !== pending) return;
        let selected = active,
          personal = false;
        if (button.id !== "aApproveAll") {
          const i = Number(button.closest("[data-approve-group]").dataset.approveGroup),
            group = groups[i];
          const row = button.closest("[data-approve-row]");
          if (button.hasAttribute("data-row-hold")) {
            const j = Number(row?.dataset.approveRow || 0),
              key = group[j].txKey;
            if (D.held.has(key)) D.held.delete(key);
            else D.held.add(key);
            session.guide.toggleHeld(group[j], D.held.has(key));
            showApprovals(pending);
            const updated = list.querySelector(`[data-approve-group="${i}"] [data-approve-row="${j}"]`);
            if (group.length > 1) updated.closest("details").open = true;
            const parent = group.length === 1 ? updated.closest("[data-approve-group]") : updated;
            parent.querySelector("[data-row-hold]").focus({ preventScroll: true });
            return;
          }
          selected = row ? [group[Number(row.dataset.approveRow)]] : ready(group);
          personal = Boolean(row) || button.dataset.groupAction === "personal";
        }
        if (!selected.length) return;
        updateScope();
        const remember = new Set(selected.filter((t) => !personal && t.canRemember && D.repeat.has(t.txKey)));

        const saved = await changeReview(async (current) => {
          const memos = selected.map((t) => {
            const cat = personal ? "개인" : byCategory.get(t.sorted);
            if (!cat) throw new Error("추천 분류를 찾지 못했어요. 분류 규칙을 확인해 주세요.");
            const memo = reviewMemo(t, null, personal ? "개인" : t.c > 0 ? "환불" : "업무", cat);
            if (remember.has(t)) {
              memo.repeatKey = repeatKey(t);
              const now = new Date(memo.saved);
              memo.repeatAfter = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0,10);
            }
            return memo;
          });
          await FC.saveReviewPays(memos, () => current === session.revision);
          session.batch = memos;
          $("undoBatch").textContent = "방금 분류한 " + memos.length + "건 되돌리기";
        });
        if (saved) jump("undoBatch");
        if (saved) {
          const info = remember.size ? " · 다음 자동 확정 " + remember.size + "곳" : "";
          $("undoBatch").textContent = selected.length + "건 " + (personal ? "개인 분류" : "확정") + info + " · 되돌리기";
          window.FieldUsage?.note(personal ? "suggestion_private" : "suggestion_saved");
        }
      };
    }
    function reviewMemo(t, existing, biz, cat) {
      if ((biz === "업무" || biz === "환불") && !cat) throw Error("비용 항목을 골라 주세요.");
      const saved = new Date().toISOString();
      if (existing) return { ...existing, biz, cat, saved };
      const { currency, amount } = nativeMoney(t);
      return {
        id: FC.uid(),
        txKey: t.txKey,
        signedAmount: amount,
        date: t.when,
        amount: Math.abs(amount),
        currency,
        merchant: t.party || t.text,
        originStage: t.initialStage || t.stage,
        ...(cat === "교통" && t.transport ? { transport: t.transport } : {}),
        biz,
        cat,
        method: t.source,
        memo: "연말 정리에서 표시",
        saved,
      };
    }
    // 재계산으로 새로 읽은 거래만 보여줘요. 카드의 선택·순서와 취소 기록은 같은 정리 세션에서 유지해요.
    function syncDeck(chk) {
      const groups = new Map();
      D.skipped = 0;
      D.later = 0;
      D.remaining = chk.length;
      D.total = Math.max(D.total || 0, D.remaining);
      D.bank = chk.filter((t) => t.bankCandidates);
      for (const t of chk) {
        if (!t.txKey || !t.c || t.memoConflict || t.linkPending) {
          D.skipped++;
          continue;
        }
        const key = reviewType(t) + "|" + (t.single || t.stage === "충돌" ? t.txKey : normKey(t) || t.txKey);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(t);
      }
      const total = (ts) => Math.abs(ts.reduce((sum, t) => sum + t.c, 0));
      const cards = [];
      for (const [key, ts] of [...groups].sort((a, b) => total(b[1]) - total(a[1]))) {
        const t = ts[0],
          type = reviewType(t);
        if (!D.states.has(key)) {
          const hint = categoryHint(t);
          const cat = ts.every((row) => categoryHint(row) === hint) ? hint : "";
          D.states.set(key, { cat, order: D.next++, excluded: new Set(), later: false, parked: false });
        }
        const state = D.states.get(key);
        if (state.later) D.later += ts.length;
        if (!state.parked) cards.push({ key, ts, type, state });
      }
      D.cards = cards.sort((a, b) => a.state.order - b.state.order);
    }
    function cardHTML(c, top) {
      const t = c.ts[0],
        sum = c.ts.reduce((x, y) => x + y.c, 0),
        n = c.ts.length,
        ch = cardChoice(c);
      const cats = reviewCategories(c.type);
      const mixed = new Set(c.ts.map((x) => x.party || x.text)).size > 1;
      const selectable = n > 1 || c.state.excluded.has(t.txKey);
      const rows = c.ts
        .map(
          (x, i) =>
            `<li><span>${selectable ? '<label><input type="checkbox" data-entry="' + i + '" checked> ' + esc(x.party || x.text) + "</label> " : ""}${esc(x.when.slice(5).replace("-", "/"))} · ${esc(x.source)}</span><span class="amt${x.c > 0 ? " pos" : ""}">${x.c > 0 ? "+" : ""}${esc(eur(x.c))}€${x.cur !== "EUR" && x.orig != null ? ` <small>(${esc(Math.abs(x.orig))} ${esc(x.cur)})</small>` : ""}</span></li>`,
        )
        .join("");
      const chips =
        c.type === "tax"
          ? ""
          : `<div class="chips" role="radiogroup" aria-label="${c.type === "in" ? "돌려받은 비용" : "일하면서 쓴 비용"}">${cats.map((k) => `<button type="button" class="chip" data-cat="${esc(k)}" aria-pressed="${k === c.state.cat}">${esc(FC.ui.category(k))}</button>`).join("")}</div>`;
      return `<article class="sw${top ? " top" : ""}" ${top ? `tabindex="0" aria-label="${esc(t.party || t.text)} 카드. 오른쪽은 ${ch.right[1]}, 왼쪽은 ${ch.left[1]}"` : 'aria-hidden="true"'}>
    <div class="stamp yes">${ch.right[1]}</div><div class="stamp no">${ch.left[1]}</div>
    <p class="who">${mixed ? "여러 가맹점 · 이름 확인" : esc(t.party || t.text || "(이름 없음)")}</p>
    <p class="big${sum > 0 ? " pos" : ""}">${sum > 0 ? "+" : ""}${esc(eur(sum))}€${n > 1 ? ` <small>${n}건</small>` : ""}</p>
    <p class="why">${esc(reviewLabel(t))}${t.note ? " · " + esc(t.note) : ""}</p>
    ${selectable ? `<details class="allEntries" ${mixed || c.state.excluded.size ? "open" : ""}><summary>거래별로 선택 · ${n}건</summary><ul class="dates">${rows}</ul></details>` : `<p class="single-date">${esc(t.when.slice(5).replace("-","/"))} · ${esc(t.source)}${t.cur!=="EUR" && t.orig!=null?" · "+esc(Math.abs(t.orig)+" "+t.cur):""}</p>`}${c.type === "in" ? `<details class="refundCats"><summary>어떤 비용을 돌려받았나요?</summary>${chips}</details>` : chips}</article>`;
    }
    function deckResult() {
      const bank = D.bank.length,
        other = D.skipped - bank;
      const title = D.later
        ? `미뤄 둔 거래 ${D.later}건이 남았어요`
        : bank
          ? `통장 내역과 비교할 지출 ${bank}건이 있어요`
          : other
            ? `목록에서 확인할 거래 ${other}건이 있어요`
            : "분류할 거래가 더 없어요";
      const text = [];
      if (D.later && bank) text.push("통장과 비교할 지출 " + bank + "건도 있어요.");
      if ((D.later || bank) && other) text.push("목록에서 확인할 거래 " + other + "건도 있어요.");
      if (bank) {
        text.push("통장과 겹칠 수 있는 지출은 합계와 파일에서 빠져 있어요.");
        if (bank === 1) text.push(D.bank[0].when + " · " + D.bank[0].memoRef.merchant);
      }
      return `<div class="fin"><b>${title}</b>${text.length ? `<span class="note">${esc(text.join(" "))}</span>` : ""}
    ${bank === 1 ? `<div class="row">${manualReviewActions(D.bank[0])}</div>` : ""}
    <button class="btn main" type="button" data-x="recalc"></button></div>`;
    }
    function reviewProgress() {
      if (!D.total) return "";
      const done=D.total-D.remaining;
      return `<div class="review-progress"><progress aria-label="이번 분류에서 처리한 거래" value="${done}" max="${D.total}"></progress><small>${done} / ${D.total}건 처리</small></div>`;
    }
    function drawDeck() {
      const box = $("aChk"),
        c = D.cards[0],
        nx = D.cards[1],
        ch = c ? cardChoice(c) : CHOICE.out,
        left = D.cards.length;
      if (!left && !D.skipped && !D.later && !D.hist.length) {
        box.innerHTML = "";
        return;
      }
      box.innerHTML = `<div class="deckcard"><div class="chk-bar"><h3 class="month"><span>확인할 거래</span></h3>${modeToggle()}</div>
    ${reviewProgress()}
    <p class="count">남은 거래 ${D.remaining}건${left && left!==D.remaining ? " · 카드 "+left+"장" : ""}${left && D.later ? " · 미룸 "+D.later+"건" : ""}${left && D.skipped ? " · 목록 확인 "+D.skipped+"건" : ""}</p>
    <div class="deck" id="deck">${c ? (nx ? cardHTML(nx, false) : "") + cardHTML(c, true) : deckResult()}</div>
    ${c ? `<p class="chosen" role="status"></p>` : ""}
    ${
      c
        ? `<div class="row deckbtns"><button class="btn" type="button" data-d="left">← ${esc(ch.left[1])}</button><button class="btn" type="button" data-d="up" >나중에</button><button class="btn" type="button" data-d="right">${esc(ch.right[1])} →</button></div>
    ${ch.extra.length ? `<div class="extra">${ch.extra.map(([v, name]) => `<button class="btn small" type="button" data-x="pick" data-v="${v}">${v === "이동" ? "내 계좌끼리 이체" : esc(name)}</button>`).join("")}</div>` : ""}`
        : ""
    }
    <div class="row"><button class="btn small" type="button" data-x="undo" ${D.hist.length ? "" : "disabled"}>↶ 되돌리기</button></div></div>`;
      const top = box.querySelector(".sw.top");
      if (top) dragCard(top);
      if (top) {
        for (const input of top.querySelectorAll("[data-entry]")) {
          input.checked = !c.state.excluded.has(c.ts[input.dataset.entry].txKey);
        }
        const refresh = () => {
          // 목록에서 분류해 잠시 빠진 거래도 되돌리면 이전 체크 상태로 돌아와요.
          const excluded = new Set(c.state.excluded);
          for (const input of top.querySelectorAll("[data-entry]")) {
            const key = c.ts[input.dataset.entry].txKey;
            if (input.checked) excluded.delete(key);
            else excluded.add(key);
          }
          c.state.excluded = excluded;
          const chosen = c.ts.filter((t) => !excluded.has(t.txKey)),
            count = chosen.length;
          const all = count === c.ts.length,
            multiple = c.ts.length > 1;
          const target = multiple ? (all ? count + "건 모두 " : "선택한 " + count + "건 ") : "";
          const total = eur(Math.abs(chosen.reduce((sum, t) => sum + t.c, 0)));
          box.querySelector(".chosen").textContent = !count
            ? "거래별로 선택에서 처리할 거래를 골라 주세요."
            : (multiple ? count + "건 선택 · " + total + "€" : "") +
              (c.type === "out" ? (multiple ? " · " : "") +
                (c.state.cat ? "업무비 · " + FC.ui.category(c.state.cat) : "업무에 썼다면 비용 항목을 골라 주세요.") : "");
          for (const dir of ["left", "right"]) {
            const b = box.querySelector('[data-d="' + dir + '"]');
            const action = c.type === "out" ? (dir === "left" ? "개인 지출로" : "업무비로") : ch[dir][1];
            const choice=dir==="right" && c.type==="out" && c.state.cat ? FC.ui.category(c.state.cat)+" 확정" : action;
            b.textContent = multiple ? target + action : dir === "left" ? "← " + action : choice + " →";
            b.disabled = !count;
          }
          for (const b of box.querySelectorAll("[data-x=pick]")) b.disabled = !count;
        };
        top.onchange = refresh;
        refresh();
        top.querySelectorAll(".chip").forEach(
          (b) =>
            (b.onclick = (e) => {
              e.stopPropagation();
              c.state.cat = b.dataset.cat;
              top.querySelectorAll(".chip").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
              refresh();
            }),
        );
      }
      box.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => decide(b.dataset.d)));
      box
        .querySelectorAll("[data-x=pick]")
        .forEach(
          (b) => (b.onclick = () => decide("pick", b.dataset.v, ch.extra.find((x) => x[0] === b.dataset.v)[1])),
        );
      box.querySelectorAll("[data-x=undo]").forEach((b) => (b.onclick = undo));
      for (const b of box.querySelectorAll("[data-x=recalc]")) {
        const n = A.out.pending.length;
        b.textContent = D.remaining
          ? "목록에서 " + D.remaining + "건 확인"
          : n
            ? "추천 " + n + "건 확인하기"
            : "검토 결과 보기";
        b.onclick = () => {
          if (D.remaining) {
            A.chkQuery = "";
            box.querySelector('[data-mode="list"]').click();
          } else jump(n ? "aApprove" : "aOut");
        };
      }
    }
    function dragCard(el) {
      let x0 = 0,
        y0 = 0,
        dx = 0,
        dy = 0,
        on = false;
      el.addEventListener("pointerdown", (e) => {
        if (e.target.closest("button,details,label,input")) return;
        const dl = e.target.closest(".dates");
        if (dl && dl.scrollHeight > dl.clientHeight) return;
        on = true;
        x0 = e.clientX;
        y0 = e.clientY;
        el.setPointerCapture?.(e.pointerId);
        el.style.transition = "none";
      });
      el.addEventListener("pointermove", (e) => {
        if (!on) return;
        dx = e.clientX - x0;
        dy = Math.min(0, e.clientY - y0);
        if (!FC.ui.motionOff())
          el.style.transform = `translate(${Math.tanh(dx / 150) * 56}px,${Math.tanh(dy / 150) * 46}px) rotate(${Math.tanh(dx / 130) * 2}deg)`;
        el.querySelector(".yes").style.opacity = Math.max(0, Math.min(1, dx / 110));
        el.querySelector(".no").style.opacity = Math.max(0, Math.min(1, -dx / 110));
      });
      const end = (e) => {
        if (!on) return;
        on = false;
        el.style.transition = "";
        if (e.type === "pointercancel") dx = dy = 0;
        if (dx > 100) decide("right");
        else if (dx < -100) decide("left");
        else if (dy < -110 && Math.abs(dx) < 80) decide("up");
        else {
          el.style.transform = "";
          el.querySelector(".yes").style.opacity = 0;
          el.querySelector(".no").style.opacity = 0;
        }
        dx = dy = 0;
      };
      el.addEventListener("pointerup", end);
      el.addEventListener("pointercancel", end);
    }
    async function decide(dir, value, label) {
      if (D.busy || !A.out || !D.cards.length) return;
      const c = D.cards[0],
        ch = cardChoice(c),
        el = document.querySelector("#deck .sw.top");
      if (!el) return;
      const decision = dir === "pick" ? value : ch[dir]?.[0];
      el.style.transform = "";
      el.querySelector(".yes").style.opacity = el.querySelector(".no").style.opacity = "";
      if ((value === "환불" || (dir === "right" && ch.right[0] === "환불")) && !el.querySelector(".refundCats").open) {
        el.querySelector(".refundCats").open = true;
        el.querySelector(".chip")?.focus();
        return;
      }
      if (["업무", "환불"].includes(decision) && !c.state.cat) {
        $("aChk").querySelector(".chosen").textContent = "비용 항목을 먼저 골라 주세요.";
        el.querySelector(".chip")?.focus();
        window.FieldUsage?.note("category_needed");
        return;
      }
      const subset = c.ts.filter((t) => !c.state.excluded.has(t.txKey));
      if (!subset.length && dir !== "up") {
        el.style.transform = "";
        return;
      }
      const move =
        dir === "pick" ? (["수입", "기타수입", "업무", "환불"].includes(value) ? "right" : "left") : dir;
      if (!FC.ui.motionOff()) {
        el.style.transform = `translate(${move === "right" ? "56px" : move === "left" ? "-56px" : "0"},${move === "up" ? "-46px" : "0"})`;
        el.style.opacity = "0";
        const st = el.querySelector(move === "left" ? ".no" : ".yes");
        if (move !== "up" && st) {
          if (dir === "pick" && label) st.textContent = value === "이동" ? "내 계좌끼리 이체" : label;
          st.style.opacity = 1;
        }
      }
      const done = [],
        before = { ...c.state };
      const updated = await changeReview(async (current) => {
        if (dir === "up") {
          c.state.parked = c.state.later || D.cards.length === 1;
          c.state.later = true;
          c.state.order = D.next++;
          D.hist.push({ key: c.key, before, done, move });
        } else {
          const [biz, name] = dir === "pick" ? [value, label] : ch[dir];
          for (const t of subset) {
            if (current !== session.revision) return;
            const previous = FC.pays.find((m) => m.txKey === t.txKey);
            const memo = reviewMemo(t, previous, biz, biz === "업무" || biz === "환불" ? c.state.cat : name);
            await FC.addPay(memo, { keepAnnual: true, expected: previous, expectNew: !previous });
            if (current !== session.revision) return;
            if (!done.length) D.hist.push({ key: c.key, before, done, move });
            done.push({ memo, previous });
          }
          c.state.excluded = new Set();
          c.state.later = false;
        }
        FC.vibrateStep();
      });
      if (!updated) return;
      window.FieldUsage.note(dir === "up" ? "review_skip" : "card_saved");
      if (!D.cards.length && !D.remaining) FC.toast?.("거래 분류를 마쳤어요.");
      const nextCard = document.querySelector("#deck .sw.top");
      nextCard?.focus({ preventScroll: true });
      FC.ui.motion.enter(nextCard);
    }
    async function undo() {
      const h = D.hist.at(-1);
      if (!h) return;
      return changeReview(async (current) => {
        // 일부만 되돌린 뒤 저장이 실패해도 다음 시도는 남은 거래부터 시작해요.
        while (h.done.length) {
          const { memo, previous } = h.done.at(-1);
          if (previous) await FC.addPay(previous, { keepAnnual: true, expected: memo });
          else await FC.delPay(memo.id, { keepAnnual: true, quiet: true, expected: memo });
          if (current !== session.revision) return;
          h.done.pop();
        }
        if (h.key) D.states.set(h.key, h.before);
        D.hist.pop();
        window.FieldUsage.note("review_undo");
      });
    }
    document.addEventListener("keydown", (e) => {
      if (
        $("tab-year").hidden ||
        A.reviewMode === "list" ||
        (!D.cards.length && !D.hist.length) ||
        /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) ||
        e.target.isContentEditable ||
        (!e.target.closest("#aChk") && e.target !== document.body)
      )
        return;
      const k = { ArrowRight: "right", ArrowLeft: "left", ArrowUp: "up" }[e.key];
      if (k) {
        e.preventDefault();
        if (e.repeat) return;
        decide(k);
      } else if (e.key === "z" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        undo();
      }
    });

    return {
      changeReview,
      D,
      resultsCurrent,
      manualReviewActions,
      reviewCategories,
      reviewType,
      reviewLabel,
      categoryHint,
      undo,
      modeToggle,
      syncDeck,
      reviewProgress,
      drawDeck,
      reviewMemo,
      showApprovals,
    };
  };
}

;
/* annual/summary.js */
// 연말 정리 화면, 목록 분류, 검토 및 출력 전 안내.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.createAnnualSummary = function ({
    $,
    FC,
    A,
    manualReason,
    esc,
    run,
    markStep,
    focusFile,
    jump,
    session,
    FLAT,
    readiness,
    approvalCheck,
    review,
    exports,
    eur,
  }) {
    const { cents, num } = window.FieldCalFiles;
    const { downloadedCSVs, csvMark, sortedCSV } = exports;
    const {
      resultsCurrent,
      manualReviewActions,
      reviewCategories,
      reviewType,
      reviewLabel,
      categoryHint,
      undo,
      D,
      modeToggle,
      syncDeck,
      reviewProgress,
      drawDeck,
      reviewMemo,
      changeReview,
      showApprovals,
    } = review;
    function costSources(rows, travel, home) {
      // Linked notes already belong to one bank row. Only standalone notes form a second source.
      const totals = new Map();
      for (const t of rows) {
        if (t.kind !== "업무" || !t.confirmed || manualReason(t)) continue;
        const source = t.source === "결제 메모" ? "직접 적은" : t.source;
        if (!totals.has(source)) totals.set(source, { paid: 0, refund: 0 });
        const value = totals.get(source);
        if (t.c > 0) value.refund += t.c;
        else value.paid -= t.c;
      }
      const lines = [...totals].map(
        ([source, { paid, refund }]) =>
          `${esc(source)} 지출 ${eur(paid)}€` +
          (refund ? ` − 환불 ${eur(refund)}€ = ${eur(paid - refund)}€` : ""),
      );
      if (travel || home) lines.push(`출장 일당 ${eur(travel)}€ · 재택 일당 ${eur(home)}€`);
      return lines.length ? `<p class="note" id="aCostSources">${lines.join("<br>")}</p>` : "";
    }
    function decisionSummary(info) {
      const { first, auto, reviewed, unverified, corrections } = info;
      const count = Object.values(first).reduce((a, b) => a + b, 0);
      if (!count) return "";
      const types = ["추천", "확인 필요", "충돌", "직접 기록", "직접 확인"]
        .filter((s) => first[s]).map((s) => s + " " + first[s] + "건").join(" · ");
      const check = auto.length ? `<p>직접 대조 ${reviewed}건 · 수정 ${corrections}건 · 미확인 ${unverified}건</p>
        <p class="note">영수증이나 입금 내역과 직접 비교한 뒤 표시해 주세요. 미확인 거래는 맞은 건으로 세지 않아요.</p>` : "";
      return `<details id="decisionHistory" class="plain-help">
        <summary>처음 분류한 결과 · 통장 ${count}건 중 자동 확정 ${auto.length}건</summary>
        <p>${types}</p>${check}
        ${info.stored ? "" : '<p class="err">이 기기에 최초 판정을 보관할 수 없어 이번 결과만 표시해요.</p>'}
        ${auto.map((t,i) => `<div class="audit-row" data-audit="${i}">
          <b>${esc(t.when)} · ${esc(t.party || t.text)} · ${esc(eur(t.c))}€</b>
          <p>${esc(t.label)} · ${esc(t.matchReason)} · ${t.auditState}</p>
          ${t.recheck ? '<span>분류할 거래에서 확인해 주세요.</span>' :
            t.autoLink ? '<span>연결이 다르면 직접 적은 지출에서 바꿀 수 있어요.</span>' : ""}
          ${t.stage !== "자동 확정" || !info.stored || t.auditState === "수정" ? "" :
            `<div class="row">${t.auditState === "직접 대조" ? '<button type="button" class="btn small" data-decision="reset">대조 취소</button>'
              : '<button type="button" class="btn small tint" data-decision="correct">분류가 맞아요</button>'}
              ${t.autoLink ? "" : '<button type="button" class="btn small" data-decision="review">다시 분류</button>'}</div>`}
        </div>`).join("")}
      </details>`;
    }
    function show(sum, chk, fxMiss, { errors, warn, missingMonths }, rows, inputAudit, uploadable) {
      const receipts = FC.pays.filter(
        (r) => r.date.startsWith(A.out.year + "-") && ["업무", "환불"].includes(r.biz) && r.photos?.length,
      );
      $("aPhotos").hidden = !receipts.length;
      $("aPhotos").textContent = "업무 영수증 " + window.FieldPhotoStore.count(receipts) + "장 받기";
      $("annualPhotoStatus").hidden = true;
      $("aPhotos").onclick = () => {
        if (resultsCurrent()) FC.exportReceipts(String(A.out.year));
      };
      const g = (k) => sum.find((r) => r[0] === k) || ["", 0, ""];
      const income = g("수입 합계")[1],
        profit = g("예상 이익(확인필요 제외)")[1];
      const travel = cents(g("출장 일당")[1]),
        home = cents(g("재택 일당")[1]);
      const confirmed = cents(g("확정 업무비용(통장·메모, 환불 차감)")[1]) + travel + home;
      const provisional = rows.some((t) => t.kind === "업무" && !t.confirmed && !manualReason(t));
      const stats = [
        ["수입", income, income > 0 ? "stat-pos" : ""],
        [provisional ? "확정 업무비용" : "업무비용", confirmed / 100, ""],
        [provisional ? "확정 비용 반영 이익" : "예상 이익", profit, profit < 0 ? "stat-neg" : ""],
        ["분류할 거래", chk.length + "건", chk.length ? "stat-warn" : ""],
      ];
      const metrics = A.out.summary.empty
        ? FC.ui.notice(
            errors.length ? "error" : "empty",
            errors.length ? "자료를 확인해 주세요" : A.out.year + "년에 정리할 일정이나 거래가 없어요",
            "선택한 연도와 통장 파일의 거래 날짜를 확인해 주세요.",
            '<button type="button" class="btn small tint" data-year-jump="aYear">연도와 파일 확인</button>',
          )
        : '<div class="stat">' +
          stats
            .map(
              ([k, v, tone]) =>
                `<div class="${tone}"><b>${typeof v === "number" ? esc(eur(cents(v))) + "€" : esc(v)}</b><span>${k}</span></div>`,
            )
            .join("") +
          "</div>";
      $("aSum").innerHTML =
        metrics +
        (provisional
          ? `<p class="note" id="aConfirmedCosts">추천 비용은 합계에서 뺐어요.` +
            (A.out.pending.length
              ? `<br>업무비로 확정할 거래 ${A.out.pending.length}건 · ${eur(A.out.pendingC)}€`
              : "") +
            "</p>"
          : "") +
        costSources(rows, travel, home) +
        decisionSummary(A.out.decisions) +
        A.out.allowanceNotes.map((text) => `<p class="note">${esc(text)}</p>`).join("") +
        (errors.length
          ? `<ul class="warn" aria-label="파일과 설정 오류">${errors.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>`
          : "") +
        (missingMonths.length
          ? `<details id="aMissingMonths"><summary>N26 거래가 없는 달이 있어요. 조회 기간을 확인해 주세요.</summary><p>${esc(A.out.year)}년 거래 0건인 달 · ${missingMonths.map((m) => m + "월").join(", ")}</p></details>`
          : "") +
        (warn.length
          ? `<ul class="annual-advice" aria-label="확인할 내용">${warn.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>`
          : "");
      if ($("decisionHistory")) $("decisionHistory").onclick = async (e) => {
        const button = e.target.closest("[data-decision]");
        if (!button || D.busy || !resultsCurrent()) return;
        const index = button.closest("[data-audit]").dataset.audit;
        const t = A.out.decisions.auto[index], mode = button.dataset.decision, year = A.out.year;
        if (!t) return;
        const done = await changeReview(async () => {
          if (!session.decisions.check(year, t, mode))
            throw new Error("처음 분류한 내역이 바뀌었거나 저장 공간이 부족해요.");
        });
        if (!done) return;
        if (mode === "review") {
          const current = A.out.rows.find((row) => row.txKey === t.txKey);
          if (current) window.FieldCalAnnual.openRow(current);
        } else if ($("decisionHistory")) {
          $("decisionHistory").open = true;
          $("decisionHistory").querySelector(`[data-audit="${index}"] button`)?.focus({ preventScroll: true });
        }
      };
      $("aSum")
        .querySelectorAll(".stat b")
        .forEach((el, i) => {
          if (el.textContent.includes("€")) FC.ui.motion.amount("annual" + i, A.out.year, el);
        });
      if (A.out.calendarIssues.length) {
        const items = A.out.calendarIssues
          .map(
            ([date, text]) =>
              `<li><span><b>${esc(date)}</b> · ${esc(text)}</span> <button class="btn small tint" type="button" data-cal-date="${esc(date)}" aria-label="${esc(date)} 달력 열기">달력 열기</button></li>`,
          )
          .join("");
        $("aSum").insertAdjacentHTML(
          "beforeend",
          `<details id="aCalendarAudit"><summary>일정 점검 · 대조 ${A.out.calendarIssues.length}건</summary><ul>${items}</ul></details>`,
        );
        $("aCalendarAudit").onclick = (e) => {
          const button = e.target.closest("button[data-cal-date]");
          if (button) FC.openCalendarDate(button.dataset.calDate);
        };
      }
      if (inputAudit.length) {
        const items = inputAudit
          .map(
            ([file, line, kind, detail]) =>
              `<li><b>${esc(file)} · ${line}행 · ${esc(kind)}</b> ${esc(detail)}</li>`,
          )
          .join("");
        $("aSum").insertAdjacentHTML(
          "beforeend",
          `<details id="aBankAudit"><summary>통장 입력 점검 ${inputAudit.length}건</summary><ul>${items}</ul></details>`,
        );
      }
      const sources = [...new Set(rows.map((t) => t.fxInfo).filter(Boolean))];
      const editable = new Set([...fxMiss].filter((cur) => /^[A-Z]{3}$/.test(cur)));
      for (const t of rows) if (t.fxInfo && Object.hasOwn(A.fx, t.cur)) editable.add(t.cur);
      const legacy = rows.some((t) => t.label === "통화 코드 확인");
      $("aFx").innerHTML =
        (sources.length
          ? `<details><summary>적용한 환율</summary><ul>${sources.map((info) => `<li>${esc(info)}</li>`).join("")}</ul></details>`
          : "") +
        (legacy
          ? `<p>예전 메모에 통화 코드가 빠져 있어요. 지출 기록에서 화폐 단위를 고친 뒤 다시 정리해 주세요.${Number(A.fx["기타"]) > 0 ? ` (기존 기타 환율: ${esc(A.fx["기타"])})` : ""}</p>`
          : "") +
        (editable.size
          ? "<p>Wise 실제 환전율을 먼저 쓰고, 없을 때만 아래 수동 환율을 적용해요. 칸을 비우면 저장된 환율이 지워져요.</p>"
          : "") +
        [...editable]
          .sort()
          .map(
            (c) =>
              `<label>1유로는 몇 ${esc(c)}인가요?<input data-fx="${esc(c)}" inputmode="decimal" value="${esc(A.fx[c] ?? "")}" placeholder="${esc(window.FieldExamples.rate(c))}"></label>`,
          )
          .join("") +
        (editable.size
          ? '<div class="row"><button class="btn tint" type="button" id="aFxGo">환율 넣고 다시 정리</button></div>'
          : "");
      const b = $("aFxGo");
      if (b)
        b.onclick = () => {
          if (!resultsCurrent()) return;
          const rates = { ...A.fx };
          for (const input of $("aFx").querySelectorAll("[data-fx]")) {
            const raw = input.value.trim(),
              cur = input.dataset.fx,
              v = num(raw);
            if (!raw) {
              delete rates[cur];
              continue;
            }
            if (cur === "KRW" && /^[1-9]\d{0,2}[.,]\d{3}$/.test(raw) && String(A.fx[cur]) !== raw) {
              const msg = "원화 환율은 천 단위 기호를 빼고 적어주세요. 예를 들어 1,500원은 1500으로 입력해요.";
              $("aMsg").textContent = msg;
              FC.toast(msg);
              input.focus();
              return;
            }
            if (!Number.isFinite(v) || v <= 0) {
              $("aMsg").textContent = `${cur} 환율은 0보다 큰 수를 입력해 주세요.`;
              input.focus();
              return;
            }
            rates[cur] = v;
          }
          try {
            FC.saveRates(rates);
            run();
          } catch (error) {
            $("aMsg").textContent = error.message;
            FC.toast?.("환율을 저장하지 못했어요");
          }
        };
      const reviewActions = (t) => {
        if (t.memoConflict) return "";
        if (t.linkPending) return '<span class="note">직접 적은 지출에서 통장 거래를 먼저 선택해 주세요.</span>';
        if (t.bankCandidates) {
          const options = t.bankCandidates
            .map(
              (candidate, i) =>
                `<option value="${i}">${i + 1}. ${esc(candidate.when)} · ${esc(candidate.party || candidate.text)} · ${esc(eur(candidate.c))}€${candidate.transport ? " · " + esc(candidate.transport) : ""}${candidate.cur !== "EUR" && candidate.orig != null ? " · " + esc(Math.abs(candidate.orig) + " " + candidate.cur) : ""}${candidate.bankId ? " · 끝 " + esc(candidate.bankId.slice(-4)) : ""}</option>`,
            )
            .join("");
          const link = options
            ? `<label>같은 결제인지 확인 <select data-bank-link><option value="">통장 거래 선택</option>${options}</select></label><button class="btn small tint" type="button" data-link-memo>선택한 거래와 연결</button>`
            : "";
          return `<span class="acts">${link}${manualReviewActions(t)}</span>`;
        }
        if (!t.txKey || !t.c) return "";
        const choices =
          t.c > 0
            ? [
                ["수입", "매출", "tint"],
                ["기타수입", "기타 사업수입", ""],
                ["환불", "돌려받은 돈", ""],
                ["이동", "내 계좌끼리 이체", ""],
                ["개인", "개인 입금", ""],
              ]
            : [
                ["업무", "일하면서 쓴 돈", ""],
                ["개인", "개인 지출", ""],
                ["이동", "내 계좌끼리 이체", ""],
              ];
        const label = t.c > 0 ? "어떤 비용을 돌려받았나요?" : "어떤 비용인가요?";
        if (t.refundHint) {
          choices[0][2] = "";
          const [refund] = choices.splice(2, 1);
          refund[2] = "tint";
          choices.unshift(refund);
        }
        const categories = reviewCategories(reviewType(t));
        return `<span class="acts"><label ${t.c > 0 ? "hidden" : ""}>${label} <select aria-label="${label}"><option value="">비용 항목 선택</option>${categories.map((c) => `<option value="${esc(c)}" ${c === categoryHint(t) ? "selected" : ""}>${esc(FC.ui.category(c))}</option>`).join("")}</select></label>${choices.map(([value, name, cls]) => `<button type="button" class="btn small${cls ? " " + cls : ""}" data-b="${value}">${name}</button>`).join("")}</span>`;
      };
      function listResult() {
        const recent = D.hist.at(-1);
        if (!recent?.list) return "";
        const memo = recent.done[0]?.memo;
        if (!memo) return "";
        const name = memo.biz === "업무" ? FC.ui.category(memo.cat) : memo.biz;
        return `<div class="list-result" role="status"><span>${esc(memo.merchant)} · ${esc(name)} 저장</span><button type="button" class="btn small tint" data-list-undo>되돌리기</button></div>`;
      }
      function expandItem(button,open) {
        const row=button.closest("[data-i]");
        const body=row.querySelector(".review-extra");
        if(open && !body.childElementCount){
          const t=chk[Number(row.dataset.i)];
          const sub=[t.source==="결제 메모"?"지출 기록":t.source,t.party&&t.text!==t.party?t.text:"",reviewLabel(t),t.note].filter(Boolean);
          body.innerHTML=`<p class="sub">${esc(sub.join(" · "))}</p>${reviewActions(t)}`;
        }
        button.setAttribute("aria-expanded",String(open));
        body.hidden=!open;
        if(open) FC.ui.motion.enter(body);
      }
      function renderReviewItems() {
        const q = (A.chkQuery || "").trim().toLowerCase();
        const indexed = chk
          .map((t, i) => [t, i])
          .filter(
            ([t]) => !q || `${t.when} ${t.party} ${t.text} ${t.label} ${t.note}`.toLowerCase().includes(q),
          );
        const limit = A.reviewLimit || 80;
        const visible = indexed.slice(0, limit);
        const items = visible.map(([t, i]) => {
          const hint=t.stage==="충돌"?"분류 확인":t.bankCandidates?"통장 대조":t.linkPending?"연결 대기":
            t.c>0?"입금":categoryHint(t)?FC.ui.category(categoryHint(t))+" 추천":"미분류";
          const detailHit=q&&![t.party||t.text,t.when].some(value=>String(value).toLowerCase().includes(q)) &&
            [t.text,t.note,t.label].find(text=>text && text.toLowerCase().includes(q));
          const canBatch = !t.memoConflict && !t.single && t.stage !== "충돌" && t.txKey &&
            t.c < 0 && reviewType(t) === "out" && !FC.pays.some((m) => m.txKey === t.txKey);
          return `<div class="item review-line" data-i="${i}">
            ${canBatch?`<label class="multi-check"><input type="checkbox" data-check="${i}" ${D.checked.has(t.txKey)?"checked":""} aria-label="${esc(t.when+" "+(t.party||t.text)+" 선택")}"></label>`:""}
            <button type="button" class="review-open" aria-expanded="false" aria-controls="review-${i}">
              <span class="review-name"><b>${esc(t.party||t.text||"이름 없음")}</b><small>${esc(t.when.slice(5).replace("-","/"))} · ${esc(hint)}</small>${detailHit?`<small class="found-text">${esc(detailHit)}</small>`:""}</span>
              <span class="review-price${t.c>0?" pos":""}">${esc(t.c||!t.orig?FC.ui.flow(t.c/100):FC.ui.flow(t.orig,t.cur))}</span>${FC.ui.icon("ChevronDown",17)}
            </button>
            <div hidden class="review-extra" id="review-${i}"></div>
          </div>`;
        });
        const remaining = indexed.length - visible.length;
        const more = remaining
          ? `<div class="row"><button type="button" class="btn" style="flex:1" data-more>다음 ${Math.min(80, remaining)}건 보기 (남은 ${remaining}건)</button></div>`
          : "";
        const empty =
          q && !items.length
            ? FC.ui.notice(
                "search",
                "검색 결과가 없어요",
                "",
                `<button type="button" class="btn small tint" data-clear-q>확인할 거래 전체 보기 (${chk.length}건)</button>`,
              )
            : "";
        const list = $("aChkList");
        if (list) {
          const result = listResult();
          if (result) items.splice(Math.min(items.length, D.hist.at(-1).position), 0, result);
          list.innerHTML = items.join("") + empty + more;
          list.onchange();
        }
      }
      function renderReview() {
        if (A.out.summary.empty) {
          $("aChk").replaceChildren();
          return;
        }
        if (!chk.length) {
          A.chkQuery="";
          $("aChk").innerHTML =
            listResult() + (D.hist.length ? modeToggle() : "") +
            '<button class="btn main" data-finish>분류 완료 · ' +
            (A.out.pending.length ? "추천 " + A.out.pending.length + "건 확인하기" : "검토 결과 보기") +
            "</button>";
          return;
        }
        $("aChk").innerHTML =
          `<div class="chk-bar"><h3 class="month"><span>확인할 거래 ${chk.length}건</span></h3>${modeToggle()}<input type="search" class="chk-search" id="aChkFilter" aria-label="가게 이름이나 메모 검색" placeholder="${esc(window.FieldExamples.review)}" value="${esc(A.chkQuery || "")}"></div>
      ${reviewProgress()}
      <div id="bulkBar" hidden><span id="bulkSum" role="status"></span><select id="batchCat" aria-label="선택 지출 분류"><option value="">분류를 선택하세요</option><option value="개인">개인 지출</option>${reviewCategories(
        "out",
      )
        .map((cat) => `<option value="${esc(cat)}">업무비 · ${esc(cat)}</option>`)
        .join(
          "",
        )}</select><button class="btn tint" type="button" data-bulk disabled></button></div><div id="aChkList"></div>`;
        $("batchCat").value = D.bulkCat;
        $("batchCat").onchange = () => {
          D.bulkCat = $("batchCat").value;
          $("aChkList").onchange();
        };
        $("aChkList").onchange = () => {
          const rows = [...$("aChkList").querySelectorAll("[data-check]:checked")];
          // A different selection needs a fresh choice before it can be saved.
          if (rows.length !== D.checked.size || rows.some((r) => !D.checked.has(chk[r.dataset.check].txKey)))
            $("batchCat").value = D.bulkCat = "";
          D.checked = new Set(rows.map((r) => chk[r.dataset.check].txKey));
          $("bulkBar").hidden = !rows.length;
          const button = $("bulkBar").querySelector("button");
          $("bulkSum").textContent =
            rows.length + "건 선택 · " + eur(rows.reduce((s, r) => s - chk[r.dataset.check].c, 0)) + "€";
          button.disabled = !rows.length || !D.bulkCat;
          button.textContent = !D.bulkCat
            ? "분류를 먼저 선택하세요"
            : rows.length +
              "건을 " +
              (D.bulkCat === "개인" ? "개인 지출로" : "업무비(" + D.bulkCat + ")로") +
              " 저장";
        };
        const search = $("aChkFilter");
        if (search)
          search.oninput = (e) => {
            A.chkQuery = e.target.value;
            renderReviewItems();
          };
        renderReviewItems();
      }
      syncDeck(chk);
      if (A.reviewMode === "list") renderReview();
      else drawDeck();
      $("aChk").onclick = async (e) => {
        if (D.busy || !A.out) return;
        const open = e.target.closest("button[data-open-pay],button[data-open-file]");
        if (open) {
          if (open.hasAttribute("data-open-pay")) FC.openReviewPay(open.dataset.openPay);
          else {
            markStep("aYear");
            focusFile(open.dataset.openFile);
          }
          return;
        }
        if (e.target.closest("[data-finish]")) {
          jump(A.out.pending.length ? "aApprove" : "aOut");
          return;
        }
        const mode = e.target.closest("button[data-mode]");
        if (e.target.closest("[data-bulk]")) {
          const entries = [...$("aChk").querySelectorAll("[data-check]:checked")].map(
            (el) => chk[Number(el.dataset.check)],
          );
          const cat = $("batchCat").value;
          if (!entries.length || !cat || cat !== D.bulkCat) return;
          const memos = entries.map((t) => reviewMemo(t, null, cat === "개인" ? "개인" : "업무", cat));
          const ok = await changeReview(async (current) => {
            await FC.saveReviewPays(memos, () => current === session.revision);
            session.batch = memos;
          });
          if (ok) {
            window.FieldUsage.note("batch_saved");
            $("undoBatch").textContent = entries.length + "건 분류 되돌리기";
            jump("undoBatch");
          }
          return;
        }
        if (mode && A.reviewMode === mode.dataset.mode) return;
        if (mode) {
          A.reviewMode = mode.dataset.mode;
          try {
            if (e.isTrusted) localStorage.setItem(window.FieldKeys.reviewModePrefix + FC.ui.prefs.mode, A.reviewMode);
          } catch (err) {}
          if (A.reviewMode === "list") renderReview();
          else drawDeck();
          return;
        }
        if (A.reviewMode !== "list") return;
        const rowButton=e.target.closest(".review-open");
        if(rowButton){
          const old=$("aChkList").querySelector('.review-open[aria-expanded="true"]');
          if(old) expandItem(old,false);
          if(old!==rowButton){
            expandItem(rowButton,true);
            if(e.isTrusted)rowButton.closest(".review-line").scrollIntoView({block:"nearest",behavior:"instant"});
          }
          return;
        }
        if (e.target.closest("button[data-list-undo]")) {
          const last = D.hist.at(-1);
          if (last?.list && await undo()) {
            const item = $("aChk").querySelectorAll(".item[data-i]")[last.position];
            item?.querySelector(".review-open")?.focus({ preventScroll: true });
          }
          return;
        }
        if (e.target.closest("button[data-clear-q]")) {
          A.chkQuery = "";
          const s = $("aChkFilter");
          if (s) s.value = "";
          renderReviewItems();
          return;
        }
        if (e.target.closest("button[data-more]")) {
          A.reviewLimit = (A.reviewLimit || 80) + 80;
          renderReviewItems();
          return;
        }
        const link = e.target.closest("button[data-link-memo]");
        if (link) {
          const item = link.closest(".item"),
            selected = item.querySelector("[data-bank-link]").value;
          if (selected === "") {
            FC.toast?.("같은 결제인지 확인할 통장 거래를 선택해 주세요.");
            return;
          }
          const t = chk[Number(item.dataset.i)],
            candidate = t?.bankCandidates?.[Number(selected)];
          if (!candidate || !t.memoRef) return;
          const updated = await changeReview(async () => {
            const memo = FC.pays.find((m) => m.id === t.memoRef.id);
            if (
              !memo ||
              memo.saved !== t.memoRef.saved ||
              (memo.txKey && !memo.linkedManual) ||
              FC.pays.some((m) => m.txKey === candidate.txKey)
            )
              throw new Error("기록이 변경됐어요. 다시 정리해 주세요.");
            await FC.addPay(
              {
                ...memo,
                linkedManual: true,
                txKey: candidate.txKey,
                signedAmount: Math.sign(candidate.c || candidate.orig) * memo.amount,
                saved: new Date().toISOString(),
              },
              { keepAnnual: true, expected: memo },
            );
          });
          if (updated) FC.toast?.("지출 기록을 통장 거래 한 건에 연결했어요.");
          return;
        }
        const button = e.target.closest("button[data-b]");
        if (!button) return;
        const item = button.closest(".item"),
          t = chk[Number(item.dataset.i)];
        if (!t?.txKey) return;
        const biz = button.dataset.b, select = item.querySelector("select");
        if (biz === "환불" && select.closest("label").hidden) {
          select.closest("label").hidden = false;
          button.textContent = "환불 확정";
          select.focus();
          return;
        }
        if (["업무", "환불"].includes(biz) && !select.value) {
          select.focus();
          select.setAttribute("aria-invalid", "true");
          select.onchange = () => {
            select.removeAttribute("aria-invalid");
            button.textContent = biz === "업무" ? "업무로 저장" : "환불 저장";
          };
          button.textContent = biz === "업무" ? "항목 선택 후 업무로 저장" : "항목 선택 후 환불 저장";
          window.FieldUsage?.note("category_needed");
          return;
        }
        const cat = ["업무", "환불"].includes(biz) ? select.value :
          biz === "이동" ? "본인 이체" : biz === "개인" && t.c < 0 ? "개인" : button.textContent;
        const position = [...$("aChkList").querySelectorAll(".item[data-i]")].indexOf(item);
        const previous = FC.pays.find((m) => m.txKey === t.txKey);
        const memo = reviewMemo(t, previous, biz, cat);
        const updated = await changeReview(async (current) => {
          await FC.addPay(memo, { keepAnnual: true, expected: previous, expectNew: !previous });
          if (current === session.revision)
            D.hist.push({ list: true, position, done: [{ memo, previous }] });
        });
        if (updated) {
          const result = $("aChk").querySelector(".list-result");
          result?.scrollIntoView({ block: "nearest", behavior: "instant" });
          const next = result?.nextElementSibling?.querySelector(".review-open") || result?.querySelector("button");
          next?.focus({ preventScroll: true });
          window.FieldUsage?.note("list_saved");
        }
      };
      $("aOut").hidden = false;
      const n = A.out.pending.length,
        issues = A.out.calendarIssues.length;

      const counts = [
        ["분류할 거래", chk.length, "aChk"],
        ["업무비로 확정할 거래", n, "aApprove"],
        ["중복 후보", A.out.rec.filter((r) => r[0].includes("후보")).length, "aCats"],
        ["일정 확인", issues, "aCalendarAudit"],
        ["파일에 들어갈 거래", Object.values(A.out.groups).flat().length, "aCats"],
      ];
      $("workLeft").hidden = !counts.some(([, count]) => count > 0);
      $("workLeft").innerHTML = counts
        .map(
          ([label, count, id]) =>
            '<button data-target="' +
            id +
            '" ' +
            (count ? "" : "disabled") +
            ">" +
            label +
            " <b>" +
            count +
            "건</b></button>",
        )
        .join("");
      $("workLeft").onclick = (e) => {
        const id = e.target.closest("button")?.dataset.target;
        if (!id) return;
        if (id === "aCalendarAudit") $(id).open = true;
        jump(id);
      };
      $("undoBatch").hidden = !session.batch.length;
      $("aExportNote").dataset.pending = n;
      if (!chk.length && !$("aChk").childElementCount) renderReview();
      showApprovals(A.out.pending);
      const candidates = A.out.rec.filter((r) => r[0].includes("후보"));
      const names = new Map(
        Object.entries(A.rules["아빠_분류_Sorted"]).map(([name, category]) => [category, name]),
      );
      names
        .set(FLAT, "출장 일당")
        .set("Transportation", "교통비")
        .set("Business trip accommodation", "숙박비")
        .set("Communication", "통신비");
      const links = Object.entries(A.out.groups).map(([category, items]) => {
        const net = items.reduce((total, item) => total + cents(Number(item[2])), 0);
        const received = downloadedCSVs.has(csvMark(category, sortedCSV(items)));
        return `<button class="btn tint${received ? " is-done" : ""}" type="button" data-g="${esc(category)}"><span class="category-label">${esc(names.get(category) || "비용")} 파일 받기 · ${items.length}건 · ${esc(eur(net))}€<small>${esc(category)}</small></span><span data-received${received ? "" : " hidden"}>다운로드 요청함</span></button>`;
      });
      $("aCats").innerHTML = links.join("");
      $("aCatsTitle").textContent = `Sorted에 올릴 CSV 파일 ${links.length}개`;
      $("aCatsTitle").hidden = !links.length;
      const firstUpload = `${A.out.year}년 자료를 처음 올릴 때만 그대로 쓰세요. 이미 올린 거래가 있으면 ‘자료’에서 Sorted 장부 ZIP으로 중복을 확인해 주세요.`;
      let exportNote = A.out.fresh
        ? firstUpload
        : "장부용 파일 생성을 보류했어요. ‘자료’에서 Sorted 장부 ZIP을 다시 확인해 주세요.";
      if (A.out.compared)
        exportNote = links.length
          ? "비용별 CSV를 Sorted에 올린 뒤 판매처 위치와 부가세를 확인해 주세요. 환불은 비용에서 빼요."
          : "이번 대조에서 Sorted에 올릴 CSV로 정리된 비용이 없어요.";
      if (n && !links.length && (A.out.compared || A.out.fresh))
        exportNote =
          "추천 비용을 확정하면 장부용 CSV를 받을 수 있어요." + (A.out.fresh ? " " + firstUpload : "");
      const unverified = !A.out.compared;
      const checklist = [
        chk.length && "미분류 " + chk.length + "건",
        n && "추천 미확정 " + n + "건",
        candidates.length && "중복 후보 " + candidates.length + "건",
      ].filter(Boolean);
      $("exportYear").textContent =
        A.out.year +
        "년 · " +
        (A.out.compared ? "장부 대조 완료" : A.out.fresh ? "장부 대조 전" : "장부 읽기 실패");
      $("exportCounts").hidden = !checklist.length && A.out.summary.empty;
      $("exportCounts").textContent = checklist.length
        ? "장부용 CSV에서 제외 · " + checklist.join(" · ")
        : "분류할 거래와 미확정 추천이 없어요.";
      readiness.classList.toggle("needs-review", unverified || !!checklist.length || !!A.out.summary.errors);
      $("aExportNote").textContent = exportNote;
      readiness.querySelector(".file-fixes")?.remove();
      if (unverified || chk.length) {
        const options = document.createElement("div");
        options.className = "row file-fixes";
        function add(label, onClick) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "btn small";
          button.textContent = label;
          button.onclick = onClick;
          options.append(button);
        }
        if (chk.length) add("미분류 " + chk.length + "건 보기", () => jump("aChk"));
        if (unverified) add("장부 파일 선택", () => {
          markStep("aYear");
          focusFile("aSorted");
        });
        readiness.append(options);
      }
      const review = uploadable.filter((t) => t.confirmed && approvalCheck(t));
      if (review.length) {
        const list = review
          .map(
            (t) =>
              `<li>${esc(t.when)} · ${esc(t.party || t.text)} · ${esc(eur(-t.c))}€<br>${esc(approvalCheck(t))}</li>`,
          )
          .join("");
        $("aCats").insertAdjacentHTML(
          "beforeend",
          `<details><summary>장부에 올린 다음 확인할 거래 ${review.length}건</summary><ul>${list}</ul></details>`,
        );
      }
      if (candidates.length) {
        const items = candidates
          .map(
            (r) =>
              `<li>통장 ${esc(r[1])} · ${esc(r[3])} · ${esc(eur(cents(r[2])))}€ · ${esc(r[4])}<br>Sorted ${esc(r[5])} · ${esc(r[7])} · ${esc(eur(cents(r[6])))}€ · ${esc(r[8])}</li>`,
          )
          .join("");
        $("aCats").insertAdjacentHTML(
          "afterbegin",
          `<details><summary>장부 일치 후보 ${candidates.length}개 비교 · Sorted에 올릴 CSV에서 보류</summary><ul>${items}</ul></details>`,
        );
      }
    }

    return { show };
  };
}

;
/* annual/index.js */
/* 연말 정리: 도구/연간정리.py 와 같은 규칙(rules.json · rates.csv)으로 브라우저에서 정리해요. */
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  // Present a single source list. Keep original inputs, validation messages and help links.
  {
    const container = document.getElementById("yearInputs");
    container.querySelector("h2").textContent = "정리할 파일";
    const selectYear = document.getElementById("aYear").parentElement;
    selectYear.classList.add("period-row");
    for (const [id, bank, format] of [
      ["aN26", "N26", "CSV"],
      ["aWise", "Wise", "CSV"],
      ["aSorted", "Sorted", "ZIP"],
    ]) {
      const box = document.querySelector('[data-drop="' + id + '"]'),
        pick = box.querySelector(".file-pick"),
        title = box.querySelector(".file-title");
      const upload = box.querySelector("[data-pick]"),
        help = box.querySelector("details"),
        helpLink = box.querySelector(".n26-top");
      help.querySelector("summary").after(helpLink);
      box.append(help);
      if (id === "aN26") document.getElementById("lblN26").classList.add("sr-only");
      const label = title.querySelector(".file-title-text");
      label.textContent = bank + (id === "aSorted" ? " 장부" : " 거래내역");
      const note = document.createElement("small");
      note.textContent =
        format +
        (id === "aWise" ? " · 사용한 경우" : id === "aSorted" ? " · 기존 거래와 중복 확인" : " · 입출금 분류");
      label.append(note);
      const top = document.createElement("div");
      top.className = "source-row";
      box.insertBefore(top, title);
      top.append(title, upload);
      const state = document.createElement("p");
      state.id = id + "Retention";
      state.className = "file-retention";
      state.hidden = true;
      pick.after(state);
    }
    const files = container.querySelector(".files"),
      status = container.querySelector(".annual-cache");
    container.insertBefore(status, files.nextSibling);
    container.after(document.getElementById("yearTools"));
  }

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const FC = window.FieldCal;
  const HO_RATE = 600,
    HO_MAX = 210,
    MATCH = 2; // 센트 단위
  const FLAT = "Business trip meal allowance";
  const freshUploadNote = (year) =>
    `Sorted 장부 ZIP과 대조하지 않았어요. ${year}년 자료를 처음 올릴 때만 그대로 쓰세요. 이미 입력한 거래가 있으면 ‘자료 → Sorted 장부 ZIP’에서 파일을 골라 중복을 확인하세요.`;
  const A = {
    files: { n26: [], wise: [], sorted: null },
    rules: null,
    rates: null,
    out: null,
    fx: {},
    parsed: null,
    chkQuery: "",
    reviewMode: "deck",
  };
  function modeChanged() {
    let preferred = FC.ui.prefs.mode === "manage" && matchMedia("(min-width: 1000px)").matches ? "list" : "deck";
    try {
      const value =
        localStorage.getItem(window.FieldKeys.reviewModePrefix + FC.ui.prefs.mode) ||
        (FC.ui.prefs.mode === "record" && localStorage.getItem(window.FieldKeys.legacyReviewMode));
      if (["list", "deck"].includes(value)) preferred = value;
    } catch {}
    const option = A.out && $("aChk").querySelector('[data-mode="' + preferred + '"]');
    if (option) option.click();
    else A.reviewMode = preferred;
  }
  modeChanged();
  const session = { batch: [], revision: 0, guide: null };
  function markStep(id) {
    const active = ["aYear", "aChk", "aXlsx"].includes(id) ? id : "aSum";
    for (const b of $("yearSteps").children)
      b.setAttribute("aria-current", b.dataset.jump === active ? "step" : "false");
  }
  function jump(id) {
    markStep(id);
    const target = id === "aXlsx" ? $("exportReadiness") : $(id);
    if (target) target.scrollIntoView({ block: "start" });
  }
  $("yearSteps").onclick = (e) => {
    const id = e.target.dataset.jump;
    if (!id) return;
    if (id === "aYear") $("aYear").closest(".card").scrollTop = 0;
    jump(id === "aChk" && !$("aChk").childElementCount ? "aSum" : id);
  };
  $("undoBatch").onclick = async () => {
    const saved = session.batch;
    if (!saved.length) return;
    if (
      await changeReview(async () => {
        for (const memo of saved) await FC.delPay(memo.id, { keepAnnual: true, quiet: true, expected: memo });
      })
    ) {
      session.batch = [];
      $("undoBatch").hidden = true;
      window.FieldUsage.note("review_undo");
      FC.toast("방금 한 분류를 되돌렸어요");
    }
  };
  const filesHeading = $("aXlsx").parentElement.previousElementSibling;
  const readiness = document.createElement("section");
  readiness.id = "exportReadiness";
  readiness.setAttribute("aria-label", "파일을 받기 전에 확인할 내용");
  readiness.innerHTML = '<strong id="exportYear"></strong><p id="exportCounts"></p>';
  readiness.append($("aExportNote"));
  $("aCatsTitle").before(readiness, filesHeading, $("aXlsx").parentElement);
  $("aXlsx").setAttribute("aria-describedby", "exportYear exportCounts aExportNote");

  let settingsSnapshot = null,
    privateSettings = {},
    settingsWarnings = [];
  function refreshInputs() {
    const changedRecords = FC.syncLocalRecords();
    const raw = [window.FieldKeys.privateSettings, window.FieldKeys.rates].map((key) =>
      localStorage.getItem(key),
    );
    if (settingsSnapshot && raw.every((value, i) => value === settingsSnapshot[i])) return changedRecords;
    settingsWarnings = [];
    function read(raw, label) {
      try {
        const data = JSON.parse(raw || "{}");
        if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error();
        return data;
      } catch {
        settingsWarnings.push(label + " 설정을 읽지 못했어요. 해당 설정을 제외한 결과이니 확인해 주세요.");
        return {};
      }
    }
    privateSettings = read(raw[0], "거래처·본인");
    A.fx = read(raw[1], "수동 환율");
    A.rules = null;
    const changed = Boolean(settingsSnapshot);
    settingsSnapshot = raw;
    return changed || changedRecords;
  }

  const { eur: reportEur, readTable, toCSV, loadN26, loadWise, xlsx } = window.FieldCalFiles;
  const { classify, applyMemos, repeatKey } = window.createAnnualClassification({ A, MATCH });
  session.decisions = window.createDecisionHistory();
  const {
    loadSorted,
    normalizedName,
    reconcile,
    otherInvoiceYear,
    bankScheduleIssues,
    reconcileAllowances,
    reportHeaders,
  } = window.createAnnualLedger({ FLAT, MATCH });
  const { perDiem, homeOffice, lodging } = window.createAnnualAllowances({
    FC,
    HO_MAX,
    HO_RATE,
    normalizedName,
  });
  const { totals, manualReason, supplierRegion, vatLabel, approvalCheck, desc } = window.createAnnualTotals({
    HO_MAX,
    otherInvoiceYear,
  });
  /* ── 실행 ── */
  async function loadRef() {
    if (A.rules) return;
    const embedded = $("annualBundledRefs")?.textContent.trim();
    let rules, rates;
    if (embedded) {
      ({ rules, rates } = JSON.parse(embedded));
    } else {
      const read = async (name, source) => {
        let response = await fetch(name);
        if (response.status === 404) response = await fetch(source);
        if (!response.ok) throw new Error(name);
        return response.text();
      };
      const [rulesText, ratesText] = await Promise.all([
        read("rules.json", "../연간정리_규칙.json"),
        read("rates.csv", "../일당표.csv"),
      ]);
      rules = JSON.parse(rulesText.replace(/^\uFEFF/, ""));
      rates = ratesText;
    }
    const byYear = {};
    for (const row of readTable(rates)) {
      const table = (byYear[row["연도"]] ??= {});
      table[row["코드"]] = {
        full: Number(row["24시간"]),
        part: Number(row["출발·도착일"]),
        name: row["나라"],
        bmf: row["BMF 표기"],
        src: row["출처"],
      };
    }
    // 거래처·본인 이름은 공개 파일에 넣지 않고 이 기기 설정(fieldcal.private)에서 더해요.
    const priv = privateSettings;
    function namePattern(raw) {
      const escaped = raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const start = /^[A-Za-z0-9]/.test(raw) ? "\\b" : "";
      const end = /[A-Za-z0-9]$/.test(raw) ? "\\b" : "";
      return start + escaped + end;
    }
    const join = (base, extra) => {
      const list = String(extra || "")
        .split(/[,|\n]/)
        .map((x) => x.trim())
        .filter(Boolean)
        .map(namePattern);
      if (!list.length) return base;
      return (base && base !== "(?!)" ? base + "|" : "") + list.join("|");
    };
    rules = {
      ...rules,
      고객: join(rules["고객"], priv.clients),
      본인_이름: join(rules["본인_이름"], priv.names),
    };
    // 아빠만 쓰는 가맹점(설정 링크로 받은 것)은 같은 분류 규칙 뒤에 붙여요. 열쇠는 "입금:분류" / "출금:분류".
    // 예전 긴 설정 링크의 짧은 가맹점명에도 새 단어 경계를 적용해요.
    function privateRule(category, value) {
      const pattern = String(value);
      if (!["교통(렌터카)", "통신", "생활비"].includes(category) || !/^[A-Z0-9 |\-]+$/.test(pattern))
        return pattern;
      return pattern
        .split("|")
        .map((token) => {
          const name = token.trim();
          return /^(?:[A-Z0-9]{1,4}|[A-Z]{1,3} [A-Z]{1,3})$/.test(name)
            ? namePattern(name).replace(/ +/g, "\\s+")
            : token;
        })
        .join("|");
    }
    if (priv.rules && typeof priv.rules === "object") {
      for (const dir of ["입금", "출금"])
        rules[dir] = rules[dir].map((r) => {
          // Older setup links grouped the private accounting merchant with bookkeeping software.
          const extra =
            priv.rules[dir + ":" + r["분류"]] ??
            (dir === "출금" && r["분류"] === "세무·회계" ? priv.rules["출금:세무·장부 서비스"] : "");
          return extra
            ? {
                ...r,
                패턴:
                  (r["패턴"] && r["패턴"] !== "(?!)" ? r["패턴"] + "|" : "") + privateRule(r["분류"], extra),
              }
            : r;
        });
    }
    A.rates = byYear;
    A.rules = rules;
  }
  function processing(on) {
    A.processing = on;
    $("aGo").disabled = on || D.busy;
    $("aGo").setAttribute("aria-busy", String(on));
    $("aGo").textContent = on ? "자료를 정리하고 있어요…" : "파일 확인하고 거래 분류 시작";
  }
  function invalidate(resetCache = false, loading = false) {
    processing(loading);
    session.revision++;
    A.out = null;
    session.batch = [];
    $("yearSteps").hidden = true;
    $("undoBatch").hidden = true;
    exports.downloadedCSVs.clear();
    D.cards = [];
    D.hist = [];
    D.states.clear();
    D.repeat.clear();
    D.next = 0;
    D.later = 0;
    D.total = 0;
    D.checked.clear();
    D.bulkCat = "";
    if (resetCache) {
      D.held.clear();
      session.guide.reset();
    }
    if (resetCache) {
      A.parsed = null;
      A.chkQuery = "";
      A.reviewLimit = 80;
      D.bank = [];
      // Do not keep the last file's transactions in a hidden list or its click handlers.
      for (const id of ["aApprove", "aChk", "workLeft"]) $(id).onclick = null;
      for (const id of [
        "aSum",
        "aFx",
        "aApproveGroups",
        "aCats",
        "aExportNote",
        "exportYear",
        "exportCounts",
        "workLeft",
        "tab-round",
        "tab-transactions",
        "tab-overview",
        "tab-guide",
      ])
        $(id).replaceChildren();
      $("aApproveTitle").textContent = $("aApproveAll").textContent = $("aCatsTitle").textContent = "";
      if (!fileCount()) FC.ui.forgetSearch();
    }
    $("aOut").hidden = true;
    $("aChk").innerHTML = "";
    $("aMsg").textContent = "";
    $("aMsg").classList.remove("file-error");
    FC.ui.render();
  }
  async function run() {
    await restoringFiles;
    if (D.busy || A.processing) return;
    // A delayed cross-tab write can invalidate the old result synchronously.
    // Pin the session.revision only after that sync so the new calculation is not discarded.
    try {
      refreshInputs();
    } catch (error) {
      invalidate();
      $("aMsg").textContent = error.message;
      $("aMsg").classList.add("file-error");
      $("aGo").textContent = "다시 정리하기";
      return;
    }
    invalidate(false, true);
    const current = session.revision;
    try {
      await calculate(current, false);
    } catch (e) {
      if (current === session.revision)
        $("aMsg").textContent = "파일을 끝까지 읽지 못했어요. 파일과 연도를 확인하고 다시 시도해 주세요.";
    } finally {
      if (current === session.revision) {
        processing(false);
        if (!A.out) {
          $("aMsg").classList.add("file-error");
          $("aGo").textContent = "다시 정리하기";
          FC.ui.render();
        }
      }
    }
  }
  async function loadInputs(year) {
    const version = bankSession.version;
    const same =
      A.parsed &&
      A.parsed.year === year &&
      A.parsed.sortedRef === A.files.sorted &&
      A.parsed.n26Refs.length === A.files.n26.length &&
      A.parsed.n26Refs.every((f, i) => f === A.files.n26[i]) &&
      A.parsed.wiseRefs.length === A.files.wise.length &&
      A.parsed.wiseRefs.every((f, i) => f === A.files.wise[i]);
    if (same) return A.parsed;
    const n26Refs = [...A.files.n26],
      wiseRefs = [...A.files.wise],
      sortedRef = A.files.sorted;
    const [n26Texts, wiseTexts] = await Promise.all([
      Promise.all(n26Refs.map((f) => f.text())),
      Promise.all(wiseRefs.map((f) => f.text())),
    ]);
    let sorted = null,
      sortedErr = null;
    if (sortedRef) {
      try {
        sorted = await loadSorted(sortedRef, year);
      } catch (e) {
        sortedErr =
          "Sorted 대조 안 함 · " +
          (String(e.message).includes(".csv") ? e.message : "유효한 Sorted 장부 백업 ZIP을 선택해 주세요");
      }
    }
    const parsed = { year, n26Refs, wiseRefs, sortedRef, n26Texts, wiseTexts, sorted, sortedErr };
    if (version === bankSession.version) A.parsed = parsed;
    return parsed;
  }
  async function calculate(current, silent) {
    const year = $("aYear").value,
      msg = $("aMsg");
    if (!silent) msg.textContent = "정리하는 중…";
    try {
      await loadRef();
    } catch (e) {
      if (current === session.revision)
        msg.textContent =
          navigator.onLine === false
            ? "오프라인에서 필요한 자료를 찾지 못했어요. 인터넷에 연결한 뒤 다시 시도해 주세요."
            : "정리 기준을 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.";
      return;
    }
    if (current !== session.revision) return;
    const parsed = await loadInputs(year);
    if (current !== session.revision) return;
    if (refreshInputs()) {
      invalidate(true);
      msg.textContent = "기기 기록이나 설정이 바뀌었어요. ‘파일 확인하고 거래 분류 시작’을 다시 눌러 주세요.";
      return;
    }
    const errors = [...settingsWarnings],
      warn = [],
      fxMiss = new Set(),
      R = A.rules;
    const schedule = FC.calendarDays(FC.stays);
    const inputAudit = [];
    const n26 = loadN26(
      parsed.n26Texts,
      year,
      inputAudit,
      parsed.n26Refs.map((f) => f.name),
    );
    const wise = loadWise(
      parsed.wiseTexts,
      year,
      fxMiss,
      A.fx,
      inputAudit,
      parsed.wiseRefs.map((f) => f.name),
    );
    if (inputAudit.length) {
      const count = (kind) => inputAudit.filter((r) => r[2] === kind).length;
      const notices = count("파일 오류") ? errors : warn;
      notices.push(
        `통장 파일에서 확인이 필요한 항목이 있어요 (제외 ${count("제외")}건 · 오류 ${count("파일 오류")}건 · 날짜 확인 ${count("연도 경계") + count("날짜 확인")}건). 아래 '통장 입력 점검'을 펼쳐보세요.`,
      );
    }
    let rows = n26.concat(wise);
    classify(rows, R, schedule);
    rows = applyMemos(rows, FC.pays, R, year);
    const keys = await session.guide.keysFor(rows);
    if (current !== session.revision) return;
    session.decisions.prepare(year, rows, keys);
    rows.sort((a, b) => a.when.localeCompare(b.when) || a.source.localeCompare(b.source));
    for (const row of rows) if (row.note === "환율 없음" && row.cur !== "EUR") fxMiss.add(row.cur);
    let missingMonths = [];
    if (!n26.length)
      warn.push(`${year}년 N26 거래가 없어요. N26을 썼다면 거래내역 CSV와 조회 기간을 확인해 주세요.`);
    else {
      const now = new Date(),
        lastMonth =
          Number(year) < now.getFullYear() ? 12 : Number(year) === now.getFullYear() ? now.getMonth() : 0;
      const months = new Set(n26.map((t) => Number(t.when.slice(5, 7))));
      missingMonths = Array.from({ length: lastMonth }, (_, i) => i + 1).filter((month) => !months.has(month));
    }
    if (rows.some((t) => t.label === "Wise 충전") && !wise.length)
      warn.push("N26 → Wise 충전이 있는데 Wise 파일이 없어요. Wise로 낸 업무비가 빠질 수 있어요");
    const rates = A.rates[year] || {};
    if (!Object.keys(rates).length) warn.push(`일당표에 ${year}년 값이 없어요`);
    const [pd, pw, historyIssues] = perDiem(FC.stays, year, rates, schedule),
      [ho, hoC] = homeOffice(schedule, year);
    const lodge = lodging(FC.stays, rows, year, (otherYear) => {
      const bank = loadN26(parsed.n26Texts, otherYear).concat(
        loadWise(parsed.wiseTexts, otherYear, new Set(), A.fx),
      );
      classify(bank, R, schedule);
      return applyMemos(bank, FC.pays, R, otherYear);
    });
    warn.push(...pw);
    const S = parsed.sorted;
    if (parsed.sortedErr) errors.push(parsed.sortedErr);
    let rec = [];
    const hasBank = n26.length + wise.length > 0;
    const compared = Boolean(S),
      fresh = !S && !parsed.sortedErr;
    if (compared) rec = reconcile(rows, S, hasBank);
    else
      for (const t of rows)
        t.inSorted = t.kind === "업무" && otherInvoiceYear(t) ? "청구서 연도 확인" : "대조 안 함";
    // Keep the full warning in the downloaded workbook. On screen the same
    // decision is explained once in the notice above the download buttons.
    const workbookNote = fresh ? freshUploadNote(year) : null;
    if (workbookNote) warn.push(workbookNote);
    const bankIssues = bankScheduleIssues(n26.concat(wise), schedule);
    const calendarIssues = [...bankIssues, ...historyIssues];
    for (const r of pd) if (r.why === "당일 출장 시간 미확인") calendarIssues.push([r.d, r.why]);
    const extraOverlaps = [];
    for (const [date, entry] of schedule) {
      if (!date.startsWith(year) || !(entry.recordCount > 1)) continue;
      if (entry.trips.length === 2 && !entry.reason) continue; // 정상적인 출국·입국일
      const label = entry.reason.includes("겹침") ? entry.reason : "일정 겹침";
      calendarIssues.push([date, label]);
      if (!entry.reason.includes("겹침")) extraOverlaps.push([date, label]);
    }
    const allowance = S
      ? reconcileAllowances(pd, S.expenses.concat(S.pending), rates, rec, calendarIssues)
      : null;
    calendarIssues.sort((a, b) => a[0].localeCompare(b[0]));
    const receiptMonth = rec.filter((r) => r[0] === "수금월 다름").length;
    if (receiptMonth)
      warn.push(
        `Sorted 고객 수금월이 통장 입금월과 다른 거래 ${receiptMonth}건이 있어요 (엑셀 ‘Sorted대조’ 확인)`,
      );
    const missingLodging = lodge.filter((r) => r[5] === "직접결제" && r[7].includes("결제 미확인")).length;
    if (missingLodging)
      warn.push(
        `직접결제 출장 중 숙박 결제가 연결되지 않은 출장 ${missingLodging}건이 있어요 (엑셀 ‘출장숙소’ 확인)`,
      );
    if (ho.length && allowance?.rentCount)
      warn.push(
        `Sorted에 서재 임대료(Rent · Home office)가 ${allowance.rentCount}건(${reportEur(allowance.rent)}€) 있어요. 같은 기간에 서재 비용과 재택 일당을 중복 공제하지 않도록 적용 기간을 확인해 주세요.`,
      );
    if (allowance?.aggregate)
      warn.push("출장 일당 합산 입력으로 날짜별 CSV를 보류했어요. 달력과 Sorted의 합계를 확인해 주세요.");
    if (allowance?.partialAggregate)
      warn.push(
        "출장 일당에 여러 날을 묶어 적은 행이 있어 날짜별 일당 CSV를 보류했어요. 달력과 Sorted의 날짜·금액을 확인해 주세요.",
      );
    if (S?.pending.length)
      warn.push(
        `Sorted에 승인 대기 비용 ${S.pending.length}건이 있어요. 중복 등록을 막기 위해 겹칠 수 있는 거래는 Sorted에 올릴 CSV에서 빼뒀어요.`,
      );
    if (rows.some((t) => t.inSorted === "청구서 연도 확인"))
      warn.push(
        "청구서 날짜와 지급 연도가 다른 비용은 해당 청구서 연도의 Sorted 장부·승인 대기 목록도 확인해 주세요. 확인 전에는 Sorted에 올릴 CSV에서 빼뒀어요.",
      );
    const { sum, inc, biz, chk, per, uploadable, incC, confirmedC, pdC, pending, pendingC, allowanceNotes } =
      totals({
        rows,
        fresh,
        warn,
        pd,
        hoC,
        ho,
        allowance,
        S,
        compared,
        rec,
        fxMiss,
        errors,
        missingMonths,
        bankIssues,
        extraOverlaps,
      });
    const decisions = session.decisions.record(year, rows, sum);
    const { sheets, groups, pdRows } = exports.exportRows({
      year,
      sum,
      inc,
      biz,
      pd,
      compared,
      ho,
      chk,
      per,
      lodge,
      rec,
      inputAudit,
      uploadable,
      fresh,
    });
    if (current !== session.revision) return;
    const empty =
      !rows.length && !FC.stays.some((s) => s.start.slice(0, 4) <= year && s.end.slice(0, 4) >= year);
    const summary = {
      empty,
      income: incC,
      cost: confirmedC + pdC + hoC,
      left: chk.length,
      dupes: rec.filter((r) => r[0].includes("후보")).length,
      errors: errors.length,
      omissions: inputAudit.length + missingLodging + fxMiss.size,
      missingMonths: missingMonths.length,
    };
    A.out = {
      year,
      decisions,
      sheets,
      groups,
      compared,
      fresh,
      rec,
      pending,
      pendingC,
      calendarIssues,
      allowanceNotes,
      rows,
      chk,
      summary,
      pdCSV: toCSV(["Date", "Amount", "Country code", "Country (BMF)", "Description"], pdRows),
    };
    session.guide.restore(A.out, keys);
    show(
      sum,
      chk,
      fxMiss,
      { errors, warn: warn.filter((note) => note !== workbookNote), missingMonths },
      rows,
      inputAudit,
      uploadable,
    );
    msg.textContent = "";
    $("yearSteps").hidden = false;
    markStep(!chk.length ? "aSum" : "aChk");
    const blocked = inputAudit.some((r) => r[2] === "파일 오류") || parsed.sortedErr;
    const range = (ts) => {
      const ds = ts.map((t) => t.when).sort();
      return ds.length ? ds[0] + " ~ " + ds.at(-1) + " · " + ds.length + "건" : "해당 연도 거래 없음";
    };
    $("aMsg").textContent = [
      parsed.n26Refs.length ? "N26 " + range(n26) : "",
      parsed.wiseRefs.length ? "Wise " + range(wise) : "",
      S ? "장부 비용 " + S.expenses.length + "건 · 승인 대기 " + S.pending.length + "건" : "",
      parsed.sortedErr,
    ]
      .filter(Boolean)
      .join(" / ");
    FC.ui.render();
    if (!silent && FC.ui.active === "year") {
      if (guidedEntry && !blocked && !errors.length) FC.navigate("guide");
      else jump(blocked || errors.length || !chk.length ? "aOut" : "aChk");
    }
  }
  const eur = (c) => FC.ui.amountNumber(c / 100);
  const review = window.createAnnualReview({
    repeatKey,
    $,
    A,
    esc,
    refreshInputs,
    invalidate,
    session,
    calculate,
    FC,
    eur,
    jump,
  });
  const { D, reviewMemo, reviewType, reviewCategories, reviewLabel, changeReview, resultsCurrent } = review;
  const exports = window.createAnnualExport({
    $,
    FC,
    A,
    resultsCurrent,
    session,
    FLAT,
    HO_MAX,
    HO_RATE,
    reportHeaders,
    supplierRegion,
    vatLabel,
    approvalCheck,
    desc,
  });
  const bankSession = window.createBankSession({
    $,
    FC,
    A,
    loadN26,
    loadWise,
    loadSorted,
    invalidate,
    run,
    markStep,
  });
  const { showN26Period, focusFile, resumeAnnualFiles } = bankSession;
  function fileCount() {
    return bankSession.fileCount();
  }
  let guidedEntry = false;
  $("finishCourse").onclick = () => FC.ui.finishCourse();
  function renderTools() {
    const guided=FC.ui.active==="year" && document.documentElement.hasAttribute("data-course");
    guidedEntry=false; // 단계별 자료 선택일 때만 openAnnual에서 자동 복귀를 켜요.
    $("finishCourse").hidden=!guided;
    for(const [i,b] of [...$("yearSteps").children].entries()){
      const title=["자료","분류","검토","파일"][i];
      b.textContent=guided?title:(i+1)+" "+title;
    }
    $("yearTools").innerHTML =
      `<button type="button" class="text-link" data-go="guide">${FC.ui.icon("ListChecks", 19)}${guided?"정리 순서로 돌아가기":"단계별로 정리하기"}</button>
    <button type="button" class="text-link" data-go="send">${FC.ui.icon("CloudUpload", 19)}백업·복원</button>`;
  }
  function openRow(row) {
    if (!A.out || !resultsCurrent()) return;
    const ix = A.out.chk.indexOf(row),
      pi = A.out.pending.indexOf(row);
    let item;
    if (ix >= 0) {
      if (!row.c && row.orig && $("aFx").childElementCount) {
        openAnnual("aFx");
        return;
      }
      A.chkQuery = "";
      A.reviewLimit = Math.max(A.reviewLimit || 80, ix + 1);
      openAnnual("aChk",false,true);
      const search = $("aChkFilter");
      if (search) {
        search.value = "";
        search.dispatchEvent(new Event("input"));
      }
      item = $("aChkList")?.querySelector('[data-i="' + ix + '"]');
      item?.querySelector('.review-open[aria-expanded="false"]')?.click();
    } else if (pi >= 0) {
      openAnnual("aApprove");
      item = $("aApproveGroups").querySelector('[data-pending-index="' + pi + '"]');
      if (item) item.closest("details").open = true;
    }
    if (item) {
      item.tabIndex = -1;
      item.focus({ preventScroll: true });
      item.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }
  function openAnnual(id, fromGuide = false, compare = false) {
    FC.navigate("year");
    guidedEntry = fromGuide;
    if (id === "fileError") {
      const first = bankSession.firstProblem();
      if (first) return focusFile(first);
      id = "aYear";
    }
    if (!A.out && id !== "aSorted") id = "aYear";
    if (id === "aYear") {
      $("yearInputs").scrollTop = 0;
      return;
    }
    if (id === "aChk") {
      if (!A.out.chk.length) id = "aSum";
      else if (fromGuide || compare || !D.cards.length) $("aChk").querySelector('[data-mode="list"]')?.click();
    }
    if (id === "aSorted") return focusFile(id);
    if (id === "aCats" && A.out.summary.dupes) $("aCats").querySelector("details").open = true;
    if (id === "aCalendarAudit" && $(id)) $(id).open = true;
    if (id === "aSum" && fromGuide)
      for (const audit of ["aBankAudit", "aMissingMonths"]) if ($(audit)) $(audit).open = true;
    jump($(id) && !$(id).hidden ? id : "aSum");
  }
  const { show } = window.createAnnualSummary({
    $,
    FC,
    A,
    manualReason,
    esc,
    run,
    markStep,
    focusFile,
    jump,
    session,
    FLAT,
    readiness,
    approvalCheck,
    review,
    exports,
    eur,
  });
  session.guide = window.createFieldGuide({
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
    open: openAnnual,
    run,
    fileCount,
  });
  window.FieldCalAnnual = {
    refreshYear() {
      const y = new Date().getFullYear();
      if (![...$("aYear").options].some((o) => o.value === String(y))) $("aYear").add(new Option(y, y), 0);
      showN26Period();
    },
    run,
    invalidate,
    state: A,
    xlsx,
    recalc: () => calculate(session.revision, true),
    resetRules: () => {
      A.rules = null;
    },
    open: openAnnual,
    openRow,
    guide: () => session.guide.guide(),
    round: () => session.guide.round(),
    pause: () => session.guide.pause(),
    back: () => session.guide.back(),
    entered: renderTools,
    fileCount,
    modeChanged,
  };
  const restoringFiles = resumeAnnualFiles();
  restoringFiles.then(() => {
    renderTools();
    FC.ui.render();
  });
}
