// The page a phone loads to control Zamar. One file, no outside requests, so it
// works on a church Wi-Fi with no internet. Its words arrive from /api/words in
// the church's wording (Simple or Pro); everything from the library is written
// with textContent, never as HTML.

const CSS = `
:root{--bg:#101217;--panel:#171a21;--field:#222632;--line:#333a48;--text:#e7e9ee;--muted:#a9b0bd;--live:#f2a33a;--ink:#1a1206;--sel:#1d2a40;--bad:#ff9c8f;--ok:#7fd49b;color-scheme:dark}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;height:100%}
body{background:var(--bg);color:var(--text);font:16px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;display:flex;flex-direction:column;overscroll-behavior:none}
button,input{font:inherit;color:inherit}
button{cursor:pointer;touch-action:manipulation}
[hidden]{display:none!important}
header{display:flex;align-items:center;gap:10px;padding:10px 14px;background:var(--panel);border-bottom:1px solid var(--line)}
header b{font-size:17px}
#status{margin-left:auto;font-size:13px;color:var(--muted);display:flex;align-items:center;gap:6px}
#dot{width:10px;height:10px;border-radius:50%;background:var(--bad)}
#dot.ok{background:var(--ok)}
main{flex:1;overflow:auto;padding:12px 14px;display:flex;flex-direction:column;gap:12px}
nav{display:flex;background:var(--panel);border-top:1px solid var(--line);padding-bottom:env(safe-area-inset-bottom)}
nav button{flex:1;padding:14px 4px;background:none;border:none;border-top:3px solid transparent;color:var(--muted);font-weight:600}
nav button[aria-selected=true]{color:var(--text);border-top-color:var(--live)}
.card{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:12px}
.card.live{border-color:var(--live)}
.tag{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.6px;padding:2px 7px;border-radius:4px;background:var(--live);color:var(--ink);margin-right:8px}
.tag.grey{background:var(--line);color:var(--muted)}
.small{font-size:13px;color:var(--muted)}
.words{white-space:pre-wrap;font-size:19px;margin-top:6px;word-break:break-word}
.next .words{font-size:15px;color:var(--muted)}
.row{display:flex;gap:10px}
.btn{flex:1;min-height:52px;padding:10px;border-radius:10px;background:var(--field);border:1px solid var(--line);font-weight:600}
.btn:active{filter:brightness(1.3)}
.btn.on{background:var(--live);border-color:var(--live);color:var(--ink)}
.btn.go{min-height:84px;font-size:22px;background:var(--sel);border-color:#355a92;flex:2}
.btn.back{min-height:84px;font-size:18px}
.list{display:flex;flex-direction:column;gap:6px}
.item{display:block;width:100%;text-align:left;padding:12px;border-radius:8px;background:var(--panel);border:1px solid var(--line)}
.item.live{border-color:var(--live);background:#221a10}
.item .small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
h2{margin:6px 0 0;font-size:13px;letter-spacing:.4px;text-transform:uppercase;color:var(--muted)}
input{width:100%;padding:14px;border-radius:10px;background:var(--field);border:1px solid var(--line);font-size:18px}
#pin{text-align:center;letter-spacing:8px;font-size:28px}
.bad{color:var(--bad)}
.big{font-weight:700;font-size:18px}
`

const BODY = `
<header><b>Zamar</b><span id="title" class="small"></span><span id="status"><span id="dot"></span><span id="statusText"></span></span></header>
<main id="pair" hidden>
  <div class="card">
    <div data-w="phone.pinTitle" class="big"></div>
    <p class="small" data-w="phone.pinHint"></p>
    <input id="pin" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="PIN">
    <p id="pinError" class="bad" role="alert"></p>
    <div class="row"><button id="pinGo" class="btn on" data-w="phone.connect"></button></div>
  </div>
</main>
<main id="now" hidden>
  <div id="current" class="card live" aria-live="polite">
    <div><span id="curTag" class="tag"></span><span id="curLabel" class="small"></span></div>
    <div id="curWords" class="words"></div>
  </div>
  <div class="row">
    <button id="prev" class="btn back" data-w="phone.back"></button>
    <button id="next" class="btn go" data-w="phone.next"></button>
  </div>
  <div id="nextCard" class="card next">
    <div class="small"><span data-w="phone.after"></span> <span id="nextLabel"></span></div>
    <div id="nextWords" class="words"></div>
  </div>
  <div class="row">
    <button id="clear" class="btn" data-w="phone.clear"></button>
    <button id="black" class="btn" data-w="phone.black"></button>
    <button id="logo" class="btn" data-w="phone.logo"></button>
  </div>
  <div id="mediaRow" class="row" hidden>
    <button id="pause" class="btn"></button>
    <button id="restart" class="btn" data-w="phone.restart"></button>
  </div>
  <h2 data-w="phone.slides"></h2>
  <div id="slides" class="list"></div>
</main>
<main id="list" hidden>
  <h2 id="listName"></h2>
  <div id="items" class="list"></div>
  <p id="listEmpty" class="small" data-w="phone.listEmpty" hidden></p>
</main>
<main id="find" hidden>
  <input id="q" type="search" enterkeyhint="search" autocomplete="off">
  <p id="findNote" class="small" data-w="phone.findHint"></p>
  <div id="results" class="list"></div>
</main>
<nav id="nav" hidden>
  <button data-tab="now" data-w="phone.tabNow"></button>
  <button data-tab="list" data-w="phone.tabList"></button>
  <button data-tab="find" data-w="phone.tabFind"></button>
</nav>
`

