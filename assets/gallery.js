// Opens screenshots larger on the same page. Without this script, each one is still a link to the full picture
const links = [...document.querySelectorAll('.versions figure > a')];

const viewer = document.createElement('dialog');
viewer.className = 'viewer';
viewer.setAttribute('aria-labelledby', 'viewer-title');
viewer.innerHTML = `
  <div class="viewer-top">
    <p id="viewer-title" aria-live="polite"></p>
    <button type="button" class="viewer-close">Close</button>
  </div>
  <div class="viewer-frame">
    <button type="button" class="viewer-zoom" aria-pressed="false" aria-label="Zoom in"><img alt="" width="1120" height="700"></button>
  </div>
  <div class="viewer-bottom">
    <button type="button" class="viewer-previous">Previous</button>
    <p class="viewer-caption"></p>
    <button type="button" class="viewer-next">Next</button>
  </div>`;
document.body.append(viewer);

const frame = viewer.querySelector('.viewer-frame');
const zoom = viewer.querySelector('.viewer-zoom');
const picture = viewer.querySelector('img');
let current = 0;

const zoomed = () => zoom.getAttribute('aria-pressed') === 'true';
const setZoom = (on, across = 0.5, down = 0.5) => {
  zoom.style.width = '';
  zoom.setAttribute('aria-pressed', on);
  if (!on) return;
  // At least the picture's real size, and always clearly bigger than it was
  zoom.style.width = `${Math.max(picture.width, 1120, picture.clientWidth * 1.8)}px`;
  frame.scrollTo(
    zoom.offsetWidth * across - frame.clientWidth / 2,
    zoom.offsetHeight * down - frame.clientHeight / 2,
  );
};

const show = (number) => {
  current = (number + links.length) % links.length;
  const figure = links[current].closest('figure');
  const small = figure.querySelector('img');
  setZoom(false);
  picture.src = links[current].href;
  picture.alt = small.alt;
  viewer.querySelector('#viewer-title').textContent =
    `${figure.querySelector('h3').textContent} (${current + 1} of ${links.length})`;
  viewer.querySelector('.viewer-caption').textContent = figure.querySelector('figcaption').textContent;
};

links.forEach((link, number) => {
  link.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return; // they asked for a new tab
    event.preventDefault();
    show(number);
    // Stops the page behind from scrolling, or shifting when its scroll bar goes
    const page = document.documentElement;
    page.style.paddingRight = `${innerWidth - page.clientWidth}px`;
    page.style.overflow = 'hidden';
    viewer.showModal();
    zoom.focus();
  });
});

viewer.querySelector('.viewer-previous').addEventListener('click', () => show(current - 1));
viewer.querySelector('.viewer-next').addEventListener('click', () => show(current + 1));
viewer.querySelector('.viewer-close').addEventListener('click', () => viewer.close());
viewer.addEventListener('keydown', (event) => {
  if (zoomed()) return; // the arrows move around the picture instead
  if (event.key === 'ArrowLeft') show(current - 1);
  if (event.key === 'ArrowRight') show(current + 1);
});

// Drag to look around a zoomed picture with a mouse. Touch screens already do this on their own
let drag = null;
frame.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'mouse' || event.button || !zoomed()) return;
  drag = { x: event.clientX, y: event.clientY, left: frame.scrollLeft, top: frame.scrollTop, moved: false };
});
addEventListener('pointermove', (event) => {
  if (!drag) return;
  const [across, down] = [event.clientX - drag.x, event.clientY - drag.y];
  if (Math.hypot(across, down) > 5) drag.moved = true;
  frame.scrollTo(drag.left - across, drag.top - down);
});
addEventListener('pointerup', () => setTimeout(() => (drag = null)));
picture.addEventListener('dragstart', (event) => event.preventDefault());

// Select the picture to zoom in or out, or the space around it to close
viewer.addEventListener('click', (event) => {
  if (drag?.moved) return;
  if (event.target.closest('.viewer-zoom')) {
    const box = picture.getBoundingClientRect();
    const byKeyboard = !event.detail;
    setZoom(
      !zoomed(),
      byKeyboard ? 0.5 : (event.clientX - box.left) / box.width,
      byKeyboard ? 0.5 : (event.clientY - box.top) / box.height,
    );
  } else if (event.target === viewer || event.target === frame) viewer.close();
});

viewer.addEventListener('close', () => {
  document.documentElement.style.paddingRight = '';
  document.documentElement.style.overflow = '';
  links[current].focus({ preventScroll: true });
  links[current].scrollIntoView({ block: 'nearest', behavior: 'instant' });
});
