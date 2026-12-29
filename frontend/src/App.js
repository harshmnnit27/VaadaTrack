import React, { lazy, Suspense } from 'react';
import './dashboard.css';
import './pages/account.css';
import './pages/insights.css';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AccountProvider } from './context/AccountContext';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import HomePage from './pages/HomePage';
import NotFoundPage from './pages/NotFoundPage';
import ErrorBoundary from './components/common/ErrorBoundary';
import ProtectedRoute from './components/common/ProtectedRoute';

const AccountPage = lazy(() => import('./pages/AccountPage'));
const InsightsPage = lazy(() => import('./pages/InsightsPage'));
const PartiesPage = lazy(() => import('./pages/PartiesPage'));
const PartyDetailPage = lazy(() => import('./pages/PartyDetailPage'));
const PromisesPage = lazy(() => import('./pages/PromisesPage'));
const PromiseDetailPage = lazy(() => import('./pages/PromiseDetailPage'));
const ManifestosPage = lazy(() => import('./pages/ManifestosPage'));
const ChatPage = lazy(() => import('./pages/ChatPage'));
const ComparePage = lazy(() => import('./pages/ComparePage'));
const ForgotPasswordPage = lazy(() => import('./pages/AuthPages').then(m => ({ default: m.ForgotPasswordPage })));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <Router>
            <AccountProvider>
            <div className="min-h-screen flex flex-col">
              <Navbar />
              <main className="flex-1">
                <Suspense fallback={<p role="status" className="p-8 text-center">Loading page…</p>}>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/insights" element={<InsightsPage />} />
                  <Route path="/parties" element={<PartiesPage />} />
                  <Route path="/parties/:id" element={<PartyDetailPage />} />
                  <Route path="/promises" element={<PromisesPage />} />
                  <Route path="/promises/:id" element={<PromiseDetailPage />} />
                  <Route path="/manifestos" element={<ManifestosPage />} />
                  <Route path="/account" element={<ProtectedRoute><AccountPage /></ProtectedRoute>} />
                  <Route path="/chat" element={<ChatPage />} />
                  <Route path="/compare" element={<ComparePage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute adminOnly>
                        <AdminPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
                </Suspense>
              </main>
              <Footer />
            </div>
            </AccountProvider>
          </Router>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
