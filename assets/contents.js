// "Back to contents" opens the list as well as going to it. Without this script it still goes there
const list = document.getElementById('contents');
const openList = () => {
  if (location.hash === '#contents') list.open = true;
};
for (const link of document.querySelectorAll('.to-contents a')) {
  link.addEventListener('click', () => {
    list.open = true;
    list.querySelector('summary').focus({ preventScroll: true });
  });
}
addEventListener('hashchange', openList);
openList();
