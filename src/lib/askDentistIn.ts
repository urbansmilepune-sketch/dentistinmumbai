// Ask DentistIn v1 (1 Dec 2026, mockup approved by Ashish the same day).
// A dentist asks a clinical question on dentistinindia.in and gets a short
// answer built ONLY from PubMed abstracts we fetch, with every point cited.
// If the abstracts don't answer the question, we say "No strong evidence
// found" instead of guessing.
//
// Flow: 1) Claude turns the question into PubMed searches (and refuses
// questions with patient names / phone numbers or nothing clinical);
// 2) PubMed E-utilities (free, no key needed; NCBI_API_KEY optional) give
// up to 8 abstracts; 3) Claude answers from those abstracts only; 4) we
// drop any point without a valid source number. Similar cases come from
// our own case library.

import { callClaudeWithUsage } from '@/lib/anthropic'
import { adminDb } from '@/lib/national'
import { caseSlug } from '@/lib/caseSlug'

export interface AskSource { n: number; pmid: string; title: string; journal: string; year: string; types: string[] }
export interface AskPoint { text: string; refs: number[] }
export interface AskCase { id: string; slug: string; title: string; replies: number }
export interface AskAnswer {
  short: string
  points: AskPoint[]
  caveat: string
  sources: AskSource[]
  cases: AskCase[]
}

export type AskResult =
  | { status: 'answered' | 'no_evidence'; answer: AskAnswer; tokens: number }
  | { status: 'rejected'; message: string; tokens: number }

// Phone numbers, emails and Aadhaar-like numbers never go to the AI.
const IDENTIFIER = /(\+?91[\s-]?)?\b[6-9]\d{9}\b|[\w.+-]+@[\w-]+\.[\w.]+|\b\d{4}\s?\d{4}\s?\d{4}\b/
export function looksIdentifying(q: string): boolean { return IDENTIFIER.test(q) }

function parseJson(text: string): any | null {
  const start = text.indexOf('{'), end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try { return JSON.parse(text.slice(start, end + 1)) } catch { return null }
}

// ---------- 1. Plan the search ----------

const PLAN_SYSTEM = `You prepare PubMed searches for a clinical question asked by a dentist in India.
Reply with JSON only: {"ok":true,"reason":"","queries":["",""],"keywords":["",""]}
- ok=false with a short reason if the text is not a clinical dental or medical question, or names or describes an identifiable patient (name, phone, address). A tooth number, age or gender alone is fine.
- queries: 2 PubMed search strings using MeSH terms or plain clinical words joined with AND/OR. Make the second one prefer strong evidence by adding: AND (systematic review[pt] OR meta-analysis[pt] OR practice guideline[pt] OR guideline[pt] OR randomized controlled trial[pt]).
- keywords: 2 to 4 short plain words to search case titles, e.g. "pulpotomy", "implant".`

