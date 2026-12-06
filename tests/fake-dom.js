// A tiny stand-in for the DOM, enough for the overlay panels (ui/*.js) under node:test. Not a test file itself.
class FakeNode {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.parent = null;
    this.className = "";
    this.hidden = false;
    this.disabled = false;
    this.value = "";
    this.style = { setProperty() {} };
    this.dataset = {};
    this.attrs = {};
    this.listeners = {};
    this.innerHTML = "";
    this._text = "";
    const node = this;
    this.classList = {
      contains: (c) => node.className.split(/\s+/).includes(c),
      add: (c) => !node.classList.contains(c) && (node.className = `${node.className} ${c}`.trim()),
      remove: (c) => (node.className = node.className.split(/\s+/).filter((x) => x && x !== c).join(" ")),
      toggle: (c, on = !node.classList.contains(c)) => (on ? node.classList.add(c) : node.classList.remove(c)),
    };
  }
  get textContent() {
    return this._text + this.children.map((c) => c.textContent).join("");
  }
  set textContent(t) {
    this.children = [];
    this._text = String(t);
  }
  append(...nodes) {
    for (const n of nodes) {
      const node = typeof n === "string" ? Object.assign(new FakeNode("#text"), { _text: n }) : n;
      node.parent?.children.splice(node.parent.children.indexOf(node), 1);
      node.parent = this;
      this.children.push(node);
    }
  }
  replaceChildren(...nodes) {
    this.children = [];
    this._text = "";
    this.append(...nodes);
  }
  before(node) {
    node.parent?.children.splice(node.parent.children.indexOf(node), 1);
    node.parent = this.parent;
    this.parent.children.splice(this.parent.children.indexOf(this), 0, node);
  }
  contains(node) {
    for (let n = node; n; n = n.parent) if (n === this) return true;
    return false;
  }
  closest(sel) {
    for (let n = this; n; n = n.parent) if (n.tagName === sel.toUpperCase()) return n;
    return null;
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  getAttribute(k) {
    return this.attrs[k] ?? null;
  }
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  dispatch(type, e = {}) {
    for (const fn of this.listeners[type] ?? []) fn({ target: this, preventDefault() {}, ...e });
  }
  click() {
    if (!this.disabled) this.dispatch("click");
  }
  focus() {
    globalThis.document.activeElement = this;
  }
  blur() {
    if (globalThis.document.activeElement === this) globalThis.document.activeElement = null;
  }
  getContext() {
    return null;
  }
  /** Every node under this one (itself included) that matches `pred`. */
  findAll(pred) {
    const out = pred(this) ? [this] : [];
    for (const c of this.children) out.push(...c.findAll(pred));
    return out;
  }
  /** Nodes whose class list has `cls`. */
  byClass(cls) {
    return this.findAll((n) => n.classList.contains(cls));
  }
  /** Is this node shown: neither it nor a parent is hidden? */
  get shown() {
    for (let n = this; n; n = n.parent) if (n.hidden) return false;
    return true;
  }
}

/** Installs a fresh fake `document` and returns a root element to build into. */
export function fakeDom() {
  globalThis.document = { createElement: (tag) => new FakeNode(tag), activeElement: null };
  return new FakeNode("div");
}

/** A fake overlay `ui` for panels that adopt themselves into it (createVersusUi, createWardrobe). */
export function fakeUi(root) {
  const screens = [];
  return {
    screens,
    resultSlot: new FakeNode("div"),
    adopt(screen) {
      screen.hidden = true;
      screens.push(screen);
      root.append(screen);
    },
    hideAll() {
      for (const s of screens) s.hidden = true;
    },
  };
}
