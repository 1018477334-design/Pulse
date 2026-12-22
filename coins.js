'use strict';
(() => {
  const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
  const names=['桂冠金币','猫头鹰银币','双树金币','神庙银币','飞马银币','狮牛金币','海龟银币'];
  const toneNow=()=>Number(document.documentElement.dataset.theme==='dark');
  let tone=toneNow(),from=tone,to=tone,changeAt=-1000;
  let state=window.pulseScene(),ready=false,request=0,last=0,carry=0;
  const frameTime=1/120;
  function schedule(){
    if(ready&&!request&&!state.hidden)request=requestAnimationFrame(render);
  }
  class Stage {
    constructor(selector,mini=false){
      this.host=document.querySelector(selector);this.mini=mini;
      this.world=new PulseMotion.World(PulseMint,mini);this.buttons=[];
      this.active=false;
      const observer=new ResizeObserver(()=>this.update());
      observer.observe(this.host);
    }
    update(){
      if(!ready)return;
      const w=this.host.clientWidth,h=this.host.clientHeight;
      const on=!!w&&!!h&&(this.mini?state.view!=='overview':state.view==='overview'||w>690);
      this.host.classList.toggle('still',state.paused);
      this.host.toggleAttribute('inert',!on);
      if(!on){this.active=false;this.cancel();return;}
      const key=[w,h,state.view,state.view==='desktop'?state.size:''].join('-');
      if(!this.active||key!==this.key){
        this.active=true;this.key=key;
        this.cancel();
        this.surface??=PulseMint.mount(this.host,schedule,this.mini);
        this.world.resize(w,h,state.view,state.size);
        this.surface.resize(w,h,this.mini);
        const ids=new Set(this.world.coins.map(c=>c.id));
        for(const [id,button] of this.buttons.entries()){
          if(button&&!ids.has(id)){button.remove();this.buttons[id]=null;}
        }
        this.host.setAttribute('aria-label',this.mini?'组件古币':state.view==='overview'?'七枚悬浮古币':'悬浮古币');
        for(const coin of this.world.coins){
          const hit=this.buttons[coin.id]??=this.bind(coin);
          hit.style.width=hit.style.height=2*coin.r+'px';
        }
        schedule();
      }
    }
    cancel(){
      for(const c of this.world.coins){
        if(c.grip){
          const pid=c.grip.pid;
          c.grip=null;c.vx=c.vy=0;
          const b=this.buttons[c.id];
          if(b?.hasPointerCapture(pid))b.releasePointerCapture(pid);
        }
        c.over=false;
      }
      this.host.classList.remove('held');
    }
    point(e){
      const rect=this.host.getBoundingClientRect();
      return {x:(e.clientX-rect.left)*this.world.w/rect.width,y:(e.clientY-rect.top)*this.world.h/rect.height};
    }
    bind(c){
      const hit=document.createElement('button');
      hit.className='coin-hit';hit.setAttribute('aria-label','翻转'+names[c.id]);
      hit.type='button';this.host.append(hit);
      const hover=(p)=>{
        c.aimX=clamp((p.x-c.x)/c.r,-1,1);c.aimY=clamp((p.y-c.y)/c.r,-1,1);
      };
      hit.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')c.over=true;});
      hit.addEventListener('pointerleave',()=>{c.over=false;});
      hit.addEventListener('pointerdown',e=>{
        if(e.button!==0||c.grip)return;
        const p=this.point(e);
        hit.setPointerCapture(e.pointerId);
        hover(p);
        c.grip={pid:e.pointerId,x:c.x,y:c.y,dx:c.x-p.x,dy:c.y-p.y,
          start:p,last:p,stamp:e.timeStamp,vx:0,vy:0,drag:false};
        this.host.classList.add('held');
      });
      hit.addEventListener('pointermove',e=>{
        const p=this.point(e);hover(p);
        const g=c.grip;
        if(!g||g.pid!==e.pointerId)return;
        const dt=Math.max((e.timeStamp-g.stamp)/1000,.004);
        if(Math.hypot(p.x-g.start.x,p.y-g.start.y)>4)g.drag=true;
        const k=1-Math.exp(-dt*33);
        g.vx+=((p.x-g.last.x)/dt-g.vx)*k;g.vy+=((p.y-g.last.y)/dt-g.vy)*k;
        g.last=p;g.stamp=e.timeStamp;
        if(!state.paused&&g.drag){g.x=p.x+g.dx;g.y=p.y+g.dy;}
      });
      const release=e=>{
        const g=c.grip;
        if(g?.pid!==e.pointerId)return;
        c.grip=null;c.vx=c.vy=0;
        if(!this.world.coins.some(v=>v.grip))this.host.classList.remove('held');
        if(e.type!=='pointerup')return;
        const sign=c.aimX<0?-1:1;
        if(!g.drag){
          this.world.flip(c,sign,state.paused||state.reduced);
        }else if(!state.paused){
          const fade=Math.exp(-Math.max(0,e.timeStamp-g.stamp-26)*.021);
          const speed=Math.hypot(g.vx,g.vy)||1;
          const scale=Math.min(1,Math.min(1670,this.world.w*2.05)/speed)*fade;
          c.vx=g.vx*scale;c.vy=g.vy*scale;
          c.spin=clamp((g.dx*c.vy-g.dy*c.vx)/(c.r*c.r)*.72,-7,7);
          c.turnRate+=clamp(c.vx*.003,-3.8,3.8);
          if(Math.abs(c.vx)>Math.max(220,c.r*4.5))this.world.flip(c,Math.sign(c.vx));
        }
        schedule();
      };
      for(const event of ['pointerup','pointercancel','lostpointercapture'])hit.addEventListener(event,release);
      hit.addEventListener('click',e=>{
        if(e.detail===0){this.world.flip(c,1,state.paused||state.reduced);schedule();}
      });
      return hit;
    }
    draw(){
      if(!this.active)return;
      for(const c of this.world.coins){
        const hit=this.buttons[c.id],m=c.orientation;
        const width=Math.max(Math.min(1,14/c.r),Math.abs(m[8])+c.half*Math.hypot(m[6],m[7]));
        hit.style.transform=`translate3d(${(c.x-c.r).toFixed(2)}px,${(c.y-c.r).toFixed(2)}px,0) rotate(${Math.atan2(-m[7],m[6]).toFixed(4)}rad) scaleX(${width.toFixed(3)})`;
      }
      this.surface.draw(this.world.coins,tone);
    }
  }
  const gallery=new Stage('#gallery'),portrait=new Stage('#portrait',true);
  const planes=[gallery,portrait];
  function render(time){
    request=0;
    if(state.hidden)return;
    const elapsed=last?clamp((time-last)/1000,0,.065):0;
    last=time;
    if(!state.paused){
      carry+=elapsed;
      while(carry>=frameTime){
        for(const plane of planes)if(plane.active)plane.world.step(frameTime);
        carry-=frameTime;
      }
    }
    const t=clamp((time-changeAt)/(state.reduced?120:360),0,1);
    tone=from+(to-from)*t*t*(3-2*t);
    for(const plane of planes)plane.draw();
    if(t<1||!state.paused)schedule();
  }
  document.getElementById('stage').addEventListener('pointerdown',e=>{
    if(!gallery.active||state.paused||state.reduced||e.button!==0||e.target.closest('a,button,.glass'))return;
    const p=gallery.point(e);gallery.world.wave(p.x,p.y);
  },{passive:true});
  window.addEventListener('tonechange',()=>{
    from=tone;to=toneNow();changeAt=performance.now();schedule();
  });
  window.addEventListener('scenechange',e=>{
    state=e.detail;
    last=0;carry=0;
    for(const plane of planes){
      if(state.hidden||state.paused)plane.cancel();
      plane.update();
    }
    if(state.hidden){cancelAnimationFrame(request);request=0;}
    else schedule();
  });
  PulseMint.ready.then(()=>{
    ready=true;
    for(const plane of planes)plane.update();
    schedule();
  }).catch(error=>{console.warn('Coin artwork unavailable',error.message);});
})();
