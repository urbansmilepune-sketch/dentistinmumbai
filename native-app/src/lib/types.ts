// Shape of GET /api/app/home (see src/app/api/app/home/route.ts on the website).
export interface Author { id: string; name: string; slug: string; city: string | null; photo: string | null }

export type FeedItem =
  | {
      type: 'case'; id: string; href: string; title: string; summary: string
      specialty: string | null; specialtyLabel: string | null; specialtyColor: string; specialtyBg: string
      author: Author; createdAt: string; replies: number; likes: number; photos: string[]; hasFollowup: boolean
      inReview: boolean; firstCase: boolean; pinned: boolean
      /** The viewer already liked / saved it; mine = the viewer posted it. */
      liked?: boolean; saved?: boolean; mine?: boolean
    }
  | {
      type: 'post'; id: string; kind: 'question' | 'update'; body: string
      author: Author; createdAt: string; replyCount: number
      replies: Array<{ id: string; body: string; author: Author; createdAt: string }>
    }

export interface HomeData {
  /** Set when a clinic team member (not the dentist) is signed in. */
  staff?: { role: 'owner' | 'associate_dentist' | 'reception'; name: string } | null
  me: {
    id: string; name: string; slug: string; photo: string | null; qualifications: string | null
    cityName: string | null; headline: string; founding: boolean; verified: boolean; skills: string[]
    cases: number; followers: number; following: number; helpful: number; setup: number; liveCases: number
  }
  followingIds: string[]
  /** Unseen alerts for the bell (older website builds don't send it). */
  alertsUnseen?: number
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

// GET /api/app/cases/[id]
export interface CaseComment {
  id: string; parentId: string | null; body: string; kind: string; createdAt: string
  mine: boolean; byAuthor: boolean; helpful: number; markedByMe: boolean; markedByAuthor: boolean
  author: { id: string; name: string; slug: string; photo: string | null; verified: boolean; line: string }
}
export interface CasePhoto { id: string; url: string; kind: string; caption: string | null; monthsAfter: number | null }
export interface CaseDetail {
  hidden?: false
  id: string; slug: string; shareUrl: string; status: string; sentBack: boolean; rejectedReason?: string | null
  title: string; question: string | null
  specialty: string; specialtyLabel: string | null; specialtyColor: string; specialtyBg: string
  complexity: number; createdAt: string
  author: { id: string; name: string; slug: string; photo: string | null; clinic: string | null; city: string | null; verified: boolean }
  isAuthor: boolean; following: boolean; liked: boolean; saved: boolean; likes: number
  canComment: boolean; discussionOn: boolean
  sections: Array<{ label: string; body: string }>
  facts: string[]; materials: string[]
  photos: CasePhoto[]; comments: CaseComment[]
}
export type CaseResponse = CaseDetail | { hidden: true; authorName: string }

// GET /api/network-alerts
export interface AlertItem {
  key: string; kind: 'follow' | 'case_like' | 'case_comment' | 'post_reply' | 'helpful' | 'opinion_request'
  actors: Array<{ id: string; name: string; slug: string; photo: string | null }>
  count: number; text: string; snippet: string | null; href: string; at: string; unseen: boolean
}

// GET /api/app/ask/[id]
export interface AskAnswer {
  id: string; question: string; status: 'answered' | 'no_evidence'; mine: boolean; createdAt: string; shareUrl: string
  answer: {
    short: string; caveat: string
    points: Array<{ text: string; refs: number[] }>
    sources: Array<{ n: number; title: string; journal: string; year: string; url: string }>
    cases: Array<{ id: string; title: string; replies: number }>
  }
}
