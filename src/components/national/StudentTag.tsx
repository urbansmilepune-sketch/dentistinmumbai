// The blue "Student" tag shown next to a dental student's name everywhere
// on dentistinindia.in (profile, cases, comments, directory).
import { STUDENT_TAG_STYLE } from '@/lib/student'

export default function StudentTag({ style }: { style?: React.CSSProperties }) {
  return <span style={{ ...STUDENT_TAG_STYLE, ...style }}>Student</span>
}
