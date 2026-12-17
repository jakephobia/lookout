import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './main.css';
import './styles/language-bar.css';

/* LOOKOUT — Osservabilità (Phase 10).
 *
 * Cattura errori non gestiti e promise rejection a livello globale.
 * Vengono registrati solo messaggi normalizzati e troncati: oggetti di
 * rejection, URL e payload non finiscono nei log.
 */
const MAX_LOG_LENGTH = 300;

function describeError(value: unknown): string {
  if (value instanceof Error) {
    return value.message.slice(0, MAX_LOG_LENGTH);
  }
  if (typeof value === 'string') {
    return value.slice(0, MAX_LOG_LENGTH);
  }
  return 'Rifiuto non-Error';
}

window.addEventListener('error', event => {
  console.error(
    '[LOOKOUT] Errore runtime non gestito:',
    describeError(event.message || event.error),
  );
});

window.addEventListener('unhandledrejection', event => {
  console.error(
    '[LOOKOUT] Promise rejection non gestita:',
    describeError(event.reason),
  );
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
