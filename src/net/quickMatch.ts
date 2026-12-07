import { Client } from '@colyseus/sdk';
import { getSupabase } from '../lib/supabase';
import { isEmoteId, type EmoteId } from '../features/versus/emotes';
import type { PlayerProfile } from '../features/versus/groupRace';
import { getPlayerColor } from '../features/profile/playerColor';
import { getPlayerPattern } from '../features/profile/playerPattern';
import { getProfilePicture } from '../features/profile/profilePicture';
import { MAX_BAND, WIDEN_AFTER_MS, bandsAtDistance, fetchSkillWpm, skillBand } from './skill';

/**
 * Quick Match connection (P15, P16, P17, P18, P19, P21).
 *
 * One Quick Match at a time. The state lives here, outside React, so it survives
 * moving from the waiting screen to the Versus screen. Screens read it with the
 * `useQuickMatch` hook (see useQuickMatch.ts) and never talk to Colyseus directly.
 *
 * The events match the server (see QUICK_MATCH.md in the multiplayer folder).
 *
 * Custom Game (P26-P29) uses the same store: a private room friends join with a
 * code. It adds a "lobby" status before the countdown; everything after "match_found"
 * is the same as Quick Match. See DOCUMENT_CUSTOM_GAME.md in the multiplayer folder.
 *
 * Party is a public lobby for a group race with people you don't know (it also has a
 * "lobby" status), and a Custom Game host can allow more than two players. Both race
 * with a list of players instead of one opponent. See DOCUMENT_GROUP_LOBBY.md.
 */

// Where the multiplayer server is. For staging, set VITE_MULTIPLAYER_URL in .env
// (for example wss://the-staging-address). Local development uses the local server.
const SERVER_URL: string = import.meta.env.VITE_MULTIPLAYER_URL ?? 'ws://localhost:2567';

export type MatchFound = {
  players: string[];
  /** Name and picture per session id. An older server does not send it. */
  profiles?: Record<string, PlayerProfile>;
  words: string[];
  countdownSeconds: number;
  durationSeconds: number;
  /** P49 testing: how the word bank was built. Only sent by a server with WORD_BANK_DEBUG=true. */
  wordBank?: WordBankDebug;
};

/** A bigram and its target weight: how strongly it pulled words into the bank. */
export type BigramTarget = { bigram: string; weight: number };

/** How the server built a Quick Match word bank from both players' weak bigrams (P49). */
export type WordBankDebug = {
  /** "placeholder": the server had no word list, so nothing was targeted. */
  source: 'engine' | 'placeholder';
  /** Per session id. Only a player in "speed" mode adds bigrams; "no_data" means no stats were read. */
  players: Record<string, { mode: 'speed' | 'cold_start' | 'beginner' | 'no_data'; bigrams: BigramTarget[] }>;
  /** The players' mean weight per bigram: what the bank was built from. */
  averaged: BigramTarget[];
  /** Words picked by the averaged weights; the rest of the bank is common words. */
  targeted: string[];
};

/** wordResults: one letter per completed word, "g" no mistakes, "r" had a mistake. */
export type Progress = { typed: number; correct: number; wordResults?: string };

export type PlayerResult = { wpm: number; accuracy: number; correct: number; typed: number };

/** winner is a player's sessionId, or null for a draw. results is keyed by sessionId. */
export type MatchResult = {
  winner: string | null;
  results: Record<string, PlayerResult>;
  /** Session ids, best first. An older server does not send it. */
  ranking?: string[];
  /** How long the race really lasted. Shorter than the full time when someone finished the text. */
  durationSeconds?: number;
};

export type QuickMatchStatus = 'idle' | 'searching' | 'lobby' | 'countdown' | 'racing' | 'finished';

/** quick = random opponent, custom = a private room joined with a code, party = a public group lobby. */
export type MatchMode = 'quick' | 'custom' | 'party';

/** Why the player is being sent back to the Main Menu. */
export type EndReason =
  | 'no_opponent'
  | 'opponent_left'
  | 'room_closed'
  | 'kicked'
  | 'connection_lost'
  | 'connect_failed';

