import './Multiplayer.css';
import { useNavigate } from 'react-router';
import { ScreenLayout } from '../../components/ScreenLayout/ScreenLayout';
import { MenuButton } from '../../components/MenuButton/MenuButton';
import hourglass from '../../assets/hourglass.png';
import hourglassPressed from '../../assets/hourglasspressed.png';
import { HourglassIcon } from '../../features/3d-flourish/HourglassIcon';
import { LeaderboardPreview } from '../../components/LeaderboardPreview/LeaderboardPreview';
import { useActionHotkeys } from '../../hooks/useActionHotKeys';

export default function Multiplayer() {
  const navigate = useNavigate();

  useActionHotkeys({
    'multiplayer.quickMatch': () => navigate('/multiplayer/matchmaking'),
    'multiplayer.custom': () => navigate('/multiplayer/custom'),
    'multiplayer.party': () => navigate('/multiplayer/party'),
    'multiplayer.matchHistory': () => navigate('/matchhistory'),
    'multiplayer.leaderboards': () => navigate('/leaderboards'),
  });

  return (
    <ScreenLayout title="Multiplayer">
      <div className="multiplayer">
        <div className="multiplayer__menu">
          <div className="menu-btn-group">
            <MenuButton
              action="multiplayer.quickMatch"
              to="/multiplayer/matchmaking"
              icon={{ normal: hourglass, pressed: hourglassPressed }}
              iconScene={(state, fallback) => <HourglassIcon {...state} fallback={fallback} />}>
              Quick Match
            </MenuButton>
            <MenuButton action="multiplayer.custom" to="/multiplayer/custom">
              Custom Game
            </MenuButton>
            <MenuButton action="multiplayer.party" to="/multiplayer/party">
              Party
            </MenuButton>
            <MenuButton action="multiplayer.matchHistory" to="/matchhistory">
              Match History
            </MenuButton>
          </div>
        </div>

        <aside className="multiplayer__panel">
          <LeaderboardPreview />
        </aside>
      </div>
    </ScreenLayout>
  );
}