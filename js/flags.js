/* The green flags of the race-week moment (showRaceWeek in js/app.js), waved the way a starter does it from the flag stand (the owner, Dec 23 2026): two flags on short sticks in
   overlapping figure-eights, the Indianapolis 500 style Duane Sweeney began (vault.si.com, May 27 1996). One camera move: the first stroke brings cloth down over the whole screen in slow motion,
   the camera pulls back to both flags being waved, and the last stroke lands them crossed. Each flag is a real sheet of cloth: a grid of points tied to its neighbours,
   sewn to a stick along one edge and pushed by wind and gravity, then lit as nylon with WebGL: light on the folds, light through the cloth, a sewn hem, a weave.
   Both are worked out blowing to the right; the second is drawn mirrored. Units are screen pixels at the end of the move, z towards the viewer.
   A phone without WebGL gets the words and the confetti only. Seconds: covered by FLAG_IN, the camera pulls back over FLAG_BACK, the last stroke lands over FLAG_LAND. */
const FLAG_NX=44, FLAG_NY=30, FLAG_EYE=1150, FLAG_STEP=1/120, FLAG_IN=.6, FLAG_BACK=[.85,1.8], FLAG_LAND=[3.3,3.75], FLAG_LEAN=31, FLAG_WIDE=.85;
const flagEase=u=>{ u=Math.min(1,Math.max(0,u)); return u*u*u*(u*(6*u-15)+10); };
/* the wave's own clock: it stands still while the screen is covered and is up to speed at 1.7 s */
const flagBeat=t=>{ const u=Math.min(1,Math.max(0,t-.7)); return u*u*u*(1-u/2)+Math.max(0,t-1.7); };
function flagPose(c,t){
  const [a,b]=FLAG_LAND, s=c.seed, L=c.L, f=2*Math.PI*(1.75-c.late)*flagBeat(t)/flagBeat(a), u=Math.min(1,Math.max(0,(t-a)/(b-a))), w=1-u*u;   /* 1.75 figure-eights (one fewer than at first: the owner found it a little long on his phone): the last stroke starts from the far side; one arm runs a little behind the other */
  const late=Math.max(0,t-b), knock=late?.13*Math.exp(-5.5*late)*Math.abs(Math.sin(9.5*late)):0, still=1-Math.exp(-late), S=Math.sin(f), D=Math.sin(2*f);   /* S: side to side, D: up and down, twice as often */
  return {x:c.foot[0]+w*L*.2*S, y:c.foot[1]-w*L*.24*D, z:c.z+w*L*.1*D, lean:(w*(12+50*S)+(1-w)*FLAG_LEAN*(1-knock)+still*.8*Math.sin(late*1.1+s))*Math.PI/180, tip:.1+w*.6*D+still*.04*Math.sin(late*.9+s)};
}
function flagCloth(k,W,H){
  const w=Math.min(W*.42,H*.25,320), h=w*.7, L=h*1.85, nx=FLAG_NX, ny=FLAG_NY, N=nx*ny, p=new Float32Array(N*3), q=new Float32Array(N*3), links=[], dx=w/(nx-1), dy=h/(ny-1), id=(i,j)=>j*nx+i;
  for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){ if(i<nx-1) links.push(id(i,j),id(i+1,j),dx,1); if(j<ny-1) links.push(id(i,j),id(i,j+1),dy,1);
    if(i<nx-1&&j<ny-1){ const d=Math.hypot(dx,dy); links.push(id(i,j),id(i+1,j+1),d,.35,id(i+1,j),id(i,j+1),d,.35); } if(i<nx-2) links.push(id(i,j),id(i+2,j),2*dx,.05); if(j<ny-2) links.push(id(i,j),id(i,j+2),2*dy,.05); }
  const c={W,H,w,h,z:k?-20:20,foot:[W/2-L*.2,H*.475],L,p,q,links:new Float32Array(links),nrm:new Float32Array(N*3),shade:new Float32Array(N),pole:[0,0,0,0,0,0],seed:k*2.6,late:k*.14};
  flagPin(c,0); for(let j=0;j<ny;j++) for(let i=1;i<nx;i++){ const a=id(0,j)*3, b=id(i,j)*3; p[b]=p[a]+i*dx*.95; p[b+1]=p[a+1]+i*dx*.2; p[b+2]=p[a+2]+Math.sin(i*.5+j*.2)*4; } q.set(p); return c;
}
function flagPin(c,t){   /* the pole, and the edge of the cloth sewn to it */
  const {x,y,lean,tip,z}=flagPose(c,t), d=[Math.sin(lean)*Math.cos(tip),-Math.cos(lean)*Math.cos(tip),Math.sin(tip)*.6], top=c.L;
  c.pole=[x,y,z,x+d[0]*(top+5),y+d[1]*(top+5),z+d[2]*(top+5)];
  for(let j=0;j<FLAG_NY;j++){ const k=j*FLAG_NX*3, s=top-j/(FLAG_NY-1)*c.h; for(let a=0;a<3;a++){ c.p[k+a]=c.q[k+a]=[x,y,z][a]+d[a]*s; } }
}
function flagStep(c,t,at){   /* t: the cloth's own clock (slow motion at first), at: seconds since the start */
  const {p,q,links}=c, nx=FLAG_NX, ny=FLAG_NY, dt=FLAG_STEP, k=c.w/250, gust=1+.28*Math.sin(t*1.7+c.seed)+.16*Math.sin(t*4.1+c.seed*2);
  flagNormals(c);
  for(let j=0;j<ny;j++) for(let i=1;i<nx;i++){ const v=j*nx+i, a=v*3, n=c.nrm;
    const vx=(p[a]-q[a])/dt, vy=(p[a+1]-q[a+1])/dt, vz=(p[a+2]-q[a+2])/dt;
    /* the wind turns a little along the cloth and over time: that is what makes folds travel */
    const wx=330*k*gust-vx, wy=(-34+46*Math.sin(t*2.3+j*.13+c.seed))*k-vy, wz=(330*Math.sin(t*7.5-i*.36+j*.09+c.seed)+170*Math.sin(t*4.3-i*.17-j*.13+c.seed*3))*(.35+.65*i/nx)*k-vz, push=(n[a]*wx+n[a+1]*wy+n[a+2]*wz)*7.5;
    const ax=n[a]*push+wx*.35, ay=n[a+1]*push+wy*.35+560*k, az=n[a+2]*push+wz*.35, x=p[a], y=p[a+1], z=p[a+2];
    p[a]+=(x-q[a])*.996+ax*dt*dt; p[a+1]+=(y-q[a+1])*.996+ay*dt*dt; p[a+2]+=(z-q[a+2])*.996+az*dt*dt; q[a]=x; q[a+1]=y; q[a+2]=z; }
  flagPin(c,at);
  for(let it=0;it<7;it++) for(let l=0;l<links.length;l+=4){ const a=links[l]*3, b=links[l+1]*3, X=p[b]-p[a], Y=p[b+1]-p[a+1], Z=p[b+2]-p[a+2], d=Math.sqrt(X*X+Y*Y+Z*Z)||1, pa=links[l]%nx===0, pb=links[l+1]%nx===0; if(pa&&pb) continue;
    const s=(d-links[l+2])/d*links[l+3], sa=pa?0:pb?s:s*.5, sb=pb?0:pa?s:s*.5; p[a]+=X*sa; p[a+1]+=Y*sa; p[a+2]+=Z*sa; p[b]-=X*sb; p[b+1]-=Y*sb; p[b+2]-=Z*sb; }
  /* nylon does not stretch: no point gets further from the stick than its thread is long, however fast the stroke */
  for(let j=0;j<ny;j++) for(let i=1,k=j*nx*3;i<nx;i++){ const a=k+i*3, X=p[a]-p[k], Y=p[a+1]-p[k+1], Z=p[a+2]-p[k+2], d=Math.sqrt(X*X+Y*Y+Z*Z), m=i*c.w/(nx-1)*1.02; if(d>m){ const f=m/d; p[a]=p[k]+X*f; p[a+1]=p[k+1]+Y*f; p[a+2]=p[k+2]+Z*f; } }
}
function flagNormals(c){
  const {p,nrm:n,shade}=c, nx=FLAG_NX, ny=FLAG_NY;
  for(let j=0;j<ny;j++) for(let i=0;i<nx;i++){ const v=j*nx+i, l=(j*nx+Math.max(0,i-1))*3, r=(j*nx+Math.min(nx-1,i+1))*3, u=(Math.max(0,j-1)*nx+i)*3, d=(Math.min(ny-1,j+1)*nx+i)*3, a=v*3;
    const ax=p[r]-p[l], ay=p[r+1]-p[l+1], az=p[r+2]-p[l+2], bx=p[d]-p[u], by=p[d+1]-p[u+1], bz=p[d+2]-p[u+2]; let X=ay*bz-az*by, Y=az*bx-ax*bz, Z=ax*by-ay*bx; const m=Math.sqrt(X*X+Y*Y+Z*Z)||1; X/=m; Y/=m; Z/=m; n[a]=X; n[a+1]=Y; n[a+2]=Z;
    shade[v]=i&&i<nx-1?((p[l]+p[r]-2*p[a])*X+(p[l+1]+p[r+1]-2*p[a+1])*Y+(p[l+2]+p[r+2]-2*p[a+2])*Z)*nx/c.w:0; }   /* how deep in a fold this point is */
}
const FLAG_VS=`attribute vec3 p,n;attribute vec3 u;uniform vec2 s,off;uniform vec4 cam;uniform float mir;varying vec3 N,U;void main(){float k=${FLAG_EYE}./(${FLAG_EYE}.-min(p.z,900.));vec2 c=s*.5+(p.xy-s*.5)*k;N=n;U=u;if(mir>.5){c.x=s.x-c.x;N.x=-n.x;}c=(c-cam.xy)*cam.z;float a=cam.w,q=c.x;c=s*.5+off+vec2(q*cos(a)-c.y*sin(a),q*sin(a)+c.y*cos(a));gl_Position=vec4(c.x/s.x*2.-1.,1.-c.y/s.y*2.,-p.z/2000.,1.);}`;
const FLAG_FS=`#extension GL_OES_standard_derivatives:enable
precision highp float;varying vec3 N,U;uniform float pole,night,near,time;
float h(vec2 a){return fract(sin(dot(a,vec2(12.9898,78.233)))*43758.5453);}
float ns(vec2 a){vec2 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 L=normalize(vec3(-.5,-.62,.6)),V=vec3(0,0,1),n=normalize(N),col;float a=1.;
 if(pole>.5){float x=U.x*2.-1.;vec3 m=normalize(vec3(x*n.x,x*n.y,sqrt(max(0.,1.-x*x))));float d=max(0.,dot(m,L)),g=.86+.14*ns(vec2(U.x*5.,U.y*2.6));
  col=vec3(.50,.33,.17)*g*(.22+.95*d)+pow(max(0.,dot(normalize(L+V),m)),40.)*.28;a=smoothstep(1.,.86,abs(x));}
 else{ if(n.z<0.)n=-n; float back=dot(normalize(N),L)*dot(normalize(N),V)<0.?1.:0.;
  vec2 w=U.xy*vec2(1.,.68);n=normalize(n+vec3(ns(w*vec2(9.,44.))-.5,ns(w*vec2(9.,44.)+9.)-.5,0.)*.045);
  /* close up: broad silk folds rolling through the light, finer than the net of points can bend */
  float q1=U.x*15.+U.y*8.-time*2.6+1.1*sin(U.y*6.+time*.8),q2=U.x*27.-U.y*11.-time*3.7+1.4*sin(U.x*9.-time),am=near*(.55+.45*sin(U.x*5.-U.y*7.+time*.9));
  n=normalize(n+am*(vec3(.82,.44,0.)*cos(q1)*.62+vec3(.86,-.36,0.)*cos(q2)*.26));
  float d=dot(n,L),lit=pow(max(0.,d*.86+.14),1.6),thru=max(0.,.55-d)*.34,fold=clamp(1.+U.z*sign(N.z)*.55,.42,1.18);
  vec2 th=w*250.;float seen=1.-smoothstep(.25,.7,max(length(dFdx(th)),length(dFdy(th))));float weave=1.+seen*.10*(sin(th.x*6.283)*sin(th.y*6.283));
  float ex=min(1.-U.x,1.),ey=min(U.y,1.-U.y)*.68,e=min(ex,ey),hem=1.-smoothstep(.020,.0225,e),sx=fract((ex<ey?U.y*.68:U.x)*95.)-.5,st=1.-smoothstep(.0009,.0014,length(vec2(max(0.,abs(sx)-.24)/95.,e-.0185)));float sleeve=1.-smoothstep(.030,.033,U.x);
  vec3 g=vec3(0.,.30,.055);col=g*(.10+1.55*lit)*fold+vec3(.03,.40,.02)*thru*fold;col*=weave*(1.-.20*max(hem,sleeve))+st*.16;
  col+=vec3(.45,.8,.5)*pow(max(0.,dot(normalize(L+V),n)),26.)*(.10+.16*near)*fold;}
 col*=mix(1.,.86,night);col=col/(1.+col*.16);if(pole<.5)col=max(vec3(0.),mix(vec3(dot(col,vec3(.3,.6,.1))),col,1.28));gl_FragColor=vec4(pow(col,vec3(1./2.2))*a,a);}`;
