import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { ScreenLayout } from '../../components/ScreenLayout/ScreenLayout';
import { NavButton } from '../../components/NavButton/NavButton';
import { ProfilePicture } from '../../components/ProfilePicture/ProfilePicture';
import { EmoteChat } from '../../features/versus/EmoteChat';
import { useEmoteKeys } from '../../features/versus/useEmoteKeys';
import { secondsLeft } from '../../features/versus/groupRace';
import { colorStyle } from '../../features/profile/playerColor';
import { PlayerColorPicker } from '../../features/profile/PlayerColorPicker';
import { useHotkeys } from '../../hooks/useHotkeys';
import {
  createRoom,
  getState,
  isChatOpen,
  isHost,
  isTextChatOpen,
  joinParty,
  sendChat,
  setMaxPlayers,
  setReady,
  startGame,
} from '../../net/quickMatch';
import { useQuickMatch } from '../../net/useQuickMatch';
import '../../features/versus/versus.css';
import './CustomGame.css';

/**
 * P26, P28: the room lobby. Shows the room code, who is in the room (name and picture), and
 * each player's ready state. The race starts by itself when everyone is ready, or when the host
 * presses Start. The host can also change how many players the room takes.
 *
 * `create` makes a new room when the screen opens (Create Room). `party` joins a public Party
 * instead: no code, no host, and the race starts by itself after a short countdown.
 * With neither, the player is already in a room (they just joined with a code).
 */
