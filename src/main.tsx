// Must run first to evacuate oversized catalogs/logs/images from localStorage before Firestore initializes
import './utils/safeStorage';
import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initGlobalButtonFeedback } from './utils/uiFeedback';
import './index.css';

initGlobalButtonFeedback();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