/** Why a room code could not be used. Shown on the Join Room screen. */
export type JoinError = 'invalid' | 'full' | 'expired' | 'rate_limited' | 'connect_failed';

/**
 * One line in the match chat: an emote (`id`) or a typed message (`text`, already censored
 * by the server). `from` is the sender's session id; `n` is a running number.
 */
export type Emote = { n: number; from: string } & ({ id: EmoteId; text?: undefined } | { text: string; id?: undefined });

/** Keep the chat short: only the newest ones are kept. */
const MAX_EMOTES = 30;
/** The server drops emotes sent faster than this per player, so don't bother sending them. */
const EMOTE_COOLDOWN_MS = 500;
/** Typed chat: the server's limits (CHAT_COOLDOWN_MS, CHAT_MAX_LENGTH). Matching them here just saves a send. */
const CHAT_COOLDOWN_MS = 1000;
export const CHAT_MAX_LENGTH = 80;

export type LobbyPlayer = { id: string; ready: boolean; name?: string; picture?: string | null; color?: string | null; pattern?: string | null; accent?: string | null };
export type Lobby = {
  /** The room code. Null in a Party (no code). */
  code: string | null;
  kind?: 'custom' | 'party';
  /** Session id of the host (Custom Game). Null in a Party. */
  host?: string | null;
  /** Most players the room takes. */
  maxPlayers?: number;
  /** Custom Game: a match has already been played in this room. A rematch starts only when everyone is ready. */
  rematch?: boolean;
  /** Party: how few players it needs before it schedules the race. */
  minPlayers?: number;
  /** Party: seconds until the race starts, as of `receivedAt`. Null while not enough players. */
  startsInSeconds?: number | null;
  /** Local clock time (ms) when this lobby arrived, to count `startsInSeconds` down. */
  receivedAt?: number;
  players: LobbyPlayer[];
};

export type QuickMatchState = {
  status: QuickMatchStatus;
  mode: MatchMode;
  /** Custom Game only: the room code and who is in the room. */
  lobby: Lobby | null;
  sessionId: string | null;
  match: MatchFound | null;
  countdown: number | null;
  /** Local clock time (ms) when "go" arrived. Only used for the on-screen timer. */
  raceStartedAt: number | null;
  /** The latest progress message from another player. In a 1v1 that is the opponent. */
  opponent: Progress;
  /** Progress of every other player, by session id (races with more than two players). */
  others: Record<string, Progress>;
  /** Players who left during the countdown or race (races with more than two players). */
  leftIds: string[];
  /** Name and picture of everyone in the room, by session id. */
  profiles: Record<string, PlayerProfile>;
  result: MatchResult | null;
  endReason: EndReason | null;
  /** Goes up with every match, so the Versus screen starts a fresh race for a rematch. */
  matchNumber: number;
  /** Custom Game: the room closed while the results were showing (the friend left). */
  roomEnded: boolean;
  /** The match chat: emotes and typed messages from both players, oldest first. Cleared for every new match. */
  emotes: Emote[];
  /** The server said it understands typed chat. An older server does not, and would disconnect us if we sent it. */
  textChat: boolean;
  /** The server accepts `color` (an older one disconnects a client that sends it). */
  playerColors: boolean;
};

const initialState: QuickMatchState = {
  status: 'idle',
  mode: 'quick',
  lobby: null,
  sessionId: null,
  match: null,
  countdown: null,
  raceStartedAt: null,
  opponent: { typed: 0, correct: 0 },
  others: {},
  leftIds: [],
  profiles: {},
  result: null,
  endReason: null,
  matchNumber: 0,
  roomEnded: false,
  emotes: [],
  textChat: false,
  playerColors: false,
};

type ClientRoom = Awaited<ReturnType<Client['joinOrCreate']>>;

let state: QuickMatchState = initialState;
const listeners = new Set<() => void>();
let room: ClientRoom | null = null;
let leaving = false; // true when WE closed the connection on purpose
let searchId = 0; // lets a stale search notice it was cancelled
let emoteCount = 0; // numbers the emotes so the chat can tell them apart
let lastEmoteSentAt = 0;
let lastChatSentAt = 0;

