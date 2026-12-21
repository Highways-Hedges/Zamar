// The page the preacher's phone loads. Made for the pulpit: dark, large words,
// very large Next and Back within thumb reach, the time and the talk timer, and
// the sermon verse list. It can never black out the screen, show songs or see
// the operator's controls: those buttons simply are not here, and the server
// refuses them too. One file, no outside requests; words arrive from /api/words
// and everything from the library is written with textContent, never as HTML.

// A two-second black video, 16 x 16 pixels. Playing it on a loop keeps the phone
// screen awake where the Wake Lock API is not offered (it needs https, which a
// local address cannot have).
const AWAKE_VIDEO =
  'data:video/mp4;base64,' +
  'AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAMrbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAB9AAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAlV0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAB9AAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAABAAAAAQAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAfQAAAAAAABAAAAAAHNbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAAAgABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABeG1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAThzdGJsAAAAuHN0c2QAAAAAAAAAAQAAAKhhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAABAAEABIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAALmF2Y0MBQsAK/+EAFmdCwArZHsBEAAADAAQAAAMACDxImSABAAVoy4PLIAAAABBwYXNwAAAAAQAAAAEAAAAUYnRydAAAAAAAAApAAAAKQAAAABhzdHRzAAAAAAAAAAEAAAACAABAAAAAABRzdHNzAAAAAAAAAAEAAAABAAAAHHN0c2MAAAAAAAAAAQAAAAEAAAACAAAAAQAAABxzdHN6AAAAAAAAAAAAAAACAAAChgAAAAoAAAAUc3RjbwAAAAAAAAABAAADWwAAAGJ1ZHRhAAAAWm1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAG1kaXJhcHBsAAAAAAAAAAAAAAAALWlsc3QAAAAlqXRvbwAAAB1kYXRhAAAAAQAAAABMYXZmNjAuMTYuMTAwAAAACGZyZWUAAAKYbWRhdAAAAnAGBf//bNxF6b3m2Ui3lizYINkj7u94MjY0IC0gY29yZSAxNjQgcjMxMDggMzFlMTlmOSAtIEguMjY0L01QRUctNCBBVkMgY29kZWMgLSBDb3B5bGVmdCAyMDAzLTIwMjMgLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwgLSBvcHRpb25zOiBjYWJhYz0wIHJlZj0zIGRlYmxvY2s9MTowOjAgYW5hbHlzZT0weDE6MHgxMTEgbWU9aGV4IHN1Ym1lPTcgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MSBtZV9yYW5nZT0xNiBjaHJvbWFfbWU9MSB0cmVsbGlzPTEgOHg4ZGN0PTAgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9LTIgdGhyZWFkcz0xIGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBjb25zdHJhaW5lZF9pbnRyYT0wIGJmcmFtZXM9MCB3ZWlnaHRwPTAga2V5aW50PTI1MCBrZXlpbnRfbWluPTEgc2NlbmVjdXQ9NDAgaW50cmFfcmVmcmVzaD0wIHJjX2xvb2thaGVhZD00MCByYz1jcmYgbWJ0cmVlPTEgY3JmPTIzLjAgcWNvbXA9MC42MCBxcG1pbj0wIHFwbWF4PTY5IHFwc3RlcD00IGlwX3JhdGlvPTEuNDAgYXE9MToxLjAwAIAAAAAOZYiEBb///w9FAAFPf4AAAAAGQZo4CvqA'

