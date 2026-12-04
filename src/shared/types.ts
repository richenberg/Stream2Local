export type StreamKind = 'hls' | 'dash'
export type Protection = 'pending' | 'free' | 'aes128' | 'drm' | 'error'

export interface Variant {
  resolution?: string
  bandwidth?: number
  codecs?: string
}

export interface DetectedStream {
  id: string
  url: string
  kind: StreamKind
  pageUrl: string
  pageTitle: string
  headers: Record<string, string>
  detectedAt: number
  protection: Protection
  protectionDetail?: string
  isLive?: boolean
  variants: Variant[]
}

export const BROWSER_PARTITION = 'persist:browser'
