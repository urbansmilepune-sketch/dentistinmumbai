-- Home feed: "Digital Dentistry" topic (4 Dec 2026, Ashish). Replaces Lab
-- Work in the app's tabs and topic picker; old 'lab' posts stay valid.
-- Run by hand in the Supabase SQL editor. Safe to run more than once.
-- Until it runs, a Digital Dentistry post still goes out, without its topic.
alter table public.network_posts drop constraint if exists network_posts_topic_check;
alter table public.network_posts add constraint network_posts_topic_check
  check (topic is null or topic in ('case', 'lab', 'digital', 'product', 'practice', 'job', 'other'));
