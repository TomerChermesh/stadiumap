import React, { useState } from 'react';
import { User } from 'lucide-react';

interface ProfileAvatarProps {
  picture?: string | null;
  className?: string;
  iconClassName?: string;
}

export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({
  picture,
  className = 'w-10 h-10',
  iconClassName = 'w-5 h-5',
}) => {
  const [failed, setFailed] = useState(false);
  const showPicture = picture && !failed;

  return (
    <div
      className={`rounded-full bg-slate-800 flex items-center justify-center border border-slate-700 overflow-hidden shrink-0 ${className}`}
    >
      {showPicture ? (
        <img
          src={picture}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <User className={`text-slate-400 ${iconClassName}`} />
      )}
    </div>
  );
};
