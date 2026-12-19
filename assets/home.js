// The landing page: drawings, things that grow, the quiz and the contact form

/* ---------- Pause button ---------- */
// Stops everything that moves, and starts it again. Not needed if the device already limits animation
const stillDevice = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pauses = document.querySelectorAll('.pause'); // one in the row of links, one in the menu
for (const pause of pauses) {
  pause.hidden = stillDevice;
  pause.addEventListener('click', () => {
    const paused = document.documentElement.classList.toggle('paused');
    for (const button of pauses) button.textContent = paused ? 'Play animations' : 'Pause animations';
  });
}

/* ---------- Typing ---------- */
// The cursor blinks by the headline, then drops down and types the next line. It's all over within five seconds
const line = document.getElementById('typed');
const period = document.querySelector('.period');
if (!stillDevice) {
  const text = line.textContent;
  const cursor = document.querySelector('.cursor');
  const typed = document.createTextNode('');
  const untyped = document.createElement('span');
  untyped.className = 'untyped';
  untyped.textContent = text;
  line.replaceChildren(typed, untyped);

  // An uneven rhythm: quick inside words, slower between them, with a breath after each comma
  const gaps = [...text].map((letter, i) => {
    const uneven = 0.4 + Math.random() * 1.2;
    if (text[i - 1] === ',') return uneven + 7;
    return letter === ' ' ? uneven + 1.2 : uneven;
  });
  const total = gaps.reduce((sum, gap) => sum + gap, 0);
  let sum = 0;
  const times = gaps.map((gap) => 700 + ((sum += gap) / total) * 3300); // starts at 0.7 seconds, ends at 4

  const start = performance.now();
  const type = (now) => {
    const skip = document.documentElement.classList.contains('paused');
    const count = skip ? text.length : times.filter((time) => time <= now - start).length;
    if (count && !line.contains(cursor)) {
      untyped.before(cursor);
      period.classList.add('shown');
    }
    typed.data = text.slice(0, count);
    untyped.textContent = text.slice(count);
    if (count < text.length) requestAnimationFrame(type);
    else cursor.classList.add('finished');
  };
  requestAnimationFrame(type);
}
if (stillDevice) period.classList.add('shown');
line.classList.add('ready');

/* ---------- Opening lines ---------- */
// The name and menu stay put while the headline scrolls up into a fade below them. The space closes as it goes,
// which brings the job line up to where the headline was. Then the page scrolls as usual.
// Skipped on screens too short to show all of the opening at once, so nobody has to read through the fade
if (!stillDevice) {
  const root = document.documentElement;
  const headline = document.querySelector('.intro h1');
  const job = document.querySelector('.status');
  const veil = document.querySelector('.veil');
  const top = (item) => item.getBoundingClientRect().top + scrollY;
  let space = 0;
  const fade = () => {
    const gone = Math.max(0, Math.min(space, scrollY));
    root.style.setProperty('--gone', gone + 'px');
    root.classList.toggle('fading', gone > 0);
  };
  const measure = () => {
    const edge = top(headline);
    space = job.getBoundingClientRect().bottom + scrollY <= innerHeight ? top(job) - edge : 0;
    root.style.setProperty('--space', space + 'px');
    root.classList.toggle('closes', space > 0);
    veil.style.setProperty('--edge', edge - top(veil) + 'px');
    fade();
  };
  addEventListener('scroll', fade, { passive: true });
  addEventListener('resize', measure);
  new ResizeObserver(measure).observe(document.querySelector('.intro')); // the fonts can load late
  measure();
}

