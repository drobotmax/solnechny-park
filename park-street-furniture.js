// Street furniture and public infrastructure mapped in OpenStreetMap, built as
// streamed low-poly meshes. The park/city bake keeps its own modelled landmarks.
// Lamps are baked into the world point cloud by buildWorld so they keep the
// park's emissive heads.
(function (root) {
  'use strict';
  const C = {wood: [.44, .30, .19], woodAlt: [.53, .40, .27], steel: [.22, .26, .24],
    bin: [.31, .40, .32], binDark: [.14, .17, .15], kiosk: [.36, .44, .41],
    kioskTrim: [.24, .30, .28], glass: [.30, .40, .40], stone: [.62, .61, .56],
    stoneDark: [.44, .44, .41], water: [.19, .42, .52], bronze: [.40, .32, .17],
    play: [.72, .30, .21], playAlt: [.24, .43, .55], info: [.16, .30, .44],
    board: [.72, .65, .48], signal: [.12, .14, .13], red: [.80, .08, .04],
    amber: [.90, .55, .08], green: [.08, .55, .20], white: [.82, .82, .76],
    roof: [.25, .34, .36], blue: [.12, .28, .55]};
  const CELL = 160;

  function frame(g, x, y, z, a) {
    const c = Math.cos(a), s = Math.sin(a);
    const at = (u, h, v) => [x + c * u - s * v, y + h, z + s * u + c * v];
    function box(u, y, v, w, h, d, col, mat = 7) {
      const [u0, u1, v0, v1] = [u - w / 2, u + w / 2, v - d / 2, v + d / 2];
      const a0 = at(u0, y, v0), b0 = at(u1, y, v0), c0 = at(u1, y, v1), d0 = at(u0, y, v1);
      const a1 = at(u0, y + h, v0), b1 = at(u1, y + h, v0), c1 = at(u1, y + h, v1), d1 = at(u0, y + h, v1);
      g.quad(a0, b0, c0, d0, col, mat);
      g.quad(a1, d1, c1, b1, col, mat);
      g.quad(b0, a0, a1, b1, col, mat);
      g.quad(c0, b0, b1, c1, col, mat);
      g.quad(d0, c0, c1, d1, col, mat);
      g.quad(a0, d0, d1, a1, col, mat);
    }
    function cone(u, y, v, radius, height, top, col, mat = 7, sides = 12) {
      for (let i = 0; i < sides; i++) {
        const a0 = i * Math.PI * 2 / sides, a1 = (i + 1) * Math.PI * 2 / sides;
        const p0 = at(u + Math.cos(a0) * radius, y, v + Math.sin(a0) * radius);
        const p1 = at(u + Math.cos(a1) * radius, y, v + Math.sin(a1) * radius);
        const q0 = at(u + Math.cos(a0) * top, y + height, v + Math.sin(a0) * top);
        const q1 = at(u + Math.cos(a1) * top, y + height, v + Math.sin(a1) * top);
        g.quad(p0, p1, q1, q0, col, mat);
      }
    }
    function disc(u, h, v, radius, col, mat = 7, sides = 16) {
      const centre = at(u, h, v);
      for (let i = 0; i < sides; i++) {
        const a0 = i * Math.PI * 2 / sides, a1 = (i + 1) * Math.PI * 2 / sides;
        g.tri(centre, at(u + Math.cos(a0) * radius, h, v + Math.sin(a0) * radius),
          at(u + Math.cos(a1) * radius, h, v + Math.sin(a1) * radius), col, mat);
      }
    }
    return {box, cone, disc, at,
      beam: (a2, b2, r, col, mat = 2, sides = 6) => g.beam(at(...a2), at(...b2), r, col, mat, sides),
      tri: (a2, b2, c2, col, mat = 7) => g.tri(at(...a2), at(...b2), at(...c2), col, mat)};
  }

  function bench(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    for (let i = 0; i < 5; i++) b.box(0, .43, -.24 + i * .115, 2.10, .065, .095, C.wood, 12);
    for (let i = 0; i < 5; i++) b.box(0, .62 + i * .105, .29 + i * .018, 2.12, .079, .055, C.wood, 12);
    for (const side of [-1, 1]) {
      const u = side * .80;
      b.beam([u, .045, -.22], [u, .45, -.17], .030, C.steel);
      b.beam([u, .045, .32], [u, 1.07, .40], .030, C.steel);
      b.beam([u, .71, -.22], [u, .77, .20], .027, C.steel);
      b.beam([u, .045, -.22], [u, .045, -.32], .030, C.steel);
      b.beam([u, .045, .32], [u, .045, .42], .030, C.steel);
    }
  }

  function bin(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, 0);
    b.cone(0, .04, 0, .20, .71, .22, C.bin, 2, 12);
    b.cone(0, .75, 0, .235, .055, .235, C.binDark, 2, 12);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, c = (i + 1) * Math.PI / 6;
      b.tri([0, .757, 0], [Math.cos(a) * .20, .757, Math.sin(a) * .20],
        [Math.cos(c) * .20, .757, Math.sin(c) * .20], [.06, .07, .06]);
    }
  }

  function kiosk(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.box(0, .02, 0, 1.72, 2.42, 1.72, C.kiosk, 7);
    b.box(0, 2.44, 0, 1.94, .16, 1.94, C.kioskTrim, 14);
    b.box(0, .18, .88, 1.42, 1.18, .05, C.glass, 14);
    b.box(0, 1.40, .90, 1.52, .12, .12, C.kioskTrim, 2);
  }

  function playground(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    for (const side of [-1, 1]) {
      for (const v of [-1.25, 1.25]) b.beam([side * 1.6, .04, v], [side * 1.22, 2.35, v], .045, C.steel);
      b.beam([side * 1.6, .04, -1.25], [side * 1.6, .04, 1.25], .035, C.steel);
    }
    b.beam([-1.6, 2.35, -1.25], [1.6, 2.35, -1.25], .04, C.steel);
    for (const u of [-.55, .55]) {
      b.beam([u, 2.33, -1.25], [u, 1.12, -1.25], .012, C.steel, 2, 4);
      b.box(u, 1.02, -1.25, .44, .06, .20, C.play, 12);
    }
    for (const side of [-1, 1]) b.beam([1.0 + side * .55, .04, .55], [1.0 + side * .55, 1.65, 1.75], .05, C.steel);
    b.box(1.0, 1.6, 1.15, 1.24, .08, 1.24, C.playAlt, 12);
    b.beam([.42, 1.55, 1.15], [2.35, .26, 1.15], .31, C.play, 2, 5);
    b.beam([.42, 1.62, .86], [2.35, .33, .86], .03, C.steel);
    b.beam([.42, 1.62, 1.44], [2.35, .33, 1.44], .03, C.steel);
  }

  function fitness(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    for (const side of [-1, 1]) b.beam([side * 1.15, .04, 0], [side * 1.15, 2.2, 0], .05, C.steel);
    b.beam([-1.15, 2.18, 0], [1.15, 2.18, 0], .04, C.steel);
    for (const u of [-.55, .55]) b.beam([u, 1.6, 0], [u, 1.6, .55], .03, C.steel);
    for (const v of [-.5, .5]) {
      for (const u of [-1.0, 1.0]) b.beam([u, .04, v], [u, 1.0, v], .035, C.steel);
      b.beam([-1.0, 1.0, v], [1.0, 1.0, v], .032, C.steel);
    }
  }

  function fountain(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, 0);
    b.cone(0, 0, 0, 1.45, .55, 1.38, C.stone, 7, 16);
    b.disc(0, .50, 0, 1.30, C.water, 6, 16);
    b.cone(0, .55, 0, .16, .55, .05, C.stone, 7, 8);
    b.disc(0, 1.10, 0, .05, C.water, 6, 6);
  }

  function memorial(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.box(0, .02, 0, 1.5, .85, .95, C.stone, 7);
    b.box(0, .87, 0, 1.15, .16, .75, C.stoneDark, 7);
    if (item.sub === 'cannon') {
      b.box(0, 1.03, 0, .52, .26, .72, C.wood, 12);
      b.beam([0, 1.18, -.6], [0, 1.44, .78], .13, C.steel, 2, 8);
    } else if (item.sub === 'bust') {
      b.cone(0, 1.03, 0, .34, .85, .18, C.bronze, 7, 10);
      b.cone(0, 1.85, 0, .20, .34, .12, C.bronze, 7, 10);
    } else {
      b.cone(0, 1.03, 0, .30, 1.25, .13, C.bronze, 7, 10);
      b.cone(0, 2.28, 0, .16, .30, .04, C.bronze, 7, 10);
    }
  }

  function artwork(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.box(0, .02, 0, 1.15, .6, 1.15, C.stone, 7);
    if (item.sub === 'sculpture') {
      b.cone(0, .62, 0, .32, .9, .12, C.bronze, 7, 8);
      b.box(0, 1.45, 0, .5, .5, .5, C.bronze, 7);
    } else {
      b.box(0, .62, 0, .62, .9, .62, C.bronze, 7);
      b.box(.18, 1.52, -.12, .34, .6, .34, C.bronze, 7);
    }
  }

  function bikeParking(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    for (const u of [-.7, 0, .7]) {
      b.beam([u, .02, -.42], [u, .78, -.42], .035, C.steel);
      b.beam([u, .02, .42], [u, .78, .42], .035, C.steel);
      b.beam([u, .78, -.42], [u, .78, .42], .035, C.steel);
    }
  }

  function board(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    for (const u of [-.62, .62]) b.beam([u, .02, 0], [u, 2.15, 0], .04, C.steel);
    b.box(0, 1.15, 0, 1.65, 1.05, .10, C.board, 7);
    b.box(0, 1.15, .07, 1.48, .88, .02, C.playAlt, 7);
  }

  function information(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.beam([0, .02, 0], [0, 1.95, 0], .05, C.steel);
    b.box(0, 1.35, .06, .95, 1.0, .08, C.info, 7);
    b.box(0, 1.35, .11, .82, .84, .02, C.board, 7);
  }

  function shelter(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    for (const u of [-1.65, 1.65]) {
      b.beam([u, .02, .58], [u, 2.38, .58], .05, C.steel);
      b.beam([u, .02, -.58], [u, 2.38, -.58], .05, C.steel);
    }
    b.box(0, 2.30, 0, 3.8, .16, 1.65, C.roof, 7);
    b.box(0, .58, .64, 3.35, 1.55, .06, C.glass, 14);
    b.box(0, .47, .22, 2.7, .10, .48, C.wood, 12);
    for (const u of [-1.05, 1.05]) b.beam([u, .02, .22], [u, .48, .22], .04, C.steel);
  }

  function transitStop(g, item) {
    if (item.sub === 'shelter') shelter(g, item);
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    const u = item.sub === 'shelter' ? 2.05 : 0;
    b.beam([u, .02, 0], [u, 2.85, 0], .045, C.steel);
    b.box(u, 2.02, -.04, .52, .70, .08, C.info, 7);
    b.box(u, 2.30, -.09, .34, .09, .02, C.white, 7);
  }

  function trafficSignals(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.beam([0, .02, 0], [0, 3.15, 0], .055, C.steel);
    b.box(0, 2.0, -.08, .42, 1.05, .26, C.signal, 7);
    b.box(0, 2.72, -.23, .18, .18, .03, C.red, 7);
    b.box(0, 2.39, -.23, .18, .18, .03, C.amber, 7);
    b.box(0, 2.06, -.23, .18, .18, .03, C.green, 7);
  }

  function gate(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    for (const u of [-1.15, 1.15]) b.beam([u, .02, 0], [u, 1.38, 0], .055, C.steel);
    for (const h of [.42, 1.05]) b.beam([-1.12, h, 0], [1.12, h, 0], .035, C.steel);
    for (const u of [-.75, -.25, .25, .75]) b.beam([u, .42, 0], [u, 1.05, 0], .025, C.steel);
  }

  function liftGate(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.box(-1.50, .02, 0, .30, 1.02, .36, C.kioskTrim, 7);
    for (let i = 0; i < 6; i++) {
      const u = -1.30 + i * .50;
      b.beam([u, 1.05, 0], [u + .50, 1.05, 0], .055, i % 2 ? C.white : C.red, 2, 4);
    }
  }

  function bollard(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, 0);
    b.cone(0, .02, 0, .11, .82, .09, C.steel, 2, 10);
    b.cone(0, .70, 0, .115, .10, .10, C.white, 7, 10);
  }

  function toilet(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.box(0, .02, 0, 1.4, 2.25, 1.4, C.kiosk, 7);
    b.box(0, 2.27, 0, 1.55, .14, 1.55, C.roof, 7);
    b.box(0, .12, -.72, .82, 1.92, .04, C.kioskTrim, 7);
    b.box(0, 1.76, -.75, .34, .20, .02, C.white, 7);
  }

  function waterPoint(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.cone(0, .02, 0, .20, .82, .14, C.stone, 7, 10);
    b.beam([0, .72, 0], [0, .72, -.30], .035, C.steel);
    b.cone(0, .52, -.35, .25, .12, .28, C.steel, 2, 12);
  }

  function picnicTable(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.box(0, .73, 0, 1.6, .10, .80, C.wood, 12);
    for (const v of [-.85, .85]) b.box(0, .43, v, 1.7, .09, .30, C.wood, 12);
    for (const u of [-.58, .58]) {
      b.beam([u, .02, -.65], [u, .74, -.22], .045, C.steel);
      b.beam([u, .02, .65], [u, .74, .22], .045, C.steel);
    }
  }

  function bikeRental(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    for (const u of [-.8, 0, .8]) {
      b.box(u, .02, 0, .18, .62, .22, C.playAlt, 7);
      b.beam([u - .25, .32, .30], [u + .25, .32, .30], .035, C.steel);
      b.beam([u - .25, .32, .30], [u, .75, .30], .035, C.steel);
      b.beam([u + .25, .32, .30], [u, .75, .30], .035, C.steel);
    }
  }

  function chargingStation(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.box(0, .02, 0, .48, 1.38, .32, C.white, 7);
    b.box(0, .91, -.18, .30, .28, .03, C.info, 7);
    b.beam([.24, 1.0, 0], [.38, .30, 0], .025, C.signal);
  }

  function postBox(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.beam([0, .02, 0], [0, 1.12, 0], .05, C.steel);
    b.box(0, .82, 0, .55, .65, .40, C.blue, 7);
    b.box(0, 1.23, -.21, .36, .045, .02, C.signal, 7);
  }

  function parcelLocker(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.box(0, .02, 0, 1.1, 1.80, .45, C.kioskTrim, 7);
    for (const u of [-.36, 0, .36]) for (const h of [.20, .60, 1.0, 1.4])
      b.box(u, h, -.24, .30, .30, .02, C.board, 7);
  }

  function container(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    const color = item.kind === 'recycling' ? C.playAlt : C.bin;
    b.box(0, .08, 0, 1.5, 1.02, 1.1, color, 7);
    b.box(0, 1.10, 0, 1.56, .14, 1.16, C.binDark, 7);
    for (const u of [-.55, .55]) b.box(u, .02, 0, .16, .16, .16, C.signal, 7);
  }

  function vendingMachine(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.box(0, .02, 0, .90, 1.90, .65, C.play, 7);
    b.box(-.10, .62, -.34, .52, .92, .03, C.glass, 14);
    b.box(.31, 1.05, -.34, .16, .22, .03, C.signal, 7);
  }

  function clock(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.beam([0, .02, 0], [0, 2.65, 0], .05, C.steel);
    b.box(0, 2.15, 0, .65, .65, .16, C.white, 7);
    b.beam([0, 2.47, -.10], [0, 2.69, -.10], .015, C.signal, 2, 4);
    b.beam([0, 2.47, -.10], [.18, 2.47, -.10], .015, C.signal, 2, 4);
  }

  function bbq(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    for (const u of [-.35, .35]) for (const v of [-.22, .22])
      b.beam([u, .02, v], [u, .75, v], .035, C.steel);
    b.box(0, .72, 0, .95, .25, .65, C.signal, 2);
    for (const u of [-.3, -.15, 0, .15, .3]) b.beam([u, .99, -.28], [u, .99, .28], .012, C.steel);
  }

  function streetCabinet(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.box(0, .02, 0, .90, 1.25, .45, C.kioskTrim, 7);
    b.box(0, .18, -.24, .72, .88, .02, C.kiosk, 7);
  }

  function surveillance(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.beam([0, .02, 0], [0, 3.25, 0], .045, C.steel);
    b.beam([0, 3.15, 0], [0, 3.15, -.42], .035, C.steel);
    b.box(0, 3.02, -.48, .24, .20, .40, C.white, 7);
  }

  function flagpole(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.beam([0, .02, 0], [0, 5.60, 0], .045, C.steel);
    b.box(.65, 4.65, 0, 1.30, .75, .04, C.play, 7);
  }

  function waterWell(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, 0);
    b.cone(0, .02, 0, .72, .70, .68, C.stone, 7, 14);
    b.disc(0, .69, 0, .50, C.water, 6, 14);
  }

  function hydrant(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, 0);
    b.cone(0, .02, 0, .16, .72, .12, C.red, 2, 10);
    b.beam([-.25, .48, 0], [.25, .48, 0], .09, C.red, 2, 8);
    b.cone(0, .74, 0, .18, .12, .04, C.red, 2, 10);
  }

  function defibrillator(g, item) {
    const b = frame(g, item.x, item.y || 0, item.z, item.a || 0);
    b.box(0, .85, 0, .55, .65, .20, C.green, 7);
    b.box(0, 1.10, -.11, .30, .09, .02, C.white, 7);
    b.box(0, 1.0, -.11, .09, .29, .02, C.white, 7);
  }

  const BUILDERS = {bench, waste_basket: bin, kiosk, playground, fitness_station: fitness,
    fountain, memorial, artwork, bicycle_parking: bikeParking, board, information,
    transit_stop: transitStop, traffic_signals: trafficSignals, gate, lift_gate: liftGate,
    bollard, toilets: toilet, drinking_water: waterPoint, shelter, picnic_table: picnicTable,
    bicycle_rental: bikeRental, charging_station: chargingStation, post_box: postBox,
    parcel_locker: parcelLocker, recycling: container, waste_disposal: container,
    vending_machine: vendingMachine, clock, bbq, street_cabinet: streetCabinet,
    water_tap: waterPoint, surveillance, flagpole, water_well: waterWell,
    fire_hydrant: hydrant, defibrillator};

  function entries(park) {
    const cells = new Map();
    for (const item of park.streetFurniture || []) {
      if (item.kind === 'street_lamp') continue;
      const id = 'street:' + Math.floor(item.x / CELL) + ':' + Math.floor(item.z / CELL);
      if (!cells.has(id))
        cells.set(id, {id, kind: 'streetFurniture', cx: 0, cz: 0, loadRadius: CELL * 1.25, items: []});
      cells.get(id).items.push(item);
    }
    for (const entry of cells.values()) {
      const n = entry.items.length;
      entry.cx = entry.items.reduce((sum, item) => sum + item.x, 0) / n;
      entry.cz = entry.items.reduce((sum, item) => sum + item.z, 0) / n;
      const xs = entry.items.map(item => item.x), zs = entry.items.map(item => item.z);
      entry.pts = [[Math.min(...xs) - 1, Math.min(...zs) - 1], [Math.max(...xs) + 1, Math.min(...zs) - 1],
        [Math.max(...xs) + 1, Math.max(...zs) + 1], [Math.min(...xs) - 1, Math.max(...zs) + 1]];
    }
    return Array.from(cells.values());
  }

  function build(g, entry) {
    for (const item of entry.items || []) {
      const builder = BUILDERS[item.kind];
      if (builder) builder(g, item);
    }
  }

  const api = {entries, build};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkStreetFurniture = api;
})(typeof window !== 'undefined' ? window : globalThis);
