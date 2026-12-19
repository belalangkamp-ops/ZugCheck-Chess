import { createRoot } from 'react-dom/client';
import App from './App';
import { BoardThemeProvider } from './lib/BoardThemeContext';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <BoardThemeProvider>
    <App />
  </BoardThemeProvider>
);
