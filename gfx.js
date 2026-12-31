/* Rendering engine: atmospheric scattering, volumetric clouds, PBR surface shaders, ambient occlusion,
   bloom, motion blur and colour grading. world.js builds the scene and calls gfx.render(). */
window.createGfx = function (renderer, small, noise) {
  const T = THREE;
  if (!renderer.capabilities.isWebGL2) throw new Error("WebGL 2 is needed");

  /* ---------- tileable 3D noise, worked out in prep.js ---------- */
  const noise3D = (() => {
    const N = 64;
    const t = new T.DataTexture3D(noise, N, N, N); t.onUpdate = () => { t.image = { width: N, height: N, depth: N }; };
    t.format = T.RGBAFormat; t.type = T.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping;
    t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  })();

  const U = {
    uN: { value: noise3D }, uTime: { value: 0 }, uNight: { value: 0 }, uSun: { value: new T.Vector3(0, 1, 0) }, uCam: { value: new T.Vector3() },
    uFogA: { value: new T.Vector3() }, uFogB: { value: new T.Vector3() }, uLight: { value: new T.Vector3(1, 1, 1) },
    uInvVP: { value: new T.Matrix4() }, uPrevVP: { value: new T.Matrix4() }, uShift: { value: 0 }, uTrain: { value: new T.Vector2() },
    uCover: { value: 0.5 }, uGlow: { value: 1 }
  };

  /* ---------- atmosphere: single scattering, Rayleigh + Mie, once in GLSL and once in JS for the fog and sunlight ---------- */
  const AS = small ? 8 : 12, AL = small ? 3 : 4;
  const ATMOS = `
    uniform vec3 uSun; uniform float uNight, uGlow;
    const float RG=6360e3, RA=6420e3; const vec3 BR=vec3(5.5e-6,13e-6,22.4e-6); const float BM=5e-6;
    float toTop(vec3 o,vec3 d){float b=dot(o,d);return -b+sqrt(max(0.,b*b-dot(o,o)+RA*RA));}
    vec3 atmosphere(vec3 d){
      d.y=max(d.y,.004);d=normalize(d);vec3 o=vec3(0.,RG+300.,0.),s=normalize(vec3(uSun.x,max(uSun.y,.012),uSun.z));
      float dt=toTop(o,d)/${AS}.,ms=dot(d,s),oR=0.,oM=0.;vec3 aR=vec3(0.),aM=vec3(0.);
      for(int i=0;i<${AS};i++){vec3 p=o+d*(float(i)+.5)*dt;float h=length(p)-RG,hr=exp(-h/8e3)*dt,hm=exp(-h/1200.)*dt;oR+=hr;oM+=hm;
        float lt=toTop(p,s)/${AL}.,lR=0.,lM=0.;for(int j=0;j<${AL};j++){float g=length(p+s*(float(j)+.5)*lt)-RG;lR+=exp(-g/8e3)*lt;lM+=exp(-g/1200.)*lt;}
        vec3 tr=exp(-(BR*(oR+lR)+BM*1.1*(oM+lM)));aR+=tr*hr;aM+=tr*hm;}
      float g=.78,pR=.0597*(1.+ms*ms),pM=.1194*((1.-g*g)*(1.+ms*ms))/((2.+g*g)*pow(1.+g*g-2.*g*ms,1.5));
      vec3 day=(aR*BR*pR+aM*BM*pM)*21.*uGlow;
      vec3 night=mix(vec3(.05,.07,.16),vec3(.007,.012,.04),pow(clamp(d.y*1.7,0.,1.),.6));
      return day*(1.-uNight)+night*uNight;
    }`;
  const atmosphereJS = (d, s, glow, night) => {
    const RG = 6360e3, RA = 6420e3, BR = [5.5e-6, 13e-6, 22.4e-6], BM = 5e-6;
    const norm = v => { const l = Math.hypot(...v); return v.map(q => q / l); };
    const top = (o, v) => { const b = o[0] * v[0] + o[1] * v[1] + o[2] * v[2]; return -b + Math.sqrt(Math.max(0, b * b - (o[0] ** 2 + o[1] ** 2 + o[2] ** 2) + RA * RA)); };
    d = norm([d[0], Math.max(d[1], 0.004), d[2]]); s = norm([s[0], Math.max(s[1], 0.012), s[2]]);
    const o = [0, RG + 300, 0], dt = top(o, d) / 12, ms = d[0] * s[0] + d[1] * s[1] + d[2] * s[2]; let oR = 0, oM = 0; const aR = [0, 0, 0], aM = [0, 0, 0];
    for (let i = 0; i < 12; i++) {
      const p = o.map((q, k) => q + d[k] * (i + 0.5) * dt), h = Math.hypot(...p) - RG, hr = Math.exp(-h / 8e3) * dt, hm = Math.exp(-h / 1200) * dt; oR += hr; oM += hm;
      const lt = top(p, s) / 4; let lR = 0, lM = 0; for (let j = 0; j < 4; j++) { const g = Math.hypot(...p.map((q, k) => q + s[k] * (j + 0.5) * lt)) - RG; lR += Math.exp(-g / 8e3) * lt; lM += Math.exp(-g / 1200) * lt; }
      for (let k = 0; k < 3; k++) { const tr = Math.exp(-(BR[k] * (oR + lR) + BM * 1.1 * (oM + lM))); aR[k] += tr * hr; aM[k] += tr * hm; }
    }
    const g = 0.78, pR = 0.0597 * (1 + ms * ms), pM = 0.1194 * ((1 - g * g) * (1 + ms * ms)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * ms, 1.5)), n = [0.05, 0.07, 0.16];
    return aR.map((a, k) => (a * BR[k] * pR + aM[k] * BM * pM) * 21 * glow * (1 - night) + n[k] * night);
  };
  const sunColour = s => {
    const y = Math.max(s.y, 0.03), air = 1 / (y + 0.05 * Math.pow(y + 0.09, 0.6) * 1.0), t = [0.045, 0.105, 0.23].map(k => Math.exp(-k * air)), m = Math.max(...t);
    return t.map(v => 0.1 + 0.9 * v / m);
  };

  /* ---------- full-screen passes ---------- */
  const quadCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const quadScene = new T.Scene(); quadScene.add(quad);
  const VS = "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}";
  const COMMON = `varying vec2 v; uniform mat4 uInvVP; uniform vec3 uCam;
    vec3 wpos(vec2 uv,float d){vec4 p=uInvVP*vec4(vec3(uv,d)*2.-1.,1.);return p.xyz/p.w;}
    float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
    float railZ(float x){return 11.*sin(x/95.)+4.*sin(x/43.);}`;
  const pass = (fs, uniforms = {}) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: { ...U, ...uniforms }, depthTest: false, depthWrite: false });
  const draw = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); };
  const rt = o => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, stencilBuffer: false, ...o });

  const sceneRT = new (window.NOCARD ? T.WebGLRenderTarget : T.WebGLMultisampleRenderTarget)(4, 4, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, stencilBuffer: false });
  sceneRT.samples = window.PHONE ? 2 : 4; /* smooth edges */ sceneRT.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType); sceneRT.depthTexture.minFilter = sceneRT.depthTexture.magFilter = T.NearestFilter;
  let skyA = rt(), skyB = rt(); const aoRT = rt({ type: T.UnsignedByteType }), compRT = rt(), bloomA = rt(), bloomB = rt();

  /* sky + ray-marched clouds, accumulated over frames */
  const skyMat = pass(`${ATMOS}${COMMON} uniform highp sampler3D uN; uniform sampler2D tPrev,tDepth; uniform vec2 uTexel; uniform mat4 uPrevVP; uniform float uTime,uCover,uFrame,uKeep; uniform vec3 uLight;
    const float H0=300.,H1=640.;
    float dens(vec3 p,bool fine){
      float h=(p.y-H0)/(H1-H0);if(h<0.||h>1.)return 0.;
      vec3 q=p+vec3(uTime*3.,0.,uTime*1.2);
      float w=textureLod(uN,vec3(q.x*.00021,.37,q.z*.00021),0.).b;
      float cov=clamp(uCover+(w-.5)*2.4,0.,1.);
      float b=textureLod(uN,q*vec3(.00085,.0011,.00085),0.).r;
      float shape=smoothstep(0.,.12,h)*smoothstep(1.,.35,h);
      float d=(b*shape-(1.-cov)*.82)*2.4;if(d<=0.)return 0.;
      if(fine){float e=textureLod(uN,q*.0056,0.).g*.65+textureLod(uN,q*.014,0.).g*.35;d-=e*.42*(1.-min(1.,d));}
      return clamp(d,0.,1.);
    }
    float hg(float m,float g){return .0796*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5);}
    float hash(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
    void main(){
      ${small ? `vec2 q1=uTexel*1.6,q2=vec2(q1.x,-q1.y);
      if(max(max(texture2D(tDepth,v+q1).r,texture2D(tDepth,v-q1).r),max(texture2D(tDepth,v).r,max(texture2D(tDepth,v+q2).r,texture2D(tDepth,v-q2).r)))<1.){gl_FragColor=vec4(0.);return;}` : ""}
      vec3 d=normalize(wpos(v,1.)-uCam);vec3 col=atmosphere(vec3(d.x,max(d.y,0.)+.13*smoothstep(25.,70.,uCam.y),d.z));
      vec3 s=normalize(uSun);float ms=dot(d,s);
      col+=uLight*(smoothstep(.99965,.99985,ms)*30.+pow(max(ms,0.),900.)*1.6)*(1.-uNight);
      if(uNight>.02){vec3 q=d*170.,i=floor(q);float st=step(.9955,hash(i))*smoothstep(.45,.05,length(fract(q)-.5));
        col+=st*uNight*uNight*smoothstep(.03,.25,d.y)*(.3+hash(i+7.)*1.4);
        vec3 mo=normalize(vec3(-.32,.3,-1.));float mm=dot(d,mo);col+=vec3(.75,.82,1.)*uNight*(smoothstep(.99955,.9997,mm)*2.2+pow(max(mm,0.),400.)*.16);}
      if(d.y>.015){
        vec3 ls=uNight>.5?normalize(vec3(-.32,.3,-1.)):normalize(vec3(s.x,max(s.y,.08),s.z));
        float ta=(H0-uCam.y)/d.y,tb=min((H1-uCam.y)/d.y,ta+2600.);
        if(ta<9000.){
          const int ST=${small ? 14 : 22};float dt=(tb-ta)/float(ST),t=ta+dt*fract(ign(gl_FragCoord.xy)+uFrame*.618),Tr=1.;vec3 L=vec3(0.);
          float m=dot(d,ls),ph=mix(hg(m,.62),hg(m,-.18),.5)*12.566;
          vec3 amb=mix(atmosphere(vec3(0.,1.,0.))*1.5+atmosphere(vec3(d.x,.12,d.z))*.55,vec3(.02,.028,.06),uNight);
          vec3 lc=uNight>.5?vec3(.05,.065,.12):uLight*2.3;
          for(int i=0;i<ST;i++){vec3 p=uCam+d*t;float q=dens(p,true);
            if(q>.004){${small ? "float o=0.,ds=34.;for(int j=0;j<2;j++){p+=ls*ds;o+=dens(p,false)*ds;ds*=2.3;}" : "float o=0.,ds=22.;for(int j=0;j<3;j++){p+=ls*ds;o+=dens(p,false)*ds;ds*=2.;}"}
              float h=(uCam.y+d.y*t-H0)/(H1-H0);
              float be=max(exp(-o*.035),exp(-o*.009)*.36),pw=1.-exp(-q*7.);
              vec3 e=lc*be*mix(.55,1.,pw)*ph+amb*(.42+.58*h);
              float a=exp(-q*dt*.034);L+=Tr*(1.-a)*e;Tr*=a;if(Tr<.02)break;}
            t+=dt;}
          float f=exp(-ta*.00023)*smoothstep(.015,.07,d.y);
          col=mix(col,col*Tr+L,f);
        }
      }
      vec4 pc=uPrevVP*vec4(uCam+d*9000.,1.);vec2 pu=pc.xy/pc.w*.5+.5;
      if(uKeep>0.&&pc.w>0.&&all(greaterThan(pu,vec2(0.)))&&all(lessThan(pu,vec2(1.)))){vec4 pr=texture2D(tPrev,pu);col=mix(col,pr.rgb,uKeep*step(.99,pr.a));}
      gl_FragColor=vec4(col,1.);
    }`, { tPrev: { value: null }, tDepth: { value: small ? sceneRT.depthTexture : null }, uTexel: { value: new T.Vector2() }, uFrame: { value: 0 }, uKeep: { value: 0 } });

  /* ambient occlusion from depth */
  const aoMat = pass(`${COMMON} uniform sampler2D tDepth; uniform vec2 uPx;
    void main(){float d=texture2D(tDepth,v).r;if(d>=1.){gl_FragColor=vec4(1.);return;}
      vec3 p=wpos(v,d);float dist=length(p-uCam);
      vec3 px=wpos(v+vec2(uPx.x,0.),texture2D(tDepth,v+vec2(uPx.x,0.)).r)-p,nx=p-wpos(v-vec2(uPx.x,0.),texture2D(tDepth,v-vec2(uPx.x,0.)).r);
      vec3 py=wpos(v+vec2(0.,uPx.y),texture2D(tDepth,v+vec2(0.,uPx.y)).r)-p,ny=p-wpos(v-vec2(0.,uPx.y),texture2D(tDepth,v-vec2(0.,uPx.y)).r);
      vec3 n=normalize(cross(dot(px,px)<dot(nx,nx)?px:nx,dot(py,py)<dot(ny,ny)?py:ny));
      float a=ign(gl_FragCoord.xy)*6.283,r=min(2.1/dist*1.1,.12),o=0.;
      for(int i=0;i<12;i++){float k=(float(i)+.5)/12.;a+=2.39996;vec2 q=v+vec2(cos(a)*uPx.y/uPx.x*0.+cos(a)*uPx.x/uPx.y,sin(a))*r*sqrt(k);
        vec3 w=wpos(q,texture2D(tDepth,q).r)-p;float l=length(w);o+=max(0.,dot(w/max(l,1e-3),n)-.09)*smoothstep(3.6,.4,l);}
      gl_FragColor=vec4(vec3(mix(clamp(1.-o/12.*2.3,0.,1.),1.,smoothstep(55.,130.,dist))),1.);}`, { tDepth: { value: sceneRT.depthTexture }, uPx: { value: new T.Vector2() } });

  /* join scene, sky, occlusion and aerial perspective; alpha marks the train for the motion blur */
  const compMat = pass(`${COMMON} uniform sampler2D tScene,tDepth,tSky,tAO; uniform vec2 uPx; uniform vec3 uFogA,uFogB,uSun; uniform vec2 uTrain; uniform float uNight;
    void main(){vec4 c=texture2D(tScene,v);float d=texture2D(tDepth,v).r,a=clamp(c.a,0.,1.),m=0.;vec3 col=c.rgb;
      if(d<1.){vec3 p=wpos(v,d),r=p-uCam;float D=length(r);r/=D;
        ${small ? "" : "float ao=0.;for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)ao+=texture2D(tAO,v+vec2(float(i),float(j))*uPx*2.3).r;ao/=9.;col*=mix(vec3(.16,.17,.2),vec3(1.),ao);"}
        float h=exp(-max(p.y,0.)*.006);vec3 e=exp(-max(D-22.,0.)*vec3(.0005,.00078,.00125)*(.45+.9*h)*(1.+uNight*1.1)*(1.-.6*smoothstep(25.,70.,uCam.y)));
        vec3 f=mix(uFogA,uFogB,pow(max(dot(r,normalize(vec3(uSun.x,0.,uSun.z))),0.),5.));
        col=col*e+f*(1.-e)*a;
        m=step(abs(p.z-railZ(p.x)),1.95)*step(-.1,p.y)*step(p.y,6.1)*step(uTrain.x,p.x)*step(p.x,uTrain.y);}
      gl_FragColor=vec4(col+texture2D(tSky,v).rgb*(1.-a),m);}`,
    { tScene: { value: sceneRT.texture }, tDepth: { value: sceneRT.depthTexture }, tSky: { value: null }, tAO: { value: aoRT.texture }, uPx: { value: new T.Vector2() } });

  const brightMat = pass(`varying vec2 v;uniform sampler2D t;uniform vec2 uPx;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec3 s=min(texture2D(t,v+(vec2(float(i/2),float(i-2*(i/2)))-.5)*uPx*3.).rgb,vec3(14.));c+=s*smoothstep(.95,2.2,max(s.r,max(s.g,s.b)));}gl_FragColor=vec4(c*.25,1.);}`, { t: { value: compRT.texture }, uPx: { value: new T.Vector2() } });
  const blurMat = pass(`varying vec2 v;uniform sampler2D t;uniform vec2 uDir;void main(){vec3 c=texture2D(t,v).rgb*.14;for(int i=1;i<9;i++){float f=float(i),w=exp(-f*f*.045)*.115;c+=(texture2D(t,v+uDir*f*1.5).rgb+texture2D(t,v-uDir*f*1.5).rgb)*w;}gl_FragColor=vec4(c,1.);}`, { t: { value: null }, uDir: { value: new T.Vector2() } });

  /* camera motion blur (the train keeps sharp because its own movement is subtracted), bloom, ACES film curve, grade */
  const finalMat = pass(`${COMMON} uniform sampler2D t,tBloom,tDepth; uniform mat4 uPrevVP; uniform float uShift,uBlur,uExp,uSat,uCon,uTime; uniform vec3 uLow,uHigh; uniform vec2 uPx;
    vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
    float lu(vec3 c){float l=dot(c,vec3(.3,.59,.11));return l/(1.+l);}
    void main(){vec4 c=texture2D(t,v);
      ${small ? `float nw=lu(texture2D(t,v-uPx).rgb),ne=lu(texture2D(t,v+vec2(uPx.x,-uPx.y)).rgb),sw=lu(texture2D(t,v+vec2(-uPx.x,uPx.y)).rgb),se=lu(texture2D(t,v+uPx).rgb),mm=lu(c.rgb),lo=min(mm,min(min(nw,ne),min(sw,se))),hi=max(mm,max(max(nw,ne),max(sw,se)));
      if(hi-lo>max(.02,hi*.1)){vec2 g=vec2((sw+se)-(nw+ne),(nw+sw)-(ne+se));g=clamp(g/(min(abs(g.x),abs(g.y))+max((nw+ne+sw+se)*.03,.004)),-6.,6.)*uPx;
        vec3 A=.5*(texture2D(t,v-g/6.).rgb+texture2D(t,v+g/6.).rgb),B=A*.5+.25*(texture2D(t,v-g*.5).rgb+texture2D(t,v+g*.5).rgb);float lb=lu(B);c.rgb=lb<lo||lb>hi?A:B;}` : `float d=texture2D(tDepth,v).r;vec3 p=wpos(v,min(d,.99999));
      if(c.a>.5)p-=vec3(uShift,0.,railZ(p.x)-railZ(p.x-uShift));
      vec4 q=uPrevVP*vec4(p,1.);vec2 vel=(v-(q.xy/q.w*.5+.5))*uBlur;float l=length(vel);if(l>.035)vel*=.035/l;
      if(l>uPx.x*.6){vec3 s=c.rgb;float w=1.,j=ign(gl_FragCoord.xy)-.5;
        for(int i=0;i<11;i++){vec4 k=texture2D(t,v+vel*((float(i)+j+.5)/11.-.5));float g=abs(k.a-c.a)>.5?0.:1.;s+=k.rgb*g;w+=g;}c.rgb=s/w;}`}
      vec3 x=(c.rgb+texture2D(tBloom,v).rgb*.4)*uExp*.66;
      vec2 e=v-.5;x*=1.-dot(e,e)*.5;
      x=aces(x);float y=dot(x,vec3(.2126,.7152,.0722));
      x=mix(vec3(y),x,uSat);x=pow(max(x,0.),vec3(1.)/(vec3(1.)));
      x+=uLow*(1.-y)*(1.-y)*.055+uHigh*y*(1.-y)*.16;
      x=pow(clamp(x,0.,1.),vec3(.4545));x=mix(x,x*x*(3.-2.*x),uCon);
      x+=(fract(sin(dot(gl_FragCoord.xy+fract(uTime)*91.,vec2(12.9898,78.233)))*43758.5453)-.5)*.014;
      gl_FragColor=vec4(x,1.);}`,
    { t: { value: compRT.texture }, tBloom: { value: bloomA.texture }, tDepth: { value: sceneRT.depthTexture }, uPx: { value: new T.Vector2() }, uBlur: { value: 0 }, uExp: { value: 1 }, uSat: { value: 1 }, uCon: { value: 0.2 }, uLow: { value: new T.Vector3() }, uHigh: { value: new T.Vector3() } });

  /* ---------- light from the sky (image-based lighting) ---------- */
  const pmrem = new T.PMREMGenerator(renderer), envScene = new T.Scene(); let envRT = null;
  envScene.add(new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.ShaderMaterial({
    side: T.BackSide, uniforms: U, vertexShader: "varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `${ATMOS} varying vec3 p; uniform vec3 uLight; uniform highp sampler3D uN;
      void main(){vec3 d=normalize(p);vec3 c=atmosphere(d)*1.12;
        float k=smoothstep(.5,.62,texture(uN,vec3(d.x/(abs(d.y)+.3)*.35,.3,d.z/(abs(d.y)+.3)*.35)).b)*smoothstep(.03,.25,d.y);
        c=mix(c,mix(uLight*1.15,vec3(.03,.04,.08),uNight),k*.6);
        vec3 g=mix(vec3(.2,.19,.11)*uLight*(.25+max(uSun.y,0.)),vec3(.012,.014,.026),uNight);
        c=mix(g,c,smoothstep(-.03,.03,d.y));c+=uNight*vec3(.07,.045,.02)*smoothstep(.25,0.,abs(d.y));
        gl_FragColor=vec4(c,1.);
        #include <encodings_fragment>
      }`
  })));
  const relight = scene => { const n = pmrem.fromScene(envScene, 0.02, 0.1, 100); scene.environment = n.texture; if (envRT) envRT.dispose(); envRT = n; };

  /* ---------- PBR surfaces ---------- */
  const BUMP = `vec3 bump(vec3 N,vec3 P,float h){vec3 a=dFdx(P),b=dFdy(P),r1=cross(b,N),r2=cross(N,a);float t=dot(a,r1);vec3 g=sign(t)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(t)*N-g);}`;
  const variants = new Map(); /* materials with the same recipe share one graphics program */
  const inject = (m, vHead, vBody, fHead, fColor, fNormal = "", fEmit = "", rough = false) => {
    const recipe = [vHead, vBody, fHead, fColor, fNormal, fEmit, rough].join("|"); if (!variants.has(recipe)) variants.set(recipe, "surface" + variants.size); const key = variants.get(recipe); m.customProgramCacheKey = () => key;
    m.onBeforeCompile = s => {
      if (rough) s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_maps>", T.ShaderChunk.lights_fragment_maps.replace(/radiance \+= getLightProbeIndirectRadiance\([^;]*;/, "radiance += iblIrradiance * RECIPROCAL_PI;"));
      Object.assign(s.uniforms, { uN: U.uN, uTime: U.uTime, uNight: U.uNight });
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\nuniform float uTime;${vHead}`).replace("#include <begin_vertex>", `#include <begin_vertex>\n${vBody}`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nuniform highp sampler3D uN;uniform float uTime,uNight;${BUMP}${fHead}`)
        .replace("#include <color_fragment>", `#include <color_fragment>\nfloat R_=roughness,M_=metalness,H_=0.;vec3 E_=vec3(0.);${fColor}`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor=R_;").replace("#include <metalnessmap_fragment>", "float metalnessFactor=M_;")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\nnormal=bump(normal,-vViewPosition,H_);${fNormal}`)
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=E_;${fEmit}`);
    };
    return m;
  };

  /* One material for every man-made thing. Each vertex carries roughness, metalness and a surface type:
     0 plain, 1 weathered paint, 2 concrete, 3 earth and asphalt, 4 stone blocks, 5 always-lit lamp, 6 rubber, 7 building facade, 8 roof tiles, 9 wood */
  const solid = inject(new T.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 0.75 }),
    "attribute vec3 pbr;varying vec3 vPbr,vO,vNo;", "vPbr=pbr;vO=position;vNo=normal;",
    `varying vec3 vPbr,vO,vNo;float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}`,
    `R_=vPbr.x;M_=vPbr.y;int K=int(vPbr.z*10.+.5);vec3 an=abs(vNo);
     vec2 w2=an.y>.6?vO.xz:(an.x>an.z?vO.zy:vO.xy);
     float cd=length(vViewPosition),fa=smoothstep(35.,120.,cd),fb=smoothstep(12.,60.,cd);vec4 na=texture(uN,vO*.07),nb=mix(texture(uN,vO*.43),vec4(.5),fa*.8),nc=mix(texture(uN,vO*1.9),vec4(.5),fb);
     if(K==1){float dirt=smoothstep(.42,.75,nb.b*.6+na.b*.5)*smoothstep(3.2,.4,vO.y)*.55+smoothstep(.62,.8,nc.b)*.12;
       diffuseColor.rgb=mix(diffuseColor.rgb*(.93+.14*na.b),vec3(.17,.13,.09),dirt);R_=mix(R_+.1*(nb.b-.5),.85,dirt);M_*=1.-dirt;H_=nc.b*.0015;}
     else if(K==2){float s=smoothstep(.45,.8,texture(uN,vec3(vO.x*.5,vO.y*.04,vO.z*.5)).b);diffuseColor.rgb*=(.62+.5*nb.b+.2*nc.a)*(1.-.35*s*(1.-an.y));H_=(nc.b+nb.b*2.)*.018*(1.-fa);}
     else if(K==3){diffuseColor.rgb*=.5+.7*nb.b+.35*nc.a;H_=(nc.b*1.2+nb.b*2.)*.06*(1.-fa);}
     else if(K==4){vec2 q=w2/vec2(1.5,.62);q.x+=.5*mod(floor(q.y),2.);vec2 f=fract(q),e=min(f,1.-f)*vec2(1.5,.62);float mo=smoothstep(.015,.07,min(e.x,e.y)),r=h21(floor(q));
       diffuseColor.rgb*=mix(.42,.62+.42*r+.3*(nb.b-.3),mo);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.16,.07),smoothstep(.55,.8,na.b)*smoothstep(-2.,-13.,vO.y)*.6);H_=mo*.07+nc.b*.05+nb.b*.05;}
     else if(K==5){E_=diffuseColor.rgb*5.;}
     else if(K==6){diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.15,.1),smoothstep(.45,.7,nb.b)*.5);H_=nc.b*.012;}
     else if(K==7&&an.y<.5){vec2 q=w2/vec2(2.1,3.1),f=fract(q),c=floor(q);float wi=step(.16,f.x)*step(f.x,.86)*step(.2,f.y)*step(f.y,.82),r=h21(c+floor(vO.z*.06)*17.),g=h21(floor(c*vec2(.34,1.))+3.);
       diffuseColor.rgb*=.7+.45*nb.b;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.05,.07),wi);R_=mix(.8,.12,wi);M_=wi*.35;
       float on=step(.5,r*.6+g*.4);vec3 lc=mix(vec3(1.,.62,.28),vec3(.75,.86,1.),step(.82,h21(c+9.)));E_=lc*wi*on*uNight*(.55+1.5*h21(c+4.))*(.55+.45*smoothstep(.1,.8,f.y));H_=wi*-.06;}
     else if(K==8){vec2 q=vec2(vO.x/.5,vO.y/.42);q.x+=.5*mod(floor(q.y),2.);vec2 f=fract(q);H_=(f.y*.09+.05*sin(f.x*3.14));diffuseColor.rgb*=.6+.45*h21(floor(q))+.2*nb.b-(1.-f.y)*.14;}
     else if(K==9){float g=texture(uN,vec3(vO.x*.25,vO.y*3.,vO.z*3.)).b;diffuseColor.rgb*=.55+.8*g;H_=g*.02;}`);

  const land = inject(new T.MeshStandardMaterial({ roughness: 1, metalness: 0 }),
    "attribute vec3 zone;varying vec3 vZ,vW,vWn;", "vZ=zone;vW=position;vWn=normal;", "varying vec3 vZ,vW,vWn;",
    `float cd=length(vViewPosition);vec4 a=texture(uN,vW*.011),b=texture(uN,vW*.06),c=mix(texture(uN,vW*.34),vec4(.5),.75*smoothstep(60.,190.,cd)),e=texture(uN,vW*1.7);float ne=1.-smoothstep(25.,110.,cd);
     float ny=normalize(vWn).y,rk=smoothstep(.87,.7,ny+(b.b-.5)*.28+(c.b-.5)*.14);
     vec3 gr=mix(vec3(.052,.088,.022),vec3(.125,.15,.042),clamp(b.b*1.5-.3,0.,1.));gr=mix(gr,vec3(.2,.17,.075),smoothstep(.5,.72,a.b)*.55);gr*=.62+.55*c.b+.4*(e.a-.4)*ne;
     float st=.5+.5*sin(vW.y*.75+b.b*9.+vW.x*.02);vec3 ro=mix(vec3(.13,.115,.1),vec3(.29,.26,.225),st*.55+c.b*.45)*(.55+.75*c.b);
     vec3 sa=mix(vec3(.42,.27,.12),vec3(.6,.42,.21),c.b)*(.72+.4*b.b),di=mix(vec3(.16,.09,.045),vec3(.27,.165,.085),c.b)*(.6+.65*b.b),as=vec3(.075,.078,.085)*(.7+.6*c.b);
     vec3 g=mix(gr,sa,smoothstep(.25,.7,vZ.x+(b.b-.5)*.5));g=mix(g,di,smoothstep(.25,.7,vZ.y+(b.b-.5)*.6));g=mix(g,as,smoothstep(.35,.6,vZ.z));
     float bank=smoothstep(-9.,-13.,vW.y);g=mix(g,vec3(.2,.17,.12)*(.6+.6*c.b),bank);
     g=mix(g,ro,rk*(1.-vZ.x*.7));float sn=smoothstep(58.,82.,vW.y+(b.b-.5)*46.)*smoothstep(.56,.78,ny+(c.b-.5)*.2);g=mix(g,vec3(.82,.86,.92),sn);
     diffuseColor.rgb=g;R_=mix(mix(.95,.82,rk),.55,sn);
     H_=(b.b*1.5*(.3+rk)+c.b*(.35+rk*.7)*(1.-smoothstep(50.,150.,cd)))*(1.-sn*.75)*(1.-.75*vZ.z)+e.b*.09*ne;`, "", "", true);

  const water = inject(new T.MeshStandardMaterial({ color: 0x06191b, roughness: 0.05, metalness: 0 }), "varying vec3 vW;", "vW=(modelMatrix*vec4(position,1.)).xyz;", "varying vec3 vW;",
    `float w=texture(uN,vec3(vW.xz*.06+uTime*vec2(.012,.02),uTime*.02)).b+.5*texture(uN,vec3(vW.xz*.19-uTime*vec2(.03,.01),uTime*.04)).b;H_=w*.85*(1.-smoothstep(60.,260.,length(vViewPosition))*.7);diffuseColor.rgb*=1.;`);

  const foliage = map => {
    const m = inject(new T.MeshStandardMaterial({ map, alphaTest: 0.38, side: T.DoubleSide, vertexColors: true, roughness: 0.82 }), "varying vec3 vO;",
      `vO=position;
       #ifdef USE_INSTANCING
       float ph=instanceMatrix[3].x*.37+instanceMatrix[3].z*.21;transformed.x+=sin(uTime*1.3+ph+position.y*.5)*.035*position.y*.6;transformed.z+=cos(uTime*1.7+ph)*.02*position.y*.6;
       #endif`, "varying vec3 vO;", "", "diffuseColor.a=1.;normal=normalize(vNormal);",
      `
       #if NUM_DIR_LIGHTS > 0
       totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,1.05,.5)*directionalLights[0].color*pow(max(dot(-normalize(vViewPosition),directionalLights[0].direction),0.),3.)*.35;
       #endif`, true);
    return m;
  };

  /* Repeated objects get their own copy of a material: switching one material between single and repeated objects costs time in every frame. */
  const copies = new Map(), repeated = m => {
    if (!copies.has(m)) { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; if (m.emissive) Object.defineProperty(c, "emissiveIntensity", { get: () => m.emissiveIntensity, set: () => 0 }); copies.set(m, c); }
    return copies.get(m);
  };

  /* ---------- frame ---------- */
  const P = new T.Vector2(); let W = 4, H = 4, frame = 0; const VP = new T.Matrix4();
  const passes = [skyMat, compMat, brightMat, blurMat, finalMat]; if (!small) passes.push(aoMat);
  const api = {
    /* ask the browser to build the full-screen programs, without waiting for them */
    warm() { for (const p of pmrem._blurMaterial ? [...passes, pmrem._blurMaterial] : passes) { quad.material = p; renderer.compile(quadScene, quadCam); } renderer.compile(envScene, quadCam); },
    U, repeated, solid, land, water, foliage, atmosphereJS, sunColour, relight,
    resize(w, h) {
      W = Math.max(4, Math.round(w)); H = Math.max(4, Math.round(h)); sceneRT.setSize(W, H); compRT.setSize(W, H);
      const k = small ? 0.3 : 0.36, sw = Math.round(W * k), sh = Math.round(H * k); skyA.setSize(sw, sh); skyB.setSize(sw, sh); skyMat.uniforms.uTexel.value.set(1 / sw, 1 / sh);
      aoRT.setSize(W >> 1, H >> 1); bloomA.setSize(W >> 2, H >> 2); bloomB.setSize(W >> 2, H >> 2);
      aoMat.uniforms.uPx.value.set(2 / W, 2 / H); compMat.uniforms.uPx.value.set(2 / W, 2 / H); brightMat.uniforms.uPx.value.set(1 / W, 1 / H); finalMat.uniforms.uPx.value.set(1 / W, 1 / H); frame = 0;
    },
    render(scene, camera, o) {
      camera.updateMatrixWorld(); VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); U.uInvVP.value.copy(VP).invert(); U.uCam.value.copy(camera.position);
      if (!frame) U.uPrevVP.value.copy(VP);
      renderer.autoClear = false;
      const sky = () => { skyMat.uniforms.tPrev.value = skyB.texture; skyMat.uniforms.uFrame.value = frame % 64; skyMat.uniforms.uKeep.value = frame ? 0.86 : 0; draw(skyMat, skyA); }; if (!small) sky();
      renderer.setRenderTarget(sceneRT); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, camera);
      if (small) sky(); else draw(aoMat, aoRT);
      compMat.uniforms.tSky.value = skyA.texture; draw(compMat, compRT);
      draw(brightMat, bloomA); const b = blurMat.uniforms;
      for (const r of small ? [1.8] : [1, 2.6]) { b.t.value = bloomA.texture; b.uDir.value.set(4 * r / W, 0); draw(blurMat, bloomB); b.t.value = bloomB.texture; b.uDir.value.set(0, 4 * r / H); draw(blurMat, bloomA); }
      const f = finalMat.uniforms; f.uBlur.value = o.blur; f.uExp.value = o.exposure; f.uSat.value = o.saturation; f.uCon.value = o.contrast; f.uLow.value.set(...o.low); f.uHigh.value.set(...o.high);
      draw(finalMat, null);
      [skyA, skyB] = [skyB, skyA]; U.uPrevVP.value.copy(VP); frame++;
    }
  };
  return api;
};