export default function RoomLobby({ create = false, party = false }: { create?: boolean; party?: boolean }) {
  const navigate = useNavigate();
  const { status, lobby, sessionId, emotes, roomEnded, textChat, profiles } = useQuickMatch();
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (party) {
      void joinParty();
    } else if (create) {
      void createRoom();
    } else if (getState().status === 'idle') {
      // Opened directly (a refresh, or typing the address): there is no room.
      navigate('/multiplayer/custom', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (status === 'countdown' || status === 'racing') {
      navigate('/multiplayer/versus', { replace: true });
    }
  }, [status, navigate]);

  // The Party countdown.
  useEffect(() => {
    if (!party) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [party]);

  const players = lobby?.players ?? [];
  const me = players.find((p) => p.id === sessionId);
  const others = players.filter((p) => p.id !== sessionId);
  const host = isHost({ lobby, sessionId });
  const maxPlayers = lobby?.maxPlayers ?? 2;
  const group = party || maxPlayers > 2;
  const canReady = !party && others.length > 0;
  const rematch = Boolean(lobby?.rematch)
  // The host can start the first match early; a rematch starts when everyone has readied up.
  const canStart = !party && host && players.length >= 2 && !rematch;
  const canGrow = !party && host && maxPlayers < 8;
  const canShrink = !party && host && maxPlayers > 2 && maxPlayers > players.length;
  const startsIn = party ? secondsLeft(lobby?.startsInSeconds, lobby?.receivedAt, now) : null;
  const slots = Math.max(maxPlayers, players.length);

  const toggleReady = () => {
    if (canReady) setReady(!me?.ready);
  };
  const start = () => {
    if (canStart) startGame();
  };

  const copyCode = () => {
    if (!lobby?.code) return;
    void navigator.clipboard?.writeText(lobby.code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  useHotkeys(party ? {} : { r: toggleReady, c: copyCode, s: start });

  // The arrow keys send emotes once someone else is here, so you can talk before the race.
  const chatLive = isChatOpen({ status, lobby, roomEnded });
  useEmoteKeys(chatLive);

  const nameOf = (id: string, fallback: string) => profiles[id]?.name ?? fallback;
  const friendName = others[0]?.name ?? 'Friend';

  let statusText: string;
  if (party) {
    statusText =
      startsIn !== null
        ? `Race starts in ${startsIn}s`
        : others.length === 0
          ? 'Waiting for more players to join...'
          : 'Waiting for more players...';
  } else if (!group) {
    statusText = !others.length
      ? 'Waiting for your friend to join...'
      : me?.ready
        ? 'Waiting for your friend to press Ready...'
        : 'Press R when you are ready.';
  } else if (others.length === 0) {
    statusText = 'Waiting for players to join...';
  } else {
    const ready = players.filter((p) => p.ready).length;
    statusText = rematch
      ? me?.ready
        ? `${ready}/${players.length} ready. Waiting for everyone to ready up...`
        : `${ready}/${players.length} ready. Press R to play again.`
      : host
      ? `${ready}/${players.length} ready. Press S to start now.`
      : me?.ready
        ? `${ready}/${players.length} ready. Waiting for the host...`
        : 'Press R when you are ready.';
  }

  return (
    <ScreenLayout
      title={party ? 'Party' : 'Custom Game'}
      backTo={party ? '/multiplayer' : '/multiplayer/custom'}
      footer={
        party ? undefined : (
          <>
            <NavButton hotkey="R" onClick={toggleReady} disabled={!canReady}>
              {me?.ready ? 'Not Ready' : 'Ready'}
            </NavButton>
            {host && !rematch && (
              <NavButton hotkey="S" onClick={start} disabled={!canStart}>
                Start
              </NavButton>
            )}
            <NavButton hotkey="C" onClick={copyCode} disabled={!lobby?.code}>
              {copied ? 'Copied' : 'Copy Code'}
            </NavButton>
          </>
        )
      }
    >
      <div className={`lobby lobby--with-chat${group ? ' lobby--group' : ''}`}>
        <div className="lobby__main">
          {party ? (
            <p className="lobby__label">Public party. Anyone can join.</p>
          ) : (
            <>
              <p className="lobby__label">Room code</p>
              <p className="lobby__code" aria-label="Room code" data-testid="room-code">
                {lobby?.code ?? '·····'}
              </p>
              <p className="lobby__hint">
                {group ? 'Give this code to your friends.' : 'Give this code to your friend.'} Press Esc to leave the room.
              </p>
            </>
          )}

          {!party && host && lobby && (
            <div className="lobby__limit" role="group" aria-label="Player limit">
              <button type="button" onClick={() => setMaxPlayers(maxPlayers - 1)} disabled={!canShrink} aria-label="Fewer players">
                −
              </button>
              <span data-testid="player-limit">{maxPlayers} players</span>
              <button type="button" onClick={() => setMaxPlayers(maxPlayers + 1)} disabled={!canGrow} aria-label="More players">
                +
              </button>
            </div>
          )}

          <ul className={`lobby__players${group ? ' lobby__players--group' : ''}`}>
            {Array.from({ length: slots }, (_, i) => {
              const player = players[i];
              if (!player) return <PlayerSlot key={`empty-${i}`} empty />;
              const mine = player.id === sessionId;
              const label = mine ? 'You' : group ? nameOf(player.id, player.name ?? 'Player') : (player.name ?? friendName);
              return (
                <PlayerSlot
                  key={player.id}
                  name={mine && group ? (player.name ?? 'You') : label}
                  mine={mine}
                  picture={player.picture ?? profiles[player.id]?.picture ?? null}
                  color={!party && group ? (player.color ?? null) : null}
                  pattern={player.pattern ?? null}
                  accent={player.accent ?? null}
                  ready={player.ready}
                  host={!party && lobby?.host === player.id && group}
                  showReady={!party}
                />
              );
            })}
          </ul>

          {!party && group && <PlayerColorPicker compact />}

          <p className="lobby__status" role="status">
            {statusText}
          </p>
        </div>

        <div className="lobby__chat">
          <EmoteChat
            emotes={emotes}
            sessionId={sessionId}
            active={chatLive}
            otherName={friendName}
            profiles={profiles}
            canType={isTextChatOpen({ status, lobby, roomEnded, textChat })}
            onSend={sendChat}
          />
        </div>
      </div>
    </ScreenLayout>
  );
}

function PlayerSlot({
  name,
  picture,
  color,
  pattern,
  accent,
  ready,
  host,
  showReady,
  empty,
  mine,
}: {
  name?: string;
  picture?: string | null;
  color?: string | null;
  pattern?: string | null;
  accent?: string | null;
  ready?: boolean;
  host?: boolean;
  showReady?: boolean;
  empty?: boolean;
  mine?: boolean;
}) {
  return (
    <li className={`lobby__player${empty ? ' is-empty' : ''}${ready ? ' is-ready' : ''}${mine ? ' is-me' : ''}${!empty && color ? ' has-color' : ''}${!empty && color && pattern ? ' has-pattern' : ''}`} style={empty ? undefined : colorStyle(color, pattern, accent)}>
      {!empty && <ProfilePicture pictureId={picture} size="sm" />}
      <span className="lobby__player-id">
        <span className="lobby__player-name">{empty ? 'Empty' : name}</span>
        {!empty && (color || host) && (
          <span className="lobby__player-meta">
            {color && <span className="look-chip" aria-hidden="true" />}
            {host && <span className="lobby__host">Host</span>}
          </span>
        )}
      </span>
      <span className="lobby__player-state">{empty ? '—' : showReady ? (ready ? 'Ready' : 'Not ready') : ''}</span>
    </li>
  );
}