const CSS = `
:root{--bg:#0b0d11;--panel:#14171d;--field:#1f232c;--line:#2e3442;--text:#f1f2f5;--muted:#9aa2b1;--live:#f2a33a;--ink:#1a1206;--bad:#ff9c8f;--ok:#7fd49b;--go:#1d3a66;--goline:#3b6cb3;color-scheme:dark}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;height:100%}
body{background:var(--bg);color:var(--text);font:18px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;display:flex;flex-direction:column;overscroll-behavior:none}
button,input,textarea{font:inherit;color:inherit}
button{cursor:pointer;touch-action:manipulation}
[hidden]{display:none!important}
header{display:flex;align-items:center;gap:12px;padding:8px 14px;background:var(--panel);border-bottom:1px solid var(--line)}
#clock{font-size:30px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:.5px}
#status{margin-left:auto;font-size:14px;color:var(--muted);display:flex;align-items:center;gap:6px}
#dot{width:12px;height:12px;border-radius:50%;background:var(--bad)}
#dot.ok{background:var(--ok)}
#times{display:flex;gap:10px;padding:8px 14px 0}
.time{flex:1;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:6px 12px;display:flex;align-items:baseline;gap:10px;justify-content:space-between}
.time b{font-size:34px;font-variant-numeric:tabular-nums}
.time.over{border-color:var(--bad)}.time.over b{color:var(--bad)}
.time.near b{color:var(--live)}
.small{font-size:15px;color:var(--muted)}
#tabs{display:flex;gap:8px;padding:8px 14px 0}
#tabs button{flex:1;padding:12px 6px;border-radius:10px;background:var(--panel);border:1px solid var(--line);color:var(--muted);font-weight:700}
#tabs button[aria-selected=true]{color:var(--text);border-color:var(--live)}
main{flex:1;overflow:auto;padding:10px 14px;display:flex;flex-direction:column;gap:10px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 14px}
.card.live{border-color:var(--live)}
.tag{display:inline-block;font-size:13px;font-weight:800;letter-spacing:.6px;padding:2px 8px;border-radius:5px;background:var(--live);color:var(--ink);margin-right:8px}
.tag.grey{background:var(--line);color:var(--muted)}
.words{white-space:pre-wrap;font-size:26px;line-height:1.35;margin-top:6px;word-break:break-word}
.nextw{white-space:pre-wrap;font-size:19px;color:var(--muted);margin-top:4px;word-break:break-word}
#why{font-size:16px;color:var(--live);text-align:center;padding:4px 0}
footer{display:flex;gap:12px;padding:10px 14px calc(12px + env(safe-area-inset-bottom));background:var(--panel);border-top:1px solid var(--line)}
footer button{min-height:120px;border-radius:16px;font-weight:800;border:2px solid var(--line);background:var(--field)}
#back{flex:1;font-size:24px}
#next{flex:2;font-size:34px;background:var(--go);border-color:var(--goline)}
footer button:active{filter:brightness(1.35)}
footer button:disabled{opacity:.3}
.btn{min-height:56px;padding:10px 16px;border-radius:12px;background:var(--field);border:1px solid var(--line);font-weight:700}
.btn.on{background:var(--live);border-color:var(--live);color:var(--ink)}
textarea{width:100%;min-height:120px;padding:12px;border-radius:12px;background:var(--field);border:1px solid var(--line);font-size:19px;resize:vertical}
input{width:100%;padding:14px;border-radius:12px;background:var(--field);border:1px solid var(--line)}
#pin{text-align:center;letter-spacing:8px;font-size:30px}
.verse{display:flex;gap:8px;align-items:stretch}
.verse .ask{flex:1;text-align:left;padding:12px;border-radius:12px;background:var(--panel);border:1px solid var(--line)}
.verse .ask b{display:block;font-size:21px}
.verse .ask .prev{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:15px;color:var(--muted)}
.verse .ask .state{display:block;font-size:14px;font-weight:700;color:var(--muted);margin-top:4px}
.verse.asked .ask .state{color:var(--live)}
.verse.asked .ask{border-color:var(--live);background:#221a10}
.verse .x{width:56px;border-radius:12px;background:var(--panel);border:1px solid var(--line);color:var(--muted);font-size:22px}
.bad{color:var(--bad)}
.good{color:var(--ok)}
.big{font-weight:700;font-size:20px}
#vlist{display:flex;flex-direction:column;gap:8px}
.wide{width:100%}
.sendrow{display:flex;margin-top:10px}
#awake{position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:0;top:0}
`

