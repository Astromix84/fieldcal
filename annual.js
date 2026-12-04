/* 연말 정리: 도구/연간정리.py 와 같은 규칙(rules.json · rates.csv)으로 브라우저에서 정리해요. */
if (!document.currentScript?.dataset.expired) {
document.currentScript.dataset.started = "true";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const FC=window.FieldCal;
const HO_RATE=600, HO_MAX=210, MATCH=2;           // 센트 단위
const FLAT="Business trip meal allowance";
const A={files:{n26:[],wise:[],sorted:null},rules:null,rates:null,out:null,fx:{},parsed:null,chkQuery:"",reviewMode:"deck"};
try{A.reviewMode=localStorage.getItem("fieldcal.reviewMode")==="list"?"list":"deck"}catch(e){}
try{A.fx=JSON.parse(localStorage.getItem("fieldcal.fx")||"{}")}catch(e){}

const {
    cents, eur, plain, num, day, dn, ds, addMonths, parseCSV, readTable, pick,
    unzip, xlsx, toCSV, tx, nativeMoney, loadN26, loadWise
}=FieldCalFiles;

function classify(rows,R,schedule){const cl=new RegExp(R["고객"],"i"),me=new RegExp(R["본인_이름"],"i");
  for(const t of rows){if(t.note==="환율 없음")continue;const hay=`${t.party} ${t.text}`.toUpperCase();
    if(t.c>0&&cl.test(hay)){t.kind="수입";t.label="고객 입금";continue}
    if(me.test(t.party||"")){t.kind="이동";t.label="본인 계좌 이동";continue}
    const hit=R[t.c>0?"입금":"출금"].find(r=>new RegExp(r["패턴"],"i").test(hay));
    const ref=!hit&&t.c>0?R["출금"].find(r=>new RegExp(r["패턴"],"i").test(hay)):null;
    if(hit){t.kind=hit["구분"];t.label=hit["분류"];t.sorted=hit.Sorted||"";t.note=[t.note,hit["메모"]].filter(Boolean).join("; ")}
    else if(ref){t.kind=ref["구분"];t.label=ref["분류"]+" 환불";t.sorted=ref.Sorted||"";t.note="환불은 같은 분류 비용에서 빼요"}
    else{t.kind="확인필요";t.label=t.c>0?"입금(고객 목록에 없음)":"처음 보는 가맹점"}
    // 현장 달력에 휴무·개인으로 적은 날의 교통·숙박 결제는 자동으로 업무에 넣지 않고 확인으로 돌린다.
    if(schedule&&t.kind==="업무"&&["Transportation","Business trip accommodation"].includes(t.sorted)&&schedule.get(t.when)?.rest){
      t.kind="확인필요";t.label=(t.label||"출장비")+" (휴무·개인 기간)";
      t.note=[t.note,"현장 달력에 휴무·개인으로 적은 날 결제예요. 업무비면 아래에서 업무로 바꿔주세요"].filter(Boolean).join("; ");
    }}}

function setDecision(t,m,categories){
  if(t.note==="환율 없음")return;
  const cat=m.cat||"기타";
  if(m.biz==="업무"&&t.c<0||m.biz==="환불"&&t.c>0){
    t.kind="업무";t.label=m.biz==="환불"?cat+" 환불":cat;t.sorted=categories[cat]||"Other expenses";
  }else if((m.biz==="수입"||m.biz==="기타수입")&&t.c>0){
    t.kind="수입";t.label=m.biz==="수입"?"고객 입금":"기타 사업수입";t.sorted="";
  }else if(m.biz==="개인"||m.biz==="이동"){
    t.kind=m.biz;t.label=m.biz==="이동"?"본인 계좌 이동":"개인";t.sorted="";
  }else return;
  t.note=[m.merchant,m.memo].filter(Boolean).join(" · ");
  if(t.kind==="업무"&&cat==="식사·접대")t.note+=(t.note?" · ":"")+"접대 상대와 업무 목적 확인";
  if(t.kind==="업무"&&m.receipt==="없음")t.note+=(t.note?" · ":"")+"영수증 없음(자체영수증 필요)";
}
function amountMatches(t,amount,currency){
  if(currency==="EUR")return Math.abs(Math.abs(t.c)-cents(amount))<=MATCH;
  return currency===t.cur&&t.orig!=null&&Math.abs(Math.abs(t.orig)-amount)<0.021;
}
function applyMemos(rows,memos,R,year){
  const categories=R["아빠_분류_Sorted"],byKey=new Map(rows.map(t=>[t.txKey,t]));
  for(const t of rows)for(const key of t.aliasKeys||[])byKey.set(key,t);
  const linked=[],legacy=[],used=new Set(),extra=[];
  const normal=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
  for(const m of memos){
    if(m.txKey){linked.push(m);continue}
    if(!m.date||!m.date.startsWith(year))continue;
    if(m.memo==="연말 정리에서 표시"){legacy.push(m);continue}
    const amount=Math.abs(Number(m.amount)),currency=(m.currency||"EUR").toUpperCase();
    if(!Number.isFinite(amount)||amount===0)continue;
    const merchant=normal(m.merchant);
    // 현금·한국카드 메모는 같은 날 다른 계좌에 같은 금액이 있어도 별도 결제예요.
    const nearby=["현금","한국카드"].includes(m.method)?[]:rows.filter(t=>
      (!["N26","Wise"].includes(m.method)||t.source===m.method)&&nativeMoney(t).amount<0&&
      Math.abs(dn(t.when)-dn(m.date))<=3&&amountMatches(t,amount,currency));
    const matching=nearby.filter(t=>merchant&&(normal(t.party)===merchant||normal(t.text)===merchant));
    if(matching.length===1&&!used.has(matching[0])){
      used.add(matching[0]);setDecision(matching[0],m,categories);continue;
    }
    const manual=Number(A.fx[currency]),hasRate=/^[A-Z]{3}$/.test(currency)&&Number.isFinite(manual)&&manual>0;
    const euro=currency==="EUR"?amount:hasRate?amount/manual:null;
    const item=tx("아빠 메모",m.date,euro==null?0:-cents(euro),m.merchant||"",m.method||"",currency,-amount);
    if(currency!=="EUR"&&hasRate)item.fxInfo=`직접 입력 · 1 EUR = ${manual} ${currency}`;
    extra.push(item);
    if(!/^[A-Z]{3}$/.test(currency)){
      item.label="통화 코드 확인";item.note="결제 메모에서 고치기를 눌러 통화 코드를 지정해 주세요.";
    }else if(nearby.length){
      item.label="메모와 통장 거래 연결 확인";item.note="결제수단·가맹점·일자의 일치 여부를 결제 메모에서 확인해 주세요.";
    }else if(euro==null){
      item.label=m.cat||"기타";item.note="환율 없음";
    }else setDecision(item,m,categories);
  }
  // 예전 연말 판정은 출금으로 복원하지 않고 출처·날짜·금액·거래처가 모두 같은 은행 행에만 적용해요.
  for(const m of legacy){
    const hits=rows.filter(t=>t.source===m.method&&t.when===m.date&&
      (t.party||t.text)===m.merchant&&amountMatches(t,Number(m.amount),m.currency||"EUR"));
    if(hits.length===1)setDecision(hits[0],m,categories);
  }
  // 재분류는 같은 은행 거래의 원래 부호와 금액을 그대로 사용해요.
  for(const m of linked.sort((a,b)=>String(a.saved||"").localeCompare(String(b.saved||"")))){
    const t=byKey.get(m.txKey);
    if(t)setDecision(t,m,categories);
  }
  return rows.concat(extra);
}

/* ── 일당·재택·숙소 ── */
function isoWeekStart(d){const n=dn(d),dow=(new Date(n*864e5).getUTCDay()+6)%7;return ds(n-dow)}
function needsPriorSiteHistory(siteDays,year,schedule){
  const first=siteDays.findIndex(d=>d>=`${year}-01-01`);
  if(first<0||siteDays[first]>`${year}-01-28`)return false;
  const day=dn(siteDays[first]);
  if(first>0 && day-dn(siteDays[first-1])<=28)return false;
  // 빈 칸은 근무 중단의 증거가 아니다. 직전 28일이 다른 일정으로 채워졌을 때만 중단을 확인할 수 있다.
  for(let offset=1;offset<=28;offset++){
    const entry=schedule.get(ds(day-offset));
    if(!entry||(!entry.rest&&(entry.reason||entry.trips.length>1)))return true;
  }
  return false;
}
function perDiem(stays,year,rates,schedule=FC.calendarDays(stays)){
  const trips=stays.filter(s=>s.kind==="출장");
  const keys=[...schedule.keys()].filter(d=>schedule.get(d).trip).sort(),chains=[];let cur=[];
  for(const d of keys){if(cur.length){const p=cur[cur.length-1],gap=dn(d)-dn(p);if(gap>1||(gap===1&&!trips.some(t=>t.start<=p&&t.end>=d))){chains.push(cur);cur=[]}}cur.push(d)}if(cur.length)chains.push(cur);
  // BMF 3개월 규칙: 같은 현장에 주 3일 이상 방문한 주만 3개월 시계를 돌리고, 4주(29일) 이상 비면 새로 센다.
  const win={},bySite=new Map();
  for(const d of keys){
    const {trip,reason}=schedule.get(d);
    if(reason||!trip.site||!trip.country)continue;
    const key=JSON.stringify([trip.country,trip.site,trip.city||""].map(value=>value.trim().replace(/\s+/g," ").toUpperCase()));
    if(!bySite.has(key))bySite.set(key,[]);
    bySite.get(key).push(d);
  }
  const janCarrySites=new Set();
  for(const siteDays of bySite.values()){
    const needsHistory=needsPriorSiteHistory(siteDays,year,schedule);
    const weeks=new Map();
    for(const d of siteDays){const wk=isoWeekStart(d);(weeks.get(wk)||weeks.set(wk,[]).get(wk)).push(d)}
    let st=null,pv=null;
    for(const wDays of [...weeks.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(x=>x[1])){
      if(st!==null&&dn(wDays[0])-dn(pv)>=29){st=null;pv=null}
      if(wDays.length>=3){
        if(st===null)st=wDays[0];
        for(const d of wDays){
          win[d]=st;
          if(needsHistory&&d>=`${year}-01-01`&&d<=`${year}-01-28`){
            const s=schedule.get(d).trip;
            janCarrySites.add([s.site,s.city,s.country].filter(Boolean).join(" · "));
          }
        }
        pv=wDays[wDays.length-1];
      }else if(st!==null){
        for(const d of wDays)win[d]=st;
        pv=wDays[wDays.length-1];
      }
    }
  }
  const out=[],warnings=[];
  if(janCarrySites.size)warnings.push(`1월 현장(${[...janCarrySites].join(", ")})의 전년 근무 여부를 확인해 주세요. 작년부터 이어진 현장이면 같은 현장의 10~12월 일정을 추가해 주세요.`);
  for(const chain of chains)chain.forEach((d,i)=>{
    if(!d.startsWith(year))return;
    const entry=schedule.get(d),s=entry.trip,code=s.country,r=rates[code];
    let why=entry.reason;
    let typ=i===0?"출발일":i===chain.length-1?"도착일":"24시간";
    if(chain.length===1){
      const known=s.dayHours==="over8"||s.dayHours==="upTo8";
      typ=known?(s.dayHours==="over8"?"당일(8시간 넘음)":"당일(8시간 이하)"):"당일(시간 미확인)";
      if(!why&&s.dayHours!=="over8")why=known?"당일 출장 8시간 이하":"당일 출장 시간 미확인";
    }
    if(!why&&!r)why=`${year}년 일당표에 ${code} 없음`;
    if(!why&&win[d]&&d>=addMonths(win[d],3))why=`같은 현장 3개월 지남(${win[d]}부터)`;
    const base=r?(typ==="24시간"?r.full:r.part)*100:0;
    const cut=r?r.full*((s.b?20:0)+(s.l?40:0)+(s.d?40:0)):0;
    const amt=why?0:Math.max(0,base-cut);
    out.push({d,name:r?.name||code,bmf:r?.bmf||"",code,site:s.site||"",client:s.client||"",typ,base,cut,amt,why,src:r?.src||""});
    if(why.includes("겹침")||why.includes("미확인")||why.includes("일당표"))warnings.push(`${d} · ${why} — 일당 보류`);
  });
  return[out,warnings];
}
function homeOffice(schedule,year){
  const list=[...schedule].filter(([d,entry])=>d.startsWith(year)&&entry.home&&!entry.reason&&!entry.trip).map(([d])=>d).sort();
  return[list,Math.min(list.length,HO_MAX)*HO_RATE];
}
function lodging(stays,rows,year,readOtherYear){
  const trips=stays.filter(s=>s.kind==="출장"&&s.end>s.start).map(s=>({
    stay:s,from:dn(s.start)-60,to:dn(s.end)+7,
    places:[s.city,s.site].map(normalizedName).filter(Boolean),linked:[],pending:[]
  }));
  const visible=trips.filter(({stay})=>stay.start.slice(0,4)<=year&&stay.end.slice(0,4)>=year)
    .sort((a,b)=>a.stay.start.localeCompare(b.stay.start)||a.stay.end.localeCompare(b.stay.end));
  const otherYears=new Set();
  for(const trip of visible){
    for(let y=Number(ds(trip.from).slice(0,4));y<=Number(ds(trip.to).slice(0,4));y++){
      if(String(y)!==year)otherYears.add(String(y));
    }
  }
  // 지급연도는 손익에서 유지하고, 출장숙소 시트만 인접 연도의 자료까지 읽는다.
  const context=rows.concat(...Array.from(otherYears,readOtherYear));
  const ignored=new Set(["hotel","guest house","site","plant","project","출장","현장","숙소","호텔","미정"].map(normalizedName));
  for(const t of context){
    if(t.kind!=="업무"||t.sorted!=="Business trip accommodation"||!t.c)continue;
    const date=dn(t.when),nearby=trips.filter(trip=>trip.from<=date&&date<=trip.to);
    const text=" "+normalizedName([t.party,t.text,t.note].join(" "))+" ";
    const matches=nearby.filter(trip=>trip.places.some(place=>
      place.length>=2&&!ignored.has(place)&&/\p{L}/u.test(place)&&text.includes(" "+place+" ")));
    if(matches.length===1 && !["회사제공","숙박없음"].includes(matches[0].stay.lodging)){
      matches[0].linked.push(t);
    }else{
      const candidates=matches.length?matches:nearby.filter(trip=>!["회사제공","숙박없음"].includes(trip.stay.lodging));
      for(const trip of candidates)trip.pending.push(t);
    }
  }
  return visible.map(({stay:s,linked,pending})=>{
    const total=-linked.reduce((sum,t)=>sum+t.c,0)/100;
    let status="결제 미확인 · 영수증 또는 다른 결제수단 확인";
    if(["회사제공","숙박없음"].includes(s.lodging))status="숙소 "+s.lodging;
    if(linked.length)status=total>0?"도시·현장 일치 · 숙박 기간 확인":"환불 반영 후 순지출 없음 · 정산 확인";
    if(pending.length)status+=(linked.length?" / ":" · ")+`연결 보류 ${pending.length}건`;
    if(s.start.slice(0,4)!==s.end.slice(0,4))status+=" · 양쪽 연도 명세서 확인";
    const describe=(tag,t)=>`${tag} ${t.when} · ${t.party||t.text||t.source} · ${plain(-t.c)} EUR`;
    const evidence=linked.map(t=>describe("연결",t)).concat(pending.map(t=>describe("후보",t))).join("\n");
    return [s.start,s.end,dn(s.end)-dn(s.start),s.country,s.site||"",s.lodging||"",total,status,evidence];
  });
}

/* ── Sorted 대조 ── */
async function loadSorted(file,year){
  const files=await unzip(await file.arrayBuffer(),["expenses/expenses.csv","income/income.csv"]);
  const result={file:file.name};
  for(const kind of ["expenses","income"]){
    const path=kind+"/"+kind+".csv",text=files[path];
    if(!text)throw new Error(path+" 파일이 없어요");
    const table=parseCSV(text.replace(/^﻿/,""),",");
    const header=(table.shift()||[]).map(h=>h.trim());
    const required=["Date","Description","Converted gross amount",kind==="expenses"?"Category":"Payment date"];
    if(!required.every(h=>header.includes(h)) || new Set(header).size!==header.length)
      throw new Error(path+" 열 이름이 Sorted 원본과 달라요");
    result[kind]=[];
    for(const [index,fields] of table.entries()){
      const row=Object.fromEntries(header.map((h,i)=>[h,fields[i]]));
      const date=day(kind==="income"&&row["Payment date"]?row["Payment date"]:row.Date);
      const amount=num(row["Converted gross amount"]);
      if(fields.length!==header.length || !date || amount===null)
        throw new Error(path+"의 "+(index+2)+"행 날짜·금액·열 수를 확인해주세요");
      if(date.startsWith(year))result[kind].push({...row,_w:date,_c:cents(amount)});
    }
  }
  return result;
}
const normalizedName=value=>String(value||"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
function merchantInDescription(t,description){
  const party=normalizedName(t.party),label=" "+normalizedName(description)+" ";
  if(!party||/^(hotel|taxi|train|card|transfer|payment|restaurant|booking)$/.test(party))return false;
  return (party.length>=3||party==="db")&&label.includes(" "+party+" ");
}
function sharedReference(t,description){
  const tokens=value=>String(value||"").toUpperCase().match(/[A-Z0-9]+(?:-[A-Z0-9]+)*/g)||[];
  const refs=new Set(tokens(description));
  return tokens([t.bankId,t.party,t.text].filter(Boolean).join(" ")).some(id=>
    id.length>=6 && /\d/.test(id) && !/^\d{4}-\d{2}-\d{2}$/.test(id) && refs.has(id));
}
const reportHeaders=["결과","통장 날짜","통장 금액(EUR, 입금+)","통장 가맹점·메모","통장 분류","Sorted 날짜","Sorted 금액(EUR)","Sorted 설명","Sorted 분류"];
function compareLedger(transactions,ledger,income,report){
  const strongCounts=new Map(),seen=new Set();
  const candidates=transactions.map(t=>ledger.flatMap(r=>{
    const expected=income?t.c:-t.c,delta=Math.abs(r._c-expected);
    if(Math.sign(expected)!==Math.sign(r._c))return [];
    const close=Math.abs(dn(r._w)-dn(t.when))<=7;
    const reference=sharedReference(t,r.Description);
    const merchant=merchantInDescription(t,r.Description);
    const comparableAmount=delta<=MATCH&&(income||close||merchant);
    const possibleFee=close&&merchant&&delta<=Math.max(200,Math.abs(expected)*0.02);
    if(!reference&&!comparableAmount&&!possibleFee)return [];
    const categoryOK=income||r.Category===t.sorted;
    const paid=!income||!r["Payment status"]||/^paid$/i.test(r["Payment status"]);
    const strong=delta===0&&categoryOK&&paid&&(reference||(merchant&&(income||close)));
    if(strong)strongCounts.set(r,(strongCounts.get(r)||0)+1);
    return [{r,strong}];
  }));
  function record(status,t,r){
    report.push([status,t?.when||"",t?t.c/100:"",t?[t.party,t.text].filter(Boolean).join(" "):"",t?.label||"",
      r?._w||"",r?r._c/100:"",r?.Description||"",r?.Category||r?.["Payment status"]||""]);
  }
  transactions.forEach((t,i)=>{
    const options=candidates[i],strong=options.filter(x=>x.strong);
    if(strong.length===1&&strongCounts.get(strong[0].r)===1){
      const r=strong[0].r;
      t.inSorted="있음";seen.add(r);
      if(income&&r._w.slice(0,7)!==t.when.slice(0,7))record("수금월 다름",t,r);
    }else if(options.length){
      t.inSorted="일치 후보";
      for(const {r} of options){seen.add(r);record("일치 후보 · 확인 필요",t,r)}
    }else{
      t.inSorted="없음";
    }
  });
  // A ledger may contain just the cancellation fee, after netting a charge and its refund.
  // Hold both bank lines for review if their net amount is already present.
  if(!income){
    const debits=transactions.filter(t=>t.c<0&&t.inSorted==="없음");
    for(const refund of transactions.filter(t=>t.c>0&&t.inSorted==="없음")){
      for(const debit of debits){
        if(debit.sorted!==refund.sorted||debit.when>refund.when)continue;
        const net=-debit.c-refund.c;
        if(net<=0)continue;
        const related=normalizedName(debit.party)===normalizedName(refund.party)&&!!debit.party || sharedReference(debit,refund.party+" "+refund.text);
        if(!related)continue;
        for(const r of ledger.filter(r=>r._c===net&&r.Category===refund.sorted&&
            (merchantInDescription(refund,r.Description)||sharedReference(refund,r.Description)||Math.abs(dn(r._w)-dn(refund.when))<=7))){
          debit.inSorted=refund.inSorted="일치 후보";seen.add(r);
          record("결제·환불 순액 후보",debit,r);record("결제·환불 순액 후보",refund,r);
        }
      }
    }
  }
  for(const t of transactions)if(t.inSorted==="없음")record(income?"통장 입금만 있음":"통장에만 있음",t,null);
  for(const r of ledger)if(!seen.has(r))record("Sorted에만 있음",null,r);
}
function reconcile(rows,S){
  const report=[],expenses=S.expenses.filter(r=>r.Category!==FLAT&&!/homeoffice/i.test(r.Description));
  compareLedger(rows.filter(t=>t.kind==="업무"&&t.c!==0),expenses,false,report);
  compareLedger(rows.filter(t=>t.kind==="수입"),S.income,true,report);
  const seen=new Set();
  for(const r of expenses){
    const key=JSON.stringify([r._w,r._c,r.Description.trim().toLowerCase()]);
    if(seen.has(key))report.push(["Sorted 중복 의심","","","","",r._w,r._c/100,r.Description,r.Category]);
    seen.add(key);
  }
  return report;
}
const desc=t=>{const fx=t.cur&&t.cur!=="EUR"&&t.orig!=null?` [${t.cur} ${Math.abs(t.orig)}]`:"";return(`${{N26:"N26",Wise:"Wise","아빠 메모":"메모"}[t.source]||t.source} ${t.when.slice(8,10)}.${t.when.slice(5,7)}. ${t.party||t.text}${fx}`).slice(0,120)};

/* ── 실행 ── */
async function loadRef(){
  if(A.rules)return;
  const embedded=$("annualBundledRefs")?.textContent.trim();
  let rules,rates;
  if(embedded){
    ({rules,rates}=JSON.parse(embedded));
  }else{
    const read=async(name,source)=>{
      let response=await fetch(name);
      if(response.status===404)response=await fetch(source);
      if(!response.ok)throw new Error(name);
      return response.text();
    };
    const [rulesText,ratesText]=await Promise.all([
      read("rules.json","../연간정리_규칙.json"),read("rates.csv","../일당표.csv")
    ]);
    rules=JSON.parse(rulesText.replace(/^\uFEFF/,""));rates=ratesText;
  }
  const byYear={};
  for(const row of readTable(rates)){
    const table=byYear[row["연도"]]??={};
    table[row["코드"]]={full:Number(row["24시간"]),part:Number(row["출발·도착일"]),name:row["나라"],bmf:row["BMF 표기"],src:row["출처"]};
  }
  // 거래처·본인 이름은 공개 파일에 넣지 않고 이 기기 설정(fieldcal.private)에서 더해요.
  let priv={};try{priv=JSON.parse(localStorage.getItem("fieldcal.private")||"{}")}catch(e){}
  const join=(base,extra)=>{
    const list=String(extra||"").split(/[,|\n]/).map(x=>x.trim()).filter(Boolean).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));
    if(!list.length)return base;
    return (base&&base!=="(?!)"?base+"|":"")+list.join("|");
  };
  rules={...rules,"고객":join(rules["고객"],priv.clients),"본인_이름":join(rules["본인_이름"],priv.names)};
  // 아빠만 쓰는 가맹점(설정 링크로 받은 것)은 같은 분류 규칙 뒤에 붙여요. 열쇠는 "입금:분류" / "출금:분류".
  if(priv.rules&&typeof priv.rules==="object"){
    for(const dir of ["입금","출금"])rules[dir]=rules[dir].map(r=>{
      const extra=priv.rules[dir+":"+r["분류"]];
      return extra?{...r,"패턴":(r["패턴"]&&r["패턴"]!=="(?!)"?r["패턴"]+"|":"")+String(extra)}:r;
    });
  }
  A.rates=byYear;A.rules=rules;
}
let revision=0;
function invalidate(resetCache=false){
  revision++;A.out=null;
  D.cards=[];D.hist=[];D.pos=0;
  if(resetCache){A.parsed=null;A.chkQuery="";}
  $("aOut").hidden=true;
  $("aChk").innerHTML="";
  $("aMsg").textContent="";
}
async function run(){
  invalidate(false);
  const current=revision;
  try{await calculate(current,false)}catch(e){
    if(current===revision)$("aMsg").textContent="정리할 파일을 읽지 못했어요. 원본 파일과 정리할 해를 확인해주세요.";
  }
}
async function loadInputs(year){
  const same=A.parsed&&A.parsed.year===year&&A.parsed.sortedRef===A.files.sorted&&
    A.parsed.n26Refs.length===A.files.n26.length&&A.parsed.n26Refs.every((f,i)=>f===A.files.n26[i])&&
    A.parsed.wiseRefs.length===A.files.wise.length&&A.parsed.wiseRefs.every((f,i)=>f===A.files.wise[i]);
  if(same)return A.parsed;
  const n26Refs=[...A.files.n26],wiseRefs=[...A.files.wise],sortedRef=A.files.sorted;
  const [n26Texts,wiseTexts]=await Promise.all([
    Promise.all(n26Refs.map(f=>f.text())),
    Promise.all(wiseRefs.map(f=>f.text())),
  ]);
  let sorted=null,sortedErr=null;
  if(sortedRef){
    try{sorted=await loadSorted(sortedRef,year)}
    catch(e){sortedErr="Sorted 대조 안 함 · "+(String(e.message).includes(".csv")?e.message:"유효한 Sorted 내보내기 ZIP을 선택해주세요")}
  }
  A.parsed={year,n26Refs,wiseRefs,sortedRef,n26Texts,wiseTexts,sorted,sortedErr};
  return A.parsed;
}
async function calculate(current,silent,keepDeck=false){
  const year=$("aYear").value,msg=$("aMsg");
  if(!silent)msg.textContent="정리하는 중…";
  try{await loadRef()}catch(e){if(current===revision)msg.textContent="규칙 파일을 못 불러왔어요. 인터넷 연결을 확인해주세요.";return}
  if(current!==revision)return;
  const parsed=await loadInputs(year);
  if(current!==revision)return;
  const warn=[],fxMiss=new Set(),R=A.rules;
  const schedule=FC.calendarDays(FC.stays);
  const inputAudit=[];
  const n26=loadN26(parsed.n26Texts,year,inputAudit,parsed.n26Refs.map(f=>f.name));
  const wise=loadWise(parsed.wiseTexts,year,fxMiss,A.fx,inputAudit,parsed.wiseRefs.map(f=>f.name));
  if(inputAudit.length){
    const count=kind=>inputAudit.filter(r=>r[2]===kind).length;
    warn.push(`통장 파일에서 확인이 필요한 항목이 있어요 (제외 ${count("제외")}건 · 오류 ${count("파일 오류")}건 · 날짜 확인 ${count("연도 경계")+count("날짜 확인")}건). 아래 '통장 입력 점검'을 펼쳐보세요.`);
  }
  let rows=n26.concat(wise);classify(rows,R,schedule);rows=applyMemos(rows,FC.pays,R,year);rows.sort((a,b)=>a.when.localeCompare(b.when)||a.source.localeCompare(b.source));
  for(const row of rows)if(row.note==="환율 없음"&&row.cur!=="EUR")fxMiss.add(row.cur);
  if(!n26.length)warn.push(`${year}년 N26 거래가 없어요. N26 거래내역 CSV를 골라주세요`);
  if(rows.some(t=>t.label==="Wise 충전")&&!wise.length)warn.push("N26 → Wise 충전이 있는데 Wise 파일이 없어요. Wise로 낸 업무비가 빠질 수 있어요");
  const rates=A.rates[year]||{};if(!Object.keys(rates).length)warn.push(`일당표에 ${year}년 값이 없어요`);
  const [pd,pw]=perDiem(FC.stays,year,rates,schedule),[ho,hoC]=homeOffice(schedule,year);
  const lodge=lodging(FC.stays,rows,year,otherYear=>{
    const bank=loadN26(parsed.n26Texts,otherYear).concat(loadWise(parsed.wiseTexts,otherYear,new Set(),A.fx));
    classify(bank,R,schedule);
    return applyMemos(bank,FC.pays,R,otherYear);
  });
  warn.push(...pw);
  const S=parsed.sorted;
  if(parsed.sortedErr)warn.push(parsed.sortedErr);
  let rec=[];
  const hasBank=n26.length+wise.length>0;
  if(S&&hasBank)rec=reconcile(rows,S);
  const compared=Boolean(S&&hasBank);
  if(!compared)for(const t of rows)t.inSorted="대조 안 함";
  const inc=rows.filter(t=>t.kind==="수입"),biz=rows.filter(t=>t.kind==="업무"),chk=rows.filter(t=>t.kind==="확인필요"),per=rows.filter(t=>t.kind==="개인"||t.kind==="이동");
  const byCat={};for(const t of biz){const k=t.label.replace(" 환불","");byCat[k]=(byCat[k]||0)-t.c}
  const pdC=pd.reduce((a,r)=>a+r.amt,0),bizC=Object.values(byCat).reduce((a,b)=>a+b,0),incC=inc.reduce((a,t)=>a+t.c,0),cost=bizC+pdC+hoC;
  const sum=[["수입 합계",incC/100,`${inc.length}건`],["업무비용(통장·메모, 환불 차감)",bizC/100,`${biz.filter(t=>t.c<0).length}건 · 환불 ${biz.filter(t=>t.c>0).length}건`],
    ...Object.entries(byCat).sort((a,b)=>b[1]-a[1]).map(([k,v])=>["  · "+k,v/100,""]),
    ["출장 일당",pdC/100,`${pd.filter(r=>r.amt>0).length}일`],["재택 일당",hoC/100,`${ho.length}일 (최대 ${HO_MAX}일)`],["예상 이익(확인필요 제외)",(incC-cost)/100,"확인필요가 업무로 바뀌면 줄어요"],
    ["확인필요",chk.reduce((a,t)=>a+Math.abs(t.c),0)/100,`${chk.length}건`]];
  if(pd.some(r=>r.why))sum.push(["보류·제외한 출장 일당","",`${pd.filter(r=>r.why).length}일 · 일당 시트에 날짜별 사유 표시`]);
  if(S){const f=S.expenses.filter(r=>r.Category===FLAT).reduce((a,r)=>a+r._c,0);sum.push(["Sorted 일당 합계(비교용)",f/100,`계산값과 차이 ${eur(pdC-f)}`],["Sorted 대조 파일","",S.file])}
  sum.push(["Sorted 거래 대조","",compared?`차이·후보 ${rec.length}행`:"대조 안 함"]);
  for(const c of fxMiss)warn.push(`${c} 환율이 없어서 그 결제는 확인필요로 뒀어요 — 아래에서 환율을 넣어주세요`);
  sum.push(...warn.map(w=>["주의","",w]));
  const H=["날짜","출처","금액(EUR)","상대·가맹점","내용","원통화","원금액","분류","Sorted 분류","Sorted에","메모"],T=ts=>ts.map(t=>[t.when,t.source,t.c/100,t.party,t.text,t.cur,t.cur!=="EUR"&&t.orig!=null?t.orig:"",t.label,t.sorted,t.inSorted,[t.note,t.fxInfo].filter(Boolean).join(" · ")]);
  const sheets=[["요약",["항목","금액(EUR)","설명"],sum],["수입",H,T(inc)],["업무비용",H,T(biz)],
    ["일당",["날짜","나라","BMF 표기","코드","현장","고객","구분","기본","식사차감","금액","제외사유","일당표 출처"],pd.map(r=>[r.d,r.name,r.bmf,r.code,r.site,r.client,r.typ,r.base/100,r.cut/100,r.amt/100,r.why,r.src])],
    ["재택",["날짜","요일","금액"],ho.map((d,i)=>[d,"일월화수목금토"[new Date(dn(d)*864e5).getUTCDay()],i<HO_MAX?HO_RATE/100:0])],["확인필요",H,T(chk)],["개인·이동",H,T(per)],
    ["출장숙소",["시작","끝","박","나라","현장","숙소","연결한 숙박 결제(EUR)","판단","결제 근거"],lodge]];
  if(compared)sheets.push(["Sorted대조",reportHeaders,rec]);
  if(inputAudit.length)sheets.push(["통장 입력 점검",["파일","CSV 행","구분","내용"],inputAudit]);
  const groups={};
  for(const t of biz){
    if(!compared||t.inSorted!=="없음"||!t.sorted||t.sorted==="vat payment to tax office"||!t.c)continue;
    (groups[t.sorted]||=[]).push([t.when,(t.c>0?"환불 · ":"")+desc(t),plain(-t.c)]);
  }
  const de={"당일(8시간 넘음)":"eintägig >8h","출발일":"Anreisetag","도착일":"Abreisetag","24시간":"24h"};
  A.out={year,sheets,groups,compared,rec,pdCSV:toCSV(["Date","Amount","Country code","Country (BMF)","Description"],pd.filter(r=>r.amt>0).map(r=>[r.d,plain(r.amt),r.code.split("-")[0],r.bmf,`Verpflegungspauschale ${year} ${r.bmf} (${de[r.typ]}, ${r.cut?"Mahlzeiten gestellt, gekürzt":"keine Mahlzeiten gestellt"})`]))};
  show(sum,chk,fxMiss,warn,keepDeck,rows,inputAudit);msg.textContent="";
  if(!silent)(chk.length&&A.reviewMode!=="list"?$("aChk"):$("aOut")).scrollIntoView?.({behavior:"smooth",block:"start"});
}
window.FieldCalAnnual={run,invalidate,state:A,xlsx,recalc:()=>calculate(revision,true),resetRules:()=>{A.rules=null}};

/* ── 화면 ── */
function show(sum,chk,fxMiss,warn,keepDeck,rows,inputAudit){
  const g=k=>sum.find(r=>r[0]===k)||["",0,""];
  $("aSum").innerHTML='<div class="stat">'+[["수입",g("수입 합계")[1]],["업무비용",g("업무비용(통장·메모, 환불 차감)")[1]+g("출장 일당")[1]+g("재택 일당")[1]],["예상 이익",g("예상 이익(확인필요 제외)")[1]],["확인필요",chk.length+"건"]]
    .map(([k,v])=>`<div><b>${typeof v==="number"?esc(eur(cents(v)))+"€":esc(v)}</b><span>${k}</span></div>`).join("")+"</div>"+
    `<p class="note">업무비용 = 통장 ${esc(eur(cents(g("업무비용(통장·메모, 환불 차감)")[1])))}€ + 출장 일당 ${esc(eur(cents(g("출장 일당")[1])))}€ + 재택 ${esc(eur(cents(g("재택 일당")[1])))}€</p>`+
    (warn.length?`<ul class="warn">${warn.map(w=>`<li>${esc(w)}</li>`).join("")}</ul>`:"");
  if(inputAudit.length){
    const items=inputAudit.map(([file,line,kind,detail])=>`<li><b>${esc(file)} · ${line}행 · ${esc(kind)}</b> ${esc(detail)}</li>`).join("");
    $("aSum").insertAdjacentHTML("beforeend",`<details id="aBankAudit"><summary>통장 입력 점검 ${inputAudit.length}건</summary><ul>${items}</ul></details>`);
  }
  const sources=[...new Set(rows.map(t=>t.fxInfo).filter(Boolean))];
  const editable=new Set([...fxMiss].filter(cur=>/^[A-Z]{3}$/.test(cur)));
  for(const t of rows)if(t.fxInfo&&Object.hasOwn(A.fx,t.cur))editable.add(t.cur);
  const legacy=rows.some(t=>t.label==="통화 코드 확인");
  $("aFx").innerHTML=(sources.length?`<details><summary>적용한 환율</summary><ul>${sources.map(info=>`<li>${esc(info)}</li>`).join("")}</ul></details>`:"")+
    (legacy?`<p>예전 메모에 통화 코드가 빠져 있어요. 결제 메모에서 통화를 고친 뒤 다시 정리해 주세요.${Number(A.fx["기타"])>0?` (기존 기타 환율: ${esc(A.fx["기타"])})`:""}</p>`:"")+
    (editable.size?'<p>Wise 실제 환전율을 먼저 쓰고, 없을 때만 아래 수동 환율을 적용해요. 칸을 비우면 저장된 환율이 지워져요.</p>':"")+
    [...editable].sort().map(c=>`<label>${esc(c)} 수동 환율 (1 EUR 기준)<input data-fx="${esc(c)}" inputmode="decimal" value="${esc(A.fx[c]??"")}" placeholder="예: 4.10"></label>`).join("")+
    (editable.size?'<div class="row"><button class="btn tint" type="button" id="aFxGo">환율 넣고 다시 정리</button></div>':"");
  const b=$("aFxGo");if(b)b.onclick=()=>{
    const rates={...A.fx};
    for(const input of $("aFx").querySelectorAll("[data-fx]")){
      const raw=input.value.trim(),cur=input.dataset.fx,v=num(raw);
      if(!raw){delete rates[cur];continue}
      if(!Number.isFinite(v)||v<=0){$("aMsg").textContent=`${cur} 환율은 0보다 큰 수를 입력해 주세요.`;input.focus();return}
      rates[cur]=v;
    }
    try{FC.saveRates(rates);run()}
    catch(error){$("aMsg").textContent=error.message;FC.toast?.("환율을 저장하지 못했어요")}
  };
  const categories=Object.keys(A.rules["아빠_분류_Sorted"]);
  const reviewActions=t=>{
    if(!t.txKey||!t.c)return "";
    const choices=t.c>0?[["수입","매출","tint"],["기타수입","기타 사업수입",""],["환불","비용 환불",""],["이동","본인 이체",""],["개인","개인 입금",""]]:
      [["업무","업무 비용","tint"],["개인","개인",""],["이동","본인 이체",""]];
    const label=t.c>0?"비용 환불 시 분류":"업무 비용 분류";
    return `<span class="acts"><label>${label} <select aria-label="${label}">${categories.map(c=>`<option>${esc(c)}</option>`).join("")}</select></label>${choices.map(([value,name,cls])=>`<button type="button" class="btn small${cls?" "+cls:""}" data-b="${value}">${name}</button>`).join("")}</span>`;
  };
  function renderReviewItems(){
    const q=(A.chkQuery||"").trim().toLowerCase();
    const indexed=chk.map((t,i)=>[t,i]).filter(([t])=>!q||`${t.when} ${t.party} ${t.text} ${t.label} ${t.note}`.toLowerCase().includes(q));
    const limit=A.reviewLimit||80;
    const visible=indexed.slice(0,limit);
    const items=visible.map(([t,i])=>{
      const details=[t.source,t.party&&t.text!==t.party?t.text:"",t.label,t.note].filter(Boolean).join(" · ");
      const pill=t.c>0?'<span class="pill blue">입금</span>':'<span class="pill warn">확인</span>';
      return `<div class="item" data-i="${i}"><div class="item-head"><div class="item-meta">${pill}<span class="when">${esc(t.when.slice(5).replace("-","/"))}</span></div><span class="amt${t.c>0?" pos":""}">${t.c>0?"+":""}${esc(eur(t.c))}€</span></div><span class="what"><b>${esc(t.party||t.text)}</b></span><span class="sub">${esc(details)}</span>${reviewActions(t)}</div>`;
    });
    const remaining=indexed.length-visible.length;
    const more=remaining?`<div class="row"><button type="button" class="btn" style="flex:1" data-more>다음 ${Math.min(80,remaining)}건 보기 (남은 ${remaining}건)</button></div>`:"";
    const empty=q&&!items.length?`<div class="empty">'${esc(q)}'에 맞는 항목을 모두 정리했어요. <div class="row" style="justify-content:center"><button type="button" class="btn small tint" data-clear-q>전체 확인필요 보기 (${chk.length}건)</button></div></div>`:"";
    const list=$("aChkList");
    if(list)list.innerHTML=items.join("")+empty+more;
  }
  function renderReview(){
    if(!chk.length){$("aChk").innerHTML="";return}
    $("aChk").innerHTML=`<div class="chk-bar"><h3 class="month"><span>확인필요 ${chk.length}건</span></h3>${modeToggle()}<input type="search" class="chk-search" id="aChkFilter" placeholder="가맹점·메모 검색" value="${esc(A.chkQuery||"")}"></div><div id="aChkList"></div>`;
    const search=$("aChkFilter");
    if(search)search.oninput=e=>{A.chkQuery=e.target.value;renderReviewItems()};
    renderReviewItems();
  }
  if(A.reviewMode==="list")renderReview();else if(keepDeck)drawDeck();else renderDeck(chk);
  $("aChk").onclick=async e=>{
    if(D.busy||!A.out)return;
    const mode=e.target.closest("button[data-mode]");
    if(mode){A.reviewMode=mode.dataset.mode;try{localStorage.setItem("fieldcal.reviewMode",A.reviewMode)}catch(err){}if(A.reviewMode==="list")renderReview();else renderDeck(chk);return}
    if(A.reviewMode!=="list")return;
    if(e.target.closest("button[data-clear-q]")){
      A.chkQuery="";const s=$("aChkFilter");if(s)s.value="";renderReviewItems();return;
    }
    if(e.target.closest("button[data-more]")){
      A.reviewLimit=(A.reviewLimit||80)+80;renderReviewItems();return;
    }
    const button=e.target.closest("button[data-b]");
    if(!button)return;
    const item=button.closest(".item"),t=chk[Number(item.dataset.i)];
    if(!t?.txKey)return;
    const prevY=typeof window.scrollY==="number"?window.scrollY:0;
    const updated=await changeReview(async()=>{
      const existing=FC.pays.find(m=>m.txKey===t.txKey);
      const {currency,amount}=nativeMoney(t),biz=button.dataset.b;
      await FC.addPay({
        id:existing?.id||FC.uid(),txKey:t.txKey,signedAmount:amount,date:t.when,
        amount:Math.abs(amount),currency,merchant:t.party||t.text,biz,
        cat:["업무","환불"].includes(biz)?item.querySelector("select").value:button.textContent,
        method:t.source,memo:"연말 정리에서 표시",saved:new Date().toISOString()
      },{keepAnnual:true});
    },false);
    if(updated){
      window.scrollTo(0,prevY);
      const left=A.out.sheets.find(([k])=>k==="확인필요")[2].length;
      FC.toast?.(left?`분류했어요 · 남은 확인필요 ${left}건`:"확인필요 항목을 모두 정리했어요!");
    }
  };
  $("aOut").hidden=false;
  const candidates=A.out.rec.filter(r=>r[0].includes("후보"));
  const links=Object.entries(A.out.groups).map(([category,items])=>{
    const net=items.reduce((total,item)=>total+cents(Number(item[2])),0);
    return `<button class="btn tint" type="button" data-g="${esc(category)}">Sorted 가져오기 · ${esc(category)} (${items.length}건, 순액 ${esc(eur(net))}€)</button>`;
  });
  $("aCats").innerHTML=links.join("");
  $("aExportNote").textContent=A.out.compared
    ?"비용 CSV에는 Sorted에 없는 통장 거래만 담겨요(환불은 음수 차감). 해외 결제는 Sorted 승인 시 EU/EU 밖 여부와 VAT 0%를 확인해 주세요."
    :"Sorted 원본 ZIP을 함께 넣으면 누락된 비용만 골라 CSV로 만들어 드려요. 해외 결제는 승인 시 EU/EU 밖 여부와 VAT 0%를 확인해 주세요.";
  if(candidates.length){
    const items=candidates.map(r=>`<li>통장 ${esc(r[1])} · ${esc(r[3])} · ${esc(eur(cents(r[2])))}€ · ${esc(r[4])}<br>Sorted ${esc(r[5])} · ${esc(r[7])} · ${esc(eur(cents(r[6])))}€ · ${esc(r[8])}</li>`).join("");
    $("aCats").insertAdjacentHTML("afterbegin",`<details><summary>일치 후보 ${candidates.length}개 비교 · 비용 CSV에서 보류</summary><ul>${items}</ul></details>`);
  }
}

/* ── 확인필요 카드 넘기기: 오른쪽 = 업무(입금은 매출) · 왼쪽 = 개인 · 위 = 나중에 ──
   같은 가맹점은 한 장으로 묶고, 결정은 목록 버튼과 같은 방식(원거래키 결제 메모)으로 저장해요. */
const modeToggle=()=>`<span class="mode" role="group" aria-label="보기 방식"><button type="button" data-mode="deck" aria-pressed="${A.reviewMode!=="list"}">카드</button><button type="button" data-mode="list" aria-pressed="${A.reviewMode==="list"}">목록</button></span>`;
const GUESS={"물품 구매":"장비·소모품","주유":"교통","숙박(호스텔)":"숙박","숙박(호스텔·레지던스)":"숙박","보험":"보험·회비"};
const CHOICE={out:{right:["업무","업무"],left:["개인","개인"],extra:[["이동","본인 이체"]]},
  in:{right:["수입","매출"],left:["개인","개인 입금"],extra:[["기타수입","기타 사업수입"],["환불","비용 환불"],["이동","본인 이체"]]},
  tax:{right:["업무","부가세"],left:["개인","소득세·기타"],extra:[]}};
const D={cards:[],pos:0,hist:[],later:0,n:{yes:0,no:0},busy:false};
// 파일에 쓸 결과와 화면의 합계를 동일한 저장 완료 상태에서 함께 교체해요.
async function changeReview(change,keepDeck){
  if(D.busy||!A.out)return false;
  const current=revision;
  D.busy=true;
  A.out=null;
  $("aChk").inert=true;$("aOut").inert=true;$("aGo").disabled=true;
  $("aOut").setAttribute("aria-busy","true");
  $("aMsg").textContent="분류를 저장하고 결과에 반영하는 중…";
  let failure="";
  try{
    try{await change(current)}
    catch(error){failure=error.message||"분류를 저장하지 못했어요."}
    if(current!==revision)return false;
    // 여러 건 중 일부만 저장됐다면 실제 저장된 결제로 큐와 합계를 다시 구성해요.
    await calculate(current,true,keepDeck&&!failure);
    if(current!==revision)return false;
    if(failure){$("aMsg").textContent=failure+" 저장된 거래를 기준으로 다시 표시했어요.";FC.toast?.(failure)}
    return Boolean(A.out)&&!failure;
  }catch(error){
    if(current===revision){
      invalidate();
      $("aMsg").textContent="최신 결과를 계산하지 못했어요. 정리하기를 다시 눌러주세요.";
    }
    return false;
  }finally{
    D.busy=false;
    $("aChk").inert=false;$("aOut").inert=false;$("aGo").disabled=false;
    $("aOut").removeAttribute("aria-busy");
  }
}
const normKey=t=>(t.party||t.text||"").toUpperCase().replace(/[0-9*#/\\.,:;_-]+/g," ").replace(/\s+/g," ").trim().split(" ").slice(0,3).join(" ");
function renderDeck(chk){
  const groups=new Map();
  for(const t of chk){if(!t.txKey||!t.c)continue;const k=(t.c>0?"in|":"out|")+normKey(t);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(t)}
  D.cards=[...groups.values()].sort((a,b)=>Math.abs(b.reduce((x,t)=>x+t.c,0))-Math.abs(a.reduce((x,t)=>x+t.c,0))).map(ts=>{
    const t=ts[0],tax=t.c<0&&/세무서/.test(t.label),type=tax?"tax":t.c>0?"in":"out";
    return{ts,type,cat:tax?"부가세 납부":(GUESS[t.label.replace(" (휴무·개인 기간)","")]||(t.c<0&&/교통|택시|항공|기차/.test(t.label)?"교통":/숙박/.test(t.label)?"숙박":"기타"))}});
  D.pos=0;D.hist=[];D.later=0;D.n={yes:0,no:0};
  D.skipped=chk.length-D.cards.reduce((a,c)=>a+c.ts.length,0);
  drawDeck();
}
function cardHTML(c,top){
  const t=c.ts[0],sum=c.ts.reduce((x,y)=>x+y.c,0),n=c.ts.length,ch=CHOICE[c.type];
  const cats=Object.keys(A.rules["아빠_분류_Sorted"]).filter(k=>c.type==="tax"||k!=="부가세 납부");
  const rows=c.ts.slice(0,4).map(x=>`<li><span>${esc(x.when.slice(5).replace("-","/"))} · ${esc(x.source)}</span><span class="amt${x.c>0?" pos":""}">${x.c>0?"+":""}${esc(eur(x.c))}€${x.cur!=="EUR"&&x.orig!=null?` <small>(${esc(Math.abs(x.orig))} ${esc(x.cur)})</small>`:""}</span></li>`).join("")+(n>4?`<li class="more">외 ${n-4}건</li>`:"");
  const chips=c.type==="tax"?"":`<div class="chips" role="radiogroup" aria-label="${c.type==="in"?"비용 환불일 때 분류":"업무일 때 분류"}">${cats.map(k=>`<button type="button" class="chip" data-cat="${esc(k)}" aria-pressed="${k===c.cat}">${esc(k)}</button>`).join("")}</div>`;
  return `<article class="sw${top?" top":""}" ${top?`tabindex="0" aria-label="${esc(t.party||t.text)} 카드. 오른쪽은 ${ch.right[1]}, 왼쪽은 ${ch.left[1]}"`:'aria-hidden="true"'}>
    <div class="stamp yes">${ch.right[1]}</div><div class="stamp no">${ch.left[1]}</div>
    <p class="who">${esc(t.party||t.text||"(이름 없음)")}</p>
    <p class="big${sum>0?" pos":""}">${sum>0?"+":""}${esc(eur(sum))}€${n>1?` <small>${n}건</small>`:""}</p>
    <p class="why">${esc(t.label)}${t.note?" · "+esc(t.note):""}</p>
    <ul class="dates">${rows}</ul>${chips}</article>`;
}
function drawDeck(){
  const box=$("aChk"),c=D.cards[D.pos],nx=D.cards[D.pos+1],ch=c?CHOICE[c.type]:CHOICE.out,left=D.cards.length-D.pos;
  if(!D.cards.length&&!D.skipped){box.innerHTML="";return}
  box.innerHTML=`<div class="deckcard"><div class="chk-bar"><h3 class="month"><span>확인필요 카드</span></h3>${modeToggle()}</div>
    <p class="hint">오른쪽은 <b>${esc(ch.right[1])}</b> · 왼쪽은 <b>${esc(ch.left[1])}</b> · 위는 나중에 (같은 가맹점은 묶여 있어요)</p>
    <div class="prog"><span style="width:${D.cards.length?Math.round(100*D.pos/D.cards.length):100}%"></span></div>
    <p class="count">${left>0?`남은 카드 ${left}장`:"다 넘겼어요"} · 업무·수입 ${D.n.yes} · 개인·이체 ${D.n.no}${D.later?` · 나중에 ${D.later}`:""}${D.skipped?` · 목록 확인 ${D.skipped}건`:""}</p>
    <div class="deck" id="deck">${c?(nx?cardHTML(nx,false):"")+cardHTML(c,true):`<div class="fin"><b>다 넘겼어요</b><span class="note">표시한 내용은 결제 메모에 저장됐어요.</span><button class="btn main" type="button" data-x="recalc">결과 다시 계산</button></div>`}</div>
    ${c?`<div class="row deckbtns"><button class="btn danger" type="button" data-d="left">← ${esc(ch.left[1])}</button><button class="btn" type="button" data-d="up" ${left<=1?"disabled":""}>나중에</button><button class="btn main" type="button" data-d="right">${esc(ch.right[1])} →</button></div>
    ${ch.extra.length?`<div class="extra">${ch.extra.map(([v,name])=>`<button class="btn small" type="button" data-x="pick" data-v="${v}">${esc(name)}</button>`).join("")}</div>`:""}`:""}
    <div class="row"><button class="btn small" type="button" data-x="undo" ${D.hist.length?"":"disabled"}>↶ 되돌리기</button></div></div>`;
  const top=box.querySelector(".sw.top");if(top)dragCard(top);
  box.querySelectorAll("[data-d]").forEach(b=>b.onclick=()=>decide(b.dataset.d));
  box.querySelectorAll("[data-x=pick]").forEach(b=>b.onclick=()=>decide("pick",b.dataset.v,b.textContent));
  box.querySelectorAll("[data-x=undo]").forEach(b=>b.onclick=undo);
  box.querySelectorAll("[data-x=recalc]").forEach(b=>b.onclick=async()=>{await calculate(revision,true);FC.toast?.("결과를 다시 계산했어요")});
  if(c)box.querySelectorAll(".sw.top .chip").forEach(b=>b.onclick=e=>{e.stopPropagation();c.cat=b.dataset.cat;box.querySelectorAll(".sw.top .chip").forEach(x=>x.setAttribute("aria-pressed",String(x===b)))});
}
function dragCard(el){
  let x0=0,y0=0,dx=0,dy=0,on=false;
  el.addEventListener("pointerdown",e=>{
    if(e.target.closest("button"))return;
    const dl=e.target.closest(".dates");if(dl&&dl.scrollHeight>dl.clientHeight)return;
    on=true;x0=e.clientX;y0=e.clientY;el.setPointerCapture?.(e.pointerId);el.style.transition="none";
  });
  el.addEventListener("pointermove",e=>{if(!on)return;dx=e.clientX-x0;dy=Math.min(0,e.clientY-y0);el.style.transform=`translate(${dx}px,${dy}px) rotate(${dx/18}deg)`;
    el.querySelector(".yes").style.opacity=Math.max(0,Math.min(1,dx/110));el.querySelector(".no").style.opacity=Math.max(0,Math.min(1,-dx/110))});
  const end=()=>{if(!on)return;on=false;el.style.transition="";
    if(dx>100)decide("right");else if(dx<-100)decide("left");else if(dy<-110&&Math.abs(dx)<80)decide("up");
    else{el.style.transform="";el.querySelector(".yes").style.opacity=0;el.querySelector(".no").style.opacity=0}dx=dy=0};
  el.addEventListener("pointerup",end);el.addEventListener("pointercancel",end);
}
async function decide(dir,value,label){
  if(D.busy||!A.out||D.pos>=D.cards.length)return;
  if(dir==="up"&&D.cards.length-D.pos<=1){FC.toast?.("마지막 카드예요 · 분류하거나 목록에서 건너뛸 수 있어요");return}
  const c=D.cards[D.pos],ch=CHOICE[c.type],el=document.querySelector("#deck .sw.top");
  const move=dir==="pick"?(["수입","기타수입","업무","환불"].includes(value)?"right":"left"):dir;
  if(el){el.style.transform=`translate(${move==="right"?"140%":move==="left"?"-140%":"0"},${move==="up"?"-130%":"0"}) rotate(${move==="right"?18:move==="left"?-18:0}deg)`;el.style.opacity="0";
    const st=el.querySelector(move==="left"?".no":".yes");if(move!=="up"&&st){if(dir==="pick"&&label)st.textContent=label;st.style.opacity=1}}
  const done=[],wasDeferred=Boolean(c._later);
  const animation=matchMedia("(prefers-reduced-motion:reduce)").matches?Promise.resolve():new Promise(resolve=>setTimeout(resolve,220));
  const updated=await changeReview(async current=>{
    if(dir==="up"){if(!c._later){c._later=true;D.later++}D.cards.push(c)}
    else{
      const [biz,name]=dir==="pick"?[value,label]:ch[dir];
      for(const t of c.ts){
        if(current!==revision)return;
        const prev=FC.pays.find(m=>m.txKey===t.txKey),{currency,amount}=nativeMoney(t);
        const memo={id:prev?.id||FC.uid(),txKey:t.txKey,signedAmount:amount,date:t.when,amount:Math.abs(amount),currency,merchant:t.party||t.text,biz,
          cat:biz==="업무"||biz==="환불"?c.cat:name,method:t.source,memo:"연말 정리에서 표시",saved:new Date().toISOString()};
        await FC.addPay(memo,{keepAnnual:true});
        done.push({id:memo.id,prev:prev?{...prev}:null});
      }
      if(current!==revision)return;
      if(wasDeferred){c._later=false;D.later=Math.max(0,D.later-1)}
      if(move==="left")D.n.no+=c.ts.length;else D.n.yes+=c.ts.length;
    }
    D.hist.push({dir,done,n:c.ts.length,move,wasDeferred,card:c});D.pos++;
    await animation;
  },true);
  if(!updated)return;
  if(D.pos===D.cards.length)FC.toast?.(D.skipped?`목록에서 확인할 거래 ${D.skipped}건이 남았어요`:"확인필요 항목을 모두 정리했어요!");
  document.querySelector("#deck .sw.top")?.focus({preventScroll:true});
}
async function undo(){
  const h=D.hist.at(-1);if(!h)return;
  await changeReview(async current=>{
    if(h.dir==="up"){
      D.cards.pop();if(!h.wasDeferred){h.card._later=false;D.later=Math.max(0,D.later-1)}
    }else{
      for(const {id,prev} of h.done){
        if(current!==revision)return;
        if(prev)await FC.addPay(prev,{keepAnnual:true});else await FC.delPay(id,{keepAnnual:true,quiet:true});
      }
      if(current!==revision)return;
      if(h.wasDeferred){h.card._later=true;D.later++}
      if(h.move==="left")D.n.no-=h.n;else D.n.yes-=h.n;
    }
    D.hist.pop();D.pos--;
  },true);
}
document.addEventListener("keydown",e=>{
  if($("tab-year").hidden||A.reviewMode==="list"||!D.cards.length||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
  const k={ArrowRight:"right",ArrowLeft:"left",ArrowUp:"up"}[e.key];
  if(k){e.preventDefault();decide(k)}else if(e.key==="z"&&(e.ctrlKey||e.metaKey)){e.preventDefault();undo()}
});
async function save(name,data){
  try{
    $("aMsg").textContent=await FC.downloadFile(name,data);
  }catch(error){
    $("aMsg").textContent=error?.code==="declined"?"저장을 취소했어요":"파일을 저장하지 못했어요. 브라우저 다운로드 권한을 확인해 주세요.";
  }
}
$("aXlsx").onclick=()=>A.out&&save(`${A.out.year}_연간정리.xlsx`,xlsx(A.out.sheets));
$("aPd").onclick=()=>A.out&&save(`일당_전체계산_검토용_${A.out.year}.csv`,A.out.pdCSV);
$("aCats").onclick=e=>{const b=e.target.closest("button[data-g]");if(b&&A.out)save(`Sorted_가져오기_${b.dataset.g.replace(/ /g,"_")}.csv`,toCSV(["Date","Description","Amount"],A.out.groups[b.dataset.g]))};
function setFileUI(id,outId,files){
  const el=$(outId),clr=document.querySelector?.(`button[data-clear="${id}"]`);
  const has=files.length>0;
  el.textContent=has?(files.length>1?`${files.length}개 선택됨 · `:``)+files.map(f=>f.name).join(", "):"선택된 파일 없음";
  el.classList?.toggle("has-files",has);
  if(clr)clr.hidden=!has;
}
$("aN26").onchange=e=>{A.files.n26=[...e.target.files];setFileUI("aN26","aN26n",A.files.n26);invalidate(true)};
$("aWise").onchange=e=>{A.files.wise=[...e.target.files];setFileUI("aWise","aWisen",A.files.wise);invalidate(true)};
$("aSorted").onchange=e=>{A.files.sorted=e.target.files[0]||null;setFileUI("aSorted","aSortedn",A.files.sorted?[A.files.sorted]:[]);invalidate(true)};
document.querySelectorAll("button[data-clear]").forEach(btn=>{
  btn.onclick=()=>{
    const id=btn.dataset.clear,input=$(id);
    if(input)input.value="";
    if(id==="aN26"){A.files.n26=[];setFileUI("aN26","aN26n",[])}
    else if(id==="aWise"){A.files.wise=[];setFileUI("aWise","aWisen",[])}
    else if(id==="aSorted"){A.files.sorted=null;setFileUI("aSorted","aSortedn",[])}
    invalidate(true);
  };
});
$("aGo").onclick=run;
const y=new Date().getFullYear();$("aYear").innerHTML=[y,y-1,y-2].map(v=>`<option>${v}</option>`).join("");
function showN26Period(){
  const year=$("aYear").value;
  const now=new Date();
  const end=Number(year)===now.getFullYear()?now:new Date(Number(year),11,31);
  const day=String(end.getDate()).padStart(2,"0"),month=String(end.getMonth()+1).padStart(2,"0");
  $("aN26Period").textContent=`01.01.${year} – ${day}.${month}.${year}`;
}
showN26Period();
$("aYear").onchange=()=>{showN26Period();invalidate(true)};
}
