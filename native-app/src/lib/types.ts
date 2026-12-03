// Shape of GET /api/app/home (see src/app/api/app/home/route.ts on the website).
export interface Author { id: string; name: string; slug: string; city: string | null; photo: string | null }

export type FeedItem =
  | {
      type: 'case'; id: string; href: string; title: string; summary: string
      specialty: string | null; specialtyLabel: string | null; specialtyColor: string; specialtyBg: string
      author: Author; createdAt: string; replies: number; likes: number; photos: string[]; hasFollowup: boolean
      inReview: boolean; firstCase: boolean; pinned: boolean
    }
  | {
      type: 'post'; id: string; kind: 'question' | 'update'; body: string
      author: Author; createdAt: string; replyCount: number
      replies: Array<{ id: string; body: string; author: Author; createdAt: string }>
    }

export interface HomeData {
  me: {
    id: string; name: string; slug: string; photo: string | null; qualifications: string | null
    cityName: string | null; headline: string; founding: boolean; verified: boolean; skills: string[]
    cases: number; followers: number; following: number; helpful: number; setup: number; liveCases: number
  }
  followingIds: string[]
  feed: FeedItem[]
  suggestions: Array<{ slug: string; name: string; photo: string | null; line: string }>
  clinic: {
    cityName: string | null; domain: string | null
    today: number; requests: number; unpaid: number
    live: boolean; reviews: number; googleButton: boolean; profileViews: number
  }
  today: {
    date: string; total: number; done: number; unpaidAmount: number
    next: { id: string; patientName: string; time: string | null; treatment: string | null; status: string } | null
  }
}
