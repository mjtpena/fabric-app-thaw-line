import { mountApp } from '@x10/shared/runtime';
import {
  CloudSnow,
  FileCheck2,
  Gauge,
  Info,
  Layers,
  ShieldAlert,
  ThermometerSnowflake,
} from 'lucide-react';

import { App } from './App';
import { config } from './app.config';
import './index.css';

const ICONS = [
  <ThermometerSnowflake key="bp" className="size-4" />,
  <ShieldAlert key="sc" className="size-4" />,
  <Layers key="lg" className="size-4" />,
  <Gauge key="tw" className="size-4" />,
  <CloudSnow key="fw" className="size-4" />,
  <FileCheck2 key="cs" className="size-4" />,
  <Info key="ab" className="size-4" />,
];

mountApp(
  {
    ...config,
    nav: config.nav.map((item, idx) => ({ ...item, icon: ICONS[idx] })),
  },
  <App />,
);
