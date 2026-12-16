/* data/storage-keys.js */
// 이전 버전·다른 탭·복원용 사본과 공유하는 이름이에요. 저장 형식을 옮길 때만 바꿔요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  window.FieldKeys = Object.freeze({
    records: "fieldcal.v1",
    recordLock: "fieldcal.record-lock",
    privateSettings: "fieldcal.private",
    rates: "fieldcal.fx",
    preferences: "fieldcal.device.v2",
    usage: "fieldcal.usage.v1",
    family: "fieldcal.family.v1",
    install: "fieldcal.install.v1",
    lastMethod: "fieldcal.lastPayMethod",
    draftPrefix: "fieldcal.draft.",
    tab: "fieldcal.window",
    tabLockPrefix: "fieldcal.window.",
    restorePoint: "fieldcal.beforeImport",
    importPrefix: "fieldcal.import.",
    exports: "fieldcal.monthlySend",
    origin: "fieldcal.origin",
    photos: "fieldcal.receipts",
    photosUsed: "fieldcal.photos.used",
    bankPrefix: "fieldcal.annualFiles.v1.",
    legacyReviewMode: "fieldcal.reviewMode",
    reviewModePrefix: "fieldcal.reviewMode.",
    progressPrefix: "fieldcal.reviewProgress.v1.",
    decisionPrefix: "fieldcal.decisions.v1.",
  });
}

;
/* content/labels.js */
// 저장 분류값과 화면 이름을 분리해요. 이름을 바꿀 때 기존 기록의 값은 지켜 주세요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  function purpose(p, compact = false) {
    if (p.biz === "개인") return Number(p.signedAmount) > 0 ? "개인 입금" : "개인 지출";
    if (p.cat === "본인 식사") return (p.biz === "환불" ? "내 식사비 환불" : "내 식사비") + (compact ? "" : " · 기록용");
    if (p.biz === "업무") return "업무 지출";
    if (p.biz === "환불") return "돌려받은 돈";
    return p.biz === "이동" ? "내 계좌 이체" : p.biz;
  }
  function category(c) {
    return c === "본인 식사"
      ? "내 식사비"
      : c === "거래처 접대"
        ? "거래처 식사·접대"
        : c === "업무보험"
          ? "업무용 보험"
          : c;
  }
  const transportTypes = ["택시", "기차", "항공권", "주차", "렌터카", "기타 교통"];
  const quickCats = { 교통: "교통", "내 식사비": "본인 식사", 숙박비: "숙박" };
  const rideIcon = (title) =>
    ({ 교통: "taxi", 택시: "taxi", 기차: "train", 주차: "park", 렌터카: "taxi", 항공권: "plane",
      "기타 교통": "train", "내 식사비": "meal", 숙박비: "bed", 기타: "add" })[title] || "receipt";
  const rideLabels = { 교통: "교통비", 택시: "택시비", 기차: "기차표", 항공권: "항공권", 주차: "주차비",
    렌터카: "렌터카", "기타 교통": "기타 교통비", "내 식사비": "내 식사비", 숙박비: "숙박비" };
  const rideText = (title) => (Object.hasOwn(rideLabels, title) ? rideLabels[title] : title);
  const menus = {
    record: [
      ["today", "오늘", "House"],
      ["cal", "달력", "CalendarDays"],
      ["records", "내 기록", "NotebookText"],
    ],
    manage: [
      ["overview", "현황", "ChartNoAxesCombined"],
      ["transactions", "거래", "ArrowRightLeft"],
      ["year", "정리", "Files"],
    ],
  };
  const names = {
    today: "오늘",
    cal: "달력",
    records: "내 기록",
    overview: "현황",
    transactions: "거래",
    year: "연말 정리",
    send: "백업·복원",
    pay: "지출 기록",
    round: "거래 분류",
    guide: "단계별 정리",
  };
  const prefPages = {
    mode: "사용 모드",
    defaults: "입력 기본값",
    display: "화면 설정",
    calendar: "달력 설정",
    private: "자동 분류",
    data: "데이터 관리",
    fx: "수동 환율",
    usage: "앱 사용 분석",
    family: "가족 자동 공유",
    install: "홈 화면에 추가",
  };
  const prefLabels = {
    method: "기본 결제 수단",
    country: "기본 출장 국가",
    lodging: "기본 숙박 방식",
    theme: "화면 테마",
    size: "글자 크기",
    weekStart: "한 주의 시작",
    countryDisplay: "출장 국가 표시",
    motion: "화면 움직임",
    haptics: "진동 효과",
  };
  const currencies = {
    EUR: "유로",
    KRW: "원",
    GBP: "영국 파운드",
    USD: "미국 달러",
    SAR: "사우디 리얄",
    CHF: "스위스 프랑",
    PLN: "폴란드 즈워티",
    AED: "아랍에미리트 디르함",
    QAR: "카타르 리얄",
  };
  const pickers = {
    p3: "돈의 단위",
    p4: "결제 수단",
    quickCurrency: "돈의 단위",
    quickMethod: "결제 수단",
    quickUse: "어떤 돈인가요?",
    quickReceipt: "영수증 보관",
  };
  const receipts = [
    ["", "아직 확인하지 않았어요"],
    ["있음", "보관하고 있어요"],
    ["없음", "없어요"],
  ];
  const purposeLabels = { 업무: "일하면서 쓴 돈", 개인: "개인적으로 쓴 돈" };
  const purposeQuestion = "어떤 돈인가요?";
  const paymentPrompts = {
    업무: {
      noun: "지출",
      date: "쓴 날짜",
      amount: "쓴 금액",
      method: "결제 수단",
      merchant: "어디에 썼나요? (필수)",
      cost: "어떤 비용인가요?",
      methodQuestion: "어떻게 결제했나요?",
      currencyQuestion: "어떤 돈으로 냈나요?",
    },
    환불: {
      noun: "환불",
      date: "환불받은 날",
      amount: "돌려받은 금액",
      method: "어떻게 받았나요?",
      merchant: "무엇을 환불받았나요? (필수)",
      cost: "어떤 비용을 돌려받았나요?",
      methodQuestion: "어떻게 돌려받았나요?",
      currencyQuestion: "어떤 돈으로 돌려받았나요?",
    },
  };
  paymentPrompts.개인 = { ...paymentPrompts.업무, noun: "개인 지출" };
  window.FieldLabels = Object.freeze({
    purpose,
    category,
    rideIcon,
    rideText,
    rideLabels,
    quickCats,
    transportTypes,
    menus,
    names,
    prefPages,
    prefLabels,
    currencies,
    pickers,
    receipts,
    purposeQuestion,
    purposeLabels,
    paymentPrompts,
  });
}

