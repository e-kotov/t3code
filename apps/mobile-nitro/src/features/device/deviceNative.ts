import { T3Device } from "app-t3device";
import { Platform } from "nitro-ui-core";

let instance: T3Device | null | undefined;

/**
 * The fork's Android device module; null on iOS, which has no implementation, and in a native
 * build prepared without it, like apps/mobile's optional native modules.
 */
export function deviceNative(): T3Device | null {
  if (instance !== undefined) return instance;
  try {
    instance = Platform.OS === "android" ? new T3Device() : null;
  } catch {
    instance = null;
  }
  return instance;
}
