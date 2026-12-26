import * as FileSystem from "expo-file-system/legacy";
import { uuidv4 } from "../../lib/uuid";

export async function withWrappedPng(
  dataUrl: string,
  filename: string,
  use: (uri: string) => Promise<unknown>,
): Promise<void> {
  const cache = FileSystem.cacheDirectory;
  if (!cache) throw new Error("Cache unavailable");
  const directory = `${cache}t3-wrapped-${uuidv4()}/`;
  const uri = `${directory}${filename}`;
  try {
    await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
    await FileSystem.writeAsStringAsync(uri, dataUrl.slice(dataUrl.indexOf(",") + 1), {
      encoding: FileSystem.EncodingType.Base64,
    });
    await use(uri);
  } finally {
    await FileSystem.deleteAsync(directory, { idempotent: true }).catch(() => undefined);
  }
}
