// === park-ticket-office.js ===
// Ticket-office facade reconstructed from the user's October 2026 reference.
(function(root){
'use strict';
const REGIONS={sign:[0,0,1024,224],map:[0,224,224,512],notice:[256,224,512,512],noticeAlt:[512,224,768,512],ad:[800,224,1024,512]};
function frame(e){
 const p=e.pts,a=p[0],b=p[3],back=p[1],width=Math.hypot(b[0]-a[0],b[1]-a[1]),depth=Math.hypot(back[0]-a[0],back[1]-a[1]);
 const right=[(b[0]-a[0])/width,(b[1]-a[1])/width],inward=[(back[0]-a[0])/depth,(back[1]-a[1])/depth];
 return {width,depth,right,inward,front:[(a[0]+b[0])/2,(a[1]+b[1])/2],
  at:(u,d,y)=>[a[0]+right[0]*u*width+inward[0]*d,y,a[1]+right[1]*u*width+inward[1]*d]};
}
function panel(g,a,b,c,d,region){
 const start=g.data.length,[x0,y0,x1,y1]=region;
 g.quad(a,b,c,d,[0,0,0],6);
 const uv=[[x0,y1],[x1,y1],[x1,y0],[x0,y1],[x1,y0],[x0,y0]];
 for(let i=0;i<6;i++){
  g.data[start+i*10+6]=uv[i][0]/1024;g.data[start+i*10+7]=uv[i][1]/512;
 }
}
function build(g,e){
 const f=frame(e),at=f.at,white=[.91,.91,.88],trim=[.95,.95,.92],base=[.17,.09,.09],metal=[.80,.83,.85];
 function slab(u0,u1,d0,d1,y,h,color,material=7){
  const a=at(u0,d0,y),b=at(u1,d0,y),c=at(u1,d1,y),d=at(u0,d1,y),up=p=>[p[0],p[1]+h,p[2]];
  for(const [p,q] of [[a,b],[b,c],[c,d],[d,a]])g.quad(p,q,up(q),up(p),color,material);
  g.quad(up(a),up(d),up(c),up(b),color,material);
 }
 function face(u0,u1,y0,y1,depth,region){panel(g,at(u0,depth,y0),at(u1,depth,y0),at(u1,depth,y1),at(u0,depth,y1),region);}
 slab(0,1,0,f.depth,0,3.00,white);
 slab(-.008,1.008,-.035,f.depth+.035,2.96,.20,trim);
 slab(-.004,1.004,-.025,f.depth+.025,0,.14,base);
 // A continuous sill and pale frames replace the generic dark window pattern.
 slab(.105,.94,-.17,.025,.94,.09,trim);
 face(.115,.26,1.055,2.04,-.03,REGIONS.map);
 for(const u of [.108,.266])g.beam(at(u,-.06,.99),at(u,-.06,2.08),.025,trim,7,4);
 const left=.278,right=.929,count=7,step=(right-left)/count;
 for(let i=0;i<count;i++){
  const a=left+i*step+.006,b=left+(i+1)*step-.006;
  g.quad(at(a,-.022,1.04),at(b,-.022,1.04),at(b,-.022,2.07),at(a,-.022,2.07),[.38,.43,.43],3);
  face(a+.003,b-.003,1.065,2.035,-.035,i%2?REGIONS.noticeAlt:REGIONS.notice);
  for(const u of [a-.002,b+.002])g.beam(at(u,-.067,1.02),at(u,-.067,2.08),.022,trim,7,4);
  g.beam(at(a,-.065,1.44),at(b,-.065,1.44),.018,trim,7,4);
  g.beam(at(a,-.068,1.02),at(b,-.068,1.02),.025,trim,7,4);
  g.beam(at(a,-.068,2.08),at(b,-.068,2.08),.022,trim,7,4);
 }
 face(.018,.098,.23,2.035,-.055,REGIONS.ad);
 face(.94,.996,.23,2.035,-.055,REGIONS.ad);
 // A shallow quarter-cylinder forms the photographed continuous metal canopy.
 const steps=28,roof=(u,t,offset=0)=>at(u,-.03-(1.10+offset)*Math.sin(t),1.96+(.90+offset)*Math.cos(t));
 for(let i=0;i<steps;i++){
  const a=i*Math.PI/2/steps,b=(i+1)*Math.PI/2/steps;
  g.quad(roof(-.014,a),roof(1.014,a),roof(1.014,b),roof(-.014,b),metal,8);
  for(const u of [-.014,1.014])g.tri(at(u,-.03,1.96),roof(u,a),roof(u,b),[.71,.74,.75],8);
 }
 for(let u=.03;u<1;u+=.105)for(let i=0;i<steps;i++){
  const a=i*Math.PI/2/steps,b=(i+1)*Math.PI/2/steps;
  g.beam(roof(u,a,.008),roof(u,b,.008),.009,[.48,.53,.54],8,4);
 }
 g.beam(roof(-.014,Math.PI/2),roof(1.014,Math.PI/2),.025,[.81,.84,.83],8,6);
 // The roof sign has its own atlas region, with actual Cyrillic lettering.
 slab(.377,.653,.13,.25,3.20,.85,[.055,.065,.075],0);
 face(.38,.65,3.245,4.01,.115,REGIONS.sign);
 for(const u of [.40,.63]){
  g.beam(at(u,.18,3.12),at(u,.18,3.28),.024,[.12,.13,.13],2,4);
  g.beam(at(u,.19,3.58),at(u,.78,3.17),.018,[.12,.13,.13],2,4);
 }
}
function atlas(){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
 const c=canvas.getContext('2d');c.fillStyle='#eeeeea';c.fillRect(0,0,1024,512);
 c.fillStyle='#192028';c.fillRect(0,0,1024,224);
 c.font='bold 172px "Comic Sans MS", "Trebuchet MS", sans-serif';c.textBaseline='middle';
 const text='КАССА',measure=c.measureText(text).width;
 c.save();c.translate(55,117);c.scale(914/measure,1);c.fillStyle='#f7f5eb';c.fillText(text,0,0);c.restore();
 // The schematic and notice graphics are drawn here, not cropped from the panorama.
 c.fillStyle='#e4d86f';c.fillRect(0,224,224,288);
 c.fillStyle='#293e28';c.font='bold 12px sans-serif';c.textAlign='center';c.fillText('СХЕМА ПАРКА',112,244);
 c.beginPath();
 for(let i=0;i<=60;i++){
  const a=i*Math.PI/30,r=1+.08*Math.sin(a*5)+.06*Math.cos(a*7);
  const x=112+Math.cos(a)*82*r,y=373+Math.sin(a)*105*r;
  if(i)c.lineTo(x,y);else c.moveTo(x,y);
 }
 c.closePath();c.fillStyle='#558351';c.fill();c.save();c.clip();
 c.strokeStyle='#c5cba0';c.lineWidth=3;
 for(let i=0;i<7;i++){
  c.beginPath();c.moveTo(22+i*28,260);c.bezierCurveTo(65+i*10,330,145-i*8,402,30+i*27,490);c.stroke();
 }
 c.fillStyle='#376637';
 for(let i=0;i<85;i++){c.beginPath();c.arc(30+(i*47%167),270+(i*73%205),3+(i%3),0,Math.PI*2);c.fill();}
 c.restore();
 for(const [x0,y0,x1,y1] of [REGIONS.notice,REGIONS.noticeAlt]){
  c.fillStyle='#e9e9df';c.fillRect(x0,y0,x1-x0,y1-y0);
  c.fillStyle='#faf9f0';c.fillRect(x0+10,y0+10,x1-x0-20,165);
  c.fillStyle='#a93a32';c.fillRect(x0+12,y0+12,24,142);
  c.fillStyle='#666760';c.font='bold 17px sans-serif';c.fillText('БИЛЕТЫ',(x0+x1)/2+10,y0+31);
  for(let i=0;i<12;i++){
   c.fillStyle=i%4===0?'#85887f':'#b3b5a9';c.fillRect(x0+46,y0+47+i*9,155-(i*19%52),2);
  }
  c.strokeStyle='#b8bcb2';c.lineWidth=2;c.strokeRect(x0+8,y0+184,240,94);
  for(const dx of [28,203])for(let i=0;i<9;i++){
   c.fillStyle='#a4a99d';c.fillRect(x0+dx,y0+191+i*8,19+(i*7%13),2);
  }
  c.beginPath();c.arc(x0+127,y0+231,27,0,Math.PI*2);c.fillStyle='#b33d2e';c.fill();
  c.strokeStyle='#d8b07e';c.lineWidth=3;c.stroke();c.fillStyle='#f4ead6';c.font='bold 11px sans-serif';
  c.fillText('БИЛЕТ',x0+127,y0+232);
 }
 const [ax,ay,aw,ah]=[800,224,224,288];c.fillStyle='#f1e8d5';c.fillRect(ax,ay,aw,ah);
 for(let i=0;i<6;i++){
  const y=ay+i*48;c.fillStyle='#a34435';c.fillRect(ax+5,y+3,214,9);
  c.fillStyle=i%2?'#a9c6c7':'#d0b38e';c.fillRect(ax+10,y+16,204,26);
  for(let k=0;k<3;k++){
   c.beginPath();c.ellipse(ax+42+k*68,y+29,25,9,0,0,Math.PI*2);
   c.fillStyle=['#6c7580','#ad774f','#856e68'][(i+k)%3];c.fill();
  }
 }
 return canvas;
}
const api={frame,build,atlas};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkTicketOffice=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-transylvania.js ===
// Static carriage ride, reconstructed from two user-supplied panorama views.
(function(root){
'use strict';
const ART={tower:[0,0,512,768],coach:[512,0,1024,256],hub:[512,256,1024,512]};
const C={yellow:[.96,.68,.12],gold:[.83,.52,.09],pink:[.82,.20,.47],red:[.69,.13,.16],
 green:[.12,.36,.23],white:[.94,.93,.84],blue:[.15,.43,.58],steel:[.46,.51,.52],dark:[.10,.12,.13]};
function layout(e){
 let radius=Infinity;
 for(let i=0;i<e.pts.length;i++){
  const a=e.pts[i],b=e.pts[(i+1)%e.pts.length],dx=b[0]-a[0],dz=b[1]-a[1];
  radius=Math.min(radius,Math.abs(dx*(e.cz-a[1])-dz*(e.cx-a[0]))/Math.hypot(dx,dz));
 }
 const scale=radius/5.35,front=[-1,-.13],length=Math.hypot(...front);
 front[0]/=length;front[1]/=length;
 const right=[front[1],-front[0]];
 return {radius,scale,front,right,at:(x,y,z)=>[e.cx+scale*(right[0]*x+front[0]*z),y*scale,e.cz+scale*(right[1]*x+front[1]*z)]};
}
function imageQuad(g,a,b,c,d,region,u0=0,u1=1){
 const offset=g.data.length,[left,top,right,bottom]=region;
 g.quad(a,b,c,d,[0,0,0],9);
 const x0=left+(right-left)*u0,x1=left+(right-left)*u1;
 const uv=[[x0,bottom],[x1,bottom],[x1,top],[x0,bottom],[x1,top],[x0,top]];
 for(let i=0;i<6;i++){g.data[offset+i*10+6]=uv[i][0]/1024;g.data[offset+i*10+7]=uv[i][1]/1024;}
}
function build(g,e){
 const f=layout(e),at=f.at;
 const beam=(a,b,r,c,m=10,sides=4)=>g.beam(at(...a),at(...b),r*f.scale,c,m,sides);
 const quad=(a,b,c,d,col,m=10)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,m);
 const circle=(a,r,y)=>[Math.sin(a)*r,y,Math.cos(a)*r];
 function box(x,y,z,w,h,d,col,m=10){
  const p=[[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2]];
  for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];quad(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,m);}
  quad([p[0][0],y+h,p[0][2]],[p[3][0],y+h,p[3][2]],[p[2][0],y+h,p[2][2]],[p[1][0],y+h,p[1][2]],col,m);
 }
 function bulb(p,r,col){
  const axes=[[r,0,0],[-r,0,0],[0,r,0],[0,-r,0],[0,0,r],[0,0,-r]];
  const points=axes.map(a=>at(p[0]+a[0],p[1]+a[1],p[2]+a[2]));
  for(const t of [[0,2,4],[4,2,1],[1,2,5],[5,2,0],[0,4,3],[4,1,3],[1,5,3],[5,0,3]])g.tri(points[t[0]],points[t[1]],points[t[2]],col,10);
 }
 function ring(radius,y,thickness,color,segments=48){
  for(let i=0;i<segments;i++)beam(circle(i*Math.PI*2/segments,radius,y),circle((i+1)*Math.PI*2/segments,radius,y),thickness,color,10,4);
 }
 function frustum(low,high,y0,y1,color,art){
  for(let i=0;i<8;i++){
   const a=i*Math.PI/4+Math.PI/8,b=(i+1)*Math.PI/4+Math.PI/8;
   const p=[circle(a,low,y0),circle(b,low,y0),circle(b,high,y1),circle(a,high,y1)];
   if(art)imageQuad(g,...p.map(v=>at(...v)),art);else quad(...p,color);
  }
 }
 // Metal turntable and the low red-and-gold central mechanism.
 for(let i=0;i<64;i++){
  const a=i*Math.PI/32,b=(i+1)*Math.PI/32;
  g.tri(at(0,.16,0),at(...circle(a,5.12,.16)),at(...circle(b,5.12,.16)),[.57,.59,.57],2);
  quad(circle(a,5.12,.02),circle(b,5.12,.02),circle(b,5.12,.16),circle(a,5.12,.16),C.dark);
 }
 frustum(.72,1.32,.25,1.13,C.red);frustum(1.32,1.37,1.13,1.46,C.red);
 frustum(1.37,.83,1.46,2.02,C.yellow,ART.hub);frustum(.83,.60,2.02,2.55,C.red);
 for(const [r,y] of [[.78,.3],[1.32,1.12],[1.38,1.45],[.84,2.02]])ring(r,y,.045,C.gold,24);
 // Four painted tapered panels with arched marquee tops.
 for(let side=0;side<4;side++){
  const angle=side*Math.PI/2,ca=Math.cos(angle),sa=Math.sin(angle);
  const rotate=p=>[p[0]*ca+p[2]*sa,p[1],-p[0]*sa+p[2]*ca];
  const face=(u,v)=>rotate([(u-.5)*2*(.53+(1.65-.53)*v),2.47+(2.78+.44*Math.sin(u*Math.PI))*v,.53+1.12*v]);
  for(let i=0;i<8;i++){
   const u=i/8,v=(i+1)/8;
   imageQuad(g,at(...face(u,0)),at(...face(v,0)),at(...face(v,1)),at(...face(u,1)),ART.tower,u,v);
   beam(face(u,1),face(v,1),.075,C.yellow);
  }
  beam(face(0,0),face(1,0),.10,C.red);
  for(const u of [0,1])beam(face(u,0),face(u,1),.115,C.yellow);
  for(let i=0;i<13;i++){
   const u=(i+.5)/13,p=face(u,1);p[1]-=.14;bulb(p,.047,i%2?C.white:C.red);
  }
  for(const u of [.025,.975])for(let i=0;i<8;i++)bulb(face(u,.12+i*.10),.045,i%2?C.yellow:C.red);
 }
 // Four outward arms and white swan ornaments above the carriage roofs.
 function swan(x,z,a){
  const ux=Math.cos(a),uz=-Math.sin(a),point=(s,y)=>[x+ux*s,y,z+uz*s];
  for(let i=0;i<6;i++){
   const spread=-.8+i*.24;
   beam(point(.05,5.54),point(spread,6.25+(.5-Math.abs(spread))*.24),.10,C.white,10,4);
  }
  const neck=[[.05,5.58],[.32,5.94],[.40,6.32],[.34,6.66],[.15,6.88],[-.04,6.91],[-.17,6.83]];
  for(let i=0;i+1<neck.length;i++)beam(point(...neck[i]),point(...neck[i+1]),.065,C.white,10,5);
  bulb(point(-.17,6.83),.09,C.white);bulb(point(-.20,6.85),.018,C.dark);
  beam(point(-.20,6.82),point(-.34,6.80),.027,C.gold,10,4);
 }
 for(let i=0;i<4;i++){
  const a=Math.PI/4+i*Math.PI/2,outer=circle(a,3.55,5.10),inner=circle(a,1.85,4.92);
  beam(inner,outer,.16,C.yellow,10,6);
  beam(circle(a,2.5,2.65),outer,.075,C.yellow);
  beam(circle(a,3.55,2.15),outer,.075,C.gold);
  beam(circle(a,3.55,2.30),circle(a,3.55,4.20),.115,C.pink);
  bulb(outer,.24,C.yellow);bulb([outer[0],outer[1],outer[2]+.02],.14,C.white);
  swan(outer[0],outer[2],a);
 }
 // Carriages keep their wheels and passenger cages, rather than generic blocks.
 function coach(angle,index){
  const center=circle(angle,3.48,0),tangent=[Math.cos(angle),-Math.sin(angle)],radial=[Math.sin(angle),Math.cos(angle)];
  const p=(x,y,z)=>[center[0]+tangent[0]*x+radial[0]*z,y,center[2]+tangent[1]*x+radial[1]*z];
  const color=[C.pink,C.red,C.green,C.blue][index];
  const q=(a,b,c,d,col,m=10)=>quad(p(...a),p(...b),p(...c),p(...d),col,m);
  for(const side of [-1,1]){
   q([-1.08,.67,side*.51],[1.08,.67,side*.51],[1.08,1.27,side*.51],[-1.08,1.27,side*.51],color);
   imageQuad(g,at(...p(-.97,.72,side*.525)),at(...p(.97,.72,side*.525)),at(...p(.97,1.18,side*.525)),at(...p(-.97,1.18,side*.525)),ART.coach,side<0?1:0,side<0?0:1);
   for(const y of [.65,1.29,1.65])beam(p(-1.12,y,side*.54),p(1.12,y,side*.54),.035,C.gold,10,3);
   for(const x of [-1.1,-.36,.36,1.1])beam(p(x,1.27,side*.54),p(x,1.68,side*.54),.028,C.gold,10,3);
  }
  q([-1.08,.67,-.51],[-1.08,.67,.51],[-1.08,1.27,.51],[-1.08,1.27,-.51],color);
  q([1.08,.67,.51],[1.08,.67,-.51],[1.08,1.27,-.51],[1.08,1.27,.51],color);
  q([-1.05,.68,-.5],[1.05,.68,-.5],[1.05,.68,.5],[-1.05,.68,.5],C.dark);
  for(const x of [-.55,.55]){
   q([x-.34,.86,-.42],[x+.34,.86,-.42],[x+.34,.86,.42],[x-.34,.86,.42],C.red);
   beam(p(x,.87,-.43),p(x,1.3,-.43),.065,C.red,10,4);
  }
  for(const x of [-.92,.92])for(const z of [-.46,.46])beam(p(x,1.26,z),p(x,2.37,z),.027,color,10,3);
  const roof=(a,y)=>p(Math.cos(a)*1.25,y,Math.sin(a)*.70);
  for(let i=0;i<16;i++){
   const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
   quad(roof(a,2.30),roof(b,2.30),roof(b,2.46),roof(a,2.46),color);
   g.tri(at(...p(0,2.52,0)),at(...roof(a,2.46)),at(...roof(b,2.46)),C.yellow,10);
  }
  for(const x of [-.92,.92]){
   bulb(p(x,2.55,0),.10,C.pink);
   for(const side of [-1,1]){
    const z=side*.65,cy=.65,r=.49;
    for(let j=0;j<16;j++){
     const a=j*Math.PI/8,b=(j+1)*Math.PI/8;
     beam(p(x+Math.cos(a)*r,cy+Math.sin(a)*r,z),p(x+Math.cos(b)*r,cy+Math.sin(b)*r,z),.026,C.gold,10,3);
    }
    for(let j=0;j<8;j++){
     const a=j*Math.PI/4;
     beam(p(x,cy,z),p(x+Math.cos(a)*r,cy+Math.sin(a)*r,z),.014,C.gold,10,3);
    }
    bulb(p(x,cy,z),.075,C.yellow);
   }
  }
  beam(p(-.9,.41,-.46),p(.9,.41,.46),.06,C.yellow);
 }
 for(let i=0;i<4;i++)coach(Math.PI/4+i*Math.PI/2,i);
 // Dracula-shaped finial and the small crown below it.
 beam([0,5.58,0],[0,6.10,0],.26,C.yellow,10,10);ring(.61,5.97,.065,C.white,20);
 for(let i=0;i<12;i++)beam(circle(i*Math.PI/6,.51,5.98),circle(i*Math.PI/6,.47,6.12),.033,C.white,10,4);
 box(0,6.10,0,.32,.66,.22,[.14,.11,.21]);
 quad([-.17,6.65,-.1],[.17,6.65,-.1],[.34,6.13,-.18],[-.34,6.13,-.18],[.20,.10,.25]);
 beam([-.10,6.12,0],[-.12,5.99,.02],.065,C.dark);beam([.1,6.12,0],[.14,5.99,.02],.065,C.dark);
 bulb([0,6.91,.01],.155,[.77,.77,.65]);
 beam([0,7.02,.01],[0,7.20,.01],.15,C.dark,10,10);ring(.20,7.02,.024,C.dark,16);
 beam([-.14,6.64,0],[-.29,6.35,.01],.055,[.14,.11,.21]);beam([.14,6.64,0],[.35,6.48,.04],.055,[.14,.11,.21]);
 // Green wire fence with an opening toward the ticket office.
 const fenceR=5.22;
 for(let i=0;i<48;i++){
  const a=i*Math.PI/24,b=(i+1)*Math.PI/24,mid=(a+b)/2;
  if(Math.min(mid,Math.PI*2-mid)<.19)continue;
  for(const y of [.24,1.49])beam(circle(a,fenceR,y),circle(b,fenceR,y),.022,C.green,10,4);
  beam(circle(a,fenceR,.23),circle(a,fenceR,1.5),i%4===0?.043:.010,C.green,10,3);
  const c=(a+b)/2;beam(circle(c,fenceR,.23),circle(c,fenceR,1.49),.009,C.green,10,3);
  for(const y of [.65,1.05])beam(circle(a,fenceR,y),circle(b,fenceR,y),.008,C.green,10,3);
 }
 // A blue translucent-looking arched entry canopy stays below the tall sculpture.
 const centerX=1.17;
 for(const x of [-.10,2.44])for(const z of [4.0,5.15])beam([x,.18,z],[x,2.50,z],.055,C.green,10,6);
 for(let i=0;i<16;i++){
  const a=-Math.PI/2+i*Math.PI/16,b=-Math.PI/2+(i+1)*Math.PI/16;
  const p=(t,z)=>[centerX+Math.sin(t)*1.46,2.42+Math.cos(t)*.53,z];
  quad(p(a,3.88),p(b,3.88),p(b,5.28),p(a,5.28),[.37,.62,.71],3);
  for(const z of [3.88,5.28])beam(p(a,z),p(b,z),.024,C.blue,10,4);
 }
 box(2.65,.18,4.50,.52,1.11,.48,C.yellow);
 box(2.61,.20,4.17,.32,.48,.10,C.dark);
}
function atlas(){
 const cv=document.createElement('canvas');cv.width=cv.height=1024;
 const c=cv.getContext('2d');c.fillStyle='#122a40';c.fillRect(0,0,1024,1024);
 function ellipse(x,y,rx,ry,color){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=color;c.fill();}
 function character(x,y,s,kind){
  c.save();c.translate(x,y);c.scale(s,s);
  const cape=kind===0?'#101c30':kind===1?'#cf7247':kind===2?'#c6cab6':'#74574b';
  c.fillStyle=cape;c.beginPath();c.moveTo(-30,5);c.lineTo(-65,150);c.lineTo(60,150);c.lineTo(28,5);c.closePath();c.fill();
  ellipse(0,0,23,36,kind===3?'#937863':'#dad6bd');
  if(kind===0){
   c.fillStyle='#111827';c.beginPath();c.moveTo(-24,-8);c.lineTo(-18,-38);c.lineTo(22,-35);c.lineTo(24,-4);c.lineTo(7,-24);c.lineTo(0,-15);c.lineTo(-8,-25);c.closePath();c.fill();
   c.fillStyle='#643963';c.beginPath();c.moveTo(-30,6);c.lineTo(0,48);c.lineTo(31,6);c.lineTo(18,71);c.lineTo(-16,71);c.fill();
  }else if(kind===1){
   ellipse(-24,-2,10,39,'#c86d35');ellipse(22,-7,12,35,'#b76031');
  }else if(kind===2){
   c.strokeStyle='#8d9e97';c.lineWidth=3;
   for(let i=0;i<7;i++){c.beginPath();c.moveTo(-23,-22+i*8);c.lineTo(23,-31+i*8);c.stroke();}
  }else{ellipse(0,20,17,13,'#bda783');}
  for(const side of [-1,1]){ellipse(side*8,-4,3,4,'#f9faf2');ellipse(side*8,-3,1.7,2.5,'#1b2730');}
  c.strokeStyle='#645466';c.lineWidth=2;c.beginPath();c.moveTo(-7,17);c.quadraticCurveTo(0,21,7,15);c.stroke();
  c.restore();
 }
 const sky=c.createLinearGradient(0,0,0,768);sky.addColorStop(0,'#65a6bd');sky.addColorStop(.45,'#143348');sky.addColorStop(1,'#071727');
 c.fillStyle=sky;c.fillRect(0,0,512,768);
 c.strokeStyle='#d4a441';c.lineWidth=12;c.strokeRect(10,12,492,742);
 // Marquee stripes and deliberately redrawn character art, without panorama pixels.
 for(let y=18;y<210;y+=36){c.fillStyle='#78b5ce';c.fillRect(20,y,472,14);}
 c.fillStyle='#e2e4cb';c.fillRect(34,95,444,86);c.strokeStyle='#a42f4b';c.lineWidth=4;c.strokeRect(34,95,444,86);
 c.save();c.translate(45,140);c.font='bold 49px Georgia,serif';c.textBaseline='middle';
 c.scale(422/c.measureText('HOTEL TRANSYLVANIA').width,1);c.fillStyle='#243949';c.fillText('HOTEL TRANSYLVANIA',0,0);c.restore();
 for(let i=0;i<15;i++)for(const y of [28,198])ellipse(33+i*32,y,7,7,i%2?'#eee7b8':'#a62645');
 character(147,448,1.10,1);character(260,387,1.66,0);character(366,469,1.05,2);character(87,565,.70,3);
 c.fillStyle='#173d44';c.beginPath();c.moveTo(20,718);c.quadraticCurveTo(230,651,492,710);c.lineTo(492,755);c.lineTo(20,755);c.fill();
 c.fillStyle='#23573f';c.fillRect(512,0,512,256);c.strokeStyle='#d0a640';c.lineWidth=10;c.strokeRect(519,7,498,242);
 for(let i=0;i<4;i++)character(575+i*125,92,.76,i);
 c.fillStyle='#3d7567';c.fillRect(512,256,512,256);
 c.fillStyle='#7ba3a0';c.beginPath();c.moveTo(512,415);c.quadraticCurveTo(780,310,1024,417);c.lineTo(1024,503);c.lineTo(512,503);c.fill();
 for(let i=0;i<5;i++){
  c.fillStyle=i%2?'#365044':'#263e35';c.fillRect(560+i*91,314,44,128);
  c.beginPath();c.moveTo(546+i*91,315);c.lineTo(582+i*91,274-i%2*24);c.lineTo(618+i*91,315);c.fill();
 }
 c.strokeStyle='#d5a547';c.lineWidth=10;c.strokeRect(519,263,498,242);
 return cv;
}
const api={layout,build,atlas};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkTransylvania=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-upside-down-house.js ===
// Exterior reconstructed from the user's Tramvaynaya Street panoramas.
(function(root){
'use strict';
const C={wood:[.31,.23,.23],roof:[.76,.18,.075],edge:[.88,.25,.12],white:[.91,.92,.89],
 glass:[.20,.27,.28],dark:[.16,.17,.18],soil:[.17,.15,.12],pot:[.67,.69,.65],gold:[.85,.66,.14]};
function footprint(e){
 // Clockwise quarter-turn about the mapped centre, facing the adjacent path.
 return e.pts.map(([x,z])=>[e.cx-(z-e.cz),e.cz+(x-e.cx)]);
}
function inside(p,x,z){
 let hit=false;
 for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>z)!==(p[j][1]>z)&&x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0])hit=!hit;
 return hit;
}
function nearBoundary(p,x,z,pad){
 return p.some((a,i)=>{
  const b=p[(i+1)%p.length],dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));
  return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)<=pad;
 });
}
function applyGround(cats,park,e){
 const rotated=footprint(e),both=e.pts.concat(rotated),pad=park.mpp*Math.SQRT2;
 const xs=both.map(p=>p[0]),zs=both.map(p=>p[1]);
 const x0=Math.max(0,Math.floor((Math.min(...xs)-pad-park.x0)/park.mpp));
 const x1=Math.min(park.w-1,Math.ceil((Math.max(...xs)+pad-park.x0)/park.mpp));
 const z0=Math.max(0,Math.floor((Math.min(...zs)-pad-park.z0)/park.mpp));
 const z1=Math.min(park.h-1,Math.ceil((Math.max(...zs)+pad-park.z0)/park.mpp));
 for(let iz=z0;iz<=z1;iz++)for(let ix=x0;ix<=x1;ix++){
  const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,index=iz*park.w+ix;
  if((cats[index]&31)===5&&(inside(e.pts,x,z)||nearBoundary(e.pts,x,z,pad)))cats[index]=(cats[index]&64)|11;
  if(inside(rotated,x,z))cats[index]=(cats[index]&64)|5;
 }
}
function frame(e){
 const [backRight,backLeft,left,right]=footprint(e);
 const width=Math.hypot(right[0]-left[0],right[1]-left[1]);
 const mid=[(left[0]+right[0])/2,(left[1]+right[1])/2];
 const depth=Math.hypot((backLeft[0]+backRight[0])/2-mid[0],(backLeft[1]+backRight[1])/2-mid[1]);
 const across=[(right[0]-left[0])/width,(right[1]-left[1])/width],front=[-across[1],across[0]];
 return {width,depth,front,right:across,center:mid,height:6.8,at:(x,y,d)=>{
  const u=x/width+.5,t=-d/depth;
  const a=left.map((v,i)=>v+(right[i]-v)*u),b=backLeft.map((v,i)=>v+(backRight[i]-v)*u);
  return [a[0]+(b[0]-a[0])*t,y,a[1]+(b[1]-a[1])*t];
 }};
}
function build(g,e){
 const f=frame(e),at=f.at,W=f.width/2,D=f.depth;
 const quad=(a,b,c,d,col,mat=12)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat);
 const tri=(a,b,c,col,mat=12)=>g.tri(at(...a),at(...b),at(...c),col,mat);
 const beam=(a,b,r,col,mat=7,sides=4)=>g.beam(at(...a),at(...b),r,col,mat,sides);
 function box(x,y,d,w,h,depth,col,mat=7){
  const p=[[x-w/2,y,d-depth/2],[x+w/2,y,d-depth/2],[x+w/2,y,d+depth/2],[x-w/2,y,d+depth/2]];
  for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];quad(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}
  quad([p[0][0],y+h,p[0][2]],[p[3][0],y+h,p[3][2]],[p[2][0],y+h,p[2][2]],[p[1][0],y+h,p[1][2]],col,mat);
 }
 function window(x,y,d,w,h,side=0){
  const p=(u,v,out=0)=>side?[x+side*out,v,d+u]:[x+u,v,d+out];
  quad(p(-w/2,y),p(w/2,y),p(w/2,y+h),p(-w/2,y+h),C.glass,3);
  for(const u of [-w/2,0,w/2])beam(p(u,y,.025),p(u,y+h,.025),u===0?.023:.045,C.white);
  for(const v of [y,y+h])beam(p(-w/2,v,.025),p(w/2,v,.025),.045,C.white);
 }
 // The rotated footprint carries the upper walls; the roof is below them.
 box(0,2.28,-D/2,W*2,4.27,D,C.wood,12);
 box(0,2.35,.20,2.65,4.20,.62,C.wood,12);
 const roofD=y=>.22-(2.30-y)*.25;
 for(const s of [-1,1]){
  quad([s*1.35,2.30,.22],[s*(W+.20),2.30,.22],[s*(W-.55),.13,roofD(.13)],[s*.83,.13,roofD(.13)],C.roof,11);
  quad([s*(W+.20),2.30,.22],[s*(W+.20),2.30,-D-.20],[s*(W-.55),.13,-D+.48],[s*(W-.55),.13,roofD(.13)],C.roof,11);
  beam([s*1.35,2.30,.25],[s*(W+.20),2.30,.25],.065,C.edge,10);
  // Downward-pointing dormer windows sit on the low red slopes.
  const x=s*(W+1.35)/2,p=(u,y)=>[x+u,y,roofD(y)+.04];
  const polygon=[p(-.48,1.91),p(.48,1.91),p(.48,1.42),p(0,.89),p(-.48,1.42)];
  quad(polygon[4],polygon[3],polygon[2],polygon[0],C.glass,3);
  tri(polygon[0],polygon[2],polygon[1],C.glass,3);
  for(let i=0;i<5;i++)beam(polygon[i],polygon[(i+1)%5],.045,C.white);
  beam(p(-.46,1.43),p(.46,1.43),.026,C.white);
 }
 quad([-W-.20,2.30,-D-.20],[W+.20,2.30,-D-.20],[W-.55,.13,-D+.48],[-W+.55,.13,-D+.48],C.roof,11);
 // Broad foundation cap above the walls, with a stepped central projection.
 box(0,6.55,-D/2,W*2+.70,.25,D+.78,C.dark,2);
 box(0,6.55,.47,3.02,.25,.94,C.dark,2);
 for(const [a,b] of [[[-W-.35,6.54,.40],[W+.35,6.54,.40]],
  [[-W-.35,6.54,-D-.38],[-W-.35,6.54,.40]],[[W+.35,6.54,.40],[W+.35,6.54,-D-.38]]])beam(a,b,.036,C.white);
 beam([-1.51,6.54,.95],[1.51,6.54,.95],.036,C.white);
 // Two upper front windows and inverted flower boxes above them.
 for(const s of [-1,1]){
  const x=s*(W+1.35)/2;
  window(x,3.58,.025,.94,1.24);
  box(x,4.99,.10,.80,.18,.28,C.pot);
  for(let i=0;i<9;i++){
   const u=x-.34+i*.083,y=4.87+(i%3)*.025;
   beam([u,5.0,.18],[u,y,.20],.010,[.23,.35,.20],7,3);
   box(u,y,.205,.055,.045,.04,i%2?[.73,.44,.24]:[.65,.31,.41]);
  }
 }
 for(const s of [-1,1])window(s*(W+.015),3.48,-D*.50,1.02,1.23,s);
 for(const x of [-W*.52,W*.52])window(x,3.58,-D-.018,1.0,1.24);
 // An upright entrance is cut into the upside-down roof; no interior is modelled.
 window(0,.28,.54,1.03,2.05);
 beam([.28,.52,.59],[.28,.80,.59],.017,[.59,.62,.61],2,4);
 for(let i=0;i<3;i++)box(0,.035+i*.075,.97-i*.22,1.20,.075,.48,[.38,.36,.31],1);
 for(const s of [-1,1]){
  beam([s*1.34,2.40,.62],[s*.79,.08,.93],.065,C.white);
  beam([s*1.43,2.41,.59],[s*.89,.07,.91],.043,C.edge,10);
 }
 // Small inverted balcony: white balusters hang below the heavy upper rail.
 box(0,2.91,.66,2.95,.15,.86,C.white);
 box(0,2.20,.62,2.84,.07,.72,C.white);
 for(let i=0;i<8;i++){
  const x=-1.30+i*2.60/7;
  beam([x,2.26,.99],[x,2.91,.99],.020,C.white);
  for(const y of [2.36,2.71]){
   beam([x,y-.06,.99],[x,y,.99],.041,C.white,7,5);
   beam([x,y,.99],[x,y+.06,.99],.041,C.white,7,5);
  }
 }
 // Two inverted planters with bare trunks and fine dangling roots.
 for(const x of [-.93,.93]){
  for(let i=0;i<12;i++){
   const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
   const p=(t,y,r)=>[x+Math.cos(t)*r,y,.80+Math.sin(t)*r];
   quad(p(a,6.49,.15),p(b,6.49,.15),p(b,6.13,.24),p(a,6.13,.24),C.pot,7);
   tri([x,6.12,.80],p(a,6.12,.23),p(b,6.12,.23),C.soil,7);
   beam(p(a,6.46,.157),p(a,6.16,.236),.008,C.white,7,3);
  }
  beam([x,6.12,.80],[x-.05,5.57,.82],.048,[.50,.51,.47],7,5);
  beam([x-.05,5.57,.82],[x+.03,5.02,.86],.031,[.50,.51,.47],7,5);
  for(let i=0;i<7;i++){
   const a=i*2.4,dx=Math.cos(a)*(.15+i*.018),dz=Math.sin(a)*.11;
   const from=[x+.03,5.04,.86],mid=[x+dx,4.78-i*.025,.88+dz];
   beam(from,mid,.010,[.40,.39,.33],7,3);
   for(const s of [-1,1])beam(mid,[mid[0]+s*.11,mid[1]-.20-(i%2)*.05,mid[2]+s*.04],.005,[.43,.42,.34],7,3);
  }
 }
 // The photographed maroon boat and yellow watering can beneath the top slab.
 for(let i=0;i<8;i++){
  const a=i/8,b=(i+1)/8,p=(t,top,d=.73)=>[1.57+t*2.53,5.65+(top?.34:-.05)*Math.sin(t*Math.PI),d];
  quad(p(a,0),p(b,0),p(b,1),p(a,1),[.44,.23,.28],10);
  quad(p(a,1),p(b,1),p(b,1,.12),p(a,1,.12),[.36,.19,.23],10);
  beam(p(a,0),p(b,0),.026,[.12,.32,.56],10);
 }
 box(1.65,5.96,.24,.24,.30,.20,C.gold,10);
 beam([1.78,6.07,.26],[2.03,5.91,.27],.029,C.gold,10);
 for(let i=0;i<10;i++){
  const a=i*Math.PI/5,b=(i+1)*Math.PI/5;
  beam([1.65+Math.cos(a)*.22,6.40+Math.sin(a)*.08,.10],[1.65+Math.cos(b)*.22,6.40+Math.sin(b)*.08,.10],.009,C.gold,10,3);
 }
 // A short upside-down stair flight is visible at the upper right corner.
 for(let i=0;i<6;i++)box(W+.13,5.58+i*.15,-.08-i*.27,.36,.15,.28,C.white);
}
const api={frame,build,footprint,applyGround,inside,nearBoundary};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkUpsideDownHouse=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-house-surroundings.js ===
// The small waterfront structures beside the upside-down house.
(function(root){
'use strict';
const House=typeof module!=='undefined'&&module.exports?require('./park-upside-down-house.js'):root.ParkUpsideDownHouse;
const C={wood:[.28,.23,.22],dark:[.12,.14,.17],white:[.89,.91,.88],glass:[.17,.23,.25],steel:[.48,.54,.56],red:[.75,.17,.07],concrete:[.57,.56,.51],blue:[.12,.47,.70]};
const sites={policePost:{x:-10,d:-1.2,w:3.5,depth:2.25,h:2.65},shoreTicket:{x:7.8,d:-.65,w:2.2,depth:1.85,h:2.75}};
// The entrance landing and crossbar are traced from World Imagery.
const landing={x:-12.45,z:-410.10}, head={x:-36.36,z:-442.34};
const dx=head.x-landing.x,dz=head.z-landing.z,reach=Math.hypot(dx,dz);
const pier={...landing,heading:Math.atan2(dx,-dz),reach,width:1.95,span:19.35,headWidth:2.3,rise:.28,ramp:3.8};
const forwardX=dx/reach,forwardZ=dz/reach,rightX=-forwardZ,rightZ=forwardX;
function atPier(across,along){return {x:landing.x+across*rightX+along*forwardX,z:landing.z+across*rightZ+along*forwardZ};}
function heightAt(x,z){
 if(x< -46||x> -10||z< -451||z> -408)return null;
 const offX=x-landing.x,offZ=z-landing.z;
 const across=offX*rightX+offZ*rightZ,along=offX*forwardX+offZ*forwardZ;
 if(Math.abs(along-reach)<=pier.headWidth/2&&Math.abs(across)<=pier.span/2)return pier.rise;
 if(along>=0&&along<reach&&Math.abs(across)<=pier.width/2)return pier.rise*Math.min(1,along/pier.ramp);
 return null;
}
const berths=[
 [-7.25,1],[-2.45,1],[2.45,1],[7.25,1],[-6.5,-1],[5.8,-1]
].map(([across,side],i)=>({
 ...atPier(across,reach+side*3.25),heading:pier.heading+(side<0?Math.PI:0),
 board:atPier(across,reach+side*.63),approach:atPier(across,reach),
 model:i%2?'catamaranWhite':'catamaranBlue',along:reach+i*1.7,
}));
function rect(f,x,d,w,depth){return [[x-w/2,d-depth/2],[x+w/2,d-depth/2],[x+w/2,d+depth/2],[x-w/2,d+depth/2]].map(p=>{const q=f.at(p[0],0,p[1]);return [q[0],q[2]];});}
function orientCabin(e,p){
 // Quarter-turn toward the house, around the police cabin's existing centre.
 return e.kind==='policePost'?[e.cx+p[2]-e.cz,p[1],e.cz-p[0]+e.cx]:p;
}
function footprint(e){const s=sites[e.kind];return rect(House.frame(e.house),s.x,s.d,s.w,s.depth).map(([x,z])=>{const p=orientCabin(e,[x,0,z]);return [p[0],p[2]];});}
function layout(house,kind){const s=sites[kind],p=House.frame(house).at(s.x,0,s.d);return {cx:p[0],cz:p[2],house};}
function tools(g,house){
 const at=House.frame(house).at;
 const quad=(a,b,c,d,col,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat);
 const beam=(a,b,r,col=C.steel,mat=2,sides=4)=>g.beam(at(...a),at(...b),r,col,mat,sides);
 function box(x,y,d,w,h,depth,col,mat=7){
  const p=[[x-w/2,y,d-depth/2],[x+w/2,y,d-depth/2],[x+w/2,y,d+depth/2],[x-w/2,y,d+depth/2]];
  for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];quad(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}
  quad([x-w/2,y+h,d-depth/2],[x-w/2,y+h,d+depth/2],[x+w/2,y+h,d+depth/2],[x+w/2,y+h,d-depth/2],col,mat);
 }
 function window(x,d,y,w,h,door=false){
  quad([x-w/2,y,d],[x+w/2,y,d],[x+w/2,y+h,d],[x-w/2,y+h,d],C.glass,3);
  for(const u of [-w/2,w/2])beam([x+u,y,d+.025],[x+u,y+h,d+.025],.035,C.white,7);
  for(const v of [y,y+h])beam([x-w/2,v,d+.025],[x+w/2,v,d+.025],.04,C.white,7);
  if(!door)beam([x,y,d+.03],[x,y+h,d+.03],.025,C.white,7);
  beam([x-w/2,y+h*.38,d+.03],[x+w/2,y+h*.38,d+.03],.022,C.white,7);
  if(door)beam([x+w*.30,y+.85,d+.06],[x+w*.30,y+1.08,d+.06],.018,C.steel);
 }
 function sign(x,d,y,w,h,row){
  const start=g.data.length;quad([x-w/2,y,d],[x+w/2,y,d],[x+w/2,y+h,d],[x-w/2,y+h,d],[0,0,0],13);
  const top=row*.5+.015,bottom=(row+1)*.5-.015,uv=[[.02,bottom],[.98,bottom],[.98,top],[.02,bottom],[.98,top],[.02,top]];
  for(let i=0;i<6;i++){g.data[start+i*10+6]=uv[i][0];g.data[start+i*10+7]=uv[i][1];}
 }
 return {at,quad,beam,box,window,sign};
}
function cabin(g,e){
 const start=g.data.length,s=sites[e.kind],{box,quad,beam,window,sign}=tools(g,e.house),x=s.x,d=s.d,front=d+s.depth/2,police=e.kind==='policePost';
 box(x,.015,d,s.w+.6,.12,s.depth+.7,C.concrete,1);
 box(x,.15,d,s.w,2.23,s.depth,C.wood,police?1:12);
 box(x,.13,d,s.w+.04,.12,s.depth+.04,C.dark,2);
 box(x,2.38,d,s.w+.4,s.h-2.38,s.depth+.35,C.dark,2);
 beam([x-s.w/2-.2,2.39,front+.18],[x+s.w/2+.2,2.39,front+.18],.025,C.white,7);
 sign(x,front+.19,2.40,s.w+.28,s.h-2.43,police?0:1);
 if(police){
  // Slim door on the left, broad divided window on the right.
  for(let i=0;i<23;i++){const u=x-s.w/2+.05+i*.15;beam([u,.26,front+.01],[u,2.36,front+.01],.008,[.38,.34,.32],7,3);}
  window(x-1.12,front+.025,.22,.65,2.02,true);
  window(x+.53,front+.035,.42,1.92,1.8);
  box(x-.62,1.10,front+.045,.19,.13,.02,[.57,.20,.14]);
 }else{
  window(x-.53,front+.035,.98,.72,1.15);window(x+.48,front+.035,.98,.72,1.15);
  box(x,.92,front+.13,2.03,.07,.30,C.white);
  // A matching inverted red roof skirt wraps the little ticket booth.
  for(const side of [-1,1]){
   quad([x+side*(s.w/2+.14),.98,front+.14],[x+side*(s.w/2+.14),.98,d-s.depth/2],[x+side*(s.w/2-.16),.15,d-s.depth/2+.12],[x+side*(s.w/2-.16),.15,front-.12],C.red,11);
  }
  quad([x-s.w/2-.14,.98,front+.14],[x+s.w/2+.14,.98,front+.14],[x+s.w/2-.16,.15,front-.12],[x-s.w/2+.16,.15,front-.12],C.red,11);
  for(const side of [-1,1])beam([x+side*(s.w/2+.14),.98,front+.16],[x+side*(s.w/2-.16),.15,front-.10],.034,C.white,7);
  for(const u of [-.7,.7])box(x+u,2.22,front+.10,.12,.12,.12,C.white);
 }
 if(police)for(let i=start;i<g.data.length;i+=10){
  const p=orientCabin(e,g.data.slice(i,i+3)),nx=g.data[i+3],nz=g.data[i+5];
  g.data[i]=p[0];g.data[i+2]=p[2];g.data[i+3]=nz;g.data[i+5]=-nx;
 }
}
function stairs(g,e){
 const {box,beam}=tools(g,e),x=5.15,top=3.35,run=4.7,end=-4.5,steel=C.steel;
 // An exterior steel flight, with an unobstructed entrance below the house.
 for(const u of [x-.64,x+.64]){
  beam([u,.12,.20],[u,top,end],.065,steel,2);
  beam([u,1.04,.20],[u,top+.98,end],.035,steel,2);
  for(let i=0;i<=4;i++){const t=i/4,d=.20-run*t,y=.12+(top-.12)*t;beam([u,y,d],[u,y+.98,d],.027,steel);}
 }
 for(let i=0;i<17;i++){
  const d=.20-(i+.5)*run/17,y=.12+(i+1)*(top-.12)/17;
  box(x,y-.045,d,1.28,.045,.27,[.39,.43,.43],2);
 }
 box(x,top-.10,end-.70,1.42,.10,1.43,steel,2);
 for(const u of [x-.70,x+.70]){
  for(const d of [end,end-1.4])beam([u,.05,d],[u,top+1,d],.045,steel);
  for(const y of [top+.5,top+1])beam([u,y,end],[u,y,end-1.4],.03,steel);
 }
 for(const y of [top+.5,top+1])beam([x-.7,y,end-1.4],[x+.7,y,end-1.4],.03,steel);
 // Horizontal frame cross braces stay outside the walking treads.
 for(const u of [x-.7,x+.7])beam([u,.25,end],[u,top-.1,end-1.4],.027,steel);
}
function mooring(g){
 const point=(across,y,along)=>{const p=atPier(across,along);return [p.x,y,p.z];};
 const deck=[.44,.41,.35], frame=[.25,.28,.29], trim=[.70,.57,.21];
 function plank(a,b,c,d,shade){g.quad(a,b,c,d,deck.map(channel=>channel*shade),12);}
 const half=pier.width/2, side=pier.span/2, end=pier.headWidth/2;
 const length=reach-end, count=Math.ceil(length/.32);
 for(let i=0;i<count;i++){
  const a=i*length/count,b=(i+1)*length/count;
  const low=pier.rise*Math.min(1,a/pier.ramp),high=pier.rise*Math.min(1,b/pier.ramp);
  plank(point(-half,low,a),point(half,low,a),point(half,high,b),point(-half,high,b),.92+(i%5)*.042);
 }
 const panelCount=Math.ceil(pier.span/.32);
 for(let i=0;i<panelCount;i++){
  const a=i*pier.span/panelCount-side,b=(i+1)*pier.span/panelCount-side;
  plank(point(a,pier.rise,reach-end),point(b,pier.rise,reach-end),
    point(b,pier.rise,reach+end),point(a,pier.rise,reach+end),.92+(i%7)*.032);
 }
 for(const sign of [-1,1]){
  for(let along=4;along<length-1;along+=3.4){
   const u=sign*(half-.065);
   g.beam(point(u,.05,along),point(u,1.17,along),.038,C.blue,2,4);
   if(along+3.4<length)g.beam(point(u,1.17,along),point(u,1.17,along+3.4),.022,trim,2,4);
  }
  for(let across=-side+.55;across<side;across+=2.05){
   const a=reach+sign*(end-.10);
   g.beam(point(across,.035,a),point(across,.27,a),.13,frame,7,8);
   g.beam(point(across,.28,a),point(across,.38,a),.032,frame,2,5);
   g.beam(point(across-.13,.38,a),point(across+.13,.38,a),.024,frame,2,5);
  }
 }
}
function applyGround(cats,park,entries){
 const house=entries.find(e=>e.kind==='upsideDownHouse'),f=House.frame(house);
 const old=[5,6,122].map(i=>park.buildings[i].pts),pad=park.mpp*Math.SQRT2;
 const polygons=entries.filter(e=>sites[e.kind]).map(footprint).concat([rect(f,5.15,-2.8,1.48,6.8)]);
 const points=old.concat(polygons).flat(),xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
 const x0=Math.max(0,Math.floor((Math.min(...xs)-pad-park.x0)/park.mpp)),x1=Math.min(park.w-1,Math.ceil((Math.max(...xs)+pad-park.x0)/park.mpp));
 const z0=Math.max(0,Math.floor((Math.min(...zs)-pad-park.z0)/park.mpp)),z1=Math.min(park.h-1,Math.ceil((Math.max(...zs)+pad-park.z0)/park.mpp));
 // Retire only the old building categories; the lake and other structures survive.
 for(let iz=z0;iz<=z1;iz++)for(let ix=x0;ix<=x1;ix++){
  const index=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp;
  if((cats[index]&31)===5&&old.some(p=>House.inside(p,x,z)||House.nearBoundary(p,x,z,pad)))cats[index]=(cats[index]&64)|11;
  if(polygons.some(p=>House.inside(p,x,z)))cats[index]=(cats[index]&64)|5;
 }
}
function atlas(){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;
 const c=canvas.getContext('2d');c.fillStyle='#20252d';c.fillRect(0,0,1024,256);
 c.textAlign='center';c.textBaseline='middle';c.font='bold 100px Arial, sans-serif';c.fillStyle='#eeeeeb';c.fillText('ПОЛИЦИЯ',512,67);
 c.save();c.translate(512,192);c.rotate(Math.PI);c.fillStyle='#edcf6f';c.font='bold 112px Arial, sans-serif';c.fillText('КАССА',0,0);c.restore();
 return canvas;
}
const api={sites,pier,berths,atPier,heightAt,layout,footprint,cabin,stairs,mooring,applyGround,atlas};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkHouseSurroundings=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-veranda.js ===
// Veranda cafe reconstructed from the user's four October 2026 panoramas.
(function(root){
'use strict';
const C={white:[.88,.88,.81],wood:[.37,.25,.17],timber:[.47,.29,.16],dark:[.16,.14,.12],roof:[.34,.27,.23],glass:[.13,.19,.19],green:[.13,.34,.19],pink:[.87,.16,.44],stone:[.84,.83,.76]};
function frame(e){
 const p=e.pts,a=p[0],b=p[3],width=Math.hypot(b[0]-a[0],b[1]-a[1]),depth=Math.hypot(p[1][0]-a[0],p[1][1]-a[1]);
 const right=[(b[0]-a[0])/width,(b[1]-a[1])/width],front=[-right[1],right[0]];
 return {width,depth,right,front,at:(x,y,d)=>[a[0]+right[0]*x+front[0]*d,y,a[1]+right[1]*x+front[1]*d]};
}
// The entrance cuts the southwest corner, facing the approach from the bridge.
function entrance(){
 const left=[-3.5,1.07],right=[-.95,3.62],center=[(left[0]+right[0])/2,(left[1]+right[1])/2],s=Math.SQRT1_2;
 return {left,right,center,halfWidth:1.275,halfCorner:Math.hypot(right[0]-left[0],right[1]-left[1])/2,
  at:(u,y,d)=>[center[0]+s*(u-d),y,center[1]+s*(u+d)]};
}
function frontage(e){
 const gate=entrance(),right=frame(e).width+1;
 const a=gate.at(-gate.halfWidth,0,0),b=gate.at(gate.halfWidth,0,0);
 return [[[-3.5,-.3],gate.left],[gate.left,[a[0],a[2]]],[[b[0],b[2]],gate.right],
  [gate.right,[right,3.62]],[[right,-.3],[right,3.62]]];
}
function tools(g,e,localAt){
 const f=frame(e),at=localAt?(x,y,d)=>f.at(...localAt(x,y,d)):f.at;
 const quad=(a,b,c,d,color,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),color,mat);
 const tri=(a,b,c,color,mat=7)=>g.tri(at(...a),at(...b),at(...c),color,mat);
 const beam=(a,b,r,color=C.wood,mat=7,sides=4)=>g.beam(at(...a),at(...b),r,color,mat,sides);
 function box(x,y,d,w,h,depth,color,mat=7){
  const p=[[x-w/2,y,d-depth/2],[x+w/2,y,d-depth/2],[x+w/2,y,d+depth/2],[x-w/2,y,d+depth/2]];
  for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];quad(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],color,mat);}
  quad([x-w/2,y+h,d-depth/2],[x-w/2,y+h,d+depth/2],[x+w/2,y+h,d+depth/2],[x+w/2,y+h,d-depth/2],color,mat);
 }
 function window(x,y,d,w,h){
  quad([x-w/2,y,d],[x+w/2,y,d],[x+w/2,y+h,d],[x-w/2,y+h,d],C.glass,3);
  for(const u of [-w/2,0,w/2])beam([x+u,y,d+.015],[x+u,y+h,d+.015],.026,C.white);
  for(const v of [y,y+h])beam([x-w/2,v,d+.015],[x+w/2,v,d+.015],.033,C.white);
 }
 return {f,at,quad,tri,beam,box,window};
}
function random(seed){let n=seed;return ()=>{n=Math.imul(n,1664525)+1013904223|0;return (n>>>0)/4294967296;};}
function bloom(t,x,y,d,size,seed){
 const r=random(seed),colors=[[.90,.87,.81],[.87,.67,.72],[.64,.46,.68],[.89,.80,.72]];
 const col=colors[seed%colors.length];
 for(let i=0;i<5;i++){
  const a=i*Math.PI*.4,dx=Math.cos(a)*size,dy=Math.sin(a)*size;
  t.quad([x,y,d+.025],[x+dx*.60-dy*.40,y+dy*.60+dx*.40,d-.015],
   [x+dx,y+dy,d-.035-r()*.025],[x+dx*.60+dy*.40,y+dy*.60-dx*.40,d-.015],col);
 }
 t.tri([x-.025,y-.02,d+.03],[x+.025,y-.02,d+.03],[x,y+.03,d+.03],[.78,.65,.31]);
}
function garland(t,x0,x1,d,y,seed){
 const r=random(seed);
 for(let x=x0;x<x1;x+=.23){
  const py=y+(r()-.5)*.25,pd=d+(r()-.5)*.22;
  for(let j=0;j<5;j++){
   const a=r()*Math.PI*2,l=.20+r()*.29,dx=Math.cos(a)*l,dy=Math.sin(a)*l,side=.065+r()*.055;
   t.quad([x,py,pd],[x+dx*.45-dy/l*side,py+dy*.45+dx/l*side,pd+.055],[x+dx,py+dy,pd+.02],[x+dx*.45+dy/l*side,py+dy*.45-dx/l*side,pd-.035],[.11+r()*.10,.28+r()*.15,.14+r()*.10]);
  }
  if(r()>.60)for(let k=0;k<2;k++)bloom(t,x+(r()-.5)*.25,py+(r()-.5)*.24,pd+.16,.10+r()*.075,seed+Math.floor(x*13)+k+1000);
 }
 // Fern sprays and ivy trails hang below the roof, leaving the bays open.
 for(let x=x0+.3;x<x1;x+=1.1){
  const drop=.45+r()*.5;t.beam([x,y,d],[x+.10,y-drop,d+.12],.009,C.green,7,3);
  for(let j=0;j<6;j++)for(const s of [-1,1]){
   const yy=y-j*drop/6,l=.20*(1-j/8);
   t.tri([x,yy,d+.06],[x+s*l,yy-.16,d+.10],[x+s*l*.25,yy-.10,d+.13],[.13,.36,.20]);
  }
 }
}
function pickets(t,a,b){
 const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),n=Math.max(1,Math.round(len/.24));
 for(const y of [.31,.83])t.beam([a[0],y,a[1]],[b[0],y,b[1]],.035,C.white);
 for(let i=0;i<=n;i++){
  const x=a[0]+dx*i/n,d=a[1]+dz*i/n,w=.13,h=1.12+(i%2)*.015;
  // The rounded picket tops read clearly without expensive cylinders.
  if(Math.abs(dx)>Math.abs(dz)){
   t.box(x,.07,d,w,h-.055,.045,C.white);t.quad([x-w/2,h+.015,d+.024],[x+w/2,h+.015,d+.024],[x+w*.25,h+.065,d+.024],[x-w*.25,h+.065,d+.024],C.white);
  }else t.box(x,.07,d,.045,h,w,C.white);
 }
}
function windmill(t,x,d){
 const y=1.24;t.beam([x,y,d-.10],[x,y,d+.08],.075,[.62,.61,.53],7,8);
 for(let k=0;k<4;k++){
  const a=Math.PI/4+k*Math.PI/2,at=(r,w)=>[x+Math.cos(a)*r-Math.sin(a)*w,y+Math.sin(a)*r+Math.cos(a)*w,d];
  for(const s of [-1,1])t.beam(at(.18,s*.09),at(1.10,s*.32),.022,C.white);
  for(let j=0;j<5;j++){
   const r=.29+j*.18,w=.12+j*.045;
   t.quad(at(r,-w),at(r+.10,-w-.025),at(r+.10,w+.025),at(r,w),C.white);
  }
 }
}
function planter(t,x,d){
 for(let k=0;k<8;k++){
  const a=k*Math.PI/4,b=(k+1)*Math.PI/4,p=(a,y,r)=>[x+Math.cos(a)*r,y,d+Math.sin(a)*r];
  t.quad(p(a,.06,.20),p(b,.06,.20),p(b,.48,.28),p(a,.48,.28),C.white);
 }
 const r=random(Math.round(x*177)+1000);
 for(let i=0;i<12;i++){
  const dx=(r()-.5)*.5,dz=(r()-.5)*.3,y=.90+r()*.40;
  t.beam([x,.45,d],[x+dx,y,d+dz],.009,[.54,.49,.30],7,3);
  t.tri([x+dx-.025,y-.12,d+dz],[x+dx+.025,y-.12,d+dz],[x+dx,y+.06,d+dz],[.68,.62,.43]);
 }
}
function bicycle(t,x,d){
 const q=(u,y)=>[x+u,y,d];
 for(const s of [-1,1]){
  const cx=s*.56;
  for(let i=0;i<20;i++){
   const a=i*Math.PI/10,b=(i+1)*Math.PI/10;
   t.beam(q(cx+Math.cos(a)*.34,.39+Math.sin(a)*.34),q(cx+Math.cos(b)*.34,.39+Math.sin(b)*.34),.026,C.pink,10);
   if(i%2===0)t.beam(q(cx,.39),q(cx+Math.cos(a)*.32,.39+Math.sin(a)*.32),.005,C.white,7,3);
  }
 }
 for(const [a,b] of [[[-.56,.39],[-.18,.88]],[[-.18,.88],[.08,.39]],[[.08,.39],[-.56,.39]],[[-.18,.88],[.40,.88]],[[.40,.88],[.08,.39]],[[.40,.88],[.56,.39]]])t.beam(q(...a),q(...b),.025,C.pink,10);
 t.beam(q(-.23,.96),q(-.04,.96),.041,[.29,.20,.20]);
 t.beam(q(.40,.88),q(.39,1.14),.022,C.pink,10);t.beam(q(.29,1.14),q(.53,1.14),.020,C.pink,10);
 t.box(x+.63,.91,d,.35,.22,.29,[.70,.56,.49],1);
 for(let i=0;i<8;i++)bloom(t,x+.45+(i%3)*.11,1.15+Math.floor(i/3)*.06,d+.17,.07,2100+i);
}
function curtain(t,x,d,side){
 for(let i=0;i<6;i++){
  const a=i/6,b=(i+1)/6,p=(u,y)=>[x+side*(.07+u*(y<1.1?.13:.40)),y,d+Math.cos(u*Math.PI*5)*.055];
  t.quad(p(a,.24),p(b,.24),p(b,2.55),p(a,2.55),i%2?[.75,.75,.68]:[.87,.86,.78]);
 }
}
function table(t,x,d){
 t.box(x,.76,d,.83,.07,.72,C.wood,12);t.beam([x,.04,d],[x,.76,d],.048,C.dark);
 for(const side of [-1,1]){
  const xx=x+side*.72;t.box(xx,.40,d,.42,.045,.43,[.38,.32,.25]);
  t.box(xx,.44,d-.20,.42,.45,.04,[.38,.32,.25]);
  for(const dz of [-.17,.17])t.beam([xx,.03,d+dz],[xx,.40,d+dz],.025,C.dark);
 }
}
function main(g,e){
 const t=tools(g,e),{f,quad,tri,box,beam,window}=t,W=f.width,D=f.depth;
 // Low cafe body and a white pavilion replace the former tall colonnaded box.
 box(W/2,.04,-D/2,W,2.75,D,[.68,.65,.56],1);
 for(const x of [1.8,5.4,9.5])window(x,.65,.025,2.15,1.72);
 const tent=[[-.15,2.83,.12],[W*.61,2.83,.12],[W*.61,2.83,-D-.15],[-.15,2.83,-D-.15]],peak=[W*.30,5.15,-D*.52];
 for(let i=0;i<4;i++)tri(tent[i],tent[(i+1)%4],peak,i%2?[.88,.87,.81]:[.96,.95,.89]);
 // A raised timber room with a pitched roof shows above the right-hand terrace.
 const bx=W*.79,bw=W*.48,bd=D*.44,front=-D*.18,back=front-bd;
 box(bx,2.80,(front+back)/2,bw,3.46,bd,C.timber,12);
 for(let y=3.0;y<6.24;y+=.24){
  const ranges=y>=4.55&&y<=5.72?[[bx-bw/2,bx-.83],[bx+.83,bx+bw/2]]:[[bx-bw/2,bx+bw/2]];
  for(const [a,b] of ranges)beam([a,y,front+.012],[b,y,front+.012],.012,[.53,.35,.21],7,3);
  for(const x of [bx-bw/2-.012,bx+bw/2+.012])beam([x,y,front],[x,y,back],.012,[.53,.35,.21],7,3);
 }
 window(bx,4.55,front+.025,1.60,1.17);
 box(bx-1.55,3.15,front+.11,.60,.43,.27,[.68,.69,.63]);
 for(let i=0;i<4;i++)beam([bx-1.79,3.23+i*.065,front+.26],[bx-1.31,3.23+i*.065,front+.26],.008,[.32,.35,.34]);
 for(const d of [front+.25,back-.25])tri([bx-bw/2,6.24,d],[bx,7.40,d],[bx+bw/2,6.24,d],C.timber,12);
 quad([bx-bw/2-.24,6.20,front+.28],[bx,7.46,front+.28],[bx,7.46,back-.28],[bx-bw/2-.24,6.20,back-.28],C.roof,14);
 quad([bx,7.46,front+.28],[bx+bw/2+.24,6.20,front+.28],[bx+bw/2+.24,6.20,back-.28],[bx,7.46,back-.28],C.roof,14);
 // An open covered terrace projects toward the promenade.
 const left=-3.5,right=W+1.0,frontD=3.62,gate=entrance(),entry=tools(g,e,gate.at);
 const deck=[[left,-.1],[left,gate.left[1]],gate.right,[right,frontD],[right,-.1]];
 for(let i=1;i<deck.length-1;i++)tri([deck[0][0],.05,deck[0][1]],[deck[i][0],.05,deck[i][1]],[deck[i+1][0],.05,deck[i+1][1]],[.51,.47,.39],1);
 for(let i=0;i<deck.length;i++){
  const a=deck[i],b=deck[(i+1)%deck.length];quad([a[0],.015,a[1]],[b[0],.015,b[1]],[b[0],.05,b[1]],[a[0],.05,a[1]],[.51,.47,.39],1);
 }
 const roof=[[left-.15,-.8],[left-.15,gate.left[1]+.06],[gate.right[0]-.06,frontD+.2],[right+.15,frontD+.2],[right+.15,-.8]],roofAt=p=>[p[0],3.48-(p[1]+.8)/4.62,p[1]];
 for(let i=1;i<roof.length-1;i++)tri(roofAt(roof[0]),roofAt(roof[i]),roofAt(roof[i+1]),C.roof,14);
 beam([gate.right[0],2.46,frontD],[right,2.46,frontD],.065,C.wood);
 for(let x=left;x<=right+.1;x+=(right-left)/5){
  if(x<gate.right[0])continue;
  beam([x,.04,frontD-.1],[x,2.59,frontD-.1],.065,[.56,.53,.43]);
  beam([x,1.93,frontD-.12],[x+.38,2.47,frontD-.12],.042,[.56,.53,.43]);
  if(x>0){curtain(t,x,frontD-.20,-1);curtain(t,x,frontD-.20,1);}
 }
 // Dark trellis panels and small tables remain visible between the curtains.
 for(const x of [1.3,5.2,9.3]){
  quad([x-.55,.20,.22],[x+.55,.20,.22],[x+.55,2.51,.22],[x-.55,2.51,.22],C.dark);
  for(let y=.35;y<2.4;y+=.25)beam([x-.55,y,.25],[x+.55,y+.38,.25],.014,[.39,.34,.27]);
  table(t,x+1,1.5);
 }
 for(const [a,b] of frontage(e))pickets(t,a,b);
 // The gravel border and its curb follow the front fence, with a gap at the gate.
 for(const [a,b] of [[gate.right[0],right+.45]]){
  box((a+b)/2,.01,4.13,b-a,.045,.82,[.91,.91,.86],1);
  box((a+b)/2,.005,4.58,b-a,.11,.15,C.stone,1);
 }
 for(const [a,b] of [[-gate.halfCorner-.35,-gate.halfWidth],[gate.halfWidth,gate.halfCorner+.35]]){
  entry.box((a+b)/2,.01,.51,b-a,.045,.82,[.91,.91,.86],1);
  entry.box((a+b)/2,.005,.96,b-a,.11,.15,C.stone,1);
 }
 for(const x of [1.1,5.3,9.6,12.8]){windmill(t,x,frontD+.14);planter(t,x+.25,4.15);}
 // Arch, sign, flowers and bicycle share the same 45-degree entrance frame.
 for(const u of [-gate.halfWidth,gate.halfWidth])entry.beam([u,.025,0],[u,3.0,0],.075,[.72,.70,.61]);
 entry.beam([-gate.halfWidth-.10,2.98,0],[gate.halfWidth+.10,2.98,0],.095,[.72,.70,.61]);
 const start=g.data.length;
 entry.quad([-1.305,2.56,.46],[1.305,2.56,.46],[1.305,2.96,.46],[-1.305,2.96,.46],[0,0,0],15);
 const uv=[[.02,.95],[.98,.95],[.98,.05],[.02,.95],[.98,.05],[.02,.05]];
 for(let i=0;i<6;i++){g.data[start+i*10+6]=uv[i][0];g.data[start+i*10+7]=uv[i][1];}
 garland(t,gate.right[0],W*.48,frontD+.11,2.89,7541);
 garland(entry,-1.625,1.625,.09,3.24,3382);
 bicycle(entry,-2.10,.51);
}
function gazebo(g,e){
 const t=tools(g,e),{f,quad,tri,beam,box}=t,x=f.width/2,d=-f.depth/2,R=Math.min(f.width,f.depth)*.445;
 const p=(i,y,r=R)=>[x+Math.cos(i*Math.PI/4+Math.PI/8)*r,y,d+Math.sin(i*Math.PI/4+Math.PI/8)*r];
 for(let i=0;i<8;i++){
  const a=p(i,.06),b=p(i+1,.06),au=p(i,2.72),bu=p(i+1,2.72);
  quad(a,b,[b[0],.91,b[2]],[a[0],.91,a[2]],C.wood,12);
  quad([a[0],.98,a[2]],[b[0],.98,b[2]],bu,au,C.glass,3);
  beam(a,au,.075,[.45,.36,.25]);beam(au,bu,.055,C.wood);
  quad(p(i,2.75,R+.4),p(i+1,2.75,R+.4),p(i+1,4.30,.78),p(i,4.30,.78),C.roof,14);
  const ca=p(i,4.25,.76),cb=p(i+1,4.25,.76);
  beam(ca,[ca[0],4.92,ca[2]],.037,C.wood);
  tri([ca[0],4.94,ca[2]],[cb[0],4.94,cb[2]],[x,5.38,d],C.roof,14);
 }
 // A low pale fence and planting continue the veranda frontage to the gazebo.
 pickets(t,[.6,.28],[f.width-.6,.28]);planter(t,1.1,.73);planter(t,f.width-1.1,.73);
 box(x,.015,.64,f.width+.3,.04,.92,[.91,.91,.86],1);box(x,.005,1.16,f.width+.35,.11,.15,C.stone,1);
}
function footprint(e){
 if(e.kind!=='verandaGazebo')return e.pts;
 const f=frame(e),R=Math.min(f.width,f.depth)*.445;
 return Array.from({length:8},(_,i)=>{const a=i*Math.PI/4+Math.PI/8,p=f.at(f.width/2+Math.cos(a)*R,0,-f.depth/2+Math.sin(a)*R);return [p[0],p[2]];});
}
function clearsTree(x,z){return Math.hypot(x-64.53,z+402.75)<.6;}
function applyGround(cats,park,entries){
 const e=entries.find(e=>e.kind==='veranda'),gazeboEntry=entries.find(e=>e.kind==='verandaGazebo'),f=frame(e),W=f.width;
 const at=(x,d)=>{const p=f.at(x,0,d);return [p[0],p[2]];};
 const strip=(a,b,r)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),nx=-dz/len*r,nz=dx/len*r;
  return [[a[0]+nx,a[1]+nz],[b[0]+nx,b[1]+nz],[b[0]-nx,b[1]-nz],[a[0]-nx,a[1]-nz]];
 };
 const fences=frontage(e).map(([a,b])=>strip(at(...a),at(...b),.20));
 const gf=frame(gazeboEntry),ga=gf.at(.6,0,.28),gb=gf.at(gf.width-.6,0,.28);fences.push(strip([ga[0],ga[2]],[gb[0],gb[2]],.20));
 const octagon=footprint(gazeboEntry),inside=(p,x,z)=>{let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>z)!==(p[j][1]>z)&&x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0])hit=!hit;return hit;};
 const nearOldGazebo=(x,z)=>gazeboEntry.pts.some((a,i)=>{
  const b=gazeboEntry.pts[(i+1)%gazeboEntry.pts.length],dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));
  return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)<=park.mpp*Math.SQRT2;
 });
 const all=e.pts.concat(gazeboEntry.pts,...fences),xs=all.map(p=>p[0]),zs=all.map(p=>p[1]);
 const x0=Math.max(0,Math.floor((Math.min(...xs)-1-park.x0)/park.mpp)),x1=Math.min(park.w-1,Math.ceil((Math.max(...xs)+1-park.x0)/park.mpp));
 const z0=Math.max(0,Math.floor((Math.min(...zs)-1-park.z0)/park.mpp)),z1=Math.min(park.h-1,Math.ceil((Math.max(...zs)+1-park.z0)/park.mpp));
 for(let iz=z0;iz<=z1;iz++)for(let ix=x0;ix<=x1;ix++){
  const index=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp;
  if((cats[index]&31)===5&&(inside(gazeboEntry.pts,x,z)||nearOldGazebo(x,z)))cats[index]=(cats[index]&64)|11;
  if(inside(octagon,x,z))cats[index]=(cats[index]&64)|5;
  if(fences.some(p=>inside(p,x,z)))cats[index]=(cats[index]&64)|13;
 }
}
function atlas(){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=192;
 const c=canvas.getContext('2d');c.fillStyle='#1e201d';c.fillRect(0,0,1024,192);
 c.textAlign='center';c.textBaseline='middle';c.fillStyle='#f4f2e7';c.font='bold 148px Arial, sans-serif';
 c.save();c.translate(512,101);c.scale(.96,1);c.fillText('ВЕРАНДА',0,0);c.restore();return canvas;
}
const api={frame,entrance,main,gazebo,footprint,clearsTree,applyGround,atlas};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkVeranda=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-avenue-gardens.js ===
// The next avenue station: terrace details, flower borders and open garden gaps.
(function(root){
'use strict';
const C={white:[.89,.88,.81],wood:[.43,.28,.16],green:[.16,.34,.16],dark:[.13,.17,.16],pink:[.79,.48,.53],yellow:[.94,.65,.14]};
const bed=[[29.7,-295.7],[35.5,-274.5],[30.2,-272.9],[25.3,-292.3]];
const avenue=[[27.6,-327.78],[36.04,-295],[41,-274],[44.3,-256]];
const trees=[[22.3,-316.0,17,6.0],[28.5,-285.0,18,6.2],[33.5,-269.0,17,5.6]];
const benches=[[28.3,-301.6],[35.3,-271.4]],notice=[35.4,-267],bin=[37.1,-270.4];
const cafe={a:[44,-284],angle:Math.atan2(-32,-7),length:Math.hypot(32,7),start:-14.2,entrance:{u:-3,width:4.8,doorWidth:3.4},planters:[-12,-7.4,...Array.from({length:7},(_,i)=>1.4+i*4.6)]};
function local(x,z){const dx=x-cafe.a[0],dz=z-cafe.a[1],c=Math.cos(cafe.angle),s=Math.sin(cafe.angle);return [dx*c+dz*s,-dx*s+dz*c];}
function world(u,v){const c=Math.cos(cafe.angle),s=Math.sin(cafe.angle);return [cafe.a[0]+c*u-s*v,cafe.a[1]+s*u+c*v];}
const lamps=[world(15.2,-.9),world(29,-.9)];
const terraceTree=[...world(-10,5.9),17,5.8];trees.push(terraceTree);
const facadeDoors=[[-4.7,-1.3],[8.5,10.1],[23,24.6]];
const facadeWalls=[[-14.2,-4.7],[-1.3,8.5],[10.1,23],[24.6,32.8]];
function inside(p,x,z){let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>z)!==(p[j][1]>z)&&x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0])hit=!hit;return hit;}
function pathDistance(x,z){let d=1e6;for(let i=1;i<avenue.length;i++){const a=avenue[i-1],b=avenue[i],dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));d=Math.min(d,Math.hypot(x-a[0]-u*dx,z-a[1]-u*dz));}return d;}
function frame(g,x=0,z=0,a=0){const c=Math.cos(a),s=Math.sin(a),at=(u,y,v)=>[x+c*u-s*v,y,z+s*u+c*v];
 const q=(a,b,c,d,col,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat),tri=(a,b,c,col,mat=7)=>g.tri(at(...a),at(...b),at(...c),col,mat);
 function box(u,y,v,w,h,d,col,mat=7){const p=[[u-w/2,y,v-d/2],[u+w/2,y,v-d/2],[u+w/2,y,v+d/2],[u-w/2,y,v+d/2]];for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];q(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}q([u-w/2,y+h,v-d/2],[u-w/2,y+h,v+d/2],[u+w/2,y+h,v+d/2],[u+w/2,y+h,v-d/2],col,mat);}
 function cone(u,y,v,r,h,col,n=10,top=0,mat=16){for(let i=0;i<n;i++){const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n,p=(a,r,y)=>[u+Math.cos(a)*r,y,v+Math.sin(a)*r];if(top)q(p(a,r,y),p(b,r,y),p(b,top,y+h),p(a,top,y+h),col,mat);else tri(p(a,r,y),p(b,r,y),[u,y+h,v],col,mat);}}
 function oval(u,y,v,rx,ry,rz,col,mat=16){const p=(i,j)=>{const a=i*Math.PI/4,b=-Math.PI/2+j*Math.PI/3;return [u+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(b)*ry,v+Math.sin(a)*Math.cos(b)*rz];};for(let j=0;j<3;j++)for(let i=0;i<8;i++)q(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),col,mat);}
 return {at,q,tri,box,cone,oval,beam:(a,b,r,col=C.dark,mat=7,n=6)=>g.beam(at(...a),at(...b),r,col,mat,n)};
}
function blossom(t,x,y,z,col,r=.13){
 for(let i=0;i<5;i++){const a=i*Math.PI*.4,b=a+.85;t.tri([x,y+.025,z],[x+Math.cos(a)*r,y,z+Math.sin(a)*r],[x+Math.cos(b)*r,y,z+Math.sin(b)*r],col);}
 t.tri([x-r*.20,y+.026,z-r*.14],[x,y+.045,z+r*.21],[x+r*.20,y+.026,z-r*.14],C.yellow);
}
function shrub(t,x,y,z,r,col=C.green){t.oval(x,y+r*.50,z,r,r*.48,r*.85,col);}
function thuja(t,x,z,h,r){for(let i=0;i<4;i++)t.cone(x,.16+i*h*.19,z,r*(1-i*.19),h*(.60-i*.045),i%2?[.12,.28,.14]:[.10,.25,.12],12,0,16);
 for(let i=0;i<8;i++){const y=.5+i*h/10,a=i*2.4,rr=r*(1-y/(h+.4))*.85,size=.13*(1-y/h)+.045;t.oval(x+Math.cos(a)*rr,y,z+Math.sin(a)*rr,size,size*1.6,size,[.15,.30,.15],16);}}
function stoneEdge(g,a,b,raisedEnds=false){const len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=frame(g,a[0],a[1],Math.atan2(b[1]-a[1],b[0]-a[0]));
 t.box(len/2,0,0,len,.39,.40,[.59,.48,.37],1);t.box(len/2,.39,0,len,.065,.46,C.white,1);
 for(let row=0;row<3;row++)for(let u=-.26+row%2*.23;u<len;u+=.48){const l=Math.max(0,u),r=Math.min(len,u+.455),shade=.88+.16*Math.sin(u*7+row*13);if(r<=l)continue;const col=[.62,.51,.40].map(v=>v*shade);t.q([l,.025+row*.12,-.207],[r,.025+row*.12,-.207],[r,.13+row*.12,-.207],[l,.13+row*.12,-.207],col,1);}
 if(raisedEnds)for(const end of [0,1])for(let i=0;i<10;i++){
  const a=i*.16,b=(i+1)*.16,height=u=>.43+.93*(1-u/1.6)**2,ua=end?len-a:a,ub=end?len-b:b,ha=height(a),hb=height(b);
  for(const v of [-.205,.205])t.q([ua,.39,v],[ub,.39,v],[ub,hb,v],[ua,ha,v],[.59,.48,.37],1);
  t.q([ua,ha,-.23],[ub,hb,-.23],[ub,hb,.23],[ua,ha,.23],C.white,1);
  if(i===0)t.q([ua,.39,-.205],[ua,ha,-.205],[ua,ha,.205],[ua,.39,.205],[.59,.48,.37],1);
 }
}
function flowerRibbon(t,a,b,n,rows=2){
 for(let i=0;i<n;i++){
  const u=(i+.3)/n,x=a[0]+(b[0]-a[0])*u,z=a[1]+(b[1]-a[1])*u;
  for(let j=0;j<rows;j++){
   const xx=x-.35-j*.40,zz=z+j*.12,r=.24+(i%3)*.035;
   // Only the foliage above the raised stone bed is visible along this ribbon.
   const rim=k=>[xx+Math.cos(k*Math.PI/4)*r,.17+r*.31,zz+Math.sin(k*Math.PI/4)*r*.85];
   const top=[xx,.17+r*.98,zz],leaves=i%3?[.25,.40,.20]:[.48,.54,.42];
   for(let k=0;k<8;k++)t.tri(rim(k),top,rim(k+1),leaves,16);
   for(let k=0;k<3;k++)blossom(t,xx+(k-1)*.15,.45+(i%2)*.035,zz+Math.sin(k*2+i)*.13,[C.white,C.yellow,C.pink,[.78,.25,.35]][(i+j)%4],.12);
  }
 }
}
function bench(g,x,z){const t=frame(g,x,z,-.24);for(let i=0;i<4;i++){t.box(0,.45,-.21+i*.12,1.95,.065,.095,C.wood,12);t.box(0,.64+i*.115,.24,1.95,.075,.06,C.wood,12);}for(const u of [-.75,.75]){t.beam([u,.03,-.16],[u,.46,-.16],.045);t.beam([u,.03,.19],[u,1.04,.27],.045);}}
function garden(g){const t=frame(g);
 // Clad the existing foreground bed, then continue with a separate bed and a bench gap.
 stoneEdge(g,[20.5,-329],[27,-304]);flowerRibbon(t,[20.5,-327.5],[26.7,-305],40);
 for(let i=0;i<5;i++)thuja(t,20.8+i*1.10,-324+i*4.6,4.1+i%2*.8,.87);
 stoneEdge(g,bed[0],bed[1]);stoneEdge(g,bed[1],bed[2],true);stoneEdge(g,bed[2],bed[3]);stoneEdge(g,bed[3],bed[0],true);
 for(let i=1;i<bed.length-1;i++)t.tri([bed[0][0],.045,bed[0][1]],[bed[i][0],.045,bed[i][1]],[bed[i+1][0],.045,bed[i+1][1]],[.22,.30,.15],16);
 flowerRibbon(t,[29.5,-294.5],[35.2,-275.5],34,3);
 for(let i=0;i<4;i++)thuja(t,28.1+i*1.24,-291.2+i*4.8,4.7+i%2*.5,.90);
 for(const [x,z] of [[25.5,-310.5],[28.1,-286],[30.5,-277.5]]){shrub(t,x,.1,z,1.05);for(let i=0;i<6;i++)blossom(t,x+Math.cos(i*2.4)*.60,1.0,z+Math.sin(i*2.4)*.56,i%2?C.white:C.pink,.22);}
 for(const [x,z] of benches)bench(g,x,z);
 // The green object is an ice-cream kiosk, with a broad white fascia.
 const n=frame(g,...notice,-.24);n.box(0,.04,0,2.6,2.38,1.85,[.48,.65,.22],1);n.box(0,2.42,0,3.15,.48,2.2,C.white,1);
 n.box(-.34,.95,-.947,1.35,1.07,.045,[.12,.18,.16]);n.box(-.34,.91,-1.03,1.58,.075,.33,C.white);
 for(const x of [-1.06,.38])n.box(x,.91,-.987,.055,1.16,.07,C.white);
 n.box(-.34,2.03,-.987,1.50,.055,.07,C.white);n.box(-.34,1.50,-.988,.035,.52,.07,C.white);
 // A flat cone emblem reproduces the visible pictogram without inventing a shop name.
 n.tri([.65,1.15,-.953],[1.08,1.15,-.953],[.88,.43,-.953],[.79,.51,.22]);
 for(let i=0;i<4;i++){const y=1.20+i*.16,r=.29-i*.055;n.q([.88-r,y,-.956],[.88+r,y,-.956],[.88+r*.6,y+.17,-.956],[.88-r*.6,y+.17,-.956],i%2?C.white:[.22,.22,.20]);}
 const trash=frame(g,...bin,-.24);trash.box(0,.08,0,.45,.77,.45,[.24,.25,.20],2);trash.box(0,.86,0,.50,.055,.50,C.dark,2);trash.box(0,.76,-.233,.31,.095,.025,[.07,.10,.08]);for(const x of [-.24,.24])trash.box(x,.015,0,.035,.88,.035,C.dark,2);
 for(const [x,z] of lamps){t.beam([x,.02,z],[x,6.8,z],.065,[.52,.55,.52],2,8);t.beam([x,6.78,z],[x-.62,7.15,z+.10],.045,[.52,.55,.52],2,6);t.box(x-.70,7.08,z+.10,.45,.10,.18,[.77,.77,.66],2);}
 // Open turquoise support bays visible through the lawn; no solid wall below the rail.
 for(const z of [-316,-306])for(const x of [7,13,19]){t.beam([x,.02,z],[x,2.95,z],.055,[.10,.53,.53]);if(x<19)t.beam([x,2.95,z],[x+6,2.95,z],.055,[.10,.53,.53]);}
}
function palm(t,u,v){t.cone(u,.03,v,.39,.62,[.57,.36,.20],10,.46,12);t.beam([u,.64,v],[u+.08,2.65,v],.07,[.37,.29,.18],12,8);
 for(let i=0;i<9;i++){const a=i*Math.PI*2/9;for(let j=0;j<4;j++){const f=j/4,h=(j+1)/4,p=(r,y,w)=>[u+.08+Math.cos(a)*r-Math.sin(a)*w,y,v+Math.sin(a)*r+Math.cos(a)*w];t.q(p(.2+f*1.45,2.72+Math.sin(f*Math.PI)*.40-f*.35,.22*(1-f)),p(.2+h*1.45,2.72+Math.sin(h*Math.PI)*.40-h*.35,.22*(1-h)),p(.2+h*1.45,2.72+Math.sin(h*Math.PI)*.40-h*.35,-.22*(1-h)),p(.2+f*1.45,2.72+Math.sin(f*Math.PI)*.40-f*.35,-.22*(1-f)),i%2?[.16,.35,.18]:[.22,.42,.18],16);}}}
const glyphs={'К':[[0,0,0,1],[0,.5,1,1],[0,.5,1,0]],'А':[[0,0,.5,1],[.5,1,1,0],[.2,.4,.8,.4]],'Ф':[[.5,0,.5,1],[.5,.2,0,.3],[0,.3,0,.8],[0,.8,1,.8],[1,.8,1,.3],[1,.3,.5,.2]],'Е':[[0,0,0,1],[0,1,1,1],[0,.5,.8,.5],[0,0,1,0]],'Т':[[0,1,1,1],[.5,1,.5,0]],'Р':[[0,0,0,1],[0,1,1,1],[1,1,1,.5],[1,.5,0,.5]],'О':[[0,0,0,1],[0,1,1,1],[1,1,1,0],[1,0,0,0]],'П':[[0,0,0,1],[0,1,1,1],[1,1,1,0]],'И':[[0,0,0,1],[0,0,1,1],[1,1,1,0]],'Н':[[0,0,0,1],[1,0,1,1],[0,.5,1,.5]]};
function text(t,word,u,y,v,h){const step=h*.8;for(let i=0;i<word.length;i++)for(const [a,b,c,d] of glyphs[word[i]]||[])t.beam([u-((i-word.length/2)*step+a*h*.55),y+b*h,v],[u-((i-word.length/2)*step+c*h*.55),y+d*h,v],h*.022,C.white,7,4);}
function cafeDetails(g){const t=frame(g,...cafe.a,cafe.angle);
 for(const u of cafe.planters){for(let i=0;i<5;i++){const x=u-1.20+i*.60;shrub(t,x,.59,0,.32,[.30,.42,.23]);for(let j=0;j<2;j++)blossom(t,x+(j-.5)*.14,.94,Math.sin(i+j)*.12,i%2?C.white:[.73,.70,.51],.11);}
  for(const v of [1.8,4.5]){t.q([u-.86,.851,v-.50],[u+.86,.851,v-.50],[u+.86,.851,v+.50],[u-.86,.851,v+.50],[.88,.79,.73],17);for(const sign of [-1,1])t.q([u-.86,.85,v+sign*.50],[u+.86,.85,v+sign*.50],[u+.81,.58,v+sign*.50],[u-.81,.58,v+sign*.50],[.80,.61,.59],17);for(let i=0;i<4;i++)for(let j=0;j<2;j++)blossom(t,u-.61+i*.4,.855,v-.25+j*.48,C.pink,.075);}
 }
 for(const u of [-10.0,3.7,12.9,22.1,31.1])palm(t,u,4.0);
 for(const u of [8.3,17.5,26.7]){t.box(u,.04,2.1,.72,.73,.70,[.63,.43,.23],12);shrub(t,u,.76,2.1,.40);}
 // Deep shaded arches replace the flat window strip behind the terrace.
 const wall=[.76,.68,.55];
 for(const [a,b] of facadeWalls){
  t.box((a+b)/2,.04,7.4,b-a,2.70,.20,wall,1);
  for(let u=a+1.5;u<b-1.0;u+=3.0){
   const points=[[u-.99,.16,7.277],[u+.99,.16,7.277],[u+.99,1.40,7.277]];
   for(let i=1;i<=10;i++){const angle=i*Math.PI/10;points.push([u+Math.cos(angle)*.99,1.40+Math.sin(angle)*.99,7.277]);}
   for(let i=1;i<points.length-1;i++)t.tri(points[0],points[i],points[i+1],[.12,.15,.13]);
   for(let i=1;i<points.length;i++)t.beam(points[i-1],points[i],.025,[.58,.48,.35],12,4);
   t.beam(points.at(-1),points[0],.025,[.58,.48,.35],12,4);
   t.box(u,.09,7.13,2.12,.07,.45,[.47,.38,.27],1);
  }
 }
 for(const [a,b] of facadeDoors){t.box((a+b)/2,2.51,7.4,b-a,.23,.20,wall,1);for(const u of [a,b])t.box(u,.05,7.28,.11,2.46,.22,[.60,.53,.40],12);}
 const frontLength=32.8-cafe.start,frontMid=(cafe.start+32.8)/2;
 t.box(frontMid,2.74,7.4,frontLength+.30,.17,1.15,[.27,.22,.18],14);
 // The photographed continuation is a low annex, open through the central doorway.
 t.box(-7.1,.04,15.05,14.2,2.70,.20,wall,1);for(const u of [cafe.start,0])t.box(u,.04,11.35,.20,2.70,7.4,wall,1);t.box(-7.1,2.76,11.35,14.7,.17,8.1,[.26,.23,.18],14);
 // A recessed dark entrance is behind the usable doorway, not across it.
 t.box(cafe.entrance.u,.04,8.2,cafe.entrance.doorWidth,2.43,.045,[.09,.12,.10]);
 const p=world(25.7,-.75),board=frame(g,p[0],p[1],cafe.angle);board.box(0,.05,0,.84,1.26,.12,C.dark);for(const x of [-.44,.44])board.beam([x,.03,.17],[x,1.32,0],.022,C.wood,12);text(board,'КАФЕ',.03,1.02,-.071,.15);text(board,'ТРОПИКАНКА',.02,.81,-.071,.075);for(let y=.25;y<.72;y+=.12)board.beam([-.32,y,-.071],[.26-Math.sin(y*15)*.05,y,-.071],.006,C.white,7,4);
}
function planterAt(x,z){const [u,v]=local(x,z);return Math.abs(v)<.40&&cafe.planters.some(p=>Math.abs(u-p)<1.73);}
function clearsTree(x,z){return z>-332&&z<-257&&(inside(bed,x,z)||(x>16&&x<31&&z>-323&&z<-278)||pathDistance(x,z)<5.0||trees.some(t=>Math.hypot(x-t[0],z-t[1])<2.5)||(()=>{const [u,v]=local(x,z);return u>cafe.start-.5&&u<33.5&&v>-.8&&v<15.5;})());}
function applyGround(cats,park){const posts=[-316,-306].flatMap(z=>[7,13,19].map(x=>[x,z]));
 for(let iz=Math.max(0,Math.floor((-331-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-254-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((4-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((66-park.x0)/park.mpp));ix++){
  const index=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,old=cats[index]&31,[u,v]=local(x,z);
  // The geometry and collision mask share the same terrace layout.
  if(u>cafe.start-.5&&u<33.5&&v>-.52&&v<7.20&&![4,12].includes(old))cats[index]=66;
  if(Math.abs(u-cafe.entrance.u)<cafe.entrance.width/2&&v> -1.5&&v<7.2)cats[index]=66;
  if(facadeDoors.some(([a,b])=>u>a+.1&&u<b-.1)&&v>7.0&&v<8.0)cats[index]=66;
  if(pathDistance(x,z)<4.5&&![4,5,12].includes(cats[index]&31))cats[index]=67;
  if(x>15&&x<33&&Math.abs(z+298.8)<1.2&&![4,5,12].includes(cats[index]&31))cats[index]=67;
  if(inside(bed,x,z))cats[index]=77;
  if(planterAt(x,z)||benches.some(p=>Math.abs(x-p[0])<1.05&&Math.abs(z-p[1])<.5)||posts.some(p=>Math.hypot(x-p[0],z-p[1])<.26))cats[index]=77;
  if(u>cafe.start&&u<32.8&&Math.abs(v-7.4)<.22&&!facadeDoors.some(([a,b])=>u>a&&u<b))cats[index]=69;
  if(u>cafe.start&&u<0&&v>7.6&&v<15.1&&!(facadeDoors[0][0]+.1<u&&u<facadeDoors[0][1]-.1&&v<8.1))cats[index]=69;
  if([8.3,17.5,26.7].some(p=>Math.abs(u-p)<.39)&&Math.abs(v-2.1)<.38)cats[index]=77;
  if([-10,3.7,12.9,22.1,31.1].some(p=>Math.abs(u-p)<.48)&&Math.abs(v-4)<.48)cats[index]=77;
  if(Math.abs(u-25.7)<.48&&Math.abs(v+.75)<.18)cats[index]=77;
  if(Math.abs(x-notice[0])<1.60&&Math.abs(z-notice[1])<1.15||Math.abs(x-bin[0])<.34&&Math.abs(z-bin[1])<.34||lamps.some(p=>Math.hypot(x-p[0],z-p[1])<.23))cats[index]=77;
 }
}
const api={bed,trees,benches,notice,bin,lamps,cafe,facadeDoors,local,world,planterAt,pathDistance,clearsTree,garden,cafeDetails,applyGround};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkAvenueGardens=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-central-alley.js ===
// Central avenue reconstructed from a complete user panorama sweep.
(function(root){
'use strict';
const Gardens=typeof module!=='undefined'&&module.exports?require('./park-avenue-gardens.js'):root.ParkAvenueGardens;
const C={white:[.89,.87,.79],red:[.73,.14,.13],yellow:[.91,.66,.16],blue:[.12,.43,.64],dark:[.13,.17,.17],green:[.15,.34,.16],wood:[.42,.27,.16]};
const axis=[[11.51,-390.42],[19.06,-369.17],[27.6,-327.78],[36.04,-295],[41,-274]],sidePath=[[27.6,-327.78],[43.66,-331.76],[46.42,-332.45],[82.6,-342.02]];
const bed=[[13.8,-367],[20.4,-340.5],[20.8,-337.5],[17,-336],[9,-337],[4,-363]];
const trees=[[30.3,-347,15,5.5],[32,-331.5,16,6],[37,-313,15,5.5],[17.2,-343,15,6],[22,-319,15,5.5],[9,-340.4,16,5.7],[4,-320,15,6]].concat(Gardens.trees);
const flags=[[13.6,-367],[24.4,-369.2],[36.4,-315]];
const westBed=[[20.5,-329],[27,-304],[22.5,-301],[16.2,-324]],westPath=[[26,-334],[20,-335.3],[11,-336],[-3,-334.5],[-16,-337.5]];
const kiddie=[15,-330.5],westFlag=[21.5,-328.4],shutter=[6,-340.2];
const hotdog={x:52.85,z:-315.83,width:4.05,depth:2.58};
const hotdogAccess={x:hotdog.x-hotdog.depth/2-1.10,z:hotdog.z};
const hotdogCone=[hotdog.x-hotdog.depth/2-.37,hotdog.z+2.31];
const portalPosts=[-341,-345].flatMap(z=>[-6,-.5,5,10.5,16].map(x=>[x,z]));
function nearest(line,x,z){let best={distance:1e9,s:0};let acc=0;for(let i=1;i<line.length;i++){
 const a=line[i-1],b=line[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(len*len))),distance=Math.hypot(x-a[0]-u*dx,z-a[1]-u*dz);
 if(distance<best.distance)best={distance,s:acc+len*u};acc+=len;}return best;}
function inside(p,x,z){let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>z)!==(p[j][1]>z)&&x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0])hit=!hit;return hit;}
function circle(x,z,r,n=24){return Array.from({length:n},(_,i)=>[x+Math.cos(i*Math.PI*2/n)*r,z+Math.sin(i*Math.PI*2/n)*r]);}
function clearsTree(x,z){return Gardens.clearsTree(x,z)||z> -380&&z< -275&&(nearest(axis,x,z).distance<5.1||nearest(sidePath,x,z).distance<2.8||nearest(westPath,x,z).distance<2.3||inside(bed,x,z)||inside(westBed,x,z)||Math.hypot(x-kiddie[0],z-kiddie[1])<3.8||(x>8&&x<22&&z> -333&&z< -318)||trees.some(t=>Math.hypot(x-t[0],z-t[1])<2.6));}
function frame(g,x,z,a=0){
 const c=Math.cos(a),s=Math.sin(a),at=(u,y,v)=>[x+c*u-s*v,y,z+s*u+c*v];
 const quad=(a,b,c,d,col,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat),tri=(a,b,c,col,mat=7)=>g.tri(at(...a),at(...b),at(...c),col,mat);
 const beam=(a,b,r,col=C.white,mat=7,n=4)=>g.beam(at(...a),at(...b),r,col,mat,n);
 function box(u,y,v,w,h,d,col,mat=7){const p=[[u-w/2,y,v-d/2],[u+w/2,y,v-d/2],[u+w/2,y,v+d/2],[u-w/2,y,v+d/2]];
  for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];quad(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}quad([u-w/2,y+h,v-d/2],[u-w/2,y+h,v+d/2],[u+w/2,y+h,v+d/2],[u+w/2,y+h,v-d/2],col,mat);}
 function cone(u,y,v,r,h,col,n=12,rTop=0,mat=7){for(let i=0;i<n;i++){const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n,p=(a,rr,yy)=>[u+Math.cos(a)*rr,yy,v+Math.sin(a)*rr];
  if(rTop)quad(p(a,r,y),p(b,r,y),p(b,rTop,y+h),p(a,rTop,y+h),col,mat);else tri(p(a,r,y),p(b,r,y),[u,y+h,v],col,mat);}}
 function oval(u,y,v,rx,ry,rz,col,mat=7){const p=(i,j)=>{const a=i*Math.PI/4,b=-Math.PI/2+j*Math.PI/4;return [u+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(b)*ry,v+Math.sin(a)*Math.cos(b)*rz];};for(let j=0;j<4;j++)for(let i=0;i<8;i++)quad(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),col,mat);}
 return {at,quad,tri,beam,box,cone,oval};
}
function flower(t,x,y,z,col){for(let i=0;i<5;i++){const a=i*Math.PI*.4,dx=Math.cos(a)*.12,dz=Math.sin(a)*.12;t.quad([x,y-.01,z],[x+dx-dz*.45,y+.03,z+dz+dx*.45],[x+dx*1.4,y,z+dz*1.4],[x+dx+dz*.45,y-.025,z+dz-dx*.45],col);}t.cone(x,y+.02,z,.035,.035,C.yellow,6);}
function fence(t,r,col){for(let i=0;i<40;i++){const a=i*Math.PI/20,b=(i+1)*Math.PI/20,p=(a,y)=>[Math.cos(a)*r,y,Math.sin(a)*r];
 t.beam(p(a,.1),p(a,1.05),.025,col);for(const y of [.16,.95])t.beam(p(a,y),p(b,y),.023,col);}}
function deck(t,r,col){t.cone(0,.025,0,r,.15,col,32,r);for(let i=0;i<32;i++)t.tri([0,.18,0],[Math.cos(i*Math.PI/16)*r,.18,Math.sin(i*Math.PI/16)*r],[Math.cos((i+1)*Math.PI/16)*r,.18,Math.sin((i+1)*Math.PI/16)*r],col);}
function car(t,col){
 t.box(0,.37,0,1.10,.34,1.8,col);t.box(0,.67,.49,1.07,.25,.70,col);t.box(0,.66,-.64,1.04,.19,.48,col);
 t.box(0,.72,.1,.89,.14,.63,C.dark);t.box(0,.80,.38,.91,.37,.10,C.dark);
 for(const x of [-.56,.56])for(const z of [-.58,.58]){
  t.beam([x-.07,.37,z],[x+.07,.37,z],.23,C.dark,7,10);t.beam([x-.08,.37,z],[x+.08,.37,z],.12,[.75,.76,.70],7,8);
 }
 for(const x of [-.34,.34]){t.box(x,.68,-.90,.20,.13,.025,C.white);t.box(x,.57,.91,.17,.10,.02,C.red);}
 t.beam([-.46,1.02,-.38],[.46,1.02,-.38],.027,C.white);t.beam([-.46,.84,-.40],[-.46,1.02,-.38],.025,C.white);t.beam([.46,.84,-.40],[.46,1.02,-.38],.025,C.white);
 t.beam([.22,.84,-.14],[.22,1.03,-.25],.04,C.dark);
}
function carCarousel(g,e){
 const t=frame(g,e.cx,e.cz);deck(t,4.75,[.30,.32,.30]);fence(t,5.1,[.15,.26,.21]);
 t.box(0,.18,0,1.4,3.45,1.4,C.red);t.box(0,3.15,0,1.9,.48,1.65,C.blue);t.cone(0,3.63,0,1.13,.65,C.blue,12);
 for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  const q=frame(g,e.cx,e.cz,a);q.quad([-.48,1.82,-.72],[.48,1.82,-.72],[.48,3.04,-.72],[-.48,3.04,-.72],[.18,.53,.69],3);
  q.box(0,1.10,-.74,.36,.44,.03,C.yellow);q.box(0,3.21,-.87,.55,.10,.025,C.white);
  q.oval(0,2.40,-.75,.23,.43,.035,[.28,.65,.79],10);q.oval(0,1.30,-.78,.15,.15,.035,[.92,.74,.23],10);
  for(const u of [-.42,.42])q.beam([u,1.85,-.75],[u,2.99,-.75],.025,C.white);
 }
 t.box(-.38,4.28,0,.42,.21,.44,[.95,.52,.09]);t.box(.38,4.28,0,.42,.21,.44,C.red);
 for(let i=0;i<6;i++){const a=i*Math.PI/3,px=e.cx+Math.cos(a)*3.45,pz=e.cz+Math.sin(a)*3.45;
  t.beam([Math.cos(a)*.5,.60,Math.sin(a)*.5],[Math.cos(a)*3.2,.44,Math.sin(a)*3.2],.075,C.red);
  car(frame(g,px,pz,a+Math.PI/2),[C.blue,C.yellow,[.84,.31,.10]][i%3]);
 }
}
function toyCarousel(g,e){
 const t=frame(g,e.cx,e.cz);deck(t,4.5,[.37,.29,.25]);fence(t,4.9,[.16,.27,.20]);
 t.cone(0,.18,0,.48,2.8,C.red,12,.48);
 for(let i=0;i<24;i++){const a=i*Math.PI/12,b=(i+1)*Math.PI/12,p=(a,r,y)=>[Math.cos(a)*r,y,Math.sin(a)*r];
  t.tri(p(a,3.9,2.85),p(b,3.9,2.85),[0,4.05,0],i%3===0?C.yellow:i%3===1?C.red:C.blue);
  t.quad(p(a,3.9,2.6),p(b,3.9,2.6),p(b,3.9,2.85),p(a,3.9,2.85),i%2?C.yellow:C.red);
 }
 for(let i=0;i<8;i++){const a=i*Math.PI/4,q=frame(g,e.cx+Math.cos(a)*2.9,e.cz+Math.sin(a)*2.9,a);
  q.box(0,.36,0,1.12,.48,.92,i%2?C.red:C.yellow);q.box(0,.85,.29,.99,.43,.13,C.blue);
  t.beam([0,2.95,0],[Math.cos(a)*3.4,2.84,Math.sin(a)*3.4],.04,C.yellow);
 }
 // A playful purple figure above the parasol is visible in the panorama.
 t.cone(0,4.04,0,.30,.76,[.34,.18,.43],10,.20);t.cone(0,4.80,0,.23,.40,[.44,.26,.51],10,.09);
 t.cone(0,5.18,0,.26,.16,[.79,.77,.68],12);t.beam([-.17,4.55,0],[-.45,4.29,.02],.075,[.34,.18,.43]);
}
function weddingCarousel(g,e,part){
 const t=frame(g,e.cx,e.cz);
 if(part!=='rotor'){
  for(let i=0;i<40;i++){
   // The north gate opens toward the existing cross path.
   if(i>=28&&i<32)continue;
   const a=i*Math.PI/20,b=(i+1)*Math.PI/20,p=(a,y)=>[Math.cos(a)*3.15,y,Math.sin(a)*3.15];
   t.beam(p(a,.1),p(a,1.05),.025,C.red);
   for(const y of [.16,.95])t.beam(p(a,y),p(b,y),.023,C.red);
  }
  t.cone(0,.18,0,.85,3.05,C.white,12,.85);
 }
 if(part==='base')return;
 deck(t,2.85,[.69,.42,.28]);
 for(let i=0;i<24;i++){const a=i*Math.PI/12,b=(i+1)*Math.PI/12,p=(a,r,y)=>[Math.cos(a)*r,y,Math.sin(a)*r];
  t.tri(p(a,3.58,3.36),p(b,3.58,3.36),[0,5.55,0],i%4<2?[.93,.81,.42]:[.77,.30,.25]);
  t.quad(p(a,3.58,3.10),p(b,3.58,3.10),p(b,3.58,3.49),p(a,3.58,3.49),C.white);
  if(i%2===0)t.cone(Math.cos(a)*3.12,3.45,Math.sin(a)*3.12,.35,.65,C.blue,10);
 }
 for(let i=0;i<8;i++){const a=i*Math.PI/4,q=frame(g,e.cx+Math.cos(a)*2.2,e.cz+Math.sin(a)*2.2,a);
  q.beam([0,.20,0],[0,3.25,0],.026,C.yellow);q.oval(0,1.02,0,.51,.23,.19,C.white);q.beam([.30,1.06,0],[.40,1.48,0],.13,C.white,7,8);
  q.oval(.45,1.53,0,.27,.15,.14,C.white);q.box(-.04,1.23,0,.38,.06,.32,C.red);
  for(const x of [-.30,.30])q.beam([x,.88,0],[x+.10,.37,0],.05,C.white);
  const u=Math.cos(a)*3.62,v=Math.sin(a)*3.62;t.cone(u,3.25,v,.18,.16,[.85,.63,.17],8,.09);
 }
 t.cone(0,5.52,0,.16,.50,C.red,10);
}
const glyphs={
 'Х':[[0,0,1,1],[0,1,1,0]],'О':[[0,0,0,1],[0,1,1,1],[1,1,1,0],[1,0,0,0]],'Т':[[0,1,1,1],[.5,1,.5,0]],'-':[[.15,.5,.85,.5]],
 'Д':[[0,0,.18,.1],[.18,.1,.35,1],[.35,1,.85,1],[.85,1,.85,.1],[0,.1,1,.1],[1,.1,1,0]],'Г':[[0,0,0,1],[0,1,1,1]],'К':[[0,0,0,1],[0,.45,1,1],[0,.45,1,0]],
 'А':[[0,0,.5,1],[.5,1,1,0],[.2,.4,.8,.4]],'С':[[1,1,0,1],[0,1,0,0],[0,0,1,0]],'И':[[0,0,0,1],[0,0,1,1],[1,1,1,0]],'Р':[[0,0,0,1],[0,1,1,1],[1,1,1,.5],[1,.5,0,.5]],'Е':[[0,0,0,1],[0,1,1,1],[0,.5,.8,.5],[0,0,1,0]]};
function label(t,word,x,y,z,h,col,direction=1,flatStroke=0){
 const w=h*.57,step=h*.80,start=-word.length*step/2;
 for(let i=0;i<word.length;i++)for(const [a,b,c,d] of glyphs[word[i]]||[]){
  const x0=x+direction*(start+i*step+a*w),x1=x+direction*(start+i*step+c*w),y0=y+b*h,y1=y+d*h;
  if(!flatStroke){t.beam([x0,y0,z],[x1,y1,z],h*.035,col,7,4);continue;}
  const dx=x1-x0,dy=y1-y0,scale=h*flatStroke/Math.hypot(dx,dy);
  const px=-dy*scale,py=dx*scale;
  t.quad([x0+px,y0+py,z],[x0-px,y0-py,z],[x1-px,y1-py,z],[x1+px,y1+py,z],col);
 }
}
function booth(g,e){const t=frame(g,e.cx,e.cz);t.box(0,.03,0,1.6,1.9,1.6,C.wood,12);t.box(0,1.93,0,1.95,.16,1.95,C.red);t.quad([-.62,.70,-.815],[.62,.70,-.815],[.62,1.67,-.815],[-.62,1.67,-.815],C.blue,3);}
function cafeCounter(g){
 const {x,z,width,depth}=hotdog,q=frame(g,x,z,-Math.PI/2),face=-depth/2;
 const shutter=[.20,.18,.16],red=[.53,.105,.075],cream=[.96,.87,.63];
 q.box(0,.03,0,width,.91,depth,shutter,12);
 q.box(0,2.09,0,width,.37,depth,shutter,12);
 q.box(1.45,.94,0,1.15,1.15,depth,shutter,12);
 q.box(-1.75,.94,0,.55,1.15,depth,shutter,12);
 q.box(-.20,.94,depth*.12,2.18,1.15,.12,[.085,.083,.074]);
 q.box(-.32,.94,face-.055,2.42,.09,.31,[.56,.47,.33],12);
 for(let y=1.09;y<2.00;y+=.105)q.beam([1.00,y,face-.012],[1.92,y,face-.012],.012,[.32,.28,.22]);
 for(const u of [-1.50,.87])q.beam([u,.99,face],[u,2.09,face],.036,[.36,.33,.26]);
 q.box(0,2.43,-.12,width+.24,.095,depth+.39,[.24,.23,.19],14);
 q.box(0,2.46,face-.17,3.76,.59,.12,cream);
 q.box(0,2.50,face-.24,3.62,.51,.06,red);
 label(q,'ХОТ-ДОГ',0,2.55,face-.278,.41,cream,-1,.103);
 label(q,'ХОТ-ДОГ',0,2.55,face-.315,.41,[.77,.14,.105],-1,.067);
 q.box(1.49,1.055,face-.035,.66,.90,.022,[.79,.54,.15]);
 for(let j=0;j<5;j++)q.box(1.48,1.19+j*.14,face-.051,.44-j%3*.04,.036,.019,j===4?red:[.44,.25,.12]);
 const ice=frame(g,...hotdogCone);
 ice.cone(0,.045,0,.076,1.14,[.78,.53,.23],14,.30);
 for(let j=0;j<4;j++)ice.cone(-.035*Math.sin(j),1.12+j*.13,0,.33-j*.063,.22,j%2?C.white:[.76,.20,.14],14,.13-j*.033);
}
function cafe(g,e){
 const p=e.pts,t=frame(g,0,0),wood=C.wood,top=2.72;
 for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];t.quad([a[0],.03,a[1]],[b[0],.03,b[1]],[b[0],top,b[1]],[a[0],top,a[1]],wood,12);}
 // The L-shaped mapped body stays low behind the outdoor terrace.
 for(const part of [[0,1,4,5],[1,2,3,4]]){const v=part.map(i=>[p[i][0],top,p[i][1]]);t.quad(...v,[.27,.22,.18],14);}
 const {a,angle:ang,length:len,start,planters}=Gardens.cafe,s=frame(g,a[0],a[1],ang);
 s.box((start+len)/2,.015,3.50,len-start,.055,7.4,[.56,.54,.46],1);
 for(const u of planters){
  s.box(u,.035,0,3.4,.60,.65,C.white);for(let h=.15;h<.6;h+=.15)s.beam([u-1.66,h,-.34],[u+1.66,h,-.34],.014,[.68,.69,.61]);
  const world=s.at(u,0,3),q=frame(g,world[0],world[2]);
  q.beam([0,.07,0],[0,3.15,0],.04,[.64,.62,.53]);
  for(let i=0;i<8;i++){const v=i*Math.PI/4,w=(i+1)*Math.PI/4;q.tri([Math.cos(v)*3.15,2.72,Math.sin(v)*3.15],[Math.cos(w)*3.15,2.72,Math.sin(w)*3.15],[0,3.45,0],i%2?[.86,.85,.78]:[.96,.94,.87]);}
  for(const v of [1.8,4.5]){s.box(u,.74,v,1.6,.10,.90,wood,12);for(const n of [-.72,.72])s.beam([u+n,.05,v],[u+n,.73,v],.035,C.dark);for(const dv of [-.82,.82]){s.box(u,.43,v+dv,1.7,.10,.36,wood,12);s.box(u,.68,v+dv,1.7,.36,.055,wood,12);}}
 }
 cafeCounter(g);
 // Game counters occupy the north wing beside the hot-dog corner.
 arcade(g,{pts:[p[1],[p[1][0]+(p[2][0]-p[1][0])*.54,p[1][1]+(p[2][1]-p[1][1])*.54]]});
 Gardens.cafeDetails(g);
}
function arcade(g,e){const a=e.pts[0],b=e.pts[1],len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=frame(g,a[0],a[1],Math.atan2(b[1]-a[1],b[0]-a[0]));
 t.box(len/2,.03,2.2,len,2.55,4.4,C.dark);t.box(len/2,2.53,1.9,len+.5,.22,5.0,[.24,.19,.16]);t.box(len/2,2.15,-.20,len,.48,.30,C.red);label(t,'ИГРОТЕКА',len/2,2.25,-.38,.26,C.yellow,-1);
 for(let u=.6;u<len-.3;u+=.72){const col=[C.blue,C.yellow,C.red][Math.round(u*5)%3];t.box(u,.10,-.05,.45,.50,.55,col);t.cone(u,.62,-.08,.22,.39,col,8,.11);t.cone(u,1.04,-.08,.23,.28,C.white,8);}
}
function airFrame(e){const a=e.pts[0],b=e.pts[1];return {x:a[0],z:a[1],angle:Math.atan2(b[1]-a[1],b[0]-a[0])};}
function airPosts(e){const f=airFrame(e),c=Math.cos(f.angle),s=Math.sin(f.angle),points=[];
 for(const u of [0,3.7,7.4,11.8])for(const v of [0,-6.5]){const p=[f.x+c*u-s*v,f.z+s*u+c*v];if(Math.hypot(p[0]-kiddie[0],p[1]-kiddie[1])>3.1)points.push(p);}
 return points;
}
function airStairs(e){const f=airFrame(e),c=Math.cos(f.angle),s=Math.sin(f.angle);return [[10.1,-10.05],[11.5,-10.05],[11.5,-6.95],[10.1,-6.95]].map(([u,v])=>[f.x+c*u-s*v,f.z+s*u+c*v]);}
function airTrack(g,e){
 const f=airFrame(e),t=frame(g,f.x,f.z,f.angle),steel=[.27,.31,.29],turquoise=[.10,.53,.53];
 // The attraction is a raised cage; the ground below remains open between posts.
 for(const [x,z] of airPosts(e)){const p=frame(g,x,z);p.beam([0,.02,0],[0,3.18,0],.085,turquoise,7,8);}
 for(const v of [0,-6.5])t.beam([0,3.15,v],[11.8,3.15,v],.10,turquoise);
 t.box(7.4,3.02,-3.25,8.8,.22,6.5,[.68,.68,.60],1);
 t.quad([3,3.02,0],[11.8,3.02,0],[11.8,3.02,-6.5],[3,3.02,-6.5],[.32,.34,.31],2);
 const ring=[[3,0],[11.8,0],[11.8,-6.5],[3,-6.5]];
 for(let j=0;j<4;j++){const a=ring[j],b=ring[(j+1)%4],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
  for(const y of [3.30,4.25,5.50])t.beam([a[0],y,a[1]],[b[0],y,b[1]],.025,steel);
  for(let s=0;s<=len;s+=.38){const u=s/len;t.beam([a[0]+(b[0]-a[0])*u,3.25,a[1]+(b[1]-a[1])*u],[a[0]+(b[0]-a[0])*u,5.51,a[1]+(b[1]-a[1])*u],.013,steel);}
 }
 // A shallow barrel roof and visible coloured vehicles identify the upper level.
 for(let i=0;i<8;i++){const a=i*Math.PI/8,b=(i+1)*Math.PI/8,p=(u,a)=>[u,5.48+Math.sin(a)*.70,-3.25+Math.cos(a)*3.50];t.quad(p(2.65,a),p(12.15,a),p(12.15,b),p(2.65,b),[.37,.41,.42],14);}
 for(const u of [4.3,7.1,9.9]){t.box(u,3.29,-2.5,.80,.60,1.25,[.75,.19,.13]);t.box(u,3.88,-2.5,.70,.21,.48,C.yellow);t.beam([u,4.12,-2.5],[u,5.35,-2.5],.025,steel);}
 // Access steps stay at the far end, away from the public cross passage.
 for(let i=0;i<12;i++)t.box(10.8, i*.255,-9.74+i*.24,1.2,.255,.25,[.40,.43,.42],2);
 for(const u of [10.14,11.46])t.beam([u,1.0,-9.92],[u,4.0,-7.10],.035,steel);
}
function kiddieCarousel(g,e){const t=frame(g,e.cx,e.cz);deck(t,2.70,[.36,.35,.29]);fence(t,2.80,[.10,.34,.27]);
 t.cone(0,.18,0,.48,1.32,C.yellow,12,.48);t.oval(0,1.78,0,.46,.55,.38,C.white);
 for(const x of [-.21,.21]){t.beam([x,2.13,0],[x*1.40,2.93,0],.105,C.white,7,8);t.oval(x,1.93,-.35,.06,.08,.025,C.dark);}
 t.oval(0,1.70,-.40,.19,.11,.08,[.87,.39,.40]);
 for(let i=0;i<6;i++){const a=i*Math.PI/3,col=[C.white,[.76,.39,.50],[.38,.67,.47]][i%3],q=frame(g,e.cx+Math.cos(a)*1.63,e.cz+Math.sin(a)*1.63,a+Math.PI/2);
  t.beam([0,.56,0],[Math.cos(a)*1.65,.56,Math.sin(a)*1.65],.06,C.yellow);
  if(i%2===0){q.box(0,.42,0,.63,.29,.97,col);q.box(0,.70,.26,.63,.23,.25,col);for(const x of [-.34,.34])for(const z of [-.28,.28])q.beam([x-.035,.40,z],[x+.035,.40,z],.14,C.dark,7,8);}
  else {q.oval(0,.56,0,.40,.25,.60,col);q.box(0,.69,.22,.48,.25,.12,C.blue);q.beam([-.53,.52,0],[.53,.52,0],.07,col);}
 }
}
function serviceKiosk(g,e){const a=e.pts[0],b=e.pts[1],t=frame(g,e.cx,e.cz,Math.atan2(b[1]-a[1],b[0]-a[0]));
 t.box(0,.03,0,3.6,2.50,2.6,[.84,.85,.78],1);t.box(0,2.53,0,4.1,.24,3.0,C.blue);
 for(const v of [-1.32,1.32]){t.quad([-1.55,.86,v],[1.55,.86,v],[1.55,2.13,v],[-1.55,2.13,v],[.42,.61,.64],3);for(const u of [-1.55,0,1.55])t.beam([u,.86,v],[u,2.13,v],.04,C.white);}
}
function shrub(t,x,z,r,col=C.green){t.oval(x,.25+r*.27,z,r,r*.42,r*.86,col,16);}
function hydrangea(t,x,z,r){shrub(t,x,z,r);for(let i=0;i<8;i++){const a=i*2.4,dx=Math.cos(a)*r*.65,dz=Math.sin(a)*r*.60;t.oval(x+dx,.45+r*.37+Math.sin(i)*.12,z+dz,.18,.12,.17,i%3?[.88,.85,.69]:[.83,.57,.61]);}}
function westGarden(g){const t=frame(g,0,0);
 for(let i=0;i<westBed.length;i++){const a=westBed[i],b=westBed[(i+1)%westBed.length];t.beam([a[0],.20,a[1]],[b[0],.20,b[1]],.20,[.58,.48,.36],1);t.beam([a[0],.41,a[1]],[b[0],.41,b[1]],.065,C.white,1);}
 for(let i=1;i<westBed.length-1;i++)t.tri([westBed[0][0],.04,westBed[0][1]],[westBed[i][0],.04,westBed[i][1]],[westBed[i+1][0],.04,westBed[i+1][1]],[.24,.36,.18],16);
 for(let i=0;i<5;i++){const x=20.8+i*1.10,z=-324+i*4.6,h=4.1+i%2*.8;t.cone(x,.20,z,.82,h,[.09,.25,.13],16,.04,16);
 }
 for(let i=0;i<28;i++){const u=i/27,x=20.1+6.5*u,z=-327+22.4*u;shrub(t,x,z,.32);flower(t,x,.48,z,i%3?C.yellow:C.white);}
 for(const [x,z,r] of [[19.9,-326.1,1.05],[22,-324.7,.7],[24.0,-311.8,.8],[19.1,-338.5,1.1],[16.9,-341,.85]])hydrangea(t,x,z,r);
 // A narrow shaded cross path and benches continue behind the corner sculpture.
 for(const [x,z] of [[7,-331.2],[-1,-331.5],[-11,-333.0]]){const q=frame(g,x,z);q.box(0,.44,0,1.9,.09,.44,C.wood,12);q.box(0,.53,.20,1.9,.48,.06,C.wood,12);for(const u of [-.7,.7])q.beam([u,.02,0],[u,.45,0],.045,C.dark);}
 const q=frame(g,...westFlag);q.cone(0,.02,0,.75,.28,[.76,.76,.69],4,.28);for(let i=0;i<3;i++){const x=(i-1)*.43;q.quad([x-.26,.30,0],[x+.26,.30,0],[x+.50,4.25+i*.25,-.14],[x-.02,4.60+i*.25,-.14],[C.blue,C.red,[.16,.44,.34]][i]);}
 // Thin turquoise portal frames stay open across the lawn, as in the new views.
 for(const z of [-341,-345]){for(let x=-6;x<=16;x+=5.5){t.beam([x,.02,z],[x,2.90,z],.055,[.10,.53,.53]);if(x<16)t.beam([x,2.90,z],[x+5.5,2.90,z],.055,[.10,.53,.53]);}}
 const k=frame(g,...shutter);k.box(0,.03,0,2.4,2.45,2.0,[.52,.55,.55],2);k.box(0,2.47,0,2.7,.16,2.35,C.white);for(let y=.20;y<2.4;y+=.14)k.beam([-1.05,y,-1.02],[1.05,y,-1.02],.014,[.72,.73,.70]);
}
function avenue(g){const t=frame(g,0,0);
 // The mature tree stands in a small grass corner between the two paths.
 for(let i=0;i<20;i++){const a=i*Math.PI/10,b=(i+1)*Math.PI/10,p=(a,y)=>[32+Math.cos(a)*1.2,y,-331.5+Math.sin(a)*1.05];
  t.tri([32,.025,-331.5],p(a,.025),p(b,.025),[.25,.40,.20],16);t.beam(p(a,.10),p(b,.10),.07,[.65,.65,.58],1);
 }
 // Low stone border, white gravel, clipped evergreens and seasonal flowers.
 for(let i=0;i<bed.length;i++){const a=bed[i],b=bed[(i+1)%bed.length];t.beam([a[0],.18,a[1]],[b[0],.18,b[1]],.18,[.59,.50,.40],1,4);t.beam([a[0],.38,a[1]],[b[0],.38,b[1]],.08,C.white,1,4);}
 const f=frame(g,13,-351.5,-.23);f.box(0,.015,0,10,.035,27,[.86,.86,.78],1);
 for(let i=0;i<5;i++){const x=8+i*2.15,z=-361+i*5.5,h=4.6+(i%2)*.8;t.cone(x,.14,z,.91,h,[.09,.26,.12],16,.035,16);
  for(let j=0;j<32;j++){const y=.3+j*h/34,a=j*2.4,r=.90*(1-y/(h+.3));t.quad([x+Math.cos(a)*r,y,z+Math.sin(a)*r],[x+Math.cos(a+.34)*(r+.12),y-.12,z+Math.sin(a+.34)*(r+.12)],[x+Math.cos(a+.08)*(r+.04),y+.21,z+Math.sin(a+.08)*(r+.04)],[x+Math.cos(a-.22)*r,y-.10,z+Math.sin(a-.22)*r],[.12,.29,.14],16);}
 }
 for(let i=0;i<66;i++){const u=i/65,x=14.0+6.6*u,z=-365+27*u;if(i%3===0)t.oval(x-.75,.35,z,.54,.30,.75,C.green,16);flower(t,x,.43,z,i%3===0?C.white:i%3===1?C.yellow:[.80,.32,.15]);}
 // Narrow dark mesh fences and benches border the ride strip.
 for(const [a,b] of [[[26.7,-359],[30,-344]],[[30,-344],[31,-334]]]){
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]);for(let s=0;s<=len;s+=.55){const u=s/len,x=a[0]+(b[0]-a[0])*u,z=a[1]+(b[1]-a[1])*u;t.beam([x,.08,z],[x,1.0,z],.015,[.11,.20,.16]);}
  for(const y of [.12,.98])t.beam([a[0],y,a[1]],[b[0],y,b[1]],.026,[.11,.20,.16]);
 }
 for(const [x,z] of [[34.5,-332.5],[41.5,-333.8],[53,-330]]){const q=frame(g,x,z);q.box(0,.46,0,2.05,.08,.44,C.wood,12);q.box(0,.55,.21,2.05,.48,.055,C.wood,12);for(const u of [-.8,.8])q.beam([u,.04,0],[u,.46,0],.045,C.dark);}
 for(const [x,z] of flags){const q=frame(g,x,z);q.cone(0,.02,0,.75,.28,[.76,.76,.69],4,.28);
  for(let i=0;i<3;i++){const dx=(i-1)*.42,y=3.6+i*.36;q.quad([dx-.30,.30,0],[dx+.30,.30,0],[dx+.48,y,-.09],[dx+.08,y+.42,-.09],[C.blue,C.red,[.16,.44,.34]][i]);}
 }
 for(const x of [18.2,22.0,25.8])for(let j=0;j<5;j++)for(let i=0;i<10;i++){
  const at=(i,j)=>{const a=i*Math.PI/5,b=-Math.PI/2+j*Math.PI/5;return [x+Math.cos(a)*Math.cos(b)*.33,.35+Math.sin(b)*.33,-367+Math.sin(a)*Math.cos(b)*.33];};
  t.quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),[.71,.70,.62]);
 }
}
function footprint(e){if(e.kind==='kiddieCarousel')return circle(e.cx,e.cz,2.80);if(e.kind==='weddingCarousel')return circle(e.cx,e.cz,3.15);if(e.kind==='serviceKiosk'){const a=e.pts[0],b=e.pts[1],angle=Math.atan2(b[1]-a[1],b[0]-a[0]),c=Math.cos(angle),s=Math.sin(angle);return [[-1.8,-1.3],[1.8,-1.3],[1.8,1.3],[-1.8,1.3]].map(([u,v])=>[e.cx+c*u-s*v,e.cz+s*u+c*v]);}if(e.kind==='rideBooth')return [[e.cx-.8,e.cz-.8],[e.cx+.8,e.cz-.8],[e.cx+.8,e.cz+.8],[e.cx-.8,e.cz+.8]];return e.pts;}
function applyGround(cats,park,entries){
 const targets=entries.filter(e=>['toyCarousel','carCarousel','weddingCarousel','kiddieCarousel','serviceKiosk','alleyCafe','arcade','rideBooth'].includes(e.kind)),air=entries.find(e=>e.kind==='airTrack'),posts=portalPosts.concat(air?airPosts(air):[]),stairs=air?airStairs(air):[],bounds=[-380,-275];
 for(let iz=Math.max(0,Math.floor((bounds[0]-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((bounds[1]-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((-13-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((89-park.x0)/park.mpp));ix++){
  const index=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,old=cats[index]&31;
  if(old===5&&targets.some(e=>['rideBooth','serviceKiosk'].includes(e.kind)&&inside(e.pts,x,z)))cats[index]=75;
  if(old===12&&(targets.some(e=>e.kind==='kiddieCarousel'&&inside(e.pts,x,z))||(air&&inside(air.pts,x,z))))cats[index]=65;
  if(![4,5,12,13].includes(cats[index]&31)&&(nearest(axis,x,z).distance<4.5||nearest(sidePath,x,z).distance<1.6))cats[index]=67;
  if(inside(bed,x,z))cats[index]=77;
  if(![4,5,12,13].includes(cats[index]&31)&&nearest(westPath,x,z).distance<1.6)cats[index]=67;
  if(x>9&&x<24.5&&z> -337&&z< -326.5&&![4,5,12,13].includes(cats[index]&31))cats[index]=67;
  if(inside(westBed,x,z))cats[index]=77;
  for(const e of targets)if(inside(footprint(e),x,z))cats[index]=64|(['rideBooth','serviceKiosk','alleyCafe','arcade'].includes(e.kind)?5:12);
  // White planter boxes separate the cafe seating from the public avenue.
  if(z> -315&&z< -284&&Math.abs(x-(37+(z+316)*7/32))<.45)cats[index]=77;
  if(flags.some(p=>Math.hypot(x-p[0],z-p[1])<.65)||[18.2,22.0,25.8].some(b=>Math.hypot(x-b,z+367)<.38))cats[index]=77;
  if(((x-32)/1.2)**2+((z+331.5)/1.05)**2<1)cats[index]=77;
  if(Math.hypot(x-westFlag[0],z-westFlag[1])<.65||posts.some(p=>Math.hypot(x-p[0],z-p[1])<.30))cats[index]=77;
  if(stairs.length&&inside(stairs,x,z))cats[index]=77;
  if(Math.abs(x-shutter[0])<1.2&&Math.abs(z-shutter[1])<1.0)cats[index]=69;
  const counter=Math.abs(x-hotdog.x)<hotdog.depth/2&&Math.abs(z-hotdog.z)<hotdog.width/2;
  if(counter||Math.hypot(x-hotdogCone[0],z-hotdogCone[1])<.34)cats[index]=69;
 }
 Gardens.applyGround(cats,park);
}
const api={axis,bed,westBed,westPath,kiddie,trees,hotdog,hotdogAccess,clearsTree,carCarousel,toyCarousel,weddingCarousel,kiddieCarousel,airTrack,airPosts,airStairs,serviceKiosk,westGarden,cafe,arcade,booth,avenue,footprint,applyGround,mainGarden:Gardens.garden,continuationBed:Gardens.bed};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkCentralAlley=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-avenue-junction.js ===
// Photo-led continuation at the next crossroads. Dimensions are approximate.
(function(root){
'use strict';
const C={white:[.89,.89,.83],wood:[.49,.30,.16],dark:[.12,.15,.14],blue:[.12,.40,.65],red:[.72,.18,.14],yellow:[.94,.69,.18],leaf:[.17,.34,.16]};
const avenue=[[44.3,-256],[49.2,-239],[54,-215]];
const westPath=[[48.5,-244],[42,-243],[17,-240.5],[-1,-238.5]];
const eastPath=[[48.5,-242],[57,-242.1],[74,-243.3],[94,-244.4],[106,-245.3],[116,-248.8]],alleyHalfWidth=2.2;
const retiredEastPath=[[48.5,-244],[57,-245.5],[74,-249],[94,-253],[116,-254.6]];
const memorialApproach=[[94,-244.4],[94.2,-241.3]];
const terraceArea=[[51.4,-258.5],[90.9,-258.5],[93.3,-250.5],[92.3,-247],[55,-244.4]];
const pavilionOffset=[0,16];
function pavilionFootprint(pts){return pts.map(p=>p.map((v,k)=>v+pavilionOffset[k]));}
const pavilionFront=pavilionFootprint([[80.34,-263.78],[89.73,-265.05]]),pavilionYaw=Math.atan2(-1.27,9.39);
const facadePlanters=[-.95,1.9,4.75,7.65,10.35].map(u=>[pavilionFront[0][0]+Math.cos(pavilionYaw)*u-Math.sin(pavilionYaw)*.96,pavilionFront[0][1]+Math.sin(pavilionYaw)*u+Math.cos(pavilionYaw)*.96,2.5,.38,pavilionYaw]);
const extraTrees=[[78,-247.2,18,5.6],[104,-235.8,8.5,4.2]];
const gallery={x:54.3,z:-262.8,w:6,d:3.8};
const play={x:60.1,z:-231.5,w:9,d:6.2};
const wall=[[41,-234],[16,-231.6],[12,-229.2]];
const trees=[[34,-236,18,6],[57.5,-251.5,17,6],[66,-264.4,20,6]];
const umbrellas=[[59,-248],[66,-248.6],[74,-249.2],[60,-254.2],[71.8,-255.2],[76.6,-252]];
const planters=[[53,-252,1.05,2.5],[54.7,-246.5,1.05,2.4],[60.2,-245.15,2.6,.8],[65.2,-245.5,2.6,.8],[71.2,-245.9,2.6,.8],[77,-246.25,2.6,.8]];
const pots=[[53.5,-251.2],[57.3,-246],[67.8,-246.1],[78,-250.6]];
const hedges=Array.from({length:14},(_,i)=>[40-i*1.8,-246.8+i*.18]);
function inside(p,x,z){let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>z)!==(p[j][1]>z)&&x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0])hit=!hit;return hit;}
function distance(p,x,z){let d=Infinity;for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));d=Math.min(d,Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz));}return d;}
function frame(g,x=0,z=0,a=0){const c=Math.cos(a),s=Math.sin(a),at=(u,y,v)=>[x+c*u-s*v,y,z+s*u+c*v];
 const q=(a,b,c,d,col,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat);
 function box(u,y,v,w,h,d,col,mat=7){const p=[[u-w/2,y,v-d/2],[u+w/2,y,v-d/2],[u+w/2,y,v+d/2],[u-w/2,y,v+d/2]];for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];q(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}q([u-w/2,y+h,v-d/2],[u-w/2,y+h,v+d/2],[u+w/2,y+h,v+d/2],[u+w/2,y+h,v-d/2],col,mat);}
 function oval(u,y,v,rx,ry,rz,col,mat=16){const p=(i,j)=>{const a=i*Math.PI/4,b=-Math.PI/2+j*Math.PI/4;return [u+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(b)*ry,v+Math.sin(a)*Math.cos(b)*rz];};for(let j=0;j<4;j++)for(let i=0;i<8;i++)q(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),col,mat);}
 return {at,q,box,oval,tri:(a,b,c,col,mat=7)=>g.tri(at(...a),at(...b),at(...c),col,mat),beam:(a,b,r,col=C.dark,mat=7,n=6)=>g.beam(at(...a),at(...b),r,col,mat,n)};
}
function planter(g,x,z,w,d,a=0){const t=frame(g,x,z,a),metal=[.13,.16,.14],clay=[.56,.27,.16];
 for(const u of [-w*.43,w*.43])for(const v of [-d*.40,d*.40])t.beam([u,.02,v],[u,.88,v],.016,metal,2,4);
 for(const v of [-d*.40,d*.40]){t.beam([-w*.43,.16,v],[w*.43,.70,v],.012,metal,2,4);t.beam([-w*.43,.70,v],[w*.43,.16,v],.012,metal,2,4);t.beam([-w*.46,.16,v],[w*.46,.16,v],.016,metal,2,4);}
 t.box(0,.79,0,w,.19,d,clay,12);t.box(0,.98,0,w+.035,.025,d+.035,[.38,.20,.13],12);t.box(0,.986,0,w-.09,.012,d-.09,[.17,.20,.11]);
 const n=Math.max(3,Math.ceil(w/.23));
 for(let i=0;i<n;i++)for(let j=0;j<3;j++){const u=-w*.43+i*w*.86/(n-1),side=j-1,h=.20+.13*(.5+.5*Math.sin(i*7+j*3));
  const c=i%3?[.39,.49,.23]:[.52,.57,.30],start=[u,.995,0],tip=[u+side*.12,1+h,side*d*.46];
  t.tri(start,[u+side*.035+.018,1.10,side*d*.12],tip,c,16);t.tri(start,tip,[u+side*.035-.018,1.10,side*d*.12],c,16);
 }
}
function pot(g,x,z){const t=frame(g,x,z);t.box(0,.04,0,.57,.62,.57,[.54,.45,.32],1);t.oval(0,1.02,0,.48,.46,.48,C.leaf);for(let i=0;i<6;i++)t.oval(Math.cos(i*2.4)*.32,1.27,Math.sin(i*2.4)*.32,.14,.12,.14,i%2?C.white:[.79,.37,.48],7);}
function umbrella(g,x,z,r=2.75){const t=frame(g,x,z);t.beam([0,.05,0],[0,3.37,0],.042,[.76,.76,.68],2,8);
 for(let i=0;i<8;i++){const a=i*Math.PI/4,b=(i+1)*Math.PI/4,p=t=>[Math.cos(t)*r,2.62,Math.sin(t)*r];t.tri([0,3.37,0],p(a),p(b),i%2?C.white:[.82,.82,.76],17);t.q(p(a),p(b),[Math.cos(b)*r,2.44,Math.sin(b)*r],[Math.cos(a)*r,2.44,Math.sin(a)*r],C.white,17);t.beam([0,3.30,0],[Math.cos(a)*r,2.58,Math.sin(a)*r],.015,[.63,.61,.52],2,4);}
 t.box(0,.80,0,1.8,.10,.80,C.wood,12);for(const u of [-.65,.65])t.box(u,.05,0,.09,.75,.60,C.wood,12);
 for(const v of [-.93,.93]){for(let i=0;i<3;i++)t.box(0,.43,v+(i-1)*.11,2.1,.065,.085,C.wood,12);for(const u of [-.75,.75]){t.box(u,.04,v,.09,.38,.32,C.dark,2);t.box(u,.49,v+Math.sign(v)*.22,.065,.45,.07,C.wood,12);}for(let i=0;i<3;i++)t.box(0,.64+i*.11,v+Math.sign(v)*.23,2.1,.085,.055,C.wood,12);}
}
// The south gable of mapped 2B/4 carries an opaque, park-style painted mural.
// Its geometry stays on the wall; no photograph or separate texture is shipped.
function mural(t,w){const ink=[.085,.10,.10],white=[.87,.88,.82],blue=[.12,.56,.61],pink=[.73,.37,.50];
 const at=(x,y,depth)=>[x*w,y,depth];
 function poly(points,col,depth=.030){for(let i=1;i<points.length-1;i++)t.tri(at(...points[0],depth),at(...points[i],depth),at(...points[i+1],depth),col,7);}
 function disc(x,y,r,col,depth){for(let i=0;i<10;i++){const a=i*Math.PI/5,b=(i+1)*Math.PI/5;t.tri(at(x,y,depth),at(x+Math.cos(a)*r/w,y+Math.sin(a)*r,depth),at(x+Math.cos(b)*r/w,y+Math.sin(b)*r,depth),col,7);}}
 function stroke(points,width,col=ink,depth=.045){for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],dx=(b[0]-a[0])*w,dy=b[1]-a[1],len=Math.hypot(dx,dy);if(len<1e-6)continue;
  const nx=-dy/len*width/2/w,ny=dx/len*width/2;
  poly([[a[0]+nx,a[1]+ny],[b[0]+nx,b[1]+ny],[b[0]-nx,b[1]-ny],[a[0]-nx,a[1]-ny]],col,depth);disc(...b,width/2,col,depth);
 }}
 poly([[.24,.06],[.57,.06],[.57,3.01],[.32,3.01]],blue,.020);
 poly([[.59,.06],[.995,.06],[.995,1.92],[.58,1.92]],ink,.023);
 // White silhouette bridges the turquoise and dark halves of the painting.
 poly([[.47,.10],[.78,.10],[.73,2.36],[.66,3.03],[.57,3.02],[.54,2.37]],white);
 const head=[[.583,3.24],[.579,3.46],[.56,3.57],[.568,3.78],[.59,3.93],[.625,4.02],[.662,3.94],[.681,3.75],[.672,3.56],[.689,3.33],[.665,3.14],[.633,3.09]];
 stroke(head,.054);stroke([[.575,3.76],[.599,3.70],[.622,3.76],[.655,3.61],[.65,3.46],[.626,3.36],[.62,3.22]],.048);
 stroke([[.579,3.60],[.56,3.47],[.584,3.40],[.607,3.40]],.047);
 stroke([[.59,3.17],[.564,3.10],[.547,2.92],[.55,2.73],[.58,2.61],[.604,2.77],[.594,2.96],[.611,3.04],[.615,3.18],[.599,3.27]],.043);
 stroke([[.633,3.09],[.684,3.02],[.717,2.76],[.746,2.12],[.76,.91],[.577,.91],[.573,1.13]],.046);
 stroke([[.563,2.65],[.543,2.25],[.515,2.14],[.501,1.91],[.462,1.64],[.442,1.56]],.047);
 stroke([[.59,2.40],[.58,1.96],[.548,1.73],[.468,1.49],[.438,1.50]],.048);
 stroke([[.683,2.72],[.711,2.56],[.731,1.24],[.586,1.24]],.040);
 poly([[.577,.84],[.645,.84],[.645,.94],[.577,.94]],pink,.049);poly([[.645,.84],[.755,.84],[.755,.94],[.645,.94]],blue,.049);
 stroke([[.586,.79],[.587,.09]],.041);stroke([[.69,.79],[.71,.09]],.042);
 function cactus(x,y,h,col){
  const r=h*.20;stroke([[x,y],[x,y+h]],r,col,.060);
  stroke([[x-r/w*.12,y+h*.36],[x-r/w*.85,y+h*.36],[x-r/w*.85,y+h*.71]],r*.52,col,.060);
  stroke([[x+r/w*.12,y+h*.56],[x+r/w*.83,y+h*.56],[x+r/w*.83,y+h*.87]],r*.46,col,.060);
  const opposite=col===white?ink:white;
  for(let i=0;i<7;i++){const yy=y+h*(.12+i*.12),side=i%2?1:-1;stroke([[x,yy],[x+side*r*.22/w,yy+.035]],.012,opposite,.065);}
 }
 for(const [x,y,h] of [[.09,.12,.72],[.19,.12,1.04],[.32,.08,1.18],[.40,.09,.72],[.49,.08,.52],[.82,.08,1.58],[.93,.08,.87]]){
  const col=x>.77?white:ink;cactus(x,y,h+.04,col);
 }
 // Small angular marks retain the graphic rhythm without inventing a legible signature.
 for(const [x,y,k] of [[.81,2.34,1],[.90,2.72,.72],[.92,1.97,.7]])stroke([[x,y],[x-.035*k,y+.18*k],[x+.008*k,y+.13*k],[x+.046*k,y+.27*k],[x+.033*k,y+.04*k],[x+.083*k,y-.09*k],[x+.021*k,y-.04*k],[x-.012*k,y-.23*k],[x,y]],.027,x>.8&&y<2?white:ink);
}
function terrace(g,e){
 const p=e.pts,w=Math.hypot(p[3][0]-p[0][0],p[3][1]-p[0][1]),d=Math.hypot(p[1][0]-p[0][0],p[1][1]-p[0][1]);
 const t=frame(g,p[0][0],p[0][1],Math.atan2(p[3][1]-p[0][1],p[3][0]-p[0][0])),eave=2.98,ridge=4.92,white=[.85,.86,.80],roof=[.27,.25,.21];
 t.box(w/2,.03,-d/2,w,eave-.03,d,white,1);
 t.tri([0,eave,.002],[w,eave,.002],[w/2,ridge,.002],white,1);t.tri([w,eave,-d-.002],[0,eave,-d-.002],[w/2,ridge,-d-.002],white,1);
 for(const side of [0,1]){
  const edge=side?w+.22:-.22;t.q([edge,eave,-d-.22],[edge,eave,.22],[w/2,ridge,.22],[w/2,ridge,-d-.22],roof,14);
 }
 for(const v of [.19,-d-.19])for(const side of [0,1])t.beam([side?w+.19:-.19,eave,v],[w/2,ridge+.035,v],.065,[.39,.32,.24],12,4);
 for(let i=0;i<=30;i++){
  const u=i*w/30,y=eave+(1-Math.abs(u-w/2)/(w/2))*(ridge-eave)-.12;
  t.box(u,y,-.01,.11,.13,.11,[.57,.48,.34],12);t.oval(u,y-.09,.065,.025,.033,.025,[.91,.84,.64],7);
 }
 for(const u of [.03,w-.03])t.box(u,.03,-.025,.10,eave,.10,[.20,.22,.18],12);
 mural(t,w);
 // Only the shallow arched service hatch visible in the supplied image is added.
 t.box(w*.13,.04,.12,.71,1.06,.025,[.27,.25,.15],12);
 t.tri([w*.13-.355,1.10,.137],[w*.13+.355,1.10,.137],[w*.13,1.31,.137],[.27,.25,.15],12);
 for(const [x,z] of umbrellas)umbrella(g,x,z);
 for(const p of planters.concat(facadePlanters))planter(g,...p);for(const p of pots)pot(g,...p);
}
const glyphs={'Т':[[0,1,1,1],[.5,1,.5,0]],'И':[[0,0,0,1],[0,0,1,1],[1,1,1,0]],'Р':[[0,0,0,1],[0,1,1,1],[1,1,1,.5],[1,.5,0,.5]],'П':[[0,0,0,1],[0,1,1,1],[1,1,1,0]],'О':[[0,0,0,1],[0,1,1,1],[1,1,1,0],[1,0,0,0]],'К':[[0,0,0,1],[0,.5,1,1],[0,.5,1,0]],'Н':[[0,0,0,1],[1,0,1,1],[0,.5,1,.5]]};
function letters(t,word,y,v,h,bulbs=false){const step=h*.84,left=-(word.length-1)*step/2-h*.29;for(let i=0;i<word.length;i++)for(const [a,b,c,d] of glyphs[word[i]]||[]){const u=left+i*step;t.beam([u+a*h*.58,y+b*h,v],[u+c*h*.58,y+d*h,v],h*.055,bulbs?C.red:C.white,7,4);if(bulbs){const n=Math.ceil(Math.hypot((a-c)*.58,b-d)*h/.12);for(let k=0;k<=n;k++){const f=k/n;const bu=u+(a+(c-a)*f)*h*.58,by=y+(b+(d-b)*f)*h;for(let j=0;j<8;j++){const a=j*Math.PI/4,b=(j+1)*Math.PI/4;t.tri([bu,by,v+.06],[bu+Math.cos(a)*.035,by+Math.sin(a)*.035,v+.06],[bu+Math.cos(b)*.035,by+Math.sin(b)*.035,v+.06],[1,.90,.56]);}}}}}
function target(t,u,y,v,r){for(let ring=0;ring<5;ring++){const rr=r*(1-ring*.20),next=Math.max(0,rr-r*.20),col=ring%2?C.white:C.red;for(let i=0;i<24;i++){const a=i*Math.PI/12,b=(i+1)*Math.PI/12,at=(a,r)=>[u+Math.cos(a)*r,y+Math.sin(a)*r,v+ring*.002];t.q(at(a,rr),at(b,rr),at(b,next),at(a,next),col,7);}}}
function shootingGallery(g){const t=frame(g,gallery.x,gallery.z,Math.PI/2),w=gallery.w,d=gallery.d;
 t.box(0,.02,-d/2,w,2.7,.16,C.wood,12);for(const u of [-w/2,w/2])t.box(u,.02,0,.15,2.7,d,C.wood,12);
 t.box(0,.03,d/2,w,.90,.15,C.wood,12);t.box(0,.92,d/2,w+.1,.12,.65,[.30,.22,.14],12);t.box(0,2.45,d/2,w+.3,.76,.22,C.wood,12);t.box(0,3.21,0,w+.45,.16,d+.55,[.23,.21,.18],14);
 for(const u of [-2.87,2.87])t.box(u,.96,d/2,.13,1.50,.13,C.wood,12);
 t.box(0,.99,-1.77,5.70,1.40,.045,[.08,.11,.10]);for(let i=0;i<6;i++){const u=-2.25+i*.90;t.oval(u,1.4+(i%2)*.35,-1.71,.17,.17,.06,[.74,.70,.48],7);t.beam([u,.98,-1.71],[u,1.4+(i%2)*.35,-1.71],.02,C.dark);}
 letters(t,'ТИР',2.57,2.03,.49,true);
 // The large painted target is on the south return, readable from the junction.
 t.box(3.09,.13,0,.04,2.25,3.70,[.27,.40,.39],1);const side=frame(g,54.3,-259.62,0);target(side,0,1.28,0,.97);
 // Side-facing mural uses the same opaque vector rings as the facade targets.
 const front=frame(g,52.30,-262.8,Math.PI/2);target(front,0,.46,.014,.31);
}
function railing(t,a,b,height=.82){const len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(len/.60);for(let i=0;i<=n;i++){const f=i/n,u=a[0]+(b[0]-a[0])*f,v=a[1]+(b[1]-a[1])*f;t.beam([u,.12,v],[u,height,v],.022,C.blue,2,5);}for(const y of [.25,height])t.beam([a[0],y,a[1]],[b[0],y,b[1]],.035,C.blue,2,6);}
function spherePod(t,u,v,col){t.box(u,.16,v,.92,.32,.92,col);t.oval(u,.55,v,.55,.30,.55,[.66,.72,.70],3);t.oval(u,1.14,v,.66,.68,.66,col,3);
 for(let k=0;k<3;k++)for(let i=0;i<16;i++){const a=i*Math.PI/8,b=(i+1)*Math.PI/8,phi=k*Math.PI/3,p=a=>[u+Math.cos(a)*.67*Math.cos(phi),1.14+Math.sin(a)*.69,v+Math.cos(a)*.67*Math.sin(phi)];t.beam(p(a),p(b),.018,C.white,2,4);}t.box(u,.79,v+.66,.32,.24,.05,[.15,.20,.22]);}
function playground(g){const t=frame(g,play.x,play.z,Math.PI/2),w=play.w,d=play.d;
 t.box(0,.03,0,w,.15,d,[.28,.34,.37],1);t.box(0,.18,-1.4,w,2.28,.14,[.23,.29,.46]);
 for(const u of [-4.4,0,4.4]){t.box(u,.18,-1.35,.12,2.34,.12,C.red);t.box(u,.18,2.8,.12,2.34,.12,C.blue);}
 for(let i=0;i<6;i++){const u=-3.75+i*1.5;t.box(u,2.52,.68,1.5,.15,4.9,i%2?C.yellow:C.red);t.box(u,2.17,-1.30,.65,.30,.07,i%2?C.blue:C.red);}
 // Open blue railings leave a gate facing the main avenue.
 railing(t,[-4.5,-3.1],[4.5,-3.1]);railing(t,[-4.5,-3.1],[-4.5,3.1]);railing(t,[4.5,-3.1],[4.5,3.1]);railing(t,[-4.5,3.1],[-.75,3.1]);railing(t,[.75,3.1],[4.5,3.1]);
 for(const u of [-2.8,2.8])spherePod(t,u,1.16,u<0?[.60,.43,.68]:[.26,.62,.64]);
 for(const side of [-1,1]){t.box(side*.80,.02,3.52,.08,.70,.96,C.blue,2);t.beam([side*.80,.70,3.05],[side*.80,.59,4.02],.033,C.blue,2);}
 t.box(0,.02,3.82,1.48,.08,.55,[.48,.49,.43],1);t.box(0,.10,3.39,1.48,.08,.40,[.48,.49,.43],1);
 const counter=frame(g,56.6,-224.5,Math.PI/2);counter.box(0,.05,0,1.7,.98,1.0,C.white,1);counter.box(0,1.03,0,1.8,.08,1.1,C.blue);counter.box(0,.39,.52,.90,.30,.035,C.dark);
 const pop=frame(g,58.6,-219.5,Math.PI/2);pop.box(0,.04,0,2.6,2.5,1.7,C.dark,12);pop.box(0,1.07,.87,2.15,1.03,.05,[.25,.30,.27],3);pop.box(0,1.02,.98,2.40,.10,.34,C.white);pop.box(0,2.12,.87,2.7,.48,.10,C.dark);pop.box(0,2.55,0,2.9,.15,2.0,C.red);letters(pop,'ПОПКОРН',2.25,.94,.22);
}
function rockWall(g,a,b){const length=Math.hypot(b[0]-a[0],b[1]-a[1]),t=frame(g,a[0],a[1],Math.atan2(b[1]-a[1],b[0]-a[0]));t.box(length/2,.02,0,length,1.87,.60,[.31,.33,.29],1);
 for(let row=0;row<5;row++)for(let u=-.30+(row%2)*.35;u<length;u+=.73){const l=Math.max(.02,u),r=Math.min(length-.02,u+.68);if(r<=l)continue;const y=.08+row*.37,top=y+.29+.07*Math.sin(u*9+row),shade=.82+.22*(.5+.5*Math.sin(u*17+row*9)),col=[.57,.57,.50].map(v=>v*shade);for(const side of [-1,1]){const v=side*.335;const points=[[l+.06,y+.04,v],[r-.04,y,v],[r,top-.07,v+side*.04],[(l+r)/2+.08,top+.04,v+side*.06],[l,top-.025,v+side*.03]];for(let k=1;k<points.length-1;k++)t.tri(points[0],points[k],points[k+1],col,1);}if(row===4)t.box((l+r)/2,1.88,0,r-l,.16+Math.sin(u*13)*.06,.69,col,1);}
}
function junction(g){const t=frame(g);for(let i=1;i<wall.length;i++)rockWall(g,wall[i-1],wall[i]);
 // A low weathered shed is seen above the stone wall; no invented entrance on the path.
 t.box(26,.02,-224,18,2.9,4.5,[.31,.34,.29],12);t.q([16.8,2.94,-226.5],[35.2,2.94,-226.5],[35.2,4.05,-224],[16.8,4.05,-224],[.31,.31,.27],14);t.q([16.8,4.05,-224],[35.2,4.05,-224],[35.2,2.94,-221.5],[16.8,2.94,-221.5],[.25,.28,.25],14);
 for(const x of [17,35]){t.tri([x,2.9,-226.25],[x,4.05,-224],[x,2.9,-221.75],[.30,.33,.29],12);}
 for(let i=0;i<hedges.length;i++){const [x,z]=hedges[i];t.oval(x,1.1,z,.88,1.10,.72,i%2?C.leaf:[.14,.30,.15]);t.oval(x-.11,1.61,z,.58,.53,.57,C.leaf);}
 // Low curbs follow the outside path edges, never crossing the intersection.
 for(const [path,half] of [[westPath,1.82],[eastPath,alleyHalfWidth+.07]])for(let i=2;i<path.length;i++){const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);for(const sign of [-1,1]){const nx=-dz/len*half*sign,nz=dx/len*half*sign;t.beam([a[0]+nx,.10,a[1]+nz],[b[0]+nx,.10,b[1]+nz],.075,[.64,.64,.56],1,4);}}
}
function rect(x,z,cx,cz,w,d){return Math.abs(x-cx)<w/2&&Math.abs(z-cz)<d/2;}
function solid(x,z){
 if(rect(x,z,gallery.x,gallery.z,gallery.d+.12,gallery.w+.12)||rect(x,z,26,-224,18.2,4.7)||distance(wall,x,z)<.43)return true;
 if(planters.concat(facadePlanters).some(p=>{const a=p[4]||0,c=Math.cos(a),s=Math.sin(a),dx=x-p[0],dz=z-p[1];return Math.abs(c*dx+s*dz)<p[2]/2+.06&&Math.abs(-s*dx+c*dz)<p[3]/2+.08;})||pots.some(p=>Math.hypot(x-p[0],z-p[1])<.42)||umbrellas.some(p=>rect(x,z,p[0],p[1],1.95,2.4)))return true;
 if(hedges.some(p=>Math.hypot((x-p[0])/.96,(z-p[1])/.80)<1))return true;
 const u=z-play.z,v=play.x-x;
 if(Math.abs(u)<4.65&&Math.abs(v)<3.28&&(Math.abs(u)>4.32||v<-2.9||v>2.9&&Math.abs(u)>.88||v<-1.20&&v>-1.60))return true;
 if([-2.8,2.8].some(a=>Math.hypot(u-a,v-1.16)<.67)||rect(x,z,56.6,-224.5,1.2,1.9)||rect(x,z,58.6,-219.5,1.9,2.8))return true;
 return false;
}
function clearsTree(x,z){return x>-2&&x<121&&z>-279&&z<-210&&((inside(terraceArea,x,z)||rect(x,z,67,-261,34,29))||distance(westPath,x,z)<2.6||distance(eastPath,x,z)<3.0||distance(memorialApproach,x,z)<1.8||distance(avenue,x,z)<4.9||rect(x,z,play.x,play.z,9,12)||rect(x,z,26,-231.5,29,20)||rect(x,z,58.6,-219.5,4,4));}
function applyGround(cats,park){const retired=[park.rides[45].pts,park.rides[46].pts],oldPavilion=park.buildings[68].pts,pavilion=pavilionFootprint(oldPavilion);
 for(let iz=Math.max(0,Math.floor((-279-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-187-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((-2-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((120-park.x0)/park.mpp));ix++){
  const index=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,old=cats[index]&31;
  if(old===12&&retired.some(p=>inside(p,x,z)))cats[index]=65;
  if(inside(oldPavilion,x,z))cats[index]=65;
  if(x>54&&distance(retiredEastPath,x,z)<3.0&&![4,5,12,13].includes(old))cats[index]=65;
  if(inside(pavilion,x,z))cats[index]=69;
  if(inside(terraceArea,x,z)&&!inside(pavilion,x,z)&&old!==5)cats[index]=66;
  if(rect(x,z,play.x,play.z,6.5,9.3))cats[index]=66;
  if(distance(westPath,x,z)<1.7||distance(eastPath,x,z)<alleyHalfWidth)cats[index]=67;
  if(distance(memorialApproach,x,z)<1.35&&distance(eastPath,x,z)>alleyHalfWidth&&![4,5].includes(old))cats[index]=66;
  if(z>-258&&z<-211&&distance(avenue,x,z)<4.5&&![4,5,12,13].includes(cats[index]&31))cats[index]=67;
  if(solid(x,z))cats[index]=77;
 }
}
const api={avenue,westPath,eastPath,alleyHalfWidth,retiredEastPath,memorialApproach,terraceArea,pavilionOffset,pavilionFootprint,pavilionFront,facadePlanters,extraTrees,gallery,play,wall,trees,umbrellas,planters,pots,hedges,inside,distance,solid,clearsTree,applyGround,terrace,shootingGallery,playground,junction};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkAvenueJunction=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-safari-avenue.js ===
// Five panorama views of the food stalls and Safari entrance farther down the avenue.
(function(root){
'use strict';
const J=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const C={dark:[.12,.15,.14],wood:[.45,.27,.15],white:[.90,.88,.80],green:[.16,.31,.20],blue:[.12,.24,.43],stone:[.56,.54,.48],red:[.73,.18,.13],yellow:[.92,.65,.20]};
const avenue=[[54,-215],[59,-193.5],[64.5,-165],[67,-152]];
const approach=[[53.9,-197.5],[44,-194.5],[35.5,-192.2],[32,-193.5]];
const gate={x:35.5,z:-192.2,width:4.8,clearance:3.1};
const hotdog={x:65.7,z:-203.2,w:3.8,d:2.6},meal={x:67.4,z:-197.9,w:5.0,d:2.8};
const fresh={x:77.1,z:-192.3,w:3.8,d:2.7},coffee={x:75.8,z:-180.3,w:3.6,d:3.0};
const gurman={x:68.5,z:-182.7,w:5.6,d:3.6},picnic={x:77.4,z:-168.5,w:3.6,d:2.6};
const forecourt=[[63.6,-195],[81.8,-195],[82.6,-180],[71.5,-176.6],[65.4,-178.5],[64.8,-185.8]];
const rearWalk=[[79.7,-189.6],[83.0,-189.6],[84,-180],[80,-173],[77,-169]];
const courtFence=[[0,-161.52],[39.05,-168.54],[43.3,-145.2],[50.54,-105.5]];
const courtGate={x:41.46,z:-155.3,width:2.8};
const shade={x:65,z:-211.8,w:6.8,d:4.4};
const ticket={x:33.0,z:-199.6,w:4.9,d:3.7};
const wall=[[41,-234],[34.1,-216],[35.6,-203]];
const southWall=[[36,-188.6],[37.5,-182.5]];
const fenceAxis=[[32.94,-226.82],[36.46,-193.21],[39.05,-168.54]];
const bench=[52.2,-188.5],bin=[52.4,-186.7],trees=[[43.3,-204.9,18,5.8],[47.3,-180.5,19,6],[83.6,-199,19,6]];
const innerHedge=[[26.5,-195],[26.5,-192],[26.5,-189],[26.5,-186]];
const pots=[[71.2,-195.0],[81.8,-182.2],[74.0,-166.2]],covered=[[56.9,-178.5],[57.25,-176.8]];
const coveredArea=[[56.05,-179.6],[57.7,-179.7],[58.05,-177.5],[57.8,-175.7],[56.4,-175.7],[56,-177.3]];
function onCourtGate(x,z){return Math.abs(z-courtGate.z)<courtGate.width/2&&Math.abs(x-courtGate.x)<.9;}
function fenceRuns(){const out=[];for(let i=1;i<courtFence.length;i++){
 const a=courtFence[i-1],b=courtFence[i],lo=courtGate.z-courtGate.width/2,hi=courtGate.z+courtGate.width/2;
 if(a[1]<lo&&b[1]>hi){const at=z=>[a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]),z];out.push([a,at(lo)],[at(hi),b]);}else out.push([a,b]);
}return out;}
function frame(g,x=0,z=0,a=0){const c=Math.cos(a),s=Math.sin(a),at=(u,y,v)=>[x+c*u-s*v,y,z+s*u+c*v];
 const q=(a,b,c,d,col,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat);
 function box(u,y,v,w,h,d,col,mat=7){const p=[[u-w/2,y,v-d/2],[u+w/2,y,v-d/2],[u+w/2,y,v+d/2],[u-w/2,y,v+d/2]];for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];q(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}q([u-w/2,y+h,v-d/2],[u-w/2,y+h,v+d/2],[u+w/2,y+h,v+d/2],[u+w/2,y+h,v-d/2],col,mat);}
 function oval(u,y,v,rx,ry,rz,col,mat=7){const p=(i,j)=>{const a=i*Math.PI/4,b=-Math.PI/2+j*Math.PI/3;return [u+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(b)*ry,v+Math.sin(a)*Math.cos(b)*rz];};for(let j=0;j<3;j++)for(let i=0;i<8;i++)q(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),col,mat);}
 return {at,q,box,oval,tri:(a,b,c,col,mat=7)=>g.tri(at(...a),at(...b),at(...c),col,mat),beam:(a,b,r,col=C.dark,mat=7,n=6)=>g.beam(at(...a),at(...b),r,col,mat,n)};
}
// Stroke lettering stays solid and follows the same lighting as the other landmarks.
const glyphs={
 'З':[[0,1,.8,1],[.8,1,1,.8],[1,.8,.8,.55],[.8,.55,.3,.55],[.8,.55,1,.3],[1,.3,.8,0],[.8,0,0,0]],'Ь':[[0,1,0,0],[0,0,.8,0],[.8,0,1,.2],[1,.2,1,.4],[1,.4,.8,.55],[.8,.55,0,.55]],
 'А':[[0,0,.5,1],[.5,1,1,0],[.2,.4,.8,.4]],'Б':[[0,0,0,1],[0,1,1,1],[0,.55,.8,.55],[.8,.55,1,.4],[1,.4,1,.15],[1,.15,.8,0],[.8,0,0,0]],
 'В':[[0,0,0,1],[0,1,.8,1],[.8,1,1,.8],[1,.8,.8,.55],[.8,.55,0,.55],[.8,.55,1,.35],[1,.35,1,.15],[1,.15,.8,0],[.8,0,0,0]],
 'Г':[[0,0,0,1],[0,1,1,1]],'Д':[[.1,.15,.35,1],[.35,1,.9,1],[.9,1,.9,.15],[0,.15,1,.15],[0,.15,0,0],[1,.15,1,0]],
 'Е':[[0,0,0,1],[0,1,1,1],[0,.5,.8,.5],[0,0,1,0]],'И':[[0,0,0,1],[0,0,1,1],[1,1,1,0]],'К':[[0,0,0,1],[0,.5,1,1],[0,.5,1,0]],
 'Н':[[0,0,0,1],[1,0,1,1],[0,.5,1,.5]],'О':[[.2,0,0,.2],[0,.2,0,.8],[0,.8,.2,1],[.2,1,.8,1],[.8,1,1,.8],[1,.8,1,.2],[1,.2,.8,0],[.8,0,.2,0]],
 'П':[[0,0,0,1],[0,1,1,1],[1,1,1,0]],'Р':[[0,0,0,1],[0,1,.8,1],[.8,1,1,.8],[1,.8,1,.65],[1,.65,.8,.5],[.8,.5,0,.5]],
 'С':[[1,.9,.8,1],[.8,1,.2,1],[.2,1,0,.8],[0,.8,0,.2],[0,.2,.2,0],[.2,0,.8,0],[.8,0,1,.1]],'Т':[[0,1,1,1],[.5,1,.5,0]],
 'Ф':[[.5,0,.5,1],[.5,.2,0,.3],[0,.3,0,.8],[0,.8,1,.8],[1,.8,1,.3],[1,.3,.5,.2]],'Х':[[0,0,1,1],[0,1,1,0]],
 'Ъ':[[0,1,.35,1],[.35,1,.35,0],[.35,.5,.85,.5],[.85,.5,1,.35],[1,.35,1,.15],[1,.15,.85,0],[.85,0,.35,0]],
 'Я':[[1,0,1,1],[1,1,.2,1],[.2,1,0,.8],[0,.8,0,.65],[0,.65,.2,.5],[.2,.5,1,.5],[.7,.5,0,0]],
 'У':[[0,1,.5,.5],[1,1,.5,.5],[.5,.5,.15,0]],'М':[[0,0,0,1],[0,1,.5,.4],[.5,.4,1,1],[1,1,1,0]],
 'Ш':[[0,1,0,0],[0,0,1,0],[.5,0,.5,1],[1,0,1,1]],'•':[[.45,.5,.55,.5]],
 'Л':[[0,0,.35,1],[.35,1,1,1],[1,1,1,0]],'Ы':[[0,1,0,0],[0,0,.55,0],[.55,0,.65,.2],[.65,.2,.55,.5],[.55,.5,0,.5],[1,0,1,1]],
 'Ж':[[.5,0,.5,1],[0,0,.5,.5],[.5,.5,0,1],[1,0,.5,.5],[.5,.5,1,1]],
 '-':[[.1,.5,.9,.5]],'&':[[1,0,0,.8],[0,.8,.2,1],[.2,1,.6,1],[.6,1,.7,.8],[.7,.8,0,.2],[0,.2,.2,0],[.2,0,.6,0],[.6,0,1,.55]]
};
for(const [latin,cyrillic] of [['C','С'],['O','О'],['E','Е'],['A','А'],['R','Р'],['T','Т']])glyphs[latin]=glyphs[cyrillic];glyphs.F=[[0,0,0,1],[0,1,1,1],[0,.5,.8,.5]];glyphs.I=[[.5,0,.5,1],[.2,0,.8,0],[.2,1,.8,1]];
function label(t,word,y,v,width,h=.4,col=C.white){if(!api.signsEnabled)return;h=Math.min(h,width/(word.length*.72));const step=h*.72,left=-(word.length-1)*step/2-h*.27;for(let i=0;i<word.length;i++)for(const [a,b,c,d] of glyphs[word[i]]||[])t.beam([left+i*step+a*h*.54,y+b*h,v],[left+i*step+c*h*.54,y+d*h,v],h*.043,col,7,4);}
function disc(t,u,y,v,r,col,n=12){for(let i=0;i<n;i++){const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n;t.tri([u,y,v],[u+Math.cos(a)*r,y+Math.sin(a)*r,v],[u+Math.cos(b)*r,y+Math.sin(b)*r,v],col);}}
function hotdogPicture(t,u,y,v,scale=1){t.oval(u,y,v,.42*scale,.17*scale,.025,[.75,.44,.19]);t.oval(u,y+.015,v+.028,.35*scale,.085*scale,.02,[.65,.21,.12]);for(let i=0;i<5;i++){const x=u-.25*scale+i*.12*scale;t.beam([x,y-.025*scale,v+.055],[x+.065*scale,y+.06*scale,v+.055],.018*scale,C.yellow,7,4);}}
function menu(t,u,y,v,w,h,seed=0){t.box(u,y,v,w,h,.035,[.78,.75,.61]);t.box(u,y+h-.16,v+.025,w,.16,.022,[.52,.17,.12]);for(let j=0;j<3;j++){const yy=y+.18+j*(h-.32)/3;disc(t,u-w*.25,yy+.12,v+.03,.12,C.white);hotdogPicture(t,u-w*.25,yy+.12,v+.04,.25);for(let k=0;k<2;k++)t.box(u+w*.13,yy+.05+k*.09,v+.04,w*.35-(seed+j+k)%3*.025,.016,.015,[.23,.25,.21]);}}
function stallBody(g,s,wood=false){const t=frame(g,s.x,s.z,Math.PI/2),face=s.d/2;
 t.box(0,.03,0,s.w,2.85,s.d,wood?C.wood:[.10,.14,.12],wood?12:2);t.box(0,2.89,0,s.w+.25,.15,s.d+.30,[.14,.16,.15],14);
 t.box(0,1.04,face+.035,s.w-.35,1.10,.065,[.07,.11,.10]);t.box(0,.99,face+.20,s.w-.25,.11,.49,[.31,.28,.21],12);
 t.box(0,2.18,face+.07,s.w+.12,.77,.14,wood?[.19,.17,.14]:[.09,.12,.10],12);
 for(const u of [-s.w/2+.09,s.w/2-.09])t.box(u,.05,face+.08,.10,2.15,.13,wood?[.61,.35,.17]:[.24,.28,.23],12);
 return {t,face:face+.155};
}
function flowerPot(g,x,z){const t=frame(g,x,z);t.box(0,.03,0,.58,.58,.58,C.wood,12);t.oval(0,.91,0,.43,.40,.43,[.23,.40,.19],16);for(let i=0;i<5;i++)t.oval(Math.cos(i*2.4)*.25,1.15,Math.sin(i*2.4)*.25,.10,.07,.10,i%2?C.white:[.75,.42,.48]);}
function burgerPicture(t,u,y,v,s=1){t.oval(u,y+.12*s,v,.39*s,.17*s,.025,[.79,.49,.22]);t.box(u,y-.03*s,v+.03,.75*s,.055*s,.03,[.27,.40,.16]);t.box(u,y-.11*s,v+.035,.70*s,.08*s,.035,[.34,.16,.08]);t.oval(u,y-.20*s,v,.37*s,.08*s,.025,[.77,.42,.16]);}
function courtStalls(g){
 const f=stallBody(g,fresh);label(f.t,'ФРЕШ • ХОТ-ДОГ',2.38,f.face+.015,3.58,.31);menu(f.t,-1.06,1.13,f.face-.04,1.15,.91);hotdogPicture(f.t,.66,.54,f.face-.025,1.15);
 for(let i=0;i<4;i++){f.t.box(-.38+i*.22,1.15,f.face-.02,.10,.39,.10,[.58,.63,.47]);f.t.box(-.38+i*.22,1.54,f.face-.02,.075,.07,.075,C.white);}
 const c=stallBody(g,coffee);disc(c.t,0,.51,c.face,.29,[.77,.78,.69]);label(c.t,'COFFEE',2.39,c.face+.025,2.82,.35);c.t.box(-.25,3.05,-.2,1.15,.57,.85,[.67,.69,.64],2);
 const finalE={beam:(a,b,...args)=>c.t.beam([a[0]+.63,a[1],a[2]],[b[0]+.63,b[1],b[2]],...args)};label(finalE,'E',2.39,c.face+.030,.45,.35,[.72,.14,.12]);
 for(let i=0;i<5;i++)c.t.box(-.65+i*.18,3.17,.235,.04,.24,.025,[.38,.43,.39],2);c.t.box(1.1,3.05,.15,.60,.25,.60,C.red);
 const k=stallBody(g,gurman,true);label(k.t,'ГУРМАН',2.38,k.face+.02,3.30,.46);burgerPicture(k.t,2.08,2.55,k.face+.03,.63);menu(k.t,-1.93,1.13,k.face-.04,1.20,.95,1);
 k.t.box(1.75,.18,k.face-.05,1.05,1.91,.10,[.28,.39,.37],3);for(let i=0;i<3;i++){k.t.box(1.75,.39+i*.48,k.face+.02,.91,.035,.06,[.69,.72,.64]);for(let j=0;j<4;j++)k.t.box(1.43+j*.21,.43+i*.48,k.face+.04,.10,.28,.06,j%2?[.56,.22,.13]:[.27,.46,.37]);}
 k.t.box(.5,3.05,-.15,1.28,.53,.92,[.66,.68,.61],2);for(let i=0;i<5;i++)k.t.box(.06+i*.21,3.17,.32,.05,.23,.03,[.40,.44,.39],2);
 // Horizontal wood boards and upright corner strips match the photograph's warm cabin.
 for(let j=0;j<7;j++)k.t.box(0,.15+j*.12,k.face-.01,5.27,.025,.025,[.30,.20,.12],12);
}
function foodStalls(g){
 const h=stallBody(g,hotdog);label(h.t,'ХОТ-ДОГИ&',2.35,h.face+.015,3.25,.44);menu(h.t,-.38,1.14,h.face-.04,2.6,.88);label(h.t,'COFFEE',.35,h.face-.02,1.05,.23);hotdogPicture(h.t,-1.05,.43,h.face-.02,.73);
 h.t.oval(1.05,.44,h.face-.02,.11,.36,.025,[.79,.50,.25]);for(let i=0;i<4;i++)h.t.beam([.98,.20+i*.13,h.face+.01],[1.12,.28+i*.13,h.face+.01],.016,C.white,7,4);
 const m=stallBody(g,meal,true);label(m.t,'ОСТРОВ ОБЪЕДЕНИЯ',2.36,m.face+.015,4.65,.43);menu(m.t,-1.12,1.13,m.face-.04,1.92,.94);menu(m.t,.45,1.13,m.face-.04,.99,.94,1);
 for(const u of [-2.36,2.36])for(let i=0;i<7;i++)disc(m.t,u,.43+i*.27,m.face+.01,.043,[1,.84,.46],6);
 // The south-facing side menu is visible from the open forecourt.
 const side=frame(g,meal.x,meal.z+meal.w/2+.045);side.box(0,.34,0,2.65,2.29,.05,[.87,.79,.57]);
 burgerPicture(side,-.68,2.12,.04,.76);hotdogPicture(side,.58,1.30,.04,.95);side.box(.60,1.83,.04,.31,.52,.025,[.73,.35,.29]);side.beam([.62,2.29,.07],[.70,2.62,.07],.018,C.white,7,4);
 for(let j=0;j<4;j++)side.box(-.60,.67+j*.14,.04,.85,.026,.02,[.36,.34,.24]);side.box(0,.04,.23,2.70,.28,.47,C.wood,12);
 m.t.box(0,3.05,-.35,2.1,.36,1.1,[.55,.58,.54],2);m.t.beam([0,3.35,-.35],[1.15,3.35,-.35],.23,[.61,.63,.57],2,10);
 api.courtStalls(g);
 api.picnicStall(g);
 const s=frame(g,shade.x,shade.z,Math.PI/2);s.box(0,2.40,0,shade.w+.3,.10,shade.d+.4,[.28,.36,.21],17);
 for(const u of [-shade.w/2,shade.w/2])for(const v of [-shade.d/2,shade.d/2])s.beam([u,.04,v],[u,2.47,v],.035,[.47,.52,.43],2,6);
 s.box(0,.05,-1.9,shade.w,2.20,.08,C.blue,17);for(const u of [-2.25,2.25])s.box(u,.05,1.7,2.15,2.15,.055,[.10,.18,.32],17);for(let i=0;i<12;i++)s.box(-3+i*.53,.06,1.74,.025,2.10,.025,[.15,.22,.35],17);
 for(const p of pots)flowerPot(g,...p);
}
function picnicStall(g){const p=stallBody(g,picnic,true),t=p.t,v=p.face;
 t.box(0,.08,v-.025,3.39,.91,.07,[.72,.48,.17],12);
 for(let i=0;i<5;i++)disc(t,-1.28+i*.64,.42+(i%2)*.17,v+.018,.055,[.50,.31,.12],8);
 t.box(0,1.04,v-.035,3.23,1.07,.04,[.13,.22,.21],3);
 for(const u of [-1.54,-.52,.52,1.54])t.box(u,1.02,v+.01,.055,1.11,.065,[.26,.20,.14],12);
 t.box(0,2.13,v+.10,3.65,.10,.40,[.36,.18,.11],14);
 t.box(0,2.93,v-.05,1.65,.46,.08,[.89,.87,.77],7);label(t,'ПИКНИК',3.02,v+.003,1.53,.24,[.29,.24,.31]);
 t.oval(0,3.48,v-.04,.24,.24,.04,[.87,.84,.76],7);t.oval(0,3.52,v+.01,.15,.15,.035,[.57,.39,.29],7);
 t.beam([-.23,3.30,v+.015],[.23,3.30,v+.015],.055,[.48,.28,.29],7,6);
}
function boulder(t,u,y,v,rx,ry,rz,seed){const n=7,point=(i,j)=>{const a=i*Math.PI*2/n,level=[-.78,0,.78][j],r=j===1?1:.57,noise=1+.10*Math.sin(i*13+seed*7+j);return [u+Math.cos(a)*rx*r*noise,y+level*ry,v+Math.sin(a)*rz*r*noise];};for(let j=0;j<2;j++)for(let i=0;i<n;i++){const shade=.83+.16*(.5+.5*Math.sin(seed*7+i*2+j)),col=C.stone.map(v=>v*shade);t.q(point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1),col,1);}for(let i=1;i<n-1;i++){t.tri(point(0,2),point(i,2),point(i+1,2),[.64,.61,.53],1);t.tri(point(0,0),point(i+1,0),point(i,0),C.stone,1);}}
function rockSection(g,a,b){const len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0]));t.box(len/2,.03,0,len,2.05,.68,[.25,.29,.24],1);
 for(let row=0;row<4;row++)for(let i=0,u=.35-(row%2)*.40;u<len;u+=.89,i++){const left=Math.max(.01,u-.40),right=Math.min(len-.01,u+.42);if(right<=left)continue;const y=.07+row*.49,top=y+.42+.055*Math.sin(i*7+row*3),color=[.56,.53,.46].map(v=>v*(.84+.20*(.5+.5*Math.sin(i*17+row))));
  for(const sign of [-1,1]){const v=sign*.37,p=[[left,y+.09,v],[right-.08,y,v],[right,top-.09,v+sign*.07],[(left+right)/2+.10,top,v+sign*.10],[left+.04,top-.06,v+sign*.03]];for(let k=1;k<p.length-1;k++)t.tri(p[0],p[k],p[k+1],color,1);}
 }
}
function safariGate(g){const t=frame(g,gate.x,gate.z,-Math.PI/2);
 for(let i=1;i<wall.length;i++)rockSection(g,wall[i-1],wall[i]);rockSection(g,...southWall);
 // Faceted boulders reproduce the irregular shaded portal without guessing an animal species.
 for(const side of [-1,1]){t.box(side*3.10,.02,0,1.35,3.15,1.8,[.28,.30,.25],1);for(let j=0;j<5;j++)for(let k=0;k<2;k++)boulder(t,side*(2.86+k*.48),.34+j*.57,.52-k*.70,.52,.40,.69,j*4+k+side*12);}
 for(let i=0;i<9;i++){const u=-3.3+i*.82;boulder(t,u,3.53+.20*Math.cos(u*.80),.16,.68,.50,.98,30+i);}
 for(let i=0;i<6;i++)boulder(t,-2.7+i*1.05,4.00+.20*Math.sin(i*2.1),-.36,.65,.34,.80,60+i);
 const o=frame(g,ticket.x,ticket.z,-Math.PI/2);o.box(0,.03,0,ticket.w,2.77,ticket.d,[.39,.40,.33],1);o.box(0,2.82,0,ticket.w+.35,.14,ticket.d+.45,[.40,.46,.46],14);
 o.box(0,1.00,1.88,2.35,1.05,.06,[.09,.14,.12]);o.box(0,.93,2.02,2.58,.10,.45,[.68,.67,.54]);for(const u of [-1.24,1.24])o.box(u,.95,1.93,.07,1.21,.12,C.wood,12);o.box(0,2.12,1.93,2.55,.07,.12,C.wood,12);label(o,'КАССА',2.35,1.94,2.5,.25);
 rockSection(g,[35.6,-197.1],[35.6,-195.5]);
 // A low pitched roof continues the enclosure silhouette behind its street wall.
 const foliage=frame(g);for(let i=0;i<innerHedge.length;i++){const [x,z]=innerHedge[i];foliage.box(x,.02,z,2.0,2.30,3.0,i%2?[.10,.23,.13]:[.13,.28,.14],16);foliage.oval(x,2.33,z,1.10,.91,1.65,[.12,.26,.14],16);}
 const r=frame(g,30.5,-211.5);r.box(0,.03,0,5.2,2.50,17,[.32,.35,.30],12);r.q([-2.9,2.55,-8.8],[0,3.30,-8.8],[0,3.30,8.8],[-2.9,2.55,8.8],[.33,.38,.38],14);r.q([0,3.30,-8.8],[2.9,2.55,-8.8],[2.9,2.55,8.8],[0,3.30,8.8],[.26,.31,.30],14);
}
function avenueDetails(g){const t=frame(g),b=frame(g,...bench,Math.PI/2);for(let i=0;i<4;i++){b.box(0,.45,-.18+i*.12,2.05,.07,.10,C.wood,12);b.box(0,.65+i*.12,.25,2.05,.08,.06,C.wood,12);}for(const u of [-.78,.78]){b.beam([u,.03,-.15],[u,.47,-.15],.045);b.beam([u,.03,.22],[u,1.08,.28],.045);b.beam([u,.75,-.15],[u,.75,.25],.036);}
 api.sportsFence(g);
 const r=frame(g,...bin);r.box(0,.06,0,.44,.76,.44,[.23,.25,.20],2);r.box(0,.83,0,.49,.06,.49,C.dark,2);for(const x of [-.25,.25])r.box(x,.02,0,.035,.86,.04,C.dark,2);
 // Flush dark stone bands border the pale entry paving; none block the doorway.
 for(let i=1;i<approach.length-1;i++){const a=approach[i-1],b=approach[i],angle=Math.atan2(b[1]-a[1],b[0]-a[0]),len=Math.hypot(b[0]-a[0],b[1]-a[1]),f=frame(g,...a,angle);for(const side of [-1,1])f.box(len/2,.018,side*2.66,len,.022,.28,[.47,.48,.46],1);if(i===1)f.box(0,.018,0,.28,.022,5.60,[.47,.48,.46],1);}
 t.beam([61.8,.02,-207.0],[61.8,6.9,-207.0],.065,[.47,.50,.46],2,8);t.beam([61.8,6.87,-207.0],[61.0,7.11,-207.0],.04,[.47,.50,.46],2);t.box(60.9,7.05,-207.0,.50,.10,.20,[.75,.75,.65],2);
 api.coveredObjects(g);
}
function coveredObjects(g){const t=frame(g),rows=[[-179.65,.40,.80],[-179.25,.75,1.05],[-178.5,.85,.88],[-177.7,.83,.83],[-176.8,.72,.95],[-175.8,.42,.56]];
 const ring=([z,w,h])=>[[-w,.04],[-w*.90,h*.55],[-w*.45,h*.93],[.15,h],[w*.80,h*.65],[w,.04]].map(([x,y])=>[56.95+x,y,z]);
 const rings=rows.map(ring);for(let i=1;i<rings.length;i++)for(let j=0;j<5;j++)t.q(rings[i-1][j],rings[i][j],rings[i][j+1],rings[i-1][j+1],j%2?[.08,.46,.49]:[.10,.50,.52],17);
 for(const r of [rings[0],rings.at(-1)])for(let i=1;i<r.length-1;i++)t.tri(r[0],r[i],r[i+1],[.07,.42,.46],17);
 for(let i=1;i<rings.length;i++)t.beam(rings[i-1][2],rings[i][2],.004,[.16,.57,.58],17,3);
}
function sportsFence(g){const col=[.16,.36,.46],t=frame(g);for(const [a,b] of fenceRuns()){const len=Math.hypot(b[0]-a[0],b[1]-a[1]),f=frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0])),n=Math.ceil(len/3.0);
 for(let j=0;j<=n;j++){const u=len*j/n;f.beam([u,.02,0],[u,2.42,0],.043,col,2,6);}
 for(const y of [.10,1.22,2.37])f.beam([0,y,0],[len,y,0],.018,col,2,4);
 for(let j=0;j<Math.ceil(len/.82);j++){const u=j*.82,w=Math.min(.82,len-u);for(let k=0;k<4;k++){const y=.12+k*.55;f.beam([u,y,0],[u+w,y+.52,0],.006,[.32,.49,.51],2,3);f.beam([u,y+.52,0],[u+w,y,0],.006,[.32,.49,.51],2,3);}}
}}
function rect(x,z,p,w,d){return Math.abs(x-p[0])<w/2&&Math.abs(z-p[1])<d/2;}
function replacesFence(x,z){return z>-234&&z<-182&&J.distance(fenceAxis,x,z)<.80||J.distance(courtFence,x,z)<.45;}
function solid(x,z){
 if([hotdog,meal,fresh,coffee,gurman,picnic].some(s=>rect(x,z,[s.x,s.z],s.d+.15,s.w+.15))||rect(x,z,[ticket.x,ticket.z],ticket.d+.15,ticket.w+.15)||J.distance(courtFence,x,z)<.16&&!onCourtGate(x,z))return true;
 if(innerHedge.some(p=>rect(x,z,p,2.20,3.2)))return true;
 if(J.distance(wall,x,z)<.44||J.distance(southWall,x,z)<.44||rect(x,z,[30.5,-211.5],5.3,17.2))return true;
 if(Math.abs(x-gate.x)<1.18&&Math.abs(z-gate.z)>2.45&&Math.abs(z-gate.z)<3.9||rect(x,z,[35.6,-196.3],.8,1.6))return true;
 if(rect(x,z,bench,.80,2.20)||rect(x,z,bin,.64,.64)||pots.some(p=>rect(x,z,p,.72,.72))||J.inside(coveredArea,x,z)||Math.hypot(x-61.8,z+207.0)<.23)return true;
 const u=z-shade.z,v=shade.x-x;if(Math.abs(u)<shade.w/2+.1&&Math.abs(v)<shade.d/2+.1&&(v<-1.75||v>1.55&&Math.abs(u)>.95||Math.abs(u)>shade.w/2-.15))return true;
 return false;
}
function clearsTree(x,z){return x>26&&x<87&&z>-236&&z<-145&&(J.distance(avenue,x,z)<6.3||J.distance(approach,x,z)<4.2||J.distance(wall,x,z)<2.0||J.distance(courtFence,x,z)<.8||J.distance(rearWalk,x,z)<2.1||J.inside(forecourt,x,z)||rect(x,z,[36,-202],14,28)||rect(x,z,[67,-198],15,48));}
function applyGround(cats,park){const oldBuilding=park.buildings[115].pts,oldTicket=park.buildings[128].pts,oldPlay=park.rides[45].pts,oldPlayRing=oldPlay.concat([oldPlay[0]]);
 for(let iz=Math.max(0,Math.floor((-236-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-145-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((-1-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((87-park.x0)/park.mpp));ix++){
  const index=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,old=cats[index]&31;
  if(old===4)continue;
  // The raster outline extends outside its retired polygon by one or two cells.
  // Clear those remaining ride cells across the full width of the new forecourt.
  if(old===12&&x>61&&x<85&&z>-199&&z<-176&&J.distance(oldPlayRing,x,z)<.85)cats[index]=65;
  if(old===5&&(J.inside(oldBuilding,x,z)||J.inside(oldTicket,x,z)))cats[index]=66;
  if(old===13&&z<-182&&replacesFence(x,z)&&!J.solid(x,z))cats[index]=65;
  if(z>-217&&z<-152&&J.distance(avenue,x,z)<4.5&&![5,12,13].includes(cats[index]&31))cats[index]=67;
  if(J.distance(approach,x,z)<2.62&&x<54.2&&!J.solid(x,z))cats[index]=66;
  if(rect(x,z,[65.4,-197],7.6,30.0)&&x>61.8&&!J.solid(x,z)&&![5,12,13].includes(cats[index]&31))cats[index]=66;
  if((J.inside(forecourt,x,z)||J.distance(rearWalk,x,z)<1.05)&&![5,12,13].includes(cats[index]&31))cats[index]=66;
  // The photos show grass beside the asphalt, not a parallel walk or a spur to the courts.
  const roadX=z<-193.5?59+(z+193.5)*5/21.5:z<-165?59+(z+193.5)*5.5/28.5:64.5+(z+165)*2.5/13;
  const courtX=z<-168.54?42:Math.max(42,39.05+(z+168.54)*4.25/23.34+.50);
  if(z>-217&&z<-145&&x>courtX&&x<roadX-4.5&&J.distance(approach,x,z)>2.9&&[1,2,8,11].includes(cats[index]&31))cats[index]=65;
  // A small asphalt recess supports the existing bench without creating a tiled sidewalk.
  if(rect(x,z,[54.5,-188.5],6.6,3.2)&&![4,5,12,13].includes(cats[index]&31))cats[index]=67;
  if(solid(x,z))cats[index]=77;
 }
}
const api={signsEnabled:true,avenue,approach,gate,hotdog,meal,fresh,coffee,gurman,picnic,forecourt,rearWalk,courtFence,courtGate,fenceRuns,onCourtGate,shade,ticket,wall,southWall,bench,bin,trees,pots,covered,coveredArea,innerHedge,foodStalls,courtStalls,picnicStall,coveredObjects,safariGate,avenueDetails,sportsFence,label,solid,clearsTree,replacesFence,applyGround};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkSafariAvenue=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-avenue-picnic.js ===
// The next panorama station: shuttered stalls, Picnic frontage and tennis access.
(function(root){
'use strict';
const J=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const S=typeof module!=='undefined'&&module.exports?require('./park-safari-avenue.js'):root.ParkSafariAvenue;
const C={white:[.87,.86,.79],dark:[.11,.14,.13],wood:[.45,.28,.17],steel:[.40,.44,.40],blue:[.14,.34,.48],green:[.24,.41,.31]};
const axis=[[63.15,-172],[64.5,-165],[67,-152],[72.3,-128],[77,-107]];
const access=[[59,-169.5],[52,-168.2],[47,-156.4],[41.46,-155.3],[38.7,-154.8]];
const croissant={x:76.5,z:-174.5,w:3.25,d:2.55},icecream={x:78.3,z:-162.7,w:3.55,d:2.75};
const iceCone=[icecream.x-icecream.d/2+.10,icecream.z-2.13];
const forecourt=[[66.8,-185.5],[81.8,-186],[84,-158],[70,-154.9],[66.8,-164.3]];
const benches=[[70,-177.7,-Math.PI/2],[71.2,-171.5,-Math.PI/2],[72.4,-157.8,-Math.PI/2],[57.4,-172.5,Math.PI/2],[65.5,-134.4,Math.PI/2]];
const bins=benches.map(([x,z])=>[x+.12,z+1.47]);
const islands=[[71.5,-177.2,1.02],[74.4,-158.5,1.12]];
const trees=[[55.1,-173.5,20,5.7],[56.8,-155.3,21,5.9],[71.5,-177.2,19,5.5],[74.4,-158.5,20,5.8],[81,-136,18,5.2],[62,-123,18,5.2]];
const sign=[56.3,-171],notice=[74.7,-152.3],lamps=[[55.7,-181,Math.PI/2],[77.5,-135,-Math.PI/2]];
const signYaw=2.35;
const court={origin:[-.72,-161.39],along:[.17927,.9838],across:[.9838,-.17927],centers:[10.1,30.0],net:18};
function courtWorld(u,v){return [court.origin[0]+court.across[0]*u+court.along[0]*v,court.origin[1]+court.across[1]*u+court.along[1]*v];}
function courtLocal(x,z){const dx=x-court.origin[0],dz=z-court.origin[1];return [dx*court.across[0]+dz*court.across[1],dx*court.along[0]+dz*court.along[1]];}
function entries(){return [{id:'picnic-kiosks',kind:'picnicKiosks',cx:77.4,cz:-169,pts:[[74,-179],[81,-179],[81,-159],[74,-159]]},
 {id:'picnic-avenue',kind:'picnicAvenue',cx:63,cz:-151,pts:[[1,-188],[87,-188],[87,-105],[1,-105]]}];}
function frame(g,x=0,z=0,a=0){const c=Math.cos(a),s=Math.sin(a),at=(u,y,v)=>[x+c*u-s*v,y,z+s*u+c*v];
 const q=(a,b,c,d,col,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat);
 function box(u,y,v,w,h,d,col,mat=7){const p=[[u-w/2,y,v-d/2],[u+w/2,y,v-d/2],[u+w/2,y,v+d/2],[u-w/2,y,v+d/2]];
  for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];q(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}q([u-w/2,y+h,v-d/2],[u-w/2,y+h,v+d/2],[u+w/2,y+h,v+d/2],[u+w/2,y+h,v-d/2],col,mat);}
 function oval(u,y,v,rx,ry,rz,col,mat=7){const p=(i,j)=>{const a=i*Math.PI/5,b=-Math.PI/2+j*Math.PI/5;return [u+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(b)*ry,v+Math.sin(a)*Math.cos(b)*rz];};for(let j=0;j<5;j++)for(let i=0;i<10;i++)q(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),col,mat);}
 function cone(u,y,v,r,h,top,col,mat=7,n=10){for(let i=0;i<n;i++){const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n,p=(a,r,y)=>[u+Math.cos(a)*r,y,v+Math.sin(a)*r];q(p(a,r,y),p(b,r,y),p(b,top,y+h),p(a,top,y+h),col,mat);}}
 return {at,q,box,oval,cone,tri:(a,b,c,col,mat=7)=>g.tri(at(...a),at(...b),at(...c),col,mat),beam:(a,b,r,col=C.steel,mat=2,n=6)=>g.beam(at(...a),at(...b),r,col,mat,n)};
}
function shifted(t,u){return {beam:(a,b,...args)=>t.beam([a[0]+u,a[1],a[2]],[b[0]+u,b[1],b[2]],...args)};}
function kiosks(g){
 const c=frame(g,croissant.x,croissant.z,Math.PI/2),v=croissant.d/2;
 c.box(0,.03,0,croissant.w,2.55,croissant.d,[.43,.52,.49],12);
 c.box(0,2.58,0,3.50,.18,2.80,[.31,.39,.36],14);
 c.box(0,.22,v+.03,2.72,1.84,.055,[.32,.42,.39],14);
 for(const u of [-1.47,1.47]){c.box(u,.08,v+.08,.19,2.35,.13,[.52,.60,.56],12);c.box(u,.08,v+.15,.31,.10,.25,[.47,.52,.46],1);}
 c.box(0,2.11,v+.075,2.83,.29,.07,[.36,.18,.12]);S.label(c,'КРУАССАНЫ • ХОТ-ДОГ',2.18,v+.115,2.66,.14,[.86,.82,.67]);
 for(const y of [.35,.55,.75,.95,1.15,1.35,1.55,1.75,1.95])c.box(0,y,v+.07,2.64,.012,.013,[.28,.36,.34],2);
 const s=frame(g,icecream.x,icecream.z,Math.PI/2),face=icecream.d/2;
 s.box(0,.03,0,icecream.w,2.56,icecream.d,C.dark,12);s.box(0,2.60,0,3.85,.13,3.05,[.19,.19,.18],14);
 s.box(0,2.29,face+.09,3.76,.44,.10,[.18,.19,.18]);
 S.label(shifted(s,-1.19),'ART ICE',2.42,face+.15,1.17,.18,[.13,.31,.51]);S.label(shifted(s,.61),'МОРОЖЕНОЕ',2.42,face+.15,2.27,.19,C.white);
 s.box(0,.80,face+.03,3.20,1.36,.045,[.18,.26,.24],3);
 for(const u of [-1.55,-.52,.52,1.55])s.box(u,.78,face+.08,.065,1.40,.06,[.26,.29,.24],2);
 for(let i=0;i<3;i++){const u=-1.03+i*1.03;s.box(u,.98,face+.075,.89,1.07,.02,[.62,.69,.59]);
  s.box(u,1.94,face+.10,.89,.11,.015,[.38,.56,.63]);for(let j=0;j<5;j++)s.box(u,1.08+j*.16,face+.10,.64-(j%2)*.13,.025,.02,[.31,.43,.38]);}
 // Three coloured scoops on a cone are the visible freestanding ice-cream marker.
 s.cone(-2.13,.14,face-.10,.06,.77,.25,[.70,.44,.23],7,12);
 for(const [y,col] of [[.97,[.69,.30,.28]],[1.29,[.76,.66,.36]],[1.60,[.39,.61,.55]]])s.oval(-2.13,y,face-.10,.28,.24,.27,col,10);
}
function backdrop(g,e){const t=frame(g),p=e.pts;
 // The panorama exposes a low stone enclosure behind the stalls, under dense trees.
 for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],h=i>=5?1.32:1.95;t.q([a[0],.02,a[1]],[b[0],.02,b[1]],[b[0],h,b[1]],[a[0],h,a[1]],[.46,.45,.37],1);t.beam([a[0],h+.03,a[1]],[b[0],h+.03,b[1]],.055,[.57,.55,.46],1,4);}
 const a=p[0],b=p[1],f=frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0]));
 f.box(4.5,.03,.04,2.45,1.91,.07,[.20,.28,.21],12);
 for(const u of [3.28,4.50,5.72])f.box(u,.03,.085,.055,1.93,.045,[.34,.40,.31],2);
 f.box(7.2,.58,.04,1.45,1.20,.045,[.78,.76,.63]);f.box(7.2,1.59,.075,1.45,.16,.02,[.52,.27,.20]);
}
function bench(g,[x,z,a]){const b=frame(g,x,z,a);
 for(let i=0;i<5;i++)b.box(0,.43,-.24+i*.115,2.10,.065,.095,C.wood,12);
 for(let i=0;i<5;i++)b.box(0,.62+i*.105,.29+(i*.018),2.12,.079,.055,C.wood,12);
 for(const side of [-1,1]){const u=side*.80;b.beam([u,.045,-.22],[u,.45,-.17],.030,C.dark);b.beam([u,.045,.32],[u,1.07,.40],.030,C.dark);
  b.beam([u,.71,-.22],[u,.77,.20],.027,C.dark);b.beam([u,.045,-.22],[u,.045,-.32],.030,C.dark);b.beam([u,.045,.32],[u,.045,.42],.030,C.dark);}
}
function bin(g,[x,z]){const t=frame(g,x,z);t.cone(0,.04,0,.20,.71,.22,[.25,.23,.19],2,12);t.cone(0,.75,0,.235,.055,.235,C.dark,2,12);
 for(let i=0;i<12;i++){const a=i*Math.PI/6,b=(i+1)*Math.PI/6;t.tri([0,.757,0],[Math.cos(a)*.20,.757,Math.sin(a)*.20],[Math.cos(b)*.20,.757,Math.sin(b)*.20],[.06,.07,.06]);}
}
function paint(t,a,b,width,col=C.white){const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),nx=-dz/len*width/2,nz=dx/len*width/2;
 t.q([a[0]+nx,.036,a[1]+nz],[a[0]-nx,.036,a[1]-nz],[b[0]-nx,.036,b[1]-nz],[b[0]+nx,.036,b[1]+nz],col,7);
}
function courts(g){const t=frame(g,...court.origin,Math.atan2(court.across[1],court.across[0]));
 // Only the near pair visible in the panorama is given lines and nets.
 for(const u of court.centers){
  t.q([u-9,.014,1],[u-9,.014,35],[u+9,.014,35],[u+9,.014,1],[.43,.28,.23]);
  t.q([u-5.485,.025,6.115],[u-5.485,.025,29.885],[u+5.485,.025,29.885],[u+5.485,.025,6.115],C.green);
  for(const v of [6.115,11.60,24.40,29.885])paint(t,[u-5.485,v],[u+5.485,v],.048);
  for(const x of [u-5.485,u-4.115,u+4.115,u+5.485])paint(t,[x,6.115],[x,29.885],.048);
  paint(t,[u,11.6],[u,24.4],.045);
  for(const x of [u-6.12,u+6.12])t.beam([x,.04,18],[x,1.05,18],.035,[.40,.45,.40],2,8);
  t.beam([u-6.12,.98,18],[u+6.12,.98,18],.023,C.white,17,6);
  for(let k=0;k<7;k++)t.beam([u-6,.10+k*.13,18],[u+6,.10+k*.13,18],.004,[.25,.30,.26],2,3);
  for(let k=0;k<=30;k++){const x=u-6+k*.4;t.beam([x,.10,18],[x,.96,18],.004,[.25,.30,.26],2,3);}
 }
 t.q([1,.28,.09],[39,.28,.09],[39,2.17,.09],[1,2.17,.09],[.24,.42,.51],17);
}
function avenue(g){const t=frame(g);
 for(const b of benches)bench(g,b);for(const p of bins)bin(g,p);
 for(const [x,z,r] of islands)for(let i=0;i<24;i++){const a=i*Math.PI/12,b=(i+1)*Math.PI/12;t.beam([x+Math.cos(a)*r,.055,z+Math.sin(a)*r],[x+Math.cos(b)*r,.055,z+Math.sin(b)*r],.055,[.59,.59,.51],1,4);}
 const p=frame(g,...sign,signYaw);p.beam([0,.03,0],[0,3.15,0],.052,[.57,.57,.46],1,8);
 const v=.075,arrow=[[-1.30,2.78],[-1.30,3.20],[.92,3.20],[1.30,2.99],[.92,2.78]];
 for(let i=1;i<arrow.length-1;i++)p.tri([arrow[0][0],arrow[0][1],v],[arrow[i][0],arrow[i][1],v],[arrow[i+1][0],arrow[i+1][1],v],[.70,.68,.52],12);
 const readable={beam:(a,b,...args)=>p.beam([-a[0],a[1],-a[2]],[-b[0],b[1],-b[2]],...args)};
 S.label(readable,'ТЕННИСНЫЕ КОРТЫ',2.88,v+.01,2.21,.15,[.35,.36,.27]);
 const n=frame(g,...notice,-Math.PI/2);for(const u of [-.58,.58])n.beam([u,.03,0],[u,1.70,0],.025,C.steel,2,5);
 n.box(0,1.03,0,1.43,.73,.065,[.63,.67,.57]);n.box(-.35,1.08,.04,.64,.58,.012,[.26,.48,.54]);n.box(.34,1.08,.04,.62,.58,.012,[.80,.80,.67]);
 for(const [x,z,a] of lamps){const f=frame(g,x,z,a);f.beam([0,.02,0],[0,6.65,0],.055,[.56,.59,.55],2,8);
  const arc=[[0,6.65,0],[.05,6.94,0],[.22,7.14,0],[.48,7.21,0],[.77,7.18,0]];for(let i=1;i<arc.length;i++)f.beam(arc[i-1],arc[i],.033,[.56,.59,.55],2,6);f.box(.82,7.10,0,.44,.11,.22,[.78,.78,.68],2);}
 api.courts(g);
}
function rect(x,z,p,w,d){return Math.abs(x-p[0])<w/2&&Math.abs(z-p[1])<d/2;}
function solid(x,z){
 if([croissant,icecream].some(s=>rect(x,z,[s.x,s.z],s.d+.14,s.w+.14)))return true;
 if(benches.some(p=>rect(x,z,p,.92,2.30))||bins.some(p=>Math.hypot(x-p[0],z-p[1])<.30))return true;
 if([sign,...lamps].some(p=>Math.hypot(x-p[0],z-p[1])<.30)||rect(x,z,notice,.30,1.5)||Math.hypot(x-iceCone[0],z-iceCone[1])<.34)return true;
 const [u,v]=courtLocal(x,z);return Math.abs(v-court.net)<.25&&court.centers.some(c=>Math.abs(u-c)<6.13);
}
function clearsTree(x,z){return x> -1&&x<90&&z> -188&&z< -104&&(J.distance(axis,x,z)<5.65||J.distance(access,x,z)<2.05||J.inside(forecourt,x,z)||J.inside(S.coveredArea,x,z)||benches.some(p=>Math.hypot(x-p[0],z-p[1])<1.5)||trees.some(p=>Math.hypot(x-p[0],z-p[1])<1.7));}
function applyGround(cats,park){
 for(let iz=Math.max(0,Math.floor((-188-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-104-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((37-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((88-park.x0)/park.mpp));ix++){
  const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,index=iz*park.w+ix,old=cats[index]&31;
  if(old===4||old===5)continue;
  const road=J.distance(axis,x,z),courtX=39.05+(z+168.54)*14.02/76.94;
  if(z>-172&&road<4.5&&!S.solid(x,z)&&old!==12)cats[index]=67;
  if(z>-174&&x>courtX+.6&&x<(64.5+(z+165)*.22)-4.6&&[1,2,8,11].includes(old)&&J.distance(access,x,z)>1.5)cats[index]=65;
  if(J.inside(forecourt,x,z)&&!S.solid(x,z))cats[index]=z>-181?67:66;
  if(benches.some(p=>rect(x,z,p,2.1,3.0))&&!S.solid(x,z))cats[index]=67;
  if(J.distance(access,x,z)<1.18&&!S.solid(x,z))cats[index]=66;
  if(islands.some(p=>Math.hypot(x-p[0],z-p[1])<p[2]-.10))cats[index]=65;
 }
}
function applyObstacles(cats,park){
 for(let iz=Math.max(0,Math.floor((-188-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-104-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((-2-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((88-park.x0)/park.mpp));ix++){
  const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,index=iz*park.w+ix;
  if((solid(x,z)||S.solid(x,z))&&(cats[index]&31)!==4)cats[index]=77;
 }
}
const api={axis,access,croissant,icecream,iceCone,forecourt,benches,bins,islands,trees,sign,signYaw,notice,lamps,court,courtWorld,courtLocal,entries,kiosks,backdrop,avenue,courts,solid,clearsTree,applyGround,applyObstacles};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkAvenuePicnic=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-khutorok.js ===
// Photo-led junction beyond Yesenin: Khutorok terrace, gate and planted corner.
(function(root){
'use strict';
const J=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const C={white:[.88,.88,.81],wood:[.46,.28,.16],dark:[.12,.15,.14],glass:[.19,.29,.29],roof:[.29,.30,.27],red:[.64,.14,.12],leaf:[.20,.36,.18]};
const approach=[[110,-246.6],[116,-248.8],[120.79,-251.66],[126.29,-254.42]];
const northDrive=[[120.79,-251.66],[98.51,-279.88]];
const frontDrive=[[126.29,-254.42],[129.7,-244.1]];
const cafeDrive=[[126.29,-254.42],[129.7,-244.1],[131.63,-238.3],[133.1,-225.5]];
const gardenWalk=[[126.29,-254.42],[125.6,-249.4],[124.4,-242.4],[118.1,-228.0]];
const northWalk=[[126.29,-254.42],[124.13,-259.92],[118.4,-286.1]];
const hedgeIsland=[[126.5,-246.8],[128.6,-242.8],[130.4,-237.3],[131.0,-230.5],[120.0,-227.3],[124.0,-239.0]];
const island=[[119.8,-247.3],[125.7,-246.9],[129.9,-234.7],[116.8,-232.0],[109.2,-237.6],[110.3,-240.7]];
const courtyard=[[125,-254.8],[143.5,-254.8],[146,-230],[134.5,-225.8],[129.6,-241]];
const gate={center:[118.2,-250.11],forward:[.8586,-.5127],right:[.5127,.8586],width:4.8,halfRoad:3.2,hingeSide:3.0};
const gateWorld=(forward,side)=>[gate.center[0]+gate.forward[0]*forward+gate.right[0]*side,gate.center[1]+gate.forward[1]*forward+gate.right[1]*side];
const hinge=gateWorld(0,gate.hingeSide),tip=gateWorld(0,gate.hingeSide-gate.width);
const bypass=[gateWorld(-4,-2.5),gateWorld(4,-2.5),[126.29,-254.42],[129.7,-244.1]];
const umbrellas=[[135.5,-247.3,2.25],[137.4,-241.9,2.25],[136.8,-236.5,2.25],[141.2,-247.4,2],[142.4,-235.8,2]];
const tables=umbrellas.flatMap(([x,z],i)=>i<3?[[x,z-1.05],[x,z+1.05]]:[[x,z]]);
const hedge=[[129.1,-238.0],[128.1,-241.0],[127.2,-243.8],[126.5,-245.2],[125.9,-243.2],[125.3,-241.0],[124.2,-238.0],[123.0,-235.3]];
const benches=[[124.8,-267,-1.786],[121.6,-280,-1.786]];
const conifers=[[111.13,-253.17],[111.5,-256.7],[109.3,-259.5]];
const pots=[[131.2,-250.7],[131.9,-243.8],[134.3,-231.4]];
const trays=[[132.54,-247.0],[133.96,-234.5]];
const lamps=[[123.6,-246.4],[111.5,-258.3],[135.5,-225.3],[125.4,-260.6]],bin=[123.1,-246.0];
const rail=[[111.7,-254.3],[115.4,-256.0]];
const parking=[{at:gateWorld(-1.8,-4.8),heading:.90,length:4.1,height:1.43,color:[.50,.54,.55]},
 {at:[105.84,-275.59],heading:-.668,length:4.35,height:1.86,color:[.67,.12,.12]}];
const trees=[[111,-239.5,19,5.3],[123.4,-232.4,18,5.4],[139.9,-224.2,18,5.2],[131.8,-251.8,20,5.5]];
function frame(g,x=0,z=0,a=0){const c=Math.cos(a),s=Math.sin(a),at=(u,y,v)=>[x+c*u-s*v,y,z+s*u+c*v];
 const quad=(a,b,c,d,col,mat=7)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat);
 function box(u,y,v,w,h,d,col,mat=7){const p=[[u-w/2,y,v-d/2],[u+w/2,y,v-d/2],[u+w/2,y,v+d/2],[u-w/2,y,v+d/2]];for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];quad(a,b,[b[0],y+h,b[2]],[a[0],y+h,a[2]],col,mat);}quad([u-w/2,y+h,v-d/2],[u-w/2,y+h,v+d/2],[u+w/2,y+h,v+d/2],[u+w/2,y+h,v-d/2],col,mat);}
 function oval(u,y,v,rx,ry,rz,col,mat=16){const p=(i,j)=>{const a=i*Math.PI/4,b=-Math.PI/2+j*Math.PI/4;return [u+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(b)*ry,v+Math.sin(a)*Math.cos(b)*rz];};for(let j=0;j<4;j++)for(let i=0;i<8;i++)quad(p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1),col,mat);}
 return {at,quad,box,oval,tri:(a,b,c,col,mat=7)=>g.tri(at(...a),at(...b),at(...c),col,mat),beam:(a,b,r,col,mat=2,n=6)=>g.beam(at(...a),at(...b),r,col,mat,n)};
}
function entries(){return [{id:'khutorok-junction',kind:'khutorokJunction',cx:122,cz:-250,pts:[[99,-289],[159,-289],[159,-223],[99,-223]]}];}
function building(g,e){const p=e.pts,at=(u,y,v)=>[(1-u)*(1-v)*p[0][0]+u*(1-v)*p[1][0]+u*v*p[2][0]+(1-u)*v*p[3][0],y,(1-u)*(1-v)*p[0][1]+u*(1-v)*p[1][1]+u*v*p[2][1]+(1-u)*v*p[3][1]];
 const q=(a,b,c,d,col,mat=1)=>g.quad(at(...a),at(...b),at(...c),at(...d),col,mat),beam=(a,b,r,col,mat=12)=>g.beam(at(...a),at(...b),r,col,mat,4);
 for(const [a,b] of [[[0,0,0],[1,0,0]],[[1,0,0],[1,0,1]],[[1,0,1],[0,0,1]],[[0,0,1],[0,0,0]]])q(a,b,[b[0],2.92,b[2]],[a[0],2.92,a[2]],C.wood,12);
 q([0,.04,0],[1,.04,0],[1,.27,0],[0,.27,0],[.68,.66,.55]);
 // The west-facing conservatory has repeated white frames and a recessed entrance.
 for(let i=0;i<9;i++){const a=.035+i*.105,b=a+.088;q([a,.40,-.006],[b,.40,-.006],[b,2.65,-.006],[a,2.65,-.006],C.glass,3);
  for(const u of [a,b])beam([u,.28,-.012],[u,2.80,-.012],.035,C.white);beam([a,1.35,-.014],[b,1.35,-.014],.022,C.white);
 }
 for(const y of [.28,2.79])beam([0,y,-.012],[1,y,-.012],.06,C.white);
 for(const u of [0,1]){q([u,.50,.08],[u,.50,.88],[u,2.55,.88],[u,2.55,.08],C.glass,3);for(const v of [.08,.35,.61,.88])beam([u,.40,v],[u,2.70,v],.04,C.white);}
 const a=[-.02,3.00,-.035],b=[1.02,3.00,-.035],c=[1.02,3.00,1.035],d=[-.02,3.00,1.035],r0=[.16,4.55,.5],r1=[.84,4.55,.5];
 q(a,b,r1,r0,C.roof,14);q(c,d,r0,r1,[.25,.28,.25],14);g.tri(at(...b),at(...c),at(...r1),C.roof,14);g.tri(at(...d),at(...a),at(...r0),C.roof,14);
 for(const [start,end] of [[a,b],[b,c],[c,d],[d,a],[r0,r1]])beam(start,end,.065,[.42,.40,.32]);
}
function umbrella(g,x,z,r){const t=frame(g,x,z),top=3.18,edge=2.42,p=[[-r,edge,-r],[r,edge,-r],[r,edge,r],[-r,edge,r]];
 t.beam([0,.07,0],[0,top,0],.036,[.68,.68,.59],2,6);
 for(let i=0;i<4;i++){const a=p[i],b=p[(i+1)%4];t.tri([0,top,0],a,b,i%2?C.white:[.81,.82,.75],17);t.quad(a,b,[b[0],edge-.14,b[2]],[a[0],edge-.14,a[2]],C.white,17);t.beam([0,top-.04,0],[a[0],edge-.04,a[2]],.012,[.55,.55,.47],2,4);}
}
function chair(g,x,z,a,red){const t=frame(g,x,z,a),steel=red?[.46,.17,.13]:C.dark,wood=[.31,.25,.18];
 for(const u of [-.17,.17])for(const v of [-.17,.17])t.box(u,.025,v,.027,v>0?.88:.43,.027,steel,2);
 for(let i=0;i<3;i++){t.box(0,.44,(i-1)*.125,.44,.038,.108,wood,12);t.box(0,.62+i*.105,.20,.44,.075,.027,wood,12);}
}
function table(g,x,z,i){const t=frame(g,x,z);t.box(0,.75,0,.98,.065,.66,C.wood,12);
 for(const u of [-.36,.36])for(const v of [-.23,.23])t.box(u,.04,v,.033,.71,.033,i%2?C.red:C.dark,2);
 chair(g,x-.84,z,Math.PI/2,i%2);chair(g,x+.84,z,-Math.PI/2,!(i%2));chair(g,x,z-.73,Math.PI,i%2);chair(g,x,z+.73,0,!(i%2));
}
function bulb(t,x,y,z){const r=.035,top=[x,y+r,z],bottom=[x,y-r,z],ring=[[x-r,y,z],[x,y,z+r],[x+r,y,z],[x,y,z-r]];
 for(let i=0;i<4;i++){t.tri(top,ring[i],ring[(i+1)%4],[.92,.86,.65]);t.tri(bottom,ring[(i+1)%4],ring[i],[.92,.86,.65]);}
}
function fence(g,a,b,gateGap=false,planted=false){const len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=frame(g,a[0],a[1],Math.atan2(b[1]-a[1],b[0]-a[0]));
 for(const [start,end] of gateGap?[[0,6.7],[9.1,len]]:[[0,len]]){const parts=Math.ceil((end-start)/1.8);
  for(let i=0;i<=parts;i++){const u=start+i*(end-start)/parts;t.box(u,.04,0,.12,.96,.14,C.white,1);t.box(u,1.0,0,.18,.055,.20,C.white,1);}
  for(let i=0;i<parts;i++){const a=start+i*(end-start)/parts,b=start+(i+1)*(end-start)/parts,mid=(a+b)/2;
   t.box(mid,.03,0,b-a-.03,planted?.41:.25,planted?.43:.18,C.white,1);
   for(const y of [.58,.90])t.box(mid,y,0,b-a,.06,.05,C.wood,12);
   if(planted){t.box(mid,.44,0,b-a-.08,.035,.47,C.white,1);t.box(mid,.477,0,b-a-.19,.008,.32,[.20,.23,.12]);
    for(let k=0;k<5;k++)for(let j=-1;j<=1;j++){const u=a+.15+(b-a-.30)*k/4,h=.16+.10*(.5+.5*Math.sin(k*7+i*3+j));t.tri([u,.49,0],[u+.018,.56,.04*j],[u+.10*j,.49+h,.19*j],[.30,.43,.18],16);t.tri([u,.49,0],[u+.10*j,.49+h,.19*j],[u-.018,.56,.04*j],[.39,.48,.22],16);}
   }else for(const f of [.30,.70])t.box(a+(b-a)*f,.32,0,.035,.55,.035,C.dark,2);
  }
 }
}
function terrace(g,e){
 for(const p of umbrellas)umbrella(g,...p);tables.forEach(([x,z],i)=>table(g,x,z,i));
 fence(g,[132.2,-250],[134.2,-232.4],true,true);fence(g,[132.2,-250],[143.5,-251.2]);fence(g,[134.2,-232.4],[144.5,-233.4]);
 for(const [x,z] of pots){const t=frame(g,x,z);t.box(0,.04,0,.45,.48,.45,[.56,.29,.17],12);t.oval(0,.83,0,.40,.35,.40,C.leaf);t.oval(.08,1.03,.08,.12,.08,.12,[.80,.67,.35],7);}
 // Festoon bulbs belong over the terrace; the higher road cables are bare.
 const t=frame(g),a=[132.2,3.50,-250],b=[144.5,3.50,-233.4];let last;
 for(const p of [a,b])t.beam([p[0],1.03,p[2]],p,.018,C.dark,2,4);
 for(let i=0;i<=20;i++){const f=i/20,p=[a[0]+(b[0]-a[0])*f,3.50-.25*Math.sin(Math.PI*f),a[2]+(b[2]-a[2])*f];if(last)t.beam(last,p,.008,C.dark,2,4);if(i>0&&i<20)bulb(t,p[0],p[1]-.045,p[2]);last=p;}
}
function clippedHedge(g){const profile=[[-.55,.03],[.55,.03],[.55,.78],[.40,1.04],[-.40,1.04],[-.55,.78]];
 for(let i=1;i<hedge.length;i++){const a=hedge[i-1],b=hedge[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=frame(g,a[0],a[1],Math.atan2(b[1]-a[1],b[0]-a[0]));
  for(let j=0;j<profile.length;j++){const a=profile[j],b=profile[(j+1)%profile.length];t.quad([0,a[1],a[0]],[len,a[1],a[0]],[len,b[1],b[0]],[0,b[1],b[0]],C.leaf,16);}
  for(const u of [0,len])for(let j=1;j<profile.length-1;j++)t.tri([u,profile[0][1],profile[0][0]],[u,profile[j][1],profile[j][0]],[u,profile[j+1][1],profile[j+1][0]],C.leaf,16);
 }
}
function bench(g,x,z,a){const t=frame(g,x,z,a);for(const u of [-.73,.73])for(const v of [-.16,.16])t.box(u,.035,v,.05,.40,.05,C.dark,2);
 for(let i=0;i<4;i++)t.box(0,.44,(i-1.5)*.105,1.90,.055,.085,C.wood,12);
 for(const u of [-.73,.73])t.box(u,.47,.235,.045,.46,.045,C.dark,2);for(let i=0;i<3;i++)t.box(0,.64+i*.11,.235,1.90,.075,.045,C.wood,12);
}
function car(g,p){const t=frame(g,...p.at,p.heading),h=p.height,l=p.length,col=p.color;
 t.box(0,.28,0,1.80,.50,l,col,2);t.box(0,.78,.18,1.56,h-.78,l*.53,col,2);
 t.box(0,h-.09,.18,1.64,.10,l*.57,col,2);
 t.box(0,.89,-l*.267,1.37,h-.97,.025,C.glass,3);t.box(0,.89,l*.302,1.37,h-1.0,.025,C.glass,3);
 for(const side of [-1,1])for(let i=0;i<2;i++)t.box(side*.792,.89,-l*.14+i*l*.24,.025,h-1.0,l*.205,C.glass,3);
 for(const side of [-1,1])for(const v of [-l*.30,l*.30]){t.oval(side*.85,.29,v,.14,.28,.28,C.dark,2);t.oval(side*.995,.29,v,.018,.14,.14,[.55,.56,.51],2);}
 for(const u of [-.60,.60]){t.box(u,.51,-l/2-.012,.29,.16,.035,[.79,.81,.69],7);t.box(u,.51,l/2+.012,.26,.13,.035,C.red,7);}
 t.box(0,.30,-l/2-.03,1.60,.10,.07,[.23,.27,.25],2);
}
function junction(g){const t=frame(g),a=Math.atan2(tip[1]-hinge[1],tip[0]-hinge[0]),door=frame(g,...hinge,a),w=gate.width;
 door.box(0,.02,0,.15,1.23,.15,C.red,2);for(const y of [.22,1.08])door.beam([0,y,0],[w,y,0],.025,C.red,2,4);
 for(let i=0;i<=7;i++){const u=i*w/7;door.beam([u,.22,0],[u,1.08,0],.023,C.red,2,4);if(i>0&&i<5){const left=(i-1)*w/7,right=i*w/7;door.beam([left,i%2?.22:1.08,0],[right,i%2?1.08:.22,0],.020,C.red,2,4);}}
 for(const v of [-.10,.10]){door.oval(w-.18,.105,v,.075,.105,.035,C.dark,2);door.beam([w-.18,.20,v],[w-.18,.22,0],.017,C.dark,2,4);}
 clippedHedge(g);for(const p of benches)bench(g,...p);
 for(const [x,z] of conifers){t.oval(x,1.02,z,.57,1.02,.57,[.12,.25,.15]);t.oval(x,1.76,z,.40,.48,.40,[.15,.28,.16]);}
 for(const [x,z] of lamps){t.beam([x,.03,z],[x,6.15,z],.052,[.39,.42,.36],2,8);t.beam([x,6.08,z],[x+.48,6.32,z],.030,[.39,.42,.36],2,6);t.box(x+.48,6.27,z,.48,.10,.20,[.78,.79,.69],2);}
 t.box(bin[0],.04,bin[1],.33,.81,.33,[.20,.22,.18],2);
 t.beam([rail[0][0],.40,rail[0][1]],[rail[1][0],.40,rail[1][1]],.055,C.red,2,4);for(const [x,z] of rail)t.beam([x,.04,z],[x,.40,z],.045,C.red,2,4);
 for(const p of parking)car(g,p);
 // Existing service road forks are retained; this is only the short parking bay edge.
 for(const v of [-1,1]){const q=frame(g,...parking[0].at,parking[0].heading);q.quad([v*1.10,.018,-2.45],[v*1.10+.055,.018,-2.45],[v*1.10+.055,.018,2.45],[v*1.10,.018,2.45],[.77,.78,.70]);}
 const cables=[[[111.5,5.85,-258.3],[123.6,6.05,-246.4]],[[123.6,6.05,-246.4],[135.5,5.95,-225.3]]];
 for(const [a,b] of cables)for(let line=0;line<4;line++){let last;for(let i=0;i<=12;i++){const f=i/12,p=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f-.34*Math.sin(Math.PI*f)-line*.18,a[2]+(b[2]-a[2])*f+line*.25];if(last)t.beam(last,p,.007,[.22,.25,.21],2,4);last=p;}}
}
function rect(x,z,cx,cz,w,d){return Math.abs(x-cx)<w/2&&Math.abs(z-cz)<d/2;}
function solid(x,z){
 if(J.distance([hinge,tip],x,z)<.23||Math.hypot(x-hinge[0],z-hinge[1])<.19||J.distance(rail,x,z)<.13)return true;
 if(tables.some(p=>rect(x,z,p[0],p[1],2.20,2.0))||umbrellas.some(p=>Math.hypot(x-p[0],z-p[1])<.16)||pots.some(p=>Math.hypot(x-p[0],z-p[1])<.44))return true;
 if(J.distance(hedge,x,z)<.55||conifers.some(p=>Math.hypot(x-p[0],z-p[1])<.58))return true;
 if(lamps.some(p=>Math.hypot(x-p[0],z-p[1])<.14)||rect(x,z,bin[0],bin[1],.38,.38))return true;
 for(const p of benches){const c=Math.cos(p[2]),s=Math.sin(p[2]),dx=x-p[0],dz=z-p[1];if(Math.abs(c*dx+s*dz)<1.0&&Math.abs(-s*dx+c*dz)<.35)return true;}
 for(const p of parking){const c=Math.cos(p.heading),s=Math.sin(p.heading),dx=x-p.at[0],dz=z-p.at[1];if(Math.abs(c*dx+s*dz)<.96&&Math.abs(-s*dx+c*dz)<p.length/2+.04)return true;}
 // The photographed front fence has a gap at the cafe entrance.
 if(z>-250.0&&z<-232.4){const xEdge=132.2+(z+250)*2/17.6;if(Math.abs(x-xEdge)<.23&&(z< -243.3||z> -240.9))return true;}
 if(J.distance([[132.2,-250],[143.5,-251.2]],x,z)<.15||J.distance([[134.2,-232.4],[144.5,-233.4]],x,z)<.15)return true;
 return false;
}
function clearsTree(x,z){return x>95&&x<160&&z>-290&&z<-222&&(J.distance(approach,x,z)<3.8||J.distance(northDrive,x,z)<2.6||J.distance(cafeDrive,x,z)<2.8||J.distance(gardenWalk,x,z)<1.50||J.distance(northWalk,x,z)<1.50||J.inside(courtyard,x,z)||J.inside(island,x,z)&&x<126&&z<-236||J.inside(hedgeIsland,x,z)&&z<-236||parking.some(p=>Math.hypot(x-p.at[0],z-p.at[1])<3)||benches.some(p=>Math.hypot(x-p[0],z-p[1])<1.6));}
function applyGround(cats,park){const patio=park.buildings[94].pts,body=park.buildings[125].pts;
 for(let iz=Math.max(0,Math.floor((-290-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-222-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((98-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((160-park.x0)/park.mpp));ix++){
  const i=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,old=cats[i]&31;if(old===4)continue;
  const nearWalk=J.distance(gardenWalk,x,z),nearNorth=J.distance(northWalk,x,z);
  if(nearNorth<2.2&&z>northWalk.at(-1)[1]&&old===2)cats[i]=65;
  if(J.inside(courtyard,x,z)&&old!==5)cats[i]=67;
  if((J.inside(island,x,z)||J.inside(hedgeIsland,x,z))&&old!==5)cats[i]=65;
  if(J.inside(patio,x,z)||old===5&&J.distance(patio.concat([patio[0]]),x,z)<park.mpp*1.5)cats[i]=66;
  if(J.inside(body,x,z))cats[i]=69;
  if((J.distance(approach,x,z)<3.2||J.distance(northDrive,x,z)<2.0||J.distance(cafeDrive,x,z)<2.0)&&!J.inside(body,x,z)&&!J.inside(patio,x,z))cats[i]=67;
  if((nearWalk<.85||nearNorth<.85&&z>northWalk.at(-1)[1])&&old!==5)cats[i]=67;
  for(const p of parking){const c=Math.cos(p.heading),s=Math.sin(p.heading),dx=x-p.at[0],dz=z-p.at[1];if(Math.abs(c*dx+s*dz)<1.55&&Math.abs(-s*dx+c*dz)<p.length/2+.60&&old!==5)cats[i]=67;}
 }
}
function applyObstacles(cats,park){for(let iz=Math.max(0,Math.floor((-289-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-223-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((99-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((151-park.x0)/park.mpp));ix++){const i=iz*park.w+ix,x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp;if((cats[i]&31)!==4&&solid(x,z))cats[i]=77;}}
const api={approach,northDrive,frontDrive,cafeDrive,gardenWalk,northWalk,island,hedgeIsland,courtyard,gate,gateWorld,hinge,tip,bypass,umbrellas,tables,hedge,benches,conifers,pots,trays,lamps,bin,rail,parking,trees,entries,building,terrace,junction,frame,bench,solid,clearsTree,applyGround,applyObstacles};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkKhutorok=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-avenue-train.js ===
// A trackless children's train. Local forward is -z; distances are in metres.
(function(root){
'use strict';
const spec={speed:1.35,turnSpeed:.72,radius:2.45,wheelRadius:.24,width:1.44,roofWidth:1.72,lengths:[3.10,2.10,2.10,2.10],offsets:[0,3.35,5.95,8.55],axles:[[-.95,0,.96],[-.66,.66],[-.66,.66],[-.66,.66]]};
const centerLine=[[22.4,-354],[27.6,-327.78],[36.04,-295],[41,-274],[49.2,-239]];
const C={red:[.66,.16,.12],blue:[.16,.32,.62],yellow:[.88,.53,.13],wood:[.57,.31,.13],gold:[.80,.61,.25],roof:[.14,.18,.19],green:[.13,.26,.22],rubber:[.07,.09,.09],steel:[.57,.62,.58],white:[.86,.86,.75]};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),mod=(x,n)=>(x%n+n)%n;
function catmull(a,b,c,d,t){return b.map((v,i)=>.5*((2*v)+(-a[i]+c[i])*t+(2*a[i]-5*v+4*c[i]-d[i])*t*t+(-a[i]+3*v-3*c[i]+d[i])*t*t*t));}
const center=[];
for(let i=0;i<centerLine.length-1;i++)for(let j=0;j<80;j++)center.push(catmull(centerLine[Math.max(0,i-1)],centerLine[i],centerLine[i+1],centerLine[Math.min(centerLine.length-1,i+2)],j/80));
center.push(centerLine.at(-1));
function tangent(i){const a=center[Math.max(0,i-1)],b=center[Math.min(center.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1]);return [(b[0]-a[0])/l,(b[1]-a[1])/l];}
const route=[],segments=[];
function add(p,phase){route.push(p);segments.push(phase);}
for(let i=0;i<center.length;i++){const t=tangent(i);add([center[i][0]-t[1]*spec.radius,center[i][1]+t[0]*spec.radius],'outbound');}
function turn(i,sign,phase){const p=center[i],t=tangent(i),n=[-t[1],t[0]];for(let j=1;j<=64;j++){const a=j*Math.PI/64;add([p[0]+sign*spec.radius*(n[0]*Math.cos(a)+t[0]*Math.sin(a)),p[1]+sign*spec.radius*(n[1]*Math.cos(a)+t[1]*Math.sin(a))],phase);}}
turn(center.length-1,1,'south-turn');
for(let i=center.length-2;i>=0;i--){const t=tangent(i);add([center[i][0]+t[1]*spec.radius,center[i][1]-t[0]*spec.radius],'inbound');}
turn(0,-1,'north-turn');
const distances=[0];for(let i=1;i<route.length;i++)distances.push(distances.at(-1)+Math.hypot(route[i][0]-route[i-1][0],route[i][1]-route[i-1][1]));
const length=distances.at(-1);
function sample(distance){const d=mod(distance,length);let lo=0,hi=distances.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(distances[m]<=d)lo=m;else hi=m;}const a=route[lo],b=route[hi],u=(d-distances[lo])/(distances[hi]-distances[lo]),p=mix(a,b,u);return {x:p[0],z:p[1],heading:Math.atan2(b[0]-a[0],a[1]-b[1]),phase:segments[hi]};}
function poses(distance){return spec.offsets.map((offset,i)=>{const p=sample(distance-offset),a=sample(distance-offset+.40),b=sample(distance-offset-.40);return {...p,heading:Math.atan2(a.x-b.x,b.z-a.z),index:i};});}
function make(distance=length*.63){return {distance,speed:0,travel:0,waiting:false,units:poses(distance),stopIndex:-1,dwell:0};}
function blockedAt(state,x,z,r=.3){return state.units.some((p,i)=>{const dx=x-p.x,dz=z-p.z,c=Math.cos(p.heading),s=Math.sin(p.heading),u=dx*c+dz*s,v=dx*s-dz*c;return Math.abs(u)<spec.width/2+r&&Math.abs(v)<spec.lengths[i]/2+r;});}
function update(state,dt,obstacle,stops=[]){
 if(!(dt>0)||!Number.isFinite(dt))return;
 const obstacles=Array.isArray(obstacle)?obstacle:obstacle?[obstacle]:[];
 if(!stops.length){state.stopIndex=-1;state.dwell=0;}
 let remain=Math.min(dt,.25);
 while(remain>1e-8){
  const step=Math.min(remain,1/120);
  remain-=step;
  if(state.dwell>0){
   state.dwell=Math.max(0,state.dwell-step);
   state.speed=0;
   state.waiting=false;
   if(state.dwell>0)continue;
   state.stopIndex=-1;
  }
  const p=state.units[0],sin=Math.sin(p.heading),cos=Math.cos(p.heading);
  const ahead=obstacles.some(o=>{
   const dx=o.x-p.x,dz=o.z-p.z,forward=dx*sin-dz*cos,across=dx*cos+dz*sin;
   return forward>0&&forward<3.65&&Math.abs(across)<1.13;
  });
  let remaining=Infinity,station=-1;
  stops.forEach((d,i)=>{
   const distance=mod(d-state.distance,length);
   if(distance>1e-6&&distance<remaining){remaining=distance;station=i;}
  });
  const cruising=p.phase.includes('turn')?spec.turnSpeed:spec.speed;
  const target=ahead?0:Math.min(cruising,Math.sqrt(5*remaining));
  state.waiting=ahead;
  if(state.speed<target)state.speed=Math.min(target,state.speed+step*.75);
  else state.speed=Math.max(target,state.speed-step*2.5);
  const advance=Math.min(remaining,state.speed*step),next=poses(state.distance+advance);
  // Passengers are not obstacles. A real obstruction can stop the train short of a platform.
  if(obstacles.some(o=>blockedAt({units:next},o.x,o.z,o.trainClearance??.66))){
   state.speed=0;
   state.waiting=true;
   continue;
  }
  state.distance=mod(state.distance+advance,length);
  state.travel+=advance;
  state.units=next;
  if(station>=0&&remaining-advance<1e-6){
   state.distance=stops[station];
   state.units=poses(state.distance);
   state.speed=0;
   state.stopIndex=station;
   state.dwell=12;
  }
 }
}
function centerDistance(x,z){let best=1e6;for(let i=1;i<center.length;i++){const a=center[i-1],b=center[i],dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));best=Math.min(best,Math.hypot(x-a[0]-u*dx,z-a[1]-u*dz));}return best;}
function clearsTree(x,z){return z> -360&&z< -233&&x>15&&x<56&&centerDistance(x,z)<4.35;}
function applyGround(cats,park){for(let iz=Math.max(0,Math.floor((-359-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-233-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((15-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((56-park.x0)/park.mpp));ix++){
 const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,index=iz*park.w+ix;
 if(![4,5,12,13].includes(cats[index]&31)&&centerDistance(x,z)<4.5)cats[index]=67;
 }}
function cylinder(g,a,b,r,col,mat=7,n=12){g.beam(a,b,r,col,mat,n);const d=b.map((x,i)=>x-a[i]),len=Math.hypot(...d),t=d.map(x=>x/len),axis=Math.abs(t[1])<.9?[0,1,0]:[1,0,0];let u=[t[1]*axis[2]-t[2]*axis[1],t[2]*axis[0]-t[0]*axis[2],t[0]*axis[1]-t[1]*axis[0]],l=Math.hypot(...u);u=u.map(v=>v/l);const v=[t[1]*u[2]-t[2]*u[1],t[2]*u[0]-t[0]*u[2],t[0]*u[1]-t[1]*u[0]],p=(c,i)=>c.map((x,j)=>x+r*(u[j]*Math.cos(i*Math.PI*2/n)+v[j]*Math.sin(i*Math.PI*2/n)));for(let i=0;i<n;i++){g.tri(a,p(a,i+1),p(a,i),col,mat);g.tri(b,p(b,i),p(b,i+1),col,mat);}}
function roof(g,width,z0,z1,y){const profile=[[-width/2,y],[-width*.36,y+.09],[0,y+.13],[width*.36,y+.09],[width/2,y]];for(let i=1;i<profile.length;i++){const a=profile[i-1],b=profile[i];g.quad([a[0],a[1],z0],[a[0],a[1],z1],[b[0],b[1],z1],[b[0],b[1],z0],C.roof,2);}for(const z of [z0,z1])for(let i=1;i<profile.length;i++)g.quad([profile[i-1][0],y-.09,z],[profile[i][0],y-.09,z],[profile[i][0],profile[i][1],z],[profile[i-1][0],profile[i-1][1],z],C.roof,2);g.box(0,y-.09,(z0+z1)/2,width,.04,z1-z0,C.roof,2);}
function badge(g,x,z,col){for(let i=0;i<12;i++){const a=i*Math.PI/6,b=(i+1)*Math.PI/6;g.tri([x,1.0,z],[x,1.0+Math.cos(a)*.17,z+Math.sin(a)*.17],[x,1.0+Math.cos(b)*.17,z+Math.sin(b)*.17],col,7);}g.box(x,1.0,z,.015,.10,.11,C.gold,2);}
function coach(g,col){g.box(0,.32,0,1.43,.16,2.10,C.roof,2);g.box(0,.48,0,1.36,.62,2.02,col,12);
 // No glazing or infill: the upper windows and both doorways are open.
 for(const side of [-1,1])for(const z of [-.92,0,.92])g.box(side*.65,1.08,z,.085,1.06,.10,C.wood,12);
 for(const side of [-1,1]){g.box(side*.69,1.07,0,.06,.06,2.10,C.gold,2);g.box(side*.69,.54,0,.06,.055,2.10,C.gold,2);for(const z of [-.52,.52])badge(g,side*.721,z,col===C.blue?C.gold:C.green);}
 for(const z of [-.83,.83]){g.box(0,.60,z,1.18,.09,.33,C.wood,12);g.box(0,.75,z,1.18,.40,.075,col,12);for(const x of [-.51,.51])g.box(x,.40,z,.06,.25,.09,C.roof,2);}
 for(const z of [-1.02,1.02]){g.box(-.46,1.1,z,.30,.60,.055,C.wood,12);g.box(.46,1.1,z,.30,.60,.055,C.wood,12);}
 roof(g,spec.roofWidth,-1.15,1.15,2.10);g.box(0,2.22,0,.75,.09,.76,col,12);
 for(const side of [-1,1])g.box(side*.58,.26,0,.31,.055,.72,C.roof,2);
}
function engine(g){g.box(0,.30,0,1.44,.17,3.10,C.roof,2);g.box(0,.46,.91,1.37,.60,1.12,C.red,12);g.box(0,1.03,.91,1.39,.07,1.15,C.gold,2);
 cylinder(g,[0,.99,-1.30],[0,.99,.07],.46,C.green,2,16);cylinder(g,[0,.99,-1.35],[0,.99,-1.29],.47,C.roof,2,16);cylinder(g,[0,.99,-1.38],[0,.99,-1.35],.34,C.red,2,16);
 cylinder(g,[0,1.24,-.93],[0,1.92,-.93],.125,C.roof,2,10);cylinder(g,[0,1.88,-.93],[0,2.04,-.93],.19,C.roof,2,10);cylinder(g,[0,1.39,-.12],[0,1.60,-.12],.16,C.gold,2,10);
 for(const side of [-1,1]){g.box(side*.69,.48,-.48,.18,.10,1.85,C.red,2);for(const z of [.28,1.40])g.box(side*.62,1.05,z,.075,1.10,.075,C.green,12);g.box(side*.70,.56,.91,.04,.045,1.13,C.gold,2);}
 roof(g,1.73,.12,1.54,2.14);g.box(0,.68,.42,.95,.12,.40,C.roof,2);g.box(0,.85,1.15,.95,.35,.10,C.roof,2);
 cylinder(g,[-.29,1.38,.48],[.29,1.38,.48],.025,C.roof,2,8);
 for(const x of [-.47,.47])cylinder(g,[x,.65,-1.55],[x,.65,-1.59],.12,C.white,7,10);
 // Small boiler bands, a central headlamp and a striped bumper.
 for(const z of [-1.11,-.26])cylinder(g,[0,.99,z-.018],[0,.99,z+.018],.473,C.gold,2,16);
 cylinder(g,[0,1.18,-1.39],[0,1.18,-1.47],.115,C.gold,2,12);cylinder(g,[0,1.18,-1.48],[0,1.18,-1.49],.08,C.white,7,10);
 g.box(0,.31,-1.59,1.52,.16,.12,C.red,2);for(let x=-.64;x<.7;x+=.21)g.box(x,.32,-1.657,.055,.14,.012,C.gold,2);
}
function wheel(g){cylinder(g,[-.075,0,0],[.075,0,0],spec.wheelRadius,C.rubber,18,16);cylinder(g,[-.082,0,0],[.082,0,0],.14,C.steel,2,12);for(const side of [-1,1])for(let i=0;i<4;i++){const a=i*Math.PI/2;g.beam([side*.086,0,0],[side*.086,Math.cos(a)*.18,Math.sin(a)*.18],.014,C.roof,2,4);}cylinder(g,[-.096,0,0],[.096,0,0],.055,C.white,2,8);}
function finish(g){const data=new Float32Array(g.data);return {data,n:data.length/10,center:[0,1,0],radius:2.8};}
function build(Geometry){const make=fn=>{const g=new Geometry();fn(g);return finish(g);};return {engine:make(engine),blue:make(g=>coach(g,C.blue)),yellow:make(g=>coach(g,C.yellow)),red:make(g=>coach(g,C.red)),wheel:make(wheel),coupler:make(g=>cylinder(g,[0,0,0],[0,0,1],.035,C.roof,2,6))};}
function wheelPose(x,z,travel){const a=-travel/spec.wheelRadius,c=Math.cos(a),s=Math.sin(a);return [1,0,0,0,0,c,s,0,0,-s,c,0,x,spec.wheelRadius,z,1];}
const api={spec,centerLine,route,distances,length,sample,poses,make,update,blockedAt,centerDistance,clearsTree,applyGround,build,wheelPose};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkAvenueTrain=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-yesenin-shape.js ===
// Faceted relief sampled from the supplied scan; no scan colours or background.
(function(root){
'use strict';
const shape={"step":0.025,"x0":-0.575,"y0":0.205,"width":47,"height":55,"front":[null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.25,-0.25,-0.245,-0.24,-0.24,-0.22,-0.22,-0.22,-0.225,-0.235,-0.245,-0.24,-0.235,-0.22,-0.24,-0.24,-0.23,-0.225,-0.235,-0.245,-0.24,-0.245,-0.245,-0.25,-0.25,-0.25,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.01,-0.01,-0.005,-0.005,-0.005,0.0,0.0,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,0.0,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,-0.005,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.01,-0.01,-0.01,-0.015,-0.015,-0.01,-0.005,-0.005,-0.005,-0.01,-0.015,-0.015,-0.01,0.0,0.0,-0.005,0.0,-0.005,-0.005,0.0,-0.005,-0.01,-0.01,-0.02,-0.01,-0.005,-0.005,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.005,-0.01,-0.015,-0.015,-0.015,-0.015,-0.01,-0.005,-0.005,-0.03,-0.11,-0.105,-0.015,0.0,0.0,0.0,0.0,-0.005,-0.005,-0.005,-0.01,-0.025,-0.02,-0.055,-0.02,-0.005,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.01,-0.025,-0.03,-0.015,-0.01,-0.01,-0.01,-0.015,-0.11,-0.36,-0.35,-0.04,-0.005,-0.005,-0.005,-0.005,-0.005,-0.01,-0.01,-0.015,-0.025,-0.025,-0.03,-0.02,-0.005,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.01,-0.015,-0.015,-0.015,-0.01,-0.01,-0.01,-0.005,-0.025,-0.06,-0.06,-0.01,-0.005,-0.005,-0.005,-0.01,-0.01,-0.02,-0.045,-0.04,-0.01,-0.015,-0.015,-0.01,-0.005,-0.27,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.01,-0.01,-0.01,-0.015,-0.01,-0.01,-0.01,-0.005,-0.005,-0.01,-0.015,-0.01,-0.005,-0.005,-0.005,-0.01,-0.01,-0.015,-0.015,-0.01,-0.005,-0.025,-0.01,-0.005,-0.005,-0.01,-0.275,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.275,-0.01,-0.005,-0.005,-0.005,-0.01,-0.005,-0.005,-0.005,0.0,-0.005,0.005,0.005,0.005,0.005,0.0,0.005,0.005,0.005,0.005,0.005,0.005,0.005,0.01,0.015,0.015,0.01,0.015,-0.01,-0.27,-0.25,-0.24,-0.21,-0.21,-0.235,-0.225,null,null,null,null,null,-0.19,-0.215,-0.24,-0.245,-0.27,-0.27,-0.025,-0.005,0.0,0.005,0.02,0.015,0.02,0.02,0.025,0.03,0.035,0.045,0.05,0.055,0.055,0.055,0.055,0.055,0.05,0.05,0.055,0.055,0.075,0.08,0.095,0.095,0.09,0.085,0.085,0.075,0.075,0.08,0.09,0.055,0.03,0.03,-0.15,null,null,null,null,-0.235,-0.09,-0.045,-0.015,0.0,0.01,0.015,0.02,0.025,0.03,0.035,0.035,0.035,0.035,0.035,0.04,0.05,0.055,0.06,0.06,0.06,0.065,0.065,0.07,0.07,0.075,0.095,0.095,0.105,0.105,0.11,0.11,0.115,0.115,0.105,0.105,0.1,0.105,0.105,0.095,0.085,0.075,-0.125,null,null,null,null,-0.245,-0.06,-0.01,0.005,0.015,0.02,0.025,0.03,0.03,0.035,0.035,0.035,0.035,0.035,0.035,0.04,0.045,0.055,0.06,0.06,0.06,0.065,0.07,0.07,0.08,0.095,0.1,0.105,0.11,0.11,0.11,0.11,0.115,0.105,0.105,0.105,0.105,0.1,0.1,0.1,0.095,0.09,-0.145,null,null,null,null,-0.235,-0.03,0.005,0.01,0.02,0.02,0.025,0.03,0.03,0.03,0.03,0.03,0.03,0.03,0.03,0.035,0.035,0.04,0.045,0.055,0.06,0.06,0.06,0.065,0.075,0.08,0.09,0.1,0.105,0.11,0.11,0.105,0.105,0.105,0.105,0.105,0.105,0.1,0.1,0.1,0.095,0.095,-0.14,null,null,null,null,-0.23,-0.01,0.01,0.015,0.015,0.015,0.02,0.02,0.015,0.02,0.01,0.015,0.015,0.02,0.025,0.025,0.03,0.035,0.035,0.035,0.03,0.03,0.02,0.02,0.02,0.035,0.075,0.09,0.1,0.105,0.11,0.11,0.105,0.105,0.105,0.105,0.105,0.095,0.09,0.095,0.095,0.1,-0.08,null,null,null,null,-0.23,-0.005,0.005,0.01,0.015,0.01,0.005,-0.005,-0.02,-0.02,-0.02,-0.005,0.0,0.015,0.025,0.025,0.03,0.035,0.035,0.03,0.025,0.025,0.025,0.02,0.015,0.03,0.075,0.09,0.1,0.105,0.105,0.11,0.11,0.105,0.105,0.105,0.095,0.095,0.095,0.09,0.095,0.1,-0.15,null,null,null,null,-0.235,-0.005,0.0,0.01,0.005,0.0,-0.02,-0.03,-0.045,-0.03,-0.025,-0.015,0.0,0.015,0.025,0.025,0.03,0.03,0.03,0.03,0.035,0.04,0.04,0.045,0.04,0.055,0.08,0.09,0.1,0.105,0.1,0.105,0.105,0.105,0.105,0.105,0.1,0.1,0.1,0.095,0.095,0.1,-0.16,null,null,null,null,-0.245,-0.015,0.0,0.0,-0.005,-0.015,-0.03,-0.045,-0.05,-0.035,-0.02,-0.01,0.005,0.01,0.02,0.025,0.025,0.025,0.03,0.045,0.065,0.075,0.07,0.065,0.06,0.06,0.075,0.09,0.095,0.095,0.09,0.095,0.1,0.105,0.105,0.1,0.105,0.105,0.1,0.095,0.09,0.095,-0.165,null,null,null,null,-0.265,-0.025,-0.015,-0.015,-0.015,-0.025,-0.04,-0.055,-0.055,-0.04,-0.015,-0.005,0.01,0.02,0.025,0.025,0.025,0.03,0.045,0.065,0.08,0.09,0.09,0.085,0.075,0.07,0.075,0.085,0.09,0.09,0.09,0.09,0.09,0.095,0.1,0.1,0.1,0.1,0.095,0.09,0.09,0.095,-0.13,null,null,null,null,-0.28,-0.05,-0.03,-0.025,-0.025,-0.035,-0.05,-0.055,-0.06,-0.045,-0.015,0.0,0.015,0.02,0.025,0.025,0.03,0.035,0.06,0.08,0.085,0.095,0.095,0.09,0.08,0.07,0.07,0.08,0.08,0.085,0.085,0.085,0.085,0.09,0.095,0.1,0.1,0.1,0.095,0.09,0.09,0.095,-0.125,null,null,null,null,-0.295,-0.07,-0.05,-0.04,-0.04,-0.045,-0.055,-0.055,-0.055,-0.045,-0.01,0.01,0.015,0.02,0.025,0.025,0.03,0.035,0.065,0.085,0.095,0.1,0.1,0.09,0.075,0.065,0.065,0.07,0.075,0.075,0.07,0.07,0.08,0.085,0.09,0.095,0.1,0.1,0.095,0.09,0.095,0.1,-0.125,null,null,null,null,-0.305,-0.085,-0.065,-0.06,-0.055,-0.05,-0.05,-0.055,-0.05,-0.035,-0.01,0.005,0.015,0.025,0.025,0.03,0.03,0.035,0.065,0.085,0.095,0.1,0.1,0.09,0.07,0.06,0.06,0.06,0.055,0.06,0.06,0.06,0.065,0.065,0.07,0.09,0.095,0.1,0.095,0.085,0.09,0.095,-0.175,null,null,null,null,-0.32,-0.11,-0.09,-0.075,-0.06,-0.05,-0.05,-0.045,-0.04,-0.03,-0.015,0.0,0.01,0.02,0.02,0.025,0.025,0.035,0.07,0.085,0.085,0.095,0.095,0.08,0.065,0.05,0.045,0.045,0.045,0.05,0.05,0.05,0.035,0.03,0.04,0.075,0.085,0.095,0.095,0.095,0.095,0.095,-0.155,null,null,null,-0.34,-0.15,-0.13,-0.095,-0.075,-0.06,-0.05,-0.05,-0.045,-0.04,-0.03,-0.02,0.0,0.005,0.015,0.02,0.02,0.025,0.03,0.04,0.07,0.075,0.08,0.08,0.065,0.05,0.04,0.035,0.03,0.02,0.035,0.04,0.035,0.005,0.0,0.025,0.055,0.07,0.085,0.09,0.095,0.095,0.095,0.09,-0.17,null,null,-0.45,-0.205,-0.15,-0.1,-0.075,-0.06,-0.05,-0.05,-0.045,-0.04,-0.03,-0.02,-0.015,0.0,0.01,0.015,0.015,0.02,0.03,0.03,0.03,0.04,0.05,0.05,0.04,0.03,0.025,0.025,0.02,0.015,0.03,0.025,0.005,-0.005,-0.005,0.005,0.025,0.055,0.07,0.085,0.09,0.085,0.08,-0.215,null,null,null,-0.455,-0.225,-0.175,-0.11,-0.08,-0.065,-0.055,-0.055,-0.05,-0.045,-0.035,-0.025,-0.015,-0.005,0.005,0.005,0.01,0.01,0.025,0.03,0.025,0.035,0.04,0.035,0.01,0.01,0.015,0.015,0.005,0.015,0.015,-0.005,-0.01,-0.015,-0.005,-0.005,0.005,0.025,0.04,0.055,0.065,0.045,0.03,-0.255,null,null,null,-0.4,-0.24,-0.19,-0.12,-0.09,-0.065,-0.055,-0.055,-0.05,-0.05,-0.04,-0.025,-0.015,-0.01,-0.005,0.0,0.01,0.02,0.025,0.025,0.02,0.025,0.025,0.01,0.0,0.005,0.01,0.01,0.005,0.01,0.01,-0.015,-0.015,-0.015,-0.02,-0.035,-0.03,-0.01,0.01,0.01,0.02,0.015,-0.015,-0.28,null,null,null,-0.375,-0.255,-0.225,-0.14,-0.1,-0.07,-0.065,-0.065,-0.06,-0.055,-0.05,-0.035,-0.025,-0.015,-0.005,0.0,0.01,0.02,0.02,0.015,0.01,0.01,0.01,0.0,-0.005,0.0,0.005,0.005,0.005,0.005,0.0,-0.02,-0.025,-0.03,-0.04,-0.04,-0.04,-0.035,-0.03,-0.02,-0.01,-0.02,-0.04,-0.3,null,null,null,null,-0.39,-0.25,-0.165,-0.11,-0.085,-0.08,-0.075,-0.065,-0.065,-0.055,-0.045,-0.03,-0.025,-0.02,0.0,0.01,0.015,0.015,0.005,0.0,0.005,0.0,-0.01,-0.015,-0.005,0.0,0.0,0.0,0.0,-0.02,-0.03,-0.03,-0.04,-0.045,-0.045,-0.045,-0.05,-0.05,-0.045,-0.045,-0.055,-0.095,-0.345,null,null,null,null,-0.395,-0.26,-0.175,-0.12,-0.095,-0.085,-0.08,-0.075,-0.065,-0.045,-0.03,-0.03,-0.025,-0.015,0.0,0.005,0.005,-0.01,-0.015,-0.015,-0.01,-0.01,-0.02,-0.02,-0.01,-0.005,-0.005,-0.005,-0.01,-0.03,-0.035,-0.04,-0.045,-0.05,-0.06,-0.075,-0.08,-0.09,-0.1,-0.1,-0.135,-0.19,-0.225,-0.375,null,null,null,-0.395,-0.275,-0.25,-0.155,-0.11,-0.105,-0.095,-0.09,-0.06,-0.04,-0.02,-0.01,-0.01,-0.01,-0.005,-0.005,-0.02,-0.025,-0.025,-0.025,-0.025,-0.025,-0.03,-0.03,-0.015,-0.015,-0.02,-0.02,-0.02,-0.04,-0.045,-0.045,-0.055,-0.06,-0.07,-0.085,-0.1,-0.145,-0.175,-0.195,-0.225,-0.235,-0.25,-0.385,null,null,null,-0.4,-0.275,-0.275,-0.255,-0.175,-0.165,-0.15,-0.13,-0.1,-0.05,-0.03,-0.015,-0.015,-0.02,-0.02,-0.02,-0.03,-0.035,-0.035,-0.04,-0.04,-0.045,-0.045,-0.04,-0.025,-0.025,-0.035,-0.03,-0.035,-0.055,-0.065,-0.065,-0.075,-0.075,-0.08,-0.095,-0.13,-0.215,-0.235,-0.24,-0.25,-0.255,-0.395,null,null,null,null,-0.4,-0.28,-0.28,-0.28,-0.27,-0.27,-0.26,-0.19,-0.155,-0.11,-0.08,-0.065,-0.05,-0.075,-0.075,-0.06,-0.05,-0.045,-0.05,-0.1,-0.07,-0.055,-0.055,-0.05,-0.045,-0.045,-0.05,-0.05,-0.055,-0.075,-0.09,-0.08,-0.085,-0.095,-0.1,-0.13,-0.17,-0.24,-0.25,-0.255,-0.255,-0.265,-0.42,null,null,null,null,-0.405,-0.285,-0.28,-0.28,-0.28,-0.285,-0.285,-0.275,-0.26,-0.17,-0.125,-0.095,-0.095,-0.105,-0.085,-0.06,-0.05,-0.045,-0.08,-0.335,-0.1,-0.075,-0.075,-0.065,-0.06,-0.065,-0.075,-0.075,-0.085,-0.1,-0.115,-0.115,-0.125,-0.13,-0.125,-0.185,-0.245,-0.265,-0.27,-0.26,-0.26,-0.28,-0.44,null,null,null,-0.405,-0.295,-0.285,-0.28,-0.28,-0.28,-0.28,-0.285,-0.285,-0.285,-0.265,-0.185,-0.14,-0.12,-0.125,-0.09,-0.06,-0.045,-0.03,-0.04,-0.09,-0.065,-0.07,-0.09,-0.085,-0.085,-0.11,-0.11,-0.1,-0.13,-0.145,-0.145,-0.14,-0.155,-0.19,-0.185,-0.255,-0.275,-0.275,-0.27,-0.265,-0.27,-0.325,-0.455,null,null,null,-0.405,-0.29,-0.285,-0.28,-0.275,-0.275,-0.28,-0.28,-0.285,-0.285,-0.285,-0.275,-0.26,-0.16,-0.145,-0.095,-0.065,-0.035,-0.02,-0.02,-0.035,-0.055,-0.075,-0.105,-0.11,-0.13,-0.14,-0.135,-0.14,-0.195,-0.235,-0.225,-0.225,-0.25,-0.275,-0.275,-0.28,-0.28,-0.275,-0.27,-0.265,-0.28,-0.335,-0.46,null,null,null,null,-0.405,-0.28,-0.275,-0.275,-0.275,-0.275,-0.275,-0.28,-0.285,-0.285,-0.285,-0.28,-0.215,-0.18,-0.09,-0.06,-0.03,-0.01,-0.01,-0.02,-0.05,-0.075,-0.12,-0.135,-0.17,-0.195,-0.18,-0.2,-0.265,-0.285,-0.29,-0.29,-0.29,-0.285,-0.285,-0.28,-0.28,-0.275,-0.27,-0.27,-0.29,-0.35,-0.47,null,null,null,null,-0.405,-0.28,-0.275,-0.27,-0.27,-0.275,-0.275,-0.28,-0.285,-0.285,-0.285,-0.285,-0.275,-0.235,-0.09,-0.045,-0.005,0.03,0.035,0.015,-0.025,-0.07,-0.165,-0.18,-0.24,-0.245,-0.245,-0.28,-0.295,-0.295,-0.295,-0.295,-0.29,-0.285,-0.28,-0.28,-0.275,-0.275,-0.275,-0.275,-0.31,-0.375,-0.48,null,null,null,null,-0.405,-0.275,-0.27,-0.265,-0.27,-0.275,-0.275,-0.28,-0.285,-0.285,-0.285,-0.285,-0.255,-0.15,-0.08,-0.01,0.025,0.06,0.06,0.045,0.025,-0.065,-0.33,-0.275,-0.275,-0.28,-0.29,-0.295,-0.295,-0.29,-0.29,-0.29,-0.28,-0.28,-0.28,-0.28,-0.275,-0.275,-0.275,-0.28,-0.32,-0.375,-0.48,null,null,null,null,-0.4,-0.27,-0.265,-0.265,-0.27,-0.275,-0.275,-0.28,-0.28,-0.285,-0.285,-0.275,-0.21,-0.115,-0.045,0.01,0.035,0.06,0.06,0.055,0.04,-0.015,-0.155,-0.265,-0.29,-0.29,-0.29,-0.29,-0.29,-0.285,-0.285,-0.285,-0.28,-0.275,-0.275,-0.275,-0.275,-0.27,-0.275,-0.28,-0.305,-0.375,-0.47,null,null,null,null,-0.4,-0.27,-0.265,-0.265,-0.265,-0.27,-0.275,-0.28,-0.28,-0.28,-0.285,-0.265,-0.145,-0.095,-0.02,0.02,0.05,0.065,0.07,0.065,0.045,-0.005,-0.09,-0.16,-0.275,-0.29,-0.29,-0.29,-0.285,-0.285,-0.285,-0.28,-0.275,-0.275,-0.275,-0.275,-0.275,-0.27,-0.27,-0.28,-0.305,-0.37,-0.475,null,null,null,-0.4,-0.28,-0.27,-0.265,-0.265,-0.265,-0.27,-0.27,-0.275,-0.275,-0.275,-0.28,-0.245,-0.12,-0.085,-0.025,0.02,0.045,0.065,0.075,0.065,0.045,0.005,-0.06,-0.13,-0.25,-0.285,-0.28,-0.285,-0.28,-0.28,-0.28,-0.275,-0.275,-0.275,-0.27,-0.275,-0.275,-0.27,-0.27,-0.28,-0.31,-0.355,-0.47,null,null,null,null,-0.405,-0.27,-0.265,-0.26,-0.26,-0.265,-0.265,-0.27,-0.275,-0.275,-0.26,-0.13,-0.09,-0.065,-0.02,0.02,0.04,0.065,0.075,0.07,0.045,0.01,-0.025,-0.08,-0.13,-0.26,-0.28,-0.28,-0.28,-0.28,-0.275,-0.275,-0.275,-0.27,-0.27,-0.27,-0.27,-0.265,-0.27,-0.275,-0.3,-0.35,-0.455,null,null,null,null,-0.41,-0.285,-0.265,-0.26,-0.26,-0.26,-0.265,-0.27,-0.27,-0.27,-0.255,-0.11,-0.075,-0.05,-0.01,0.02,0.035,0.05,0.07,0.07,0.04,0.02,-0.015,-0.055,-0.09,-0.23,-0.27,-0.275,-0.275,-0.275,-0.27,-0.265,-0.265,-0.27,-0.27,-0.265,-0.265,-0.265,-0.265,-0.27,-0.285,-0.325,-0.435,null,null,null,null,-0.415,-0.305,-0.275,-0.265,-0.26,-0.26,-0.26,-0.27,-0.27,-0.27,-0.25,-0.095,-0.055,-0.035,-0.005,0.025,0.045,0.05,0.06,0.055,0.04,0.03,0.005,-0.02,-0.065,-0.125,-0.255,-0.27,-0.27,-0.27,-0.27,-0.265,-0.265,-0.27,-0.27,-0.265,-0.265,-0.265,-0.265,-0.265,-0.27,-0.305,-0.435,null,null,null,null,-0.425,-0.325,-0.295,-0.27,-0.265,-0.26,-0.26,-0.265,-0.27,-0.27,-0.25,-0.09,-0.045,-0.02,-0.005,0.025,0.045,0.05,0.05,0.045,0.045,0.04,0.025,0.0,-0.055,-0.12,-0.255,-0.27,-0.27,-0.27,-0.265,-0.26,-0.265,-0.265,-0.27,-0.265,-0.26,-0.26,-0.265,-0.265,-0.27,-0.295,-0.425,null,null,null,null,-0.44,-0.345,-0.315,-0.3,-0.275,-0.27,-0.265,-0.27,-0.27,-0.27,-0.25,-0.105,-0.04,-0.01,0.0,0.01,0.03,0.045,0.045,0.05,0.055,0.05,0.035,0.01,-0.065,-0.23,-0.265,-0.27,-0.27,-0.265,-0.26,-0.26,-0.265,-0.265,-0.265,-0.26,-0.26,-0.26,-0.26,-0.26,-0.265,-0.29,-0.325,-0.42,null,null,null,-0.45,-0.38,-0.34,-0.32,-0.295,-0.29,-0.28,-0.28,-0.275,-0.27,-0.27,-0.23,-0.055,-0.005,0.01,0.015,0.025,0.035,0.05,0.055,0.055,0.05,0.04,0.0,-0.11,-0.255,-0.265,-0.27,-0.27,-0.265,-0.265,-0.26,-0.26,-0.265,-0.265,-0.26,-0.26,-0.26,-0.26,-0.26,-0.265,-0.285,-0.315,-0.42,null,null,null,null,-0.47,-0.455,-0.36,-0.325,-0.32,-0.305,-0.3,-0.29,-0.28,-0.28,-0.26,-0.08,-0.01,0.01,0.015,0.025,0.035,0.045,0.055,0.055,0.045,0.03,-0.05,-0.135,-0.255,-0.27,-0.27,-0.265,-0.265,-0.26,-0.26,-0.26,-0.265,-0.265,-0.26,-0.26,-0.26,-0.26,-0.26,-0.265,-0.285,-0.32,-0.405,null,null,null,null,null,null,-0.47,-0.375,-0.35,-0.34,-0.33,-0.325,-0.32,-0.295,-0.28,-0.16,-0.05,-0.015,0.0,0.015,0.03,0.04,0.045,0.035,0.025,0.0,-0.12,-0.215,-0.265,-0.27,-0.27,-0.265,-0.265,-0.26,-0.26,-0.26,-0.265,-0.265,-0.26,-0.26,-0.265,-0.265,-0.265,-0.285,-0.315,-0.335,-0.39,null,null,null,null,null,null,null,-0.465,-0.47,-0.395,-0.37,-0.355,-0.365,-0.335,-0.335,-0.31,-0.13,-0.065,-0.05,-0.01,0.005,0.015,0.025,0.02,-0.005,-0.1,-0.255,-0.27,-0.27,-0.27,-0.27,-0.265,-0.265,-0.26,-0.26,-0.26,-0.265,-0.27,-0.265,-0.27,-0.275,-0.28,-0.29,-0.405,-0.39,-0.39,null,null,null,null,null,null,null,null,null,null,-0.475,-0.465,-0.46,-0.47,-0.48,-0.55,-0.525,-0.39,-0.18,-0.14,-0.065,-0.035,-0.03,-0.04,-0.065,-0.165,-0.265,-0.315,-0.31,-0.29,-0.29,-0.285,-0.27,-0.275,-0.29,-0.275,-0.27,-0.28,-0.305,-0.3,-0.31,-0.43,-0.43,-0.42,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.575,-0.565,-0.545,-0.525,-0.14,-0.085,-0.08,-0.12,-0.185,-0.47,-0.4,-0.435,-0.55,-0.5,-0.485,-0.335,-0.3,-0.355,-0.485,-0.34,-0.32,-0.335,-0.455,-0.49,-0.43,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.37,-0.095,-0.155,-0.42,-0.47,-0.56,-0.5,-0.52,null,null,null,-0.46,-0.305,-0.365,-0.545,-0.455,-0.44,-0.455,-0.525,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.375,-0.505,-0.54,-0.545,null,null,null,null,null,null,-0.46,-0.44,-0.475,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null],"back":[null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.25,-0.25,-0.245,-0.24,-0.24,-0.22,-0.22,-0.22,-0.225,-0.235,-0.245,-0.24,-0.235,-0.22,-0.24,-0.24,-0.23,-0.225,-0.235,-0.245,-0.24,-0.245,-0.245,-0.25,-0.25,-0.25,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.49,-0.49,-0.485,-0.485,-0.445,-0.15,-0.105,-0.085,-0.13,-0.34,-0.455,-0.42,-0.43,-0.19,-0.43,-0.445,-0.295,-0.135,-0.355,-0.47,-0.475,-0.465,-0.48,-0.485,-0.49,-0.495,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.49,-0.49,-0.485,-0.475,-0.46,-0.435,-0.32,-0.285,-0.09,-0.325,-0.415,-0.47,-0.475,-0.48,-0.43,-0.455,-0.39,-0.1,-0.08,-0.37,-0.455,-0.435,-0.26,-0.42,-0.47,-0.49,-0.495,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.49,-0.49,-0.48,-0.39,-0.285,-0.255,-0.155,-0.325,-0.145,-0.435,-0.48,-0.48,-0.44,-0.47,-0.4,-0.39,-0.385,-0.13,-0.185,-0.42,-0.46,-0.45,-0.26,-0.4,-0.47,-0.49,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.495,-0.49,-0.475,-0.44,-0.45,-0.445,-0.47,-0.45,-0.485,-0.49,-0.485,-0.435,-0.46,-0.45,-0.45,-0.47,-0.445,-0.45,-0.485,-0.485,-0.47,-0.425,-0.295,-0.425,-0.49,-0.25,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.495,-0.495,-0.49,-0.49,-0.485,-0.49,-0.49,-0.49,-0.49,-0.49,-0.49,-0.48,-0.48,-0.47,-0.445,-0.485,-0.49,-0.485,-0.485,-0.475,-0.43,-0.43,-0.435,-0.475,-0.49,-0.27,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.25,-0.49,-0.49,-0.49,-0.49,-0.5,-0.505,-0.495,-0.495,-0.49,-0.49,-0.49,-0.49,-0.48,-0.43,-0.475,-0.49,-0.495,-0.49,-0.475,-0.435,-0.475,-0.485,-0.485,-0.49,-0.495,-0.495,-0.275,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.275,-0.5,-0.495,-0.5,-0.5,-0.505,-0.515,-0.525,-0.525,-0.52,-0.505,-0.51,-0.51,-0.505,-0.51,-0.505,-0.51,-0.52,-0.52,-0.52,-0.515,-0.5,-0.505,-0.51,-0.505,-0.5,-0.495,-0.49,-0.485,-0.27,-0.25,-0.24,-0.21,-0.21,-0.235,-0.225,null,null,null,null,null,-0.19,-0.215,-0.24,-0.245,-0.27,-0.27,-0.535,-0.535,-0.535,-0.535,-0.54,-0.545,-0.55,-0.55,-0.55,-0.55,-0.55,-0.545,-0.545,-0.545,-0.54,-0.54,-0.535,-0.535,-0.535,-0.53,-0.525,-0.525,-0.52,-0.52,-0.515,-0.51,-0.505,-0.495,-0.495,-0.485,-0.47,-0.45,-0.435,-0.42,-0.39,-0.36,-0.15,null,null,null,null,-0.235,-0.395,-0.435,-0.47,-0.505,-0.53,-0.54,-0.555,-0.56,-0.56,-0.565,-0.565,-0.57,-0.57,-0.57,-0.57,-0.57,-0.57,-0.565,-0.56,-0.56,-0.555,-0.55,-0.55,-0.545,-0.54,-0.54,-0.535,-0.53,-0.53,-0.525,-0.52,-0.51,-0.51,-0.5,-0.495,-0.485,-0.475,-0.455,-0.445,-0.42,-0.38,-0.125,null,null,null,null,-0.245,-0.425,-0.455,-0.49,-0.525,-0.54,-0.555,-0.565,-0.565,-0.575,-0.58,-0.58,-0.58,-0.58,-0.58,-0.58,-0.58,-0.58,-0.575,-0.57,-0.565,-0.565,-0.56,-0.555,-0.55,-0.55,-0.55,-0.545,-0.54,-0.535,-0.53,-0.53,-0.525,-0.515,-0.505,-0.5,-0.495,-0.485,-0.47,-0.455,-0.435,-0.4,-0.145,null,null,null,null,-0.235,-0.435,-0.47,-0.5,-0.53,-0.55,-0.565,-0.575,-0.58,-0.58,-0.585,-0.59,-0.59,-0.59,-0.59,-0.59,-0.59,-0.59,-0.59,-0.585,-0.58,-0.575,-0.57,-0.565,-0.56,-0.555,-0.555,-0.555,-0.55,-0.545,-0.54,-0.54,-0.535,-0.525,-0.515,-0.51,-0.505,-0.495,-0.48,-0.465,-0.45,-0.415,-0.14,null,null,null,null,-0.23,-0.44,-0.485,-0.515,-0.535,-0.555,-0.57,-0.58,-0.585,-0.59,-0.595,-0.595,-0.595,-0.595,-0.595,-0.595,-0.595,-0.595,-0.595,-0.595,-0.595,-0.59,-0.585,-0.58,-0.575,-0.57,-0.565,-0.56,-0.555,-0.555,-0.55,-0.54,-0.535,-0.53,-0.525,-0.52,-0.51,-0.5,-0.49,-0.48,-0.46,-0.415,-0.08,null,null,null,null,-0.23,-0.465,-0.495,-0.52,-0.54,-0.56,-0.575,-0.58,-0.585,-0.595,-0.6,-0.6,-0.6,-0.605,-0.6,-0.6,-0.6,-0.6,-0.6,-0.6,-0.6,-0.6,-0.59,-0.585,-0.585,-0.58,-0.575,-0.57,-0.565,-0.56,-0.555,-0.55,-0.545,-0.54,-0.53,-0.53,-0.52,-0.515,-0.505,-0.495,-0.47,-0.44,-0.15,null,null,null,null,-0.235,-0.475,-0.5,-0.525,-0.545,-0.565,-0.575,-0.585,-0.59,-0.6,-0.605,-0.605,-0.605,-0.61,-0.61,-0.605,-0.605,-0.605,-0.605,-0.605,-0.605,-0.605,-0.6,-0.595,-0.59,-0.585,-0.585,-0.575,-0.57,-0.57,-0.565,-0.56,-0.555,-0.55,-0.545,-0.535,-0.525,-0.52,-0.515,-0.5,-0.475,-0.45,-0.16,null,null,null,null,-0.245,-0.49,-0.515,-0.535,-0.55,-0.565,-0.575,-0.585,-0.595,-0.6,-0.61,-0.61,-0.615,-0.615,-0.615,-0.61,-0.61,-0.61,-0.61,-0.605,-0.605,-0.605,-0.605,-0.6,-0.6,-0.595,-0.595,-0.59,-0.585,-0.575,-0.57,-0.565,-0.56,-0.555,-0.55,-0.545,-0.535,-0.53,-0.52,-0.51,-0.49,-0.46,-0.165,null,null,null,null,-0.265,-0.51,-0.525,-0.54,-0.55,-0.565,-0.58,-0.585,-0.595,-0.605,-0.61,-0.615,-0.62,-0.615,-0.615,-0.615,-0.615,-0.615,-0.61,-0.61,-0.61,-0.61,-0.605,-0.605,-0.605,-0.605,-0.6,-0.6,-0.595,-0.59,-0.585,-0.575,-0.57,-0.565,-0.56,-0.555,-0.545,-0.54,-0.53,-0.52,-0.5,-0.465,-0.13,null,null,null,null,-0.28,-0.515,-0.53,-0.545,-0.555,-0.57,-0.58,-0.585,-0.595,-0.605,-0.61,-0.615,-0.62,-0.62,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.61,-0.61,-0.61,-0.61,-0.61,-0.605,-0.605,-0.6,-0.6,-0.595,-0.585,-0.58,-0.575,-0.57,-0.565,-0.555,-0.545,-0.54,-0.53,-0.51,-0.475,-0.125,null,null,null,null,-0.295,-0.52,-0.53,-0.55,-0.555,-0.57,-0.58,-0.59,-0.6,-0.61,-0.61,-0.615,-0.615,-0.62,-0.62,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.61,-0.61,-0.61,-0.61,-0.61,-0.61,-0.61,-0.605,-0.605,-0.6,-0.595,-0.59,-0.585,-0.58,-0.57,-0.565,-0.555,-0.545,-0.54,-0.52,-0.48,-0.125,null,null,null,null,-0.305,-0.52,-0.53,-0.55,-0.555,-0.565,-0.58,-0.59,-0.6,-0.605,-0.61,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.62,-0.615,-0.615,-0.615,-0.615,-0.61,-0.615,-0.615,-0.615,-0.61,-0.615,-0.61,-0.605,-0.61,-0.605,-0.6,-0.6,-0.595,-0.585,-0.575,-0.565,-0.555,-0.545,-0.525,-0.495,-0.175,null,null,null,null,-0.32,-0.52,-0.53,-0.545,-0.555,-0.565,-0.575,-0.585,-0.595,-0.605,-0.61,-0.615,-0.615,-0.615,-0.62,-0.62,-0.62,-0.62,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.62,-0.615,-0.615,-0.615,-0.615,-0.61,-0.61,-0.615,-0.615,-0.61,-0.605,-0.595,-0.585,-0.575,-0.565,-0.555,-0.535,-0.505,-0.155,null,null,null,-0.34,-0.515,-0.525,-0.535,-0.54,-0.55,-0.565,-0.575,-0.585,-0.595,-0.605,-0.615,-0.62,-0.615,-0.615,-0.62,-0.62,-0.62,-0.62,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.62,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.615,-0.62,-0.62,-0.615,-0.61,-0.6,-0.585,-0.575,-0.56,-0.545,-0.52,-0.44,-0.17,null,null,-0.45,-0.52,-0.525,-0.53,-0.54,-0.55,-0.56,-0.57,-0.585,-0.595,-0.61,-0.615,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.615,-0.615,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.615,-0.615,-0.615,-0.615,-0.62,-0.62,-0.625,-0.625,-0.625,-0.625,-0.62,-0.615,-0.6,-0.59,-0.575,-0.555,-0.53,-0.215,null,null,null,-0.455,-0.515,-0.525,-0.53,-0.54,-0.55,-0.56,-0.575,-0.585,-0.6,-0.61,-0.615,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.625,-0.62,-0.62,-0.615,-0.615,-0.615,-0.615,-0.615,-0.62,-0.62,-0.625,-0.625,-0.63,-0.63,-0.63,-0.625,-0.62,-0.61,-0.6,-0.585,-0.565,-0.545,-0.255,null,null,null,-0.4,-0.515,-0.52,-0.53,-0.54,-0.55,-0.56,-0.575,-0.585,-0.595,-0.605,-0.615,-0.615,-0.615,-0.615,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.615,-0.615,-0.615,-0.615,-0.62,-0.62,-0.625,-0.63,-0.635,-0.635,-0.635,-0.63,-0.625,-0.62,-0.61,-0.595,-0.57,-0.55,-0.28,null,null,null,-0.375,-0.51,-0.525,-0.53,-0.54,-0.55,-0.56,-0.575,-0.58,-0.59,-0.605,-0.61,-0.615,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.62,-0.62,-0.62,-0.62,-0.625,-0.625,-0.63,-0.635,-0.635,-0.635,-0.635,-0.63,-0.625,-0.615,-0.595,-0.575,-0.55,-0.3,null,null,null,null,-0.39,-0.525,-0.54,-0.545,-0.555,-0.56,-0.57,-0.58,-0.59,-0.6,-0.615,-0.62,-0.62,-0.62,-0.625,-0.625,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.63,-0.635,-0.64,-0.64,-0.64,-0.64,-0.635,-0.625,-0.62,-0.6,-0.575,-0.55,-0.345,null,null,null,null,-0.395,-0.525,-0.535,-0.545,-0.55,-0.56,-0.57,-0.58,-0.59,-0.605,-0.615,-0.62,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.635,-0.64,-0.64,-0.645,-0.645,-0.645,-0.64,-0.63,-0.62,-0.605,-0.58,-0.55,-0.525,-0.375,null,null,null,-0.395,-0.53,-0.535,-0.545,-0.555,-0.565,-0.575,-0.585,-0.595,-0.605,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.635,-0.645,-0.64,-0.645,-0.645,-0.645,-0.64,-0.635,-0.625,-0.6,-0.58,-0.55,-0.525,-0.385,null,null,null,-0.4,-0.525,-0.535,-0.55,-0.555,-0.565,-0.575,-0.585,-0.595,-0.605,-0.615,-0.62,-0.625,-0.625,-0.625,-0.63,-0.63,-0.625,-0.625,-0.63,-0.63,-0.63,-0.625,-0.625,-0.625,-0.63,-0.63,-0.625,-0.625,-0.63,-0.635,-0.64,-0.645,-0.645,-0.645,-0.645,-0.645,-0.64,-0.63,-0.6,-0.575,-0.545,-0.395,null,null,null,null,-0.4,-0.525,-0.54,-0.55,-0.56,-0.565,-0.575,-0.585,-0.595,-0.605,-0.615,-0.62,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.635,-0.63,-0.63,-0.63,-0.625,-0.63,-0.625,-0.625,-0.63,-0.63,-0.635,-0.645,-0.645,-0.65,-0.65,-0.645,-0.645,-0.635,-0.625,-0.605,-0.575,-0.545,-0.42,null,null,null,null,-0.405,-0.53,-0.54,-0.55,-0.56,-0.565,-0.575,-0.585,-0.595,-0.605,-0.62,-0.62,-0.62,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.635,-0.645,-0.65,-0.65,-0.65,-0.65,-0.645,-0.64,-0.62,-0.605,-0.575,-0.545,-0.44,null,null,null,-0.405,-0.52,-0.53,-0.545,-0.55,-0.56,-0.565,-0.575,-0.585,-0.595,-0.605,-0.62,-0.62,-0.62,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.62,-0.625,-0.625,-0.63,-0.63,-0.64,-0.645,-0.65,-0.65,-0.65,-0.645,-0.64,-0.625,-0.6,-0.575,-0.545,-0.455,null,null,null,-0.405,-0.52,-0.53,-0.54,-0.55,-0.555,-0.565,-0.58,-0.585,-0.595,-0.605,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.635,-0.645,-0.65,-0.65,-0.65,-0.65,-0.645,-0.64,-0.625,-0.6,-0.57,-0.54,-0.46,null,null,null,null,-0.405,-0.53,-0.54,-0.545,-0.555,-0.565,-0.58,-0.585,-0.6,-0.605,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.635,-0.645,-0.65,-0.645,-0.65,-0.65,-0.645,-0.635,-0.615,-0.59,-0.57,-0.54,-0.47,null,null,null,null,-0.405,-0.53,-0.54,-0.55,-0.555,-0.565,-0.58,-0.585,-0.6,-0.605,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.635,-0.645,-0.645,-0.645,-0.645,-0.645,-0.64,-0.63,-0.615,-0.595,-0.575,-0.55,-0.48,null,null,null,null,-0.405,-0.535,-0.54,-0.55,-0.56,-0.57,-0.58,-0.585,-0.595,-0.6,-0.61,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.635,-0.64,-0.64,-0.64,-0.64,-0.635,-0.63,-0.62,-0.605,-0.595,-0.575,-0.55,-0.48,null,null,null,null,-0.4,-0.53,-0.54,-0.545,-0.56,-0.57,-0.58,-0.585,-0.595,-0.6,-0.61,-0.62,-0.62,-0.625,-0.625,-0.625,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.635,-0.635,-0.635,-0.635,-0.635,-0.63,-0.625,-0.615,-0.605,-0.59,-0.57,-0.545,-0.47,null,null,null,null,-0.4,-0.53,-0.54,-0.545,-0.555,-0.565,-0.575,-0.58,-0.59,-0.6,-0.61,-0.615,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.63,-0.635,-0.635,-0.63,-0.625,-0.625,-0.615,-0.605,-0.6,-0.585,-0.57,-0.55,-0.475,null,null,null,-0.4,-0.515,-0.53,-0.54,-0.545,-0.555,-0.565,-0.57,-0.58,-0.585,-0.6,-0.61,-0.61,-0.62,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.625,-0.63,-0.63,-0.635,-0.635,-0.63,-0.625,-0.62,-0.615,-0.61,-0.6,-0.595,-0.585,-0.57,-0.55,-0.47,null,null,null,null,-0.405,-0.525,-0.535,-0.545,-0.555,-0.56,-0.57,-0.58,-0.59,-0.595,-0.605,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.635,-0.635,-0.63,-0.625,-0.615,-0.61,-0.605,-0.6,-0.595,-0.58,-0.56,-0.535,-0.455,null,null,null,null,-0.41,-0.52,-0.535,-0.545,-0.555,-0.56,-0.565,-0.575,-0.585,-0.59,-0.605,-0.61,-0.615,-0.62,-0.62,-0.625,-0.625,-0.63,-0.63,-0.625,-0.625,-0.625,-0.63,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.635,-0.63,-0.625,-0.615,-0.61,-0.605,-0.595,-0.585,-0.575,-0.555,-0.535,-0.435,null,null,null,null,-0.415,-0.51,-0.53,-0.545,-0.555,-0.56,-0.565,-0.575,-0.585,-0.59,-0.6,-0.605,-0.61,-0.62,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.63,-0.63,-0.63,-0.63,-0.63,-0.63,-0.62,-0.615,-0.605,-0.6,-0.595,-0.58,-0.565,-0.545,-0.53,-0.435,null,null,null,null,-0.425,-0.505,-0.53,-0.54,-0.55,-0.555,-0.565,-0.575,-0.58,-0.59,-0.595,-0.605,-0.61,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.61,-0.605,-0.595,-0.59,-0.575,-0.57,-0.545,-0.525,-0.425,null,null,null,null,-0.44,-0.51,-0.53,-0.54,-0.545,-0.555,-0.565,-0.575,-0.58,-0.585,-0.59,-0.6,-0.605,-0.61,-0.615,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.615,-0.61,-0.6,-0.595,-0.585,-0.575,-0.57,-0.55,-0.525,-0.505,-0.42,null,null,null,-0.45,-0.51,-0.525,-0.535,-0.545,-0.555,-0.56,-0.57,-0.575,-0.58,-0.59,-0.595,-0.605,-0.605,-0.61,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.625,-0.625,-0.625,-0.625,-0.62,-0.62,-0.615,-0.61,-0.61,-0.605,-0.59,-0.58,-0.57,-0.555,-0.54,-0.525,-0.495,-0.42,null,null,null,null,-0.47,-0.455,-0.535,-0.54,-0.55,-0.56,-0.565,-0.57,-0.58,-0.585,-0.595,-0.6,-0.605,-0.61,-0.61,-0.62,-0.625,-0.63,-0.63,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.625,-0.625,-0.625,-0.62,-0.62,-0.615,-0.61,-0.61,-0.61,-0.605,-0.585,-0.575,-0.56,-0.55,-0.535,-0.52,-0.485,-0.405,null,null,null,null,null,null,-0.47,-0.54,-0.545,-0.55,-0.565,-0.57,-0.575,-0.58,-0.585,-0.595,-0.6,-0.605,-0.61,-0.61,-0.62,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.625,-0.62,-0.62,-0.62,-0.62,-0.615,-0.615,-0.61,-0.61,-0.61,-0.605,-0.6,-0.575,-0.56,-0.55,-0.54,-0.525,-0.505,-0.45,-0.39,null,null,null,null,null,null,null,-0.465,-0.47,-0.55,-0.555,-0.565,-0.575,-0.58,-0.585,-0.59,-0.59,-0.6,-0.605,-0.605,-0.605,-0.61,-0.61,-0.615,-0.62,-0.62,-0.62,-0.615,-0.61,-0.61,-0.605,-0.615,-0.61,-0.605,-0.605,-0.605,-0.6,-0.595,-0.585,-0.57,-0.56,-0.545,-0.52,-0.405,-0.39,-0.39,null,null,null,null,null,null,null,null,null,null,-0.475,-0.465,-0.46,-0.47,-0.48,-0.55,-0.585,-0.59,-0.595,-0.595,-0.595,-0.6,-0.6,-0.6,-0.605,-0.61,-0.595,-0.6,-0.6,-0.595,-0.59,-0.59,-0.595,-0.595,-0.595,-0.59,-0.59,-0.585,-0.585,-0.575,-0.555,-0.43,-0.43,-0.42,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.575,-0.565,-0.545,-0.525,-0.595,-0.59,-0.585,-0.585,-0.585,-0.585,-0.585,-0.59,-0.55,-0.5,-0.485,-0.58,-0.575,-0.58,-0.58,-0.56,-0.56,-0.575,-0.575,-0.49,-0.43,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.37,-0.59,-0.58,-0.58,-0.58,-0.56,-0.5,-0.52,null,null,null,-0.46,-0.575,-0.58,-0.545,-0.455,-0.44,-0.455,-0.525,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,-0.375,-0.505,-0.54,-0.545,null,null,null,null,null,null,-0.46,-0.44,-0.475,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null]};
if(typeof module!=='undefined'&&module.exports)module.exports=shape;else root.ParkYeseninShape=shape;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-scanned-landmarks.js ===
// Lightweight solid landmarks adapted from the user's October 27 scans.
(function(root){
'use strict';
const Shape=typeof module!=='undefined'&&module.exports?require('./park-yesenin-shape.js'):root.ParkYeseninShape;
const barriers={start:[43.6,-396.2],step:[-5.1,1.05],count:11,height:1.06,radius:.022,footRadius:.44};
// The user's panorama/map places the relief south of the east cross path, facing NNW.
const yesenin={at:[98,-234],yaw:2.75,height:3.2,pedestal:[.67,1.94,.52],plaque:[1.5,-.05],
 site:[[-3.2,-1.8],[3.2,-1.8],[3.2,5.2],[1.6,7.8],[-2.1,7.9],[-3.6,5.6]],
 approach:[[-1.7,7.2],[1.8,7.2],[1.2,8.0],[-1.7,8.0]],
 lawn:[[-3.05,3.55],[-1.02,3.55],[-1.02,5.75],[-3.05,5.75]],lamp:[-2.65,6.35]};
function world(u,v){const c=Math.cos(yesenin.yaw),s=Math.sin(yesenin.yaw);return [yesenin.at[0]+c*u-s*v,yesenin.at[1]+s*u+c*v];}
function local(x,z){const c=Math.cos(yesenin.yaw),s=Math.sin(yesenin.yaw),dx=x-yesenin.at[0],dz=z-yesenin.at[1];return [c*dx+s*dz,-s*dx+c*dz];}
function inside(p,x,z){let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>z)!==(p[j][1]>z)&&x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0])hit=!hit;return hit;}
function inSite(x,z){const p=local(x,z);return inside(yesenin.site,...p)||inside(yesenin.approach,...p);}
function sites(){return Array.from({length:barriers.count},(_,i)=>barriers.start.map((v,k)=>v+barriers.step[k]*i));}
function entries(){
 const row=sites(),c=row[Math.floor(row.length/2)],out=[{id:'plaza-barriers',kind:'plazaBarriers',cx:c[0],cz:c[1],pts:row}];
 out.push({id:'yesenin',kind:'yesenin',cx:yesenin.at[0],cz:yesenin.at[1],yaw:yesenin.yaw},
  {id:'yesenin-site',kind:'yeseninSite',cx:yesenin.at[0],cz:yesenin.at[1],yaw:yesenin.yaw,pts:yesenin.site.map(p=>world(...p))});
 return out;
}
function frame(g,e){
 const c=Math.cos(e.yaw||0),s=Math.sin(e.yaw||0),at=(x,y,z)=>[e.cx+c*x-s*z,y,e.cz+s*x+c*z];
 return {at,beam:(a,b,r,col,mat=2,n=6)=>g.beam(at(...a),at(...b),r,col,mat,n),
  tri:(a,b,c,col,mat=1)=>g.tri(at(...a),at(...b),at(...c),col,mat),
  box:(x,y,z,w,h,d,col,mat=1)=>{
   const p=[[x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2]],up=p=>[p[0],p[1]+h,p[2]];
   for(let i=0;i<4;i++)g.quad(at(...p[(i+1)%4]),at(...p[i]),at(...up(p[i])),at(...up(p[(i+1)%4])),col,mat);
   g.quad(at(...up(p[0])),at(...up(p[3])),at(...up(p[2])),at(...up(p[1])),col,mat);
  }};
}
function plazaBarriers(g){
 const yaw=Math.atan2(barriers.step[1],barriers.step[0]),red=[.66,.09,.11];
 for(const [cx,cz] of sites())for(const angle of [yaw,yaw+Math.PI/2]){
  const t=frame(g,{cx,cz,yaw:angle}),path=[[-.43,.018,0],[-.18,.96,0]];
  for(let k=1;k<=3;k++){const a=Math.PI-(Math.PI/2)*k/3;path.push([-.10+.08*Math.cos(a),.96+.08*Math.sin(a),0]);}
  path.push([.10,1.04,0]);
  for(let k=1;k<=3;k++){const a=Math.PI/2-(Math.PI/2)*k/3;path.push([.10+.08*Math.cos(a),.96+.08*Math.sin(a),0]);}
  path.push([.43,.018,0]);
  for(let i=1;i<path.length;i++)t.beam(path[i-1],path[i],barriers.radius,red);
 }
}
const glyphs={
 'Е':[[1,1,0,1],[0,1,0,0],[0,0,1,0],[0,.5,.8,.5]],
 'С':[[1,1,0,1],[0,1,0,0],[0,0,1,0]],
 'Н':[[0,0,0,1],[1,0,1,1],[0,.5,1,.5]],
 'И':[[0,0,0,1],[0,0,1,1],[1,1,1,0]]
};
function inscription(t){
 const word='ЕСЕНИН',h=.065,w=.036,gap=.011,start=-(word.length*(w+gap)-gap)/2;
 for(let i=0;i<word.length;i++)for(const [a,b,c,d] of glyphs[word[i]])t.beam([start+i*(w+gap)+a*w,1.59+b*h,.283],[start+i*(w+gap)+c*w,1.59+d*h,.283],.0022,[.40,.40,.36],7,4);
}
function sculpture(g,e){
 const t=frame(g,e),stone=[.83,.82,.76],ivory=[.85,.85,.80];
 t.box(0,0,0,.85,.10,.72,[.63,.63,.57]);
 t.box(0,.10,0,...[yesenin.pedestal[0],yesenin.pedestal[1]-.10,yesenin.pedestal[2]],stone);
 t.box(0,1.92,0,.73,.055,.58,stone);
 t.box(0,1.52,.269,.43,.22,.018,[.77,.77,.70]);
 inscription(t);
 const {width:w,height:h,step,x0,y0,front,back}=Shape;
 const point=(i,surface)=>[x0+(i%w)*step+.02,y0+Math.floor(i/w)*step+1.68,surface[i]+.245];
 function face(indices,surface,reverse){
  if(indices.some(i=>surface[i]===null))return;
  const p=indices.map(i=>point(i,surface));if(reverse)p.reverse();
  t.tri(...p,ivory);
 }
 for(let j=0;j<h-1;j++)for(let i=0;i<w-1;i++){
  const a=j*w+i,b=a+1,c=a+w,d=c+1;
  // Alternate diagonals avoid a repeated vertical staircase across the face.
  const triangles=(i+j)%2?[[a,b,c],[b,d,c]]:[[a,b,d],[a,d,c]];
  for(const triangle of triangles){face(triangle,front,false);face(triangle,back,true);}
 }
}
function site(g,e){
 const t=frame(g,e),stone=[.79,.79,.73],edge=[.60,.60,.54];
 // The low perimeter stops at the open approach to the cross path.
 for(let i=0;i<yesenin.site.length;i++){
  if(i===3)continue;
  const a=yesenin.site[i],b=yesenin.site[(i+1)%yesenin.site.length];
  t.beam([a[0],.055,a[1]],[b[0],.055,b[1]],.055,edge,1,4);
 }
 for(let i=0;i<yesenin.lawn.length;i++){
  const a=yesenin.lawn[i],b=yesenin.lawn[(i+1)%yesenin.lawn.length];
  t.beam([a[0],.045,a[1]],[b[0],.045,b[1]],.035,edge,1,4);
 }
 const [lu,lv]=yesenin.lamp;
 t.beam([lu,.03,lv],[lu,6.05,lv],.055,[.28,.33,.30],2,8);
 t.beam([lu,5.96,lv],[lu+.60,6.20,lv],.038,[.28,.33,.30],2,6);
 t.box(lu+.60,6.16,lv,.48,.10,.23,[.72,.73,.66],2);
 const [x,z]=yesenin.plaque,p=[[-.31,.13],[.31,.13],[.31,.54],[.19,.64],[-.15,.69],[-.31,.57]];
 t.box(x,0,z,.71,.10,.43,[.59,.59,.53]);
 for(let i=1;i<p.length-1;i++){
  t.tri([x+p[0][0],p[0][1],z+.10],[x+p[i][0],p[i][1],z+.10],[x+p[i+1][0],p[i+1][1],z+.10],stone);
  t.tri([x+p[0][0],p[0][1],z-.10],[x+p[i+1][0],p[i+1][1],z-.10],[x+p[i][0],p[i][1],z-.10],stone);
 }
 for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length],A=[x+a[0],a[1],z-.10],B=[x+b[0],b[1],z-.10],C=[x+b[0],b[1],z+.10],D=[x+a[0],a[1],z+.10];
  t.tri(A,B,C,stone);t.tri(A,C,D,stone);
 }
 // Shallow inscription strokes preserve the tablet without inventing unreadable text.
 for(let i=0;i<6;i++){const y=.48-i*.046,w=i===5?.20:.43-(i%3)*.035;t.beam([x-w/2,y,z+.104],[x+w/2,y,z+.104],.003,[.44,.44,.39],7,4);}
}
function applySiteGround(cats,park){
 const all=yesenin.site.concat(yesenin.approach).map(p=>world(...p));
 const x0=Math.max(0,Math.floor((Math.min(...all.map(p=>p[0]))-park.x0)/park.mpp)),x1=Math.min(park.w-1,Math.ceil((Math.max(...all.map(p=>p[0]))-park.x0)/park.mpp));
 const z0=Math.max(0,Math.floor((Math.min(...all.map(p=>p[1]))-park.z0)/park.mpp)),z1=Math.min(park.h-1,Math.ceil((Math.max(...all.map(p=>p[1]))-park.z0)/park.mpp));
 for(let iz=z0;iz<=z1;iz++)for(let ix=x0;ix<=x1;ix++){
  const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp;
  if(inSite(x,z)&&![4,5].includes(cats[iz*park.w+ix]&31))cats[iz*park.w+ix]=(inside(yesenin.lawn,...local(x,z))?1:2)|64;
 }
}
function applyGround(cats,park){
 const objects=sites().map(p=>({at:p,r:.48}));
 objects.push({at:yesenin.at,r:.51},{at:world(...yesenin.plaque),r:.40},{at:world(...yesenin.lamp),r:.12});
 for(const {at:[x,z],r} of objects){
  const x0=Math.max(0,Math.floor((x-r-park.x0)/park.mpp)),x1=Math.min(park.w-1,Math.floor((x+r-park.x0)/park.mpp));
  const z0=Math.max(0,Math.floor((z-r-park.z0)/park.mpp)),z1=Math.min(park.h-1,Math.floor((z+r-park.z0)/park.mpp));
  for(let iz=z0;iz<=z1;iz++)for(let ix=x0;ix<=x1;ix++){
   const px=park.x0+(ix+.5)*park.mpp,pz=park.z0+(iz+.5)*park.mpp;
   if(Math.hypot(px-x,pz-z)<=r+park.mpp*.42)cats[iz*park.w+ix]=13|64;
  }
 }
}
function clearsTree(x,z){return inSite(x,z)||Math.hypot(x-yesenin.at[0],z-yesenin.at[1])<1.5;}
const api={barriers,yesenin,sites,entries,plazaBarriers,sculpture,site,world,local,inSite,applySiteGround,applyGround,clearsTree};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkScannedLandmarks=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-yesenin-garden.js ===
// Photo-led footpath loop and shaded seating behind the Yesenin memorial.
(function(root){
'use strict';
const J=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const K=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
const L=typeof module!=='undefined'&&module.exports?require('./park-scanned-landmarks.js'):root.ParkScannedLandmarks;
const C={edge:[.61,.62,.55],steel:[.16,.19,.17],wood:[.36,.27,.17],bark:[.30,.28,.20],leaf:[.22,.37,.17]};
const halfWidth=.88;
const eastNodes=[[118.1,-228],[116.8,-224.8],[115.7,-222.4],[116.8,-216.8],[118.4,-212.4],[115.7,-209.0],[111.3,-209.0]];
const rearNodes=[[100.05,-232.9],[100.9,-226.2],[107.3,-224.2],[115.7,-222.4]];
const westNodes=[[100.05,-232.9],[95.7,-229.1],[91.4,-224.9],[89.4,-219.7],[89.1,-213.7],[92.5,-209.9],[97.0,-209.5]];
const southNodes=[[97.0,-209.5],[100.5,-209.4],[104.4,-209.5],[111.3,-209.0],[123.2,-205.9],[135.9,-196.6]];
function curve(nodes){const out=[];
 for(let i=0;i<nodes.length-1;i++){const a=nodes[Math.max(0,i-1)],b=nodes[i],c=nodes[i+1],d=nodes[Math.min(nodes.length-1,i+2)],n=Math.max(4,Math.ceil(Math.hypot(c[0]-b[0],c[1]-b[1])*2));
  for(let j=0;j<n;j++){const t=j/n,t2=t*t,t3=t2*t;out.push([0,1].map(k=>.5*(2*b[k]+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3)));}
 }return out.concat([nodes.at(-1)]);
}
const paths=[eastNodes,rearNodes,westNodes,southNodes].map(curve);
const junctions=[eastNodes[0],rearNodes[0],eastNodes[2],southNodes[0],southNodes[2],eastNodes.at(-1),southNodes.at(-1)];
const lawn=[[97.7,-232.5],[112,-232.8],[118,-228.1],[115.7,-222.4],[118.4,-212.4],[112.8,-201.8],[95.2,-201.8],[89.1,-213.7],[89.4,-219.7],[95.7,-229.1]];
const pocket=[[103.0,-224.8],[110.2,-223.0],[109.5,-219.4],[102.2,-221.2]];
const westernSquare=[[88.7,-212.5],[97.8,-212.0],[98.0,-205.5],[89.6,-204.3]];
const benches=[[104.0,-222.0,.245],[107.5,-221.1,.245]],bin=[102.8,-223.2];
const bicycle={at:[110.3,-221.8],yaw:.30};
const thickets=[[121.0,-227.0,1.6,2.8,2.1],[120.2,-222.5,1.8,3.1,2.5],[122.5,-218.0,2.1,3.0,2.2],[123.7,-213.8,1.8,2.5,2.0],[104.2,-230.7,1.5,2.0,1.5]];
const groves=[[105.5,-219.0,1.0],[95.3,-222.3,.75]];
const trees=[[107.2,-230.2,16,5.6],[112.7,-215.3,14,5.0],[96.2,-215.3,16.5,5.4],[125.6,-216.2,18,5.3],[91.9,-230.4,17,5.1],[122.8,-212.4,15,4.7]];
const lamps=[[121.0,-230.5],[121.9,-219.4]];
function entries(){return [{id:'yesenin-garden',kind:'yeseninGarden',cx:112,cz:-218,pts:[[87,-235],[139,-235],[139,-195],[87,-195]]}];}
function curbs(g,path){
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];if(junctions.some(p=>Math.hypot(mid[0]-p[0],mid[1]-p[1])<1.3)||L.inSite(...mid)||J.inside(westernSquare,...mid))continue;
  const direction=j=>{const a=path[Math.max(0,j-1)],b=path[Math.min(path.length-1,j+1)],n=Math.hypot(b[0]-a[0],b[1]-a[1]);return [-(b[1]-a[1])/n,(b[0]-a[0])/n];},na=direction(i-1),nb=direction(i);
  for(const side of [-1,1]){const at=(p,n,d,y)=>[p[0]+n[0]*side*d,y,p[1]+n[1]*side*d];
   g.quad(at(a,na,halfWidth,.085),at(b,nb,halfWidth,.085),at(b,nb,halfWidth+.07,.085),at(a,na,halfWidth+.07,.085),C.edge,1);
   g.quad(at(a,na,halfWidth,.015),at(b,nb,halfWidth,.015),at(b,nb,halfWidth,.085),at(a,na,halfWidth,.085),C.edge,1);
  }
 }
}
function grove(g,x,z,scale){const t=K.frame(g,x,z),tips=[[-1.8,5.0,-.8],[1.6,5.4,.4],[-.6,6.2,1.8],[.5,6.4,-1.8]];
 for(let i=0;i<tips.length;i++){const p=tips[i].map(v=>v*scale),base=[(i-1.5)*.23,.08,(i%2-.5)*.25],fork=[p[0]*.46,p[1]*.44,p[2]*.46];
  t.beam(base,fork,.14*scale,C.bark,12,7);t.beam(fork,p,.075*scale,C.bark,12,6);
  t.oval(p[0],p[1],p[2],2.1*scale,1.6*scale,1.9*scale,i%2?C.leaf:[.25,.39,.18]);
  t.oval(p[0]*1.25,p[1]-.9*scale,p[2]*1.25,1.3*scale,1.5*scale,1.2*scale,[.20,.34,.16]);
 }
}
function bike(g){const t=K.frame(g,...bicycle.at,bicycle.yaw),dark=[.12,.15,.16],metal=[.57,.59,.52],r=.31;
 for(const u of [-.58,.58]){for(let i=0;i<16;i++){const a=i*Math.PI/8,b=(i+1)*Math.PI/8;t.beam([u+Math.cos(a)*r,.34+Math.sin(a)*r,0],[u+Math.cos(b)*r,.34+Math.sin(b)*r,0],.026,dark,2,5);if(i%2===0)t.beam([u,.34,0],[u+Math.cos(a)*r,.34+Math.sin(a)*r,0],.004,metal,2,4);}}
 const a=[-.58,.34,0],b=[-.19,.37,0],c=[-.27,.84,0],d=[.32,.85,0],e=[.58,.34,0];
 for(const [p,q] of [[a,b],[b,c],[c,a],[c,d],[d,b],[d,e]])t.beam(p,q,.018,[.33,.37,.36],2,5);
 t.box(-.26,.88,0,.27,.04,.12,dark,2);t.beam(d,[.30,1.02,.04],.017,metal,2,5);t.beam([.30,1.02,-.18],[.30,1.02,.18],.017,dark,2,5);
 t.beam(b,[-.13,.24,.13],.011,metal,2,4);t.beam([-.13,.24,.13],[-.03,.24,.13],.014,dark,2,4);t.beam([-.19,.37,-.02],[-.30,.02,-.20],.011,dark,2,4);
}
function build(g){const t=K.frame(g);
 for(const path of paths)curbs(g,path);for(const p of benches)K.bench(g,...p);
 for(const [x,z,rx,h,rz] of thickets){t.oval(x,h*.43,z,rx,h*.43,rz,C.leaf);t.oval(x+.35,h*.74,z-.25,rx*.76,h*.30,rz*.75,[.18,.32,.15]);}
 for(const p of groves)grove(g,...p);bike(g);
 t.box(bin[0],.04,bin[1],.31,.72,.31,[.22,.23,.18],2);
 for(const [x,z] of lamps){t.beam([x,.02,z],[x,5.9,z],.048,[.46,.49,.43],2,8);t.beam([x,5.82,z],[x-.38,6.06,z],.026,[.46,.49,.43],2,6);t.box(x-.40,6.01,z,.38,.08,.18,[.77,.78,.69],2);}
}
function solid(x,z){
 if(thickets.some(([px,pz,rx,h,rz])=>((x-px)/(rx*.65))**2+((z-pz)/(rz*.65))**2<1))return true;
 if(groves.some(([px,pz,s])=>Math.hypot(x-px,z-pz)<.60*s)||Math.hypot(x-bin[0],z-bin[1])<.25||lamps.some(p=>Math.hypot(x-p[0],z-p[1])<.14))return true;
 for(const [px,pz,a] of benches){const c=Math.cos(a),s=Math.sin(a),dx=x-px,dz=z-pz;if(Math.abs(c*dx+s*dz)<1.0&&Math.abs(-s*dx+c*dz)<.35)return true;}
 const c=Math.cos(bicycle.yaw),s=Math.sin(bicycle.yaw),dx=x-bicycle.at[0],dz=z-bicycle.at[1];return Math.abs(c*dx+s*dz)<.94&&Math.abs(-s*dx+c*dz)<.25;
}
function nearPath(x,z){return paths.some(p=>J.distance(p,x,z)<halfWidth);}
function clearsTree(x,z){if(x<85||x>140||z<-236||z>-193)return false;return J.inside(lawn,x,z)||J.inside(pocket,x,z)||paths.some(p=>J.distance(p,x,z)<1.5)||thickets.some(([px,pz,rx,h,rz])=>Math.hypot(x-px,z-pz)<Math.max(rx,rz)+.5)||groves.some(p=>Math.hypot(x-p[0],z-p[1])<3.1);}
function cells(park,fn){for(let iz=Math.max(0,Math.floor((-235-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-195-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((87-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((139-park.x0)/park.mpp));ix++)fn(iz*park.w+ix,park.x0+(ix+.5)*park.mpp,park.z0+(iz+.5)*park.mpp);}
function applyGround(cats,park){cells(park,(i,x,z)=>{const old=cats[i]&31;if([4,5,12,13].includes(old)||L.inSite(x,z))return;
 if(J.inside(lawn,x,z))cats[i]=65;if(J.inside(pocket,x,z))cats[i]=66;if(nearPath(x,z))cats[i]=67;
});}
function applyObstacles(cats,park){cells(park,(i,x,z)=>{if(![4,5].includes(cats[i]&31)&&solid(x,z))cats[i]=77;});}
const api={halfWidth,eastNodes,rearNodes,westNodes,southNodes,curve,paths,junctions,lawn,pocket,westernSquare,benches,bin,bicycle,thickets,groves,trees,lamps,entries,build,solid,clearsTree,applyGround,applyObstacles};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkYeseninGarden=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-garden-junction.js ===
// One mapped station: north shortcut, southeast sports courts, west 2A/17k1.
(function(root){
'use strict';
const J=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const K=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
const G=typeof module!=='undefined'&&module.exports?require('./park-yesenin-garden.js'):root.ParkYeseninGarden;
const P=typeof module!=='undefined'&&module.exports?require('./park-avenue-picnic.js'):root.ParkAvenuePicnic;
const C={concrete:[.53,.54,.49],cap:[.65,.65,.58],white:[.78,.78,.69],wood:[.28,.24,.18],leaf:[.20,.34,.19],dark:[.13,.16,.14]};
const station=G.southNodes[2];
const views={north:0,east:2.0,south:2.20,west:-1.67,northwest:-.22};
const shortcut=G.curve([station,[104.1,-214.2],[103.5,-217.8],[102.8,-221.0]]);
const square=G.westernSquare;
const westAccess=G.curve([[97,-209.5],[93.2,-211.0],[89.8,-215.0],[81,-217.8],[69,-218.0],[54,-214.5]]);
const stair={at:[104.8,-204.8],width:2.6,tread:.37,rise:.165,count:8};
stair.run=stair.tread*stair.count;stair.height=stair.rise*stair.count;
const stairApproach=[station,stair.at];
const courtLane=G.curve([station,[113.8,-203.0],[115.8,-200.5],[130.0,-194.0],[134.0,-188.0]]);
const platform=[[99.6,-201.9],[109.6,-201.9],[112.2,-198.4],[104.2,-196.3],[97.3,-198.7]];
const pavilion={at:[104.5,-199.7],width:7,depth:3.6,height:2.55};
const sportsFence=[[116,-203.8],[127.5,-203.8]],volleyballFence=[[120,-203.5],[120,-199.5]];
const sportsGround=[[118,-203.8],[145,-203.8],[145,-183],[138,-183],[138,-199],[118,-199]];
const sportsGate={at:[116.5,-203.8],width:3.5,height:3.4};
const hedge=[[130.5,-227],[131.2,-221],[131.8,-216]];
// Looking south, the juniper bed is on the right (west) of the stair flight.
const bushes=[[100.2,-203.4,2.7,.9,2.2],[97.7,-204.8,2.2,1.0,2.3],[99.8,-201.2,2.5,.85,2.0],[106.8,-216.5,1.6,1.8,1.4],[107.7,-213.8,1.0,1.4,1.0]];
const treeRope=[[98.0,-207.0],[96.1,-205.9],[93.7,-206.4],[92.5,-208.0]];
const pole=[109.6,-207.0],iris=[110.8,-204.9],trees=[[100.3,-201.4,19,5.6],[88.9,-202.0,17,5.3],[95.5,-206.8,22,6.5]];
function entries(){return [{id:'garden-stair-junction',kind:'gardenStairJunction',cx:station[0],cz:station[1],pts:[[53,-225],[140,-225],[140,-193],[53,-193]]}];}
function slab(g,pts,y,col){for(let i=1;i<pts.length-1;i++)g.tri([pts[0][0],y,pts[0][1]],[pts[i+1][0],y,pts[i+1][1]],[pts[i][0],y,pts[i][1]],col,1);}
function terrace(g){const h=stair.height;
 slab(g,platform,h,C.concrete);
 for(let i=0;i<platform.length;i++){const a=platform[i],b=platform[(i+1)%platform.length];if(i===0){for(const [lo,hi] of [[a[0],stair.at[0]-stair.width/2-.32],[stair.at[0]+stair.width/2+.32,b[0]]])g.quad([lo,0,a[1]],[hi,0,a[1]],[hi,h,a[1]],[lo,h,a[1]],C.concrete,1);}else g.quad([a[0],0,a[1]],[b[0],0,b[1]],[b[0],h,b[1]],[a[0],h,a[1]],C.concrete,1);}
 const t=K.frame(g,...stair.at);
 for(let i=0;i<stair.count;i++){t.box(0,0,(i+.5)*stair.tread,stair.width,(i+1)*stair.rise,stair.tread,C.concrete,1);t.box(0,(i+1)*stair.rise-.027,i*stair.tread+.025,stair.width,.027,.05,C.cap,1);}
 for(const side of [-1,1]){const a=side*(stair.width/2+.02),b=side*(stair.width/2+.34),z=stair.run,front=.40,back=h+.32;
  t.quad([a,0,0],[a,0,z],[a,back,z],[a,front,0],C.concrete,1);t.quad([b,0,z],[b,0,0],[b,front,0],[b,back,z],C.concrete,1);
  t.quad([a,front,0],[a,back,z],[b,back,z],[b,front,0],C.cap,1);t.quad([a,0,0],[a,front,0],[b,front,0],[b,0,0],C.concrete,1);
 }
}
function pavilionMesh(g,e){P.backdrop(g,e);const t=K.frame(g,...pavilion.at),h=stair.height,w=pavilion.width,d=pavilion.depth,front=-d/2-.02;
 t.box(0,h,0,w,pavilion.height,d,C.white,1);t.box(0,h,front,w,.22,.12,[.43,.44,.38],1);
 for(const u of [-w/2+.06,-1.75,1.75,w/2-.06])t.box(u,h,front-.045,.12,pavilion.height+.02,.12,C.wood,12);
 for(const u of [-1.05,0,1.05]){t.quad([u-.43,h+.28,front-.06],[u+.43,h+.28,front-.06],[u+.43,h+2.28,front-.06],[u-.43,h+2.28,front-.06],[.25,.32,.29],3);for(const x of [u-.45,u+.45])t.beam([x,h+.24,front-.09],[x,h+2.32,front-.09],.035,C.wood,12,4);}
 for(const u of [-2.55,2.55]){t.box(u,h+.68,front-.055,1.14,1.30,.09,[.28,.32,.28],3);for(const x of [u-.58,u,u+.58])t.box(x,h+.66,front-.11,.045,1.35,.045,[.83,.83,.75],1);for(const y of [h+.65,h+1.95])t.box(u,y,front-.11,1.20,.045,.045,[.83,.83,.75],1);}
 const y=h+pavilion.height,ridge=y+1.22,tile=[.55,.30,.17];
 t.quad([-w/2-.24,y,-d/2-.24],[w/2+.24,y,-d/2-.24],[w/2+.24,ridge,0],[-w/2-.24,ridge,0],tile,14);
 t.quad([w/2+.24,y,d/2+.24],[-w/2-.24,y,d/2+.24],[-w/2-.24,ridge,0],[w/2+.24,ridge,0],[.48,.26,.15],14);
 for(const u of [-w/2,w/2]){t.tri([u,y,-d/2],[u,y,d/2],[u,ridge,0],C.white,1);t.beam([u,y,-d/2-.24],[u,ridge,0],.045,C.wood,12,4);t.beam([u,ridge,0],[u,y,d/2+.24],.045,C.wood,12,4);}
 t.beam([-w/2-.24,ridge,0],[w/2+.24,ridge,0],.055,[.42,.23,.14],14,4);
}
function kiosk(g,e){const p=e.pts,h=6.8;
 for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];g.quad([a[0],.05,a[1]],[b[0],.05,b[1]],[b[0],h,b[1]],[a[0],h,a[1]],C.white,1);g.beam([a[0],h+.06,a[1]],[b[0],h+.06,b[1]],.065,[.57,.58,.53],14,4);
  for(let j=1;j<4;j++){const f=j/4,x=a[0]+(b[0]-a[0])*f,z=a[1]+(b[1]-a[1])*f;g.beam([x,.15,z],[x,h-.12,z],.012,[.67,.68,.61],1,3);}
 }
 slab(g,p,h+.08,[.56,.57,.52]);
}
function wornPaving(g){const length=[0];for(let i=1;i<shortcut.length;i++)length.push(length.at(-1)+Math.hypot(shortcut[i][0]-shortcut[i-1][0],shortcut[i][1]-shortcut[i-1][1]));let i=1;
 for(let d=.10,row=0;d<length.at(-1);d+=.34,row++){while(i<length.length-1&&length[i]<d)i++;const a=shortcut[i-1],b=shortcut[i],f=(d-length[i-1])/(length[i]-length[i-1]),t=K.frame(g,a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,Math.atan2(b[1]-a[1],b[0]-a[0]));
  for(let j=0;j<3;j++){if((row*7+j*11)%23===0)continue;const v=(j-1)*.38+(row%2?.035:-.035),shade=((row*13+j*7)%5)*.018,col=[.53-shade,.49-shade,.40-shade];t.quad([-.145,.028,v-.17],[-.145,.028,v+.17],[.145,.028,v+.17],[.145,.028,v-.17],col,1);}
 }
}
function clippedHedge(g){for(let i=1;i<hedge.length;i++){const a=hedge[i-1],b=hedge[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=K.frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0]));t.box(len/2,.10,0,len,.66,.70,C.leaf,16);}}
function fenceRun(g,path){for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=K.frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0]));
 t.quad([0,.02,.08],[len,.02,.08],[len,.54,.08],[0,.54,.08],[.16,.28,.23],1);
 for(let u=0;u<=len+.01;u+=2.4){const v=Math.min(u,len);t.quad([v-.035,.48,0],[v+.035,.48,0],[v+.035,4.4,0],[v-.035,4.4,0],[.12,.20,.18],2);}
 for(let u=.6;u<len;u+=1.2)t.quad([u-.012,.55,0],[u+.012,.55,0],[u+.012,4.3,0],[u-.012,4.3,0],[.16,.25,.22],2);
 for(const y of [1.15,2.65,4.35])t.quad([0,y-.018,0],[len,y-.018,0],[len,y+.018,0],[0,y+.018,0],[.14,.23,.20],2);
}}
function sportsMesh(g){const t=K.frame(g);fenceRun(g,[sportsFence[0],[122.5,-203.8]]);fenceRun(g,volleyballFence);
 const gate=K.frame(g,...sportsGate.at),w=sportsGate.width,h=sportsGate.height,red=[.46,.19,.14];gate.quad([-w/2,.06,0],[w/2,.06,0],[w/2,.88,0],[-w/2,.88,0],red,2);
 for(const u of [-w/2,0,w/2])gate.quad([u-.05,.04,0],[u+.05,.04,0],[u+.05,h,0],[u-.05,h,0],red,2);for(const y of [.92,h-.10])gate.quad([-w/2,y-.045,0],[w/2,y-.045,0],[w/2,y+.045,0],[-w/2,y+.045,0],red,2);
 for(let u=-w/2+.25;u<w/2;u+=.30)gate.quad([u-.018,.93,0],[u+.018,.93,0],[u+.018,h-.12,0],[u-.018,h-.12,0],red,2);
 g.quad([117.9,2.3,-197.8],[117.9,2.3,-196.2],[117.9,3.2,-196.2],[117.9,3.2,-197.8],C.white,7);g.beam([118,.02,-197],[118,3.25,-197],.045,C.dark,2,6);
 for(const [a,b] of [[[117.85,-197.35],[117.85,-196.65]],[[117.85,-196.65],[117.35,-196.65]],[[117.35,-196.65],[117.35,-197.35]],[[117.35,-197.35],[117.85,-197.35]]]){const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),u=-dz/l*.018,v=dx/l*.018;g.quad([a[0]+u,2.15,a[1]+v],[b[0]+u,2.15,b[1]+v],[b[0]-u,2.15,b[1]-v],[a[0]-u,2.15,a[1]-v],red,2);}
 for(let i=0;i<treeRope.length;i++){const p=treeRope[i],q=treeRope[(i+1)%treeRope.length];t.beam([p[0],.03,p[1]],[p[0],.67,p[1]],.035,C.wood,12,5);if(i<treeRope.length-1)t.beam([p[0],.58,p[1]],[q[0],.58,q[1]],.018,[.55,.16,.11],2,4);}
}
function build(g){const t=K.frame(g);terrace(g);wornPaving(g);clippedHedge(g);sportsMesh(g);
 slab(g,square,.018,[.54,.56,.53]);
 for(let z=-212;z<-204.5;z+=1.15)for(let x=89;x<98;x+=1.15)if(J.inside(square,x,z)){g.beam([x,.022,z],[Math.min(x+1.05,97.7),.022,z],.008,[.43,.45,.42],1,3);}
 for(const [x,z,rx,h,rz] of bushes)t.oval(x,h*.48,z,rx,h*.48,rz,C.leaf);
 t.beam([pole[0],.05,pole[1]],[pole[0],7.2,pole[1]],.105,[.39,.35,.26],12,8);
 for(const end of [[93.8,6.4,-222],[135.5,6.0,-225.3]])for(let line=0;line<4;line++){let last;for(let i=0;i<=14;i++){const f=i/14,p=[pole[0]+(end[0]-pole[0])*f,6.90+(end[1]-6.90)*f-.32*Math.sin(Math.PI*f)-line*.16,pole[1]+(end[2]-pole[1])*f+line*.20];if(last)t.beam(last,p,.007,[.22,.25,.20],2,4);last=p;}}
 for(let i=0;i<18;i++){const a=i*2.4,x=iris[0]+Math.cos(a)*.38,z=iris[1]+Math.sin(a)*.38,h=.48+(i%4)*.09;t.tri([x,.02,z],[x+.05,h*.45,z],[x+Math.cos(a)*.24,h,z+Math.sin(a)*.24],[.27,.40,.19],16);}
}
function solid(x,z){
 if(J.inside(platform,x,z)||Math.abs(x-stair.at[0])<stair.width/2+.35&&z>stair.at[1]&&z<stair.at[1]+stair.run)return true;
 if(Math.abs(x-pavilion.at[0])<pavilion.width/2&&Math.abs(z-pavilion.at[1])<pavilion.depth/2)return true;
 if(J.distance(sportsFence,x,z)<.22&&(x<122.5||x>127.5)||J.distance(volleyballFence,x,z)<.22||J.distance(treeRope,x,z)<.055)return true;
 return J.distance(hedge,x,z)<.37||Math.hypot(x-pole[0],z-pole[1])<.18||bushes.some(([px,pz,rx,h,rz])=>((x-px)/(rx*.65))**2+((z-pz)/(rz*.65))**2<1);
}
function clearsTree(x,z){if(x<50||x>148||z<-230||z>-180)return false;return J.inside(square,x,z)||J.inside(platform,x,z)||J.inside(sportsGround,x,z)||J.distance(shortcut,x,z)<1.15||J.distance(westAccess,x,z)<1.65||J.distance(stairApproach,x,z)<2.0||J.distance(courtLane,x,z)<1.3||solid(x,z);}
function cells(park,fn){for(let iz=Math.max(0,Math.floor((-228-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-178-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((52-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((146-park.x0)/park.mpp));ix++)fn(iz*park.w+ix,park.x0+(ix+.5)*park.mpp,park.z0+(iz+.5)*park.mpp);}
function applyGround(cats,park){const retired=park.rides[45].pts,edge=retired.concat([retired[0]]);cells(park,(i,x,z)=>{
 // The moved playground's raster extends beyond its old polygon by one cell.
 if((cats[i]&31)===12&&J.distance(edge,x,z)<park.mpp*1.5&&J.distance(westAccess,x,z)<1.5)cats[i]=65;
 if([4,5,12,13].includes(cats[i]&31))return;
 if(J.inside(sportsGround,x,z))cats[i]=66;
 if(J.distance(courtLane,x,z)<.88)cats[i]=67;
 if(J.distance(westAccess,x,z)<1.05)cats[i]=67;
 if(J.inside(square,x,z)||J.distance(stairApproach,x,z)<.82)cats[i]=66;
 if(J.distance(shortcut,x,z)<.73&&!J.inside(G.pocket,x,z)&&Math.hypot(x-station[0],z-station[1])>1.0)cats[i]=65;
});}
function applyObstacles(cats,park){cells(park,(i,x,z)=>{if(![4,5].includes(cats[i]&31)&&(solid(x,z)||Math.hypot(x-pole[0],z-pole[1])<.18+park.mpp*.42))cats[i]=77;});}
const api={station,views,shortcut,square,westAccess,stair,stairApproach,courtLane,platform,pavilion,sportsFence,volleyballFence,sportsGround,sportsGate,treeRope,hedge,bushes,pole,iris,trees,entries,pavilionMesh,kiosk,build,solid,clearsTree,applyGround,applyObstacles};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkGardenJunction=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-khutorok-toilet.js ===
// The small toilet and cafe rear yard, with the user's corrected side entrance.
(function(root){
'use strict';
const J=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const K=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
const C={wall:[.65,.75,.59],mortar:[.56,.65,.51],blue:[.10,.40,.47],sign:[.08,.19,.44],white:[.87,.89,.81],green:[.16,.43,.24],wood:[.39,.24,.16],dark:[.12,.17,.15],roof:[.38,.40,.35]};
const hut={at:[154.25,-212.95],width:3.7,depth:3.2,height:2.50,yaw:Math.PI};
const station=[151.0,-213.0],views={west:-1.62,north:.02,east:1.23,south:2.97,southwest:-1.86};
function hutPoint(u,v){const c=Math.cos(hut.yaw),s=Math.sin(hut.yaw);return [hut.at[0]+c*u-s*v,hut.at[1]+s*u+c*v];}
function hutLocal(x,z){const c=Math.cos(hut.yaw),s=Math.sin(hut.yaw),dx=x-hut.at[0],dz=z-hut.at[1];return [c*dx+s*dz,-s*dx+c*dz];}
function inHut(x,z,pad=0){const [u,v]=hutLocal(x,z);return Math.abs(u)<hut.width/2+pad&&Math.abs(v)<hut.depth/2+pad;}
const footprint=[[-hut.width/2,-hut.depth/2],[hut.width/2,-hut.depth/2],[hut.width/2,hut.depth/2],[-hut.width/2,hut.depth/2]].map(p=>hutPoint(...p));
const door={u:-1.16,width:.86,height:1.94,angle:1.31};
const apron=[[150.2,-214.9],[152.68,-214.9],[152.68,-210.45],[150.25,-210.45]];
const southLink=[station,[150.85,-211.25],[150.65,-209.85]],southWalk=[[147.45,-209.85],[152.35,-209.85],[159.35,-210.75]];
const entranceApron=[[-1.72,1.58],[-.52,1.58],[-.52,3.35],[-1.72,3.35]].map(p=>hutPoint(...p));
const entranceStation=[156.8,-216.2],entranceHeading=-2.44;
const entranceApproach=[station,[150.5,-215.1],[151.3,-215.7],[153.2,-216.0],[155.1,-216.1]];
const flowerbed=[[136.6,-210.0],[144.3,-209.7],[149.0,-211.0],[149.5,-208.7],[144,-206.8],[138,-207.5]];
const rearFence=[[147.5,-218.1],[149.4,-216.7],[152.5,-217.5],[156.9,-218.5],[156.9,-225.8]];
const screen=[[147.8,-218.6],[151.5,-219.0]],whiteBay=[[152.1,-224.5],[155.6,-224.5],[155.6,-220.8],[152.1,-220.4]];
const lawn=[[149,-225.2],[163.5,-225.2],[166.5,-201.5],[145.5,-201.5],[145.5,-215.0]];
const bin=[149.75,-211.25];
const trees=[[152.0,-217.8,16,4.7],[158.6,-208.35,15.5,4.5],[154.7,-218.0,17,4.7],[161.7,-220.3,17,5],[162.3,-203.7,15.5,5],[146.8,-204.0,18.5,5]];
const glyphs={'Т':[[0,1,1,1],[.5,1,.5,0]],'У':[[0,1,.5,.5],[1,1,.5,.5],[.5,.5,.25,0]],'А':[[0,0,.5,1],[.5,1,1,0],[.2,.4,.8,.4]],'Л':[[0,0,.28,1],[.28,1,1,1],[1,1,1,0]],'Е':[[0,0,0,1],[0,1,1,1],[0,.5,.8,.5],[0,0,1,0]]};
function glyph(t,word,u,y,v,h){const step=h*.76,left=u-(word.length-1)*step/2-h*.28;for(let i=0;i<word.length;i++)for(const [a,b,c,d] of glyphs[word[i]])t.beam([left+i*step+a*h*.56,y+b*h,v],[left+i*step+c*h*.56,y+d*h,v],h*.034,C.white,7,4);}
function pictogram(t,u,y,v,woman){
 for(let i=0;i<8;i++){const a=i*Math.PI/4,b=(i+1)*Math.PI/4;t.tri([u,y+.28,v],[u+Math.cos(a)*.037,y+.28+Math.sin(a)*.037,v],[u+Math.cos(b)*.037,y+.28+Math.sin(b)*.037,v],C.white,7);}
 t.box(u,y+.095,v,.085,.13,.008,C.white,7);if(woman)t.tri([u,y+.22,v+.008],[u-.075,y+.08,v+.008],[u+.075,y+.08,v+.008],C.white,7);
 for(const s of [-1,1]){t.beam([u+s*.022,y+.10,v+.01],[u+s*.025,y,v+.01],.014,C.white,7,4);t.beam([u+s*.043,y+.21,v+.01],[u+s*.070,y+.12,v+.01],.012,C.white,7,4);}
}
function build(g){const t=K.frame(g,...hut.at,hut.yaw),w=hut.width,d=hut.depth,h=hut.height,v=d/2,lo=door.u-door.width/2,hi=door.u+door.width/2;
 // Separate wall pieces leave a real doorway rather than paint a door on a box.
 t.box(0,.04,0,w+.12,.14,d+.12,[.55,.59,.49],1);
 t.box(0,.18,-v,w,h-.18,.10,C.wall,1);
 for(const u of [-w/2,w/2])t.box(u,.18,0,.10,h-.18,d,C.wall,1);
 for(const [a,b] of [[-w/2,lo],[hi,w/2]])t.box((a+b)/2,.18,v,b-a,h-.18,.10,C.wall,1);
 t.box(door.u,door.height+.18,v,door.width,h-door.height-.18,.10,C.wall,1);
 // Fine courses are geometry, so the near wall keeps its pale painted-brick look.
 for(let row=0;row<13;row++){const y=.25+row*.17;
  for(const [a,b] of y<2.16?[[-w/2,lo],[hi,w/2]]:[[-w/2,w/2]]){
   t.quad([a,y,v+.057],[b,y,v+.057],[b,y+.009,v+.057],[a,y+.009,v+.057],C.mortar,1);
   for(let u=a+.20+(row%2)*.19;u<b-.05;u+=.40)t.quad([u,y,v+.058],[u+.008,y,v+.058],[u+.008,y+.17,v+.058],[u,y+.17,v+.058],C.mortar,1);
  }
  for(const u of [-w/2-.055,w/2+.055])t.quad([u,y,-v],[u,y,v],[u,y+.009,v],[u,y+.009,-v],C.mortar,1);
 }
 t.box(door.u,.18,v-.13,door.width,door.height,.035,[.12,.20,.17],1);
 for(const u of [lo-.03,hi+.03])t.box(u,.17,v+.075,.06,door.height+.10,.07,C.blue,2);
 t.box(door.u,door.height+.20,v+.075,door.width+.12,.07,.07,C.blue,2);
 for(const [depth,y] of [[.72,.04],[.36,.11]])t.box(door.u,y,v+depth/2,door.width+.15,.07,depth,[.47,.51,.45],1);
 const hinge=t.at(lo,.19,v+.08),leaf=K.frame(g,hinge[0],hinge[2],hut.yaw+door.angle);
 leaf.box(door.width/2,.19,0,door.width,door.height,.055,C.green,2);
 for(const u of [0,door.width])leaf.box(u,.18,0,.035,door.height+.03,.085,C.blue,2);
 leaf.box(.69,1.02,.04,.055,.06,.035,[.65,.66,.54],2);
 // The notices are deliberately unreadable blocks; only the identified WC sign is lettered.
 for(const [u,y,ww,hh] of [[.43,1.50,.35,.22],[.25,1.29,.32,.13],[.60,1.29,.32,.13]])leaf.box(u,y,.044,ww,hh,.012,[.78,.81,.70],7);
 const signU=.55,signY=1.05,signV=v+.095;
 t.box(signU,signY-.025,signV,1.97,.49,.027,C.white,7);t.box(signU,signY,signV+.02,1.91,.44,.014,C.sign,7);
 glyph(t,'ТУАЛЕТ',signU,signY+.085,signV+.046,.25);pictogram(t,signU-.83,signY+.055,signV+.049,false);pictogram(t,signU+.83,signY+.055,signV+.049,true);
 t.box(-.45,1.67,v+.075,.31,.46,.025,[.20,.25,.21],7);t.box(-.45,1.70,v+.092,.26,.40,.014,[.81,.83,.74],7);
 t.box(-.45,2.01,v+.107,.21,.035,.005,[.61,.23,.19],7);
 // The corner trim and exposed drainpipe rotate with the building.
 t.box(w/2-.15,.16,v+.066,.30,h-.10,.035,C.blue,2);
 t.box(w/2+.055,.16,v-.22,.035,h-.10,.50,C.blue,2);
 for(let i=0;i<7;i++){const u=w/2-.25+.12*(i%2),y=.48+i*.23;t.quad([u,y,v+.091],[u+.07,y+.015,v+.091],[u+.052,y+.092,v+.091],[u-.018,y+.065,v+.091],[.69,.61,.43],1);}
 t.beam([w/2-.06,.12,v+.16],[w/2-.06,2.62,v+.16],.023,[.10,.25,.29],2,6);
 t.beam([w/2-.06,2.50,v+.16],[w/2-.06,2.75,v+.43],.026,C.blue,2,4);
 t.box(w/2+.065,.92,-.10,.025,.58,.72,[.69,.70,.62],7);t.box(w/2+.082,1.04,-.10,.016,.29,.62,[.49,.28,.22],7);
 const a=[-w/2-.18,h+.05,-v-.20],b=[w/2+.18,h+.05,-v-.20],c=[w/2+.18,h+.05,v+.20],e=[-w/2-.18,h+.05,v+.20],r0=[0,3.36,-v-.20],r1=[0,3.36,v+.20];
 t.quad(a,e,r1,r0,C.roof,14);t.quad(b,r0,r1,c,[.32,.36,.32],14);t.tri([-w/2,h,v+.055],[w/2,h,v+.055],[0,3.30,v+.055],C.blue,12);
 t.tri([w/2,h,-v-.055],[-w/2,h,-v-.055],[0,3.30,-v-.055],C.blue,12);
 for(let u=-w/2;u<=w/2;u+=.22){const top=3.30-Math.abs(u)/(w/2)*.80;t.beam([u,h+.01,v+.070],[u,top,v+.070],.009,[.13,.34,.38],12,4);}
}
function pickets(g,path,height=.97){for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=K.frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0]));
 for(const u of [0,len])t.box(u,.04,0,.12,height+.10,.12,C.wood,12);
 for(const y of [.20,height-.10])t.box(len/2,y,0,len,.075,.07,C.wood,12);
 for(let u=.13;u<len-.05;u+=.18){t.quad([u-.05,.07,.045],[u+.05,.07,.045],[u+.05,height,.045],[u-.05,height,.045],C.wood,12);t.quad([u+.05,.07,-.045],[u-.05,.07,-.045],[u-.05,height,-.045],[u+.05,height,-.045],[.44,.28,.19],12);}
}}
function yardMesh(g){const t=K.frame(g);pickets(g,rearFence);pickets(g,screen,1.94);
 const a=screen[0],b=screen[1];g.quad([a[0]-.15,2.05,a[1]+.18],[b[0]+.15,2.05,b[1]+.18],[b[0]+.15,2.30,b[1]-1.6],[a[0]-.15,2.30,a[1]-1.6],C.roof,14);
 // A small light service bay belongs to the cafe, behind the low brown fence.
 for(let i=0;i<whiteBay.length;i++){const a=whiteBay[i],b=whiteBay[(i+1)%whiteBay.length];g.quad([a[0],.04,a[1]],[b[0],.04,b[1]],[b[0],2.02,b[1]],[a[0],2.02,a[1]],[.79,.80,.73],1);}
 t.box(153.9,.27,-220.55,1.18,1.43,.08,C.dark,1);for(const x of [153.27,154.53])t.box(x,.24,-220.49,.07,1.53,.07,C.white,1);
 const p=whiteBay.map(([x,z])=>[x,2.07,z]),r=[153.9,3.08,-222.5];for(let i=0;i<4;i++)g.tri(p[i],p[(i+1)%4],r,[.59,.60,.54],14);
 t.box(bin[0],.04,bin[1],.34,.57,.34,[.24,.27,.22],2);t.box(bin[0],.61,bin[1],.38,.13,.38,[.68,.71,.62],1);
 // Irises and sparse white flowers occupy the south side of the approach.
 for(let i=0;i<42;i++){const x=137.6+(i%9)*.81,z=-209.25+Math.floor(i/9)*.56+.10*Math.sin(i*2.1);if(!J.inside(flowerbed,x,z))continue;
  const h=.35+.19*(.5+.5*Math.sin(i*2.7));for(let j=0;j<3;j++){const a=i+j*2.1,dx=Math.cos(a)*.15,dz=Math.sin(a)*.15;g.tri([x-.025,.04,z],[x+dx,h,z+dz],[x+.025,.04,z],[.26,.45,.23],16);}
  if(i%3===0){t.beam([x,.10,z],[x,h+.09,z],.006,[.29,.42,.23],16,4);t.quad([x-.04,h+.09,z-.035],[x+.04,h+.09,z-.035],[x+.04,h+.09,z+.035],[x-.04,h+.09,z+.035],[.83,.85,.72],7);}
 }
}
function distanceToDoor(x,z){const [u,v]=hutLocal(x,z),lo=door.u-door.width/2;return J.distance([[lo,hut.depth/2+.08],[lo+Math.cos(door.angle)*door.width,hut.depth/2+.08+Math.sin(door.angle)*door.width]],u,v);}
function solid(x,z,pad=0){return J.inside(whiteBay,x,z)||J.distance(rearFence,x,z)<.085+pad||J.distance(screen,x,z)<.08+pad||distanceToDoor(x,z)<.065+pad||Math.hypot(x-bin[0],z-bin[1])<.21+pad;}
function clearsTree(x,z){return x>136&&x<167&&z>-227&&z<-200&&(J.inside(lawn,x,z)||J.inside(whiteBay,x,z)||J.inside(apron,x,z)||J.inside(entranceApron,x,z)||J.inside(flowerbed,x,z)||J.distance(southLink,x,z)<1.05||J.distance(southWalk,x,z)<1.05||J.distance(entranceApproach,x,z)<1.05||J.distance(rearFence,x,z)<.55||J.distance(screen,x,z)<.6);}
function ground(x,z){if(J.inside(apron,x,z)||J.inside(entranceApron,x,z)||J.distance(entranceApproach,x,z)<.58||J.distance(southLink,x,z)<.58||J.distance(southWalk,x,z)<.53)return 67;if(J.inside(lawn,x,z)||J.inside(flowerbed,x,z))return 65;return 0;}
const api={hut,station,views,footprint,hutPoint,hutLocal,inHut,door,apron,entranceApron,entranceStation,entranceHeading,entranceApproach,southLink,southWalk,flowerbed,rearFence,screen,whiteBay,lawn,bin,trees,build,yardMesh,solid,clearsTree,ground};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkKhutorokToilet=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-khutorok-lane.js ===
// Five turns at the side path to 2A/19A, east of the Yesenin garden.
(function(root){
'use strict';
const J=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const K=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
const N=typeof module!=='undefined'&&module.exports?require('./park-garden-junction.js'):root.ParkGardenJunction;
const T=typeof module!=='undefined'&&module.exports?require('./park-khutorok-toilet.js'):root.ParkKhutorokToilet;
const C={wood:[.44,.28,.18],white:[.83,.84,.77],glass:[.21,.30,.29],roof:[.28,.29,.25],leaf:[.22,.37,.19],teal:[.28,.57,.53],dark:[.12,.16,.15],concrete:[.54,.57,.52]};
const station=[134.7,-211.0],views={north:.35,east:.85,south:3.02,west:-1.55,northwest:-.65};
const axis=[K.cafeDrive.at(-1),station,[136.25,-197.5],[137.7,-184.0]],halfRoad=1.75;
const eastWalk=[station,[135.95,-198.0],[145.5,-198.0],[148.2,-203.0],[147.4,-212.5],T.station];
const porchApproach=[[145.1,-212.2],[145.1,-218.4]],yardApproach=[[135.62,-203.0],[139.5,-203.0]];
const annex=[[140.9,-230.0],[142.3,-219.0],[152.8,-220.2],[151.3,-231.2]];
const porch=[[142.3,-218.9],[147.3,-219.4],[147.5,-218.1],[142.5,-217.6]];
const hut=T.hut;
const shed=[[122.2,-193.0],[129,-193.0],[129.6,-184.2],[122.9,-184.0]];
const yard=[[138.9,-218.9],[144.0,-218.9],[144.0,-201.3],[138.9,-201.3]];
const lawn=[[120,-226],[131.2,-226],[134.3,-191.5],[129,-191.5],[120,-202]];
const southHedgeRuns=[[N.hedge.at(-1),[133.4,-201.5]],[[134.1,-194.7],[134.5,-191.0]]],southHedge=southHedgeRuns.flat();
const cafeHedge=[[139.7,-227],[140.0,-222.5],[140.5,-218.0]];
const conifers=[[140.5,-223.9],[141.1,-219.6]];
const bins=Array.from({length:10},(_,i)=>[141.85,-218.2+i*1.65]);
const containerWall=[[143.0,-218.9],[143.0,-201.3],[138.9,-201.3]],box=[140.9,-219.7],pole=[139.23,-199.44];
const trees=[[126.1,-209.8,5.1,1.8],[121.0,-214.8,4.5,1.5],[128.0,-200.2,4.8,1.6],[130.2,-219.2,18,5.5],[157.8,-216.4,15,4.8]].concat(T.trees);
function entries(){return [{id:'khutorok-annex',kind:'khutorokAnnex',cx:146.8,cz:-222,pts:annex},
 {id:'khutorok-teal-hut',kind:'khutorokTealHut',cx:hut.at[0],cz:hut.at[1],pts:T.footprint},
 {id:'khutorok-vine-shed',kind:'khutorokVineShed',cx:125.9,cz:-188.6,pts:shed},
 {id:'khutorok-service-lane',kind:'khutorokServiceLane',cx:station[0],cz:station[1],pts:[[120,-231],[167,-231],[167,-182],[120,-182]]}];}
function polygon(g,p,y,col,mat=1){for(let i=1;i<p.length-1;i++)g.tri([p[0][0],y,p[0][1]],[p[i+1][0],y,p[i+1][1]],[p[i][0],y,p[i][1]],col,mat);}
function side(g,a,b,front=false){const len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=K.frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0]));
 t.quad([0,.12,0],[len,.12,0],[len,2.85,0],[0,2.85,0],C.wood,12);
 if(front){const count=Math.max(2,Math.round(len/1.65));for(let i=0;i<count;i++){const lo=i*len/count+.09,hi=(i+1)*len/count-.09;t.quad([lo,.50,.025],[hi,.50,.025],[hi,2.54,.025],[lo,2.54,.025],C.glass,3);
  for(const u of [lo,hi])t.box(u,.37,.045,.055,2.36,.055,C.white,1);t.box((lo+hi)/2,1.43,.05,hi-lo,.04,.055,C.white,1);
 }for(const y of [.35,2.76])t.box(len/2,y,.05,len,.07,.075,C.white,1);}
 else{t.box(len/2,.48,.035,len-.25,1.95,.035,C.glass,3);for(const u of [.13,len/2,len-.13])t.box(u,.37,.06,.06,2.30,.065,C.white,1);}
}
function annexMesh(g){
 for(let i=0;i<annex.length;i++)side(g,annex[i],annex[(i+1)%annex.length],i===0);
 const p=annex.map(([x,z])=>[x,2.94,z]),mid=(a,b,y)=>[(a[0]+b[0])/2,y,(a[2]+b[2])/2],r0=mid(p[0],p[3],4.02),r1=mid(p[1],p[2],4.02);
 g.quad(p[0],p[1],r1,r0,C.roof,14);g.quad(p[2],p[3],r0,r1,[.25,.28,.24],14);g.tri(p[1],p[2],r1,C.roof,14);g.tri(p[3],p[0],r0,C.roof,14);
 // A low corner porch faces the narrow path, without extending across it.
 polygon(g,porch,.12,[.45,.40,.31],12);const t=K.frame(g),a=porch[3],b=porch[2],gateX=145.1;
 for(const [lo,hi] of [[a[0],gateX-.5],[gateX+.5,b[0]]]){const point=x=>[x,a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])];
  for(const x of [lo,hi]){const p=point(x);t.box(p[0],.12,p[1],.07,.80,.07,C.wood,12);}
  for(const y of [.24,.78]){const p=point(lo),q=point(hi);t.beam([p[0],y,p[1]],[q[0],y,q[1]],.025,C.wood,12,4);}
  for(let x=lo+.18;x<hi;x+=.28){const p=point(x);t.box(p[0],.15,p[1],.045,.65,.045,C.wood,12);}
 }
}
const hutMesh=T.build;
function shedMesh(g){const t=K.frame(g);polygon(g,shed,2.87,[.29,.32,.25],14);
 for(let i=0;i<shed.length;i++){const a=shed[i],b=shed[(i+1)%shed.length];g.quad([a[0],.03,a[1]],[b[0],.03,b[1]],[b[0],2.78,b[1]],[a[0],2.78,a[1]],[.69,.72,.62],1);}
 for(const z of [-190.7,-186.6]){t.box(129.55,.32,z,.10,2.03,1.44,[.20,.27,.22],12);t.box(129.62,.32,z,.045,.06,1.52,C.white,1);}
 // The visible roof edge carries uneven leaves, with glimpses of plaster below.
 for(let i=0;i<21;i++){const z=-192.8+i*.42,x=129.1+.30*Math.sin(i*2.4),y=2.65+.20*Math.sin(i*3.2);t.oval(x,y,z,.53,.37,.42,i%2?C.leaf:[.27,.42,.21]);if(i%3===0)t.oval(x+.07,y-.47,z,.25,.55,.28,C.leaf);}
 for(let i=0;i<10;i++)t.oval(123.0+(i%4)*1.7,2.96,-191.7+Math.floor(i/4)*2.5,.92,.22,.86,C.leaf);
}
function hedgeMesh(g,path,w=.70,h=.76){for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=K.frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0]));t.box(len/2,.06,0,len,h,w,C.leaf,16);}}
function binMesh(g,x,z,i){const t=K.frame(g,x,z),col=i%2?[.35,.43,.40]:[.40,.46,.42],rust=[.43,.29,.18];
 for(const u of [-.46,.46])for(const v of [-.48,.48])t.beam([u-.05,.17,v],[u+.05,.17,v],.11,C.dark,2,6);
 if(i<6){
  t.box(0,.20,0,1.20,.94,1.38,col,2);t.quad([-.635,1.25,-.73],[.635,1.25,-.73],[.635,1.25,.73],[-.635,1.25,.73],[.15,.20,.18],2);
  t.box(-.615,.70,0,.035,.10,.72,[.22,.28,.24],2);
  if(i%2===0){t.quad([-.24,1.26,.17],[.40,1.26,.17],[.40,1.74,.17],[-.24,1.74,.17],[.57,.45,.29],7);t.quad([-.43,1.26,-.49],[-.04,1.26,-.49],[-.04,1.26,-.05],[-.43,1.26,-.05],[.63,.51,.34],7);}
 }else{
  const bottom=[[-.48,.20,-.55],[.48,.20,-.55],[.48,.20,.55],[-.48,.20,.55]],top=[[-.78,1.34,-.73],[.78,1.34,-.73],[.78,1.34,.73],[-.78,1.34,.73]];
  t.box(0,.18,0,.98,.08,1.12,[.20,.25,.22],2);
  for(let k=0;k<4;k++){const j=(k+1)%4;t.quad(bottom[k],bottom[j],top[j],top[k],k===0?rust:col,2);t.beam(top[k],top[j],.035,[.24,.29,.25],2,4);}
  t.box(-.705,.66,.16,.025,.29,.42,rust,2);t.box(-.716,.93,-.28,.018,.055,.38,[.65,.67,.54],7);
  if(i!==8){t.quad([-.29,1.04,.10],[.39,1.04,.10],[.39,1.61,.10],[-.29,1.61,.10],[.58,.44,.27],7);t.box(-.22,.94,-.25,.46,.38,.42,C.dark,2);}
 }
}
function containerWallMesh(g){for(let i=1;i<containerWall.length;i++){
 const a=containerWall[i-1],b=containerWall[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),t=K.frame(g,...a,Math.atan2(b[1]-a[1],b[0]-a[0])),face=i===1?.128:-.128;
 t.box(len/2,.02,0,len,1.48,.24,[.26,.48,.36],1);t.box(len/2,1.50,0,len+.04,.09,.31,[.34,.55,.41],1);
 for(let row=0;row<8;row++){const y=.12+row*.18;t.quad([0,y,face],[len,y,face],[len,y+.012,face],[0,y+.012,face],[.38,.55,.43],1);}
}}
function laneMesh(g){const t=K.frame(g);for(const run of southHedgeRuns)hedgeMesh(g,run);hedgeMesh(g,cafeHedge,.65,1.03);
 T.yardMesh(g);
 for(const [x,z] of conifers){t.oval(x,1.05,z,.56,1.01,.53,[.15,.28,.18]);t.oval(x,1.83,z,.35,.60,.36,[.17,.32,.19]);}
 polygon(g,yard,.018,C.concrete);containerWallMesh(g);bins.forEach(([x,z],i)=>binMesh(g,x,z,i));
 for(let i=0;i<3;i++)t.box(139.8+(i%2)*.43,.04,-218.8+i*1.04,.42,.38,.39,C.dark,2);
 t.box(box[0],.04,box[1],.96,.91,.64,[.25,.49,.38],2);for(const u of [-.34,.34])t.box(box[0]+u,.07,box[1]-.332,.025,.83,.025,[.37,.60,.47],2);
 for(const [x,z] of [pole])t.beam([x,.04,z],[x,6.40,z],.085,[.64,.65,.57],1,8);
 const wirePoints=[[135.5,5.95,-225.3],[pole[0],6.28,pole[1]],[142.36,6.25,-171.62]];
 for(let j=1;j<wirePoints.length;j++)for(let line=0;line<4;line++){const a=wirePoints[j-1],b=wirePoints[j];let last;for(let i=0;i<=18;i++){const f=i/18,p=[a[0]+(b[0]-a[0])*f+line*.16,a[1]+(b[1]-a[1])*f-.24*Math.sin(Math.PI*f)-line*.15,a[2]+(b[2]-a[2])*f];if(last)t.beam(last,p,.007,[.23,.25,.21],2,4);last=p;}}
}
const inHut=T.inHut;
function solid(x,z){if(J.inside(annex,x,z)||J.inside(shed,x,z)||inHut(x,z)||T.solid(x,z))return true;
 if(southHedgeRuns.some(run=>J.distance(run,x,z)<.37)||J.distance(cafeHedge,x,z)<.35||conifers.some(p=>Math.hypot(x-p[0],z-p[1])<.52))return true;
 if(bins.some((p,i)=>Math.abs(x-p[0])<(i<6?.63:.80)&&Math.abs(z-p[1])<(i<6?.72:.76))||J.distance(containerWall,x,z)<.15||Math.abs(x-box[0])<.51&&Math.abs(z-box[1])<.36||Math.hypot(x-pole[0],z-pole[1])<.20)return true;
 const a=porch[3],b=porch[2],lineZ=a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);return x>a[0]&&x<b[0]&&Math.abs(z-lineZ)<.10&&Math.abs(x-145.1)>.50;
}
function clearsTree(x,z){return T.clearsTree(x,z)||x>119&&x<158&&z>-232&&z<-180&&(J.inside(lawn,x,z)||J.inside(porch,x,z)||J.inside(yard,x,z)||J.distance(axis,x,z)<halfRoad+.65||J.distance(eastWalk,x,z)<1.22||J.distance(porchApproach,x,z)<1.05||J.distance(yardApproach,x,z)<1.05||J.inside(annex,x,z)||J.inside(shed,x,z)||inHut(x,z,1.0));}
function cells(park,fn){for(let iz=Math.max(0,Math.floor((-231-park.z0)/park.mpp));iz<=Math.min(park.h-1,Math.ceil((-181-park.z0)/park.mpp));iz++)for(let ix=Math.max(0,Math.floor((119-park.x0)/park.mpp));ix<=Math.min(park.w-1,Math.ceil((167-park.x0)/park.mpp));ix++)fn(iz*park.w+ix,park.x0+(ix+.5)*park.mpp,park.z0+(iz+.5)*park.mpp);}
function applyGround(cats,park){cells(park,(i,x,z)=>{const old=cats[i]&31;if([4,5,12,13].includes(old))return;
 if(J.inside(lawn,x,z)||J.distance(axis,x,z)<2.7&&[2,3].includes(old))cats[i]=65;
 const toiletGround=T.ground(x,z);if(toiletGround)cats[i]=toiletGround;
 if(J.distance(porchApproach,x,z)<.56||J.distance(yardApproach,x,z)<.62||J.inside(porch,x,z)||J.inside(yard,x,z))cats[i]=66;
 if(J.distance(eastWalk,x,z)<.68)cats[i]=67;
 if(J.distance(axis,x,z)<halfRoad)cats[i]=67;
});}
function applyObstacles(cats,park){cells(park,(i,x,z)=>{if(![4,5].includes(cats[i]&31)&&(solid(x,z)||T.solid(x,z,park.mpp*.42)||Math.hypot(x-pole[0],z-pole[1])<.20+park.mpp*.42))cats[i]=77;});}
const api={station,views,axis,halfRoad,eastWalk,porchApproach,yardApproach,annex,porch,hut,shed,yard,lawn,southHedge,southHedgeRuns,cafeHedge,conifers,bins,containerWall,box,pole,trees,entries,annexMesh,hutMesh,shedMesh,laneMesh,solid,clearsTree,applyGround,applyObstacles};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkKhutorokLane=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-suspension-bridge.js ===
// Suspension footbridge OSM 46869602; photo-led proportions, not a survey.
(function(root){
'use strict';
const a=[-14.16,432.42],b=[-41.6,471.92],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
const width=2.2,missing=[19,43,78,109,137],pitch=.31;
// The two road/footpath openings marked by the user beside the bridgehead.
const fenceGaps=[{x:7,z:440,r:6,cat:3},{x:11.5,z:409.6,r:3.5,cat:2}];
function fenceGap(x,z){return fenceGaps.find(p=>Math.hypot(x-p.x,z-p.z)<p.r);}
function local(x,z){return {s:(x-a[0])*dx+(z-a[1])*dz,l:(x-a[0])*dz-(z-a[1])*dx};}
function at(s,l,y){return [a[0]+dx*s+dz*l,y,a[1]+dz*s-dx*l];}
function smooth(t){t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);}
function deck(s){return .55+.70*Math.pow(2*Math.max(0,Math.min(1,s/length))-1,2);}
function height(x,z){
 const {s,l}=local(x,z);
 if(s>=-2&&s<=.5&&l>=1.1&&l<=5.2)return 1.25*(1-smooth((l-1.6)/3.6));
 if(s< -8||s>length+6||Math.abs(l)>1.65)return null;
 return s<0?1.25*smooth((s+8)/6):s>length?1.25*(1-smooth((s-length)/6)):deck(s);
}
function surface(x,z){
 const {s,l}=local(x,z);
 if(s>=-2.4&&s<=.7&&l>=1&&l<=6)return 2;
 if(s< -9||s>length+7)return null;
 if(s<0||s>length)return Math.abs(l)<1.65?2:null;
 if(Math.abs(l)<=width/2)return 2;
 return Math.abs(l)<1.55?13:null;
}
function clearsTree(x,z){const {s,l}=local(x,z);return (s> -9&&s<length+7&&Math.abs(l)<2.1)||(s> -3&&s<1.2&&l>0&&l<6.5);}
function entries(){const c=at(length/2,0,0);return [{id:'suspension-bridge',kind:'suspensionBridge',cx:c[0],cz:c[2]}];}
function applyGround(cats,park){
 for(const p of fenceGaps){
  for(let iz=Math.max(0,Math.floor((p.z-p.r-park.z0)/park.mpp));iz<Math.min(park.h,Math.ceil((p.z+p.r-park.z0)/park.mpp));iz++)
  for(let ix=Math.max(0,Math.floor((p.x-p.r-park.x0)/park.mpp));ix<Math.min(park.w,Math.ceil((p.x+p.r-park.x0)/park.mpp));ix++){
   const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,i=iz*park.w+ix;
   if(Math.hypot(x-p.x,z-p.z)<p.r&&(cats[i]&31)===13)cats[i]=64|p.cat;
  }
 }
 for(let iz=Math.max(0,Math.floor((a[1]-12-park.z0)/park.mpp));iz<Math.min(park.h,Math.ceil((b[1]+12-park.z0)/park.mpp));iz++)
 for(let ix=Math.max(0,Math.floor((b[0]-12-park.x0)/park.mpp));ix<Math.min(park.w,Math.ceil((a[0]+12-park.x0)/park.mpp));ix++){
  const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,{s,l}=local(x,z),i=iz*park.w+ix;
  // Keep water visible below missing planks; navigation uses the analytic deck.
  if(s>1&&s<length-1&&Math.abs(l)<1.6)cats[i]=64|4;
  else if(surface(x,z)===2)cats[i]=64|2;
 }
}
function build(g){
 const steel=[.19,.18,.15],cable=[.27,.24,.18],concrete=[.52,.52,.47];
 const beam=(s,l,y,t,m,v,r,c)=>g.beam(at(s,l,y),at(t,m,v),r,c||cable,2,6);
 const n=Math.ceil(length/pitch);
 for(let i=0;i<n;i++){
  if(missing.includes(i))continue;
  const s=i*pitch,t=Math.min(length,(i+1)*pitch-.018),edge=width/2+.035*Math.sin(i*7.3),shift=.035*Math.sin(i*3.1);
  const col=[.43,.40,.33].map((c,k)=>c+(.035*Math.sin(i*2.7))+(k===2?.01:0));
  const p=[at(s,-edge+shift,deck(s)),at(t,-edge+shift,deck(t)),at(t,edge+shift,deck(t)),at(s,edge+shift,deck(s))];
  g.quad(...p,col,4);
  for(let j=0;j<4;j++){const k=(j+1)%4;g.quad(p[k],p[j],[p[j][0],p[j][1]-.075,p[j][2]],[p[k][0],p[k][1]-.075,p[k][2]],col.map(c=>c*.7),4);}
  // Long grain cracks run across each weathered plank.
  if(i%3===0)beam(s+.09,-edge+.12,deck(s+.09)+.003,s+.09,edge-.18,deck(s+.09)+.003,.004,[.25,.23,.19]);
 }
 for(const side of [-1,1]){
  const l=side*1.12;
  for(let s=0;s<length;s+=.5){
   const t=Math.min(length,s+.5),top=u=>deck(u)+1.35+1.55*Math.pow(2*u/length-1,2);
   beam(s,l,top(s),t,l,top(t),.024);
   for(const rise of [.48,.92]){
    const rail=u=>deck(u)+rise-.10*Math.sin(Math.PI*((u%2)/2));
    beam(s,l,rail(s),t,l,rail(t),.013);
   }
   beam(s,side*.94,deck(s)-.11,t,side*.94,deck(t)-.11,.025,steel);
  }
  for(let s=.4;s<length;s+=2){
   const top=deck(s)+1.35+1.55*Math.pow(2*s/length-1,2);
   beam(s,l,deck(s)-.12,s,l,top,.013,steel);
   g.box(...at(s,l,deck(s)-.13),.065,.19,.065,steel,2);
  }
 }
 for(const s of [0,length]){
  for(const l of [-1.48,1.48])beam(s,l,.05,s,l,4.5,.10,concrete);
  beam(s,-1.48,4.4,s,1.48,4.4,.09,steel);
 }
 // Concrete bridgehead, with the photographed stairs descending sideways.
 g.quad(at(-2,-1.6,1.25),at(0,-1.6,1.25),at(0,1.6,1.25),at(-2,1.6,1.25),concrete,1);
 for(let i=0;i<10;i++){
  const l=1.6+i*.36,h=1.25*(1-i/10),t=l+.36;
  g.quad(at(-2,l,h),at(.5,l,h),at(.5,t,h),at(-2,t,h),concrete,1);
  g.quad(at(-2,t,h),at(.5,t,h),at(.5,t,h-.125),at(-2,t,h-.125),[.39,.40,.36],1);
 }
 for(const s of [-2.15,.65])for(let i=0;i<10;i++){
  const l=1.6+i*.36,h=1.25*(1-i/10);
  beam(s,l,h+.25,s,l+.36,h+.125,.13,concrete);
 }
 // Short landings blend into the existing shore paths without a raised lip.
 for(const end of [0,length])for(let i=0;i<12;i++){
  const s=end===0?-8+i*6/12:length+i*6/12,t=s+.5;
  const h=u=>end===0?1.25*smooth((u+8)/6):1.25*(1-smooth((u-length)/6));
  g.quad(at(s,-1.5,h(s)),at(t,-1.5,h(t)),at(t,1.5,h(t)),at(s,1.5,h(s)),concrete,1);
 }
}
const api={a,b,length,dx,dz,width,missing,pitch,fenceGaps,fenceGap,local,at,deck,height,surface,clearsTree,entries,applyGround,build};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkSuspensionBridge=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-zoo.js ===
// A fictional walkable zoo inside the mapped Safari Park, not a surveyed layout.
(function(root){
'use strict';
const pens=[
 {id:'giraffe',name:'ЖИРАФЫ',x:-120,z:-160,w:38,d:28,count:3,color:[.77,.58,.27]},
 {id:'zebra',name:'ЗЕБРЫ',x:-145,z:-110,w:34,d:30,count:4,color:[.82,.82,.73]},
 {id:'lion',name:'ЛЬВЫ',x:-48,z:-112,w:28,d:34,count:2,color:[.66,.44,.20]},
 {id:'elephant',name:'СЛОНЫ',x:-125,z:-35,w:38,d:34,count:2,color:[.47,.49,.47]},
 {id:'monkey',name:'ОБЕЗЬЯНЫ',x:-48,z:-30,w:26,d:30,count:5,color:[.36,.23,.13]},
 {id:'flamingo',name:'ФЛАМИНГО',x:-1,z:-181,w:28,d:18,count:9,color:[.92,.49,.53],water:true}
];
const walks=[[[32,-193],[28,-199],[23,-210],[-24,-210],[-33,-186],[-30,-161],[-64,-136],[-88,-111],[-95,-75],[-95,-10]],
 [[-30,-161],[-53,-179],[-96,-181],[-146,-181]],
 [[-96,-181],[-98,-152],[-98,-142],[-113,-133],[-115,-110],[-95,-75]],
 [[-88,-111],[-69,-111]], [[-95,-35],[-69,-35]], [[-95,-60],[-70,-60],[-25,-65]],
 [[-113,-133],[-145,-133]], [[-95,-60],[-125,-60]],
 [[-69,-111],[-69,-136],[-48,-136]], [[-69,-35],[-69,-53],[-48,-53]]];
const start={x:-96,z:-181,heading:-2.2};
const legSpec={giraffe:{x:.40,z:.85,y:1.7,r:.11},zebra:{x:.30,z:.63,y:.9,r:.10},lion:{x:.33,z:.67,y:.65,r:.12},elephant:{x:.62,z:1.0,y:1.15,r:.23},monkey:{x:.19,z:.28,y:.52,r:.07},flamingo:{x:.12,z:0,y:.90,r:.028}};
function distance(path,x,z){let best=Infinity;for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],dx=b[0]-a[0],dz=b[1]-a[1],u=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));best=Math.min(best,Math.hypot(x-a[0]-u*dx,z-a[1]-u*dz));}return best;}
function inPen(p,x,z,margin=0){return Math.abs(x-p.x)<p.w/2+margin&&Math.abs(z-p.z)<p.d/2+margin;}
function solid(x,z,r=0){return pens.some(p=>!p.water&&inPen(p,x,z,r));}
function clearsTree(x,z){return pens.some(p=>!p.water&&inPen(p,x,z,4.5))||walks.some(p=>distance(p,x,z)<3.6);}
function replacesFence(x,z){return walks.some(p=>distance(p,x,z)<2.6)&&x<34&&z> -216&&z< -8;}
function applyGround(cats,park){
 for(let iz=Math.max(0,Math.floor((-214-park.z0)/park.mpp));iz<Math.min(park.h,Math.ceil((-7-park.z0)/park.mpp));iz++)
 for(let ix=Math.max(0,Math.floor((-167-park.x0)/park.mpp));ix<Math.min(park.w,Math.ceil((37-park.x0)/park.mpp));ix++){
  const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,i=iz*park.w+ix,c=cats[i]&31;
  if(c===4||c===5)continue;
  const pen=pens.find(p=>!p.water&&inPen(p,x,z));
  if(pen)cats[i]=64|32|6;
  else if(walks.some(p=>distance(p,x,z)<2.2))cats[i]=64|2;
 }
}
function entries(){return pens.map(p=>({id:'zoo:'+p.id,kind:'zooEnclosure',cx:p.x,cz:p.z,pen:p}));}
function oval(g,x,y,z,rx,ry,rz,col,material=7){
 const at=(i,j)=>{const a=i*Math.PI/5,b=-Math.PI/2+j*Math.PI/5;return [x+Math.cos(a)*Math.cos(b)*rx,y+Math.sin(b)*ry,z+Math.sin(a)*Math.cos(b)*rz];};
 for(let j=0;j<5;j++)for(let i=0;i<10;i++)g.quad(at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1),typeof col==='function'?col(i,j):col,material);
}
function enclosure(g,e,label){const p=e.pen,wood=[.37,.27,.17],steel=[.26,.31,.25],rock=[.53,.51,.43];
 const xmin=p.x-p.w/2,xmax=p.x+p.w/2,zmin=p.z-p.d/2,zmax=p.z+p.d/2;
 // The waterbird pond keeps its existing bank and surface.
 if(!p.water){
  for(const [a,b] of [[[xmin,zmin],[xmax,zmin]],[[xmax,zmin],[xmax,zmax]],[[xmax,zmax],[xmin,zmax]],[[xmin,zmax],[xmin,zmin]]]){
   const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
   for(let s=0;s<=len;s+=2.5){const u=s/len,x=a[0]+(b[0]-a[0])*u,z=a[1]+(b[1]-a[1])*u;g.box(x,0,z,.14,1.5,.14,wood,4);}
   for(const y of [.45,1.05,1.45])g.beam([a[0],y,a[1]],[b[0],y,b[1]],.035,steel,2,5);
   // Thin upright bars make an actual enclosure while leaving animals visible.
   for(let s=.4;s<len;s+=.65){const u=s/len,x=a[0]+(b[0]-a[0])*u,z=a[1]+(b[1]-a[1])*u;g.beam([x,.08,z],[x,1.45,z],.012,steel,2,4);}
  }
  const roof=p.id==='giraffe'?4.8:3.1,at=[p.x- p.w*.25,p.z+p.d*.27];
  for(const dx of [-2.5,2.5])for(const dz of [-2,2])g.box(at[0]+dx,.01,at[1]+dz,.20,roof,.20,wood,4);
  g.box(at[0],roof,at[1],6,.18,5,[.33,.27,.19],4);
  for(let i=0;i<4;i++)oval(g,p.x+Math.cos(i*2)*p.w*.25,.3,p.z+Math.sin(i*2)*p.d*.23,1.1,.6,.8,rock,1);
  if(p.id==='monkey')for(let i=0;i<3;i++){
   const x=p.x-5+i*5;g.beam([x,.1,p.z],[x,3.5,p.z],.18,wood,4,6);if(i)g.beam([x-5,3,p.z],[x,2.5,p.z],.045,wood,4,5);
  }
 }
 const sx=p.x,sz=p.water?-211.5:p.z-p.d/2-1.2;
 for(const x of [sx-1.6,sx+1.6])g.box(x,.02,sz,.10,1.85,.10,wood,4);
 g.box(sx,1.3,sz,3.7,.72,.14,[.18,.32,.23],4);
 if(label){const t={beam:(a,b,r,c,m,n)=>g.beam([sx-a[0],a[1],sz-.085-a[2]],[sx-b[0],b[1],sz-.085-b[2]],r,c,m,n)};label(t,p.name,1.53,0,3.2,.31,[.95,.89,.70]);}
}
function animal(g,kind,part){
 const p=pens.find(p=>p.id===kind),c=p.color,legs=legSpec[kind],dark=[.12,.12,.11],ivory=[.87,.86,.73];
 if(part==='leg'){g.box(0,-legs.y,0,legs.r*2,legs.y,legs.r*2,c,7);if(kind!=='flamingo')g.box(0,-legs.y,-legs.r*.4,legs.r*2.3,.12,legs.r*3,dark,7);return;}
 const body=kind==='elephant'?[.86,1.0,1.6]:kind==='giraffe'?[.56,.66,1.3]:kind==='flamingo'?[.30,.30,.58]:kind==='monkey'?[.31,.40,.46]:[.48,.49,1.05];
 const y=legs.y+body[1]*.65;
 const coat=(i,j)=>kind==='zebra'?(Math.floor((Math.sin((i+.5)*Math.PI/5)*Math.cos(-Math.PI/2+(j+.5)*Math.PI/5)+1)*8)%2?dark:ivory):kind==='giraffe'?((i*3+j)%4===0?[.39,.25,.12]:c):c;
 oval(g,0,y,0,...body,coat);
 let headY=y+.45,headZ=-body[2];
 if(kind==='giraffe'){
  g.beam([0,y,-.7],[0,4.15,-1.1],.23,c,7,8);headY=4.25;headZ=-1.25;
  oval(g,0,headY,headZ,.27,.29,.55,c);
  for(const x of [-.15,.15]){g.beam([x,4.42,-1.10],[x,4.77,-1.1],.045,c,7,5);oval(g,x,4.78,-1.1,.075,.07,.07,dark);oval(g,x*2,4.45,-1.04,.19,.08,.12,c);}
  for(let i=0;i<6;i++)oval(g,.20,y+.4+i*.22,-.78-i*.045,.045,.07,.10,[.41,.26,.12]);
 }else if(kind==='flamingo'){
  const neck=[[0,y,-.4],[0,1.65,-.64],[0,2.0,-.49],[0,2.15,-.77]];
  for(let i=1;i<neck.length;i++)g.beam(neck[i-1],neck[i],.065,c,7,6);
  headY=2.15;headZ=-.82;oval(g,0,headY,headZ,.13,.13,.22,c);g.beam([0,2.12,-.95],[0,2.02,-1.14],.065,ivory,7,5);g.beam([0,2.02,-1.14],[0,1.96,-1.17],.06,dark,7,5);
 }else{
  if(kind==='lion')oval(g,0,headY-.04,headZ+.10,.63,.66,.44,[.37,.22,.11]);
  oval(g,0,headY,headZ,kind==='elephant'?.55:.34,kind==='elephant'?.6:.35,.48,c);
  if(kind==='zebra')g.box(0,y+.4,-.38,.10,.24,1.3,dark,7);
  for(const side of [-1,1])oval(g,side*(kind==='elephant'?.61:.27),headY+.16,headZ+.10,kind==='elephant'?.40:.14,kind==='elephant'?.67:.18,.10,c);
  if(kind==='elephant'){
   for(let i=0;i<5;i++)g.beam([0,headY-i*.32,headZ-.38-i*.10],[0,headY-(i+1)*.32,headZ-.48-i*.10],.16-i*.017,c,7,7);
   for(const side of [-1,1])g.beam([side*.29,headY-.24,headZ-.30],[side*.37,headY-.54,headZ-.95],.055,ivory,7,5);
  }else oval(g,0,headY-.10,headZ-.37,.23,.15,.26,kind==='monkey'?[.70,.52,.35]:c);
 }
 const eyeX=kind==='giraffe'?.24:kind==='elephant'?.42:kind==='flamingo'?.115:.28;
 for(const side of [-1,1])oval(g,side*eyeX,headY+.08,headZ-.24,.045,.05,.04,dark);
 if(kind!=='flamingo'){
  const tailLength=kind==='monkey'?1.4:.7;
  g.beam([0,y,body[2]*.85],[.18,y+.25,body[2]+tailLength],.045,c,7,5);
  oval(g,.18,y+.25,body[2]+tailLength,.09,.10,.10,dark);
 }
}
function create(sample){
 const animals=[];
 pens.forEach((p,index)=>{
  for(let i=0;i<p.count;i++){
   const x=p.x+((i%3)-1)*p.w*.18,z=p.z+(Math.floor(i/3)-.5)*p.d*.18;
   if(p.water&&sample&&(sample(x,z)&31)!==4)continue;
   animals.push({species:p.id,pen:index,x,z,heading:i*1.8,phase:i,wait:i*.4,target:null,v:0,serial:animals.length});
  }
 });return {animals,time:0};
}
function update(pop,dt){
 pop.time+=dt;
 pop.animals.forEach(d=>{
  const p=pens[d.pen];d.phase+=dt*(d.v?5:1);d.wait-=dt;d.v=0;
  if(d.wait>0)return;
  if(!d.target){const a=d.serial*2.4+pop.time*.23;d.target={x:p.x+Math.cos(a)*(p.w/2-4),z:p.z+Math.sin(a)*(p.d/2-4)};}
  const dx=d.target.x-d.x,dz=d.target.z-d.z,dist=Math.hypot(dx,dz),speed=d.species==='elephant'?.5:d.species==='flamingo'?.25:.75;
  if(dist<.15){d.target=null;d.wait=2+(d.serial%4);return;}
  const step=Math.min(dist,speed*dt);d.x+=dx/dist*step;d.z+=dz/dist*step;d.heading=Math.atan2(dx,-dz);d.v=speed;
 });
}
const api={pens,walks,start,legSpec,distance,inPen,solid,clearsTree,replacesFence,applyGround,entries,enclosure,animal,create,update};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkZoo=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-challenges.js ===
// Activity locations follow the park's existing paths and clearings.
(function (root) {
  'use strict';

  const basket = { x:112.5, z:188.5, heading:-1.1 };
  const groves = [
    { x:97, z:183.5, clue:'У западной аллеи, за кромкой тропы', patches:[[100,184],[94,183]] },
    { x:125.5, z:163, clue:'У северной тропы, между стволами', patches:[[124,167],[127,159]] },
    { x:128, z:211.5, clue:'В лесу к юго-востоку от развилки', patches:[[129,208],[126.8,215.2]] }
  ];
  const mushrooms = groves.flatMap((grove,area) => grove.patches.map(([x,z]) => ({x,z,area})));

  const grid = { x:68.1, z:-149, heading:2.929 };
  const raceSign = { x:65, z:-148.9, heading:grid.heading };
  const halfWidth = 1.85;
  const gates = [
    [72.3,-130,2.929], [77.13,-106,2.929], [80.25,-92,2.959],
    [98,-83.27,1.464,'На перекрёстке налево'], [123,-86.1,1.464],
    [145.25,-103,-.072,'На перекрёстке налево'], [144.5,-118.5,-.044]
  ].map(([x,z,heading,hint]) => ({x,z,heading,hint,forwardX:Math.sin(heading),forwardZ:-Math.cos(heading)}));
  const lane = [
    [grid.x,grid.z], [81.1,-87], [84.2,-82.5], [86.5,-81.9],
    [141.5,-87.6], [144.5,-89.4], [145.65,-93], [144.5,-118.5]
  ];

  function crossing(gate, oldX, oldZ, x, z) {
    const {forwardX,forwardZ} = gate;
    const from = (oldX-gate.x) * forwardX + (oldZ-gate.z) * forwardZ;
    const to = (x-gate.x) * forwardX + (z-gate.z) * forwardZ;
    if (from >= 0 || to < 0) return null;
    const t = from / (from - to);
    const dx = oldX + (x-oldX) * t - gate.x;
    const dz = oldZ + (z-oldZ) * t - gate.z;
    return Math.abs(dz * forwardX - dx * forwardZ) <= halfWidth ? t : null;
  }

  function timeLabel(seconds, digits = 2) {
    return seconds.toFixed(digits).replace('.',',') + ' с';
  }

  const api = {basket, groves, mushrooms, grid, raceSign, gateHalfWidth:halfWidth, gates, lane, crossing, timeLabel};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkChallenges = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-photo.js ===
// Shore subjects and framing rules shared by the game and its tests.
(function (root) {
  'use strict';

  const tasks = [
    {id:'buoy',title:'Буй крупным планом',hint:'С конца настила сними красный буй крупным планом'},
    {id:'gull',title:'Чайка над водой',hint:'Дождись, когда чайка взлетит с буйка'},
    {id:'pier',title:'Причал с воды',hint:'Возьми лодку или катамаран, отплыви к метке и сними причал целиком'}
  ];

  function course(dock, buoy, local) {
    const at = (across,along) => local(dock,across,-along);
    const entrance = at(0,12.7);
    const tip = at(0,dock.length - 1.45), edge = at(0,dock.length - .05);
    return {station:{...at(.94,13.7),heading:dock.heading}, entrance, tip, buoy, heading:dock.heading,
      water:{...at(15,36),range:8}, pierEnds:[[dock.x,.14,dock.z],[edge.x,.23,edge.z]]};
  }

  function buoyLift(time) { return .034 + Math.sin(time * 2) * .023; }

  function gullPose(course, seconds, time) {
    const elapsed = seconds % 10;
    const progress = Math.max(0,(elapsed-3)/7);
    const phase = Math.PI * 2 * progress;
    const across = 4.6 * Math.sin(phase), back = 3 * (1 - Math.cos(phase));
    const c = Math.cos(course.heading), s = Math.sin(course.heading);
    const perched = elapsed < 3;
    return {x:course.buoy.x + c*across-s*back, z:course.buoy.z + s*across+c*back,
      y:1.06 + buoyLift(time) + 2.35*Math.sin(Math.PI*progress),
      heading:course.heading + Math.atan2(4.6*Math.cos(phase),-3*Math.sin(phase)),
      pitch:perched ? 0 : .24*Math.cos(Math.PI*progress), wing:seconds * 18,
      dive:null, perched, airborne:progress > .055 && progress < .945};
  }

  function lensFov(base, aspect, zoom) {
    return 2 * Math.atan(Math.tan(base / 2) * Math.max(1,1.04/aspect) / zoom);
  }

  function project(view, projection, [x,y,z], radius = 0) {
    const depth = -(view[2]*x + view[6]*y + view[10]*z + view[14]);
    if (depth <= .08 || depth > 100) return null;
    const sx = projection[0] / depth, sy = projection[5] / depth;
    return {x:(view[0]*x + view[4]*y + view[8]*z + view[12])*sx,
      y:(view[1]*x + view[5]*y + view[9]*z + view[13])*sy, rx:radius*sx, ry:radius*sy};
  }

  function inFrame(point, edge = .89) {
    return point && Math.abs(point.x) + point.rx <= edge && Math.abs(point.y) + point.ry <= edge;
  }

  function distance(actor, point) { return Math.hypot(actor.x-point.x,actor.z-point.z); }

  function grade(id, route, frame) {
    const {actor,mode,view,projection,time,bird} = frame;
    function shot(hint, points = []) { return {ready:!hint,hint,points}; }
    if (id === 'pier') {
      if (mode !== 'sail') return shot('Этот кадр снимают с лодки или катамарана');
      if (distance(actor,route.water) > route.water.range) return shot('Отплыви к метке со стороны воды');
      const points = route.pierEnds.map(end => project(view,projection,end));
      if (!points.every(point => inFrame(point))) return shot('Возьми в кадр оба конца причала',points);
      if (Math.abs(points[0].x-points[1].x) < .32) return shot('Сними причал сбоку, чтобы были видны настил и берег',points);
      return shot(null,points);
    }

    if (mode !== 'walk' || distance(actor,route.tip) > 4.5) return shot('Подойди к концу настила');
    if (id === 'buoy') {
      const p = project(view,projection,[route.buoy.x,.48+buoyLift(time),route.buoy.z],.48);
      if (!inFrame(p,.73)) return shot('Наведи центр кадра на красный буй',[p]);
      if (Math.max(p.rx,p.ry) < .13) return shot('Приблизь буй зумом, чтобы были видны полосы',[p]);
      return shot(null,[p]);
    }
    if (id === 'gull' && bird) {
      const p = project(view,projection,[bird.x,bird.y,bird.z],.49);
      if (!bird.airborne) return shot('Дождись взлёта чайки у буйка',[p]);
      if (!inFrame(p) || p.rx < .023) return shot('Поймай летящую чайку в кадр',[p]);
      return shot(null,[p]);
    }
    return shot('Наведи камеру на цель');
  }

  const api = {tasks,course,buoyLift,gullPose,lensFov,project,grade};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkPhoto = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-venues.js ===
// Interactable locations follow the footprints already present in the world.
(function (root) {
  'use strict';

  const TAU = 2 * Math.PI;
  const families = [
    'bumper','coaster','bumper','tunnel','slide','spin','spin','jump','carousel','spin','bumper','spin',
    'carousel','water','slide','carousel','wheel','rail','pendulum','tunnel','tunnel','carousel','swing',
    'jump','carousel','spin','swing','pendulum','carousel','carousel','jump','water','water','water',
    'jump','rail','wedding','jump','pendulum','water','gallery','water','jump','bumper','pendulum','jump','gallery'
  ];
  const titles = {
    0:'Взрослый автодром',1:'Американские горки',2:'Детский автодром',3:'Трансильвания',
    8:'Карусель с зайцем',11:'Орбита-420',13:'Каноэ-ривер',14:'Дорога сказок',16:'Колесо обозрения',32:'Детские лодочки',
    39:'Детские лодочки у восточной аллеи',40:'Тир «Весёлое путешествие»',45:'Детский городок',46:'Тир у Тропиканки'
  };
  const models = {
    4:'slide',5:'rotor',7:'spring',11:'orbiter',12:'rotor',13:'pool',14:'slide',15:'rotor',
    18:'rocker',21:'rotor',22:'chairs',24:'rotor',32:'pool',33:'pool',34:'trampoline',
    35:'rail',37:'trampoline',38:'rocker',39:'pool',40:'gallery',42:'spring',44:'rocker'
  };
  const retired = new Set([10,19,20,30,31,41,43]);
  const types = {
    bumper:[20,75], coaster:[28,130], tunnel:[17,65], slide:[12,55], spin:[20,80], jump:[15,45],
    carousel:[18,70], water:[21,65], rail:[24,85], wheel:[38,120], pendulum:[23,95], swing:[23,90], gallery:[20,35]
  };
  const dishes = [
    {id:'tea',title:'Чай',price:40,restore:.55,seconds:2.0},
    {id:'bun',title:'Булочка',price:65,restore:1.25,seconds:2.7},
    {id:'meal',title:'Горячий обед',price:135,restore:4,seconds:4.1}
  ];
  const cafeNames = {alleyCafe:'Тропиканка',veranda:'Веранда',tutCoffee:'Тут кофе',bikeCafe:'Велокафе',khutorok:'Хуторок'};

  function geometry(points, x, z) {
    const [xs,zs] = [points.map(p => p[0]),points.map(p => p[1])];
    const radius=points.reduce((nearest,[ax,az],i)=>{
      const [bx,bz]=points[(i+1)%points.length],dx=bx-ax,dz=bz-az;
      const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
      return Math.min(nearest,Math.hypot(x-ax-dx*t,z-az-dz*t));
    },Infinity);
    return {x,z,pts:points,rx:(Math.max(...xs)-Math.min(...xs))/2,rz:(Math.max(...zs)-Math.min(...zs))/2,
      radius:Math.max(.45,radius)};
  }

  function rectangle(x,z,rx,rz) { return [[x-rx,z-rz],[x+rx,z-rz],[x+rx,z+rz],[x-rx,z+rz]]; }

  function center(points) {
    return points.reduce(([x,z],[a,b]) => [x+a/points.length,z+b/points.length],[0,0]);
  }

  function outline(points, x, z, dx, dz) {
    let extent = 0;
    for (let i=0;i<points.length;i++) {
      const [u,v]=points[i], [endX,endZ]=points[(i+1)%points.length];
      const ax=u-x, az=v-z, sx=endX-u, sz=endZ-v;
      const cross=dx*sz-dz*sx;
      if (Math.abs(cross)<1e-6) continue;
      const a=(ax*dz-az*dx)/cross, t=(ax*sz-az*sx)/cross;
      if (a>=0 && a<=1) extent=Math.max(extent,t);
    }
    return extent;
  }

  function gateFor(site, world, used, explicit) {
    function clear(x,z) { return !world.blocked(x,z,.36) && world.surface(x,z)!==0 && world.surface(x,z)!==10; }
    function gate(x,z) { return {x,z,heading:Math.atan2(site.x-x,z-site.z)}; }
    if (explicit && clear(...explicit)) return gate(...explicit);
    let best = null, bestCost = Infinity;
    for (let i=0;i<32;i++) {
      const yaw=TAU*i/32, dx=Math.cos(yaw), dz=Math.sin(yaw);
      const edge=outline(site.pts,site.x,site.z,dx,dz);
      for (const offset of [1.05,1.85,3.1,4.6,6.2,8.2,11.2]) {
        const x=site.x+(edge+offset)*dx,z=site.z+(edge+offset)*dz;
        if (!clear(x,z) || !clear(x+dx*.8,z+dz*.8)) continue;
        const paved=[2,3,9,11].includes(world.surface(x,z));
        const neighbor=used.some(at => Math.hypot(at.x-x,at.z-z)<2.7);
        const cost=offset+(paved ? 0 : 4.7)+(neighbor ? 12 : 0);
        if (cost<bestCost) { best=gate(x,z); bestCost=cost; }
      }
    }
    return best;
  }

  function catalog(park, entries, wheel, world) {
    const used=[], rides=[];
    for (const [index,raw] of park.rides.entries()) {
      const type=families[index];
      if (!type || type==='wedding' || retired.has(index)) continue;
      const id='ride-r'+index, entry=entries.find(item => item.id==='r'+index);
      const [x,z]=entry ? [entry.cx,entry.cz] : center(raw.pts);
      const fps=index===46 ? rectangle(x,z,1.9,3) : index===45 ? rectangle(x,z,2.8,8) :
        index===8 ? rectangle(x,z,2.4,2.4) : raw.pts;
      const site=geometry(fps,x,z), [duration,price]=types[type];
      const gate=gateFor(site,world,used,index===46 ? [51.13,-262.8] : null);
      if (!gate) continue;
      used.push(gate);
      rides.push({...site,id,index,type,model:models[index],title:titles[index]||raw.name,gate,duration,price,
        wheel:type==='wheel' ? wheel : null});
    }
    const cafes=[];
    for (const entry of entries.filter(entry => Object.hasOwn(cafeNames,entry.kind))) {
      const site=geometry(entry.pts,entry.cx,entry.cz);
      const gate=gateFor(site,world,used,entry.kind==='alleyCafe' ? [47.08,-281.60] : null);
      if (!gate) continue;
      used.push(gate);
      cafes.push({id:'cafe-'+entry.id,title:cafeNames[entry.kind],type:'cafe',gate,
        seat:entry.kind==='alleyCafe' ? world.terraceSeat : null});
    }
    return {rides,cafes};
  }

  function ease(t) { return t*t*(3-2*t); }
  function track(ride, turn, coaster) {
    const a=turn*TAU, {x,z,rx,rz}=ride;
    if (coaster) return [x+Math.cos(a)*(rx-2),2.1+8*((1+Math.sin(a))/2)**2+2*Math.sin(a*2)**2,z+Math.sin(a)*(rz-2)];
    return [x+Math.cos(a)*rx*.78,.55+.28*Math.sin(a*2),z+Math.sin(a)*rz*.78];
  }

  function facing(x,y,z,heading,roll=0) { return {x,y,z,heading,roll}; }

  function slidePoint(ride,t) {
    const a=t*Math.PI, r=ride.radius;
    return [ride.x+r*.64*Math.cos(a),.31+Math.max(1,r*.43)*(1-t)**1.35,ride.z+r*.28*Math.sin(a)];
  }

  function rockerLength(ride) {
    return Math.max(.63,Math.min(5.45,ride.radius,ride.rz*.79));
  }

  function orbitFrame(ride,time) {
    const t=Math.max(0,Math.min(1,time/ride.duration));
    const tilt=.79*Math.sin(Math.PI*t)**2, radius=ride.radius*.63;
    return {angle:6*Math.PI*ease(t),tilt,y:.66+radius*Math.sin(tilt),radius};
  }

  function orbitRotor(g,ride) {
    const radius=ride.radius*.63, silver=[.83,.86,.85], blue=[.13,.38,.68], cushion=[.095,.20,.30];
    const ring=(a,y,r)=>[Math.sin(a)*r,y,-Math.cos(a)*r];
    for(let i=0;i<24;i++){
      const a=i*TAU/24,b=(i+1)*TAU/24;
      g.tri([0,0,0],ring(b,0,radius+.40),ring(a,0,radius+.40),silver,2);
      g.beam(ring(a,0,radius+.43),ring(b,0,radius+.43),.063,blue,2,4);
      if(i%2)continue;
      const [x,,z]=ring(a,0,radius);
      g.beam([0,-.12,0],[x,-.07,z],.047,silver,2,4);
      g.box(x,.06,z,.56,.23,.48,blue,7);
      g.box(x,.275,z,.49,.24,.18,cushion,7);
    }
  }

  function ridePose(ride, time) {
    const t=Math.max(0,Math.min(1,time/ride.duration)), u=ease(t), {x,z,type}=ride;
    const r=ride.radius, a=TAU*u, bob=Math.sin(a*3)**2;
    const energy=Math.sin(Math.PI*t)**2;
    if (ride.model==='orbiter') {
      const frame=orbitFrame(ride,time), dx=Math.sin(frame.angle)*frame.radius, seat=.32;
      return facing(x+Math.cos(frame.tilt)*dx-seat*Math.sin(frame.tilt),
        frame.y+Math.sin(frame.tilt)*dx+seat*Math.cos(frame.tilt),z-Math.cos(frame.angle)*frame.radius,
        frame.angle,frame.tilt*Math.cos(frame.angle));
    }
    if (type==='wheel') {
      const w=ride.wheel, phase=a-Math.PI/2, dx=Math.cos(phase)*w.radius;
      return {...facing(w.x+Math.cos(w.yaw)*dx,w.hub+Math.sin(phase)*w.radius-1.29,w.z+Math.sin(w.yaw)*dx,w.yaw+Math.PI),phase};
    }
    if (type==='coaster' || type==='rail') {
      const turn=(type==='coaster' ? .75 : .60)+u*(type==='coaster' ? 1 : 2);
      const [px,py,pz]=track(ride,turn,type==='coaster');
      const [qx,,qz]=track(ride,turn+.002,type==='coaster');
      return facing(px,py+.69,pz,Math.atan2(qx-px,pz-qz),type==='coaster' ? energy*Math.sin(a*2)*.18 : 0);
    }
    if (type==='pendulum') {
      if (ride.model==='rocker') {
        const length=rockerLength(ride), angle=Math.sin(a*2)*energy*.94;
        return facing(x,.83+length*(1-Math.cos(angle)),z+length*Math.sin(angle),Math.PI/2,angle*.5);
      }
      const length=Math.min(6.4,Math.max(2.0,r)), angle=Math.sin(a*3)*energy*1.04;
      return facing(x,3.21+length*(1-Math.cos(angle)),z+length*Math.sin(angle),0,angle*.24);
    }
    if (type==='jump') return {...facing(x+r*.38*Math.sin(a),.83+(1.85+.08*r)*bob,z+r*.30*Math.sin(a*2),a),standing:true};
    if (type==='slide') {
      const [px,py,pz]=slidePoint(ride,u),[qx,,qz]=slidePoint(ride,u+.002);
      return facing(px,py+.53,pz,Math.atan2(qx-px,pz-qz));
    }
    if (type==='tunnel') return facing(x+r*.57*Math.sin(a),.69,z+r*.42*Math.cos(a),a+Math.PI/2);
    if (type==='swing') {
      const height=ride.model==='chairs' ? Math.min(2.4,r*.35) : 5.1;
      return facing(x+r*.56*Math.sin(a*2),1.02+height*energy,z-r*.56*Math.cos(a*2),a*2+Math.PI/2,energy*.24);
    }
    const orbit=type==='spin' ? a*3 : type==='carousel' ? a*2 : a;
    const radius=r*(type==='bumper' ? .63+.13*Math.sin(a*3) : type==='water' ? .63 : .56);
    const y=type==='carousel' ? 1.1+.3*bob : type==='spin' ? .85+.29*bob : .78;
    return facing(x+Math.sin(orbit)*radius,y,z-Math.cos(orbit)*radius,orbit+Math.PI/2,type==='spin' ? energy*.12 : 0);
  }

  function entries(park) {
    return park.rides.flatMap((ride,index) => {
      const model=models[index];
      if (!model) return [];
      const [x,z]=center(ride.pts);
      return [{...geometry(ride.pts,x,z),id:'r'+index,cx:x,cz:z,index,model,
        kind:model==='rail'?'train':'venueModel'}];
    });
  }

  function clearRetiredGround(cats,park,inside) {
    for (const index of retired) {
      const path=park.rides[index].pts, xs=path.map(p=>p[0]), zs=path.map(p=>p[1]);
      const left=Math.max(0,Math.floor((Math.min(...xs)-park.x0)/park.mpp));
      const right=Math.min(park.w-1,Math.ceil((Math.max(...xs)-park.x0)/park.mpp));
      const top=Math.max(0,Math.floor((Math.min(...zs)-park.z0)/park.mpp));
      const bottom=Math.min(park.h-1,Math.ceil((Math.max(...zs)-park.z0)/park.mpp));
      for (let row=top;row<=bottom;row++) {
        for (let col=left;col<=right;col++) {
          const cell=row*park.w+col;
          if ((cats[cell]&31)!==12) continue;
          if (inside(path,park.x0+(col+.5)*park.mpp,park.z0+(row+.5)*park.mpp))
            cats[cell]=(cats[cell]&64)|11;
        }
      }
    }
  }

  function build(g,e) {
    const {x,z,model,index}=e, r=Math.max(.40,e.radius);
    const metal=[.52,.56,.57], dark=[.20,.23,.24], lime=[.27,.53,.37];
    const cream=[.88,.85,.75], blue=[.16,.44,.66], red=[.72,.24,.16], gold=[.85,.64,.22];
    const paint=[blue,red,gold,lime][index%4];
    const at=(angle,y,distance)=>[x+Math.sin(angle)*distance,y,z-Math.cos(angle)*distance];
    const rim=(inner,outer,y,color,steps=24)=>{
      for(let i=0;i<steps;i++){
        const a=-i*TAU/steps,b=-(i+1)*TAU/steps;
        g.quad(at(a,y,inner),at(a,y,outer),at(b,y,outer),at(b,y,inner),color,7);
      }
    };
    if(model==='slide'){
      const width=Math.min(1.15,r*.26), steps=32;
      for(let i=0;i<steps;i++){
        const [a,y,b]=slidePoint(e,i/steps),[c,v,d]=slidePoint(e,(i+1)/steps);
        g.quad([a,y,b+width],[a,y,b-width],[c,v,d-width],[c,v,d+width],i%2?gold:paint,7);
        for(const side of [-1,1])g.beam([a,y+.12,b+side*width],[c,v+.12,d+side*width],.064,cream,2,5);
        if(i%5===0)g.beam([a,.03,b],[a,y,b],.085,metal,2,4);
      }
      const [ax,ay,az]=slidePoint(e,0);
      for(let i=0;i<13;i++){
        const t=(i+1)/13;
        g.box(ax+t*r*.21,ay*(1-t),az,width*1.35,.055,Math.min(.31,width),dark,2);
      }
      return;
    }
    if(model==='pool'){
      rim(0,r*.91,.21,[.165,.49,.56]);
      rim(r*.91,r,.44,cream);
      for(let i=0;i<24;i++){
        const a=i*TAU/24,b=(i+1)*TAU/24;
        g.quad(at(a,.025,r),at(b,.025,r),at(b,.44,r),at(a,.44,r),i%2?paint:blue,7);
        g.quad(at(b,.20,r*.91),at(a,.20,r*.91),at(a,.44,r*.91),at(b,.44,r*.91),cream,7);
      }
      for(const angle of [.55,2.7,4.8]){
        const p=at(angle,.24,r*.62);
        g.box(...p,.72,.19,.51,paint,7);
        g.box(p[0],.40,p[2]+.10,.48,.16,.17,cream,7);
      }
      return;
    }
    if(model==='gallery'){
      const width=Math.min(5.5,2*e.rx), depth=Math.min(4.5,2*e.rz);
      g.box(x,2.49,z,width,.17,depth,paint,2);
      g.box(x,2.39,z,width+.16,.12,depth+.16,cream,7);
      for(const a of [-1,1])for(const b of [-1,1]){
        const px=x+a*(width/2-.13),pz=z+b*(depth/2-.13);
        g.beam([px,.055,pz],[px,2.49,pz],.063,metal,2,5);
      }
      g.box(x,.06,z,width,.065,depth,[.36,.32,.26],12);
      return;
    }

    rim(0,r*.98,.16,[.40,.40,.39]);
    rim(r*.90,r*.98,.195,model==='trampoline'?red:cream);
    if(model==='orbiter'){
      g.box(x,.16,z,2.35,.32,1.8,lime,2);
      g.box(x,.48,z,1.16,.16,1.02,metal,2);
      return;
    }
    if(model==='rocker'){
      const length=rockerLength(e), pivot=.83+length, span=Math.min(e.rx*.69,Math.max(.48,length*.63));
      for(const sign of [-1,1]){
        const px=x+span*sign;
        for(const base of [-1,1])g.beam([px,.16,z+base*length*.56],[px,pivot,z],.085,paint,2,6);
      }
      g.beam([x-span,pivot,z],[x+span,pivot,z],.09,metal,2,6);
      g.beam([x,pivot,z],[x,.65,z],.061,cream,2,5);
      g.box(x,.43,z,span*1.35,.23,.58,paint,7);
      return;
    }
    if(model==='trampoline'||model==='spring'){
      rim(0,r*.74,.22,model==='trampoline'?[.15,.20,.22]:lime);
      for(let i=0;i<8;i++){
        const angle=i*TAU/8;
        g.beam(at(angle,.15,r*.87),at(angle,1.7,r*.87),.032,metal,2,4);
        g.beam(at(angle,1.7,r*.87),at(angle+TAU/8,1.7,r*.87),.020,paint,7,4);
      }
      return;
    }
    const top=model==='chairs'?Math.min(5.65,Math.max(3.8,r*.86)):2.65;
    g.beam([x,.17,z],[x,top,z],Math.min(.43,r*.19),metal,2,10);
    const count=index===24?6:8, seatRadius=r*.56;
    for(let i=0;i<count;i++){
      const angle=i*TAU/count, p=at(angle,.41,seatRadius);
      const edge=at(angle,top-.08,seatRadius);
      g.beam([x,top-.08,z],edge,.049,cream,2,5);
      g.beam(edge,[p[0],.72,p[2]],.018,metal,2,4);
      g.box(...p,index===24?1.15:.80,.21,.61,i%2?paint:gold,7);
      g.box(p[0],.62,p[2]+.24,.66,.21,.12,cream,7);
    }
    if(model==='chairs')rim(0,seatRadius*.99,top,[.74,.50,.21],24);
  }

  function targetPositions(ride) {
    if (ride.index===46) return Array.from({length:6},(_,i) => [56.01,1.42+i%2*.35,-265.05+i*.9]);
    const {gate}=ride,s=Math.sin(gate.heading),c=Math.cos(gate.heading);
    return Array.from({length:6},(_,i) => [gate.x+s*6+c*(i-2.5)*.61,1.33+i%2*.38,gate.z-c*6+s*(i-2.5)*.61]);
  }

  const streak = [0,4,1,3,5,2,4,0,5,1,2,3,0,5,3,2,4,1];
  function targetAt(time) {
    const turn=Math.floor(time/.92);
    return {turn,index:streak[turn%streak.length],bonus:turn%5===4};
  }

  function makeVisitors(lines, blocked) {
    const result=[];
    for (const line of lines) {
      for (let i=1;i<line.length;i++) {
        const [x,z]=line[i-1],[endX,endZ]=line[i],dx=endX-x,dz=endZ-z,length=Math.hypot(dx,dz);
        const steps=Math.ceil(length/.4);
        let begin=0;
        for (let j=0;j<=steps+1;j++) {
          if (j<=steps && !blocked(x+dx*j/steps,z+dz*j/steps,.3)) continue;
          const available=(j-begin-1)/steps*length;
          if (available>=3.4) {
            const count=Math.min(4,Math.max(1,Math.round(available/7)));
            for (let p=0;p<count;p++) {
              const id=result.length;
              result.push({id, x:x+dx*begin/steps,z:z+dz*begin/steps, dx:dx/length,dz:dz/length,length:available,
                offset:available*(p+.35)/count*(id%2 ? -1 : 1), speed:.68+id%6*.083, color:id%5});
            }
          }
          begin=j+1;
        }
      }
    }
    return result;
  }

  function visitorPose(visitor,time) {
    const {x,z,dx,dz,length,offset,speed}=visitor;
    const progress=((time*speed+offset)%(length*2)+length*2)%(length*2);
    const sign=progress<length ? 1 : -1, d=progress<length ? progress : length*2-progress;
    return {x:x+dx*d,z:z+dz*d,heading:Math.atan2(dx*sign,-dz*sign),travel:time*speed+offset};
  }

  const api={catalog,entries,build,clearRetiredGround,retired,orbitFrame,orbitRotor,ridePose,track,targetAt,targetPositions,dishes,makeVisitors,visitorPose};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkVenues=api;
})(typeof window!=='undefined' ? window : globalThis);
;
// === park-outing.js ===
// On-foot exploration and activities share the park's current actor pose.
(function (root) {
  'use strict';

  const Train = typeof module !== 'undefined' && module.exports ? require('./park-avenue-train.js') : root.ParkAvenueTrain;
  const Safari = typeof module !== 'undefined' && module.exports ? require('./park-safari-avenue.js') : root.ParkSafariAvenue;
  const CentralAlley = typeof module !== 'undefined' && module.exports ? require('./park-central-alley.js') : root.ParkCentralAlley;
  const Challenges = typeof module !== 'undefined' && module.exports ? require('./park-challenges.js') : root.ParkChallenges;
  const Photo = typeof module !== 'undefined' && module.exports ? require('./park-photo.js') : root.ParkPhoto;
  const Venues = typeof module !== 'undefined' && module.exports ? require('./park-venues.js') : root.ParkVenues;
  const Waterfront = typeof module !== 'undefined' && module.exports ? require('./park-house-surroundings.js') : root.ParkHouseSurroundings;
  const TAU = Math.PI * 2;
  const HOT_DOG = 120, RIDE_TICKET = 80, TRAIN_TICKET = 60, CART_RENTAL = 100;
  const WALK_RADIUS = .29, CART_RADIUS = .59, CART_AXLE = .73;
  const WALK_SPEED = 2.4, SPRINT_SPEED = 4.9, WALK_ACCELERATION = 15, WALK_BRAKE = 28;
  const RIDE_TIME = 17, BITE_TIME = 2.2, ROUTE_REWARD = 250;
  const BOAT_CATCH_REWARD = 100, REEL_LIMIT = 15;
  const CHASE_TIME = 25, CHASE_REWARD = 80;
  const DELIVERY_TIME = 30, DELIVERY_REWARD = CART_RENTAL;
  const MUSHROOM_REWARD = 180, RACE_REWARD = 140, RACE_COUNTDOWN = 3;
  const PHOTO_REWARD = 220;
  const EMPTY_INPUT = Object.freeze({});
  const start = { x: 29.65, z: -330.45, heading: 2.92 };
  // West verge of the avenue, south of the Safari food stalls and court turnoff.
  const parkingHeading = 1.38;
  const parking = [
    { x:59.08,z:-167.19,heading:parkingHeading,model:'carBlue',color:'синий' },
    { x:59.55,z:-164.73,heading:parkingHeading,model:'carBlue',color:'синий' },
    { x:60.02,z:-162.27,heading:parkingHeading,model:'carRed',color:'красный' },
    { x:60.50,z:-159.81,heading:parkingHeading,model:'carYellow',color:'жёлтый' },
    { x:60.97,z:-157.35,heading:parkingHeading,model:'carYellow',color:'жёлтый' }
  ];
  const bicycle = { x:61.45,z:-154.89,heading:parkingHeading,kind:'bike',radius:.31,axle:.58,price:45 };
  const dock = { x: 221.5, z: -241.0, heading: 1.23, length: 26.7, width: 2.4 };
  const sailing = {
    boat: { thrust:2.45, coast:.92, turn:1.15, bank:.23, response:5.8 },
    catamaran: { thrust:1.95, coast:1.58, turn:.92, bank:.085, response:7.3 }
  };
  const guardStart = { x:37.8,z:-333.4,heading:3.1 };
  const stops = [25, 107, 143, Train.length - 23];

  function local(pose, right, back) {
    const c = Math.cos(pose.heading), s = Math.sin(pose.heading);
    return { x: pose.x + c * right - s * back, z: pose.z + s * right + c * back };
  }

  function headingTo(a, b) {
    return Math.atan2(b.x - a.x, a.z - b.z);
  }

  const berths = [
    { kind:'boat', name:'Лодка', side:-1, along:21, radius:.72, axle:1.10, speed:4.2, price:75, seat:.43 },
    { kind:'catamaran', name:'Катамаран', side:1, along:23, radius:.91, axle:.88, speed:3.5, price:90, seat:.58 }
  ].map(vessel => ({...vessel, heading:dock.heading,
    ...local(dock, vessel.side * (dock.width / 2 + vessel.radius + .39), -vessel.along),
    board:local(dock,vessel.side * .65,-vessel.along)}));
  const entranceBerths = Waterfront.berths.map(pose => ({...berths[1], ...pose, entrancePier:true, speed:3.45}));
  const dockTour = local(dock,0,-22.45);
  const catamaranTour = entranceBerths[2].approach;
  const shore = local(dock,0,4);
  const fishingGround = { ...local(dock,0,-42), range:6, radius:.33 };
  const photoCourse = Photo.course(dock,fishingGround,local);
  const tours = Object.freeze({
    rentals:[61.15,-168.15,3.33], boats:[dockTour.x,dockTour.z,dock.heading],
    shore:[shore.x,shore.z,dock.heading], chase:[38.2,-331.83,6.03],
    safari:[39.8,-192.2,1.48], mushrooms:[114.25,189.4,-1.09], race:[66.4,-150.65,2.75],
    photo:[photoCourse.entrance.x,photoCourse.entrance.z,dock.heading],
    catamarans:[catamaranTour.x,catamaranTour.z,Waterfront.pier.heading]
  });

  function dockPosition(x, z) {
    const dx = x - dock.x, dz = z - dock.z;
    const c = Math.cos(dock.heading), s = Math.sin(dock.heading);
    return { across: dx * c + dz * s, along: dx * s - dz * c };
  }

  function dockHeight(x, z) {
    if (x < dock.x - 2 || x > dock.x + dock.length + 2 || z < dock.z - 12 || z > dock.z + 2)
      return Waterfront.heightAt(x,z);
    const { across, along } = dockPosition(x, z);
    return Math.abs(across) <= dock.width / 2 && along >= 0 && along <= dock.length
      ? .23 * Math.min(1, along / 2.2) : null;
  }

  function inVehicle(pose, x, z, radius) {
    const dx = x - pose.x, dz = z - pose.z;
    if (Math.max(Math.abs(dx),Math.abs(dz)) > pose.axle + 2 * pose.radius + radius) return false;
    const c = Math.cos(pose.heading), s = Math.sin(pose.heading);
    return Math.abs(dx * c + dz * s) < pose.radius + radius && Math.abs(dx * s - dz * c) < pose.axle + pose.radius + radius;
  }

  function approach(value, target, delta) {
    return value + Math.max(-delta, Math.min(delta, target - value));
  }

  function cameraClearance(target, eye, blocked) {
    const dx = eye[0] - target[0], dy = eye[1] - target[1], dz = eye[2] - target[2];
    const distance = Math.hypot(dx,dy,dz);
    if (!distance) return 1;
    const steps = Math.ceil(distance / .24), step = distance / steps;
    // The padding covers the space between probes, including grazing corners.
    const radius = .14 + step / 2;
    for (let i = 0; i < steps; i++) {
      const t = (i + .5) / steps;
      if (blocked(target[0]+dx*t,target[1]+dy*t,target[2]+dz*t,radius)) {
        return Math.min(1,Math.max(.10,i*step-.025) / distance);
      }
    }
    return 1;
  }

  function create(actor, train, carousel, world) {
    const ride = { x: carousel.cx, z: carousel.cz };
    const carts = parking.map(pose => ({...pose,kind:'cart',radius:CART_RADIUS,axle:CART_AXLE,
      price:CART_RENTAL,travel:0,steer:0}));
    const cart = carts[0];
    const bike = {...bicycle,travel:0,steer:0};
    const landVehicles = [...carts,bike];
    const vessels = [...berths,...entranceBerths].map(home => ({...home,home,travel:0,roll:0}));
    const guard = {...guardStart,travel:0,speed:0};
    const chase = {active:false,lead:0,remaining:0,wins:0};
    const delivery = {phase:'idle',remaining:0};
    const angling = {phase:'idle',bobber:null,tension:0,progress:0,landed:false};
    const hunt = {phase:'idle',picked:[]};
    const photo = {active:false,completed:0,time:0};
    const venues = [...(world.venues?.rides || []),...(world.venues?.cafes || [])];
    const venueTargets=venues.map(site => ({id:'venue',point:site.gate,range:2.1,site}));
    const venuePlaces=venues.map(site => ({id:site.id,name:site.title,color:site.type==='cafe'?'#f6c88b':'#e9b3d0',venue:true,...site.gate}));
    const visit = {site:null,time:0,score:0,lastHit:-1,won:false};
    const best = Number.isFinite(world.raceBest) && world.raceBest > 0 ? world.raceBest : null;
    const race = {phase:'idle',countdown:0,elapsed:0,passed:0,best,record:false,paid:false};
    const raceCart = {...Challenges.grid,kind:'cart',model:'carRed',radius:CART_RADIUS,axle:CART_AXLE,travel:0,steer:0};
    const state = { mode: 'walk', money: 600, caught: 0, hotDogs: 0, angle: 0, rideTime: 0, requestStop: false,
      fishTime: 0, biteAt: 0, snackTime: 0, snack:null, message: '', messageTime: 0,
      gaitPhase:0, sprinting:false, exhausted:false,
      cart, carts, bike, vessels, vehicle:null, guard, chase, delivery, angling, hunt, race, raceCart, photo, visit };
    let walkVX = 0, walkVZ = 0;
    const rideGate = { x: ride.x, z: ride.z - 4.05 };
    const food = { x: Safari.hotdog.x - Safari.hotdog.d / 2 - .9, z: Safari.hotdog.z };
    const orderPickup = { x: food.x, z: food.z + 1.75 };
    const orderDropoff = { x: 61.2, z: -173.5 };
    const cast = local(dock, .04, -dock.length + 1);
    const bobber = local(dock, .08, -dock.length - 3.5);
    const fountain = world.fountain && {x:world.fountain[0], z:world.fountain[1]};
    const route = { started:false, completed:0 };
    const routeSteps = [
      { id:'fountain', label:'Подойди к круглому фонтану', point:fountain },
      { id:'food', label:'Купи хот-дог', point:CentralAlley.hotdogAccess },
      { id:'carousel', label:'Прокатись на карусели', point:rideGate },
      { id:'fish', label:'Поймай рыбу у причала', point:cast }
    ];
    const trainStations = stops.map(distance => {
      const coach = Train.poses(distance)[1];
      return [local(coach, 1.83, 0), local(coach, -1.83, 0)];
    });
    const platforms = trainStations.flat();

    function say(message) {
      state.message = message;
      state.messageTime = 3.6;
    }

    function stopWalking() {
      walkVX = walkVZ = 0;
      state.sprinting = false;
      if (state.mode === 'walk') actor.v = 0;
    }

    function change(mode, pose, vehicle = null) {
      stopWalking();
      state.mode = mode;
      state.vehicle = vehicle;
      if (pose) Object.assign(actor, { x: pose.x, z: pose.z, heading: pose.heading });
      actor.v = 0;
      actor.steer = 0;
      world.changed(mode);
    }

    function routeStep() {
      return route.started ? routeSteps[route.completed] : null;
    }

    function startRoute() {
      if (!fountain || route.started || state.mode !== 'walk' || !canStartChallenge()) return false;
      route.started = true;
      return true;
    }

    function completeRouteStep(id) {
      if (routeStep()?.id !== id) return;
      route.completed++;
      if (route.completed === routeSteps.length) {
        state.money += ROUTE_REWARD;
        say('Маршрут пройден · +' + ROUTE_REWARD + ' ₽');
      }
    }

    function trackDelivery() {
      if (!canStartChallenge() || state.mode !== 'walk') return false;
      delivery.phase = 'pickup';
      return true;
    }

    function cancelDelivery() {
      Object.assign(delivery, {phase:'idle',remaining:0});
    }

    function deliveryStep() {
      if (delivery.phase === 'pickup') return {point:orderPickup, label:'Возьми заказ у киоска'};
      if (delivery.phase === 'carrying') return {
        point:orderDropoff,
        label:'Доставь заказ к прокату · ' + Math.ceil(delivery.remaining) + ' с'
      };
      return null;
    }

    function huntActive() { return hunt.phase === 'search' || hunt.phase === 'return'; }
    function raceActive() { return race.phase === 'countdown' || race.phase === 'running'; }

    function canStartChallenge() {
      return !routeStep() && !chase.active && delivery.phase === 'idle' && !huntActive() && !raceActive() && !photo.active;
    }

    function photoTask() { return photo.active ? Photo.tasks[photo.completed] : null; }

    function openPhotoCamera() {
      if (!photo.active) return false;
      if (state.mode === 'fish' || angling.phase !== 'idle') say('Смотай удочку, чтобы открыть камеру');
      else if (state.mode !== 'walk' && state.mode !== 'sail') say('Выйди из транспорта, чтобы открыть камеру');
      else if (Math.abs(actor.v) >= .25) say('Остановись, чтобы открыть камеру');
      else return true;
      return false;
    }

    function recordPhoto(id) {
      if (photoTask()?.id !== id) return false;
      photo.completed++;
      photo.time = 0;
      if (photo.completed === Photo.tasks.length) {
        photo.active = false;
        state.money += PHOTO_REWARD;
        say('Фотоохота пройдена · +' + PHOTO_REWARD + ' ₽');
      }
      return true;
    }

    function challengeStep() {
      if (hunt.phase === 'search') {
        const missing = Challenges.mushrooms.findIndex((_,i) => !hunt.picked.includes(i));
        const grove = Challenges.groves[Challenges.mushrooms[missing].area];
        return {label:'Грибные места ' + hunt.picked.length + '/' + Challenges.mushrooms.length + ' · ' + grove.clue,
          point:distanceTo(grove) > 7 ? grove : null};
      }
      if (hunt.phase === 'return') return {label:'Корзинка собрана · вернись к развилке',point:Challenges.basket};
      const task = photoTask();
      if (task) {
        const sailing = state.mode === 'sail';
        const point = task.id === 'pier' ? (sailing ? photoCourse.water : vessels[1].board) : photoCourse.tip;
        const hint = sailing && task.id === 'pier' ? 'Дойди до метки на воде и сними причал целиком' : task.hint;
        return {label:'Кадр ' + (photo.completed + 1) + ' из ' + Photo.tasks.length + ' · ' + hint,point};
      }
      if (state.vehicle !== raceCart) return null;
      if (race.phase === 'countdown') return {label:'Старт через ' + Math.ceil(race.countdown) + ' с'};
      if (race.phase === 'running') {
        const total = Challenges.gates.length, next = race.passed + 1;
        const point = Challenges.gates[race.passed];
        const checkpoint = next === total ? 'Финиш впереди' : 'Ворота ' + next + ' из ' + total;
        return {label:point.hint ? checkpoint + ' · ' + point.hint : checkpoint,point};
      }
      return {label:race.phase === 'finished' ? (race.record ? 'Новый личный рекорд' : 'Финиш') : 'Заезд прерван'};
    }

    function challengeControl() {
      if (huntActive()) return {label:'Прервать поиск'};
      if (raceActive()) return {label:'Прервать заезд'};
      if (photo.active) return {label:'Отложить съёмку'};
      if (state.vehicle === raceCart) return {label:'Ещё заезд',disabled:Math.abs(actor.v) >= .35};
      return null;
    }

    function startRace() {
      if (landBlocked(raceCart,Challenges.grid.x,Challenges.grid.z,Challenges.grid.heading)) {
        say('Старт занят · освободи дорожку');
        return;
      }
      Object.assign(raceCart,Challenges.grid,{travel:0,steer:0});
      Object.assign(race,{phase:'countdown',countdown:RACE_COUNTDOWN,elapsed:0,passed:0,record:false});
      state.messageTime = 0;
      change('drive',raceCart,raceCart);
    }

    function cancelRace() {
      if (raceActive()) race.phase = 'cancelled';
    }

    function challengeAction() {
      if (huntActive()) {
        hunt.phase = 'idle';
        hunt.picked.length = 0;
        say('Поиск грибов прерван');
      } else if (photo.active) {
        photo.active = false;
        say('Продолжить съёмку можно у стойки на причале');
      } else if (raceActive()) cancelRace();
      else if (state.vehicle === raceCart && Math.abs(actor.v) < .35) startRace();
    }

    function begin() {
      Object.assign(route, { started:false, completed:0 });
      cancelDelivery();
      hunt.phase = 'idle';
      hunt.picked.length = 0;
      Object.assign(photo,{active:false,completed:0,time:0});
      Object.assign(visit,{site:null,time:0,score:0,lastHit:-1,won:false});
      Object.assign(race,{phase:'idle',countdown:0,elapsed:0,passed:0,record:false,paid:false});
      stowWaterLine();
      angling.landed = false;
      carts.forEach((vehicle,i) => Object.assign(vehicle, parking[i], {travel:0,steer:0}));
      Object.assign(bike,bicycle,{travel:0,steer:0});
      vessels.forEach(vessel => Object.assign(vessel,vessel.home,{travel:0,roll:0}));
      Object.assign(guard,guardStart,{travel:0,speed:0});
      Object.assign(chase,{active:false,lead:0,remaining:0,wins:0});
      Object.assign(state, { money: 600, caught: 0, hotDogs: 0, angle: 0, rideTime: 0, requestStop: false,
        gaitPhase:0, exhausted:false,
        fishTime: 0, biteAt: 0, snackTime: 0, snack:null, message: '', messageTime: 0 });
      Object.assign(train, Train.make(stops[0]), { stopIndex: 0, dwell: 34 });
      change('walk', start);
    }

    function leaveActivity() {
      if (state.mode === 'sail') return dockVessel();
      if (visit.site) return exitVenue();
      if (state.vehicle === raceCart) cancelRace();
      chase.active = false;
      guard.speed = 0;
      state.requestStop = false;
      state.angle = 0;
      state.rideTime = 0;
      state.fishTime = 0;
      change('walk');
      return true;
    }

    function walkBlocked(x, z) {
      return world.blocked(x,z,WALK_RADIUS) || landVehicles.some(vehicle => inVehicle(vehicle,x,z,WALK_RADIUS));
    }

    function landBlocked(vehicle, x, z, heading) {
      return [-vehicle.axle, 0, vehicle.axle].some(back => {
        const at = local({ x, z, heading }, 0, back);
        return world.blocked(at.x,at.z,vehicle.radius,true) ||
          landVehicles.some(other => other !== vehicle && inVehicle(other,at.x,at.z,vehicle.radius));
      });
    }

    function cartBlocked(x, z, heading) {
      return landBlocked(state.mode === 'drive' ? state.vehicle : cart,x,z,heading);
    }

    function waterBlocked(vessel, x, z, heading) {
      if (!world.water) return true;
      const r = vessel.radius, pose = {x,z,heading};
      return [-vessel.axle,0,vessel.axle].some(back => {
        const at = local(pose,0,back);
        return !world.water(at.x,at.z,r) ||
          Math.hypot(at.x-fishingGround.x,at.z-fishingGround.z) < r + fishingGround.radius ||
          vessels.some(other => other !== vessel && inVehicle(other,at.x,at.z,r));
      });
    }
    function move(dx, dz, blocked) {
      const x = actor.x, z = actor.z;
      if (!blocked(x + dx, z + dz)) {
        actor.x += dx;
        actor.z += dz;
      } else if (dx && !blocked(x + dx, z)) {
        actor.x += dx;
      } else if (dz && !blocked(x, z + dz)) {
        actor.z += dz;
      }
      const distance = Math.hypot(actor.x - x, actor.z - z);
      actor.odo += distance;
      return distance;
    }

    function walk(dt, keys, yaw, speedMul, stamina) {
      if (!dt) return;
      const forward = Number(!!keys.up) - Number(!!keys.down) + (keys.moveForward || 0);
      const right = Number(!!keys.right) - Number(!!keys.left) + (keys.moveRight || 0);
      const moving = Math.hypot(forward, right);
      state.exhausted = actor.stamina <= 0 || (state.exhausted && actor.stamina < stamina * .30);
      const wantsSprint = !!((keys.turbo || keys.moveSprint) && moving && !state.exhausted);
      const speed = (wantsSprint ? SPRINT_SPEED : WALK_SPEED) * speedMul / Math.max(1,moving);
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      const targetX = (forward * sin + right * cos) * speed;
      const targetZ = (-forward * cos + right * sin) * speed;
      const vx = targetX-walkVX, vz = targetZ-walkVZ;
      const braking = !moving || walkVX*targetX + walkVZ*targetZ < 0;
      const amount = Math.min(1,(braking ? WALK_BRAKE : WALK_ACCELERATION) * dt / (Math.hypot(vx,vz) || 1));
      walkVX += vx * amount;
      walkVZ += vz * amount;
      if (moving) {
        const direction = Math.atan2(targetX,-targetZ);
        const difference = Math.atan2(Math.sin(direction-actor.heading), Math.cos(direction-actor.heading));
        actor.heading += approach(0,difference,dt * 15);
      }
      const x = actor.x, z = actor.z;
      const distance = walkVX || walkVZ ? move(walkVX * dt,walkVZ * dt,walkBlocked) : 0;
      // Use the velocity that survived collision so blocked input cannot accumulate momentum.
      walkVX = (actor.x-x) / dt;
      walkVZ = (actor.z-z) / dt;
      actor.v = distance / dt;
      state.sprinting = wantsSprint && actor.v > WALK_SPEED * speedMul + .04;
      actor.stamina = Math.max(0,Math.min(stamina,actor.stamina + (state.sprinting ? -1 : .65) * dt));
      if (actor.stamina === 0) {
        state.exhausted = true;
        state.sprinting = false;
      }
      const cadence = 5.6 - .8 * Math.min(1,actor.v / (SPRINT_SPEED * speedMul || 1));
      const phase=state.gaitPhase+distance*cadence, foot=Math.floor(phase/Math.PI);
      if (foot!==Math.floor(state.gaitPhase/Math.PI)) world.step?.(actor.x,actor.z,foot%2?1:-1,state.sprinting);
      state.gaitPhase=phase%TAU;
    }

    function drive(dt, keys, speedMul) {
      const vehicle = state.vehicle, biking = vehicle.kind === 'bike';
      const pedal = Number(!!keys.up) - Number(!!keys.down);
      const steering = Number(!!keys.right) - Number(!!keys.left);
      actor.steer = approach(actor.steer, steering, 6 * dt);
      const surface = world.surface(actor.x, actor.z);
      const paved = [2, 3, 9, 11].includes(surface);
      const top = biking ? (paved ? 5.8 : 3.8) : (paved ? 7.4 : 3.9);
      const target = pedal < 0 ? (biking ? -1.35 : -2.5) : pedal * top * speedMul;
      const slowing = actor.v * pedal < 0 || keys.down && keys.up;
      const rate = slowing ? 11 : pedal ? 4.5 : 4;
      actor.v = approach(actor.v, target, rate * dt);
      const yaw = actor.heading + actor.steer * (biking ? 2.1 : 1.75) *
        Math.min(1, Math.abs(actor.v) / 1.4) * Math.sign(actor.v) * dt;
      if (yaw !== actor.heading && !landBlocked(vehicle,actor.x,actor.z,yaw)) actor.heading = yaw;
      const vx = Math.sin(actor.heading) * actor.v, vz = -Math.cos(actor.heading) * actor.v;
      const distance = actor.v ? move(vx * dt,vz * dt,(x,z) => landBlocked(vehicle,x,z,actor.heading)) : 0;
      actor.v = Math.sign(actor.v) * distance / dt;
      vehicle.travel += actor.v * dt;
      Object.assign(vehicle,{x:actor.x,z:actor.z,heading:actor.heading,steer:actor.steer});
    }

    function sail(dt, keys, speedMul) {
      if (!dt) return;
      const vessel = state.vehicle, handling = sailing[vessel.kind];
      const response = 1 - Math.exp(-handling.response * dt);
      if (angling.phase !== 'idle') {
        vessel.roll *= 1 - response;
        if (angling.phase === 'reeling') reelFish(dt,keys.up && !keys.down);
        return;
      }
      const paddle = Number(!!keys.up) - Number(!!keys.down);
      const steering = Number(!!keys.right) - Number(!!keys.left);
      const target = keys.turbo ? 0 : paddle < 0 ? -1.45 : paddle * vessel.speed * speedMul;
      const thrust = paddle * actor.v < 0 ? 2.9 : handling.thrust;
      actor.v = approach(actor.v, target, (keys.turbo ? 6.2 : paddle ? thrust : handling.coast) * dt);
      actor.steer = approach(actor.steer,steering,3.5 * dt);
      const speedFraction = Math.min(1, Math.abs(actor.v) / vessel.speed);
      const rudder = (.37 + .63 * speedFraction) * (actor.v < -.15 ? -1 : 1);
      const heading = actor.heading + actor.steer * handling.turn * rudder * dt;
      const turning = actor.steer && !waterBlocked(vessel, actor.x, actor.z, heading);
      if (turning) actor.heading = heading;
      let distance = 0;
      if (actor.v) {
        const x = actor.x + Math.sin(actor.heading) * actor.v * dt;
        const z = actor.z - Math.cos(actor.heading) * actor.v * dt;
        if (waterBlocked(vessel,x,z,actor.heading)) actor.v = 0;
        else {
          distance = Math.abs(actor.v) * dt;
          Object.assign(actor,{x,z});
          actor.odo += distance;
        }
      }
      const fraction = Math.min(1, Math.abs(actor.v) / vessel.speed);
      const bank = turning ? -actor.steer * Math.sign(actor.v) * handling.bank * fraction ** 2 : 0;
      vessel.roll += (bank - vessel.roll) * response;
      vessel.travel += distance;
      Object.assign(vessel,{x:actor.x,z:actor.z,heading:actor.heading});
    }

    function motion(dt, keys, yaw, speedMul, stamina) {
      if (state.mode === 'walk') walk(dt, keys, yaw, speedMul, stamina);
      if (state.vehicle === raceCart) driveRace(dt,keys);
      else if (state.mode === 'drive' || state.mode === 'bike') drive(dt, keys, speedMul);
      if (state.mode === 'sail') sail(dt,keys,speedMul);
    }

    function driveRace(dt, keys) {
      if (race.phase === 'countdown') {
        const waiting = Math.min(dt,race.countdown);
        race.countdown -= waiting;
        if (race.countdown > 1e-8) return;
        race.countdown = 0;
        race.phase = 'running';
        dt -= waiting;
      }
      if (dt <= 0) return;
      if (!raceActive()) {
        if (actor.v) drive(dt,EMPTY_INPUT,1);
        return;
      }
      const oldX = actor.x, oldZ = actor.z;
      drive(dt,keys,1);
      const cross = Challenges.crossing(Challenges.gates[race.passed],oldX,oldZ,actor.x,actor.z);
      if (cross !== null) race.passed++;
      if (race.passed < Challenges.gates.length) {
        if (cross !== null) world.playSound?.('tick');
        race.elapsed += dt;
        return;
      }

      race.phase = 'finished';
      race.elapsed = Math.round((race.elapsed + dt * cross) * 100) / 100;
      race.record = race.best === null || race.elapsed < race.best;
      world.playSound?.('pick');
      if (race.record) {
        race.best = race.elapsed;
        world.saveRaceBest?.(race.best);
      }
      if (!race.paid) {
        race.paid = true;
        state.money += RACE_REWARD;
        say('Заезд пройден · +' + RACE_REWARD + ' ₽');
      }
    }

    function seat() {
      const vehicle = state.vehicle;
      if (state.mode === 'attraction') return Venues.ridePose(visit.site,visit.time);
      if (state.mode === 'cafe') return visit.site.seat || null;
      if (state.mode === 'drive') return {...local(vehicle,-.27,.21),heading:vehicle.heading,y:world.height(vehicle.x,vehicle.z) + .63};
      if (state.mode === 'bike') return {...local(vehicle,0,.10),heading:vehicle.heading,y:world.height(vehicle.x,vehicle.z) + .92};
      if (state.mode === 'sail') {
        const roll = vehicle.roll;
        return { ...local(vehicle, -Math.sin(roll) * vehicle.seat, .33),
          heading: vehicle.heading, y: Math.cos(roll) * vehicle.seat, roll };
      }
      if (state.mode === 'train') {
        const coach = train.units[1];
        return { ...local(coach, -.21, .68), heading: coach.heading, y: world.height(coach.x, coach.z) + .70 };
      }
      if (state.mode === 'carousel') {
        return { x: ride.x + Math.sin(state.angle) * 2.16, z: ride.z - Math.cos(state.angle) * 2.16, heading: state.angle, y: 1.29 };
      }
      return null;
    }

    function syncSeat() {
      if (state.mode !== 'train' && state.mode !== 'carousel' && state.mode !== 'attraction' && state.mode!=='cafe') return;
      const pose = seat();
      if (!pose) return;
      Object.assign(actor, { x: pose.x, z: pose.z, heading: pose.heading, v: state.mode === 'train' ? train.speed : 0 });
    }

    function exitAt(candidates, heading) {
      const exit = candidates.find(p => !walkBlocked(p.x, p.z));
      if (!exit) {
        say('Выход занят');
        return false;
      }
      state.requestStop = false;
      change('walk', { ...exit, heading });
      return true;
    }

    function enterVenue(site) {
      if (site.price && !pay(site.price)) return;
      Object.assign(visit,{site,time:0,score:0,lastHit:-1,won:false});
      const mode = site.type==='cafe' ? 'cafe' : site.type==='gallery' ? 'gallery' : 'attraction';
      change(mode,site.gate);
      syncSeat();
      if (mode==='attraction') world.playSound?.('latch');
    }

    function exitVenue() {
      const site = visit.site;
      if (!site) return false;
      const gate = site.gate;
      const clear = [gate, ...[-.8,.8,-1.6,1.6].map(side => local(gate,side,.38)),local(gate,0,1.4)];
      if (!exitAt(clear,gate.heading)) return false;
      visit.site = null;
      return true;
    }

    function orderDish(id) {
      const dish = Venues.dishes.find(item => item.id===id);
      if (state.mode !== 'cafe' || !dish || state.snackTime || !pay(dish.price)) return false;
      state.snack = dish;
      state.snackTime = dish.seconds;
      world.playSound?.('serve');
      say(dish.title + ' · −' + dish.price + ' ₽');
      return true;
    }

    function galleryTarget() {
      return state.mode==='gallery' && visit.time<visit.site.duration ? Venues.targetAt(visit.time) : null;
    }

    function hitGallery(index) {
      const target = galleryTarget();
      if (!target || target.index!==index || target.turn===visit.lastHit) return false;
      visit.lastHit=target.turn;
      visit.score+=target.bonus ? 3 : 1;
      world.playSound?.('point');
      return true;
    }

    function trainExit() {
      const coach = train.units[1];
      const candidates = [1, -1].flatMap(sign => [0, -.55, .55].map(back => local(coach, sign * 1.72, back)));
      return exitAt(candidates, coach.heading);
    }

    function dockVessel() {
      const vessel = state.vehicle;
      if (vessel.entrancePier && !entranceMooringReady(vessel)) return false;
      const candidates = vessel.entrancePier ? [vessel.board,vessel.approach] :
        [vessel.board,...[0,-.72,.72].map(offset => local(dock,0,-vessel.along + offset))];
      if (!exitAt(candidates,vessel.home.heading)) return false;
      Object.assign(vessel,vessel.home,{travel:0,roll:0});
      stowWaterLine();
      state.messageTime = 0;
      world.playSound?.('latch');
      return true;
    }

    function waitForBite() {
      state.fishTime = 0;
      state.biteAt = 2.3 + Math.random() * 2.5;
      say('Жди поклёвки');
    }

    function linePrompt() {
      return state.fishTime >= state.biteAt
        ? {id:'hook', label:'Клюёт! Подсекай', bite:true}
        : {id:'stow-line', label:'Смотать леску'};
    }

    function catchFish(reward) {
      const fish = ['Карась', 'Плотва', 'Окунь'][state.caught % 3];
      state.caught++;
      state.money += reward;
      say(fish + ' · улов +' + reward + ' ₽');
      completeRouteStep('fish');
      world.playSound?.('splash');
    }

    function stowWaterLine() {
      Object.assign(angling,{phase:'idle',bobber:null,tension:0,progress:0});
      state.fishTime = 0;
    }

    function castFromBoat() {
      const at = local(state.vehicle,.55,-3.8);
      if (!world.water(at.x,at.z,.15)) {
        say('Поверни удочку в сторону открытой воды');
        return;
      }
      actor.v = actor.steer = 0;
      Object.assign(angling,{phase:'waiting',bobber:at});
      waitForBite();
      world.playSound?.('splash');
    }

    function reelFish(dt,pulling) {
      const previous=state.fishTime;
      state.fishTime += dt;
      if(pulling&&Math.floor(previous*2.4)!==Math.floor(state.fishTime*2.4)) world.playSound?.('reel');
      angling.tension = Math.max(0,angling.tension + (pulling ? .34 : -.52) * dt);
      angling.progress = Math.max(0,angling.progress + (pulling ? .33 : -.04) * dt);
      if (angling.tension >= 1 || state.fishTime >= REEL_LIMIT) {
        const snapped = angling.tension >= 1;
        stowWaterLine();
        say(snapped ? 'Леска порвалась · тяни с паузами' : 'Рыба ушла');
      } else if (angling.progress >= 1) {
        stowWaterLine();
        angling.landed = true;
        catchFish(BOAT_CATCH_REWARD);
      }
    }

    function sailingGoal() {
      if (state.mode !== 'sail' || angling.phase !== 'idle') return null;
      if (state.vehicle.entrancePier) return state.vehicle.home;
      return angling.landed ? state.vehicle.board : fishingGround;
    }

    function entranceMooringReady(vessel) {
      return distanceTo(vessel.home) <= 2.75 && Math.abs(actor.v) <= .40;
    }

    function finishChase(message) {
      chase.active = false;
      guard.speed = 0;
      say(message);
    }

    function tickChase(dt) {
      if (!chase.active) return;
      const wait = Math.min(chase.lead,dt);
      chase.lead -= wait;
      dt -= wait;
      if (dt <= 0) return;
      const reach = Math.hypot(actor.x - guard.x,actor.z - guard.z);
      const bearing = headingTo(guard,actor);
      const distance = Math.min(3.05 * dt,reach);
      guard.speed = 0;
      for (const turn of [0,.48,-.48,.95,-.95,1.55,-1.55,2.2,-2.2,Math.PI]) {
        const heading = bearing + turn, pose = {...guard,heading};
        const ahead = local(pose,0,-Math.min(.88,reach));
        const next = local(pose,0,-distance);
        if (walkBlocked(ahead.x,ahead.z) || walkBlocked(next.x,next.z)) continue;
        Object.assign(guard,next,{heading,travel:guard.travel + distance,speed:distance / dt});
        break;
      }
      const caught = Math.hypot(actor.x - guard.x,actor.z - guard.z) < .86 &&
        !walkBlocked((actor.x + guard.x) / 2,(actor.z + guard.z) / 2);
      if (caught) { finishChase('Охранник догнал! Можно попробовать ещё раз.'); return; }
      chase.remaining = Math.max(0,chase.remaining - dt);
      if (!chase.remaining) {
        state.money += CHASE_REWARD;
        chase.wins++;
        finishChase('Убежал от охранника · +' + CHASE_REWARD + ' ₽');
      }
    }

    function tick(dt, stamina) {
      if (photoTask()?.id === 'gull') photo.time += dt;
      if (visit.site && (state.mode==='attraction' || state.mode==='gallery') && visit.time<visit.site.duration) {
        visit.time=Math.min(visit.site.duration,visit.time+dt);
        if (state.mode==='gallery' && visit.time===visit.site.duration && visit.score>=10) {
          visit.won=true;
          state.money+=100;
          say('Приз в тире · +100 ₽');
          world.playSound?.('coin');
        }
      }
      if (state.mode === 'walk' && routeStep()?.id === 'fountain' && distanceTo(fountain) <= 12) {
        completeRouteStep('fountain');
      }
      if (state.messageTime > 0) state.messageTime = Math.max(0, state.messageTime - dt);
      tickChase(dt);
      if (state.snackTime > 0 && (state.mode === 'walk' || state.mode === 'cafe')) {
        state.snackTime = Math.max(0, state.snackTime - dt);
        if (!state.snackTime) {
          actor.stamina = state.snack ? Math.min(stamina,actor.stamina+state.snack.restore) : stamina;
          say(state.snack ? 'Перекус окончен · силы пополнены' : 'Хот-дог съеден · силы восстановлены');
          state.snack = null;
        }
      }
      if (state.mode === 'carousel' && state.rideTime < RIDE_TIME) {
        state.rideTime = Math.min(RIDE_TIME, state.rideTime + dt);
        const phase = TAU * state.rideTime / RIDE_TIME;
        state.angle = phase - Math.sin(phase);
      }
      syncSeat();
      if (state.mode === 'train' && state.requestStop && train.stopIndex >= 0) {
        state.requestStop = false;
        trainExit();
      }
      if (state.mode === 'fish' || angling.phase === 'waiting') {
        const before = state.fishTime;
        state.fishTime += dt;
        if (before < state.biteAt && state.fishTime >= state.biteAt) {
          state.messageTime = 0;
          world.playSound?.('bite');
        }
        if (state.fishTime > state.biteAt + BITE_TIME) {
          say('Рыба сорвалась');
          if (state.mode === 'fish') change('walk');
          else stowWaterLine();
        }
      }
      if (delivery.phase === 'carrying') {
        delivery.remaining = Math.max(0, delivery.remaining - dt);
        if (!delivery.remaining) {
          delivery.phase = 'pickup';
          say('Время вышло · вернись за новым заказом');
        }
      }
    }

    function distanceTo(p) {
      return Math.hypot(actor.x - p.x, actor.z - p.z);
    }

    function destinations() {
      const trainPoint = (trainStations[train.stopIndex] || platforms).reduce((a, b) => distanceTo(a) <= distanceTo(b) ? a : b);
      return [
        { id: 'drive', name: 'Прокат электромобилей', color: '#67d9e2', x: parking[0].x, z: parking[0].z },
        { id: 'bike', name: 'Велосипед', color: '#7ed691', x:bike.x, z:bike.z },
        ...vessels.map(vessel => ({id:vessel.kind,name:vessel.name,color:'#78cbff',...vessel.board})),
        { id: 'chase', name: 'Догонялки с охранником', color: '#ffad75', x:guard.x, z:guard.z },
        { id: 'mushrooms', name: 'Лесная корзинка', color: '#e2a769', ...Challenges.basket },
        { id: 'race', name: 'Гонка на электромобиле', color: '#adf2be', ...Challenges.raceSign },
        { id: 'photo', name: 'Фотоохота у воды', color: '#edb997', ...photoCourse.station },
        { id: 'train', name: 'Паровозик', color: '#ffa665', ...trainPoint },
        { id: 'carousel', name: 'Свадебная карусель', color: '#ff9aa5', ...rideGate },
        { id: 'food-avenue', name: 'Хот-дог у каруселей', color: '#ffe27c', ...CentralAlley.hotdogAccess },
        { id: 'food', name: 'Хот-доги', color: '#ffe27c', ...food },
        { id: 'fish', name: 'Рыбалка', color: '#95dcaa', ...cast },
        { id: 'shore', name: 'Подход к причалу', color: '#78cbff', ...shore },
        { id: 'catamarans', name: 'Катамараны у моста', color: '#80ddf5', ...Waterfront.pier },
        ...venuePlaces,
        ...(world.places || [])
      ];
    }

    function nearest() {
      const onTrain = trainStations[train.stopIndex] || [];
      const targets = [
        ...carts.map(vehicle => ({id:'drive',point:vehicle,range:2.45,vehicle})),
        { id:'bike',point:bike,range:1.65,vehicle:bike },
        ...vessels.map(vehicle => ({id:vehicle.kind,point:vehicle.board,range:1.46,vehicle})),
        { id: 'carousel', point: rideGate, range: 2.35 },
        { id: 'food', point: food, range: 1.9 },
        { id: 'food', point: CentralAlley.hotdogAccess, range: 1.65 },
        { id: 'fish', point: cast, range: 1.35 },
        ...onTrain.map(point => ({ id: 'train', point, range: 2.25 })),
        ...platforms.map(point => ({ id: 'platform', point, range: 2.1 }))
      ];
      if (!huntActive() && !photo.active) targets.push({id:'chase',point:guard,range:2.65});
      if (!routeStep() && !huntActive() && !photo.active) targets.push(delivery.phase === 'carrying'
        ? {id:'order-dropoff', point:orderDropoff, range:1.7}
        : {id:'order-pickup', point:orderPickup, range:1.6});
      if (canStartChallenge()) {
        targets.push({id:'race-start',point:Challenges.raceSign,range:2.6});
        if (hunt.phase === 'idle') targets.push({id:'hunt-start',point:Challenges.basket,range:2.4});
        if (photo.completed < Photo.tasks.length) targets.push({id:'photo-start',point:photoCourse.station,range:2.35});
      }
      if (hunt.phase === 'search') Challenges.mushrooms.forEach((point,index) => {
        if (!hunt.picked.includes(index)) targets.push({id:'mushroom',point,index,range:1.25});
      });
      if (hunt.phase === 'return') targets.push({id:'hunt-finish',point:Challenges.basket,range:2.4});
      targets.push(...venueTargets);
      return targets.filter(({ point, range }) => distanceTo(point) <= range)
        .sort((a, b) => Number(a.id === 'platform') - Number(b.id === 'platform') || distanceTo(a.point) - distanceTo(b.point))[0];
    }

    function prompt() {
      switch (state.mode) {
        case 'attraction': return {label:visit.time<visit.site.duration?'Закончить поездку':'Сойти с аттракциона'};
        case 'gallery': return {label:'Выйти из тира'};
        case 'cafe': return {label:'Выйти из кафе'};
        case 'drive': {
          const moving = Math.abs(actor.v) >= .35;
          if (state.vehicle === raceCart && moving) return null;
          return {label:moving ? 'Останови машинку, чтобы выйти' : 'Выйти из машинки',disabled:moving};
        }
        case 'bike': return { label: Math.abs(actor.v) < .35 ? 'Сойти с велосипеда' : 'Остановись, чтобы сойти', disabled: Math.abs(actor.v) >= .35 };
        case 'sail':
          if (angling.phase === 'reeling') return {id:'stow-line', label:'Смотать леску'};
          if (angling.phase === 'waiting') return linePrompt();
          if (distanceTo(fishingGround) <= fishingGround.range) {
            const moving = Math.abs(actor.v) > .35;
            return {id:'water-cast', label:moving ? 'Затормози, чтобы забросить' : 'Забросить удочку с борта',
              disabled:moving};
          }
          if (state.vehicle.entrancePier) {
            const near = distanceTo(state.vehicle.home) <= 2.75;
            return {label:entranceMooringReady(state.vehicle) ? 'Пришвартовать катамаран' :
              near ? 'Сбавь ход для швартовки' : 'Вернись к своему месту стоянки', disabled:!entranceMooringReady(state.vehicle)};
          }
          return {label:'Вернуться к причалу'};
        case 'train': return train.stopIndex >= 0 ? { label: 'Выйти из паровозика' }
          : state.requestStop ? { label: 'Выход на ближайшей остановке', disabled: true } : { label: 'Выйти на следующей остановке' };
        case 'carousel': return state.rideTime < RIDE_TIME ? { label: 'Карусель крутится', disabled: true } : { label: 'Сойти с карусели' };
        case 'fish': return linePrompt();
      }
      if (chase.active) return {id:'chase-stop',label:'Закончить догонялки'};
      const target = nearest(), id = target?.id;
      const vehicle = target?.vehicle;
      switch (id) {
        case 'drive': return {id,vehicle,label:'Сесть в электромобиль · ' + vehicle.color + ' · ' + vehicle.price + ' ₽'};
        case 'bike': return {id,vehicle,label:'Взять велосипед · ' + vehicle.price + ' ₽'};
        case 'boat': return {id,vehicle,label:'Сесть в лодку · ' + vehicle.price + ' ₽'};
        case 'catamaran': return {id,vehicle,label:'Сесть на катамаран · ' + vehicle.price + ' ₽'};
        case 'chase': return {id,label:'Начать догонялки · ' + CHASE_TIME + ' с'};
        case 'hunt-start': return {id,label:'Начать «Лесную корзинку»'};
        case 'mushroom': return {id,index:target.index,label:'Собрать грибы'};
        case 'hunt-finish': return {id,label:'Сдать грибы · +' + MUSHROOM_REWARD + ' ₽'};
        case 'race-start': return {id,label:'Старт гонки · бесплатно'};
        case 'photo-start': return {id,label:photo.completed ? 'Продолжить фотоохоту' : 'Начать фотоохоту'};
        case 'venue': {
          const {site}=target;
          return {id,site,label:site.type==='cafe' ? 'Меню · ' + site.title : site.title+' · '+site.price+' ₽'};
        }
        case 'train': return { id, label: 'Сесть в паровозик · ' + TRAIN_TICKET + ' ₽' };
        case 'platform': return { id, label: 'Остановка паровозика', disabled: true };
        case 'carousel': return { id, label: 'На карусель · ' + RIDE_TICKET + ' ₽' };
        case 'food': return { id, label: state.snackTime ? 'Хот-дог в руке' : 'Купить хот-дог · ' + HOT_DOG + ' ₽', disabled: !!state.snackTime };
        case 'fish': return { id, label: 'Забросить удочку' };
        case 'order-pickup': return { id, label:'Взять заказ для проката' };
        case 'order-dropoff': return { id, label:'Отдать заказ' };
      }
      const visitor = world.nearVisitor?.(actor.x,actor.z);
      return visitor ? {id:'visitor',label:'Поговорить',visitor} : null;
    }

    function pay(price) {
      if (state.money < price) {
        say('Не хватает денег. За улов дают монеты.');
        return false;
      }
      state.money -= price;
      world.playSound?.('coin',{volume:.8});
      return true;
    }

    function act() {
      const action = prompt();
      if (!action || action.disabled) return;
      switch (state.mode) {
        case 'attraction':
        case 'gallery':
        case 'cafe':
          exitVenue();
          return;
        case 'drive':
        case 'bike': {
          const vehicle = state.vehicle;
          const exits = [1,-1].flatMap(sign => [0,-.7,.72].map(back => local(vehicle,sign * (vehicle.radius + .54),back)));
          if (exitAt(exits,vehicle.heading) && vehicle === raceCart) cancelRace();
          return;
        }
        case 'sail':
          if (action.id === 'water-cast') castFromBoat();
          else if (action.id === 'hook') {
            Object.assign(angling,{phase:'reeling',tension:.25,progress:0});
            state.fishTime = 0;
          } else if (action.id === 'stow-line') stowWaterLine();
          else dockVessel();
          return;
        case 'train':
          if (train.stopIndex >= 0) trainExit();
          else state.requestStop = true;
          return;
        case 'carousel':
          if (exitAt([rideGate, { x: rideGate.x - .85, z: rideGate.z - .55 },
            { x: rideGate.x + .85, z: rideGate.z - .55 }], 0)) completeRouteStep('carousel');
          return;
        case 'fish':
          if (action.id === 'hook') catchFish(55);
          else say('Крючок пуст');
          change('walk');
          return;
      }
      switch (action.id) {
        case 'drive':
        case 'bike': {
          const vehicle = action.vehicle;
          if (landBlocked(vehicle,vehicle.x,vehicle.z,vehicle.heading)) {
            say('Транспорт заблокирован');
            return;
          }
          if (pay(vehicle.price)) {
            change(action.id,vehicle,vehicle);
            world.playSound?.('board');
          }
          break;
        }
        case 'boat':
        case 'catamaran': {
          const vessel = action.vehicle;
          if (walkBlocked(vessel.board.x,vessel.board.z) || waterBlocked(vessel,vessel.x,vessel.z,vessel.heading)) {
            say('Место посадки занято');
            return;
          }
          if (pay(vessel.price)) {
            angling.landed = false;
            change('sail',vessel,vessel);
            world.playSound?.('board');
          }
          break;
        }
        case 'chase':
          Object.assign(chase,{active:true,lead:2.5,remaining:CHASE_TIME});
          say('Убегай от охранника!');
          break;
        case 'chase-stop':
          finishChase('Догонялки закончены');
          break;
        case 'hunt-start':
          hunt.phase = 'search';
          say('Собери грибы в шести местах и вернись к корзинке');
          break;
        case 'mushroom':
          hunt.picked.push(action.index);
          if (hunt.picked.length === Challenges.mushrooms.length) hunt.phase = 'return';
          state.messageTime = 0;
          world.playSound?.('pick');
          break;
        case 'hunt-finish':
          hunt.phase = 'complete';
          state.money += MUSHROOM_REWARD;
          world.playSound?.('pick');
          say('Лесная корзинка собрана · +' + MUSHROOM_REWARD + ' ₽');
          break;
        case 'race-start':
          startRace();
          break;
        case 'photo-start':
          photo.active = true;
          photo.time = 0;
          say('Найди точку съёмки по стрелке и открой камеру');
          break;
        case 'venue':
          enterVenue(action.site);
          break;
        case 'visitor':
          say(action.visitor);
          break;
        case 'train':
          if (pay(TRAIN_TICKET)) {
            change('train', train.units[1]);
            syncSeat();
            world.playSound?.('board');
          }
          break;
        case 'carousel':
          if (pay(RIDE_TICKET)) {
            state.angle = state.rideTime = 0;
            change('carousel', { ...rideGate, heading: 0 });
            syncSeat();
            world.playSound?.('latch');
          }
          break;
        case 'food':
          if (pay(HOT_DOG)) {
            state.snackTime = 3.5;
            state.snack = null;
            state.hotDogs++;
            world.playSound?.('serve');
            say('Хот-дог куплен · −' + HOT_DOG + ' ₽');
            completeRouteStep('food');
          }
          break;
        case 'order-pickup':
          Object.assign(delivery, {phase:'carrying',remaining:DELIVERY_TIME});
          say('Заказ у тебя · ' + DELIVERY_TIME + ' с на доставку');
          world.playSound?.('pick');
          break;
        case 'order-dropoff':
          cancelDelivery();
          state.money += DELIVERY_REWARD;
          say('Заказ доставлен · +' + DELIVERY_REWARD + ' ₽');
          world.playSound?.('coin');
          break;
        case 'fish':
          if (walkBlocked(cast.x, cast.z)) return;
          change('fish', { ...cast, heading: headingTo(cast, bobber) });
          waitForBite();
          world.playSound?.('splash');
          break;
      }
    }

    function trainObstacles() {
      const obstacles = state.mode === 'train' || state.vehicle ? [] : [actor];
      const vehicles = state.vehicle === raceCart ? [...landVehicles,raceCart] : landVehicles;
      for (const vehicle of vehicles) {
        for (const back of [-vehicle.axle,0,vehicle.axle]) {
          obstacles.push({...local(vehicle,0,back),trainClearance:vehicle.radius});
        }
      }
      if (chase.active) obstacles.push(guard);
      return obstacles;
    }

    return { state, begin, leaveActivity, motion, tick, act, prompt, seat, destinations, trainObstacles,
      walkBlocked, cartBlocked, waterBlocked, trainStations, ride, rideGate, cast, bobber,
      route, routeStep, startRoute, routeLength:routeSteps.length,
      trackDelivery, cancelDelivery, deliveryStep, challengeStep, challengeControl, challengeAction, sailingGoal, stopWalking,
      photoTask, openPhotoCamera, recordPhoto, orderDish, galleryTarget, hitGallery, exitVenue };
  }

  function clearsTree(x, z) {
    if (x < dock.x - 3 || x > dock.x + dock.length + 3 || z < dock.z - 13 || z > dock.z + 3)
      return Waterfront.heightAt(x,z) !== null;
    const { across, along } = dockPosition(x, z);
    return Math.abs(across) < 2.05 && along > -1 && along < dock.length;
  }

  const api = { create, start, local, parking, bicycle, tours, dock, berths, entranceBerths, fishingGround, photoCourse, dockHeight, clearsTree,
    cameraClearance, stops, CART_AXLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkOuting = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-opposite-bank.js ===
// Low buildings, paths and canopy across the lake, beyond the playable bank.
(function (root) {
  'use strict';

  // Shoreline and footprints from OpenStreetMap; foliage and roof tones from aligned aerial imagery.
  const shore=[[541,-478],[551,-374],[581,-336],[589,-294],[589,-257],[593,-168],[582,-144],[581,-117],[586,-70],[580.2,-55],[589.6,-19.4],[585.7,16.2],[575.3,67.1],[585.2,138.8],[569.1,161.8],[570.3,171.5],[572,185.9],[585.3,191.3],[587.3,226.8]];
  const paths=[
    [[606.89,-232.19],[598.43,-280.89],[588.86,-330.27],[584.05,-354.63],[581.61,-369.59]],
    [[661.96,160.33],[652.53,160.15],[651.76,160.23],[606.78,160.4],[599.61,160.34],[599.51,152.05],[600.99,119.79],[602.45,50.22],[603.35,23.66],[604.42,-3.1],[604.91,-17.09],[605.72,-30.95],[606.13,-39.46],[609.04,-101.54],[610.66,-128.89],[613.14,-175.0],[613.27,-185.01],[611.92,-206.21],[606.89,-232.19]],
    [[606.78,160.4],[603.07,157.39],[601.05,154.73],[599.51,152.05]]
  ];
  const buildings=[
    [51324503,[[710.01,-410.22],[718.56,-403.34],[713.45,-396.94],[708.29,-390.77],[699.74,-397.66]],5.25,0,"grey"],
    [51324507,[[783.83,-95.27],[803.67,-95.27],[803.67,-86.25],[783.83,-86.25]],5.25,0,"grey"],
    [51324508,[[773.19,-86.52],[766.26,-86.52],[766.26,-104.32],[773.19,-104.32]],3.65,0,"grey"],
    [51324513,[[754.13,-250.49],[765.09,-255.69],[772.47,-240.27],[761.41,-235.27]],5.25,0,"grey"],
    [51324514,[[792.85,-161.78],[788.94,-177.07],[801.27,-180.19],[805.18,-164.88]],5.25,0,"red"],
    [51324515,[[794.26,-142.78],[790.96,-155.91],[802.24,-158.7],[805.55,-145.59]],3.65,0,"red"],
    [51324517,[[774.9,-237.32],[792.15,-245.45],[796.87,-235.58],[779.62,-227.45]],5.25,0,"red"],
    [51324518,[[797.34,-199.54],[800.97,-184.99],[788.61,-181.95],[784.98,-196.51]],5.25,0,"red"],
    [51324519,[[757.9,-210.87],[769.84,-213.64],[773.76,-197.0],[761.81,-194.23]],5.25,0,"red"],
    [51324520,[[760.98,-187.29],[772.15,-189.99],[776.8,-171.04],[765.64,-168.34]],5.25,0,"red"],
    [51324521,[[767.55,-154.1],[780.46,-156.41],[782.67,-144.27],[769.74,-141.96]],3.65,0,"red"],
    [51324522,[[774.01,-139.38],[784.48,-141.76],[787.29,-129.49],[776.83,-127.12]],3.65,0,"grey"],
    [51324523,[[741.29,-378.79],[748.2,-369.66],[741.13,-364.4],[734.22,-373.53]],3.65,0,"red"],
    [51324526,[[799.14,-387.18],[797.15,-376.68],[780.67,-379.76],[782.66,-390.26]],5.25,0,"red"],
    [51324527,[[799.72,-402.08],[797.72,-391.58],[781.24,-394.66],[783.23,-405.16]],5.25,0,"grey"],
    [51324528,[[712.76,-329.83],[723.28,-311.09],[711.44,-304.54],[700.92,-323.29]],5.25,0,"red"],
    [51324529,[[763.0,-341.04],[767.71,-332.71],[757.91,-327.26],[753.21,-335.58]],3.65,0,"red"],
    [51324530,[[785.23,-352.38],[785.74,-361.61],[794.28,-361.13],[793.76,-351.9]],3.65,0,"tan"],
    [51324531,[[722.5,-329.76],[734.89,-336.72],[743.26,-322.0],[730.86,-315.05]],5.25,0,"red"],
    [51324546,[[797.7,-428.38],[796.36,-421.33],[779.87,-424.42],[781.21,-431.46]],3.65,0,"red"],
    [51324548,[[806.3,-455.68],[804.99,-448.75],[794.24,-450.76],[795.55,-457.69]],3.65,0,"red"],
    [51324549,[[806.44,-474.35],[805.16,-467.67],[793.36,-469.87],[794.64,-476.56]],3.65,0,"tan"],
    [51324562,[[646.7,-461.95],[655.24,-455.06],[644.97,-442.49],[636.43,-449.38]],5.25,0,"grey"],
    [51324563,[[660.58,-450.38],[669.13,-443.5],[658.86,-430.92],[650.3,-437.82]],5.25,0,"grey"],
    [51324565,[[800.7,-414.98],[799.18,-404.0],[782.7,-407.09],[784.69,-417.59]],5.25,0,"tan"],
    [158979956,[[719.19,-391.21],[724.83,-398.52],[736.09,-389.95],[730.45,-382.65]],3.65,0,"red"],
    [158979957,[[689.94,-410.82],[699.0,-403.52],[692.86,-396.01],[683.8,-403.31]],3.65,0,"grey"],
    [158979958,[[684.96,-433.76],[694.83,-427.09],[687.66,-416.64],[677.8,-423.31]],3.65,0,"grey"],
    [158979959,[[628.07,-460.2],[621.27,-464.74],[630.34,-478.11],[637.13,-473.55]],3.65,0,"red"],
    [315572568,[[753.53,-273.17],[763.53,-280.38],[770.63,-270.68],[760.64,-263.46]],3.65,0,"red"],
    [315572578,[[759.54,-316.41],[766.63,-320.29],[770.26,-313.75],[763.17,-309.87]],3.65,0,"red"],
    [315572590,[[711.83,-345.58],[720.88,-349.57],[725.42,-339.42],[716.37,-335.43]],3.65,0,"red"],
    [315572607,[[728.65,-297.24],[747.53,-306.13],[755.94,-288.54],[737.06,-279.66]],5.25,0,"red"],
    [315572613,[[783.15,-318.21],[792.0,-321.73],[796.54,-310.45],[787.7,-306.94]],3.65,0,"red"],
    [315572622,[[709.35,-275.37],[722.58,-278.23],[724.85,-267.85],[711.62,-265.0]],3.65,0,"red"],
    [315572972,[[775.37,-261.42],[783.18,-264.92],[788.48,-253.28],[780.67,-249.78]],3.65,0,"red"],
    [481753712,[[782.23,-370.7],[794.96,-370.0],[794.69,-365.15],[781.96,-365.84]],3.65,0,"red"],
    [481753719,[[665.73,-390.7],[670.35,-396.15],[678.37,-389.44],[673.75,-383.99]],3.65,0,"red"],
    [726852129,[[703.89,-130.99],[712.16,-130.99],[712.16,-116.6],[703.89,-116.6]],3.65,0,"grey"],
    [726852130,[[609.81,-34.93],[611.08,-36.95],[615.18,-36.94],[616.59,-35.16],[616.69,-31.01],[616.75,-27.18],[615.08,-25.36],[611.23,-25.3],[609.69,-27.48],[609.63,-31.05]],2.55,1,"grey"],
    [726852131,[[640.31,-46.36],[645.51,-46.36],[651.16,-46.26],[651.21,-32.62],[640.23,-32.64],[640.27,-39.1]],3.65,0,"red"],
    [1003883212,[[629.55,-85.28],[633.3,-85.26],[633.27,-78.97],[629.52,-78.99]],2.55,1,"red"],
    [1003883213,[[616.68,-169.76],[620.42,-169.73],[620.39,-163.44],[616.65,-163.47]],2.55,1,"red"],
    [1003883214,[[636.73,-148.8],[640.48,-148.78],[640.45,-142.49],[636.7,-142.51]],2.55,1,"grey"],
    [1003883215,[[636.31,-124.14],[640.05,-124.11],[640.02,-117.82],[636.28,-117.85]],2.55,1,"red"],
    [1003883217,[[673.71,-109.34],[673.7,-113.99],[703.35,-113.99],[703.26,-109.19]],2.55,1,"grey"],
    [1003883218,[[673.66,-139.06],[699.81,-139.09],[699.78,-134.99],[673.67,-134.96]],2.55,1,"tan"]
  ];
  const crowns=[
    [551.0,-468.7,5.3,4.1,0],[588.0,-473.8,7.5,3.0,1],[642.2,-468.4,10.6,4.3,0],[685.8,-475.6,10.1,2.9,0],
    [550.0,-455.3,9.8,2.4,0],[559.5,-461.5,6.8,3.3,0],[574.3,-460.1,6.0,4.4,0],[590.1,-456.9,4.2,2.2,0],
    [602.5,-457.6,4.0,2.8,1],[672.6,-457.7,10.2,2.4,1],[690.4,-458.9,4.2,4.1,0],[701.8,-461.7,5.0,2.3,1],
    [562.0,-445.8,4.6,3.7,0],[578.3,-449.4,9.9,4.2,0],[593.5,-449.3,7.2,4.6,1],[622.9,-446.8,9.5,2.9,1],
    [679.5,-443.9,7.2,2.2,1],[703.6,-449.7,3.9,2.2,0],[553.9,-431.5,9.6,2.3,0],[564.9,-429.7,5.9,2.8,1],
    [593.7,-430.4,6.2,3.8,0],[606.8,-431.3,8.9,4.0,0],[621.9,-436.0,7.8,4.7,1],[632.2,-429.4,5.0,3.0,1],
    [551.5,-422.2,8.8,4.2,1],[564.2,-420.3,8.1,4.1,1],[579.8,-421.8,4.4,3.9,1],[596.2,-423.7,4.9,2.8,0],
    [607.9,-418.1,6.4,4.3,0],[621.7,-418.5,4.8,3.6,0],[652.7,-420.0,5.8,2.7,0],[661.3,-422.5,9.2,3.3,1],
    [571.1,-410.9,6.8,3.7,1],[584.0,-404.0,9.8,2.6,0],[598.9,-406.6,8.1,2.5,0],[608.1,-404.5,9.9,4.4,0],
    [638.3,-406.5,4.4,2.3,0],[653.2,-410.1,7.8,4.1,0],[677.4,-405.7,4.6,2.4,0],[553.6,-394.1,10.8,2.9,0],
    [571.7,-394.8,4.0,4.5,0],[586.4,-393.6,9.1,4.6,0],[598.8,-394.8,9.0,4.2,0],[610.3,-390.0,9.9,2.8,0],
    [682.9,-392.9,6.5,3.0,0],[567.2,-382.6,8.5,2.0,0],[582.7,-379.8,7.1,3.6,1],[598.8,-377.2,4.4,2.5,0],
    [614.5,-382.1,9.9,2.2,0],[624.4,-378.1,4.5,4.6,0],[637.2,-382.2,9.9,2.6,0],[657.8,-377.1,8.2,3.6,0],
    [560.0,-365.7,7.3,3.3,0],[577.2,-368.1,7.2,3.3,0],[594.1,-366.7,7.3,2.2,0],[605.4,-367.2,5.2,3.6,1],
    [618.3,-366.2,7.0,3.0,0],[634.3,-369.2,8.5,3.6,0],[646.2,-365.4,8.2,3.6,0],[658.1,-367.6,8.9,4.4,0],
    [692.3,-366.8,7.5,2.1,1],[705.7,-364.6,7.2,3.4,1],[575.5,-355.0,5.0,4.3,0],[604.3,-353.8,11.0,2.6,0],
    [612.8,-358.6,4.2,3.9,0],[627.7,-355.9,9.6,3.1,0],[638.1,-357.5,8.7,2.1,0],[656.7,-351.1,9.2,3.8,0],
    [669.2,-356.2,8.7,3.5,0],[592.5,-345.7,5.2,4.4,1],[607.2,-341.2,5.1,3.8,0],[628.6,-339.5,7.5,2.3,0],
    [654.9,-338.6,4.6,4.5,0],[665.7,-339.5,5.9,3.3,0],[682.7,-340.0,10.0,4.4,1],[601.8,-332.2,4.7,3.4,1],
    [615.1,-330.2,10.3,4.7,0],[628.1,-328.8,7.5,2.5,0],[645.4,-331.6,8.0,3.9,0],[654.9,-330.0,10.4,3.2,0],
    [668.3,-331.6,10.6,3.3,0],[608.3,-312.7,9.9,2.3,0],[619.1,-312.9,6.4,4.1,0],[633.6,-312.4,4.7,3.2,1],
    [648.4,-315.6,7.6,2.1,1],[657.4,-316.0,6.5,3.5,1],[671.4,-319.0,6.1,2.9,0],[605.3,-305.3,8.5,2.8,1],
    [624.2,-299.4,7.4,2.2,1],[636.8,-303.0,6.5,3.2,1],[649.4,-306.7,8.3,3.5,1],[662.1,-300.8,4.1,4.3,1],
    [675.7,-306.2,9.7,3.6,1],[610.2,-285.9,8.6,2.2,0],[624.7,-288.5,6.5,2.5,1],[638.0,-291.9,9.0,4.4,1],
    [647.4,-286.3,9.1,4.3,1],[668.3,-293.4,6.9,3.2,0],[676.3,-287.9,9.6,3.8,0],[690.9,-286.4,5.2,3.1,1],
    [595.3,-277.2,10.1,3.0,0],[606.0,-276.3,9.2,2.1,0],[621.1,-278.4,5.1,3.6,0],[633.6,-279.5,8.7,2.4,0],
    [650.8,-277.4,9.4,2.6,0],[663.3,-277.6,6.9,3.4,0],[681.0,-276.6,7.8,2.3,0],[597.3,-262.0,6.8,2.1,1],
    [606.1,-261.8,4.4,2.7,0],[621.0,-263.0,5.7,3.9,0],[635.8,-261.0,5.9,4.6,0],[649.7,-261.6,4.9,4.3,0],
    [665.6,-263.8,7.7,4.5,0],[679.7,-265.0,6.2,3.4,0],[593.3,-252.0,4.1,2.6,1],[607.8,-252.6,7.7,2.9,1],
    [640.9,-249.7,6.6,4.3,1],[665.6,-251.5,9.1,3.9,1],[676.5,-248.4,6.9,3.8,1],[692.7,-252.2,7.6,2.5,0],
    [592.9,-237.4,7.6,3.2,1],[610.4,-240.8,8.4,2.9,0],[640.3,-237.1,7.3,4.3,1],[653.6,-237.7,8.8,3.3,0],
    [683.1,-236.9,7.1,4.5,1],[690.6,-234.1,6.0,3.6,1],[705.3,-242.0,4.2,2.8,0],[736.5,-234.0,8.4,2.4,0],
    [594.4,-221.5,6.3,4.6,1],[613.4,-225.6,8.1,4.6,0],[640.5,-228.4,8.6,3.1,1],[651.3,-224.4,6.8,3.7,1],
    [669.1,-222.4,8.8,3.8,0],[681.5,-225.9,6.6,2.9,0],[692.8,-226.0,4.0,3.8,1],[710.2,-228.2,4.5,2.1,0],
    [600.6,-211.8,5.2,4.1,0],[624.7,-210.2,9.6,2.2,0],[650.8,-208.8,5.9,3.3,0],[722.4,-208.0,8.7,4.1,0],
    [736.0,-209.2,7.7,2.4,0],[596.1,-198.3,5.3,3.1,1],[627.8,-195.2,4.3,4.7,1],[652.2,-198.2,9.0,3.5,1],
    [664.9,-197.9,6.6,3.2,0],[681.3,-195.1,5.5,2.2,0],[692.8,-199.0,8.4,3.2,0],[712.8,-201.2,6.7,3.6,0],
    [721.6,-196.6,4.4,4.5,0],[737.6,-200.6,4.7,4.5,0],[748.3,-201.6,4.0,2.9,1],[599.2,-182.6,7.3,2.8,1],
    [642.6,-184.0,9.3,4.4,0],[671.4,-186.5,7.4,2.8,1],[684.3,-188.3,9.9,2.9,0],[696.9,-188.0,9.6,4.4,0],
    [708.7,-181.9,4.6,3.1,0],[721.9,-183.4,5.5,2.5,0],[596.5,-175.5,4.3,2.9,1],[658.4,-173.3,10.1,4.2,0],
    [684.1,-170.4,7.7,3.9,0],[710.4,-170.1,6.4,3.3,0],[738.0,-174.7,9.0,3.7,0],[593.7,-158.8,4.6,2.4,0],
    [621.4,-158.7,5.7,3.4,1],[635.6,-160.6,8.4,2.3,0],[654.0,-163.2,4.8,2.5,0],[664.6,-158.0,5.4,2.8,1],
    [677.9,-160.6,5.3,3.6,1],[695.7,-162.6,5.6,2.1,1],[709.8,-160.8,8.9,3.8,0],[723.6,-161.3,7.7,2.9,0],
    [736.4,-162.5,6.3,2.9,0],[589.5,-146.7,6.6,4.2,0],[605.4,-148.5,9.3,4.6,0],[620.6,-149.4,6.4,4.7,0],
    [630.9,-146.0,4.1,3.3,1],[674.1,-149.6,4.8,3.1,1],[688.0,-150.2,4.2,3.3,0],[698.8,-148.0,8.2,2.0,0],
    [717.0,-147.1,9.1,3.9,0],[586.7,-130.4,5.7,2.7,0],[626.6,-130.7,8.7,4.3,0],[742.1,-136.4,7.2,2.1,0],
    [588.9,-121.2,6.0,3.4,0],[598.5,-120.8,9.8,2.2,0],[615.9,-123.8,7.3,2.9,0],[632.6,-117.2,6.6,3.1,0],
    [740.6,-123.5,4.8,4.6,0],[589.4,-109.7,5.9,3.8,0],[600.5,-111.2,5.1,4.2,0],[647.0,-109.1,4.5,3.0,1],
    [726.9,-109.2,7.5,4.7,0],[739.0,-109.6,8.0,4.0,1],[592.1,-94.4,9.7,4.6,0],[604.5,-96.2,4.8,2.1,0],
    [631.7,-92.2,5.8,2.9,1],[642.6,-96.3,7.5,3.3,0],[658.5,-95.6,5.2,3.9,0],[676.4,-93.6,7.7,3.9,1],
    [687.4,-95.9,8.1,2.2,1],[746.3,-97.1,8.1,2.6,0],[593.1,-85.5,6.4,2.0,0],[616.4,-84.2,8.9,2.6,0],
    [644.8,-78.9,9.9,4.4,0],[663.2,-79.1,9.7,3.3,0],[674.0,-80.3,7.4,2.9,1],[689.8,-84.2,5.6,2.0,1],
    [728.5,-79.1,7.5,2.6,1],[743.7,-79.4,10.9,3.7,0],[594.3,-71.8,6.0,2.5,0],[622.1,-72.2,9.2,2.4,0],
    [644.7,-72.2,4.4,2.2,0],[661.7,-68.9,6.0,4.3,0],[700.5,-71.9,5.5,4.4,0],[715.8,-66.1,5.9,4.5,0],
    [727.7,-68.3,11.0,3.6,0],[747.0,-69.7,7.8,3.9,0],[586.3,-54.4,5.9,2.9,0],[599.6,-54.5,6.1,3.2,0],
    [618.9,-58.5,7.7,2.8,0],[655.1,-60.0,8.6,2.6,1],[673.9,-55.2,8.2,3.5,0],[685.2,-55.4,6.6,2.7,0],
    [696.8,-56.3,9.4,4.6,0],[713.8,-59.2,8.6,3.8,0],[726.6,-57.2,6.1,2.3,1],[742.2,-58.1,8.3,2.3,1],
    [589.6,-39.3,5.6,3.2,0],[617.7,-42.1,9.4,4.7,0],[633.8,-44.2,6.4,3.0,1],[661.8,-47.0,6.5,3.2,0],
    [673.5,-44.3,5.3,2.3,0],[684.4,-46.5,8.1,3.5,0],[698.7,-44.6,6.0,2.1,0],[711.7,-45.2,7.6,4.3,1],
    [728.7,-44.2,8.3,3.7,1],[743.8,-39.8,7.4,3.7,0],[594.3,-27.5,9.5,4.0,0],[647.4,-30.2,10.7,4.6,0],
    [662.5,-28.6,4.2,3.4,0],[677.4,-31.6,7.3,2.4,0],[693.1,-26.6,8.1,4.2,1],[703.8,-29.3,9.1,3.8,0],
    [729.6,-30.2,7.8,4.1,0],[748.4,-26.1,10.4,3.5,0],[624.9,-15.4,7.8,4.3,1],[635.6,-15.2,5.9,2.1,0],
    [654.8,-18.3,9.6,2.2,1],[694.6,-18.5,6.5,2.4,1],[709.4,-15.0,9.5,4.6,0],[717.7,-16.7,5.5,3.1,0],
    [736.0,-18.0,9.8,4.2,0],[749.5,-20.1,6.1,2.6,1],[595.0,-6.2,7.2,2.2,0],[620.3,-7.6,8.4,2.4,0],
    [637.9,-7.8,5.8,2.9,0],[647.8,-0.7,10.6,3.3,0],[660.6,-0.2,7.9,3.8,0],[674.6,-1.8,5.7,4.2,0],
    [689.5,-4.9,9.8,2.6,1],[704.4,-6.9,9.1,3.0,0],[720.7,-1.8,4.4,4.1,0],[736.4,-3.6,7.9,2.8,0],
    [744.6,-4.3,9.9,2.2,0],[620.9,5.5,9.0,2.4,0],[645.8,11.1,7.0,4.5,0],[664.4,5.9,6.7,2.4,0],
    [693.2,6.9,6.7,2.5,0],[701.1,12.7,9.3,4.6,0],[720.1,5.2,10.1,2.7,0],[730.9,8.1,9.8,3.3,0],
    [745.8,11.0,6.6,2.8,1],[586.7,24.0,8.4,2.0,0],[617.7,21.9,9.7,3.0,0],[647.1,20.9,8.8,2.4,0],
    [677.5,24.5,7.8,2.7,1],[686.8,26.0,9.9,3.4,1],[704.3,23.5,8.5,3.1,1],[743.3,22.8,5.3,3.5,1],
    [586.3,35.0,5.3,4.2,0],[618.1,38.4,6.1,2.6,0],[641.8,34.5,7.8,4.2,0],[653.6,39.1,9.4,3.1,1],
    [683.8,31.8,8.6,2.8,1],[700.0,31.4,4.2,2.7,0],[641.6,47.7,8.7,4.4,0],[680.4,45.9,8.0,4.7,1],
    [713.3,47.2,8.7,2.4,1],[722.1,49.4,7.0,3.3,1],[742.6,47.1,5.9,4.4,0],[585.4,60.7,8.6,4.6,0],
    [611.3,58.4,8.5,4.4,0],[640.6,57.0,10.7,2.7,0],[678.9,60.9,9.2,4.3,1],[694.4,64.5,8.8,3.2,1],
    [712.0,59.1,10.1,4.0,0],[722.8,60.7,4.2,4.2,1],[737.3,58.9,8.6,4.0,0],[586.0,76.0,9.3,2.7,0],
    [610.6,74.1,5.3,4.0,0],[682.9,77.5,5.5,2.5,1],[692.8,73.9,5.7,2.5,1],[709.2,73.1,5.9,2.1,0],
    [720.2,76.0,7.0,4.6,0],[735.6,73.8,9.2,3.2,0],[581.0,89.6,6.1,2.8,0],[611.0,83.8,6.5,4.1,0],
    [641.3,85.2,5.2,2.6,0],[684.7,86.2,6.6,2.5,0],[697.3,87.5,9.1,4.3,0],[710.2,87.9,4.1,2.2,0],
    [724.0,83.4,5.3,2.1,0],[742.1,90.1,10.7,2.2,0],[589.3,102.1,8.2,3.4,0],[641.8,100.8,7.1,4.2,0],
    [654.7,104.0,6.6,2.3,0],[680.9,97.8,6.3,3.5,0],[696.2,103.6,6.5,3.2,1],[710.7,97.3,8.0,3.3,0],
    [737.2,100.4,5.8,4.6,0],[584.5,113.4,7.1,4.5,0],[647.5,116.0,10.3,4.5,0],[656.2,111.8,5.4,3.2,0],
    [670.8,111.6,8.9,4.7,1],[687.9,111.8,4.3,3.9,1],[699.9,109.2,4.3,2.0,0],[731.2,115.8,4.9,2.2,0],
    [737.7,109.0,5.1,2.6,0],[589.5,123.6,6.8,2.4,0],[632.9,127.4,8.8,3.9,0],[671.4,123.7,8.5,3.9,1],
    [688.4,124.4,6.5,2.7,0],[698.4,129.4,4.5,3.2,0],[715.8,122.4,5.6,2.3,0],[726.5,127.4,7.1,2.9,0],
    [746.8,127.7,8.2,2.0,1],[592.2,136.8,5.0,4.2,0],[605.4,142.2,4.8,2.3,0],[620.0,140.5,7.4,3.3,0],
    [634.9,140.6,6.1,4.3,0],[646.0,139.8,6.0,2.4,0],[674.0,141.8,7.6,2.2,0],[689.6,135.2,6.4,2.1,0],
    [700.9,142.3,5.9,4.3,0],[715.5,139.0,10.0,2.5,1],[744.8,135.6,5.4,3.0,0],[582.5,152.6,9.0,2.8,0],
    [592.3,155.2,6.6,3.0,0],[613.8,148.7,7.9,4.6,0],[628.0,148.0,8.3,2.5,0],[636.8,153.6,9.3,2.9,0],
    [685.0,149.6,6.0,3.0,0],[691.7,152.7,10.6,3.8,0],[703.9,154.6,4.1,2.9,1],[737.3,154.6,4.3,4.5,0],
    [575.6,163.7,8.1,2.7,1],[589.5,167.2,9.7,3.1,0],[619.5,165.8,10.5,2.4,0],[635.3,167.1,7.4,4.7,0],
    [645.8,165.7,5.7,4.5,0],[578.7,175.5,9.6,4.1,0],[588.6,181.7,8.9,3.1,1],[619.3,176.1,5.8,3.4,0],
    [645.0,180.5,4.4,2.0,0],[588.3,200.7,8.9,3.4,1]
  ];

  const roofColors={
    red:[.52,.30,.235],tan:[.62,.55,.43],grey:[.46,.47,.456],slate:[.33,.39,.46]
  };
  const lightWall=[.64,.60,.49],shadeWall=[.57,.53,.43];
  const bank=[.40,.398,.28],meadow=[.32,.41,.256],pathColor=[.56,.50,.347];

  function buildBuilding(g, footprint, eaves, shelter, material) {
    const base=.71, top=base+eaves;
    const roof=roofColors[material], at=([x,z],y)=>[x,y,z];
    const n=footprint.length;
    const sides=footprint.map(([x,z],i)=>Math.hypot(x-footprint[(i+1)%n][0],z-footprint[(i+1)%n][1]));
    for(let i=0;i<n;i++){
      const a=footprint[i],b=footprint[(i+1)%n];
      if(shelter)g.beam(at(a,base),at(a,top),.09,shadeWall,1,4);
      else g.quad(at(a,base),at(b,base),at(b,top),at(a,top),i%2?shadeWall:lightWall,1);
    }

    const roofRise=shelter?.40:Math.min(2.65,.233*Math.min(...sides));
    const ridgeY=top+roofRise;
    if(n===4){
      const start=sides.indexOf(Math.max(...sides));
      const [a,b,c,d]=Array.from({length:4},(_,i)=>footprint[(start+i)%4]);
      const ridge=(fraction)=>[
        (a[0]+d[0])*.5+((b[0]+c[0])-(a[0]+d[0]))*.5*fraction,ridgeY,
        (a[1]+d[1])*.5+((b[1]+c[1])-(a[1]+d[1]))*.5*fraction
      ];
      const left=ridge(.24),right=ridge(.76);
      g.quad(at(a,top),at(b,top),right,left,roof,1);
      g.tri(at(b,top),at(c,top),right,roof,1);
      g.quad(at(c,top),at(d,top),left,right,roof,1);
      g.tri(at(d,top),at(a,top),left,roof,1);
    }else{
      const x=footprint.reduce((sum,p)=>sum+p[0]/n,0),z=footprint.reduce((sum,p)=>sum+p[1]/n,0);
      for(let i=0;i<n;i++)g.tri(at(footprint[i],top),at(footprint[(i+1)%n],top),[x,ridgeY,z],roof,1);
    }
  }

  function buildCanopy(g, [x,z,height,radius,bright], i) {
    const crown=bright?[.32,.43,.23]:[.218,.326,.201];
    const base=[x,.67+height*.13,z],top=[x+Math.cos(i*2.4)*radius*.17,height+.68,z+Math.sin(i*2.4)*radius*.21];
    g.tri([x,.70,z-.22],[x,.72+height*.43,z],[x,.70,z+.22],[.30,.28,.20],1);
    const ring=Array.from({length:5},(_,k)=>{
      const a=(k/5)*Math.PI*2+i*2.4;
      const r=radius*(.86+.19*Math.sin(i*3.2+k*7));
      return [x+Math.cos(a)*r,height*(.63+.09*Math.cos(i*3+k))+.64,z+Math.sin(a)*r];
    });
    for(let j=0;j<ring.length;j++){
      const next=ring[(j+1)%ring.length];
      g.tri(ring[j],top,next,crown,16);
      g.tri(base,ring[j],next,crown,16);
    }
  }

  function build(g) {
    for(let i=1;i<shore.length;i++){
      const [x1,z1]=shore[i-1],[x2,z2]=shore[i];
      g.quad([x1,-.006,z1],[x2,-.006,z2],[x2+8,.70,z2],[x1+8,.70,z1],bank,1);
      g.quad([x1+8,.70,z1],[x2+8,.70,z2],[x2+244,.70,z2],[x1+244,.70,z1],meadow,1);
    }
    for(const route of paths){
      for(let i=1;i<route.length;i++){
        const [x1,z1]=route[i-1],[x2,z2]=route[i],dx=x2-x1,dz=z2-z1;
        const width=1.24/Math.hypot(dx,dz),u=-dz*width,v=dx*width;
        g.quad([x1-u,.83,z1-v],[x1+u,.83,z1+v],[x2+u,.83,z2+v],[x2-u,.83,z2-v],pathColor,1);
      }
    }
    crowns.forEach((tree,i)=>buildCanopy(g,tree,i));
    buildings.forEach(([,pts,h,shelter,material])=>buildBuilding(g,pts,h,shelter,material));
  }

  const api={build,shore,paths,buildings,crowns};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.ParkOppositeBank=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-outing-meshes.js ===
// Original player and props, using the park's lit mesh format.
(function (root) {
  'use strict';

  const Outing = typeof module !== 'undefined' && module.exports ? require('./park-outing.js') : root.ParkOuting;
  const Train = typeof module !== 'undefined' && module.exports ? require('./park-avenue-train.js') : root.ParkAvenueTrain;
  const OppositeBank = typeof module !== 'undefined' && module.exports ? require('./park-opposite-bank.js') : root.ParkOppositeBank;
  const Challenges = typeof module !== 'undefined' && module.exports ? require('./park-challenges.js') : root.ParkChallenges;
  const C = {
    jacket: [.12, .39, .53], collar: [.10, .23, .30], seams: [.21, .55, .66], jeans: [.26, .30, .40],
    skin: [.76, .53, .39], hair: [.24, .16, .12], dark: [.10, .13, .15], white: [.92, .90, .82],
    strap: [.27, .22, .17], pack: [.72, .43, .20], bun: [.85, .57, .27], sausage: [.66, .23, .15],
    yellow: [.96, .73, .21], red: [.80, .20, .16], green: [.11, .34, .25], timber: [.44, .36, .26],
    uniform:[.18,.25,.23], uniformTrim:[.31,.37,.31]
  };
  const carColors = {
    carBlue:[[.09,.33,.71],[.24,.57,.91]],
    carRed:[[.72,.13,.10],[.93,.28,.22]],
    carYellow:[[.88,.58,.08],[.99,.77,.21]]
  };

  function octagon(x, y, z, w, d, bevel) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2;
    return [[a + bevel, y, c], [b - bevel, y, c], [b, y, c + bevel], [b, y, e - bevel],
      [b - bevel, y, e], [a + bevel, y, e], [a, y, e - bevel], [a, y, c + bevel]];
  }

  function shell(g, bottom, top, color, material = 7) {
    loft(g,[bottom,top],color,material);
  }

  function loft(g, rings, color, material = 7) {
    const bottom=rings[0],top=rings[rings.length-1];
    for (let level=1; level<rings.length; level++) {
      const a=rings[level-1],b=rings[level];
      for (let i=0; i<a.length; i++) {
        const j=(i+1)%a.length;
        g.quad(a[j],a[i],b[i],b[j],color,material);
      }
    }
    for (let i = 1; i < top.length - 1; i++) {
      g.tri(top[0], top[i + 1], top[i], color, material);
      g.tri(bottom[0], bottom[i], bottom[i + 1], color, material);
    }
  }

  function body(g, guard = false) {
    const trim=guard?C.uniformTrim:C.collar;
    shell(g,octagon(0,0,0,.36,.25,.04),octagon(0,.17,0,.37,.25,.05),C.jeans,20);
    loft(g,[octagon(0,.13,0,.350,.253,.045),octagon(0,.19,-.002,.363,.263,.055),
      octagon(0,.415,-.007,.435,.287,.060),octagon(0,.48,-.004,.437,.266,.066),
      octagon(0,.533,.004,.253,.222,.050)],guard?C.uniform:C.jacket,20);
    shell(g,octagon(0,.132,0,.348,.254,.044),octagon(0,.158,0,.358,.261,.045),trim,20);
    shell(g,octagon(0,.506,.006,.211,.216,.045),octagon(0,.566,.006,.19,.190,.041),trim,20);
    g.beam([0,.153,-.132],[0,.411,-.151],.009,guard?C.uniformTrim:C.seams,7,4);
    g.beam([0,.407,-.151],[0,.544,-.105],.009,guard?C.uniformTrim:C.seams,7,4);
    g.box(.013,.465,-.143,.015,.039,.010,[.47,.53,.53],2);
    shell(g,octagon(0,.558,.002,.114,.121,.028),octagon(0,.638,-.008,.136,.142,.031),C.skin);
    loft(g,[octagon(0,.618,-.014,.137,.151,.035),octagon(0,.655,-.020,.192,.175,.039),
      octagon(0,.744,-.010,.221,.215,.043),octagon(0,.807,.001,.216,.206,.053),
      octagon(0,.838,.006,.189,.184,.049)],C.skin);
    const hairline=[.799,.803,.764,.717,.703,.702,.717,.766];
    const edge=octagon(0,.77,.008,.229,.226,.044).map(([x,,z],i)=>[x,hairline[i],z]);
    loft(g,[edge,octagon(0,.822,.008,.241,.233,.050),octagon(0,.868,.012,.180,.180,.052)],C.hair);
    g.tri([0,.763,-.116],[-.021,.708,-.110],[0,.708,-.145],[.80,.57,.42],7);
    g.tri([0,.763,-.116],[0,.708,-.145],[.021,.708,-.110],[.70,.46,.33],7);
    g.tri([0,.708,-.145],[-.021,.708,-.110],[.018,.700,-.109],C.skin,7);
    g.beam([-.024,.674,-.116],[.024,.677,-.116],.004,[.42,.27,.24],7,4);
    for (const side of [-1, 1]) {
      shell(g,octagon(side*.106,.694,-.012,.030,.050,.009),octagon(side*.113,.742,-.011,.037,.037,.010),C.skin);
      g.box(side*.049,.743,-.120,.026,.010,.006,C.dark,7);
      g.beam([side*.033,.763,-.117],[side*.071,.766,-.114],.005,C.hair,7,4);
      if (!guard) {
        const strap=[[side*.108,.174,-.135],[side*.136,.358,-.155],
          [side*.155,.487,-.132],[side*.126,.541,-.066],[side*.115,.523,.088],[side*.114,.458,.179]];
        for(let i=1;i<strap.length;i++)g.beam(strap[i-1],strap[i],.019,C.strap,20,5);
        g.box(side*.122,.263,-.166,.041,.035,.019,[.20,.21,.19],2);
        g.beam([side*.052,.232,-.141],[side*.135,.255,-.148],.006,C.collar,20,4);
      }
    }
    if (guard) {
      shell(g,octagon(0,.811,0,.251,.249,.038),octagon(0,.907,.009,.226,.229,.042),C.dark);
      g.box(0,.82,-.147,.214,.023,.125,C.dark,7);
      g.box(-.124,.40,-.144,.075,.071,.022,C.yellow,7);
      return;
    }
    const base=octagon(0,.161,.197,.229,.149,.037);
    const lower=octagon(0,.209,.208,.285,.217,.047);
    loft(g,[base,lower,octagon(0,.406,.200,.286,.222,.050),octagon(0,.466,.188,.235,.192,.053),
      octagon(0,.483,.182,.170,.156,.042)],C.pack,20);
    shell(g,base,octagon(0,.181,.201,.264,.185,.040),[.46,.29,.17],20);
    loft(g,[octagon(0,.199,.313,.155,.045,.016),octagon(0,.229,.321,.220,.065,.020),
      octagon(0,.341,.319,.208,.061,.022),octagon(0,.358,.316,.166,.052,.017)],[.66,.38,.17],20);
    const zipper=[[-.108,.323,.345],[-.078,.354,.351],[.074,.354,.351],[.108,.323,.345]];
    for(let i=1;i<zipper.length;i++)g.beam(zipper[i-1],zipper[i],.006,C.strap,20,4);
    g.beam([.067,.354,.355],[.081,.327,.359],.006,[.78,.72,.58],2,4);
    g.box(-.061,.275,.354,.049,.028,.008,[.86,.73,.48],20);
    for (const side of [-1,1]) {
      g.box(side*.132,.206,.222,.031,.112,.081,[.39,.29,.22],20);
      g.beam([side*.082,.466,.202],[side*.049,.518,.209],.012,C.strap,20,5);
    }
    g.beam([-.049,.518,.209],[.049,.518,.209],.012,C.strap,20,5);
  }

  function armColored(g, sleeve, cuff, skin = C.skin) {
    loft(g,[octagon(0,-.366,-.033,.093,.105,.025),octagon(0,-.245,-.012,.115,.128,.028),
      octagon(0,-.111,-.002,.132,.149,.033),octagon(0,-.035,.002,.145,.153,.037),
      octagon(0,.034,.004,.105,.117,.036)],sleeve,20);
    shell(g,octagon(0,-.370,-.033,.100,.112,.025),octagon(0,-.339,-.032,.103,.116,.026),cuff,20);
    loft(g,[octagon(0,-.456,-.041,.073,.074,.026),octagon(0,-.415,-.049,.088,.094,.024),
      octagon(0,-.361,-.033,.074,.081,.023)],skin);
  }

  function arm(g, guard = false) {
    armColored(g, guard ? C.uniform : C.jacket, guard ? C.uniformTrim : C.collar);
  }

  function shoe(g) {
    shell(g,octagon(0,-.83,-.047,.144,.271,.037),octagon(0,-.812,-.049,.151,.284,.039),[.27,.28,.26]);
    shell(g,octagon(0,-.812,-.049,.151,.284,.039),octagon(0,-.781,-.048,.150,.278,.038),C.white);
    loft(g,[octagon(0,-.781,-.048,.147,.271,.039),octagon(0,-.754,-.032,.142,.235,.040),
      octagon(0,-.718,.001,.117,.170,.030)],C.dark,20);
    for(let i=0;i<3;i++){
      const y=-.738+i*.007,z=-.116+i*.023;
      g.beam([-.035,y,z],[.035,y,z+.002],.0045,C.white,7,4);
    }
    g.box(0,-.771,.076,.049,.035,.012,C.collar,20);
  }

  function leg(g) {
    loft(g,[octagon(0,-.744,.009,.114,.126,.024),octagon(0,-.679,.007,.118,.134,.025),
      octagon(0,-.406,.007,.137,.151,.030),octagon(0,-.18,.008,.162,.182,.036),
      octagon(0,.045,0,.174,.20,.037)],C.jeans,20);
    shell(g,octagon(0,-.736,.010,.119,.132,.026),octagon(0,-.704,.010,.121,.135,.027),[.22,.25,.32],20);
    shoe(g);
  }

  function seatedLegs(g) {
    for (const x of [-.105, .105]) {
      g.box(x, -.026, -.164, .172, .158, .43, C.jeans, 7);
      g.box(x, -.32, -.327, .135, .345, .15, C.jeans, 7);
      g.box(x, -.37, -.37, .147, .064, .23, C.white, 7);
      g.box(x, -.319, -.37, .143, .067, .225, C.dark, 7);
    }
  }

  function car(g, [paint,pale]) {
    const glass = [.32, .49, .54];
    shell(g, octagon(0, .225, 0, 1.12, 2.12, .21), octagon(0, .49, 0, 1.23, 2.29, .23), paint, 2);
    shell(g, octagon(0, .485, -.62, 1.10, .94, .20), octagon(0, .72, -.57, 1.06, .76, .18), pale, 2);
    g.box(0, .696, -.62, .14, .034, .76, C.white, 7);
    g.box(0, .44, .71, 1.16, .28, .64, paint, 2);
    g.box(0, .56, .24, .99, .10, .44, C.collar, 7);
    g.box(0, .63, .46, .99, .31, .115, C.collar, 7);
    g.box(0, .894, .516, .97, .052, .04, [.27, .35, .38], 7);
    g.box(0, .359, -1.144, .92, .092, .10, C.dark, 2);
    g.box(0, .359, 1.144, .92, .092, .10, C.dark, 2);
    g.quad([-.42, .74, -.40], [.42, .74, -.40], [.39, 1.04, -.29], [-.39, 1.04, -.29], glass, 3);
    g.beam([-.43, .74, -.40], [-.39, 1.04, -.29], .023, C.dark, 2);
    g.beam([.43, .74, -.40], [.39, 1.04, -.29], .023, C.dark, 2);
    g.beam([-.39, 1.04, -.29], [.39, 1.04, -.29], .025, C.dark, 2);
    g.beam([-.27, .596, -.47], [-.27, .874, -.30], .035, C.dark, 2);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, b = (i + 1) * Math.PI / 6;
      const rim = t => [-.27 + Math.cos(t) * .13, .875 + Math.sin(t) * .13, -.30 + Math.sin(t) * .04];
      g.beam(rim(a), rim(b), .017, C.dark, 2, 5);
    }
    for (const x of [-.368, .368]) {
      g.box(x, .50, -1.136, .172, .13, .033, C.white, 10);
      g.box(x, .50, 1.129, .15, .104, .032, C.red, 10);
    }
    for (const x of [-.606, .606]) g.box(x, .489, .045, .051, .082, 1.24, pale, 2);
  }

  function parkedCar(g, colors, wheel) {
    car(g,colors);
    for (const z of [-Outing.CART_AXLE,Outing.CART_AXLE]) for (const side of [-1,1]) {
      const x = side * .56;
      const data = wheel.data, height = Train.spec.wheelRadius;
      // Bake the same wheel used by the moving cart into each parked mesh.
      for (let i = 0; i < data.length; i += 10) {
        g.data.push(data[i] + x,data[i + 1] + height,data[i + 2] + z,
          data[i + 3],data[i + 4],data[i + 5],data[i + 6],data[i + 7],data[i + 8],data[i + 9]);
      }
    }
  }

  function bicycle(g) {
    const metal = [.56,.63,.63], green = [.18,.58,.27];
    const front = [0,.31,-.56], back = [0,.31,.56], crank = [0,.36,.10], saddle = [0,.85,.18];
    const head = [0,.73,-.39];
    for (const hub of [front,back]) {
      const rim = angle => [0,hub[1] + Math.sin(angle) * .283,hub[2] + Math.cos(angle) * .283];
      for (let i = 0; i < 14; i++) {
        const angle = i * Math.PI / 7;
        g.beam(rim(angle),rim(angle + Math.PI / 7),.026,C.dark,2,5);
        if (!(i % 2)) g.beam(hub,rim(angle),.007,metal,2,4);
      }
    }
    for (const [a,b] of [[back,crank],[back,saddle],[crank,saddle],[crank,head],[saddle,head],[head,front]]) {
      g.beam(a,b,.034,green,2,6);
    }
    g.box(0,.84,.18,.21,.06,.28,C.dark,7);
    g.beam(head,[0,.96,-.45],.028,metal,2);
    g.beam([-.28,.96,-.48],[.28,.96,-.48],.024,metal,2);
    g.beam([-.14,.35,.1],[.14,.35,.1],.027,metal,2);
    for (const x of [-.31,.31]) g.box(x,.937,-.48,.12,.047,.048,C.dark,7);
    for (const x of [-.15,.15]) g.box(x,.335,.09,.08,.035,.13,C.dark,7);
  }

  function cyclingLeg(g) {
    g.beam([0,0,0],[0,-.31,-.24],.071,C.jeans,7,6);
    g.beam([0,-.31,-.24],[0,-.57,-.045],.058,C.jeans,7,6);
    g.box(0,-.616,-.092,.132,.068,.205,C.white,7);
  }

  function rowboat(g) {
    const hullColor = [.21,.43,.66], rimColor = [.80,.85,.83];
    const outline = [[-.08,-1.69],[.08,-1.69],[.55,-.92],[.66,.64],[.48,1.55],[-.48,1.55],[-.66,.64],[-.55,-.92]];
    const perimeter = (x,z,y,scale) => [x * scale,y,z * scale];
    for (let i = 0; i < outline.length; i++) {
      const [x,z] = outline[i], [nextX,nextZ] = outline[(i + 1) % outline.length];
      const a = perimeter(x,z,.37,1), b = perimeter(nextX,nextZ,.37,1);
      g.quad(perimeter(x,z,-.09,.76),perimeter(nextX,nextZ,-.09,.76),b,a,hullColor,2);
      g.quad(a,b,perimeter(nextX,nextZ,.095,.78),perimeter(x,z,.095,.78),C.timber,12);
      g.beam(a,b,.027,rimColor,2,6);
    }
    g.box(0,.09,.02,.82,.045,2.28,C.timber,12);
    for (const z of [-.62,.33,1.09]) g.box(0,.30,z,1.045,.084,.24,C.timber,12);
    for (const side of [-1,1]) {
      g.beam([side * .16,.44,.04],[side * 1.01,.12,.94],.027,C.timber,12,6);
      g.box(side * 1.02,.115,.97,.215,.032,.34,rimColor,7);
    }
  }

  function catamaran(g, hull = C.yellow, trim = [.96,.78,.31], deck = [.90,.78,.39]) {
    const upholstery = [.13,.47,.64];
    for (const x of [-.625,.625]) {
      shell(g,octagon(x,-.10,0,.37,2.60,.16),octagon(x,.31,0,.48,3.12,.21),hull,2);
      g.box(x,.31,0,.33,.085,2.18,trim,2);
    }
    g.box(0,.32,.09,1.30,.135,1.83,deck,7);
    g.box(0,.47,.34,1.10,.104,.43,upholstery,7);
    g.box(0,.56,.56,1.10,.29,.126,upholstery,7);
    for (const x of [-.29,.29]) g.box(x,.445,-.46,.218,.07,.27,C.dark,7);
    g.beam([0,.46,-.46],[0,.77,-.52],.029,C.dark,2,6);
  }

  function rentalCatamaran(g, blue) {
    const bluePaint = [.13,.43,.70], ivory = [.87,.90,.87], steel = [.56,.60,.61];
    catamaran(g,blue ? bluePaint : ivory,ivory,[.81,.84,.83]);
    for (const x of [-.68,.68]) {
      g.beam([x,.43,.76],[x,1.65,.68],.025,steel,2,5);
      g.beam([x,.42,-.86],[x,1.65,-.78],.024,steel,2,5);
      g.beam([x,1.65,.74],[x,1.65,-.83],.022,steel,2,5);
    }
    g.box(0,1.64,-.04,1.58,.047,1.62,blue ? [.73,.85,.87] : bluePaint,7);
    for (let i = 0; i < 10; i++) {
      const a=i*Math.PI/5,b=(i+1)*Math.PI/5;
      g.beam([.126*Math.cos(a),.78+.126*Math.sin(a),-.52],
        [.126*Math.cos(b),.78+.126*Math.sin(b),-.52],.012,C.dark,2,4);
    }
  }

  function hotDog(g) {
    const bottom = octagon(0, -.025, 0, .098, .215, .028);
    shell(g, bottom, octagon(0, .034, 0, .12, .241, .035), C.bun);
    shell(g, octagon(0, .03, 0, .058, .223, .024), octagon(0, .064, 0, .069, .239, .03), C.sausage);
    for (let i = 0; i < 6; i++) g.beam([-.021, .065, -.099 + i * .037], [.021, .067, -.077 + i * .037], .006, C.yellow, 7, 4);
  }

  function orderBox(g) {
    g.box(0, -.018, 0, .22, .145, .17, [.69,.48,.29], 7);
    g.box(0, .112, 0, .23, .025, .18, [.77,.57,.36], 7);
    g.box(0, .137, 0, .048, .004, .179, C.white, 7);
  }

  const rodTip = [.15, 2.16, -2.32];
  function rod(g) {
    const grip = [.28, .93, -.36], mid = [.21, 1.73, -1.37];
    g.beam([.30, .85, -.18], grip, .029, C.timber, 7, 8);
    g.beam(grip, mid, .016, C.dark, 2, 6);
    g.beam(mid, rodTip, .008, C.green, 7, 5);
    g.beam([.23, .94, -.41], [.33, .94, -.41], .054, C.dark, 2, 10);
  }

  function line(g) {
    g.beam([0, 0, 0], [0, 0, 1], .008, [.83, .77, .64], 7, 4);
  }

  function float(g) {
    shell(g, octagon(0, 0, 0, .063, .075, .018), octagon(0, .052, 0, .119, .125, .033), C.white);
    shell(g, octagon(0, .052, 0, .119, .125, .033), octagon(0, .143, 0, .048, .048, .012), C.red, 10);
  }

  function ripple(g) {
    for (const r of [.23, .40, .58]) {
      for (let i = 0; i < 19; i++) {
        if (i % 5 === 0) continue;
        const a = i * Math.PI * 2 / 19, b = (i + 1) * Math.PI * 2 / 19;
        g.beam([Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(b) * r, 0, Math.sin(b) * r], .008, [.51, .82, .85], 7, 4);
      }
    }
  }

  const shoreBench = { x: 233.1, z: -236.4, heading: Outing.dock.heading };
  const bin = { x: 234.1, z: -238.0 };
  const lightLines = [
    [[37.0, 4.75, -314.2], [50.5, 4.38, -321.5]],
    [[50.5, 4.38, -321.5], [60.6, 4.66, -316.8]],
    [[60.6, 4.66, -316.8], [63.3, 4.26, -309.7]]
  ];
  const lightPosts = [...new Set(lightLines.flat())];

  function toWorld(pose, [x, y, z]) {
    const p = Outing.local(pose, x, z);
    return [p.x, y, p.z];
  }

  function buildParking(g) {
    const paint = [.78,.78,.68], height = .015;
    for (const bay of [...Outing.parking,Outing.bicycle]) {
      const half = bay.kind === 'bike' ? .42 : .92;
      const front = bay.kind === 'bike' ? -1.03 : -1.36;
      const rear = bay.kind === 'bike' ? .99 : 1.48;
      const stripe = (x0,z0,x1,z1) => g.quad(toWorld(bay,[x0,height,z0]),toWorld(bay,[x1,height,z0]),
        toWorld(bay,[x1,height,z1]),toWorld(bay,[x0,height,z1]),paint,7);
      stripe(-half,front,-half + .07,rear);
      stripe(half - .07,front,half,rear);
      stripe(-half + .07,rear - .07,half - .07,rear);
    }
  }

  function buildShore(g) {
    const d = Outing.dock, half = d.width / 2;
    const height = along => .23 * Math.min(1, along / 2.2);
    const at = (along, across, y) => toWorld(d, [across, y, -along]);
    const count = Math.ceil(d.length / .21);
    for (let i = 0; i < count; i++) {
      const a = i * d.length / count, b = (i + 1) * d.length / count - .007;
      const ya = height(a), yb = height(b), shade = .94 + (i % 7) * .019;
      const color = C.timber.map(x => x * shade);
      g.quad(at(a, -half, ya), at(a, half, ya), at(b, half, yb), at(b, -half, yb), color, 12);
      for (const side of [-1, 1]) g.quad(at(a, side * half, Math.max(0, ya - .10)), at(b, side * half, Math.max(0, yb - .10)),
        at(b, side * half, yb), at(a, side * half, ya), C.strap, 12);
      if (i % 13 === 0 && i > 10) {
        for (const side of [-1, 1]) g.beam(at(a, side * .87, 0), at(a, side * .87, ya - .06), .06, C.dark, 2, 6);
      }
    }
    g.quad(at(d.length, -half, .11), at(d.length, half, .11), at(d.length, half, .23), at(d.length, -half, .23), C.strap, 12);
    for (const side of [-1, 1]) {
      // Edge strips follow the ramp and the level deck.
      const outer = side * half, inner = side * (half - .065);
      const left = Math.min(inner,outer), right = Math.max(inner,outer);
      for (const [a,b] of [[.4,2.2],[2.2,d.length]]) {
        g.quad(at(a,left,height(a)+.002),at(a,right,height(a)+.002),
          at(b,right,height(b)+.002),at(b,left,height(b)+.002),C.strap,12);
      }
      const berth = Outing.berths.find(vessel => vessel.side === side);
      for (const offset of [-1.3,1.3]) {
        const along = berth.along + offset, cross = side * (half - .12);
        g.beam(at(along,cross,.23),at(along,cross,.31),.036,C.dark,2,6);
        g.beam(at(along-.12,cross,.31),at(along+.12,cross,.31),.026,C.dark,2,7);
        g.beam(at(along,side*(half+.045),.045),at(along,side*(half+.045),.17),.092,C.dark,7,9);
      }
      for (let i = 0; i < 11; i++) {
        const along = 12.1 + (i * 7 % 13) * .19, cross = side * (1.63 + i * .29);
        const radius = .075 + (i % 4) * .028;
        const [x,,z] = at(along,cross,0), top = .038 + (i % 3) * .026;
        const shade = .30 + (i % 5) * .022;
        shell(g,octagon(x,.002,z,radius*2,radius*1.6,radius*.28),
          octagon(x+.018,top,z-.009,radius*1.22,radius*.95,radius*.18),[shade,shade+.02,shade-.013]);
      }
      for (let j = 0; j < 68; j++) {
        const along = 16.7 + j % 19 * .30, across = side * (1.69 + (j * 13 % 11) * .14);
        if (Math.abs(along - berth.along) < berth.axle + berth.radius + .38) continue;
        const top = .46 + (j * 59 % 19) * .04, stem = at(along, across + side * .13, top);
        g.beam(at(along + .15, across, .009), stem, .013, j % 3 ? [.38, .40, .22] : [.46, .43, .26], 7, 4);
        if (j % 4 === 0) g.beam(stem, at(along, across + side * .18, top + .14), .032, [.34, .27, .15], 7, 5);
        g.tri(at(along, across, top * .46), at(along + .28, across + side * .14, top * .65),
          at(along + .14, across + side * .08, top * .39), [.43, .49, .25], 16);
      }
    }

    const t = (...p) => toWorld(shoreBench, p);
    g.quad(t(-1.26, .01, -.56), t(-1.26, .01, .57), t(1.26, .01, .57), t(1.26, .01, -.56), [.49, .48, .41], 1);
    for (const side of [-1, 1]) {
      for (const z of [-.22, .25]) g.beam(t(side * .83, .03, z), t(side * .83, .48, z), .029, C.dark, 2, 6);
      g.beam(t(side, .48, -.27), t(side, .78, -.22), .026, C.dark, 2, 6);
      g.beam(t(side, .78, -.22), t(side, .82, .25), .026, C.dark, 2, 6);
      g.beam(t(side, .48, .27), t(side, .86, .32), .027, C.dark, 2, 6);
      g.beam(t(side, .86, .32), t(0, .99, .34), .025, C.dark, 2, 6);
    }
    for (let i = 0; i < 5; i++) {
      const z = -.24 + i * .104;
      g.quad(t(-1.02, .49, z), t(-1.02, .49, z + .083), t(1.02, .49, z + .083), t(1.02, .49, z), C.timber, 12);
    }
    for (const y of [.63, .75, .86]) {
      g.quad(t(-.94, y, .30), t(.94, y, .30), t(.94, y + .071, .31), t(-.94, y + .071, .31), C.timber, 12);
    }
    g.beam([bin.x, .05, bin.z], [bin.x, .63, bin.z], .21, C.green, 2, 12);
    g.beam([bin.x, .63, bin.z], [bin.x, .69, bin.z], .222, C.dark, 2, 12);
  }

  function fishingBuoy(g) {
    g.beam([0,-.055,0],[0,.13,0],.33,C.red,7,16);
    g.beam([0,.13,0],[0,.29,0],.25,C.white,7,14);
    g.beam([0,.29,0],[0,.46,0],.17,C.red,7,12);
    g.beam([0,.45,0],[0,.90,0],.035,C.dark,2,8);
    g.beam([0,.84,0],[0,.98,0],.079,C.yellow,7,10);
  }

  function buildLights(g) {
    for (const [x, y, z] of lightPosts) g.beam([x, 0, z], [x, y + .14, z], .042, C.dark, 2, 7);
    for (const [a, b] of lightLines) {
      const at = t => a.map((v, i) => v + (b[i] - v) * t - (i === 1 ? 2.53 * t * (1 - t) : 0));
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / .58);
      for (let i = 0; i < n; i++) {
        const p = at(i / n);
        g.beam(p, at((i + 1) / n), .014, C.dark, 2, 4);
        if (i % 2 === 0) {
          g.beam(p, [p[0], p[1] - .13, p[2]], .015, C.dark, 2, 4);
          g.beam([p[0], p[1] - .12, p[2]], [p[0], p[1] - .205, p[2]], .039, [.96, .80, .46], 10, 7);
        }
      }
    }
  }

  function staticBlocked(x, z, radius) {
    if (lightPosts.some(([px, , pz]) => Math.hypot(px - x, pz - z) < .06 + radius)) return true;
    const dx = x - shoreBench.x, dz = z - shoreBench.z;
    const c = Math.cos(shoreBench.heading), s = Math.sin(shoreBench.heading);
    return Math.abs(dx * c + dz * s) < 1.05 + radius && Math.abs(dx * s - dz * c) < .39 + radius
      || Math.hypot(bin.x - x, bin.z - z) < .23 + radius;
  }

  function entries() {
    const bays = [...Outing.parking,Outing.bicycle];
    const centerX = bays.reduce((sum,bay) => sum + bay.x,0) / bays.length;
    const centerZ = bays.reduce((sum,bay) => sum + bay.z,0) / bays.length;
    return [
      { id: 'shore-dock', kind: 'outingShore', cx: 234, cz: -245.5 },
      { id: 'alleylights', kind: 'outingLights', cx: 49.5, cz: -317 },
      { id: 'outing-parking', kind: 'outingParking', cx:centerX, cz:centerZ }
    ];
  }

  function mushroomPatch(g) {
    for (const [x,z,size] of [[.04,-.03,1],[-.25,.03,.69],[.23,.2,.54]]) {
      const ring = (y,w,d) => octagon(x,y*size,z,w*size,d*size,d*size*.27);
      shell(g,ring(.015,.10,.10),ring(.30,.072,.073),[.91,.80,.59]);
      loft(g,[ring(.245,.14,.125),ring(.29,.32,.29),ring(.373,.27,.242),ring(.42,.139,.13)],[.83,.30,.082]);
    }
  }

  function mushroomBasket(g) {
    g.box(0,.22,0,.59,.44,.49,C.timber,20);
    const ring = (y,w,d) => octagon(0,y,0,w,d,.08);
    shell(g,ring(.43,.43,.36),ring(.67,.62,.48),[.67,.42,.19],20);
    shell(g,ring(.626,.625,.482),ring(.674,.632,.488),[.89,.59,.28],20);
    g.box(0,.68,0,.49,.03,.34,[.43,.25,.12],20);
    g.box(.08,.705,-.025,.19,.025,.29,[.91,.80,.57],7);
    for (const side of [-1,1]) {
      g.beam([side*.25,.65,0],[side*.19,.84,0],.031,[.84,.56,.28],6,20);
      g.beam([side*.19,.84,0],[0,.91,0],.031,[.84,.56,.28],6,20);
    }
  }

  function raceSign(g) {
    g.box(0,.60,0,.10,1.20,.10,C.dark,7);
    g.box(0,1.12,0,.66,.42,.09,[.33,.88,.62],7);
    for (let row=0; row<2; row++) for (let col=0; col<4; col++) {
      g.box((col-1.5)*.135,1.12+(row-.5)*.136,0,.135,.136,.101,(col+row)%2 ? C.dark : C.white,7);
    }
  }

  function raceGate(g, finish = false) {
    const edge = Challenges.gateHalfWidth;
    const bright = finish ? C.white : [.24,.92,.60];
    for (const side of [-1,1]) {
      const x = edge * side;
      g.box(x,.07,0,.34,.14,.31,C.dark,7);
      g.box(x,.79,0,.15,1.49,.17,bright,7);
      g.box(x,.49,0,.159,.16,.178,C.dark,7);
      g.box(x,1.03,0,.159,.16,.178,C.dark,7);
      g.box(x,1.43,0,.24,.23,.22,bright,7);
    }
    const width = edge * 2 / 12;
    for (let col=0; col<12; col++) {
      g.box((col-5.5)*width,.045,0,width,.049,.25,col%2 ? C.dark : bright,7);
    }
  }

  function photoStation(g) {
    g.box(0,.50,0,.091,1,.101,C.timber,20);
    g.box(0,.99,0,.58,.42,.079,[.27,.41,.38],7);
    g.box(0,.97,0,.39,.237,.107,C.dark,7);
    g.box(-.09,1.106,0,.12,.055,.105,C.dark,7);
    g.beam([0,.97,-.062],[0,.97,.062],.091,C.white,7,12);
    g.beam([0,.97,-.071],[0,.97,.071],.069,[.22,.48,.50],7,12);
  }

  const visitorStyles = [
    { coat: [.62, .23, .25], trim: [.44, .16, .18], hair: [.22, .15, .11], skin: [.77, .55, .41], slim: false, head: 'short', accent: 'hoodie' },
    { coat: [.28, .47, .35], trim: [.20, .34, .26], hair: [.48, .31, .19], skin: [.80, .59, .45], slim: true,  head: 'bob',   accent: 'scarf' },
    { coat: [.66, .50, .21], trim: [.48, .36, .16], hair: [.56, .45, .27], skin: [.75, .53, .38], slim: false, head: 'cap',   accent: 'zip' },
    { coat: [.34, .36, .55], trim: [.24, .26, .41], hair: [.16, .13, .13], skin: [.79, .57, .43], slim: true,  head: 'bun',   accent: 'scarf' },
    { coat: [.17, .46, .49], trim: [.12, .33, .36], hair: [.29, .22, .16], skin: [.74, .51, .37], slim: false, head: 'beanie', accent: 'zip' },
  ];
  const coats = visitorStyles.map(s => s.coat);

  function streetVisitor(g, styleOrCoat, infected = false) {
    const st = Array.isArray(styleOrCoat)
      ? { coat: styleOrCoat, trim: [.24, .21, .27], hair: [.32, .27, .39], skin: [.55, .63, .50], slim: false, head: 'short', accent: 'zip' }
      : styleOrCoat;
    const coat = st.coat, trim = infected ? [.24, .21, .27] : st.trim;
    const skin = infected ? [.55, .63, .50] : st.skin;
    const hair = infected ? [.32, .27, .39] : st.hair;
    const wScale = st.slim && !infected ? .91 : 1.0;

    // Pelvis / waistband seamlessly matching animated legs
    shell(g, octagon(0, 0, 0, .35 * wScale, .24, .04), octagon(0, .16, 0, .36 * wScale, .245, .05), C.jeans, 20);

    // Tapered soft-shouldered coat / jacket torso
    loft(g, [
      octagon(0, .12, 0, .355 * wScale, .25, .048),
      octagon(0, .19, -.002, .360 * wScale, .26, .055),
      octagon(0, .41, -.007, .425 * wScale, .28, .062),
      octagon(0, .475, -.004, .420 * wScale, .26, .068),
      octagon(0, .53, .004, .245, .215, .050)
    ], coat, 20);
    shell(g, octagon(0, .122, 0, .358 * wScale, .252, .046), octagon(0, .152, 0, .362 * wScale, .258, .048), trim, 20);

    // Collar, scarf or hoodie detail
    if (!infected && st.accent === 'scarf') {
      const scarf = st.head === 'bob' ? [.86, .81, .70] : [.82, .77, .69];
      loft(g, [
        octagon(0, .495, .002, .245, .240, .055),
        octagon(0, .565, .004, .225, .222, .052),
        octagon(0, .595, .004, .185, .188, .042)
      ], scarf, 20);
      g.box(.045, .365, -.136, .068, .17, .024, scarf, 20);
    } else if (!infected && st.accent === 'hoodie') {
      const hood = [.78, .77, .72];
      shell(g, octagon(0, .50, .008, .215, .220, .048), octagon(0, .562, .012, .195, .200, .044), hood, 20);
      loft(g, [octagon(0, .43, .145, .175, .075, .028), octagon(0, .52, .135, .195, .090, .032),
        octagon(0, .56, .110, .155, .070, .026)], trim, 20);
      g.beam([0, .15, -.130], [0, .49, -.143], .008, trim, 20, 4);
    } else {
      shell(g, octagon(0, .505, .006, .208, .212, .045), octagon(0, .562, .006, .188, .188, .040), trim, 20);
      g.beam([0, .15, -.130], [0, .52, -.135], .008, trim, 20, 4);
    }

    // Small crossbody bag on variant 1 for variety
    if (!infected && st.head === 'bob') {
      const bag = [.34, .22, .15];
      g.beam([-.13, .51, -.11], [.16, .18, -.13], .012, bag, 20, 4);
      g.beam([-.13, .51, .11], [.16, .18, .12], .012, bag, 20, 4);
      loft(g, [octagon(.185, .10, .01, .068, .165, .018), octagon(.195, .23, .01, .062, .158, .018)], bag, 20);
    }

    // Outstretched arms only for infected (regular visitors use animated instanced arms)
    if (infected) {
      for (const side of [-1, 1]) {
        const x = side * .225;
        const lift = side === 1 ? .066 : 0, reach = side === 1 ? -.42 : -.36;
        g.beam([x, .415, -.02], [x + side * .035, .275 + lift, reach + .065], .062, coat, 20, 7);
        g.beam([x + side * .035, .275 + lift, reach + .085], [x + side * .035, .275 + lift, reach + .035], .060, trim, 20, 7);
        loft(g, [octagon(x + side * .038, .22 + lift, reach - .01, .078, .115, .024),
          octagon(x + side * .038, .29 + lift, reach - .01, .082, .120, .024)], skin);
      }
    }

    // Neck & anatomical sculpted head (matching player proportions)
    shell(g, octagon(0, .555, .002, .108, .115, .027), octagon(0, .635, -.008, .130, .136, .030), skin);
    loft(g, [
      octagon(0, .616, -.014, .132, .146, .034),
      octagon(0, .652, -.019, .186, .172, .038),
      octagon(0, .740, -.010, .214, .210, .044),
      octagon(0, .804, .001, .210, .202, .052),
      octagon(0, .836, .006, .182, .178, .048)
    ], skin);

    // Nose, ears, eyes, eyebrows & mouth
    const noseLit = skin.map(v => Math.min(1, v * 1.05)), noseSide = skin.map(v => v * .90);
    g.tri([0, .756, -.113], [-.019, .705, -.108], [0, .705, -.140], noseLit, 7);
    g.tri([0, .756, -.113], [0, .705, -.140], [.019, .705, -.108], noseSide, 7);
    g.tri([0, .705, -.140], [-.019, .705, -.108], [.017, .697, -.107], skin, 7);
    if (!infected) {
      g.beam([-.022, .671, -.113], [.022, .674, -.113], .004, [.48, .31, .27], 7, 4);
    } else {
      g.box(0, .660, -.112, .078, .024, .012, [.28, .33, .25], 7);
    }
    for (const side of [-1, 1]) {
      shell(g, octagon(side * .102, .692, -.012, .028, .046, .009), octagon(side * .109, .738, -.011, .034, .035, .009), skin);
      g.box(side * .047, .739, -.116, .023, .011, .006, infected ? [.78, 1, .63] : C.dark, 7);
      g.beam([side * .031, .758, -.114], [side * .067, .761, -.111], .005, hair, 7, 4);
    }

    // Distinct hairstyles & headwear per visitor variant
    const hairline = [.796, .800, .760, .715, .700, .700, .715, .762];
    const edge = octagon(0, .768, .008, .224, .222, .044).map(([x, , z], i) => [x, hairline[i], z]);
    if (st.head === 'bob' && !infected) {
      loft(g, [edge, octagon(0, .820, .008, .238, .232, .050), octagon(0, .866, .012, .178, .178, .050)], hair);
      // Side & back bob drapes
      loft(g, [octagon(0, .615, .045, .248, .170, .046), octagon(0, .745, .025, .246, .205, .048)], hair);
    } else if (st.head === 'bun' && !infected) {
      loft(g, [edge, octagon(0, .818, .008, .232, .226, .048), octagon(0, .864, .012, .172, .172, .050)], hair);
      loft(g, [octagon(0, .735, .135, .090, .085, .026), octagon(0, .775, .155, .112, .105, .032),
        octagon(0, .815, .140, .078, .075, .024)], hair);
    } else if (st.head === 'cap' && !infected) {
      const cap = [.16, .20, .26];
      loft(g, [edge, octagon(0, .808, .008, .228, .222, .046)], hair);
      loft(g, [octagon(0, .785, .002, .236, .234, .048), octagon(0, .850, .006, .218, .218, .052),
        octagon(0, .886, .010, .148, .148, .044)], cap, 20);
      loft(g, [octagon(0, .782, -.125, .185, .110, .042), octagon(0, .796, -.120, .195, .105, .042)], cap, 20);
    } else if (st.head === 'beanie' && !infected) {
      const beanie = [.25, .31, .35], cuffCol = [.20, .25, .29];
      loft(g, [edge, octagon(0, .795, .008, .226, .220, .046)], hair);
      shell(g, octagon(0, .776, .005, .240, .238, .050), octagon(0, .820, .008, .242, .240, .052), cuffCol, 20);
      loft(g, [octagon(0, .818, .008, .232, .230, .052), octagon(0, .876, .014, .198, .198, .054),
        octagon(0, .912, .018, .115, .115, .036)], beanie, 20);
    } else {
      loft(g, [edge, octagon(0, .820, .008, .236, .228, .050), octagon(0, .866, .012, .176, .176, .050)], hair);
    }

    if (infected) {
      g.tri([-.095, .698, -.106], [-.064, .636, -.112], [-.098, .615, -.104], [.43, .48, .38], 7);
      g.quad([-.11, .411, -.135], [-.019, .35, -.136], [.007, .326, -.136], [-.092, .356, -.135], [.24, .20, .26], 7);
      g.quad([.152, .25, -.132], [.108, .232, -.132], [.126, .191, -.132], [.165, .217, -.132], [.44, .33, .47], 7);
    }
  }

  function infectedDog(g) {
    const gray=[.39,.34,.47], dark=[.30,.30,.34];
    g.box(0,.37,.021,.33,.35,.66,gray,7);
    g.box(0,.49,-.354,.26,.28,.27,gray,7);
    g.box(0,.40,-.53,.185,.148,.19,dark,7);
    for (const side of [-1,1]) {
      g.box(side*.081,.53,-.477,.041,.034,.018,[.75,.98,.56],7);
      g.box(side*.11,.65,-.296,.079,.19,.067,dark,7);
      for (const z of [-.227,.252]) g.box(side*.12,.16,z,.086,.31,.094,gray,7);
    }
    g.beam([0,.47,.29],[0,.63,.64],.040,dark,7,5);
  }

  function infectedBird(g) {
    const dark=[.37,.31,.51];
    shell(g,octagon(0,-.061,0,.165,.42,.045),octagon(0,.103,0,.21,.38,.048),dark);
    g.box(0,.12,-.19,.143,.166,.163,dark,7);
    g.box(0,.10,-.306,.055,.052,.105,[.59,.53,.36],7);
    for (const side of [-1,1]) g.box(side*.046,.154,-.272,.029,.024,.012,[.79,1,.58],7);
  }

  function infectedWing(g) {
    g.tri([0,.005,-.12],[.55,-.026,.066],[.29,-.024,.224],[.46,.34,.62],7);
    g.tri([0,.005,-.12],[.29,-.024,.224],[.03,.004,.17],[.38,.29,.53],7);
    g.tri([.30,-.024,.025],[.55,-.026,.066],[.54,-.028,.138],[.27,.24,.38],7);
  }

  function ridePod(g) {
    const frame = [.24,.32,.33], seat = [.74,.36,.19];
    shell(g,octagon(0,.02,0,.87,1.27,.14),octagon(0,.32,0,1.08,1.36,.15),frame);
    g.box(0,.42,.23,.77,.16,.56,seat,7);
    g.box(0,.68,.512,.86,.42,.154,seat,7);
    for(const side of [-1,1]) {
      g.box(side*.455,.49,0,.135,.21,.89,frame,7);
      g.box(side*.30,.26,-.634,.19,.10,.04,C.white,7);
    }
  }

  function cafeCup(g) {
    shell(g,octagon(0,.025,0,.108,.105,.031),octagon(0,.171,0,.136,.13,.032),[.86,.83,.68]);
    g.beam([0,.172,0],[0,.192,0],.074,[.45,.25,.13],7,8);
  }

  function cafeBun(g) {
    shell(g,octagon(0,0,0,.174,.16,.041),octagon(0,.104,0,.201,.181,.065),C.bun);
    shell(g,octagon(0,.104,0,.201,.181,.065),octagon(0,.139,0,.115,.104,.038),[.89,.65,.33]);
  }

  function cafeMeal(g) {
    g.box(0,.027,0,.21,.08,.18,[.78,.78,.59],7);
    g.box(0,.082,0,.186,.037,.16,[.70,.49,.26],7);
    g.box(.044,.112,-.035,.064,.039,.066,[.34,.61,.23],7);
  }

  const gunmetal=[.27,.30,.34], brightSteel=[.60,.64,.67], grip=[.13,.15,.18];
  const glove=[.30,.32,.30], sleeve=[.18,.24,.29], wood=[.47,.31,.17];

  function gearHand(g,x,y,z,hand) {
    g.beam([x+.10*hand,y-.20,z+.46],[x,y-.034,z+.032],.060,sleeve,7,7);
    g.box(x,y-.061,z,.103,.112,.118,glove,7);
    g.beam([x-hand*.036,y+.01,z+.023],[x-hand*.059,y+.025,z-.074],.025,[.39,.39,.33],7,6);
    for (let i=0;i<3;i++) g.box(x+hand*.017,y-.048+i*.028,z-.058,.086,.021,.060,glove,7);
  }

  function combatPistol(g) {
    g.box(0,.016,-.128,.119,.064,.52,grip,7);
    g.box(0,.076,-.162,.109,.089,.52,gunmetal,7);
    g.box(0,.159,-.168,.079,.014,.47,[.38,.42,.45],7);
    g.box(0,-.163,.049,.092,.180,.147,grip,7);
    g.box(0,-.171,.066,.105,.025,.16,[.21,.22,.25],7);
    g.box(0,-.042,-.143,.075,.028,.168,gunmetal,7);
    g.box(0,-.019,-.215,.073,.051,.034,gunmetal,7);
    g.beam([0,.116,-.41],[0,.116,-.444],.039,brightSteel,7,12);
    g.box(0,.091,-.447,.050,.052,.012,[.053,.06,.071],7);
    g.box(0,.169,-.367,.034,.026,.044,grip,7);
    for (const side of [-1,1]) {
      g.box(side*.032,.17,.044,.020,.029,.046,grip,7);
      g.box(side*.055,.140,-.025,.008,.019,.121,[.16,.18,.21],7);
      for(let i=0;i<5;i++)g.box(side*.056,.080,.073-i*.021,.007,.060,.008,[.18,.20,.24],7);
    }
    gearHand(g,.017,-.057,.050,1);
    gearHand(g,-.064,-.079,-.015,-1);
  }

  function combatShotgun(g) {
    g.box(0,-.065,-.08,.155,.155,.31,gunmetal,7);
    g.box(0,-.089,.268,.145,.158,.37,wood,7);
    g.box(0,-.096,.455,.151,.164,.044,grip,7);
    g.box(0,-.08,-.457,.172,.120,.35,wood,7);
    for(let i=0;i<7;i++)g.box(0,-.055,-.306-i*.043,.178,.076,.010,[.32,.21,.12],7);
    g.beam([0,-.028,-.24],[0,-.028,-.78],.048,gunmetal,7,10);
    g.beam([0,.078,-.23],[0,.078,-.938],.057,[.32,.35,.37],7,12);
    g.beam([0,.078,-.901],[0,.078,-.949],.061,gunmetal,7,12);
    g.box(0,.041,-.951,.075,.075,.012,[.057,.061,.068],7);
    g.box(0,.102,-.625,.033,.032,.634,gunmetal,7);
    g.box(0,.133,-.901,.027,.020,.041,[.84,.72,.51],7);
    g.box(0,-.112,-.075,.081,.028,.147,gunmetal,7);
    g.box(0,-.101,-.146,.078,.079,.031,gunmetal,7);
    gearHand(g,.018,-.081,.113,1);
    gearHand(g,-.077,-.068,-.440,-1);
  }

  function combatAxe(g) {
    g.beam([.039,-.26,.14],[-.029,.510,-.295],.049,wood,7,8);
    g.beam([.042,-.23,.12],[.028,-.017,.00],.055,grip,7,8);
    g.box(-.025,.40,-.265,.137,.149,.117,gunmetal,7);
    const outline=[[.01,.438,-.29],[-.196,.365,-.349],[-.245,.546,-.431],[-.103,.578,-.314],[.033,.537,-.285]];
    for(const side of [-1,1]) {
      const face=outline.map(p=>[p[0],p[1],p[2]+side*.044]);
      for(let i=1;i<face.length-1;i++)g.tri(face[0],face[i],face[i+1],gunmetal,7);
    }
    outline.forEach((a,i)=>{
      const b=outline[(i+1)%outline.length];
      g.quad([a[0],a[1],a[2]-.044],[b[0],b[1],b[2]-.044],[b[0],b[1],b[2]+.044],[a[0],a[1],a[2]+.044],i===1?brightSteel:gunmetal,7);
    });
    g.beam([-.197,.373,-.355],[-.243,.546,-.425],.015,brightSteel,7,5);
    gearHand(g,.034,-.084,.038,1);
  }

  function combatFlash(g) {
    for (const axis of [0,1]) {
      const edge=axis===0?[.17,0,0]:[0,.135,0];
      const tip=[0,0,-.34],back=[0,0,.08],p=edge,q=edge.map(v=>-v);
      g.tri(p,tip,q,[1,.55,.19],7);
      g.tri(q,back,p,[1,.72,.32],7);
      g.tri(edge.map(v=>v*.43),[0,0,-.237],edge.map(v=>-v*.43),[1,1,.79],7);
    }
  }

  function combatChip(g) {
    g.tri([-.028,-.021,0],[.035,-.013,0],[.009,.063,.006],[.95,.71,.46],7);
    g.tri([0,-.025,-.030],[.005,.052,0],[0,-.020,.031],[.70,.56,.46],7);
  }

  function models(Geometry, wheel) {
    const shapes = {body,arm,leg,seatedLegs,bicycle,cyclingLeg,rowboat,catamaran,
      catamaranBlue:g=>rentalCatamaran(g,true),catamaranWhite:g=>rentalCatamaran(g,false),fishingBuoy,hotDog,orderBox,rod,line,float,ripple,
      mushroomPatch,mushroomBasket,raceSign,raceGate,raceFinish:g=>raceGate(g,true),photoStation,
      ridePod,cafeCup,cafeBun,cafeMeal,infectedDog,infectedBird,infectedWing,
      combatPistol,combatShotgun,combatAxe,combatFlash,combatChip,
      infectedVisitor:g=>streetVisitor(g,[.35,.27,.42],true),
      guardBody:g=>body(g,true),guardArm:g=>arm(g,true)};
    visitorStyles.forEach((style, i) => {
      shapes['visitor' + i] = g => streetVisitor(g, style);
      shapes['visitorArm' + i] = g => armColored(g, style.coat, style.trim, style.skin);
    });
    for (const [name,colors] of Object.entries(carColors)) {
      shapes[name] = g => car(g,colors);
      shapes[name+'Parked'] = g => parkedCar(g,colors,wheel);
    }
    return Object.fromEntries(Object.entries(shapes)
      .map(([name, shape]) => {
        const mesh = new Geometry();
        shape(mesh);
        return [name, { data: new Float32Array(mesh.data), n: mesh.data.length / 10, center: [0, 1, 0], radius: 3 }];
      }));
  }

  const api = { models, rodTip, entries, staticBlocked, buildShore, buildLights, buildHorizon: OppositeBank.build, buildParking };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkOutingMeshes = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-island.js ===
// Trail centerlines follow the archived OSM ways named in docs/references/island-trails.md.
// Local furniture, surface widths and vegetation use the recorded panorama viewpoints.
(function (root) {
'use strict';

const EAST = 1, FOREST = 2, WEST = 3, VERGE = 4, COBBLE = 5, ASPHALT_EDGE = 6, TILE_EDGE = 7;
const eastTrail = [[270.60,-100.80],[275.59,-86.96],[286.82,-32.71],[281.95,82.06],[277.57,172.56],
  [265.19,353.33],[243.21,451.28],[198.56,541.21],[196.74,544.55],[194.39,546.44],
  [189.42,547.75],[174.35,548.05],[142.83,548.17],[135.39,548.32]];
const westTrail = [[-263.87,-294.48],[-361.17,-256.75],[-369.11,-251.38],[-374.57,-244.64],
  [-374.02,-235.54],[-338.67,-206.73],[-309.48,-183.79],[-282.43,-163.90],[-256.43,-143.03],
  [-240.45,-123.58],[-218.78,-71.69],[-194.85,-20.77],[-162.53,20.65],[-126.09,57.85],
  [-108.23,77.61],[-91.65,98.72],[-60,148.75],[-52.45,174.31],[-49.40,197.50],
  [-47.36,204.79],[-36.52,206.04],[55.83,196.14],[116.51,189.64]];
const forestTrail = [[82.12,-81.27],[83.81,-72.55],[94.61,18.24],[116.51,189.64],
  [120.72,299.76],[128.69,438.42],[130.51,505.50],[123.49,514.29],[103.85,520.92],[92.39,517.07],
  [82.47,511.30],[74.58,499.29],[54.10,471.90],[51.03,467.79],[41.53,457.62],[18.88,445.98],
  [7.15,440.18],[-12.09,429.35],[-26.85,420.97],[-49.87,406.50],[-58.35,397.40],
  [-60.36,384.52],[-56.17,375.67],[-45.44,361.45],[-44.97,350.56],[-45.23,329.23]];
const kurenApproach = [[42.78,381.78],[11.92,409.94],[8.12,412.76],[2.33,409.00],[-12.09,429.35]];
const routes = [
  { points: eastTrail, width: 2.42, material: EAST, trim: 4.1, oldSurfaces: [2,11] },
  { points: westTrail, width: 4, material: WEST, trim: 3.7, oldSurfaces: [3] },
  { points: forestTrail, width: 5.8, material: FOREST },
  { points: kurenApproach, width: 3.2, material: COBBLE }
];

const tours = Object.freeze({
  'east-bank': [285.87,-15.60,5.65],
  erik: [-117.62,67.15,5.55],
  forest: [116.04,189.0,6.09],
  south: [168.05,548.07,4.71],
  kuren: [7.49,406.89,.414]
});

function distanceToSegment(x, z, [ax,az], [bx,bz]) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax)*dx + (z - az)*dz) / (dx*dx + dz*dz)));
  return Math.hypot(x - ax - t*dx, z - az - t*dz);
}

function cellAt(cats, park, x, z) {
  const col = Math.floor((x - park.x0) / park.mpp);
  const row = Math.floor((z - park.z0) / park.mpp);
  return col >= 0 && col < park.w && row >= 0 && row < park.h ? cats[row*park.w + col] & 31 : 4;
}

function trailBounds(park, a, b, radius) {
  return {
    minCol: Math.max(0, Math.floor((Math.min(a[0], b[0]) - radius - park.x0) / park.mpp)),
    maxCol: Math.min(park.w - 1, Math.floor((Math.max(a[0], b[0]) + radius - park.x0) / park.mpp)),
    minRow: Math.max(0, Math.floor((Math.min(a[1], b[1]) - radius - park.z0) / park.mpp)),
    maxRow: Math.min(park.h - 1, Math.floor((Math.max(a[1], b[1]) + radius - park.z0) / park.mpp))
  };
}

function paved(cat) { return cat === 2 || cat === 3 || cat === 9 || cat === 11; }
function verge(cat) { return cat === 1 || cat === 8; }
function encodeDistance(meters) { return Math.max(1, Math.min(255, Math.round((1 + meters) * 127.5))); }

function pavementMap(cats, park) {
  const pw = park.w, ph = park.h, len = cats.length;
  const pixels = new Uint8Array(len);
  let left = pw, right = -1, top = ph, bottom = -1;
  for (let row = 0, index = 0; row < ph; row++) {
    for (let col = 0; col < pw; col++, index++) {
      const value = cats[index], cat = value & 31;
      pixels[index] = cat;
      if (!(value & 64)) continue;
      if (cat === 1 || cat === 2 || cat === 3 || cat === 8 || cat === 9 || cat === 11) {
        if (col < left) left = col;
        if (col > right) right = col;
        if (row < top) top = row;
        bottom = row;
      }
    }
  }
  if (right < 0) return {pixels,data:new Uint8Array(1),w:1,h:1,x0:park.x0,z0:park.z0};
  const w = right-left+1, h = bottom-top+1;
  const data = new Uint8Array(w*h);

  // The centerlines define the continuous edge. The category map still drives collisions.
  for (const {points,width,material,trim,oldSurfaces} of routes) {
    const half = width/2, range = trim ?? half+1;
    for (let i = 1; i < points.length; i++) {
      const a = points[i-1], b = points[i];
      const {minCol,maxCol,minRow,maxRow} = trailBounds(park,a,b,range);
      for (let row = Math.max(top,minRow); row <= Math.min(bottom,maxRow); row++) {
        const z = park.z0+(row+.5)*park.mpp;
        for (let col = Math.max(left,minCol); col <= Math.min(right,maxCol); col++) {
          const index = row*park.w+col, cat = pixels[index] & 31;
          if (!(cats[index] & 64) || !(verge(cat) || paved(cat))) continue;
          const x = park.x0+(col+.5)*park.mpp;
          const distance = distanceToSegment(x,z,a,b), field = (row-top)*w+col-left;
          if (distance <= half+1) {
            const value = encodeDistance(half-distance);
            if (value <= data[field]) continue;
            data[field] = value;
            pixels[index] = cat | material << 5;
          } else if (oldSurfaces?.includes(cat) && distance <= range && !(pixels[index] >> 5)) {
            pixels[index] = cat | VERGE << 5;
          }
        }
      }
    }
  }

  // Cache the ordinary verge transition once. Paved junctions have no curb across their mouth.
  const inside = encodeDistance(park.mpp/2), outside = encodeDistance(-park.mpp/2);
  for (let row = Math.max(1,top); row <= Math.min(park.h-2,bottom); row++) {
    for (let col = Math.max(1,left); col <= Math.min(park.w-2,right); col++) {
      const index = row*park.w+col, field = (row-top)*w+col-left;
      const cat = pixels[index] & 31;
      if (!(cats[index] & 64) || pixels[index] >> 5 || !(paved(cat) || verge(cat))) continue;
      const a = pixels[index-1] & 31, b = pixels[index+1] & 31;
      const c = pixels[index-park.w] & 31, d = pixels[index+park.w] & 31;
      if (paved(cat)) {
        const edge = verge(a) || verge(b) || verge(c) || verge(d);
        data[field] = edge ? inside : 255;
        if (edge) pixels[index] |= (cat===3 || cat===9 ? ASPHALT_EDGE : TILE_EDGE) << 5;
      } else {
        const adjacent = paved(a) ? a : paved(b) ? b : paved(c) ? c : paved(d) ? d : 0;
        if (!adjacent) continue;
        data[field] = outside;
        pixels[index] |= (adjacent===3 || adjacent===9 ? ASPHALT_EDGE : TILE_EDGE) << 5;
      }
    }
  }
  return {pixels,data,w,h,x0:park.x0+left*park.mpp,z0:park.z0+top*park.mpp};
}

function frame(x, z, heading) {
  const dx = Math.sin(heading), dz = -Math.cos(heading);
  return {
    at: (u,y,v) => [x - dz*u + dx*v,y,z + dx*u + dz*v],
    across: (a,b) => (a - x)*(-dz) + (b - z)*dx,
    along: (a,b) => (a - x)*dx + (b - z)*dz
  };
}

function onSegment(a, b, t, side = 0) {
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
  return [a[0] + t*dx - side*dz/length,a[1] + t*dz + side*dx/length];
}

const planters = [[113.84,185.66],[115.82,185.39],[117.80,185.12]];
const planterBaseRadius = .49;
const eastPoles = [[283.81,-53.4],[289.04,-28.3],[288.18,2.6],[286.73,36.6],[285.4,69.5]];
const westFence = [[-150.8,22.95],[-119.05,56.67],[-92.3,92.45]];
const westPoles = [[-136.27,52.03],[-117.25,72.4]];
const cabinetAt = [164.22,550.68];
const tipPoles = [[160.55,551.40],[159.94,552.60]];
const benches = [[110.72,158.32,.11],[117.95,139.85,3.03]];
const benchPosts = [-.65,.65], benchFeet = [-.21,.20];
const gateAt = [8.48,404.64];
const gateFrame = frame(...gateAt,.414);
const planetFence = [[43.27,11.29],[41.35,16.37]];
const binAt = [-124.25,64.3];
const forestBinAt = [120.86,174.12];

const fieldGrass = [[.36,.45,.19],[.44,.50,.25],[.48,.49,.24],[.31,.40,.16]];
const reedColors = [[.56,.45,.28],[.63,.54,.35],[.71,.61,.40],[.42,.43,.25]];
const leafColors = [[.20,.31,.13],[.29,.39,.16],[.34,.42,.19],[.16,.26,.11]];
const concrete = [.59,.58,.54], chalk = [.92,.91,.84], iron = [.105,.115,.113];

function noise(n) {
  const q = Math.sin(n*91.71 + 14.35)*43758.5453123;
  return q - Math.floor(q);
}

function ring(g, x, z, low, high, r0, r1, color, mat, sides = 12) {
  for (let i = 0; i < sides; i++) {
    const a = i*Math.PI*2/sides, b = (i + 1)*Math.PI*2/sides;
    const at = (q, y, r) => [x + Math.cos(q)*r,y,z + Math.sin(q)*r];
    g.quad(at(b,low,r0),at(a,low,r0),at(a,high,r1),at(b,high,r1),color,mat);
    g.tri([x,high,z],at(b,high,r1),at(a,high,r1),color,mat);
  }
}

function foliageBall(g, x, y, z, r, height, seed) {
  const at = (row, i) => {
    const q = i*Math.PI/4, t = row*Math.PI/4 - Math.PI/2;
    const ruffle = .78 + .42*noise(seed + row*8 + i%8);
    return [x + r*ruffle*Math.cos(q)*Math.cos(t),y + height*Math.sin(t),
      z + r*ruffle*Math.sin(q)*Math.cos(t)];
  };
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 8; i++) {
      g.quad(at(row,i+1),at(row,i),at(row+1,i),at(row+1,i+1),
        leafColors[Math.floor(noise(seed - i - row*3)*4)],16);
    }
  }
}

function shrub(g, x, z, base, height, radius, seed) {
  for (let i = 0; i < 21; i++) {
    const t = i/21, angle = i*2.4 + seed, width = radius*(.97 - .78*t);
    const reach = width*(.36 + .46*noise(seed + i)), rise = .13 + .63*t;
    foliageBall(g,x + Math.cos(angle)*reach + radius*.23*t,base + height*rise,
      z + Math.sin(angle)*reach,width*.66,height*(.19 - t*.07),seed + i*79);
  }
  foliageBall(g,x+radius*.22,base+height*.88,z,radius*.20,height*.11,seed+56);
}

function planter(g, x, z) {
  ring(g,x,z,0,.12,planterBaseRadius,.53,[.86,.85,.80],1,18);
  ring(g,x,z,.12,.56,.51,.58,[.66,.65,.60],1,18);
  ring(g,x,z,.56,.65,.60,.60,chalk,1,18);
  ring(g,x,z,.65,.656,.51,.51,[.23,.20,.13],1,18);
  shrub(g,x,z,.65,.76 + .39*noise(x),.58,Math.round(x));
}

function pole(g, x, z, reach, height = 5.65) {
  ring(g,x,z,0,.86,.145,.139,chalk,1,8);
  ring(g,x,z,.86,height,.137,.087,concrete,1,8);
  if (!reach) return;
  const head = [x + reach*.85,height + .56,z];
  g.beam([x,height - .06,z],[x + reach*.30,height + .46,z],.036,iron,2,6);
  g.beam([x + reach*.30,height + .46,z],head,.036,iron,2,6);
  g.box(head[0],head[1] - .09,z,.42,.115,.23,[.27,.28,.25],2);
  g.box(head[0],head[1] - .10,z,.29,.025,.15,[.78,.77,.67],10);
}

function wire(g, a, b, height) {
  for (const shift of [-.17,.17]) {
    const at = t => [a[0] + (b[0] - a[0])*t + shift,height - 3.2*t*(1 - t),a[1] + (b[1] - a[1])*t];
    for (let i = 0; i < 12; i++) g.beam(at(i/12),at((i + 1)/12),.014,[.10,.10,.093],2,4);
  }
}

function reeds(g, x, z, seed, count, shore) {
  const colors = shore ? reedColors : fieldGrass;
  for (let i = 0; i < count; i++) {
    const n = seed*79 + i, angle = noise(n + 35)*Math.PI*2;
    const a = x + (noise(n + 2) - .5)*1.5, b = z + (noise(n + 5) - .5)*1.7;
    const height = shore ? .68 + .64*noise(n) : .16 + .35*noise(n);
    const spread = shore ? .14 : .09, width = shore ? .029 : .041;
    const ux = Math.cos(angle), uz = Math.sin(angle);
    const color = colors[i%4];
    g.tri([a - ux*width,0,b - uz*width],[a + ux*width,0,b + uz*width],
      [a + uz*spread,height,b - ux*spread],color,16);
    g.tri([a,.008,b],[a - uz*width,.01,b + ux*width],
      [a - ux*spread,height*.86,b - uz*spread],color,16);
    if (shore && i%5 === 0)
      g.beam([a + uz*spread,height - .085,b - ux*spread],[a + uz*spread,height + .032,b - ux*spread],.023,
        [.40,.30,.19],5,4);
    if (!shore && i%13 === 0) {
      const y = height*.83, petal = i%2 ? [.84,.82,.66] : [.71,.60,.23];
      const a0 = [a - ux*spread,y,b - uz*spread];
      g.tri(a0,[a0[0] - .05,y + .025,a0[2] + .027],[a0[0] + .05,y + .032,a0[2] + .027],petal,16);
      g.tri(a0,[a0[0] + .023,y + .05,a0[2] - .039],[a0[0] - .023,y + .044,a0[2] - .026],petal,16);
    }
  }
}

function fencePanel(g, a, b, index) {
  const heading = Math.atan2(b[0] - a[0],a[1] - b[1]), at = frame(...a,heading).at;
  const len = Math.hypot(b[0] - a[0],b[1] - a[1]), height = 1.44;
  g.beam(at(0,0,0),at(.10,height + .04,0),.078,[.37,.31,.24],12,4);
  for (const y of [.30,1.03]) g.beam(at(0,y,0),at(0,y,len),.045,[.39,.32,.24],12,4);
  const count = Math.round(len/.158);
  for (let i = 0; i < count; i++) {
    const n = index*17 + i, s = (i + .5)*len/count, top = height + (noise(n) - .5)*.17;
    const tilt = (noise(n + 17) - .3)*.14;
    const color = [.43,.37,.29].map(v => v*(.77 + .32*noise(n + 21)));
    g.quad(at(-.035,.05,s - .073),at(-.035,.05,s + .073),
      at(tilt,top,s + .073),at(tilt,top,s - .073),color,5);
    g.quad(at(.018,.05,s + .073),at(.018,.05,s - .073),
      at(tilt + .053,top,s - .073),at(tilt + .053,top,s + .073),color,5);
    g.quad(at(tilt,top,s - .073),at(tilt,top,s + .073),
      at(tilt + .053,top,s + .073),at(tilt + .053,top,s - .073),color,12);
  }
}

function speedHump(g, x, z) {
  const at = frame(x,z,5.55).at, profile = [[-.28,.005],[-.14,.061],[.14,.061],[.28,.005]];
  for (let i = 0; i < 10; i++) {
    const u = -2.25 + i*.45, color = i%2 ? [.23,.22,.19] : [.72,.57,.18];
    for (let j = 1; j < profile.length; j++) {
      const a = profile[j - 1], b = profile[j];
      g.quad(at(u,a[1],a[0]),at(u + .45,a[1],a[0]),at(u + .45,b[1],b[0]),at(u,b[1],b[0]),color,2);
    }
  }
}

function bin(g, x, z) {
  const green = [.21,.34,.20], lip = [.26,.41,.25];
  ring(g,x,z,0,.1,.205,.205,iron,2,4);
  ring(g,x,z,.1,.62,.205,.315,green,2,4);
  ring(g,x,z,.62,.66,.322,.322,lip,2,4);
  ring(g,x,z,.66,.664,.252,.252,[.105,.15,.095],2,4);
}

function bench(g, x, z, heading) {
  const at = frame(x,z,heading).at, wood = [.30,.24,.18];
  const [front,back] = benchFeet;
  for (const u of benchPosts) {
    g.beam(at(u,0,front),at(u,.48,front),.037,iron,2,4);
    g.beam(at(u,0,back),at(u,.95,.26),.037,iron,2,4);
    g.beam(at(u,.43,-.24),at(u,.43,.24),.032,iron,2,4);
  }
  for (const v of [-.21,-.08,.05,.18]) g.beam(at(-.92,.48,v),at(.92,.48,v),.055,wood,12,4);
  for (const y of [.68,.8,.92]) g.beam(at(-.92,y,.24),at(.92,y,.24),.052,wood,12,4);
}

function forestContactFootprints() {
  const planterShadow = planterBaseRadius + .26;
  const footprints = planters.map(([x,z]) => [x,z,planterShadow,planterShadow,0,.34]);
  footprints.push([...forestBinAt,.38,.38,0,.30]);
  for (const [x,z,heading] of benches) {
    const at = frame(x,z,heading).at;
    footprints.push([x,z,1.03,.38,heading,.20]);
    for (const u of benchPosts) for (const v of benchFeet) {
      const [footX,,footZ] = at(u,0,v);
      footprints.push([footX,footZ,.16,.16,heading,.36]);
    }
  }
  return footprints;
}

function utility(g, x, z) {
  g.box(x,.025,z,.68,.12,.47,[.54,.54,.50],1);
  g.box(x,.145,z,.61,1.20,.39,[.79,.79,.73],2);
  g.box(x,1.35,z,.69,.055,.45,[.87,.86,.80],2);
  g.box(x,.24,z+.199,.53,1.02,.012,[.75,.75,.71],2);
  g.box(x+.19,.79,z+.212,.035,.078,.022,iron,2);
  for (const dx of [-.19,.19]) g.box(x+dx,.39,z-.203,.12,.024,.013,concrete,2);
}

function bracedPole(g, a, b) {
  const height = 6.75;
  pole(g,...a,0,height);
  g.beam([b[0],0,b[1]],[a[0],height - .22,a[1]],.108,concrete,1,6);
  g.beam([b[0],0,b[1]],[(8*b[0]+a[0])/9,.73,(8*b[1]+a[1])/9],.111,chalk,1,6);
  g.beam([a[0]-.55,height-.28,a[1]],[a[0]+.52,height-.28,a[1]],.047,iron,2,4);
}

function gate(g) {
  const at = gateFrame.at;
  for (const u of [-1.11,1.11]) {
    const [x,,z] = at(u,0,0);
    ring(g,x,z,0,.16,.33,.33,[.87,.84,.77],1);
    ring(g,x,z,.16,2.20,.259,.235,chalk,1,16);
    ring(g,x,z,2.20,2.29,.30,.30,[.84,.82,.74],1);
  }
  const roof = [.35,.22,.16], shingle = [.45,.29,.19];
  const roofPoint = (u,v,t) => at(u*(1.70 - 1.02*t),2.28 + .71*t,v*(1.02 - .99*t));
  for (const v of [-1,1]) {
    for (let row = 0; row < 7; row++) {
      const t = row/7, b = (row + 1)/7;
      for (let i = 0; i < 13; i++) {
        const u = -1 + 2*i/13, u1 = -1 + 2*(i + 1)/13;
        const c = shingle.map(val => val*(.77 + .34*noise(i + row*17 + v)));
        g.quad(roofPoint(u,v,t),roofPoint(u1,v,t),roofPoint(u1,v,b),roofPoint(u,v,b),c,14);
        g.beam(roofPoint(u,v,t),roofPoint(u1,v,t),.012,roof,14,4);
      }
    }
    g.quad(roofPoint(v,-1,0),roofPoint(v,1,0),roofPoint(v,1,1),roofPoint(v,-1,1),roof,14);
  }
  g.beam(at(-.72,3.00,0),at(.72,3.00,0),.039,shingle,14,6);
  for (const u of [-.84,.84]) g.beam(at(u,.08,-.015),at(u,2.19,-.015),.031,iron,2,4);
  for (const y of [.1,.68,1.56,2.15]) g.beam(at(-.83,y,-.015),at(.83,y,-.015),.031,iron,2,4);
  for (let i = 0; i < 7; i++) {
    const u = (i - 3)*.233;
    g.beam(at(u,.14,-.005),at(u,2.16,-.005),.012,iron,2,4);
    for (const y of [.43,1.15,1.87]) {
      const curl = k => at(u + .09*Math.sin(k)*Math.abs(k)/Math.PI,y + k*.069,-.046);
      for (let j = 0; j < 14; j++) g.beam(curl(-Math.PI + j*Math.PI/7),curl(-Math.PI + (j + 1)*Math.PI/7),.012,iron,2,4);
    }
  }
  for (const side of [-1,1]) {
    const [x,,z] = at(side*2.30,0,.26);
    shrub(g,x,z,0,2.9 + side*.13,.62,Math.round(90 + side));
    for (let i = 0; i < 6; i++) {
      const [bx,,bz] = at(side*(1.47 + i*.39),0,.41);
      ring(g,bx,bz,.10,.37,.093,.062,chalk,1,8);
      ring(g,bx,bz,.37,.79,.066,.095,chalk,1,8);
    }
    g.beam(at(side*1.38,.84,.41),at(side*3.59,.84,.41),.085,chalk,1,4);
    g.beam(at(side*1.38,.10,.41),at(side*3.59,.10,.41),.10,chalk,1,4);
  }
  const [px,,pz] = at(3.48,0,.38);
  for (let row = 0; row < 5; row++) g.box(px,row*.16,pz,.52 - .022*(row%2),.152,.47,
    [.52,.46,.38].map(v => v*(.93 + noise(row)*.13)),1);
  g.beam([px,.8,pz],[px,1.35,pz],.037,iron,2,6);
  for (let i = 0; i < 6; i++) {
    const a = i*Math.PI/6, b = (i + 1)*Math.PI/6;
    ring(g,px,pz,1.35 + .16*(1 - Math.cos(a)),1.35 + .16*(1 - Math.cos(b)),
      .16*Math.sin(a),.16*Math.sin(b),chalk,10);
  }
  const bricks = [[.56,.43,.36],[.63,.53,.44],[.53,.51,.48],[.49,.39,.34],[.65,.61,.53]];
  for (let row = 0; row < 14; row++) {
    for (let col = 0; col < 17; col++) {
      const u = -2.3 + (col + .5*(row%2))*.268, v = -2.35 + row*.177;
      const color = bricks[Math.floor(noise(row*29 + col)*bricks.length)];
      g.quad(at(u,.016,v),at(u,.016,v+.168),at(u+.259,.016,v+.168),at(u+.259,.016,v),color,1);
    }
  }
}

function timberGrid(g, a, b) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]), heading = Math.atan2(b[0] - a[0], a[1] - b[1]);
  const at = frame(...a,heading).at, wood = [.48,.36,.24], top = 1.49;
  const bays = 4, step = length/bays;
  for (let i = 0; i <= bays; i++) g.beam(at(0,0,i*step),at(0,top + .05,i*step),.086,wood,12,4);
  for (const y of [.08,top]) g.beam(at(0,y,0),at(0,y,length),.085,wood,12,4);
  for (let i = 0; i < 23; i++) {
    const v = (i + .5)*length/23;
    g.beam(at(.01,.07,v),at(.01,top,v),.012,iron,2,4);
  }
  for (let i = 1; i < 7; i++) g.beam(at(.012,i*.215,0),at(.012,i*.215,length),.012,iron,2,4);
}

const builders = {
  planter,pole,wire,reeds,fencePanel,speedHump,bin,bench,utility,bracedPole,gate,timberGrid
};

function entries(park, cats) {
  const sectors = new Map();
  function add(x, z, kind, ...args) {
    const col = Math.floor(x/48), row = Math.floor(z/48), id = 'island:' + col + ':' + row;
    if (!sectors.has(id)) sectors.set(id,{id,kind:'islandDetail',cx:(col + .5)*48,cz:(row + .5)*48,parts:[]});
    sectors.get(id).parts.push([kind,...args]);
  }
  function place(kind, [x,z], ...args) { add(x,z,kind,x,z,...args); }
  planters.forEach(at => place('planter',at));
  benches.forEach(at => place('bench',at.slice(0,2),at[2]));
  place('bin',forestBinAt);
  place('bin',binAt);
  eastPoles.forEach(at => place('pole',at,-1));
  westPoles.forEach(at => place('pole',at,1));
  for (let i = 1; i < eastPoles.length; i++) add(...eastPoles[i - 1],'wire',eastPoles[i - 1],eastPoles[i],5.36);
  add(...westPoles[0],'wire',westPoles[0],westPoles[1],5.36);
  place('speedHump',[-122.3,61.35]);
  for (let i = 1; i < westFence.length; i++) {
    const a = westFence[i - 1], b = westFence[i], n = Math.ceil(Math.hypot(b[0] - a[0],b[1] - a[1])/2.55);
    for (let j = 0; j < n; j++) {
      const start = onSegment(a,b,j/n), end = onSegment(a,b,(j + 1)/n);
      add(...start,'fencePanel',start,end,i*100 + j);
    }
  }
  place('utility',cabinetAt);
  add(...tipPoles[0],'bracedPole',...tipPoles);
  add(...gateAt,'gate');
  add(...planetFence[0],'timberGrid',...planetFence);

  // Anchor reeds to the mapped bank rather than scattering dry grass in open water.
  for (let z = -72; z <= 79; z += 1.6) {
    let shore = 294;
    while (shore < 336 && cellAt(cats,park,shore,z) !== 4) shore += .4;
    if (shore >= 336) continue;
    for (const offset of [1.0,2.35]) {
      const rz = z + noise(z + offset)*.86, x = shore - offset;
      if (cellAt(cats,park,x,rz) !== 4) place('reeds',[x,rz],Math.round((z + 74)*5 + offset),18,true);
    }
  }
  const grassyEdges = [[eastTrail[2],eastTrail[3]],[eastTrail[4],eastTrail[5]],
    [eastTrail[9],eastTrail[12]],[westTrail[13],westTrail[14]]];
  grassyEdges.forEach(([a,b], index) => {
    const count = Math.ceil(Math.hypot(b[0] - a[0],b[1] - a[1])/2.25);
    for (let i = 0; i < count; i++) {
      for (const side of [-1,1]) {
        const seed = index*200 + i*2 + side, edge = index === 3 ? 3.4 : 2.07;
        const pos = onSegment(a,b,(i + noise(seed))/count,side*(edge + 1.07*noise(seed + 17)));
        const cat = cellAt(cats,park,...pos);
        if (cat === 1 || cat === 8) place('reeds',pos,seed,14,false);
      }
    }
  });
  return [...sectors.values()];
}

function build(g, entry) {
  for (const [kind,...args] of entry.parts) builders[kind](g,...args);
}

const obstacles = [
  ...planters.map(at => [...at,.58]),...eastPoles.map(at => [...at,.14]),...westPoles.map(at => [...at,.14]),
  ...tipPoles.map(at => [...at,.12]),[...binAt,.31],[...forestBinAt,.31],[...cabinetAt,.39]
];

function solid(x, z, radius) {
  if (obstacles.some(([a,b,r]) => Math.hypot(a - x,b - z) < r + radius)) return true;
  if (Math.abs(x - gateAt[0]) < 5 && Math.abs(z - gateAt[1]) < 4 &&
      Math.abs(gateFrame.across(x,z)) < 3.64 + radius &&
      Math.abs(gateFrame.along(x,z) - .14) < .26 + radius) return true;
  return distanceToSegment(x,z,...planetFence) < .09 + radius ||
    Math.abs(x + 122) < 40 && Math.abs(z - 60) < 40 &&
      westFence.slice(1).some((b,i) => distanceToSegment(x,z,westFence[i],b) < .09 + radius) ||
    benches.some(([a,b,h]) => {
      const f = frame(a,b,h);
      return Math.abs(f.across(x,z)) < .93 + radius && Math.abs(f.along(x,z)) < .23 + radius;
    });
}

function replacesFence(x, z) {
  return Math.abs(x + 122) < 39 && Math.abs(z - 60) < 39 &&
    westFence.slice(1).some((b,i) => distanceToSegment(x,z,westFence[i],b) < .84);
}

function replacesLamp(x, z) {
  return westPoles.some(([a,b]) => Math.hypot(a - x,b - z) < .6);
}

function clearsTree(x, z) {
  return Math.hypot(x - gateAt[0],z - gateAt[1]) < 2.35;
}

const api = {routes,tours,pavementMap,forestContactFootprints,entries,build,solid,replacesFence,replacesLamp,clearsTree};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.ParkIsland = api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-shore-roof.js ===
// Roof and paved forecourt of Tramvaynaya 2A/20 from the east-bank aerial image.
(function (root) {
  'use strict';

  const buildingIndex = 10;
  const ridge = [[211.3, -226.05], [216.45, -211.15]];
  const forecourt = [[204.6,-242.0],[214.5,-245.9],[220.9,-231.5],[213.8,-229.5],[210.5,-234.4]];
  const colors = { slate:[.37,.405,.412], blueGray:[.46,.52,.55], north:[.48,.51,.52],
    trim:[.39,.42,.43], seam:[.35,.40,.41] };

  function inForecourt(x, z) {
    if (x < 204 || x > 222 || z < -247 || z > -229) return false;
    let inside = false;
    for (let i = 0, j = forecourt.length - 1; i < forecourt.length; j = i++) {
      const [ax, az] = forecourt[i], [bx, bz] = forecourt[j];
      if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
    }
    return inside;
  }

  function applyGround(cats, park) {
    const left = Math.max(0, Math.floor((204 - park.x0) / park.mpp));
    const right = Math.min(park.w, Math.ceil((222 - park.x0) / park.mpp));
    const north = Math.max(0, Math.floor((-247 - park.z0) / park.mpp));
    const south = Math.min(park.h, Math.ceil((-229 - park.z0) / park.mpp));
    for (let row = north; row < south; row++) {
      for (let col = left; col < right; col++) {
        const i = row * park.w + col;
        const x = park.x0 + (col + .5) * park.mpp, z = park.z0 + (row + .5) * park.mpp;
        if (inForecourt(x, z) && ![4, 5, 12, 13].includes(cats[i] & 31)) cats[i] = (cats[i] & 96) | 3;
      }
    }
  }

  function build(g, entry) {
    const { pts, h, cx, cz } = entry;
    const eaves = pts.map(([x,z]) => [x + (x - cx) * .016, h + .025, z + (z - cz) * .016]);
    const [a,b,c,d,e] = eaves;
    const [north,south] = ridge.map(([x,z]) => [x,h + 1.95,z]);
    g.tri(a,b,north,colors.north,22);
    g.quad(b,c,south,north,colors.slate,22);
    g.tri(c,d,south,colors.slate,22);
    g.tri(d,e,south,colors.blueGray,22);
    g.quad(e,a,north,south,colors.blueGray,22);
    for (let i = 0; i < eaves.length; i++) {
      const end = eaves[(i + 1) % eaves.length], start = eaves[i];
      g.quad(start,[start[0],h-.16,start[2]],[end[0],h-.16,end[2]],end,colors.trim,2);
    }
    g.beam(north,south,.044,colors.seam,2,4);
  }

  const api = { buildingIndex, build, inForecourt, applyGround };
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.ParkShoreRoof=api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-administration.js ===
// South facade and path of the park administration building at Tramvaynaya 2A/12.
(function (root) {
  'use strict';

  const Khutorok = typeof module !== 'undefined' && module.exports ? require('./park-khutorok.js') : root.ParkKhutorok;
  const entrance = { x:-67.86, z:-234.42, heading:-.0821 };
  const tour = [-67.23,-226.73,-.0821];
  const shrubs = [[-1.88,1.53,.59],[1.92,1.67,.56],[-1.65,3.57,.67],[1.82,3.83,.72],[-1.92,5.67,.72],[1.80,6.08,.68]];
  const C = {
    plaster:[.67,.55,.31], wood:[.29,.17,.13], trim:[.31,.22,.20], gutter:[.20,.16,.16],
    roof:[.36,.255,.245], roofShade:[.31,.21,.205], stone:[.60,.59,.51], brick:[.46,.26,.19],
    white:[.73,.73,.67], window:[.19,.23,.23], leaf:[.19,.30,.14], fan:[.25,.27,.26]
  };

  function sitePoint(x,z) {
    const dx=x-entrance.x,dz=z-entrance.z,c=Math.cos(entrance.heading),s=Math.sin(entrance.heading);
    return [dx*c+dz*s,-dx*s+dz*c];
  }

  function clearsTree(x,z) {
    if (x < -72 || x > -63 || z < -235 || z > -224) return false;
    const [u,v]=sitePoint(x,z);
    return Math.abs(u)<2.8 && v>-.27 && v<8.9;
  }

  function applyGround(cats,park) {
    const left=Math.max(0,Math.floor((-77-park.x0)/park.mpp));
    const right=Math.min(park.w,Math.ceil((-58-park.x0)/park.mpp));
    const north=Math.max(0,Math.floor((-235-park.z0)/park.mpp));
    const south=Math.min(park.h,Math.ceil((-224-park.z0)/park.mpp));
    for(let row=north;row<south;row++) {
      for(let col=left;col<right;col++) {
        const x=park.x0+(col+.5)*park.mpp,z=park.z0+(row+.5)*park.mpp;
        const [u,v]=sitePoint(x,z),index=row*park.w+col,current=cats[index];
        const category=current&31;
        if (category===4 || category===5 || category===12 || category===13 || v<0 || v>8.8) continue;
        if (Math.abs(u)<1.0) cats[index]=(current&96)|11;
        else if (shrubs.some(([a,b,r])=>Math.hypot(u-a,v-b)<r*.70)) cats[index]=(current&96)|13;
        else if ((category===2 || category===11) && Math.abs(u)<7.1 && v<6.6) cats[index]=(current&96)|1;
      }
    }
  }

  function build(g,entry) {
    const [a,b,c,d]=entry.pts;
    const w=Math.hypot(c[0]-d[0],c[1]-d[1]),depth=Math.hypot(a[0]-d[0],a[1]-d[1]);
    const t=Khutorok.frame(g,entrance.x,entrance.z,entrance.heading);
    const half=w/2, eave=half+.42, h=3.08;
    t.box(0,.09,-depth/2,w,h-.09,depth,C.plaster,1);
    t.box(0,.02,-depth/2,w+.08,.26,depth+.08,C.brick,14);
    t.box(0,h-.21,-depth/2,w+.14,.19,depth+.16,C.wood,12);

    const leftFront=[-eave,h,.43],rightFront=[eave,h,.43],rightBack=[eave,h,-depth-.43],leftBack=[-eave,h,-depth-.43];
    const leftRidge=[-3.12,h+3.30,-depth/2],rightRidge=[3.12,h+3.30,-depth/2];
    t.quad(leftFront,rightFront,rightRidge,leftRidge,C.roof,21);
    t.tri(rightFront,rightBack,rightRidge,C.roofShade,21);
    t.quad(rightBack,leftBack,leftRidge,rightRidge,C.roofShade,21);
    t.tri(leftBack,leftFront,leftRidge,C.roof,21);
    const corners=[leftFront,rightFront,rightBack,leftBack];
    for(let i=0;i<corners.length;i++)t.beam(corners[i],corners[(i+1)%corners.length],.052,C.gutter,2,5);
    t.beam(leftRidge,rightRidge,.053,C.trim,2,5);

    for (const offset of [-7.19,-5.97,-4.58,-3.16,-1.32,.92,3.71,6.96]) {
      t.box(offset,.24,.068,.151,2.75,.14,C.wood,12);
    }
    t.box(0,.25,.102,.91,2.12,.07,C.white,7);
    t.quad([-.354,.88,.144],[.345,.88,.144],[.345,2.20,.144],[-.354,2.20,.144],C.window,3);
    t.beam([.280,1.23,.171],[.280,1.44,.171],.017,C.white,2,5);
    t.box(.70,.24,.134,.42,2.22,.13,C.wood,12);
    t.box(0,.055,.52,2.24,.155,.91,C.stone,1);
    t.box(0,.208,.33,1.99,.144,.55,C.brick,14);
    for(const [x,y,w] of [[2.56,1.08,1.6],[5.74,1.10,1.69]]) {
      t.box(x,y,.075,w+.14,1.29,.137,C.wood,12);
      t.quad([x-w/2,y+.08,.154],[x+w/2,y+.08,.154],[x+w/2,y+1.21,.154],[x-w/2,y+1.21,.154],C.window,3);
      for (let i=-4;i<=4;i++) t.beam([x+i*w/10,y+.07,.184],[x+i*w/10,y+1.21,.184],.014,C.white,2,4);
      t.beam([x-w/2,y+.58,.184],[x+w/2,y+.58,.184],.012,C.white,2,4);
    }
    for (const x of [3.80,6.92]) {
      t.box(x,2.37,.237,.68,.43,.31,C.white,2);
      const at=a=>[x-.045+.138*Math.cos(a),2.585+.138*Math.sin(a),.399];
      for (let i=0;i<14;i++) t.tri([x-.045,2.585,.399],at(i*Math.PI/7),at((i+1)*Math.PI/7),C.fan,2);
    }
    t.box(-1.04,1.33,.175,.304,.42,.038,[.62,.64,.61],2);
    for (const line of [1.50,1.46,1.42]) t.beam([-1.14,line,.199],[-.94,line,.199],.006,C.white,2,4);

    for (let row=0;row<18;row++) {
      const z=.98+row*.437;
      for(const x of [-.56,0,.56]) t.box(x,.008,z,.55,.022,.422,C.stone.map(v=>v*(.95+.03*(row%4))),1);
    }
    for(const [x,z,r] of shrubs) {
      t.oval(x,r*.77,z,r,r*.75,r*.88,C.leaf,16);
      t.oval(x+r*.23,.62,z-.12,r*.73,r*.67,r*.64,[.24,.34,.15],16);
    }
  }

  const api={entrance,tour,build,clearsTree,applyGround};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.ParkAdministration=api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-rink-site.js ===
// Remnants of the former Iceberg rink at the archived Tramvaynaya 2B/3 footprint.
(function (root) {
  'use strict';

  const Khutorok=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
  const site={x:-300.22,z:-260.01,heading:-.0902};
  const tour=[-228.4,-242.1,-1.46];
  const boards=[[8.2,19.0],[24.6,33.4],[44.2,56.6]];
  const boardDepth=3.4;
  const slabs=[
    [[3,7],[10,4],[15,6],[18,19],[11,23],[4,20]],
    [[27,5],[32,4],[37,9],[37,24],[31,27],[25,21]],
    [[43,5],[48,4],[52,9],[51,18],[46,24],[42,22]],
    [[63,8],[74,5],[76,19],[72,26],[62,27],[59,19]],
  ];
  const exposed=[
    [[14,6],[22,6],[25,13],[23,22],[19,26],[16,18]],
    [[38,6],[44,7],[46,12],[44,22],[45,28],[40,27],[38,17]],
    [[48.7,4],[52.8,3.9],[54.1,7.3],[50.3,10.1]],
  ];
  const rows=[[2,5,64],[29.5,3,62],[33.6,6,76],[36.4,22,75]];
  const C={cement:[.57,.56,.51], pale:[.67,.66,.60], seam:[.41,.40,.36], dirt:[.39,.35,.27],
    sheets:[.65,.63,.55], grey:[.49,.48,.42], blue:[.23,.35,.53], trim:[.57,.49,.29]};

  function local(x,z) {
    const dx=x-site.x,dz=z-site.z,c=Math.cos(site.heading),s=Math.sin(site.heading);
    return [dx*c+dz*s,-dx*s+dz*c];
  }

  function inside(outline,x,z) {
    let hit=false;
    for(let i=0,j=outline.length-1;i<outline.length;j=i++) {
      const [ax,az]=outline[i],[bx,bz]=outline[j];
      if((az>z)!==(bz>z) && x<(bx-ax)*(z-az)/(bz-az)+ax)hit=!hit;
    }
    return hit;
  }

  function applyGround(cats,park,footprint) {
    const minCol=Math.max(0,Math.floor((-301-park.x0)/park.mpp));
    const maxCol=Math.min(park.w,Math.ceil((-216-park.x0)/park.mpp));
    const minRow=Math.max(0,Math.floor((-269-park.z0)/park.mpp));
    const maxRow=Math.min(park.h,Math.ceil((-217-park.z0)/park.mpp));
    for(let row=minRow;row<maxRow;row++) {
      for(let col=minCol;col<maxCol;col++) {
        const x=park.x0+(col+.5)*park.mpp,z=park.z0+(row+.5)*park.mpp,index=row*park.w+col,current=cats[index];
        if ((current&31)!==5 || !inside(footprint,x,z)) continue;
        const [u,v]=local(x,z),rim=Math.abs(v-boardDepth)<.23 && boards.some(([a,b])=>u>=a && u<=b);
        cats[index]=(current&96)|(rim?13:3);
      }
    }
  }

  function build(g,entry) {
    const t=Khutorok.frame(g,site.x,site.z,site.heading);
    const [a,b,c,d]=entry.pts, at=([x,z])=>[x,.012,z];
    g.quad(at(a),at(b),at(c),at(d),C.cement,1);

    function patch(points,y,color) {
      const vertices=points.map(([u,v],i)=>[u,y+.008*Math.sin(i*2),v]);
      for(let i=1;i<vertices.length-1;i++)t.tri(vertices[0],vertices[i],vertices[i+1],color,1);
    }
    slabs.forEach((shape,i)=>patch(shape,.033,i%2?C.sheets:C.pale));
    exposed.forEach(shape=>patch(shape,.027,C.dirt));
    for (const [z,min,max] of rows) {
      for(let u=min;u<max;u+=3.45) {
        const len=Math.min(3.1,max-u),h=.08+.075*(.5+.5*Math.sin(u*2.1+z));
        t.box(u+len/2,.022,z,len,h,.21,u%3>1.6?C.grey:C.pale,1);
        if (Math.sin(u*3.3+z)>.3) t.tri([u-1,.025,z+.56],[u+.61,.14,z-.16],[u+1.74,.033,z+1.2],C.seam,1);
      }
    }
    for(const [a,b] of boards) {
      const mid=(a+b)/2,w=b-a;
      t.box(mid,.055,boardDepth,w,.40,.15,C.pale,1);
      t.box(mid,.446,boardDepth,w,.034,.20,C.blue,2);
      t.box(mid,.047,boardDepth,w,.060,.18,C.trim,1);
    }
  }

  const api={tour,build,applyGround};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.ParkRinkSite=api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-planetarium.js ===
// The metal silo and the north approach at Tramvaynaya 2B/5.
(function (root) {
  'use strict';

  const Khutorok = typeof module !== 'undefined' && module.exports ? require('./park-khutorok.js') : root.ParkKhutorok;
  const dome = { x: 248.5, z: -69.8, heading: -.20, radius: 5.45 };
  const porch = { halfWidth: 4.18, front: -9.15, back: -4.75, height: 2.84 };
  const bust = { x: 258.68, z: -78.37, heading: -1.02 };
  const tour = [245.2, -92.1, 2.97];
  const clearing = [[235.3, -99.1], [251.9, -104.0], [257.7, -87.5], [251.4, -79.3], [240.7, -81.4]];
  const lowerRail = [-9.0, -6.5], rightRail = [4.9, 12.4];
  const C = {
    metal: [.51, .53, .51], seam: [.33, .35, .35], rim: [.48, .50, .48],
    white: [.84, .85, .82], wall: [.43, .48, .46], red: [.58, .12, .09],
    stone: [.47, .56, .59], lightStone: [.57, .65, .66], darkStone: [.39, .46, .47],
    flags: [[.59,.56,.47],[.51,.48,.40],[.65,.62,.53],[.54,.43,.36],[.57,.57,.51]]
  };
  const ATLAS_WIDTH = 1024, ATLAS_HEIGHT = 512;

  function local(anchor, x, z) {
    const dx = x - anchor.x, dz = z - anchor.z;
    const c = Math.cos(anchor.heading), s = Math.sin(anchor.heading);
    return [dx * c + dz * s, -dx * s + dz * c];
  }

  function inside(polygon, x, z) {
    let hit = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const [ax, az] = polygon[i], [bx, bz] = polygon[j];
      if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) hit = !hit;
    }
    return hit;
  }

  function isBust(landmark) {
    return landmark.kind === 'monument' && Math.hypot(landmark.at[0] - bust.x, landmark.at[1] - bust.z) < .06;
  }

  function groundAt(x, z) {
    if (x < 232 || x > 266 || z < -105 || z > -63) return null;
    const [u, v] = local(dome, x, z), [a, b] = local(bust, x, z);
    if (u * u + v * v <= dome.radius ** 2 || Math.abs(u) <= porch.halfWidth && v >= porch.front && v <= porch.back ||
      Math.abs(a) <= .5 && Math.abs(b) <= .47) return 5;
    if (Math.abs(v + 10.7) < .2 && ([lowerRail, rightRail].some(([left, right]) => u >= left && u <= right))) return 13;
    if (Math.abs(a) < 2.2 && Math.abs(b) < 1.9 || v > -12.6 && v < -7.2 && Math.abs(u) < 4.7) return 11;
    if (inside(clearing, x, z)) return 3;
    return null;
  }

  function clearsTree(x, z) { return groundAt(x, z) !== null; }

  function applyGround(cats, park, mapped) {
    const minCol = Math.max(0, Math.floor((230 - park.x0) / park.mpp));
    const minRow = Math.max(0, Math.floor((-107 - park.z0) / park.mpp));
    const endCol = Math.min(park.w, Math.ceil((268 - park.x0) / park.mpp));
    const endRow = Math.min(park.h, Math.ceil((-59 - park.z0) / park.mpp));
    for (let row = minRow; row < endRow; row++) {
      for (let col = minCol; col < endCol; col++) {
        const x = park.x0 + (col + .5) * park.mpp, z = park.z0 + (row + .5) * park.mpp;
        const index = row * park.w + col, current = cats[index];
        const surface = groundAt(x, z);
        if (surface !== null) cats[index] = (current & 96) | surface;
        else if ((current & 31) === 5 && inside(mapped.pts, x, z)) cats[index] = (current & 96) | 11;
      }
    }
  }

  function paintedPanel(g, corners, region) {
    const start = g.data.length, [u0, v0, u1, v1] = region;
    g.quad(...corners, [0, 0, 0], 19);
    const texture = [[u0,v1],[u1,v1],[u1,v0],[u0,v1],[u1,v0],[u0,v0]];
    for (let i = 0; i < 6; ++i) {
      g.data[start + i * 10 + 6] = texture[i][0] / ATLAS_WIDTH;
      g.data[start + i * 10 + 7] = texture[i][1] / ATLAS_HEIGHT;
    }
  }

  function slabs(t, left, right, front, back) {
    const step = .46;
    for (let row = 0, z = front; z < back - .09; row++, z += step) {
      const offset = row % 2 * step / 2;
      for (let col = 0, x = left - offset; x < right - .09; col++, x += step) {
        const a = Math.max(left, x), b = Math.min(right, x + step - .013), end = Math.min(back, z + step - .013);
        if (b - a < .06) continue;
        t.quad([a,.017,z],[a,.017,end],[b,.017,end],[b,.017,z],C.flags[(row * 7 + col * 3) % C.flags.length],1);
      }
    }
  }

  function build(g) {
    const t = Khutorok.frame(g, dome.x, dome.z, dome.heading);
    const profile = [
      [.04,3.50],[.49,4.22],[1.11,4.80],[1.98,5.20],[2.86,5.40],[3.14,5.45],
      [3.82,5.38],[4.56,5.11],[5.31,4.69],[5.99,4.10],[6.55,3.36],
      [7.00,2.50],[7.28,1.48],[7.41,.74]
    ];
    const segments = 56, arc = Math.PI * 2 / segments;
    const point = ([y,r], a, offset=0) => [(r + offset) * Math.cos(a), y, (r + offset) * Math.sin(a)];
    function normal(level, a) {
      const [loY, loR] = profile[Math.max(0, level - 1)];
      const [hiY, hiR] = profile[Math.min(profile.length - 1, level + 1)];
      const slope = (loR - hiR) / (hiY - loY), magnitude = Math.hypot(1, slope);
      return [Math.cos(a + dome.heading) / magnitude, slope / magnitude, Math.sin(a + dome.heading) / magnitude];
    }
    for (let side = 0; side < segments; side++) {
      const a = side * arc, b = a + arc;
      const variation = .97 + .035 * Math.sin(side * 3.01) + .025 * Math.cos(side * .83);
      for (let j = 1; j < profile.length; ++j) {
        const low = profile[j-1], high = profile[j];
        const fade = .86 + .14 * high[0] / 7.41;
        const tint = C.metal.map(v => v * variation * fade);
        const start = g.data.length;
        t.quad(point(low,a),point(high,a),point(high,b),point(low,b),tint,23);
        const corners = [normal(j-1,a),normal(j,a),normal(j,b),normal(j-1,b)];
        [0,1,2,0,2,3].forEach((corner, i) => {
          const offset = start + i * 10 + 3;
          corners[corner].forEach((component, k) => { g.data[offset + k] = component; });
        });
        if (side % 2 === 0) {
          t.quad(point(low,a-.003,.018),point(low,a+.003,.018),
            point(high,a+.003,.018),point(high,a-.003,.018),C.seam,2);
        }
      }
      t.quad(point([2.89,5.46],a),point([2.89,5.46],b),point([3.13,5.50],b),point([3.13,5.50],a),C.rim,2);
      t.tri(point(profile.at(-1),a),point(profile.at(-1),b),[0,7.42,0],C.seam,2);
    }
    t.oval(0,7.40,0,.76,.10,.76,C.seam,2);

    const half = porch.halfWidth, depth = porch.back - porch.front, mid = (porch.back + porch.front) / 2;
    t.box(0,.055,mid,half*2,porch.height-.065,depth,C.wall,1);
    t.box(0,porch.height-.06,mid,half*2+.22,.13,depth+.26,C.white,2);
    t.beam([-half-.11,2.84,porch.front-.15],[half+.11,2.84,porch.front-.15],.042,C.rim,2,4);
    for (let u = -half; u < half; u += .22) {
      t.beam([u,2.924,porch.front-.05],[u,2.924,porch.back],.009,C.rim,2,4);
    }
    const face = porch.front - .014;
    paintedPanel(g,[t.at(half,.1,face),t.at(-half,.1,face),t.at(-half,2.795,face),t.at(half,2.795,face)],[0,0,1024,328]);
    for (const x of [-half, half, -.99, 1.01]) {
      t.beam([x,.11,face-.021],[x,2.80,face-.021],.016,x*x>10?C.white:C.seam,2,4);
    }
    t.beam([0,.12,face-.022],[0,2.51,face-.022],.014,C.seam,2,4);
    for(const x of [-.1,.1]) t.beam([x,1.03,face-.071],[x,1.25,face-.071],.014,C.white,2,4);
    slabs(t,-4.65,4.65,-12.54,porch.front);

    for(const [a,b] of [lowerRail,rightRail]) {
      t.beam([a,.53,-10.7],[b,.53,-10.7],.031,C.red,2,5);
      for (const u of [a,(a+b)/2,b]) t.beam([u,.025,-10.7],[u,.59,-10.7],.034,C.red,2,5);
    }
  }

  function buildBust(g) {
    const t = Khutorok.frame(g,bust.x,bust.z,bust.heading);
    slabs(t,-2.21,2.21,-1.92,1.92);
    for (const [y,w,h,d] of [[.02,1.02,.08,.96],[.10,.92,.08,.85],[.18,.81,.09,.76],
      [.27,.68,1.19,.62],[1.46,.79,.12,.73],[1.58,.60,.075,.55]]) {
      t.box(0,y,0,w,h,d,y===.27?C.stone:C.lightStone,1);
    }
    paintedPanel(g,[t.at(.298,.37,-.314),t.at(-.298,.37,-.314),t.at(-.298,1.34,-.314),t.at(.298,1.34,-.314)],[4,337,250,508]);
    t.oval(0,1.84,.034,.54,.25,.31,C.stone,1);
    t.oval(0,1.99,-.012,.16,.20,.14,C.lightStone,1);
    t.oval(.015,2.28,-.027,.185,.237,.175,C.lightStone,1);
    t.oval(.02,2.446,.012,.171,.085,.149,C.stone,1);
    t.oval(.023,2.136,-.076,.133,.112,.133,C.lightStone,1);
    t.tri([.014,2.33,-.177],[.048,2.238,-.229],[-.018,2.239,-.196],C.lightStone,1);
    t.tri([.040,2.277,-.197],[.062,2.245,-.199],[.048,2.238,-.229],C.stone,1);
    for (const side of [-1,1]) {
      t.oval(side*.184,2.26,-.008,.035,.063,.042,C.stone,1);
      t.beam([side*.036,2.325,-.174],[side*.118,2.331,-.165],.010,C.stone,1,4);
      t.beam([side*.04,2.315,-.172],[side*.103,2.318,-.167],.005,C.darkStone,1,4);
      t.beam([side*.38,1.897,-.19],[side*.14,2.012,-.158],.015,C.lightStone,1,5);
    }
    t.beam([-.043,2.177,-.183],[.077,2.179,-.188],.007,C.stone,1,4);
    t.beam([0,1.70,-.269],[0,1.922,-.240],.041,C.lightStone,1,5);
  }

  function atlas() {
    const canvas = document.createElement('canvas');
    canvas.width = ATLAS_WIDTH; canvas.height = ATLAS_HEIGHT;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#101426'; ctx.fillRect(0,0,1024,328);
    let seed = 873;
    function random() { seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed / 4294967296; }
    for (let i = 0; i < 85; i++) {
      const x = 430 + (random()-.5)*570, y = 145 + (random()-.5)*290, radius = 12 + 65*random();
      const glow = ctx.createRadialGradient(x,y,0,x,y,radius);
      glow.addColorStop(0,i%4?'rgba(166,49,124,.18)':'rgba(92,31,145,.36)');
      glow.addColorStop(1,'rgba(42,23,70,0)');
      ctx.fillStyle=glow;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
    }
    for (let i = 0; i < 780; i++) {
      const x=random()*1024,y=random()*328;
      ctx.fillStyle='rgba(222,226,255,' + (.25+random()*.65) + ')';
      const width=i%28?1.15:2.5;
      ctx.fillRect(x,y,width,width);
    }
    function planet(x,y,r,colors) {
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.clip();
      const shading=ctx.createRadialGradient(x-r*.35,y-r*.36,r*.08,x,y,r);
      colors.forEach((value,i)=>shading.addColorStop(i/(colors.length-1),value));
      ctx.fillStyle=shading;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    ctx.save();planet(107,191,116,['#fdf2a1','#f3aa42','#9f431d','#51233a']);ctx.restore();
    ctx.save();planet(918,238,184,['#b4deec','#4397c3','#255a87','#091733']);
    ctx.fillStyle='#9f8062';
    ctx.beginPath();ctx.moveTo(784,166);ctx.bezierCurveTo(828,118,880,96,917,113);
    ctx.bezierCurveTo(943,122,978,118,1012,156);ctx.lineTo(979,191);
    ctx.lineTo(930,184);ctx.lineTo(907,212);ctx.lineTo(869,202);ctx.lineTo(838,181);ctx.fill();
    ctx.beginPath();ctx.moveTo(916,199);ctx.bezierCurveTo(952,208,964,242,944,264);
    ctx.lineTo(922,296);ctx.lineTo(908,281);ctx.lineTo(904,256);ctx.lineTo(878,233);ctx.fill();
    ctx.strokeStyle='rgba(228,243,247,.68)';ctx.lineWidth=6;
    for (let i=0;i<29;i++) {
      const x=770+270*random(),y=76+285*random();
      ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+29,y+11,x+62,y-8,x+99,y+6);
      ctx.stroke();
    }
    ctx.restore();
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 37px Georgia, serif';
    ctx.lineWidth=5;ctx.strokeStyle='#963a33';ctx.strokeText('Планетарий',516,27);
    ctx.lineWidth=1.4;ctx.strokeStyle='#f9cf58';ctx.strokeText('Планетарий',516,27);
    ctx.fillStyle='#f6ce64';ctx.fillText('Планетарий',516,27);
    ctx.fillStyle='#5d727a';ctx.fillRect(4,337,246,171);
    ctx.strokeStyle='#91a9ad';ctx.lineWidth=1;ctx.strokeRect(9,342,236,160);
    ctx.fillStyle='#cdd7d6';ctx.font='bold 26px Georgia, serif';ctx.fillText('ГАГАРИН',127,375);
    ctx.font='21px Georgia, serif';ctx.fillText('ЮРИЙ',127,405);
    ctx.fillText('АЛЕКСЕЕВИЧ',127,430);ctx.fillText('1934–1968',127,468);
    return canvas;
  }

  const api={dome,porch,bust,tour,isBust,groundAt,clearsTree,applyGround,build,buildBust,atlas};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.ParkPlanetarium=api;
})(typeof window !== 'undefined' ? window : globalThis);
;
// === park-ferris.js ===
// The open gondolas stay level while the painted steel rim turns.
(function (root) {
  'use strict';

  const tau=2*Math.PI, cabinCount=20, yaw=-.087;
  const paint=[[178,46,46],[42,75,158],[38,130,90],[207,171,46]].map(rgb=>rgb.map(c=>c/255));
  const steel=[.84,.84,.80], shade=[.43,.45,.43], deck=[.36,.31,.26];

  function disk(g,r,bottom,edge,top,col) {
    const at=(a,y)=>[Math.cos(a)*r,y,Math.sin(a)*r];
    for (let i=0;i<20;i++) {
      const a=i*tau/20,b=(i+1)*tau/20;
      g.tri([0,top,0],at(b,edge),at(a,edge),col,2);
      g.quad(at(a,bottom),at(b,bottom),at(b,edge),at(a,edge),col,2);
      g.tri([0,bottom,0],at(a,bottom),at(b,bottom),col,2);
    }
  }

  function cabin(g,col) {
    disk(g,1.04,-1.74,-1.63,-1.63,deck);
    disk(g,1.08,.17,.25,.49,col);
    for (let i=0;i<4;i++) {
      const a=(i+.5)*tau/4,c=Math.cos(a),s=Math.sin(a);
      g.beam([1.01*c,-1.64,1.01*s],[.89*c,.24,.89*s],.036,col,2,8);
    }
    for (const y of [-1.39,-1.04]) for (let i=0;i<24;i++) {
      if (i===17 || i===18) continue;
      const a=i*tau/24,b=(i+1)*tau/24;
      g.beam([Math.cos(a),y,Math.sin(a)],[Math.cos(b),y,Math.sin(b)],.027,col,2,6);
    }
    g.box(0,-1.48,.01,1.29,.16,.56,col,2);
    g.box(0,-1.32,-.28,1.28,.33,.095,col,2);
    for (const x of [-.46,.46]) g.beam([x,-1.64,.02],[x,-1.45,.02],.045,shade,2,6);
    g.beam([0,-1.62,.43],[0,-1.05,.43],.057,shade,2,8);
    g.box(0,-1.06,.43,.41,.03,.28,col,2);
    g.beam([0,.13,-1.22],[0,.13,1.22],.076,steel,2,8);
  }

  function build(Geometry,radius) {
    const frame=new Geometry(), wheel=new Geometry(), hub=radius+2,rimOffset=1.22;
    for (const side of [-1,1]) {
      for (const leg of [-1,1]) {
        const x=leg*hub*.35,z=side*2.35;
        frame.box(x,0,z,.87,.24,.86,shade,1);
        frame.beam([x,.18,z],[0,hub,side*1.57],.19,steel,2,8);
      }
      frame.beam([-hub*.25,hub*.29,side*2.1],[hub*.25,hub*.29,side*2.1],.105,shade,2,8);
      const rim=(angle)=>[radius*Math.cos(angle),radius*Math.sin(angle),rimOffset*side];
      for (let i=0;i<120;i++) wheel.beam(rim(i*tau/120),rim((i+1)*tau/120),.109,steel,2,6);
    }
    for (let i=0;i<cabinCount;i++) {
      const angle=i*tau/cabinCount,c=Math.cos(angle),s=Math.sin(angle);
      const at=(r,z)=>[c*r,s*r,z];
      for (const side of [-1,1]) wheel.beam(at(.72,side*.48),at(radius,side*rimOffset),.074,steel,2,6);
      for (let r=3;r<radius;r+=3.1) {
        const width=.48+(rimOffset-.48)*r/radius;
        wheel.beam(at(r,-width),at(r,width),.058,steel,2,6);
      }
    }
    wheel.beam([0,0,-1.8],[0,0,1.8],.40,shade,2,12);
    const pack=g=>({data:new Float32Array(g.data),n:g.data.length/10});
    const cabins=paint.map(color=>{const g=new Geometry();cabin(g,color);return pack(g);});
    return {frame:pack(frame),wheel:pack(wheel),cabins,hub,radius};
  }

  function cabinOffset(radius,phase,index) {
    const angle=phase+index*tau/cabinCount;
    return [radius*Math.cos(angle),radius*Math.sin(angle)];
  }

  const api={build,cabinOffset,cabinCount,yaw};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkFerris=api;
})(typeof window!=='undefined' ? window : globalThis);
;
// === park-east-courts.js ===
// Basketball and exercise stations on the east bank, next to the sand courts.
(function (root) {
  'use strict';

  const Khutorok=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
  const outline=[[228.44,-164.36],[232.03,-151.32],[244.36,-158.01],[240.78,-171.05]];
  const tour=[248.4,-157.2,-1.17];
  const width=13.53, length=14.03, mid=width/2;
  const exercise={x:229.10,z:-178.65,heading:1.301};
  const bars=[[-2.95,-1.04],[-.90,-1.04],[-2.95,1.15],[-.90,1.15],[2.08,-1.3],[3.53,-1.3],[2.08,.17],[3.53,.17]];
  const stations=[[1.38,2.47],[-1.24,2.42]];
  const color={asphalt:[.22,.222,.207],court:[.20,.64,.59],paint:[.87,.89,.78],post:[.09,.14,.15],
    red:[.76,.16,.085],glass:[.105,.166,.165],net:[.74,.76,.70]};

  function courtPoint(u,v,y) {
    const [a,b,c,d]=outline,s=u/length,t=v/width;
    const westX=a[0]+(b[0]-a[0])*t,eastX=d[0]+(c[0]-d[0])*t;
    const westZ=a[1]+(b[1]-a[1])*t,eastZ=d[1]+(c[1]-d[1])*t;
    return [westX+(eastX-westX)*s,y,westZ+(eastZ-westZ)*s];
  }

  function exercisePoint(u,v) {
    const {x,z,heading}=exercise,c=Math.cos(heading),s=Math.sin(heading);
    return [x+c*u-s*v,z+s*u+c*v];
  }

  const [hoopX,,hoopZ]=courtPoint(.22,mid,0);
  const hoop=[hoopX,hoopZ];
  const obstacles=[hoop,...bars.map(([x,z])=>exercisePoint(x,z)),...stations.map(([x,z])=>exercisePoint(x,z))];

  function entries() {
    return [{id:'east-courts',kind:'eastCourts',cx:233,cz:-169,pts:outline}];
  }

  function applyGround(cats,park) {
    for (const [px,pz] of obstacles) {
      const left=Math.max(0,Math.floor((px-.37-park.x0)/park.mpp));
      const right=Math.min(park.w,Math.ceil((px+.37-park.x0)/park.mpp));
      const top=Math.max(0,Math.floor((pz-.37-park.z0)/park.mpp));
      const bottom=Math.min(park.h,Math.ceil((pz+.37-park.z0)/park.mpp));
      for (let row=top;row<bottom;row++)for(let col=left;col<right;col++) {
        const x=park.x0+(col+.5)*park.mpp,z=park.z0+(row+.5)*park.mpp,index=row*park.w+col;
        const category=cats[index]&31;
        if ((category===1 || category===7) && Math.hypot(px-x,pz-z)<.34) cats[index]=(cats[index]&96)|13;
      }
    }
  }

  function build(g) {
    const p=courtPoint,k=color;
    function surface(u0,v0,u1,v1,y,col) {
      g.quad(p(u0,v0,y),p(u0,v1,y),p(u1,v1,y),p(u1,v0,y),col,5);
    }
    function line(u,v,a,b) {
      const m=Math.hypot(a-u,b-v),dx=(b-v)*.031/m,dz=(u-a)*.031/m,y=.042;
      g.quad(p(u-dx,v-dz,y),p(u+dx,v+dz,y),p(a+dx,b+dz,y),p(a-dx,b-dz,y),k.paint,1);
    }
    function arc(u,v,ru,rv,end,segments) {
      let prev=[u+ru*Math.cos(-end),v+rv*Math.sin(-end)];
      for (let i=1;i<=segments;i++) {
        const a=end*(2*i/segments-1),next=[u+ru*Math.cos(a),v+rv*Math.sin(a)];
        line(...prev,...next);
        prev=next;
      }
    }
    surface(0,0,length,width,.022,k.asphalt);
    surface(.13,.13,11.17,width-.13,.031,k.court);
    surface(13.62,.13,length,width-.13,.031,k.court);
    for (const v of [.15,width-.15]) line(.15,v,11.17,v);
    for (const u of [.15,11.17,13.62]) line(u,.15,u,width-.15);
    for (const v of [mid-2.09,mid+2.09]) line(.15,v,5.33,v);
    line(5.33,mid-2.09,5.33,mid+2.09);
    arc(5.33,mid,1.75,1.91,Math.PI/2,20);
    arc(1.12,mid,6.07,5.92,1.70,38);

    g.beam(p(.22,mid,.05),p(.22,mid,2.40),.079,k.post,2);
    g.beam(p(.22,mid,2.39),p(1.29,mid,3.10),.058,k.post,2);
    const low=2.87,high=3.90,l=mid-.87,r=mid+.87;
    g.quad(p(1.30,l,low),p(1.30,l,high),p(1.30,r,high),p(1.30,r,low),k.glass,3);
    for (const [y,v0,v1] of [[low,l,r],[high,l,r],[3.64,mid-.25,mid+.25],[3.19,mid-.25,mid+.25]]) {
      g.beam(p(1.324,v0,y),p(1.324,v1,y),.021,k.paint,2,4);
    }
    for (const [v,y0,y1] of [[l,low,high],[r,low,high],[mid-.25,3.19,3.64],[mid+.25,3.19,3.64]]) {
      g.beam(p(1.324,v,y0),p(1.324,v,y1),.021,k.paint,2,4);
    }
    g.beam(p(1.30,mid,3.06),p(1.46,mid,3.06),.037,k.red,2,6);
    const ring=(a,y,rad)=>p(1.68+rad*Math.cos(a),mid+rad*Math.sin(a),y);
    for (let i=0;i<16;i++) {
      const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
      g.beam(ring(a,3.06,.227),ring(b,3.06,.227),.019,k.red,2,5);
      if (!(i%2))g.beam(ring(a,3.05,.222),ring(b,2.72,.148),.008,k.net,1,4);
    }

    const t=Khutorok.frame(g,exercise.x,exercise.z,exercise.heading);
    t.box(0,.007,0,9.13,.018,6.99,k.asphalt,5);
    for (const [u,v] of bars) {
      const high=u<0?2.56:1.30;
      t.beam([u,.025,v],[u,high,v],.062,k.post,2,6);
      t.beam([u,high-.13,v],[u,high-.048,v],.075,k.red,2,6);
    }
    for (const [u0,v0,u1,v1,y] of [[-2.95,-1.04,-.90,-1.04,2.47],[-2.95,1.15,-.90,1.15,2.47],[-2.95,-1.04,-2.95,1.15,2.47],
      [2.08,-1.3,3.53,-1.3,1.25],[2.08,.17,3.53,.17,1.25]]){
      t.beam([u0,y,v0],[u1,y,v1],.045,k.red,2,6);
    }
    for (let i=0;i<7;i++) {
      const y=.41+i*.267;
      t.beam([-.90,y,-1.04],[-.90,y,1.15],.031,k.post,2,5);
    }
    for (const [u,v] of stations) {
      t.beam([u,.08,v],[u,1.16,v],.064,k.red,2,6);
      t.beam([u,1.16,v],[u+.39,1.38,v],.037,k.post,2,5);
      t.beam([u-.18,.08,v],[u+.36,.08,v],.044,k.red,2,5);
      t.beam([u+.31,.08,v],[u+.31,.51,v],.034,k.red,2,5);
      t.box(u+.31,.50,v,.35,.082,.29,k.post,2);
    }
  }

  const api={outline,tour,hoop,entries,applyGround,build};
  if (typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.ParkEastCourts=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-facades.js ===
// Continuous building skins and the low approach wall, grouped for streaming.
(function (root) {
  'use strict';

  const SIZE=64, EPSILON=1e-7;
  const DEFAULT_WALL=[214,200,176], DEFAULT_ROOF=[120,70,60];
  const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const area=points=>points.reduce((sum,a,i)=>{
    const b=points[(i+1)%points.length];
    return sum+a[0]*b[1]-b[0]*a[1];
  },0)/2;

  function boundary(points) {
    const ring=points.filter((point,i)=>{
      const previous=points[(i+points.length-1)%points.length];
      return Math.hypot(point[0]-previous[0],point[1]-previous[1])>EPSILON;
    });
    for (let i=ring.length-1;i>=0 && ring.length>3;i--) {
      const a=ring[(i+ring.length-1)%ring.length], b=ring[i], c=ring[(i+1)%ring.length];
      if (Math.abs(turn(a,b,c))<EPSILON && (b[0]-a[0])*(b[0]-c[0])+(b[1]-a[1])*(b[1]-c[1])<=EPSILON) ring.splice(i,1);
    }
    return ring;
  }

  function roofTriangles(points) {
    const ring=boundary(points), result=[];
    if (area(ring)>0) ring.reverse();
    while (ring.length>3) {
      const ear=ring.findIndex((point,i)=>{
        const a=ring[(i+ring.length-1)%ring.length], c=ring[(i+1)%ring.length];
        if (turn(a,point,c)>=-EPSILON) return false;
        return !ring.some(p=>p!==a && p!==point && p!==c &&
          turn(a,point,p)<=EPSILON && turn(point,c,p)<=EPSILON && turn(c,a,p)<=EPSILON);
      });
      if (ear<0) break;
      result.push([ring[(ear+ring.length-1)%ring.length],ring[ear],ring[(ear+1)%ring.length]]);
      ring.splice(ear,1);
    }
    if (ring.length===3 && Math.abs(area(ring))>EPSILON) result.push(ring);
    return result;
  }

  function alleyEdge(alley) {
    return alley.slice(1).map((point,i,points)=>{
      const before=points[Math.max(0,i-1)],after=points[Math.min(points.length-1,i+1)];
      const dx=after[0]-before[0],dz=after[1]-before[1],d=Math.hypot(dx,dz)||1;
      return [point[0]-dz/d*7.5,point[1]+dx/d*7.5];
    });
  }

  function entries(park, finishes, detailedIds, separateRoof) {
    const excluded=new Set(detailedIds), sectors=new Map();
    park.buildings.forEach((building,index)=>{
      if (excluded.has(index) || building.pts.length<3) return;
      const center=building.pts.reduce(([x,z],p)=>[x+p[0]/building.pts.length,z+p[1]/building.pts.length],[0,0]);
      const ix=Math.floor(center[0]/SIZE),iz=Math.floor(center[1]/SIZE),id='facades-'+ix+'-'+iz;
      if (!sectors.has(id)) sectors.set(id,{id,kind:'facadeSector',cx:(ix+.5)*SIZE,cz:(iz+.5)*SIZE,loadRadius:0,buildings:[]});
      const sector=sectors.get(id);
      for (const [x,z] of building.pts) sector.loadRadius=Math.max(sector.loadRadius,Math.hypot(x-sector.cx,z-sector.cz));
      const [wall,roof]=finishes?.[index] || [DEFAULT_WALL,DEFAULT_ROOF];
      sector.buildings.push({index,pts:building.pts,h:building.h,wall:wall.map(c=>c/255),roof:roof.map(c=>c/255),noRoof:index===separateRoof});
    });
    const list=[...sectors.values()];
    if (park.approach?.alley?.length>=3) {
      const pts=alleyEdge(park.approach.alley),middle=pts[Math.floor(pts.length/2)];
      list.push({id:'approach-wall',kind:'approachWall',cx:middle[0],cz:middle[1],pts});
    }
    return list;
  }

  function shell(g,building) {
    const p=boundary(building.pts), {h,wall,roof,noRoof}=building, sign=area(p)>0 ? 1 : -1;
    const skirt=Math.min(.78,h), eave=Math.max(skirt,h-.15);
    const base=wall.map(c=>c*.68), trim=wall.map(c=>Math.min(1,c*1.12)), glass=wall.map(c=>c*.43);
    for (let i=0;i<p.length;i++) {
      const a=p[i],b=p[(i+1)%p.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
      if (len<EPSILON) continue;
      const ux=dx/len,uz=dz/len;
      const at=(s,y,out)=>[a[0]+ux*s+uz*out*sign,y,a[1]+uz*s-ux*out*sign];
      function face(x0,x1,y0,y1,color,mat=1,out=0) {
        if (y1-y0<EPSILON) return;
        const corners=[at(x0,y0,out),at(x1,y0,out),at(x1,y1,out),at(x0,y1,out)];
        if (sign>0) corners.reverse();
        g.quad(...corners,color,mat);
      }
      face(0,len,0,skirt,base);
      face(0,len,skirt,eave,wall);
      face(0,len,eave,h,trim);
      for (let y=1.63;y<eave-.37;y+=3.2) {
        const top=Math.min(eave-.11,y+1.51);
        for (let offset=.28;offset+.52<len-.18;offset+=2.4) {
          face(offset,Math.min(len-.18,offset+1.0),y,top,glass,3,.019);
        }
      }
    }
    if (!noRoof) roofTriangles(p).forEach(triangle=>{
      g.tri(...triangle.map(([x,z])=>[x,h,z]),roof,4);
    });
  }

  function buildSector(g,entry) {
    entry.buildings.forEach(building=>shell(g,building));
  }

  function buildApproachWall(g,{pts}) {
    const side=[.54,.53,.47], cap=[.65,.63,.57];
    const left=[],right=[];
    for (let i=0;i<pts.length;i++) {
      const [x,z]=pts[i],a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)];
      const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)||1;
      left.push([x-dz/len*.14,z+dx/len*.14]);
      right.push([x+dz/len*.14,z-dx/len*.14]);
    }
    const at=([x,z],y)=>[x,y,z];
    for (let i=1;i<pts.length;i++) {
      const a=left[i-1],b=left[i],c=right[i-1],d=right[i];
      g.quad(at(a,0),at(b,0),at(b,.58),at(a,.58),side,1);
      g.quad(at(d,0),at(c,0),at(c,.58),at(d,.58),side,1);
      g.quad(at(a,.58),at(b,.58),at(d,.58),at(c,.58),cap,1);
    }
    for (const i of [0,pts.length-1]) g.quad(at(left[i],0),at(right[i],0),at(right[i],.58),at(left[i],.58),side,1);
  }

  const api={entries,alleyEdge,buildSector,buildApproachWall,roofTriangles};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkFacades=api;
})(typeof window!=='undefined' ? window : globalThis);
;
// === park-meshes.js ===
// Small, reference-led mesh set. All dimensions are approximate within OSM footprints.
(function(root){
'use strict';
const TicketOffice=typeof module!=='undefined'&&module.exports?require('./park-ticket-office.js'):root.ParkTicketOffice;
const Transylvania=typeof module!=='undefined'&&module.exports?require('./park-transylvania.js'):root.ParkTransylvania;
const UpsideDownHouse=typeof module!=='undefined'&&module.exports?require('./park-upside-down-house.js'):root.ParkUpsideDownHouse;
const HouseSurroundings=typeof module!=='undefined'&&module.exports?require('./park-house-surroundings.js'):root.ParkHouseSurroundings;
const Veranda=typeof module!=='undefined'&&module.exports?require('./park-veranda.js'):root.ParkVeranda;
const AvenueTrain=typeof module!=='undefined'&&module.exports?require('./park-avenue-train.js'):root.ParkAvenueTrain;
const AvenueJunction=typeof module!=='undefined'&&module.exports?require('./park-avenue-junction.js'):root.ParkAvenueJunction;
const SafariAvenue=typeof module!=='undefined'&&module.exports?require('./park-safari-avenue.js'):root.ParkSafariAvenue;
const CentralAlley=typeof module!=='undefined'&&module.exports?require('./park-central-alley.js'):root.ParkCentralAlley;
const AvenuePicnic=typeof module!=='undefined'&&module.exports?require('./park-avenue-picnic.js'):root.ParkAvenuePicnic;
const ScannedLandmarks=typeof module!=='undefined'&&module.exports?require('./park-scanned-landmarks.js'):root.ParkScannedLandmarks;
const Khutorok=typeof module!=='undefined'&&module.exports?require('./park-khutorok.js'):root.ParkKhutorok;
const YeseninGarden=typeof module!=='undefined'&&module.exports?require('./park-yesenin-garden.js'):root.ParkYeseninGarden;
const GardenJunction=typeof module!=='undefined'&&module.exports?require('./park-garden-junction.js'):root.ParkGardenJunction;
const KhutorokLane=typeof module!=='undefined'&&module.exports?require('./park-khutorok-lane.js'):root.ParkKhutorokLane;
const Suspension=typeof module!=='undefined'&&module.exports?require('./park-suspension-bridge.js'):root.ParkSuspensionBridge;
const Zoo=typeof module!=='undefined'&&module.exports?require('./park-zoo.js'):root.ParkZoo;
const Outing=typeof module!=='undefined'&&module.exports?require('./park-outing.js'):root.ParkOuting;
const OutingMeshes=typeof module!=='undefined'&&module.exports?require('./park-outing-meshes.js'):root.ParkOutingMeshes;
const Island=typeof module!=='undefined'&&module.exports?require('./park-island.js'):root.ParkIsland;
const Administration=typeof module!=='undefined'&&module.exports?require('./park-administration.js'):root.ParkAdministration;
const RinkSite=typeof module!=='undefined'&&module.exports?require('./park-rink-site.js'):root.ParkRinkSite;
const ShoreRoof=typeof module!=='undefined'&&module.exports?require('./park-shore-roof.js'):root.ParkShoreRoof;
const Planetarium=typeof module!=='undefined'&&module.exports?require('./park-planetarium.js'):root.ParkPlanetarium;
const EastCourts=typeof module!=='undefined'&&module.exports?require('./park-east-courts.js'):root.ParkEastCourts;
const Facades=typeof module!=='undefined'&&module.exports?require('./park-facades.js'):root.ParkFacades;
const Venues=typeof module!=='undefined'&&module.exports?require('./park-venues.js'):root.ParkVenues;
const buildingIds=[2,3,4,5,6,7,16,26,47,48,49,50,67,68,76,77,81,94,113,115,122,123,125,126,128], rideIds=[0,1,2,3,6,8,9,17,23,25,26,27,28,29,36,45,46];
function facadeEntries(park,finishes){return Facades.entries(park,finishes,buildingIds,ShoreRoof.buildingIndex);}
// Placed and scaled to the stage rectangle marked in the user's plaza screenshot.
const plazaStageFootprint=[[49.93,-379.74],[44.53,-369.06],[50.08,-366.26],[55.48,-376.94]];
const bridgeLandingAxis=[[7.87,-432.91],[13.3,-406.85]];
const bridgeCityEnd=[-11.88,-527.76];
// Photo-led estimates: one undivided carriageway, two narrow side walks.
const bridgeSpec={roadWidth:6,walkWidth:1.6,walkRise:.18,rampLength:2.8};
function bridgeFrame(){
 const a=bridgeCityEnd,b=bridgeLandingAxis[0],length=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
 return {a,b,length,dx,dz,at:(s,l,y=0)=>{const x=a[0]+dx*s+dz*l,z=a[1]+dz*s-dx*l;return [x,terrainHeightBase(x,z)+y,z];},
  local:(x,z)=>({s:(x-a[0])*dx+(z-a[1])*dz,l:(x-a[0])*dz-(z-a[1])*dx})};
}
const rampLength=Math.hypot(bridgeLandingAxis[1][0]-bridgeLandingAxis[0][0],bridgeLandingAxis[1][1]-bridgeLandingAxis[0][1]);
const rampDirection=[(bridgeLandingAxis[1][0]-bridgeLandingAxis[0][0])/rampLength,(bridgeLandingAxis[1][1]-bridgeLandingAxis[0][1])/rampLength];
const rampCityS=(bridgeCityEnd[0]-bridgeLandingAxis[0][0])*rampDirection[0]+(bridgeCityEnd[1]-bridgeLandingAxis[0][1])*rampDirection[1];
const terrainSpec={anchor:bridgeLandingAxis[0],direction:rampDirection,cityS:rampCityS,parkS:rampLength,deckHeight:2};
function smooth01(t){t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);}
function terrainHeightBase(x,z){
 const s=(x-terrainSpec.anchor[0])*rampDirection[0]+(z-terrainSpec.anchor[1])*rampDirection[1];
 if(s<=rampCityS||s>=rampLength)return 0;
 const l=Math.abs((x-terrainSpec.anchor[0])*rampDirection[1]-(z-terrainSpec.anchor[1])*rampDirection[0]);
 const widening=smooth01((s+8)/10),core=7.5+8.5*widening,outer=9.5+12.5*widening;
 const lateral=1-smooth01((l-core)/(outer-core));
 const city=smooth01((s-rampCityS)/14),park=1-smooth01(s/rampLength);
 return terrainSpec.deckHeight*Math.min(city,park)*lateral;
}
function bridgeWalkRise(x,z){
 if(z<bridgeCityEnd[1]-2||z>bridgeLandingAxis[0][1]+2||x<bridgeCityEnd[0]-6||x>bridgeLandingAxis[0][0]+6)return 0;
 const f=bridgeFrame(),{s,l}=f.local(x,z),d=Math.abs(l),half=bridgeSpec.roadWidth/2;
 if(s<0||s>f.length||d<half+.20||d>half+bridgeSpec.walkWidth-.16)return 0;
 return .025+bridgeSpec.walkRise*Math.min(1,s/bridgeSpec.rampLength,(f.length-s)/bridgeSpec.rampLength);
}
function terrainHeight(x,z){
 const h=Suspension.height(x,z);
 return h??Outing.dockHeight(x,z)??(terrainHeightBase(x,z)+bridgeWalkRise(x,z));
}
function landingZone(x,z){
 const a=bridgeLandingAxis[0],b=bridgeLandingAxis[1],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
 const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
 const s=(x-a[0])*dx+(z-a[1])*dz,l=Math.abs((x-a[0])*dz-(z-a[1])*dx),half=3.2+.12*s;
 if(s>=0&&s<=25&&l<=half+4.05)return 'road';
 if(s>=1.5&&s<=23.5&&l>=half+4.45&&l<=half+((x-a[0])*dz-(z-a[1])*dx>0?13-.08*s:12-.05*s))return 'bed';
 return null;
}
const C={cream:[.80,.75,.63],trim:[.92,.89,.80],roof:[.28,.20,.16],glass:[.18,.30,.33],red:[.68,.12,.10],steel:[.57,.60,.58],gold:[.73,.53,.20],dark:[.12,.15,.15]};
function center(p){return p.reduce((a,b)=>[a[0]+b[0]/p.length,a[1]+b[1]/p.length],[0,0]);}
function venueGroups(park){
 const groups=new Map(),size=24;
 for(const entry of Venues.entries(park)){
  const x=Math.floor(entry.cx/size),z=Math.floor(entry.cz/size),id='venues:'+x+':'+z;
  if(!groups.has(id))groups.set(id,{id,kind:'venueGroup',cx:(x+.5)*size,cz:(z+.5)*size,loadRadius:28,members:[]});
  groups.get(id).members.push(entry);
 }
 return Array.from(groups.values());
}
function entries(park){
 const stageCenter=center(plazaStageFootprint);
 const shore=park.buildings[ShoreRoof.buildingIndex],shoreCenter=center(shore.pts);
 const b=park.buildings[123],c=center(b.pts),house={id:'b123',cx:c[0],cz:c[1],pts:b.pts,kind:'upsideDownHouse'};
 return buildingIds.map(i=>{const b=park.buildings[i],c=center(b.pts),kind=b.dome?'planetarium':i===2?'rinkSite':i===26?'administration':i===123?'upsideDownHouse':i===5?'policePost':i===6?'shoreMooring':i===122?'shoreTicket':i===4?'ticketOffice':i===7?'bikeCafe':i===49?'tutCoffee':i===81?'veranda':i===50?'verandaGazebo':'building';
  const e={id:'b'+i,cx:c[0],cz:c[1],kind:i===76?'gardenKiosk':i===94?'khutorokTerrace':i===125?'khutorok':i===115?'foodStalls':i===126?'gardenPavilion':i===128?'safariGate':i===68?'terracePavilion':i===67?'serviceKiosk':i===47?'alleyCafe':i===48?'arcade':i===77||i===113?'rideBooth':kind,pts:b.pts,h:i===123?6.8:i===81?7.46:i===3?7.2:b.h,style:i===3?'colonnade':'cafe'};
  if(i===68){e.mappedPts=b.pts;e.pts=AvenueJunction.pavilionFootprint(b.pts);const c=center(e.pts);e.cx=c[0];e.cz=c[1];}
  if(kind==='policePost'||kind==='shoreTicket')Object.assign(e,HouseSurroundings.layout(house,kind));
  if(kind==='shoreMooring'){
   const midpoint=HouseSurroundings.atPier(0,HouseSurroundings.pier.reach*.54);
   e.cx=midpoint.x;e.cz=midpoint.z;e.house=house;
  }
  return e;})
 .concat(rideIds.map(i=>{const r=park.rides[i],c=center(r.pts);
  const kind=i===3?'transylvania':i===1?'coaster':i===36?'carousel':i===0||i===2?'bumper':i===17?'train':i===26?'swingTower':i===27?'pendulum':'spinner';
  return {id:'r'+i,cx:i===46?AvenueJunction.gallery.x:i===45?AvenueJunction.play.x:i===8?CentralAlley.kiddie[0]:c[0],cz:i===46?AvenueJunction.gallery.z:i===45?AvenueJunction.play.z:i===8?CentralAlley.kiddie[1]:c[1],kind:i===46?'shootingGallery':i===45?'playground':i===8?'kiddieCarousel':i===23?'airTrack':i===28?'carCarousel':i===29?'toyCarousel':i===36?'weddingCarousel':kind,pts:r.pts};}))
 .concat([{id:'plaza-stage',cx:stageCenter[0],cz:stageCenter[1],kind:'plazaStage',pts:plazaStageFootprint},
  {id:'shore-roof',cx:shoreCenter[0],cz:shoreCenter[1],kind:'shoreRoof',pts:shore.pts,h:shore.h},
  {id:'gagarin-bust',cx:Planetarium.bust.x,cz:Planetarium.bust.z,kind:'gagarinBust'},
  {id:'entrance-landing',cx:10.6,cz:-419.9,kind:'bridgeLanding',pts:bridgeLandingAxis},
  {id:'central-alley',cx:24,cz:-337,kind:'centralAlley',pts:CentralAlley.bed},
  {id:'central-west',cx:12,cz:-329,kind:'centralWest',pts:CentralAlley.westBed},
  {id:'main-avenue',cx:28,cz:-299,kind:'mainAvenue',pts:CentralAlley.continuationBed},
  {id:'avenue-junction',cx:40,cz:-240,kind:'avenueJunction',pts:[[-1,-248],[94,-253],[94,-219],[12,-219]]},
  {id:'safari-avenue',cx:56,cz:-190,kind:'safariAvenue',pts:[[31,-216],[72,-216],[72,-152],[31,-152]]}]).concat(ScannedLandmarks.entries(),AvenuePicnic.entries(),Khutorok.entries(),YeseninGarden.entries(),GardenJunction.entries(),KhutorokLane.entries(),Suspension.entries(),OutingMeshes.entries(),EastCourts.entries(),venueGroups(park));
}
function modelFootprint(entry){
 if(entry.kind==='upsideDownHouse')return UpsideDownHouse.footprint(entry);
 if(entry.kind==='policePost'||entry.kind==='shoreTicket')return HouseSurroundings.footprint(entry);
 if(entry.kind==='verandaGazebo')return Veranda.footprint(entry);
 return CentralAlley.footprint(entry);
}
function shadowCasters(park,models){
 const details=new Map(models.map(entry=>[entry.id,entry]));
 const casters=park.buildings.flatMap((building,i)=>{
  const id='b'+i, detail=details.get(id);
  if(detail?.kind==='rinkSite'||detail?.kind==='shoreMooring'||detail?.kind==='planetarium')return [];
  let h=detail?.h??building.h;
  if(i===ShoreRoof.buildingIndex)h+=1.2;
  if(detail?.kind==='administration')h=4.85;
  return [{id,h,pts:detail?modelFootprint(detail):building.pts}];
 });
 const {dome,porch,bust}=Planetarium,c=Math.cos(dome.heading),s=Math.sin(dome.heading);
 const at=(u,v)=>[dome.x+c*u-s*v,dome.z+s*u+c*v];
 const ring=Array.from({length:24},(_,i)=>{
  const a=i*Math.PI/12;
  return [dome.x+Math.cos(a)*dome.radius,dome.z+Math.sin(a)*dome.radius];
 });
 casters.push({id:'b16',pts:ring,h:6.8},
  {id:'planetarium-entry',pts:[at(-porch.halfWidth,porch.front),at(porch.halfWidth,porch.front),at(porch.halfWidth,porch.back),at(-porch.halfWidth,porch.back)],h:porch.height},
  {id:'gagarin-bust',pts:[[bust.x-.4,bust.z-.4],[bust.x+.4,bust.z-.4],[bust.x+.4,bust.z+.4],[bust.x-.4,bust.z+.4]],h:2.4});
 return casters;
}
function forestEntries(trees){
 const sectors=new Map();
 for(const t of trees){
  const ix=Math.floor(t[0]/64),iz=Math.floor(t[1]/64),id='forest:'+ix+','+iz;
  if(!sectors.has(id))sectors.set(id,{id,cx:(ix+.5)*64,cz:(iz+.5)*64,kind:'forest',trees:[]});
  sectors.get(id).trees.push(t);
 }
 return [...sectors.values()];
}
function bridgeEntries(park){
 const road=park.bridges.find(b=>b.osm_id===27081408),f=bridgeFrame();
 return park.bridges.filter(b=>b.osm_id===176130545||b.osm_id===176130547).map(b=>{
  const side=Math.sign(f.local(...b.pts[0]).l),c=f.at(f.length/2,side*(bridgeSpec.roadWidth+bridgeSpec.walkWidth)/2);
  return {id:'bridge:'+b.osm_id,cx:c[0],cz:c[2],kind:'bridgeRails',pts:b.pts,width:bridgeSpec.walkWidth,side,road:road.pts[0]};
 });
}
function applyBridgeGround(cats,park){
 const f=bridgeFrame(),inner=bridgeSpec.roadWidth/2+.10,outer=bridgeSpec.roadWidth/2+bridgeSpec.walkWidth;
 const x0=Math.max(0,Math.floor((Math.min(f.a[0],f.b[0])-10-park.x0)/park.mpp)),x1=Math.min(park.w-1,Math.ceil((Math.max(f.a[0],f.b[0])+10-park.x0)/park.mpp));
 const z0=Math.max(0,Math.floor((f.a[1]-3-park.z0)/park.mpp)),z1=Math.min(park.h-1,Math.ceil((f.b[1]+3-park.z0)/park.mpp));
 for(let iz=z0;iz<=z1;iz++)for(let ix=x0;ix<=x1;ix++){
  const x=park.x0+(ix+.5)*park.mpp,z=park.z0+(iz+.5)*park.mpp,{s,l}=f.local(x,z),d=Math.abs(l),index=iz*park.w+ix;
  if(s<0||s>f.length||d>8.5)continue;
  const flags=cats[index]&64,cat=cats[index]&31;
  if(d<=outer+.20){
   const wall=Math.abs(d-outer)<.20||(s>1.8&&s<f.length-1.8&&Math.abs(d-inner)<.18);
   cats[index]=flags|(wall?13:d<inner?3:2);
  }else if(s>14&&s<f.length-5&&(cat===2||cat===3))cats[index]=flags|4;
 }
}
function Geometry(){this.data=[];}
Geometry.prototype.tri=function(a,b,c,color,mat){
 const u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i]);
 let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n);
 if(l<1e-8)return;n=n.map(x=>x/l);
 for(const p of [a,b,c])this.data.push(...p,...n,...color,mat||0);
};
Geometry.prototype.quad=function(a,b,c,d,col,mat){this.tri(a,b,c,col,mat);this.tri(a,c,d,col,mat);};
Geometry.prototype.box=function(x,y,z,w,h,d,col,mat){
 const a=[x-w/2,y,z-d/2],b=[x+w/2,y,z-d/2],c=[x+w/2,y,z+d/2],e=[x-w/2,y,z+d/2];
 const up=p=>[p[0],p[1]+h,p[2]],p=[a,b,c,e];
 for(let i=0;i<4;i++)this.quad(p[(i+1)%4],p[i],up(p[i]),up(p[(i+1)%4]),col,mat);
 this.quad(up(a),up(e),up(c),up(b),col,mat);this.quad(a,b,c,e,col,mat);
};
Geometry.prototype.beam=function(a,b,r,col,mat,sides=6){
 const d=b.map((v,i)=>v-a[i]),len=Math.hypot(...d);if(len<1e-8)return;
 const t=d.map(v=>v/len),axis=Math.abs(t[1])<.9?[0,1,0]:[1,0,0];
 let u=[t[1]*axis[2]-t[2]*axis[1],t[2]*axis[0]-t[0]*axis[2],t[0]*axis[1]-t[1]*axis[0]],ul=Math.hypot(...u);u=u.map(v=>v/ul);
 const v=[t[1]*u[2]-t[2]*u[1],t[2]*u[0]-t[0]*u[2],t[0]*u[1]-t[1]*u[0]];
 const ring=(p,k)=>p.map((n,i)=>n+r*(u[i]*Math.cos(k*2*Math.PI/sides)+v[i]*Math.sin(k*2*Math.PI/sides)));
 for(let i=0;i<sides;i++)this.quad(ring(a,i),ring(a,i+1),ring(b,i+1),ring(b,i),col,mat);
};
function forest(g,e){
 const branches=new Geometry();
 let branchWidth=0;
 for(const [x,z,h,cr] of e.trees){
  const base=terrainHeight(x,z),height=h*.46,radius=.10+cr*.028;
  const seed=Math.sin(x*12.9898+z*78.233)*43758.5453,angle=(seed-Math.floor(seed))*Math.PI*2;
  const bark=Math.sin(x+z)>.72?[.54,.52,.46]:[.30,.25,.19];
  const lean=[Math.cos(angle)*.28,Math.sin(angle)*.28];
  const ring=(a,y,r)=>[x+Math.cos(a)*r+lean[0]*y/height,base+y,z+Math.sin(a)*r+lean[1]*y/height];
  for(let i=0;i<8;i++){
   const a=angle+i*Math.PI/4,b=angle+(i+1)*Math.PI/4;
   g.quad(ring(b,0,radius*1.25),ring(a,0,radius*1.25),ring(a,height,radius*.45),ring(b,height,radius*.45),bark,5);
  }
  const branchRadius=radius*.43;
  branchWidth=Math.max(branchWidth,2*branchRadius);
  for(let i=0;i<3;i++){
   const a=angle+i*Math.PI*2/3;
   branches.beam([x+lean[0]*.75,base+height*.75,z+lean[1]*.75],
    [x+Math.cos(a)*cr*.55,base+h*(.58+i*.055),z+Math.sin(a)*cr*.55],branchRadius,bark,5,5);
  }
 }
 // Both detail levels share the same trunk vertices and one GPU buffer.
 g.forestLod={trunkVertices:g.data.length/10,branchWidth};
 g.branchData=branches.data;
}
function bridgeRails(g,e){
 const f=bridgeFrame(),len=f.length,stone=[.56,.54,.48],white=[.86,.87,.82],inner=bridgeSpec.roadWidth/2+.10,outer=bridgeSpec.roadWidth/2+bridgeSpec.walkWidth;
 const at=(s,l,y)=>f.at(s,e.side*l,y),rise=s=>.025+bridgeSpec.walkRise*Math.min(1,s/bridgeSpec.rampLength,(len-s)/bridgeSpec.rampLength);
 // Both walks stay parallel to the road, including at the ends of the bridge.
 for(let s=0;s<len;s+=1.5){
  const end=Math.min(len,s+1.5);
  const shade=.93+.10*((Math.sin(s*14.3)+1)/2);
  g.quad(at(s,inner+.10,rise(s)),at(end,inner+.10,rise(end)),at(end,outer-.16,rise(end)),at(s,outer-.16,rise(s)),[.61,.59,.54].map(v=>v*shade),1);
 }
 for(const edge of [inner,outer]){
  const outside=edge===outer,start=outside?0:1.8,stop=outside?len:len-1.8,half=outside?.16:.10,top=outside?.34:.22;
  for(let s=start;s<stop;s+=1.5){
   const end=Math.min(stop,s+1.5);
   g.quad(at(s,edge-half,.02),at(end,edge-half,.02),at(end,edge-half,top),at(s,edge-half,top),stone,1);
   g.quad(at(end,edge+half,.02),at(s,edge+half,.02),at(s,edge+half,top),at(end,edge+half,top),stone,1);
   g.quad(at(s,edge-half,top),at(end,edge-half,top),at(end,edge+half,top),at(s,edge+half,top),white,1);
   g.beam(at(s,edge,1.01),at(end,edge,1.01),.032,white,2,6);
   g.beam(at(s,edge,top+.05),at(end,edge,top+.05),.020,white,2,5);
  }
  const pitch=outside?3.24:1.94;
  for(let base=start;base<stop;base+=pitch){
   const end=Math.min(stop,base+pitch);
   if(outside){
    // Rough stone pilasters and the light concrete cap extend beyond the panel.
    const width=Math.min(.40,end-base),l=edge-.012;
    const face=(s,y)=>at(s,l-.18,y);
    g.beam(at(base+width/2,l,.24),at(base+width/2,l,.94),.223,stone,1,4);
    g.quad(face(base,.88),face(base+width,.88),face(base+width,.98),face(base,.98),white,1);
   }else g.beam(at(base,edge,.22),at(base,edge,1.05),.032,white,2,5);
   // The road-facing railing has the same narrow overlapping hoops as the outer panels.
   const height=outside?.66:.63;
   for(let s=base+(outside?.58:.34);s<end-.23;s+=.62){
    const r=Math.min(.36,s-base,end-s);
    if(r<.19)continue;
    const arc=(angle,inset)=>at(s+(r-inset)*Math.cos(angle),edge,height+(.34-inset)*Math.sin(angle));
    for(let k=0;k<16;k++){
     const a=k*Math.PI/8,b=(k+1)*Math.PI/8;
     g.quad(arc(b,0),arc(a,0),arc(a,.025),arc(b,.025),white,2);
    }
   }
  }
 }
}
function edgeFrame(p,i){const a=p[i],b=p[(i+1)%p.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);return {a,b,len,ux:(b[0]-a[0])/len,uz:(b[1]-a[1])/len};}
function building(g,e){
 const p=e.pts,h=e.h,c=[e.cx,e.cz];
 let area=0;for(let i=0;i<p.length;i++)area+=p[i][0]*p[(i+1)%p.length][1]-p[(i+1)%p.length][0]*p[i][1];
 const sign=area>0?1:-1;
 for(let i=0;i<p.length;i++){
  const f=edgeFrame(p,i),a=f.a,b=f.b;if(!f.len)continue;
  g.quad([a[0],0,a[1]],[b[0],0,b[1]],[b[0],h,b[1]],[a[0],h,a[1]],C.cream,1);
  const at=(s,y,out=.025)=>[a[0]+f.ux*s+f.uz*out*sign,y,a[1]+f.uz*s-f.ux*out*sign];
  g.beam(at(0,.32),at(f.len,.32),.20,C.dark,2,4);
  g.beam(at(0,h),at(f.len,h),.18,C.trim,0,4);
  const levels=e.style==='colonnade'?[1.3,5.0]:[1.1];
  for(const y of levels)for(let s=1.1;s<f.len-1;s+=2.6){
   const w=Math.min(1.5,f.len-s-.4),top=Math.min(y+1.9,h-.45);
   g.quad(at(s,y),at(s+w,y),at(s+w,top),at(s,top),C.glass,3);
   g.beam(at(s,y,.06),at(s,top,.06),.055,C.trim,0,4);g.beam(at(s+w,y,.06),at(s+w,top,.06),.055,C.trim,0,4);
   g.beam(at(s,y,.06),at(s+w,y,.06),.07,C.trim,0,4);g.beam(at(s,top,.06),at(s+w,top,.06),.07,C.trim,0,4);
   g.beam(at(s+w*.5,y,.07),at(s+w*.5,top,.07),.035,C.trim,0,4);
  }
  if(i===0 && f.len>3){
   const mid=f.len*.5,w=.85;
   g.quad(at(mid-w,.12,.09),at(mid+w,.12,.09),at(mid+w,2.6,.09),at(mid-w,2.6,.09),C.glass,3);
   for(const side of [-1,1])g.beam(at(mid+side*w,.1,.12),at(mid+side*w,2.6,.12),.08,C.trim,0,4);
   g.beam(at(mid-w,2.6,.12),at(mid+w,2.6,.12),.08,C.trim,0,4);
   g.beam(at(mid,.1,.12),at(mid,2.6,.12),.04,C.trim,0,4);
   g.beam(at(mid-.12,.9,.16),at(mid-.12,1.25,.16),.025,C.gold,2);
  }
  if(e.style==='colonnade'){
   for(let s=.5;s<f.len;s+=3)g.beam(at(s,0,.55),at(s,h,.55),.19,C.trim,0,8);
   g.beam(at(0,4.1,.22),at(f.len,4.1,.22),.25,C.trim,0,4);
   g.beam(at(0,h+.8),at(f.len,h+.8),.06,C.trim,0,4);
   for(let s=0;s<f.len;s+=.65)g.beam(at(s,h),at(s,h+.8),.045,C.trim,0,4);
  } else {
   // Deep fascia and a raised roof, rather than a flat point-cloud slab.
   g.tri([a[0],h,a[1]],[c[0],h+1.7,c[1]],[b[0],h,b[1]],C.roof,4);
  }
  if(e.style==='colonnade')g.tri([a[0],h,a[1]],[c[0],h,c[1]],[b[0],h,b[1]],C.roof,4);
 }
}
// Four mapped corners keep both structures aligned with their real footprints.
function footprintPoint(p,u,v,y){
 const front=[p[0][0]*(1-u)+p[1][0]*u,p[0][1]*(1-u)+p[1][1]*u];
 const back=[p[3][0]*(1-u)+p[2][0]*u,p[3][1]*(1-u)+p[2][1]*u];
 return [front[0]*(1-v)+back[0]*v,y,front[1]*(1-v)+back[1]*v];
}
function bikeCafe(g,e){
 // The mapped west edge faces the bridge landing and the open plaza.
 const p=e.pts,at=(u,v,y)=>footprintPoint(p,u,v,y),wall=[.58,.38,.26],wood=[.19,.18,.18],roof=[.16,.17,.17],slate=[.22,.23,.23];
 for(const [u0,v0,u1,v1] of [[0,0,1,0],[1,0,1,1],[1,1,0,1],[0,1,0,0]])
  g.quad(at(u0,v0,0),at(u1,v1,0),at(u1,v1,3.35),at(u0,v0,3.35),wall,1);
 for(const v of [0,1])g.tri(at(0,v,3.35),at(.5,v,6.1),at(1,v,3.35),wood,1);
 g.quad(at(-.055,-.045,3.35),at(.5,-.045,6.35),at(.5,1.045,6.35),at(-.055,1.045,3.35),roof,4);
 g.quad(at(.5,-.045,6.35),at(1.055,-.045,3.35),at(1.055,1.045,3.35),at(.5,1.045,6.35),slate,4);
 for(const v of [-.045,1.045])for(const u of [-.055,.5,1.055]){
  const y=u===.5?6.35:3.35;
  g.beam(at(u,v,y),at(u,v===-.045?1.045:-.045,y),.07,C.dark,2,4);
 }
 const front=(u,y)=>at(u,-.012,y);
 // Horizontal timber courses and a dark sign fascia follow the supplied cafe photos.
 for(let y=.28;y<3.3;y+=.3)g.beam(front(0,y),front(1,y),.035,[.7,.48,.32],2,4);
 g.quad(front(.04,2.9),front(.95,2.9),front(.95,3.25),front(.04,3.25),C.dark,1);
 // Service windows, an open-looking doorway and a modest bicycle sign.
 for(const [u0,u1] of [[.08,.34],[.66,.94]]){
  g.quad(front(u0,1.05),front(u1,1.05),front(u1,2.72),front(u0,2.72),C.glass,3);
  for(const u of [u0,u1])g.beam(front(u,1.05),front(u,2.72),.055,C.trim,2,4);
  g.beam(front(u0,2.72),front(u1,2.72),.07,C.trim,2,4);
  g.beam(front((u0+u1)/2,1.05),front((u0+u1)/2,2.72),.035,C.trim,2,4);
 }
 g.quad(front(.405,.08),front(.595,.08),front(.595,2.95),front(.405,2.95),wood,1);
 const door=(u,y)=>at(u,-.02,y);
 for(const [u0,u1] of [[.425,.49],[.51,.575]]){
  g.quad(door(u0,.85),door(u1,.85),door(u1,2.62),door(u0,2.62),C.glass,3);
  for(const u of [u0,u1])g.beam(door(u,.12),door(u,2.85),.055,C.trim,2,4);
  g.beam(door(u0,.85),door(u1,.85),.05,C.trim,2,4);
  g.beam(door(u0,2.62),door(u1,2.62),.05,C.trim,2,4);
 }
 for(const u of [.405,.5,.595])g.beam(door(u,.08),door(u,2.95),.065,C.trim,2,4);
 g.beam(door(.405,2.95),door(.595,2.95),.09,C.trim,2,4);
 for(const u of [.485,.515])g.beam(door(u,1.1),door(u,1.45),.025,C.gold,2,4);
 g.beam(front(.09,3.05),front(.36,3.05),.12,C.dark,2,4);
 for(const u of [.15,.28])for(let i=0;i<12;i++){
  const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
  g.beam(front(u+Math.cos(a)*.047,2.58+Math.sin(a)*.20),front(u+Math.cos(b)*.047,2.58+Math.sin(b)*.20),.018,C.trim,2,4);
 }
 g.beam(front(.15,2.58),front(.215,2.77),.018,C.trim,2,4);
 g.beam(front(.215,2.77),front(.28,2.58),.018,C.trim,2,4);
 // Two staggered rows fit ten parked bicycles on the shorter plaza frontage.
 const bikeSlots=[[.10,-.075],[.23,-.075],[.77,-.075],[.90,-.075],
  [.10,-.15],[.23,-.15],[.36,-.15],[.64,-.15],[.77,-.15],[.90,-.15]];
 bikeSlots.forEach(([u,v],i)=>{
  const q=(du,y)=>at(u+du,v,y),frame=i%3===0?[.56,.16,.20]:i%3===1?[.20,.35,.45]:[.25,.28,.22];
  for(const wheel of [-.055,.055])for(let k=0;k<12;k++){
   const a=k*Math.PI/6,b=(k+1)*Math.PI/6;
   g.beam(q(wheel+Math.cos(a)*.032,.42+Math.sin(a)*.34),q(wheel+Math.cos(b)*.032,.42+Math.sin(b)*.34),.018,C.dark,2,4);
  }
  g.beam(q(-.055,.42),q(-.018,.83),.026,frame,2,4);
  g.beam(q(-.018,.83),q(.012,.42),.026,frame,2,4);
  g.beam(q(.012,.42),q(-.055,.42),.026,frame,2,4);
  g.beam(q(-.018,.83),q(.055,.42),.025,frame,2,4);
  g.beam(q(.055,.42),q(.038,.87),.026,frame,2,4);
  g.beam(q(-.038,.87),q(.004,.87),.035,C.dark,2,4);
  g.beam(q(.025,.89),q(.065,.89),.033,C.dark,2,4);
 });
}
function tutCoffee(g,e){
 // The short west gable faces the bridge descent; the long timber wall faces the park.
 const at=(u,v,y)=>footprintPoint(e.pts,u,v,y);
 const cream=[.78,.78,.72],timber=[.23,.17,.14],roof=[.13,.14,.14],glass=[.11,.18,.20];
 const walls=[[0,0,1,0,cream],[1,0,1,1,timber],[1,1,0,1,timber],[0,1,0,0,timber]];
 for(const [u0,v0,u1,v1,color] of walls)
  g.quad(at(u0,v0,0),at(u1,v1,0),at(u1,v1,3.2),at(u0,v0,3.2),color,1);
 for(const v of [0,1])g.tri(at(0,v,3.2),at(.5,v,4.85),at(1,v,3.2),v===0?cream:timber,1);
 g.quad(at(-.07,-.035,3.18),at(.5,-.035,5),at(.5,1.035,5),at(-.07,1.035,3.18),roof,4);
 g.quad(at(.5,-.035,5),at(1.07,-.035,3.18),at(1.07,1.035,3.18),at(.5,1.035,5),[.18,.18,.17],4);
 for(let y=.3;y<3.2;y+=.32)
  for(const u of [-.012,1.012])g.beam(at(u,0,y),at(u,1,y),.025,[.34,.25,.20],2,4);
 const front=(u,y)=>at(u,-.022,y),pane=(u,y)=>at(u,-.03,y);
 g.quad(front(.29,.1),front(.71,.1),front(.71,2.72),front(.29,2.72),[.12,.12,.12],1);
 for(const [u0,u1] of [[.32,.49],[.51,.68]]){
  g.quad(pane(u0,.65),pane(u1,.65),pane(u1,2.55),pane(u0,2.55),glass,3);
  for(const u of [u0,u1])g.beam(pane(u,.12),pane(u,2.68),.045,[.55,.57,.55],2,4);
  g.beam(pane(u0,2.55),pane(u1,2.55),.05,[.55,.57,.55],2,4);
 }
 g.beam(pane(.29,2.72),pane(.71,2.72),.07,[.62,.63,.61],2,4);
 for(const u of [.485,.515])g.beam(pane(u,1.15),pane(u,1.45),.022,[.76,.72,.58],2,4);
 // Block lettering keeps the photographed "ТУТ" sign readable without a texture.
 const sign=(u,y)=>at(u,-.028,y),ink=[.08,.10,.10];
 for(const c of [.34,.66]){
  g.beam(sign(c-.075,4.03),sign(c+.075,4.03),.055,ink,2,4);
  g.beam(sign(c,4.03),sign(c,3.52),.055,ink,2,4);
 }
 g.beam(sign(.44,4.03),sign(.50,3.69),.052,ink,2,4);
 g.beam(sign(.56,4.03),sign(.50,3.69),.052,ink,2,4);
 g.beam(sign(.50,3.69),sign(.48,3.51),.052,ink,2,4);
 // A service window and horizontal boards distinguish the long park-side wall.
 const side=(v,y)=>at(1.018,v,y);
 g.quad(side(.47,1.03),side(.84,1.03),side(.84,2.57),side(.47,2.57),glass,3);
 for(const v of [.47,.84])g.beam(side(v,1.03),side(v,2.57),.065,[.52,.45,.37],2,4);
 g.beam(side(.47,2.57),side(.84,2.57),.07,[.52,.45,.37],2,4);
 g.box(...at(-.13,.14,.02),.62,2.25,.78,[.23,.38,.48],1);
}
function bridgeLanding(g){
 const a=bridgeLandingAxis[0],b=bridgeLandingAxis[1],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
 const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
 const at=(s,l,y)=>{const x=a[0]+dx*s+dz*l,z=a[1]+dz*s-dx*l;return [x,y+terrainHeight(x,z),z];};
 const half=s=>3.2+.12*s,hash=(s,t,side)=>{const n=Math.sin(s*78.233+t*19.19+side*31.71)*43758.5453;return n-Math.floor(n);};
 // The bars cross only the two pedestrian shoulders, leaving the centre lane open.
 for(const side of [-1,1])for(let s=0;s<25;s+=2){
  const e=Math.min(s+2,25);
  g.quad(at(s,side*half(s),.025),at(e,side*half(e),.025),
   at(e,side*(half(e)+4.05),.025),at(s,side*(half(s)+4.05),.025),[.34,.34,.33],1);
 }
 for(const side of [-1,1])for(let s=1.3;s<25;s+=1.65){
  const inner=side*(half(s)+.12),outer=side*(half(s)+4.05);
  g.quad(at(s,inner,.055),at(s+.68,inner,.055),at(s+.68,outer,.055),at(s,outer,.055),[.84,.84,.81],1);
 }
 for(const side of [-1,1]){
  const inner=s=>half(s)+4.45,outer=s=>half(s)+(side>0?13-.08*s:12-.05*s);
  const soil=side>0?[.35,.32,.27]:[.31,.31,.24];
  for(let s=1.5;s<23.5;s+=2){
   const e=Math.min(s+2,23.5);
   g.quad(at(s,side*inner(s),.22),at(e,side*inner(e),.22),
    at(e,side*outer(e),.7),at(s,side*outer(s),.7),soil,1);
   g.quad(at(s,side*inner(s),0),at(e,side*inner(e),0),
    at(e,side*inner(e),.22),at(s,side*inner(s),.22),[.48,.46,.40],1);
   g.quad(at(e,side*outer(e),0),at(s,side*outer(s),0),
    at(s,side*outer(s),.7),at(e,side*outer(e),.7),[.44,.43,.38],1);
  }
  for(let s=1.5;s<23.5;s+=.8){
   const e=Math.min(s+.8,23.5),in0=side*inner(s),in1=side*inner(e),out0=side*outer(s),out1=side*outer(e);
   g.beam(at(s,in0,.20),at(e,in1,.20),.16,[.51,.49,.43],2,5);
   g.beam(at(s,out0,.52),at(e,out1,.52),.17,[.48,.46,.40],2,5);
   g.beam(at(s,side*(inner(s)+.55),.42),at(e,side*(inner(e)+.55),.42),.19,[.16,.31,.13],2,5);
  }
  for(let s=3;s<22;s+=1.25)for(let t=.18;t<.95;t+=.19){
   const l=inner(s)+(outer(s)-inner(s))*t,q=at(s,side*l,.22+.48*t),h=hash(s,t,side);
   if(h<.38){
    const stone=side>0?[.52,.49,.45]:[.50,.48,.42];
    g.box(q[0],q[1],q[2],.35+h*.65,.14+h*.24,.38+h*.45,stone,1);
   }else if(h<.59){
    g.box(q[0],q[1],q[2],.48,.56,.52,side>0?[.38,.48,.35]:[.25,.42,.20],1);
   }else{
    g.beam(q,at(s,side*l,q[1]+.5),.025,[.22,.38,.17],2,4);
    g.box(q[0],q[1]+.42,q[2],.36,.20,.36,
     side>0?(h>.78?[.82,.81,.75]:[.67,.41,.47]):(h>.78?[.87,.58,.16]:[.76,.73,.20]),1);
   }
  }
  for(const s of [5,10,16,21]){
   const q=at(s,side*(outer(s)-1.7),.62),t=hash(s,1,side);
   g.box(q[0],q[1],q[2],1.4+t*.6,1.0+t*.7,1.4+t*.6,[.20+t*.08,.34+t*.10,.17],1);
  }
  if(side<0){
   for(let i=0;i<8;i++){
    const s=8+i*.65,q=at(s,side*(outer(s)-2.8+(i%3)*.42),.55);
    g.box(q[0],q[1],q[2],.65+(i%2)*.25,.42+(i%4)*.18,.6,[.55,.53,.48],1);
   }
  }else{
   const c=at(10,inner(10)+3.5,.48);
   for(let i=0;i<9;i++){
    const theta=i*2*Math.PI/9,tip=[c[0]+Math.cos(theta)*1.35,1.12,c[2]+Math.sin(theta)*1.35];
    g.beam(c,tip,.12,[.33,.47,.42],2,5);
   }
  }
 }
}
function plazaStage(g,e){
 // The western edge turns slightly toward the bridge; the open arch faces it.
 const p=e.pts;
 const at=(u,v,y)=>footprintPoint(p,u,v,y),fascia=[.57,.60,.30],red=[.55,.12,.10];
 g.quad(at(0,0,1.05),at(1,0,1.05),at(1,1,1.05),at(0,1,1.05),C.dark,1);
 for(const [u0,v0,u1,v1] of [[0,0,1,0],[1,0,1,1],[1,1,0,1],[0,1,0,0]])
  g.quad(at(u0,v0,.08),at(u1,v1,.08),at(u1,v1,1.05),at(u0,v0,1.05),fascia,1);
 // Red backdrop and pale lower banner sit behind an open arched canopy.
 g.quad(at(.07,.85,1.08),at(.93,.85,1.08),at(.93,.85,5.25),at(.07,.85,5.25),red,1);
 g.quad(at(.07,.846,1.14),at(.93,.846,1.14),at(.93,.846,1.85),at(.07,.846,1.85),fascia,1);
 for(let i=0;i<12;i++){
  const a=i*Math.PI/6;
  g.beam(at(.28+Math.cos(a)*.07,.83,3.75+Math.sin(a)*.74),at(.28+Math.cos(a+.18)*.07,.83,3.75+Math.sin(a+.18)*.74),.035,C.gold,2,4);
 }
 for(const y of [4.15,3.72,3.28])g.beam(at(.43,.83,y),at(y===4.15?.79:.70,.83,y),.055,C.trim,2,4);
 const arch=(u,v)=>at(u,v,1.08+6.65*Math.pow(Math.max(0,Math.sin(Math.PI*u)),.78));
 for(const v of [-.06,.25,.55,.92]){
  for(let i=0;i<32;i++)g.beam(arch(i/32,v),arch((i+1)/32,v),.11,C.dark,2,6);
  for(const u of [0,1])g.beam(at(u,v,1.05),arch(u,v),.10,C.steel,2,6);
 }
 for(const u of [.08,.24,.5,.76,.92])g.beam(arch(u,-.06),arch(u,.92),.09,C.steel,2,6);
 for(const u of [.12,.88])for(let i=0;i<7;i++){
  const a=u+i*.018,b=a+.012;
  g.quad(arch(a,-.04),arch(b,-.04),arch(b,.91),arch(a,.91),i%2?C.steel:C.trim,4);
 }
 g.quad(at(.965,.32,1.05),at(.965,.91,1.05),at(.965,.91,4.7),at(.965,.32,4.7),C.steel,1);
}
function bumper(g,e){
 const p=e.pts,c=[e.cx,e.cz],h=4.2;
 for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length];
  g.tri([a[0],.16,a[1]],[b[0],.16,b[1]],[c[0],.16,c[1]],C.dark);
  g.beam([a[0],0,a[1]],[a[0],h,a[1]],.13,C.steel,2);
  g.beam([a[0],h,a[1]],[b[0],h,b[1]],.15,C.steel,2);
  g.tri([a[0],h,a[1]],[c[0],h+1.8,c[1]],[b[0],h,b[1]],i%2?C.red:C.trim,4);
  const f=edgeFrame(p,i);
  for(let s=0;s<f.len;s+=2.2){const x=a[0]+f.ux*s,z=a[1]+f.uz*s;g.beam([x,0,z],[x,1,z],.045,C.steel,2);}
  g.beam([a[0],1,a[1]],[b[0],1,b[1]],.05,C.steel,2);
 }
 // Cars are intentionally static, on the existing non-walkable ride footprint.
 for(let i=0;i<6;i++){
  const a=i*Math.PI/3,x=e.cx+Math.cos(a)*3,z=e.cz+Math.sin(a)*2;
  g.box(x,.25,z,1.4,.4,2.1,i%2?C.red:[.15,.37,.57],2);
  g.box(x,.66,z,.9,.35,1,C.dark,0);g.beam([x,.3,z],[x,3.9,z],.025,C.steel,2);
 }
}
function carousel(g,e){
 const r=Math.min(...e.pts.map(p=>Math.hypot(p[0]-e.cx,p[1]-e.cz)))*.9,x=e.cx,z=e.cz;
 g.beam([x,.1,z],[x,4.6,z],.25,C.gold,2,10);
 for(let i=0;i<32;i++){
  const a=i*Math.PI/16,b=(i+1)*Math.PI/16,at=(t,rr,y)=>[x+Math.cos(t)*rr,y,z+Math.sin(t)*rr];
  g.tri([x,.2,z],at(b,r,.2),at(a,r,.2),C.roof,4);
  g.quad(at(a,r,.1),at(b,r,.1),at(b,r,.35),at(a,r,.35),C.gold,2);
  g.tri(at(a,r,3.3),[x,4.6,z],at(b,r,3.3),i%4<2?C.trim:C.red,4);
  g.quad(at(a,r,3.05),at(b,r,3.05),at(b,r,3.3),at(a,r,3.3),C.gold,2);
  if(i%4===0){
   const q=at(a,r*.68,.4);g.beam(q,[q[0],3.3,q[2]],.045,C.gold,2);
   // Small stylized horses: body, neck, head and legs.
   g.box(q[0],1.0,q[2],.32,.35,.85,C.trim,0);
   g.beam([q[0],1.15,q[2]-.3],[q[0],1.65,q[2]-.42],.14,C.trim,0);
   g.box(q[0],1.5,q[2]-.55,.24,.2,.4,C.trim,0);
   for(const dx of [-.13,.13])for(const dz of [-.27,.27])g.beam([q[0]+dx,.58,q[2]+dz],[q[0]+dx,1.05,q[2]+dz],.055,C.trim,0);
  }
 }
}
function coaster(g,e){
 const xs=e.pts.map(p=>p[0]),zs=e.pts.map(p=>p[1]),rx=(Math.max(...xs)-Math.min(...xs))/2-2,rz=(Math.max(...zs)-Math.min(...zs))/2-2;
 const track=t=>{const a=t*Math.PI*2;return [e.cx+Math.cos(a)*rx,2.1+8*Math.pow((1+Math.sin(a))/2,2)+2*Math.sin(a*2)**2,e.cz+Math.sin(a)*rz];};
 const n=160;
 for(let i=0;i<n;i++){
  const a=track(i/n),b=track((i+1)/n),dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1,nx=-dz/len,nz=dx/len;
  for(const side of [-1,1])g.beam([a[0]+nx*.45*side,a[1],a[2]+nz*.45*side],[b[0]+nx*.45*side,b[1],b[2]+nz*.45*side],.10,C.red,2);
  g.beam([a[0],a[1]-.35,a[2]],[b[0],b[1]-.35,b[2]],.13,C.red,2);
  if(i%2===0)g.beam([a[0]+nx*.5,a[1],a[2]+nz*.5],[a[0]-nx*.5,a[1],a[2]-nz*.5],.065,C.red,2,4);
  if(i%10===0){
   g.beam([a[0]+nx*1.5,.1,a[2]+nz*1.5],a,.11,C.steel,2);
   g.beam([a[0]-nx*1.5,.1,a[2]-nz*1.5],a,.11,C.steel,2);
   g.box(a[0],0,a[2],1,.25,1,C.cream,1);
  }
 }
 // Low station canopy; exact hidden track layout is not available in the reference.
 const q=track(.75);g.box(q[0],0,q[2],9,.35,4,C.cream,1);
 for(const dx of [-4,4])for(const dz of [-1.6,1.6])g.beam([q[0]+dx,.35,q[2]+dz],[q[0]+dx,3,q[2]+dz],.09,C.steel,2);
 g.box(q[0],3,q[2],9,.18,4,C.red,2);
}
function rideRadius(e){return Math.min(...e.pts.map(p=>Math.hypot(p[0]-e.cx,p[1]-e.cz)))*.67;}
function deckAndRail(g,e){
 const c=[e.cx,e.cz],p=e.pts;
 for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length],f=edgeFrame(p,i);
  g.tri([a[0],.12,a[1]],[b[0],.12,b[1]],[c[0],.12,c[1]],C.dark,0);
  if(!f.len)continue;
  for(let s=0;s<=f.len;s+=2.5){const x=a[0]+f.ux*s,z=a[1]+f.uz*s;g.beam([x,.12,z],[x,1,z],.045,C.steel,2,4);}
  // Leave the middle of the first edge open for the entrance.
  if(i===0&&f.len>3){
   const m=f.len*.5,at=s=>[a[0]+f.ux*s,.93,a[1]+f.uz*s];
   g.beam(at(0),at(m-1.1),.045,C.steel,2,4);
   g.beam(at(m+1.1),at(f.len),.045,C.steel,2,4);
  }else g.beam([a[0],.93,a[1]],[b[0],.93,b[1]],.045,C.steel,2,4);
 }
}
function spinner(g,e){
 deckAndRail(g,e);
 const x=e.cx,z=e.cz,r=Math.max(2,rideRadius(e)*.72),arms=e.id==='r25'?6:8;
 g.box(x,.13,z,1.7,.35,1.7,C.cream,1);
 g.beam([x,.45,z],[x,1.3,z],.35,C.steel,2,10);
 for(let i=0;i<arms;i++){
  const a=i*Math.PI*2/arms,ux=Math.cos(a),uz=Math.sin(a),px=x+ux*r,pz=z+uz*r;
  g.beam([x,1.05,z],[px,.8,pz],.11,C.steel,2);
  g.box(px,.34,pz,1.2,.42,.86,i%2?C.cream:C.red,2);
  g.box(px,.77,pz,.85,.38,.16,C.dark,0);
  g.beam([px-uz*.35,.75,pz+ux*.35],[px+uz*.35,.75,pz-ux*.35],.04,C.trim,2,4);
 }
}
function train(g,e){
 const x=e.cx,z=e.cz,xs=e.pts.map(p=>p[0]),zs=e.pts.map(p=>p[1]);
 const rx=(Math.max(...xs)-Math.min(...xs))*.39,rz=(Math.max(...zs)-Math.min(...zs))*.39,n=64;
 const at=(t,side)=>{const a=t*Math.PI*2,r=side?1.06:.94;
  return [x+Math.cos(a)*rx*r,.55+.28*Math.sin(a*2),z+Math.sin(a)*rz*r];};
 for(let i=0;i<n;i++){
  for(const side of [0,1])g.beam(at(i/n,side),at((i+1)/n,side),.075,C.steel,2,4);
  if(i%2===0)g.beam(at(i/n,0),at(i/n,1),.055,C.cream,1,4);
  if(i%8===0){const q=at(i/n,0);g.beam([q[0],.1,q[2]],q,.065,C.steel,2,4);}
 }
 for(let i=0;i<4;i++){
  const q=at(.60+i*.028,0),a=(.60+i*.028)*Math.PI*2;
  g.box(q[0],.55,q[2],1.25,.54,.85,i%2?C.cream:C.red,2);
  g.beam([q[0],1.09,q[2]],[q[0],1.47,q[2]],.04,C.steel,2,4);
  g.box(q[0],1.47,q[2],1.35,.10,.93,C.roof,2);
 }
}
function swingTower(g,e){
 deckAndRail(g,e);
 const x=e.cx,z=e.cz,r=Math.max(2,rideRadius(e)*.78),h=10.5;
 g.beam([x,.12,z],[x,h,z],.27,C.steel,2,10);
 g.box(x,h-.4,z,1.5,.45,1.5,C.red,2);
 for(let i=0;i<10;i++){
  const a=i*Math.PI/5,ux=Math.cos(a),uz=Math.sin(a),sx=x+ux*r,sz=z+uz*r;
  g.beam([x,h-.4,z],[sx,h-.8,sz],.075,C.trim,2);
  for(const offset of [-.18,.18])g.beam([sx-uz*offset,h-.8,sz+ux*offset],[sx-uz*offset*1.8,5.2,sz+ux*offset*1.8],.015,C.steel,2,4);
  g.box(sx,4.9,sz,.8,.32,.5,i%2?C.cream:C.red,2);
 }
}
function pendulum(g,e){
 deckAndRail(g,e);
 const x=e.cx,z=e.cz,r=Math.max(2,rideRadius(e)*.58),h=9.4;
 for(const side of [-1,1]){
  const px=x+side*r;
  g.beam([px,.12,z-r*.62],[px,h,z],.13,C.steel,2);
  g.beam([px,.12,z+r*.62],[px,h,z],.13,C.steel,2);
 }
 g.beam([x-r,h,z],[x+r,h,z],.19,C.red,2);
 g.beam([x,h,z],[x,3,z],.16,C.steel,2);
 g.box(x,2.7,z,r*1.25,.52,.9,C.red,2);
 for(let i=-2;i<=2;i++){
  const px=x+i*r*.22;
  g.box(px,3.18,z,.44,.32,.24,C.dark,0);
  g.beam([px,3.2,z-.4],[px,3.65,z-.4],.035,C.trim,2,4);
 }
}
function build(e){
 const g=new Geometry();({facadeSector:Facades.buildSector,approachWall:Facades.buildApproachWall,eastCourts:EastCourts.build,administration:Administration.build,rinkSite:RinkSite.build,shoreRoof:ShoreRoof.build,planetarium:Planetarium.build,gagarinBust:Planetarium.buildBust,islandDetail:Island.build,outingShore:OutingMeshes.buildShore,outingLights:OutingMeshes.buildLights,outingHorizon:OutingMeshes.buildHorizon,outingParking:OutingMeshes.buildParking,zooEnclosure:(g,e)=>Zoo.enclosure(g,e,SafariAvenue.label),suspensionBridge:Suspension.build,khutorokAnnex:KhutorokLane.annexMesh,khutorokTealHut:KhutorokLane.hutMesh,khutorokVineShed:KhutorokLane.shedMesh,khutorokServiceLane:KhutorokLane.laneMesh,gardenStairJunction:GardenJunction.build,gardenKiosk:GardenJunction.kiosk,gardenPavilion:GardenJunction.pavilionMesh,yeseninGarden:YeseninGarden.build,khutorok:Khutorok.building,khutorokTerrace:Khutorok.terrace,khutorokJunction:Khutorok.junction,picnicBackdrop:AvenuePicnic.backdrop,picnicKiosks:AvenuePicnic.kiosks,picnicAvenue:AvenuePicnic.avenue,plazaBarriers:ScannedLandmarks.plazaBarriers,yesenin:ScannedLandmarks.sculpture,yeseninSite:ScannedLandmarks.site,building,bikeCafe,tutCoffee,bridgeLanding,plazaStage,bumper,carousel,coaster,spinner,train,swingTower,pendulum,forest,bridgeRails,ticketOffice:TicketOffice.build,transylvania:Transylvania.build,upsideDownHouse:UpsideDownHouse.build,policePost:HouseSurroundings.cabin,shoreTicket:HouseSurroundings.cabin,shoreMooring:HouseSurroundings.mooring,venueGroup:(g,e)=>e.members.forEach(member=>member.kind==='train'?train(g,member):Venues.build(g,member)),veranda:Veranda.main,verandaGazebo:Veranda.gazebo,carCarousel:CentralAlley.carCarousel,toyCarousel:CentralAlley.toyCarousel,weddingCarousel:(g,e)=>CentralAlley.weddingCarousel(g,e,e.part),kiddieCarousel:CentralAlley.kiddieCarousel,airTrack:CentralAlley.airTrack,serviceKiosk:CentralAlley.serviceKiosk,centralWest:CentralAlley.westGarden,mainAvenue:CentralAlley.mainGarden,foodStalls:SafariAvenue.foodStalls,safariGate:SafariAvenue.safariGate,safariAvenue:SafariAvenue.avenueDetails,terracePavilion:AvenueJunction.terrace,shootingGallery:AvenueJunction.shootingGallery,playground:AvenueJunction.playground,avenueJunction:AvenueJunction.junction,alleyCafe:CentralAlley.cafe,arcade:CentralAlley.arcade,rideBooth:CentralAlley.booth,centralAlley:CentralAlley.avenue}[e.kind])(g,e);
 if(e.kind==='upsideDownHouse')HouseSurroundings.stairs(g,e);
 let data;
 if(g.branchData){
  data=new Float32Array(g.data.length+g.branchData.length);
  data.set(g.data);
  data.set(g.branchData,g.data.length);
 }else{
  data=new Float32Array(g.data);
 }
 let radius=0;
 for(let i=0;i<data.length;i+=10)radius=Math.max(radius,Math.hypot(data[i]-e.cx,data[i+1]-5,data[i+2]-e.cz));
 return {data,n:data.length/10,center:[e.cx,5,e.cz],radius,forestLod:g.forestLod};
}
const api={zoo:Zoo,suspension:Suspension,planetarium:Planetarium,shoreRoof:ShoreRoof,Geometry,entries,facadeEntries,alleyEdge:Facades.alleyEdge,modelFootprint,shadowCasters,forestEntries,bridgeEntries,bridgeFrame,bridgeSpec,bridgeWalkRise,applyBridgeGround,build,buildingIds,rideIds,landingZone,terrainHeight,terrainSpec,verandaClearsTree:Veranda.clearsTree,centralClearsTree:(x,z)=>Administration.clearsTree(x,z)||ShoreRoof.inForecourt(x,z)||Planetarium.clearsTree(x,z)||Island.clearsTree(x,z)||Outing.clearsTree(x,z)||Zoo.clearsTree(x,z)||Suspension.clearsTree(x,z)||KhutorokLane.clearsTree(x,z)||GardenJunction.clearsTree(x,z)||YeseninGarden.clearsTree(x,z)||Khutorok.clearsTree(x,z)||ScannedLandmarks.clearsTree(x,z)||AvenuePicnic.clearsTree(x,z)||CentralAlley.clearsTree(x,z)||AvenueTrain.clearsTree(x,z)||AvenueJunction.clearsTree(x,z)||SafariAvenue.clearsTree(x,z),safariReplacesFence:SafariAvenue.replacesFence,centralTrees:CentralAlley.trees.concat(AvenueJunction.trees,SafariAvenue.trees,AvenueJunction.extraTrees,AvenuePicnic.trees,Khutorok.trees,YeseninGarden.trees,GardenJunction.trees,KhutorokLane.trees)};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ParkMeshes=api;
})(typeof window!=='undefined'?window:globalThis);
;
// === park-mesh-worker.js ===
// Background Web Worker: builds streamed ParkMeshes geometry and packs vertices
// into the 24-byte GPU layout before transferring the buffer back to the main thread.
(function (root) {
  'use strict';
  if (typeof self === 'undefined' || typeof self.postMessage !== 'function') return;

  function packVertices(source) {
    var n = source.n, raw = source.data;
    var ab = new ArrayBuffer(n * 24);
    var f32 = new Float32Array(ab), i8 = new Int8Array(ab), u8 = new Uint8Array(ab), u16 = new Uint16Array(ab);
    for (var i = 0; i < n; i++) {
      var s = i * 10, f = i * 6, b = i * 24, u = i * 12;
      f32[f] = raw[s]; f32[f + 1] = raw[s + 1]; f32[f + 2] = raw[s + 2];
      var nx = raw[s + 3], ny = raw[s + 4], nz = raw[s + 5];
      i8[b + 12] = nx <= -1 ? -127 : nx >= 1 ? 127 : Math.round(nx * 127);
      i8[b + 13] = ny <= -1 ? -127 : ny >= 1 ? 127 : Math.round(ny * 127);
      i8[b + 14] = nz <= -1 ? -127 : nz >= 1 ? 127 : Math.round(nz * 127);
      u8[b + 15] = raw[s + 9] & 255;
      var cr = raw[s + 6], cg = raw[s + 7], cb = raw[s + 8];
      u16[u + 8] = cr <= 0 ? 0 : cr >= 1 ? 65535 : Math.round(cr * 65535);
      u16[u + 9] = cg <= 0 ? 0 : cg >= 1 ? 65535 : Math.round(cg * 65535);
      u16[u + 10] = cb <= 0 ? 0 : cb >= 1 ? 65535 : Math.round(cb * 65535);
    }
    return ab;
  }

  self.onmessage = function (ev) {
    var msg = ev.data;
    try {
      var built = root.ParkMeshes.build(msg.entry);
      var ab = packVertices(built);
      self.postMessage({
        jobId: msg.jobId,
        ab: ab,
        n: built.n,
        center: built.center,
        radius: built.radius,
        forestLod: built.forestLod || null,
      }, [ab]);
    } catch (err) {
      self.postMessage({
        jobId: msg.jobId,
        error: err && err.message ? err.message : String(err),
      });
    }
  };
})(typeof self !== 'undefined' ? self : globalThis);
;