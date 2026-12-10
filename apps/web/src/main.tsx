import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import './index.css';
import { Shell } from './app/Shell';
import { startTelemetry } from './data/telemetry';
import { getGraph } from './graph/model';
import { ConsolePage } from './pages/ConsolePage';
import { PlannedPage } from './pages/PlannedPage';
import { ReplayPage } from './pages/ReplayPage';
import { TopologyPage } from './pages/TopologyPage';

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
      { path: 'globe', element: <PlannedPage kind="globe" /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