;
/* content/examples.js */
// 일정·지출 입력 예시예요. 실제 입력값을 바꾸지 않아요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  // Keep the example in the selected country, even when a recent site fills it.
  const sampleCities = {
    DE: "베를린",
    FR: "리옹",
    "FR-PARIS": "파리",
    NL: "암스테르담",
    BE: "브뤼셀",
    LU: "룩셈부르크",
    AT: "빈",
    CH: "취리히",
    "CH-GENF": "제네바",
    "CH-BERN": "베른",
    GB: "맨체스터",
    "GB-LONDON": "런던",
    IT: "밀라노",
    "IT-ROM": "로마",
    ES: "바르셀로나",
    "ES-MADRID": "마드리드",
    PT: "리스본",
    PL: "크라쿠프",
    "PL-WARSCHAU": "바르샤바",
    CZ: "프라하",
    HU: "부다페스트",
    RO: "부쿠레슈티",
    GR: "아테네",
    HR: "자그레브",
    DK: "코펜하겐",
    SE: "스톡홀름",
    NO: "오슬로",
    FI: "헬싱키",
    IE: "더블린",
    TR: "부르사",
    "TR-ISTANBUL": "이스탄불",
    SA: "담맘",
    "SA-RIAD": "리야드",
    "SA-DJIDDA": "지다",
    AE: "두바이",
    QA: "도하",
    KW: "쿠웨이트시티",
    BH: "마나마",
    OM: "무스카트",
    KR: "서울",
    CN: "상하이",
    JP: "오사카",
    "JP-TOKIO": "도쿄",
    SG: "싱가포르",
    IN: "뭄바이",
    US: "시카고",
  };
  const examples = {
    교통: ["공항 택시", "공항에서 현장까지", "기차표", "열차 운행 취소"],
    숙박: ["베를린 호텔", "서부 공장 2박", "호텔 예약금", "숙박 일정 취소"],
    "거래처 접대": ["거래처와 저녁 식사", "김 과장과 상담", "식당 예약금", "회의 일정 변경"],
    "본인 식사": ["점심 도시락", "현장 근처에서 점심", "도시락 주문", "주문 취소"],
    "장비·소모품": ["작업용 장갑", "현장 작업용 3켤레", "안전화", "크기가 달라 반품"],
    통신: ["출장용 유심", "독일에서 한 달", "휴대폰 요금", "중복 결제 취소"],
    소프트웨어: ["도면 프로그램", "도면 월 이용료", "프로그램 이용료", "자동 결제 취소"],
    "교육·자격": ["안전 교육비", "현장 출입 교육", "교육 신청비", "교육 일정 취소"],
    "세무·회계": ["세무사 비용", "연말 자료 검토", "세무 상담료", "상담 예약 취소"],
    업무보험: ["업무용 보험료", "현장 작업 보험", "보험료", "계약 기간 변경"],
    기타: ["짐 보관료", "공구 가방 보관", "예약금", "예약 취소"],
  };
  function stayExamples(kind, country) {
    const city = sampleCities[country];
    const memo =
      kind === "출장"
        ? country === "XX"
          ? "출장 간 나라"
          : "예: 포장 기계 점검"
        : kind === "재택"
          ? "예: 출장 보고서 작성"
          : "예: 가족 여행";
    return { city: city ? "예: " + city : "출장지 도시", memo };
  }
  function paymentExamples(kind, category, unit) {
    const personal = kind === "개인",
      refund = kind === "환불";
    const example = Object.hasOwn(examples, category) ? examples[category] : examples["기타"];
    return {
      merchant: "예: " + (personal ? "마트에서 장보기" : example[refund ? 2 : 0]),
      memo: personal ? "기억해 둘 내용" : "예: " + example[refund ? 3 : 1],
      amount: ["KRW", "JPY"].includes(unit) ? "예: 25000" : "예: 25.50",
    };
  }

  const fixed = {
    pvClients: "예: ABC AG, XYZ Ltd",
    pvNames: "예: HONG GILDONG",
    site: "예: 서부 공장",
    client: "예: ABC사",
    pCurrencyCode: "예: CZK",
    restore: "이 앱에서 복사한 일정이나 지출을 붙여 넣으세요",
  };
  const rate = (code) => (code === "KRW" ? "원 단위로 입력" : "1유로에 해당하는 금액");
  window.FieldExamples = Object.freeze({
    stayExamples,
    paymentExamples,
    rate,
    fixed,
    transactions: "거래 검색",
    review: "가게 이름이나 메모 검색",
  });
}

