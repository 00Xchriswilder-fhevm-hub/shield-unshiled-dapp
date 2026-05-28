import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { LandingPage } from './pages/LandingPage';
import { ShieldUnshieldPage } from './pages/ShieldUnshieldPage';
import { MultisigPage } from './pages/MultisigPage';
import { AssetsPage } from './pages/AssetsPage';
import { SafeQueuePage } from './pages/SafeQueuePage';
import { DelegatedDecryptPage } from './pages/DelegatedDecryptPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/assets" element={<AssetsPage />} />
          <Route path="/tokens" element={<ShieldUnshieldPage />} />
          <Route path="/delegated-decrypt" element={<DelegatedDecryptPage />} />
          <Route path="/transactions" element={<MultisigPage view="transfer" />} />
          <Route path="/pending-transactions" element={<SafeQueuePage />} />
          <Route path="/safe-queue" element={<Navigate to="/pending-transactions" replace />} />
          <Route path="/safe-history" element={<MultisigPage view="history" />} />
          <Route path="/multisig" element={<Navigate to="/transactions" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
