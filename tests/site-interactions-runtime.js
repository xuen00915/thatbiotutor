'use strict';

const path = require('path');
const themeScript = process.argv[2];
if (!themeScript) throw new Error('Theme script path is required');

const api = require(path.resolve(themeScript));
const required = ['openMenu', 'closeMenu', 'toggleSubmenu', 'handleMenuKeydown', 'carouselIndex', 'swipeDirection', 'toggleFaq', 'prefersReducedMotion', 'formatCountUpValue'];
for (const name of required) {
  if (typeof api[name] !== 'function') throw new Error(`${name} must be exported`);
}

class MockElement {
  constructor() { this.hidden = true; this.attributes = new Map(); this.focused = false; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  focus() { this.focused = true; }
}

const menu = new MockElement();
const toggle = new MockElement();
toggle.setAttribute('aria-expanded', 'false');
api.openMenu(menu, toggle);
if (menu.hidden || toggle.getAttribute('aria-expanded') !== 'true') throw new Error('openMenu state failed');
api.closeMenu(menu, toggle, true);
if (!menu.hidden || toggle.getAttribute('aria-expanded') !== 'false' || !toggle.focused) throw new Error('closeMenu/focus return failed');

toggle.focused = false;
let prevented = false;
const escape = { key: 'Escape', preventDefault() { prevented = true; } };
for (const mobile of [true, false]) {
  api.syncNavigationViewport(menu, toggle, [], mobile);
  if (api.handleMenuKeydown(escape, menu, toggle) || prevented || toggle.focused || menu.hidden !== mobile) {
    throw new Error('Collapsed menu must leave Escape available to native dialogs and preserve navigation');
  }
}
api.openMenu(menu, toggle);
api.handleMenuKeydown(escape, menu, toggle);
if (!menu.hidden || !toggle.focused || !prevented || toggle.getAttribute('aria-expanded') !== 'false') throw new Error('Escape path failed');

const submenu = new MockElement();
const submenuToggle = new MockElement();
submenuToggle.setAttribute('aria-expanded', 'false');
api.toggleSubmenu(submenu, submenuToggle);
if (submenu.hidden || submenuToggle.getAttribute('aria-expanded') !== 'true') throw new Error('submenu touch/keyboard state failed');

if (api.carouselIndex(0, -1, 4) !== 3 || api.carouselIndex(3, 1, 4) !== 0) throw new Error('carousel previous/next wrapping failed');
if (api.swipeDirection(200, 100, 40) !== 1 || api.swipeDirection(100, 200, 40) !== -1 || api.swipeDirection(100, 120, 40) !== 0) throw new Error('carousel swipe path failed');

const faqButton = new MockElement();
const faqPanel = new MockElement();
faqButton.setAttribute('aria-expanded', 'false');
api.toggleFaq(faqButton, faqPanel);
if (faqPanel.hidden || faqButton.getAttribute('aria-expanded') !== 'true') throw new Error('FAQ ARIA state failed');

if (!api.prefersReducedMotion(() => ({ matches: true }))) throw new Error('Reduced-motion detection failed');
if (api.prefersReducedMotion(() => ({ matches: false }))) throw new Error('Normal-motion detection failed');

if (api.formatCountUpValue(912, '912+') !== '912+') throw new Error('Integer count-up formatting failed');
if (api.formatCountUpValue(2.3, '2.3') !== '2.3') throw new Error('Decimal count-up formatting failed');
for (const value of [0, 0.25, 0.75, 1]) {
  if (api.formatCountUpValue(value, '1 in 2') !== `${Math.round(value)} in 2`) throw new Error('Ratio numerator counts up while its denominator stays fixed');
}

if (typeof api.syncNavigationViewport !== 'function') throw new Error('syncNavigationViewport must be exported');
const resizeMenu = new MockElement();
const resizeToggle = new MockElement();
const resizeSubmenu = new MockElement();
const resizeSubmenuToggle = new MockElement();
resizeMenu.hidden = false;
resizeToggle.setAttribute('aria-expanded', 'true');
resizeSubmenu.hidden = false;
resizeSubmenuToggle.setAttribute('aria-expanded', 'true');
api.syncNavigationViewport(resizeMenu, resizeToggle, [{ menu: resizeSubmenu, toggle: resizeSubmenuToggle }], true);
if (!resizeMenu.hidden || resizeToggle.getAttribute('aria-expanded') !== 'false') throw new Error('mobile resize must reset the main menu');
if (!resizeSubmenu.hidden || resizeSubmenuToggle.getAttribute('aria-expanded') !== 'false') throw new Error('mobile resize must reset open submenus');
api.syncNavigationViewport(resizeMenu, resizeToggle, [{ menu: resizeSubmenu, toggle: resizeSubmenuToggle }], false);
if (resizeMenu.hidden || resizeToggle.getAttribute('aria-expanded') !== 'false') throw new Error('desktop resize must show the main menu without reporting it expanded');

// Ratios use the shared numeric count-up, matching the other counters and replaying.
for (const reduced of [false, true]) {
 const ratio = new MockElement();
 ratio.setAttribute('data-count-display', '1 in 2');
 ratio.setAttribute('data-count-target', '1');
 let callback, frames = [];
 ratio.animate = () => { throw new Error('Ratio must count instead of pulsing'); };
 api.initCountUps({querySelectorAll: () => [ratio]}, {
  matchMedia: () => ({matches: reduced}), requestAnimationFrame: fn => frames.push(fn),
  IntersectionObserver: class { constructor(fn) {callback=fn;} observe() {} unobserve() {} }
 });
 if (!reduced) {
  callback([{target:ratio,isIntersecting:true}]);
  frames.shift()(0);
  const rolling = [];
  for (const time of [400, 800, 1200, 1600]) { frames.shift()(time); rolling.push(ratio.textContent); }
  if(new Set(rolling).size < 3 || new Set(rolling.map(text => text.split(' in ')[0])).size < 3 || new Set(rolling.map(text => text.split(' in ')[1])).size < 3) throw new Error('Ratio should cycle through numbers before settling');
  frames.shift()(2000);
  if(ratio.getAttribute('data-count-complete') === 'true') throw new Error('Ratio should still run before 2.2 seconds');
  frames.shift()(2200);
  callback([{target:ratio,isIntersecting:false}]);
  callback([{target:ratio,isIntersecting:true}]);
  if(frames.length) throw new Error('Ratio must not replay on re-entry');
 }
 if(ratio.textContent !== '1 in 2') throw new Error('Ratio finishes with its original value');
}

// Classes numbers animate once per page load.
{
 const counter = new MockElement();
 counter.setAttribute('data-count-target', '912');
 counter.setAttribute('data-count-display', '912+');
 counter.closest = () => ({});
 let callback, frames = [], unobserved = false;
 api.initCountUps({querySelectorAll: () => [counter]}, {
  matchMedia: () => ({matches:false}), requestAnimationFrame: fn => frames.push(fn),
  IntersectionObserver: class { constructor(fn) {callback=fn;} observe() {} unobserve() {unobserved=true;} }
 });
 callback([{target:counter,isIntersecting:true}]);
 frames.shift()(0); frames.shift()(1100);
 if (counter.textContent === '912+') throw new Error('Classes number should visibly count up');
 frames.shift()(2200);
 if(counter.textContent !== '912+' || !unobserved) throw new Error('Classes counters stop observing after their first entry');
 callback([{target:counter,isIntersecting:false}]);
 callback([{target:counter,isIntersecting:true}]);
 if(frames.length || counter.textContent !== '912+') throw new Error('Classes counters stay settled on re-entry');
}

process.stdout.write('PASS: interaction runtime\n');

