// Runs in the browser: paints the wooden board and the table, and returns pictures.
const NOISE = `
uint hs(uvec3 v){ v = v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v.x^v.z; }
float h3(ivec3 p){ return float(hs(uvec3(p+4096)))/4294967295.; }
float noise(vec3 p, ivec3 per){ ivec3 i=ivec3(floor(p)); vec3 f=fract(p); f=f*f*(3.-2.*f); float r=0.;
  for(int k=0;k<8;k++){ ivec3 o=ivec3(k&1,(k>>1)&1,k>>2); vec3 w=mix(1.-f,f,vec3(o)); ivec3 q=i+o; if(per.x>0) q=((q%per)+per)%per; r+=w.x*w.y*w.z*h3(q);} return r; }
float noise(vec3 p){ return noise(p, ivec3(0)); }
float fbm(vec3 p){ float a=.5,r=0.; for(int i=0;i<5;i++){ r+=a*noise(p); p=p*2.03+7.1; a*=.5; } return r; }
`;
const TONE = `vec3 tone(vec3 c){ c*=1.02; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14)*1.04; return mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c)); }`;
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

window.bake = async () => {
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true });
  const prog = (fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, QUAD], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
  const u = (p, n) => gl.getUniformLocation(p, n);
  const out = {}, blob = (c, q) => new Promise((ok) => c.toBlob((b) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(b); }, 'image/webp', q));
  const scaled = (src, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h); return c; };
  {
    const b = prog(BOARD); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const draw = (n, what) => { cv.width = cv.height = n; gl.viewport(0, 0, n, n); gl.useProgram(b); gl.uniform2f(u(b, 'res'), n, n); gl.uniform1i(u(b, 'what'), what); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); };
    draw(2048, 0); out['board-2.webp'] = await blob(scaled(cv, 1800, 1800), 0.72); out['board-1.webp'] = await blob(scaled(cv, 1024, 1024), 0.55);
    draw(1024, 1); out['table.webp'] = await blob(scaled(cv, 768, 768), 0.5);
  }
  return out;
};
