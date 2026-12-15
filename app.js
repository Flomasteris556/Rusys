(function(){
  // Darbuotojų kodas. Svarbu: statiniame puslapyje jį mato bet kas, žiūrintis į kodą,
  // todėl tai tik apsauga nuo atsitiktinio atidarymo, o ne tikra apsauga.
  var STAFF_CODE='keisti-kodas';

  var $=function(i){return document.getElementById(i)};
  var visits=[],nextId=1,staffIn=false,touched=false,t;
  var nameEl=$('name'),timeEl=$('time'),msgEl=$('msg'),codeEl=$('code'),gmsg=$('gmsg'),listEl=$('list');

  function pad(n){return String(n).padStart(2,'0')}
  function now(){var d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes())}
  function say(text,cls){msgEl.textContent=text;msgEl.className='msg '+cls;clearTimeout(t);t=setTimeout(function(){msgEl.className='msg'},6000)}

  /* ---------- puslapių rodymas ---------- */
  function route(){
    var staff=location.hash==='#darbuotojai';
    $('regView').hidden=staff;
    $('gateView').hidden=!staff||staffIn;
    $('staffView').hidden=!staff||!staffIn;
    if(staff&&staffIn)render();
    if(staff&&!staffIn)codeEl.focus();
  }
  window.addEventListener('hashchange',route);

  /* ---------- registracija ---------- */
  timeEl.value=now();
  timeEl.addEventListener('input',function(){touched=true});
  setInterval(function(){if(!touched)timeEl.value=now()},20000);
  $('send').addEventListener('click',function(){
    var name=nameEl.value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim(),time=timeEl.value;
    if(!name){say('Prašome įrašyti vardą.','err');nameEl.focus();return}
    if(name.length>60){say('Vardas per ilgas.','err');return}
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)){say('Prašome nurodyti laiką.','err');return}
    visits.push({id:nextId++,name:name,time:time});
    say('Ačiū, '+name+'! Užregistruota '+time+'.','ok');
    nameEl.value='';touched=false;timeEl.value=now();nameEl.focus();
  });
  nameEl.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();$('send').click()}});

  /* ---------- darbuotojai ---------- */
  function render(){
    listEl.textContent='';
    visits.slice().sort(function(a,b){return a.time.localeCompare(b.time)||a.id-b.id}).forEach(function(v){
      var li=document.createElement('li'),tm=document.createElement('time'),n=document.createElement('span'),x=document.createElement('button');
      tm.textContent=v.time;n.textContent=v.name;n.className='nm';
      x.type='button';x.className='del';x.textContent='×';x.setAttribute('aria-label','Ištrinti: '+v.name);
      x.addEventListener('click',function(){
        if(!confirm('Ištrinti įrašą „'+v.name+'“?'))return;
        visits=visits.filter(function(o){return o.id!==v.id});render();
      });
      li.appendChild(tm);li.appendChild(n);li.appendChild(x);listEl.appendChild(li);
    });
    $('empty').hidden=visits.length>0;
    $('count').textContent=visits.length?'('+visits.length+')':'';
  }
  $('login').addEventListener('click',function(){
    if(codeEl.value===STAFF_CODE){staffIn=true;codeEl.value='';gmsg.className='msg';route()}
    else{gmsg.textContent='Neteisingas kodas.';gmsg.className='msg err';codeEl.value=''}
  });
  codeEl.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();$('login').click()}});
  $('logout').addEventListener('click',function(){staffIn=false;location.hash='';route()});

  function cell(v){v=String(v);if(/^[=+\-@\t\r]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'}
  $('csv').addEventListener('click',function(){
    var d=new Date(),date=d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
    var rows=['Data;Laikas;Vardas'].concat(visits.map(function(v){return [date,v.time,cell(v.name)].join(';')}));
    var url=URL.createObjectURL(new Blob(['\ufeff'+rows.join('\r\n')],{type:'text/csv;charset=utf-8'}));
    var a=document.createElement('a');a.href=url;a.download='lankytojai-'+date+'.csv';document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(url)},1000);
  });

  window.addEventListener('beforeunload',function(e){if(visits.length){e.preventDefault();e.returnValue=''}});
  route();
})();
