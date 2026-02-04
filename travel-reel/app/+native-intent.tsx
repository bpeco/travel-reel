import { getShareExtensionKey } from "expo-share-intent";

export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}) {
  try {
    if (path.includes(`dataUrl=${getShareExtensionKey()}`)) {
      // Internal expo-share-intent deep link, not a real route.
      // Redirect to root — ShareIntentProvider in _layout.tsx will
      // handle extracting the shared URL from the native module.
      return "/";
    }
    return path;
  } catch {
    return "/";
  }
}
