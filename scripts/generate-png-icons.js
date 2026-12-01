import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function createPNG(width, height, isMaskable = false) {
  // Color palette:
  // Background: #101C2C -> [16, 28, 44, 255]
  // Accent Orange: #F28C28 -> [242, 140, 40, 255]
  // Light Orange: #FFAA4C -> [255, 170, 76, 255]
  // White: [255, 255, 255, 255]
  // Dark Slate: [37, 49, 64, 255]

  const buffer = Buffer.alloc(height * (width * 4 + 1));
  const cx = width / 2;
  const cy = height / 2;
  const radius = width * 0.45;

  let offset = 0;
  for (let y = 0; y < height; y++) {
    buffer[offset++] = 0; // Filter byte: 0 (None)
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Default background color: deep navy
      let r = 16, g = 28, b = 44, a = 255;

      // Draw subtle circular compass border
      if (Math.abs(dist - radius * 0.85) < 3) {
        r = 242; g = 140; b = 40; a = 220;
      } else if (Math.abs(dist - radius * 0.88) < 1.5) {
        r = 37; g = 49; b = 64; a = 200;
      }

      // Draw central shield
      const shieldW = width * 0.44;
      const shieldH = height * 0.44;
      if (Math.abs(dx) < shieldW / 2 && Math.abs(dy) < shieldH / 2) {
        r = 23; g = 29; b = 38; a = 255; // #171D26
        // Inner border of shield
        if (
          Math.abs(Math.abs(dx) - shieldW / 2) < 2 ||
          Math.abs(Math.abs(dy) - shieldH / 2) < 2
        ) {
          r = 37; g = 49; b = 64; a = 255;
        }

        // Draw truck cab box
        // Cab body: from -width*0.14 to +width*0.14, height from -height*0.06 to +height*0.10
        if (dx >= -width * 0.14 && dx <= width * 0.14 && dy >= -height * 0.04 && dy <= height * 0.08) {
          r = 242; g = 140; b = 40; a = 255; // Industrial Orange
        }

        // Cab windshield: top part of cab
        if (dx >= -width * 0.09 && dx <= width * 0.09 && dy >= -height * 0.03 && dy <= 0) {
          r = 16; g = 28; b = 44; a = 255; // Navy windshield
        }

        // Chrome bumper
        if (dx >= -width * 0.15 && dx <= width * 0.15 && dy >= height * 0.08 && dy <= height * 0.11) {
          r = 226; g = 232; b = 240; a = 255;
        }

        // Wheels
        const leftWheelDist = Math.hypot(dx + width * 0.09, dy - height * 0.12);
        const rightWheelDist = Math.hypot(dx - width * 0.09, dy - height * 0.12);
        if (leftWheelDist <= width * 0.035 || rightWheelDist <= width * 0.035) {
          r = 11; g = 20; b = 32; a = 255;
          if (leftWheelDist <= width * 0.015 || rightWheelDist <= width * 0.015) {
            r = 255; g = 170; b = 76; a = 255;
          }
        }
      }

      buffer[offset++] = r;
      buffer[offset++] = g;
      buffer[offset++] = b;
      buffer[offset++] = a;
    }
  }

  // Compress data with zlib
  const compressed = zlib.deflateSync(buffer);

  // Build PNG chunks
  function makeChunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);

    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    
    // Calculate CRC32 of type + data
    const crcTable = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      crcTable[n] = c;
    }

    let crc = 0xffffffff;
    for (let i = 0; i < typeBuf.length; i++) {
      crc = (crc >>> 8) ^ crcTable[(crc ^ typeBuf[i]) & 0xff];
    }
    for (let i = 0; i < data.length; i++) {
      crc = (crc >>> 8) ^ crcTable[(crc ^ data[i]) & 0xff];
    }
    crc = (crc ^ 0xffffffff) >>> 0;
    crcBuf.writeUInt32BE(crc, 0);

    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // 8 bits per channel
  ihdrData[9] = 6; // RGBA
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace

  const ihdrChunk = makeChunk('IHDR', ihdrData);
  const idatChunk = makeChunk('IDAT', compressed);
  const iendChunk = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([pngHeader, ihdrChunk, idatChunk, iendChunk]);
}

const publicDir = path.resolve('public');
fs.writeFileSync(path.join(publicDir, 'pwa-192x192.png'), createPNG(192, 192, false));
fs.writeFileSync(path.join(publicDir, 'pwa-512x512.png'), createPNG(512, 512, false));
fs.writeFileSync(path.join(publicDir, 'pwa-maskable-512x512.png'), createPNG(512, 512, true));
fs.writeFileSync(path.join(publicDir, 'apple-touch-icon.png'), createPNG(180, 180, false));

console.log('Successfully generated PWA compliant icons in public/');
