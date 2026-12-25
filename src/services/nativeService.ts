import { Capacitor } from "@capacitor/core";
import { Keyboard, KeyboardResize } from "@capacitor/keyboard";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";

export function isNativeMobile(): boolean {
  return Capacitor.isNativePlatform();
}

export async function initNativeShell(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    await StatusBar.setStyle({ style: Style.Dark });
  } catch {
    // Ignore unsupported status bar style calls
  }

  try {
    if (Capacitor.getPlatform() === "android") {
      await StatusBar.setBackgroundColor({ color: "#060A18" });
    }
  } catch {
    // Ignore unsupported status bar color calls
  }

  try {
    if (Capacitor.getPlatform() === "ios") {
      await Keyboard.setResizeMode({ mode: KeyboardResize.Body });
      await Keyboard.setAccessoryBarVisible({ isVisible: false });
    }
  } catch {
    // Ignore keyboard configuration errors on unsupported OS versions
  }

  try {
    await SplashScreen.hide();
  } catch {
    // Ignore splash screen hide errors
  }
}
