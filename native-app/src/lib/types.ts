import type { Job } from './jobs'
// Shape of GET /api/app/home (see src/app/api/app/home/route.ts on the website).
export interface Author { id: string; name: string; slug: string; city: string | null; photo: string | null }

export type FeedItem =
  | {
      type: 'case'; id: string; href: string; title: string; summary: string
      specialty: string | null; specialtyLabel: string | null; specialtyColor: string; specialtyBg: string
      author: Author; createdAt: string; replies: number; likes: number; photos: string[]; hasFollowup: boolean
      inReview: boolean; firstCase: boolean; pinned: boolean
      /** Has a YouTube / Instagram video link (9 Dec 2026). Older website builds don't send it. */
      hasVideo?: boolean
      /** The viewer already liked / saved it; mine = the viewer posted it. */
      liked?: boolean; saved?: boolean; mine?: boolean
    }
  | {
      type: 'post'; id: string; kind: 'question' | 'update'; body: string
      author: Author; createdAt: string; replyCount: number
      replies: Array<{ id: string; body: string; author: Author; createdAt: string }>
      /** "Which product do you use for ...?" questions (older builds don't send it). */
      productCategoryLabel?: string | null
      /** App Home v2 (3 Dec 2026). Missing from older website builds. */
      topic?: string | null; topicLabel?: string | null; photos?: string[]
      poll?: string[] | null; pollCounts?: number[] | null; myVote?: number | null
      likes?: number; liked?: boolean; mine?: boolean
    }
  | {
      /** A colleague recommends a course, event, consultant or product. */
      type: 'rec'; id: string; author: Author; createdAt: string
      itemKind: 'course' | 'event' | 'consultant' | 'product'; itemTitle: string; itemSub: string; itemHref: string
      reason: string; detail: string
    }

export interface HomeData {
  /** Set when a clinic team member (not the dentist) is signed in. */
  staff?: { role: 'owner' | 'associate_dentist' | 'reception'; name: string } | null
  me: {
    id: string; name: string; slug: string; photo: string | null; qualifications: string | null
    cityName: string | null; headline: string; founding: boolean; verified: boolean; skills: string[]
    cases: number; followers: number; following: number; helpful: number; setup: number; liveCases: number
    citySlug?: string | null
    /** Dental student (3 Dec 2026): no Clinic tab, Switch to Practising on Me. */
    student?: boolean
    /** Student whose graduation year has passed. */
    graduated?: boolean
    /** Registered dentist with no clinic yet (3 Dec 2026): no Clinic tab, Add Your Clinic on Me. */
    noClinic?: boolean
    /** Open to Work (3 Dec 2026). */
    openToWork?: { open: boolean; roles: string[]; place: string }
    /** Profile score by dentist type (9 Dec 2026). Older website builds don't send it. */
    profile?: { kind: 'clinic' | 'no_clinic' | 'student'; kindLabel: string; pct: number; items: { key: string; label: string; done: boolean }[] }
    /** No Clinic Yet: the city site they show on as a consultant. */
    consultantCity?: { name: string; domain: string } | null
  }
  followingIds: string[]
  /** Events and courses for Home (App Home v2). */
  events?: HomeEvent[]
  /** Unseen alerts for the bell (older website builds don't send it). */
  alertsUnseen?: number
  /** Private dentist messages are switched on (MESSAGES_ENABLED) for this dentist. */
  messagesOn?: boolean
  messagesUnread?: number
  /** dentistIN Contests are switched on (CONTESTS_ENABLED): Contests replaces Grow in the bar. */
  contestsOn?: boolean
  /** Dentist jobs board is on (JOBS_ENABLED): Jobs in the bottom bar (10 Dec 2026). */
  jobsOn?: boolean
  /** Jobs card on Home: newest open jobs near the dentist (or anywhere), total open, new in 2 days. */
  jobs?: { top: Job[]; total: number; newCount: number; nearby: boolean } | null
  /** Daily MDS Question card on Home (12 Dec 2026): null when off or not shown to this person. */
  mds?: { subjectLabel: string | null; answered: boolean; right: boolean; streak: number; done?: number; total?: number; weeklyOpen?: boolean } | null
  feed: FeedItem[]
  suggestions: Array<{ slug: string; name: string; photo: string | null; line: string }>
  clinic: {
    cityName: string | null; domain: string | null
    today: number; requests: number; unpaid: number
    live: boolean; reviews: number; googleButton: boolean; profileViews: number
  }
  today: {
    date: string; total: number; done: number; unpaidAmount: number
    next: { id: string; patientId?: string | null; patientName: string; time: string | null; treatment: string | null; status: string } | null
  }
}

export interface HomeEvent {
  id: string; title: string; date: string; endDate: string | null; kindLabel: string; isCourse: boolean
  place: string; fee: string | null; featured: boolean; href: string
  interested: boolean; interestedCount: number; followingGoing: string[]
}

