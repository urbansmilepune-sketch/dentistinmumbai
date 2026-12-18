'use client'

// "What Patients See" choices (18 Dec 2026). Used in Edit Profile (switches,
// all 12 items) and in new-profile setup (tick boxes, the main 6).
import { VISIBILITY_ITEMS, type VisibilityKey } from '@/lib/patientVisibility'

type Props = {
  hidden: VisibilityKey[]
  onChange: (next: VisibilityKey[]) => void
  keys?: VisibilityKey[]
  variant?: 'switch' | 'check'
  disabled?: boolean
}

export default function PatientVisibilitySwitches({ hidden, onChange, keys, variant = 'switch', disabled }: Props) {
  const items = keys ? VISIBILITY_ITEMS.filter(i => keys.includes(i.key)) : VISIBILITY_ITEMS
  const toggle = (key: VisibilityKey) => {
    onChange(hidden.includes(key) ? hidden.filter(k => k !== key) : [...hidden, key])
  }

  if (variant === 'check') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', border: '1px solid var(--border, #E2E8F0)', borderRadius: 14, overflow: 'hidden', background: '#fff' }}>
        {items.map((item, i) => (
          <label key={item.key} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 14px', borderTop: i === 0 ? 'none' : '1px solid #F1F5F9', fontSize: 15, cursor: disabled ? 'default' : 'pointer', minHeight: 48, boxSizing: 'border-box' }}>
            <input
              type="checkbox"
              checked={!hidden.includes(item.key)}
              onChange={() => toggle(item.key)}
              disabled={disabled}
              style={{ width: 22, height: 22, accentColor: '#1877F2', flexShrink: 0 }}
            />
            {item.label}
          </label>
        ))}
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {items.map(item => {
        const on = !hidden.includes(item.key)
        const id = `vis-${item.key}`
        return (
          <div key={item.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderBottom: '1px solid #F1F5F9' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              <label htmlFor={id} style={{ fontSize: 14, fontWeight: 600, color: 'var(--text, #0F172A)', cursor: 'pointer' }}>{item.label}</label>
              <span style={{ fontSize: 12, color: on ? '#64748B' : '#B45309' }}>{on ? item.on : item.off}</span>
            </div>
            <button
              id={id}
              type="button"
              role="switch"
              aria-checked={on}
              aria-label={`Show ${item.label} to patients`}
              onClick={() => toggle(item.key)}
              disabled={disabled}
              style={{ flexShrink: 0, width: 50, height: 30, borderRadius: 15, border: 0, padding: 3, cursor: disabled ? 'default' : 'pointer', background: on ? '#1877F2' : '#CBD5E1', display: 'flex', justifyContent: on ? 'flex-end' : 'flex-start', transition: 'background 0.15s' }}
            >
              <span style={{ width: 24, height: 24, borderRadius: 12, background: '#fff', boxShadow: '0 1px 2px rgba(15,23,42,.3)' }} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
