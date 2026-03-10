/// <reference types="vite/client" />

interface Window {
  fbq?: ((...args: any[]) => void) & { callMethod?: Function; queue?: any[]; loaded?: boolean; version?: string; push?: Function };
  _fbq?: any;
}