// Plain browser JavaScript (old phones included): no modules, no build step.
const JS = `
(function(){
  var $=function(id){return document.getElementById(id)};
  var W={},view=null,key=null,es=null,tab='now',findTimer=0,store=null;
  try{store=window.localStorage;store.getItem('x')}catch(e){store=null}
  function w(k){return W[k]||''}
  function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
  function applyWords(){
    var all=document.querySelectorAll('[data-w]');
    for(var i=0;i<all.length;i++)all[i].textContent=w(all[i].getAttribute('data-w'));
    $('q').placeholder=w('phone.findBox');
    document.title=w('phone.title')||'Zamar';
    if(view)draw();
  }
  function status(ok,text){$('dot').className=ok?'ok':'';$('statusText').textContent=text}
  function show(name){
    tab=name;
    var mains=['pair','now','list','find'];
    for(var i=0;i<mains.length;i++)$(mains[i]).hidden=mains[i]!==name;
    $('nav').hidden=name==='pair';
    var tabs=document.querySelectorAll('nav button');
    for(var j=0;j<tabs.length;j++)tabs[j].setAttribute('aria-selected',tabs[j].getAttribute('data-tab')===name?'true':'false');
  }
  function api(method,path,body){
    var headers={};
    if(key)headers['X-Zamar-Key']=key;
    if(body)headers['Content-Type']='application/json';
    return fetch(path,{method:method,headers:headers,body:body?JSON.stringify(body):undefined,cache:'no-store'}).then(function(r){
      if(r.status===401&&path!=='/api/pair'){forget();throw new Error('key')}
      return r.json().then(function(j){if(!r.ok){var e=new Error(j.error||'failed');e.status=r.status;throw e}return j});
    });
  }
  function send(cmd){
    if(navigator.vibrate)navigator.vibrate(12);
    api('POST','/api/do',cmd).then(function(v){view=v;draw()}).catch(function(){});
  }
  function forget(){
    key=null;if(store)store.removeItem('zamar.key');
    if(es){es.close();es=null}
    status(false,w('phone.notConnected'));show('pair');$('pin').value='';
  }
  function connect(){
    if(es)es.close();
    es=new EventSource('/api/events?k='+encodeURIComponent(key));
    es.addEventListener('view',function(e){view=JSON.parse(e.data);status(true,w('phone.connected'));if(tab==='pair')show('now');draw()});
    es.addEventListener('words',function(e){W=JSON.parse(e.data);applyWords()});
    es.onerror=function(){
      status(false,w('phone.reconnecting'));
      // A refused key never recovers by itself: check once, then ask for the PIN.
      api('GET','/api/view').catch(function(){});
    };
    show('now');
  }
  function draw(){
    var v=view;if(!v)return;
    $('title').textContent=v.title;
    var s=v.slides[v.index],n=v.slides[v.index+1];
    var tag=$('curTag'),words=$('curWords');
    $('curLabel').textContent=s?s.label+' \u00b7 '+(v.index+1)+' / '+v.slides.length:'';
    if(v.black){tag.textContent=w('phone.isBlack');tag.className='tag grey'}
    else if(v.logo){tag.textContent=w('phone.isLogo');tag.className='tag'}
    else if(!s){tag.textContent=w('phone.nothing');tag.className='tag grey'}
    else if(v.clear){tag.textContent=w('phone.isClear');tag.className='tag grey'}
    else{tag.textContent=w('phone.onScreen');tag.className='tag'}
    words.textContent=s?s.text:'';
    words.style.opacity=(v.black||v.logo||v.clear)?'.45':'1';
    $('current').className='card'+((s||v.logo)&&!v.black?' live':'');
    $('nextCard').hidden=!n;
    if(n){$('nextLabel').textContent=n.label;$('nextWords').textContent=n.text}
    $('prev').disabled=!s||v.index===0;
    $('next').disabled=!s||v.index>=v.slides.length-1;
    $('clear').className='btn'+(v.clear?' on':'');
    $('black').className='btn'+(v.black?' on':'');
    $('logo').className='btn'+(v.logo?' on':'');
    $('logo').hidden=!v.hasLogo;
    $('mediaRow').hidden=!v.playing;
    $('pause').textContent=v.paused?w('phone.play'):w('phone.pause');
    var box=$('slides');box.textContent='';
    v.slides.forEach(function(sl,i){
      var b=el('button','item'+(i===v.index?' live':''));
      b.appendChild(el('span','small',sl.label));
      b.appendChild(el('span',null,sl.text.split('\\n')[0]));
      b.onclick=function(){send({do:'go',index:i})};
      box.appendChild(b);
    });
    $('listName').textContent=v.listName;
    var items=$('items');items.textContent='';
    $('listEmpty').hidden=v.list.length>0;
    v.list.forEach(function(it){
      var b=el('button','item'+(it.id===v.serviceItemId?' live':''));
      b.appendChild(el('span',null,it.title));
      b.appendChild(el('span','small',w('phone.kind.'+it.kind)));
      b.onclick=function(){send({do:'showItem',id:it.id});show('now')};
      items.appendChild(b);
    });
  }
  function find(){
    var q=$('q').value.trim(),box=$('results');
    if(!q){box.textContent='';$('findNote').textContent=w('phone.findHint');return}
    api('GET','/api/find?q='+encodeURIComponent(q)).then(function(r){
      if($('q').value.trim()!==q)return;
      box.textContent='';
      $('findNote').textContent=r.songs.length||r.verses.length?w('phone.findTap'):w('phone.findNone');
      r.verses.forEach(function(v){
        var b=el('button','item');b.appendChild(el('span',null,v.label));b.appendChild(el('span','small',v.text));
        b.onclick=function(){send({do:'showVerse',pick:v.pick});show('now')};box.appendChild(b);
      });
      r.songs.forEach(function(s){
        var b=el('button','item');b.appendChild(el('span',null,s.title));b.appendChild(el('span','small',s.line));
        b.onclick=function(){send({do:'showSong',id:s.id});show('now')};box.appendChild(b);
      });
    }).catch(function(){});
  }
  function pair(){
    var pin=$('pin').value.replace(/\\D/g,'');
    if(pin.length<6){$('pinError').textContent=w('phone.pinShort');return}
    api('POST','/api/pair',{pin:pin}).then(function(r){
      key=r.key;if(store)store.setItem('zamar.key',key);$('pinError').textContent='';connect();
    }).catch(function(e){$('pinError').textContent=e.status===429?w('phone.pinWait'):e.status===401?w('phone.pinWrong'):w('phone.noAnswer')});
  }
  $('pinGo').onclick=pair;
  $('pin').onkeydown=function(e){if(e.key==='Enter')pair()};
  $('prev').onclick=function(){send({do:'prev'})};
  $('next').onclick=function(){send({do:'next'})};
  $('clear').onclick=function(){send({do:'clear',on:!view.clear})};
  $('black').onclick=function(){send({do:'black',on:!view.black})};
  $('logo').onclick=function(){send({do:'logo',on:!view.logo})};
  $('pause').onclick=function(){send({do:'pause',on:!view.paused})};
  $('restart').onclick=function(){send({do:'restart'})};
  $('q').oninput=function(){clearTimeout(findTimer);findTimer=setTimeout(find,250)};
  var tabs=document.querySelectorAll('nav button');
  for(var i=0;i<tabs.length;i++)tabs[i].onclick=function(){show(this.getAttribute('data-tab'))};
  // The QR code carries the pass key after the # sign, which browsers never send over the network.
  var m=location.hash.match(/k=([\\w-]+)/);
  if(m){key=m[1];if(store)store.setItem('zamar.key',key);history.replaceState(null,'',location.pathname)}
  else if(store)key=store.getItem('zamar.key');
  fetch('/api/words',{cache:'no-store'}).then(function(r){return r.json()}).then(function(j){W=j;applyWords()}).catch(function(){}).then(function(){
    if(key)connect();else{status(false,w('phone.notConnected'));show('pair')}
  });
})();
`

export function remotePage(nonce: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#101217">
<title>Zamar</title>
<style nonce="${nonce}">${CSS}</style>
</head>
<body>${BODY}<script nonce="${nonce}">${JS}</script>
</body>
</html>`
}
