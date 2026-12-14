// 일정과 지출을 입력할 때와 백업에서 다시 읽을 때 같은 기준을 적용해요.
if(!document.currentScript?.dataset.expired){
  document.currentScript.dataset.started="true";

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
function usesDayHours(kind,start,end,lodging){
  return kind==="출장"&&Boolean(start)&&(start===(end||start)||lodging==="숙박없음");
}
function savedDayHours(kind,start,end,lodging,value){
  if(!usesDayHours(kind,start,end,lodging))return "";
  return ["over8","upTo8"].includes(value)?value:"unknown";
}
const supplierRegions=["독일","EU","EU 밖"];
const germanRates=["0%","7%","19%"],foreignVat=["현지 VAT 있음","현지 VAT 없음"];
function validDate(s){
  if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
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
function paymentAmount(value,precision=2){
  if(typeof value!=="string"&&typeof value!=="number")return null;
  const input=String(value).trim().replace(",",".");
  if(!/^\+?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(input))return null;
  // Shift the decimal point before rounding (1.005 is 101 cents).
  const [digits,exponent="0"]=input.toLowerCase().split("e");
  const units=Math.round(Number(digits+"e"+(Number(exponent)+precision)));
  return Number.isSafeInteger(units)&&units>0?units/(10**precision):null;
}
window.FieldRecordValues=Object.freeze({mealNames,hourNames,normalizeStayDays,stayForDay,usesDayHours,savedDayHours,supplierRegions,germanRates,foreignVat,validDate,backupCurrency,currencyDigits,paymentAmount});
}