const BODY = `
<header><span id="clock"></span><span class="small" id="who"></span><span id="status"><span id="dot"></span><span id="statusText"></span></span></header>
<main id="pair" hidden>
  <div class="card">
    <div data-w="preacher.phone.pinTitle" class="big"></div>
    <p class="small" data-w="preacher.phone.pinHint"></p>
    <input id="pin" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="PIN">
    <p id="pinError" class="bad" role="alert"></p>
    <button id="pinGo" class="btn on wide" data-w="preacher.phone.connect"></button>
  </div>
</main>
<div id="times" hidden>
  <div id="timerBox" class="time" hidden><span class="small" data-w="preacher.phone.timer"></span><b id="timer"></b></div>
  <div id="countBox" class="time" hidden><span class="small" id="countLabel"></span><b id="count"></b></div>
</div>
<div id="tabs" hidden>
  <button data-tab="slides" data-w="preacher.phone.tabSlides"></button>
  <button data-tab="verses" id="versesTab"></button>
</div>
<main id="slides" hidden>
  <div id="current" class="card" aria-live="polite">
    <div><span id="curTag" class="tag"></span><span id="curLabel" class="small"></span></div>
    <div id="curWords" class="words"></div>
  </div>
  <div id="nextCard" class="card">
    <div class="small"><span data-w="preacher.phone.after"></span> <span id="nextLabel"></span></div>
    <div id="nextWords" class="nextw"></div>
  </div>
  <div id="why" hidden></div>
</main>
<main id="verses" hidden>
  <div class="card">
    <div class="big" data-w="preacher.phone.sendTitle"></div>
    <p class="small" data-w="preacher.phone.sendHint"></p>
    <textarea id="list" autocomplete="off" autocapitalize="sentences" spellcheck="false"></textarea>
    <div class="sendrow"><button id="send" class="btn on wide" data-w="preacher.phone.send"></button></div>
    <p id="sendNote" role="status"></p>
    <p id="sendBad" class="bad" role="alert"></p>
  </div>
  <div class="small" id="listFor"></div>
  <p class="small" data-w="preacher.phone.askHint"></p>
  <div id="vlist"></div>
  <p id="vnone" class="small" data-w="preacher.phone.none"></p>
</main>
<footer id="foot" hidden>
  <button id="back" data-w="preacher.phone.back"></button>
  <button id="next" data-w="preacher.phone.next"></button>
</footer>
<video id="awake" muted playsinline loop preload="auto" src="${AWAKE_VIDEO}"></video>
`

