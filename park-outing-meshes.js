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
