'use client';

import React from 'react';
import { Link, Navigate, useNavigate } from '@/shared/navigation';
import { RegisterCard } from './components/RegisterCard/RegisterCard';
import { RegisterForm } from '../../components/RegisterForm/RegisterForm';
import { useAuthActions } from '../../hooks/useAuthActions';
import { useAuth } from '../../../../shared/context/AuthContext';
import { RegisterPayload } from '@toursales/types';
import './RegisterPage.css';

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { handleRegister, loading } = useAuthActions();

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const onRegisterSubmit = async (payload: RegisterPayload) => {
    await handleRegister(payload);
    if (payload.role === 'Vendor' || payload.role === 'VENDOR') {
      navigate('/login');
    } else {
      navigate('/');
    }
  };

  return (
    <div className="register-page-container">
      <RegisterCard>
        <div className="register-header">
          <h2 className="register-title">Yeni Hesab Yarat</h2>
          <p className="register-subtitle">
            Azərbaycanın ən böyük səyahət platformasına qoşulun
          </p>
        </div>

        <RegisterForm onSubmit={onRegisterSubmit} isLoading={loading} />

        <div className="register-footer-text">
          <span>Artıq hesabınız var? </span>
          <Link to="/login" className="register-link">
            Daxil olun
          </Link>
        </div>
      </RegisterCard>
    </div>
  );
};
