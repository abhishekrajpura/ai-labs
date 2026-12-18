/* Keeps keyboard focus in place when a page redraws, hides or disables the control being used.
   It focuses the matching new control, or the nearest visible container until that control is back. */
(() => {
 let want = null, holder = null;
 const usable = el => el.isConnected && !el.disabled && el.getClientRects().length > 0;
 const selectorOf = el => {
  if (el.id) return '#' + CSS.escape(el.id);
  const data = [...el.attributes].filter(a => a.name.startsWith('data-'));
  return data.length ? el.tagName + data.map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join('') : null;
 };
 const parentsOf = el => { const out = []; for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) out.push(p); return out; };
 const describe = el => {
  const parents = parentsOf(el), own = selectorOf(el);
  if (!own) return { el, parents, selector: null };
  const scope = el.id ? null : parents.find(p => p.id);
  const selector = (scope ? '#' + CSS.escape(scope.id) + ' ' : '') + own;
  return { el, parents, selector, index: [...document.querySelectorAll(selector)].indexOf(el) };
 };
 const find = w => {
  if (usable(w.el)) return w.el;
  const el = w.selector && document.querySelectorAll(w.selector)[w.index];
  return el && usable(el) ? el : null;
 };
 const hold = el => {
  holder = el;
  if (!el.hasAttribute('tabindex')) {
   el.setAttribute('tabindex', '-1');
   el.addEventListener('blur', () => el.removeAttribute('tabindex'), { once: true });
  }
  el.focus({ preventScroll: true });
 };
 const restore = () => {
  if (!want) return;
  const now = document.activeElement;
  const lost = !now || now === document.body || !usable(now);
  if (!lost && now !== holder) return;
  const el = find(want);
  if (el) { holder = null; el.focus({ preventScroll: true }); return; }
  if (!lost) return;
  const box = want.parents.find(usable);
  if (box) hold(box);
 };
 document.addEventListener('focusin', e => { if (e.target !== holder) { holder = null; want = describe(e.target); } });
 // A click on empty space means the person left the control on purpose
 document.addEventListener('pointerdown', () => { want = null; holder = null; }, true);
 new MutationObserver(restore).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'hidden'] });
})();
