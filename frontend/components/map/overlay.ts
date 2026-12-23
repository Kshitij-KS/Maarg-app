import { calm, type MapView } from "@/components/map/view";
import { distance } from "@/lib/copy";
import { pinSvg } from "@/lib/marks";
import { pxPerKm } from "@/lib/mercator";
import type { Pin, Scene } from "@/lib/stage";

const RINGS = [1, 2, 5, 10, 25, 50, 100, 200, 500];
const FIRST: Record<Pin["verdict"], number> = { supported: 0, plain: 1, check: 1, avoid: 2 };
/** Pins closer than this on screen share one marker with a count. */
const CROWD = 46;

const unit = () => (document.documentElement.lang === "hi" ? "किमी" : "km");

type Group = { lead: Pin; members: Pin[]; el: HTMLButtonElement };

/** Hospitals, you, and the way between, drawn over whichever map is underneath. */
export class Overlay {
  private scene: Scene | null = null;
  private active: string | null = null;
  private groups: Group[] = [];
  private pool = new Map<string, HTMLButtonElement>();
  private you: HTMLDivElement;
  private ctx: CanvasRenderingContext2D;
  private grouped = { zoom: -1, x: 0, y: 0 };
  private began = 0;
  private frame = 0;
  private colours = { path: "", go: "", check: "", ring: "", text: "", halo: "" };
  private dark = window.matchMedia("(prefers-color-scheme: dark)");

  constructor(
    private host: HTMLElement,
    private canvas: HTMLCanvasElement,
    private view: () => MapView | null,
    private pick: (pin: Pin, crowd: Pin[]) => void,
    private point: (id: string | null) => void,
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.you = document.createElement("div");
    this.you.className = "you";
    this.you.hidden = true;
    host.append(this.you);
    this.dark.addEventListener("change", this.recolour);
    this.recolour();
  }

  private recolour = () => {
    const css = getComputedStyle(this.canvas);
    const read = (name: string) => css.getPropertyValue(name).trim();
    this.colours = {
      path: read("--path-line"), go: read("--go-fill"), check: read("--check-fill"),
      ring: read("--ring"), text: read("--map-text"), halo: read("--map-halo"),
    };
    this.draw();
  };

  show(scene: Scene) {
    const fresh = scene.key !== this.scene?.key;
    this.scene = scene;
    this.grouped.zoom = -1;
    if (fresh) {
      this.began = performance.now();
      this.you.classList.remove("pulse");
      void this.you.offsetWidth;
      this.you.classList.add("pulse");
    }
    this.draw(fresh);
  }
  highlight(id: string | null) {
    this.active = id;
    for (const g of this.groups) g.el.toggleAttribute("data-active", g.members.some((p) => p.id === (id ?? this.scene?.about)));
    this.draw();
  }

