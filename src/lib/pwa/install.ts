/** Which "add to home screen" hint fits this browser (null = none). */
export type InstallHint = "ios-safari" | "ios-other" | "prompt" | null;

export interface InstallContext {
  userAgent: string;
  /** Running from the home screen already (display-mode: standalone or navigator.standalone). */
  standalone: boolean;
  /** navigator.maxTouchPoints: iPadOS reports a Mac user agent but has touch. */
  touchPoints: number;
  /** The browser fired beforeinstallprompt (Chrome/Edge/Android). */
  canPrompt: boolean;
}

export function installHint({ userAgent, standalone, touchPoints, canPrompt }: InstallContext): InstallHint {
  if (standalone) return null;
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS/.test(userAgent) ? "ios-other" : "ios-safari";
  return canPrompt ? "prompt" : null;
}
