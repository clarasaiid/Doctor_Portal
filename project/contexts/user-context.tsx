import createContextHook from '@nkzw/create-context-hook';
import { useState } from 'react';
import { UserRole } from '@/types/medical';

export const [UserProvider, useUser] = createContextHook(() => {
  const [role, setRole] = useState<UserRole>('doctor');
  const [userId, setUserId] = useState('');
  const [userName, setUserName] = useState('');
  const [identifier, setIdentifier] = useState('');

  return {
    role,
    setRole,
    userId,
    setUserId,
    userName,
    setUserName,
    identifier,
    setIdentifier,
  };
});
