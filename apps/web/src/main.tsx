import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { OnlineGame } from './online/OnlineGame';
import { ONLINE, roomInUrl } from './online/api';
import './styles/app.css';

const room = ONLINE ? roomInUrl() : null;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {room ? <OnlineGame code={room} /> : <App />}
  </StrictMode>,
);
