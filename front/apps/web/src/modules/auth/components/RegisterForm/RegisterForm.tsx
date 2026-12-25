'use client';

import React, { useState } from 'react';
import { Mail, Lock, User, Phone, Building } from 'lucide-react';
import { Button, Input } from '@toursales/ui';
import { RegisterPayload } from '@toursales/types';
import './RegisterForm.css';

interface RegisterFormProps {
  onSubmit: (payload: RegisterPayload) => void;
  isLoading: boolean;
}

export const RegisterForm: React.FC<RegisterFormProps> = ({ onSubmit, isLoading }) => {
  const [role, setRole] = useState<'User' | 'Vendor'>('User');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [companyVoen, setCompanyVoen] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password) {
      setError('Ad, email və şifrə sahələri mütləqdir');
      return;
    }
    if (password.length < 6) {
      setError('Şifrə ən azı 6 simvoldan ibarət olmalıdır');
      return;
    }
    if (password !== confirmPassword) {
      setError('Şifrələr uyğun gəlmir');
      return;
    }
    if (role === 'Vendor' && (!companyName.trim() || !companyVoen.trim())) {
      setError('Tur şirkəti üçün şirkət adı və VÖEN mütləqdir');
      return;
    }
    setError('');
    onSubmit({
      name: name.trim(),
      email: email.trim(),
      phone: phone.trim() || undefined,
      password,
      role,
      companyName: role === 'Vendor' ? companyName.trim() : undefined,
      companyVoen: role === 'Vendor' ? companyVoen.trim() : undefined,
    });
  };

  return (
    <form className="auth-register-form" onSubmit={handleSubmit}>
      {error && <div className="auth-form-error">{error}</div>}

      <div className="auth-role-tabs">
        <button
          type="button"
          className={`auth-role-tab ${role === 'User' ? 'active' : ''}`}
          onClick={() => setRole('User')}
        >
          Səyyah / Müştəri
        </button>
        <button
          type="button"
          className={`auth-role-tab ${role === 'Vendor' ? 'active' : ''}`}
          onClick={() => setRole('Vendor')}
        >
          Tur Şirkəti (Vendor)
        </button>
      </div>

      <Input
        label="Ad və Soyad"
        placeholder="Əli Məmmədov"
        value={name}
        onChange={(e) => setName(e.target.value)}
        leftIcon={<User size={18} />}
        required
      />

      <Input
        label="Email ünvanı"
        type="email"
        placeholder="ad@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        leftIcon={<Mail size={18} />}
        required
      />

      <Input
        label="Əlaqə nömrəsi"
        placeholder="+994 50 123 45 67"
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        leftIcon={<Phone size={18} />}
      />

      {role === 'Vendor' && (
        <>
          <Input
            label="Şirkət / Agentlik Adı"
            placeholder="Məs: Caspian Travel MMC"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            leftIcon={<Building size={18} />}
            required
          />
          <Input
            label="VÖEN (10 rəqəmli)"
            placeholder="1234567890"
            value={companyVoen}
            onChange={(e) => setCompanyVoen(e.target.value)}
            required
          />
        </>
      )}

      <Input
        label="Şifrə"
        type="password"
        placeholder="Ən azı 6 simvol"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        leftIcon={<Lock size={18} />}
        required
      />

      <Input
        label="Şifrəni Təsdiqləyin"
        type="password"
        placeholder="Şifrəni təkrar daxil edin"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        leftIcon={<Lock size={18} />}
        required
      />

      <Button
        type="submit"
        variant="primary"
        size="lg"
        isLoading={isLoading}
        style={{ width: '100%', marginTop: '0.5rem' }}
      >
        Qeydiyyatdan keç
      </Button>
    </form>
  );
};