;
/* content/places.js */
// 출장 국가와 지역. 같은 코드로 저장한 예전 일정도 열 수 있어야 해요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";
  const COUNTRIES = [
    ["DE", "독일"],
    ["FR", "프랑스(파리권 외)"],
    ["FR-PARIS", "프랑스 파리권"],
    ["NL", "네덜란드"],
    ["BE", "벨기에"],
    ["LU", "룩셈부르크"],
    ["AT", "오스트리아"],
    ["CH", "스위스(베른 외)"],
    ["CH-GENF", "스위스 제네바"],
    ["CH-BERN", "스위스 베른"],
    ["GB", "영국(런던 외)"],
    ["GB-LONDON", "영국 런던"],
    ["IT", "이탈리아(로마 외)"],
    ["IT-ROM", "이탈리아 로마"],
    ["ES", "스페인(마드리드 외)"],
    ["ES-MADRID", "스페인 마드리드"],
    ["PT", "포르투갈"],
    ["PL", "폴란드(바르샤바 외)"],
    ["PL-WARSCHAU", "폴란드 바르샤바"],
    ["CZ", "체코"],
    ["HU", "헝가리"],
    ["RO", "루마니아"],
    ["GR", "그리스"],
    ["HR", "크로아티아"],
    ["DK", "덴마크"],
    ["SE", "스웨덴"],
    ["NO", "노르웨이"],
    ["FI", "핀란드"],
    ["IE", "아일랜드"],
    ["TR", "튀르키예(앙카라·이즈미르 외)"],
    ["TR-ISTANBUL", "튀르키예 이스탄불"],
    ["SA", "사우디(리야드·지다 외)"],
    ["SA-RIAD", "사우디 리야드"],
    ["SA-DJIDDA", "사우디 지다"],
    ["AE", "아랍에미리트"],
    ["QA", "카타르"],
    ["KW", "쿠웨이트"],
    ["OM", "오만"],
    ["BH", "바레인"],
    ["KR", "한국"],
    ["CN", "중국"],
    ["JP", "일본(도쿄 외)"],
    ["JP-TOKIO", "일본 도쿄"],
    ["SG", "싱가포르"],
    ["IN", "인도"],
    ["US", "미국"],
    ["XX", "목록에 없음(메모에 나라 적기)"],
  ];
  const CN = Object.fromEntries(COUNTRIES);
  window.FieldPlaces = { COUNTRIES, CN };
}