  /** Called on every camera move, so it only moves things. Regrouping happens when it matters. */
  draw(fresh = false) {
    const view = this.view();
    if (!view || !this.scene) return;
    const { zoom } = view.camera();
    const [ax, ay] = view.project(78, 22);
    const slid = Math.hypot(ax - this.grouped.x, ay - this.grouped.y);
    if (Math.abs(zoom - this.grouped.zoom) > 0.15 || slid > 240) {
      this.group(view, fresh);
      this.grouped = { zoom, x: ax, y: ay };
    }
    for (const { lead, el } of this.groups) {
      const [x, y] = view.project(lead.lon, lead.lat);
      el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
    const { from } = this.scene;
    this.you.hidden = !from;
    if (from) {
      const [x, y] = view.project(from.lon, from.lat);
      this.you.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
    this.lines(view);
  }

  private group(view: MapView, fresh: boolean) {
    const { width, height } = view.size();
    const order = [...this.scene!.pins].sort(
      (a, b) => Number(b.id === this.active) - Number(a.id === this.active)
        || FIRST[a.verdict] - FIRST[b.verdict] || (a.km ?? 0) - (b.km ?? 0),
    );
    const leads: { x: number; y: number; members: Pin[] }[] = [];
    for (const pin of order) {
      const [x, y] = view.project(pin.lon, pin.lat);
      if (x < -300 || y < -300 || x > width + 300 || y > height + 300) continue;
      const near = leads.find((l) => Math.abs(l.x - x) < CROWD && Math.abs(l.y - y) < CROWD);
      if (near) near.members.push(pin);
      else if (leads.length < 300) leads.push({ x, y, members: [pin] });
    }
    const keep = new Set<string>();
    const { from } = this.scene!;
    const you = from ? view.project(from.lon, from.lat) : null;
    this.groups = leads.map(({ x, y, members }, i) => {
      const lead = members[0]!;
      keep.add(lead.id);
      const el = this.pool.get(lead.id) ?? this.make(lead.id);
      const label = `${lead.verdict}|${members.length}|${lead.km ?? ""}|${lead.name}`;
      if (el.dataset.label !== label) {
        el.dataset.label = label;
        el.dataset.verdict = lead.verdict;
        el.ariaLabel = members.length > 1 ? `${lead.name}, +${members.length - 1}` : lead.name;
        el.title = lead.name;
        const extra = members.length > 1 ? `<b>${members.length}</b>` : "";
        el.innerHTML = pinSvg(lead.verdict) + extra;
        if (lead.km != null) {
          const km = document.createElement("span");
          km.textContent = `${distance(lead.km)} ${unit()}`;
          el.append(km);
        }
      }
      if (fresh) {
        el.classList.remove("land");
        void el.offsetWidth;
        el.style.setProperty("--wait", `${Math.min(i * 45, 500)}ms`);
        el.classList.add("land");
      }
      el.toggleAttribute("data-active", members.some((p) => p.id === (this.active ?? this.scene?.about)));
      // The dot for "you" would cover a distance this short, and the panel says it anyway.
      el.toggleAttribute("data-here", !!you && Math.hypot(x - you[0], y - you[1]) < 40);
      return { lead, members, el };
    });
    for (const [id, el] of this.pool) if (!keep.has(id)) { el.remove(); this.pool.delete(id); }
  }

  private make(id: string) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "pin";
    // Every pin is also a link in the list, so keyboards don't have to walk the map.
    el.tabIndex = -1;
    const mine = () => this.groups.find((g) => g.el === el);
    el.onclick = () => { const g = mine(); if (g) this.pick(g.lead, g.members); };
    el.onpointerenter = (e) => e.pointerType === "mouse" && this.point(mine()?.lead.id ?? null);
    el.onpointerleave = (e) => e.pointerType === "mouse" && this.point(null);
    this.pool.set(id, el);
    this.host.append(el);
    return el;
  }

  private lines(view: MapView) {
    const { ctx, canvas, scene } = this;
    const { width, height } = view.size();
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (!scene?.from || !scene.paths) return;
    const { from } = scene;
    const [x0, y0] = view.project(from.lon, from.lat);
    const since = calm() ? 1e9 : performance.now() - this.began;

    const perKm = pxPerKm(from.lat, view.camera().zoom);
    const open = Math.min(1, since / 700);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = this.colours.ring;
    ctx.font = "600 13px " + getComputedStyle(this.host).fontFamily;
    ctx.textAlign = "center";
    let last = 0;
    for (const km of RINGS) {
      const r = km * perKm;
      if (r < 56 || r - last < 70 || r > Math.max(width, height)) continue;
      last = r;
      ctx.beginPath();
      ctx.arc(x0, y0, r * (1 - (1 - open) ** 3), 0, 7);
      ctx.stroke();
      // Not under the buttons along the top.
      if (open === 1 && y0 - r > 74) this.word(`${km} ${unit()}`, x0, y0 - r + 4);
    }

    const ways = scene.pins.filter((p) => p.verdict !== "avoid" || p.id === this.active || p.id === scene.about);
    const shown = ways.slice(0, 8);
    const picked = this.active ? ways.find((p) => p.id === this.active) : undefined;
    if (picked && !shown.includes(picked)) shown.push(picked);
    shown.forEach((pin, i) => {
      const t = Math.max(0, Math.min(1, (since - 150 - i * 60) / 450));
      if (!t) return;
      const [x1, y1] = view.project(pin.lon, pin.lat);
      const chosen = pin.id === (this.active ?? scene.about ?? ways[0]?.id);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
      ctx.setLineDash(pin.verdict === "supported" ? [] : [2, 9]);
      ctx.lineCap = "round";
      ctx.strokeStyle = this.colours.path;
      ctx.globalAlpha = chosen ? 1 : 0.35;
      ctx.lineWidth = chosen ? 5 : 2.5;
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    if (since < 1400) {
      cancelAnimationFrame(this.frame);
      this.frame = requestAnimationFrame(() => { const v = this.view(); if (v) this.lines(v); });
    }
  }
  private word(text: string, x: number, y: number) {
    this.ctx.save();
    this.ctx.lineWidth = 4;
    this.ctx.lineJoin = "round";
    this.ctx.strokeStyle = this.colours.halo;
    this.ctx.fillStyle = this.colours.text;
    this.ctx.strokeText(text, x, y);
    this.ctx.fillText(text, x, y);
    this.ctx.restore();
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.dark.removeEventListener("change", this.recolour);
    this.pool.forEach((el) => el.remove());
    this.you.remove();
  }
}
