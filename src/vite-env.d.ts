/// <reference types="vite/client" />

declare const __APP_BUILD_VERSION__: string;

interface DesktopUpdatePayload {
  status:
    | 'idle'
    | 'checking'
    | 'available'
    | 'downloading'
    | 'downloaded'
    | 'not-available'
    | 'error';
  version?: string;
  percent?: number;
  message?: string;
}

interface PosDesktopBridge {
  isDesktopApp: boolean;
  quit: () => Promise<void>;
  getVersion: () => Promise<string>;
  checkForUpdates: () => Promise<{ ok: boolean; reason?: string }>;
  installUpdate: () => Promise<void>;
  onUpdateStatus: (callback: (payload: DesktopUpdatePayload) => void) => () => void;
}

interface Window {
  posDesktop?: PosDesktopBridge;
}
