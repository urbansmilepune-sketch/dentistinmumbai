// Toggle squash (23 Dec 2026): the track + knob of an on/off switch. While
// the switch is pressed the knob stretches under the finger, then springs
// across on release. Put data-sq on the element that is pressed (the
// role="switch" button); the stretch rules live in globals.css and stop
// under Reduce Motion.

interface Props {
  on: boolean
  width: number
  height: number
  /** Knob size; the gap around it is (height - knob) / 2. */
  knob: number
  color: string
  offColor?: string
}

export default function SwitchKnob({ on, width, height, knob, color, offColor = '#CBD5E1' }: Props) {
  const gap = (height - knob) / 2
  const left = on ? width - knob - gap : gap
  return (
    <span data-sq-track aria-hidden="true" style={{ position: 'relative', display: 'block', flex: 'none', width, height, borderRadius: 999, background: on ? color : offColor, transition: 'background-color .2s' }}>
      <span data-sq-knob data-on={on ? 'true' : 'false'}
        style={{ '--l': `${left}px`, '--t': `${knob}px`, position: 'absolute', top: gap, height: knob, borderRadius: 999, background: '#fff', boxShadow: '0 1px 3px rgba(15,23,42,.3)', transition: 'left .28s cubic-bezier(.3,1.4,.5,1), width .16s ease' } as React.CSSProperties} />
    </span>
  )
}
