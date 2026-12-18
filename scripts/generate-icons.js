"use strict";

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

function crcTable() {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
}

const table = crcTable();

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = table[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  return Buffer.concat([length, name, data, checksum]);
}

function mix(a, b, amount) {
  return Math.round(a + (b - a) * amount);
}

function makeCanvas(size) {
  const pixels = new Uint8Array(size * size * 4);
  function set(x, y, rgba) {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 0 || yi < 0 || xi >= size || yi >= size) return;
    const index = (yi * size + xi) * 4;
    const alpha = rgba[3] / 255;
    pixels[index] = mix(pixels[index], rgba[0], alpha);
    pixels[index + 1] = mix(pixels[index + 1], rgba[1], alpha);
    pixels[index + 2] = mix(pixels[index + 2], rgba[2], alpha);
    pixels[index + 3] = Math.max(pixels[index + 3], rgba[3]);
  }
  function rect(x0, y0, x1, y1, rgba) {
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(size, Math.ceil(y1)); y += 1) {
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(size, Math.ceil(x1)); x += 1) set(x, y, rgba);
    }
  }
  function line(x0, y0, x1, y1, width, rgba) {
    const length = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
    const steps = Math.ceil(length * 2);
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      rect(x - width / 2, y - width / 2, x + width / 2, y + width / 2, rgba);
    }
  }
  function circle(cx, cy, radius, rgba) {
    for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y += 1) {
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x += 1) {
        if (Math.hypot(x - cx, y - cy) <= radius) set(x, y, rgba);
      }
    }
  }
  return { pixels, set, rect, line, circle };
}

function catenaryY(x, span, rise, a) {
  return rise - a * (Math.cosh(x / a) - 1);
}

function solveA(span, rise) {
  let low = span * span / (16 * rise);
  let high = low * 2;
  function f(a) {
    const u = span / (2 * a);
    const s = Math.sinh(u / 2);
    return 2 * a * s * s - rise;
  }
  while (f(high) > 0) high *= 2;
  let a = (low + high) / 2;
  for (let i = 0; i < 80; i += 1) {
    a = (low + high) / 2;
    if (f(a) > 0) low = a;
    else high = a;
  }
  return a;
}

function paintIcon(size) {
  const canvas = makeCanvas(size);
  const u = size / 512;
  for (let y = 0; y < size; y += 1) {
    const t = y / (size - 1);
    canvas.rect(0, y, size, y + 1, [mix(45, 21, t), mix(34, 30, t), mix(25, 34, t), 255]);
  }
  canvas.circle(256 * u, 236 * u, 206 * u, [96, 66, 39, 84]);
  canvas.circle(256 * u, 236 * u, 176 * u, [210, 151, 75, 40]);

  const span = 330 * u;
  const rise = 214 * u;
  const centerX = 256 * u;
  const baseY = 374 * u;
  const a = solveA(span / u, rise / u) * u;
  let previous = null;
  for (let i = 0; i <= 180; i += 1) {
    const xLocal = -span / 2 + span * i / 180;
    const yLocal = catenaryY(xLocal / u, span / u, rise / u, a / u) * u;
    const x = centerX + xLocal;
    const y = baseY - yLocal;
    if (previous) canvas.line(previous.x, previous.y, x, y, 24 * u, [221, 169, 91, 230]);
    previous = { x, y };
  }
  previous = null;
  for (let i = 0; i <= 180; i += 1) {
    const xLocal = -span / 2 + span * i / 180;
    const yLocal = catenaryY(xLocal / u, span / u, rise / u, a / u) * u;
    const x = centerX + xLocal;
    const y = baseY - yLocal;
    if (previous) canvas.line(previous.x, previous.y, x, y, 7 * u, [72, 48, 29, 245]);
    previous = { x, y };
  }

  for (let block = 0; block < 11; block += 1) {
    const fraction = block / 10;
    const xLocal = -span / 2 + span * fraction;
    const yLocal = catenaryY(xLocal / u, span / u, rise / u, a / u) * u;
    const x = centerX + xLocal;
    const y = baseY - yLocal;
    canvas.circle(x, y, 7 * u, [255, 228, 161, 215]);
  }

  canvas.rect(84 * u, baseY, 428 * u, baseY + 28 * u, [117, 88, 59, 245]);
  canvas.rect(110 * u, baseY + 28 * u, 402 * u, baseY + 44 * u, [55, 42, 32, 250]);
  canvas.line(112 * u, 420 * u, 400 * u, 420 * u, 5 * u, [104, 158, 120, 180]);
  canvas.circle(256 * u, 144 * u, 10 * u, [255, 230, 168, 240]);
  return canvas.pixels;
}

function pngFromRgba(pixels, size) {
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(pixels.buffer, y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

for (const size of [192, 512]) {
  const output = path.join(__dirname, "..", "assets", "icon-" + size + ".png");
  fs.writeFileSync(output, pngFromRgba(paintIcon(size), size));
  process.stdout.write(output + "\n");
}
