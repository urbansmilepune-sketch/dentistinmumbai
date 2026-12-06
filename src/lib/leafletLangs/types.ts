// Shape of one translated set of patient leaflets (6 Dec 2026).
export interface LeafletSheet { title: string; intro: string; points: string[]; call: string }
export interface LeafletLang {
  labels: { contact: string }
  /** Keyed by the English leaflet key in src/lib/leaflets.ts. */
  sheets: Record<string, LeafletSheet>
}
