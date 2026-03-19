import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import Pricing from '@/pages/Pricing';

export default function ChoosePlan() {
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) navigate('/auth');
  }, [user]);

  if (!user) return null;

  return <Pricing />;
}
