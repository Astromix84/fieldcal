// Device preferences and navigation stay separate from the shared calendar records.
if (!document.currentScript?.dataset.expired) {
document.currentScript.dataset.started="true";
window.createFieldExperience=function({$,S,esc,CN,today,shiftDate,dnum,fmt,monthLabel,isManualPay,calendarDays,toast,
  navigate,editStay,editPay,renderLastSend,backWithin,settingsChanged,loadPrivate,saveRates,readDeviceSettings,dirty,resetStay,resetPay}){
  const symbols={
 "House": "<path d=\"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8\"/><path d=\"M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/>",
 "CalendarDays": "<path d=\"M8 2v4\"/><path d=\"M16 2v4\"/><rect width=\"18\" height=\"18\" x=\"3\" y=\"4\" rx=\"2\"/><path d=\"M3 10h18\"/><path d=\"M8 14h.01\"/><path d=\"M12 14h.01\"/><path d=\"M16 14h.01\"/><path d=\"M8 18h.01\"/><path d=\"M12 18h.01\"/><path d=\"M16 18h.01\"/>",
 "NotebookText": "<path d=\"M2 6h4\"/><path d=\"M2 10h4\"/><path d=\"M2 14h4\"/><path d=\"M2 18h4\"/><rect width=\"16\" height=\"20\" x=\"4\" y=\"2\" rx=\"2\"/><path d=\"M9.5 8h5\"/><path d=\"M9.5 12H16\"/><path d=\"M9.5 16H14\"/>",
 "ChartNoAxesCombined": "<path d=\"M12 16v5\"/><path d=\"M16 14v7\"/><path d=\"M20 10v11\"/><path d=\"m22 3-8.646 8.646a.5.5 0 0 1-.708 0L9.354 8.354a.5.5 0 0 0-.707 0L2 15\"/><path d=\"M4 18v3\"/><path d=\"M8 14v7\"/>",
 "ArrowRightLeft": "<path d=\"m16 3 4 4-4 4\"/><path d=\"M20 7H4\"/><path d=\"m8 21-4-4 4-4\"/><path d=\"M4 17h16\"/>",
 "Files": "<path d=\"M15 2h-4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8\"/><path d=\"M16.706 2.706A2.4 2.4 0 0 0 15 2v5a1 1 0 0 0 1 1h5a2.4 2.4 0 0 0-.706-1.706z\"/><path d=\"M5 7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 1.732-1\"/>",
 "CalendarPlus": "<path d=\"M16 19h6\"/><path d=\"M16 2v4\"/><path d=\"M19 16v6\"/><path d=\"M21 12.598V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8.5\"/><path d=\"M3 10h18\"/><path d=\"M8 2v4\"/>",
 "CircleCheck": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m9 12 2 2 4-4\"/>",
 "ChevronLeft": "<path d=\"m15 18-6-6 6-6\"/>",
 "ChevronRight": "<path d=\"m9 18 6-6-6-6\"/>",
 "Settings": "<path d=\"M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
 "MapPin": "<path d=\"M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0\"/><circle cx=\"12\" cy=\"10\" r=\"3\"/>",
 "CarTaxiFront": "<path d=\"M10 2h4\"/><path d=\"m21 8-2 2-1.5-3.7A2 2 0 0 0 15.646 5H8.4a2 2 0 0 0-1.903 1.257L5 10 3 8\"/><path d=\"M7 14h.01\"/><path d=\"M17 14h.01\"/><rect width=\"18\" height=\"8\" x=\"3\" y=\"10\" rx=\"2\"/><path d=\"M5 18v2\"/><path d=\"M19 18v2\"/>",
 "TrainFront": "<path d=\"M8 3.1V7a4 4 0 0 0 8 0V3.1\"/><path d=\"m9 15-1-1\"/><path d=\"m15 15 1-1\"/><path d=\"M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z\"/><path d=\"m8 19-2 3\"/><path d=\"m16 19 2 3\"/>",
 "SquareParking": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M9 17V7h4a3 3 0 0 1 0 6H9\"/>",
 "Coffee": "<path d=\"M10 2v2\"/><path d=\"M14 2v2\"/><path d=\"M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1\"/><path d=\"M6 2v2\"/>",
 "BriefcaseBusiness": "<path d=\"M12 12h.01\"/><path d=\"M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2\"/><path d=\"M22 13a18.15 18.15 0 0 1-20 0\"/><rect width=\"20\" height=\"14\" x=\"2\" y=\"6\" rx=\"2\"/>",
 "ReceiptText": "<path d=\"M13 16H8\"/><path d=\"M14 8H8\"/><path d=\"M16 12H8\"/><path d=\"M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z\"/>",
 "BedDouble": "<path d=\"M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8\"/><path d=\"M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4\"/><path d=\"M12 4v6\"/><path d=\"M2 18h20\"/>",
 "ShoppingBag": "<path d=\"M16 10a4 4 0 0 1-8 0\"/><path d=\"M3.103 6.034h17.794\"/><path d=\"M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z\"/>",
 "Smartphone": "<rect width=\"14\" height=\"20\" x=\"5\" y=\"2\" rx=\"2\" ry=\"2\"/><path d=\"M12 18h.01\"/>",
 "Plus": "<path d=\"M5 12h14\"/><path d=\"M12 5v14\"/>",
 "ListChecks": "<path d=\"M13 5h8\"/><path d=\"M13 12h8\"/><path d=\"M13 19h8\"/><path d=\"m3 17 2 2 4-4\"/><path d=\"m3 7 2 2 4-4\"/>",
 "CloudUpload": "<path d=\"M12 13v8\"/><path d=\"M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242\"/><path d=\"m8 17 4-4 4 4\"/>",
 "ArrowRight": "<path d=\"M5 12h14\"/><path d=\"m12 5 7 7-7 7\"/>",
 "BadgeCheck": "<path d=\"M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z\"/><path d=\"m9 12 2 2 4-4\"/>",
 "Copy": "<rect width=\"14\" height=\"14\" x=\"8\" y=\"8\" rx=\"2\" ry=\"2\"/><path d=\"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2\"/>",
 "Database": "<ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\"/><path d=\"M3 5V19A9 3 0 0 0 21 19V5\"/><path d=\"M3 12A9 3 0 0 0 21 12\"/>",
 "Coins": "<path d=\"M13.744 17.736a6 6 0 1 1-7.48-7.48\"/><path d=\"M15 6h1v4\"/><path d=\"m6.134 14.768.866-.5 2 3.464\"/><circle cx=\"16\" cy=\"8\" r=\"6\"/>",
 "SlidersHorizontal": "<path d=\"M10 5H3\"/><path d=\"M12 19H3\"/><path d=\"M14 3v4\"/><path d=\"M16 17v4\"/><path d=\"M21 12h-9\"/><path d=\"M21 19h-5\"/><path d=\"M21 5h-7\"/><path d=\"M8 10v4\"/><path d=\"M8 12H3\"/>",
 "Type": "<path d=\"M12 4v16\"/><path d=\"M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2\"/><path d=\"M9 20h6\"/>",
 "PanelsTopLeft": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M3 9h18\"/><path d=\"M9 21V9\"/>",
 "Landmark": "<path d=\"M10 18v-7\"/><path d=\"M11.12 2.198a2 2 0 0 1 1.76.006l7.866 3.847c.476.233.31.949-.22.949H3.474c-.53 0-.695-.716-.22-.949z\"/><path d=\"M14 18v-7\"/><path d=\"M18 18v-7\"/><path d=\"M3 22h18\"/><path d=\"M6 18v-7\"/>",
 "Pencil": "<path d=\"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z\"/><path d=\"m15 5 4 4\"/>",
 "Delete": "<path d=\"M10 5a2 2 0 0 0-1.344.519l-6.328 5.74a1 1 0 0 0 0 1.481l6.328 5.741A2 2 0 0 0 10 19h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z\"/><path d=\"m12 9 6 6\"/><path d=\"m18 9-6 6\"/>",
 "History": "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/><path d=\"M12 7v5l4 2\"/>",
 "Check": "<path d=\"M20 6 9 17l-5-5\"/>",
 "CircleArrowRight": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m12 16 4-4-4-4\"/><path d=\"M8 12h8\"/>",
 "CircleAlert": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><line x1=\"12\" x2=\"12\" y1=\"8\" y2=\"12\"/><line x1=\"12\" x2=\"12.01\" y1=\"16\" y2=\"16\"/>",
 "CircleHelp": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3\"/><path d=\"M12 17h.01\"/>",
 "ArrowLeft": "<path d=\"m12 19-7-7 7-7\"/><path d=\"M19 12H5\"/>",
 "ClipboardList": "<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\"/><path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\"/><path d=\"M12 11h4\"/><path d=\"M12 16h4\"/><path d=\"M8 11h.01\"/><path d=\"M8 16h.01\"/>",
 "Ellipsis": "<circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"19\" cy=\"12\" r=\"1\"/><circle cx=\"5\" cy=\"12\" r=\"1\"/>",
 "CalendarClock": "<path d=\"M16 14v2.2l1.6 1\"/><path d=\"M16 2v4\"/><path d=\"M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5\"/><path d=\"M3 10h5\"/><path d=\"M8 2v4\"/><circle cx=\"16\" cy=\"16\" r=\"6\"/>",
 "CircleUserRound": "<path d=\"M17.925 20.056a6 6 0 0 0-11.851.001\"/><circle cx=\"12\" cy=\"11\" r=\"4\"/><circle cx=\"12\" cy=\"12\" r=\"10\"/>",
 "BookOpen": "<path d=\"M12 7v14\"/><path d=\"M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z\"/>",
 "TextSearch": "<path d=\"M21 5H3\"/><path d=\"M10 12H3\"/><path d=\"M10 19H3\"/><circle cx=\"17\" cy=\"15\" r=\"3\"/><path d=\"m21 19-1.9-1.9\"/>",
 "RotateCcw": "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/>",
 "CalendarCheck": "<path d=\"M8 2v4\"/><path d=\"M16 2v4\"/><rect width=\"18\" height=\"18\" x=\"3\" y=\"4\" rx=\"2\"/><path d=\"M3 10h18\"/><path d=\"m9 16 2 2 4-4\"/>",
 "Search": "<path d=\"m21 21-4.34-4.34\"/><circle cx=\"11\" cy=\"11\" r=\"8\"/>",
 "Clock3": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 6v6h4\"/>"
};
  const icon=(name,size=22)=>`<svg class="glyph" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">${symbols[name]||""}</svg>`;
  const key="fieldcal.device.v2";
  const defaults={mode:"",method:"recent",country:"recent",lodging:"ask",theme:"system",size:"normal",motion:"system",haptics:"on"};
  const choices={
    method:[["recent","마지막 결제수단"],...["현금","한국카드","Wise","N26","기타"].map(v=>[v,v])],
    country:[["recent","마지막 출장 국가"],...Object.entries(CN)],
    lodging:[["ask","출장마다 선택"],["직접결제","내가 냄"],["회사제공","회사가 제공"],["숙박없음","매일 귀가"]],
    theme:[["system","기기 설정 따르기"],["light","밝게"],["dark","어둡게"]],
    size:[["normal","기본"],["large","크게"],["xlarge","아주 크게"]],
    motion:[["system","기기 설정 따르기"],["off","줄이기"]],haptics:[["on","사용"],["off","끄기"]]
  };
  function readPrefs(){
    const value={...defaults};
    try{
      const saved=JSON.parse(localStorage.getItem(key)||"{}");
      if(["record","manage"].includes(saved.mode))value.mode=saved.mode;
      for(const k of Object.keys(choices))if(choices[k].some(([id])=>id===saved[k]))value[k]=saved[k];
    }catch{}
    return value;
  }
  let prefs=readPrefs(),active="",trail=[],setting="",month=today().slice(0,7);
  const root=document.documentElement,nav=document.querySelector("nav.tabs");
  const modeName=()=>prefs.mode==="manage"?"정리 중심":"기록 중심";
  const menus={
    record:[["today","오늘","House"],["cal","달력","CalendarDays"],["records","내 기록","NotebookText"]],
    manage:[["overview","현황","ChartNoAxesCombined"],["transactions","거래","ArrowRightLeft"],["year","정리","Files"]]
  };
  const names={today:"오늘",cal:"달력",records:"내 기록",overview:"현황",transactions:"거래",year:"연말 정리",send:"백업·복원",pay:"지출 기록",round:"거래 분류",guide:"단계별 정리"};
  const menu=()=>menus[prefs.mode]||[];
  const initial=()=>menu()[0]?.[0]||"start";
  const parent=page=>{
    if(menu().some(([n])=>n===page))return page;
    if(prefs.mode==="manage")return page==="pay"?"transactions":page==="cal"?"overview":"year";
    return page==="pay"&&trail.at(-1)?.page==="today"?"today":"records";
  };
  const modeCards=()=>[["record","CalendarPlus","매일 기록하고 싶어요","오늘 일정과 지출을 빠르게 적어요."],
    ["manage","ChartNoAxesCombined","자료를 정리하고 싶어요","통장 거래와 비용을 한눈에 검토해요."]].map(([m,ic,title,text])=>
    `<button type="button" class="choice-card" data-choose="${m}"${prefs.mode?' aria-pressed="'+(m===prefs.mode)+'"':""}><span class="ico-pad">${icon(ic,26)}</span><span><b>${title}</b><small>${text}</small></span>${icon(prefs.mode===m?"CircleCheck":"ChevronRight",20)}</button>`).join("");
  function appearance(){
    root.dataset.theme=prefs.theme;root.dataset.size=prefs.size;root.dataset.motion=prefs.motion;
    root.dataset.mode=prefs.mode||"start";
    for(const meta of document.querySelectorAll('meta[name="theme-color"]')){
      const dark=prefs.theme==="dark"||prefs.theme==="system"&&meta.media.includes("dark");
      meta.content=dark?"#17171c":"#fdfefe";
    }
  }
  // Keep the app chrome in place. Only simple menu navigation needs a snapshot;
  // form saves, file pickers, focus and back actions always run synchronously.
  const reduce=matchMedia("(prefers-reduced-motion:reduce)");
  const motionOff=()=>prefs.motion==="off"||reduce.matches;
  const motion=(()=>{
    const playing=new Map();
    let transition=null,updating=false;
    const ease="cubic-bezier(.2,.72,.25,1)";
    function animate(el,frames,duration=210){
      if(!el||!el.animate||document.hidden||motionOff()||updating)return;
      playing.get(el)?.cancel();
      const anim=el.animate(frames,{duration,easing:ease});
      playing.set(el,anim);
      anim.oncancel=anim.onfinish=()=>{if(playing.get(el)===anim)playing.delete(el)};
    }
    function settle(){
      transition?.skipTransition();transition=null;
      for(const anim of playing.values())anim.cancel();
      playing.clear();
    }
    reduce.addEventListener?.("change",settle);
    window.addEventListener("pagehide",settle);
    function enter(el,direction=0){
      const from=direction?"translateX("+direction*10+"px)":"translateY(6px)";
      animate(el,[{transform:from,opacity:.64},{transform:"none",opacity:1}],220);
    }
    function page(el,back){
      if(updating)return;
      settle();enter(el,back?-1:0);
    }
    function switchTab(target){
      const change=()=>navigate(target);
      if(active===target){
        settle();
        if(window.scrollY>0)window.scrollTo({top:0,behavior:motionOff()?"instant":"smooth"});
        return;
      }
      if(motionOff()||!document.startViewTransition||document.hidden){change();return}
      settle();
      // A second tap or Back can supersede the first request before its snapshot.
      let vt;
      try{
        vt=document.startViewTransition(()=>{
          if(transition!==vt)return;
          updating=true;
          try{change()}finally{updating=false}
        });
      }catch{change();return}
      transition=vt;
      vt.ready.catch(()=>{});
      const clear=()=>{if(transition===vt)transition=null};
      vt.finished.then(clear,clear);
    }
    function progress(bar,previous){
      if(!bar||previous==null||motionOff()||!bar.animate)return;
      const to=bar.value;
      if(to===previous)return;
      // Leave the native progress element intact for assistive technology.
      const track=document.createElement("span");
      track.className="progress-track";track.setAttribute("aria-hidden","true");
      const fill=document.createElement("span");track.append(fill);bar.after(track);
      bar.classList.add("sr-only");fill.style.transform="scaleX("+to/bar.max+")";
      animate(fill,
        [{transform:"scaleX("+previous/bar.max+")"},{transform:"scaleX("+to/bar.max+")"}],260);
    }
    return {animate,enter,page,switchTab,settle,progress};
  })();
  const temporary="설정을 기기에 저장하지 못했어요. 이번 창에서만 적용돼요.";
  let volatilePrefs=false;
  function persist(change){
    const next={...(volatilePrefs?prefs:readPrefs()),...change};
    if(!change.mode&&prefs.mode)next.mode=prefs.mode;
    try{localStorage.setItem(key,JSON.stringify(next));volatilePrefs=false}
    catch{volatilePrefs=true}
    prefs=next;appearance();if(motionOff())motion.settle();
  }
  function setMode(mode){
    if(!Object.hasOwn(menus,mode))return;
    const same=prefs.mode===mode;
    persist({mode});$("settingsDialog").close();
    if(!same){trail=[];buildNav();window.FieldCalAnnual?.modeChanged?.();navigate(initial())}
    if(volatilePrefs)toast(temporary);
  }
  function buildNav(){
    nav.innerHTML=menu().map(([page,title,ic])=>`<button role="tab" type="button" data-tab="${page}" aria-controls="tab-${page}">${icon(ic,24)}<span>${title}</span></button>`).join("");
    nav.hidden=!prefs.mode;
  }
  function reflect(page){
    root.dataset.page=page;
    const editor=page==="cal"&&$("tab-cal").matches(".guided-trip,.simple-day");
    const child=editor||page!=="start"&&!menu().some(([n])=>n===page);
    $("pageBack").hidden=!child;
    $("appHeading").querySelector(".logo").hidden=child;
    $("brandName").textContent=editor?"일정 쓰기":child?names[page]:"현장 달력";
    $("settingsLink").hidden=page==="start";
    nav.hidden=page==="start";
    for(const b of nav.children)b.setAttribute("aria-selected",String(b.dataset.tab===parent(page)));
  }
  // Store screen names and scroll positions only. Forms and files stay in their own stores.
  let filesInTab=!!history.state?.fieldcalFiles,exitTimer=0;
  const isRoot=page=>menu().some(([n])=>n===page);
  const routeState=()=>({...history.state,fieldcalTab:active,fieldcalMode:prefs.mode,
    fieldcalTrail:trail,fieldcalFiles:filesInTab||!!history.state?.fieldcalFiles});
  function rememberRoute(){
    try{
      const h=history.state;
      if(h?.fieldcalTab!==active||h?.fieldcalMode!==prefs.mode||filesInTab&&!h?.fieldcalFiles||JSON.stringify(h?.fieldcalTrail)!==JSON.stringify(trail)){
        history.replaceState(routeState(),"");
      }
    }catch{}
  }
  function show(page,restoring=false,back=false){
    if(!prefs.mode)page="start";
    else if(!Object.hasOwn(names,page))page=initial();
    const from=active;
    if(active==="round"&&page!=="round")window.FieldCalAnnual?.pause?.();
    if(page==="round"&&restoring)page="guide";
    if(!restoring&&!back&&page!==active){
      if(!active||active==="start"||page===initial())trail=[];
      else{
        const pos=trail.findIndex(s=>s.page===page);
        if(pos>=0)trail.splice(pos);
        else if(active!=="round")trail.push({page:active,y:Math.round(window.scrollY)});
      }
    }
    for(const section of document.querySelectorAll('main > section[id^="tab-"]'))section.hidden=section.id!=="tab-"+page;
    active=page;
    reflect(page);rememberRoute();
    if(!restoring&&!back)window.scrollTo({top:0,behavior:"instant"});
    render();
    if(!restoring&&from&&from!==page)motion.page($("tab-"+page),back);
    return page;
  }
  function goBack(){
    motion.settle();
    const popup=[...document.querySelectorAll("dialog[open]")].at(-1);
    if(popup){
      if(popup===dlg&&setting){
        if(setting==="private"&&settingsChanged()&&!confirm("자동 분류 설정을 저장하지 않고 돌아갈까요?"))return true;
        $("settingsBack").click();
      }else popup.close();
      return true;
    }
    if(backWithin(active))return true;
    const prior=trail.pop();
    if(!prior&&(!prefs.mode||active===initial()))return false;
    const dest=prior?.page||(isRoot(active)?initial():parent(active));
    navigate(dest,false,true);
    window.scrollTo({top:prior?.y||0,behavior:"instant"});
    return true;
  }
  function startup(){
    const h=history.state||{};
    const valid=(!h.fieldcalMode||h.fieldcalMode===prefs.mode)&&Object.hasOwn(names,h.fieldcalTab);
    if(valid&&Array.isArray(h.fieldcalTrail)){
      trail=h.fieldcalTrail.filter(s=>s&&Object.hasOwn(names,s.page)&&s.page!==h.fieldcalTab&&Number.isFinite(s.y)).slice(-12);
      if(h.fieldcalTab==="round"&&trail.at(-1)?.page==="guide")trail.pop();
    }
    return valid?h.fieldcalTab:initial();
  }

  // One same-document entry handles the phone Back gesture. On the first screen a
  // second Back is left entirely to the browser, including return to an external site.
  function armBack(){
    clearTimeout(exitTimer);exitTimer=0;
    if(history.state?.fieldcalSlot==="active")return;
    try{
      const restore=history.scrollRestoration;
      const base={...routeState(),fieldcalSlot:"base"};
      history.replaceState(base,"");
      history.scrollRestoration="manual";
      history.pushState({...base,fieldcalSlot:"active"},"");
      history.scrollRestoration=restore;
    }catch{}
  }
  function mountBack(){
    armBack();
    window.addEventListener("popstate",event=>{
      if(event.state?.fieldcalSlot!=="base")return;
      const y=window.scrollY;
      if(goBack()){
        if(document.querySelector("dialog[open]"))window.scrollTo({top:y,behavior:"instant"});
        armBack();
      }else{
        rememberRoute();
        toast("한 번 더 뒤로 가면 앱을 나가요.");
        exitTimer=setTimeout(armBack,2300);
      }
    });
    const resume=()=>{if(exitTimer){$("toast").classList.remove("show");armBack()}};
    document.addEventListener("click",resume,true);
    window.addEventListener("pageshow",e=>{if(e.persisted)armBack()});
  }
  function markFiles(){filesInTab=true}
  function syncDrafts(){
    const box=$("resumeDraft");
    for(const tab of nav.children){tab.classList.remove("has-draft");tab.removeAttribute("aria-description")}
    for(const [col,name] of [["stays","cal"],["pays","pay"]]){
      const row=box.querySelector('[data-draft="'+col+'"]');
      if(!row)continue;
      row.hidden=active!==name;
      const tab=nav.querySelector('[data-tab="'+(name==="cal"?parent("cal"):prefs.mode==="manage"?"transactions":"records")+'"]');
      if(tab){tab.classList.add("has-draft");tab.setAttribute("aria-description","이어서 쓸 기록이 있어요")}
    }
    box.hidden=!box.querySelector("[data-draft]:not([hidden])");
    document.querySelectorAll('[data-draft-link]').forEach(b=>{
      const col=b.dataset.draftLink;
      b.hidden=!box.querySelector('[data-draft="'+col+'"]')&&!dirty.has(col);
    });
  }
  const shortcut=(action,ic,title,sub="")=>`<button class="route-line" type="button" ${action}><span class="ico-pad">${icon(ic)}</span><span class="line-copy"><b>${esc(title)}</b>${sub?'<small>'+esc(sub)+'</small>':""}</span>${icon("ChevronRight",19)}</button>`;
  const link=(page,ic,title,sub)=>shortcut('data-go="'+page+'"',ic,title,sub);
  const money=(v,c="EUR")=>Number(v).toLocaleString("ko-KR",{maximumFractionDigits:3})+({EUR:"€",KRW:"원",GBP:"£",USD:" USD"}[c]||" "+c);
  const totals=rows=>{
    const a=new Map();
    for(const r of rows){
      const sign=r.biz==="환불"?-1:1;
      a.set(r.currency,(a.get(r.currency)||0)+sign*Math.round(Number(r.amount)*1000));
    }
    return [...a].map(([c,v])=>money(v/1000,c)).join(" · ");
  };
  const entryIcon=p=>({"숙박":"BedDouble","장비·소모품":"ShoppingBag","통신":"Smartphone"}[p.cat]||(/택시/.test(p.merchant)?"CarTaxiFront":/기차|철도/.test(p.merchant)?"TrainFront":/주차/.test(p.merchant)?"SquareParking":"ReceiptText"));
  function bills(rows,withDate=false){
    return rows.map(p=>`<button type="button" class="route-line bill-line" data-bill-id="${esc(p.id)}"><span class="ico-pad">${icon(entryIcon(p))}</span><span class="line-copy"><b>${esc(p.merchant)}</b><small>${esc([withDate&&fmt(p.date),p.biz,p.method,p.separatePayment?"별도 지출":p.linkedManual?"통장 연결":""].filter(Boolean).join(" · "))}</small></span><strong>${p.biz==="환불"?"환불 ":""}${esc(money(p.amount,p.currency))}</strong>${icon("ChevronRight",16)}</button>`).join("");
  }
  function home(){
    const now=today(),rows=S.stays.filter(o=>o.start<=now&&o.end>=now);
    const current=rows.at(-1),trip=current?.kind==="출장",ongoing=trip&&current.end!==current.start;
    const billsToday=S.pays.filter(p=>p.date===now&&isManualPay(p)).reverse();
    const head=new Date(now+"T12:00").toLocaleDateString("ko-KR",{month:"long",day:"numeric",weekday:"long"});
    const meta=trip?[CN[current.country],current.city,ongoing?fmt(current.start)+" ~ "+fmt(current.end):"당일 출장"].filter(Boolean).join(" · "):"";
    const heading=!current?"오늘은 어디에서<br>일하셨나요?":rows.length>1?"오늘 일정 "+rows.length+"건":trip?esc(current.site)+"<br>출장 중이에요":current.kind==="재택"?"오늘은 재택근무예요":"오늘은 쉬는 날이에요";
    const quick=`<div class="shortcut-grid">${[["택시","CarTaxiFront"],["기차","TrainFront"],["주차","SquareParking"]].map(([title,ic])=>`<button data-fast="${title}">${icon(ic,26)}${title}</button>`).join("")}</div>`;
    const schedule=!current?`<div class="shortcut-grid work-kinds">${[["출장","BriefcaseBusiness"],["재택","House"],["휴무","Coffee"]].map(([t,ic])=>`<button data-kind="${t}">${icon(ic,26)}${t}</button>`).join("")}</div>`:
      rows.length>1?rows.map(o=>shortcut('data-stay-id="'+esc(o.id)+'"',"CalendarDays",o.site||o.kind,fmt(o.start)+" ~ "+fmt(o.end))).join(""):
      `${meta?'<p class="site-info">'+icon("MapPin",17)+esc(meta)+'</p>':""}<div class="today-actions">${trip?'<button class="chip" data-home-extend="'+esc(current.id)+'">출장 연장</button>':""}<button class="chip" data-stay-id="${esc(current.id)}">일정 수정</button></div>`;
    $("todayBox").innerHTML=`<section class="day-intro"><div class="date-line"><b>${head}</b>${ongoing&&rows.length===1?'<span class="tagline">출장 '+(dnum(now)-dnum(current.start)+1)+'일째</span>':""}</div><h2>${heading}</h2>${draftLink("stays","cal","일정")}${schedule}</section>
      <section class="quick-choices"><h3>어디에 쓰셨나요?</h3>${draftLink("pays","pay","지출")}${quick}<button class="btn other-pay" data-today-pay>${icon("Plus",19)}다른 지출 적기</button></section>
      <section class="day-list"><div class="line-title"><h3>오늘 적은 지출</h3><b>${esc(totals(billsToday)||"0건")}</b></div>
      ${billsToday.length?bills(billsToday):'<p class="blank">아직 적은 지출이 없어요.</p>'}
      <button class="text-link" data-go="records">다른 날 기록 보기 ${icon("ChevronRight",17)}</button></section>`;
  }
  const draftLink=(col,page,title)=>`<button hidden class="draft-link" data-go="${page}" data-draft-link="${col}">${icon("Pencil",17)}${title} 이어 쓰기 ${icon("ChevronRight",16)}</button>`;
  const manual=prefix=>S.pays.filter(r=>r.date.startsWith(prefix)&&isManualPay(r)).sort((a,b)=>b.date.localeCompare(a.date));
  function metrics(prefix){
    const counts={trip:0,home:0};for(const [d,e] of calendarDays(S.stays)){
      if(!d.startsWith(prefix)||e.reason)continue;
      if(e.trip)counts.trip++;else if(e.home)counts.home++;
    }
    return `<div class="mini-stats"><span>출장 <b>${counts.trip}일</b></span><span>재택 <b>${counts.home}일</b></span><span>지출 기록 <b>${manual(prefix).length}건</b></span></div>`;
  }
  function records(){
    const rows=manual(month),title=monthLabel(month);
    $("tab-records").innerHTML=`<div class="page-title"><h2>내 기록</h2><button class="text-link" data-go="pay">${icon("Plus",18)}지출 기록</button></div>
    ${draftLink("pays","pay","지출")}<section class="panel"><div class="month-picker"><button data-month="-1" aria-label="이전 달">${icon("ChevronLeft")}</button><strong>${esc(title)}</strong><button data-month="1" aria-label="다음 달">${icon("ChevronRight")}</button></div>
    <p class="fineprint">직접 적은 지출 · 환불 차감</p><b class="figure">${esc(totals(rows)||"기록 없음")}</b>${metrics(month)}</section>
    <div class="panel links">${link("guide","ListChecks","연말 정리","자료부터 파일 만들기까지 단계별로")}${link("send","CloudUpload","백업·복원","기록을 파일로 보관하거나 가족과 공유해요")}${link("transactions","ReceiptText","전체 거래 보기","직접 적은 지출과 통장 거래 검색")}</div>
    <section class="panel"><div class="line-title"><h3>${Number(month.slice(-2))}월 지출 기록</h3><b>${rows.length}건</b></div>${rows.length?bills(rows,true):'<p class="blank">이달에 적은 지출이 없어요.</p>'}</section>`;
  }
  const yearValue=()=>$("aYear").value||today().slice(0,4);
  const output=()=>window.FieldCalAnnual?.state.out;
  const yearPicker=()=>`<select class="year-picker" aria-label="조회 연도" data-year>${[...$("aYear").options].map(o=>`<option value="${o.value}" ${o.value===yearValue()?"selected":""}>${o.value}년</option>`).join("")}</select>`;
  function overview(){
    const out=output(),yr=yearValue(),summary=out?.summary;
    const files=window.FieldCalAnnual?.fileCount?.()||0;
    const pending=summary?summary.left+out.pending.length:0;
    const head=summary?`<div class="overview-figures">${[["수입",summary.income],["확정 업무비용",summary.cost],["확정 비용 반영 이익",summary.income-summary.cost]].map(([k,v])=>`<div><small>${k}</small><strong>${esc(money(v/100))}</strong></div>`).join("")}</div>
      <p class="fineprint">현재 불러온 자료 기준 · 미분류와 미확정 추천은 제외했어요.</p>`:
      `<section class="dash-intro"><span class="ico-pad">${icon("Files",24)}</span><h3>${files?"선택한 파일 "+files+"개로<br>정리를 이어 가세요":"거래를 한눈에<br>확인해 보세요"}</h3><p>${yr}년 자료를 정리하면 수입과 비용, 확인할 거래가 보여요.</p><button class="btn main" data-year-jump="aYear">${files?"불러온 자료 확인":"정리할 자료 선택"} ${icon("ArrowRight",20)}</button></section>`;
    const links=summary?`<section class="panel links"><h3>확인할 항목</h3>
      ${[["aChk","거래 분류",summary.left,"ArrowRightLeft"],["aApprove","추천 비용",out.pending.length,"BadgeCheck"],["aCats","중복 후보",summary.dupes,"Copy"],["aCalendarAudit","일정 점검",out.calendarIssues.length,"CalendarDays"]].map(([id,label,n,ic])=>shortcut('data-year-jump="'+id+'" '+(!n?'disabled':""),ic,label+' '+n+'건')).join("")}
      ${summary.errors?'<p class="err">입력 자료에 오류가 있어요. 정리에서 확인해 주세요.</p>':""}
      <button class="btn main" data-year-jump="${summary.errors?'aSum':pending?summary.left?'aChk':'aApprove':'aSum'}">${summary.errors?"오류 확인":pending?"거래 확인하기":"결과 검토하기"}</button></section>`:"";
    $("tab-overview").innerHTML=`<div class="page-title"><h2>현황</h2>${yearPicker()}</div>
      ${head}<div class="dashboard-grid">${links}
      <div><section class="panel"><div class="line-title"><h3>기기에 저장한 기록</h3><button class="text-link" data-go="cal">달력 ${icon("ChevronRight",16)}</button></div>${metrics(yr)}${draftLink("stays","cal","일정")}</section>
      <div class="panel links">${link("send","CloudUpload","백업·복원","가족이 보낸 기록을 불러올 수 있어요")}${link("guide","ListChecks","단계별 연말 정리")}${link("today","CalendarPlus","오늘 일정·지출 입력")}</div></div></div>`;
    if(!summary)$("tab-overview").querySelector(".dashboard-grid").classList.add("single");
  }
  let filter="전체",search="",limit=60;
  function forgetSearch(){filter="전체";search="";limit=60}
  function transactionDetail(t,button){
    const last=$("txDetail"),active=button.getAttribute("aria-expanded")==="true";
    if(last){
      last.previousElementSibling.setAttribute("aria-expanded","false");
      last.remove();
    }
    if(active)return;
    const out=output(),row=t.original,raw=row?.orig!=null&&row.cur!=="EUR"&&row.c?money(row.orig,row.cur):"";
    const data=[
      ["날짜",t.date],["금액",t.cost],["원래 금액",raw],["구분",t.desc],
      ["메모",row?.note],["장부 대조",row?.inSorted],["환율",row?.fxInfo]
    ].filter(([,v])=>v);
    const action=t.id?"지출 기록 수정":row?.bankCandidates?"통장 거래와 비교":row?.txKey&&!row.c&&row.orig?"환율 확인":
      row&&out?.chk.includes(row)?"이 거래 확인":row&&out?.pending.includes(row)?"추천 비용 보기":t.reviewId?"저장한 분류 보기":"";
    const block=document.createElement("div");block.id="txDetail";
    block.innerHTML='<dl>'+data.map(([label,v])=>`<div><dt>${label}</dt><dd>${esc(v)}</dd></div>`).join("")+
      '</dl>'+(action?'<button class="btn tint" type="button">'+esc(action)+'</button>':"");
    button.after(block);button.setAttribute("aria-expanded","true");motion.enter(block);
    if(action)block.querySelector("button").onclick=()=>{
      if(t.id){
        if(editPay(t.id,true))navigate("pay");
      }else if(row&&(out.chk.includes(row)||out.pending.includes(row))){
        window.FieldCalAnnual.openRow(row);
      }else if(t.reviewId){
        if(!$("quickEntry").hidden){toast("먼저 작성 중인 지출을 저장하거나 취소해 주세요.");return}
        navigate("pay");$("payFilterBar").querySelector('[data-pay-filter="review"]').click();
        const item=[...$("payList").querySelectorAll("[data-id]")].find(el=>el.dataset.id===t.reviewId);
        if(item){item.tabIndex=-1;item.focus({preventScroll:true});item.scrollIntoView({block:"center"})}
      }
    };
    if(block.getBoundingClientRect().bottom>innerHeight-nav.offsetHeight)block.scrollIntoView({block:"center"});
  }
  function transactions(){
    const yr=yearValue(),out=output();
    const pending=new Set(out?.pending);
    const source=out?out.rows.map(t=>({
      date:t.when,merchant:t.party||t.text,desc:[t.source==="결제 메모"?"직접 입력":t.source,t.text!==t.party?t.text:"",t.label,pending.has(t)?"추천":""].filter(Boolean).join(" · "),
      biz:t.kind==="업무"&&t.c>0?"환불":t.kind,cost:!t.c&&t.orig?money(t.orig,t.cur):(t.c>0?"+":"")+money(t.c/100),
      id:t.memoRef&&isManualPay(t.memoRef)&&!t.bankCandidates?t.memoRef.id:"",reviewId:t.memoRef?.id,original:t
    })):S.pays.filter(t=>t.date.startsWith(yr)).map(t=>({date:t.date,merchant:t.merchant,desc:[t.method,t.cat,t.memo].filter(Boolean).join(" · "),biz:t.biz,cost:money(t.amount,t.currency),id:isManualPay(t)?t.id:"",reviewId:t.id}));
    const all=source.sort((a,b)=>b.date.localeCompare(a.date));
    const box=$("tab-transactions");
    box.innerHTML=`<div class="page-title"><h2>거래</h2>${yearPicker()}</div>
      ${draftLink("pays","pay","지출")}
      <div class="tx-actions"><button data-go="pay" class="btn">${icon("ReceiptText",19)}지출 기록</button><button class="btn main" data-year-jump="${out?.summary.left?"aChk":"aYear"}">${out?.summary.left?"미분류 "+out.summary.left+"건 처리":"통장 파일 선택"}</button></div>
      <section class="panel tx-panel"><h3>${out?"정리 중인 거래":"기기에 저장한 거래"}</h3>
      <p class="fineprint">${out?"정리 화면에서 거래를 선택해 한꺼번에 분류할 수 있어요.":"통장 파일을 불러와 계산하면 이곳에서 함께 검색할 수 있어요."}</p>
      <div class="tx-find"><input id="txSearch" type="search" placeholder="날짜, 가게 이름, 메모 검색" aria-label="거래 검색" value="${esc(search)}">
      <select id="txFilter" aria-label="거래 분류">${["전체","업무","개인","수입","환불","이체","확인필요"].map(k=>`<option ${filter===k?"selected":""}>${k}</option>`).join("")}</select></div>
      <div id="txCount" class="fineprint" role="status"></div><div id="txRows"></div></section>`;
    function draw(){
      const q=search.toLowerCase().trim();
      const results=all.filter(t=>(filter==="전체"||filter===t.biz||filter==="이체"&&t.biz==="이동"||filter==="수입"&&t.biz==="기타수입")&&
        [t.date,t.merchant,t.desc,t.biz,t.cost,t.original?.note].join(" ").toLowerCase().includes(q));
      $("txCount").textContent=results.length+"건";
      $("txRows").innerHTML=results.length?results.slice(0,limit).map((t,i)=>`<button class="tx-line" type="button" data-tx="${i}" aria-expanded="false"><span>${esc(fmt(t.date))}</span><span class="line-copy"><b>${esc(t.merchant||"이름 없음")}</b><small>${esc(t.desc)}</small></span><span class="tagline">${esc(t.biz==="이동"?"이체":t.biz)}</span><b>${esc(t.cost)}</b></button>`).join("")+(results.length>limit?'<button class="btn" id="txMore">거래 더 보기</button>':""):
        '<p class="blank">'+(q||filter!=="전체"?"조건에 맞는 거래가 없어요.":"이 연도에 표시할 거래가 없어요.")+'</p>';
      $("txRows").onclick=e=>{
        const button=e.target.closest("[data-tx]");
        if(button)transactionDetail(results[Number(button.dataset.tx)],button);
      };
      if($("txMore"))$("txMore").onclick=()=>{limit+=60;draw()};
    }
    $("txSearch").oninput=e=>{search=e.target.value;limit=60;draw()};
    $("txFilter").onchange=e=>{filter=e.target.value;limit=60;draw()};
    draw();
  }
  function render(){
    if(active==="today")home();
    if(active==="records")records();
    if(active==="overview")overview();
    if(active==="transactions")transactions();
    if(active==="guide")window.FieldCalAnnual?.guide?.();
    if(active==="round")window.FieldCalAnnual?.round?.();
    syncDrafts();
  }
  function shortcutBack(page){
    if(page==="pay"&&dirty.has("pays")&&!$("fPay").hidden)$("fPay").scrollIntoView({block:"start"});
    if(page==="cal"&&dirty.has("stays")&&!$("fStay").hidden)$("fStay").scrollIntoView({block:"start"});
  }
  document.addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b||b.disabled)return;
    const d=b.dataset;
    if(d.choose)return setMode(d.choose);
    if(d.go){
      const resume=d.draftLink&&b.closest("#todayBox")&&!dirty.has(d.draftLink)&&
        $("resumeDraft").querySelector('[data-draft="'+d.draftLink+'"] [data-resume]');
      navigate(d.go);
      if(resume)resume.click();else if(d.draftLink)shortcutBack(d.go);
      return;
    }
    if(d.yearJump)return window.FieldCalAnnual?.open?.(d.yearJump);
    if(d.stayId||d.homeExtend){
      navigate("cal");editStay(d.stayId||d.homeExtend,d.homeExtend?"end":"");return
    }
    if(d.billId){if(editPay(d.billId,true)){navigate("pay");$("fPay").scrollIntoView({block:"start",behavior:"instant"})}return}
    if(d.month){
      const date=new Date(month+"-01T12:00:00Z");date.setUTCMonth(date.getUTCMonth()+Number(d.month));
      month=date.toISOString().slice(0,7);render();
      motion.enter($("tab-records").querySelector(".month-picker strong"),Number(d.month));
      motion.enter($("tab-records").querySelector(".figure"));
    }
  });
  document.addEventListener("change",e=>{
    if(!e.target.matches("select[data-year]"))return;
    $("aYear").value=e.target.value;$("aYear").dispatchEvent(new Event("change"));render();
  });
  nav.onclick=e=>{const b=e.target.closest("[data-tab]");if(b)motion.switchTab(b.dataset.tab)};
  nav.onkeydown=e=>{
    if(!["ArrowLeft","ArrowRight"].includes(e.key))return;
    const buttons=[...nav.children],index=buttons.indexOf(e.target);if(index<0)return;
    e.preventDefault();const target=buttons[(index+(e.key==="ArrowLeft"?-1:1)+buttons.length)%buttons.length];
    target.click();target.focus({preventScroll:true});
  };
  $("pageBack").innerHTML=icon("ChevronLeft",26);$("pageBack").onclick=goBack;
  $("settingsLink").innerHTML=icon("Settings",22)+'<span>설정</span>';
  $("chooseMode").innerHTML=modeCards();
  appearance();buildNav();
  if(typeof ResizeObserver!=="undefined"){
    const top=document.querySelector("header.top");
    const sizeObserver=new ResizeObserver(()=>{
      const height=Math.ceil(top.getBoundingClientRect().height);
      if(height)root.style.setProperty("--tabs-height",height+"px");
    });
    sizeObserver.observe(top);
  }

  const dlg=$("settingsDialog"),settingsBody=dlg.querySelector(".settings-body");
  const prefPages={mode:"사용 모드",defaults:"입력 기본값",display:"화면 설정",private:"자동 분류",data:"데이터 관리",fx:"수동 환율"};
  const prefLabels={method:"기본 결제수단",country:"기본 출장 국가",lodging:"기본 숙박 방식",theme:"화면 테마",size:"글자 크기",motion:"화면 움직임",haptics:"진동 효과"};
  const prefValue=k=>choices[k].find(([v])=>v===prefs[k])?.[1]||"";
  const prefSelect=k=>`<label class="field-label" for="pref-${k}">${prefLabels[k]}</label><select id="pref-${k}" name="${k}">${choices[k].map(([v,name])=>`<option value="${esc(v)}" ${v===prefs[k]?"selected":""}>${esc(name)}</option>`).join("")}</select>`;
  function settings(panel=""){
    const oldHeight=dlg.open?dlg.getBoundingClientRect().height:0;
    const backwards=!panel||setting==="fx"&&panel==="data";
    setting=panel;
    const parts=["settingsMenu","settingsForm","settingsData","devicePrefs"];
    const target=panel==="private"?"settingsForm":panel==="data"||panel==="mode"?"settingsData":panel?"devicePrefs":"settingsMenu";
    for(const id of parts)$(id).hidden=target!==id;
    $("settingsTitle").textContent=prefPages[panel]||"설정";
    $("settingsBack").hidden=!panel;
    $("settingsBack").innerHTML=icon("ChevronLeft",24);
    if($("appUpdateCard"))$("appUpdateCard").hidden=!!panel||!$("appUpdateCard").dataset.enabled;
    const ask=(id,name,info)=>shortcut('data-setting="'+id+'"',name,prefPages[id],info);
    if(panel==="mode"){
      $("settingsData").innerHTML='<p class="hint">이 기기의 첫 화면과 아래 메뉴를 바꿔요. 두 모드 모두 같은 기록을 사용해요.</p>'+modeCards();
    }else if(panel==="data"){
      renderLastSend();
      $("settingsData").innerHTML=`<p class="hint">${esc($("fullStatus").textContent||$("lastSendStatus").textContent)}</p>
        ${shortcut('data-storage',"Database","저장된 기록",S.stays.length+"개 일정 · "+S.pays.length+"개 지출·거래")}
        ${shortcut('data-admin="send"',"CloudUpload","백업·복원","기록 받기, 공유, 복원 취소")}
        ${ask("fx","Coins","기기에 저장한 환율 확인·삭제")}
        ${shortcut('data-admin="files"',"Files","연말 파일 관리","이 탭에 남아 있는 원본 파일 확인·지우기")}`;
    }else if(panel==="defaults"||panel==="display"||panel==="fx"){
      const args=panel==="display"?["size","theme","motion","haptics"]:["method","country","lodging"];
      let fields="",canSave=true;
      if(panel==="fx"){
        try{
          const rates=readDeviceSettings("fieldcal.fx"),known=Object.keys(rates).filter(c=>/^[A-Z]{3}$/.test(c));
          canSave=!!known.length;
          fields=known.length?'<p class="hint">1유로에 해당하는 금액이에요. 값을 지우고 저장하면 해당 환율이 삭제돼요.</p>'+known.map(cur=>`<label class="field-label" for="fx-${cur}">${cur}</label><input id="fx-${cur}" name="${cur}" data-currency inputmode="decimal" value="${esc(rates[cur])}">`).join(""):'<p class="blank">저장된 수동 환율이 없어요. 연말 정리에서 필요한 통화의 환율을 입력할 수 있어요.</p>';
        }catch(e){canSave=false;fields='<p class="err">'+esc(e.message)+'</p>'}
      }else fields=args.map(prefSelect).join("");
      $("devicePrefs").innerHTML=fields+'<p class="err" role="alert"></p>'+(canSave?'<div class="row"><button type="button" class="btn" data-setting="">취소</button><button class="btn main" type="submit">저장</button></div>':"");
    }else if(panel==="private"){
      $("settingsSaved").hidden=!($("pvClients").value.trim()||$("pvNames").value.trim());
    }else{
      $("settingsMenu").innerHTML=ask("mode","PanelsTopLeft",modeName())+ask("private","Landmark",$("settingsSaved").hidden?"거래처와 본인 이름":"자동 분류 기준 저장됨")+
        ask("defaults","SlidersHorizontal",prefValue("method")+" · "+prefValue("country"))+
        ask("display","Type",prefValue("size")+" · "+prefValue("theme"))+
        ask("data","Database","저장된 기록, 백업, 환율, 연말 파일");
    }
    settingsBody.scrollTop=0;
    if(dlg.open){
      const height=dlg.offsetHeight;
      if(Math.abs(height-oldHeight)>1)motion.animate(dlg,[{height:oldHeight+"px"},{height:height+"px"}],210);
      $(panel?"settingsBack":"settingsClose").focus({preventScroll:true});
      motion.enter($(target),backwards?-1:1);
    }
  }
  $("settingsBack").onclick=()=>{
    if(setting==="private"){
      try{const current=loadPrivate();$("pvClients").value=current.clients||"";$("pvNames").value=current.names||"";$("settingsSaved").hidden=!current.clients&&!current.names;$("pvDone").textContent=""}catch{}
    }
    settings(setting==="fx"?"data":"");
  };
  dlg.addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b)return;
    if(b.dataset.setting!==undefined)settings(b.dataset.setting);
    if(b.hasAttribute("data-storage")){dlg.close();$("state").click()}
    if(b.dataset.admin){dlg.close();b.dataset.admin==="files"?window.FieldCalAnnual.open("aYear"):navigate("send")}
  });
  $("devicePrefs").onsubmit=e=>{
    e.preventDefault();
    const form=e.currentTarget,fields=Object.fromEntries(new FormData(form));
    if(setting==="fx"){
      try{
        const rates=readDeviceSettings("fieldcal.fx");
        for(const [cur,s] of Object.entries(fields)){
          const raw=s.trim();
          if(!raw){delete rates[cur];continue}
          if(!/^\d+(?:[.,]\d+)?$/.test(raw)||!Number.isFinite(Number(raw.replace(",",".")))||Number(raw.replace(",","."))<=0||
             cur==="KRW"&&/^\d{1,3}[,.]\d{3}$/.test(raw))throw Error(cur+" 환율은 천 단위 구분 없이 0보다 큰 숫자로 적어 주세요.");
          rates[cur]=Number(raw.replace(",","."));
        }
        saveRates(rates);window.FieldCalAnnual?.invalidate?.(true);
      }catch(error){form.querySelector(".err").textContent=error.message;return}
    }else{
      persist(fields);
      if(setting==="defaults"){
        if(!dirty.has("stays")&&!S.editStay&&$("fStay").hidden)resetStay();
        if(!dirty.has("pays")&&!S.editPay&&active!=="pay")resetPay();
      }
    }
    dlg.close();toast(setting==="fx"?"저장한 환율을 반영했어요. 연말 자료를 다시 계산해 주세요.":volatilePrefs?temporary:"설정을 저장했어요.");
  };
  return {get prefs(){return prefs},get active(){return active},show,goBack,startup,mountBack,markFiles,syncDrafts,settings,render,forgetSearch,icon,shortcut,money,motionOff,motion,yearPicker,
    syncHeader(){if(active==="cal")reflect(active)}};
};
}

/* Lucide icons
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The Lucide icon set also incorporates work by Cole Bemis, covered by the following license.

The MIT License (MIT)
Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
