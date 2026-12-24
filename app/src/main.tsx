import '@fontsource-variable/noto-sans';
import '@fontsource/roboto-mono/400.css';
import '@fontsource/roboto-mono/500.css';
import '@mantine/core/styles.css';
import '@mantine/charts/styles.css';
import '@mantine/spotlight/styles.css';
import './ui/theme.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { BackendMode } from './contracts';
import { parseConfig } from './core/config';
import { request } from './core/net';

async function bootstrap(): Promise<void> {
  const response = await request(`${import.meta.env.BASE_URL}config.json`);
  const config = parseConfig(await response.json());

  // Mocks load only here, only in demo builds, via dynamic import.
  if (import.meta.env.MODE === 'demo' && config.backendMode === BackendMode.DEMO) {
    const { startDemoBackend } = await import('./mocks/browser');
    startDemoBackend();
  }

  const rootElement = document.getElementById('root');
  if (!rootElement) throw new Error('index.html is missing #root');
  createRoot(rootElement).render(
    <StrictMode>
      <App config={config} />
    </StrictMode>,
  );
}

void bootstrap();