function setState(patch: Partial<QuickMatchState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getState() {
  return state;
}

function closeRoom() {
  if (!room) return;
  const closing = room;
  room = null;
  leaving = true;
  void Promise.resolve(closing.leave()).catch(() => {});
}

/**
 * The match is over for a bad reason. The screens send the player to the Main Menu.
 * Exception: a Custom Game friend leaving while the results are showing. The player keeps
 * reading the results, and the screen says the room is closed.
 */
function endMatch(reason: EndReason) {
  closeRoom();
  if (state.mode !== 'quick' && state.status === 'finished' && reason !== 'connect_failed') {
    setState({ roomEnded: true });
    return;
  }
  setState({ endReason: reason });
}

/** Leave any match and go back to a clean slate. */
export function reset() {
  searchId += 1;
  closeRoom();
  setState(initialState);
}

/**
 * Join the Quick Match queue. Safe to call twice in a row (React dev mode does).
 *
 * Skill-based matchmaking (P47): the player's effective WPM (from `sbmm_wpm()`) gives a skill band.
 * The search starts in that band, and every WIDEN_AFTER_MS without an opponent it looks one band
 * further out: first for a player already waiting there, then by waiting in its own band again.
 * By the last step it accepts anyone. The server keeps the bands apart (see app.config.ts), and an
 * older server without bands simply pairs whoever is waiting.
 */
export async function startSearch() {
  if (state.status === 'finished') reset();
  if (state.status !== 'idle') return;

  const mine = ++searchId;
  setState({ ...initialState, status: 'searching' });

  const band = skillBand(await fetchSkillWpm());
  if (mine !== searchId) return;
  const options = { ...(await joinOptions()), band };
  if (mine !== searchId) return;
  const client = new Client(SERVER_URL);

  for (let distance = 0; mine === searchId; distance++) {
    let joined: ClientRoom | null = null;
    try {
      // Someone already waiting in a nearby band? Join them (this never creates a room).
      for (const nearby of distance === 0 ? [] : bandsAtDistance(band, distance)) {
        try {
          joined = await client.join('quick_match', { ...options, band: nearby });
          break;
        } catch {
          // Nobody is waiting in that band.
        }
      }
      // Otherwise wait in the player's own band (joins a waiting room there, or opens one).
      joined ??= await client.joinOrCreate('quick_match', options);
    } catch {
      if (mine === searchId) endMatch('connect_failed');
      return;
    }

    // The player may have left the screen while we were still connecting.
    if (mine !== searchId) {
      void Promise.resolve(joined.leave()).catch(() => {});
      return;
    }

    attach(joined);
    // Furthest out already: stay until an opponent comes, or the server says nobody did.
    if (distance >= MAX_BAND) return;
    if (await waitForOpponent(mine, WIDEN_AFTER_MS)) return;

    // Nobody yet: quietly leave this room and look one band further out.
    closeRoom();
  }
}

/** True when the search is over (an opponent was found, it failed, or it was cancelled); false after `ms` of nothing. */
async function waitForOpponent(mine: number, ms: number): Promise<boolean> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (mine !== searchId || state.status !== 'searching' || state.match || state.endReason) return true;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return mine !== searchId || state.status !== 'searching' || Boolean(state.match) || Boolean(state.endReason);
}

/**
 * The player's sign-in token. The server only checks it when it runs with
 * REQUIRE_AUTH=true; otherwise it is ignored. No session (or no Supabase) means
 * no token, and a server that wants one will say no.
 */
