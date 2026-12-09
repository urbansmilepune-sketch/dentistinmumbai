// Shows a post or reply with each "@Dr. Name" of a tagged colleague as a
// link to their profile (Tag Colleagues, 9 Dec 2026). A removed tag stays
// as plain text.
import Link from 'next/link'

export interface Mention { id: string; name: string; slug: string; status?: string }

export default function MentionText({ text, people }: { text: string; people?: Mention[] | null }) {
  const live = (people || []).filter(p => p.status !== 'pending' && p.slug)
  if (!live.length) return <>{text}</>
  const names = live.map(p => p.name).sort((a, b) => b.length - a.length)
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const parts = text.split(new RegExp(`(@(?:${names.map(esc).join('|')}))`, 'g'))
  return (
    <>
      {parts.map((part, i) => {
        const p = part.startsWith('@') ? live.find(x => `@${x.name}` === part) : null
        return p
          ? <Link key={i} href={`/professional/${p.slug}`} style={{ color: '#1877F2', fontWeight: 600, textDecoration: 'none' }}>{part}</Link>
          : <span key={i}>{part}</span>
      })}
    </>
  )
}
