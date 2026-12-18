// The secret maze behind the treasure chest. It only loads when someone opens the chest, and it's different every time
const TILE = 16;
const DIRECTIONS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const KEYS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
};

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const load = (name) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = `/art/${name}.png`;
  });

/* ---------- Making a maze ---------- */
// Starts as solid wall, then digs tunnels from the hero until every room is joined up
const digMaze = (columns, rows) => {
  const open = Array.from({ length: rows }, () => Array(columns).fill(false));
  const start = { x: 1, y: rows - 2 };
  const trail = [start];
  open[start.y][start.x] = true;
  while (trail.length) {
    const { x, y } = trail.at(-1);
    const ways = Object.values(DIRECTIONS).filter(([dx, dy]) => open[y + dy * 2]?.[x + dx * 2] === false);
    if (!ways.length) {
      trail.pop();
      continue;
    }
    const [dx, dy] = pick(ways);
    open[y + dy][x + dx] = true;
    open[y + dy * 2][x + dx * 2] = true;
    trail.push({ x: x + dx * 2, y: y + dy * 2 });
  }
  return { open, start };
};

// How many steps every open tile is from the hero. The chest goes in the dead end that's furthest away
const measure = (open, start) => {
  const steps = open.map((row) => row.map(() => -1));
  const queue = [start];
  steps[start.y][start.x] = 0;
  for (const { x, y } of queue) {
    for (const [dx, dy] of Object.values(DIRECTIONS)) {
      if (!open[y + dy][x + dx] || steps[y + dy][x + dx] >= 0) continue;
      steps[y + dy][x + dx] = steps[y][x] + 1;
      queue.push({ x: x + dx, y: y + dy });
    }
  }
  return { steps, furthest: queue.at(-1) };
};

