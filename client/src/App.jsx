import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { Navbar } from './components/Navbar.jsx';
import { Footer } from './components/Footer.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { AdminRoute } from './components/AdminRoute.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { AdminPage } from './pages/AdminPage.jsx';
import { UnauthorizedPage } from './pages/UnauthorizedPage.jsx';
import { ReportIssue } from './pages/ReportIssue.jsx';
import { MyComplaints } from './pages/MyComplaints.jsx';
import { ComplaintDetails } from './pages/ComplaintDetails.jsx';
import { TrackComplaint } from './pages/TrackComplaint.jsx';
import { CommunityIssues } from './pages/CommunityIssues.jsx';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="flex min-h-screen flex-col bg-slate-50">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/unauthorized" element={<UnauthorizedPage />} />

              <Route element={<ProtectedRoute />}>
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/report" element={<ReportIssue />} />
                <Route path="/my-complaints" element={<MyComplaints />} />
              </Route>

              <Route path="/track" element={<TrackComplaint />} />
              <Route path="/community" element={<CommunityIssues />} />
              <Route path="/complaints/:id" element={<ComplaintDetails />} />

              <Route element={<AdminRoute />}>
                <Route path="/admin" element={<AdminPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
