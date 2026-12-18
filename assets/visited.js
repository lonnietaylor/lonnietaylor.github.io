// Remembers for 30 days which pages you've opened, so the wording can change a little. Nothing else is stored.
// Each page names its own cookie in <body data-visited="...">
const remember = (name) => {
  try {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${name}=1; path=/; max-age=2592000; SameSite=Lax${secure}`;
  } catch {
    // Cookies are blocked, so there's nothing to save
  }
};
const remembers = (name) => {
  try {
    return document.cookie.split('; ').includes(`${name}=1`);
  } catch {
    return false;
  }
};

// The project page's link back to the dungeon reads differently if you've already been there
const crawl = document.getElementById('crawl');
if (crawl && remembers('seen-dungeon')) crawl.textContent = 'See the dungeon crawl again';

const thisPage = document.body.dataset.visited;
remember(thisPage);

// Marks each project and guide Undiscovered or Discovered.
// If this page's own cookie didn't save, cookies are blocked and there's no way to know, so it shows nothing
const labels = document.querySelectorAll('.discovered');
const markDiscovered = () => {
  labels.forEach((label) => {
    const read = remembers(label.dataset.cookie);
    label.textContent = read ? 'Discovered' : 'Undiscovered';
    label.classList.toggle('read', read);
    label.hidden = !remembers(thisPage);
  });
};
markDiscovered();

// Checks again when someone comes back, with the back button or from another tab
addEventListener('pageshow', markDiscovered);
addEventListener('focus', markDiscovered);
document.addEventListener('visibilitychange', markDiscovered);
