'use client'

// A text box where typing @ tags a colleague (Tag Colleagues, 9 Dec 2026).
// Picking someone puts "@Dr. Name " in the text and remembers their id.
// On send, use liveTagIds(text, people) so a name deleted from the text is
// not tagged.
import { useRef, useState } from 'react'
import TagSuggestions from './TagSuggestions'
import { useTagSearch, type TaggedPerson } from './useTagSearch'

type Props = Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  value: string
  onChange: (text: string) => void
  people: TaggedPerson[]
  onPeople: (people: TaggedPerson[]) => void
  /** For a parent that focuses the box. */
  boxRef?: React.RefObject<HTMLTextAreaElement | null>
}

// "@pri" or "@Dr. Pri" right before the cursor.
const AT = /(^|\s)@([A-Za-z.]*(?: [A-Za-z.]*){0,2})$/

export default function MentionTextarea({ value, onChange, people, onPeople, boxRef, style, ...rest }: Props) {
  const own = useRef<HTMLTextAreaElement>(null)
  const ref = boxRef ?? own
  const [query, setQuery] = useState<string | null>(null)
  const { people: found, loading } = useTagSearch(query)

  function check(text: string, caret: number) {
    const m = AT.exec(text.slice(0, caret))
    setQuery(m ? m[2].replace(/^dr\.?\s*/i, '') : null)
  }

  function pick(p: { id: string; name: string; slug?: string }) {
    const el = ref.current
    const caret = el ? el.selectionStart : value.length
    const before = value.slice(0, caret).replace(/@[^@]*$/, '')
    const text = `${before}@${p.name} ${value.slice(caret)}`
    onChange(text)
    if (!people.some(x => x.id === p.id)) onPeople([...people, { id: p.id, name: p.name, slug: p.slug }].slice(0, 10))
    setQuery(null)
    requestAnimationFrame(() => {
      if (!el) return
      const pos = before.length + p.name.length + 2
      el.focus()
      el.setSelectionRange(pos, pos)
    })
  }

  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', flex: (style as React.CSSProperties | undefined)?.flex, minWidth: 0 }}>
      <textarea
        {...rest}
        ref={ref}
        value={value}
        onChange={e => { onChange(e.target.value); check(e.target.value, e.target.selectionStart) }}
        onKeyUp={e => check(e.currentTarget.value, e.currentTarget.selectionStart)}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
        onKeyDown={e => {
          if (query !== null && e.key === 'Enter' && found.length) { e.preventDefault(); pick(found[0]) }
          if (query !== null && e.key === 'Escape') setQuery(null)
        }}
        style={{ ...style, flex: undefined, width: '100%', boxSizing: 'border-box' }}
      />
      {query !== null && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 4, zIndex: 20 }}>
          <TagSuggestions people={found} loading={loading} query={query} onPick={pick} />
        </div>
      )}
    </div>
  )
}
