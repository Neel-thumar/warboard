/**
 * Ink is stored as optical density in layers: R = ink, G = seal red, B = wetness, A = how much of what lies
 * below was kept off the paper (the "reserve" that leaves a figure white). One blend function serves all:
 * out = src + dst * (1 - src.a). Density is divided by RANGE to fit 8 bits on weak devices.
 */
export const RANGE = 5;

const COMMON = `
uniform sampler2D uNoise;
uniform vec4 uCam; // offset, zoom, device pixels per CSS pixel
/** Where this pixel lies on the scroll: CSS pixels, y up. The grain belongs to the paper, not to the screen. */
vec2 sheet(){ return (gl_FragCoord.xy/uCam.w-uCam.xy)/uCam.z; }
/** Smooth value noise, one cell per unit, four independent channels. */
vec4 noise4(vec2 p){ vec2 i=floor(p), f=p-i; f=f*f*(3.-2.*f); return texture(uNoise,(i+f+.5)/256.); }
float noise(vec2 p){ return noise4(p).r; }
float fbm(vec2 p){ return noise(p)*.5+noise(p*2.03+17.)*.27+noise(p*4.1+41.)*.15+noise(p*8.3+7.)*.08; }
`;

/** A ribbon of brush. It stands as part of a figure, or it is one of the hairs of a stroke in flight. */
export const BRUSH_VS = `
layout(location=0) in vec4 aPos;  // x, y, normal
layout(location=1) in vec4 aArc;  // arc, length, side, half width
layout(location=2) in vec4 aInk;  // tone, dryness, wetness, kind
layout(location=3) in vec4 aWhen; // time, seed, share of the flight, lane
layout(location=4) in vec4 aEnd;  // u, extension, flat start, flat end
uniform vec2 uView; uniform vec4 uCam; uniform vec2 uOrg; uniform float uScale; uniform float uFace;
uniform vec4 uPose;               // lean, stretch, turn, melt
uniform vec4 uWarp;               // twist, ripple, phase, slide
uniform float uRun; uniform vec3 uSpan; uniform vec2 uJoint; uniform float uWide; uniform float uTwist; uniform vec2 uPath[24];
uniform float uSeed;
uniform sampler2D uNoise;
out vec4 vArc; out vec4 vInk; out vec4 vWhen; out vec3 vEnd; out vec2 vAt;
vec2 spl(vec2 a,vec2 b,vec2 c,vec2 d,float t){ return .5*(2.*b+(c-a)*t+(2.*a-5.*b+4.*c-d)*t*t+(3.*b-a-3.*c+d)*t*t*t); }
vec2 way(float t){ float s=clamp(t,0.,1.)*23.; int i=min(int(s),22); return spl(uPath[max(i-1,0)],uPath[i],uPath[i+1],uPath[min(i+2,23)],s-float(i)); }
void main(){
  float hw=aArc.w;
  vec2 at; float arc=aArc.x, len=aArc.y, pad;
  vEnd=vec3(aEnd.zw,dot(aPos.zw,vec2(.8*uFace,-.6)));
  if(uRun>.5){
    float t=mix(uSpan.x,uSpan.y,aEnd.x);
    vec2 c=way(t), d=way(t+.012)-way(t-.012); d/=max(length(d),.001);
    float run=uSpan.z*(uSpan.y-uSpan.x)/uScale;
    // A short stroke is a thin one; the hairs meet in the tip and spread where the brush has left.
    float full=mix(.25,1.,smoothstep(0.,uWide*5.,run));
    // Inside a figure it is no wider than the line of a back.
    full*=mix(.3,1.,smoothstep(uJoint.x*.55,uJoint.x*1.2+.02,t)*(1.-smoothstep(uJoint.y-.12,uJoint.y+.02,t)));
    float fan=mix(1.25,aEnd.z>.5?.95:.35,smoothstep(.35,1.,aEnd.x));
    float stray=(texture(uNoise,vec2(aEnd.x*5.+uSpan.x*3.+uSeed,aWhen.y*1.7+.5)/256.).r-.5)*.5;
    // A sleeve turns over as it goes: its threads change sides, and it is narrow where one sees the edge.
    float roll=uTwist>0.?cos(uTwist*t*uSpan.z/uScale+uSeed):1.;
    hw*=uWide*full*mix(.22,1.,abs(roll));
    pad=.02+aInk.z*.04;
    float side=(aWhen.w*fan*roll+stray*(1.-abs(aWhen.w)*.3))*uWide*full+aArc.z*(hw+pad);
    float ext=aEnd.y==0.?0.:sign(aEnd.y)*(aEnd.y<0.?(aEnd.z>.5?0.:hw)+pad:(aEnd.w>.5?0.:hw)+pad);
    // In a tight bend the inner hairs gather instead of folding over.
    vec2 d1=c-way(t-.035), d2=way(t+.035)-c; float bend=atan(d1.x*d2.y-d1.y*d2.x,dot(d1,d2));
    float room=.035*uSpan.z/uScale/max(abs(bend),.001)*.85;
    if(side*bend>0.) side=sign(side)*min(abs(side),room);
    at=c+(d*ext+vec2(-d.y,d.x)*side)*uScale;
    len=run*aWhen.z; arc=aEnd.y==0.?len*(aArc.x/max(aArc.y,.001)):(ext<0.?ext:len+ext);
    vEnd.z=dot(vec2(-d.y,d.x),vec2(.8,.6));
    vAt=vec2(0.);
  } else {
    pad=.025+aInk.z*.07+uPose.w*.12;
    vec2 p=aPos.xy+aPos.zw*aArc.z*(hw+pad);
    vAt=p*vec2(uFace,1.);
    p.x*=uFace;
    // Pose: stretch keeps the volume, lean bends from the feet, twist wrings.
    p.y*=uPose.y; p.x/=sqrt(max(uPose.y,.2));
    p.x*=mix(1.,cos(uWarp.x*(.6+p.y*1.4)),min(1.,abs(uWarp.x)));
    p.x+=sin(p.y*17.+uWarp.z)*uWarp.y*(.35+p.y);
    p.x+=uPose.x*p.y*(.6+p.y);
    float c=cos(uPose.z), s=sin(uPose.z); p=vec2(c*p.x-s*p.y,s*p.x+c*p.y);
    if(uPose.w>0.){ vec4 n=texture(uNoise,(aPos.xy*3.+uSeed*9.)/256.*3.); p+=(n.xy-.5)*uPose.w*.34; p.y-=uPose.w*.05; }
    at=uOrg+vec2(p.x,-p.y)*uScale;
  }
  vArc=vec4(arc,len,aArc.z*(hw+pad),hw);
  vInk=aInk; vWhen=aWhen;
  vec2 up=vec2(at.x,uView.y-at.y)*uCam.z+uCam.xy;
  gl_Position=vec4(up/uView*2.-1.,0.,1.);
}`;

