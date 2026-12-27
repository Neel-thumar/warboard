// Runs in the browser: carves the set (signed distances), lights it with a small path tracer, and returns sheets.
const CELL = { w: 1, h: 1.06, foot: 0.07 }, TILT = (12 * Math.PI) / 180;

// ----- turned profiles: radius over height, in squares -----
class Turn {
  constructor() { this.p = [[0, 0]]; }
  get at() { return this.p[this.p.length - 1]; }
  L(r, y) { this.p.push([r, y]); return this; }
  Q(cr, cy, r, y) { const [a, b] = this.at; for (let i = 1; i <= 14; i++) { const u = i / 14, v = 1 - u; this.p.push([v * v * a + 2 * u * v * cr + u * u * r, v * v * b + 2 * u * v * cy + u * u * y]); } return this; }
  /** A half-round bead up to this point. */
  B(r, y, k = 1) { const [a, b] = this.at, mx = (a + r) / 2, my = (b + y) / 2, dx = (r - a) / 2, dy = (y - b) / 2; for (let i = 1; i <= 12; i++) { const t = Math.PI * (1 - i / 12); this.p.push([mx + Math.cos(t) * dx + Math.sin(t) * dy * k, my + Math.cos(t) * dy - Math.sin(t) * dx * k]); } return this; }
  ball(y, rad, from) { for (let i = 0; i <= 26; i++) { const t = from + (Math.PI - from) * (i / 26); this.p.push([Math.max(0, Math.sin(t) * rad), y - Math.cos(t) * rad]); } return this; }
  foot(R) { return this.L(R, 0).B(R * 0.985, 0.05, 0.9).L(R * 0.93, 0.056).Q(R * 0.9, 0.1, R * 0.7, 0.112).L(R * 0.7, 0.12).B(R * 0.67, 0.145, 1); }
}
const P = {
  k: new Turn().foot(0.255).Q(0.092, 0.22, 0.083, 0.45).L(0.137, 0.466).B(0.135, 0.496).L(0.094, 0.503).L(0.112, 0.514).B(0.11, 0.535).L(0.086, 0.54).Q(0.092, 0.62, 0.143, 0.7).B(0.136, 0.724, 1).Q(0.11, 0.765, 0.04, 0.775).L(0.046, 0.782).B(0.03, 0.8).L(0, 0.802),
  q: new Turn().foot(0.25).Q(0.09, 0.21, 0.078, 0.41).L(0.13, 0.425).B(0.128, 0.454).L(0.088, 0.461).L(0.106, 0.471).B(0.104, 0.491).L(0.078, 0.496).Q(0.082, 0.59, 0.168, 0.715).L(0.146, 0.722).Q(0.125, 0.678, 0.095, 0.69).Q(0.06, 0.733, 0.022, 0.737).ball(0.765, 0.035, 0.68).L(0, 0.8),
  b: new Turn().foot(0.235).Q(0.082, 0.2, 0.07, 0.36).L(0.12, 0.374).B(0.118, 0.4).L(0.08, 0.406).L(0.095, 0.415).B(0.093, 0.434).L(0.066, 0.438).Q(0.142, 0.49, 0.126, 0.56).Q(0.104, 0.645, 0.022, 0.692).ball(0.717, 0.032, 0.72).L(0, 0.749),
  r: new Turn().foot(0.245).Q(0.127, 0.205, 0.121, 0.385).L(0.16, 0.4).B(0.158, 0.428).L(0.136, 0.434).Q(0.14, 0.462, 0.19, 0.478).L(0.192, 0.605).L(0.13, 0.605).L(0.13, 0.535).L(0, 0.535),
  p: new Turn().foot(0.205).Q(0.075, 0.19, 0.063, 0.31).L(0.113, 0.324).B(0.109, 0.35).L(0.06, 0.357).ball(0.447, 0.104, 0.55).L(0, 0.551),
  n: new Turn().foot(0.245).L(0.165, 0.155).L(0, 0.162),
};
const seg = (x, y, a, b) => { const ex = b[0] - a[0], ey = b[1] - a[1], wx = x - a[0], wy = y - a[1], t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1))); return Math.hypot(wx - ex * t, wy - ey * t); };
const polygon = (x, y, p) => { let d = 9, s = 1; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { d = Math.min(d, seg(x, y, p[j], p[i])); const a = p[i], b = p[j]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) s = -s; } return s * d; };
const LW = 192, LH = 448; // r 0..0.36, y -0.02..0.86
const lathe = (t) => { const p = [...t.p, ...t.p.slice().reverse().map(([r, y]) => [-r, y])], d = new Float32Array(LW * LH); for (let j = 0; j < LH; j++) for (let i = 0; i < LW; i++) d[j * LW + i] = polygon((i / (LW - 1)) * 0.36, -0.02 + (j / (LH - 1)) * 0.88, p); return d; };

