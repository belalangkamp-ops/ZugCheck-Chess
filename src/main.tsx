import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { BoardThemeProvider } from './lib/BoardThemeContext.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <BoardThemeProvider>
    <App />
  </BoardThemeProvider>
);
