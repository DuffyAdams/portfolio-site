import { version } from '$app/environment';
import { BufferAttribute, BufferGeometry } from 'three';

/** Scene files keep their names between builds and browsers cache them for days, so the address carries the build. */
export const asset = (name: string) => `/scene/${name}?v=${version}`;

type Part = { count: number; lo: number[]; size: number[]; attrs: Record<string, [offset: number, size: number]> };
export type CityMeta = {
  chunks: Record<string, Part>;
  props: Record<string, Part>;
  palms: number[][];
  trees: number[][];
  boats: number[][];
  /** parked cars, same columns as the other props */
  cars: number[][];
  walks: { path: number[][]; count: number }[];
  /** phone booth window panes, four corners each */
  glass: number[][][];
  /** the waterline and the line the waves start from, as x, z */
  surf: [number, number][][];
  people: number[][];
  /** x, y, z and sideways normal for points along the bridge deck */
  bridge: number[][];
  /** laptop screen corners: bottom left, bottom right, top right, top left */
  screen: number[][];
  /** corners of the giant phone's screen, same order */
  phone: number[][];
  /** where each FLEX figure stands */
  stands: Record<string, [number, number, number]>;
  /** corners of the payphone's display, same order */
  lcd: number[][];
  /** phone wires into the DialDev booth */
  wires: number[][][];
  /** x, y, z, kind */
  lamps: number[][];
  sun: [number, number, number];
  range: number;
  nightRange: number;
};

/** Fetches a gzipped file made of a JSON header followed by binary data. */
export async function loadPacked<T>(url: string) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Scene file failed to load (${res.status})`);
  let data = await res.arrayBuffer();
  // Some servers decompress .bin on the way out, so check for the gzip header first.
  const head = new Uint8Array(data, 0, 2);
  if (head[0] === 0x1f && head[1] === 0x8b) {
    data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const jsonLength = new DataView(data).getUint32(0, true);
  return { data, meta: JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, jsonLength))) as T, base: 4 + jsonLength };
}

/** Undoes squeeze() in scene/geo.py: columns stored as steps from the row before, low bytes then high bytes. */
function unsqueeze<T extends Uint8Array | Uint16Array | Uint32Array>(bytes: Uint8Array, out: T, columns: number) {
  const n = out.length, rows = n / columns, wide = out.BYTES_PER_ELEMENT > 1;
  for (let c = 0, i = 0; c < columns; c++) for (let r = 0, v = 0; r < rows; r++, i++) { v += wide ? ((bytes[i] | (bytes[n + i] << 8)) << 16) >> 16 : bytes[i]; out[r * columns + c] = v; }
  return out;
}

/** Reads geometry written by scene/build.py: the opening city, or the later stops. */
export async function loadCity(url: string) {
  const { data, meta, base } = await loadPacked<CityMeta>(url);

  const geometry = (part: Part) => {
    const g = new BufferGeometry();
    const read = <T extends Uint8Array | Uint16Array | Uint32Array>(key: string, Type: new (n: number) => T, columns: number) => unsqueeze(new Uint8Array(data, base + part.attrs[key][0]), new Type(part.attrs[key][1]), columns);
    // Positions are stored as 16-bit steps across the part's bounding box.
    const steps = read('position', Uint16Array, 3), position = new Float32Array(steps.length);
    for (let i = 0; i < steps.length; i++) position[i] = part.lo[i % 3] + (steps[i] / 65535) * part.size[i % 3];
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('normal', new BufferAttribute(new Int8Array(read('normal', Uint8Array, 4).buffer), 4, true));
    g.setAttribute('color', new BufferAttribute(read('color', Uint8Array, 4), 4, true));
    g.setAttribute('uv', new BufferAttribute(read('uv', Uint16Array, 2), 2));
    g.setAttribute('uv1', new BufferAttribute(read('uv1', Uint16Array, 2), 2, true));
    g.setIndex(new BufferAttribute(read('index', Uint32Array, 1), 1));
    return g;
  };
  const map = (parts: Record<string, Part>) =>
    Object.fromEntries(Object.entries(parts ?? {}).map(([k, p]) => [k, geometry(p)])) as Record<string, BufferGeometry>;
  return { meta, chunks: map(meta.chunks), props: map(meta.props) };
}
