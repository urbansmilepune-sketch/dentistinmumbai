import { c, tileColours } from './styles'

export default function CommunityTile({ name, initials, size = 48 }: { name: string; initials: string; size?: number }) {
  const [bg, fg] = tileColours(name)
  return <span aria-hidden="true" style={c.tile(size, bg, fg)}>{initials}</span>
}
