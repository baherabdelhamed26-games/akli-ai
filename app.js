'use strict';
const SB='https://blcnjctruttzndivdnok.supabase.co/rest/v1/rpc/';
const KEY='sb_publishable_kdHzhi3yxI-bVHEKNZ3nFQ_3AGwkH1b';
const AI_URL='https://text.pollinations.ai/openai';
const MEALS={breakfast:['الفطار','🍳'],lunch:['الغدا','🍛'],dinner:['العشا','🌙'],snack:['سناكس','🍎'],pre:['قبل التمرين','⚡'],post:['بعد التمرين','💪']};
const ACT=[['1.2','قليل النشاط','شغل مكتبي وقاعد أغلب اليوم'],['1.3','نشاط خفيف','بتتحرك شوية خلال اليوم'],['1.4','نشاط متوسط','شغل واقف أو مشي كتير'],['1.5','نشاط عالي','شغل فيه مجهود بدني']];
const GOALS={bulk:['تضخيم','زيادة عضلات ووزن'],cut:['تخسيس','نزول دهون ووزن'],maintain:['تثبيت الوزن','نفس وزنك الحالي'],recomp:['إعادة تشكيل الجسم','حرق دهون وبناء عضل']};
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const r0=n=>Math.round(Number(n)||0);
const r1=n=>Math.round((Number(n)||0)*10)/10;
const S={user:null,token:localStorage.getItem('akli.t'),day:today(),meals:[],weights:[],draft:null,chat:[],busy:false};
function today(){const d=new Date();return fmt(d)}
function fmt(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function addDays(s,n){const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return fmt(d)}
function dayLabel(s){if(s===today())return 'النهارده';if(s===addDays(today(),-1))return 'إمبارح';return new Date(s+'T12:00:00').toLocaleDateString('ar-EG',{weekday:'long',day:'numeric',month:'long'})}
function toast(t){const e=document.createElement('div');e.className='toast';e.textContent=t;document.body.appendChild(e);setTimeout(()=>e.remove(),2400)}

// ---------- API ----------
const ERRS={bad_login:'الإيميل أو الباسورد غلط',email_exists:'الإيميل ده مسجل قبل كده، جرب تسجل دخول',weak_password:'الباسورد لازم يكون 6 حروف أو أرقام على الأقل',bad_email:'اكتب إيميل صحيح',no_session:'الجلسة خلصت، سجل دخول تاني'};
async function rpc(fn,args){
  let r;
  try{r=await fetch(SB+fn,{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+KEY,'content-type':'application/json'},body:JSON.stringify(args||{})})}
  catch(e){throw new Error('مفيش اتصال بالإنترنت، جرب تاني')}
  const t=await r.text();let j=null;try{j=JSON.parse(t)}catch(e){}
  if(!r.ok){const m=(j&&j.message)||'';if(m==='no_session'){logoutLocal()}throw new Error(ERRS[m]||'حصلت مشكلة، جرب تاني')}
  return j;
}
function logoutLocal(){localStorage.removeItem('akli.t');S.token=null;S.user=null;location.hash='#/login'}

// ---------- calculations ----------
function calc(p){
  const w=+p.weight,h=+p.height,a=+p.age;
  const bmr=10*w+6.25*h-5*a+(p.gender==='female'?-161:5);
  const base=bmr*(+p.activity||1.2);
  const exercise=(+p.trainDays||0)*300/7;
  const tdee=base+exercise;
  let k=tdee,pg=1.6;
  if(p.goal==='cut'){k=Math.max(tdee*0.8,bmr);pg=2.2}
  else if(p.goal==='bulk'){k=tdee*1.1;pg=1.8}
  else if(p.goal==='recomp'){k=tdee*0.95;pg=2.2}
  k=Math.round(k/10)*10;
  let prot=Math.min(pg*w,k*0.4/4);
  let fat=Math.max(0.25*k/9,0.6*w);
  let carb=Math.max((k-prot*4-fat*9)/4,50);
  return {bmr:r0(bmr),tdee:r0(tdee),kcal:k,p:r0(prot),c:r0(carb),f:r0(fat)};
}
function dayTotals(list){return list.reduce((a,m)=>({kcal:a.kcal+(+m.kcal),p:a.p+(+m.p),c:a.c+(+m.c),f:a.f+(+m.f),fib:a.fib+(+m.fib),sug:a.sug+(+m.sug)}),{kcal:0,p:0,c:0,f:0,fib:0,sug:0})}
function itemMac(it){
  const g=+it.grams||0,x=it.per100;
  if(!x)return{kcal:0,p:0,c:0,f:0,fib:0,sug:0,missing:true};
  const k=g/100;return{kcal:x.kcal*k,p:x.p*k,c:x.c*k,f:x.f*k,fib:(x.fib||0)*k,sug:(x.sug||0)*k}
}
function sumItems(items){return items.reduce((a,it)=>{const m=itemMac(it);for(const k of ['kcal','p','c','f','fib','sug'])a[k]+=m[k];return a},{kcal:0,p:0,c:0,f:0,fib:0,sug:0})}

