// Tiny DOM helpers. All writers are diffed so the 10 Hz refresh never churns the tree.
export function el(tag, cls, ...kids) {
  const [name, id] = tag.split('#');
  const n = document.createElement(name || 'div');
  if (id) n.id = id;
  let attrs = null;
  if (cls && typeof cls === 'object') { attrs = cls; cls = attrs.class; }
  if (cls) n.className = cls;
  if (attrs) for (const k in attrs) {
    if (k === 'class') continue;
    const v = attrs[k];
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'html') n.innerHTML = v;
    else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c);
  return n;
}
export function btn(cls, onclick, ...kids) {
  return el('button', { class: cls, type: 'button', onclick }, ...kids);
}
export function text(node, value) {
  const s = String(value);
  if (node._t !== s) { node._t = s; node.textContent = s; }
}
export function toggle(node, cls, on) {
  if (node.classList.contains(cls) !== !!on) node.classList.toggle(cls, !!on);
}
export function show(node, on) {
  const h = !on;
  if (node.hidden !== h) node.hidden = h;
}
export function width(node, frac) {
  const w = (Math.max(0, Math.min(1, frac || 0)) * 100).toFixed(1) + '%';
  if (node._w !== w) { node._w = w; node.style.width = w; }
}
/** Rebuild a container only when its signature changes. */
export function keyed(node, sig, build) {
  if (node._sig === sig) return false;
  node._sig = sig;
  node.replaceChildren(...[build()].flat().filter(Boolean));
  return true;
}
export const fmtTime = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
