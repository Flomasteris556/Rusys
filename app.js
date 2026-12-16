(function(){
  // ĮRAŠYKITE savo Cloudflare Worker adresą (be pabaigos pasvirojo brūkšnio):
  var API='https://registracija.alt05050567-a32.workers.dev';

  var $=function(i){return document.getElementById(i)};
  var code='',staffIn=false,touched=false,t;
  var nameEl=$('name'),timeEl=$('time'),msgEl=$('msg'),codeEl=$('code'),gmsg=$('gmsg'),listEl=$('list'),dateEl=$('date'),sendBtn=$('send');

  function pad(n){return String(n).padStart(2,'0')}
  function now(){var d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes())}
  function say(text,cls){msgEl.textContent=text;msgEl.className='msg '+cls;clearTimeout(t);t=setTimeout(function(){msgEl.className='msg'},6000)}
  function api(path,opts){
    opts=opts||{};opts.headers=opts.headers||{};
    if(code)opts.headers['Authorization']='Bearer '+code;
    return fetch(API+path,opts);
  }

  /* ---------- puslapių rodymas ---------- */
  function route(){
    var staff=location.hash==='#darbuotojai';
    $('regView').hidden=staff;
    $('gateView').hidden=!staff||staffIn;
    $('staffView').hidden=!staff||!staffIn;
    if(staff&&staffIn)load();
    if(staff&&!staffIn)codeEl.focus();
  }
  window.addEventListener('hashchange',route);

  /* ---------- registracija ---------- */
  timeEl.value=now();
  timeEl.addEventListener('input',function(){touched=true});
  setInterval(function(){if(!touched)timeEl.value=now()},20000);
  sendBtn.addEventListener('click',function(){
    var name=nameEl.value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim(),time=timeEl.value;
    if(!name){say('Prašome įrašyti vardą.','err');nameEl.focus();return}
    if(name.length>60){say('Vardas per ilgas.','err');return}
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)){say('Prašome nurodyti laiką.','err');return}
    sendBtn.disabled=true;
    api('/visit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:name,time:time})})
      .then(function(r){
        if(!r.ok)throw 0;
        say('Ačiū, '+name+'! Užregistruota '+time+'.','ok');
        nameEl.value='';touched=false;timeEl.value=now();nameEl.focus();
      })
      .catch(function(){say('Nepavyko išsaugoti. Bandykite dar kartą.','err')})
      .then(function(){sendBtn.disabled=false});
  });
  nameEl.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();sendBtn.click()}});

  /* ---------- darbuotojai ---------- */
  function render(d){
    listEl.textContent='';
    d.visits.forEach(function(v){
      var li=document.createElement('li'),tm=document.createElement('time'),n=document.createElement('span'),x=document.createElement('button');
      tm.textContent=v.time;n.textContent=v.name;n.className='nm';
      x.type='button';x.className='del';x.textContent='×';x.setAttribute('aria-label','Ištrinti: '+v.name);
      x.addEventListener('click',function(){
        if(!confirm('Ištrinti įrašą „'+v.name+'“?'))return;
        api('/delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:v.id})}).then(load);
      });
      li.appendChild(tm);li.appendChild(n);li.appendChild(x);listEl.appendChild(li);
    });
    $('empty').hidden=d.visits.length>0;
    $('count').textContent=d.visits.length?'('+d.visits.length+')':'';
  }
  // grąžina Promise<bool>: ar kodas tinka
  function load(){
    return api('/visits'+(dateEl.value?'?date='+encodeURIComponent(dateEl.value):'')).then(function(r){
      if(r.status===401)return false;
      if(!r.ok)throw 0;
      return r.json().then(function(d){dateEl.value=d.date;render(d);return true});
    });
  }
  dateEl.addEventListener('change',load);
  $('login').addEventListener('click',function(){
    code=codeEl.value;
    load().then(function(ok){
      if(ok){staffIn=true;codeEl.value='';gmsg.className='msg';route()}
      else{code='';gmsg.textContent='Neteisingas kodas.';gmsg.className='msg err';codeEl.value=''}
    }).catch(function(){code='';gmsg.textContent='Nepavyko prisijungti prie serverio.';gmsg.className='msg err'});
  });
  codeEl.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();$('login').click()}});
  $('logout').addEventListener('click',function(){code='';staffIn=false;listEl.textContent='';location.hash='';route()});

  $('csv').addEventListener('click',function(){
    api('/export').then(function(r){if(!r.ok)throw 0;return r.blob()}).then(function(b){
      var url=URL.createObjectURL(b),a=document.createElement('a');
      a.href=url;a.download='lankytojai.csv';document.body.appendChild(a);a.click();a.remove();
      setTimeout(function(){URL.revokeObjectURL(url)},1000);
    }).catch(function(){alert('Nepavyko atsisiųsti.')});
  });
  route();
})();
