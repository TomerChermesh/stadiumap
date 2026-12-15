import React, { useState } from 'react';
import { User } from 'lucide-react';

interface ProfileAvatarProps {
  picture?: string | null;
}

export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({ picture }) => {
  const [failed, setFailed] = useState(false);
  const showPicture = picture && !failed;

  return (
    <div className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center border border-slate-700 overflow-hidden">
      {showPicture ? (
        <img
          src={picture}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <User className="w-5 h-5 text-slate-400" />
      )}
    </div>
  );
};