/* starts the flags on a canvas; returns {draw(seconds), stop()}, or null without WebGL */
function flagsOn(cv,W,H,dpr,dark){
  const gl=cv.getContext("webgl",{alpha:true,antialias:true,premultipliedAlpha:true}); if(!gl) return null;
  gl.getExtension("OES_standard_derivatives"); const pr=gl.createProgram();
  for(const [k,src] of [[gl.VERTEX_SHADER,FLAG_VS],[gl.FRAGMENT_SHADER,FLAG_FS]]){ const s=gl.createShader(k); gl.shaderSource(s,src); gl.compileShader(s); gl.attachShader(pr,s); }
  gl.linkProgram(pr); if(!gl.getProgramParameter(pr,gl.LINK_STATUS)) return null; gl.useProgram(pr);
  cv.width=W*dpr; cv.height=H*dpr; gl.viewport(0,0,cv.width,cv.height); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const U=k=>gl.getUniformLocation(pr,k), at=(k,b,arr,n)=>{ const l=gl.getAttribLocation(pr,k); gl.bindBuffer(gl.ARRAY_BUFFER,b); gl.bufferData(gl.ARRAY_BUFFER,arr,gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l,n,gl.FLOAT,false,0,0); };
  gl.uniform2f(U("s"),W,H); gl.uniform1f(U("night"),dark?1:0); const uPole=U("pole"), uMir=U("mir"), uCam=U("cam"), uOff=U("off"), uNear=U("near"), uTime=U("time"), B=[0,1,2].map(()=>gl.createBuffer()), I=gl.createBuffer();
  const nx=FLAG_NX, ny=FLAG_NY, idx=[]; for(let j=0;j<ny-1;j++) for(let i=0;i<nx-1;i++){ const a=j*nx+i; idx.push(a,a+1,a+nx,a+1,a+nx+1,a+nx); }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,I); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(idx),gl.STATIC_DRAW);
  const flags=[1,0].map(k=>flagCloth(k,W,H)), uv=new Float32Array(nx*ny*3); let now=0, last=0, owed=0;
  const step=at=>{ now+=FLAG_STEP; flags.forEach(c=>flagStep(c,now,at)); }; for(let i=0;i<70;i++) step(0);   /* the cloth is already flying when it comes into view */
  return {stop(){ const x=gl.getExtension("WEBGL_lose_context"); if(x) x.loseContext(); },
    draw(t){
      const dt=t-last, from=last; last=t; if(dt>.4) for(let i=0;i<90;i++) step(t);   /* skipped ahead: let the cloth settle there */
      else { owed=Math.min(owed+dt*(.42+.58*flagEase(t-.7)),6*FLAG_STEP); const n=Math.floor(owed/FLAG_STEP); owed-=n*FLAG_STEP; for(let i=1;i<=n;i++) step(from+dt*i/n); }   /* a slow phone drops time, not frames */
      const f=flags[1], back=flagEase((t-FLAG_BACK[0])/(FLAG_BACK[1]-FLAG_BACK[0])), into=1-Math.pow(1-Math.min(1,t/FLAG_IN),3), near=Math.max(H/(f.h*.56),W/(f.w*.36)); let mx=0, my=0; for(let a=0;a<nx*ny*3;a+=3){ mx+=f.p[a]; my+=f.p[a+1]; } mx/=nx*ny; my/=nx*ny;
      const land=flagEase((t-FLAG_LAND[0]+.2)/1), wide=1-(1-FLAG_WIDE)*back*(1-land);
      gl.uniform4f(uCam,mx+(W/2-mx)*back,my+(H/2-my)*back,Math.exp(Math.log(near)*(1-back))*wide,.3*(1-into)-.1*into*(1-back)); gl.uniform1f(uNear,1-back); gl.uniform1f(uTime,now); gl.uniform2f(uOff,0,-H*1.7*(1-into)+H*.1*back*(1-land));
      gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT);
      flags.forEach((c,k)=>{ flagNormals(c); gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniform1f(uMir,k?0:1);   /* the front flag is drawn last, whole, over the other */
        const [x0,y0,z0,x1,y1,z1]=c.pole, l=Math.hypot(x1-x0,y1-y0), r=Math.max(2,c.w*.017), a=(y1-y0)/l, b=-(x1-x0)/l;
        for(let v=0;v<nx*ny;v++){ uv[v*3]=(v%nx)/(nx-1); uv[v*3+1]=(v/nx|0)/(ny-1); uv[v*3+2]=c.shade[v]; }
        gl.uniform1f(uPole,0); at("p",B[0],c.p,3); at("n",B[1],c.nrm,3); at("u",B[2],uv,3); gl.drawElements(gl.TRIANGLES,idx.length,gl.UNSIGNED_SHORT,0);   /* the pole goes over the sewn edge */
        gl.uniform1f(uPole,1);
        at("p",B[0],new Float32Array([x0-a*r,y0-b*r,z0,x0+a*r,y0+b*r,z0,x1-a*r,y1-b*r,z1,x1+a*r,y1+b*r,z1]),3); at("n",B[1],new Float32Array([a,b,0,a,b,0,a,b,0,a,b,0]),3); at("u",B[2],new Float32Array([0,0,0,1,0,0,0,9,0,1,9,0]),3); gl.drawArrays(gl.TRIANGLE_STRIP,0,4); });
    }};
}
