import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export const useInternalGuard = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    if (user?.orgType !== 'internal') {
      navigate('/dashboard', { replace: true });
    }
  }, [navigate]);
};
