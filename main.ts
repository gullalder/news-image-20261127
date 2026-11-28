import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const image = readFileSync(new URL('entry.png', import.meta.url));
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
if (image.length > 1048576 || image.length < 33 || !image.subarray(0, 8).equals(signature)) {
  throw new Error('Entry must be a PNG no larger than 1 MiB');
}
if (image.toString('ascii', 12, 16) !== 'IHDR' || image.readUInt32BE(16) !== 1024 || image.readUInt32BE(20) !== 1024) {
  throw new Error('Entry must measure exactly 1024 by 1024');
}
// Check every chunk's checksum and require a complete image before writing.
let cursor = 8;
let sawData = false;
let sawEnd = false;
while (cursor + 12 <= image.length) {
  const length = image.readUInt32BE(cursor);
  const end = cursor + length + 12;
  if (end > image.length) throw new Error('Truncated PNG chunk');
  const kind = image.toString('ascii', cursor + 4, cursor + 8);
  let crc = 0xffffffff;
  for (const byte of image.subarray(cursor + 4, end - 4)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  if (((crc ^ 0xffffffff) >>> 0) !== image.readUInt32BE(end - 4)) throw new Error('PNG checksum mismatch');
  if (kind === 'IDAT') sawData = true;
  cursor = end;
  if (kind === 'IEND') {
    if (length !== 0 || cursor !== image.length) throw new Error('Invalid PNG ending');
    sawEnd = true;
    break;
  }
}
if (!sawData || !sawEnd) throw new Error('Incomplete PNG image');
const destination = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
mkdirSync(destination, { recursive: true });
writeFileSync(resolve(destination, 'entry.png'), image);
