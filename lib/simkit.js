/* SimKit: shared helpers for CHEM 332 Physlet-style previews.
 * - SimKit.version(list): read ?v=N (1-based), show "Version N", return {v, p}
 * - new SimKit.Plot(canvas, opts): axes, crosshair readout, click-to-record
 * - SimKit.rng(seed): deterministic random numbers (mulberry32)
 * Pages never print the hidden parameters; students measure them. */
(function () {
  const SimKit = {};

  SimKit.version = function (list, labelId = 'ver') {
    const q = new URLSearchParams(location.search);
    let v = parseInt(q.get('v') || '1', 10);
    if (!(v >= 1 && v <= list.length)) v = 1;
    const el = document.getElementById(labelId);
    if (el) el.textContent = 'Version ' + v;
    return { v, p: list[v - 1] };
  };

  SimKit.load = async function (name) {
    const r = await fetch('data/' + name + '.json');
    return SimKit.version(await r.json());
  };

  SimKit.explore = new URLSearchParams(location.search).get('explore') === '1';

  SimKit.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  function hexA(c, a) {
    if (c[0] !== '#') return c;
    const h = c.length === 4 ? c.slice(1).split('').map(x => x + x).join('') : c.slice(1);
    return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`;
  }
  SimKit.hexA = hexA;
  SimKit.fmt = (x, d) => (Math.abs(x) < 1e-12 ? 0 : x).toFixed(d);

  /* Recorder: a table of recorded points. cols = [{label, key}] */
  SimKit.Recorder = function (tbodyId, cols, clearId) {
    const body = document.getElementById(tbodyId);
    const rows = [];
    const render = () => {
      body.innerHTML = rows.length
        ? rows.map((r, i) => `<tr><td>${i + 1}</td>${cols.map(c => `<td>${r[c.key]}</td>`).join('')}</tr>`).join('')
        : `<tr><td colspan="${cols.length + 1}" style="text-align:center;color:#888">Nothing recorded yet</td></tr>`;
    };
    if (clearId) document.getElementById(clearId).onclick = () => { rows.length = 0; render(); this.onChange && this.onChange(); };
    render();
    this.rows = rows;
    this.add = (r) => { rows.push(r); render(); this.onChange && this.onChange(); };
  };

  /* Plot with axes and an optional measuring crosshair. */
  SimKit.Plot = function (canvas, o) {
    const ctx = canvas.getContext('2d');
    const self = this;
    const opt = Object.assign({
      xmin: 0, xmax: 1, ymin: 0, ymax: 1, xstep: 0.1, xminor: 0, ystep: 0, yminor: 0,
      xdec: 2, ydec: 2, xlabel: '', ylabel: '', yLabels: true, xLabels: true,
      readX: true, readY: false, readoutId: null, xUnit: '', yUnit: '',
      pad: { l: 52, r: 14, t: 12, b: 38 }, onDraw: null, onRecord: null, zeroLine: false,
    }, o);
    this.opt = opt;
    let cursor = null; // [x, y]
    let marks = [];

    const W = () => canvas.getBoundingClientRect().width;
    const H = () => canvas.getBoundingClientRect().height;
    const p = () => opt.pad;
    this.X = x => p().l + (x - opt.xmin) / (opt.xmax - opt.xmin) * (W() - p().l - p().r);
    this.Y = y => H() - p().b - (y - opt.ymin) / (opt.ymax - opt.ymin) * (H() - p().t - p().b);
    this.invX = px => opt.xmin + (px - p().l) / (W() - p().l - p().r) * (opt.xmax - opt.xmin);
    this.invY = py => opt.ymin + (H() - p().b - py) / (H() - p().t - p().b) * (opt.ymax - opt.ymin);
    this.ctx = ctx;

    function size() {
      const dpr = window.devicePixelRatio || 1, r = canvas.getBoundingClientRect();
      canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function ticks(a, b, step) {
      const out = []; if (!step) return out;
      const min = Math.min(a, b), max = Math.max(a, b);
      const s = Math.ceil(min / step - 1e-9);
      for (let i = s; i * step <= max + 1e-9; i++) out.push(+(i * step).toFixed(10));
      return out;
    }

    this.line = function (f, color, width = 2, dash = null, n = 500) {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      if (typeof f === 'function') {
        let first = true;
        for (let i = 0; i <= n; i++) {
          const x = opt.xmin + (opt.xmax - opt.xmin) * i / n, y = f(x);
          if (!isFinite(y)) { first = true; continue; }
          const px = self.X(x), py = self.Y(y);
          if (first) { ctx.moveTo(px, py); first = false; } else ctx.lineTo(px, py);
        }
      } else {
        f.forEach(([x, y], i) => i ? ctx.lineTo(self.X(x), self.Y(y)) : ctx.moveTo(self.X(x), self.Y(y)));
      }
      ctx.stroke(); ctx.restore();
    };
    this.area = function (f, color, n = 800, alpha = 0.28) {
      const base = self.Y(Math.max(opt.ymin, Math.min(opt.ymax, 0)));
      const top = self.Y(opt.ymax);
      ctx.save(); ctx.beginPath(); ctx.moveTo(self.X(opt.xmin), base);
      for (let i = 0; i <= n; i++) { const x = opt.xmin + (opt.xmax - opt.xmin) * i / n, y = f(x); ctx.lineTo(self.X(x), isFinite(y) ? self.Y(y) : base); }
      ctx.lineTo(self.X(opt.xmax), base); ctx.closePath();
      const g = ctx.createLinearGradient(0, top, 0, base);
      g.addColorStop(0, hexA(color, alpha)); g.addColorStop(1, hexA(color, 0.02));
      ctx.fillStyle = g; ctx.fill(); ctx.restore();
    };
    this.text = function (s, x, y, color = '#333', align = 'center', font = '12px system-ui, sans-serif') {
      ctx.save(); ctx.fillStyle = color; ctx.font = font; ctx.textAlign = align; ctx.fillText(s, x, y); ctx.restore();
    };

    this.draw = function () {
      const w = W(), h = H(), P = p();
      ctx.clearRect(0, 0, w, h);
      // grid
      ctx.save(); ctx.strokeStyle = '#eef2f7'; ctx.lineWidth = 1;
      ticks(opt.xmin, opt.xmax, opt.xminor || opt.xstep).forEach(x => { const px = Math.round(self.X(x)) + .5; ctx.beginPath(); ctx.moveTo(px, P.t); ctx.lineTo(px, h - P.b); ctx.stroke(); });
      ticks(opt.ymin, opt.ymax, opt.yminor || opt.ystep).forEach(y => { const py = Math.round(self.Y(y)) + .5; ctx.beginPath(); ctx.moveTo(P.l, py); ctx.lineTo(w - P.r, py); ctx.stroke(); });
      ctx.strokeStyle = '#dde4ee';
      ticks(opt.xmin, opt.xmax, opt.xstep).forEach(x => { const px = Math.round(self.X(x)) + .5; ctx.beginPath(); ctx.moveTo(px, P.t); ctx.lineTo(px, h - P.b); ctx.stroke(); });
      ticks(opt.ymin, opt.ymax, opt.ystep).forEach(y => { const py = Math.round(self.Y(y)) + .5; ctx.beginPath(); ctx.moveTo(P.l, py); ctx.lineTo(w - P.r, py); ctx.stroke(); });
      ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(P.l, P.t, w - P.l - P.r, h - P.t - P.b); ctx.clip();
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (opt.zeroLine && opt.ymin < 0 && opt.ymax > 0) {
        ctx.strokeStyle = '#ccc'; ctx.lineWidth = 1; ctx.beginPath();
        ctx.moveTo(P.l, self.Y(0)); ctx.lineTo(w - P.r, self.Y(0)); ctx.stroke();
      }
      if (opt.onDraw) opt.onDraw(self);
      ctx.restore();
      // axes
      ctx.strokeStyle = '#8a97aa'; ctx.lineWidth = 1.2; ctx.fillStyle = '#4a5568';
      ctx.font = '12px Inter, system-ui, sans-serif';
      ctx.beginPath(); ctx.moveTo(P.l, h - P.b); ctx.lineTo(w - P.r, h - P.b);
      ctx.moveTo(P.l, P.t); ctx.lineTo(P.l, h - P.b); ctx.stroke();
      ctx.textAlign = 'center';
      ticks(opt.xmin, opt.xmax, opt.xminor).forEach(x => { const px = self.X(x); ctx.beginPath(); ctx.moveTo(px, h - P.b); ctx.lineTo(px, h - P.b + 4); ctx.stroke(); });
      ticks(opt.xmin, opt.xmax, opt.xstep).forEach(x => {
        const px = self.X(x); ctx.beginPath(); ctx.moveTo(px, h - P.b); ctx.lineTo(px, h - P.b + 7); ctx.stroke();
        if (opt.xLabels) ctx.fillText(+x.toFixed(6) + '', px, h - P.b + 19);
      });
      ctx.save(); ctx.font = '600 12px Inter, system-ui, sans-serif'; ctx.fillStyle = '#24324a'; ctx.fillText(opt.xlabel, (P.l + w - P.r) / 2, h - 4); ctx.restore();
      ctx.textAlign = 'right';
      ticks(opt.ymin, opt.ymax, opt.yminor).forEach(y => { const py = self.Y(y); ctx.beginPath(); ctx.moveTo(P.l - 4, py); ctx.lineTo(P.l, py); ctx.stroke(); });
      ticks(opt.ymin, opt.ymax, opt.ystep).forEach(y => {
        const py = self.Y(y); ctx.beginPath(); ctx.moveTo(P.l - 7, py); ctx.lineTo(P.l, py); ctx.stroke();
        if (opt.yLabels) ctx.fillText(+y.toFixed(6) + '', P.l - 9, py + 4);
      });
      if (opt.ylabel) {
        ctx.save(); ctx.translate(12, (P.t + h - P.b) / 2); ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'center'; ctx.font = '600 12px Inter, system-ui, sans-serif'; ctx.fillStyle = '#24324a'; ctx.fillText(opt.ylabel, 0, 0); ctx.restore();
      }
      // recorded marks
      ctx.save(); ctx.strokeStyle = '#16a34a'; ctx.fillStyle = '#16a34a'; ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]); ctx.font = '600 11px Inter, system-ui, sans-serif'; ctx.textAlign = 'center';
      marks.forEach((m, i) => {
        const px = self.X(m[0]);
        ctx.beginPath(); ctx.moveTo(px, P.t); ctx.lineTo(px, h - P.b); ctx.stroke();
        if (opt.readY) { const py = self.Y(m[1]); ctx.beginPath(); ctx.moveTo(P.l, py); ctx.lineTo(w - P.r, py); ctx.stroke(); }
        ctx.fillText(String(i + 1), px + 7, P.t + 10);
      });
      ctx.restore();
      if (cursor) {
        ctx.save(); ctx.strokeStyle = 'rgba(15,27,48,.75)'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
        const px = self.X(cursor[0]);
        ctx.beginPath(); ctx.moveTo(px, P.t); ctx.lineTo(px, h - P.b); ctx.stroke();
        if (opt.readY) {
          const py = self.Y(cursor[1]); ctx.beginPath(); ctx.moveTo(P.l, py); ctx.lineTo(w - P.r, py); ctx.stroke();
          ctx.setLineDash([]); ctx.fillStyle = '#0891b2'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(px, py, 4.5, 0, 7); ctx.fill(); ctx.stroke();
        }
        ctx.restore();
      }
    };

    const rd = opt.readoutId ? document.getElementById(opt.readoutId) : null;
    function setCursor(x, y) {
      const qx = Math.pow(10, -opt.xdec), qy = Math.pow(10, -opt.ydec);
      const x0 = Math.min(opt.xmin, opt.xmax), x1 = Math.max(opt.xmin, opt.xmax);
      x = Math.min(x1, Math.max(x0, Math.round(x / qx) * qx));
      y = Math.min(opt.ymax, Math.max(opt.ymin, Math.round(y / qy) * qy));
      cursor = [x, y];
      if (rd) {
        const parts = [];
        if (opt.readX) parts.push(`${opt.xName || 'x'} = ${SimKit.fmt(x, opt.xdec)} ${opt.xUnit}`);
        if (opt.readY) parts.push(`${opt.yName || 'y'} = ${SimKit.fmt(y, opt.ydec)} ${opt.yUnit}`);
        rd.textContent = parts.join(',  ');
      }
      self.draw();
    }
    this.record = function () {
      if (!cursor) return;
      marks.push(cursor.slice());
      if (opt.onRecord) opt.onRecord(cursor[0], cursor[1]);
      self.draw();
    };
    this.clearMarks = function () { marks = []; self.draw(); };
    this.setRange = function (r) { Object.assign(opt, r); cursor = null; self.draw(); };

    canvas.tabIndex = 0;
    canvas.classList.add('plot');
    canvas.addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); setCursor(self.invX(e.clientX - r.left), self.invY(e.clientY - r.top)); });
    canvas.addEventListener('pointerdown', e => { const r = canvas.getBoundingClientRect(); setCursor(self.invX(e.clientX - r.left), self.invY(e.clientY - r.top)); self.record(); });
    canvas.addEventListener('keydown', e => {
      const c = cursor || [(opt.xmin + opt.xmax) / 2, (opt.ymin + opt.ymax) / 2];
      const sx = Math.pow(10, -opt.xdec) * (e.shiftKey ? 10 : 1), sy = Math.pow(10, -opt.ydec) * (e.shiftKey ? 10 : 1);
      if (e.key === 'ArrowRight') setCursor(c[0] + sx, c[1]);
      else if (e.key === 'ArrowLeft') setCursor(c[0] - sx, c[1]);
      else if (e.key === 'ArrowUp' && opt.readY) setCursor(c[0], c[1] + sy);
      else if (e.key === 'ArrowDown' && opt.readY) setCursor(c[0], c[1] - sy);
      else if (e.key === 'Enter' || e.key === ' ') self.record();
      else return;
      e.preventDefault();
    });
    window.addEventListener('resize', () => { size(); self.draw(); });
    size();
    this.draw();
  };

  window.SimKit = SimKit;
})();
