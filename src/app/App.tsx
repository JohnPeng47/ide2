import { ThemeToggle } from '../shared/theme/ThemeToggle';
import { lazy, Suspense, useState } from 'react';
import { createMappingServices } from './services';
import { MappingPocPage } from "../features/mapping/MappingPage";

const EvalsPage = lazy(() => import('../features/mapping/evals/EvalsPage').then(module => ({ default: module.EvalsPage })));
/** Keep existing canvas and eval bookmarks working. */
export function App() {
  const [services] = useState(createMappingServices);
  const page = typeof window === 'undefined' ? '' : window.location.pathname.slice(import.meta.env.BASE_URL.length).replace(/\/$/, '');
  const evals = page === 'eval' || page === 'evals';
  return <>{evals ? <Suspense fallback={<p>Loading Eval…</p>}><EvalsPage services={services} /></Suspense> : <MappingPocPage services={services} />}<ThemeToggle /></>;
}