export const BRUSH_FS = `${COMMON}
in vec4 vArc; in vec4 vInk; in vec4 vWhen; in vec3 vEnd; in vec2 vAt;
uniform float uGone; uniform vec4 uCut; // a line (normal, offset) and which side is kept
uniform float uGround; uniform float uProg; uniform float uSeed; uniform float uDryUp; uniform float uWet; uniform float uTone;
uniform float uPx;  // one device pixel in brush units
uniform float uScale;
uniform sampler2D uPaper;
uniform vec4 uPose; 
out vec4 o;
void main(){
  if(uCut.w!=0.&&(dot(vAt,uCut.xy)-uCut.z)*uCut.w<0.) discard;
  float a=vArc.x, L=vArc.y, lat=vArc.z, hw=vArc.w;
  float tone=vInk.x, dry=clamp(vInk.y+uDryUp,0.,.95), wet=vInk.z, kind=floor(vInk.w), load=fract(vInk.w);
  float seed=vWhen.y*13.7+uSeed*7.3, melt=uPose.w;
  vec4 paper=texture(uPaper,sheet()/512.);
  // Distance to the edge of the stroke, in units of one square. Ends are round, or cut flat by a wide brush.
  float before=-a, after=a-L;
  float e=max(before,after);
  float fl=before>after?vEnd.x:vEnd.y;
  float d=e>0.?(fl>.5?max(abs(lat)-hw,e):length(vec2(e,lat))-hw):abs(lat)-hw;
  if(fl>.5&&e<=0.) d=max(d,e);
  float sd=lat>0.?31.:0.;
  float wob=(noise(vec2(a*7.+seed,sd+seed))-.5)*1.1+(noise(vec2(a*23.+seed,sd+3.))-.5)*.55;
  d+=wob*(.012+.07*min(hw,.2))*(kind>.5&&kind<1.5?.35:1.);
  // Hairs run along the stroke.
  float lane=lat/.02;
  float fine=clamp(1.5-uPx/.02,0.,1.);
  float hair=mix(.5,noise(vec2(lane+seed*3.,a*1.6+seed)),fine);
  float lock=noise(vec2(lat/.055+seed*5.,a*1.1+seed*2.));
  float aa=uPx*.8;
  if(melt>0.) d+=melt*((fbm(sheet()/uScale*5.+seed)-.36)*1.1);
  float body=smoothstep(aa,-aa,d);
  // The moving front of a stroke in progress is ragged: some hairs are ahead of others.
  float front=smoothstep(0.,.012,uProg*1.05-vWhen.x-(1.-lock)*.03*step(uProg,.999));
  // Ink drains out of a figure in the order it was painted.
  if(uGone>0.) front*=smoothstep(uGone*1.1-.1,uGone*1.1,vWhen.x+(hair-.5)*.12);
  if(front<=0.) discard;
  float q=clamp(1.+d/max(hw,.001),0.,1.);
  // Dry brush: ink sits only where hairs and paper tooth meet.
  float hold=hair*.42+lock*.33+paper.r*.35;
  float shade=clamp(lat/max(hw,.001)*vEnd.z*1.25,-1.,1.); // -1 lit side, 1 shaded side
  if(kind>.5&&kind<1.5){
    // Reserve: the paper stays bare, with a breath of wash on the shaded side.
    float veil=smoothstep(.05,.32,shade+(lock-.5)*1.3+(hair-.5)*.7+(paper.r-.5)*.5);
    float den=tone*(.08+veil*1.1)*(.8+.5*paper.r)*(1.+.5*smoothstep(-.03,0.,d));
    float al=body*front*(1.-smoothstep(.1,.8,melt));
    // A quiet figure keeps its light; only one that leaves altogether lets the ground through.
    den*=uTone; al*=smoothstep(0.,.3,uTone);
    if(dry>.01) al*=smoothstep(dry-.09,dry+.07,hold+.12*(1.-dry));
    o=vec4(den*al/${RANGE}.,0.,0.,al);
    return;
  }
  float dr=dry*(1.+.35*q*q)+load*.2*smoothstep(.1,-.9,shade)*step(.01,dry);
  float streak=dry>.01?smoothstep(dr-.09,dr+.07,hold+.12*(1.-dry)):1.;
  float pool=.72+.5*lock+.12*(hair-.5);
  // A thin wash settles in clouds, not in lines.
  float thin=smoothstep(.8,.3,tone);
  pool=mix(pool,.62+.62*fbm(sheet()/uScale*2.6+seed)+.1*(lock-.5),thin);
  // Pigment is carried to the wet edge and dries there.
  float rim=wet*.75*smoothstep(-min(.05,hw*.6),-.002,d);
  float loaded=mix(1.-load,1.12,smoothstep(-.55,.3,shade+(lock-.5)*1.7+(hair-.5)*1.1+(paper.r-.5)*.5));
  float den=tone*loaded*(pool+rim)*(1.+.5*(paper.r-.5)*exp(-tone));
  float ink=den*body*streak;
  // Bleeding follows the fibres outside the stroke.
  if(wet>0.||melt>0.){
    float reach=.012+wet*.03+melt*.09;
    float fib=smoothstep(.35,.75,noise(sheet()/uScale*vec2(26.,19.)+seed)*.6+paper.g*.6);
    ink+=tone*(1.-body)*(wet+melt)*.5*exp(-max(d,0.)/reach)*mix(.15,1.,fib)*streak;
  }
  ink*=front*uTone*(1.-smoothstep(.25,1.,melt));
  if(kind>1.5){
    // The seal: paste, pressed; it misses the hollows of the paper.
    float press=smoothstep(.12,.34,paper.r*.6+noise(sheet()/uScale*9.+seed)*.6);
    o=vec4(0.,tone*body*press*front*uTone/${RANGE}.,0.,0.);
    return;
  }
  // The board has its own channel in the dry layer, so that stains can never drown it.
  o=uGround>.5?vec4(0.,0.,ink/${RANGE}.,0.):vec4(ink/${RANGE}.,0.,uWet*body*front*.5,0.);
}`;

