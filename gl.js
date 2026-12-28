// Видеокарта: земля в полном разрешении экрана (свет, трава, вспышки) и заготовка неба с горами.
// Нет WebGL или контекст потерян: ok = false, сцена рисует землю по старинке плитками.
import { W, H } from './sim.js';
const VS = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}';
const HEAD = `precision highp float;varying vec2 v;uniform sampler2D N;
float n(vec2 p){return texture2D(N,p/256.).r;}
float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}
vec2 h2(vec2 p){return vec2(h1(p),h1(p+57.3));}
`;
const LAND = HEAD + `uniform sampler2D A,B;uniform vec4 view;uniform vec3 soil1,soil2,rock,turf1,turf2,sun;uniform float px,time,wind,lum,grass,snow;uniform vec4 L[6];uniform vec3 C[6];
void main(){
  vec2 p=view.xy+vec2(v.x,v.y-1.)*view.zw,uv=p/vec2(${W}.,${H}.);
  if(uv.y>1.||p.y<-900.){gl_FragColor=vec4(0.);return;}
  vec4 a=texture2D(A,uv),b=texture2D(B,uv);float cov=a.r,w=clamp(px*.36,.05,.45),al=smoothstep(.5-w,.5+w,cov);
  if(p.y<0.){a=vec4(1.,1.,0.,0.);b=vec4(0.,1.,0.,0.);al=1.;}
  float dep=a.g*255.-128.;vec3 col=vec3(0.);float back=a.b,out_a=0.;
  // свет: наклон кромки + зерно материала
  vec2 e=vec2(5./${W}.,5./${H}.);vec2 g=vec2(texture2D(B,uv+vec2(e.x,0.)).g-texture2D(B,uv-vec2(e.x,0.)).g,texture2D(B,uv+vec2(0.,e.y)).g-texture2D(B,uv-vec2(0.,e.y)).g);
  float n1=n(p),n2=n(p*3.1+40.),n3=n(p*8.3);vec3 nor=vec3(-g*1.5,.55);
  float wide=b.g;
  if(al<1.&&back>.02){ // тёмная стена пещеры
    float s=.5+.5*sin((p.y+n1*26.)*.27);vec3 q=mix(soil2,soil1,.18+.12*s)*(.5+.32*n2+.14*n3);q*=mix(1.,.34,smoothstep(.0,.62,wide));
    col=q*vec3(.62,.62,.74);out_a=back;nor=vec3((n2-n(p*3.1+vec2(43.,40.)))*2.,(n2-n(p*3.1+vec2(40.,43.)))*2.,.8);
  }
  vec3 gn=nor;
  if(al>0.){
    float d=max(dep,0.),yy=p.y+(n(vec2(p.x*.35,20.))-.5)*80.+(n1-.5)*12.,bd=yy/46.,bi=floor(bd),bf=bd-bi;
    float k=clamp(.06+(1.-p.y/470.)*.75+(h1(vec2(bi,3.))-.5)*.5,0.,1.);vec3 c=mix(soil1,soil2,k);float l=.86+.2*n2+.16*n3;
    float seam=smoothstep(.0,.035,bf)*smoothstep(1.,.93,bf);l*=mix(.72,1.,seam);l+=.1*smoothstep(.80,.93,bf)*seam;
    nor.xy+=vec2(n2-n(p*3.1+vec2(42.,40.)),n2-n(p*3.1+vec2(40.,42.)))*1.6;
    // галька
    for(int i=0;i<2;i++){float S=i==0?33.:15.;vec2 q=p/S+float(i)*7.7,id=floor(q);float hs=h1(id+float(i)*19.);if(hs<(i==0?.3:.2)){vec2 o=h2(id+3.)*.36-.18,z=(fract(q)-.5-o)/((.16+hs*.7)*vec2(1.,.74));z+=(n(p*1.7+hs*90.)-.5)*.5;float r=dot(z,z);if(r<1.){c=mix(c,rock,.6);l=.78+.25*n2+.1*hs;nor=vec3(z*.95,sqrt(1.-r)+.2);l*=mix(1.,.45,smoothstep(.74,1.,r));}else if(r<1.7&&z.y<0.)l*=.68;}}
    if(a.g<0.||b.r>.04){ // порода: сколотые блоки с трещинами
      vec2 q=p/vec2(25.,18.)+(vec2(n1,n2)-.5)*.42,id=floor(q);float f1=9.,f2=9.;vec2 vv=vec2(0.);float hh=0.;
      for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 o=vec2(float(x),float(y)),r=o+h2(id+o)*.95-fract(q);float t=dot(r,r);if(t<f1){f2=f1;f1=t;vv=r;hh=h1(id+o+9.);}else if(t<f2)f2=t;}
      float ed=sqrt(f2)-sqrt(f1);vec3 rc=rock*(.74+hh*.3)*(.84+.22*n2+.14*n3);rc*=mix(.3,1.,smoothstep(.02,.1,ed));vec3 rn=vec3(-vv*vec2(.9,1.1)*smoothstep(.45,.0,ed)*1.4-g*.9+(n2-.5)*.5,.7);
      float m=smoothstep(.42,.58,b.r+(n2-.5)*.25);c=mix(c*l,rc,m);l=mix(1.,1.,m);nor=mix(nor,rn,m);
    }
    if(p.y<14.+n1*5.){c=mix(rock*.5,c,.15);l=.8+.3*n2;}
    // дёрн свисает неровной бахромой
    float tf=b.b,th=7.+n(vec2(p.x*2.1,9.))*9.+4.*n(vec2(p.x*7.,31.));
    if(tf>.4){float q=clamp(d/th,0.,1.5);if(q<1.){float bl=n(vec2(p.x*6.3+p.y*.6,p.y*.8));vec3 t=mix(turf1*1.08,turf2*.86,smoothstep(.1,.95,q));c=t*(.76+.42*bl+(1.-q)*.14);l=1.;nor=vec3(-g*1.2+vec2((bl-.5)*.7,.35),.6);}else if(q<1.35){c*=.55;}}
    nor=normalize(nor);float df=dot(nor,sun);float li=.62+.52*max(df,0.)-.2*max(-df,0.);
    li*=mix(.8,1.,smoothstep(1.,.86,wide)*.6+.4);          // вглубь темнее
    li+=.34*smoothstep(.9,.55,wide)*max(dot(normalize(vec3(-g,.02)),sun),0.); // солнце на кромке
    li*=mix(1.,.55,smoothstep(.5,1.,-dot(normalize(-g+vec2(1e-4)),vec2(0.,1.)))*smoothstep(.92,.6,wide)); // тень под навесом
    vec3 s=c*l*li*lum*(1.-a.a*.82);
    s*=mix(tf>.4&&dep<12.?.62:.3,1.,smoothstep(.52,.86,cov)); // тёмная кромка, как контур у танков
    col=mix(col*out_a,s,al);out_a=max(out_a*(1.-al)+al,al);if(out_a>0.)col/=1.;gn=mix(gn,nor,al);
  }else col*=out_a;
  // трава над кромкой
  if(al<1.&&b.a>.02&&grass>0.){float hh=(1.-b.a)*27.;for(int i=0;i<3;i++){float fi=float(i),ww=2.5+fi*.8,sw=(wind*.5+sin(time*1.9+p.x*.035+fi*2.)*(1.2+abs(wind)*.22))*hh*hh*.011;float x=(p.x-sw)/ww+fi*3.7,id=floor(x),r=h1(vec2(id,fi+2.)),bh=grass*(3.+r*9.+13.*pow(n(vec2(id*2.7,60.+fi*30.)),2.));float f=abs(fract(x)-.5-(r-.5)*.3);float in_=smoothstep(px/ww*.7,-px/ww*.7,f-.46*(1.-hh/bh));if(hh<bh&&in_>0.){vec3 t=mix(turf2*.8,turf1*(1.05+r*.3),clamp(hh/bh*1.1+.12*fi,0.,1.))*lum;col=mix(col,t,in_);out_a=max(out_a,in_);gn=vec3(0.,.5,.8);}}}
  if(out_a<=.004){gl_FragColor=vec4(0.);return;}
  // вспышки, огонь и выстрелы освещают землю
  vec3 base=mix(vec3(dot(col,vec3(.33))),col,.75)+.035*out_a;gn=normalize(gn);
  for(int i=0;i<6;i++){if(L[i].w==0.)continue;vec2 q=L[i].xy-p;float r=length(q)/L[i].z;if(r<1.){float t=(1.-r)*(1.-r);col+=base*C[i]*(t*L[i].w*(.45+.9*max(dot(gn,normalize(vec3(q/L[i].z,.35))),0.)));}}
  col+=snow*out_a*smoothstep(.93,1.,n3)*step(.4,b.b)*step(dep,9.)*.5*step(.5,al);
  gl_FragColor=vec4(min(col,vec3(out_a)),out_a);
}`;
// Небо и горы считаются один раз при загрузке поля
const FAR = HEAD + `uniform vec3 c0,c1,c2,sc,rc;uniform vec4 sun;uniform float kind,layer,seed,snow,lum,cl;uniform vec2 size;
float f5(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p+seed*13.7);p=mat2(1.62,1.18,-1.18,1.62)*p;a*=.5;}return s;}
float rid(vec2 p){float s=0.,a=.5,w=1.;for(int i=0;i<5;i++){float q=1.-abs(n(p+seed*9.1+float(i)*31.)*2.-1.);q*=q;s+=a*q*w;w=clamp(q*1.6,0.,1.);p=mat2(1.7,.9,-.9,1.7)*p;a*=.5;}return s;}
vec2 gP;float peak(float x,float w,float s){float c=floor(x/w),m=0.;for(int i=-1;i<2;i++){float k=c+float(i),r=h1(vec2(k,s)),X=(k+.5+(h1(vec2(k,s+4.))-.5)*.7)*w,d=abs(x-X)/w,q=(.45+.55*r)*(1.-d*(1.05-.25*r));if(q>m){m=q;gP=vec2((x-X)/w,k+r);}}return m;}
// ближние (низкие) пики стоят перед высокими и закрывают их своим склоном
float front(vec2 p,float w,float s,float b0,float amp,float add){float c=floor(p.x/w),best=9.,T=0.;for(int i=-1;i<2;i++){float k=c+float(i),r=h1(vec2(k,s)),X=(k+.5+(h1(vec2(k,s+4.))-.5)*.7)*w,d=abs(p.x-X)/w,t=b0+(.45+.55*r)*(1.-d*(1.05-.25*r))*amp+add;if(t>p.y&&r<best){best=r;T=t;gP=vec2((p.x-X)/w,k+r);}}return T;}
float top(float x){float r=(n(vec2(x*.16,seed*7.+layer*50.))-.5),q=(n(vec2(x*.9,seed*3.+layer*31.))-.5);
  if(kind<.5){float m=peak(x+r*90.,layer<.5?300.:layer<1.5?230.:190.,seed+layer*11.);return (layer<.5?95.+m*335.:layer<1.5?60.+m*250.:28.+m*120.)+r*36.+q*13.;}
  if(kind<1.5){float c=n(vec2(x*.075,seed*11.+layer*40.)),t=smoothstep(.47,.5,c)*.55+smoothstep(.56,.585,c)*.45;return (layer<.5?130.+t*200.:layer<1.5?80.+t*150.:26.+t*78.)+q*9.+r*22.;}
  return (layer<.5?150.:layer<1.5?95.:40.)+(n(vec2(x*.055,seed*5.+layer*60.))-.35)*(layer<.5?330.:layer<1.5?230.:130.)+q*8.;}
void main(){vec2 p=v*size;
  if(layer<-.5){ // небо
    float y=1.-v.y;vec3 c=y<.5?mix(c0,c1,smoothstep(0.,.5,y)):mix(c1,c2,smoothstep(.5,.93,y));vec2 s=vec2(sun.x*size.x,(1.-sun.y)*size.y);float d=length(p-s);
    float hal=exp(-d/(sun.z*1.5))*.55+exp(-d/(sun.z*6.))*.30;c+=sc*hal*(lum>.9?1.:.8);
    float an=atan(p.y-s.y,p.x-s.x);c+=sc*.06*n(vec2(an*46.,3.+seed))*exp(-d/420.);
    vec2 q=vec2(p.x*.20,p.y*.40);float big=f5(q*.55+7.),de=f5(q+vec2(big*24.,0.)),band=smoothstep(.22,.55,v.y)*smoothstep(1.12,.72,v.y);
    float cv=smoothstep(.505,.64,de*.5+big*.52+(band-.8)*.16);vec2 td=normalize(s-p)*vec2(1.,1.6);float de2=f5(q+vec2(big*24.,0.)+td*2.6),li=clamp(.68+(de-de2)*3.2,0.,1.);
    vec3 lo=mix(c0,vec3(1.),.52)*(lum<.9?.45:.95),hi=mix(vec3(1.),sc,.55)*(lum<.9?vec3(.75,.32,.24):vec3(1.04));vec3 cc=mix(lo,hi,li)+sc*exp(-d/170.)*.35;c=mix(c,cc,cv*cl*.92);
    c=mix(c,mix(sc,vec3(1.),.6),smoothstep(sun.z+1.4,sun.z-1.4,d)*(1.-cv*.55));
    c+=(h1(p)-.5)/255.;gl_FragColor=vec4(c,1.);return;}
  float T=top(p.x),tr=0.;
  if(layer>1.5&&cl>1.5){for(int i=0;i<2;i++){float w=6.5+float(i)*4.5,x=p.x/w+float(i)*.37,k=floor(x),r=h1(vec2(k,seed+float(i))),X=(k+.5)*w-float(i)*.37*w,H=w*(1.3+r*2.1),f=abs(fract(x)-.5)*2.,y=p.y-top(X)+3.;if(y<H*(1.-f)*(.86+.14*sin(y*2.4)))tr=1.;}}
  float al=max(smoothstep(-.7,.7,T-p.y),tr);if(al<=0.){gl_FragColor=vec4(0.);return;}
  if(kind<.5){float r=(n(vec2(p.x*.16,seed*7.+layer*50.))-.5),x=p.x+r*90.,ad=r*36.+(n(vec2(p.x*.9,seed*3.+layer*31.))-.5)*13.,t=front(vec2(x,p.y),layer<.5?300.:layer<1.5?230.:190.,seed+layer*11.,layer<.5?95.:layer<1.5?60.:28.,layer<.5?335.:layer<1.5?250.:120.,ad);if(t>0.)T=t;}
  float dep=max(T-p.y,0.),L=sun.x<.5?-1.:1.,z=layer<.5?1.:layer<1.5?1.35:2.;
  // склоны: гребни и промоины сбегают вниз от вершин
  vec2 q=vec2(p.x*.42*z,p.y*.20*z);float r0=rid(q),r1=rid(q+vec2(L*1.5,.9)),lt;
  if(kind<.5){float zz=(n(vec2(p.y*.55*z,gP.y*37.))-.5)*.20+(n(vec2(p.y*2.1*z,gP.y*51.))-.5)*.07,sd=smoothstep(-.012,.012,(gP.x+zz*min(1.,dep/45.))*L);
    // отроги: повторяют излом главного гребня
    float u=fract(abs(gP.x)*4.2-p.y*.0065*z+(n(p*vec2(.5,.8)*z)-.5)*.75),sp=smoothstep(.0,.06,u)*smoothstep(1.,.45,u);
    lt=clamp(mix(.20,.80,sd)+(sp-.42)*mix(.30,.36,sd)*smoothstep(8.,60.,dep)+(r0-r1)*1.25,0.,1.);}
  else{lt=clamp(.55+(r0-r1)*1.7,0.,1.);float sl=(top(p.x+9.)-top(p.x-9.))/18.;lt=clamp(lt-sl*L*.35*exp(-dep/90.),0.,1.);}
  vec3 c=rc*(.52+.72*lt)*(.9+.2*n(p*1.4));
  if(kind>.5&&kind<1.5){float yb=p.y+n(vec2(p.x*.4,5.))*14.;float s=n(vec2(3.,yb*2.3+layer*40.));c*=.76+.5*s;c*=mix(.8,1.,smoothstep(.0,.2,abs(fract(yb/27.)-.5)));}
  if(kind>1.5)c=mix(c,rc*(.7+.5*n(p*vec2(.6,1.6))),.45);
  if(snow>0.&&kind<.5){float lim=(layer<.5?170.:layer<1.5?172.:150.)/snow+(n(p*vec2(.9,.35))-.5)*95.;float s=smoothstep(lim,lim+16.,p.y+(r0-.35)*95.);c=mix(c,mix(vec3(.55,.66,.86),vec3(1.,.985,.96),smoothstep(.22,.7,lt))*(lum<.9?.6:1.),s*.96);}
  if(lum<.9)c+=vec3(.9,.22,.05)*smoothstep(150.,0.,p.y)*(.25+.5*n(p*.7));
  if(tr>.5)c=rc*(.42+.3*n(p*2.));
  float air=(layer<.5?.52:layer<1.5?.30:.08)*(lum<.9?.55:1.),fog=clamp(air+(1.-air)*pow(clamp(1.-p.y/(layer<.5?330.:layer<1.5?230.:130.),0.,1.),1.4)*(layer<.5?.95:layer<1.5?.85:.62)*(lum<.9?.6:1.),0.,1.);
  vec3 hz=mix(c2,c1,.18);c=mix(c,hz,fog);float ds=abs(p.x/size.x-sun.x);c+=sc*exp(-ds*4.)*.10*(1.-layer*.3);
  gl_FragColor=vec4(clamp(c,0.,1.)*al,al);}`;

