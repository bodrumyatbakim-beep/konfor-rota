// Uygulama simgelerini üretir (bağımlılıksız PNG).
import { deflateSync, crc32 } from 'node:zlib'; import { writeFile } from 'node:fs/promises';
const parca = (ad, v) => { const b = Buffer.alloc(12 + v.length); b.writeUInt32BE(v.length); b.write(ad, 4, 'latin1'); v.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + v.length)), 8 + v.length); return b; };
const uz = (x, y, a, b, c, d) => { const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))); return Math.hypot(x - a - t * (c - a), y - b - t * (d - b)); };
const yol = [[.27, .70], [.40, .47], [.58, .55], [.72, .30]];
for (const n of [180, 192, 512]) {
  const ham = Buffer.alloc(n * (n * 3 + 1));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = [0, 0, 0];
    for (const [ox, oy] of [[.25, .25], [.75, .25], [.25, .75], [.75, .75]]) {
      const X = (x + ox) / n, Y = (y + oy) / n; let c = [11, 92, 125];
      for (const k of [.78, .86]) if (Math.abs(Y - k - .015 * Math.sin(X * 22)) < .009) c = [92, 160, 188];
      let d = 9; for (let i = 1; i < yol.length; i++) d = Math.min(d, uz(X, Y, ...yol[i - 1], ...yol[i]));
      if (d < .032) c = [255, 255, 255];
      const a = Math.hypot(X - yol[0][0], Y - yol[0][1]), b = Math.hypot(X - yol[3][0], Y - yol[3][1]);
      if (a < .07) c = [255, 255, 255]; if (b < .09) c = [255, 255, 255]; if (b < .05) c = [230, 126, 34];
      c.forEach((v, i) => r[i] += v / 4);
    }
    r.forEach((v, i) => ham[y * (n * 3 + 1) + 1 + x * 3 + i] = v);
  }
  const h = Buffer.alloc(13); h.writeUInt32BE(n); h.writeUInt32BE(n, 4); h.set([8, 2, 0, 0, 0], 8);
  await writeFile(new URL(`../public/simge-${n}.png`, import.meta.url), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), parca('IHDR', h), parca('IDAT', deflateSync(ham)), parca('IEND', Buffer.alloc(0))]));
}
