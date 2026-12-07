# Bigram accuracy trends

**Applied:** 2026-11-30 16:37 PST (2026-12-01 00:37 UTC) to `BigWalkProject`
**Migration:** `20261201003740_bigram_accuracy_trends`
**Card:** [P50 word-engine — Tune WordEngine from play data](https://trello.com/c/9RR93lfF/80-p50-word-engine-tune-wordengine-from-play-data)
**For:** Ramon (card task: "Query of per-bigram accuracy change across matches"). Please check that this covers what you planned, or point me at your version.

## Why

P50's tuning task needs to see how each player's accuracy on each bigram changes from match to match. The data was already stored, but nothing returned it as a trend:

- `users.match_bigram_statistics` holds hits and misses per player, Time Attack match and bigram, written by `save_match_details` after every match.
- `get_match_improvements` reads it, but only for the signed-in player, compares one match against the previous 10, and returns at most 5 gains. It can't show trends across players.

## What changes

Two read-only functions. Both are `security definer` with `search_path = ''`, and only `service_role` can execute them (revoked from `public`, `anon` and `authenticated`), because they read every player's data. Call them from the SQL editor or a script using the service key. They are not for the client.

**`public.get_bigram_accuracy_by_match(p_from, p_to, p_min_attempts = 1)`**
- One row per player, bigram and match, oldest first: `account_id`, `bigram`, `match_number`, `match_time`, `hits`, `misses`, `accuracy` (0–1, 3 decimals).
- `match_number` counts the player's matches from 1 within the `p_from` / `p_to` window, including matches where the bigram didn't come up, so gaps show.
- Rows with fewer than `p_min_attempts` attempts on the bigram are left out.

**`public.get_bigram_accuracy_trends(p_from, p_to, p_min_attempts = 3, p_min_matches = 3)`**
- One row per player and bigram: `matches`, `attempts`, `first_accuracy`, `last_accuracy`, `overall_accuracy`, and `change_per_match` (least-squares slope of accuracy against `match_number`; 0.01 means about +1 point per match).
- Built on `get_bigram_accuracy_by_match`. Only matches with `p_min_attempts`+ attempts count, and only bigrams seen in `p_min_matches`+ of them (at least 2, so a slope exists).

**Limits**
- Time Attack only: multiplayer doesn't save bigram stats, and only Time Attack writes `users.matches`.
- Accuracy only: the table has no timing, so these can't show whether speed-based targeting works.
- No new index: the primary key `(account_id, match_time, bigram)` already serves these reads.

## Example

```sql
-- Bigrams a player is improving on fastest, over the last 30 days
select bigram, matches, first_accuracy, last_accuracy, change_per_match
from public.get_bigram_accuracy_trends(now() - interval '30 days', now(), 5, 4)
where account_id = '<player uuid>'
order by change_per_match desc;
```

## Verified

**Before applying**, the same SQL was created in `pg_temp` (session only) against live data:

| Check | Result |
|---|---|
| `by_match` rows vs raw table rows | 18,573 / 18,573 (63 players), none lost in the join |
| `p_from` / `p_to` (last 7 days) and `p_min_attempts = 5` | Same counts as the same filters on the raw table (1,961 and 1,265) |
| `match_number` never exceeds the player's match count | Pass |
| Every `accuracy` between 0 and 1 | Pass |
| `trends` with defaults | 380 rows: 24 players, 95 bigrams |
| `first` / `last` / `overall_accuracy` vs an independent calculation | Match on every row |
| Slopes | 108 falling, 107 flat, 165 rising; none null |

**After applying:**

| Check | Result |
|---|---|
| Both functions: security definer, `search_path=""` | Pass |
| Execute privilege (`has_function_privilege`) | `anon` no, `authenticated` no, `service_role` yes |
| Row counts | Same as before applying (18,573; 380) |
| Supabase security advisor | No new findings; every category has the same count as before applying |

**Not verified:** calling the functions over the REST API with the service key, or with an `anon` / `authenticated` token (the denials above come from the privilege check, not a real request).

**Data note:** only 1,265 of the 18,573 rows have 5+ attempts. Most bigrams come up only a few times per match, so single-match accuracy is noisy. Raise `p_min_attempts` / `p_min_matches` for steadier trends.

## Roll back

```sql
drop function public.get_bigram_accuracy_trends(timestamptz, timestamptz, integer, integer);
drop function public.get_bigram_accuracy_by_match(timestamptz, timestamptz, integer);
```

## SQL

```sql
create or replace function public.get_bigram_accuracy_by_match(
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_min_attempts integer default 1
)
returns table (
  account_id uuid,
  bigram text,
  match_number bigint,
  match_time timestamptz,
  hits integer,
  misses integer,
  accuracy numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  with numbered as (
    select m.account_id, m.match_time,
           row_number() over (partition by m.account_id order by m.match_time) as match_number
    from users.matches m
    where (p_from is null or m.match_time >= p_from)
      and (p_to is null or m.match_time < p_to)
  )
  select b.account_id, b.bigram::text, n.match_number, b.match_time, b.hits, b.misses,
         round(b.hits::numeric / (b.hits + b.misses), 3)
  from users.match_bigram_statistics b
  join numbered n on n.account_id = b.account_id and n.match_time = b.match_time
  where b.hits + b.misses >= greatest(p_min_attempts, 1)
  order by b.account_id, b.bigram, b.match_time;
$$;

revoke execute on function public.get_bigram_accuracy_by_match(timestamptz, timestamptz, integer)
  from public, anon, authenticated;
grant execute on function public.get_bigram_accuracy_by_match(timestamptz, timestamptz, integer)
  to service_role;


-- Function: Bigram accuracy trends
-- get_bigram_accuracy_trends(p_from timestamptz, p_to timestamptz, p_min_attempts integer, p_min_matches integer)
--
-- One row per player and bigram: how the player's accuracy on that bigram moved across
-- their matches. Built from get_bigram_accuracy_by_match, so only matches with at least
-- p_min_attempts attempts count, and only bigrams seen in at least p_min_matches of them.
--   first_accuracy / last_accuracy  accuracy in the first and last of those matches
--   overall_accuracy                all hits / all attempts across them
--   change_per_match                least-squares slope of accuracy against match_number:
--                                   0.01 means accuracy rises about 1 point per match played
create or replace function public.get_bigram_accuracy_trends(
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_min_attempts integer default 3,
  p_min_matches integer default 3
)
returns table (
  account_id uuid,
  bigram text,
  matches bigint,
  attempts bigint,
  first_accuracy numeric,
  last_accuracy numeric,
  overall_accuracy numeric,
  change_per_match numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.account_id,
         t.bigram,
         count(*),
         sum(t.hits + t.misses),
         (array_agg(t.accuracy order by t.match_number))[1],
         (array_agg(t.accuracy order by t.match_number desc))[1],
         round(sum(t.hits)::numeric / sum(t.hits + t.misses), 3),
         round(regr_slope(t.accuracy, t.match_number)::numeric, 4)
  from public.get_bigram_accuracy_by_match(p_from, p_to, p_min_attempts) t
  group by t.account_id, t.bigram
  having count(*) >= greatest(p_min_matches, 2)
  order by t.account_id, t.bigram;
$$;

revoke execute on function public.get_bigram_accuracy_trends(timestamptz, timestamptz, integer, integer)
  from public, anon, authenticated;
grant execute on function public.get_bigram_accuracy_trends(timestamptz, timestamptz, integer, integer)
  to service_role;
```
