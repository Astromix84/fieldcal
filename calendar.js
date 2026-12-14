if (!document.currentScript?.dataset.expired) {
document.currentScript.dataset.started = "true";
const COUNTRIES=[["DE","독일"],["FR","프랑스(파리권 외)"],["FR-PARIS","프랑스 파리권"],["NL","네덜란드"],["BE","벨기에"],["LU","룩셈부르크"],["AT","오스트리아"],["CH","스위스(베른 외)"],["CH-GENF","스위스 제네바"],["CH-BERN","스위스 베른"],["GB","영국(런던 외)"],["GB-LONDON","영국 런던"],["IT","이탈리아(로마 외)"],["IT-ROM","이탈리아 로마"],["ES","스페인(마드리드 외)"],["ES-MADRID","스페인 마드리드"],["PT","포르투갈"],["PL","폴란드(바르샤바 외)"],["PL-WARSCHAU","폴란드 바르샤바"],["CZ","체코"],["HU","헝가리"],["RO","루마니아"],["GR","그리스"],["HR","크로아티아"],["DK","덴마크"],["SE","스웨덴"],["NO","노르웨이"],["FI","핀란드"],["IE","아일랜드"],["TR","튀르키예(앙카라·이즈미르 외)"],["TR-ISTANBUL","튀르키예 이스탄불"],["SA","사우디(리야드·지다 외)"],["SA-RIAD","사우디 리야드"],["SA-DJIDDA","사우디 지다"],["AE","아랍에미리트"],["QA","카타르"],["KW","쿠웨이트"],["OM","오만"],["BH","바레인"],["KR","한국"],["CN","중국"],["JP","일본(도쿄 외)"],["JP-TOKIO","일본 도쿄"],["SG","싱가포르"],["IN","인도"],["US","미국"],["XX","목록에 없음(메모에 나라 적기)"]];
const CN=Object.fromEntries(COUNTRIES);
const STAY_H=["시작일","종료일","종류","나라코드","도시","현장","고객","숙소","아침제공","점심제공","저녁제공","메모","당일출장시간","기록ID","수정시각","날짜별설정"];
const PAY_H=["날짜","금액","통화","가맹점","구분","분류","결제수단","메모","원거래키","원거래부호금액","기록ID","수정시각","영수증","수동환율","공급자지역","부가세율","청구서일","별도결제확인","통장연결메모"];
const KEY="fieldcal.v1";
const $=id=>document.getElementById(id);
const S={stays:[],pays:[],db:null,mode:"local",dl:null,editStay:null,editPay:null};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const dnum=s=>{const [y,m,d]=s.split("-").map(Number);return Date.UTC(y,m-1,d)/864e5};
const shiftDate=(iso,days)=>new Date((dnum(iso)+days)*864e5).toISOString().slice(0,10);
const fmt=s=>{const [,m,d]=s.split("-");return Number(m)+"/"+Number(d)};
function dateCaption(start,end=start){
  const cross=start.slice(0,4)!==end.slice(0,4);
  const label=d=>{
    const year=cross||d.slice(0,4)!==today().slice(0,4)?d.slice(0,4)+"년 ":"";
    return year+Number(d.slice(5,7))+"월 "+Number(d.slice(-2))+"일 ("+"일월화수목금토"[new Date(d+"T12:00:00Z").getUTCDay()]+")";
  };
  return label(start)+(end===start?"":" ~ "+label(end));
}

let toastTimer=null;
function toast(msg){
  const el=$("toast");if(!el)return;
  el.textContent=msg;el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>el.classList.remove("show"),2200);
}

$("cc").innerHTML=COUNTRIES.map(([c,n])=>`<option value="${c}">${esc(n)}</option>`).join("");

const pendingIds={stays:new Set(),pays:new Set()};
let deviceIssue="",syncIssue="",recordIssue="";
let lastRecordText;
const editingOriginal={stays:null,pays:null};
function readLocalRecords(){
  try{
    const text=localStorage.getItem(KEY)||"";
    if(text===lastRecordText&&!recordIssue)return null;
    const data=text?JSON.parse(text):{stays:[],pays:[]};
    if(!Array.isArray(data?.stays)||!Array.isArray(data?.pays)||
       !data.stays.every(row=>validDate(row?.start)&&validDate(row?.end))||
       !data.pays.every(row=>validDate(row?.date)))throw new Error("record structure");
    recordIssue="";
    return {stays:data.stays,pays:data.pays,text};
  }catch(error){
    recordIssue="기기 기록을 읽지 못했어요. 원본 보호를 위해 저장을 중단했어요. 기존 백업과 브라우저 저장 권한을 확인해 주세요.";
    setState();throw new Error(recordIssue,{cause:error});
  }
}
function closeDeletedEditors(){
  let closed=false;
  if(S.editPay&&!S.pays.some(row=>row.id===S.editPay)){resetPay();closed=true}
  if(S.editStay&&!S.stays.some(row=>row.id===S.editStay)){resetStay();monthBoard.clearDraft();closed=true}
  if(closed)toast("고치던 기록이 삭제되어 입력칸을 비웠어요");
}
function syncLocalRecords(){
  if(S.mode!=="local")return false;
  const data=readLocalRecords();
  if(!data)return false;
  S.stays=data.stays;S.pays=data.pays;lastRecordText=data.text;
  closeDeletedEditors();render();checkSendReminder(false);
  window.FieldCalAnnual?.invalidate?.(true);
  return true;
}
// IndexedDB's exclusive read/write transaction also serializes tabs on browsers without Web Locks.
let lockDatabase;
async function withLatestRecords(action){
  if(S.mode!=="local")return action();
  const run=()=>{syncLocalRecords();return action()};
  if(navigator.locks)return navigator.locks.request(KEY,run);
  if(!lockDatabase){
    lockDatabase=new Promise((resolve,reject)=>{
      const open=indexedDB.open("fieldcal.record-lock",1);
      open.onupgradeneeded=()=>open.result.createObjectStore("writes");
      open.onsuccess=()=>resolve(open.result);
      open.onerror=()=>reject(open.error);
    }).catch(error=>{lockDatabase=null;throw error});
  }
  const db=await lockDatabase;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("writes","readwrite"),store=tx.objectStore("writes");
    let started=false,finished=false,value,failure;
    tx.oncomplete=()=>failure?reject(failure):resolve(value);
    tx.onabort=()=>reject(tx.error||new Error("기기 저장을 다시 시도해 주세요."));
    function hold(){
      if(finished)return;
      store.get(KEY).onsuccess=()=>{
        if(!started){
          started=true;
          Promise.resolve().then(run).then(result=>{value=result},error=>{failure=error}).finally(()=>{finished=true});
        }
        hold();
      };
    }
    hold();
  });
}
function writeStored(key,value){
  const text=JSON.stringify(value);
  try{localStorage.setItem(key,text);deviceIssue=""}
  catch(error){
    deviceIssue="기기에 저장하지 못했어요. 저장 공간과 브라우저의 저장 권한을 확인해 주세요.";
    setState();
    throw new Error(deviceIssue,{cause:error});
  }
  return text;
}
function saveLocal(stays=S.stays,pays=S.pays){
  // A remote snapshot must also preserve a damaged local original.
  if(S.mode==="db")readLocalRecords();
  lastRecordText=writeStored(KEY,{stays,pays});
}
let storageProtected=false,protectionRequested=false;
async function checkStorageProtection(request=false){
  if(storageProtected||(request&&protectionRequested))return;
  if(request)protectionRequested=true;
  try{
    const storage=navigator.storage;
    if(!storage)return;
    const granted=await storage.persisted?.() || (request && await storage.persist?.());
    if(granted){storageProtected=true;setState()}
  }catch{/* Storage permissions are optional; saving records is independent. */}
}
function setState(){
  const n=S.stays.length+S.pays.length,el=$("state"),issue=[recordIssue,deviceIssue,syncIssue].filter(Boolean).join(" ");
  el.classList.toggle("is-db",S.mode==="db");
  el.classList.toggle("has-issue",Boolean(issue));
  el.hidden=!issue;
  if(issue)el.textContent=issue;
  else el.innerHTML=S.mode==="db"
    ?`<i class="dot" aria-hidden="true"></i><b>자동 동기화</b> · ${n}건`
    :`<i class="dot" aria-hidden="true"></i><b>기기에 저장</b> ${n}건`;
  $("storageHint").textContent=storageProtected?"기록 자동 삭제 방지가 켜져 있어요. 기기를 바꾸기 전에는 전체 백업 파일을 받아 두세요.":"브라우저 데이터를 지우거나 기기를 바꾸기 전에 전체 백업 파일을 받아 두세요.";
}
$("state").onclick=()=>{
  renderLastSend();
  $("storageTitle").textContent=S.mode==="db"?"동기화한 기록":"이 기기에 저장한 기록";
  $("recordCount").textContent="일정 "+S.stays.length+"건 + 지출·통장 거래 "+S.pays.length+"건 = 총 "+(S.stays.length+S.pays.length)+"건";
  $("backupCount").textContent=$("fullStatus").textContent;
  $("storageInfo").returnValue="";$("storageInfo").showModal();
};
$("storageInfo").onclose=()=>{if($("storageInfo").returnValue==="backup")showTab("send")};

async function changeRecord(col,id,obj,opts){
  if(S.mode==="local"&&!opts?.locked){
    return withLatestRecords(()=>changeRecord(col,id,obj,{...opts,locked:true}));
  }
  if(pendingIds[col].has(id))throw new Error("이 기록을 저장하는 중이에요. 잠시 뒤 다시 시도해 주세요.");
  const current=S[col].find(row=>row.id===id);
  if(opts?.expected&&!current)throw new Error("이미 삭제된 기록이에요. 새로 적으려면 다시 저장해 주세요.");
  if((opts?.expected&&JSON.stringify(opts.expected)!==JSON.stringify(current))||(opts?.expectNew&&current)){
    throw new Error("다른 작업에서 기록을 변경했어요. 최신 기록을 다시 열어 주세요.");
  }
  if(col==="pays"&&obj?.txKey&&S.pays.some(row=>row.id!==id&&row.txKey===obj.txKey)){
    throw new Error("이미 분류된 거래가 있어요. 새 목록을 확인해 주세요.");
  }
  const db=S.mode==="db"?S.db:null;
  pendingIds[col].add(id);
  try{
    if(db){
      try{
        const doc=db.collection(col).doc(id);
        if(obj)await doc.set(obj);else await doc.delete();
        syncIssue="";
      }catch(error){
        syncIssue="서버에 변경을 저장하지 못했어요. 연결 상태를 확인한 뒤 다시 시도해 주세요.";
        setState();throw new Error(syncIssue,{cause:error});
      }
    }
    const next=S[col].slice(),index=next.findIndex(row=>row.id===id);
    if(obj){if(index<0)next.push(obj);else next[index]=obj}
    else if(index>=0)next.splice(index,1);
    try{
      saveLocal(col==="stays"?next:S.stays,col==="pays"?next:S.pays);
      if(obj)checkStorageProtection(true);
    }
    catch(error){
      if(!db)throw error;
      deviceIssue="서버에 저장했어요. 이 기기의 오프라인 사본을 갱신하려면 저장 공간과 권한을 확인해 주세요.";
    }
    const wasEmpty=!S.stays.length&&!S.pays.length;
    S[col]=next;if(!opts?.deferRender)render();
    if(wasEmpty||(!S.stays.length&&!S.pays.length))checkSendReminder(false);
    if(!opts?.keepAnnual)window.FieldCalAnnual?.invalidate?.();
  }finally{pendingIds[col].delete(id)}
}
function put(col,obj,opts){return changeRecord(col,obj.id,obj,opts)}
function saveReviewPays(records,isCurrent){
  return withLatestRecords(async()=>{
    const keys=new Set(S.pays.map(m=>m.txKey).filter(Boolean)),ids=new Set(S.pays.map(m=>m.id));
    for(const m of records){
      if(!m.txKey||keys.has(m.txKey)||ids.has(m.id))throw new Error("이미 분류된 거래가 있어요. 새 목록을 확인해 주세요.");
      keys.add(m.txKey);ids.add(m.id);
    }
    if(!isCurrent())return;
    if(S.mode==="db"){
      try{
        for(const m of records){
          if(!isCurrent())break;
          await put("pays",m,{keepAnnual:true,deferRender:true,expectNew:true});
        }
      }finally{render()}
      return;
    }
    const wasEmpty=!S.stays.length&&!S.pays.length;
    const next=S.pays.concat(records);
    saveLocal(S.stays,next);
    S.pays=next;
    checkStorageProtection(true);render();
    if(wasEmpty)checkSendReminder(false);
  });
}
async function del(col,id,opts){
  await changeRecord(col,id,null,opts);
  closeDeletedEditors();
  if(!opts?.quiet)toast("삭제했어요");
}
function toLocal(){
  S.mode="local";syncIssue="서버 동기화가 중단됐어요. ‘백업·복원’에서 기록을 백업해 주세요.";setState();
}