// ---------- food parsing (AI + local fallback) ----------
function norm(s){return String(s).replace(/[\u064B-\u065F\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).toLowerCase()}
const NUMW={نص:.5,نصف:.5,ربع:.25,تلت:.33,واحد:1,واحده:1,اتنين:2,اثنين:2,تنين:2,تلاته:3,ثلاثه:3,اربعه:4,خمسه:5,ستات:6,سته:6,سبعه:7,تمانيه:8,تسعه:9,عشره:10,دستتين:24,دسته:12};
const DUAL=/(رغيفين|بيضتين|طبقين|كوبايتين|معلقتين|حبتين|قطعتين|ساندوتشين|موزتين|تفاحتين|ثمرتين)/;
function localParse(text){
  const out=[];
  const parts=norm(text).split(/[،,\n+;]|\sو(?=\s)|\sمع\s|\sوكمان\s/).map(s=>s.trim()).filter(Boolean);
  const idx=FOODS.map(f=>({f,keys:f.keys.map(norm).sort((a,b)=>b.length-a.length)}));
  for(let seg of parts){
    seg=seg.replace(/^(انا\s)?(اكلت|كلت|شربت|اكل|فطرت|اتغديت|اتعشيت)\s/,'');
    let best=null,bl=0;
    for(const {f,keys} of idx)for(const k of keys){if(k.length>bl&&seg.includes(k)){best=f;bl=k.length}}
    let n=null;const m=seg.match(/(\d+(?:\.\d+)?)/);
    if(m)n=+m[1];
    else{for(const w in NUMW){if(new RegExp('(^|\\s)'+w+'(\\s|$)').test(seg)){n=NUMW[w];break}} if(n==null&&DUAL.test(seg))n=2;}
    const isG=/(جرام|جم|غرام|g\b)/.test(seg);
    const isKg=/كيلو/.test(seg);
    let grams;
    if(!best){out.push({text:seg,foodId:null,name:seg,grams:isG&&n?n:0,per100:null,est:false,note:'مش لاقيين الصنف ده في القاعدة، اكتب القيم بنفسك أو اختار صنف قريب'});continue}
    let note='';
    if(isG&&n)grams=n;else if(isKg&&n)grams=n*1000;
    else if(/طبق|حصه/.test(seg)||(!best.unitG)){const mult=/صغير/.test(seg)?.7:/كبير|كبيره/.test(seg)?1.4:1;grams=best.serv*(n&&!isG?n:1)*mult;if(!n)note='افترضنا حصة متوسطة'}
    else{const mult=/صغير/.test(seg)?.75:/كبير|كبيره/.test(seg)?1.3:1;grams=best.unitG*(n??1)*mult;if(n==null)note='افترضنا '+best.unit+' واحدة'}
    out.push({text:seg,foodId:best.id,name:best.name,grams:r0(grams),per100:{kcal:best.kcal,p:best.p,c:best.c,f:best.f,fib:best.fib,sug:best.sug},est:false,note});
  }
  return out;
}
const FOOD_LIST=FOODS.map(f=>`${f.id}|${f.name}|${f.unitG?f.unit+'='+f.unitG+'g':'-'}|حصة=${f.serv}g`).join('\n');
async function aiFetch(body,ms,onWait){
  for(let attempt=0;attempt<2;attempt++){
    const ctl=new AbortController();const to=setTimeout(()=>ctl.abort(),ms);
    try{
      const r=await fetch(AI_URL,{method:'POST',signal:ctl.signal,headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      if(r.status===402||r.status===429){
        const t=await r.text();const m=t.match(/after\s+(\d+)s/);const w=Math.min(50,(m?+m[1]:30)+1);
        if(attempt===0){clearTimeout(to);if(onWait)onWait(w);await new Promise(x=>setTimeout(x,w*1000));continue}
        throw new Error('limit');
      }
      if(!r.ok)throw new Error('ai '+r.status);
      return await r.json();
    }finally{clearTimeout(to)}
  }
  throw new Error('limit');
}
async function aiParse(text){
  const sys=`أنت محلل تغذية مصري خبير. المستخدم بيكتب أكله باللهجة المصرية. حلله لأصناف منفصلة وارجع JSON فقط بالشكل ده بدون أي شرح:
{"items":[{"text":"الجزء من الكلام","food_id":"معرّف من القائمة أو null","name":"اسم الصنف بالعربي","grams":رقم,"est":null أو {"kcal":رقم,"p":رقم,"c":رقم,"f":رقم,"fib":رقم,"sug":رقم},"note":"ملحوظة قصيرة أو فاضي"}]}
القواعد:
- استخدم food_id من القائمة التالية لو الصنف موجود (حتى لو الاسم مختلف شوية). في الحالة دي خلي est=null.
- grams = الوزن الكلي بالجرام للكمية المكتوبة. حوّل المقادير المصرية: رغيف بلدي ~90جم، طبق متوسط حسب الحصة في القائمة، كوباية ~240جم، معلقة كبيرة ~15جم.
- لو الكمية مش مكتوبة افترض حصة متوسطة واكتب في note: "افترضنا حصة متوسطة".
- لو الصنف مش في القائمة: food_id=null واديلي est = القيم الغذائية لكل 100 جرام بأفضل تقدير واقعي، وخلي note="قيمة تقديرية". لو مش عارف الصنف خالص: est=null و grams=0 ولا تخترع قيم.
- ممنوع تدمج أصناف مختلفة في صنف واحد. الوجبة المركبة (زي ساندوتش) افصلها لو الكميات واضحة.
قائمة الأصناف (id|الاسم|الوحدة|الحصة):
${FOOD_LIST}`;
  try{
    const j=await aiFetch({model:'openai',messages:[{role:'system',content:sys},{role:'user',content:text}],response_format:{type:'json_object'},temperature:0.2},40000,w=>{const b=document.querySelector('#calcb');if(b)b.innerHTML='<span class="spin"></span> الذكاء الاصطناعي مشغول، ثواني ('+w+')...'});
    let c=j.choices[0].message.content.trim().replace(/^```json|```$/g,'');
    const o=JSON.parse(c);if(!o.items||!o.items.length)throw new Error('empty');
    const out=[];
    for(const it of o.items){
      const f=it.food_id?FOODS.find(x=>x.id===it.food_id):null;
      const g=Math.max(0,Math.min(5000,+it.grams||0));
      if(f)out.push({text:it.text||'',foodId:f.id,name:f.name,grams:r0(g),per100:{kcal:f.kcal,p:f.p,c:f.c,f:f.f,fib:f.fib,sug:f.sug},est:false,note:it.note||''});
      else if(it.est&&typeof it.est.kcal==='number'&&it.est.kcal>=0&&it.est.kcal<=900){
        const e=it.est;out.push({text:it.text||'',foodId:null,name:String(it.name||it.text||'صنف').slice(0,60),grams:r0(g),per100:{kcal:+e.kcal||0,p:+e.p||0,c:+e.c||0,f:+e.f||0,fib:+e.fib||0,sug:+e.sug||0},est:true,note:it.note||'قيمة تقديرية'});
      }else out.push({text:it.text||'',foodId:null,name:String(it.name||it.text||'صنف').slice(0,60),grams:r0(g),per100:null,est:false,note:'مش لاقيين بيانات للصنف ده، اختار صنف قريب من القاعدة أو احذفه'});
    }
    return out;
  }catch(e){throw e}
}

// ---------- render shell ----------
function topbar(){
  const t=$('#top'),tb=$('#tabbar');
  if(!S.user){t.innerHTML=`<div class="top"><div class="in"><a class="logo" href="#/login"><i>✦</i><span>أكلي <b>AI</b></span></a></div></div>`;tb.innerHTML='';return}
  const cur=(location.hash||'#/today').split('/')[1];
  const L=[['today','اليوم','🏠'],['assistant','المساعد','🤖'],['progress','التقدم','📈'],['profile','حسابي','👤']];
  t.innerHTML=`<div class="top"><div class="in"><a class="logo" href="#/today"><i>✦</i><span>أكلي <b>AI</b></span></a><div class="sp"></div><nav class="nav">${L.map(l=>`<a href="#/${l[0]}" class="${cur===l[0]?'on':''}">${l[2]} ${l[1]}</a>`).join('')}</nav><button class="btn ghost sm" data-act="logout">خروج</button></div></div>`;
  tb.innerHTML=L.map(l=>`<a href="#/${l[0]}" class="${cur===l[0]?'on':''}"><b>${l[2]}</b>${l[1]}</a>`).join('');
}
function disclaimer(){return `<div class="foot">⚠️ كل القيم الغذائية <b>تقديرية</b> وبتختلف حسب طريقة التحضير والكمية. مش بديل لاستشارة دكتور أو أخصائي تغذية.</div>`}

// ---------- views ----------
function viewLogin(mode){
  mode=mode||'login';
  $('#app').innerHTML=`<div class="hero"><div>
  <span class="pill">🇪🇬 مصنوع للمصريين</span>
  <h1>اكتب أكلك بالمصري.<br><b>واحنا نحسبهولك.</b></h1>
  <p class="mu" style="font-size:1.1rem">أكلي AI بيحسب السعرات والبروتين والكارب والدهون لأكلاتنا: فول وطعمية وكشري ومحشي وملوخية وكبدة وحواوشي وغيرهم. من غير ما تقعد تدور وتوزن.</p>
  <div class="feat"><div>🧮 احتياجك اليومي بمعادلة Mifflin-St Jeor</div><div>🤖 تحليل أكلك بالذكاء الاصطناعي</div><div>🍛 قاعدة أكلات مصرية جاهزة</div><div>📈 متابعة وزنك وتقدمك</div></div></div>
  <div class="card"><div class="tabs"><button data-act="authtab" data-m="login" class="${mode==='login'?'on':''}">تسجيل دخول</button><button data-act="authtab" data-m="signup" class="${mode==='signup'?'on':''}">حساب جديد</button></div>
  <form id="authf" autocomplete="on">
  ${mode==='signup'?`<label>اسمك</label><input name="name" required maxlength="40" placeholder="مثلاً: بيبو" autocomplete="name">`:''}
  <label>الإيميل</label><input name="email" type="email" required dir="ltr" placeholder="name@example.com" autocomplete="email" style="text-align:right">
  <label>الباسورد</label><input name="pass" type="password" required minlength="6" dir="ltr" placeholder="6 حروف أو أرقام على الأقل" autocomplete="${mode==='signup'?'new-password':'current-password'}" style="text-align:right">
  <div id="aerr"></div>
  <button class="btn big" style="width:100%;margin-top:14px" id="asub">${mode==='signup'?'ابدأ دلوقتي مجاناً':'دخول'}</button></form></div></div>${disclaimer()}`;
  $('#authf').onsubmit=async e=>{
    e.preventDefault();const f=new FormData(e.target),b=$('#asub');b.disabled=true;b.innerHTML='<span class="spin"></span>';$('#aerr').innerHTML='';
    try{
      const res=mode==='signup'?await rpc('akli_signup',{p_name:f.get('name'),p_email:f.get('email'),p_pass:f.get('pass')}):await rpc('akli_login',{p_email:f.get('email'),p_pass:f.get('pass')});
      S.token=res.token;localStorage.setItem('akli.t',res.token);S.user=res;
      location.hash=(res.profile&&res.profile.weight)?'#/today':'#/profile';route();
    }catch(er){$('#aerr').innerHTML=`<div class="err">${esc(er.message)}</div>`;b.disabled=false;b.textContent=mode==='signup'?'ابدأ دلوقتي مجاناً':'دخول'}
  };
}

function profileForm(p,first){
  p=p||{};
  return `<form id="pf">
  <label>النوع</label><div class="seg"><label><input type="radio" name="gender" value="male" ${p.gender!=='female'?'checked':''}><span>👨 ذكر</span></label><label><input type="radio" name="gender" value="female" ${p.gender==='female'?'checked':''}><span>👩 أنثى</span></label></div>
  <div class="grid g3"><div><label>العمر (سنة)</label><input name="age" type="number" inputmode="numeric" min="12" max="90" required value="${esc(p.age||'')}"></div>
  <div><label>الوزن (كيلو)</label><input name="weight" type="number" inputmode="decimal" step="0.1" min="30" max="300" required value="${esc(p.weight||'')}"></div>
  <div><label>الطول (سم)</label><input name="height" type="number" inputmode="numeric" min="120" max="230" required value="${esc(p.height||'')}"></div></div>
  <label>مستوى نشاطك اليومي (غير التمرين)</label><select name="activity">${ACT.map(a=>`<option value="${a[0]}" ${String(p.activity||'1.3')===a[0]?'selected':''}>${a[1]} - ${a[2]}</option>`).join('')}</select>
  <div class="grid g2"><div><label>عدد أيام التمرين في الأسبوع</label><select name="trainDays">${[0,1,2,3,4,5,6,7].map(n=>`<option value="${n}" ${+(p.trainDays??3)===n?'selected':''}>${n===0?'مبتمرنش':n+(n<3?' أيام':' أيام')}</option>`).join('')}</select></div>
  <div><label>الوزن المستهدف (اختياري)</label><input name="goalWeight" type="number" inputmode="decimal" step="0.1" min="30" max="300" value="${esc(p.goalWeight||'')}" placeholder="كيلو"></div></div>
  <label>هدفك</label><div class="seg">${Object.entries(GOALS).map(([k,v])=>`<label><input type="radio" name="goal" value="${k}" ${(p.goal||'cut')===k?'checked':''}><span>${v[0]}<br><small class="mu" style="font-weight:600">${v[1]}</small></span></label>`).join('')}</div>
  <div id="perr"></div><button class="btn big" style="margin-top:16px;width:100%" id="psub">${first?'احسب احتياجي وابدأ':'حفظ وإعادة الحساب'}</button></form>`;
}
function resultCards(p){
  const c=calc(p);
  return `<div class="grid g4" style="margin-bottom:12px">
  <div class="card stat"><b>${c.bmr}</b><span>BMR معدل الحرق الأساسي (سعر)</span></div>
  <div class="card stat"><b>${c.tdee}</b><span>TDEE احتياجك اليومي (سعر)</span></div>
  <div class="card stat"><b>${c.kcal}</b><span>سعراتك المناسبة للهدف</span></div>
  <div class="card stat"><b>${c.p}<small> جم</small></b><span>بروتين</span></div></div>
  <div class="grid g3"><div class="card stat"><b>${c.c}<small> جم</small></b><span>كارب</span></div><div class="card stat"><b>${c.f}<small> جم</small></b><span>دهون</span></div><div class="card stat"><b>${r0(c.p*4+c.c*4+c.f*9)}</b><span>مجموع سعرات الماكروز</span></div></div>`;
}
function viewProfile(){
  const p=S.user.profile||{},has=!!p.weight;
  $('#app').innerHTML=`<h1>${has?'حسابي وأهدافي':'أهلاً '+esc(S.user.name)+' 👋'}</h1><p class="mu">${has?'عدّل بياناتك وهنعيد حساب احتياجك على طول.':'قولنا عن نفسك شوية عشان نحسب احتياجك من السعرات والماكروز.'}</p>
  <div class="grid ${has?'g2':''}" style="align-items:start"><div class="card">${profileForm(p,!has)}</div>${has?`<div>${resultCards(p)}<div class="card sm-t mu">الحساب: BMR بمعادلة Mifflin-St Jeor × معامل نشاطك اليومي، + حوالي 300 سعر لكل حصة تمرين موزعة على الأسبوع. التخسيس -20%، التضخيم +10%، إعادة التشكيل -5% مع بروتين عالي.</div></div>`:''}</div>${disclaimer()}`;
  $('#pf').onsubmit=async e=>{
    e.preventDefault();const f=new FormData(e.target),b=$('#psub');
    const np={gender:f.get('gender'),age:+f.get('age'),weight:+f.get('weight'),height:+f.get('height'),activity:f.get('activity'),trainDays:+f.get('trainDays'),goal:f.get('goal'),goalWeight:f.get('goalWeight')?+f.get('goalWeight'):null};
    b.disabled=true;b.innerHTML='<span class="spin"></span>';
    try{
      await rpc('akli_save_profile',{p_token:S.token,p_profile:np});S.user.profile=np;
      if(!S.weights.length||true){try{await rpc('akli_save_weight',{p_token:S.token,p_day:today(),p_kg:np.weight})}catch(e){}}
      toast('اتحفظت بياناتك ✅');if(!has){location.hash='#/today'}else viewProfile();
    }catch(er){$('#perr').innerHTML=`<div class="err">${esc(er.message)}</div>`;b.disabled=false;b.textContent='حفظ'}
  };
}

function bar(name,cur,tar,unit,color){
  const pc=tar?Math.min(100,cur/tar*100):0,left=r0(tar-cur);
  return `<div class="bar"><div class="t"><div>${name}</div><span>${r0(cur)} / ${r0(tar)} ${unit}</span></div><div class="b"><i style="width:${pc}%;background:${color}"></i></div><div class="sm-t mu">${left>=0?'متبقي '+left+' '+unit:'زيادة '+Math.abs(left)+' '+unit}</div></div>`;
}
async function loadDay(){
  const m=await rpc('akli_list_meals',{p_token:S.token,p_from:S.day,p_to:S.day});S.meals=m||[];
}
function dashboard(){
  const T=calc(S.user.profile),D=dayTotals(S.meals),left=T.kcal-D.kcal,pc=Math.min(1,D.kcal/T.kcal),over=D.kcal>T.kcal;
  const C=2*Math.PI*78;
  return `<div class="card"><div class="ring-wrap"><div class="ring"><svg width="180" height="180"><circle cx="90" cy="90" r="78" fill="none" stroke="#0a1511" stroke-width="16"/><circle cx="90" cy="90" r="78" fill="none" stroke="${over?'#f87171':'#22c55e'}" stroke-width="16" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-pc)}" style="transition:.6s"/></svg><div class="c"><b>${r0(D.kcal)}</b><span class="mu sm-t">من ${T.kcal} سعر</span><span class="pill ${over?'am':''}" style="margin-top:4px">${over?'زيادة '+Math.abs(r0(left)):'متبقي '+r0(left)}</span></div></div>
  <div class="bars">${bar('السعرات',D.kcal,T.kcal,'سعر','#22c55e')}${bar('البروتين',D.p,T.p,'جم','#60a5fa')}${bar('الكارب',D.c,T.c,'جم','#fbbf24')}${bar('الدهون',D.f,T.f,'جم','#c084fc')}</div></div>
  <div class="sm-t mu" style="margin-top:10px">ألياف: ${r0(D.fib)} جم · سكريات: ${r0(D.sug)} جم</div></div>`;
}
function draftHTML(){
  const d=S.draft;if(!d)return '';
  const tot=sumItems(d.items);
  const miss=d.items.some(i=>!i.per100);
  return `<div class="card" id="draftc" style="border-color:var(--g)"><div class="row" style="justify-content:space-between"><h3>${d.editId?'✏️ تعديل الوجبة':'🧾 نتيجة التحليل'}</h3><span class="pill ${d.engine==='ai'?'':'am'}">${d.engine==='ai'?'تحليل بالذكاء الاصطناعي':d.engine==='manual'?'إضافة يدوية':d.engine==='saved'?'وجبة محفوظة':'تحليل من قاعدة الأكلات'}</span></div>
  <p class="mu sm-t" style="margin-top:0">عدّل الكميات (بالجرام) والأرقام هتتحسب فوراً، وبعدين احفظ.</p>
  <div class="tscroll"><table><thead><tr><th>الصنف</th><th>الكمية (جم)</th><th>سعرات</th><th>بروتين</th><th>كارب</th><th>دهون</th><th></th></tr></thead><tbody>
  ${d.items.map((it,i)=>{const m=itemMac(it);return `<tr><td>${esc(it.name)}${it.est?' <span class="pill am">تقديري</span>':''}${it.note?`<div class="sm-t mu">${esc(it.note)}</div>`:''}</td><td><input type="number" inputmode="decimal" min="0" max="5000" value="${it.grams}" data-gi="${i}"></td><td id="mk${i}">${it.per100?r0(m.kcal):'؟'}</td><td id="mp${i}">${it.per100?r1(m.p):'؟'}</td><td id="mc${i}">${it.per100?r1(m.c):'؟'}</td><td id="mf${i}">${it.per100?r1(m.f):'؟'}</td><td><button class="btn red sm" data-act="ditem" data-i="${i}">✕</button></td></tr>`}).join('')}
  <tr class="tot"><td>إجمالي الوجبة</td><td></td><td id="tk">${r0(tot.kcal)}</td><td id="tp">${r1(tot.p)}</td><td id="tc">${r1(tot.c)}</td><td id="tf">${r1(tot.f)}</td><td></td></tr></tbody></table></div>
  <div class="sm-t mu" id="tfs" style="margin-top:6px">ألياف: ${r1(tot.fib)} جم · سكريات: ${r1(tot.sug)} جم</div>
  ${miss?'<div class="warn">فيه صنف ملهوش بيانات غذائية، مش هنخترع أرقام ليه. احذفه أو أضف صنف قريب من القاعدة.</div>':''}
  <div class="fsearch" style="margin-top:12px"><input id="fs" placeholder="🔍 أضف صنف من قاعدة الأكلات (اكتب: رز، فراخ، موز...)" autocomplete="off"><div id="fres" class="fres hide"></div></div>
  <div class="row" style="margin-top:12px"><select id="dtype" class="grow">${Object.entries(MEALS).map(([k,v])=>`<option value="${k}" ${d.type===k?'selected':''}>${v[1]} ${v[0]}</option>`).join('')}</select><button class="btn" data-act="dsave" ${d.items.length?'':'disabled'}>💾 ${d.editId?'حفظ التعديل':'احفظ الوجبة'}</button><button class="btn ghost" data-act="dcancel">إلغاء</button></div>
  <div class="warn" style="margin-top:12px">النتائج تقديرية وبتعتمد على الكميات اللي اتكتبت، مش قياس دقيق.</div></div>`;
}
function mealsHTML(){
  return Object.entries(MEALS).map(([k,v])=>{
    const ms=S.meals.filter(m=>m.meal_type===k);const t=dayTotals(ms);
    return `<div class="card"><div class="mtype"><h3>${v[1]} ${v[0]} ${ms.length?`<span class="pill">${r0(t.kcal)} سعر</span>`:''}</h3><button class="btn sec sm" data-act="addto" data-t="${k}">+ إضافة</button></div>
    ${ms.length?ms.map(m=>`<div class="meal"><div class="h"><div><b>${esc(m.title||'وجبة')}</b><div class="its">${(m.items||[]).map(i=>esc(i.name)+' ('+r0(i.grams)+'جم)').join(' · ')}</div></div><div class="row" style="gap:6px"><button class="btn sec sm" data-act="medit" data-id="${m.id}">تعديل</button><button class="btn red sm" data-act="mdel" data-id="${m.id}">حذف</button></div></div><div class="m"><span class="k">🔥 ${r0(m.kcal)} سعر</span><span class="p">بروتين ${r1(m.p)}</span><span class="c">كارب ${r1(m.c)}</span><span class="f">دهون ${r1(m.f)}</span></div></div>`).join(''):`<div class="mu sm-t">لسه مفيش حاجة هنا.</div>`}</div>`}).join('');
}
const EXAMPLES=['أكلت 3 بيضات مسلوقة و150 جرام بطاطس مهروسة','أكلت طبق فول متوسط ورغيفين بلدي','أكلت 200 جرام فراخ وطبق رز','أكلت 400 جرام محشي ورق عنب','أكلت طبق كشري متوسط'];
async function viewToday(){
  const p=S.user.profile;if(!p||!p.weight){location.hash='#/profile';return}
  $('#app').innerHTML=`<div class="dn"><button class="btn sec sm" data-act="dprev">→ اليوم اللي قبله</button><div class="d">${dayLabel(S.day)}</div><button class="btn sec sm" data-act="dnext" ${S.day>=today()?'disabled':''}>اليوم اللي بعده ←</button></div><div id="dash"><div class="card mu">جاري التحميل...</div></div>
  <div class="card aibox"><h2 style="font-size:1.25rem">كلت إيه النهارده؟ اكتب أكلك واحنا نحسبهولك ❤️</h2>
  <textarea id="ftxt" placeholder="مثال: أكلت 3 بيضات مسلوقة و150 جرام بطاطس مهروسة"></textarea>
  <div class="ex">${EXAMPLES.map((e,i)=>`<button data-act="ex" data-i="${i}">${esc(e)}</button>`).join('')}</div>
  <div class="row"><select id="mt" style="width:auto;min-width:150px">${Object.entries(MEALS).map(([k,v])=>`<option value="${k}" ${k===guessType()?'selected':''}>${v[1]} ${v[0]}</option>`).join('')}</select><button class="btn big grow" id="calcb" data-act="calc">✨ احسب أكلي</button></div><div id="cerr"></div></div>
  <div id="draft">${draftHTML()}</div><div id="meals"></div>${disclaimer()}`;
  try{await loadDay()}catch(e){toast(e.message)}
  $('#dash').innerHTML=dashboard();$('#meals').innerHTML=mealsHTML();
}
function guessType(){const h=new Date().getHours();return h<11?'breakfast':h<16?'lunch':h<19?'snack':'dinner'}
function refreshDraft(){const e=$('#draft');if(e)e.innerHTML=draftHTML()}
function updateDraftNums(i){
  const d=S.draft;if(!d)return;const tot=sumItems(d.items);
  if(i!=null){const it=d.items[i],m=itemMac(it);if(it.per100){$('#mk'+i).textContent=r0(m.kcal);$('#mp'+i).textContent=r1(m.p);$('#mc'+i).textContent=r1(m.c);$('#mf'+i).textContent=r1(m.f)}}
  $('#tk').textContent=r0(tot.kcal);$('#tp').textContent=r1(tot.p);$('#tc').textContent=r1(tot.c);$('#tf').textContent=r1(tot.f);$('#tfs').textContent='ألياف: '+r1(tot.fib)+' جم · سكريات: '+r1(tot.sug)+' جم';
}
async function doCalc(){
  const txt=$('#ftxt').value.trim();if(txt.length<2){$('#cerr').innerHTML='<div class="err">اكتب أكلت إيه الأول 🙂</div>';return}
  const b=$('#calcb');b.disabled=true;b.innerHTML='<span class="spin"></span> بنحلل أكلك...';$('#cerr').innerHTML='';
  let items,engine='ai';
  try{items=await aiParse(txt)}catch(e){engine='local';items=localParse(txt)}
  b.disabled=false;b.innerHTML='✨ احسب أكلي';
  if(!items.length){$('#cerr').innerHTML='<div class="err">مقدرناش نفهم الأكل، جرب تكتبه بشكل تاني (مثال: 2 رغيف بلدي و طبق فول)</div>';return}
  S.draft={items,type:$('#mt').value,engine,title:txt.slice(0,80)};refreshDraft();
  if(engine==='local')toast('الذكاء الاصطناعي مش متاح دلوقتي، حللنا من قاعدة الأكلات');
  setTimeout(()=>{const c=$('#draftc');c&&c.scrollIntoView({behavior:'smooth',block:'start'})},60);
}
async function saveDraft(){
  const d=S.draft;if(!d||!d.items.length)return;
  d.items=d.items.filter(i=>i.per100);const t=sumItems(d.items);d.type=$('#dtype').value;
  if(!d.items.length){toast('مفيش أصناف ليها بيانات');return}
  const title=d.title||d.items.map(i=>i.name).join(' + ').slice(0,80);
  const args={p_token:S.token,p_type:d.type,p_title:title,p_items:d.items.map(i=>({name:i.name,foodId:i.foodId,grams:+i.grams,per100:i.per100,est:!!i.est})),p_kcal:r1(t.kcal),p_p:r1(t.p),p_c:r1(t.c),p_f:r1(t.f),p_fib:r1(t.fib),p_sug:r1(t.sug)};
  try{
    if(d.editId)await rpc('akli_update_meal',{...args,p_id:d.editId});else await rpc('akli_add_meal',{...args,p_day:S.day});
    S.draft=null;toast('اتحفظت الوجبة ✅');viewToday();
  }catch(e){toast(e.message)}
}

// ---------- assistant ----------
function suggestions(rem){
  const out=[];const need=rem.p>5;
  const pool=FOODS.filter(f=>f.serv>0&&!['sugar','oil','butter','ghee','tea_sugar','coffee','cola','chips','chocolate','biscuit'].includes(f.id));
  const sc=pool.map(f=>{const g=f.serv,k=f.kcal*g/100,p=f.p*g/100;return{f,k,p,g,s:(need?p/Math.max(k,1):0)}}).filter(x=>x.k<=Math.max(rem.kcal,0)+1&&x.k>=60);
  sc.sort((a,b)=>b.s-a.s);
  return sc.slice(0,6);
}
function mdLite(t){return esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/^[-•*]\s+/gm,'• ')}
async function viewAssistant(){
  const p=S.user.profile;if(!p||!p.weight){location.hash='#/profile';return}
  S.day=today();
  $('#app').innerHTML=`<h1>🤖 مساعد التغذية</h1><p class="mu">اسألني عن أكل اقتصادي، بروتين عالي، تضخيم أو تخسيس، أو إيه اللي يكمل يومك.</p><div id="rem"></div>
  <div class="card"><div class="chat" id="chat"></div>
  <div class="ex" id="qq">${['فاضلي كام سعر وبروتين؟','كمل يومي بإيه؟','اقترحلي وجبات اقتصادية','أكلات عالية البروتين','حلل أكلي النهارده','عايز أضخم، أكل إيه؟','عايز أخس، أكل إيه؟'].map(q=>`<button data-act="q" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
  <div class="row"><input id="cin" class="grow" placeholder="اكتب سؤالك للمساعد..."><button class="btn" data-act="send">إرسال</button></div></div>${disclaimer()}`;
  try{await loadDay()}catch(e){}
  const T=calc(p),D=dayTotals(S.meals),rem={kcal:T.kcal-D.kcal,p:T.p-D.p,c:T.c-D.c,f:T.f-D.f};
  const sg=suggestions(rem);
  $('#rem').innerHTML=`<div class="card"><h3>📊 فاضلك النهارده</h3><div class="grid g4"><div class="stat"><b>${r0(rem.kcal)}</b><span>سعر</span></div><div class="stat"><b>${r0(rem.p)}</b><span>جم بروتين</span></div><div class="stat"><b>${r0(rem.c)}</b><span>جم كارب</span></div><div class="stat"><b>${r0(rem.f)}</b><span>جم دهون</span></div></div>
  ${sg.length&&rem.kcal>80?`<h3 style="margin-top:14px">اقتراحات تكمل بيها يومك (من القاعدة)</h3><div class="sugg">${sg.map(x=>`<div><span>${esc(x.f.name)} (${x.g} جم)</span><span class="mu">${r0(x.k)} سعر · ${r0(x.p)} جم بروتين</span></div>`).join('')}</div>`:(rem.kcal<=80?'<div class="ok">وصلت لهدفك النهارده، برافو 💪</div>':'')}</div>`;
  if(!S.chat.length){try{S.chat=JSON.parse(localStorage.getItem('akli.chat.'+S.user.email)||'[]')}catch(e){S.chat=[]}}
  if(!S.chat.length)S.chat=[{r:'a',t:`أهلاً يا ${S.user.name}! أنا مساعد أكلي AI. اسألني في أي حاجة عن أكلك وأهدافك، وأنا هساعدك بالمصري 🥗`}];
  drawChat();
}
function drawChat(extra){
  const c=$('#chat');if(!c)return;
  c.innerHTML=S.chat.map(m=>`<div class="msg ${m.r==='u'?'u':'a'}">${mdLite(m.t)}</div>`).join('')+(extra?`<div class="msg a"><span class="dots"><span></span><span></span><span></span></span></div>`:'');
  c.scrollTop=c.scrollHeight;
}
async function sendChat(q){
  q=(q||'').trim();if(!q||S.busy)return;S.busy=true;$('#cin').value='';
  S.chat.push({r:'u',t:q});drawChat(true);
  const p=S.user.profile,T=calc(p),D=dayTotals(S.meals);
  const sys=`أنت "مساعد أكلي AI"، مدرب تغذية مصري بتتكلم باللهجة المصرية العامية ببساطة وود، وردودك قصيرة ومنظمة (نقاط قصيرة). بتقترح أكلات مصرية متاحة وبسيطة وبأسعار اقتصادية (من غير ما تذكر أسعار محددة بالجنيه لأنها بتتغير). القيم الغذائية اللي بتقولها تقريبية وقولها كده. متقدمش نصايح طبية علاجية، ولو الحالة صحية خاصة انصح بدكتور.
بيانات المستخدم: الاسم ${S.user.name}، ${p.gender==='female'?'أنثى':'ذكر'}، ${p.age} سنة، ${p.weight} كجم، ${p.height} سم، الهدف: ${GOALS[p.goal][0]}، بيتمرن ${p.trainDays} أيام في الأسبوع.
احتياجه اليومي: ${T.kcal} سعر، بروتين ${T.p}جم، كارب ${T.c}جم، دهون ${T.f}جم.
اللي أكله النهارده: ${r0(D.kcal)} سعر، بروتين ${r0(D.p)}جم، كارب ${r0(D.c)}جم، دهون ${r0(D.f)}جم. المتبقي: ${r0(T.kcal-D.kcal)} سعر، بروتين ${r0(T.p-D.p)}جم، كارب ${r0(T.c-D.c)}جم، دهون ${r0(T.f-D.f)}جم.
وجباته النهارده: ${S.meals.length?S.meals.map(m=>MEALS[m.meal_type][0]+': '+(m.items||[]).map(i=>i.name+' '+r0(i.grams)+'جم').join('، ')+' ('+r0(m.kcal)+' سعر)').join(' | '):'لسه مفيش'}.
لما تقترح وجبات اذكر السعرات والبروتين التقريبي لكل اقتراح، وخلي الاقتراحات تناسب المتبقي.`;
  const msgs=[{role:'system',content:sys},...S.chat.slice(-10).map(m=>({role:m.r==='u'?'user':'assistant',content:m.t}))];
  let ans;
  try{
    const j=await aiFetch({model:'openai',messages:msgs,temperature:0.6},50000,w=>{S.chat.push({r:'a',t:'المساعد مشغول لحظات، هرد عليك بعد '+w+' ثانية...'});drawChat(true)});
    S.chat=S.chat.filter(m=>!/^المساعد مشغول لحظات/.test(m.t));
    ans=(j.choices[0].message.content||'').trim();if(!ans)throw new Error('empty');
  }catch(e){
    S.chat=S.chat.filter(m=>!/^المساعد مشغول لحظات/.test(m.t));
    const rem={kcal:T.kcal-D.kcal,p:T.p-D.p,c:T.c-D.c,f:T.f-D.f},sg=suggestions(rem);
    ans='المساعد الذكي مشغول دلوقتي، جرب تاني بعد دقيقة. 🙏\nفاضلك: **'+r0(rem.kcal)+' سعر** و **'+r0(rem.p)+' جم بروتين** النهارده.'+(sg.length&&rem.kcal>80?'\nاقتراحات تكمل بيها يومك:\n'+sg.slice(0,4).map(x=>'- '+x.f.name+' ('+x.g+' جم): '+r0(x.k)+' سعر، '+r0(x.p)+' جم بروتين').join('\n'):'');
  }
  S.chat.push({r:'a',t:ans});S.busy=false;
  try{localStorage.setItem('akli.chat.'+S.user.email,JSON.stringify(S.chat.slice(-30)))}catch(e){}
  drawChat();
}

// ---------- progress ----------
function lineChart(w,goal){
  if(w.length<1)return '<div class="mu" style="padding:24px;text-align:center">سجل وزنك أول مرة عشان يظهر الرسم البياني</div>';
  const W=640,H=260,P=36;const vals=w.map(x=>+x.kg);if(goal)vals.push(+goal);
  let mn=Math.min(...vals)-1,mx=Math.max(...vals)+1;if(mx-mn<3){mn-=1;mx+=1}
  const X=i=>w.length===1?W/2:W-P-(i*(W-2*P)/(w.length-1));const Y=v=>H-P-(v-mn)/(mx-mn)*(H-2*P);
  // RTL: oldest on the right
  const pts=w.map((x,i)=>[X(i),Y(+x.kg)]);
  const path=pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ');
  const grid=[0,1,2,3].map(i=>{const v=mn+(mx-mn)*i/3,y=Y(v);return `<line x1="${P}" x2="${W-P}" y1="${y}" y2="${y}" stroke="#1f3a2c" stroke-dasharray="3 5"/><text x="${P-6}" y="${y+4}" fill="#8fae9c" font-size="11" text-anchor="end">${r1(v)}</text>`}).join('');
  const gl=goal?`<line x1="${P}" x2="${W-P}" y1="${Y(+goal)}" y2="${Y(+goal)}" stroke="#fbbf24" stroke-dasharray="6 4"/><text x="${W-P}" y="${Y(+goal)-6}" fill="#fbbf24" font-size="12" text-anchor="end">الهدف ${goal}</text>`:'';
  const area=path+` L${pts[pts.length-1][0]} ${H-P} L${pts[0][0]} ${H-P} Z`;
  const lbl=w.map((x,i)=>(w.length<=8||i%Math.ceil(w.length/8)===0)?`<text x="${pts[i][0]}" y="${H-12}" fill="#8fae9c" font-size="10" text-anchor="middle">${new Date(x.day+'T12:00:00').toLocaleDateString('ar-EG',{day:'numeric',month:'numeric'})}</text>`:'').join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}">${grid}${gl}<path d="${area}" fill="rgba(34,197,94,.12)"/><path d="${path}" fill="none" stroke="#22c55e" stroke-width="3" stroke-linejoin="round"/>${pts.map((p,i)=>`<circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="#4ade80"/><text x="${p[0]}" y="${p[1]-10}" fill="#eaf5ee" font-size="11" text-anchor="middle">${r1(w[i].kg)}</text>`).join('')}${lbl}</svg>`;
}
function weekBars(days,tar){
  const W=640,H=230,P=30,mx=Math.max(tar*1.25,...days.map(d=>d.kcal))||1,bw=(W-2*P)/days.length;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}"><line x1="${P}" x2="${W-P}" y1="${H-P-(tar/mx)*(H-2*P)}" y2="${H-P-(tar/mx)*(H-2*P)}" stroke="#fbbf24" stroke-dasharray="6 4"/>${days.map((d,i)=>{const h=d.kcal/mx*(H-2*P),x=W-P-(i+1)*bw+bw*.18;return `<rect x="${x}" y="${H-P-h}" width="${bw*.64}" height="${h}" rx="6" fill="${d.kcal>tar*1.05?'#f87171':'#22c55e'}" opacity="${d.kcal?1:.2}"/><text x="${x+bw*.32}" y="${H-12}" fill="#8fae9c" font-size="10" text-anchor="middle">${new Date(d.day+'T12:00:00').toLocaleDateString('ar-EG',{weekday:'short'})}</text>${d.kcal?`<text x="${x+bw*.32}" y="${H-P-h-5}" fill="#eaf5ee" font-size="10" text-anchor="middle">${r0(d.kcal)}</text>`:''}`}).join('')}</svg>`;
}
async function viewProgress(){
  const p=S.user.profile;if(!p||!p.weight){location.hash='#/profile';return}
  $('#app').innerHTML=`<h1>📈 متابعة تقدمك</h1><div class="card mu">جاري التحميل...</div>`;
  let w=[],meals=[];
  try{[w,meals]=await Promise.all([rpc('akli_list_weights',{p_token:S.token}),rpc('akli_list_meals',{p_token:S.token,p_from:addDays(today(),-6),p_to:today()})])}catch(e){toast(e.message)}
  S.weights=w||[];
  const T=calc(p);
  const days=[];for(let i=6;i>=0;i--){const d=addDays(today(),-i);days.push({day:d,...dayTotals((meals||[]).filter(m=>m.day===d))})}
  const logged=days.filter(d=>d.kcal>0),avgK=logged.length?logged.reduce((a,d)=>a+d.kcal,0)/logged.length:0,avgP=logged.length?logged.reduce((a,d)=>a+d.p,0)/logged.length:0;
  const first=S.weights[0],last=S.weights[S.weights.length-1],diff=first&&last?last.kg-first.kg:0;
  const wk=S.weights.slice(-12);
  const wchart=lineChart([...wk].reverse().reverse().map(x=>x),p.goalWeight);
  $('#app').innerHTML=`<h1>📈 متابعة تقدمك</h1>
  <div class="grid g4" style="margin-bottom:16px"><div class="card stat"><b>${last?r1(last.kg):'-'}</b><span>وزنك الحالي (كجم)</span></div><div class="card stat"><b style="color:${diff>0?'#fbbf24':'#4ade80'}">${first&&last&&S.weights.length>1?(diff>0?'+':'')+r1(diff):'-'}</b><span>التغير من أول تسجيل</span></div><div class="card stat"><b>${p.goalWeight?r1(p.goalWeight):'-'}</b><span>الوزن المستهدف</span></div><div class="card stat"><b>${p.goalWeight&&last?r1(Math.abs(last.kg-p.goalWeight)):'-'}</b><span>فاضل للهدف (كجم)</span></div></div>
  <div class="grid g2" style="align-items:start"><div class="card"><h3>⚖️ تسجيل الوزن (أسبوعياً)</h3><form id="wf" class="row"><input type="date" name="d" value="${today()}" max="${today()}" class="grow" required><input type="number" step="0.1" min="30" max="300" name="kg" placeholder="الوزن بالكيلو" class="grow" required inputmode="decimal"><button class="btn">تسجيل</button></form><div id="werr"></div>
  <div style="margin-top:12px">${wchart}</div>
  ${S.weights.length?`<div class="tscroll"><table style="margin-top:8px"><tbody>${[...S.weights].reverse().slice(0,6).map(x=>`<tr><td>${new Date(x.day+'T12:00:00').toLocaleDateString('ar-EG',{weekday:'long',day:'numeric',month:'long'})}</td><td><b>${r1(x.kg)} كجم</b></td><td><button class="btn red sm" data-act="wdel" data-d="${x.day}">حذف</button></td></tr>`).join('')}</tbody></table></div>`:''}</div>
  <div class="card"><h3>🔥 السعرات آخر 7 أيام مقابل هدفك (${T.kcal})</h3>${weekBars(days,T.kcal)}
  <div class="grid g2" style="margin-top:10px"><div class="card stat" style="margin:0"><b>${logged.length?r0(avgK):'-'}</b><span>متوسط السعرات (${logged.length?r0(avgK/T.kcal*100)+'% من الهدف':'لسه مفيش تسجيل'})</span></div><div class="card stat" style="margin:0"><b>${logged.length?r0(avgP):'-'}</b><span>متوسط البروتين جم (${logged.length?r0(avgP/T.p*100)+'% من الهدف':''})</span></div></div>
  <div class="sm-t mu" style="margin-top:10px">${logged.length?progressNote(p,avgK,T,avgP):'سجل أكلك كام يوم وهنقارن تقدمك بأهدافك هنا.'}</div></div></div>${disclaimer()}`;
  $('#wf').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{await rpc('akli_save_weight',{p_token:S.token,p_day:f.get('d'),p_kg:+f.get('kg')});toast('اتسجل الوزن ✅');viewProgress()}catch(er){$('#werr').innerHTML=`<div class="err">${esc(er.message)}</div>`}};
}
function progressNote(p,avg,T,avgP){
  const pct=avg/T.kcal*100;let s='';
  if(pct<85)s='متوسط أكلك أقل من هدفك بشكل واضح. ';else if(pct>115)s='متوسط أكلك أعلى من هدفك. ';else s='انت ماشي كويس على هدف السعرات. ';
  if(avgP<T.p*0.85)s+='البروتين محتاج يزيد شوية (بيض، فراخ، لبن، جبنة قريش، تونة).';else s+='البروتين كويس.';
  return s;
}

