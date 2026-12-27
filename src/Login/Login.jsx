import React, { useState } from 'react';
import '../Scss/Style.scss';
import { apiRequest } from '../reusable';
import { useNavigate } from 'react-router-dom';
import { Mail, Lock, ArrowRight } from 'lucide-react';
import AuthLayout, { AuthField, AuthSubmit } from './AuthLayout';

const Login = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    email: '',
    password: ''
  });
  const [isLoading, setIsLoading] = useState(false);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);

    const loginData = {
      loginField: formData.email,
      password: formData.password,
    };

    try {
      // Single panel sign-in: the backend checks hospital accounts first,
      // then superadmin, and returns which role matched.
      const result = await apiRequest('post', 'admin/signin', loginData, false).catch((err) => err);
      const isSuperAdmin = result?.data?.role === 'admin';

      if (result?.status !== 200) {
        alert(result?.message || "Login failed. Please try again.");
        return setIsLoading(false);
      }

      // Each login clears the other role's cookie — a leftover one from an
      // earlier session in this browser would otherwise make App.js render
      // the wrong sidebar (or hospital pages read a stale hospitalId).
      const expires = new Date();
      expires.setDate(expires.getDate() + 7);
      const clear = "expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax; Secure";
      if (isSuperAdmin) {
        document.cookie = `role=admin; expires=${expires.toUTCString()}; path=/; SameSite=Lax; Secure`;
        document.cookie = `hospitalId=; ${clear}`;
      } else {
        document.cookie = `hospitalId=${result?.data?._id}; expires=${expires.toUTCString()}; path=/; SameSite=Lax; Secure`;
        document.cookie = `role=; ${clear}`;
      }
      if (result?.data?.token) {
        sessionStorage.setItem('authToken', result.data.token);
      }

      // No full page reload: App.js re-reads the login cookies on every
      // route change, so navigating is enough to bring up the panel.
      navigate(isSuperAdmin ? '/admin-dashboard' : '/');

    } catch (err) {
      alert(err?.message || "Invalid email or password.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to your Queueless account."
    >
      <form onSubmit={handleSubmit} className="qs-auth__form">
        <AuthField
          id="email"
          label="Email address"
          icon={Mail}
          type="email"
          value={formData.email}
          onChange={handleInputChange}
          placeholder="you@hospital.com"
          autoComplete="email"
          autoFocus
          required
        />

        <AuthField
          id="password"
          label="Password"
          icon={Lock}
          type="password"
          value={formData.password}
          onChange={handleInputChange}
          placeholder="Enter your password"
          autoComplete="current-password"
          required
          action={
            <button type="button" className="btn-link-plain" onClick={() => navigate('/forgot-password')}>
              Forgot password?
            </button>
          }
        />

        <AuthSubmit loading={isLoading} loadingText="Signing in…">
          Sign in <ArrowRight size={18} />
        </AuthSubmit>
      </form>
    </AuthLayout>
  );
};

export default Login;
