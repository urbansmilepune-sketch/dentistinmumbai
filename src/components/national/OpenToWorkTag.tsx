// The green "Open to Work" tag next to a dentist's name (3 Dec 2026).
import { OPEN_TO_WORK_TAG_STYLE } from '@/lib/student'

export default function OpenToWorkTag({ style }: { style?: React.CSSProperties }) {
  return <span style={{ ...OPEN_TO_WORK_TAG_STYLE, ...style }}>Open to Work</span>
}
