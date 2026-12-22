'use strict';
(() => {
  const $ = (q, parent=document) => parent.querySelector(q);
  const $$ = (q, parent=document) => Array.from(parent.querySelectorAll(q));
  const html = document.documentElement;
  const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
  const clamp = (x,a,b) => Math.max(a,Math.min(x,b));
  const glass = $('#detail');
  const body = $('#detailBody');
  const reduced = PulseTheme.reduced;
  const stage = $('#stage');
  let view='overview', size='medium';
  let paused = PulseTheme.read('paused') === 'true' || reduced.matches;
  let samplesPaused=false;
  let tick = 915, range = '1', sort = 'cpu', selected = null, hover = null;
  let themeTimer, noticeTimer;
  const titles = ['CPU 使用率','GPU 使用率','内存用量','磁盘读取','网络下载','电池电量'];
  const names = ['CPU','GPU','内存','磁盘读取','网络下载','电池'];
  const symbols = ['cpu','gpu','ram','disk','net','power'];
  const unit = ['%','%','GB','MB/s','MB/s','%'];
  const actions = new Map();

  // A segmented glass control follows the pointer and commits only on release.
  function segmented(el, initial, change) {
    const items = $$('button',el);
    let chosen = Math.max(0,items.findIndex(item => item.dataset.value===initial));
    let pointer=null, prevent=false;
    function place(pos) {
      el.style.setProperty('--selected',pos);
      items.forEach((item,i)=>item.setAttribute('aria-pressed',String(i===Math.round(pos))));
    }
    function commit(i) {
      place(i);
      if (chosen!==i) { chosen=i; change(items[i].dataset.value); }
    }
    function where(e) {
      const rect=el.getBoundingClientRect();
      return clamp((e.clientX-rect.left-5)/(rect.width-10)*items.length-.5,0,items.length-1);
    }
    el.style.setProperty('--n',items.length);
    place(chosen);
    el.addEventListener('pointerdown',e=>{
      if(e.button!==0 || pointer || !e.isPrimary) return;
      prevent=false;
      pointer={id:e.pointerId,x:e.clientX,offset:0,held:false};
      if (Math.abs(where(e)-chosen)<.5) pointer.offset=where(e)-chosen;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove',e=>{
      if(pointer?.id!==e.pointerId) return;
      if(!pointer.held && Math.abs(e.clientX-pointer.x)<3) return;
      pointer.held=true;
      el.classList.add('dragging');
      place(clamp(where(e)-pointer.offset,0,items.length-1));
    });
    function release(e) {
      if(pointer?.id!==e.pointerId) return;
      const moved=pointer.held, offset=pointer.offset, rect=el.getBoundingClientRect();
      el.classList.remove('dragging');
      pointer=null;
      if(e.type!=='pointerup' || e.clientY<rect.top-30 || e.clientY>rect.bottom+30) {place(chosen);return;}
      prevent=true;
      commit(clamp(Math.round(where(e)-(moved?offset:0)),0,items.length-1));
    }
    ['pointerup','pointercancel','lostpointercapture'].forEach(event=>el.addEventListener(event,release));
    el.addEventListener('click',event=>{
      if(event.detail && prevent) {prevent=false;return;}
      const i=items.indexOf(event.target.closest('button'));
      if(i>=0) commit(i);
    });
    el.addEventListener('keydown',e=>{
      let i=items.indexOf(e.target);
      if(i<0) return;
      if(e.key==='ArrowLeft') i--;
      else if(e.key==='ArrowRight') i++;
      else if(e.key==='Home') i=0;
      else if(e.key==='End') i=items.length-1;
      else return;
      e.preventDefault();
      i=clamp(i,0,items.length-1);
      items[i].focus({preventScroll:true});
      commit(i);
    });
    return val => {const i=items.findIndex(b=>b.dataset.value===val);if (i>=0) commit(i);};
  }
  const themes = $('#themes'), themeBtn=$('#themeButton');
  function showThemes(show) {
    themes.hidden=!show;themeBtn.setAttribute('aria-expanded',String(show));
  }
  function updateThemeIcon(){
    themeBtn.innerHTML=icon(html.dataset.theme==='dark'?'sun':'moon');
  }
  window.addEventListener('tonechange',()=>{
    html.classList.add('tone-shift');
    clearTimeout(themeTimer);
    themeTimer=setTimeout(()=>html.classList.remove('tone-shift'),410);
    updateThemeIcon();
  });
  updateThemeIcon();
  themeBtn.addEventListener('click',()=>showThemes(themes.hidden));
  segmented(themes,PulseTheme.mode,mode=>PulseTheme.set(mode));
  document.addEventListener('pointerdown',e=>{
    if(!themes.hidden && !themes.contains(e.target) && !themeBtn.contains(e.target)) showThemes(false);
  },true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!themes.hidden){showThemes(false);themeBtn.focus();}
    else if(e.key==='Escape'&&!glass.open && view!=='overview')setView('overview');
  });
  document.addEventListener('focusin',e=>{
    if(!themes.hidden && !themes.contains(e.target) && !themeBtn.contains(e.target)) showThemes(false);
  });

  const portrait = $('#portrait');
  function scene() {
    return {view,size,paused,reduced:reduced.matches,hidden:glass.open || document.hidden};
  }
  function notify(){window.dispatchEvent(new CustomEvent('scenechange',{detail:scene()}));}
  window.pulseScene = scene;
  function motion(stop,user=false){
    paused=stop;
    if(user) PulseTheme.save('paused',String(paused));
    const btn=$('#motion');
    btn.innerHTML=icon(paused?'play':'pause');
    btn.title=paused?'播放古币动画':'暂停古币动画';
    btn.setAttribute('aria-label',btn.title);
    notify();
  }
  $('#motion').addEventListener('click',()=>motion(!paused,true));
  reduced.addEventListener('change',()=>motion(reduced.matches||PulseTheme.read('paused')==='true'));
  motion(paused);
  const setView=segmented($('#views'),view,value=>{
    view=html.dataset.view=value;
    $('#intro').hidden=view!=='overview';
    $('#miniMenu').hidden=view!=='menu';
    $('#widget').hidden=view!=='desktop';
    const slot=$(view==='menu'?'#miniMenu .portrait-slot':'#widget .portrait-slot');
    if(view==='overview') document.body.append(portrait);else slot.append(portrait);
    if (stage.getBoundingClientRect().top < 0) window.scrollTo({top:0,behavior:'instant'});
    samples();
    notify();
  });
  $$('[data-open-view]').forEach(el=>el.addEventListener('click',()=>setView(el.dataset.openView)));
  segmented($('#sizes'),size,value=>{
    size=value;$('#card').classList.toggle('small',size==='small');notify();
  });
  document.addEventListener('visibilitychange',notify);

  // All numbers are generated examples. No device information leaves the page.
  const noise=(n)=>{const x=Math.sin(n*181.1+99.1)*10428.71;return x-Math.floor(x);};
  function reading(id,t){
    const r=noise(16*t+id*3),u=noise(11*t+id);
    switch(id){
      case 0:return clamp(8.6+3.1*Math.sin(t*.21)+6*r+Math.pow(u,6)*32,1,100);
      case 1:return 19+6*Math.sin(t*.29)+r*6+Math.pow(u,4)*25;
      case 2:return 11.7+1.7*Math.sin(t/80)+.3*Math.cos(t*.89)+.14*r;
      case 3:return .7+2.4*r+Math.pow(u,3)*17;
      case 4:return .4+3.6*r+Math.pow(u,5)*7;
      case 5:return clamp(87-Math.floor((t-915)/180),0,100);
    }
  }
  const value=(i,n)=>Number(n).toFixed(i===1||i===5?0:1);
  function number(i,n) {return `${value(i,n)}<small>${unit[i]}</small>`;}
  const line=(data,min,max)=>data.map((v,i)=>(i?'L':'M')+(i/(data.length-1)*100).toFixed(2)+' '+(97-94*clamp((v-min)/(max-min),0,1)).toFixed(2)).join(' ');
  const label=(i)=>`<span class="label">${icon(symbols[i])}${names[i]}</span>`;
  function createCards(){
    for(let i=0;i<6;i++){
      const inside=label(i)+`<strong data-reading="${i}"></strong><svg data-spark="${i}" class="spark" aria-hidden="true"></svg>`;
      for(const [target,cls] of [['#metrics','reading'],['#menuRows','menu-row']]){
        $(target).insertAdjacentHTML('beforeend',`<button class="${cls}" data-metric="${i}" aria-haspopup="dialog" title="${titles[i]}">${inside}</button>`);
      }
    }
    $$('[data-metric]').forEach(el=>{
      const i=Number(el.dataset.metric);
      el.addEventListener('click',()=>showChart(i));
    });
    $$('svg[data-spark]').forEach((svg,id)=>{
      const index=Number(svg.dataset.spark);
      svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('preserveAspectRatio','none');
      if(index===2||index===5){
        svg.innerHTML='<path d="M2 50H98" vector-effect="non-scaling-stroke" stroke="currentColor" stroke-opacity=".22" stroke-width="5"/><path data-fill vector-effect="non-scaling-stroke" stroke="currentColor" stroke-width="5"/>';
      } else {
        svg.innerHTML=`<defs><linearGradient id="spark${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".2"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><path data-area fill="url(#spark${id})"/><path data-line vector-effect="non-scaling-stroke" stroke="currentColor" stroke-width="1.7"/>`;
      }
    });
  }
  function samples(){
    const values=names.map((_,i)=>reading(i,tick));
    $$('[data-reading]').forEach(el=>{
      const i=Number(el.dataset.reading);
      el.innerHTML=number(i,values[i]);
    });
    $$('svg[data-spark]').forEach(svg=>{
      if(svg.closest('[hidden]'))return;
      const i=Number(svg.dataset.spark);
      const bar=$('[data-fill]',svg);
      if(bar){bar.setAttribute('d','M2 50H'+(2+96*values[i]/(i===2?24:100)).toFixed(1));return;}
      const count=svg.closest('#menuRows')?19:38;
      const data=Array.from({length:count},(_,j)=>reading(i,tick-count+j+1));
      const path=line(data,Math.max(0,Math.min(...data)-1),Math.max(...data)*1.06);
      $('[data-line]',svg).setAttribute('d',path);
      $('[data-area]',svg).setAttribute('d',path+' L100 100H0Z');
    });
    if(glass.open&&selected!==null&&hover===null) drawChart();
  }
  function toggleSamples(){
    samplesPaused=!samplesPaused;
    $('#sampleLabel').dataset.frozen=String(samplesPaused);
    $('#sampleLabel span').textContent=samplesPaused?'演示已暂停':'示例数据';
    const btn=$('#miniMenu [data-action=samples]');
    btn.innerHTML=icon(samplesPaused?'play':'pause');
    btn.setAttribute('aria-label',samplesPaused?'继续示例数据':'暂停示例数据');
  }
  createCards();samples();
  setInterval(()=>{if(document.hidden||samplesPaused)return;tick++;samples();},2000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)samples();});

  function openDialog(title,content){
    showThemes(false);
    $('#dialogTitle').textContent=title;
    selected=hover=null;
    body.innerHTML=content;
    if(!glass.open)glass.showModal();
    notify();
  }
  glass.addEventListener('close',()=>{selected=hover=null;body.replaceChildren();notify();});
  $('#close').addEventListener('click',()=>glass.close());
  glass.addEventListener('click',e=>{
    const rect=glass.getBoundingClientRect();
    if(e.target===glass&&(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)) glass.close();
  });

  function showChart(i){
    openDialog(titles[i],`<div class="detail-number"><strong id="chartValue"></strong><span class="caption" id="chartTime">示例数据</span></div>
      <div class="chart-area" tabindex="0" aria-label="${titles[i]}趋势，使用左右键查看数值" role="slider" aria-valuemin="0">
        <svg id="graph" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"></svg><div class="focus" hidden><b></b></div>
      </div>
      <div class="axis"><span></span><span>现在</span></div>
      <div class="switcher glass" role="group" id="range" aria-label="曲线时间范围"><span class="thumb"></span>
        <button data-value="1">1 分钟</button><button data-value="5">5 分钟</button><button data-value="15">15 分钟</button></div>
      <div class="summary"><span id="average"></span><span id="peak"></span></div>`);
    selected=i;
    const chart=$('.chart-area');
    const update=e=>{const box=chart.getBoundingClientRect();hover=clamp((e.clientX-box.left)/box.width,0,1);inspect();};
    const reset=()=>{hover=null;inspect();};
    chart.addEventListener('pointermove',update);
    chart.addEventListener('pointerdown',update);
    chart.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')reset();});
    chart.addEventListener('blur',reset);
    chart.addEventListener('keydown',e=>{
      if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
      e.preventDefault();
      if(e.key.startsWith('Arrow'))hover=clamp((hover??1)+(e.key==='ArrowLeft'?-1:1)/(series.length-1),0,1);
      else hover=e.key==='Home'?0:1;
      inspect();
    });
    segmented($('#range'),range,v=>{range=v; hover=null;drawChart();});
    drawChart();
  }
  let series=[], low=0, high=0;
  function drawChart(){
    const i=selected;
    const n=30*Number(range);
    series=Array.from({length:n+1},(_,j)=>reading(i,tick-n+j));
    const max=Math.max(...series),min=Math.min(...series);
    high=i===5?100:i===2?Math.ceil(max+1):Math.ceil(max*1.14);
    low=i===5?Math.max(0,Math.floor(min-4)):i===2?Math.floor(min-1):0;
    const path=line(series,low,high);
    const average=series.reduce((a,b)=>a+b,0)/series.length;
    $('#graph').innerHTML=`<defs><linearGradient id="shape" x1="0" y1="0" x2="0" y2="1">
      <stop stop-color="currentColor" stop-opacity=".27"/><stop offset="1" stop-color="currentColor" stop-opacity=".012"/></linearGradient></defs>
      <path d="M0 0H100 M0 25H100 M0 50H100 M0 75H100 M0 100H100" stroke="var(--quiet)" stroke-opacity=".25" vector-effect="non-scaling-stroke" stroke-dasharray="3 5" stroke-width=".9"/>
      <path d="${path} L100 100H0Z" fill="url(#shape)"/><path d="${path}" stroke="currentColor" vector-effect="non-scaling-stroke" stroke-width="2"/>`;
    $('.axis span').textContent=range+' 分钟前';
    $('#average').textContent='平均 '+value(i,average)+' '+unit[i];
    $('#peak').textContent='峰值 '+value(i,max)+' '+unit[i];
    inspect();
  }
  function inspect(){
    const i=selected, n=series.length-1;
    const j=Math.round((hover??1)*n), t=(n-j)*2;
    const time=t?(Math.floor(t/60)?Math.floor(t/60)+' 分 ':'')+(t%60?t%60+' 秒':'')+'前':'现在';
    const focus=$('.focus'), chart=$('.chart-area');
    focus.hidden=hover===null;
    focus.style.left=j/n*100+'%';
    $('b',focus).style.top='calc('+(97-94*(series[j]-low)/(high-low))+'% - 5px)';
    $('#chartValue').innerHTML=number(i,series[j]);
    $('#chartTime').textContent=(hover===null?'':time+' · ')+'示例数据';
    chart.setAttribute('aria-valuemax',n);
    chart.setAttribute('aria-valuenow',j);
    chart.setAttribute('aria-valuetext',time+' '+value(i,series[j])+unit[i]);
  }

  function processes(){
    openDialog('进程排行',`<p class="caption">示例数据</p><div id="order" role="group" class="switcher glass" aria-label="排序依据"><span class="thumb"></span>
      <button data-value="cpu">CPU</button><button data-value="ram">内存</button></div><div id="apps"></div>`);
    const apps=[['WindowServer',18.7,571],['Safari',11.4,1190],['Finder',4.2,206],['预览',6.2,753],['音乐',2.9,368],['备忘录',.5,139]];
    const render=()=>{
      const k=sort==='cpu'?1:2;
      $('#apps').innerHTML=apps.sort((a,b)=>b[k]-a[k]).map(([name,cpu,ram])=>
        `<div class="app-row"><span>${name}</span><span ${k===1?'data-high':''}>${cpu.toFixed(1)}%</span><span ${k===2?'data-high':''}>${ram} MB</span></div>`
      ).join('');
    };
    segmented($('#order'),sort,option=>{sort=option;render();});render();
  }
  actions.set('samples',toggleSamples);actions.set('process',processes);
  $$('[data-action]').forEach(el=>el.addEventListener('click',actions.get(el.dataset.action)));
  $('#details').addEventListener('click',()=>{
    openDialog('安装说明',`<div class="versions"><img src="./icon.png" alt=""><div><b>Pulse 2.6</b>
      <span class="caption">Apple 芯片 · macOS 14 及以上</span></div></div>
      <p>打开 Pulse.dmg，把左侧的 Pulse 拖入右侧的「应用程序」，再从「应用程序」启动。</p>
      <p>当前版本仅有本地签名，未经 Apple 公证。macOS 可能会阻止首次打开。</p>
      <p>网页使用示例数据。安装后，监测数据留在 Mac 上。</p>
      <a class="glass download" href="./Pulse.dmg" download="Pulse.dmg">${icon('apple')}下载 Pulse · 5.49 MB</a>`);
  });
  // Keep the disk image as a normal same-origin link, including offline.
  // Embedded browsers sometimes pass downloads through to a separate browser.
  const notice=$('#notice'),copy=$('#copyDownload'),linkText=$('#notice input');
  const message=$('#notice span');
  const expireNotice=ms=>{
    clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>{if(!notice.matches(':focus-within'))notice.hidden=true;},ms);
  };
  document.addEventListener('click',e=>{
    if(!e.target.closest('a[download]')){
      if(!notice.contains(e.target))notice.hidden=true;
      return;
    }
    if(glass.open)glass.close();
    const remote=location.protocol==='https:'||location.protocol==='http:';
    linkText.hidden=true;
    copy.hidden=!remote;
    message.textContent='打开磁盘映像，将 Pulse 拖入「应用程序」';
    notice.hidden=false;expireNotice(remote?7200:3800);
  });
  copy.addEventListener('click',async()=>{
    const address=$('#download').href;
    try{
      await navigator.clipboard.writeText(address);
      message.textContent='已复制，可在 Safari 打开';
      copy.hidden=true;expireNotice(3400);
    }catch{
      message.textContent='下载地址';
      copy.hidden=true;linkText.hidden=false;linkText.value=address;
      linkText.focus();linkText.select();
    }
  });
  notice.addEventListener('focusout',()=>expireNotice(3600));
  document.addEventListener('keydown',e=>{if(e.key==='Escape')notice.hidden=true;});
  const shine=$('#shine'), waves=$('#waves');
  let fade;
  document.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||reduced.matches)return;
    const el=e.target.closest('.glass, .reading');
    if(el){
      const rect=el.getBoundingClientRect();
      el.style.setProperty('--mx',e.clientX-rect.left+'px');
      el.style.setProperty('--my',e.clientY-rect.top+'px');
    }
    if(paused||glass.open)return;
    shine.style.setProperty('--x',e.pageX+'px');shine.style.setProperty('--y',e.pageY+'px');
    shine.classList.add('lit');
    clearTimeout(fade);fade=setTimeout(()=>shine.classList.remove('lit'),520);
  },{passive:true});
  stage.addEventListener('pointerdown',e=>{
    if(paused||reduced.matches||e.target.closest('button,a,.glass')||e.button!==0)return;
    const wave=document.createElement('span');
    wave.style.setProperty('--x',e.pageX+'px');wave.style.setProperty('--y',e.pageY+'px');
    wave.className='wave';waves.append(wave);
    wave.addEventListener('animationend',()=>wave.remove(),{once:true});
  },{passive:true});
})();