/* ---------- The game ---------- */
export const play = async () => {
  const names = ['bricks', 'hero', 'growth', 'creatures', 'vine', 'puddle', 'piglet'];
  const art = Object.fromEntries(await Promise.all(names.map(async (name) => [name, await load(name)])));
  const still =
    matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.documentElement.classList.contains('paused');

  const noFog = matchMedia('(prefers-contrast: more)').matches; // for people who ask their device for more contrast

  const dialog = document.createElement('dialog');
  dialog.className = 'maze';
  dialog.setAttribute('aria-labelledby', 'maze-title');
  dialog.innerHTML = `
    <div class="maze-top">
      <h2 id="maze-title">Find the treasure</h2>
      <button type="button" class="maze-leave">Leave</button>
    </div>
    <div class="maze-board" tabindex="0" role="application" aria-label="A dark maze. Move with the arrow keys and open the chest with the space bar.">
      <canvas></canvas>
    </div>
    <p class="maze-help">Arrow keys to move. Space bar to open the chest.</p>
    <div class="maze-pad">
      <button type="button" data-way="up" aria-label="Up">▲&#xFE0E;</button>
      <button type="button" data-way="left" aria-label="Left">◀&#xFE0E;</button>
      <button type="button" data-way="open">Open</button>
      <button type="button" data-way="right" aria-label="Right">▶&#xFE0E;</button>
      <button type="button" data-way="down" aria-label="Down">▼&#xFE0E;</button>
    </div>
    <div class="maze-won" hidden>
      <div class="art maze-chest" aria-hidden="true"></div>
      <p tabindex="-1">You found it!</p>
      <button type="button" class="maze-again">Play again</button>
      <button type="button" class="maze-leave">Back to the page</button>
      <p class="maze-for">For my friend Jo</p>
    </div>
    <p class="maze-heard" role="status"></p>`;
  document.body.append(dialog);

  const find = (selector) => dialog.querySelector(selector);
  const board = find('.maze-board');
  const canvas = find('canvas');
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  const won = find('.maze-won');
  const help = find('.maze-help');
  const say = (words) => {
    find('.maze-heard').textContent = words;
  };

  let maze; // everything about the maze being played
  let scene; // the whole maze, drawn once in full light
  let held = null; // the direction being held down
  let frame = 0;

  // As big as fits, in whole screen pixels so the art stays crisp. Runs again if someone turns their phone
  const fit = () => {
    const sharp = devicePixelRatio || 1;
    const pad = find('.maze-pad');
    const beside = matchMedia('(orientation: landscape) and (max-height: 31rem)').matches; // the controls, on a sideways phone
    const wide = innerWidth - 28 - (beside ? pad.offsetWidth + 24 : 0);
    const high =
      innerHeight - 56 - find('.maze-top').offsetHeight - help.offsetHeight - (beside ? 0 : pad.offsetHeight);
    const scale = Math.max(
      1,
      Math.floor(Math.min(wide / canvas.width, high / canvas.height) * sharp) / sharp,
    );
    canvas.style.width = `${canvas.width * scale}px`;
    canvas.style.height = `${canvas.height * scale}px`;
  };

  const setUp = () => {
    const short = innerHeight < 500;
    const tall = innerHeight > innerWidth;
    // The maze is bigger than the screen shows. The view follows the hero
    const [columns, rows] = tall ? [17, 23] : short ? [25, 13] : [27, 19];
    const [across, down] = tall ? [11, 15] : short ? [17, 9] : [19, 13];
    const { open, start } = digMaze(columns, rows);
    const { steps, furthest } = measure(open, start);
    maze = {
      columns,
      rows,
      across,
      down,
      open,
      chest: furthest,
      opened: false,
      hearts: [],
      nextHeart: 0,
      hero: { ...start, fromX: start.x, fromY: start.y, moved: -1000, facing: 'up' },
      piglet: null,
      seen: open.map((row) => row.map(() => noFog)),
    };

    // Plants, puddles and creatures go on open tiles, away from the hero and the chest
    const spots = [];
    steps.forEach((row, y) =>
      row.forEach((far, x) => far > 2 && !(x === furthest.x && y === furthest.y) && spots.push({ x, y })),
    );
    const take = () => spots.splice(Math.floor(Math.random() * spots.length), 1)[0];
    const few = ['growth', 'growth', 'growth', 'growth', 'growth', 'puddle', 'puddle', 'creatures', 'creatures'];
    maze.things = [...few, ...few].map((kind) => ({ kind, look: Math.floor(Math.random() * 3), ...take() }));
    // The piglet starts a good walk away, just off the way to the chest, so it has to be found but not hunted for
    const back = ({ x, y }) =>
      Object.values(DIRECTIONS)
        .map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
        .find((next) => open[next.y][next.x] && steps[next.y][next.x] === steps[y][x] - 1);
    const route = new Set();
    for (let tile = furthest; tile; tile = back(tile)) route.add(`${tile.x},${tile.y}`);
    const aside = (spot) => {
      let count = 0;
      for (let tile = spot; tile && !route.has(`${tile.x},${tile.y}`); tile = back(tile)) count++;
      return count;
    };
    const hidden = spots.filter((spot) => steps[spot.y][spot.x] > 12 && aside(spot) > 0 && aside(spot) < 5);
    const home = hidden.length ? pick(hidden) : take();
    maze.piglet = { ...home, fromX: home.x, fromY: home.y, moved: 0, pace: 420, left: true, found: 0, shied: 0 };

    canvas.width = across * TILE;
    canvas.height = down * TILE;
    fit();
    drawScene();
    look();
  };

  const drawScene = () => {
    scene = document.createElement('canvas');
    scene.width = maze.columns * TILE;
    scene.height = maze.rows * TILE;
    const ink = scene.getContext('2d');
    ink.fillStyle = '#1b1e1c';
    ink.fillRect(0, 0, scene.width, scene.height);
    maze.open.forEach((row, y) =>
      row.forEach((isOpen, x) => {
        const [left, top] = [x * TILE, y * TILE];
        if (isOpen) {
          // A few pebbles
          ink.fillStyle = '#30342f';
          for (let n = 0; n < 3; n++)
            ink.fillRect(left + Math.floor(Math.random() * 15), top + Math.floor(Math.random() * 15), 2, 1);
          return;
        }
        ink.drawImage(art.bricks, left % 96, top % 96, TILE, TILE, left, top, TILE, TILE);
        // Lighter stone than the rest of the website, so the path stands out from the walls
        ink.globalCompositeOperation = 'color-dodge';
        ink.fillStyle = '#8c8c8c';
        ink.fillRect(left, top, TILE, TILE);
        ink.globalCompositeOperation = 'source-over';
        // A pale edge wherever a wall meets the path
        ink.fillStyle = '#a9b1cb';
        if (maze.open[y - 1]?.[x]) ink.fillRect(left, top, TILE, 1);
        if (maze.open[y][x - 1]) ink.fillRect(left, top, 1, TILE);
        if (maze.open[y][x + 1]) ink.fillRect(left + TILE - 1, top, 1, TILE);
        if (maze.open[y + 1]?.[x]) {
          ink.fillRect(left, top + TILE - 1, TILE, 1);
          if (Math.random() < 0.18)
            ink.drawImage(
              art.vine,
              0,
              16 * Math.floor(Math.random() * 4),
              TILE,
              TILE,
              left,
              top + 2,
              TILE,
              TILE,
            );
        }
      }),
    );
    for (const { kind, look: which, x, y } of maze.things) {
      if (kind === 'puddle') ink.drawImage(art.puddle, 4, 0, TILE, 10, x * TILE, y * TILE + 5, TILE, 10);
      else
        ink.drawImage(
          art[kind],
          which * TILE,
          (kind === 'growth' ? 6 : 4) * TILE,
          TILE,
          TILE,
          x * TILE,
          y * TILE,
          TILE,
          TILE,
        );
    }
  };

  // Remembers the tiles in the torchlight, and tells screen readers which ways are open
  const look = () => {
    const { hero, seen, open, chest } = maze;
    for (let y = hero.y - 3; y <= hero.y + 3; y++)
      for (let x = hero.x - 3; x <= hero.x + 3; x++)
        if (seen[y]?.[x] === false && Math.hypot(x - hero.x, y - hero.y) < 3.5) seen[y][x] = true;
    const ways = Object.keys(DIRECTIONS).filter(
      (way) => open[hero.y + DIRECTIONS[way][1]][hero.x + DIRECTIONS[way][0]],
    );
    const hint = [
      chest.y < hero.y && 'up',
      chest.y > hero.y && 'down',
      chest.x < hero.x && 'left',
      chest.x > hero.x && 'right',
    ].filter(Boolean);
    const nearby = !maze.piglet.found && toHero()[maze.piglet.y][maze.piglet.x] < 6;
    say(
      atChest()
        ? 'You reached the chest. Press the space bar to open it.'
        : `You can go ${ways.join(', ')}. The treasure is ${hint.join(' and ')} from here.${nearby ? ' You hear a piglet nearby.' : ''}`,
    );
    help.textContent = atChest()
      ? 'A chest! Press the space bar to open it.'
      : 'Arrow keys to move. Space bar to open the chest.';
  };

  const atChest = () => Math.abs(maze.hero.x - maze.chest.x) + Math.abs(maze.hero.y - maze.chest.y) <= 1;

  const step = (way, now) => {
    const { hero, open, chest } = maze;
    const [dx, dy] = DIRECTIONS[way];
    if (maze.opened || now - hero.moved < 140) return;
    hero.facing = way;
    const [x, y] = [hero.x + dx, hero.y + dy];
    if (!open[y][x] || (x === chest.x && y === chest.y)) return;
    Object.assign(hero, { fromX: hero.x, fromY: hero.y, x, y, moved: now });
    look();
    meet(now);
  };

  const openChest = () => {
    if (!atChest() || maze.opened) return;
    maze.opened = true;
    held = null;
    say('');
    setTimeout(
      () => {
        won.hidden = false;
        won.querySelector('p').focus();
      },
      still ? 0 : 700,
    );
  };

  const toHero = () => measure(maze.open, maze.hero).steps; // how many steps every tile is from the hero

  // Catch up with the piglet and it's yours
  const meet = (now) => {
    const { piglet } = maze;
    if (piglet.found || toHero()[piglet.y][piglet.x] > 1) return;
    piglet.found = now;
    say(`You found the piglet! It follows you now. ${find('.maze-heard').textContent.replace(' You hear a piglet nearby.', '')}`);
  };

  // The piglet is a little shy. It wanders, and when the hero gets close it might take a step or two back, then waits.
  // Once it's found, it trots along behind
  const wander = (now) => {
    const { piglet, open, chest } = maze;
    if (now - piglet.moved < piglet.pace || (still && !piglet.found)) return;
    const steps = toHero();
    const far = steps[piglet.y][piglet.x];
    let ways = Object.values(DIRECTIONS).filter(
      ([dx, dy]) =>
        open[piglet.y + dy][piglet.x + dx] && !(piglet.x + dx === chest.x && piglet.y + dy === chest.y),
    );
    const gets = ([dx, dy]) => steps[piglet.y + dy][piglet.x + dx];
    if (piglet.found) {
      if (far < 2) return;
      ways = ways.filter((way) => gets(way) < far);
      piglet.pace = far > 2 ? 110 : 150;
    } else if (far < 6) {
      // Mostly it stops for a look
      const back = far < 4 && piglet.shied < 2 && Math.random() < 0.4;
      ways = back ? ways.filter((way) => gets(way) > far) : [];
      if (ways.length) piglet.shied++;
    } else {
      const onward = ways.filter(
        ([dx, dy]) => piglet.x + dx !== piglet.fromX || piglet.y + dy !== piglet.fromY,
      );
      if (onward.length) ways = onward;
    }
    if (!ways.length) {
      Object.assign(piglet, { fromX: piglet.x, fromY: piglet.y, moved: now });
      return;
    }
    const [dx, dy] = pick(ways);
    Object.assign(piglet, {
      fromX: piglet.x,
      fromY: piglet.y,
      x: piglet.x + dx,
      y: piglet.y + dy,
      moved: now,
    });
    if (dx) piglet.left = dx < 0;
  };

  // Where something is on its way from one tile to the next
  const between = ({ fromX, fromY, x, y, moved }, now, time) => {
    const part = still ? 1 : Math.min(1, (now - moved) / time);
    return [Math.round((fromX + (x - fromX) * part) * TILE), Math.round((fromY + (y - fromY) * part) * TILE)];
  };

  const BIG_HEART = [' ## ## ', '#######', '#######', ' ##### ', '  ###  ', '   #   '];
  const SMALL_HEART = [' # # ', '#####', ' ### ', '  #  '];
  const heart = (shape, left, top) => {
    const paint = (dx, dy) =>
      shape.forEach((line, y) =>
        [...line].forEach((dot, x) => dot === '#' && pen.fillRect(left + x + dx, top + y + dy, 1, 1)),
      );
    pen.fillStyle = '#2a0a14'; // an outline, so they show up against the piglet
    Object.values(DIRECTIONS).forEach(([dx, dy]) => paint(dx, dy));
    pen.fillStyle = '#d9304f';
    paint(0, 0);
  };

  const draw = (now) => {
    const { hero, piglet, chest, seen, opened } = maze;
    // Keep the hero in the middle, but never look past the edge of the maze
    const [heroX, heroY] = between(hero, now, 130);
    const viewX = Math.max(0, Math.min(scene.width - canvas.width, heroX + 8 - canvas.width / 2));
    const viewY = Math.max(0, Math.min(scene.height - canvas.height, heroY + 8 - canvas.height / 2));
    pen.save();
    pen.translate(-viewX, -viewY);
    pen.drawImage(scene, 0, 0);
    pen.drawImage(
      art.hero,
      (opened ? 7 : 6) * TILE,
      0,
      TILE,
      TILE,
      chest.x * TILE,
      chest.y * TILE,
      TILE,
      TILE,
    );

    const [pigletX, pigletY] = between(piglet, now, piglet.pace);
    pen.save();
    pen.translate(pigletX + 8, pigletY + 3);
    if (!piglet.left) pen.scale(-1, 1);
    const trotting =
      !still && now - piglet.moved < piglet.pace && (piglet.x !== piglet.fromX || piglet.y !== piglet.fromY);
    const trot = trotting ? Math.floor(now / 90) % 2 : 0; // two frames: legs apart, legs together
    pen.drawImage(art.piglet, 0, trot * 13, TILE, 13, -8, 0, TILE, 13);
    pen.restore();

    const walking = !still && now - hero.moved < 130 ? 1 : 0;
    const row = { down: 0, up: 2, left: 4, right: 4 }[hero.facing];
    pen.save();
    pen.translate(heroX + 8, heroY - 2);
    if (hero.facing === 'left') pen.scale(-1, 1);
    pen.drawImage(art.hero, (row + walking) * TILE, 0, TILE, TILE, -8, 0, TILE, TILE);
    pen.restore();

    // A burst of hearts when the piglet is found, then one now and then from either of them.
    // For anyone who limits animation, it's a single heart that stays still
    if (still && piglet.found && now - piglet.found < 1600) heart(BIG_HEART, pigletX + 5, pigletY - 6);
    if (piglet.found && !still) {
      if (now > maze.nextHeart) {
        if (maze.nextHeart) maze.hearts.push({ from: pick(['hero', 'piglet']), born: now, drift: 0, rise: 9 });
        else
          for (let n = 0; n < 12; n++) {
            const angle = (((n * 5) % 12) / 11) * Math.PI; // a fan from left to right, in a shuffled order
            const reach = 20 + Math.random() * 10;
            maze.hearts.push({
              from: n % 2 ? 'hero' : 'piglet',
              born: now + n * 45,
              drift: -Math.cos(angle) * reach,
              rise: 5 + Math.sin(angle) * reach,
            });
          }
        maze.nextHeart = now + 2200 + Math.random() * 3800;
      }
      maze.hearts = maze.hearts.filter(({ born }) => now - born < 1500);
      for (const { from, born, drift, rise } of maze.hearts) {
        const age = (now - born) / 1500;
        if (age < 0) continue; // still waiting its turn
        const out = 1 - (1 - age) ** 2; // quick at first, then slowing
        const [x, y] = from === 'hero' ? [heroX + 5, heroY - 7] : [pigletX + 5, pigletY - 3];
        heart(SMALL_HEART, x + Math.round(drift * out + Math.sin(age * 7) * 1.5), y - Math.round(rise * out));
      }
    }
    pen.restore();

    // Torchlight: bright, then speckled, then dim where you've already been, then black
    const flicker = still ? 0 : Math.sin(now / 130) + Math.sin(now / 47) * 0.6;
    const picture = pen.getImageData(0, 0, canvas.width, canvas.height);
    const { data, width, height } = picture;
    for (let row = 0, i = 0; row < height; row++) {
      const y = row + viewY;
      for (let column = 0; column < width; column++, i += 4) {
        const x = column + viewX;
        const far = Math.hypot(x - heroX - 8, y - heroY - 6) + flicker;
        let light = seen[Math.floor(y / TILE)][Math.floor(x / TILE)] ? 0.7 : 0;
        if (far < 34 || (far < 46 && (x + y) % 2)) light = 1;
        else if (far < 56) light = Math.max(light, 0.8);
        const lit = light === 1; // warm, and a little brighter than the stone really is
        data[i] *= light * (lit ? 1.45 : 1);
        data[i + 1] *= light * (lit ? 1.25 : 1);
        data[i + 2] *= light;
      }
    }
    pen.putImageData(picture, 0, 0);
  };

  const tick = (now) => {
    if (held) step(held, now);
    wander(now);
    meet(now);
    draw(now);
    frame = requestAnimationFrame(tick);
  };

  dialog.addEventListener('keydown', (event) => {
    const way = KEYS[event.key] || KEYS[event.key.toLowerCase()];
    if (event.ctrlKey || event.metaKey || event.altKey || !won.hidden) return;
    if (way) {
      event.preventDefault();
      held = way;
      step(way, performance.now());
    } else if (event.key === ' ' && !event.target.closest('button')) {
      event.preventDefault();
      openChest();
    }
  });
  dialog.addEventListener('keyup', (event) => {
    if (held === (KEYS[event.key] || KEYS[event.key.toLowerCase()])) held = null;
  });

  // The buttons for touch screens. Hold one down to keep walking
  find('.maze-pad').addEventListener('pointerdown', (event) => {
    const way = event.target.closest('button')?.dataset.way;
    if (!DIRECTIONS[way]) return;
    event.preventDefault();
    held = way;
    step(way, performance.now());
  });
  const letGo = () => {
    held = null;
  };
  ['pointerup', 'pointercancel', 'blur'].forEach((name) => addEventListener(name, letGo));
  addEventListener('resize', fit);
  find('.maze-pad').addEventListener('contextmenu', (event) => event.preventDefault());
  find('.maze-pad').addEventListener('click', (event) => {
    const way = event.target.closest('button')?.dataset.way;
    if (way === 'open') openChest();
    else if (way && !event.detail) step(way, performance.now()); // pressed with a keyboard or screen reader
  });

  find('.maze-again').addEventListener('click', () => {
    won.hidden = true;
    setUp();
    board.focus();
  });
  dialog
    .querySelectorAll('.maze-leave')
    .forEach((button) => button.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('close', () => {
    cancelAnimationFrame(frame);
    ['pointerup', 'pointercancel', 'blur'].forEach((name) => removeEventListener(name, letGo));
    removeEventListener('resize', fit);
    document.documentElement.classList.remove('in-maze');
    dialog.remove();
  });

  document.documentElement.classList.add('in-maze');
  dialog.showModal();
  setUp();
  board.focus();
  frame = requestAnimationFrame(tick);
};
