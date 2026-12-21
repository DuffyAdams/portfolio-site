import { CanvasTexture, CatmullRomCurve3, Group, Sprite, SpriteMaterial, SRGBColorSpace, Vector3 } from 'three';

// One phone call, as DialDev shows it: SIP messages running along the wires into the booth.
const call: { text: string; out: boolean; at: number }[] = [
  { text: 'INVITE', out: true, at: 0 }, { text: '180 Ringing', out: false, at: 1.7 }, { text: '200 OK', out: false, at: 3.5 },
  { text: 'ACK', out: true, at: 5 }, { text: 'DTMF 5', out: true, at: 6.6 }, { text: 'BYE', out: false, at: 8.4 }
];
const LOOP = 10.5, TRAVEL = 3, BOOTH = 46.2 / 60, FAR = 38.6 / 60;

export function createSignals(wires: number[][][]) {
  const group = new Group(), curves = wires.map((w) => new CatmullRomCurve3(w.map(([x, y, z]) => new Vector3(x, y, z)), false, 'centripetal')), trash: { dispose(): void }[] = [], p = new Vector3();
  const labels = call.map((m) => {
    const c = document.createElement('canvas'), k = c.getContext('2d')!, font = '700 64px Overpass, sans-serif'; k.font = font;
    const w = Math.ceil(k.measureText(m.text).width) + 76; c.width = w; c.height = 112;
    k.fillStyle = m.out ? '#ffb066' : '#7ff0c4'; k.beginPath(); k.roundRect(4, 4, w - 8, 104, 30); k.fill();
    k.font = font; k.fillStyle = '#1b1730'; k.fillText(m.text, 38, 80);
    const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace;
    const s = new Sprite(new SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set((w / 112) * 0.82, 0.82, 1); group.add(s); trash.push(t, s.material); return s;
  });
  return {
    group,
    update(time: number, show: number) {
      group.visible = show > 0.01; if (!group.visible) return;
      call.forEach((m, i) => {
        const u = ((((time - m.at) % LOOP) + LOOP) % LOOP) / TRAVEL, s = labels[i]; s.visible = u < 1; if (!s.visible) return;
        const e = u * u * (3 - 2 * u), from = m.out ? BOOTH : FAR, to = m.out ? FAR : BOOTH;
        curves[m.out ? 0 : 1].getPoint(from + (to - from) * e, p); s.position.set(p.x, p.y + (m.out ? 0.62 : -0.62), p.z); s.material.opacity = show * Math.min(1, u * 9, (1 - u) * 9);
      });
    },
    dispose() { trash.forEach((x) => x.dispose()); }
  };
}