// ---------- events ----------
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]');if(!b){const fr=$('#fres');if(fr&&!e.target.closest('.fsearch'))fr.classList.add('hide');return}
  const a=b.dataset.act;
  if(a==='logout'){try{await rpc('akli_logout',{p_token:S.token})}catch(e){}S.chat=[];logoutLocal();route()}
  else if(a==='authtab')viewLogin(b.dataset.m);
  else if(a==='dprev'){S.day=addDays(S.day,-1);S.draft=null;viewToday()}
  else if(a==='dnext'){S.day=addDays(S.day,1);S.draft=null;viewToday()}
  else if(a==='ex'){$('#ftxt').value=EXAMPLES[+b.dataset.i];$('#ftxt').focus()}
  else if(a==='calc')doCalc();
  else if(a==='ditem'){S.draft.items.splice(+b.dataset.i,1);refreshDraft()}
  else if(a==='dsave')saveDraft();
  else if(a==='dcancel'){S.draft=null;refreshDraft()}
  else if(a==='addto'){$('#mt').value=b.dataset.t;const t=$('#ftxt');t.scrollIntoView({behavior:'smooth',block:'center'});t.focus()}
  else if(a==='medit'){const m=S.meals.find(x=>x.id===b.dataset.id);if(m){S.draft={editId:m.id,type:m.meal_type,title:m.title,engine:'saved',items:(m.items||[]).map(i=>({name:i.name,foodId:i.foodId,grams:i.grams,per100:i.per100,est:i.est,note:''}))};refreshDraft();setTimeout(()=>$('#draftc')?.scrollIntoView({behavior:'smooth',block:'start'}),50)}}
  else if(a==='mdel'){if(confirm('تمسح الوجبة دي؟')){try{await rpc('akli_delete_meal',{p_token:S.token,p_id:b.dataset.id});toast('اتمسحت');viewToday()}catch(er){toast(er.message)}}}
  else if(a==='q')sendChat(b.dataset.q);
  else if(a==='send')sendChat($('#cin').value);
  else if(a==='wdel'){try{await rpc('akli_delete_weight',{p_token:S.token,p_day:b.dataset.d});viewProgress()}catch(er){toast(er.message)}}
  else if(a==='pick'){const f=FOODS.find(x=>x.id===b.dataset.id);if(f&&S.draft){S.draft.items.push({name:f.name,foodId:f.id,grams:f.unitG||f.serv,per100:{kcal:f.kcal,p:f.p,c:f.c,f:f.f,fib:f.fib,sug:f.sug},est:false,note:f.unitG?'1 '+f.unit:'حصة متوسطة'});refreshDraft()}}
});
document.addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset&&t.dataset.gi!=null&&S.draft){const i=+t.dataset.gi;S.draft.items[i].grams=Math.max(0,+t.value||0);updateDraftNums(i)}
  else if(t.id==='fs'){
    const q=norm(t.value.trim());const box=$('#fres');if(!q){box.classList.add('hide');return}
    const res=FOODS.filter(f=>norm(f.name).includes(q)||f.keys.some(k=>norm(k).includes(q))).slice(0,8);
    box.innerHTML=res.length?res.map(f=>`<button type="button" data-act="pick" data-id="${f.id}"><span>${esc(f.name)}</span><span class="mu sm-t">${f.kcal} سعر/100جم</span></button>`).join(''):'<div class="mu" style="padding:10px">مفيش نتيجة</div>';
    box.classList.remove('hide');
  }
});
document.addEventListener('keydown',e=>{if(e.target.id==='cin'&&e.key==='Enter')sendChat(e.target.value)});

// ---------- router ----------
async function route(){
  const h=(location.hash||'').replace('#/','')||'';
  if(S.token&&!S.user){
    try{const me=await rpc('akli_me',{p_token:S.token});S.user={...me,token:S.token}}catch(e){S.token=null;localStorage.removeItem('akli.t')}
  }
  topbar();
  if(!S.user){if(h!=='login'){history.replaceState(null,'','#/login')}viewLogin('login');return}
  topbar();
  window.scrollTo(0,0);
  if(h==='profile')viewProfile();
  else if(h==='assistant')viewAssistant();
  else if(h==='progress')viewProgress();
  else{if(h!=='today')history.replaceState(null,'','#/today');S.day=S.day||today();viewToday()}
}
window.addEventListener('hashchange',()=>{S.draft=null;route()});
route();