/* ---------- Drawings ---------- */
// Plays each drawing, and the footsteps between rooms, as you reach them
if ('IntersectionObserver' in window) {
  // Each drawing waits until its middle reaches the middle of the screen. The gate opens sooner, a quarter of the way up,
  // so the night sky is still on screen as it goes black.
  // On a phone held sideways there is little room, so each one starts as soon as most of it is on screen
  const waiting = new Set([
    ...document.querySelectorAll('.gate, .shelf, .chest, .wizard, .hall, .marker'),
  ]);
  const play = (drawing) => {
    const target = drawing.matches('.marker') ? drawing : drawing.closest('.room') || drawing;
    target.classList.add('found');
    waiting.delete(drawing);
  };
  const gate = document.querySelector('.gate');
  const dungeon = document.querySelector('.dungeon');
  const look = () => {
    const short = innerHeight < 500;
    if (waiting.has(gate)) {
      // The closer the gate, the darker the sky
      const box = gate.getBoundingClientRect();
      const left = short ? box.top + box.height * 0.6 - innerHeight : box.top + box.height / 2 - innerHeight * 0.75;
      const way = left + scrollY; // how far it is from the top of the page to the spot where the gate opens
      dungeon.style.setProperty('--dusk', way > 0 ? Math.max(0, Math.min(1, scrollY / way)).toFixed(3) : 0);
    }
    waiting.forEach((drawing) => {
      const box = drawing.getBoundingClientRect();
      if (box.bottom <= 0) {
        // Jumping ahead from the menu skips the doors, so the ones behind you count as open and the room is lit
        if (drawing.matches('.gate, .hall')) play(drawing);
        return;
      }
      const ready = short
        ? box.top + box.height * 0.6 <= innerHeight
        : box.top + box.height / 2 <= innerHeight * (drawing.matches('.gate') ? 0.75 : 0.5);
      if (ready) play(drawing);
    });
  };
  addEventListener('scroll', look, { passive: true });
  // Doors also open when they're clicked. They open by themselves too, so nobody needs to
  document.querySelectorAll('.gate, .hall').forEach((door) =>
    door.addEventListener('click', () => {
      if (waiting.has(door)) play(door);
    }),
  );
  addEventListener('resize', look);
  look();

  // On very tall screens the last drawing may never reach the middle, so the footer sets it off
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    play(document.querySelector('.wizard'));
  }).observe(document.querySelector('footer'));

  // The stars twinkle, the coins glitter and the water drips only while they're on screen
  document.querySelectorAll('.intro, .coins, .drip').forEach((item) => {
    new IntersectionObserver(([entry]) => item.classList.toggle('lit', entry.isIntersecting), {
      threshold: item.matches('.long, .intro') ? 0 : 0.3,
    }).observe(item);
  });
}

/* ---------- Neglect ---------- */
// Scroll past part of the page and it gets dusty. Get well past it and it fills with cobwebs and rubble.
// It only changes out of sight, so people find it when they scroll back up. Nothing moves, so it's on for everyone
{
  const wall = document.createElement('span');
  wall.className = 'neglect';
  wall.setAttribute('aria-hidden', 'true');
  wall.hidden = true;
  document.querySelector('.dungeon').append(wall);

  const age = () => {
    [wall, ...document.querySelectorAll('.room')].forEach((place) => {
      const edge =
        place === wall
          ? place.parentElement.getBoundingClientRect().top
          : place.getBoundingClientRect().bottom;
      const past = -edge / innerHeight; // how many screens ago it went out of sight
      const stage = past > 1.5 ? 2 : past > 0.25 ? 1 : 0;
      if (stage <= (place.dataset.neglect || 0)) return;
      place.dataset.neglect = stage;
      place.hidden = false;
    });
  };
  addEventListener('scroll', age, { passive: true });
}

/* ---------- Shooting star ---------- */
// For anyone who opens the gate, then scrolls back to the top. It only happens once a visit
if (!stillDevice) {
  const wish = () => {
    if (scrollY > 40 || !document.querySelector('.gate.found')) return;
    removeEventListener('scroll', wish);
    if (document.documentElement.classList.contains('paused')) return;
    const star = document.createElement('span');
    star.className = 'shooting-star';
    star.setAttribute('aria-hidden', 'true');
    star.addEventListener('animationend', () => star.remove());
    document.querySelector('.intro').append(star);
  };
  addEventListener('scroll', wish, { passive: true });
}

