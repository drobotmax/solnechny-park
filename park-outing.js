// On-foot exploration and activities share the park's current actor pose.
(function (root) {
  'use strict';

  const Train = typeof module !== 'undefined' && module.exports ? require('./park-avenue-train.js') : root.ParkAvenueTrain;
  const Safari = typeof module !== 'undefined' && module.exports ? require('./park-safari-avenue.js') : root.ParkSafariAvenue;
  const CentralAlley = typeof module !== 'undefined' && module.exports ? require('./park-central-alley.js') : root.ParkCentralAlley;
  const TAU = Math.PI * 2;
  const HOT_DOG = 120, RIDE_TICKET = 80, TRAIN_TICKET = 60, CART_RENTAL = 100;
  const WALK_RADIUS = .29, CART_RADIUS = .59, CART_AXLE = .73;
  const RIDE_TIME = 17, BITE_TIME = 2.2;
  const start = { x: 29.65, z: -330.45, heading: 2.92 };
  const rental = { x: 35.2, z: -319, heading: 3.35 };
  const dock = { x: 221.5, z: -241.0, heading: 1.23, length: 26.7, width: 2.4 };
  const stops = [25, 107, 143, Train.length - 23];

  function local(pose, right, back) {
    const c = Math.cos(pose.heading), s = Math.sin(pose.heading);
    return { x: pose.x + c * right - s * back, z: pose.z + s * right + c * back };
  }

  function headingTo(a, b) {
    return Math.atan2(b.x - a.x, a.z - b.z);
  }

  function dockPosition(x, z) {
    const dx = x - dock.x, dz = z - dock.z;
    const c = Math.cos(dock.heading), s = Math.sin(dock.heading);
    return { across: dx * c + dz * s, along: dx * s - dz * c };
  }

  function dockHeight(x, z) {
    if (x < dock.x - 2 || x > dock.x + dock.length + 2 || z < dock.z - 12 || z > dock.z + 2) return null;
    const { across, along } = dockPosition(x, z);
    return Math.abs(across) <= dock.width / 2 && along >= 0 && along <= dock.length
      ? .23 * Math.min(1, along / 2.2) : null;
  }

  function inCart(pose, x, z, radius) {
    const dx = x - pose.x, dz = z - pose.z;
    const c = Math.cos(pose.heading), s = Math.sin(pose.heading);
    return Math.abs(dx * c + dz * s) < .60 + radius && Math.abs(dx * s - dz * c) < 1.20 + radius;
  }

  function approach(value, target, delta) {
    return value + Math.max(-delta, Math.min(delta, target - value));
  }

  function create(actor, train, carousel, world) {
    const ride = { x: carousel.cx, z: carousel.cz };
    const cart = { ...rental, travel: 0, steer: 0 };
    const state = { mode: 'walk', money: 600, caught: 0, hotDogs: 0, angle: 0, rideTime: 0, requestStop: false,
      fishTime: 0, biteAt: 0, snackTime: 0, message: '', messageTime: 0, cart };
    const rideGate = { x: ride.x, z: ride.z - 4.05 };
    const food = { x: Safari.hotdog.x - Safari.hotdog.d / 2 - .9, z: Safari.hotdog.z };
    const cast = local(dock, .04, -dock.length + 1);
    const bobber = local(dock, .08, -dock.length - 3.5);
    const trainStations = stops.map(distance => {
      const coach = Train.poses(distance)[1];
      return [local(coach, 1.83, 0), local(coach, -1.83, 0)];
    });
    const platforms = trainStations.flat();

    function say(message) {
      state.message = message;
      state.messageTime = 3.6;
    }

    function change(mode, pose) {
      state.mode = mode;
      if (pose) Object.assign(actor, { x: pose.x, z: pose.z, heading: pose.heading });
      actor.v = 0;
      actor.steer = 0;
      world.changed(mode);
    }

    function begin() {
      Object.assign(cart, rental, { travel: 0, steer: 0 });
      Object.assign(state, { money: 600, caught: 0, hotDogs: 0, angle: 0, rideTime: 0, requestStop: false,
        fishTime: 0, biteAt: 0, snackTime: 0, message: '', messageTime: 0 });
      Object.assign(train, Train.make(stops[0]), { stopIndex: 0, dwell: 34 });
      change('walk', start);
    }

    function leaveActivity() {
      state.requestStop = false;
      state.angle = 0;
      state.rideTime = 0;
      state.fishTime = 0;
      change('walk');
    }

    function walkBlocked(x, z) {
      return world.blocked(x, z, WALK_RADIUS) || inCart(cart, x, z, WALK_RADIUS);
    }

    function cartBlocked(x, z, heading) {
      return [-CART_AXLE, 0, CART_AXLE].some(back => {
        const at = local({ x, z, heading }, 0, back);
        return world.blocked(at.x, at.z, CART_RADIUS, true);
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
      const forward = Number(!!keys.up) - Number(!!keys.down), right = Number(!!keys.right) - Number(!!keys.left);
      const moving = Math.hypot(forward, right);
      const running = !!(keys.turbo && moving && actor.stamina > .1);
      actor.stamina = Math.max(0, Math.min(stamina, actor.stamina + (running ? -1 : .65) * dt));
      if (!moving) {
        actor.v = 0;
        return;
      }
      const s = Math.sin(yaw), c = Math.cos(yaw);
      const dx = forward * s + right * c, dz = -forward * c + right * s;
      const speed = (running ? 4.9 : 2.4) * speedMul;
      const direction = Math.atan2(dx, -dz);
      const difference = Math.atan2(Math.sin(direction - actor.heading), Math.cos(direction - actor.heading));
      actor.heading += approach(0, difference, dt * 15);
      actor.v = move(dx / moving * speed * dt, dz / moving * speed * dt, walkBlocked) / dt;
    }

    function drive(dt, keys, speedMul) {
      const pedal = Number(!!keys.up) - Number(!!keys.down);
      const steering = Number(!!keys.right) - Number(!!keys.left);
      actor.steer = approach(actor.steer, steering, 6 * dt);
      const surface = world.surface(actor.x, actor.z);
      const top = [2, 3, 9, 11].includes(surface) ? 7.4 : 3.9;
      const target = pedal < 0 ? -2.5 : pedal * top * speedMul;
      const slowing = actor.v * pedal < 0 || keys.down && keys.up;
      const rate = slowing ? 11 : pedal ? 4.5 : 4;
      actor.v = approach(actor.v, target, rate * dt);
      const yaw = actor.heading + actor.steer * 1.75 * Math.min(1, Math.abs(actor.v) / 1.4) * Math.sign(actor.v) * dt;
      if (!cartBlocked(actor.x, actor.z, yaw)) actor.heading = yaw;
      const vx = Math.sin(actor.heading) * actor.v, vz = -Math.cos(actor.heading) * actor.v;
      const distance = move(vx * dt, vz * dt, (x, z) => cartBlocked(x, z, actor.heading));
      actor.v = Math.sign(actor.v) * distance / dt;
      cart.travel += actor.v * dt;
      Object.assign(cart, { x: actor.x, z: actor.z, heading: actor.heading, steer: actor.steer });
    }

    function motion(dt, keys, yaw, speedMul, stamina) {
      if (state.mode === 'walk') walk(dt, keys, yaw, speedMul, stamina);
      if (state.mode === 'drive') drive(dt, keys, speedMul);
    }

    function seat() {
      if (state.mode === 'drive') return { ...local(cart, -.27, .21), heading: cart.heading, y: world.height(cart.x, cart.z) + .63 };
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
      if (state.mode !== 'train' && state.mode !== 'carousel') return;
      const pose = seat();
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

    function trainExit() {
      const coach = train.units[1];
      const candidates = [1, -1].flatMap(sign => [0, -.55, .55].map(back => local(coach, sign * 1.72, back)));
      return exitAt(candidates, coach.heading);
    }

    function tick(dt, stamina) {
      if (state.messageTime > 0) state.messageTime = Math.max(0, state.messageTime - dt);
      if (state.snackTime > 0 && state.mode === 'walk') {
        state.snackTime = Math.max(0, state.snackTime - dt);
        if (!state.snackTime) {
          actor.stamina = stamina;
          say('Хот-дог съеден · силы восстановлены');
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
      if (state.mode === 'fish') {
        const before = state.fishTime;
        state.fishTime += dt;
        if (before < state.biteAt && state.fishTime >= state.biteAt) state.messageTime = 0;
        if (state.fishTime > state.biteAt + BITE_TIME) {
          say('Рыба сорвалась');
          change('walk');
        }
      }
    }

    function distanceTo(p) {
      return Math.hypot(actor.x - p.x, actor.z - p.z);
    }

    function destinations() {
      const trainPoint = (trainStations[train.stopIndex] || platforms).reduce((a, b) => distanceTo(a) <= distanceTo(b) ? a : b);
      return [
        { id: 'drive', name: 'Электромобиль', color: '#67d9e2', x: cart.x, z: cart.z },
        { id: 'train', name: 'Паровозик', color: '#ffa665', ...trainPoint },
        { id: 'carousel', name: 'Свадебная карусель', color: '#ff9aa5', ...rideGate },
        { id: 'food-avenue', name: 'Хот-дог у каруселей', color: '#ffe27c', ...CentralAlley.hotdogAccess },
        { id: 'food', name: 'Хот-доги', color: '#ffe27c', ...food },
        { id: 'fish', name: 'Рыбалка', color: '#95dcaa', ...cast },
        ...(world.places || [])
      ];
    }

    function nearest() {
      const onTrain = trainStations[train.stopIndex] || [];
      const targets = [
        { id: 'drive', point: cart, range: 2.65 },
        { id: 'carousel', point: rideGate, range: 2.35 },
        { id: 'food', point: food, range: 1.9 },
        { id: 'food', point: CentralAlley.hotdogAccess, range: 1.65 },
        { id: 'fish', point: cast, range: 1.35 },
        ...onTrain.map(point => ({ id: 'train', point, range: 2.25 })),
        ...platforms.map(point => ({ id: 'platform', point, range: 2.1 }))
      ];
      return targets.filter(({ point, range }) => distanceTo(point) <= range)
        .sort((a, b) => Number(a.id === 'platform') - Number(b.id === 'platform') || distanceTo(a.point) - distanceTo(b.point))[0]?.id;
    }

    function prompt() {
      switch (state.mode) {
        case 'drive': return { label: Math.abs(actor.v) < .35 ? 'Выйти из машинки' : 'Останови машинку, чтобы выйти', disabled: Math.abs(actor.v) >= .35 };
        case 'train': return train.stopIndex >= 0 ? { label: 'Выйти из паровозика' }
          : state.requestStop ? { label: 'Выход на ближайшей остановке', disabled: true } : { label: 'Выйти на следующей остановке' };
        case 'carousel': return state.rideTime < RIDE_TIME ? { label: 'Карусель крутится', disabled: true } : { label: 'Сойти с карусели' };
        case 'fish': return state.fishTime >= state.biteAt ? { label: 'Клюёт! Подсекай', bite: true } : { label: 'Смотать леску' };
      }
      const id = nearest();
      switch (id) {
        case 'drive': return { id, label: 'Сесть в электромобиль · ' + CART_RENTAL + ' ₽' };
        case 'train': return { id, label: 'Сесть в паровозик · ' + TRAIN_TICKET + ' ₽' };
        case 'platform': return { id, label: 'Остановка паровозика', disabled: true };
        case 'carousel': return { id, label: 'На карусель · ' + RIDE_TICKET + ' ₽' };
        case 'food': return { id, label: state.snackTime ? 'Хот-дог в руке' : 'Купить хот-дог · ' + HOT_DOG + ' ₽', disabled: !!state.snackTime };
        case 'fish': return { id, label: 'Забросить удочку' };
      }
      return null;
    }

    function pay(price) {
      if (state.money < price) {
        say('Не хватает денег. За улов дают монеты.');
        return false;
      }
      state.money -= price;
      return true;
    }

    function act() {
      const action = prompt();
      if (!action || action.disabled) return;
      switch (state.mode) {
        case 'drive': {
          const exits = [1, -1].flatMap(sign => [0, -.7, .72].map(back => local(cart, sign * 1.13, back)));
          exitAt(exits, cart.heading);
          return;
        }
        case 'train':
          if (train.stopIndex >= 0) trainExit();
          else state.requestStop = true;
          return;
        case 'carousel':
          exitAt([rideGate, { x: rideGate.x - .85, z: rideGate.z - .55 }, { x: rideGate.x + .85, z: rideGate.z - .55 }], 0);
          return;
        case 'fish':
          if (state.fishTime >= state.biteAt) {
            const fish = ['Карась', 'Плотва', 'Окунь'][state.caught % 3];
            state.caught++;
            state.money += 55;
            say(fish + ' · улов +55 ₽');
          } else say('Крючок пуст');
          change('walk');
          return;
      }
      switch (action.id) {
        case 'drive':
          if (cartBlocked(cart.x, cart.z, cart.heading)) {
            say('Машинка заблокирована');
            return;
          }
          if (pay(CART_RENTAL)) change('drive', { x: cart.x, z: cart.z, heading: cart.heading });
          break;
        case 'train':
          if (pay(TRAIN_TICKET)) {
            change('train', train.units[1]);
            syncSeat();
          }
          break;
        case 'carousel':
          if (pay(RIDE_TICKET)) {
            state.angle = state.rideTime = 0;
            change('carousel', { ...rideGate, heading: 0 });
            syncSeat();
          }
          break;
        case 'food':
          if (pay(HOT_DOG)) {
            state.snackTime = 3.5;
            state.hotDogs++;
            say('Хот-дог куплен · −' + HOT_DOG + ' ₽');
          }
          break;
        case 'fish':
          if (walkBlocked(cast.x, cast.z)) return;
          state.biteAt = 2.3 + Math.random() * 2.5;
          state.fishTime = 0;
          change('fish', { ...cast, heading: headingTo(cast, bobber) });
          say('Жди поклёвки');
          break;
      }
    }

    function trainObstacles() {
      const obstacles = state.mode === 'train' ? [] : [actor];
      if (state.mode === 'drive') {
        return [-CART_AXLE, 0, CART_AXLE].map(back => ({ ...local(cart, 0, back), trainClearance: CART_RADIUS }));
      }
      for (const back of [-CART_AXLE, 0, CART_AXLE]) obstacles.push({ ...local(cart, 0, back), trainClearance: CART_RADIUS });
      return obstacles;
    }

    return { state, begin, leaveActivity, motion, tick, act, prompt, seat, destinations, trainObstacles,
      walkBlocked, cartBlocked, trainStations, ride, rideGate, cast, bobber };
  }

  function clearsTree(x, z) {
    if (x < dock.x - 3 || x > dock.x + dock.length + 3 || z < dock.z - 13 || z > dock.z + 3) return false;
    const { across, along } = dockPosition(x, z);
    return Math.abs(across) < 2.05 && along > -1 && along < dock.length;
  }

  const api = { create, local, dock, dockHeight, clearsTree, stops, CART_AXLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ParkOuting = api;
})(typeof window !== 'undefined' ? window : globalThis);