async function joinOptions(): Promise<{ token?: string; picture?: string; color?: string; pattern?: string; accent?: string; member?: boolean; name?: string }> {
  try {
    const { data } = await getSupabase().auth.getSession();
    const session = data.session;
    // The picture is saved in this browser, so the server is told which one to show. The name
    // is only used by a development server with sign-in off; a real server takes it from the token.
    const picture = getProfilePicture(session?.user?.id ?? 'local') ?? undefined;
    const color = getPlayerColor(session?.user?.id ?? 'local') ?? undefined;
    const look = getPlayerPattern(session?.user?.id ?? 'local');
    const username = session?.user?.user_metadata?.username;
    return {
      ...(session?.access_token ? { token: session.access_token } : {}),
      ...(picture ? { picture } : {}),
      ...(color ? { color } : {}),
      // A pattern is for members. The server checks the token, so this only says what the player chose.
      ...(look.pattern ? { pattern: look.pattern } : {}),
      ...(look.accent ? { accent: look.accent } : {}),
      ...(session?.user && !session.user.is_anonymous ? { member: true } : {}),
      ...(typeof username === 'string' ? { name: username } : {}),
    };
  } catch {
    return {};
  }
}

/**
 * Create a private Custom Game room. The code is in `state.lobby.code` once it is made.
 * `maxPlayers` is how many the host allows (the server keeps it between 2 and its limit);
 * the host can change it in the lobby with `setMaxPlayers`.
 */
export async function createRoom(maxPlayers = 2) {
  if (state.status === 'finished') reset();
  if (state.status !== 'idle') return;

  const mine = ++searchId;
  setState({ ...initialState, mode: 'custom', status: 'searching' });

  let created: ClientRoom;
  try {
    created = await new Client(SERVER_URL).create('custom_game', { ...(await joinOptions()), maxPlayers });
  } catch {
    if (mine === searchId) endMatch('connect_failed');
    return;
  }

  if (mine !== searchId) {
    void Promise.resolve(created.leave()).catch(() => {});
    return;
  }

  attach(created);
}

/** The server's address for plain web requests, for the same server as the game. */
function httpUrl() {
  return SERVER_URL.replace(/^ws/, 'http').replace(/\/+$/, '');
}

/**
 * Join a friend's room. Returns null once joined (the state is then "lobby"), or the
 * reason the code can't be used so the Join Room screen can show it and stay put.
 */
export async function joinRoom(input: string): Promise<JoinError | null> {
  const code = input.trim().toUpperCase();
  if (state.status === 'finished') reset();
  if (state.status !== 'idle') return 'connect_failed';

  // Ask first, so a wrong, closed or full code gets its own message.
  let status: string;
  try {
    const response = await fetch(`${httpUrl()}/api/room-code/status?code=${encodeURIComponent(code)}`);
    if (!response.ok) return 'connect_failed';
    status = ((await response.json()) as { status?: string }).status ?? '';
  } catch {
    return 'connect_failed';
  }
  if (status === 'invalid' || status === 'full' || status === 'expired' || status === 'rate_limited') {
    return status;
  }
  if (status !== 'open') return 'connect_failed';

  const mine = ++searchId;
  setState({ ...initialState, mode: 'custom', status: 'searching' });

  let joined: ClientRoom;
  try {
    joined = await new Client(SERVER_URL).joinById(code, await joinOptions());
  } catch {
    // Someone may have taken the last seat, or the room closed, since we asked.
    if (mine === searchId) setState({ ...initialState });
    return 'full';
  }

  if (mine !== searchId) {
    void Promise.resolve(joined.leave()).catch(() => {});
    return 'connect_failed';
  }

  attach(joined);
  return null;
}

/**
 * Party: join an open public group lobby, or make one. The race starts by itself once enough
 * players are in (the lobby says how long that will take).
 */
export async function joinParty() {
  if (state.status === 'finished') reset();
  if (state.status !== 'idle') return;

  const mine = ++searchId;
  setState({ ...initialState, mode: 'party', status: 'searching' });

  let joined: ClientRoom;
  try {
    joined = await new Client(SERVER_URL).joinOrCreate('party', await joinOptions());
  } catch {
    if (mine === searchId) endMatch('connect_failed');
    return;
  }

  if (mine !== searchId) {
    void Promise.resolve(joined.leave()).catch(() => {});
    return;
  }

  attach(joined);
}

/** Custom Game: say you are ready (or not). The match starts when everyone in the room is. */
export function setReady(ready: boolean) {
  room?.send('ready', { ready });
}

