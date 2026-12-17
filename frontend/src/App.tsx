import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { DashboardLayout } from './layouts/DashboardLayout';
import { ChatPage } from './pages/ChatPage';
import { ComparePage } from './pages/ComparePage';
import { DashboardPage } from './pages/DashboardPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { LandingPage } from './pages/LandingPage';
import { LibraryPage } from './pages/LibraryPage';
import { LiteratureReviewPage } from './pages/LiteratureReviewPage';
import { LoginPage } from './pages/LoginPage';
import { PaperDetailsPage } from './pages/PaperDetailsPage';
import { PresentationPage } from './pages/PresentationPage';
import { ReportsPage } from './pages/ReportsPage';
import { ResearchGapPage } from './pages/ResearchGapPage';
import { SignupPage } from './pages/SignupPage';
import { SummarizerPage } from './pages/SummarizerPage';

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />

            <Route
              element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route path="/library/:paperId" element={<PaperDetailsPage />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/summarizer" element={<SummarizerPage />} />
              <Route path="/compare" element={<ComparePage />} />
              <Route path="/literature-review" element={<LiteratureReviewPage />} />
              <Route path="/research-gaps" element={<ResearchGapPage />} />
              <Route path="/presentations" element={<PresentationPage />} />
              <Route path="/reports" element={<ReportsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