;
/* data/record-values.js */
// 일정과 지출을 입력할 때와 백업에서 다시 읽을 때 같은 기준을 적용해요.
if (!document.currentScript?.dataset.expired) {
  document.currentScript.dataset.started = "true";

  const mealNames = { b: "아침", l: "점심", d: "저녁" };
  const hourNames = { over8: "8시간 초과", upTo8: "8시간 이하", unknown: "아직 모름" };
  function normalizeStayDays(value, start, end, lodging) {
    if (value == null || value === "") return;
    const invalid = () => {
      throw Error("날짜별 외출 시간과 식사 정보를 확인해 주세요.");
    };
    if (typeof value === "string") {
      try {
        value = JSON.parse(value);
      } catch {
        invalid();
      }
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
    const days = {};
    for (const [date, answers] of Object.entries(value)) {
      if (
        !validDate(date) ||
        date < start ||
        date > end ||
        !answers ||
        typeof answers !== "object" ||
        Array.isArray(answers)
      )
        invalid();
      for (const [key, v] of Object.entries(answers)) {
        if (key === "dayHours") {
          if (lodging !== "숙박없음" || typeof v !== "string" || !Object.hasOwn(hourNames, v)) invalid();
        } else if (!Object.hasOwn(mealNames, key) || typeof v !== "boolean") invalid();
        (days[date] ??= {})[key] = v;
      }
    }
    return Object.keys(days).length ? days : undefined;
  }
  function stayForDay(stay, date) {
    const answers = stay.byDay?.[date];
    return answers ? { ...stay, ...answers } : stay;
  }
  function usesDayHours(kind, start, end, lodging) {
    return kind === "출장" && Boolean(start) && (start === (end || start) || lodging === "숙박없음");
  }
  function savedDayHours(kind, start, end, lodging, value) {
    if (!usesDayHours(kind, start, end, lodging)) return "";
    return ["over8", "upTo8"].includes(value) ? value : "unknown";
  }
  const supplierRegions = ["독일", "EU", "EU 밖"];
  const germanRates = ["0%", "7%", "19%"],
    foreignVat = ["현지 VAT 있음", "현지 VAT 없음"];
  function validDate(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const date = new Date(s + "T00:00:00Z");
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === s;
  }
  function backupCurrency(value) {
    const code =
      String(value ?? "")
        .trim()
        .toUpperCase() || "EUR";
    return code === "기타" || /^[A-Z]{3}$/.test(code) ? code : null;
  }
  function currencyDigits(code) {
    if (code === "EUR" || !/^([A-Z]{3})$/.test(code)) return 2;
    const digits = new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions()
      .maximumFractionDigits;
    return Math.max(2, digits);
  }
  function paymentAmount(value, precision = 2) {
    if (typeof value !== "string" && typeof value !== "number") return null;
    const input = String(value).trim().replace(",", ".");
    if (!/^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(input)) return null;
    // Shift the decimal point before rounding (1.005 is 101 cents).
    const [digits, exponent = "0"] = input.toLowerCase().split("e");
    const units = Math.round(Number(digits + "e" + (Number(exponent) + precision)));
    return Number.isSafeInteger(units) && units > 0 ? units / 10 ** precision : null;
  }
  const dnum = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d) / 864e5;
  };
  function monthLabel(m) {
    const [y, mo] = m.split("-");
    return `${y}년 ${Number(mo)}월`;
  }
  function isManualPay(o) {
    return !(o.txKey && !o.linkedManual) && o.memo !== "연말 정리에서 표시";
  }
  // 국경 이동일은 다음 현장을 사용한다. 서로 겹치는 다른 일정은 수정하기 전까지 보류한다.
  function calendarDays(stays) {
    const days = new Map();
    for (const stay of stays) {
      for (let n = dnum(stay.start); n <= dnum(stay.end); n++) {
        const key = new Date(n * 864e5).toISOString().slice(0, 10);
        if (!days.has(key)) days.set(key, { trips: [], home: false, rest: false, recordCount: 0 });
        const entry = days.get(key);
        entry.recordCount++;
        if (stay.kind === "출장") entry.trips.push(stay);
        if (stay.kind === "재택") entry.home = true;
        if (stay.kind === "휴무") entry.rest = true;
      }
    }
    for (const [date, entry] of days) {
      const trips = entry.trips;
      entry.trip = trips[0];
      let conflict = trips.length > 1;
      if (trips.length === 2) {
        const arrival = trips.find((s) => s.start === date);
        const departure = trips.find((s) => s.start < date && s.end === date);
        if (arrival && departure) {
          entry.trip = arrival;
          conflict = false;
        }
      }
      if (entry.trip) entry.trip = stayForDay(entry.trip, date);
      entry.reason = entry.rest
        ? "휴무·개인"
        : entry.home && trips.length
          ? "출장·재택 겹침"
          : conflict
            ? "출장 일정 겹침"
            : "";
    }
    return days;
  }
  window.FieldRecordValues = Object.freeze({
    dnum,
    calendarDays,
    monthLabel,
    isManualPay,
    mealNames,
    hourNames,
    normalizeStayDays,
    stayForDay,
    usesDayHours,
    savedDayHours,
    supplierRegions,
    germanRates,
    foreignVat,
    validDate,
    backupCurrency,
    currencyDigits,
    paymentAmount,
  });
}
