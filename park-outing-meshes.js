// Original player and props, using the park's lit mesh format.
(function (root) {
  'use strict';

  const Outing = typeof module !== 'undefined' && module.exports ? require('./park-outing.js') : root.ParkOuting;
  const Train = typeof module !== 'undefined' && module.exports ? require('./park-avenue-train.js') : root.ParkAvenueTrain;
  const C = {
    jacket: [.12, .39, .53], collar: [.10, .23, .30], seams: [.21, .55, .66], jeans: [.26, .30, .40],
    skin: [.76, .53, .39], hair: [.24, .16, .12], dark: [.10, .13, .15], white: [.92, .90, .82],
    strap: [.29, .24, .18], pack: [.73, .41, .16], bun: [.85, .57, .27], sausage: [.66, .23, .15],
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
    for (let i = 0; i < bottom.length; i++) {
      const j = (i + 1) % bottom.length;
      g.quad(bottom[j], bottom[i], top[i], top[j], color, material);
    }
    for (let i = 1; i < top.length - 1; i++) {
      g.tri(top[0], top[i + 1], top[i], color, material);
      g.tri(bottom[0], bottom[i], bottom[i + 1], color, material);
    }
  }

  function body(g, guard = false) {
    shell(g, octagon(0, 0, 0, .36, .25, .04), octagon(0, .17, 0, .37, .25, .05), C.jeans);
    shell(g, octagon(0, .13, 0, .34, .25, .045), octagon(0, .52, 0, .44, .28, .065), guard ? C.uniform : C.jacket);
    g.box(0, .14, -.139, .025, .35, .023, guard ? C.uniformTrim : C.seams, 7);
    g.box(0, .49, 0, .24, .076, .23, guard ? C.uniformTrim : C.collar, 7);
    g.box(0, .54, 0, .125, .09, .13, C.skin, 7);
    shell(g, octagon(0, .61, -.014, .175, .172, .04), octagon(0, .806, -.008, .226, .214, .043), C.skin);
    shell(g, octagon(0, .778, .011, .237, .237, .05), octagon(0, .875, .014, .21, .218, .055), C.hair);
    g.box(0, .688, .079, .185, .108, .065, C.hair, 7);
    for (const side of [-1, 1]) {
      g.box(side * .112, .682, -.011, .036, .063, .047, C.skin, 7);
      g.box(side * .047, .727, -.122, .025, .014, .012, C.dark, 7);
      if (!guard) {
        g.beam([side * .135, .48, -.144], [side * .112, .15, -.135], .018, C.strap, 7, 4);
        g.beam([side * .135, .48, -.144], [side * .130, .53, .173], .018, C.strap, 7, 4);
      }
    }
    if (guard) {
      shell(g,octagon(0,.811,0,.251,.249,.038),octagon(0,.907,.009,.226,.229,.042),C.dark);
      g.box(0,.82,-.147,.214,.023,.125,C.dark,7);
      g.box(-.124,.40,-.144,.075,.071,.022,C.yellow,7);
      return;
    }
    shell(g, octagon(0, .176, .193, .28, .225, .055), octagon(0, .474, .197, .27, .222, .06), C.pack);
    g.box(0, .232, .315, .195, .115, .035, [.59, .32, .13], 7);
    g.box(0, .412, .315, .235, .022, .028, C.strap, 7);
  }

  function arm(g, guard = false) {
    const sleeve = guard ? C.uniform : C.jacket;
    shell(g, octagon(0, -.272, 0, .111, .119, .026), octagon(0, .021, 0, .146, .155, .033), sleeve);
    g.box(0, -.365, -.035, .102, .114, .107, sleeve, 7);
    g.box(0, -.448, -.039, .091, .096, .10, C.skin, 7);
    g.box(0, -.363, -.035, .112, .035, .117, C.collar, 7);
  }

  function shoe(g) {
    shell(g, octagon(0, -.83, -.047, .15, .275, .036), octagon(0, -.785, -.047, .15, .275, .036), C.white);
    shell(g, octagon(0, -.785, -.047, .147, .27, .036), octagon(0, -.727, -.01, .125, .22, .034), C.dark);
    g.box(0, -.736, -.095, .103, .011, .035, C.white, 7);
  }

  function leg(g) {
    shell(g, octagon(0, -.432, .015, .136, .146, .029), octagon(0, .045, 0, .174, .20, .037), C.jeans);
    shell(g, octagon(0, -.739, .009, .115, .126, .024), octagon(0, -.397, .015, .14, .15, .031), C.jeans);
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

  function catamaran(g) {
    for (const x of [-.625,.625]) {
      shell(g,octagon(x,-.10,0,.37,2.60,.16),octagon(x,.31,0,.48,3.12,.21),C.yellow,2);
      g.box(x,.31,0,.33,.085,2.18,[.96,.78,.31],2);
    }
    g.box(0,.32,.09,1.30,.135,1.83,[.90,.78,.39],7);
    g.box(0,.47,.34,1.10,.104,.43,[.13,.47,.64],7);
    g.box(0,.56,.56,1.10,.29,.126,[.13,.47,.64],7);
    for (const x of [-.29,.29]) g.box(x,.445,-.46,.218,.07,.27,C.dark,7);
    g.beam([0,.46,-.46],[0,.77,-.52],.029,C.dark,2,6);
  }

  function wake(g) {
    for (const side of [-1,1]) {
      g.quad([side * .31,0,1.34],[side * .39,0,1.46],[side * .94,0,3.1],[side * .84,0,2.89],[.48,.68,.66],7);
      g.quad([side * .66,0,2.35],[side * .74,0,2.54],[side * 1.12,0,3.66],[side * 1.02,0,3.40],[.41,.60,.59],7);
    }
  }

  function hotDog(g) {
    const bottom = octagon(0, -.025, 0, .098, .215, .028);
    shell(g, bottom, octagon(0, .034, 0, .12, .241, .035), C.bun);
    shell(g, octagon(0, .03, 0, .058, .223, .024), octagon(0, .064, 0, .069, .239, .03), C.sausage);
    for (let i = 0; i < 6; i++) g.beam([-.021, .065, -.099 + i * .037], [.021, .067, -.077 + i * .037], .006, C.yellow, 7, 4);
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
      const berth = Outing.berths.find(vessel => vessel.side === side);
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

  // The shoreline follows outer OSM way 26940355. Buildings are skyline
  // silhouettes from the shoreline panorama, beyond the playable map.
  const farShore = [[541, -478], [551, -374], [581, -336], [589, -294], [589, -257],
    [593, -168], [582, -144], [581, -117], [586, -70], [580.2, -55], [589.6, -19.4], [585.7, 16.2],
    [575.3, 67.1], [585.2, 138.8], [569.1, 161.8], [570.3, 171.5], [572, 185.9], [585.3, 191.3], [587.3, 226.8]];
  function buildHorizon(g) {
    for (let i = 1; i < farShore.length; i++) {
      const [x1, z1] = farShore[i - 1], [x2, z2] = farShore[i];
      g.quad([x1, -.006, z1], [x2, -.006, z2], [x2 + 9, .7, z2], [x1 + 9, .7, z1], [.41, .39, .26], 1);
      g.quad([x1 + 9, .7, z1], [x2 + 9, .7, z2], [x2 + 172, 1.1, z2], [x1 + 172, 1.1, z1], [.31, .39, .28], 1);
      const n = Math.ceil((z2 - z1) / 5);
      for (let j = 0; j < n; j++) {
        const x = x1 + (x2 - x1) * j / n + 4 + (j * 11 % 17);
        const z = z1 + (z2 - z1) * j / n + 2;
        const h = 3.3 + (j * 31 % 13) * .57;
        shell(g, octagon(x, .4, z, 5.6, 8, 1.6), octagon(x + .4, h, z, 3.8, 4.3, 1.1),
          j % 3 ? [.21, .32, .23] : [.36, .41, .25], 16);
      }
    }
    const houses = [
      [599, -400, 19, 46, 39, [.73, .70, .60]], [615, -379, 18, 19, 15, [.64, .63, .57]],
      [626, -309, 21, 41, 37, [.56, .41, .34]], [630, -259, 18, 36, 38, [.61, .44, .37]],
      [637, -222, 18, 20, 32, [.64, .46, .39]], [640, -169, 18, 22, 54, [.61, .37, .29]],
      [647, -135, 17, 46, 44, [.63, .43, .35]], [654, -98, 18, 28, 39, [.67, .46, .38]]
    ];
    for (const [x, z, w, d, h, color] of houses) {
      g.box(x, .7, z, w, h, d, color, 1);
      g.box(x, h + .7, z, w + .6, .75, d + .65, [.33, .32, .30], 1);
      for (let row = 2.2; row < h - 1; row += 3.05) {
        for (let col = -d / 2 + 1.5; col < d / 2 - 1; col += 4.0) {
          g.quad([x - w / 2 - .04, row, z + col], [x - w / 2 - .04, row, z + col + 2.0],
            [x - w / 2 - .04, row + 1.1, z + col + 2.0], [x - w / 2 - .04, row + 1.1, z + col], [.38, .45, .47], 7);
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

  function models(Geometry, wheel) {
    const shapes = {body,arm,leg,seatedLegs,bicycle,cyclingLeg,rowboat,catamaran,wake,hotDog,rod,line,float,ripple,
      guardBody:g=>body(g,true),guardArm:g=>arm(g,true)};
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

  const api = { models, rodTip, entries, staticBlocked, buildShore, buildLights, buildHorizon, buildParking };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkOutingMeshes = api;
})(typeof window !== 'undefined' ? window : globalThis);
