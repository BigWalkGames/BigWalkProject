# Bigram history for the results screen

**Applied:** 2026-12-02 01:28 PST (2026-12-02 09:28 UTC) to `BigWalkProject`
**Migration:** `20261202092826_get_my_bigram_history`
**Card:** [P50 word-engine — Tune WordEngine from play data](https://trello.com/c/9RR93lfF/80-p50-word-engine-tune-wordengine-from-play-data)
**For:** Ramon, as the owner of the bigram trend queries. Please check it fits alongside `get_bigram_accuracy_by_match`.

## Why

The Time Attack results screen now charts how the player's missed and improved bigrams went over their last 10 matches. The client can't read `users.match_bigram_statistics` directly, and the trend functions from `20261201003740_bigram_accuracy_trends` are service-role only because they read every player's data.

## What changes

One read-only function, `security definer` with `search_path = ''`. Only `authenticated` can execute it (revoked from `public` and `anon`). Guests are signed in anonymously, so they have the `authenticated` role and can call it too.

**`public.get_my_bigram_history(p_bigrams text[], p_matches integer = 10)`**
- Reads only the caller's rows (`auth.uid()`); raises `42501 not signed in` without a user.
- One row per match and requested bigram, oldest first: `match_time`, `bigram`, `hits`, `misses`.
- Covers the caller's latest `p_matches` Time Attack matches (clamped to 1–50). A bigram that didn't come up in a match gets a row with 0 hits and 0 misses, so every match shows.
- Uses at most the first 20 bigrams of `p_bigrams`; duplicates are ignored.
- No new index: the primary keys of `users.matches` and `users.match_bigram_statistics` serve the reads.

## Verified

**Before applying**, the same SQL was created in `pg_temp` (session only) against live data:

| Check | Result |
|---|---|
| 4 bigrams × 10 matches | 40 rows, 10 distinct matches |
| Bigram the player never typed (`zz`) | Every row 0 hits, 0 misses |
| `th` totals vs a direct read of the table | Match |
| Order | Oldest match first |
| Match cap on the busiest account (47 matches) | 10 returned |

**After applying:**

| Check | Result |
|---|---|
| Security definer, `search_path=""` | Pass |
| Execute privilege (`has_function_privilege`) | `anon` no, `authenticated` yes, `service_role` yes |
| Call without a signed-in user | `42501 not signed in` |
| Supabase security advisor | One new entry, the expected "authenticated can execute security definer function" for this function; every other category unchanged |

**Not verified:** a call over the REST API with a real player token. The results screen is the first real caller.

## Roll back

```sql
drop function public.get_my_bigram_history(text[], integer);
```

## SQL

```sql
create or replace function public.get_my_bigram_history(p_bigrams text[], p_matches integer default 10)
returns table (match_time timestamptz, bigram text, hits integer, misses integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  return query
    with recent as (
      select m.match_time from users.matches m
      where m.account_id = auth.uid()
      order by m.match_time desc
      limit least(greatest(coalesce(p_matches, 10), 1), 50)
    ),
    wanted as (select distinct w.bigram from unnest(p_bigrams[1:20]) as w(bigram))
    select r.match_time, w.bigram::text, coalesce(b.hits, 0), coalesce(b.misses, 0)
    from recent r cross join wanted w
    left join users.match_bigram_statistics b
      on b.account_id = auth.uid() and b.match_time = r.match_time and b.bigram = w.bigram
    order by r.match_time, w.bigram;
end;
$$;

revoke execute on function public.get_my_bigram_history(text[], integer) from public, anon;
grant execute on function public.get_my_bigram_history(text[], integer) to authenticated;
```
