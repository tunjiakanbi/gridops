import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import './index.css';
import { Shell } from './app/Shell';
import { startTelemetry } from './data/telemetry';
import { getGraph } from './graph/model';
import { ConsolePage } from './pages/ConsolePage';
import { PluginsPage } from './pages/PluginsPage';
import { ReplayPage } from './pages/ReplayPage';
import { TopologyPage } from './pages/TopologyPage';

// three.js only loads when the Globe page is opened.
const GlobePage = lazy(() => import('./pages/GlobePage'));

startTelemetry();
getGraph(); // start the layout worker right away

const router = createBrowserRouter([
  {
    path: '/',
    element: <Shell />,
    children: [
      { index: true, element: <ConsolePage /> },
      { path: 'topology', element: <TopologyPage /> },
      { path: 'replay', element: <ReplayPage /> },
      { path: 'plugins', element: <PluginsPage /> },
      {
        path: 'globe',
        element: (
          <Suspense fallback={<p className="p-6 text-fg-2">Loading the globe…</p>}>
            <GlobePage />
          </Suspense>
        ),
      },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
