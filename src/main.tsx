import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App.tsx';
import { installDebugHook } from './ui/debugHook.ts';
import { devCreation } from './ui/devRun.ts';
import { gameStore, useAppStore } from './ui/store.ts';

installDebugHook();
// Ironman: resume the autosave if there is one. `?run=new` starts the dev quick-start run instead.
if (new URLSearchParams(window.location.search).get('run') === 'new') {
  gameStore.getState().newRun(devCreation(useAppStore.getState().seed));
} else {
  gameStore.getState().resume();
}

const container = document.getElementById('root');
if (!container) throw new Error('#root element missing from index.html');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
