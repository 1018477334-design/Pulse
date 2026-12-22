'use strict';
// The same 240 measured radii, photograph registration, alloy palette and
// upright 3×5 glyphs as Pulse. No bitmap of the native app window is used.
const PulseMint = (() => {
  const {dies,sides,photos} = PulseArt;
  const glyphs = [
    0b111101101101111,0b010110010010111,0b111001111100111,
    0b111001111001111,0b101101111001001,0b111100111001111,
    0b111100111101111,0b111001010010010,0b111101111101111,
    0b111101111001111,0b101111101111101,0b010111010111010
  ];
  const TAU=2*Math.PI, mix=(a,b,t)=>a+(b-a)*t;
  const sat=x=>Math.max(0,Math.min(x,1));
  const ease=x=>x*x*(3-2*x);
  const images=photos.map(url=>{const im=new Image();im.src=url;return im;});
  const ready=Promise.all(images.map(im=>im.decode()));
  const profiles=dies.map((die,i)=>{
    const radii=[],coords=[];
    for (let k=0;k<sides;k++){
      const pos=k*7, a=TAU*k/sides, dx=Math.cos(a)*(i%2?-1:1),dy=-Math.sin(a);
      const [x,y,sx,sy,nx,ny,r]=die.map.slice(pos,pos+7).map(c=>c/1e6);
      radii.push(r);
      coords.push({x,y,dx,dy,sx,sy,nx,ny,r});
    }
    return {radii,coords};
  });
  const vertex=`#version 300 es
  precision highp float;
  layout(location=0) in vec3 position;
  layout(location=1) in vec2 coord;
  layout(location=2) in vec3 normal;
  layout(location=3) in float side;
  uniform vec2 bounds;
  uniform vec4 coin;
  uniform mat3 orientation;
  uniform sampler2D photo;
  out vec3 vNormal;
  out vec3 vPosition;
  out vec2 vUV;
  out float rim;
  out vec2 radial;
  void main(){
    float h=dot(textureLod(photo,coord,1.15).rgb,vec3(.299,.587,.114))-.53;
    vec3 local=position;
    local.z+=sign(position.z)*.017*h*(1.-smoothstep(.79,1.,length(position.xy)));
    vec3 p=orientation*local;
    vec2 point=coin.xy+coin.z*vec2(p.x,-p.y);
    gl_Position=vec4(2.*point.x/bounds.x-1.,1.-2.*point.y/bounds.y,-.75*p.z,1.);
    vPosition=p; vNormal=orientation*normal; vUV=coord; rim=side; radial=position.xy;
  }`;
  const shade=`#version 300 es
  precision highp float;
  uniform sampler2D photo;
  uniform vec4 alloy;
  uniform float tone;
  in vec3 vNormal;
  in vec3 vPosition;
  in vec2 vUV;
  in float rim;
  in vec2 radial;
  out vec4 result;
  void main(){
    vec3 n=normalize(vNormal);
    vec3 geo=cross(dFdx(vPosition),dFdy(vPosition));
    geo*=inversesqrt(max(1e-14,dot(geo,geo)));
    if(dot(geo,n)<0.)geo=-geo;
    n=normalize(mix(n,geo,.44-.14*rim));
    vec3 k=normalize(vec3(-.62,.86,1.06));
    vec3 l=normalize(vec3(.75,-.48,.62));
    float front=max(0.,dot(n,k)),side=max(0.,dot(n,l));
    vec3 eye=vec3(0,0,1);
    float spec=pow(max(0.,dot(n,normalize(k+eye))),32.);
    float second=pow(max(0.,dot(n,normalize(l+eye))),54.);
    vec3 sample0=texture(photo,vUV,-.45).rgb;
    vec3 soft=texture(photo,vUV,1.25).rgb;
    vec3 s=clamp((sample0+(sample0-soft)*.54)*alloy.x+alloy.y,0.,1.);
    bool silver=alloy.z>.5;
    vec3 glint=silver?vec3(.88,.94,1.):vec3(1.,.84,.56);
    vec3 metal=silver?s*(.78+.195*front)+glint*(.064*spec+.049*second):
      s*(.78+.265*front)+glint*(.13*spec+.10*second);
    float phi=atan(radial.y,radial.x);
    float variation=.945+.046*sin(13.*phi)+.021*cos(31.*phi)+.017*sin(51.*phi);
    float reflection=.48+.46*front+.33*spec+.17*second+.19*side;
    vec3 base=silver?vec3(.727,.728,.717):vec3(.9,.663,.318);
    vec3 edge=mix(base,s,.28)*reflection*variation;
    vec3 rgb=mix(metal,edge,smoothstep(0.,.29,rim))+glint*alloy.w*(.03+.09*rim);
    float lum=dot(clamp(rgb,0.,1.),vec3(.299,.587,.114));
    vec3 engraved=silver?
      mix(vec3(.085,.09,.106),vec3(.698,.726,.767),smoothstep(.215,.837,lum)):
      mix(vec3(.125,.082,.018),vec3(.982,.708,.245),smoothstep(.235,.857,lum));
    vec3 color=mix(engraved,silver?rgb:rgb*vec3(.99,.965,.86),.24);
    color+=tone*(silver?vec3(.11,.116,.125):vec3(.045,.036,.015));
    result=vec4(clamp(color,0.,1.),1.);
  }`;
  const quad=`#version 300 es
    void main(){
      vec2 corner=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
      gl_Position=vec4(corner*2.-1.,0.,1.);
    }`;
  const display=`#version 300 es
    precision highp float;
    precision highp int;
    uniform sampler2D material;
    uniform float tone;
    uniform vec2 px;
    uniform vec2 pitch;
    out vec4 fragment;
    const uint alphabet[12]=uint[12](${glyphs.map(v=>v+'u').join(',')});
    void main(){
      vec2 p=vec2(gl_FragCoord.x,px.y-gl_FragCoord.y);
      vec2 cell=floor(p/pitch);
      vec2 center=(cell+.5)*pitch/px;
      vec4 c=texture(material,vec2(center.x,1.-center.y));
      if(c.a<.04){fragment=vec4(0.);return;}
      vec3 coin=c.rgb/c.a;
      vec2 local=fract(p/pitch)*vec2(4.,5.);
      uint seed=uint(cell.x)*17713u+uint(cell.y)*31337u;
      uint index=(seed^(seed>>4)^(seed>>9))%12u;
      uint bit=14u-uint(local.y)*3u-min(2u,uint(local.x));
      float letter=float((alphabet[index]>>bit)&1u);
      float amount=local.x<3.?(.13+.87*letter)*((local.y>=4.)?.67:1.):0.;
      vec3 background=mix(vec3(248.,247.,243.),vec3(13.,14.,16.),tone)/255.;
      float k=smoothstep(.07,.85,dot(coin,vec3(.299,.587,.114)));
      vec3 base=mix(background,coin,.24+(1.-k)*.23+tone*.11);
      vec3 shown=mix(base,coin,mix(.49,amount,.77));
      fragment=vec4(mix(shown,coin,.13)*c.a,c.a);
    }`;

  function mountGL(canvas, gl) {
    const shader=(type,code)=>{
      const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
      return s;
    };
    function program(a,b,names){
      const p=gl.createProgram();
      for(const s of [shader(gl.VERTEX_SHADER,a),shader(gl.FRAGMENT_SHADER,b)]){
        gl.attachShader(p,s);gl.deleteShader(s);
      }
      gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
      return Object.assign({p},Object.fromEntries(names.split(' ').map(n=>[n,gl.getUniformLocation(p,n)])));
    }
    const mesh=program(vertex,shade,'bounds coin orientation tone alloy');
    const post=program(quad,display,'tone px pitch');
    function texture(im) {
      const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,im?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
      if(im) {
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      return t;
    }
    const imagesGL=images.map(texture);
    const target=texture(), frame=gl.createFramebuffer(), depth=gl.createRenderbuffer();
    const rings=23,bevels=5;
    const indices=[];
    // Coarser central rings share vertices with all 240 bevel samples.
    const stride=t=>t===0?sides:t<.13?10:t<.26?5:t<.46?3:t<.74?2:1;
    for(let j=1;j<=rings+bevels+1;j++){
      const stepA=stride((j-1)/rings),stepB=stride(j/rings);
      let a=0,b=0;
      while(a<sides && b<sides) {
        const p=(j-1)*sides+a,q=j*sides+b;
        const aa=a+stepA,bb=b+stepB;
        const nextA=(j-1)*sides+aa%sides,nextB=j*sides+bb%sides;
        if(bb<=aa){if(q!==nextB)indices.push(p,q,nextB);b=bb;}
        if(aa<=bb){if(p!==nextA)indices.push(p,aa===bb?nextB:q,nextA);a=aa;}
      }
    }
    const indexBuf=gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    const arrays=dies.map((die,id)=>{
      const vao=gl.createVertexArray();gl.bindVertexArray(vao);
      const sign=id%2?-1:1,bevel=Math.min(.023,.34*die.half);
      const vertices=new Float32Array((rings+bevels+2)*sides*9);
      let cursor=0;
      for(let j=0;j<=rings+bevels+1;j++){
        const t=Math.min(1,j/rings), side=sat((j-rings)/bevels);
        const ca=Math.cos(side*Math.PI/2),sa=Math.sin(side*Math.PI/2);
        const z=j>rings+bevels?0:sign*(die.half-bevel*(1-ca));
        const bias=ease(sat((t-.66)/.34));
        for(const c of profiles[id].coords) {
          const x=c.dx*sign,y=-c.dy, r=(1-bevel)*c.r*t+bevel*sa;
          const u=c.x+c.dx*t*mix(c.nx*c.r,c.sx,bias);
          const v=c.y+c.dy*t*mix(c.ny*c.r,c.sy,bias);
          vertices.set([x*r,y*r,z,u,v,x*sa,y*sa,sign*ca,side],cursor);
          cursor+=9;
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuf);
      let offset=0;
      [3,2,3,1].forEach((count,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,count,gl.FLOAT,false,36,offset);offset+=count*4;});
      return vao;
    });
    gl.bindVertexArray(null);gl.clearColor(0,0,0,0);
    let w=0,h=0,fw=0,fh=0,pitch=4;
    function resize(width,height,small) {
      w=width;h=height;
      const ratio=Math.min(2,Math.max(1.4,devicePixelRatio||1),Math.sqrt(5000000/(w*h)));
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
      pitch=small?2.8:Math.max(2,Math.round(ratio*(w<680?1.48:1.94)));
      fw=Math.max(1,Math.round(w*(small?1.7:w<680?1.35:1)));
      fh=Math.max(1,Math.round(h*(small?1.7:w<680?1.35:1)));
      gl.bindTexture(gl.TEXTURE_2D,target);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,fw,fh,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target,0);
      gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,fw,fh);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Incomplete coin framebuffer');
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    }
    function draw(coins,tone){
      gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
      gl.enable(gl.DEPTH_TEST);gl.viewport(0,0,fw,fh);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(mesh.p);gl.uniform1f(mesh.tone,tone);gl.uniform2f(mesh.bounds,w,h);
      for(const c of coins) {
        gl.uniform4f(mesh.coin,c.x,c.y,c.r,0);
        gl.uniformMatrix3fv(mesh.orientation,false,c.orientation);
        for(let k=c.id*2;k<=c.id*2+1;k++){
          const d=dies[k];
          gl.uniform4f(mesh.alloy,d.gain,d.offset,d.silver?1:0,c.hover);
          gl.bindTexture(gl.TEXTURE_2D,imagesGL[d.photo]);
          gl.bindVertexArray(arrays[k]);
          gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
        }
      }
      gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,canvas.width,canvas.height);gl.disable(gl.DEPTH_TEST);
      gl.useProgram(post.p);gl.bindTexture(gl.TEXTURE_2D,target);
      gl.uniform2f(post.px,canvas.width,canvas.height);gl.uniform2f(post.pitch,pitch,pitch*1.25);gl.uniform1f(post.tone,tone);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    return {resize,draw};
  }

  // Browsers with GPU rendering disabled: intersect a ray per type cell with
  // the two caps and finite side. Decode the photos only once for all scenes.
  let samples;
  function photoPixels(im) {
    const source=document.createElement('canvas');
    const w=source.width=im.naturalWidth,h=source.height=im.naturalHeight;
    const ctx=source.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(im,0,0);
    const data=ctx.getImageData(0,0,w,h).data;
    const lum=new Uint8Array(w*h);
    for(let i=0;i<lum.length;i++)lum[i]=Math.round(data[4*i]*.299+data[4*i+1]*.587+data[4*i+2]*.114);
    source.width=0;
    return {w,h,lum};
  }
  function mount2D(canvas){
    samples??=images.map(photoPixels);
    const screen=canvas.getContext('2d');
    let pitch=0,leading=0,tiles=[];
    function resize(w,h,small){
      pitch=Math.max(small?1.24:w<680?1.5:1.91,Math.sqrt(w*h/480000));
      leading=pitch*1.25;
      canvas.width=Math.ceil(w/pitch)*4;
      canvas.height=Math.ceil(h/leading)*5;
      pitch=w*4/canvas.width;leading=h*5/canvas.height;tiles=[];
    }
    const masks=glyphs.map(code=>Float32Array.from({length:20},(_,i)=>{
      const col=i%4, row=i>>2;
      const letter=(code>>(14-row*3-col))&1;
      return col===3?.62:.62-.51*(.13+.87*letter)*(row===4?.67:1);
    }));
    const rayIndex=(x,y)=>Math.round(Math.atan2(y,x)*sides/TAU+sides)%sides;
    function stamp(coin,tone){
      const {id,r,x,y,orientation:m}=coin, side=m[8]<0?-1:1, face=id*2+Number(side<0);
      const d=dies[face], cs=profiles[face].coords, half=d.half;
      const {lum,w,h}=samples[d.photo];
      const ncol=Math.ceil(2.1*r/pitch)+2,nrow=Math.ceil(2.1*r/leading)+2;
      let tile=tiles[id];
      if(!tile || tile.width!==ncol*4 || tile.height!==nrow*5){
        const layer=document.createElement('canvas');
        layer.width=ncol*4;layer.height=nrow*5;
        tile=tiles[id]={layer,width:layer.width,height:layer.height,ctx:layer.getContext('2d'),image:new ImageData(layer.width,layer.height)};
      }
      const data=tile.image.data;data.fill(0);
      const top=Math.floor(y/leading-nrow/2),left=Math.floor(x/pitch-ncol/2);
      const elevation=Math.abs(m[8]),a=m[2]*m[2]+m[5]*m[5];
      const lighting=.78+.27*Math.max(0,side*(-.39*m[6]+.54*m[7]+.67*m[8]));
      const bg0=248-235*tone,bg1=247-233*tone,bg2=243-227*tone;
      for(let j=0;j<nrow;j++)for(let i=0;i<ncol;i++){
        const px=((left+i+.5)*pitch-x)/r,py=(y-(top+j+.5)*leading)/r;
        if(px*px+py*py>1.04)continue;
        const u=px-m[6]*half*side,v=py-m[7]*half*side;
        const tx=(u*m[4]-v*m[3])/m[8],ty=(m[0]*v-m[1]*u)/m[8];
        const rad2=tx*tx+ty*ty;
        const c=rad2<=1.01?cs[rayIndex(tx,ty)]:null;
        let l;
        if(c && elevation>.00001 && rad2<=c.r*c.r){
          const t=Math.sqrt(rad2)/c.r,blend=ease(sat((t-.66)/.34));
          const ix=(c.x+side*tx*mix(c.nx,c.sx/c.r,blend))*w-.5;
          const iy=(c.y-ty*mix(c.ny,c.sy/c.r,blend))*h-.5;
          const bx=Math.min(w-2,Math.max(ix|0,0)),by=Math.min(h-2,Math.max(iy|0,0));
          const k=by*w+bx;
          const p=mix(mix(lum[k],lum[k+1],sat(ix-bx)),mix(lum[k+w],lum[k+w+1],sat(ix-bx)),sat(iy-by));
          l=sat(p/255*d.gain+d.offset)*lighting+.032*coin.hover;
          if(t>.97)l=mix(l,.54+.19*py-.14*px,.55*sat((t-.97)/.03));
        }else{
          if(a<.00001)continue;
          const ux=m[0]*px+m[1]*py,uy=m[3]*px+m[4]*py,uz=m[6]*px+m[7]*py;
          const b=ux*m[2]+uy*m[5],cc=ux*ux+uy*uy;
          let z=0,rx,ry,rr=1,det;
          for(let step=0;step<3;step++){
            det=b*b-a*(cc-rr*rr);if(det<0)break;
            z=(Math.sqrt(det)-b)/a;
            rx=ux+m[2]*z;ry=uy+m[5]*z;
            rr=cs[rayIndex(rx,ry)].r;
          }
          if(det<0 || Math.abs(uz+m[8]*z)>half+.001)continue;
          l=.4+.24*Math.max(0,-.39*(m[0]*rx+m[3]*ry)+.54*(m[1]*rx+m[4]*ry)+.67*z);
        }
        const k=ease(sat((l-(d.silver?.215:.235))/.622));
        const rr=d.silver?22+164*k+28*tone:38+206*k+10*tone;
        const gg=d.silver?23+168*k+29*tone:23+162*k+8*tone;
        const bb=d.silver?27+176*k+31*tone:5+64*k+4*tone;
        const contrast=.55+.2*k-.11*tone;
        const seed=(left+i)*17713+(top+j)*31337;
        const mask=masks[((seed^(seed>>>4)^(seed>>>9))>>>0)%12];
        for(let row=0;row<5;row++){
          let pos=(j*5+row)*tile.width*4+i*16;
          for(let col=0;col<4;col++){
            const t=mask[row*4+col]*contrast;
            data[pos++]=mix(rr,bg0,t);data[pos++]=mix(gg,bg1,t);data[pos++]=mix(bb,bg2,t);data[pos++]=255;
          }
        }
      }
      tile.ctx.putImageData(tile.image,0,0);
      screen.drawImage(tile.layer,left*4,top*5);
    }
    function draw(coins,tone){
      screen.clearRect(0,0,canvas.width,canvas.height);
      for(const coin of coins)stamp(coin,tone);
    }
    return {resize,draw};
  }
  function mount(host,onReset,mini=false){
    let canvas,renderer,size;
    function start(cpu){
      canvas?.remove();
      canvas=document.createElement('canvas');
      canvas.setAttribute('aria-hidden','true');host.prepend(canvas);
      if(!cpu){
        try{
          const gl=canvas.getContext('webgl2',{alpha:true,depth:false,antialias:false,powerPreference:'low-power',premultipliedAlpha:true});
          if(gl){
            renderer=mountGL(canvas,gl);
            canvas.dataset.renderer='webgl2';
            canvas.addEventListener('webglcontextlost',e=>{
              e.preventDefault();
              if(canvas===e.target){start(true);onReset();}
            },{once:true});
            return;
          }
        }catch(error){console.warn('WebGL unavailable',error.message);}
        return start(true);
      }
      renderer=mount2D(canvas);
      canvas.dataset.renderer='canvas';
      if(size)renderer.resize(...size);
    }
    start(mini);
    return {
      resize(...args){
        size=args;
        try{renderer.resize(...args);}
        catch(error){
          if(canvas.dataset.renderer==='canvas')throw error;
          start(true);
        }
      },
      draw:(...args)=>renderer.draw(...args)
    };
  }
  return {ready,profiles,dies,mount};
})();