// GET /api/app/dentists
export interface DentistListItem {
  id: string; slug: string; name: string; photo: string | null; verified: boolean
  line: string; sub: string; following: boolean
}
export interface DentistsResponse {
  city: string | null; cityName: string | null; total: number; active: number; following?: number
  sections: Array<{ key: string; title: string; items: DentistListItem[] }>
}

// Tag Colleagues (9 Dec 2026): a tagged dentist. status 'pending' only on my own tag.
export interface TagPerson { tagId: string; id: string; name: string; slug: string; status: 'live' | 'pending'; hidden: boolean }

// GET /api/app/posts/[id]
export interface PostPerson { id: string; name: string; slug: string; city: string | null; photo: string | null; verified: boolean }
export interface PostDetail {
  id: string; kind: 'question' | 'update'; body: string; createdAt: string
  topic: string | null; topicLabel: string | null; productCategoryLabel: string | null
  photos: string[]; poll: string[] | null; pollCounts: number[] | null; myVote: number | null
  likes: number; liked: boolean; mine: boolean; author: PostPerson
  replies: Array<{ id: string; body: string; createdAt: string; author: PostPerson; mine: boolean; product: { name: string; brand: string | null } | null; thankedByMe?: boolean; edited?: boolean; mentions?: TagPerson[] }>
  /** Tagged colleagues, and my own tag if I am one of them. */
  tags?: TagPerson[]; myTag?: TagPerson | null
}

// GET /api/app/cases/[id]
export interface CaseComment {
  id: string; parentId: string | null; body: string; kind: string; createdAt: string
  mine: boolean; byAuthor: boolean; helpful: number; markedByMe: boolean; markedByAuthor: boolean
  /** Say Thanks (7 Dec 2026): I already thanked this reply. */
  thankedByMe?: boolean
  /** Changed by its author after posting (7 Dec 2026). */
  edited?: boolean
  /** @mentioned colleagues (9 Dec 2026). */
  mentions?: TagPerson[]
  author: { id: string; name: string; slug: string; photo: string | null; verified: boolean; line: string }
}
export interface CasePhoto { id: string; url: string; kind: string; caption: string | null; monthsAfter: number | null }
export interface CaseDetail {
  hidden?: false
  id: string; slug: string; shareUrl: string; cardUrl?: string; status: string; sentBack: boolean; rejectedReason?: string | null
  title: string; question: string | null
  specialty: string; specialtyLabel: string | null; specialtyColor: string; specialtyBg: string
  complexity: number; createdAt: string
  author: { id: string; name: string; slug: string; photo: string | null; clinic: string | null; city: string | null; verified: boolean; student?: boolean }
  /** Students' cases: the faculty member who guided the treatment. */
  guidedBy?: string | null; guideDepartment?: string | null
  isAuthor: boolean; following: boolean; liked: boolean; saved: boolean; likes: number
  canComment: boolean; discussionOn: boolean
  sections: Array<{ label: string; body: string }>
  facts: string[]; materials: string[]
  photos: CasePhoto[]; comments: CaseComment[]
  /** Tag Colleagues (9 Dec 2026): tagged colleagues, and my own tag if I am one of them. */
  tags?: TagPerson[]; myTag?: TagPerson | null
  /** Video link (9 Dec 2026). Older website builds don't send it. */
  video?: { provider: 'youtube' | 'instagram'; id: string; url: string; embedUrl: string; thumb: string | null; label: string } | null
}
export type CaseResponse = CaseDetail | { hidden: true; authorName: string }

// GET /api/network-alerts
export interface AlertItem {
  key: string; kind: 'follow' | 'case_like' | 'case_comment' | 'post_reply' | 'helpful' | 'opinion_request' | 'recommended' | 'contest_ask'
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

// Private dentist-to-dentist messages (/api/messages, 3 Dec 2026).
export interface DmPerson { id: string; name: string; slug: string; photo: string | null; line: string; verified: boolean; onNetwork: boolean }
export interface DmChat {
  id: string; other: DmPerson; status: string; requestSide: 'incoming' | 'outgoing' | null
  preview: string; lastAt: string | null; lastFromMe: boolean; unread: boolean; muted: boolean
}
export interface DmMessage {
  id: string; mine: boolean; body: string; at: string; case: { title: string; href: string; photo: string | null } | null
  /** Edit and delete (7 Dec 2026): changed after sending, or deleted for both people. */
  edited?: boolean; deleted?: boolean
}
export interface DmThread {
  id: string | null; other: DmPerson; status: 'request' | 'accepted' | 'ignored' | 'new'
  requestSide: 'incoming' | 'outgoing' | null; messages: DmMessage[]; otherReadAt: string | null; muted: boolean
  blockedReason: string | null; invite: { needed: boolean; left: number } | null
  /** The job this chat started from (a job application), pinned on top. */
  job?: { title: string; clinic: string; pay: string; href: string; open: boolean } | null
}