/* ── 현장 달력 ── */
const fS=$("fStay");
let endTouched=false,recentPresets=[],dateMode="",returnDate="",pendingPay=null;
const dirty=new Set();
const dateParts=[$("s1").parentElement,$("s2").parentElement,$("rangeInfo").parentElement];
function compactDates(on){
  dateParts.forEach(el=>el.hidden=on);
  $("changeDates").hidden=!on;
  if(on)$("changeDates").textContent=dateCaption(fS.start.value,fS.end.value||fS.start.value)+" · 날짜 변경";
}
$("changeDates").onclick=()=>compactDates(false);
function clearStayError(){
  const error=$("stayErr"),field=fS.querySelector('[aria-errormessage="stayErr"]');
  if(field){
    field.removeAttribute("aria-errormessage");field.removeAttribute("aria-invalid");
    $("tripReview").before(error);
  }
  error.textContent="";
}
function showStayError(field,message){
  clearStayError();
  if((field===fS.start||field===fS.end)&&!$("changeDates").hidden)compactDates(false);
  const error=$("stayErr");
  field.setAttribute("aria-invalid","true");field.setAttribute("aria-errormessage",error.id);
  field.after(error);error.textContent=message;
  field.focus({preventScroll:true});field.scrollIntoView({block:"center",behavior:"instant"});
}
for(const event of ["input","change"])fS.addEventListener(event,e=>{
  if(e.target.getAttribute("aria-errormessage")==="stayErr")clearStayError();
});
function conflict(o){
  return S.stays.find(s=>s.id!==o.id&&s.start<=o.end&&o.start<=s.end&&
    !(s.kind==="출장"&&o.kind==="출장"&&((s.start<s.end&&s.end===o.start)||(o.start<o.end&&o.end===s.start))));
}
function overlapText(o){
  const s=conflict(o);
  if(!s)return "";
  const first=s.start>o.start?s.start:o.start,last=s.end<o.end?s.end:o.end;
  const days=first===last?fmt(first):fmt(first)+" ~ "+fmt(last);
  return days+" · "+(s.site||s.kind)+" 일정과 겹쳐요.";
}
// A trip keeps its original start/end for lodging, travel days and cross-border handovers.
// Only exceptions to the common answers are stored, keyed by the actual calendar date.
const mealNames={b:"아침",l:"점심",d:"저녁"};
const hourNames={over8:"8시간 초과",upTo8:"8시간 이하",unknown:"아직 모름"};
function normalizeStayDays(value,start,end,lodging){
  if(value==null||value==="")return;
  const invalid=()=>{throw Error("날짜별 외출 시간과 식사 정보를 확인해 주세요.")};
  if(typeof value==="string"){
    try{value=JSON.parse(value)}catch{invalid()}
  }
  if(!value||typeof value!=="object"||Array.isArray(value))invalid();
  const days={};
  for(const [date,answers] of Object.entries(value)){
    if(!validDate(date)||date<start||date>end||!answers||typeof answers!=="object"||Array.isArray(answers))invalid();
    for(const [key,v] of Object.entries(answers)){
      if(key==="dayHours"){
        if(lodging!=="숙박없음"||typeof v!=="string"||!Object.hasOwn(hourNames,v))invalid();
      }else if(!Object.hasOwn(mealNames,key)||typeof v!=="boolean")invalid();
      (days[date]??={})[key]=v;
    }
  }
  return Object.keys(days).length?days:undefined;
}
function stayForDay(stay,date){
  const answers=stay.byDay?.[date];
  return answers?{...stay,...answers}:stay;
}
// The hidden form fields participate in the same tab's draft snapshot, including off-page dates.
function loadDayAnswers(stay){
  const days=stay?.byDay||{};
  $("stayDays").value=JSON.stringify(days);
  $("stayDaysStart").value=stay?.start||"";
  $("dailyHoursToggle").checked=Object.values(days).some(row=>Object.hasOwn(row,"dayHours"));
  $("dailyMealsToggle").checked=Object.values(days).some(row=>Object.keys(mealNames).some(key=>key in row));
  $("dailyHours").dataset.offset=$("dailyMeals").dataset.offset="0";
}
function dayAnswers(){
  const days=JSON.parse($("stayDays").value||"{}");
  const anchor=$("stayDaysStart"),start=fS.start.value;
  if(validDate(start)){
    if(dateMode==="move"&&validDate(anchor.value)&&anchor.value!==start){
      const delta=dnum(start)-dnum(anchor.value);
      const moved=Object.fromEntries(Object.entries(days).map(([date,row])=>[shiftDate(date,delta),row]));
      $("stayDays").value=JSON.stringify(moved);anchor.value=start;
      return moved;
    }
    anchor.value=start;
  }
  return days;
}
function saveDayAnswers(stay){
  if(stay.kind!=="출장")return;
  const days={};
  for(const [date,answers] of Object.entries(dayAnswers())){
    if(date<stay.start||date>stay.end)continue;
    for(const [key,v] of Object.entries(answers)){
      if(key==="dayHours"?!$("dailyHoursToggle").checked||stay.lodging!=="숙박없음":!$("dailyMealsToggle").checked)continue;
      if(stay[key]!==v)(days[date]??={})[key]=v;
    }
  }
  const overrides=normalizeStayDays(days,stay.start,stay.end,stay.lodging);
  if(stay.start===stay.end)Object.assign(stay,overrides?.[stay.start]);
  else if(overrides)stay.byDay=overrides;
}
function renderDayRows(type,enabled,start,count,days){
  const hours=type==="Hours",box=$("daily"+type),toggle=$(box.id+"Toggle");
  toggle.parentElement.hidden=!enabled||(count===1&&!toggle.checked);
  const active=enabled&&toggle.checked;
  $("common"+type).hidden=active;box.hidden=!active;
  if(!active){box.replaceChildren();return}
  // Render one week at a time even if the date picker briefly spans many years.
  const offset=Math.min(Number(box.dataset.offset)||0,Math.floor((count-1)/7)*7);
  box.dataset.offset=String(offset);
  const rows=[];
  for(let i=offset;i<Math.min(count,offset+7);i++){
    const iso=shiftDate(start,i),day=days[iso]||{},label=fmt(iso);
    if(hours){
      const value=day.dayHours??fS.dayHours.value;
      rows.push(`<label class="daily-line">${label}<select data-stay-day="${iso}" data-stay-field="dayHours" aria-label="${iso} 외출 시간">${Object.entries(hourNames).map(([v,title])=>`<option value="${v}"${v===value?" selected":""}>${title}</option>`).join("")}</select></label>`);
    }else{
      rows.push(`<div class="daily-line"><b>${label}</b><div class="checks" role="group" aria-label="${iso} 포함된 식사">${Object.entries(mealNames).map(([key,title])=>`<label><input type="checkbox" data-stay-day="${iso}" data-stay-field="${key}"${(day[key]??fS[key].checked)?" checked":""}><span>${title}</span></label>`).join("")}</div></div>`);
    }
  }
  if(count>7)rows.unshift(`<div class="daily-pager"><button type="button" class="btn small" data-days-page="-7" ${offset?"":"disabled"}>이전</button><span role="status">${offset+1}~${Math.min(count,offset+7)} / ${count}일</span><button type="button" class="btn small" data-days-page="7" ${offset+7>=count?"disabled":""}>다음</button></div>`);
  box.innerHTML=rows.join("");
}
function syncDailyControls(){
  const start=fS.start.value,end=fS.end.value||start;
  const count=validDate(start)&&validDate(end)&&end>=start?dnum(end)-dnum(start)+1:0;
  const enabled=kindNow()==="출장"&&count>0,days=dayAnswers();
  renderDayRows("Hours",enabled&&fS.lodging.value==="숙박없음",start,count,days);
  renderDayRows("Meals",enabled,start,count,days);
  const byDate=count>1&&$("dailyMealsToggle").checked;
  $("mealLabel").textContent=byDate?"날마다 포함된 식사를 골라 주세요":"숙박비나 출장비에 어떤 식사가 포함됐나요?";
  $("mealScope").hidden=byDate||count<=1;
  $("mealScope").textContent=byDate||count<=1?"":`선택한 ${count}일에 모두 적용돼요.`;
}
fS.addEventListener("click",e=>{
  const btn=e.target.closest("[data-days-page]");if(!btn)return;
  const box=btn.closest(".daily-rows");
  box.dataset.offset=String(Number(box.dataset.offset)+Number(btn.dataset.daysPage));
  syncDailyControls();box.querySelector("select,input")?.focus({preventScroll:true});
});
function dateNotice(){
  const note=$("overlapNote"),s=fS.start.value,e=fS.end.value||s,orig=editingOriginal.stays;
  const change=orig&&(orig.start!==s||orig.end!==e)?fmt(orig.start)+"~"+fmt(orig.end)+" → "+fmt(s)+"~"+fmt(e)+" ("+(dnum(e)-dnum(s)+1)+"일)":"";
  const unknown=v=>!["over8","upTo8"].includes(v);
  const base=unknown(fS.dayHours.value);
  let missing=base&&s&&e>=s?dnum(e)-dnum(s)+1:0;
  if(!$("dailyHours").hidden){
    for(const [date,row] of Object.entries(dayAnswers())){
      if(date>=s&&date<=e&&row.dayHours)missing+=Number(unknown(row.dayHours))-Number(base);
    }
  }
  note.textContent=s&&e>=s?[change,overlapText({id:S.editStay,start:s,end:e,kind:kindNow()}),missing&&usesDayHours(kindNow(),s,e,fS.lodging.value)?`외출 시간을 나중에 입력하면 ${missing}일분의 일당을 계산해요.`:""].filter(Boolean).join(" · "):"";
  note.hidden=!note.textContent;
}
function kindNow(){return fS.kind.value}
function usesDayHours(kind,start,end,lodging){
  return kind==="출장"&&Boolean(start)&&(start===(end||start)||lodging==="숙박없음");
}
function savedDayHours(kind,start,end,lodging,value){
  if(!usesDayHours(kind,start,end,lodging))return "";
  return ["over8","upTo8"].includes(value)?value:"unknown";
}
function syncKind(){
  syncDailyControls();
  dateNotice();
  const kind=kindNow(),trip=kind==="출장";
  document.querySelectorAll("#fStay .trip-only").forEach(el=>el.hidden=!trip);
  const dailyReturn=trip&&fS.lodging.value==="숙박없음";
  const multipleDailyTrips=dailyReturn&&fS.start.value&&fS.end.value>fS.start.value;
  $("dayHoursField").hidden=!usesDayHours(kind,fS.start.value,fS.end.value,fS.lodging.value);
  $("dayHoursLabel").textContent=multipleDailyTrips?"출장으로 집을 비운 시간이 매일 8시간을 넘었나요?":"출장으로 집을 비운 시간이 8시간을 넘었나요?";
  $("dayHelp").hidden=trip||kind==="재택";
  const durLabels=trip&&!dailyReturn?{"1":"1박2일","2":"2박3일","4":"4박5일"}:{"1":"2일","2":"3일","4":"5일"};
  const info=$("rangeInfo"),s=fS.start.value,e=fS.end.value||s;
  const duration=s&&e>=s?dnum(e)-dnum(s):-1;
  // A duration needs an explicit first day, especially when viewing another month.
  $("dateQuick").hidden=!s;
  document.querySelectorAll("#dateQuick button[data-dur]").forEach(b=>{
    const dur=b.dataset.dur;
    if(durLabels[dur])b.textContent=durLabels[dur];
    if(dur==="today"){b.hidden=s===today();b.textContent="오늘로 변경";b.removeAttribute("aria-pressed");return}
    if(dur==="0")b.textContent=s===today()?"오늘 하루":"첫날 하루만";
    const pressed=duration===Number(dur);
    b.setAttribute("aria-pressed",String(pressed));
  });
  info.classList.remove("is-err");
  if(s&&e&&e>=s){
    const n=dnum(e)-dnum(s)+1;
    const firstDay=new Date(s+"T00:00:00Z").getUTCDay();
    const weekend=kind==="재택"&&(firstDay===0||firstDay+duration>=6);
    info.textContent=dateCaption(s,e)+" · "+(n===1?"당일":n+"일")+(weekend&&n>1?" · 주말 포함":"");
  }else if(s&&e&&e<s){
    info.textContent="끝날이 첫날보다 빨라요";
    info.classList.add("is-err");
  }else{
    info.textContent="";
  }
}
function syncDraft(jumpMonth=false){
  syncKind();
  monthBoard.setDraftRange(fS.start.value,fS.end.value,{jumpMonth});
}
function onStartChange(){
  const orig=editingOriginal.stays;
  if(dateMode==="move"&&orig&&validDate(fS.start.value))fS.end.value=shiftDate(fS.start.value,dnum(orig.end)-dnum(orig.start));
  else if(fS.start.value&&(!endTouched||!fS.end.value))fS.end.value=fS.start.value;
  syncDraft(true);
}
$("s1").addEventListener("input",onStartChange);
$("s1").addEventListener("change",onStartChange);
function onEndChange(){endTouched=true;syncDraft()}
$("s2").addEventListener("input",onEndChange);
$("s2").addEventListener("change",onEndChange);
fS.addEventListener("change",e=>{
  const el=e.target,{stayDay,stayField}=el.dataset;
  if(!stayDay){syncKind();return}
  const days=dayAnswers();
  (days[stayDay]??={})[stayField]=el.type==="checkbox"?el.checked:el.value;
  $("stayDays").value=JSON.stringify(days);dateNotice();
});
$("dateQuick").addEventListener("click",e=>{
  const btn=e.target.closest("button[data-dur]");if(!btn)return;
  const dur=btn.dataset.dur;
  if([fS.start,fS.end].some(x=>x.hasAttribute("aria-errormessage")))clearStayError();
  if(dur==="today"){
    const t=today();fS.start.value=t;fS.end.value=t;endTouched=false;
  }else{
    const base=fS.start.value||today();
    const d=Number(dur);
    fS.start.value=base;fS.end.value=shiftDate(base,d);endTouched=d>0;
  }
  syncDraft(true);
});
$("recentSites").addEventListener("click",e=>{
  const btn=e.target.closest("button[data-preset]");if(!btn)return;
  const p=recentPresets[Number(btn.dataset.preset)];if(!p)return;
  fS.kind.value="출장";
  fS.country.value=p.country||"DE";
  fS.city.value=p.city||"";
  fS.site.value=p.site||"";
  fS.client.value=p.client||"";
  if(fS.dataset.phase==="1"&&(p.city||p.client)){
    $("extraPlace").setAttribute("aria-expanded","true");$("extraPlace").textContent="도시와 고객사 접기";
  }
  if(fS.site.hasAttribute("aria-errormessage"))clearStayError();
  fS.lodging.value=p.lodging||"직접결제";
  syncKind();
  toast(`'${p.site}' 정보를 채웠어요 · 날짜만 확인하세요`);
});
function resetStay(prefill){
  S.homeStay=null;
  $("mealHelp").open=false;
  clearStayError();
  entry.finishTrip();
  clearDraftData("stays");dateMode="";compactDates(false);fS.reset();S.editStay=null;editingOriginal.stays=null;endTouched=false;$("stayTitle").textContent="일정 적기";$("stayCancel").hidden=true;$("stayErr").textContent="";
  const last=[...S.stays].filter(x=>x.kind==="출장").sort((a,b)=>b.start.localeCompare(a.start))[0];
  fS.start.value=prefill?.start||today();fS.end.value=prefill?.start||today();
  loadDayAnswers();
  fS.country.value=prefill?.country||(ui.prefs.country==="recent"?last?.country||"DE":ui.prefs.country);
  if(ui.prefs.lodging!=="ask")fS.lodging.value=ui.prefs.lodging;
  else entry.prepareLodging();
  syncKind();
}
fS.addEventListener("submit",async e=>{
  e.preventDefault();
  if(entry.stage&&entry.stage<4){entry.tripNext();return}
  const kind=kindNow(),start=fS.start.value,end=fS.end.value||start;
  clearStayError();
  if(!start)return showStayError(fS.start,"첫날을 골라주세요");
  if(!validDate(start)||!validDate(end))return showStayError(!validDate(start)?fS.start:fS.end,"첫날과 끝날에 연도 네 자리의 날짜를 적어주세요.");
  if(end<start)return showStayError(fS.end,"끝날이 첫날보다 빨라요");
  if(kind==="출장"&&!fS.site.value.trim())return showStayError(fS.site,"현장 이름을 적어주세요");
  if(kind==="출장"&&!fS.lodging.value&&end!==start)return showStayError(fS.lodging,"숙소를 선택해 주세요.");
  if(kind==="출장"&&!fS.lodging.value)fS.lodging.value="숙박없음";
  const trip=kind==="출장",wasEdit=!!S.editStay,original=editingOriginal.stays;
  if(wasEdit&&original?.id!==S.editStay){$("stayErr").textContent="편집할 일정을 다시 열어 주세요.";return}
  const o={id:S.editStay||uid(),kind,start,end,country:trip?fS.country.value:"DE",city:trip?fS.city.value.trim():"",site:trip?fS.site.value.trim():"",client:trip?fS.client.value.trim():"",lodging:trip?fS.lodging.value:"",b:trip&&fS.b.checked,l:trip&&fS.l.checked,d:trip&&fS.d.checked,memo:fS.memo.value.trim(),dayHours:savedDayHours(kind,start,end,fS.lodging.value,fS.dayHours.value),saved:new Date().toISOString()};
  const save=$("staySave");if(save.disabled)return;save.disabled=true;
  try{
    saveDayAnswers(o);
    const check=overlapText(o);
    if(check&&!confirm(check+" 그래도 저장할까요?"))return;
    await withLatestRecords(()=>{
      if(check!==overlapText(o))throw Error("일정이 달라졌어요. 다시 확인해 주세요.");
      return put("stays",o,{locked:true,expected:original,expectNew:!wasEdit});
    });
    const todayEntry=(wasEdit&&S.homeStay===o.id||entry.stage||$("tab-cal").classList.contains("simple-day"))&&o.start<=today()&&o.end>=today();
    resetStay();fS.hidden=true;$("openStay").hidden=false;monthBoard.clearDraft();monthBoard.showSaved(o.start);
    if(todayEntry&&(ui.prefs.mode==="record"||ui.active==="today")){showTab("today");toast(kind+" 일정을 저장했어요.");vibrateStep();return}
    $("calBoard").scrollIntoView({block:"start"});
    if($("calDayDetail").getBoundingClientRect().top>innerHeight-120)$("calDayDetail").scrollIntoView({block:"center"});
    $("calDayDetail").insertAdjacentHTML("afterbegin",'<strong class="savedText" role="status">저장했어요</strong>');
  }
  catch(error){$("stayErr").textContent=error.message+(wasEdit&&!S.editStay?"":" 입력 내용은 그대로예요.")}
  finally{save.disabled=false}
});
$("openStay").onclick=()=>{
  if(!dirty.has("stays")&&!S.editStay){
    const now=today();
    fS.start.value=fS.end.value=monthBoard.visibleMonth===now.slice(0,7)?now:"";
    endTouched=false;syncKind();
  }
  compactDates(false);$("stayCancel").hidden=false;goToStayForm();
};
$("stayCancel").onclick=()=>{
  const fromToday=!!S.homeStay&&S.homeStay===S.editStay&&ui.active==="cal";
  resetStay();fS.hidden=true;monthBoard.clearDraft();$("openStay").hidden=false;
  if(fromToday)showTab("today");
};
$("backYear").onclick=async()=>{
  showTab("year");$("backYear").hidden=true;
  await window.FieldCalAnnual.run();
  const review=$("aCalendarAudit");
  if(review){review.open=true;review.scrollIntoView({block:"center"})}
};
function goToStayForm(){
  $("startTrip").hidden=!!S.editStay;
  fS.hidden=false;$("openStay").hidden=true;
  $("stayTitle").focus({preventScroll:true});
  const top=fS.getBoundingClientRect().top;
  fS.scrollIntoView({behavior:ui.motionOff()||Math.abs(top)>innerHeight?"instant":"smooth"});
}
function editStay(id,mode=""){
  const o=S.stays.find(x=>x.id===id);if(!o)return;
  const keep=dirty.has("stays")&&S.editStay===id;
  if(!keep&&!leaveDraft("stays"))return;
  entry.finishTrip();
  dateMode=mode;compactDates(false);
  if(!keep){
  editingOriginal.stays=o;$("stayErr").textContent="";
  S.editStay=id;endTouched=o.end!==o.start;fS.kind.value=o.kind;fS.start.value=o.start;fS.end.value=o.end;fS.country.value=o.country||"DE";fS.city.value=o.city||"";fS.site.value=o.site||"";fS.client.value=o.client||"";fS.lodging.value=o.lodging||"직접결제";fS.b.checked=!!o.b;fS.l.checked=!!o.l;fS.d.checked=!!o.d;fS.memo.value=o.memo||"";
  fS.dayHours.value=o.dayHours||"unknown";
  loadDayAnswers(o);
  }
  $("startTrip").hidden=true;
  $("stayTitle").textContent=mode==="move"?"일정 전체 옮기기":mode==="end"?"마지막 날 변경":"일정 수정";$("stayCancel").hidden=false;syncDraft(true);
  if(mode){fS.hidden=false;$("openStay").hidden=true;$("calBoard").scrollIntoView();toast(mode==="end"?"새 마지막 날을 누르세요":"옮길 첫날을 누르세요")}
  else goToStayForm();
}
function nextFrom(id){
  const o=S.stays.find(x=>x.id===id);if(!o)return;
  if(!leaveDraft("stays"))return;
  resetStay({start:o.end});fS.kind.value="출장";fS.client.value=o.client||"";
  $("stayTitle").textContent=`${fmt(o.end)}에 이동한 다음 현장`;$("stayCancel").hidden=false;syncDraft(true);goToStayForm();fS.site.focus({preventScroll:true});
}

