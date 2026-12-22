'use strict';
// Simulation uses CSS pixels, seconds and radians. Projection is orthographic.
const PulseMotion=(()=>{
  const PI=Math.PI,TAU=2*PI;
  const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
  const drift=[[-.25,.18,.18],[.36,-.17,-.13],[-.48,.22,.31],[.33,.19,.14],[-.29,-.29,-.23],[-.33,-.19,.24],[.53,.18,-.12]];
  // Each row holds a distinct specimen, not a left/right mirror pair.
  const wide=[
    [.176,.352,136],[.837,.496,121],[.702,.806,83],
    [.743,.155,68],[.285,.785,95],[.925,.162,66],[.07,.756,71]
  ];
  const tablet=[
    [.154,.338,129],[.847,.547,114],[.755,.828,76],
    [.778,.147,70],[.229,.815,93],[.908,.168,64],[.084,.683,70]
  ];
  const narrow=[
    [.159,.142,.127],[.776,.874,.115],[.865,.163,.102],
    [.083,.578,.066],[.536,.105,.079],[.213,.848,.102],[.919,.415,.066]
  ];
  function layout(w,h,mini,view,count){
    if(mini){
      if(count===1)return [[.5*w,.5*h,Math.min(w,h)*.465]];
      const r=Math.min(h/2.26,w/3.69);
      return [[.292*w,.57*h,r],[.777*w,.346*h,r*.721]];
    }
    // The smaller pair takes the place of the two matching large coins.
    // Keep the other five on the flanks of the live menu / widget.
    if(view!=='overview' && w>690){
      const small=count===6,zone=w*.5-(small?105:184);
      const f=Math.min(zone/381,h/615,1.65);
      const flank=[
        [0,0,0],[-.38,.80,85],[-(small?.265:.366),small?.192:.738,106],
        [-(small?.707:.609),small?.487:.294,117],[.352,.405,123],
        [.705,.738,88],[.728,.17,68]
      ];
      return flank.map(([x,y,r])=>{
        const radius=r*f;
        const lateral=clamp(Math.abs(x)*zone,radius+15,zone-radius-15);
        return [x<0?w-lateral:lateral,y*h,radius];
      });
    }
    const phone=w<=690;
    return (phone?narrow:w<990?tablet:wide).map(([x,y,r],i)=>{
      if(phone){
        const tall=clamp((h/w-1.32)/.72,0,1);
        const scale=Math.min(w,h*.856)*(1+tall*(i===3||i===6?.11:.234));
        const extra=clamp((h-455)*.07,0,65);
        if(i===0)x+=tall*.045-.038*clamp((w-360)/105,0,1);
        if(i===2)x-=tall*.03;
        const factor=(i===3||i===6)?1:1+clamp((w-490)/400,0,.115);
        const radius=r*scale*factor;
        // Keep the top arc clear of the logo in short, broad mobile windows.
        const yHome=h*y+(y<.2?extra:y>.8?-extra:0);
        return [clamp(x*w,radius+10,w-radius-10),clamp(yHome,radius+10,h-radius-10),radius];
      }
      const factor=Math.min(w/1350,h/586,1.7);
      if(h>1.1*w && (i===0 || i===1)) y-=.03;
      return [x*w,y*h,r*factor];
    });
  }
  function rotation(out,yaw,pitch,roll){
    const cy=Math.cos(yaw),sy=Math.sin(yaw),sx=Math.sin(pitch),cx=Math.cos(pitch),cz=Math.cos(roll),sz=Math.sin(roll);
    out[0]=cz*cy-sz*sx*sy;out[1]=sz*cy+cz*sx*sy;out[2]=-cx*sy;
    out[3]=-sz*cx;out[4]=cz*cx;out[5]=sx;
    out[6]=cz*sy+sz*sx*cy;out[7]=sz*sy-cz*sx*cy;out[8]=cx*cy;
  }
  function project(c){
    rotation(c.orientation,c.yaw,c.pitch,c.roll);
    const m=c.orientation;
    const dx=c.half*m[6],dy=-c.half*m[7];
    let minX=1,minY=1,maxX=-1,maxY=-1;
    for(let j=0;j<c.ring.length;j++){
      const u=c.ring[j];
      const x=u.x*m[0]+u.y*m[3],y=-u.x*m[1]-u.y*m[4];
      const f=c.points[j*2],b=c.points[j*2+1];
      f.x=(x+dx)*c.r;f.y=(y+dy)*c.r;b.x=(x-dx)*c.r;b.y=(y-dy)*c.r;
      minX=Math.min(minX,b.x,f.x);minY=Math.min(minY,b.y,f.y);
      maxX=Math.max(maxX,b.x,f.x);maxY=Math.max(maxY,b.y,f.y);
    }
    c.left=minX;c.right=maxX;c.top=minY;c.bottom=maxY;c.hull=null;
  }
  const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  function hull(c){
    if(c.hull)return c.hull;
    const p=c.points.slice().sort((a,b)=>a.x-b.x||a.y-b.y),out=[];
    for(const v of p){
      while(out.length>1&&cross(out[out.length-2],out[out.length-1],v)<=0)out.pop();
      out.push(v);
    }
    const end=out.length;
    for(let j=p.length-2;j>=0;j--){
      while(out.length>end&&cross(out[out.length-2],out[out.length-1],p[j])<=0)out.pop();
      out.push(p[j]);
    }
    out.pop();c.hull=out;return out;
  }
  // A separating axis and the two support points determine the normal and
  // lever arms. This lets a narrow edge pass an object a full face cannot.
  function contact(a,b){
    const dx=b.x-a.x,dy=b.y-a.y;
    if(dx>a.right-b.left || -dx>b.right-a.left || dy>a.bottom-b.top || -dy>b.bottom-a.top)return;
    const A=hull(a),B=hull(b);
    let depth=Infinity,nx,ny,pa,pb;
    for(const outline of [A,B]){
      let last=outline[outline.length-1];
      for(const p of outline){
        let x=p.y-last.y,y=last.x-p.x;
        last=p;
        const mag=Math.sqrt(x*x+y*y);
        if(mag<1e-7)continue;
        x/=mag;y/=mag;
        if(dx*x+dy*y<0){x=-x;y=-y;}
        let lo=Infinity,hi=-Infinity,vA,vB;
        for(const point of A){const s=point.x*x+point.y*y;if(s>hi){hi=s;vA=point;}}
        for(const point of B){const s=point.x*x+point.y*y;if(s<lo){lo=s;vB=point;}}
        const overlap=hi-lo-dx*x-dy*y;
        if(overlap<=0)return;
        if(overlap<depth){depth=overlap;nx=x;ny=y;pa=vA;pb=vB;}
      }
    }
    if(!isFinite(depth))return;
    const ax=(pa.x+dx+pb.x)*.5,ay=(pa.y+dy+pb.y)*.5;
    return {nx,ny,depth,ax,ay,bx:ax-dx,by:ay-dy};
  }
  function collide(a,b) {
    const hit=contact(a,b);
    if(!hit)return;
    const {nx,ny,ax,ay,bx,by,depth}=hit;
    const ma=a.grip?0:a.invMass,mb=b.grip?0:b.invMass;
    const ia=a.grip?0:a.invInertia,ib=b.grip?0:b.invInertia;
    if(ma+mb===0)return;
    const push=Math.max(0,depth-.15)*.88/(ma+mb);
    a.x-=nx*ma*push;a.y-=ny*ma*push;b.x+=nx*mb*push;b.y+=ny*mb*push;
    // Positive roll uses y-up convention, positive velocity uses screen y.
    const vx=b.vx+b.spin*by-a.vx-a.spin*ay,vy=b.vy-b.spin*bx-a.vy+a.spin*ax;
    const approach=vx*nx+vy*ny;
    if(approach>=0)return;
    const rnA=ax*ny-ay*nx,rnB=bx*ny-by*nx;
    const rtA=ax*nx+ay*ny,rtB=bx*nx+by*ny;
    const impulse=-(1+.73)*approach/(ma+mb+rnA*rnA*ia+rnB*rnB*ib);
    const friction=clamp((vx*ny-vy*nx)/(ma+mb+rtA*rtA*ia+rtB*rtB*ib),-.19*impulse,.19*impulse);
    const jx=impulse*nx-friction*ny,jy=impulse*ny+friction*nx;
    a.vx-=jx*ma;a.vy-=jy*ma;b.vx+=jx*mb;b.vy+=jy*mb;
    a.spin+=(ax*jy-ay*jx)*ia;b.spin-=(bx*jy-by*jx)*ib;
    if(!a.grip)a.turnRate-=clamp(jx*ma*.003,-3,3);
    if(!b.grip)b.turnRate+=clamp(jx*mb*.003,-3,3);
  }
  function bounds(c,w,h){
    const lowX=-c.left+1,lowY=-c.top+1,highX=w-c.right-1,highY=h-c.bottom-1;
    if(c.x<lowX){c.x=lowX;if(!c.grip && c.vx<0){c.vx*=-.73;c.spin-=c.vy/c.r*.12;}}
    if(c.x>highX){c.x=highX;if(!c.grip && c.vx>0){c.vx*=-.73;c.spin+=c.vy/c.r*.12;}}
    if(c.y<lowY){c.y=lowY;if(!c.grip && c.vy<0){c.vy*=-.73;c.spin+=c.vx/c.r*.12;}}
    if(c.y>highY){c.y=highY;if(!c.grip && c.vy>0){c.vy*=-.73;c.spin-=c.vx/c.r*.12;}}
  }
  class World{
    constructor(art,mini=false){
      this.art=art;this.mini=mini;this.time=0;this.coins=[];this.pool=[];
    }
    create(id){
      const data=this.art.profiles[id*2],half=this.art.dies[id*2].half;
      const ring=data.radii.flatMap((r,j)=>{
        const angle=TAU*j/data.radii.length;
        return j%6?[]:[{x:r*Math.cos(angle),y:r*Math.sin(angle)}];
      });
      const [yaw,pitch,roll]=drift[id];
      return {id,ring,half,points:Array.from({length:ring.length*2},()=>({x:0,y:0})),
        x:0,y:0,vx:0,vy:0,hover:0,over:false,aimX:0,aimY:0,grip:null,
        orientation:new Float32Array(9),yaw,pitch,roll,turnRate:0,nod:0,spin:0,
        turn:0,next:this.time+(this.mini?4.5+id*3:[6.4,3.5,9.1,12,4.8,7.6,2.1][id])};
    }
    resize(width,height,view='overview',size='medium'){
      this.w=width;this.h=height;
      const pair=view==='desktop'&&size==='small'?1:2;
      const ids=this.mini?[0,1].slice(0,pair):[0,1,2,3,4,5,6].slice(view==='overview'?0:pair);
      const anchors=layout(width,height,this.mini,view,ids.length);
      this.coins=ids.map(i=>this.pool[i]??=this.create(i));
      for(const c of this.coins){
        const i=c.id;
        if(c.next<=this.time)c.next=this.time+3+i*.86;
        const [x,y,r]=anchors[i];
        c.x=c.homeX=x;c.y=c.homeY=y;c.r=r;
        c.vx=c.vy=0;c.grip=null;c.over=false;c.hover=0;
        c.invMass=1/(r*r*r*c.half*(this.art.dies[2*i].silver?1:1.45));
        c.invInertia=c.invMass/(.46*r*r);
        project(c);bounds(c,width,height);
      }
    }
    flip(c,sign=1,instant=false){
      c.turn+=PI*sign;
      c.next=this.time+9.8+c.id*.14;
      if(instant){c.yaw=drift[c.id][0]+c.turn;c.turnRate=0;project(c);bounds(c,this.w,this.h);}
      else{c.turnRate+=sign*2.5;c.spin+=sign*.44;}
    }
    wave(x,y){
      for(const c of this.coins){
        if(c.grip)continue;
        const dx=c.x-x,dy=c.y-y,l=Math.hypot(dx,dy)||1;
        const speed=Math.min(340,this.w*.43)*Math.exp(-l/Math.min(250,this.w*.32));
        c.vx+=speed*dx/l;c.vy+=speed*dy/l;c.spin+=speed*.004*dy/l;
      }
    }
    step(dt){
      this.time+=dt;
      for(const c of this.coins){
        const t=this.time,seed=c.id*1.743,grip=c.grip;
        const driftScale=this.mini?Math.min(3,c.r*.064):Math.min(this.w*.015,this.h*.029,c.r*(this.w<691?.109:.19));
        c.hover+=(Number(c.over||!!grip)-c.hover)*(1-Math.exp(-dt*10));
        const [yaw,pitch,roll]=drift[c.id];
        const yawAim=yaw+c.turn+.175*Math.sin(t*.92+seed)+c.hover*c.aimX*.28;
        const pitchAim=pitch+.105*Math.sin(t*.73-seed)-c.hover*c.aimY*.26;
        const rollAim=roll+.142*Math.sin(t*.45+seed*2);
        c.turnRate+=((yawAim-c.yaw)*30-9.2*c.turnRate)*dt;
        c.nod+=((pitchAim-c.pitch)*24-7.1*c.nod)*dt;
        c.spin+=((rollAim-c.roll)*5.4-3.1*c.spin)*dt;
        c.yaw+=c.turnRate*dt;c.pitch+=c.nod*dt;c.roll+=c.spin*dt;
        if(t>c.next&&!grip&&!c.over){
          this.flip(c,c.id%3===0?-1:1);
          c.next=t+9.2+c.id*.65+1.52*Math.cos(t*1.7);
        }
        if(grip){
          const oldX=c.x,oldY=c.y;
          const dx=grip.x-c.x,dy=grip.y-c.y;
          const limit=dt*Math.min(2500,Math.max(720,this.w*2.5));
          const f=Math.min(1,limit/(Math.hypot(dx,dy)||1));
          c.x+=dx*f;c.y+=dy*f;
          c.vx=(c.x-oldX)/dt;c.vy=(c.y-oldY)/dt;
        }else{
          const gx=c.homeX+driftScale*(Math.sin(.8*t+seed)+.46*Math.cos(1.2*t-seed));
          const gy=c.homeY+driftScale*(Math.cos(.96*t+seed)+.49*Math.sin(1.27*t-seed));
          c.vx+=((gx-c.x)*4.2-c.vx*2.6)*dt;
          c.vy+=((gy-c.y)*4.2-c.vy*2.6)*dt;
          const speed=Math.hypot(c.vx,c.vy),maxSpeed=Math.min(1850,this.w*2.2);
          if(speed>maxSpeed){c.vx*=maxSpeed/speed;c.vy*=maxSpeed/speed;}
          c.x+=c.vx*dt;c.y+=c.vy*dt;
        }
        project(c);bounds(c,this.w,this.h);
      }
      for(let i=0;i<this.coins.length;i++){
        for(let j=i+1;j<this.coins.length;j++)collide(this.coins[i],this.coins[j]);
      }
      for(const c of this.coins)bounds(c,this.w,this.h);
    }
  }
  return {World,layout,rotation,contact,collide};
})();
