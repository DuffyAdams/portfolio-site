import { CanvasTexture, SRGBColorSpace } from 'three';

// The laptop runs ADE, my own app for directing coding agents, working on this site.
const W = 1600, H = 1000;
const font = (size: number, weight = 400) => `${weight} ${size}px Overpass, sans-serif`;
const prompt = ['Make my portfolio a miniature San Diego at', 'sunset. Open on a laptop, then pull back', 'and show the whole city.'];
const steps = ['Modeled downtown, the bay and the bridge', 'Found flipped faces on the bridge arches', 'Fixed the arches and rendered them again', 'Baked the sunset light in Blender'];

export function createScreen(previewUrl: string, maxAnisotropy: number) {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d', { willReadFrequently: true })!; // kept in main memory, because every redraw is sent to the graphics card
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace; texture.anisotropy = maxAnisotropy;
  const preview = new Image();
  let ready = false, last = '';
  preview.onload = () => { ready = true; last = ''; };
  preview.src = previewUrl;

  const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  const text = (s: string, x: number, y: number, size: number, fill: string, weight = 400) => { c.font = font(size, weight); c.fillStyle = fill; c.fillText(s, x, y); };

  function draw(t: number) {
    // Redraw only when something on screen has changed: a few more letters, or one step of a fade.
    const fade = (from: number, speed: number, levels: number) => Math.round(Math.max(0, Math.min(1, (t - from) * speed)) * levels) / levels;
    const letters = Math.min(120, Math.floor((Math.max(0, t - 0.1) * 90) / 4) * 4), shown = steps.map((_, i) => fade(1.5 + i * 0.55, 4, 3)), done = fade(3.8, 3, 3), reveal = fade(2.4, 1 / 1.3, 8);
    const now = [letters, ...shown, done, ready && reveal].join();
    if (now === last) return;
    last = now;
    c.fillStyle = '#1b1c20'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#17181b'; c.fillRect(0, 0, 268, H);
    c.fillStyle = '#2c2d32'; c.fillRect(268, 0, 2, H); c.fillRect(890, 0, 2, H);
    ['#e0705c', '#dfb05a', '#74b26b'].forEach((k, i) => { c.fillStyle = k; c.beginPath(); c.arc(30 + i * 26, 32, 8, 0, 7); c.fill(); });
    text('portfolio-site', 30, 104, 25, '#f1efec', 700);
    text('New chat', 30, 156, 22, '#b9b7b4');
    text('Today', 30, 226, 18, '#85838a', 600);
    box(16, 246, 236, 48, 10, '#2a2b30'); text('Miniature San Diego', 32, 277, 21, '#f1efec');
    text('Update my resume', 32, 327, 21, '#b9b7b4');

    // prompt
    box(382, 70, 480, 142, 18, '#33343a');
    let left = letters;
    prompt.forEach((line, i) => { text(line.slice(0, Math.max(0, left)), 404, 108 + i * 34, 22, '#f4f2ef'); left -= line.length; });

    // steps
    steps.forEach((s, i) => {
      if (!shown[i]) return;
      const y = 276 + i * 54; c.globalAlpha = shown[i];
      c.strokeStyle = '#8fc48a'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(304, y - 7); c.lineTo(311, y); c.lineTo(323, y - 15); c.stroke();
      text(s, 342, y, 23, '#cfcdca'); c.globalAlpha = 1;
    });
    if (done) { c.globalAlpha = done; text("It's ready. Pulling the camera back now.", 304, 520, 25, '#f4f2ef', 600); c.globalAlpha = 1; }
    box(296, 838, 568, 122, 20, '#26272c'); text('Reply', 322, 884, 23, '#85838a');
    text('Claude', 322, 934, 19, '#b9b7b4', 600); text('Codex', 402, 934, 19, '#b9b7b4', 600);
    box(808, 906, 38, 38, 19, '#e58a4e'); c.strokeStyle = '#1b1c20'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(827, 934); c.lineTo(827, 917); c.moveTo(819, 924); c.lineTo(827, 916); c.lineTo(835, 924); c.stroke();

    // live preview
    box(918, 22, 654, 44, 10, '#2a2b30'); text('localhost:5178', 940, 51, 20, '#b9b7b4');
    const px = 918, py = 92, pw = 654, ph = 868;
    c.save(); c.beginPath(); c.roundRect(px, py, pw, ph, 14); c.clip();
    const g = c.createLinearGradient(0, py, 0, py + ph); g.addColorStop(0, '#8e93bd'); g.addColorStop(.6, '#e9a98c'); g.addColorStop(1, '#5a5570'); c.fillStyle = g; c.fillRect(px, py, pw, ph);
    if (ready) {
      c.globalAlpha = reveal;
      const s = Math.max(pw / preview.width, ph / preview.height); c.drawImage(preview, px + (pw - preview.width * s) / 2, py + (ph - preview.height * s) / 2, preview.width * s, preview.height * s);
      c.globalAlpha = 1;
    }
    c.restore();
    texture.needsUpdate = true;
  }
  draw(0);
  return { texture, draw };
}
