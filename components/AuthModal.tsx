import React, { useState } from 'react';
import { X, UserCircle } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLogin: (username: string) => void;
  googleClientId: string | null;
  onGoogleCredential: (credential: string) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onLogin, googleClientId, onGoogleCredential }) => {
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const profilePrefix = 'stadiumap_visited_';
  const existingProfiles = Object.keys(localStorage)
    .filter((key) => key.startsWith(profilePrefix) && key !== `${profilePrefix}guest`)
    .map((key) => {
      let count = 0;
      try {
        count = JSON.parse(localStorage.getItem(key) || '[]').length;
      } catch {}
      return { name: key.slice(profilePrefix.length), count };
    })
    .sort((a, b) => b.count - a.count);

  const selectProfile = (name: string) => {
    onLogin(name);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) {
      setError('Please enter a profile name');
      return;
    }
    
    // Profiles are stored only in this browser; there is no account or password
    selectProfile(username.trim());
  };

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom-10 duration-300">
        <div className="relative p-6 border-b border-slate-800">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <UserCircle className="w-5 h-5 text-emerald-400" />
            Choose Profile
          </h2>
          <button 
            onClick={onClose}
            className="absolute top-6 right-6 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-400 text-sm p-3 rounded-lg">
              {error}
            </div>
          )}

          {googleClientId && (
            <div className="space-y-3">
              <GoogleSignInButton clientId={googleClientId} onCredential={onGoogleCredential} />
              <p className="text-xs text-slate-400 text-center">Sign in with Google to keep your visits on every device.</p>
              <div className="flex items-center gap-3 text-[10px] text-slate-500 uppercase tracking-wider">
                <div className="flex-1 h-px bg-slate-800" />
                or use a profile in this browser
                <div className="flex-1 h-px bg-slate-800" />
              </div>
            </div>
          )}

          {existingProfiles.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Saved profiles</p>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {existingProfiles.map((profile) => (
                  <button
                    key={profile.name}
                    type="button"
                    onClick={() => selectProfile(profile.name)}
                    className="w-full flex items-center justify-between bg-slate-950 border border-slate-700 hover:border-emerald-500 text-white rounded-lg px-4 py-2.5 transition-all"
                  >
                    <span className="font-semibold truncate">{profile.name}</span>
                    <span className="text-xs text-slate-400 shrink-0 ml-3">{profile.count} visited</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Profile name</label>
                <input 
                type="text" 
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 text-white rounded-lg px-4 py-2.5 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 focus:outline-none transition-all"
                placeholder="Enter a new or existing profile name"
                />
            </div>

            <button 
                type="submit"
                className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-bold py-3 rounded-xl transition-all mt-4 shadow-lg shadow-emerald-500/20 active:scale-[0.98]"
            >
                Continue
            </button>
          </form>

          <p className="text-xs text-slate-500 text-center">
            Visits are saved in this browser only. Anyone using it can open any profile.
          </p>
        </div>
      </div>
    </div>
  );
};
