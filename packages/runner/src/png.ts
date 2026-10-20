// PNG width/height live big-endian at bytes 16-23 of the IHDR chunk.
export const pngSize = (png: Buffer): { width: number; height: number } => ({
  width: png.readUInt32BE(16),
  height: png.readUInt32BE(20),
});
