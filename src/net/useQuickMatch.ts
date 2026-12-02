import { useEffect, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import { claimScreen, getState, releaseScreen, reset, subscribe, type EndReason } from './quickMatch';

export type Notice = {
  title: string;
  message: string;
  /** Connection problems show the disconnect icon. */
  disconnected?: boolean;
};

const NOTICES: Record<EndReason, Notice> = {
  no_opponent: { title: 'No Opponent', message: 'No opponent was found. Try again in a moment.' },
  opponent_left: { title: 'Opponent Left', message: 'Your opponent left the match.' },
  room_closed: { title: 'Room Closed', message: 'The room closed because nobody started a match.' },
  kicked: {
    title: 'Removed From Match',
    message: 'You were removed from the match because your typing speed was not humanly possible.',
  },
  connection_lost: {
    title: 'Connection Lost...',
    message: 'The connection to the server was lost.',
    disconnected: true,
  },
  connect_failed: {
    title: 'Connection Lost...',
    message: 'Could not connect to the server.',
    disconnected: true,
  },
};

// Custom Game: the room closes when the other player leaves, so say so.
const CUSTOM_OPPONENT_LEFT: Notice = {
  title: 'Room Closed',
  message: 'Your friend left, so the room was closed.',
};

// A Custom Game with more than two players: everyone else left.
const CUSTOM_EVERYONE_LEFT: Notice = {
  title: 'Everyone Left',
  message: 'Everyone else left, so the room was closed.',
};

const PARTY_OPPONENT_LEFT: Notice = {
  title: 'Everyone Left',
  message: 'The other players left the match.',
};

/**
 * Use this on every screen that is part of a Quick Match. It gives you the current
 * match state, keeps the match alive while the screen is showing, and sends the
 * player back to the Main Menu with a message if the match ends badly
 * (no opponent, opponent left, connection lost).
 */
export function useQuickMatch() {
  const state = useSyncExternalStore(subscribe, getState);
  const navigate = useNavigate();

  useEffect(() => {
    claimScreen();
    return releaseScreen;
  }, []);

  useEffect(() => {
    if (!state.endReason) return;
    const group = (state.match?.players.length ?? 0) > 2 || (state.lobby?.maxPlayers ?? 2) > 2;
    const notice =
      state.endReason === 'opponent_left' && state.mode === 'custom'
        ? group
          ? CUSTOM_EVERYONE_LEFT
          : CUSTOM_OPPONENT_LEFT
        : state.endReason === 'opponent_left' && state.mode === 'party'
          ? PARTY_OPPONENT_LEFT
          : NOTICES[state.endReason];
    reset();
    navigate('/', { replace: true, state: { notice } });
  }, [state.endReason, state.mode, state.match, state.lobby, navigate]);

  return state;
}