/** Custom Game, host only: start the match now, without waiting for everyone to be ready. */
export function startGame() {
  room?.send('start');
}

/** Custom Game, host only: change how many players the room takes. */
export function setMaxPlayers(maxPlayers: number) {
  room?.send('set_max', { maxPlayers });
}

/** True when this player is the host of the Custom Game room. */
export function isHost(s: Pick<QuickMatchState, 'lobby' | 'sessionId'> = state) {
  return Boolean(s.sessionId) && s.lobby?.host === s.sessionId;
}

function attach(joined: ClientRoom) {
  room = joined;
  leaving = false;
  setState({
    sessionId: joined.sessionId,
    textChat: false,
  playerColors: false,
    // A Custom Game room starts in its lobby, and its id is the room code.
    ...(state.mode === 'custom'
      ? { status: 'lobby' as const, lobby: { code: joined.roomId, players: [] } }
      : {}),
    // A Party is a public lobby: no code.
    ...(state.mode === 'party'
      ? { status: 'lobby' as const, lobby: { code: null, kind: 'party' as const, players: [] } }
      : {}),
  });

  // Every handler is registered right here, straight after joining, so no message
  // from the server can arrive before it has a listener.
  joined.onMessage('lobby', (lobby: Lobby) => {
    // Remember everyone's name and picture, so the chat and the race can use them.
    const profiles = { ...state.profiles };
    for (const player of lobby.players ?? []) {
      if (typeof player.name === 'string') profiles[player.id] = {
        name: player.name,
        picture: player.picture ?? null,
        color: player.color ?? null,
        pattern: player.pattern ?? null,
        accent: player.accent ?? null,
      };
    }
    setState({ lobby: { ...lobby, receivedAt: Date.now() }, profiles });
  });
  // A rematch sends a new match_found: start from a clean slate for the new race.
  joined.onMessage('match_found', (match: MatchFound) =>
    setState({
      match,
      profiles: { ...state.profiles, ...(match.profiles ?? {}) },
      result: null,
      opponent: { typed: 0, correct: 0 },
      others: {},
      leftIds: [],
      countdown: null,
      raceStartedAt: null,
      matchNumber: state.matchNumber + 1,
      emotes: [],
    }),
  );
  joined.onMessage('countdown', ({ seconds }: { seconds: number }) =>
    setState({ status: 'countdown', countdown: seconds }),
  );
  joined.onMessage('go', () =>
    setState({ status: 'racing', countdown: null, raceStartedAt: Date.now() }),
  );
  joined.onMessage('opponent_progress', (message: Progress & { from?: string }) => {
    const { from, ...opponent } = message;
    setState({ opponent, others: from ? { ...state.others, [from]: opponent } : state.others });
  });
  // A race with more than two players goes on when one leaves; that player is marked as gone.
  joined.onMessage('player_left', ({ id }: { id?: unknown }) => {
    if (typeof id === 'string' && !state.leftIds.includes(id)) setState({ leftIds: [...state.leftIds, id] });
  });
  joined.onMessage('match_result', (result: MatchResult) =>
    setState({ status: 'finished', result }),
  );
  // P43: an emote from either player (the server sends it to both, the sender too).
  joined.onMessage('emote', (message: { id?: unknown; from?: unknown }) => {
    if (!isEmoteId(message?.id) || typeof message.from !== 'string') return;
    const emote: Emote = { n: ++emoteCount, id: message.id, from: message.from };
    setState({ emotes: [...state.emotes, emote].slice(-MAX_EMOTES) });
  });
  // Typed chat: the server's text, already censored. Shown exactly as it arrives.
  joined.onMessage('chat', (message: { text?: unknown; from?: unknown }) => {
    if (typeof message?.text !== 'string' || typeof message.from !== 'string') return;
    const line: Emote = { n: ++emoteCount, text: message.text.slice(0, CHAT_MAX_LENGTH), from: message.from };
    setState({ emotes: [...state.emotes, line].slice(-MAX_EMOTES) });
  });
  // What this server can do. Only a server that says so gets typed chat.
  joined.onMessage('features', (features: { chat?: unknown; color?: unknown }) => {
    setState({ textChat: features?.chat === true, playerColors: features?.color === true });
  });
  joined.onMessage('opponent_left', () => endMatch('opponent_left'));
  joined.onMessage('no_opponent', () => endMatch('no_opponent'));
  joined.onMessage('room_closed', () => endMatch('room_closed'));
  // Removed from a group match for reporting an impossible typing speed.
  joined.onMessage('kicked', () => endMatch('kicked'));

  // The server also closes the room after results, after "no opponent", and after
  // "opponent left". Those are expected. Anything else is a lost connection (P18).
  joined.onLeave(() => {
    if (room !== joined) return;
    room = null;
    if (leaving) return;
    // On the results screen the room closing just ends the chat (and the rematch, in Custom Game).
    if (state.status === 'finished') setState({ roomEnded: true });
    else if (!state.result && !state.endReason) endMatch('connection_lost');
  });
}

