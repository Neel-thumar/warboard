import '@fontsource-variable/alegreya';
import '@fontsource/young-serif';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ONLINE, roomInUrl } from './online/api';
import { OnlineGame } from './online/OnlineGame';
import { useSaved } from './state/useSaved';
import { House } from './table/House';
import './styles/shell.css';

const room = ONLINE ? roomInUrl() : null;

function Root() {
  const state = useSaved();
  return room ? <OnlineGame code={room} state={state} /> : <House state={state} />;
}

createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>);
