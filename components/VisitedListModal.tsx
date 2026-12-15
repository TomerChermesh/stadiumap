import React from 'react';
import { CheckCircle, MapPin, X } from 'lucide-react';
import { Stadium } from '../types';

interface VisitedListModalProps {
  isOpen: boolean;
  onClose: () => void;
  stadiums: Stadium[];
  onSelect: (stadium: Stadium) => void;
}

export const VisitedListModal: React.FC<VisitedListModalProps> = ({
  isOpen,
  onClose,
  stadiums,
  onSelect,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md max-h-[80vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-white">Visited stadiums</h2>
            <span className="text-xs text-slate-500 font-medium">{stadiums.length}</span>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto custom-scrollbar flex-1">
          {stadiums.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 text-center">
              No stadiums marked as visited yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-800">
              {stadiums.map((stadium) => (
                <li key={stadium.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(stadium);
                      onClose();
                    }}
                    className="w-full flex items-center gap-3 px-5 py-3.5 text-left hover:bg-slate-800/70 transition-colors"
                  >
                    <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4 text-emerald-400" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-white truncate">
                        {stadium.commonName || stadium.name}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {stadium.city}, {stadium.country}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