/* ---------- Growths and creatures ---------- */
// After 10 seconds, things start growing out of the stone in three steps, and creatures climb out to join them.
// Everything stays once it's out. It fills in what's on screen first, then the rest of the dungeon. Off for anyone who limits animation
if (!stillDevice) {
  const dungeon = document.querySelector('.dungeon');
  const most = innerWidth < 768 ? 12 : 16;
  let count = 0;

  // The bare stone ledges: the castle wall, the tops of rooms and the floors of rooms
  const ledges = [{ place: dungeon, type: '', door: 0 }];
  document.querySelectorAll('.room').forEach((room, index) => {
    ledges.push({ place: room, type: 'above', door: index ? 72 : 160 });
    if (room.id !== 'contact') ledges.push({ place: room, type: 'floor', door: 72 }); // the coins are on that floor
  });

  const grow = () => {
    const brick = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--b'));
    const size = brick * 16;
    // Leaves out any ledge that is full, or too narrow beside its door
    const open = ledges
      .map((ledge) => {
        const box = ledge.place.getBoundingClientRect();
        const y = ledge.type === 'floor' ? box.bottom - brick * 8 : box.top;
        return {
          ...ledge,
          box,
          seen: y > size && y < innerHeight,
          items: ledge.place.querySelectorAll(`:scope > .life[data-on="${ledge.type}"]`),
        };
      })
      .filter(({ items, box, door }) => items.length < 3 && box.width / 2 - brick * 8 - size > door);
    const seen = open.filter((ledge) => ledge.seen);
    const choices = seen.length ? seen : open;
    if (!choices.length) return;

    // Picks a spot measured from the middle, clear of the door and anything already there
    const { place, type, door, box, items } = choices[Math.floor(Math.random() * choices.length)];
    const pool = type === 'floor' && place.querySelector('.drip.long')?.getBoundingClientRect();
    const reach = box.width / 2 - brick * 8;
    const puddle = type === 'above' && place.querySelector('.drip:not(.long)') ? door + brick * 24 : door; // and clear of the water
    for (let tries = 0; tries < 40; tries++) {
      const x = -reach + Math.random() * (reach * 2 - size);
      if (x < puddle && x + size > -door) continue;
      const left = box.left + box.width / 2 + x;
      if (pool && left < pool.right + brick * 16 && left + size > pool.left) continue;
      if ([...items].some((item) => Math.abs(item.dataset.x - x) < size * 1.5)) continue;
      const creature = count % 4 === 3;
      const item = document.createElement('span');
      item.className = `life ${type} ${creature ? 'creature' : 'growth'}`;
      item.dataset.on = type;
      item.dataset.x = Math.round(x);
      item.setAttribute('aria-hidden', 'true');
      item.style.left = `calc(50% + ${Math.round(x)}px)`;
      item.style.setProperty('--kind', Math.floor(Math.random() * 3));
      if (creature) {
        item.style.setProperty('--wait', `${(8 + Math.random() * 6).toFixed(1)}s`); // so they don't blink together
      } else {
        item.style.setProperty('--frame', 0);
        [2, 4, 6].forEach((frame, step) =>
          setTimeout(() => item.style.setProperty('--frame', frame), 100 + step * 7000),
        );
      }
      place.append(item);
      count++;
      return;
    }
  };

  const isPaused = () => document.documentElement.classList.contains('paused');
  setTimeout(() => {
    if (!isPaused()) grow();
    const timer = setInterval(() => {
      if (!document.hidden && !isPaused()) grow();
      if (count >= most) clearInterval(timer);
    }, 4000);
  }, 10000);
}

/* ---------- Vines ---------- */
// After 35 seconds, vines start creeping down the walls, one every four seconds. The room you're looking at goes first
if (!stillDevice) {
  const walls = [...document.querySelectorAll('.room')].flatMap((room) =>
    ['left', 'right'].map((side) => ({ room, side })),
  );

  const creep = () => {
    if (document.hidden || document.documentElement.classList.contains('paused')) return;
    const onScreen = ({ room }) => {
      const box = room.getBoundingClientRect();
      return box.top < innerHeight * 0.8 && box.bottom > innerHeight * 0.2;
    };
    const [{ room, side }] = walls.splice(Math.max(0, walls.findIndex(onScreen)), 1);
    const vine = document.createElement('span');
    vine.className = `vine ${side}`;
    vine.setAttribute('aria-hidden', 'true');
    vine.style.setProperty('--length', `${Math.round(35 + Math.random() * 40)}%`);
    room.append(vine);
    if (!walls.length) clearInterval(timer);
  };
  let timer;
  setTimeout(() => {
    timer = setInterval(creep, 4000);
    creep();
  }, 35000);
}

