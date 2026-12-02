import { useNavigate } from 'react-router';
import { ScreenLayout } from '../../components/ScreenLayout/ScreenLayout';
import { MenuButton } from '../../components/MenuButton/MenuButton';
import { useActionHotkeys } from '../../hooks/useActionHotKeys';
import '../Multiplayer/Multiplayer.css';

/** P26, P27: Custom Game menu. Make a private room, or join a friend's with its code. */
export default function CustomGame() {
  const navigate = useNavigate();

  useActionHotkeys({
    'custom.create': () => navigate('/multiplayer/custom/create'),
    'custom.join': () => navigate('/multiplayer/custom/join'),
  });

  return (
    <ScreenLayout title="Custom Game" backTo="/multiplayer">
      <div className="multiplayer">
        <div className="multiplayer__menu">
          <div className="menu-btn-group">
            <MenuButton action="custom.create" to="/multiplayer/custom/create">
              Create Room
            </MenuButton>
            <MenuButton action="custom.join" to="/multiplayer/custom/join">
              Join Room
            </MenuButton>
          </div>
        </div>
        <aside className="multiplayer__panel" />
      </div>
    </ScreenLayout>
  );
}