async function planSearch(question: string) {
  const { text, usage } = await callClaudeWithUsage({ system: PLAN_SYSTEM, user: `Question: ${question}`, maxTokens: 400 })
  const j = parseJson(text) || {}
  const queries = (Array.isArray(j.queries) ? j.queries : []).filter((q: unknown) => typeof q === 'string' && q.trim()).slice(0, 2) as string[]
  const keywords = (Array.isArray(j.keywords) ? j.keywords : [])
    .map((k: unknown) => String(k || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim())
    .filter((k: string) => k.length >= 3).slice(0, 4) as string[]
  return { ok: j.ok !== false, reason: String(j.reason || ''), queries, keywords, tokens: usage.totalTokens }
}

// ---------- 2. PubMed ----------

const EUTILS = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils'
interface Article { pmid: string; title: string; journal: string; year: string; types: string[]; abstract: string }

function eutilsUrl(path: string, params: Record<string, string>): string {
  const p = new URLSearchParams({ ...params, tool: 'dentistinindia' })
  if (process.env.NCBI_API_KEY) p.set('api_key', process.env.NCBI_API_KEY)
  return `${EUTILS}/${path}?${p.toString()}`
}

async function esearch(term: string, max: number): Promise<string[]> {
  try {
    const res = await fetch(eutilsUrl('esearch.fcgi', {
      db: 'pubmed', retmode: 'json', sort: 'relevance', retmax: String(max),
      term: `(${term}) AND hasabstract AND english[la]`,
    }), { signal: AbortSignal.timeout(8000), cache: 'no-store' })
    if (!res.ok) return []
    const j = await res.json().catch(() => null)
    return Array.isArray(j?.esearchresult?.idlist) ? j.esearchresult.idlist.map(String) : []
  } catch { return [] }
}

function decode(s: string): string {
  return s.replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&')
    // Escaped inline markup (e.g. &lt;i&gt;) only; a bare "<" stays (p<0.05).
    .replace(/<\/?(i|b|u|em|strong|sup|sub)>/gi, '')
    .replace(/\s+/g, ' ').trim()
}

async function efetch(ids: string[]): Promise<Article[]> {
  if (!ids.length) return []
  try {
    const res = await fetch(eutilsUrl('efetch.fcgi', { db: 'pubmed', retmode: 'xml', rettype: 'abstract', id: ids.join(',') }),
      { signal: AbortSignal.timeout(10000), cache: 'no-store' })
    if (!res.ok) return []
    const xml = await res.text()
    const out: Article[] = []
    for (const block of xml.split('<PubmedArticle>').slice(1)) {
      const pmid = /<PMID[^>]*>(\d+)<\/PMID>/.exec(block)?.[1]
      const title = decode(/<ArticleTitle>([\s\S]*?)<\/ArticleTitle>/.exec(block)?.[1] || '')
      const journal = decode(/<Journal>[\s\S]*?<Title>([\s\S]*?)<\/Title>/.exec(block)?.[1] || '')
      const pub = /<PubDate>([\s\S]*?)<\/PubDate>/.exec(block)?.[1] || ''
      const year = /<Year>(\d{4})<\/Year>/.exec(pub)?.[1] || /(\d{4})/.exec(pub)?.[1] || ''
      const types = [...block.matchAll(/<PublicationType(?:\s[^>]*)?>([\s\S]*?)<\/PublicationType>/g)].map(m => decode(m[1]))
      const abstract = [...block.matchAll(/<AbstractText([^>]*)>([\s\S]*?)<\/AbstractText>/g)].map(m => {
        const label = /Label="([^"]+)"/.exec(m[1])?.[1]
        return (label ? `${label}: ` : '') + decode(m[2])
      }).join(' ')
      if (pmid && title && abstract) out.push({ pmid, title, journal, year, types, abstract: abstract.slice(0, 1800) })
    }
    // Keep the order PubMed ranked them in.
    return ids.map(id => out.find(a => a.pmid === id)).filter(Boolean) as Article[]
  } catch { return [] }
}

async function searchPubMed(queries: string[]): Promise<Article[]> {
  // Strong-evidence search first, then the broad one; up to 8 unique papers.
  const lists = await Promise.all([...queries].reverse().map(q => esearch(q, 5)))
  const ids: string[] = []
  for (const l of lists) for (const id of l) if (!ids.includes(id) && ids.length < 8) ids.push(id)
  return efetch(ids)
}

// ---------- 3. Similar cases from our library ----------

async function similarCases(keywords: string[]): Promise<AskCase[]> {
  if (!keywords.length) return []
  const { data, error } = await adminDb().from('cases')
    .select('id, title, comment_count, dentists!dentist_id(city)')
    .eq('status', 'approved')
    .or(keywords.map(k => `title.ilike.%${k}%`).join(','))
    .order('comment_count', { ascending: false })
    .limit(3)
  if (error || !data) return []
  return (data as any[]).map(r => ({
    id: r.id, title: r.title, replies: r.comment_count || 0,
    slug: caseSlug({ id: r.id, title: r.title, city: r.dentists?.city }),
  }))
}

