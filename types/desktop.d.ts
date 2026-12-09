export {};

declare global {
  interface Window {
    aerodriftDesktop?: {
      startGoogleSignIn(callbackUrl: string): Promise<void>;
    };
  }
}
