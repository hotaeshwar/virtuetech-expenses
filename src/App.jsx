import React, { useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase';
import Login from './components/Login';
import AdminDashboard from './components/AdminDashboard';
import { Shield } from 'lucide-react';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Listen for authentication state changes
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="relative">
            <Shield className="w-12 h-12 text-slate-800 animate-pulse" />
            <span className="absolute inset-0 w-12 h-12 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin"></span>
          </div>
          <div className="space-y-1">
            <h3 className="font-extrabold text-slate-900 text-lg">VirtueTech Expenses</h3>
            <p className="text-slate-400 text-xs">Securing database connection...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {user ? (
        <AdminDashboard user={user} onLogout={() => setUser(null)} />
      ) : (
        <Login onLoginSuccess={(loggedInUser) => setUser(loggedInUser)} />
      )}
    </>
  );
}