// ----- the knight's head: an outline and how far it stands out of the plane -----
function smooth(points) { // Catmull-Rom; a third number marks a corner
  const out = [], n = points.length;
  for (let i = 0; i < n; i++) {
    const p1 = points[i], p2 = points[(i + 1) % n], p0 = p1[2] ? p1 : points[(i - 1 + n) % n], p3 = p2[2] ? p2 : points[(i + 2) % n];
    for (let k = 0; k < 10; k++) { const u = k / 10, f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3); out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]); }
  }
  return out;
}
const HEAD = smooth([
  [-0.158, 0.15, 1], [-0.152, 0.2], [-0.112, 0.262], [-0.07, 0.318], [-0.062, 0.36], [-0.092, 0.387], [-0.14, 0.378], [-0.182, 0.352], [-0.222, 0.345], [-0.25, 0.362],
  [-0.247, 0.385], [-0.272, 0.402], [-0.28, 0.437], [-0.262, 0.474], [-0.222, 0.522], [-0.184, 0.574], [-0.15, 0.622], [-0.112, 0.655], [-0.1, 0.7], [-0.078, 0.752, 1],
  [-0.045, 0.71], [-0.022, 0.688], [0.03, 0.682], [0.092, 0.645], [0.142, 0.578], [0.17, 0.492], [0.18, 0.4], [0.176, 0.3], [0.166, 0.22], [0.166, 0.15, 1],
]);
const MANE = smooth([[-0.05, 0.69, 1], [0.01, 0.645], [0.055, 0.58], [0.078, 0.5], [0.08, 0.41], [0.092, 0.31], [0.12, 0.215], [0.135, 0.16, 1], [0.3, 0.16, 1], [0.3, 0.8, 1], [-0.05, 0.8, 1]]);
const NW = 384, NH = 480; // x -0.34..0.26, y 0.1..0.85 -> r: distance, g: height
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function head() {
  const d = new Float32Array(NW * NH * 2);
  for (let j = 0; j < NH; j++) for (let i = 0; i < NW; i++) {
    const x = -0.34 + (i / (NW - 1)) * 0.6, y = 0.1 + (j / (NH - 1)) * 0.75, e = polygon(x, y, HEAD), inn = Math.max(0, -e);
    const dome = (w) => Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, inn / w)) ** 2));
    const muzzle = sm(-0.12, -0.26, x);
    let h = (0.062 + 0.05 * sm(0.42, 0.17, y) * sm(0.02, 0.09, 0.2 - Math.abs(x - 0.02)) - 0.008 * muzzle) * dome(0.055 + 0.03 * sm(0.45, 0.2, y));
    // The mane stands proud and is cut into locks that sweep back and down.
    const m = polygon(x, y, MANE), hair = sm(0.004, -0.008, m);
    const lock = (Math.atan2(y - 0.36, x + 0.16) * 12.5 + 40 * Math.max(0, -m) * 0.42) % (Math.PI * 2);
    h += hair * Math.min(1, inn / 0.02) * (0.012 + 0.011 * Math.abs(Math.sin(lock)) ** 0.7);
    h -= 0.008 * Math.exp(-((m / 0.007) ** 2)) * sm(0.7, 0.66, y);
    // The jaw: a broad round muscle, clear towards the throat and running out towards the mouth.
    const c = Math.hypot((x + 0.074) / 1.2, (y - 0.472) / 1.05), back = sm(-0.13, -0.03, x + (0.47 - y) * 0.5);
    h += 0.026 * sm(0.098, 0.03 + 0.045 * back, c) * (1 - hair) * Math.min(1, inn / 0.03) - 0.005 * Math.exp(-(((c - 0.1) / 0.012) ** 2)) * back * (1 - hair);
    // Bone from the eye to the nostril.
    h += 0.012 * Math.exp(-((seg(x, y, [-0.16, 0.555], [-0.235, 0.455]) / 0.016) ** 2)) * Math.min(1, inn / 0.02);
    // Eye under a heavy brow.
    const ex = x + 0.126, ey = y - 0.578, er = Math.hypot(ex, ey * 1.25);
    h -= 0.017 * Math.exp(-((er / 0.026) ** 4)) - 0.021 * Math.sqrt(Math.max(0, 1 - (er / 0.0165) ** 2));
    h += 0.013 * Math.exp(-((seg(x, y, [-0.158, 0.592], [-0.092, 0.61]) / 0.01) ** 2));
    // Nostril, lips, ear.
    h -= 0.02 * Math.exp(-((Math.hypot((x + 0.252) * 1.0, (y - 0.436) * 1.3) / 0.0125) ** 2));
    h += 0.008 * Math.exp(-(((Math.hypot(x + 0.25, y - 0.438) - 0.024) / 0.008) ** 2)) * Math.min(1, inn / 0.015);
    h -= 0.02 * Math.exp(-((seg(x, y, [-0.256, 0.383], [-0.178, 0.402]) / 0.0065) ** 2));
    h -= 0.02 * Math.exp(-((seg(x, y, [-0.08, 0.725], [-0.076, 0.668]) / 0.009) ** 2));
    d[(j * NW + i) * 2] = e; d[(j * NW + i) * 2 + 1] = Math.max(0.0005, h);
  }
  return d;
}