/** Water on ink: a stain whose front creeps through the fibres. A closed function of age, so it can be replayed. */
export const BLOOM_VS = `
uniform vec2 uView, uAt; uniform float uSize, uFlat; uniform vec4 uCam;
out vec2 vP;
void main(){
  vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  vP=c*1.7;
  vec2 at=uAt+vP*uSize*vec2(1.,uFlat); gl_Position=vec4((vec2(at.x,uView.y-at.y)*uCam.z+uCam.xy)/uView*2.-1.,0.,1.);
}`;
export const BLOOM_FS = `${COMMON}
in vec2 vP; out vec4 o;
uniform float uAge, uDryness, uSeed, uTone, uPx; uniform vec3 uRun; // direction and strength of the run
uniform sampler2D uPaper;
void main(){
  vec4 paper=texture(uPaper,sheet()/512.);
  vec2 p=vP;
  float along=dot(p,uRun.xy), across=dot(p,vec2(-uRun.y,uRun.x));
  if(uRun.z>0.){ along-=uRun.z*.22*max(0.,along)*uAge; p=uRun.xy*along*(1.-.12*uRun.z)+vec2(-uRun.y,uRun.x)*across*(1.+uRun.z*.4); }
  vec2 s=vec2(uSeed*3.1,uSeed*5.7);
  // The way is bent by the density of the paper: large lobes, then fingers along the fibres.
  vec2 w=noise4(p*1.7+s).xy-.5+(noise4(p*3.9+s).zw-.5)*.55+(noise4(p*8.7+s).xy-.5)*.3;
  vec2 q=p+w*.5;
  float r=length(q);
  vec2 ray=q/max(r,.001);
  float fingers=(noise(ray*(5.+r)+s)-.5)*.22+(noise(ray*(15.+r*2.)+s+7.)-.5)*.10;
  float teeth=fingers*smoothstep(.12,.6,r)+(noise(p*19.+s)-.5)*.05+(paper.g-.4)*.07+(paper.r-.5)*.05;
  float grow=1.-pow(1.-uAge,2.6);
  float aa=uPx*1.2;
  float d=r+teeth-grow*.8;
  float inside=smoothstep(aa,-aa*2.,d);
  float feather=exp(-max(d,0.)/.06)*(1.-inside)*smoothstep(.4,.8,noise(ray*(24.+r*3.)+s)*.75+paper.g*.45);
  float rim=inside*exp(min(d,0.)/.028)*(.45+.9*noise(p*3.+s+5.));
  float pushed=smoothstep(-.8,-.03,d);
  // A second drop falls into the first and drives the pigment out: the cauliflower edge.
  float g2=smoothstep(.1,1.,uAge);
  vec2 c2=(vec2(noise(s+3.),noise(s+9.))-.5)*.5;
  vec2 q2=p+w*.85-c2;
  float d2=length(q2)+fingers*1.2+(paper.r-.5)*.05-g2*.42;
  float in2=smoothstep(.015,-.03,d2)*step(.001,g2);
  float rim2=smoothstep(.01,-.012,d2)*exp(min(d2,0.)/.035)*g2;
  float early=1.-smoothstep(0.,.75,uAge);
  float den=(.10+.62*pushed*pushed)*inside*(1.-.8*in2)+rim*.7+rim2*.62+feather*.32+early*3.4*inside*(1.-pushed*.6);
  den*=.62+.8*fbm(p*2.3+s+30.);
  den*=1.+.9*(paper.r-.5);
  den*=uTone*mix(1.6,1.,uDryness);
  o=vec4(den/${RANGE}.,0.,inside*(1.-uDryness)*.6,0.);
}`;

