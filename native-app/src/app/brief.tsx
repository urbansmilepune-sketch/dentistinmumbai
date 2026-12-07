// Your 2-Minute Brief (7 Dec 2026, same as dentistinindia.in/brief): one
// case, one tip from a colleague and one question, then done for the day.
import { Screen, useLoad } from '../components/Screen'
import { BriefCard, type Brief } from '../components/BriefCard'

export default function BriefScreen() {
  const load = useLoad<Brief>('/api/app/brief')
  return <Screen title="Your 2-Minute Brief" load={load}>{() => <BriefCard brief={load.data!} full />}</Screen>
}