const NOISE = `
uint hs(uvec3 v){ v = v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v.x^v.z; }
float h3(ivec3 p){ return float(hs(uvec3(p+4096)))/4294967295.; }
float noise(vec3 p, ivec3 per){ ivec3 i=ivec3(floor(p)); vec3 f=fract(p); f=f*f*(3.-2.*f); float r=0.;
  for(int k=0;k<8;k++){ ivec3 o=ivec3(k&1,(k>>1)&1,k>>2); vec3 w=mix(1.-f,f,vec3(o)); ivec3 q=i+o; if(per.x>0) q=((q%per)+per)%per; r+=w.x*w.y*w.z*h3(q);} return r; }
float noise(vec3 p){ return noise(p, ivec3(0)); }
float fbm(vec3 p){ float a=.5,r=0.; for(int i=0;i<5;i++){ r+=a*noise(p); p=p*2.03+7.1; a*=.5; } return r; }
`;
const PIECE = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D lathe, headT; uniform int kind, frame; uniform bool dark; uniform vec2 res; out vec4 o;
${NOISE}
uvec3 seed; float rnd(){ seed.z++; return float(hs(seed))/4294967295.; }
float smin(float a,float b,float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
float box(vec3 p, vec3 b, float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float map(vec3 p){
  float r=length(p.xz);
  vec2 uv=vec2(r/.36,(p.y+.02)/.88);
  float d = r<.36 && p.y>-.02 && p.y<.86 ? texture(lathe,(uv*vec2(${LW - 1}.,${LH - 1}.)+.5)/vec2(${LW}.,${LH}.)).r : max(max(r-.27,p.y-.8),-p.y)+.02;
  if(kind==0){ // king: a cross with flared arms
    vec3 q=p-vec3(0,.853,0); float a=.0165+.17*max(0.,abs(q.y)-.012)*step(0.,q.y)+.09*max(0.,-q.y-.012), b=.0165+.2*max(0.,abs(q.x)-.012);
    float c=min(box(q-vec3(0,.0,0),vec3(a,.058,.017),.004), box(q-vec3(0,.006,0),vec3(.056,b,.017),.004))*.8;
    d=smin(d,c,.008);
  } else if(kind==1){ // queen: eight points
    float n=9., s=6.2831853/n, a=atan(p.x,p.z); a=(fract(a/s)-.5)*s; vec3 q=vec3(sin(a)*r,p.y-.742,cos(a)*r-.165);
    d=smax(d,-(length(q*vec3(1.,.72,.55))-.046),.006);
  } else if(kind==2){ // bishop: the slanting cut
    vec3 q=p-vec3(.028,.592,0); q.xy=mat2(.60,-.80,.80,.60)*q.xy;
    d=smax(d,-box(q-vec3(.035,0,0),vec3(.10,.0135,.3),.002),.004);
  } else if(kind==3){ // rook: battlements
    float s=6.2831853/6., a=atan(p.x,p.z)+s*.5; a=(fract(a/s+.5)-.5)*s; vec3 q=vec3(sin(a)*r,p.y-.61,cos(a)*r);
    d=smax(d,-box(q-vec3(0,0,.16),vec3(.031,.055,.1),.004),.005);
  } else if(kind==5){
    vec2 t=(p.xy-vec2(-.34,.1))/vec2(.6,.75), k=clamp(t,0.,1.);
    vec2 e=texture(headT,(k*vec2(${NW - 1}.,${NH - 1}.)+.5)/vec2(${NW}.,${NH}.)).rg;
    float far=length((t-k)*vec2(.6,.75)), z=abs(p.z), ed=max(e.x,0.)+far;
    float hd = ed>.0015 ? length(vec2(ed,max(z-.03,0.)))*.7 : (z-e.y)*.42;
    d=smin(d,hd,.01);
  }
  return d;
}
float march(vec3 p, vec3 d, float far){ float t=0.; for(int i=0;i<130;i++){ float h=map(p+d*t); if(h<.0006) return t; t+=max(h*.85,.0005); if(t>far) break; } return -1.; }
vec3 nrm(vec3 p){ vec2 e=vec2(.0011,-.0011); return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx)); }
vec3 albedo(vec3 p){
  // Rings of a real blank, whose heart lies beside the piece; fibres run upwards.
  float w=fbm(vec3(p.xz*3.,p.y*.8)+float(kind)*9.), ring=length(p.xz-vec2(.42,-.3)+w*.09)*(dark?34.:46.);
  float g=.5+.5*sin(ring*6.2831853*.5+w*5.), fibre=noise(vec3(p.x*120.,p.y*5.,p.z*120.)), pore=noise(vec3(p.x*260.,p.y*14.,p.z*260.));
  return dark ? mix(vec3(.017,.0068,.0052),vec3(.066,.0215,.0125),.2+.6*g*w*1.6)*(.72+.5*fibre)*(1.-.35*smoothstep(.72,.9,pore))
              : mix(vec3(.52,.335,.145),vec3(.36,.20,.072),g*.65*w*1.6)*(.9+.18*fibre)*(1.-.1*smoothstep(.75,.9,pore));
}
const vec3 KEY=normalize(vec3(-.62,.78,.66));
vec3 env(vec3 d){
  vec3 c=mix(vec3(.10,.075,.055),vec3(.27,.235,.20),smoothstep(-.3,1.,d.y));
  c+=vec3(3.9,3.1,2.2)*smoothstep(.86,.95,dot(d,KEY));                             // the lamp in its shade
  c+=vec3(.62,.72,.95)*smoothstep(.80,.93,dot(d,normalize(vec3(.95,.3,.25))));     // a window far to the right
  return c;
}
vec3 disk(vec3 n){ float a=rnd()*6.2831853,z=rnd()*2.-1.; return normalize(n+vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z)*.999); }
void main(){
  seed=uvec3(gl_FragCoord.xy,uint(frame)*977u);
  vec2 s=(gl_FragCoord.xy+vec2(rnd(),rnd())-.5)/res*vec2(${CELL.w},${CELL.h})-vec2(.5,${CELL.foot});
  float ct=${Math.cos(TILT)},st=${Math.sin(TILT)};
  vec3 rd=vec3(0,-st,-ct), ro=vec3(s.x,s.y*ct,-s.y*st)-rd*1.6;
  float t=march(ro,rd,3.2); if(t<0.){ o=vec4(0); return; }
  vec3 p=ro+rd*t,n=nrm(p),a=albedo(p),q=p+n*.002,c=vec3(0);
  vec3 l=normalize(KEY+.22*(vec3(rnd(),rnd(),rnd())*2.-1.));
  float nl=max(0.,dot(n,l)); if(nl>0. && march(q,l,1.6)<0.) c+=a*nl*vec3(2.75,2.4,1.95);
  vec3 b=disk(n); float h=march(q,b,1.2);
  if(h>0.) c+=a*a*.55; else if(b.y<0. && q.y/-b.y<.9) c+=a*vec3(.30,.19,.11); else c+=a*env(b)*(dark?1.:.8);
  // French polish: a thin clear coat.
  vec3 r=reflect(rd,normalize(n+.045*(vec3(rnd(),rnd(),rnd())*2.-1.)));
  float f=.045+.955*pow(1.-max(0.,dot(n,-rd)),5.)*.55;
  if(march(q,r,1.2)<0.) c+=f*(r.y<0.&&q.y/-r.y<.9?vec3(.14,.08,.05):env(r)*(dark?1.15:.95));
  o=vec4(c,1.);
}`;
const TONE = `vec3 tone(vec3 c){ c*=1.02; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14)*1.04; return mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); }`;
const SHOW = `#version 300 es
precision highp float; uniform sampler2D t; uniform float n; out vec4 o; ${TONE}
void main(){ vec4 c=texelFetch(t,ivec2(gl_FragCoord.xy),0)/n; float a=min(1.,c.a); o=vec4(a>0.?tone(c.rgb/c.a)*a:vec3(0),a); }`;
// The board from above: solid maple and walnut squares, a thin inlay, a dark frame with mitred corners.
const FRAME = 0.32;
const BOARD = `#version 300 es
precision highp float; precision highp int; uniform vec2 res; uniform int what; out vec4 o; ${NOISE} ${TONE}
vec3 maple(vec2 p,float s){ float w=fbm(vec3(p.x*2.,p.y*.5,s)); float g=.5+.5*sin((p.x*7.+w*7.+s*3.)*6.28*.5); float f=noise(vec3(p.x*130.,p.y*5.,s)),curl=noise(vec3(p.x*3.,p.y*11.+w*4.,s+4.));
  return mix(vec3(.60,.385,.185),vec3(.50,.295,.125),g*.42+.2*w)*(.93+.12*f)*(.95+.1*curl); }