/** Far land: mountains that stand on mist, and a moon left out of the cloud. Closed functions of age as well. */
export const LAND_VS = `
uniform vec4 uCam; uniform vec2 uView, uAt, uBox; // left foot and size in CSS pixels
out vec2 vP;
void main(){
  vP=vec2(gl_VertexID&1,gl_VertexID>>1)*vec2(1.,1.3)-vec2(0.,.15);
  vec2 at=uAt+vec2(vP.x,-vP.y)*uBox; gl_Position=vec4((vec2(at.x,uView.y-at.y)*uCam.z+uCam.xy)/uView*2.-1.,0.,1.);
}`;
export const LAND_FS = `${COMMON}
in vec2 vP; out vec4 o;
uniform vec2 uBox; uniform float uUnit, uAge, uSeed, uTone, uPx;
uniform vec3 uMoon; // where the moon stands before the plan of the range, in squares
uniform vec4 uShape; // kind (0 hill, 1 moon), peak, steepness, broken off
uniform sampler2D uPaper;
float crest(float x){
  if(uShape.z<0.){
    // The range the old painter meant: a first hill, the great one he never reached, and its shoulder.
    float b=uShape.y, X=x*uBox.x/uUnit;
    float e=max(max(.52*exp(-pow((x-b*.52)/(b*.36),2.)),exp(-pow(abs(x-b-(1.-b)*.36)/((1.-b)*.2),1.35))),.5*exp(-pow((x-b-(1.-b)*.8)/((1.-b)*.13),2.)));
    e=max(e,.17*smoothstep(0.,.06,x)*smoothstep(1.,.9,x));
    return e*(.86+.28*noise(vec2(X*1.1+uSeed,1.)))+((noise(vec2(X*3.1+uSeed*3.,7.))-.5)*.13+(noise(vec2(X*8.,3.))-.5)*.05)*smoothstep(.05,.3,e);
  }
  float w=uBox.x/uUnit, X=x*w;
  float side=x<uShape.y?(uShape.y-x)/max(uShape.y,.01):(x-uShape.y)/max(1.-uShape.y,.01);
  float peak=mix(pow(cos(min(side,1.)*1.5708),1.5),pow(max(0.,1.-side),.85+.7*fract(uSeed*.71))*(1.-.10*step(.5,fract(uSeed*.53))*smoothstep(.12,.0,side)),uShape.z);
  float n=noise(vec2(X*1.1+uSeed*5.,1.))-.5, m=noise(vec2(X*3.1+uSeed*3.,7.))-.5, k=noise(vec2(X*8.+uSeed,3.))-.5;
  float rough=mix(.5,1.,abs(uShape.z));
  float second=.42*pow(max(0.,cos(clamp((x-uShape.y-.27*(fract(uSeed*.37)>.5?1.:-1.))*7.,-1.57,1.57))),1.4);
  return max(peak,second)*(.8+n*.5)+(m*.2+k*.075)*rough*smoothstep(0.,.2,peak+second);
}
void main(){
  vec4 paper=texture(uPaper,sheet()/512.);
  vec2 p=vP; vec2 u=p*uBox/uUnit; // squares
  float tall=uBox.y/uUnit;
  float aa=uPx;
  if(uShape.x>1.5){
    // The moon in water: every layer of ripples slides a little.
    vec2 c=(p-.5)*uBox/uUnit;
    float band=c.y*8.5+(noise(vec2(c.x*1.1+uSeed,c.y*3.))-.5)*1.3, id=floor(band), f=fract(band)-.5;
    float slide=(noise(vec2(id*7.3+uSeed,.5))-.5)*.5*smoothstep(.5,-.6,c.y);
    float r=length(vec2(c.x+slide,c.y*1.05));
    float reach=.55+noise(vec2(id*3.7+uSeed,4.5))*1.0;
    float out2=max(0.,abs(c.x+slide)-sqrt(max(0.,.2-c.y*c.y)));
    float thick=(.34*exp(-out2/(.45*reach))-.04)*(.6+.8*noise(vec2(c.x*2.6+id*5.,id)));
    float bandw=smoothstep(thick+.09,thick-.03,abs(f))*step(.0,thick);
    float hold=noise(vec2(c.x*2.2+id*3.,band*4.))*.5+paper.r*.5;
    float den=bandw*smoothstep(.43,.47,r)*smoothstep(.22,.42,hold+.1*exp(-out2*3.))*smoothstep(.78,.6,abs(c.y));
    den*=smoothstep(0.,.2,uAge*1.6-(.7-c.y)*.8)*uTone*1.5*(.6+.6*noise(vec2(id,c.x+uSeed)));
    o=vec4(den/${RANGE}.,0.,0.,0.); return;
  }
  if(uShape.x>.5){
    vec2 c=(p-.5)*uBox/uUnit; float R=.46; float r=length(c);
    float cloud=fbm(c*vec2(1.5,2.6)+uSeed)*.7+fbm(c*vec2(.8,1.7)+uSeed+30.)*.5;
    float reach=.75+cloud*.7;
    float disc=smoothstep(-aa,aa*1.5,r-R+(noise(c*5.+uSeed)-.5)*.03);
    // Touched, it wanes: the cloud comes in from one side.
    if(uShape.w<1.) disc=max(disc,.8*smoothstep(aa*2.,-aa*2.,length(c-vec2(uShape.w*2.3*R,.05))-R));
    float seep=smoothstep(0.,.25,uAge*2.4-max(r-R,0.)-(atan(c.y,-c.x)/6.283+.5)*.9);
    float den=disc*seep*(exp(-max(r-R,0.)/.3)*.8+.5*smoothstep(1.2,0.,(r-R)/reach)*smoothstep(.35,.75,cloud))*smoothstep(1.55,1.,length(c*vec2(.8,1.05)));
    den*=uTone*(.7+.6*cloud)*(1.+.7*(paper.r-.5));
    o=vec4(den/${RANGE}.,0.,0.,0.); return;
  }
  float h=crest(p.x)*tall;
  float slope=(crest(p.x+.012)*tall-h)/(.012*uBox.x/uUnit);
  float d=(h-u.y)/sqrt(1.+slope*slope*.7); // depth under the crest
  float gone=smoothstep(uShape.w-.13,uShape.w+.02,p.x+(noise(u*4.)-.5)*.2);
  float lineEnd=smoothstep(uShape.w+.05,uShape.w,p.x+(noise(u*vec2(9.,30.))-.5)*.1);
  float drawn=smoothstep(0.,.05,uAge*2.1-p.x-(noise(u*vec2(3.,26.))-.5)*.06);
  float inside=smoothstep(-aa,aa,d+(noise(u*vec2(19.,19.))-.5)*.012);
  // The first line: pressure changes along the crest, and it breaks where the brush flew.
  float press=.010+.050*pow(noise(vec2(u.x*2.3+uSeed*7.,5.)),2.);
  float hold=noise(vec2(u.x*2.+uSeed,d*44.))*.55+paper.r*.45;
  float line=inside*smoothstep(press+aa,press-aa,d)*smoothstep(.26,.4,hold+.12*noise(vec2(u.x*1.3,2.)))*drawn*lineEnd;
  // Wash laid under it, thinning into mist before it reaches the ground.
  float seep=clamp(uAge*2.4-.5-p.x*.7,0.,1.);
  float fade=(.16+.26*fbm(vec2(u.x*.9+uSeed*2.,u.y*.8)))*mix(1.2,1.9,abs(uShape.z))*seep;
  float mist=smoothstep(.02,.45,u.y/tall-.12+(fbm(u*vec2(.9,2.2)+uSeed)-.5)*.55);
  float wash=inside*exp(-max(d,0.)/max(fade,.01))*seep*mist*(.75+.5*fbm(u*2.+uSeed))*(1.-gone);
  // Texture strokes with the side of the brush, falling with the slope.
  float dirn=slope>0.?1.:-1.;
  vec2 g=vec2(u.x+dirn*d*.42,d);
  float cut=noise(vec2(g.x*9.+uSeed,g.y*1.6))*.55+noise(vec2(g.x*27.+uSeed,g.y*3.))*.3+paper.r*.3;
  float when=smoothstep(.55,.95,uAge);
  float cun=inside*smoothstep(.60,.72,cut+.16*exp(-max(d,0.)*2.4)-.1*(1.-abs(uShape.z))-.25*(1.-when))*exp(-max(d,0.)/(.3+.5*abs(uShape.z)))*mist*(1.-gone)*step(.001,when);
  float den=uTone*(line*1.9+wash*.62+cun*mix(.45,1.1,abs(uShape.z))*(slope<0.?1.:.55))*(1.+.7*(paper.r-.5));
  if(uShape.z<0.){
    // Beyond the break only his plan is there: a breath of charcoal, more pause than line.
    float plan=smoothstep(.016+aa,.004,abs(d-.01))*smoothstep(.5,.62,noise(vec2(u.x*3.4+3.,1.))*.8+paper.r*.25)*(1.-lineEnd)*drawn;
    if(uMoon.z>0.) plan*=smoothstep(uMoon.z*1.1,uMoon.z*1.8,distance(u,uMoon.xy));
    o=vec4((den+plan*.42)/${RANGE}.,0.,0.,0.); return;
  }
  // A nearer hill hides what lies behind it, down to where the mist begins.
  float cover=inside*smoothstep(0.,.4,seep)*exp(-max(d,0.)/.45)*(1.-gone)*.92*drawn*smoothstep(.0,.35,mist)*smoothstep(0.,.1,vP.x)*smoothstep(1.,.9,vP.x);
  o=vec4(den/${RANGE}.,0.,0.,cover);
}`;

