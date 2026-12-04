import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

export function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const navigate = useNavigate();

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      setMenuOpen(false);
      navigate('/login');
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="bg-slate-900 text-white shadow-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold text-white">
            CX
          </span>
          <div>
            <span className="text-lg font-bold tracking-tight text-white">
              Civix
            </span>
            <span className="ml-2 hidden rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-medium text-emerald-300 ring-1 ring-slate-700 sm:inline-block">
              Community Verified
            </span>
          </div>
        </Link>

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          aria-expanded={menuOpen}
          className="inline-flex items-center rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 md:hidden"
        >
          Menu
        </button>

        <nav className="hidden items-center gap-5 text-sm font-medium md:flex">
          <Link to="/" className="text-slate-200 transition hover:text-white">
            Overview
          </Link>
          <Link to="/track" className="text-slate-200 transition hover:text-white">
            Track
          </Link>
          <Link to="/community" className="text-slate-200 transition hover:text-white">
            Community
          </Link>

          {isAuthenticated ? (
            <>
              <Link
                to="/report"
                className="text-slate-200 transition hover:text-white"
              >
                Report Issue
              </Link>
              <Link
                to="/my-complaints"
                className="text-slate-200 transition hover:text-white"
              >
                My Complaints
              </Link>
              <Link
                to="/profile"
                className="text-slate-200 transition hover:text-white"
              >
                Profile
              </Link>
              {isAdmin && (
                <Link
                  to="/admin"
                  className="rounded-md bg-slate-800 px-2.5 py-1 text-emerald-300 ring-1 ring-emerald-500/40 transition hover:bg-slate-700"
                >
                  Admin
                </Link>
              )}
              <div className="flex items-center gap-3 border-l border-slate-700 pl-4">
                <span className="text-xs text-slate-300">
                  {user?.name}{' '}
                  <span className="ml-1 rounded bg-emerald-600/20 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-emerald-300">
                    {user?.role}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {loggingOut ? 'Signing out...' : 'Sign Out'}
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-3">
              <Link
                to="/login"
                className="text-slate-200 transition hover:text-white"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
              >
                Register
              </Link>
            </div>
          )}
        </nav>
      </div>

      {menuOpen && (
        <div className="border-t border-slate-800 bg-slate-900 px-4 py-3 md:hidden">
          <div className="flex flex-col gap-2.5 text-sm font-medium">
            <Link
              to="/"
              onClick={() => setMenuOpen(false)}
              className="text-slate-200 hover:text-white"
            >
              Overview
            </Link>
            <Link
              to="/track"
              onClick={() => setMenuOpen(false)}
              className="text-slate-200 hover:text-white"
            >
              Track Complaint
            </Link>
            <Link
              to="/community"
              onClick={() => setMenuOpen(false)}
              className="text-slate-200 hover:text-white"
            >
              Community
            </Link>
            {isAuthenticated ? (
              <>
                <Link
                  to="/report"
                  onClick={() => setMenuOpen(false)}
                  className="text-slate-200 hover:text-white"
                >
                  Report Issue
                </Link>
                <Link
                  to="/my-complaints"
                  onClick={() => setMenuOpen(false)}
                  className="text-slate-200 hover:text-white"
                >
                  My Complaints
                </Link>
                <Link
                  to="/profile"
                  onClick={() => setMenuOpen(false)}
                  className="text-slate-200 hover:text-white"
                >
                  Profile ({user?.name})
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin"
                    onClick={() => setMenuOpen(false)}
                    className="text-emerald-300 hover:text-emerald-200"
                  >
                    Admin Workspace
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="mt-1 w-full rounded-lg border border-slate-700 px-3 py-2 text-left text-xs font-semibold text-white hover:bg-slate-800"
                >
                  {loggingOut ? 'Signing out...' : 'Sign Out'}
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMenuOpen(false)}
                  className="text-slate-200 hover:text-white"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMenuOpen(false)}
                  className="inline-block rounded-lg bg-emerald-600 px-3 py-2 text-center font-semibold text-white hover:bg-emerald-500"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
