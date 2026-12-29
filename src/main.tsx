import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { runOneTimeCatalogReset } from './utils/resetCatalogData';
import App from './App';
import './index.css';

runOneTimeCatalogReset();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
