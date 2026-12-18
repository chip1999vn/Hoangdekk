import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/ToastProvider';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ToastProvider>
        <App />
      </ToastProvider>
    </ErrorBoundary>
  </StrictMode>
);

/**
 * Gỡ màn chờ nhúng trong index.html sau khung hình đầu tiên.
 * Dùng hai lớp: fade rồi mới remove để không bị "giật" khi React thay nội dung.
 */
function dismissBootSplash() {
  const splash = document.getElementById('boot-splash');
  if (!splash) return;
  splash.classList.add('is-hidden');
  window.setTimeout(() => splash.remove(), 400);
}

requestAnimationFrame(() => requestAnimationFrame(dismissBootSplash));
