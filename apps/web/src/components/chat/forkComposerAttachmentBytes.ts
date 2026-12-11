export async function composerFilesHaveSameBytes(left: File, right: File): Promise<boolean> {
  if (left === right) return true;
  if (left.size !== right.size) return false;
  // The fork permits direct attachments up to 2 GiB. Keep comparisons exact without
  // allocating two full files in the renderer.
  const chunkSize = 1024 * 1024;
  try {
    for (let offset = 0; offset < left.size; offset += chunkSize) {
      const end = Math.min(left.size, offset + chunkSize);
      const [a, b] = await Promise.all([
        left.slice(offset, end).arrayBuffer(),
        right.slice(offset, end).arrayBuffer(),
      ]);
      const rightBytes = new Uint8Array(b);
      if (!new Uint8Array(a).every((byte, index) => byte === rightBytes[index])) return false;
    }
    return true;
  } catch {
    return false;
  }
}
