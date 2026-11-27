import { Navigate, Route, Routes } from 'react-router-dom';

import { AboutPage } from './pages/AboutPage';
import { ClosureSheetPage } from './pages/ClosureSheetPage';
import { FrostWatchPage } from './pages/FrostWatchPage';
import { HomePage } from './pages/HomePage';
import { LaggingLogPage } from './pages/LaggingLogPage';
import { StopcockPage } from './pages/StopcockPage';
import { ThermowellPage } from './pages/ThermowellPage';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/stopcock" element={<StopcockPage />} />
      <Route path="/lagging" element={<LaggingLogPage />} />
      <Route path="/thermowell" element={<ThermowellPage />} />
      <Route path="/frost-watch" element={<FrostWatchPage />} />
      <Route path="/closure" element={<ClosureSheetPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
