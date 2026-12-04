// Minimal ZIP reader. Reads only the entries asked for, straight from the File,
// so a multi-gigabyte full Instagram export never has to be loaded into memory.
const EOCD = 0x06054b50, EOCD64_LOC = 0x07064b50, EOCD64 = 0x06064b50, CEN = 0x02014b50;

async function bytes(file, start, end) {
  return new DataView(await file.slice(start, end).arrayBuffer());
}
const u64 = (v, o) => Number(v.getBigUint64(o, true));

function dosTime(date, time) {
  if (!date) return 0;
  const d = Date.UTC(1980 + (date >> 9), ((date >> 5) & 15) - 1, date & 31,
    time >> 11, (time >> 5) & 63, (time & 31) * 2);
  return Number.isFinite(d) ? d : 0;
}

export async function listZip(file) {
  const size = file.size;
  const tailLen = Math.min(size, 65557 + 20);
  const tail = await bytes(file, size - tailLen, size);
  let p = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === EOCD) { p = i; break; }
  }
  if (p < 0) throw new Error('not-zip');
  let count = tail.getUint16(p + 10, true);
  let cdSize = tail.getUint32(p + 12, true);
  let cdOff = tail.getUint32(p + 16, true);
  if (count === 0xffff || cdSize === 0xffffffff || cdOff === 0xffffffff) {
    const l = p - 20;
    if (l < 0 || tail.getUint32(l, true) !== EOCD64_LOC) throw new Error('bad-zip64');
    const z = await bytes(file, u64(tail, l + 8), u64(tail, l + 8) + 56);
    if (z.getUint32(0, true) !== EOCD64) throw new Error('bad-zip64');
    count = u64(z, 32); cdSize = u64(z, 40); cdOff = u64(z, 48);
  }
  const cd = await bytes(file, cdOff, cdOff + cdSize);
  const dec = new TextDecoder('utf-8');
  const out = [];
  let o = 0;
  for (let i = 0; i < count && o + 46 <= cd.byteLength; i++) {
    if (cd.getUint32(o, true) !== CEN) break;
    const method = cd.getUint16(o + 10, true);
    const mtime = dosTime(cd.getUint16(o + 14, true), cd.getUint16(o + 12, true));
    let csize = cd.getUint32(o + 20, true);
    let usize = cd.getUint32(o + 24, true);
    const nl = cd.getUint16(o + 28, true), el = cd.getUint16(o + 30, true), cl = cd.getUint16(o + 32, true);
    let lho = cd.getUint32(o + 42, true);
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + o + 46, nl));
    let e = o + 46 + nl; const eEnd = e + el;
    while (e + 4 <= eEnd) {
      const id = cd.getUint16(e, true), len = cd.getUint16(e + 2, true);
      if (id === 1) {
        let q = e + 4;
        if (usize === 0xffffffff) { usize = u64(cd, q); q += 8; }
        if (csize === 0xffffffff) { csize = u64(cd, q); q += 8; }
        if (lho === 0xffffffff) { lho = u64(cd, q); }
      }
      e += 4 + len;
    }
    out.push({ name, method, csize, usize, lho, mtime });
    o = eEnd + cl;
  }
  return out;
}

export async function readEntry(file, entry) {
  const lh = await bytes(file, entry.lho, entry.lho + 30);
  const start = entry.lho + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
  const blob = file.slice(start, start + entry.csize);
  if (entry.method === 0) return await blob.text();
  if (entry.method !== 8) throw new Error('zip-method');
  if (typeof DecompressionStream === 'undefined') throw new Error('no-inflate');
  const stream = blob.stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return await new Response(stream).text();
}