/** Send the player's running totals since "go". Call at most about 10 times a second. */
/**
 * `errors` = letters still wrong right now (uncorrected), for the doc's Net WPM.
 * Servers that don't read it yet just ignore it.
 */
export function sendProgress(typed: number, correct: number, wordResults: string, errors: number) {
  room?.send('progress', { typed, correct, wordResults, errors });
}

/**
 * Can the player send an emote right now? In the Custom Game lobby once the friend has
 * joined (the server has nobody to send to before that), during the countdown, while
 * racing, and on the results screen until the room closes.
 */
export function isChatOpen(s: Pick<QuickMatchState, 'status' | 'lobby' | 'roomEnded'> = state) {
  if (s.status === 'lobby') return (s.lobby?.players.length ?? 0) >= 2;
  return s.status === 'countdown' || s.status === 'racing' || (s.status === 'finished' && !s.roomEnded);
}

/**
 * Can the player TYPE a message right now? Like emotes, but not during the countdown or
 * the race (the race is about to start, or the keys are typing the words), and only when
 * the server said it supports typed chat.
 */
export function isTextChatOpen(s: Pick<QuickMatchState, 'status' | 'lobby' | 'roomEnded' | 'textChat'> = state) {
  return s.textChat && s.status !== 'racing' && s.status !== 'countdown' && isChatOpen(s);
}

/**
 * P43: send an emote. Works in the lobby, during the countdown, while racing and on the results screen (until
 * the room closes), and at most one every half second (the server's limit). Returns true if sent.
 */
export function sendEmote(id: EmoteId) {
  const chatOpen = isChatOpen();
  if (!room || !chatOpen) return false;
  const now = Date.now();
  if (now - lastEmoteSentAt < EMOTE_COOLDOWN_MS) return false;
  lastEmoteSentAt = now;
  room.send('emote', { id });
  return true;
}

/**
 * Send a typed chat message. The server cleans and censors it and sends it back to both
 * players, so nothing is added to the chat here. At most one a second (the server's
 * limit). Returns true if sent.
 */
/** Tell the room your highlight color (and, for a member, pattern), while still in the lobby. */
export function sendLook(look: { color?: string; pattern?: string | null; accent?: string | null }) {
  if (!room || !state.playerColors || state.status === 'racing' || state.status === 'countdown') return false;
  room.send('color', look);
  return true;
}

export function sendChat(text: string) {
  const message = text.replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX_LENGTH);
  if (!room || !message || !isTextChatOpen()) return false;
  const now = Date.now();
  if (now - lastChatSentAt < CHAT_COOLDOWN_MS) return false;
  lastChatSentAt = now;
  room.send('chat', { text: message });
  return true;
}

// A screen that is part of Quick Match "claims" the session while it is on screen.
// If no screen claims it for a moment (the player went elsewhere), we leave the match.
// The short delay lets one Quick Match screen hand over to the next without leaving.
let releaseTimer: ReturnType<typeof setTimeout> | undefined;

export function claimScreen() {
  clearTimeout(releaseTimer);
}

export function releaseScreen() {
  clearTimeout(releaseTimer);
  releaseTimer = setTimeout(reset, 150);
}