const monthBoard=window.createMonthBoard({
  getDateMode:()=>dateMode,
  state:S,today,shiftDate,fmt,dnum,validDate,countries:CN,esc,isManualPay,editStay,nextFrom,openPayForDate,toast,vibrateStep,stayForDay,
  goToForm(){compactDates(!!fS.start.value&&!S.editStay);$("stayCancel").hidden=false;goToStayForm()},withLatestRecords,
  editPayment(id){showTab("pay");editPay(id);amountPreview()},
  async answer(id,date,value){
    const row=S.stays.find(r=>r.id===id);
    if(!row||date<row.start||date>row.end)return;
    const updated={...row,saved:new Date().toISOString()};
    if(row.start===row.end){
      const effective=stayForDay(row,date);
      Object.assign(updated,{dayHours:value,b:effective.b,l:effective.l,d:effective.d});
      delete updated.byDay;
    }
    else updated.byDay={...row.byDay,[date]:{...row.byDay?.[date],dayHours:value}};
    try{await put("stays",updated,{expected:row});monthBoard.advance()}catch(e){toast(e.message)}
  },
  newStay(start,end,{scroll=false,fromReview=false}={}){
    if(fromReview){
      if(!leaveDraft("stays"))return;
      resetStay({start});
    }
    const orig=editingOriginal.stays;
    if(orig&&dateMode==="move")end=shiftDate(start,dnum(orig.end)-dnum(orig.start));
    else if(orig&&(dateMode==="end"||orig.end!==orig.start)&&start===end&&end>=orig.start)start=orig.start;
    if(dateMode==="end"&&orig&&end<orig.start){toast("첫날 이후를 골라 주세요");return}
    fS.start.value=start;fS.end.value=end;endTouched=start!==end;syncDraft();dirty.add("stays");snapshotDrafts();
    if(dateMode)goToStayForm();
    if(scroll)goToStayForm();
  },
  clearFormDates(){
    fS.start.value=fS.end.value="";if(!fS.site.value&&!fS.memo.value)clearDraftData("stays");else snapshotDrafts();endTouched=false;syncKind();
  },
  saveHome(start,end){
    return put("stays",{id:uid(),kind:"재택",start,end,country:"DE",city:"",site:"",client:"",lodging:"",
      b:false,l:false,d:false,memo:"",dayHours:"",saved:new Date().toISOString()},{locked:true,expectNew:true});
  }
});

// An audit link or Back can leave a live form. Retain the draft before resetting it.
function parkDraft(col){
  if(!dirty.has(col))return true;
  if($("resumeDraft").querySelector('[data-draft="'+col+'"]')||!snapshotDrafts()){
    toast(col==="stays"?"작성 중인 일정을 먼저 저장해 주세요.":"작성 중인 지출을 먼저 저장해 주세요.");
    return false;
  }
  dirty.delete(col);
  offerDrafts(true,col);
  return true;
}
function pauseStay(){
  if(!parkDraft("stays"))return false;
  $("stayCancel").click();
  return true;
}
function openCalendarDate(iso){
  if(!validDate(iso)||!fS.hidden&&!pauseStay())return;
  showTab("cal");$("backYear").hidden=false;
  monthBoard.showSaved(iso,{fromReview:true});
}
function openYearCalendar(year){
  const target=S.stays.filter(s=>s.start.slice(0,4)<=year&&s.end.slice(0,4)>=year)
    .map(s=>s.start.startsWith(year)?s.start.slice(0,7):year+"-01").sort()[0];
  showTab("cal");
  if(!dirty.has("stays")&&!S.editStay){
    monthBoard.visitMonth(target||(today().startsWith(year)?today().slice(0,7):year+"-01"));
  }
  $("returnGuide").hidden=false;$("backYear").hidden=true;ui.syncHeader();
}