// ---------- 4. Answer from the abstracts only ----------

const ANSWER_SYSTEM = `You answer a dentist's clinical question using ONLY the numbered PubMed abstracts provided. You are a reference tool for qualified dentists, not a substitute for their judgment.
Reply with JSON only: {"status":"answered","short":"","points":[{"text":"","refs":[1]}],"caveat":""}
Rules:
- status "no_evidence" (with empty points) if the abstracts do not actually address the question. Never fill gaps from general knowledge.
- short: one or two plain sentences that directly answer the question, starting with the bottom line.
- points: 2 to 5 points, each under 45 words, each with refs = the numbers of the abstracts that support it. Every claim must be supported by its refs.
- Say what kind of evidence it is when it matters (systematic review, small trial, guideline). If evidence is weak, mixed or old, say so.
- Drug names and doses only if an abstract states them, and only as reported.
- caveat: one sentence on the main limit of this evidence (e.g. short follow-up, few studies), or "".
- Plain English, no markdown, no patient-specific instructions.`

export async function askDentistIn(question: string): Promise<AskResult> {
  const plan = await planSearch(question)
  if (!plan.ok) return { status: 'rejected', message: plan.reason || 'Please ask a clinical question without patient details.', tokens: plan.tokens }

  const [articles, cases] = await Promise.all([
    plan.queries.length ? searchPubMed(plan.queries) : Promise.resolve([] as Article[]),
    similarCases(plan.keywords),
  ])
  const empty: AskAnswer = { short: '', points: [], caveat: '', sources: [], cases }
  if (!articles.length) return { status: 'no_evidence', answer: empty, tokens: plan.tokens }

  const material = articles.map((a, i) =>
    `[${i + 1}] ${a.title} (${a.journal}, ${a.year}; ${a.types.slice(0, 3).join(', ')})\n${a.abstract}`).join('\n\n')
  const { text, usage } = await callClaudeWithUsage({
    system: ANSWER_SYSTEM,
    user: `Question: ${question}\n\nAbstracts:\n${material}\n\nReturn the JSON now.`,
    maxTokens: 1200,
  })
  const tokens = plan.tokens + usage.totalTokens
  const j = parseJson(text) || {}

  // Keep only points with valid refs, then renumber sources in order of use.
  const order: number[] = []
  const points: AskPoint[] = []
  for (const p of Array.isArray(j.points) ? j.points.slice(0, 5) : []) {
    const t = typeof p?.text === 'string' ? p.text.trim().slice(0, 400) : ''
    const refs: number[] = (Array.isArray(p?.refs) ? p.refs : []).map(Number).filter((n: number) => Number.isInteger(n) && n >= 1 && n <= articles.length)
    if (!t || !refs.length) continue
    for (const r of refs) if (!order.includes(r)) order.push(r)
    points.push({ text: t, refs: [...new Set(refs)].map(r => order.indexOf(r) + 1) })
  }
  const short = typeof j.short === 'string' ? j.short.trim().slice(0, 500) : ''
  if (j.status === 'no_evidence' || !points.length || !short) return { status: 'no_evidence', answer: empty, tokens }

  const sources: AskSource[] = order.map((orig, i) => {
    const a = articles[orig - 1]
    return { n: i + 1, pmid: a.pmid, title: a.title, journal: a.journal, year: a.year, types: a.types.slice(0, 3) }
  })
  return {
    status: 'answered', tokens,
    answer: { short, points, caveat: typeof j.caveat === 'string' ? j.caveat.trim().slice(0, 300) : '', sources, cases },
  }
}

export const ASK_EXAMPLES = [
  'Are antibiotics needed for irreversible pulpitis without swelling?',
  'Full pulpotomy or root canal for a mature molar with irreversible pulpitis?',
  'How long to wait after extraction before placing an anterior implant?',
]