// Plain browser JavaScript (old phones included): no modules, no build step.
const JS = `
(function(){
  var $=function(id){return document.getElementById(id)};
  var W={},view=null,key=null,es=null,tab='slides',store=null,skew=0,lock=null,awakeOn=false;
  try{store=window.localStorage;store.getItem('x')}catch(e){store=null}
  function w(k,n){var s=W[k]||'';return n==null?s:s.replace('{n}',n)}
  function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
  function applyWords(){
    var all=document.querySelectorAll('[data-w]');
    for(var i=0;i<all.length;i++)all[i].textContent=w(all[i].getAttribute('data-w'));
    $('list').placeholder=w('preacher.phone.sendBox');
    $('who').textContent=w('preacher.phone.who');
    document.title=w('preacher.phone.title')||'Zamar';
    if(view)draw();
  }
  function status(ok,text){$('dot').className=ok?'ok':'';$('statusText').textContent=text}
  function show(name){
    tab=name;
    var paired=name!=='pair';
    $('pair').hidden=paired;
    $('slides').hidden=name!=='slides';
    $('verses').hidden=name!=='verses';
    $('tabs').hidden=!paired;$('times').hidden=!paired;
    $('foot').hidden=name!=='slides';
    var tabs=document.querySelectorAll('#tabs button');
    for(var j=0;j<tabs.length;j++)tabs[j].setAttribute('aria-selected',tabs[j].getAttribute('data-tab')===name?'true':'false');
    if(view)draw();
  }
  // Keep the screen on: the Wake Lock where the phone offers it, a silent looping video where not.
  function stayAwake(){
    try{
      if(navigator.wakeLock&&window.isSecureContext){
        if(!lock)navigator.wakeLock.request('screen').then(function(l){lock=l;l.addEventListener('release',function(){lock=null})}).catch(function(){});
        return;
      }
    }catch(e){}
    if(awakeOn)return;
    var v=$('awake');
    try{var p=v.play();awakeOn=true;if(p&&p.catch)p.catch(function(){awakeOn=false})}catch(e){}
  }
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible'&&key){awakeOn=false;stayAwake()}});
  document.addEventListener('click',function(){if(key)stayAwake()},true);
  function api(method,path,body){
    var headers={};
    if(key)headers['X-Zamar-Preacher-Key']=key;
    if(body)headers['Content-Type']='application/json';
    return fetch(path,{method:method,headers:headers,body:body?JSON.stringify(body):undefined,cache:'no-store'}).then(function(r){
      if(r.status===401&&path!=='/api/pair'){forget();throw new Error('key')}
      return r.json().then(function(j){if(!r.ok){var e=new Error(j.error||'failed');e.status=r.status;throw e}return j});
    });
  }
  function send(cmd){
    return api('POST','/api/do',cmd).then(function(r){take(r.view);return r.answer});
  }
  function take(v){view=v;skew=v.now-Date.now();draw()}
  function forget(){
    key=null;if(store)store.removeItem('zamar.preacherKey');
    if(es){es.close();es=null}
    status(false,w('preacher.phone.notConnected'));show('pair');$('pin').value='';
  }
  function connect(){
    if(es)es.close();
    es=new EventSource('/api/events?k='+encodeURIComponent(key));
    es.addEventListener('view',function(e){take(JSON.parse(e.data));status(true,w('preacher.phone.connected'))});
    es.addEventListener('words',function(e){W=JSON.parse(e.data);applyWords()});
    es.onerror=function(){status(false,w('preacher.phone.reconnecting'));api('GET','/api/view').catch(function(){})};
    show(tab==='pair'?'slides':tab);
  }
  function clock(ms){
    var t=Math.max(0,Math.ceil(ms/1000)),h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60;
    var two=function(n){return(n<10?'0':'')+n};
    return h?h+':'+two(m)+':'+two(s):m+':'+two(s);
  }
  function tick(){
    var d=new Date();
    $('clock').textContent=d.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
    if(!view)return;
    var now=Date.now()+skew;
    var t=view.timer,box=$('timerBox');
    box.hidden=!t;
    if(t){
      var left=t.length-(now-t.startedAt);
      $('timer').textContent=left>=0?clock(left):'+'+clock(-left);
      box.className='time'+(left<0?' over':left<120000?' near':'');
    }
    var c=view.countdown,cb=$('countBox');
    cb.hidden=!c;
    if(c){$('countLabel').textContent=c.label||w('preacher.phone.countdown');$('count').textContent=clock(c.endsAt-now)}
    $('times').hidden=tab==='pair'||(!t&&!c);
  }
  function draw(){
    var v=view;if(!v)return;
    var tag=$('curTag'),words=$('curWords');
    $('curLabel').textContent=v.current?v.current.label+' \\u00b7 '+(v.index+1)+' / '+v.total+(v.title?' \\u00b7 '+v.title:''):'';
    var map={slide:['preacher.phone.onScreen',''],black:['preacher.phone.isBlack',' grey'],logo:['preacher.phone.isLogo',''],clear:['preacher.phone.isClear',' grey'],nothing:['preacher.phone.nothing',' grey']};
    var m=map[v.screen]||map.nothing;
    tag.textContent=w(m[0]);tag.className='tag'+m[1];
    words.textContent=v.current?v.current.text:'';
    words.style.opacity=v.screen==='slide'?'1':'.45';
    $('current').className='card'+(v.screen==='slide'||v.screen==='logo'?' live':'');
    $('nextCard').hidden=!v.next;
    if(v.next){$('nextLabel').textContent=v.next.label;$('nextWords').textContent=v.next.text}
    var ok=v.move==='ok';
    $('back').disabled=!ok||v.index===0;
    $('next').disabled=!ok||v.index>=v.total-1;
    var why=$('why');
    why.hidden=ok;
    why.textContent=ok?'':w('preacher.phone.why.'+v.move);
    $('versesTab').textContent=w('preacher.phone.tabVerses',v.verses.length);
    $('listFor').textContent=v.listName?w('preacher.phone.listFor').replace('{name}',v.listName):'';
    var box=$('vlist');box.textContent='';
    $('vnone').hidden=v.verses.length>0;
    v.verses.forEach(function(it){
      var row=el('div','verse'+(it.asked?' asked':''));
      var b=el('button','ask');
      b.appendChild(el('b',null,it.label));
      if(it.text)b.appendChild(el('span','prev',it.text));
      b.appendChild(el('span','state',it.asked?w('preacher.phone.asked'):w('preacher.phone.ask')));
      b.onclick=function(){if(navigator.vibrate)navigator.vibrate(15);send({do:'ask',id:it.id}).catch(function(){})};
      var x=el('button','x','\\u00d7');x.setAttribute('aria-label',w('preacher.phone.remove')+' '+it.label);
      x.onclick=function(){if(confirm(w('preacher.phone.removeAsk').replace('{label}',it.label)))send({do:'remove',id:it.id}).catch(function(){})};
      row.appendChild(b);row.appendChild(x);box.appendChild(row);
    });
    tick();
  }
  function move(d){
    if(navigator.vibrate)navigator.vibrate(15);
    send({do:d}).catch(function(){});
  }
  function sendList(){
    var text=$('list').value.trim();
    $('sendNote').textContent='';$('sendBad').textContent='';
    if(!text)return;
    $('send').disabled=true;
    send({do:'send',text:text}).then(function(r){
      $('sendNote').className='good';
      var note=[];
      if(r.added)note.push(w('preacher.phone.sent',r.added));
      if(r.already)note.push(w('preacher.phone.already',r.already));
      $('sendNote').textContent=note.join(' ');
      if(r.notUnderstood.length){
        $('sendBad').textContent=w('preacher.phone.notUnderstood')+' '+r.notUnderstood.join(' \\u00b7 ');
        $('list').value=r.notUnderstood.join('\\n');
      }else $('list').value='';
    }).catch(function(){$('sendBad').textContent=w('preacher.phone.noAnswer')}).then(function(){$('send').disabled=false});
  }
  function pair(){
    var pin=$('pin').value.replace(/\\D/g,'');
    if(pin.length<6){$('pinError').textContent=w('preacher.phone.pinShort');return}
    api('POST','/api/pair',{pin:pin}).then(function(r){
      key=r.key;if(store)store.setItem('zamar.preacherKey',key);$('pinError').textContent='';stayAwake();connect();
    }).catch(function(e){$('pinError').textContent=e.status===429?w('preacher.phone.pinWait'):e.status===401?w('preacher.phone.pinWrong'):w('preacher.phone.noAnswer')});
  }
  $('pinGo').onclick=pair;
  $('pin').onkeydown=function(e){if(e.key==='Enter')pair()};
  $('back').onclick=function(){move('prev')};
  $('next').onclick=function(){move('next')};
  $('send').onclick=sendList;
  var tabs=document.querySelectorAll('#tabs button');
  for(var i=0;i<tabs.length;i++)tabs[i].onclick=function(){show(this.getAttribute('data-tab'))};
  setInterval(tick,1000);tick();
  var m=location.hash.match(/k=([\\w-]+)/);
  if(m){key=m[1];if(store)store.setItem('zamar.preacherKey',key);history.replaceState(null,'',location.pathname)}
  else if(store)key=store.getItem('zamar.preacherKey');
  fetch('/api/words',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){W=j;applyWords()}).catch(function(){}).then(function(){
    if(key){connect();stayAwake()}else{status(false,w('preacher.phone.notConnected'));show('pair')}
  });
})();
`

export function preacherPage(nonce: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0b0d11">
<title>Zamar</title>
<style nonce="${nonce}">${CSS}</style>
</head>
<body>${BODY}<script nonce="${nonce}">${JS}</script>
</body>
</html>`
}