/* ── 결제 메모 ── */
const fP=$("fPay");
const supplierRegions=["독일","EU","EU 밖"];
const germanRates=["0%","7%","19%"],foreignVat=["현지 VAT 있음","현지 VAT 없음"];
const euCountries=new Set("AT BE BG HR CY CZ DK EE FI FR GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" "));
const currencyRegion={PLN:"EU",CZK:"EU",HUF:"EU",DKK:"EU",SEK:"EU",RON:"EU",SAR:"EU 밖",CHF:"EU 밖",GBP:"EU 밖",USD:"EU 밖",KRW:"EU 밖",AED:"EU 밖",QAR:"EU 밖"};
function payCurrency(){return fP.currency.value==="기타"?$("pCurrencyCode").value.trim().toUpperCase():fP.currency.value}
const tripCurrencies=Object.fromEntries(Object.entries({
  EUR:"DE FR NL BE LU AT IT ES PT GR HR FI IE",SAR:"SA",CHF:"CH",GBP:"GB",PLN:"PL",
  AED:"AE",QAR:"QA",KRW:"KR",USD:"US",CZK:"CZ",DKK:"DK",SEK:"SE",NOK:"NO",
  HUF:"HU",RON:"RO",TRY:"TR",JPY:"JP",CNY:"CN",SGD:"SG",INR:"IN",KWD:"KW",OMR:"OM",BHD:"BH"
}).flatMap(([currency,codes])=>codes.split(" ").map(code=>[code,currency])));
let currencyTouched=false,otherCatExpanded=false;
function payTripCountry(){
  const stays=S.stays.filter(s=>s.start<=fP.date.value&&fP.date.value<=s.end);
  const countries=new Set(stays.map(s=>s.kind==="출장"?String(s.country||"XX").split("-")[0]:"XX"));
  if(!countries.size)return "";
  const [code]=countries;
  return countries.size===1&&Object.hasOwn(tripCurrencies,code)?code:"XX";
}
function regionSuggestion(){
  const code=payTripCountry();
  if(code==="XX")return null;
  if(code)return {region:code==="DE"?"독일":euCountries.has(code)?"EU":"EU 밖",source:"출장지"};
  const region=currencyRegion[payCurrency()];
  return region?{region,source:"결제 통화"}:null;
}
function syncTripCurrency(){
  const auto=!S.editPay&&!currencyTouched;
  const suggested=auto&&tripCurrencies[payTripCountry()];
  if(auto){
    const currency=suggested||"EUR";
    fP.currency.value=[...fP.currency.options].some(o=>o.value===currency)?currency:"기타";
    $("pCurrencyCode").value=fP.currency.value==="기타"?currency:"";
  }
  $("payCurrencyHint").hidden=!suggested;
}
function syncPayCategory(){
  const selected=fP.cat.value,chips=$("fPay").querySelectorAll("[data-pay-cat]");
  const other=![...chips].some(b=>b.dataset.payCat===selected);
  for(const b of chips)b.setAttribute("aria-pressed",String(b.dataset.payCat===selected));
  const toggle=$("payOtherCat");
  toggle.textContent=(other?selected:"분류 더 보기")+" ▾";
  toggle.classList.toggle("selected",other);
  toggle.setAttribute("aria-expanded",String(otherCatExpanded));
  fP.cat.hidden=!otherCatExpanded;
}
fP.querySelector(".pay-cats").onclick=e=>{
  const button=e.target.closest("button");if(!button)return;
  if(button.id==="payOtherCat")otherCatExpanded=!otherCatExpanded;
  else{fP.cat.value=button.dataset.payCat;otherCatExpanded=false}
  syncPayDetails();
};
let priorHint=null;
function setPayOptions(select,choices,selected){
  const options=select.options;
  if(options.length!==choices.length||choices.some(([value,label],i)=>options[i].value!==value||options[i].text!==label)){
    select.replaceChildren(...choices.map(([value,label])=>new Option(label,value)));
  }
  const value=choices.some(([v])=>v===selected)?selected:choices[0][0];
  if(select.value!==value)select.value=value;
}
function syncPayDetails(regionValue=$("pRegion").value,vatValue=$("pVat").value){
  syncTripCurrency();syncPayCategory();
  const business=fP.biz.value!=="개인";
  const ownMeal=business&&fP.cat.value==="본인 식사",taxDetails=business&&!ownMeal;
  for(const el of fP.querySelectorAll("[data-business]"))el.hidden=!business;
  for(const el of fP.querySelectorAll("[data-tax-detail]"))el.hidden=!taxDetails;
  $("payCurrencyField").hidden=fP.currency.value!=="기타";
  const region=$("pRegion"),vat=$("pVat"),hint=priorHint||regionSuggestion();
  const choices=hint?[["auto",`${hint.region} · ${hint.source} 추천`],["","추천 안 씀(미확인)"]]:[["auto","미확인"]];
  setPayOptions(region,choices.concat(supplierRegions.map(r=>[r,r])),regionValue);
  const effective=region.value==="auto"?hint?.region:region.value;
  const rates=effective==="독일"?germanRates:effective?foreignVat:[];
  setPayOptions(vat,[["","미확인"],...rates.map(r=>[r,r])],vatValue);
  vat.disabled=!effective;
  const warnings=[];
  if(!effective)warnings.push("구매한 지역을 먼저 고르면 부가세율을 적을 수 있어요.");
  if(effective&&effective!=="독일")warnings.push("해외 영수증의 현지 부가세와 독일 부가세(역과세) 처리는 Sorted에서 확인하세요.");
  if(fP.receipt.value==="없음")warnings.push("영수증이 없으면 부가세 공제가 어려울 수 있어요.");
  $("ownMealHint").hidden=!ownMeal;
  $("payTaxHint").hidden=!taxDetails||!warnings.length;
  $("payTaxHint").textContent=warnings.join(" ");
  const badge=$("payMoreSummary"),refund=fP.biz.value==="환불";
  const noun=refund?"환불":"지출";
  $("payTitle").textContent=noun+(S.editPay?" 수정":" 추가");
  fP.querySelector('label[for="p1"]').textContent=refund?"환불받은 날":"쓴 날짜";
  fP.querySelector('label[for="p2"]').textContent=refund?"돌려받은 금액":"쓴 금액";
  fP.querySelector('label[for="p5"]').textContent=refund?"무엇을 환불받았나요? (필수)":"어디에 썼나요? (필수)";
  fP.querySelector('[type="submit"]').textContent=S.editPay?"수정 내용 저장":noun+" 저장";

  const regionText=region.value==="auto"&&hint?hint.region+"(추천)":(effective||"지역 미확인");
  const vatText=vat.value?(germanRates.includes(vat.value)?"부가세 "+vat.value:vat.value.replace("VAT","부가세")):"세율 미확인";
  const summary=!business?["개인 지출"]:ownMeal?["본인 식사"]:[
    refund&&"환불",regionText,vatText,$("pInvoiceDate").value&&"청구서 "+fmt($("pInvoiceDate").value)];
  if($("p7").value.trim())summary.push("메모 있음");
  badge.textContent=summary.filter(Boolean).join(" · ");
  badge.dataset.tone=!business?"private":refund?"refund":supplierRegions.includes(region.value)&&vat.value&&!ownMeal?"confirmed":"";
  const amount=readAmount();
  const rate=region.value==="독일"&&germanRates.includes(vat.value)?parseInt(vat.value,10):null;
  const threshold=rate===null?800:800*(1+rate/100);
  const asset=business&&fP.biz.value!=="환불"&&fP.cat.value==="장비·소모품"&&payCurrency()==="EUR"&&Math.round(amount*100)>Math.round(threshold*100);
  $("assetHint").hidden=!asset;
  $("assetHint").textContent=asset?"800€가 넘는 장비는 한 번에 비용 처리할지 나눠서 처리할지 Sorted에서 확인하세요.":"";
  const method=fP.paymethod.value,bankHint=$("payBankHint");
  const linked=S.editPay&&S.pays.some(p=>p.id===S.editPay&&p.txKey);
  const bankPayment=taxDetails&&["N26","Wise"].includes(method)&&!linked;
  $("separateField").hidden=!S.editPay||!bankPayment;
  bankHint.hidden=!bankPayment||(!$("separateField").hidden&&$("pSeparate").checked);
  bankHint.textContent=bankHint.hidden?"":`연말 정리에서 ${method} 거래와 연결해 주세요.`;
  entry.syncChoices();
}
function clearPayError(){
  const error=$("payErr"),field=fP.querySelector('[aria-errormessage="payErr"]');
  error.textContent="";
  if(!field)return;
  field.removeAttribute("aria-invalid");field.removeAttribute("aria-errormessage");
  fP.querySelector(".saveRow").before(error);
}
function showPayError(field,message){
  if(entry.fast){entry.quickFailed(message);return}
  const error=$("payErr");
  if(field===$("pInvoiceDate"))$("payMoreDetails").open=true;
  field.after(error);field.setAttribute("aria-invalid","true");field.setAttribute("aria-errormessage","payErr");
  error.textContent=message;field.focus({preventScroll:true});field.scrollIntoView({block:"center"});
}
fP.addEventListener("input",e=>{
  if(e.target.getAttribute("aria-errormessage")==="payErr"||e.target.name==="biz"||e.target===fP.currency)clearPayError();
  if(["p3","pCurrencyCode"].includes(e.target.id))currencyTouched=true;
  if(["p1","p3","pCurrencyCode"].includes(e.target.id))priorHint=null;
  if(["p1","p2","p3","p4","p5","pCurrencyCode"].includes(e.target.id)||e.target.name==="biz")$("pSeparate").checked=false;
  syncPayDetails();
});
fP.addEventListener("change",e=>{
  if(["p3","pCurrencyCode"].includes(e.target.id))currencyTouched=true;
  if(e.target===fP.cat)otherCatExpanded=![...fP.querySelectorAll("[data-pay-cat]")].some(b=>b.dataset.payCat===fP.cat.value);
  syncPayDetails();
});
function resetPay(date=today()){
  payListOrigin=null;
  $("taxHelp").open=false;
  entry.endQuick();
  clearDraftData("pays");returnDate="";fP.cat.querySelector("option[data-legacy]")?.remove();
  fP.reset();$("amountHint").textContent="";S.editPay=null;editingOriginal.pays=null;priorHint=null;currencyTouched=false;otherCatExpanded=false;
  try{const method=localStorage.getItem("fieldcal.lastPayMethod");if([...fP.paymethod.options].some(o=>o.value===method))fP.paymethod.value=method}catch{}
  if(ui.prefs.method!=="recent")fP.paymethod.value=ui.prefs.method;
  $("payCancel").hidden=true;clearPayError();fP.date.value=date;
  $("payMoreDetails").open=false;syncPayDetails("auto","");
}
function openPayForDate(date){
  // Starting a separate expense from Today or a calendar day keeps the previous draft.
  if(!parkDraft("pays"))return;
  resetPay(date);returnDate=date;$("paidNotice").hidden=true;showTab("pay");return true;
}
$("payDateQuick").addEventListener("click",e=>{
  const btn=e.target.closest("button[data-pday]");if(!btn)return;
  if(fP.date.hasAttribute("aria-errormessage"))clearPayError();
  fP.date.value=shiftDate(today(),Number(btn.dataset.pday));priorHint=null;$("pSeparate").checked=false;syncPayDetails();
});
fP.addEventListener("submit",async e=>{
  e.preventDefault();
  clearPayError();
  let amt=readAmount();
  const raw=fP.amount.value.trim();
  if(payCurrency()!=="KRW"&&currencyDigits(payCurrency())===2&&/^[1-9]\d{0,2}[,.]\d{3}$/.test(raw)){
    const decimal=paymentAmount(raw);
    const whole=Number(raw.replace(/[,.]/,""));
    const picker=document.createElement("dialog");
    picker.className="backupCompare";picker.id="amountChoice";
    picker.innerHTML='<form method="dialog"><h2>어느 금액인가요?</h2><p>'+esc(raw+" "+payCurrency())+'</p><div class="row">'+
      [decimal,whole].map(v=>'<button class="btn tint" value="'+v+'">'+v.toLocaleString("ko-KR",{minimumFractionDigits:2})+" "+esc(payCurrency())+'</button>').join("")+
      '<button value="" class="btn" autofocus>다시 적기</button></div></form>';
    document.body.append(picker);picker.showModal();
    await new Promise(resolve=>picker.onclose=resolve);picker.remove();
    if(!picker.returnValue)return;
    amt=Number(picker.returnValue);
    fP.amount.value=String(amt);amountPreview()
  }
  if(!fP.date.value)return showPayError(fP.date,"날짜를 골라 주세요.");
  if(!validDate(fP.date.value))return showPayError(fP.date,(fP.biz.value==="환불"?"환불일":"결제일")+"의 연도를 네 자리로 적어 주세요.");
  if(fP.biz.value!=="개인"&&fP.cat.value!=="본인 식사"&&$("pInvoiceDate").value&&!validDate($("pInvoiceDate").value)){
    return showPayError($("pInvoiceDate"),"청구서 날짜의 연도를 네 자리로 적어 주세요.");
  }
  const currency=payCurrency();
  if(amt===null){
    const tip=currency==="EUR"?"0.01유로 이상으로 적어 주세요.":currency==="KRW"?"원화는 소수점 없이 적어 주세요.":"금액과 소수점 위치를 확인해 주세요.";
    return showPayError(fP.amount,raw?tip:"금액을 적어 주세요.");
  }
  if(!/^[A-Z]{3}$/.test(currency))return showPayError($("pCurrencyCode"),"화폐 단위를 영문 세 글자로 적어 주세요. 예를 들어 체코 코루나는 CZK예요.");
  if(!fP.merchant.value.trim())return showPayError(fP.merchant,fP.biz.value==="환불"?"무엇을 환불받았는지 적어 주세요.":"가게 이름이나 쓴 곳을 적어 주세요.");
  const wasEdit=!!S.editPay;
  if(wasEdit&&editingOriginal.pays?.id!==S.editPay){$("payErr").textContent="편집할 결제를 다시 열어 주세요.";return}
  const o={id:S.editPay||uid(),date:fP.date.value,amount:amt,currency,merchant:fP.merchant.value.trim(),biz:fP.biz.value,cat:fP.cat.value,method:fP.paymethod.value,memo:fP.memo.value.trim(),receipt:fP.receipt?fP.receipt.value:"",saved:new Date().toISOString()};
  if(o.biz==="개인"){o.cat="";o.receipt=""}
  else if(o.cat==="본인 식사"){
    Object.assign(o,{region:"",regionHint:"",vat:"",invoiceDate:"",receipt:"",separatePayment:false});
  }
  else{
    const pick=$("pRegion").value;
    o.region=supplierRegions.includes(pick)?pick:"";
    o.regionHint=pick==="auto"?(priorHint||regionSuggestion())?.region||"":"";
    o.vat=$("pVat").value;
    o.invoiceDate=$("pInvoiceDate").value;
    o.separatePayment=!$("separateField").hidden&&$("pSeparate").checked;
  }
  const previous=S.editPay&&S.pays.find(m=>m.id===S.editPay);
  if(previous?.linkedManual&&previous.txKey&&["date","amount","currency","merchant","biz","method"].every(k=>o[k]===previous[k])){
    o.txKey=previous.txKey;o.signedAmount=previous.signedAmount;o.linkedManual=true;
  }
  const save=fP.querySelector('[type="submit"]');if(save.disabled)return;save.disabled=true;
  const rapid=entry.fast;
  if(rapid)$("quickEntry").inert=true;
  try{
    await put("pays",o,{expected:editingOriginal.pays,expectNew:!wasEdit});
    try{localStorage.setItem("fieldcal.lastPayMethod",o.method)}catch{}
    const back=returnDate;
    resetPay();pendingPay={o,previous};
    const notice=$("paidNotice");notice.hidden=false;
    const action=o.biz==="환불"?"환불받음":o.biz==="개인"?"개인 지출 저장":"지출 저장";
    const savedMessage=fmt(o.date)+" · "+ui.payName(o.merchant)+" "+ui.money(o.amount,o.currency)+" "+action;
    notice.innerHTML='<strong class="confirmed-pay">'+ui.icon("CircleCheck",21)+esc(savedMessage)+'</strong><div class="row"><button class="btn small tint" data-again>'+fmt(o.date)+' 지출 추가</button><button class="btn small" data-back>달력 보기</button><button class="btn small" data-revert>'+(previous?"수정 전으로":"방금 추가 취소")+'</button></div>';
    $("savedResult").replaceChildren(document.createTextNode(savedMessage));
    if(rapid && o.date===today() && ui.active==="pay"){
      notice.hidden=true;pendingPay=null;S.recentPay=o;S.previousPay=previous||null;
      showTab("today");vibrateStep();
      const line=$("todayBox").querySelector(".just");
      if(line){
        if(line.getBoundingClientRect().bottom>innerHeight-document.querySelector("nav.tabs").offsetHeight)line.scrollIntoView({block:"center",behavior:"instant"});
        line.querySelector("[data-undo-fast]").focus({preventScroll:true});
        ui.motion.saved(line);
      }
      return;
    }
    if(rapid)entry.quickSaved(o,!!previous);
    if(ui.active==="pay"){ui.motion.enter(notice);ui.motion.saved(notice)}
    if(ui.active==="pay")window.scrollTo({top:0,behavior:"instant"});
    vibrateStep();
    if(back){returnDate=o.date;fP.date.value=o.date;syncPayDetails()}
  }
  catch(error){$("payErr").textContent=error.message+(wasEdit&&!S.editPay?"":" 입력 내용은 그대로예요.")}
  finally{
    save.disabled=false;
    if(rapid&&entry.fast)entry.quickFailed($("payErr").textContent);
  }
});
$("paidNotice").onclick=async e=>{
  const b=e.target.closest("button");if(!b||!pendingPay)return;
  const {o,previous}=pendingPay;
  if(b.hasAttribute("data-fix")){editPay(o.id);return}
  if(b.hasAttribute("data-today")){entry.endQuick();$("paidNotice").hidden=true;showTab("today");return}
  if(b.hasAttribute("data-again"))openPayForDate(o.date);
  else if(b.hasAttribute("data-back")){showTab("cal");monthBoard.showSaved(o.date);$("calBoard").scrollIntoView()}
  else try{
    if(previous)await put("pays",previous,{expected:o});else await del("pays",o.id,{expected:o,quiet:true});
    if($("tab-pay").classList.contains("quick-saved")){entry.endQuick();showTab("today")}
    toast("방금 저장을 되돌렸어요");
  }catch(err){toast(err.message);return}
  $("paidNotice").hidden=true;
};
$("todayBox").addEventListener("click",async e=>{
  const b=e.target.closest("button");if(!b||b.disabled)return;
  if(validDate(b.dataset.weekDay||b.dataset.homeReview||"")){
    const d=b.dataset.weekDay||b.dataset.homeReview;
    showTab("cal");
    if(entry.stage||$("tab-cal").classList.contains("simple-day"))return;
    $("backYear").hidden=true;
    monthBoard.showSaved(d,{fromWeek:true});
    const panel=$("calDayDetail").hidden?$("calDraftBar"):$("calDayDetail");
    if(!panel.hidden){
      panel.focus({preventScroll:true});
      if(panel.getBoundingClientRect().bottom>innerHeight-document.querySelector("nav.tabs").offsetHeight)panel.scrollIntoView({block:"center"});
    }
    return;
  }
  if(b.dataset.fastFix&&b.dataset.fastFix===S.recentPay?.id){
    const origin=b.querySelector(".ride img")?.getBoundingClientRect();
    if(editPay(b.dataset.fastFix,true)){
      showTab("pay");entry.showQuick(fP.merchant.value,origin);
    }
    return;
  }
  if(!b.dataset.undoFast||b.dataset.undoFast!==S.recentPay?.id)return;
  const target=S.recentPay,previous=S.previousPay;
  const oldRow=b.closest(".line-item");
  const oldHeight=oldRow.offsetHeight;
  b.disabled=true;
  try{
    if(previous)await put("pays",previous,{expected:target});
    else await del("pays",target.id,{expected:target,quiet:true});
    if(S.recentPay===target){
      S.recentPay=null;S.previousPay=null;
      if(ui.active==="today"){
        ui.render();
        if(previous)ui.motion.enter($("todayBox").querySelector(".bill-edit"));
        else ui.motion.collapse($("todayBox").querySelector(".rides"),oldHeight);
      }
    }
    toast(previous?"수정 전 금액과 내용으로 되돌렸어요":"방금 적은 지출을 되돌렸어요");
    $("todayBox").querySelector("[data-fast]")?.focus({preventScroll:true});
  }catch(error){b.disabled=false;toast(error.message)}
});

let payListOrigin=null;
function cancelPayEdit(){
  const origin=payListOrigin;
  resetPay();
  if(origin?.id){
    const item=[...$("payList").children].find(el=>el.dataset.id===origin.id);
    if(item){
      item.open=true;window.scrollTo({top:origin.y,behavior:"instant"});
      item.querySelector("summary").focus({preventScroll:true});
    }
  }
}
$("payCancel").onclick=cancelPayEdit;
function openReviewPay(id){
  const row=S.pays.find(o=>o.id===id&&isManualPay(o));
  if(!row){toast("지출 기록을 다시 확인해 주세요.");return}
  if(!editPay(row.id,true))return;
  showTab("pay");
  $("payMoreDetails").open=true;
  const check=$("separateField").hidden?($("choose-p4")||fP.paymethod):$("pSeparate");
  check.focus({preventScroll:true});check.scrollIntoView({block:"center"});
}
function editPay(id,fromReview=false){
  const o=S.pays.find(x=>x.id===id);if(!o)return;
  if((o.txKey&&!o.linkedManual)||o.memo==="연말 정리에서 표시")return;
  if(dirty.has("pays")&&id===S.editPay&&editingOriginal.pays===o){if(!fromReview)fP.scrollIntoView();return true}
  if(!leaveDraft("pays"))return;
  entry.endQuick();
  payListOrigin=null;
  returnDate="";$("paidNotice").hidden=true;
  editingOriginal.pays=o;clearPayError();
  fP.cat.querySelector("option[data-legacy]")?.remove();
  if(o.cat&&![...fP.cat.options].some(option=>option.value===o.cat)){
    const legacy=new Option(o.cat,o.cat);
    legacy.dataset.legacy="true";fP.cat.add(legacy);
  }
  S.editPay=id;fP.date.value=o.date;fP.amount.value=o.amount;fP.merchant.value=o.merchant;fP.biz.value=o.biz;fP.cat.value=o.cat||"교통";fP.paymethod.value=o.method;fP.memo.value=o.memo||"";
  const currency=String(o.currency||"EUR").trim().toUpperCase();
  fP.currency.value=[...fP.currency.options].some(option=>option.value===currency)?currency:"기타";
  $("pCurrencyCode").value=fP.currency.value==="기타"&&currency!=="기타"?currency:"";
  priorHint=o.regionHint?{region:o.regionHint,source:"기존"}:null;
  $("pInvoiceDate").value=o.invoiceDate||"";
  otherCatExpanded=![...fP.querySelectorAll("[data-pay-cat]")].some(b=>b.dataset.payCat===fP.cat.value);
  $("payMoreDetails").open=o.biz!=="업무"||Boolean(o.region||o.vat||o.invoiceDate||o.memo||o.separatePayment);
  $("pSeparate").checked=!!o.separatePayment;
  fP.receipt.value=o.receipt||"";syncPayDetails(o.region||(priorHint?"auto":""),o.vat||"");
  amountPreview();$("payCancel").hidden=false;
  if(!fromReview){
    fP.scrollIntoView({behavior:ui.motionOff()||Math.abs(fP.getBoundingClientRect().top)>innerHeight?"instant":"smooth"});
    ui.motion.enter(fP);
  }
  return true;
}

/* ── 목록 ── */
function groupByMonth(arr,key){const g={};for(const x of arr){const m=x[key].slice(0,7);(g[m]=g[m]||[]).push(x)}return Object.entries(g).sort((a,b)=>b[0].localeCompare(a[0]))}
function monthLabel(m){const [y,mo]=m.split("-");return `${y}년 ${Number(mo)}월`}
function renderRecent(){
  const frequent=[...new Set(S.stays.filter(o=>o.kind==="출장"&&CN[o.country])
    .sort((a,b)=>b.start.localeCompare(a.start)||String(b.saved||"").localeCompare(String(a.saved||""))).map(o=>o.country))].slice(0,5);
  const select=fS.country,key=frequent.join(",");
  if((select.dataset.recent||"")!==key){
    const current=select.value,all=COUNTRIES.map(([code,name])=>`<option value="${code}">${esc(name)}</option>`).join("");
    select.innerHTML=frequent.length?`<optgroup label="자주 가는 나라">${frequent.map(code=>`<option value="${code}">${esc(CN[code])}</option>`).join("")}</optgroup><optgroup label="전체 나라">${all}</optgroup>`:all;
    select.value=current||"DE";select.dataset.recent=key;
  }
  const seen=new Set();
  recentPresets=[];
  const sorted=[...S.stays].filter(x=>x.kind==="출장"&&x.site).sort((a,b)=>b.start.localeCompare(a.start)||String(b.saved||"").localeCompare(String(a.saved||"")));
  for(const o of sorted){
    const k=[o.country,o.city||"",o.site.toUpperCase(),o.client||""].join("|");
    if(seen.has(k))continue;
    seen.add(k);recentPresets.push(o);
    if(recentPresets.length>=6)break;
  }
  $("recentWrap").hidden=!recentPresets.length;
  $("recentSites").innerHTML=recentPresets.map((p,i)=>{
    const loc=(CN[p.country]||p.country).replace(/\(.*\)/,"");
    return `<button type="button" class="chip" data-preset="${i}">${esc(loc)}${p.city?" · "+esc(p.city):""} · ${esc(p.site)}</button>`;
  }).join("");
}
function isManualPay(o){return !(o.txKey&&!o.linkedManual)&&o.memo!=="연말 정리에서 표시"}
let payFilter="manual";
function visiblePayRows(){
  const manual=S.pays.filter(isManualPay),reviewCount=S.pays.length-manual.length;
  const merchants=[...new Set([...manual].sort((a,b)=>String(b.saved||b.date).localeCompare(String(a.saved||a.date)))
    .map(o=>String(o.merchant||"").trim()).filter(Boolean))];
  $("merchants").replaceChildren(...merchants.map(name=>new Option(name,name)));
  const bar=$("payFilterBar");
  bar.hidden=!reviewCount;
  const active=!reviewCount?"manual":!manual.length&&payFilter==="manual"?"review":payFilter;
  for(const [key,count,label] of [["manual",manual.length,"직접 입력"],["review",reviewCount,"연말 분류"],["all",S.pays.length,"전체"]]){
    const button=bar.querySelector('[data-pay-filter="'+key+'"]');
    button.textContent=label+" ("+count+")";button.setAttribute("aria-pressed",String(key===active));
  }
  return (active==="all"?[...S.pays]:active==="review"?S.pays.filter(o=>!isManualPay(o)):manual).sort((a,b)=>b.date.localeCompare(a.date));
}
function payCardMeta(o){
  const parts=[];
  if(isManualPay(o)&&["업무","환불"].includes(o.biz)&&o.cat!=="본인 식사"){
    parts.push(!o.receipt&&"영수증 미확인",o.region||(o.regionHint?o.regionHint+"(추천)":"지역 미확인"),
      o.vat?(germanRates.includes(o.vat)?"부가세 "+o.vat:String(o.vat).replace("VAT","부가세")):"세율 미확인");
    if(o.invoiceDate&&o.invoiceDate!==o.date)parts.push("청구서 "+fmt(o.invoiceDate));
  }
  if(o.memo&&o.memo!=="연말 정리에서 표시")parts.push(o.memo);
  return parts.filter(Boolean).map(esc).join(" · ");
}
$("payFilterBar").onclick=e=>{
  const button=e.target.closest("[data-pay-filter]");if(!button)return;
  payFilter=button.dataset.payFilter;renderPayList();
};
function tripPayDate(stay){
  const now=today();
  return now>=stay.start&&now<=stay.end?now:stay.start;
}
function render(){
  renderRecent();
  const daysByDate=calendarDays(S.stays);
  monthBoard.refresh(daysByDate);
  const manualBusiness=S.pays.filter(p=>p.biz==="업무"&&isManualPay(p));
  const st=[...S.stays].sort((a,b)=>b.start.localeCompare(a.start)||b.end.localeCompare(a.end));
  $("stayList").innerHTML=st.length?groupByMonth(st,"start").map(([m,xs])=>`<h3 class="month"><span>${monthLabel(m)}</span><small>${xs.length}건</small></h3>`+xs.map(o=>{
    const days=dnum(o.end)-dnum(o.start)+1;
    const daily=Object.values(o.byDay||{});
    const meals=daily.some(row=>Object.keys(mealNames).some(key=>key in row))?"날짜별 선택":[o.b&&"아침",o.l&&"점심",o.d&&"저녁"].filter(Boolean).join("·");
    const pillClass=o.kind==="출장"?"blue":o.kind==="재택"?"ok":"gray";
    const pillLabel=o.kind==="출장"?"출장":o.kind==="재택"?"재택":"휴무·개인";
    const what=o.kind==="출장"?`${esc(CN[o.country]||o.country)}${o.city?" · "+esc(o.city):""} · <b>${esc(o.site)}</b>${o.client?" · "+esc(o.client):""}`:esc(o.kind==="재택"?"집에서 보고서 작성":"휴무·개인 일정");
    const duration=usesDayHours(o.kind,o.start,o.end,o.lodging)&&(daily.some(row=>row.dayHours)?"외출 시간 날짜별 선택":hourNames[o.dayHours]||"외출 시간 미확인");
    const lodging=({"직접결제":"숙박비 내가 냄","회사제공":"회사 제공 숙소","숙박없음":"매일 귀가"})[o.lodging];
    const sub=[duration,o.kind==="출장"&&lodging,meals&&("포함된 식사 "+meals),o.memo].filter(Boolean).map(esc).join(" · ");
    const payCount=o.kind==="출장"?manualBusiness.filter(p=>p.date>=o.start&&p.date<=o.end).length:0;
    return `<div class="item k-${esc(o.kind)}" data-id="${esc(o.id)}">
      <div class="item-head"><div class="item-meta"><span class="pill ${pillClass}">${pillLabel}</span>${payCount?`<span class="pill gray">지출 ${payCount}건</span>`:""}<span class="when">${fmt(o.start)}${o.end!==o.start?" – "+fmt(o.end):""} <small>(${days}일)</small></span></div></div>
      <span class="what">${what}</span>${sub?`<span class="sub">${sub}</span>`:""}
      <span class="acts"><button class="btn small" data-act="edit">일정 수정</button>${o.kind==="출장"?'<button class="btn small tint" data-act="next">'+esc(fmt(o.end))+'부터 다음 현장 추가</button><button class="btn small calendar-pay" data-act="pay">'+esc(fmt(tripPayDate(o)))+' 지출 추가</button>':""}<button class="btn small danger" data-act="del">이 ${o.kind==="출장"?"출장":"일정"} 삭제</button></span></div>`}).join("")).join(""):"";
  renderPayList();
  const names=[...new Set(S.stays.map(x=>x.client).filter(Boolean))];
  const cities=[...new Set(S.stays.map(x=>x.city).filter(Boolean))];
  const sites=[...new Set(S.stays.map(x=>x.site).filter(Boolean))];
  $("clients").innerHTML=names.map(n=>`<option value="${esc(n)}">`).join("");
  $("cities").innerHTML=cities.map(n=>`<option value="${esc(n)}">`).join("");
  $("sites").innerHTML=sites.map(n=>`<option value="${esc(n)}">`).join("");
  stats(daysByDate);setState();ui.render();
}
function renderPayList(){
  const ps=visiblePayRows();
  const opened=new Set([...$("payList").querySelectorAll("details[open]")].map(el=>el.dataset.id));
  $("payList").innerHTML=ps.length?groupByMonth(ps,"date").map(([m,xs])=>`<h3 class="month"><span>${monthLabel(m)}</span><small>${xs.length}건</small></h3>`+xs.map(o=>{
    const bizPill=o.biz==="업무"?"blue":o.biz==="수입"||o.biz==="기타수입"?"ok":o.biz==="환불"?"warn":"gray";
    const rcPill=o.receipt==="있음"?'<span class="pill ok">영수증 있음</span>':o.receipt==="없음"?'<span class="pill bad">영수증 없음</span>':"";
    const kindClass=({"업무":"출장","수입":"수입","기타수입":"수입","환불":"환불","개인":"개인"})[o.biz]||"휴무";
    const manual=isManualPay(o);
    return `<details class="item payment-record k-${kindClass}" data-id="${esc(o.id)}" ${opened.has(o.id)?"open":""}>
      <summary><span class="item-head"><span class="item-meta"><span class="pill ${bizPill}">${esc(o.biz)}</span>${rcPill}${o.separatePayment?'<span class="pill gray">별도 결제</span>':""}${o.linkedManual?'<span class="pill gray">통장 연결</span>':""}</span>
      <span class="when">${fmt(o.date)}</span></span>
      <span class="payment-figures"><span class="what"><b>${esc(manual?ui.payName(o.merchant):o.merchant)}</b></span><span class="amt">${esc(manual?ui.money(o.amount,o.currency):ui.recordFlow(o))}</span></span>
      <span class="sub">${esc([o.cat,o.method].filter(Boolean).join(" · "))}</span></summary>
      <span class="sub record-meta">${payCardMeta(o)}</span>
      <div class="acts">${!manual?'<button class="btn small danger" data-act="del">분류 취소</button>':'<button class="btn small tint" data-act="edit">지출 수정</button><button class="btn small danger" data-act="del" aria-label="지출 기록 삭제">지출 삭제</button>'}</div></details>`}).join("")).join(""):"";
}
// 국경 이동일은 다음 현장을 사용한다. 서로 겹치는 다른 일정은 수정하기 전까지 보류한다.
function calendarDays(stays){
  const days=new Map();
  for(const stay of stays){
    for(let n=dnum(stay.start);n<=dnum(stay.end);n++){
      const key=new Date(n*864e5).toISOString().slice(0,10);
      if(!days.has(key))days.set(key,{trips:[],home:false,rest:false,recordCount:0});
      const entry=days.get(key);
      entry.recordCount++;
      if(stay.kind==="출장")entry.trips.push(stay);
      if(stay.kind==="재택")entry.home=true;
      if(stay.kind==="휴무")entry.rest=true;
    }
  }
  for(const [date,entry] of days){
    const trips=entry.trips;
    entry.trip=trips[0];
    let conflict=trips.length>1;
    if(trips.length===2){
      const arrival=trips.find(s=>s.start===date);
      const departure=trips.find(s=>s.start<date&&s.end===date);
      if(arrival&&departure){entry.trip=arrival;conflict=false}
    }
    if(entry.trip)entry.trip=stayForDay(entry.trip,date);
    entry.reason=entry.rest?"휴무·개인":entry.home&&trips.length?"출장·재택 겹침":conflict?"출장 일정 겹침":"";
  }
  return days;
}
function stats(daysByDate){
  const y=String(new Date().getFullYear());let trip=new Set(),home=new Set(),c={};
  for(const [date,entry] of daysByDate){if(!date.startsWith(y)||entry.reason)continue;if(entry.trip){trip.add(date);const cc=entry.trip.country;c[cc]=(c[cc]||new Set()).add(date)}else if(entry.home)home.add(date)}
  const top=Object.entries(c).sort((a,b)=>b[1].size-a[1].size).slice(0,2).map(([k,v])=>`${(CN[k]||k).replace(/\(.*\)/,"")} ${v.size}일`).join(", ");
  const biz=S.pays.filter(p=>p.biz==="업무"&&p.date.startsWith(y)).length;
  $("stats").innerHTML=`<div><b>${trip.size}일</b><span>${y}년 출장일</span></div><div><b>${home.size}일</b><span>재택일</span></div><div><b>${biz}건</b><span>업무 지출 기록</span></div>`+(top?`<div><b style="font-size:0.9375rem">${esc(top)}</b><span>많이 간 곳</span></div>`:"");
}
function listClick(col,e){
  const b=e.target.closest("button[data-act]");if(!b)return;
  const it=b.closest(".item"),id=it.dataset.id,act=b.dataset.act;
  if(act==="edit"){
    if(col==="stays")return editStay(id);
    const y=window.scrollY;
    if(editPay(id))payListOrigin={id,y};
    return;
  }
  if(act==="next")return nextFrom(id);
  if(act==="pay"&&col==="stays"){
    const stay=S.stays.find(o=>o.id===id);
    if(stay)openPayForDate(tripPayDate(stay));
    return;
  }
  if(act==="del"){if(it.querySelector(".confirm"))return;const c=document.createElement("div");c.className="confirm";
    const expected=S[col].find(row=>row.id===id);
    const bankChoice=col==="pays"&&expected&&!isManualPay(expected);
    const label=[expected?.date||expected?.start,expected?.site||expected?.merchant||expected?.kind,
      col==="pays"&&expected&&ui.money(expected.amount,expected.currency)].filter(Boolean).join(" · ");
    c.setAttribute("role","group");
    c.innerHTML='<span>'+esc(label)+(bankChoice?" 분류를 취소할까요? 연말 정리를 다시 실행하면 원거래를 확인할 수 있어요.":" 기록을 삭제할까요?")+'</span><button class="btn small" data-no>취소</button> <button class="btn small danger" data-yes>'+(bankChoice?"분류 취소":"이 기록 삭제")+'</button>';it.append(c);
    c.setAttribute("aria-label",c.firstElementChild.textContent);
    c.querySelector("[data-no]").focus({preventScroll:true});c.scrollIntoView({block:"nearest"});
    c.querySelector("[data-yes]").onclick=async event=>{
      const yes=event.currentTarget;yes.disabled=true;
      try{await del(col,id,{expected})}catch(error){toast(error.message)}finally{yes.disabled=false}
    };c.querySelector("[data-no]").onclick=()=>{c.remove();b.focus({preventScroll:true})}}
}
$("stayList").addEventListener("click",e=>listClick("stays",e));
$("payList").addEventListener("click",e=>listClick("pays",e));
$("payList").addEventListener("toggle",e=>{
  if(!e.target.matches(".payment-record"))return;
  if(!e.target.open)e.target.querySelector(".confirm")?.remove();
  else ui.motion.enter(e.target.querySelector(".acts"));
},true);

// A detail screen never changes the device's preferred navigation.
function vibrateStep(){
  if(ui.motionOff()||ui.prefs.haptics==="off")return;
  try{navigator.vibrate?.(12)}catch{}
}
function showTab(name,restoring=false,back=false){
  if(!restoring){refreshDate();$("toast").classList.remove("show")}
  if(ui.active==="cal"&&name!=="cal")$("returnGuide").hidden=true;
  if(name!=="pay"&&$("tab-pay").classList.contains("quick-saved")){
    entry.endQuick();$("paidNotice").hidden=true;pendingPay=null;
  }
  if(ui.active==="today"&&name!=="today"){S.recentPay=null;S.previousPay=null}
  const page=ui.show(name,restoring,back);
  if(page==="pay")syncPayDetails();
  if(page==="send")renderLastSend();
  if(page==="today"||page==="overview")checkSendReminder(true);
  if(page==="year")window.FieldCalAnnual?.entered?.();
}
/* ── 백업과 복원 ── */
const sendHistoryKey="fieldcal.monthlySend";
const recoveryKey="fieldcal.beforeImport";
const sendInterval=30*864e5;
const stamp=rows=>Object.fromEntries(rows.map(r=>[r.id,r.saved||""]));
function exportDate(time){
  const d=new Date(time);
  return today()===`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`?"오늘":d.toLocaleDateString("ko-KR");
}
function exportLabel(history,scope){
  const action=history.actions?.[scope];
  const what=scope==="full"?"전체 백업":(scope==="일정"?"일정":"지출")+(action==="copy"?"만":" 파일만");
  const how=action==="copy"?"복사 완료":action==="share"?"공유 요청":action==="save"?"파일 저장":action==="download"?"다운로드 요청":"내보내기 요청";
  return exportDate(history[scope])+" "+what+" "+how;
}
function backupScope(history){
  const rows=S.stays.concat(S.pays),now=stamp(rows),prior=history.snapshot||{};
  const changes=[...new Set([...Object.keys(now),...Object.keys(prior)])].filter(k=>now[k]!==prior[k]).length;
  const dates=[...S.stays.flatMap(o=>[o.start,o.end]),...S.pays.map(o=>o.date)].sort();
  $("backupScope").textContent=(dates.length?dates[0]+" ~ "+dates.at(-1)+" · ":"")+"일정 "+S.stays.length+"건 · 지출 기록 "+S.pays.length+"건";
  $("fullStatus").textContent=history.full?exportLabel(history,"full")+" · 이후 변경 "+changes+"건":"전체 백업 기록 없음";
  return changes;
}
function renderLastSend(){
  let available=false;
  try{
    const previous=readDeviceSettings(recoveryKey);
    available=!!(previous.undoToken||previous.pays);
  }catch{} // Invalid or inaccessible storage has no downloadable recovery file.
  $("previousBackup").hidden=$("undoHint").hidden=!available;
  const share=shareableFile("전체백업.json",new Blob(["{}"],{type:"application/json;charset=utf-8"}));
  $("dlAll").textContent=share?"전체 기록 공유하기":"전체 백업 파일 받기";
  $("dlAll").classList.toggle("export-btn",!share);
  const csvShare=shareableFile("지출.csv",new Blob(["CSV"],{type:"text/csv;charset=utf-8"}));
  for(const [id,label] of [["dlStay","일정"],["dlPay","지출"]]){
    $(id).textContent=label+(csvShare?" CSV 공유":" CSV 받기");
    $(id).classList.toggle("export-btn",!csvShare);
  }
  $("sendHint").textContent="일정·지출·설정·환율이 한 파일에 담겨요."+(share?" 공유할 상대를 확인해 주세요.":"");
  const status=$("lastSendStatus");
  try{
    const history=readDeviceSettings(sendHistoryKey),changes=backupScope(history);
    const partial=["일정","결제"].filter(k=>history[k]).sort((a,b)=>history[b]-history[a]);
    $("partialStatus").textContent=partial.map(k=>exportLabel(history,k)).join(" · ")||"일부만 내보내면 전체 백업 날짜는 바뀌지 않아요.";
    const lines=[];
    if(partial.length&&history[partial[0]]>(history.full||0))lines.push(exportLabel(history,partial[0]));
    else if(history.lastSentAt&&!history.full&&!partial.length)lines.push(exportDate(history.lastSentAt)+" 내보내기 요청 · 이전 버전이라 범위를 알 수 없어요.");
    const due=changes>0&&Date.now()-(history.full||history.firstRecordAt)>=sendInterval;
    if(due)lines.push("30일이 지났어요. 변경된 기록을 전체 백업해 주세요.");
    status.textContent=lines.join("\n");status.classList.toggle("is-overdue",due);
  }catch{
    $("fullStatus").textContent=$("partialStatus").textContent="";
    status.textContent="백업 날짜를 확인할 수 없어요.";status.classList.remove("is-overdue");
  }
}
function checkSendReminder(onOpen){
  const button=$("monthlySendReminder");
  const records=S.stays.concat(S.pays);
  try{
    if(!records.length&&!localStorage.getItem(sendHistoryKey)){button.hidden=true;return}
    const history=readDeviceSettings(sendHistoryKey);
    const now=Date.now();
    if(!history.firstRecordAt&&!history.full){
      // Older records may predate the reminder, or lack an edit timestamp.
      history.firstRecordAt=records.reduce((first,row)=>Math.min(first,Date.parse(row.saved)||now),now);
      localStorage.setItem(sendHistoryKey,JSON.stringify(history));
    }
    const due=now-(history.full||history.firstRecordAt)>=sendInterval;
    const changed=backupScope(history)>0;
    if(!due||!changed){button.hidden=true;return}
    if(!onOpen||history.shownOn===today()||document.hidden||!["today","overview"].includes(ui.active))return;
    button.textContent=history.full?"백업 후 30일이 지났어요 · 변경된 기록 백업하기":"첫 기록 후 30일이 지났어요 · 전체 백업하기";
    history.shownOn=today();
    localStorage.setItem(sendHistoryKey,JSON.stringify(history));
    button.hidden=false;
  }catch{button.hidden=true} // Optional device metadata must not interrupt record storage.
}
$("monthlySendReminder").onclick=()=>{
  $("monthlySendReminder").hidden=true;
  showTab("send");
};
function recordSuccessfulSend(startedAt,scope,action,snapshot){
  if(startedAt===null)return; // A header-only CSV contains no records.
  if(scope==="full")$("monthlySendReminder").hidden=true;
  const now=Date.now();
  try{
    const history=readDeviceSettings(sendHistoryKey);
    history.lastSentAt=now;
    history.actions={...history.actions,[scope]:action};
    // Records edited while the share sheet is open were not in this export.
    history[scope]=now;if(scope==="full")history.snapshot=snapshot;
    localStorage.setItem(sendHistoryKey,JSON.stringify(history));
    renderLastSend();
  }catch{} // A completed export stays successful if its reminder date cannot be saved.
}
const q=v=>{const s=String(v??"");return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
const stayFields=o=>[o.start,o.end,o.kind,o.country,o.city,o.site,o.client,o.lodging,o.b?1:"",o.l?1:"",o.d?1:"",o.memo,o.dayHours||"",o.id,o.saved,o.byDay?JSON.stringify(o.byDay):""];
const payFields=o=>[o.date,o.amount,o.currency,o.merchant,o.biz,o.cat,o.method,o.memo,o.txKey||"",o.signedAmount??"",o.id,o.saved,o.receipt||""];
const stayCSV=()=>[STAY_H.join(",")].concat([...S.stays].sort((a,b)=>a.start.localeCompare(b.start)).map(o=>stayFields(o).map(q).join(","))).join("\n");
function payCSV(){
  let rates={};
  try{rates=readDeviceSettings("fieldcal.fx")}catch(error){$("pvDone").textContent=error.message}
  const rows=[...S.pays].sort((a,b)=>a.date.localeCompare(b.date)).map(o=>{
    const code=backupCurrency(o.currency),rate=code&&code!=="EUR"?Number(rates[code]):0;
    return [...payFields(o),Number.isFinite(rate)&&rate>0?rate:"",o.region||(o.regionHint?o.regionHint+"(추정)":""),o.vat||"",o.invoiceDate||"",o.separatePayment?"1":"",o.linkedManual?"1":""].map(q).join(",");
  });
  return [PAY_H.join(","),...rows].join("\n");
}
async function copy(text,scope,recordCount){
  const startedAt=recordCount?Date.now():null;
  const label=scope==="일정"?"일정":"지출 기록";
  try{await navigator.clipboard.writeText(text);recordSuccessfulSend(startedAt,scope,"copy");$("sendDone").textContent=`${label}을 복사했어요. 보낼 곳을 열어 붙여넣으세요.`;toast(`${label}을 복사했어요`)}
  catch(e){$("restore").value=text;$("sendDone").textContent="자동 복사가 안 돼서 아래 칸에 넣어뒀어요. 길게 눌러 전체 선택 후 복사해주세요."}
}
function beforeExport(action){
  return ()=>{
    try{syncLocalRecords();return action()}
    catch(error){$("sendDone").textContent=error.message;toast(error.message)}
  };
}
$("cpStay").onclick=beforeExport(()=>copy(stayCSV(),"일정",S.stays.length));
$("cpPay").onclick=beforeExport(()=>copy(payCSV(),"결제",S.pays.length));
const isMobile=()=>/Android|iPhone|iPad|iPod/i.test(navigator.userAgent||"")||Boolean(window.matchMedia?.("(pointer:coarse)")?.matches);
function shareableFile(name,blob){
  if(S.dl||!isMobile()||!navigator.share||!navigator.canShare||typeof File!=="function")return null;
  try{
    const file=new File([blob],name,{type:blob.type||"application/octet-stream"});
    return navigator.canShare({files:[file]})?file:null;
  }catch{return null}
}
async function downloadFile(name,data,mime,opts){
  return (await requestFile(name,data,mime,opts)).message;
}
async function requestFile(name,data,mime,opts){
  if(S.dl){
    await S.dl.save({filename:name,data});
    return {action:"save",message:"파일을 저장했어요."};
  }
  const blob=data instanceof Blob?data:new Blob([data],{type:mime||"text/csv;charset=utf-8"});
  const file=opts?.share&&shareableFile(name,blob);
  if(file){
    try{await navigator.share({files:[file],title:name});return {action:"share",message:"파일 공유를 요청했어요."}}
    catch(e){if(e?.name==="AbortError")throw {code:"declined"}}
  }
  const url=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=url;link.download=name;
  document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  return {action:"download",message:file?"공유 창을 열 수 없어 파일 다운로드를 요청했어요.":"파일 다운로드를 요청했어요."};
}
async function save(name,text,scope,trackSend=true){
  const mime=scope==="full"?"application/json;charset=utf-8":null;
  const startedAt=trackSend?Date.now():null,snapshot=stamp(S.stays.concat(S.pays));
  try{
    const {action,message}=await requestFile(name,mime?text:"\uFEFF"+text,mime,{share:true});
    recordSuccessfulSend(startedAt,scope,action,snapshot);
    $("sendDone").textContent=message;toast(message);
  }catch(e){$("sendDone").textContent=e?.code==="declined"?"공유를 취소했어요.":"파일 저장에 실패했어요. 기기의 저장 공간과 권한을 확인해 주세요."}
}
$("dlStay").onclick=beforeExport(()=>save(`현장달력_${today()}.csv`,stayCSV(),"일정",S.stays.length>0));
$("dlPay").onclick=beforeExport(()=>save(`결제메모_${today()}.csv`,payCSV(),"결제",S.pays.length>0));
$("dlAll").onclick=beforeExport(()=>{
  let fx={};try{fx=JSON.parse(localStorage.getItem("fieldcal.fx")||"{}")}catch(e){}
  let priv={};try{priv=JSON.parse(localStorage.getItem("fieldcal.private")||"{}")}catch(e){}
  let source=localStorage.getItem("fieldcal.origin");
  if(!source){source=uid();localStorage.setItem("fieldcal.origin",source)}
  const payload=JSON.stringify({version:1,source,exportedAt:new Date().toISOString(),stays:S.stays,pays:S.pays,fx,private:priv},null,2);
  save(`현장달력_전체백업_${today()}.json`,payload,"full");
});

function validDate(s){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
  const date=new Date(s+"T00:00:00Z");
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===s;
}
function backupCurrency(value){
  const code=String(value??"").trim().toUpperCase()||"EUR";
  return code==="기타"||/^[A-Z]{3}$/.test(code)?code:null;
}
function currencyDigits(code){
  if(code==="EUR"||!/^([A-Z]{3})$/.test(code))return 2;
  const digits=new Intl.NumberFormat("en",{style:"currency",currency:code}).resolvedOptions().maximumFractionDigits;
  return Math.max(2,digits);
}
function readAmount(){
  const cur=payCurrency(), digits=currencyDigits(cur);
  let text=fP.amount.value.trim();
  if(cur==="KRW"){
    if(!/^(?:\d+|\d{1,3}(?:[,.]\d{3})+)$/.test(text)||text.includes(",")&&text.includes("."))return null;
    text=text.replace(/[,.]/g,"");
  }else if(/^\d{1,3}(?:,\d{3})+\.\d+$/.test(text))text=text.replaceAll(",","");
  else if(/^\d{1,3}(?:\.\d{3})+,\d+$/.test(text))text=text.replaceAll(".","");
  else if(/^[1-9]\d{0,2}[.,]\d{3}$/.test(text)&&digits===2&&text.endsWith("000"))return null;
  return paymentAmount(text,digits);
}
function amountPreview(){
  const v=readAmount();
  $("amountHint").textContent=!fP.amount.value?"":v===null?"통화와 구분자를 확인해 주세요":v.toLocaleString("ko-KR",{maximumFractionDigits:currencyDigits(payCurrency())})+" "+payCurrency();
}
fP.addEventListener("input",amountPreview);
function paymentAmount(value,precision=2){
  if(typeof value!=="string"&&typeof value!=="number")return null;
  const input=String(value).trim().replace(",",".");
  if(!/^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(input))return null;
  // Shift the decimal point before rounding (1.005 is 101 cents).
  const [digits,exponent="0"]=input.toLowerCase().split("e");
  const units=Math.round(Number(digits+"e"+(Number(exponent)+precision)));
  return Number.isSafeInteger(units)&&units>0?units/(10**precision):null;
}
function restorePayDetails(o,meta){
  if(meta.linkedManual===true&&o.txKey)o.linkedManual=true;
  if(!["업무","환불"].includes(o.biz))return;
  o.region=supplierRegions.includes(meta.region)?meta.region:"";
  o.regionHint=!o.region&&supplierRegions.includes(meta.regionHint)?meta.regionHint:"";
  const effective=o.region||o.regionHint;
  const allowed=effective==="독일"?germanRates:effective?foreignVat:[];
  o.vat=allowed.includes(meta.vat)?meta.vat:"";
  o.invoiceDate=validDate(meta.invoiceDate||"")?meta.invoiceDate:"";
  o.separatePayment=meta.separatePayment===true&&["N26","Wise"].includes(o.method)&&!o.txKey;
}
function restoredStay(row){
  if(!row)return null;
  const {start,kind}=row,end=row.end||start,site=String(row.site||"");
  if(!validDate(start)||!validDate(end)||end<start||!["출장","재택","휴무"].includes(kind)||(kind==="출장"&&!site.trim()))return null;
  let byDay;
  try{byDay=normalizeStayDays(row.byDay,start,end,row.lodging)}catch{return null}
  if(byDay&&kind!=="출장")return null;
  return {start,end,kind,country:row.country||"DE",city:String(row.city||""),site,client:String(row.client||""),lodging:String(row.lodging||""),b:row.b===true,l:row.l===true,d:row.d===true,memo:String(row.memo||""),dayHours:savedDayHours(kind,start,end,row.lodging,row.dayHours),...(byDay?{byDay}:{})};
}
const backupBusinesses=new Set(["업무","환불","개인","수입","기타수입","세금","이체","이동"]);
function restoredPay(row){
  if(!row)return null;
  const currency=backupCurrency(row.currency),biz=row.biz||"업무";
  const merchant=String(row.merchant||""),reviewed=Boolean(row.txKey)&&!row.linkedManual;
  const bankRow=reviewed&&["N26","Wise"].includes(row.method);
  const legacyBankRow=bankRow&&row.memo==="연말 정리에서 표시";
  const signed=Number(row.signedAmount);
  const precision=currencyDigits(currency);
  const amount=paymentAmount(row.amount,precision);
  if(!validDate(row.date)||amount===null||!currency||!backupBusinesses.has(biz)||(!merchant.trim()&&!legacyBankRow))return null;
  // 통장에서 분류한 행에는 분류 당시의 라벨이 있을 수 있어요.
  const cat=biz==="개인"?(reviewed?String(row.cat||""):""):(row.cat||"기타");
  const o={date:row.date,amount,currency,merchant,biz,cat,method:row.method||"기타",memo:String(row.memo||""),receipt:biz!=="개인"&&["있음","없음"].includes(row.receipt)?row.receipt:""};
  if(row.txKey){
    if(!Number.isFinite(signed)||signed===0)return null;
    o.txKey=String(row.txKey);o.signedAmount=signed;
  }
  restorePayDetails(o,row);
  return o;
}
function fromBackup(col,row){
  if(col==="stays")return restoredStay({
    start:row["시작일"],end:row["종료일"],kind:row["종류"]||"출장",country:row["나라코드"],
    city:row["도시"],site:row["현장"],client:row["고객"],lodging:row["숙소"],memo:row["메모"],
    b:row["아침제공"]==="1",l:row["점심제공"]==="1",d:row["저녁제공"]==="1",dayHours:row["당일출장시간"],byDay:row["날짜별설정"],
  });
  const region=row["공급자지역"]||"";
  return restoredPay({
    date:row["날짜"],amount:row["금액"],currency:row["통화"],merchant:row["가맹점"],biz:row["구분"],
    cat:row["분류"],method:row["결제수단"],memo:row["메모"],receipt:row["영수증"],
    txKey:row["원거래키"],signedAmount:row["원거래부호금액"],region,
    regionHint:region.endsWith("(추정)")?region.slice(0,-4):"",vat:row["부가세율"],invoiceDate:row["청구서일"],
    separatePayment:row["별도결제확인"]==="1",linkedManual:row["통장연결메모"]==="1",
  });
}
function paymentTotals(records){
  // Keep each currency and source separate. Amounts in backups are unsigned.
  const sums=new Map();
  for(const o of records){
    const code=o.currency,source=isManualPay(o)?"직접 기록":"통장 분류",key=code+source;
    if(!sums.has(key))sums.set(key,{code,source,digits:currencyDigits(code),charges:0,refunds:0,other:new Map()});
    const group=sums.get(key),units=Math.round(o.amount*10**group.digits);
    if(o.biz==="업무")group.charges+=units;
    else if(o.biz==="환불")group.refunds+=units;
    else{
      const direction=o.signedAmount>0?" 입금":o.signedAmount<0?" 출금":"";
      const label=o.biz==="개인"?"개인"+(direction||" 지출"):["이체","이동"].includes(o.biz)?"계좌 이체"+direction:
        o.biz==="세금"?"세금"+direction:o.biz==="기타수입"?"기타 수입":o.biz;
      group.other.set(label,(group.other.get(label)||0)+units);
    }
  }
  return [...sums.keys()].sort().map(key=>{
    const {code,source,charges,refunds,digits,other}=sums.get(key);
    const money=n=>(n/10**digits).toLocaleString("ko-KR",{maximumFractionDigits:digits})+(code==="EUR"?"€":" "+code);
    const parts=[];
    if(charges||refunds)parts.push("업무 지출 "+money(charges));
    if(refunds)parts.push("환불 "+money(refunds),charges>=refunds?"실제 쓴 돈 "+money(charges-refunds):"지출보다 환불이 "+money(refunds-charges)+" 더 많아요");
    for(const [label,units] of other)parts.push(label+" "+money(units));
    return source+" · "+parts.join(" · ");
  }).join("\n");
}
function mergeRecords(col,items){
  return withLatestRecords(()=>mergeLatestRecords(col,items));
}
async function mergeLatestRecords(col,items,target=S){
  const fields=col==="stays"?stayFields:payFields,legacyCount=col==="stays"?12:8;
  // Earlier exports have no IDs. Consume each matching row once to preserve two identical rides.
  const signature=o=>JSON.stringify(fields(o).slice(0,legacyCount).map(x=>String(x??"")));
  const available=new Map(),seenIds=new Map(),source=[],applied=[];
  for(const o of target[col]){
    const key=signature(o);
    if(!available.has(key))available.set(key,[]);
    available.get(key).push(o);
  }
  let added=0,updated=0,kept=0,invalid=0,error="";
  for(const {record,id,saved} of items){
    if(!record){invalid++;continue}
    if(id){
      const repeated=id&&seenIds.has(id);
      if(typeof id!=="string"||!/^[\w-]+$/.test(id)||repeated&&(!record.txKey||seenIds.get(id)!==record.txKey)){
        invalid++;continue;
      }
      seenIds.set(id,record.txKey);
    }
    const byId=id&&target[col].find(x=>x.id===id);
    const byBank=col==="pays"&&record.txKey&&target.pays.find(x=>x.txKey===record.txKey);
    if(byId&&byBank&&byId.id!==byBank.id){invalid++;continue}
    source.push(record);
    const existing=byId||byBank||(!id&&available.get(signature(record))?.pop());
    if(existing&&(!id&&!byBank||!Number.isFinite(Date.parse(saved))||Date.parse(saved)<=(Date.parse(existing.saved)||0))){
      applied.push(existing);kept++;continue;
    }
    record.id=existing?.id||id||uid();
    record.saved=Number.isFinite(Date.parse(saved))?new Date(saved).toISOString():new Date().toISOString();
    if(target!==S){
      if(existing)target[col][target[col].indexOf(existing)]=record;else target[col].push(record);
    }else try{await put(col,record,{locked:true})}catch(failure){error=failure.message;break}
    applied.push(record);
    if(existing)updated++;else added++;
  }
  return {col,total:items.length,added,updated,kept,invalid,source,applied,saveError:error};
}
async function restoreCSVText(text,file="지출 기록 CSV"){
  const rows=window.FieldCalFiles.parseCSV(text.replace(/^\uFEFF/,""),",",true,true);
  if(!rows.length)return {error:"붙여넣은 내용이 없어요"};
  const h=rows[0].cells.map(x=>x.trim());
  if(rows[0].malformed||new Set(h).size!==h.length)return {error:"백업 CSV 제목 행을 확인해 주세요."};
  const col=h[0]==="시작일"?"stays":h[0]==="날짜"?"pays":null;
  if(!col)return {error:"첫 줄이 '시작일,…' 또는 '날짜,…'로 시작해야 해요"};
  const rates={},conflicts=new Set();
  const items=rows.slice(1).map(({cells,malformed})=>{
    if(malformed||cells.length!==h.length)return {record:null};
    const row=Object.fromEntries(h.map((k,i)=>[k,cells[i]??""]));
    const record=fromBackup(col,row),raw=row["수동환율"]?.trim();
    if(col==="pays"&&record&&record.currency!=="EUR"&&raw){
      const cur=record.currency,rate=Number(raw.replace(",","."));
      if(Object.hasOwn(rates,cur)&&rates[cur]!==rate)conflicts.add(cur);
      rates[cur]=rate;
    }
    return {record,id:row["기록ID"],saved:row["수정시각"]};
  });
  const result=await mergeRecords(col,items);
  if(result.saveError)return result;
  for(const cur of conflicts)delete rates[cur];
  const restored=Object.keys(rates).length?await restoreSettings({fx:rates},file):"";
  const held=conflicts.size?`같은 파일의 환율이 서로 달라 ${[...conflicts].join(", ")} 환율 보류`:"";
  result.settings=[restored,held].filter(Boolean).join(" / ");
  return result;
}
function chooseSettings(file,changes){
  const area=$("restoreChoice"),fields=$("restoreFields");
  fields.replaceChildren();$("restoreChoiceTitle").textContent=file+" · 복원할 설정과 환율";
  const boxes=changes.map(change=>{
    const label=document.createElement("label"),box=document.createElement("input");
    box.type="checkbox";box.checked=change.before==null||change.before==="";
    label.append(box,document.createTextNode(`${change.label} · 기기 ${change.before||"(비어 있음)"} → 백업 ${change.value}`));
    fields.append(label);
    return box;
  });
  area.hidden=false;
  return new Promise(resolve=>{
    const finish=selected=>{
      area.hidden=true;fields.replaceChildren();
      $("applyRestoreChoice").onclick=null;$("skipRestoreChoice").onclick=null;
      resolve(selected);
    };
    $("applyRestoreChoice").onclick=()=>finish(changes.filter((_,i)=>boxes[i].checked));
    $("skipRestoreChoice").onclick=()=>finish([]);
  });
}
async function restoreSettings(data,file){
  const currentPrivate=loadPrivate(),currentFx=readDeviceSettings("fieldcal.fx"),changes=[];
  let same=0,invalid=0;
  function add(group,key,label,before,value){
    if(before===value)same++;else changes.push({group,key,label,before,value});
  }
  const p=data.private||{};
  for(const [key,label] of [["clients","거래처 이름"],["names","본인 이름"]]){
    if(typeof p[key]==="string"&&p[key].trim())add("private",key,label,currentPrivate[key],p[key].trim());
  }
  for(const [key,value] of Object.entries(p.rules||{})){
    if(!/^(입금|출금):.+/.test(key)||typeof value!=="string"||!value.trim()){invalid++;continue}
    try{new RegExp(value,"i")}catch{invalid++;continue}
    add("rule",key,`분류 규칙 ${key}`,currentPrivate.rules?.[key],value);
  }
  for(const [rawKey,v] of Object.entries(data.fx||{})){
    const key=rawKey.trim().toUpperCase();
    if((key!=="기타"&&!/^[A-Z]{3}$/.test(key))||!Number.isFinite(Number(v))||Number(v)<=0){invalid++;continue}
    add("fx",key,key==="기타"?"예전 기타 통화 환율 (통화 확인용)":`환율 ${key}`,currentFx[key],Number(v));
  }
  if(!changes.length&&!same&&!invalid)return "";
  const selected=changes.length?await chooseSettings(file,changes):[];
  const priv=loadPrivate(),fx=readDeviceSettings("fieldcal.fx");
  const next={...priv,rules:{...priv.rules}},rates={...fx};
  let nPrivate=0,nFx=0,concurrent=0,failed=0;
  const errors=[];
  for(const c of selected){
    const target=c.group==="fx"?rates:c.group==="rule"?next.rules:next;
    if(target[c.key]!==c.before){concurrent++;continue}
    target[c.key]=c.value;
    if(c.group==="fx")nFx++;else nPrivate++;
  }
  if(nPrivate){
    try{savePrivate(next,false)}catch(error){failed+=nPrivate;nPrivate=0;errors.push(error.message)}
  }
  if(nFx){
    try{saveRates(rates);window.FieldCalAnnual?.invalidate?.(true)}catch(error){failed+=nFx;nFx=0;errors.push(error.message)}
  }
  const kept=same+changes.length-selected.length+concurrent;
  return `설정 ${nPrivate}개·환율 ${nFx}개 적용, ${kept}개 유지`+
    (concurrent?` (검토 중 변경 ${concurrent}개)`:"")+
    (invalid?`, 형식 오류 ${invalid}개`:"")+
    (failed?`, 저장 실패 ${failed}개. ${[...new Set(errors)].join(" ")}`:"");
}
// A recovery file is valid only for the matching local import. Ordinary backups
// still merge by modification time; importing an old copy is not an undo.
async function restoreCheckpoint(token){
  if(S.mode!=="local")return {error:"이 기기에 저장한 기록에서만 복구할 수 있어요."};
  syncLocalRecords();
  const stored=localStorage.getItem(recoveryKey), saved=JSON.parse(stored||"null");
  if(!token||token!==saved?.undoToken)return {error:"이 기기의 마지막 복원 직전 파일만 되돌릴 수 있어요."};
  const check=()=>{
    if(lastRecordText!==saved.after||localStorage.getItem(recoveryKey)!==stored||
       localStorage.getItem(saved.sourceKey)!==saved.sourceAfter)
      throw Error("복원 이후 기록이 바뀌었어요. 현재 기록 보호를 위해 되돌리지 않았어요.");
  };
  check();
  const before=JSON.parse(saved.before);
  if(!confirm("마지막으로 불러온 기록을 되돌릴까요? 복원 전 일정 "+before.stays.length+"건, 지출 기록 "+before.pays.length+"건으로 돌아가요. 설정과 환율은 유지해요.")){
    return {error:"되돌리기를 취소했어요."};
  }
  await withLatestRecords(()=>{
    check();
    saveLocal(before.stays,before.pays);
    S.stays=before.stays;S.pays=before.pays;
    if(saved.sourceBefore===null)localStorage.removeItem(saved.sourceKey);
    else localStorage.setItem(saved.sourceKey,saved.sourceBefore);
    localStorage.removeItem(recoveryKey);
    closeDeletedEditors();render();renderLastSend();window.FieldCalAnnual?.invalidate?.(true);
  });
  return {results:[],settings:"복원 직전의 일정과 지출로 되돌렸어요."};
}

// Compare full, identified exports outside the lock. Commit both collections in one write.
async function compareBackup(data){
  syncLocalRecords();
  const before=lastRecordText, next={stays:S.stays.slice(),pays:S.pays.slice()},results=[],missing=[];
  const key="fieldcal.import."+data.source, old=readDeviceSettings(key);
  const sourceBefore=localStorage.getItem(key);
  if(!Number.isFinite(Date.parse(data.exportedAt)))throw Error("전체 백업을 만든 날짜를 확인해 주세요.");
  if(old.date&&Date.parse(data.exportedAt)<Date.parse(old.date)){
    throw Error("이 기기에 이미 반영한 파일보다 오래된 백업이에요. 기록을 바꾸지 않았어요.");
  }
  const newer=Date.parse(data.exportedAt)>Date.parse(old.date);
  const base={date:data.exportedAt};
  for(const col of ["stays","pays"]){
    const items=data[col].map(row=>({record:col==="stays"?restoredStay(row):restoredPay(row),id:row?.id,saved:row?.saved}));
    results.push(await mergeLatestRecords(col,items,next));
    base[col]=stamp(items.filter(i=>i.record&&i.id));
    if(newer)for(const row of S[col]){
      if(Object.hasOwn(old[col]||{},row.id)&&!Object.hasOwn(base[col],row.id)){
        missing.push({row,col,changed:Date.parse(old[col][row.id])!==Date.parse(row.saved)});
        base[col][row.id]=old[col][row.id];
      }
    }
  }
  if(results.some(r=>r.invalid))throw Error("읽지 못한 항목이 있어 전체 백업 적용을 중단했어요.");
  if(S.stays.length||S.pays.length){
    const panel=document.createElement("dialog");
    panel.className="backupCompare mergePreview";
    panel.setAttribute("aria-labelledby","mergeTitle");
    panel.innerHTML='<form method="dialog"><h2 id="mergeTitle">전체 백업 비교</h2>'+
      results.map(r=>`<p><strong>${r.col==="stays"?"일정":"지출 기록"}</strong> · 추가 ${r.added}건 · 수정 ${r.updated}건 예정 · 유지 ${r.kept}건</p>`).join("")+
      (missing.length?"<strong>이전 파일에만 있던 기록</strong><p>선택한 기록만 이 기기에서 삭제해요. 선택하지 않아도 위의 추가와 수정은 적용돼요.</p>":"")+
      missing.map(({row,changed},i)=>'<label><input type="checkbox" value="'+i+'" '+(changed?"disabled":"")+'> '+esc([row.date||row.start,row.merchant||row.site||row.kind,row.biz,row.amount,row.currency,changed?"기기에서 수정됨 · 유지":""].filter(Boolean).join(" "))+'</label>').join("")+
      '<p role="status"></p><div class="row"><button value="cancel" class="btn">취소</button><button value="apply" class="btn main"></button></div></form>';
    document.body.append(panel);
    const selected=new Set(),apply=panel.querySelector('[value="apply"]');
    panel.onchange=()=>{
      selected.clear();for(const input of panel.querySelectorAll(":checked"))selected.add(missing[input.value].row);
      const pays=next.pays.filter(r=>!selected.has(r));
      const stays=next.stays.filter(r=>!selected.has(r));
      const summary=panel.querySelector('[role=status]');
      summary.textContent=(selected.size?"삭제 예정 "+selected.size+"건\n":"")+"합친 뒤 일정 "+stays.length+"건 · 지출 기록 "+pays.length+"건\n"+paymentTotals(pays);
      apply.classList.toggle("danger",selected.size>0);
      apply.classList.toggle("main",!selected.size);
      apply.textContent=selected.size?"합치고 "+selected.size+"건 삭제":"기록 합치기";
    };
    panel.onchange();panel.showModal();await new Promise(resolve=>panel.onclose=resolve);panel.remove();
    if(panel.returnValue!=="apply")return null;
    for(const {col,row} of missing)if(selected.has(row)){
      next[col]=next[col].filter(o=>o!==row);delete base[col][row.id];
      const result=results.find(r=>r.col===col);
      result.deleted=(result.deleted||0)+1;
    }
  }
  await withLatestRecords(()=>{
    if(lastRecordText!==before||localStorage.getItem(key)!==sourceBefore)throw Error("다른 창에서 변경했어요. 다시 비교해 주세요.");
    const after=JSON.stringify(next),sourceAfter=JSON.stringify(base);
    if(after===before){
      if(newer||!old.date){
        writeStored(key,base);
        const previous=readDeviceSettings(recoveryKey);
        if(previous.undoToken&&previous.after===after&&previous.sourceKey===key&&previous.sourceAfter===sourceBefore){
          writeStored(recoveryKey,{...previous,sourceAfter});
        }
      }
      return;
    }
    const prior=localStorage.getItem(recoveryKey);
    try{
      if(before)writeStored(recoveryKey,{undoToken:uid(),before,after,sourceKey:key,sourceBefore,sourceAfter});
      writeStored(key,base);
      saveLocal(next.stays,next.pays);
    }catch(error){
      for(const [k,v] of [[key,sourceBefore],[recoveryKey,prior]]){
        if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);
      }
      throw error;
    }
    Object.assign(S,next);closeDeletedEditors();render();renderLastSend();
    window.FieldCalAnnual?.invalidate?.();
  });
  return results;
}
$("previousBackup").onclick=async()=>{
  try{
    const old=readDeviceSettings(recoveryKey);
    if(!old.undoToken&&!old.pays){toast("복원 직전 기록이 없어요");return}
    const copy=old.undoToken?{...JSON.parse(old.before),undoToken:old.undoToken}:old;
    toast(await downloadFile("복원직전.json",JSON.stringify(copy),"application/json"));
  }catch{toast("파일을 받지 못했어요")}
};
async function restoreJSONText(text,file){
  let data;
  try{data=JSON.parse(text.replace(/^\uFEFF/,""))}catch(e){return {error:"JSON 백업 파일 형식이 올바르지 않아요"}}
  if(data?.undoToken)return restoreCheckpoint(data.undoToken);
  if(!data||(!Array.isArray(data.stays)&&!Array.isArray(data.pays)))return {error:"현장 달력 전체 백업 JSON 파일이 아니에요"};
  const compare= S.mode==="local"&&Array.isArray(data.stays)&&Array.isArray(data.pays)&&typeof data.source==="string"&&/^[\w-]+$/.test(data.source);
  const results=compare?await compareBackup(data):[];
  if(!results)return {error:"복원을 취소했어요."};
  if(!compare&&Array.isArray(data.stays)&&data.stays.length){
    const items=data.stays.map(o=>({record:restoredStay(o),id:o?.id,saved:o?.saved}));
    results.push(await mergeRecords("stays",items));
  }
  if(!compare&&Array.isArray(data.pays)&&data.pays.length){
    const items=data.pays.map(o=>({record:restoredPay(o),id:o?.id,saved:o?.saved}));
    results.push(await mergeRecords("pays",items));
  }
  let settings;
  try{settings=await restoreSettings(data,file)}catch(error){settings="설정·환율 복원 실패. "+error.message}
  return {results,settings};
}
function formatRestoreSummary(r){
  const label=r.col==="stays"?"현장 달력":"지출 기록";
  let totals="";
  if(r.col==="pays"&&r.source.length){
    const from=paymentTotals(r.source),to=paymentTotals(r.applied);
    totals=from===to?"\n"+to:"\n백업 파일\n"+from+"\n이 기기에 반영한 기록\n"+to;
  }
  const remaining=r.total-r.applied.length-r.invalid;
  return `${label} ${r.total}건 중 ${r.applied.length}건 반영 (추가 ${r.added}, 수정 ${r.updated}, 유지 ${r.kept}, 읽지 못함 ${r.invalid})`+
    (r.deleted?" · 기기에서 "+r.deleted+"건 삭제":"")+
    (r.saveError?` · 미저장 ${remaining}건. ${r.saveError}`:totals);
}
function setRestoring(busy){
  $("doRestore").disabled=busy;
  $("restoreFile").disabled=busy;
  document.querySelector('[data-pick="restoreFile"]').disabled=busy;
  if(!busy)renderLastSend();
}
$("doRestore").onclick=async()=>{
  if($("doRestore").disabled)return;
  setRestoring(true);
  try{
    const r=await restoreCSVText($("restore").value);
    if(r.error){$("restoreDone").textContent=r.error;return}
    $("restoreDone").textContent=formatRestoreSummary(r)+(r.settings?"\n"+r.settings:"");
    if(r.saveError)return;
    if(!r.invalid){$("restore").value="";toast("백업 내용을 불러왔어요")}
  }catch(error){$("restoreDone").textContent=error.message
  }finally{setRestoring(false)}
};
$("restoreFile").onchange=async e=>{
  const input=e.target,files=[...input.files];if(!files.length||input.disabled)return;
  setRestoring(true);
  const status=$("restoreFileN");
  if(status)status.textContent=files.map(f=>f.name).join(", ");
  const msgs=[];$("restoreDone").textContent="백업을 확인하고 있어요.";
  try{
    for(const file of files){
      try{
        const text=await file.text();
        if(/\.json$/i.test(file.name)||text.trimStart().startsWith("{")){
          const res=await restoreJSONText(text,file.name);
          const parts=res.error?[res.error]:[...res.results.map(formatRestoreSummary),res.settings].filter(Boolean);
          msgs.push(file.name+" · "+(parts.join("\n")||"복원할 기록과 설정이 없어요"));
        }else{
          const res=await restoreCSVText(text,file.name);
          msgs.push(file.name+" · "+(res.error||[formatRestoreSummary(res),res.settings].filter(Boolean).join("\n")));
        }
      }catch(error){msgs.push(file.name+" · 복원 중 오류. "+error.message)}
    }
    $("restoreDone").textContent=msgs.join("\n\n");
  }finally{input.value="";setRestoring(false)}
};
// 파일 선택은 '파일 선택' 버튼을 눌렀을 때만 열고, 카드 위 드래그앤드롭만 추가 지원해요.
document.querySelectorAll("button[data-pick]").forEach(btn=>{
  btn.onclick=()=>$(btn.dataset.pick)?.click();
});
document.querySelectorAll("[data-drop]").forEach(box=>{
  const id=box.dataset.drop;
  box.addEventListener("dragover",e=>{e.preventDefault();box.classList.add("is-drag")});
  box.addEventListener("dragleave",e=>{if(!box.contains(e.relatedTarget))box.classList.remove("is-drag")});
  box.addEventListener("drop",e=>{
    e.preventDefault();box.classList.remove("is-drag");
    const input=$(id),files=e.dataTransfer?.files;
    if(!input||input.disabled||!files?.length)return;
    const dt=new DataTransfer();
    for(const f of files){dt.items.add(f);if(!input.multiple)break}
    input.files=dt.files;
    input.dispatchEvent(new Event("change"));
  });
});

window.FieldCal={get stays(){return S.stays},get pays(){return S.pays},get ui(){return ui},navigate:showTab,addPay:(o,opts)=>put("pays",o,opts),delPay:(id,opts)=>del("pays",id,opts),syncLocalRecords,saveReviewPays,calendarDays,openCalendarDate,openYearCalendar,openReviewPay,uid,dl:()=>S.dl,downloadFile,toast,saveRates,vibrateStep};
/* ── 이 기기 설정(거래처·본인 이름) ── */
function readDeviceSettings(key){
  try{
    const data=JSON.parse(localStorage.getItem(key)||"{}");
    if(!data||typeof data!=="object"||Array.isArray(data))throw new Error();
    return data;
  }catch(error){throw new Error("기기에 저장된 설정을 읽지 못했어요. 브라우저의 저장 권한과 백업 파일을 확인해 주세요.",{cause:error})}
}
function loadPrivate(){return readDeviceSettings("fieldcal.private")}
const settingsDialog=$("settingsDialog");
const settingsBody=settingsDialog.querySelector(".settings-body");
const settingsConflict="다른 곳에서 설정이 바뀌었어요. 창을 닫고 다시 열어 최신 내용을 확인해 주세요.";
let openedSettings={};
function settingsValues(){
  return {clients:$("pvClients").value.trim(),names:$("pvNames").value.trim()};
}
const sameNames=(a,b)=>String(a.clients||"").trim()===String(b.clients||"").trim()&&
  String(a.names||"").trim()===String(b.names||"").trim();
const settingsChanged=()=>!sameNames(openedSettings,settingsValues());
function settingsError(message){
  $("pvDone").textContent=message;
  if(settingsDialog.open)settingsBody.scrollTop=settingsBody.scrollHeight;
}
function showDeviceSettings(settings){
  if(settingsDialog.open&&settingsChanged()){
    if(!sameNames(settings,openedSettings))settingsError(settingsConflict);
    return;
  }
  openedSettings=settings;
  $("pvClients").value=settings.clients||"";$("pvNames").value=settings.names||"";
  $("settingsSaved").hidden=!($("pvClients").value.trim()||$("pvNames").value.trim());
  $("pvDone").textContent="";
}
function openSettings(event){
  if(settingsDialog.open)return;
  $("toast").classList.remove("show");
  try{showDeviceSettings(loadPrivate())}
  catch(error){$("pvDone").textContent=error.message}
  ui.settings(event?.currentTarget===$("backupSettingsLink")?"private":"");
  settingsDialog.showModal();
  ui.motion.enter(settingsDialog);
  settingsBody.scrollTop=0;
}
$("settingsLink").onclick=$("backupSettingsLink").onclick=openSettings;
settingsDialog.onclose=()=>{
  if(settingsDialog.open)return;
  try{showDeviceSettings(loadPrivate())}catch(error){$("pvDone").textContent=error.message}
};
$("settingsForm").oninput=()=>{
  const {clients,names}=settingsValues();
  $("settingsSaved").hidden=settingsChanged()||!(clients||names);
  $("pvDone").textContent="";
};
$("pvClients").onkeydown=e=>{
  if(e.key==="Enter"&&!e.isComposing){e.preventDefault();$("pvNames").focus()}
};
function saveRates(rates){
  writeStored("fieldcal.fx",rates);
  if(window.FieldCalAnnual?.state)window.FieldCalAnnual.state.fx={...rates};
  setState();
}
function savePrivate(p,announce=true){
  const prev=loadPrivate();
  if(announce&&!sameNames(prev,openedSettings))throw Error(settingsConflict);
  const clean={clients:String(p.clients||"").trim(),names:String(p.names||"").trim(),rules:p.rules&&typeof p.rules==="object"?p.rules:prev.rules||{}};
  writeStored("fieldcal.private",clean);setState();
  if(announce)settingsDialog.close();
  else showDeviceSettings(clean);
  window.FieldCalAnnual?.resetRules?.();window.FieldCalAnnual?.invalidate?.(true);
  if(announce)toast("자동 분류 기준을 저장했어요");
}
$("settingsForm").onsubmit=e=>{
  e.preventDefault();
  if(!settingsChanged()){settingsDialog.close();return}
  try{savePrivate(settingsValues())}
  catch(error){settingsError(error.message)}
};
try{showDeviceSettings(loadPrivate())}
catch(error){$("pvDone").textContent=error.message}
const isSetupHash=h=>h.startsWith("#s=")||h.startsWith("#setup=");
const inAppBrowser=/KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent||"");
function checkInAppBanner(){
  const el=$("inappWarn");if(!el)return;
  if(!inAppBrowser){el.hidden=true;return}
  el.hidden=false;
  el.textContent=isSetupHash(location.hash)
    ?"카카오톡 안에서 열면 설정과 기록이 홈 화면 앱으로 이어지지 않을 수 있어요. 오른쪽 아래(⋮) 또는 공유 버튼에서 'Safari / Chrome으로 열기'를 누른 뒤 홈 화면에 추가해 주세요."
    :"카카오톡 안에서는 기록이 사라질 수 있어요. 오른쪽 아래(⋮)에서 'Safari / Chrome으로 열기'로 열어 홈 화면에 추가해 주세요.";
}
// 설정 링크: 짧은 #s=(거래처·이름을 압축) 또는 예전의 긴 #setup=(JSON) 둘 다 받아요.
const b64bytes=t=>{const b=t.replace(/-/g,"+").replace(/_/g,"/");const bin=atob(b+"===".slice((b.length+3)%4));return Uint8Array.from(bin,c=>c.charCodeAt(0))};
async function readSetupHash(h){
  if(h.startsWith("#setup="))return JSON.parse(new TextDecoder().decode(b64bytes(h.slice(7))));
  const txt=await new Response(new Blob([b64bytes(h.slice(3))]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
  const [clients="",names=""]=txt.split("\n");
  return{clients:clients.split(",").join(", "),names:names.split(",").join(", ")};
}
async function applySetupHash(){
  checkInAppBanner();
  const h=location.hash;
  if(!isSetupHash(h))return;
  try{
    const p=await readSetupHash(h);
    try{savePrivate(p,false)}catch(error){$("pvDone").textContent=error.message;toast(error.message);return}
    if(!inAppBrowser)toast("링크로 받은 설정을 저장했어요");
  }catch(e){toast("설정 링크를 읽지 못했어요")}
  // 인앱 브라우저에서는 외부 브라우저(Safari/Chrome)로 넘길 때 설정 링크가 그대로 전달되도록 해시를 남겨둬요.
  if(!inAppBrowser){try{history.replaceState(history.state,"",location.pathname+location.search)}catch(e){}}
}
const setupReady=applySetupHash();addEventListener("hashchange",applySetupHash);

let currentDay=today();
const draftKey="fieldcal.draft.";
function leaveDraft(col){
  if(!dirty.has(col))return true;
  if(!confirm(col==="stays"?"작성 중인 일정을 비울까요?":"작성 중인 지출 기록을 비울까요?"))return false;
  clearDraftData(col);return true;
}
let tabDraftId=uid();
try{tabDraftId=sessionStorage.getItem("fieldcal.window")||tabDraftId;sessionStorage.setItem("fieldcal.window",tabDraftId)}catch{}
function clearDraftData(col){
  if(!dirty.delete(col))return;
  try{sessionStorage.removeItem(draftKey+col);localStorage.removeItem(draftKey+col+"."+tabDraftId)}catch{}
}
function snapshotDrafts(){
  try{
    for(const col of dirty){
      const form=col==="stays"?fS:fP;
      const key=draftKey+col+"."+tabDraftId;
      // Keep an unclaimed draft when the user starts another edit first.
      const pending=$("resumeDraft").querySelector('[data-draft="'+col+'"]');
      if(pending?.dataset.key===key){
        const prior=sessionStorage.getItem(draftKey+col)||localStorage.getItem(key);
        if(prior){
          const separate=draftKey+col+"."+uid();
          localStorage.setItem(separate,JSON.stringify({...JSON.parse(prior),closed:true}));
          pending.dataset.key=separate;
        }
      }
      const fields=Array.from(form.elements).filter(el=>el.tagName!=="BUTTON"&&(el.name||el.id)).map(el=>[el.id,el.name,el.value,el.checked]);
      const text=JSON.stringify({fields,orig:editingOriginal[col],returnDate,at:Date.now(),mode:dateMode,detailsOpen:$("payMoreDetails").open,
        stage:col==="stays"?entry.stage:0,quick:col==="pays"?entry.fast:""});
      sessionStorage.setItem(draftKey+col,text);
      localStorage.setItem(key,text);
    }
    return true;
  }catch{return false}
}
function syncDraftRows(){ui.syncDrafts()}
async function offerDrafts(recheck=false,ownDraft=""){
  // Closing a mobile tab may skip pagehide. A browser-held lock ends with the tab.
  let live;
  if(!ownDraft&&navigator.locks?.query){
    try{
      const prefix="fieldcal.window.";
      if(!recheck)navigator.locks.request(prefix+tabDraftId,()=>new Promise(()=>{})).catch(()=>{});
      const {held}=await navigator.locks.query();
      live=new Set(held.map(lock=>lock.name).filter(name=>name.startsWith(prefix)).map(name=>name.slice(prefix.length)));
    }catch{}
  }
  // An immediate reopen can precede release of the previous tab's lock.
  if(!recheck&&live?.size>1)setTimeout(()=>offerDrafts(true),900);
  for(const col of ["stays","pays"]){
    if(ownDraft&&col!==ownDraft)continue;
    if($("resumeDraft").querySelector('[data-draft="'+col+'"]'))continue;
    let d,key=draftKey+col+"."+tabDraftId;
    try{
      d=JSON.parse(sessionStorage.getItem(draftKey+col));
      if(!d){
        const drafts=Object.keys(localStorage).filter(k=>k.startsWith(draftKey+col+"."))
          .map(k=>[k,JSON.parse(localStorage.getItem(k))]).filter(([k,v])=>v?.fields&&(live?!live.has(k.split(".").at(-1)):v.closed)).sort((a,b)=>b[1].at-a[1].at);
        if(drafts.length)[key,d]=drafts[0];
      }
    }catch{}
    if(!d?.fields||dirty.has(col))continue;
    const row=document.createElement("div"),stay=col==="stays";
    row.dataset.draft=col;row.dataset.key=key;
    const draftDate=Array.isArray(d.fields)&&d.fields.find(field=>field?.[0]===(stay?"s1":"p1"))?.[2];
    if(/^\d{4}-\d{2}-\d{2}$/.test(draftDate))row.dataset.date=draftDate;
    if(!stay&&Array.isArray(d.fields)){
      const val=id=>d.fields.find(field=>field?.[0]===id)?.[2]||"";
      row.dataset.subject=ui.draftSubject(val);
    }
    row.innerHTML='<button type="button" data-resume>'+(stay?"일정":"지출")+' 이어 쓰기</button><button type="button" data-discard>초안 버리기</button>';
    $("resumeDraft").append(row);syncDraftRows();
    row.onclick=e=>{
      if(!e.target.closest("button"))return;
      key=row.dataset.key;
      if(e.target.closest("[data-discard]")){
        if(!confirm((stay?"일정":"지출")+" 초안을 버릴까요? 저장한 기록은 그대로예요."))return;
        if(key===draftKey+col+"."+tabDraftId)sessionStorage.removeItem(draftKey+col);
        localStorage.removeItem(key)
      }
      else{
        if(dirty.has(col)){toast("먼저 작성 중인 기록을 저장해 주세요.");return}
        try{syncLocalRecords()}catch(error){toast(error.message);return}
        if(d.orig&&!S[col].some(o=>JSON.stringify(o)===JSON.stringify(d.orig))){toast("원본이 변경되었어요. 최신 기록을 확인해 주세요.");return}
        // Never let a newly resumed form inherit the ID of an unrelated open editor.
        if(stay)resetStay();else{resetPay();$("paidNotice").hidden=true}
        showTab(stay?"cal":"pay");
        if(d.orig)stay?editStay(d.orig.id):editPay(d.orig.id);
        if((stay?S.editStay:S.editPay)!==(d.orig?.id??null)){toast("기존 기록을 다시 확인해 주세요.");return}
        const form=stay?fS:fP;
        for(const [id,name,value,checked] of d.fields){
          const el=id?$(id):Array.from(form.elements).find(e=>e.name===name&&e.value===value);
          if(!el||el.form!==form||el.tagName==="BUTTON")continue;
          if(["radio","checkbox"].includes(el.type))el.checked=checked;else el.value=value;
        }
        if(stay){dateMode=d.orig?d.mode||"":"";endTouched=true;syncDraft(true);goToStayForm()}
        else{
          returnDate=d.returnDate||"";currencyTouched=true;$("payMoreDetails").open=!!d.detailsOpen;
          const val=id=>d.fields.find(r=>r[0]===id)?.[2];
          syncPayDetails(val("pRegion"),val("pVat"));amountPreview()
        }
        entry.restore(stay?{stage:d.stage}:{quick:d.quick});
        row.remove();
        dirty.add(col);if(snapshotDrafts()&&key!==draftKey+col+"."+tabDraftId)localStorage.removeItem(key);
      }
      row.remove();syncDraftRows();
    };
  }
}
function refreshDate(){
  if(currentDay===today())return;
  currentDay=today();
  if(!dirty.has("stays")&&!S.editStay&&fS.hidden){resetStay();monthBoard.clearDraft()}
  if(!dirty.has("pays")&&!S.editPay&&!returnDate&&ui.active!=="pay")resetPay();
  render();window.FieldCalAnnual?.refreshYear?.()
}
function rememberEntry(col){
  dirty.add(col);queueMicrotask(()=>{snapshotDrafts();syncDraftRows()});
}
function setupFlow(){
  const kind=fP.querySelector('[name="biz"]').closest('[role=radiogroup]').parentElement;
  kind.classList.add("full");fP.querySelector("[data-business]").before(kind);
  const stickySave=()=>fS.classList.toggle("editing",!$("tab-cal").hidden&&fS.getBoundingClientRect().top<180);
  addEventListener("scroll",stickySave,{passive:true});
  const recent=$("recentSites");
  const more=document.createElement("button");more.type="button";more.textContent="더 보기";more.className="chip";
  $("recentWrap").append(more);more.onclick=()=>more.textContent=recent.classList.toggle("expanded")?"접기":"더 보기";
  $("lodge").parentElement.after($("dayHoursField"));
  stickySave();
  document.querySelector(".backup-switch").onclick=e=>{
    const target=e.target.closest("[data-backup-to]")?.dataset.backupTo;
    if(!target)return;
    $(target).focus({preventScroll:true});
    $(target).scrollIntoView({block:"start",behavior:ui.motionOff()?"instant":"smooth"});
  };
  
  $("blankPayment").onclick=()=>openPayForDate(fS.start.value);
  for(const [form,col] of [[fS,"stays"],[fP,"pays"]]){
    const remember=()=>rememberEntry(col);
    form.oninput=remember;
    form.onchange=remember;
    form.addEventListener("click",e=>{if(e.target.closest("[data-dur],[data-pday],[data-pay-cat],[data-preset]"))remember()});
  }
  addEventListener("pagehide",event=>{
    if(snapshotDrafts()&&!event.persisted)for(const col of dirty){
      const key=draftKey+col+"."+tabDraftId;
      try{localStorage.setItem(key,JSON.stringify({...JSON.parse(sessionStorage.getItem(draftKey+col)),closed:true}))}catch{}
    }
  });
  // Schedule by local midnight (including daylight saving changes). The short
  // recheck also handles a time-zone change without a background/foreground event.
  let clockTimer;
  function checkLocalDay(){
    clearTimeout(clockTimer);
    if(document.hidden)return;
    refreshDate();
    const now=new Date(),next=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
    clockTimer=setTimeout(checkLocalDay,Math.min(60000,Math.max(100,next-now+80)));
  }
  addEventListener("pageshow",checkLocalDay);
  addEventListener("focus",checkLocalDay);
  addEventListener("pagehide",()=>clearTimeout(clockTimer));
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){clearTimeout(clockTimer);snapshotDrafts()}else checkLocalDay();
  });
  checkLocalDay();
  document.addEventListener("click",e=>{
    const button=e.target.closest("#offlineApply,#appCheckUpdate");
    if(!button||!/지금 업데이트|새로고침/.test(button.textContent))return;
    const warning=settingsDialog.open&&settingsChanged()?"업데이트 전에 설정을 저장하거나 취소해 주세요.":
      !snapshotDrafts()?"먼저 작성 중인 기록을 저장해 주세요.":"";
    if(!warning)return;
    e.stopImmediatePropagation();
    if(settingsDialog.open)settingsError(warning);else toast(warning);
  },true);
}
// Close a temporary choice before leaving the underlying screen. Preserve any
// unfinished schedule with the same snapshot mechanism as a page refresh.
function backWithin(page){
  if(page==="round")return window.FieldCalAnnual?.back?.();
  if(page==="transactions"&&$("txDetail")){$("txRows").querySelector('[data-tx][aria-expanded="true"]')?.click();return true}
  if(page==="pay"){
    const confirm=$("payList").querySelector(".confirm [data-no]");
    if(confirm){confirm.click();return true}
    const compact=$("quickAdjust");
    if(compact?.getAttribute("aria-expanded")==="true"){compact.click();return true}
    if(S.editPay&&payListOrigin&&!dirty.has("pays")){cancelPayEdit();return true}
    const opened=$("payList").querySelector("details[open]");
    if(opened&&!S.editPay){
      opened.open=false;opened.querySelector("summary").focus({preventScroll:true});return true;
    }
  }
  if(page!=="cal")return false;
  if(entry.previousStep())return true;
  if(!fS.hidden){
    const stayHere=entry.startedInCalendar||!entry.stage&&!$("tab-cal").classList.contains("simple-day");
    if(!pauseStay())return true;
    if(ui.active==="today")return true;
    if(stayHere){window.scrollTo({top:0,behavior:"instant"});ui.motion.enter($("calBoard"));return true}
    return false;
  }
  if(!$("calHomeActions").hidden){$("calHomeCancel").click();return true}
  if(!$("calDayDetail").hidden){$("calDayDetail").querySelector("[data-close]")?.click();return true}
  if(!$("calDraftBar").hidden&&!S.editStay){$("calDraftClear").click();return true}
  return false;
}
/* ── 시작 ── */
const ui=window.createFieldExperience({$,S,esc,CN,today,shiftDate,dnum,fmt,monthLabel,isManualPay,calendarDays,toast,
  navigate:showTab,monthBoard,editStay,editPay,renderLastSend,backWithin,settingsChanged,loadPrivate,saveRates,readDeviceSettings,dirty,resetStay,resetPay});
