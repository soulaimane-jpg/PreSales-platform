var tt = Object.defineProperty;
var nt = (t, e, n) => e in t ? tt(t, e, { enumerable: !0, configurable: !0, writable: !0, value: n }) : t[e] = n;
var A = (t, e, n) => nt(t, typeof e != "symbol" ? e + "" : e, n);
function ce() {
}
function Le(t) {
  return t();
}
function ze() {
  return /* @__PURE__ */ Object.create(null);
}
function le(t) {
  t.forEach(Le);
}
function Te(t) {
  return typeof t == "function";
}
function st(t, e) {
  return t != t ? e == e : t !== e || t && typeof t == "object" || typeof t == "function";
}
let me;
function Ne(t, e) {
  return t === e ? !0 : (me || (me = document.createElement("a")), me.href = e, t === me.href);
}
function ot(t) {
  return Object.keys(t).length === 0;
}
const it = typeof window < "u" ? window : typeof globalThis < "u" ? globalThis : (
  // @ts-ignore Node typings have this
  global
);
function v(t, e) {
  t.appendChild(e);
}
function lt(t, e, n) {
  const s = rt(t);
  if (!s.getElementById(e)) {
    const r = B("style");
    r.id = e, r.textContent = n, dt(s, r);
  }
}
function rt(t) {
  if (!t) return document;
  const e = t.getRootNode ? t.getRootNode() : t.ownerDocument;
  return e && /** @type {ShadowRoot} */
  e.host ? (
    /** @type {ShadowRoot} */
    e
  ) : t.ownerDocument;
}
function dt(t, e) {
  return v(
    /** @type {Document} */
    t.head || t,
    e
  ), e.sheet;
}
function Z(t, e, n) {
  t.insertBefore(e, n || null);
}
function U(t) {
  t.parentNode && t.parentNode.removeChild(t);
}
function B(t) {
  return document.createElement(t);
}
function D(t) {
  return document.createElementNS("http://www.w3.org/2000/svg", t);
}
function ue(t) {
  return document.createTextNode(t);
}
function G() {
  return ue(" ");
}
function X(t, e, n, s) {
  return t.addEventListener(e, n, s), () => t.removeEventListener(e, n, s);
}
function i(t, e, n) {
  n == null ? t.removeAttribute(e) : t.getAttribute(e) !== n && t.setAttribute(e, n);
}
function at(t) {
  return Array.from(t.childNodes);
}
function Ee(t, e) {
  e = "" + e, t.data !== e && (t.data = /** @type {string} */
  e);
}
function E(t, e, n, s) {
  n == null ? t.style.removeProperty(e) : t.style.setProperty(e, n, "");
}
function se(t, e, n) {
  t.classList.toggle(e, !!n);
}
function ct(t, e, { bubbles: n = !1, cancelable: s = !1 } = {}) {
  return new CustomEvent(t, { detail: e, bubbles: n, cancelable: s });
}
function ut(t) {
  const e = {};
  return t.childNodes.forEach(
    /** @param {Element} node */
    (n) => {
      e[n.slot || "default"] = !0;
    }
  ), e;
}
let fe;
function ae(t) {
  fe = t;
}
function Re() {
  if (!fe) throw new Error("Function called outside component initialization");
  return fe;
}
function ft(t) {
  Re().$$.on_mount.push(t);
}
function ht() {
  const t = Re();
  return (e, n, { cancelable: s = !1 } = {}) => {
    const r = t.$$.callbacks[e];
    if (r) {
      const o = ct(
        /** @type {string} */
        e,
        n,
        { cancelable: s }
      );
      return r.slice().forEach((d) => {
        d.call(t, o);
      }), !o.defaultPrevented;
    }
    return !0;
  };
}
const ne = [], ve = [];
let ie = [];
const Ce = [], gt = /* @__PURE__ */ Promise.resolve();
let je = !1;
function pt() {
  je || (je = !0, gt.then(V));
}
function we(t) {
  ie.push(t);
}
const be = /* @__PURE__ */ new Set();
let te = 0;
function V() {
  if (te !== 0)
    return;
  const t = fe;
  do {
    try {
      for (; te < ne.length; ) {
        const e = ne[te];
        te++, ae(e), mt(e.$$);
      }
    } catch (e) {
      throw ne.length = 0, te = 0, e;
    }
    for (ae(null), ne.length = 0, te = 0; ve.length; ) ve.pop()();
    for (let e = 0; e < ie.length; e += 1) {
      const n = ie[e];
      be.has(n) || (be.add(n), n());
    }
    ie.length = 0;
  } while (ne.length);
  for (; Ce.length; )
    Ce.pop()();
  je = !1, be.clear(), ae(t);
}
function mt(t) {
  if (t.fragment !== null) {
    t.update(), le(t.before_update);
    const e = t.dirty;
    t.dirty = [-1], t.fragment && t.fragment.p(t.ctx, e), t.after_update.forEach(we);
  }
}
function _t(t) {
  const e = [], n = [];
  ie.forEach((s) => t.indexOf(s) === -1 ? e.push(s) : n.push(s)), n.forEach((s) => s()), ie = e;
}
const $t = /* @__PURE__ */ new Set();
function Ve(t, e) {
  t && t.i && ($t.delete(t), t.i(e));
}
function oe(t) {
  return (t == null ? void 0 : t.length) !== void 0 ? t : Array.from(t);
}
function ke(t, e) {
  t.d(1), e.delete(t.key);
}
function ye(t, e, n, s, r, o, d, g, u, f, j, a) {
  let l = t.length, h = o.length, m = l;
  const p = {};
  for (; m--; ) p[t[m].key] = m;
  const S = [], I = /* @__PURE__ */ new Map(), L = /* @__PURE__ */ new Map(), F = [];
  for (m = h; m--; ) {
    const y = a(r, o, m), C = n(y);
    let z = d.get(C);
    z ? F.push(() => z.p(y, e)) : (z = f(C, y), z.c()), I.set(C, S[m] = z), C in p && L.set(C, Math.abs(m - p[C]));
  }
  const W = /* @__PURE__ */ new Set(), P = /* @__PURE__ */ new Set();
  function T(y) {
    Ve(y, 1), y.m(g, j), d.set(y.key, y), j = y.first, h--;
  }
  for (; l && h; ) {
    const y = S[h - 1], C = t[l - 1], z = y.key, R = C.key;
    y === C ? (j = y.first, l--, h--) : I.has(R) ? !d.has(z) || W.has(z) ? T(y) : P.has(R) ? l-- : L.get(z) > L.get(R) ? (P.add(z), T(y)) : (W.add(R), l--) : (u(C, d), l--);
  }
  for (; l--; ) {
    const y = t[l];
    I.has(y.key) || u(y, d);
  }
  for (; h; ) T(S[h - 1]);
  return le(F), S;
}
function bt(t, e, n) {
  const { fragment: s, after_update: r } = t.$$;
  s && s.m(e, n), we(() => {
    const o = t.$$.on_mount.map(Le).filter(Te);
    t.$$.on_destroy ? t.$$.on_destroy.push(...o) : le(o), t.$$.on_mount = [];
  }), r.forEach(we);
}
function vt(t, e) {
  const n = t.$$;
  n.fragment !== null && (_t(n.after_update), le(n.on_destroy), n.fragment && n.fragment.d(e), n.on_destroy = n.fragment = null, n.ctx = []);
}
function jt(t, e) {
  t.$$.dirty[0] === -1 && (ne.push(t), pt(), t.$$.dirty.fill(0)), t.$$.dirty[e / 31 | 0] |= 1 << e % 31;
}
function wt(t, e, n, s, r, o, d = null, g = [-1]) {
  const u = fe;
  ae(t);
  const f = t.$$ = {
    fragment: null,
    ctx: [],
    // state
    props: o,
    update: ce,
    not_equal: r,
    bound: ze(),
    // lifecycle
    on_mount: [],
    on_destroy: [],
    on_disconnect: [],
    before_update: [],
    after_update: [],
    context: new Map(e.context || (u ? u.$$.context : [])),
    // everything else
    callbacks: ze(),
    dirty: g,
    skip_bound: !1,
    root: e.target || u.$$.root
  };
  d && d(f.root);
  let j = !1;
  if (f.ctx = n ? n(t, e.props || {}, (a, l, ...h) => {
    const m = h.length ? h[0] : l;
    return f.ctx && r(f.ctx[a], f.ctx[a] = m) && (!f.skip_bound && f.bound[a] && f.bound[a](m), j && jt(t, a)), l;
  }) : [], f.update(), j = !0, le(f.before_update), f.fragment = s ? s(f.ctx) : !1, e.target) {
    if (e.hydrate) {
      const a = at(e.target);
      f.fragment && f.fragment.l(a), a.forEach(U);
    } else
      f.fragment && f.fragment.c();
    e.intro && Ve(t.$$.fragment), bt(t, e.target, e.anchor), V();
  }
  ae(u);
}
let Ge;
typeof HTMLElement == "function" && (Ge = class extends HTMLElement {
  constructor(e, n, s) {
    super();
    /** The Svelte component constructor */
    A(this, "$$ctor");
    /** Slots */
    A(this, "$$s");
    /** The Svelte component instance */
    A(this, "$$c");
    /** Whether or not the custom element is connected */
    A(this, "$$cn", !1);
    /** Component props data */
    A(this, "$$d", {});
    /** `true` if currently in the process of reflecting component props back to attributes */
    A(this, "$$r", !1);
    /** @type {Record<string, CustomElementPropDefinition>} Props definition (name, reflected, type etc) */
    A(this, "$$p_d", {});
    /** @type {Record<string, Function[]>} Event listeners */
    A(this, "$$l", {});
    /** @type {Map<Function, Function>} Event listener unsubscribe functions */
    A(this, "$$l_u", /* @__PURE__ */ new Map());
    this.$$ctor = e, this.$$s = n, s && this.attachShadow({ mode: "open" });
  }
  addEventListener(e, n, s) {
    if (this.$$l[e] = this.$$l[e] || [], this.$$l[e].push(n), this.$$c) {
      const r = this.$$c.$on(e, n);
      this.$$l_u.set(n, r);
    }
    super.addEventListener(e, n, s);
  }
  removeEventListener(e, n, s) {
    if (super.removeEventListener(e, n, s), this.$$c) {
      const r = this.$$l_u.get(n);
      r && (r(), this.$$l_u.delete(n));
    }
    if (this.$$l[e]) {
      const r = this.$$l[e].indexOf(n);
      r >= 0 && this.$$l[e].splice(r, 1);
    }
  }
  async connectedCallback() {
    if (this.$$cn = !0, !this.$$c) {
      let e = function(o) {
        return () => {
          let d;
          return {
            c: function() {
              d = B("slot"), o !== "default" && i(d, "name", o);
            },
            /**
             * @param {HTMLElement} target
             * @param {HTMLElement} [anchor]
             */
            m: function(f, j) {
              Z(f, d, j);
            },
            d: function(f) {
              f && U(d);
            }
          };
        };
      };
      if (await Promise.resolve(), !this.$$cn || this.$$c)
        return;
      const n = {}, s = ut(this);
      for (const o of this.$$s)
        o in s && (n[o] = [e(o)]);
      for (const o of this.attributes) {
        const d = this.$$g_p(o.name);
        d in this.$$d || (this.$$d[d] = _e(d, o.value, this.$$p_d, "toProp"));
      }
      for (const o in this.$$p_d)
        !(o in this.$$d) && this[o] !== void 0 && (this.$$d[o] = this[o], delete this[o]);
      this.$$c = new this.$$ctor({
        target: this.shadowRoot || this,
        props: {
          ...this.$$d,
          $$slots: n,
          $$scope: {
            ctx: []
          }
        }
      });
      const r = () => {
        this.$$r = !0;
        for (const o in this.$$p_d)
          if (this.$$d[o] = this.$$c.$$.ctx[this.$$c.$$.props[o]], this.$$p_d[o].reflect) {
            const d = _e(
              o,
              this.$$d[o],
              this.$$p_d,
              "toAttribute"
            );
            d == null ? this.removeAttribute(this.$$p_d[o].attribute || o) : this.setAttribute(this.$$p_d[o].attribute || o, d);
          }
        this.$$r = !1;
      };
      this.$$c.$$.after_update.push(r), r();
      for (const o in this.$$l)
        for (const d of this.$$l[o]) {
          const g = this.$$c.$on(o, d);
          this.$$l_u.set(d, g);
        }
      this.$$l = {};
    }
  }
  // We don't need this when working within Svelte code, but for compatibility of people using this outside of Svelte
  // and setting attributes through setAttribute etc, this is helpful
  attributeChangedCallback(e, n, s) {
    var r;
    this.$$r || (e = this.$$g_p(e), this.$$d[e] = _e(e, s, this.$$p_d, "toProp"), (r = this.$$c) == null || r.$set({ [e]: this.$$d[e] }));
  }
  disconnectedCallback() {
    this.$$cn = !1, Promise.resolve().then(() => {
      !this.$$cn && this.$$c && (this.$$c.$destroy(), this.$$c = void 0);
    });
  }
  $$g_p(e) {
    return Object.keys(this.$$p_d).find(
      (n) => this.$$p_d[n].attribute === e || !this.$$p_d[n].attribute && n.toLowerCase() === e
    ) || e;
  }
});
function _e(t, e, n, s) {
  var o;
  const r = (o = n[t]) == null ? void 0 : o.type;
  if (e = r === "Boolean" && typeof e != "boolean" ? e != null : e, !s || !n[t])
    return e;
  if (s === "toAttribute")
    switch (r) {
      case "Object":
      case "Array":
        return e == null ? null : JSON.stringify(e);
      case "Boolean":
        return e ? "" : null;
      case "Number":
        return e ?? null;
      default:
        return e;
    }
  else
    switch (r) {
      case "Object":
      case "Array":
        return e && JSON.parse(e);
      case "Boolean":
        return e;
      case "Number":
        return e != null ? +e : e;
      default:
        return e;
    }
}
function kt(t, e, n, s, r, o) {
  let d = class extends Ge {
    constructor() {
      super(t, n, r), this.$$p_d = e;
    }
    static get observedAttributes() {
      return Object.keys(e).map(
        (g) => (e[g].attribute || g).toLowerCase()
      );
    }
  };
  return Object.keys(e).forEach((g) => {
    Object.defineProperty(d.prototype, g, {
      get() {
        return this.$$c && g in this.$$c ? this.$$c[g] : this.$$d[g];
      },
      set(u) {
        var f;
        u = _e(g, u, e), this.$$d[g] = u, (f = this.$$c) == null || f.$set({ [g]: u });
      }
    });
  }), s.forEach((g) => {
    Object.defineProperty(d.prototype, g, {
      get() {
        var u;
        return (u = this.$$c) == null ? void 0 : u[g];
      }
    });
  }), t.element = /** @type {any} */
  d, d;
}
class yt {
  constructor() {
    /**
     * ### PRIVATE API
     *
     * Do not use, may change at any time
     *
     * @type {any}
     */
    A(this, "$$");
    /**
     * ### PRIVATE API
     *
     * Do not use, may change at any time
     *
     * @type {any}
     */
    A(this, "$$set");
  }
  /** @returns {void} */
  $destroy() {
    vt(this, 1), this.$destroy = ce;
  }
  /**
   * @template {Extract<keyof Events, string>} K
   * @param {K} type
   * @param {((e: Events[K]) => void) | null | undefined} callback
   * @returns {() => void}
   */
  $on(e, n) {
    if (!Te(n))
      return ce;
    const s = this.$$.callbacks[e] || (this.$$.callbacks[e] = []);
    return s.push(n), () => {
      const r = s.indexOf(n);
      r !== -1 && s.splice(r, 1);
    };
  }
  /**
   * @param {Partial<Props>} props
   * @returns {void}
   */
  $set(e) {
    this.$$set && !ot(e) && (this.$$.skip_bound = !0, this.$$set(e), this.$$.skip_bound = !1);
  }
}
const xt = "4";
typeof window < "u" && (window.__svelte || (window.__svelte = { v: /* @__PURE__ */ new Set() })).v.add(xt);
const { Map: xe } = it;
function Et(t) {
  lt(t, "svelte-1desjjg", ".designer-canvas.svelte-1desjjg.svelte-1desjjg{position:relative;width:100%;height:100%;overflow:hidden;cursor:grab;user-select:none}.designer-canvas.svelte-1desjjg.svelte-1desjjg:active{cursor:grabbing}.grid-background.svelte-1desjjg.svelte-1desjjg{position:absolute;inset:0;pointer-events:none}.canvas-content.svelte-1desjjg.svelte-1desjjg{position:absolute;inset:0}.edges-layer.svelte-1desjjg.svelte-1desjjg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}.edge.svelte-1desjjg.svelte-1desjjg{pointer-events:stroke;cursor:pointer}.edge.svelte-1desjjg path.svelte-1desjjg{transition:stroke 0.2s, stroke-width 0.2s}.edge.selected.svelte-1desjjg path.svelte-1desjjg{stroke:#2563EB;stroke-width:3}.edge.svelte-1desjjg path.animated.svelte-1desjjg{stroke-dasharray:5;animation:svelte-1desjjg-dash 0.5s linear infinite}@keyframes svelte-1desjjg-dash{to{stroke-dashoffset:-10}}.node.svelte-1desjjg.svelte-1desjjg{position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:12px;border-radius:12px;border:2px solid;box-shadow:0 4px 6px -1px rgba(0, 0, 0, 0.1);cursor:move;transition:box-shadow 0.2s, border-color 0.2s}.node.svelte-1desjjg.svelte-1desjjg:hover{box-shadow:0 10px 15px -3px rgba(0, 0, 0, 0.1)}.node.selected.svelte-1desjjg.svelte-1desjjg{border-color:#3B82F6;box-shadow:0 0 0 2px rgba(59, 130, 246, 0.3)}.node-icon.svelte-1desjjg.svelte-1desjjg{width:48px;height:48px;object-fit:contain}.node-label.svelte-1desjjg.svelte-1desjjg{font-size:12px;font-weight:500;color:#1f2937;text-align:center;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.node-provider.svelte-1desjjg.svelte-1desjjg{font-size:10px;font-weight:600;padding:2px 6px;border-radius:4px;text-transform:uppercase}.node-provider.gcp.svelte-1desjjg.svelte-1desjjg{background-color:#E8F5E9;color:#2E7D32}.node-provider.aws.svelte-1desjjg.svelte-1desjjg{background-color:#FFF3E0;color:#E65100}.node-provider.azure.svelte-1desjjg.svelte-1desjjg{background-color:#E3F2FD;color:#1565C0}.controls.svelte-1desjjg.svelte-1desjjg{position:absolute;bottom:16px;left:16px;display:flex;align-items:center;gap:4px;padding:8px;background:white;border-radius:8px;box-shadow:0 4px 6px -1px rgba(0, 0, 0, 0.1)}.controls.svelte-1desjjg button.svelte-1desjjg{width:32px;height:32px;border:none;background:#f3f4f6;border-radius:6px;font-size:18px;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:background 0.2s}.controls.svelte-1desjjg button.svelte-1desjjg:hover{background:#e5e7eb}.zoom-level.svelte-1desjjg.svelte-1desjjg{font-size:12px;color:#6b7280;padding:0 8px}.minimap.svelte-1desjjg.svelte-1desjjg{position:absolute;bottom:16px;right:16px;width:160px;height:120px;background:white;border-radius:8px;box-shadow:0 4px 6px -1px rgba(0, 0, 0, 0.1);overflow:hidden}.minimap.svelte-1desjjg svg.svelte-1desjjg{width:100%;height:100%}");
}
function Me(t, e, n) {
  const s = t.slice();
  return s[42] = e[n], s;
}
function Oe(t, e, n) {
  const s = t.slice();
  return s[42] = e[n], s;
}
function Se(t, e, n) {
  const s = t.slice();
  return s[47] = e[n], s;
}
function Ie(t) {
  let e, n, s, r, o, d, g, u, f, j, a;
  return {
    c() {
      e = D("svg"), n = D("defs"), s = D("pattern"), r = D("circle"), a = D("rect"), i(r, "cx", o = /*gridSize*/
      t[0] * /*viewport*/
      t[11].zoom / 2), i(r, "cy", d = /*gridSize*/
      t[0] * /*viewport*/
      t[11].zoom / 2), i(r, "r", "1"), i(r, "fill", "rgba(0,0,0,0.1)"), i(s, "id", "grid-pattern"), i(s, "width", g = /*gridSize*/
      t[0] * /*viewport*/
      t[11].zoom), i(s, "height", u = /*gridSize*/
      t[0] * /*viewport*/
      t[11].zoom), i(s, "patternUnits", "userSpaceOnUse"), i(s, "x", f = /*viewport*/
      t[11].x % /*gridSize*/
      (t[0] * /*viewport*/
      t[11].zoom)), i(s, "y", j = /*viewport*/
      t[11].y % /*gridSize*/
      (t[0] * /*viewport*/
      t[11].zoom)), i(a, "width", "100%"), i(a, "height", "100%"), i(a, "fill", "url(#grid-pattern)"), i(e, "class", "grid-background svelte-1desjjg"), i(e, "width", "100%"), i(e, "height", "100%");
    },
    m(l, h) {
      Z(l, e, h), v(e, n), v(n, s), v(s, r), v(e, a);
    },
    p(l, h) {
      h[0] & /*gridSize, viewport*/
      2049 && o !== (o = /*gridSize*/
      l[0] * /*viewport*/
      l[11].zoom / 2) && i(r, "cx", o), h[0] & /*gridSize, viewport*/
      2049 && d !== (d = /*gridSize*/
      l[0] * /*viewport*/
      l[11].zoom / 2) && i(r, "cy", d), h[0] & /*gridSize, viewport*/
      2049 && g !== (g = /*gridSize*/
      l[0] * /*viewport*/
      l[11].zoom) && i(s, "width", g), h[0] & /*gridSize, viewport*/
      2049 && u !== (u = /*gridSize*/
      l[0] * /*viewport*/
      l[11].zoom) && i(s, "height", u), h[0] & /*viewport, gridSize*/
      2049 && f !== (f = /*viewport*/
      l[11].x % /*gridSize*/
      (l[0] * /*viewport*/
      l[11].zoom)) && i(s, "x", f), h[0] & /*viewport, gridSize*/
      2049 && j !== (j = /*viewport*/
      l[11].y % /*gridSize*/
      (l[0] * /*viewport*/
      l[11].zoom)) && i(s, "y", j);
    },
    d(l) {
      l && U(e);
    }
  };
}
function Pe(t, e) {
  let n, s, r, o, d, g, u, f;
  function j(...a) {
    return (
      /*click_handler*/
      e[30](
        /*edge*/
        e[47],
        ...a
      )
    );
  }
  return {
    key: t,
    first: null,
    c() {
      var a, l, h;
      n = D("g"), s = D("path"), i(s, "d", r = /*getEdgePath*/
      e[21](
        /*edge*/
        e[47]
      )), i(s, "stroke", o = /*edge*/
      ((a = e[47].style) == null ? void 0 : a.stroke) || "#3B82F6"), i(s, "stroke-width", d = /*edge*/
      ((l = e[47].style) == null ? void 0 : l.strokeWidth) || 2), i(s, "stroke-dasharray", g = /*edge*/
      ((h = e[47].style) == null ? void 0 : h.strokeDasharray) || ""), i(s, "fill", "none"), i(s, "marker-end", "url(#arrowhead)"), i(s, "class", "svelte-1desjjg"), se(
        s,
        "animated",
        /*edge*/
        e[47].animated
      ), i(n, "class", "edge svelte-1desjjg"), i(n, "role", "button"), i(n, "tabindex", "0"), se(
        n,
        "selected",
        /*selectedEdgeId*/
        e[10] === /*edge*/
        e[47].id
      ), this.first = n;
    },
    m(a, l) {
      Z(a, n, l), v(n, s), u || (f = X(n, "click", j), u = !0);
    },
    p(a, l) {
      var h, m, p;
      e = a, l[0] & /*edges*/
      256 && r !== (r = /*getEdgePath*/
      e[21](
        /*edge*/
        e[47]
      )) && i(s, "d", r), l[0] & /*edges*/
      256 && o !== (o = /*edge*/
      ((h = e[47].style) == null ? void 0 : h.stroke) || "#3B82F6") && i(s, "stroke", o), l[0] & /*edges*/
      256 && d !== (d = /*edge*/
      ((m = e[47].style) == null ? void 0 : m.strokeWidth) || 2) && i(s, "stroke-width", d), l[0] & /*edges*/
      256 && g !== (g = /*edge*/
      ((p = e[47].style) == null ? void 0 : p.strokeDasharray) || "") && i(s, "stroke-dasharray", g), l[0] & /*edges*/
      256 && se(
        s,
        "animated",
        /*edge*/
        e[47].animated
      ), l[0] & /*selectedEdgeId, edges*/
      1280 && se(
        n,
        "selected",
        /*selectedEdgeId*/
        e[10] === /*edge*/
        e[47].id
      );
    },
    d(a) {
      a && U(n), u = !1, f();
    }
  };
}
function Ye(t) {
  let e, n, s;
  return {
    c() {
      e = B("img"), Ne(e.src, n = Ae(
        /*node*/
        t[42]
      )) || i(e, "src", n), i(e, "alt", s = /*node*/
      t[42].data.label), i(e, "class", "node-icon svelte-1desjjg"), i(e, "draggable", "false");
    },
    m(r, o) {
      Z(r, e, o);
    },
    p(r, o) {
      o[0] & /*nodes*/
      128 && !Ne(e.src, n = Ae(
        /*node*/
        r[42]
      )) && i(e, "src", n), o[0] & /*nodes*/
      128 && s !== (s = /*node*/
      r[42].data.label) && i(e, "alt", s);
    },
    d(r) {
      r && U(e);
    }
  };
}
function Be(t) {
  let e, n = (
    /*node*/
    t[42].data.provider.toUpperCase() + ""
  ), s, r;
  return {
    c() {
      e = B("span"), s = ue(n), i(e, "class", r = "node-provider " + /*node*/
      t[42].data.provider + " svelte-1desjjg");
    },
    m(o, d) {
      Z(o, e, d), v(e, s);
    },
    p(o, d) {
      d[0] & /*nodes*/
      128 && n !== (n = /*node*/
      o[42].data.provider.toUpperCase() + "") && Ee(s, n), d[0] & /*nodes*/
      128 && r !== (r = "node-provider " + /*node*/
      o[42].data.provider + " svelte-1desjjg") && i(e, "class", r);
    },
    d(o) {
      o && U(e);
    }
  };
}
function De(t, e) {
  let n, s, r, o = (
    /*node*/
    e[42].data.label + ""
  ), d, g, u, f, j, a = (
    /*node*/
    e[42].data.iconPath && Ye(e)
  ), l = (
    /*node*/
    e[42].data.provider && Be(e)
  );
  function h(...m) {
    return (
      /*mousedown_handler*/
      e[31](
        /*node*/
        e[42],
        ...m
      )
    );
  }
  return {
    key: t,
    first: null,
    c() {
      n = B("div"), a && a.c(), s = G(), r = B("span"), d = ue(o), g = G(), l && l.c(), u = G(), i(r, "class", "node-label svelte-1desjjg"), i(n, "class", "node svelte-1desjjg"), E(
        n,
        "left",
        /*node*/
        e[42].position.x + "px"
      ), E(
        n,
        "top",
        /*node*/
        e[42].position.y + "px"
      ), E(
        n,
        "width",
        /*node*/
        (e[42].width || 160) + "px"
      ), E(
        n,
        "height",
        /*node*/
        (e[42].height || 120) + "px"
      ), E(
        n,
        "background-color",
        /*node*/
        e[42].data.backgroundColor || "#ffffff"
      ), E(
        n,
        "border-color",
        /*node*/
        e[42].data.borderColor || "#e5e7eb"
      ), i(n, "role", "button"), i(n, "tabindex", "0"), se(
        n,
        "selected",
        /*selectedNodeId*/
        e[9] === /*node*/
        e[42].id
      ), this.first = n;
    },
    m(m, p) {
      Z(m, n, p), a && a.m(n, null), v(n, s), v(n, r), v(r, d), v(n, g), l && l.m(n, null), v(n, u), f || (j = X(n, "mousedown", h), f = !0);
    },
    p(m, p) {
      e = m, /*node*/
      e[42].data.iconPath ? a ? a.p(e, p) : (a = Ye(e), a.c(), a.m(n, s)) : a && (a.d(1), a = null), p[0] & /*nodes*/
      128 && o !== (o = /*node*/
      e[42].data.label + "") && Ee(d, o), /*node*/
      e[42].data.provider ? l ? l.p(e, p) : (l = Be(e), l.c(), l.m(n, u)) : l && (l.d(1), l = null), p[0] & /*nodes*/
      128 && E(
        n,
        "left",
        /*node*/
        e[42].position.x + "px"
      ), p[0] & /*nodes*/
      128 && E(
        n,
        "top",
        /*node*/
        e[42].position.y + "px"
      ), p[0] & /*nodes*/
      128 && E(
        n,
        "width",
        /*node*/
        (e[42].width || 160) + "px"
      ), p[0] & /*nodes*/
      128 && E(
        n,
        "height",
        /*node*/
        (e[42].height || 120) + "px"
      ), p[0] & /*nodes*/
      128 && E(
        n,
        "background-color",
        /*node*/
        e[42].data.backgroundColor || "#ffffff"
      ), p[0] & /*nodes*/
      128 && E(
        n,
        "border-color",
        /*node*/
        e[42].data.borderColor || "#e5e7eb"
      ), p[0] & /*selectedNodeId, nodes*/
      640 && se(
        n,
        "selected",
        /*selectedNodeId*/
        e[9] === /*node*/
        e[42].id
      );
    },
    d(m) {
      m && U(n), a && a.d(), l && l.d(), f = !1, j();
    }
  };
}
function Fe(t) {
  let e, n, s = [], r = new xe(), o, d, g, u, f, j = oe(
    /*nodes*/
    t[7]
  );
  const a = (l) => (
    /*node*/
    l[42].id
  );
  for (let l = 0; l < j.length; l += 1) {
    let h = Me(t, j, l), m = a(h);
    r.set(m, s[l] = Xe(m, h));
  }
  return {
    c() {
      e = B("div"), n = D("svg");
      for (let l = 0; l < s.length; l += 1)
        s[l].c();
      o = D("rect"), i(o, "x", d = -/*viewport*/
      t[11].x / /*viewport*/
      t[11].zoom / 5), i(o, "y", g = -/*viewport*/
      t[11].y / /*viewport*/
      t[11].zoom / 5), i(o, "width", u = 800 / /*viewport*/
      t[11].zoom / 5), i(o, "height", f = 600 / /*viewport*/
      t[11].zoom / 5), i(o, "fill", "none"), i(o, "stroke", "#3B82F6"), i(o, "stroke-width", "2"), i(n, "viewBox", "-100 -100 800 600"), i(n, "class", "svelte-1desjjg"), i(e, "class", "minimap svelte-1desjjg");
    },
    m(l, h) {
      Z(l, e, h), v(e, n);
      for (let m = 0; m < s.length; m += 1)
        s[m] && s[m].m(n, null);
      v(n, o);
    },
    p(l, h) {
      h[0] & /*nodes, selectedNodeId*/
      640 && (j = oe(
        /*nodes*/
        l[7]
      ), s = ye(s, h, a, 1, l, j, r, n, ke, Xe, o, Me)), h[0] & /*viewport*/
      2048 && d !== (d = -/*viewport*/
      l[11].x / /*viewport*/
      l[11].zoom / 5) && i(o, "x", d), h[0] & /*viewport*/
      2048 && g !== (g = -/*viewport*/
      l[11].y / /*viewport*/
      l[11].zoom / 5) && i(o, "y", g), h[0] & /*viewport*/
      2048 && u !== (u = 800 / /*viewport*/
      l[11].zoom / 5) && i(o, "width", u), h[0] & /*viewport*/
      2048 && f !== (f = 600 / /*viewport*/
      l[11].zoom / 5) && i(o, "height", f);
    },
    d(l) {
      l && U(e);
      for (let h = 0; h < s.length; h += 1)
        s[h].d();
    }
  };
}
function Xe(t, e) {
  let n, s, r, o, d, g;
  return {
    key: t,
    first: null,
    c() {
      n = D("rect"), i(n, "x", s = /*node*/
      e[42].position.x / 5), i(n, "y", r = /*node*/
      e[42].position.y / 5), i(n, "width", o = /*node*/
      (e[42].width || 160) / 5), i(n, "height", d = /*node*/
      (e[42].height || 120) / 5), i(n, "fill", g = /*selectedNodeId*/
      e[9] === /*node*/
      e[42].id ? "#3B82F6" : "#9CA3AF"), i(n, "rx", "2"), this.first = n;
    },
    m(u, f) {
      Z(u, n, f);
    },
    p(u, f) {
      e = u, f[0] & /*nodes*/
      128 && s !== (s = /*node*/
      e[42].position.x / 5) && i(n, "x", s), f[0] & /*nodes*/
      128 && r !== (r = /*node*/
      e[42].position.y / 5) && i(n, "y", r), f[0] & /*nodes*/
      128 && o !== (o = /*node*/
      (e[42].width || 160) / 5) && i(n, "width", o), f[0] & /*nodes*/
      128 && d !== (d = /*node*/
      (e[42].height || 120) / 5) && i(n, "height", d), f[0] & /*selectedNodeId, nodes*/
      640 && g !== (g = /*selectedNodeId*/
      e[9] === /*node*/
      e[42].id ? "#3B82F6" : "#9CA3AF") && i(n, "fill", g);
    },
    d(u) {
      u && U(n);
    }
  };
}
function zt(t) {
  let e, n, s, r, o, d, g, u = [], f = new xe(), j, a = [], l = new xe(), h, m, p, S, I, L, F, W, P, T = Math.round(
    /*viewport*/
    t[11].zoom * 100
  ) + "", y, C, z, R, he, M = (
    /*showGrid*/
    t[1] && Ie(t)
  ), Q = oe(
    /*edges*/
    t[8]
  );
  const re = (_) => (
    /*edge*/
    _[47].id
  );
  for (let _ = 0; _ < Q.length; _ += 1) {
    let w = Se(t, Q, _), N = re(w);
    f.set(N, u[_] = Pe(N, w));
  }
  let q = oe(
    /*nodes*/
    t[7]
  );
  const ge = (_) => (
    /*node*/
    _[42].id
  );
  for (let _ = 0; _ < q.length; _ += 1) {
    let w = Oe(t, q, _), N = ge(w);
    l.set(N, a[_] = De(N, w));
  }
  let O = (
    /*showMinimap*/
    t[2] && Fe(t)
  );
  return {
    c() {
      e = B("div"), M && M.c(), n = G(), s = B("div"), r = D("svg"), o = D("defs"), d = D("marker"), g = D("polygon");
      for (let _ = 0; _ < u.length; _ += 1)
        u[_].c();
      j = G();
      for (let _ = 0; _ < a.length; _ += 1)
        a[_].c();
      h = G(), m = B("div"), p = B("button"), p.textContent = "+", S = G(), I = B("button"), I.textContent = "−", L = G(), F = B("button"), F.textContent = "⊡", W = G(), P = B("span"), y = ue(T), C = ue("%"), z = G(), O && O.c(), i(g, "points", "0 0, 10 3.5, 0 7"), i(g, "fill", "#3B82F6"), i(d, "id", "arrowhead"), i(d, "markerWidth", "10"), i(d, "markerHeight", "7"), i(d, "refX", "9"), i(d, "refY", "3.5"), i(d, "orient", "auto"), i(r, "class", "edges-layer svelte-1desjjg"), E(r, "overflow", "visible"), i(s, "class", "canvas-content svelte-1desjjg"), E(s, "transform", "translate(" + /*viewport*/
      t[11].x + "px, " + /*viewport*/
      t[11].y + "px) scale(" + /*viewport*/
      t[11].zoom + ")"), E(s, "transform-origin", "0 0"), i(p, "title", "Zoom In"), i(p, "class", "svelte-1desjjg"), i(I, "title", "Zoom Out"), i(I, "class", "svelte-1desjjg"), i(F, "title", "Fit View"), i(F, "class", "svelte-1desjjg"), i(P, "class", "zoom-level svelte-1desjjg"), i(m, "class", "controls svelte-1desjjg"), i(e, "class", "designer-canvas svelte-1desjjg"), E(
        e,
        "background-color",
        /*backgroundColor*/
        t[3]
      ), i(e, "role", "application"), i(e, "tabindex", "0");
    },
    m(_, w) {
      Z(_, e, w), M && M.m(e, null), v(e, n), v(e, s), v(s, r), v(r, o), v(o, d), v(d, g);
      for (let N = 0; N < u.length; N += 1)
        u[N] && u[N].m(r, null);
      v(s, j);
      for (let N = 0; N < a.length; N += 1)
        a[N] && a[N].m(s, null);
      v(e, h), v(e, m), v(m, p), v(m, S), v(m, I), v(m, L), v(m, F), v(m, W), v(m, P), v(P, y), v(P, C), v(e, z), O && O.m(e, null), t[32](e), R || (he = [
        X(
          p,
          "click",
          /*zoomIn*/
          t[4]
        ),
        X(
          I,
          "click",
          /*zoomOut*/
          t[5]
        ),
        X(
          F,
          "click",
          /*resetView*/
          t[6]
        ),
        X(
          e,
          "wheel",
          /*handleWheel*/
          t[13]
        ),
        X(
          e,
          "mousedown",
          /*handleMouseDown*/
          t[14]
        ),
        X(
          e,
          "mousemove",
          /*handleMouseMove*/
          t[15]
        ),
        X(
          e,
          "mouseup",
          /*handleMouseUp*/
          t[16]
        ),
        X(
          e,
          "mouseleave",
          /*handleMouseUp*/
          t[16]
        ),
        X(
          e,
          "click",
          /*handlePaneClick*/
          t[19]
        ),
        X(
          e,
          "drop",
          /*handleDrop*/
          t[20]
        ),
        X(e, "dragover", Nt)
      ], R = !0);
    },
    p(_, w) {
      /*showGrid*/
      _[1] ? M ? M.p(_, w) : (M = Ie(_), M.c(), M.m(e, n)) : M && (M.d(1), M = null), w[0] & /*selectedEdgeId, edges, handleEdgeClick, getEdgePath*/
      2360576 && (Q = oe(
        /*edges*/
        _[8]
      ), u = ye(u, w, re, 1, _, Q, f, r, ke, Pe, null, Se)), w[0] & /*nodes, selectedNodeId, handleNodeMouseDown*/
      131712 && (q = oe(
        /*nodes*/
        _[7]
      ), a = ye(a, w, ge, 1, _, q, l, s, ke, De, null, Oe)), w[0] & /*viewport*/
      2048 && E(s, "transform", "translate(" + /*viewport*/
      _[11].x + "px, " + /*viewport*/
      _[11].y + "px) scale(" + /*viewport*/
      _[11].zoom + ")"), w[0] & /*viewport*/
      2048 && T !== (T = Math.round(
        /*viewport*/
        _[11].zoom * 100
      ) + "") && Ee(y, T), /*showMinimap*/
      _[2] ? O ? O.p(_, w) : (O = Fe(_), O.c(), O.m(e, null)) : O && (O.d(1), O = null), w[0] & /*backgroundColor*/
      8 && E(
        e,
        "background-color",
        /*backgroundColor*/
        _[3]
      );
    },
    i: ce,
    o: ce,
    d(_) {
      _ && U(e), M && M.d();
      for (let w = 0; w < u.length; w += 1)
        u[w].d();
      for (let w = 0; w < a.length; w += 1)
        a[w].d();
      O && O.d(), t[32](null), R = !1, le(he);
    }
  };
}
function Nt(t) {
  t.preventDefault(), t.dataTransfer && (t.dataTransfer.dropEffect = "copy");
}
function Ae(t) {
  return t.data.iconPath || "/logo-cloud/gcp_svg/cloud_generic.svg";
}
function Ct(t, e, n) {
  let { initialNodes: s = [] } = e, { initialEdges: r = [] } = e, { externalNodes: o = [] } = e, { externalEdges: d = [] } = e, { gridSize: g = 20 } = e, { showGrid: u = !0 } = e, { showMinimap: f = !0 } = e, { backgroundColor: j = "#F3F4F6" } = e, a = [], l = [], h = null, m = null, p = { x: 0, y: 0, zoom: 1 }, S, I = !1, L = !1, F = { x: 0, y: 0 }, W = { x: 0, y: 0 };
  const P = ht();
  ft(() => {
    n(7, a = [...s]), n(8, l = [...r]), C();
  });
  function T(c) {
    const $ = new Map(a.map((k) => [k.id, k])), b = [...a];
    for (const k of c) {
      const x = $.get(k.id);
      if (x) {
        const Y = b.findIndex((H) => H.id === k.id);
        Y >= 0 && (b[Y] = {
          ...x,
          ...k,
          data: { ...x.data, ...k.data }
        });
      } else
        b.push(k);
    }
    n(7, a = b);
  }
  function y(c) {
    const $ = new Map(l.map((k) => [k.id, k])), b = [...l];
    for (const k of c) {
      const x = $.get(k.id);
      if (x) {
        const Y = b.findIndex((H) => H.id === k.id);
        Y >= 0 && (b[Y] = { ...x, ...k });
      } else
        b.push(k);
    }
    n(8, l = b);
  }
  function C(c = 0.2) {
    if (a.length === 0) return;
    const $ = a.reduce(
      (K, J) => ({
        minX: Math.min(K.minX, J.position.x),
        minY: Math.min(K.minY, J.position.y),
        maxX: Math.max(K.maxX, J.position.x + (J.width || 160)),
        maxY: Math.max(K.maxY, J.position.y + (J.height || 120))
      }),
      {
        minX: 1 / 0,
        minY: 1 / 0,
        maxX: -1 / 0,
        maxY: -1 / 0
      }
    );
    if (!S) return;
    const b = S.getBoundingClientRect(), k = $.maxX - $.minX, x = $.maxY - $.minY, Y = $.minX + k / 2, H = $.minY + x / 2, pe = b.width * (1 - c) / k, de = b.height * (1 - c) / x, ee = Math.min(pe, de, 1.5);
    n(11, p = {
      x: b.width / 2 - Y * ee,
      y: b.height / 2 - H * ee,
      zoom: ee
    });
  }
  function z(c, $) {
    const b = S.getBoundingClientRect();
    return {
      x: (c - b.left - p.x) / p.zoom,
      y: ($ - b.top - p.y) / p.zoom
    };
  }
  function R(c) {
    c.preventDefault();
    const $ = c.deltaY > 0 ? 0.9 : 1.1, b = Math.max(0.1, Math.min(2, p.zoom * $)), k = S.getBoundingClientRect(), x = c.clientX - k.left, Y = c.clientY - k.top;
    n(11, p = {
      x: x - (x - p.x) * (b / p.zoom),
      y: Y - (Y - p.y) * (b / p.zoom),
      zoom: b
    });
  }
  function he(c) {
    (c.button === 1 || c.button === 0 && c.shiftKey) && (L = !0, W = {
      x: c.clientX - p.x,
      y: c.clientY - p.y
    }, c.preventDefault());
  }
  function M(c) {
    if (L)
      n(11, p = {
        ...p,
        x: c.clientX - W.x,
        y: c.clientY - W.y
      });
    else if (I && h) {
      const $ = z(c.clientX, c.clientY);
      n(7, a = a.map((b) => b.id === h ? {
        ...b,
        position: {
          x: $.x - F.x,
          y: $.y - F.y
        }
      } : b));
    }
  }
  function Q() {
    I && P("nodeschange", { nodes: a }), I = !1, L = !1;
  }
  function re(c, $) {
    c.stopPropagation(), n(9, h = $.id), n(10, m = null), P("nodeselect", { nodeId: $.id });
    const b = z(c.clientX, c.clientY);
    F = {
      x: b.x - $.position.x,
      y: b.y - $.position.y
    }, I = !0;
  }
  function q(c, $) {
    c.stopPropagation(), n(10, m = $.id), n(9, h = null), P("edgeselect", { edgeId: $.id });
  }
  function ge() {
    n(9, h = null), n(10, m = null), P("nodeselect", { nodeId: null }), P("edgeselect", { edgeId: null });
  }
  function O(c) {
    var b, k;
    c.preventDefault();
    const $ = (b = c.dataTransfer) == null ? void 0 : b.getData("cloudIcon");
    if ($) {
      const x = JSON.parse($), Y = z(c.clientX, c.clientY), H = {
        id: `node-${Date.now()}`,
        type: "designerService",
        position: Y,
        data: {
          label: ((k = x.serviceName) == null ? void 0 : k.replace(/_/g, " ")) || "Service",
          serviceKey: x.serviceName,
          category: x.category,
          provider: x.provider,
          iconPath: x.iconPath
        }
      };
      n(7, a = [...a, H]), P("nodeschange", { nodes: a });
    }
  }
  function _(c) {
    const $ = a.find(($e) => $e.id === c.source), b = a.find(($e) => $e.id === c.target);
    if (!$ || !b) return "";
    const k = $.width || 160, x = $.height || 120, Y = b.width || 160, H = b.height || 120, pe = $.position.x + k / 2, de = $.position.y + x / 2, ee = b.position.x + Y / 2, K = b.position.y + H / 2, J = (pe + ee) / 2, et = (de + K) / 2;
    return `M ${pe} ${de} Q ${J} ${de}, ${J} ${et} T ${ee} ${K}`;
  }
  function w() {
    return a;
  }
  function N() {
    return l;
  }
  function Ue(c) {
    n(7, a = c);
  }
  function We(c) {
    n(8, l = c);
  }
  function He() {
    n(11, p = {
      ...p,
      zoom: Math.min(2, p.zoom * 1.2)
    });
  }
  function Je() {
    n(11, p = {
      ...p,
      zoom: Math.max(0.1, p.zoom / 1.2)
    });
  }
  function Ze() {
    C();
  }
  const qe = (c, $) => q($, c), Ke = (c, $) => re($, c);
  function Qe(c) {
    ve[c ? "unshift" : "push"](() => {
      S = c, n(12, S);
    });
  }
  return t.$$set = (c) => {
    "initialNodes" in c && n(22, s = c.initialNodes), "initialEdges" in c && n(23, r = c.initialEdges), "externalNodes" in c && n(24, o = c.externalNodes), "externalEdges" in c && n(25, d = c.externalEdges), "gridSize" in c && n(0, g = c.gridSize), "showGrid" in c && n(1, u = c.showGrid), "showMinimap" in c && n(2, f = c.showMinimap), "backgroundColor" in c && n(3, j = c.backgroundColor);
  }, t.$$.update = () => {
    t.$$.dirty[0] & /*externalNodes*/
    16777216 && o.length > 0 && T(o), t.$$.dirty[0] & /*externalEdges*/
    33554432 && d.length > 0 && y(d);
  }, [
    g,
    u,
    f,
    j,
    He,
    Je,
    Ze,
    a,
    l,
    h,
    m,
    p,
    S,
    R,
    he,
    M,
    Q,
    re,
    q,
    ge,
    O,
    _,
    s,
    r,
    o,
    d,
    w,
    N,
    Ue,
    We,
    qe,
    Ke,
    Qe
  ];
}
class Mt extends yt {
  constructor(e) {
    super(), wt(
      this,
      e,
      Ct,
      zt,
      st,
      {
        initialNodes: 22,
        initialEdges: 23,
        externalNodes: 24,
        externalEdges: 25,
        gridSize: 0,
        showGrid: 1,
        showMinimap: 2,
        backgroundColor: 3,
        getNodes: 26,
        getEdges: 27,
        setNodes: 28,
        setEdges: 29,
        zoomIn: 4,
        zoomOut: 5,
        resetView: 6
      },
      Et,
      [-1, -1]
    );
  }
  get initialNodes() {
    return this.$$.ctx[22];
  }
  set initialNodes(e) {
    this.$$set({ initialNodes: e }), V();
  }
  get initialEdges() {
    return this.$$.ctx[23];
  }
  set initialEdges(e) {
    this.$$set({ initialEdges: e }), V();
  }
  get externalNodes() {
    return this.$$.ctx[24];
  }
  set externalNodes(e) {
    this.$$set({ externalNodes: e }), V();
  }
  get externalEdges() {
    return this.$$.ctx[25];
  }
  set externalEdges(e) {
    this.$$set({ externalEdges: e }), V();
  }
  get gridSize() {
    return this.$$.ctx[0];
  }
  set gridSize(e) {
    this.$$set({ gridSize: e }), V();
  }
  get showGrid() {
    return this.$$.ctx[1];
  }
  set showGrid(e) {
    this.$$set({ showGrid: e }), V();
  }
  get showMinimap() {
    return this.$$.ctx[2];
  }
  set showMinimap(e) {
    this.$$set({ showMinimap: e }), V();
  }
  get backgroundColor() {
    return this.$$.ctx[3];
  }
  set backgroundColor(e) {
    this.$$set({ backgroundColor: e }), V();
  }
  get getNodes() {
    return this.$$.ctx[26];
  }
  get getEdges() {
    return this.$$.ctx[27];
  }
  get setNodes() {
    return this.$$.ctx[28];
  }
  get setEdges() {
    return this.$$.ctx[29];
  }
  get zoomIn() {
    return this.$$.ctx[4];
  }
  get zoomOut() {
    return this.$$.ctx[5];
  }
  get resetView() {
    return this.$$.ctx[6];
  }
}
customElements.define("designer-canvas", kt(Mt, { initialNodes: {}, initialEdges: {}, externalNodes: {}, externalEdges: {}, gridSize: {}, showGrid: { type: "Boolean" }, showMinimap: { type: "Boolean" }, backgroundColor: {} }, [], ["getNodes", "getEdges", "setNodes", "setEdges", "zoomIn", "zoomOut", "resetView"], !0));
export {
  Mt as DesignerCanvas,
  Mt as default
};
