const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");

const SOURCE = ".kombai/tmp/icon-source.png";
const SAGE = { r: 209, g: 235, b: 211 };

async function normalizeIcon() {
  const trimmed = await sharp(SOURCE).trim({ threshold: 20 }).png().toBuffer();
  const { data, info } = await sharp(trimmed)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // The artwork sits on a white sheet. Replace the white sheet and the
  // anti-aliased edge with the tile's sage background so the icon is
  // full-bleed at every size (especially 16px favicons).
  for (let index = 0; index < data.length; index += 4) {
    const r = data[index];
    const g = data[index + 1];
    const b = data[index + 2];
    const a = data[index + 3];
    if (a === 0 || (r > 235 && g > 235 && b > 235)) {
      data[index] = SAGE.r;
      data[index + 1] = SAGE.g;
      data[index + 2] = SAGE.b;
      data[index + 3] = 255;
    }
  }

  return sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  });
}

async function png(size) {
  const image = await normalizeIcon();
  return image.resize(size, size, { fit: "fill", kernel: "lanczos3" }).png({
    compressionLevel: 9,
    adaptiveFiltering: true,
  }).toBuffer();
}

function icoEntry(size, buffer, offset) {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(size >= 256 ? 0 : size, 0);
  entry.writeUInt8(size >= 256 ? 0 : size, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(buffer.length, 8);
  entry.writeUInt32LE(offset, 12);
  return entry;
}

async function main() {
  const icon512 = await png(512);
  const apple180 = await png(180);

  fs.mkdirSync("app", { recursive: true });
  fs.writeFileSync("app/icon.png", icon512);
  fs.writeFileSync("app/apple-icon.png", apple180);

  const sizes = [16, 32, 48, 64];
  const images = [];
  for (const size of sizes) images.push({ size, buffer: await png(size) });

  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);

  let offset = 6 + images.length * 16;
  const entries = [];
  for (const image of images) {
    entries.push(icoEntry(image.size, image.buffer, offset));
    offset += image.buffer.length;
  }

  fs.writeFileSync(
    "app/favicon.ico",
    Buffer.concat([header, ...entries, ...images.map((image) => image.buffer)]),
  );

  console.log("Wrote app/icon.png, app/apple-icon.png and app/favicon.ico");
  console.log(
    images.map((image) => `${image.size}x${image.size}: ${image.buffer.length} bytes`).join("\n"),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