export const SCREEN_VS = `void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.; gl_Position=vec4(c,0.,1.); }`;

/** The paper tile: R = tooth, G = fibres, B = cloudy formation, A = flecks. Repeats. */
export const PAPER_FS = `
uniform sampler2D uHair; uniform sampler2D uNoise; out vec4 o;
vec4 tile(vec2 p,float n){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f);
  vec4 a=texelFetch(uNoise,ivec2(mod(i,n)),0),b=texelFetch(uNoise,ivec2(mod(i+vec2(1,0),n)),0),
       c=texelFetch(uNoise,ivec2(mod(i+vec2(0,1),n)),0),d=texelFetch(uNoise,ivec2(mod(i+1.,n)),0);
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
void main(){
  vec2 u=gl_FragCoord.xy/1024.;
  vec4 h=texture(uHair,u);
  vec4 n1=tile(u*256.,256.),n2=tile(u*128.,128.),n3=tile(u*48.,48.);
  float tooth=n1.r*.34+n2.g*.36+n3.b*.18+h.r*.34-.08;
  float cloud=tile(u*5.,5.).r*.45+tile(u*11.,11.).g*.3+tile(u*27.,27.).b*.25;
  o=vec4(tooth,h.r,cloud,h.g);
}`;

export const SHOW_FS = `${COMMON}
uniform sampler2D uStill, uLive, uPaper;
uniform vec2 uView; uniform float uDpr, uAcross;
uniform vec4 uSheet, uBoard; uniform vec4 uRoll; // where the two rolls lie (start, end) and their radii
uniform vec4 uAir, uBlind;
uniform vec4 uDamp[4];  // x, y, radius, strength: wet paper swells
out vec4 o;
uniform vec4 uSheet2, uRoll2; uniform vec4 uTilt; // angle and pivot of a scroll that lies there rolled up, and how much it still lies
uniform vec4 uBrush; uniform float uFade;
/** The brush somebody left beside it: from the end of the handle to the tip. */
vec3 brush(vec3 col,vec2 p){
  vec2 ax=uBrush.zw-uBrush.xy; float L=length(ax); ax/=L; vec2 nx=vec2(-ax.y,ax.x);
  for(int i=0;i<2;i++){
    vec2 q=p-uBrush.xy-(i==0?vec2(.022,.034)*L:vec2(0.)); float t=dot(q,ax)/L, d=dot(q,nx);
    float hair=clamp((t-.77)/.23,0.,1.);
    float r=L*(t<.71?.0145+.0045*sin(3.14*clamp(t/.71,0.,1.)):t<.77?.0205:.0265*pow(1.-hair,.62)*(.78+.9*hair*(1.-hair)*1.6));
    float soft=i==0?.018*L:.7;
    float a=smoothstep(soft,-soft*(i==0?1.:.4),abs(d)-r)*smoothstep(-soft,soft,t*L)*smoothstep(-soft,soft,(1.-t)*L);
    if(i==0){ col*=1.-.5*a; continue; }
    float v=clamp(d/max(r,.5),-1.,1.); vec2 up=nx*v; float li=.42+.75*max(0.,sqrt(1.-v*v)*.75-(up.x*.5+up.y*.75)*.55);
    float grain=noise(vec2(t*22.,d*1.1+4.));
    vec3 c=t<.71?mix(vec3(.47,.33,.20),vec3(.36,.24,.14),grain):t<.77?vec3(.13,.11,.10):mix(vec3(.62,.58,.51),vec3(.09,.085,.085),smoothstep(.12,.5,hair+(noise(vec2(d*1.6,2.))-.5)*.3));
    if(t<.71) c*=1.-.35*smoothstep(.012,.0,abs(fract(t*2.9+.2)-.5)*.35);
    col=mix(col,c*li*1.12,a);
  }
  return col;
}
vec3 scene(vec4 uSheet,vec4 uRoll,vec4 uTilt){
  vec2 p=sheet(); p.y=uView.y-p.y;
  vec2 flat_=p;
  if(uTilt.w>0.){ float c=cos(uTilt.x), s=sin(uTilt.x); vec2 q=p-uTilt.yz; p=vec2(c*q.x+s*q.y,c*q.y-s*q.x)+uTilt.yz; }
  ivec2 ip=ivec2(gl_FragCoord.xy);
  vec4 pap=texture(uPaper,sheet()/512.);
  float along=uAcross>.5?p.x:p.y;
  // The desk: grey felt, in shade.
  float weave=noise(sheet()*1.3)*.5+noise(sheet()*vec2(.35,.9))*.5;
  vec3 desk=vec3(.315,.318,.30)*(.88+.2*weave);
  float light=mix(1.05,.9,smoothstep(0.,1.,(p.x/uView.x*.45+p.y/uView.y*.75)));
  // Panes of a tall window, far away and very soft.
  float band=(p.x*.9-p.y*.42)/max(uView.x,uView.y);
  light+=.018*smoothstep(.0,.16,abs(fract(band*1.9+.23)-.5)-.12)-.01;
  desk*=light;
  if(uTilt.w>0.){
    // Two panes of afternoon on the felt, and dusk around them.
    vec2 q=(flat_-uTilt.yz)/max(uAcross>.5?uView.y:uView.x,1.); q.x+=q.y*.45;
    float pane=smoothstep(.46,.36,abs(q.y))*smoothstep(.52,.42,abs(q.x))*smoothstep(.006,.03,abs(q.x+.02));
    desk*=mix(1.,.62+.62*pane+.25*exp(-dot(q,q)*3.),uTilt.w)*(1.+(weave-.5)*.16*uTilt.w);
  }
  float wob=(noise(vec2((uAcross>.5?p.x:p.y)*.05,3.))-.5)*1.6+(noise(vec2((uAcross>.5?p.x:p.y)*.4,9.))-.5)*.8;
  vec2 cut=uAcross>.5?vec2(p.y-uSheet.y,uSheet.w-p.y):vec2(p.x-uSheet.x,uSheet.z-p.x);
  float edge=min(cut.x,cut.y)+wob;
  float open=min(along-uRoll.x,uRoll.y-along);
  float isPaper=smoothstep(-.5,.5,edge)*step(0.,open);
  // Shadow of the sheet and the rolls on the desk.
  float sh=exp(-max(-edge,0.)/7.)*step(-20.,open)*(uTilt.w>0.?smoothstep(-16.,0.,open):1.);
  desk*=1.-.45*sh;
  vec3 col=desk;
  if(isPaper>0.){
    vec4 st=texelFetch(uStill,ip,0), lv=texelFetch(uLive,ip,0);
    float s=st.r*${RANGE}.;
    // Old traces inside the board may gather, but never as dark as a living figure.
    vec2 in2=min(p-uBoard.xy,uBoard.zw-p); float inb=smoothstep(-6.,2.,min(in2.x,in2.y));
    float lim=s<.16?s:.16+.26*(1.-exp(-(s-.16)/.26));
    s=mix(s,lim,inb)*(1.-uAir.y*.35*inb)+st.b*${RANGE}.*uAir.x;
    float ink=s*(1.-lv.a)+lv.r*${RANGE}.;
    float red=(st.g*(1.-lv.a)+lv.g)*${RANGE}.;
    float wet=lv.b;
    // Light grazes the tooth and the swellings of damp paper.
    vec2 g=vec2(dFdx(pap.r),-dFdy(pap.r));
    float relief=dot(g,vec2(.16,.2))*uDpr*.17;
    for(int i=0;i<4;i++) if(uDamp[i].w>0.){
      vec2 v=(p-uDamp[i].xy)/uDamp[i].z; float r=length(v);
      if(r<1.6){ vec2 n=v/max(r,.01);
        float h=cos(r*7.+noise(n*1.7+9.+float(i))*7.+n.x*n.y*1.5);
        relief+=uDamp[i].w*.075*h*smoothstep(1.6,.5,r)*smoothstep(0.,.35,r)*(v.x*.6+v.y*.8)/max(r,.2); }
    }
    if(uBlind.w>0.){
      // Pressed without ink: only the light finds it.
      vec2 q=(p-uBlind.xy)/uBlind.z; vec2 aq=abs(q); float m=max(aq.x,aq.y);
      vec2 cell=step(0.,q); float in1=smoothstep(.37,.34,m);
      #define H(v) (smoothstep(.5,.46,max(abs((v).x),abs((v).y)))-smoothstep(.40,.36,max(abs((v).x),abs((v).y)))+smoothstep(.31,.27,max(abs((v).x),abs((v).y)))*step(.0,(v).x*(v).y))
      float e2=.012; relief+=uBlind.w*.5*((H(q+vec2(e2,0.))-H(q-vec2(e2,0.)))+(H(q+vec2(0.,e2))-H(q-vec2(0.,e2))))*.35;
    }
    vec3 paper=vec3(.945,.927,.884);
    paper*=.975+.05*pap.b;
    paper-=vec3(.045,.05,.062)*pap.a;
    paper+=vec3(.018)*(pap.g-.3);
    paper*=light*(1.+relief);
    paper*=mix(.93,1.,smoothstep(0.,2.2,edge));
    ink*=1.+.22*wet;
    // Thin ink is cool, thick ink is warm and never quite black.
    vec3 absorb=mix(vec3(1.07,1.,.93),vec3(1.),smoothstep(.2,1.6,ink));
    col=paper*exp(-ink*absorb);
    col+=vec3(.043,.041,.043)*(1.-exp(-ink*.9))*light;
    col*=exp(-red*vec3(.16,1.55,1.75));
    // Falling away into the shadow under the rolls.
    col*=1.-.5*exp(-max(open,0.)/9.)-.12*exp(-max(open,0.)/34.);
    col=mix(desk,col,isPaper);
  }
  // The rolls: paper wound on a dark stick.
  for(int i=0;i<2;i++){
    float at=i==0?uRoll.x:uRoll.y, r=i==0?uRoll.z:uRoll.w;
    float t=(along-at)/r;
    float over=min(cut.x,cut.y);
    // Its shadow, also under its own soft edge.
    if(t>.6&&(i==1||uTilt.w>0.&&open<0.&&along<uRoll.x+uRoll.z+30.)) col*=1.-.42*exp(-max(along-at-r,0.)/8.)*smoothstep(-14.,2.,over);
    if(abs(t)<1.&&r>.5){
      float n=sqrt(1.-t*t), li=.34+.72*max(0.,n*.72-t*.6);
      vec3 c=vec3(.90,.885,.845)*(.96+.05*pap.b)*li;
      float aav=smoothstep(1.,1.-1.2/r,abs(t));
      if(over>-1.) col=mix(col,c,aav);
      else if(abs(t)*r<min(r*.62,8.)&&over>-12.){ float t2=t*r/min(r*.62,8.); col=vec3(.17,.13,.105)*(.4+1.1*max(0.,sqrt(1.-t2*t2)*.7-t2*.6))*smoothstep(1.,.9,abs(t2))+col*(1.-smoothstep(1.,.9,abs(t2))); }
    }
  }
  if(uTilt.w>0.&&uBrush.z!=uBrush.x) col=brush(col,flat_);
  return col;
}
void main(){
  vec3 col=scene(uSheet,uRoll,uTilt);
  if(uFade>0.) col=mix(col,scene(uSheet2,uRoll2,vec4(0.)),uFade);
  o=vec4(col+(noise(gl_FragCoord.xy*1.7)-.5)/200.,1.);
}`;