vec3 walnut(vec2 p,float s){ float w=fbm(vec3(p.x*2.4,p.y*.45,s)); float g=.5+.5*sin((p.x*8.+w*9.+s*3.)*6.28*.5); float f=noise(vec3(p.x*140.,p.y*5.,s)),pore=noise(vec3(p.x*210.,p.y*11.,s));
  return mix(vec3(.150,.066,.030),vec3(.088,.036,.016),g*.6+.3*w)*(.82+.34*f)*(1.-.35*smoothstep(.72,.92,pore)); }
vec3 wenge(vec2 p){ float w=fbm(vec3(p.x*.7,p.y*4.,3.)); float f=noise(vec3(p.x*5.,p.y*110.,1.)); float g=.5+.5*sin((p.y*22.+w*7.)*3.1416);
  return mix(vec3(.050,.020,.011),vec3(.026,.010,.006),g)*(.75+.5*f); }
void main(){
  vec3 c=vec3(0); float A=0.; vec2 q0=gl_FragCoord.xy;
  for(int k=0;k<9;k++){ vec2 px=q0+(vec2(k%3,k/3)-1.)/3.;
    if(what==0){
      float full=8.+2.*${FRAME}; vec2 p=px/res*full-${FRAME}; vec3 v;
      vec2 e=max(-p,p-8.); float out1=max(e.x,e.y);
      if(out1<0.){ vec2 i=floor(p),f=p-i; float s=h3(ivec3(i,7))*40.; bool d=mod(i.x+i.y,2.)<.5; v=d?walnut(f,s):maple(f,s);
        v*=.94+.12*h3(ivec3(i,3)); vec2 g=min(f,1.-f); v*=mix(.62,1.,smoothstep(.0,.010,min(g.x,g.y))); }
      else { bool side=e.x>e.y; vec2 w=side?p.yx:p; v=wenge(w+(side?31.:0.));
        float line=smoothstep(.006,.0,abs(out1-.050)-.011); v=mix(v,vec3(.50,.31,.13),line);
        v*=mix(.45,1.,smoothstep(.0,.012,out1)); v*=mix(.6,1.,smoothstep(0.,.008,abs(e.x-e.y)+step(.0,-min(e.x,e.y))));
        float b=smoothstep(${FRAME}-.045,${FRAME},out1); vec2 nn=side?vec2(sign(p.x-4.),0):vec2(0,sign(p.y-4.)); v*=1.+b*dot(nn,normalize(vec2(-.6,.75)))*.9; v+=b*max(0.,dot(nn,normalize(vec2(-.6,.75))))*vec3(.05,.036,.022); }
      c+=v; A+=1.;
    } else { // the table: long boards, repeating every tile
      vec2 p=px/res; float rows=3.; float r=floor(p.y*rows),fy=fract(p.y*rows); int R=int(r)+5; vec3 u=vec3(p.x*4.,p.y*rows*3.,float(R)*7.);
      ivec3 per=ivec3(4,4096,4096); float w=noise(u,per)*.6+noise(vec3(p.x*8.,u.y*2.3,u.z+2.),ivec3(8,4096,4096))*.4;
      float g=.5+.5*sin((fy*7.+w*5.+float(R))*6.2831853); float f=noise(vec3(p.x*24.,p.y*rows*90.,float(R)),ivec3(24,4096,4096)); float pore=noise(vec3(p.x*46.,p.y*rows*130.,float(R)+3.),ivec3(46,4096,4096));
      vec3 v=mix(vec3(.225,.098,.042),vec3(.125,.050,.021),g*.6+.35*w)*(.78+.42*f)*(1.-.5*smoothstep(.72,.95,pore))*(.88+.24*h3(ivec3(R,1,1)));
      float gap=min(fy,1.-fy); v*=mix(.12,1.,smoothstep(.0,.011,gap)); v+=vec3(.05,.03,.015)*smoothstep(.022,.012,fy)*smoothstep(.006,.012,fy);
      c+=v; A+=1.; }
  }
  o=vec4(tone(c/9.*1.12),1.);
}`;
const QUAD = `#version 300 es
void main(){ gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0,1); }`;

window.bake = async ({ size = 288, spp = 96, only = null } = {}) => {
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true });
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear'); gl.getExtension('EXT_float_blend');
  const prog = (fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, QUAD], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
  const u = (p, n) => gl.getUniformLocation(p, n);
  const tex = (w, h, fmt, f, data, filter = gl.LINEAR) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, f, gl.FLOAT, data); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const out = {}, blob = (c, q) => new Promise((ok) => c.toBlob((b) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(b); }, 'image/webp', q));
  const scaled = (src, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h); return c; };
  if (!only || only === 'pieces') {
    const w = size, h = Math.round(size * CELL.h), piece = prog(PIECE), show = prog(SHOW), ht = tex(NW, NH, gl.RG16F, gl.RG, head());
    const sheet = document.createElement('canvas'); sheet.width = w * 6; sheet.height = h * 2; const g = sheet.getContext('2d');
    cv.width = w; cv.height = h; gl.viewport(0, 0, w, h);
    const acc = tex(w, h, gl.RGBA32F, gl.RGBA, null, gl.NEAREST), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, acc, 0);
    for (const [k, t] of [...'kqbrpn'].entries()) {
      const lt = tex(LW, LH, gl.R16F, gl.RED, lathe(P[t]));
      for (const dark of [0, 1]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(piece);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, lt); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ht);
        gl.uniform1i(u(piece, 'lathe'), 0); gl.uniform1i(u(piece, 'headT'), 1); gl.uniform1i(u(piece, 'kind'), k); gl.uniform1i(u(piece, 'dark'), dark); gl.uniform2f(u(piece, 'res'), w, h);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        for (let i = 0; i < spp; i++) { gl.uniform1i(u(piece, 'frame'), i + 1); gl.drawArrays(gl.TRIANGLES, 0, 3); if (i % 8 === 7) { gl.finish(); await new Promise((r) => setTimeout(r)); } }
        gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(show); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, acc); gl.uniform1i(u(show, 't'), 0); gl.uniform1f(u(show, 'n'), spp); gl.drawArrays(gl.TRIANGLES, 0, 3);
        g.drawImage(cv, k * w, dark * h);
      }
    }
    out['pieces-2.webp'] = await blob(sheet, 0.86);
    const s = Math.round(size / 2), sh = Math.round(s * CELL.h), small = document.createElement('canvas'); small.width = s * 6; small.height = sh * 2; const q = small.getContext('2d'); q.imageSmoothingQuality = 'high';
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) q.drawImage(sheet, i * w, j * h, w, h, i * s, j * sh, s, sh);
    out['pieces-1.webp'] = await blob(small, 0.84);
  }
  if (!only || only === 'board') {
    const b = prog(BOARD); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const draw = (n, what) => { cv.width = cv.height = n; gl.viewport(0, 0, n, n); gl.useProgram(b); gl.uniform2f(u(b, 'res'), n, n); gl.uniform1i(u(b, 'what'), what); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); };
    draw(2048, 0); out['board-2.webp'] = await blob(scaled(cv, 1800, 1800), 0.72); out['board-1.webp'] = await blob(scaled(cv, 1024, 1024), 0.55);
    draw(1024, 1); out['table.webp'] = await blob(scaled(cv, 768, 768), 0.5);
  }
  return out;
};