const TYPE = { 0: 0, 1: 1, 2: 0, 3: 0, 4: 2, 5: 2 };
export class GL {
  constructor(nt) {
    this.ok = false; this.cv = document.createElement('canvas'); const g = this.g = this.cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: false }); if (!g || g.getParameter(g.MAX_TEXTURE_SIZE) < 2048) return;
    const hp = g.getShaderPrecisionFormat(g.FRAGMENT_SHADER, g.HIGH_FLOAT); if (!hp || !hp.precision) return;
    this.cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ok = false; this.lost && this.lost(); });
    try { this.land = this.prog(LAND); this.far = this.prog(FAR); } catch (e) { console.warn(e); return; }
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.disable(g.BLEND); g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
    this.N = this.tex(0, g.REPEAT); g.texImage2D(g.TEXTURE_2D, 0, g.LUMINANCE, 256, 256, 0, g.LUMINANCE, g.UNSIGNED_BYTE, Uint8Array.from(nt, v => v * 255));
    this.A = this.tex(1, g.CLAMP_TO_EDGE); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, W, H, 0, g.RGBA, g.UNSIGNED_BYTE, null); this.B = this.tex(2, g.CLAMP_TO_EDGE); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, W, H, 0, g.RGBA, g.UNSIGNED_BYTE, null); this.ok = !g.getError();
  }
  tex(u, wrap) { const g = this.g, t = g.createTexture(); g.activeTexture(g.TEXTURE0 + u); g.bindTexture(g.TEXTURE_2D, t); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, wrap); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, wrap); return t; }
  prog(fs) {
    const g = this.g, p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, fs]]) { const q = g.createShader(t); g.shaderSource(q, s); g.compileShader(q); if (!g.getShaderParameter(q, g.COMPILE_STATUS)) throw new Error('шейдер: ' + g.getShaderInfoLog(q)); g.attachShader(p, q); }
    g.bindAttribLocation(p, 0, 'a'); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error('шейдер: ' + g.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = g.getUniformLocation(p, n); }
    g.useProgram(p); g.uniform1i(u.N, 0); if (u.A) { g.uniform1i(u.A, 1); g.uniform1i(u.B, 2); } return { p, u };
  }
  size(w, h) { if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; } }
  // слой фона: -1 небо, 0..2 горы от дальних к ближним; возвращает обычный холст
  bake(B, layer, seed, w, h, k) {
    const g = this.g, { p, u } = this.far, c3 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); this.size(Math.max(this.cv.width, w), Math.max(this.cv.height, h)); g.viewport(0, 0, w, h); g.useProgram(p);
    B.sky.forEach((s, i) => g.uniform3fv(u['c' + i], c3(s))); g.uniform3fv(u.sc, c3(B.sun[2])); g.uniform3fv(u.rc, c3(B.rg[Math.max(0, layer)])); g.uniform4f(u.sun, B.sun[0], B.sun[1], B.sun[3], 0); g.uniform1f(u.kind, TYPE[B.i]); g.uniform1f(u.layer, layer); g.uniform1f(u.seed, seed % 97); g.uniform1f(u.snow, B.snow === 2 ? 1.7 : B.snow ? 1 : 0); g.uniform1f(u.lum, B.lum); g.uniform1f(u.cl, layer < 0 ? 1 : B.tree === 'pine' ? 2 : 0); g.uniform2f(u.size, w / k, h / k);
    g.drawArrays(g.TRIANGLES, 0, 3); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(this.cv, 0, this.cv.height - h, w, h, 0, 0, w, h); return c;
  }
  // перенос куска земли в текстуры
  up(w, burn, x0, y0, x1, y1) {
    const M = w.M, g = this.g; x0 = Math.max(0, x0 - 8); x1 = Math.min(W, x1 + 8); y0 = Math.max(0, y0 - 110); y1 = Math.min(H, y1 + 30); const a = x1 - x0, b = y1 - y0; if (a < 1 || b < 1) return; const P = new Uint8Array(a * b * 4), Q = new Uint8Array(a * b * 4), R = 6, X0 = Math.max(0, x0 - R), X1 = Math.min(W, x1 + R), aw = X1 - X0, sum = new Uint16Array(aw * b);
    for (let i = 0; i < aw; i++) { const c = (X0 + i) * H; let s = 0; for (let y = y0 - R; y <= y0 + R; y++) s += y < 0 ? 1 : y < H && M[c + y] ? 1 : 0; for (let y = y0; y < y1; y++) { sum[i * b + y - y0] = s; const q = y + R + 1, z = y - R; s += (q < H && M[c + q] ? 1 : 0) - (z < 0 ? 1 : M[c + z] ? 1 : 0); } }
    const N = (R * 2 + 1) ** 2, col = (x, y) => M[(x < 0 ? 0 : x >= W ? W - 1 : x) * H + y];
    for (let y = y0; y < y1; y++) { let s = 0; for (let q = x0 - R; q <= x0 + R; q++) s += sum[(q < X0 ? 0 : q >= X1 ? aw - 1 : q - X0) * b + y - y0]; for (let x = x0; x < x1; x++) { Q[((y - y0) * a + x - x0) * 4 + 1] = s / N * 255; const q = x + R + 1, z = x - R; s += sum[(q >= X1 ? aw - 1 : q - X0) * b + y - y0] - sum[(z < X0 ? 0 : z - X0) * b + y - y0]; } }
    for (let x = x0; x < x1; x++) {
      let dep = 0; for (let y = y1; y < H && dep < 100 && M[x * H + y]; y++) dep++; let tm = dep ? M[x * H + y1 - 1 + dep] === 5 : false, hg = 99; const c = x * H;
      for (let y = y1 - 1; y >= y0; y--) { const p = c + y, o = ((y - y0) * a + x - x0) * 4, m = M[p]; let n = 0, r = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const q = y + j < 0 ? 3 : y + j >= H ? 0 : col(x + i, y + j); if (q) { n++; if (q === 2) r++; } } P[o] = n * 28.33; Q[o] = n ? r / n * 255 : 0; P[o + 2] = w.back[p]; P[o + 3] = burn[p]; if (m) { if (!dep) tm = m === 5; dep = Math.min(dep + 1, 100); P[o + 1] = 128 + dep; Q[o + 2] = Q[o + 3] = tm && dep < 36 ? 255 : 0; } else { dep = 0; P[o + 1] = 128; } }
      // высота над дёрном для травы
      hg = 99; for (let y = Math.max(0, y0 - 1); y < y1; y++) { if (M[c + y]) hg = M[c + y] === 5 ? 0 : 99; else if (hg < 27) { hg++; if (y >= y0) { const o = ((y - y0) * a + x - x0) * 4; Q[o + 3] = (1 - hg / 27) * 255; Q[o + 2] = 255; } } }
    }
    g.activeTexture(g.TEXTURE1); g.texSubImage2D(g.TEXTURE_2D, 0, x0, y0, a, b, g.RGBA, g.UNSIGNED_BYTE, P); g.activeTexture(g.TEXTURE2); g.texSubImage2D(g.TEXTURE_2D, 0, x0, y0, a, b, g.RGBA, g.UNSIGNED_BYTE, Q);
  }
  // земля в прямоугольнике мира (x, верх y, ширина, высота) на w×h точек
  draw(B, x, y, ww, wh, w, h, t, wind, lights) {
    const g = this.g, { p, u } = this.land, c3 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255); g.viewport(0, 0, w, h); g.useProgram(p); g.uniform4f(u.view, x, y, ww, wh); g.uniform1f(u.px, ww / w); g.uniform1f(u.time, t % 1000); g.uniform1f(u.wind, wind);
    if (this.B0 !== B) { this.B0 = B; for (const [k, v] of [['soil1', B.soil[0]], ['soil2', B.soil[1]], ['rock', B.rock], ['turf1', B.turf[0]], ['turf2', B.turf[1]]]) g.uniform3fv(u[k], c3(v)); const s = B.sun[0] < .5 ? -1 : 1; g.uniform3f(u.sun, .52 * s, .74, .42); g.uniform1f(u.lum, B.lum < .9 ? 1.12 : B.lum * 1.12); g.uniform1f(u.grass, [1, .55, 0, .4, 1.1, 0][B.i]); g.uniform1f(u.snow, B.snow === 2 ? 1 : 0); }
    const a = new Float32Array(24), c = new Float32Array(18); lights.slice(0, 6).forEach((l, i) => { a.set([l.x, l.y, l.r, l.k], i * 4); c.set(c3(l.c), i * 3); }); g.uniform4fv(u.L, a); g.uniform3fv(u.C, c); g.drawArrays(g.TRIANGLES, 0, 3);
  }
}
