import { Link } from 'react-router';
import { Panel } from '../ui/primitives';

const CONTENT = {
  replay: {
    title: 'Incident replay',
    phase: 'Phase 3',
    points: [
      'Scrub through a recorded incident with a playhead that drives every view.',
      'Event markers, synced feeder charts and a brushable overview window.',
      'Synced camera or image playback next to the telemetry.',
    ],
  },
  globe: {
    title: 'Globe overview',
    phase: 'Phase 3',
    points: [
      '3D globe of every region with react-three-fiber, with arcs for inter-region links.',
      'Site status rings and animated packets along the links.',
      'Shared camera state with other people in the session.',
    ],
  },
} as const;

export function PlannedPage({ kind }: { kind: keyof typeof CONTENT }) {
  const c = CONTENT[kind];
  return (
    <div className="mx-auto max-w-2xl pt-8">
      <h1 className="sr-only">{c.title}</h1>
      <Panel title={c.title} sub={`${c.phase} · designed in Figma`}>
        <div className="space-y-4 p-5">
          <p className="text-fg-2">This screen is designed and is next on the build plan. It will include:</p>
          <ul className="list-disc space-y-1.5 pl-5">
            {c.points.map(p => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className="text-fg-2">
            The <Link to="/" className="text-accent underline underline-offset-2">console</Link> and{' '}
            <Link to="/topology" className="text-accent underline underline-offset-2">topology</Link> views are live now.
          </p>
        </div>
      </Panel>
    </div>
  );
}