const entry=window.createFieldEntry({$,ui,esc,fS,fP,S,CN,today,fmt,dnum,dateCaption,clearStayError,showStayError,validDate,shiftDate,syncKind,syncDraft,resetStay,
  compactDates,leaveDraft,openPayForDate,syncPayDetails,payCurrency,readAmount,currencyDigits,goToStayForm,navigate:showTab,remember:rememberEntry});
checkStorageProtection();
try{syncLocalRecords()}catch{/* The persistent warning keeps damaged records recoverable. */}
setupFlow();resetStay();resetPay();render();
showTab(ui.startup(),true);
setupReady.then(ui.mountBack);
offerDrafts();
checkSendReminder(true);
window.addEventListener("storage",event=>{
  if(event.storageArea!==localStorage)return;
  const changed=key=>event.key===null||event.key===key;
  if(changed(KEY)){
    try{syncLocalRecords()}catch{window.FieldCalAnnual?.invalidate?.(true)}
  }
  if(changed("fieldcal.private")){
    try{showDeviceSettings(loadPrivate())}
    catch(error){$("pvDone").textContent=error.message}
    window.FieldCalAnnual?.resetRules?.();
  }
  if(changed("fieldcal.fx")&&window.FieldCalAnnual?.state){
    try{window.FieldCalAnnual.state.fx=readDeviceSettings("fieldcal.fx")}
    catch(error){window.FieldCalAnnual.state.fx={};$("pvDone").textContent=error.message}
  }
  if(changed("fieldcal.private")||changed("fieldcal.fx"))window.FieldCalAnnual?.invalidate?.(true);
  if(changed(sendHistoryKey)||changed(recoveryKey)){renderLastSend();checkSendReminder(false)}
});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkSendReminder(true)});
(async()=>{
  const use=window.claude&&window.claude.use;if(!use)return;
  const [db,user,dl]=await Promise.all([use("db"),use("user"),use("downloads")].map(p=>p.catch(()=>null)));
  if(dl)S.dl=dl;
  if(!db)return;
  const can=user?await user.can("data.write").catch(()=>null):null;
  if(can===false)return;
  S.db=db;
  const got={stays:null,pays:null};
  const timer=setTimeout(()=>{if(S.mode!=="db")$("state").innerHTML='<i class="dot" aria-hidden="true"></i><b>기기 저장</b> · 연결 대기 중'},10000);
  for(const col of ["stays","pays"]){
    db.collection(col).onSnapshot(snap=>{
      if(snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
      clearTimeout(timer);
      const remote=snap.docs.map(d=>d.data());
      let next=remote;
      const firstSnapshot=got[col]===null;
      if(firstSnapshot){
        const local=col==="stays"?S.stays:S.pays,ids=new Set(remote.map(x=>x.id));
        const only=local.filter(x=>!ids.has(x.id));
        got[col]=true;S.mode="db";
        for(const o of only)db.collection(col).doc(o.id).set(o).catch(toLocal);
        next=remote.concat(only);
      }
      const pending=pendingIds[col];
      if(pending.size)next=next.filter(row=>!pending.has(row.id)).concat(S[col].filter(row=>pending.has(row.id)));
      const old=new Map(S[col].map(o=>[o.id,o]));
      const unchanged=next.length===old.size&&next.every(o=>{
        const prev=old.get(o.id);
        return prev&&Object.keys(prev).length===Object.keys(o).length&&Object.keys(o).every(k=>prev[k]===o[k]);
      });
      if(unchanged){setState();return}
      S[col]=next;closeDeletedEditors();
      try{saveLocal()}catch{deviceIssue="서버 기록은 받았어요. 이 기기의 오프라인 사본을 갱신하려면 저장 공간과 권한을 확인해 주세요."}
      render();if(firstSnapshot)checkSendReminder(true);window.FieldCalAnnual?.invalidate?.();
    },e=>{clearTimeout(timer);toLocal(e)});
  }
})();
}
