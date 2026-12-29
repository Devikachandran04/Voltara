/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { VoltaraProvider } from './context/VoltaraContext.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { EvProfilePage } from './pages/EvProfilePage.tsx';
import { TripPlannerPage } from './pages/TripPlannerPage.tsx';
import { ChargingMapPage } from './pages/ChargingMapPage.tsx';
import { CompareStationsPage } from './pages/CompareStationsPage.tsx';
import { RouteReplanPage } from './pages/RouteReplanPage.tsx';
import { TrafficMonitorPage } from './pages/TrafficMonitorPage.tsx';
import { TripHistoryPage } from './pages/TripHistoryPage.tsx';
import { MarlSimulationPage } from './pages/MarlSimulationPage.tsx';

export default function App() {
  return (
    <VoltaraProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/profile" element={<EvProfilePage />} />
          <Route path="/plan" element={<TripPlannerPage />} />
          <Route path="/map" element={<ChargingMapPage />} />
          <Route path="/compare" element={<CompareStationsPage />} />
          <Route path="/route" element={<RouteReplanPage />} />
          <Route path="/traffic" element={<TrafficMonitorPage />} />
          <Route path="/history" element={<TripHistoryPage />} />
          <Route path="/simulation" element={<MarlSimulationPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </VoltaraProvider>
  );
}
