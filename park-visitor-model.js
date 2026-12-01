// Articulated park visitors. Each outfit uses one mesh and one draw call.
(function (root) {
  'use strict';

  const outfits = [
    {coat:[.61,.24,.18], trim:[.33,.15,.11], shirt:[.89,.74,.55], pants:[.23,.30,.36], skin:[.76,.52,.37], hair:[.22,.14,.10], width:.42, rise:.56},
    {coat:[.40,.49,.32], trim:[.23,.31,.22], shirt:[.70,.70,.54], pants:[.29,.24,.20], skin:[.58,.37,.26], hair:[.16,.12,.10], width:.45, rise:.59},
    {coat:[.78,.52,.20], trim:[.43,.29,.17], shirt:[.32,.38,.41], pants:[.19,.26,.32], skin:[.83,.62,.46], hair:[.40,.27,.17], width:.40, rise:.54},
    {coat:[.36,.37,.56], trim:[.23,.23,.36], shirt:[.76,.48,.37], pants:[.27,.24,.32], skin:[.68,.44,.33], hair:[.25,.18,.16], width:.41, rise:.58},
    {coat:[.22,.49,.48], trim:[.16,.31,.30], shirt:[.83,.81,.67], pants:[.35,.34,.30], skin:[.85,.64,.46], hair:[.39,.31,.24], width:.44, rise:.57}
  ];
  const sole = [.65,.62,.54], ink = [.14,.15,.16];
  const boneCount = 13, tau = Math.PI * 2;
  const elbowLength = .232;
  const thigh = .397, shin = .399, ankle = .084;

  // The ordinary mesh format stores one flat material per vertex. Only this
  // draw path decodes its low four bits as a joint; bit 4 selects woven cloth.
  function build(g, style, octagon, loft) {
    const {coat, trim, shirt, pants, skin, hair, width, rise} = outfits[style];
    const material = (joint, cloth) => 32 + joint + (cloth ? 16 : 0);
    function rings(joint, color, cloth, sections) {
      loft(g, sections.map(([y,w,d,z=0]) => octagon(0,y,z,w,d,Math.min(w,d)*.21)),color,material(joint,cloth));
    }
    function seam(joint, a, b, thickness, color, cloth=true) {
      g.beam(a,b,thickness,color,material(joint,cloth),5);
    }
    function box(joint, x, y, z, w, h, d, color, cloth=false) {
      g.box(x,y,z,w,h,d,color,material(joint,cloth));
    }

    const hem = style===3 ? -.115 : style===2 ? .105 : .046;
    rings(0,pants,true,[[-.026,.33,.213],[.126,.35,.225]]);
    rings(0,coat,true,[[hem,width*.87,.24],[hem+.044,width*.89,.25],
      [rise*.63,width*.99,.273,-.004],[rise-.105,width,.252],[rise-.038,width*.60,.187]]);
    rings(0,trim,true,[[hem-.005,width*.87,.243],[hem+.022,width*.89,.253]]);
    rings(0,shirt,true,[[rise-.071,.213,.191],[rise+.010,.168,.153]]);
    seam(0,[0,hem+.032,-.127],[0,rise*.64,-.143],.006,trim);
    seam(0,[0,rise*.64,-.143],[0,rise-.041,-.094],.006,trim);
    for (const s of [-1,1]) {
      seam(0,[s*.063,hem+.104,-.127],[s*width*.35,hem+.152,-.121],.007,trim);
    }
    if (style===0 || style===3) {
      // A folded scarf, with its loose end cut on the bias.
      rings(0,shirt,true,[[rise-.087,.245,.212],[rise+.010,.201,.172]]);
      g.quad([.018,rise-.057,-.123],[.092,rise-.057,-.116],
        [.100,rise-.125,-.145],[.031,rise-.125,-.146],shirt,material(0,true));
      g.quad([.031,rise-.125,-.146],[.100,rise-.125,-.145],
        [.108,rise-.247,-.148],[.043,rise-.227,-.149],shirt,material(0,true));
    }
    if (style===1) {
      seam(0,[-.10,rise-.022,-.095],[.138,.115,-.144],.019,trim);
      box(0,.148,.10,-.105,.157,.129,.095,[.44,.30,.20],true);
      box(0,.148,.139,-.155,.152,.052,.013,[.56,.39,.25],true);
    }
    if (style===2) {
      for (const y of [.217,.291,.365]) seam(0,[-.142,y,-.123],[.142,y,-.123],.006,trim);
    }
    if (style===4) {
      for (let i=0;i<3;i++) box(0,0,.25+i*.049,-.137,.31,.016,.012,shirt,true);
    }

    rings(1,skin,false,[[-.037,.112,.119],[.065,.127,.130,-.004]]);
    rings(1,skin,false,[[.031,.121,.133,-.024],[.070,.174,.176,-.023],
      [.156,.211,.202,-.012],[.228,.215,.202],[.276,.170,.176,.004]]);
    const hairline = [.206,.211,.181,.12,.098,.095,.127,.177];
    const edge = octagon(0,.2,.004,.224,.216,.045).map(([x,,z],i)=>[x,hairline[i],z]);
    loft(g,[edge,octagon(0,.249,.011,.231,.222,.047),octagon(0,.291,.014,.169,.170,.043)],hair,material(1,false));
    for (const s of [-1,1]) {
      box(1,s*.105,.137,-.002,.032,.052,.038,skin);
      box(1,s*.045,.162,-.116,.027,.013,.008,ink);
      seam(1,[s*.029,.180,-.116],[s*.068,.185,-.109],.005,hair,false);
    }
    const nose = [0,.128,-.143];
    g.tri([0,.164,-.117],[-.020,.124,-.115],nose,skin,material(1,false));
    g.tri([0,.164,-.117],nose,[.018,.124,-.115],skin,material(1,false));
    seam(1,[-.022,.092,-.115],[.023,.093,-.115],.0035,[.47,.31,.26],false);
    if (style===1 || style===3) {
      rings(1,hair,false,[[.139,.123,.103,.102],[.217,.164,.140,.123],[.259,.108,.101,.116]]);
    }
    if (style===2) {
      rings(1,trim,true,[[.207,.244,.232],[.250,.249,.242],[.310,.172,.170,.007],[.330,.092,.101,.012]]);
      rings(1,shirt,true,[[.206,.247,.239],[.235,.251,.244]]);
    }
    if (style===0) {
      rings(1,trim,true,[[.232,.231,.228],[.274,.224,.213],[.302,.142,.151,.010]]);
      box(1,0,.240,-.107,.197,.016,.113,trim,true);
    }
    if (style===4) {
      for (const s of [-1,1]) box(1,s*.047,.160,-.121,.072,.035,.012,[.16,.22,.22]);
      seam(1,[-.023,.167,-.126],[.023,.167,-.126],.006,ink,false);
    }

    for (let i=0;i<2;i++) {
      const arm=2+i, upper=4+i, lower=6+i, foot=8+i;
      const forearm=10+i, sleeve=style===2 ? shirt : coat;
      rings(arm,sleeve,true,[[-elbowLength-.024,.111,.119],[-.142,.128,.139],
        [-.068,.140,.148],[.019,.147,.148],[.045,.092,.106]]);
      rings(forearm,sleeve,true,[[-.149,.092,.106,-.012],[-.079,.105,.117,-.006],[.028,.115,.125]]);
      rings(forearm,trim,true,[[-.152,.095,.109,-.012],[-.124,.099,.111,-.010]]);
      rings(forearm,skin,false,[[-.241,.063,.064,-.023],[-.207,.083,.088,-.025],[-.143,.074,.079,-.013]]);
      rings(upper,pants,true,[[-thigh-.022,.123,.144],[-.30,.137,.157],[-.15,.152,.170],[.043,.166,.184]]);
      rings(lower,pants,true,[[-shin+.015,.105,.125,.007],[-.209,.121,.140,.011],[-.076,.135,.148],[.025,.125,.142]]);
      rings(lower,trim,true,[[-shin+.010,.109,.129,.008],[-shin+.045,.113,.132,.008]]);
      rings(foot,sole,false,[[-ankle,.138,.245,-.048],[-ankle+.018,.143,.255,-.050]]);
      rings(foot,style===1 || style===3 ? trim : shirt,false,[[-.066,.142,.251,-.050],
        [-.039,.139,.242,-.052],[.034,.103,.127,.001]]);
      seam(foot,[-.038,-.011,-.083],[.038,-.011,-.077],.005,sole,false);
    }

    // The tapered paper cup follows the wrist. Its palette entry collapses
    // these triangles while both hands are empty.
    const cup=12, paper=[.91,.83,.68], sleeve=[.53,.31,.17], lid=[.95,.92,.85];
    rings(cup,paper,false,[[-.054,.071,.071],[-.044,.076,.076],[.081,.099,.099]]);
    rings(cup,sleeve,false,[[-.020,.083,.083],[.046,.095,.095]]);
    rings(cup,lid,false,[[.078,.107,.107],[.089,.109,.109],[.101,.093,.093]]);
    box(cup,0,.101,.028,.026,.003,.010,ink);
  }

  // Column-major yaw * pitch, matching the park's local forward direction -Z.
  function joint(out, index, x, y, z, pitch=0, yaw=0) {
    const k=index*16, c=Math.cos(pitch), s=Math.sin(pitch), a=Math.cos(yaw), b=Math.sin(yaw);
    out[k]=a; out[k+1]=0; out[k+2]=b; out[k+3]=0;
    out[k+4]=-b*s; out[k+5]=c; out[k+6]=a*s; out[k+7]=0;
    out[k+8]=-b*c; out[k+9]=-s; out[k+10]=a*c; out[k+11]=0;
    out[k+12]=x; out[k+13]=y; out[k+14]=z; out[k+15]=1;
  }

  function walkFoot(cycle,stride,weight,liftHeight=.10) {
    const stance=.55;
    cycle-=Math.floor(cycle);
    if(cycle<stance)return {z:(cycle-stance*.5)*stride*weight,lift:0,pitch:0};
    const t=(cycle-stance)/(1-stance);
    return {z:(.5-t*t*(3-2*t))*stance*stride*weight,
      lift:liftHeight*Math.sin(Math.PI*t)*weight,pitch:-.135*Math.sin(t*tau)*weight};
  }

  function supportedHip(wanted, feet, reach) {
    return feet.reduce((hip,foot)=>Math.min(hip,foot.y+Math.sqrt(Math.max(0,reach*reach-foot.z*foot.z))-.002),wanted);
  }

  function bendLeg(hip,footZ,footY,upperLength,lowerLength) {
    let down=hip-footY;
    const distance=Math.hypot(down,footZ),reach=Math.min(1,(upperLength+lowerLength-.0001)/Math.max(.0001,distance));
    down*=reach;footZ*=reach;
    const cosine=(down*down+footZ*footZ-upperLength*upperLength-lowerLength*lowerLength)/(2*upperLength*lowerLength);
    const bend=Math.acos(Math.max(-1,Math.min(1,cosine)));
    const upper=Math.atan2(-footZ,down)+Math.atan2(lowerLength*Math.sin(bend),upperLength+lowerLength*Math.cos(bend));
    return {upper,lower:upper-bend,kneeY:hip-upperLength*Math.cos(upper),
      kneeZ:-upperLength*Math.sin(upper),footY:hip-down,footZ};
  }

  function writePose(out, pose, id) {
    const sit=pose.sit||0, sip=pose.sip||0, chat=pose.chat||0;
    const stride=1.08+(id%6)*.035, weight=pose.strideWeight*(1-sit);
    const phase=pose.travel/stride+(id%11)*.137;
    const beat=Math.cos(tau*phase)*weight, torsoYaw=-beat*.058+chat*.065;
    const sway=Math.sin(tau*phase)*.018*weight;
    const standing=.872-(.039+.026*Math.cos(2*tau*(phase-.025)))*weight;
    const wanted=standing+((pose.seatY??.49)+.078-standing)*sit;
    const feet=[-1,1].map((side,i)=>{
      const foot=walkFoot(phase+i*.5,stride,weight);
      return {y:ankle+foot.lift,z:foot.z-(.413+.017*side)*sit,pitch:foot.pitch};
    });
    const hip=supportedHip(wanted,feet,thigh+shin);
    const {width,rise}=outfits[id%outfits.length];
    joint(out,0,sway,hip,0,.026*weight-.057*sit+chat*.038,torsoYaw);
    joint(out,1,sway,hip+rise,.010*weight,.012*weight+.05*sip-.075*chat,torsoYaw*.30+pose.lookYaw);
    for (let i=0;i<2;i++) {
      const side=i===0 ? -1 : 1;
      const foot=feet[i],leg=bendLeg(hip,foot.z,foot.y,thigh,shin);
      const hipX=side*.096;
      joint(out,4+i,hipX,hip,0,leg.upper);
      joint(out,6+i,hipX,leg.kneeY,leg.kneeZ,leg.lower);
      joint(out,8+i,hipX,leg.footY,leg.footZ,foot.pitch);
      const shoulder=side*(width*.5+.023), holding=i===1 && pose.hasCup;
      const swing=.038+beat*side*(.27+(id%3)*.025);
      const upperRest=holding ? .30+.89*sip : swing+.26*sit+chat*(i===0?.57:.20);
      const elbowRest=holding ? 1.11+1.80*sip : upperRest+.13+sit*.99+chat*(i===0?.92:.54);
      const taking=i===1 ? pose.orderReach||0 : 0;
      const upperPitch=upperRest+(1.02-upperRest)*taking;
      const elbowPitch=elbowRest+(1.45-elbowRest)*taking;
      const armYaw=holding ? -.20-.52*sip : torsoYaw+side*.40*chat;
      const upperJoint=2+i, lowerJoint=10+i, k=upperJoint*16, f=lowerJoint*16;
      joint(out,upperJoint,sway+shoulder*Math.cos(torsoYaw),hip+rise-.103,shoulder*Math.sin(torsoYaw),upperPitch,armYaw);
      joint(out,lowerJoint,out[k+12]-out[k+4]*elbowLength,out[k+13]-out[k+5]*elbowLength,
        out[k+14]-out[k+6]*elbowLength,elbowPitch,armYaw);
      if (i===1) {
        const cup=12*16;
        joint(out,12,out[f+12]-.211*out[f+4]-.057*out[f+8],out[f+13]-.211*out[f+5]-.057*out[f+9],
          out[f+14]-.211*out[f+6]-.057*out[f+10],.48*sip);
        if (!holding) out.fill(0,cup,cup+12);
      }
    }
  }

  const api={boneCount,variantCount:outfits.length,build,writePose,walkFoot,bendLeg,supportedHip};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.ParkVisitorModel=api;
})(typeof window!=='undefined' ? window : globalThis);
