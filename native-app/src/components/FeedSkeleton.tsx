import { View } from 'react-native'
import { Card, Skeleton } from './ui'

export function FeedSkeleton({ count = 2 }: { count?: number }) {
  return (
    <View style={{ gap: 12 }}>
      {Array.from({ length: count }, (_, i) => (
        <Card key={i}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <Skeleton style={{ width: 40, height: 40, borderRadius: 20 }} />
            <View style={{ flex: 1, gap: 6 }}>
              <Skeleton style={{ height: 12, width: '55%' }} />
              <Skeleton style={{ height: 10, width: '35%' }} />
            </View>
          </View>
          <Skeleton style={{ height: 12, marginTop: 14 }} />
          <Skeleton style={{ height: 12, width: '80%', marginTop: 8 }} />
          <Skeleton style={{ height: 150, marginTop: 12, borderRadius: 12 }} />
        </Card>
      ))}
    </View>
  )
}
