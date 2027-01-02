// Title, artist and cover art from an MP3's ID3v2.3 / 2.4 tag. Anything it can't read comes back empty.
// shortcut: no ID3v2.2 (pre-2000s iTunes) or M4A/FLAC tags, those fall back to the file name. Add when such files matter.
async function readTags(file) {
  const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
  if (head.length < 10 || String.fromCharCode(...head.slice(0, 3)) !== 'ID3' || head[3] < 3 || head[3] > 4) return {};
  const v4 = head[3] === 4;
  const safe = (b, i) => b[i] << 21 | b[i + 1] << 14 | b[i + 2] << 7 | b[i + 3];
  const plain = (b, i) => (b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]) >>> 0;
  const unsync = b => b.filter((x, i) => !(x === 0 && b[i - 1] === 0xFF));
  const text = (b, enc) => new TextDecoder(['latin1', 'utf-16', 'utf-16be', 'utf-8'][enc] || 'utf-8').decode(b).split('\0')[0].trim();

  let b = new Uint8Array(await file.slice(10, 10 + safe(head, 6)).arrayBuffer());
  if (head[5] & 0x80 && !v4) b = unsync(b);
  let at = head[5] & 0x40 ? (v4 ? safe(b, 0) : plain(b, 0) + 4) : 0;

  const out = {};
  while (at + 10 <= b.length && b[at]) {
    const id = String.fromCharCode(...b.slice(at, at + 4)), flags = b[at + 9];
    const size = v4 ? safe(b, at + 4) : plain(b, at + 4);
    let d = b.slice(at + 10, at + 10 + size);
    at += 10 + size;
    if (v4 && flags & 1) d = d.slice(4);
    if (v4 && flags & 2) d = unsync(d);
    if (id === 'TIT2') out.title = text(d.slice(1), d[0]);
    if (id === 'TPE1') out.artist = text(d.slice(1), d[0]);
    if (id === 'APIC' && !out.cover) {
      const mimeEnd = d.indexOf(0, 1), wide = d[0] === 1 || d[0] === 2;
      let p = mimeEnd + 2; // past the mime type and the picture type byte
      while (p < d.length && (d[p] || (wide && d[p + 1]))) p += wide ? 2 : 1;
      const mime = text(d.slice(1, mimeEnd), 0);
      out.cover = new Blob([d.slice(p + (wide ? 2 : 1))], { type: mime.includes('/') ? mime : 'image/jpeg' });
    }
  }
  return out;
}