/* ---------- The mouse ---------- */
// Comes out to drink once someone has seen at least half of the About me box, and only when they can see the puddle
if (!stillDevice) {
  const about = document.getElementById('about');
  const puddle = about.querySelector('.drip.long');
  let from = Infinity; // how much of the box has been on screen, from top to bottom
  let to = 0;
  const timer = setInterval(() => {
    if (document.hidden || document.documentElement.classList.contains('paused')) return;
    const { top, bottom, height } = about.getBoundingClientRect();
    if (bottom <= 0 || top >= innerHeight) return;
    from = Math.min(from, Math.max(0, -top));
    to = Math.max(to, Math.min(height, innerHeight - top));
    if (to - from < height / 2 || bottom > innerHeight || bottom < 80) return;
    const mouse = document.createElement('span');
    mouse.className = 'mouse';
    puddle.append(mouse);
    // Starts its sips in step with the drip
    const [drop] = puddle.getAnimations();
    const sips = mouse.getAnimations().find((move) => move.animationName === 'drink');
    if (drop && sips) sips.startTime = drop.startTime;
    clearInterval(timer);
  }, 500);
}

/* ---------- The treasure chest ---------- */
// There's more to the chest than it looks. The game behind it only loads if someone opens it
const chest = document.querySelector('.chest');
const secret = document.createElement('button');
secret.type = 'button';
secret.className = 'secret';
secret.setAttribute('aria-label', 'Open the treasure chest');
let opening = false;
secret.addEventListener('click', async () => {
  if (opening) return;
  opening = true;
  try {
    if (!document.querySelector('link[href^="/assets/maze.css"]')) {
      const styles = document.createElement('link');
      styles.rel = 'stylesheet';
      styles.href = '/assets/maze.css?3';
      const ready = new Promise((resolve, reject) => {
        styles.onload = resolve;
        styles.onerror = reject;
      });
      document.head.append(styles);
      await ready;
    }
    const { play } = await import('/assets/maze.js?6');
    await play();
  } catch {
    // It didn't load, so the chest is just a chest
  }
  opening = false;
});
chest.removeAttribute('aria-hidden');
chest.append(secret);

/* ---------- About me quiz ---------- */
// The About me quiz: a wrong answer sends you back up for another look, the right one opens the lock
const quiz = document.getElementById('quiz');
const tryAgain = document.getElementById('try-again');
const correct = document.getElementById('correct');
quiz.hidden = false;

quiz.addEventListener('submit', (event) => {
  event.preventDefault();
  const right = new FormData(quiz).get('answer') === 'all';
  const message = right ? correct : tryAgain;
  quiz.reset();
  quiz.hidden = right;
  tryAgain.hidden = right;
  correct.hidden = !right;
  // Moves to the message, so keyboard and screen reader users land on it too
  message.focus({ preventScroll: true });
  message.scrollIntoView({ behavior: stillDevice ? 'auto' : 'smooth', block: right ? 'center' : 'start' });
});

/* ---------- Contact form ---------- */
// Sends the form without leaving the page
const form = document.getElementById('contact-form');
const result = document.getElementById('form-result');
const button = form.querySelector('button');

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  const captcha = form.querySelector('[name="h-captcha-response"]');
  if (!captcha || !captcha.value) {
    result.textContent = captcha
      ? 'Check the CAPTCHA box first, then hit Send.'
      : "The CAPTCHA hasn't loaded. Refresh the page or turn off your ad blocker, then try again.";
    return;
  }

  button.disabled = true;
  result.textContent = 'Sending...';
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    if (!response.ok) throw new Error('Not sent');
    form.reset();
    result.textContent = 'Sent.';
    location.href = '/sent/'; // the page with the sealed letter
  } catch (error) {
    result.textContent = "That didn't send. Give it a few minutes and try again.";
  }
  if (window.hcaptcha) window.hcaptcha.reset();
  button.disabled = false;
});
