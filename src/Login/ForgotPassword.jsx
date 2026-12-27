import React, { useState, useEffect, useRef } from 'react';
import '../Scss/Style.scss';
import { apiRequest } from '../reusable';
import { useNavigate } from 'react-router-dom';
import { UserRound, KeyRound, Lock, ArrowRight, ArrowLeft, CheckCircle2 } from 'lucide-react';
import AuthLayout, { AuthField, AuthSubmit } from './AuthLayout';

const RESEND_SECONDS = 30;

// Forgot-password flow for the single sign-in page — works for hospital and
// superadmin accounts alike; the server works out which one it is.
// Flow: enter email/mobile -> OTP sent via ShreeSMS -> verify OTP (server
// returns a short-lived resetToken) -> set new password using that token.
const ForgotPassword = () => {
  const navigate = useNavigate();

  const [step, setStep] = useState(1); // 1: identify, 2: otp, 3: new password, 4: done
  const [loginField, setLoginField] = useState('');
  const [maskedMobile, setMaskedMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => clearInterval(timerRef.current);
  }, []);

  const startResendTimer = () => {
    setResendTimer(RESEND_SECONDS);
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setResendTimer((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const requestOtp = async () => {
    const result = await apiRequest('post', 'admin/forgotpassword/sendotp', {
      loginField: loginField.trim(),
    });
    if (result?.status !== 200) {
      throw new Error(result?.message || 'Failed to send OTP. Please try again.');
    }
    return result;
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    if (!loginField.trim()) {
      setError('Please enter your email or mobile number.');
      return;
    }
    setIsLoading(true);
    try {
      const result = await requestOtp();
      setMaskedMobile(result?.data?.mobileNumber || '');
      setOtp('');
      setStep(2);
      startResendTimer();
    } catch (err) {
      setError(err?.message || 'Failed to send OTP. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendTimer > 0 || isLoading) return;
    setError('');
    setIsLoading(true);
    try {
      await requestOtp();
      startResendTimer();
    } catch (err) {
      setError(err?.message || 'Failed to resend OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    if (!otp.trim()) {
      setError('Please enter the OTP sent to your mobile.');
      return;
    }
    setIsLoading(true);
    try {
      const result = await apiRequest('post', 'admin/forgotpassword/verifyotp', {
        loginField: loginField.trim(),
        otp: otp.trim(),
      });
      if (result?.status !== 200) {
        setError(result?.message || 'Invalid or expired OTP.');
        return;
      }
      setResetToken(result?.data?.resetToken || '');
      setStep(3);
    } catch (err) {
      setError(err?.message || 'Invalid or expired OTP.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setIsLoading(true);
    try {
      const result = await apiRequest('post', 'admin/forgotpassword/resetpassword', {
        resetToken,
        newPassword,
      });
      if (result?.status !== 200) {
        setError(result?.message || 'Failed to reset password. Please try again.');
        return;
      }
      setStep(4);
    } catch (err) {
      setError(err?.message || 'Failed to reset password. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const loginPath = '/login';

  const STEP_COPY = {
    1: ['Forgot your password?', "Enter your registered email or mobile number. We'll text a one-time password to the mobile on file."],
    2: ['Check your phone', maskedMobile
      ? `We've sent a 6-digit OTP to ${maskedMobile}.`
      : "We've sent a 6-digit OTP to your registered mobile number."],
    3: ['Set a new password', 'Choose a password with at least 6 characters.'],
    4: ['Password updated', 'You can now sign in with your new password.'],
  };
  const [title, subtitle] = STEP_COPY[step];

  return (
    <AuthLayout
      title={title}
      subtitle={subtitle}
      footer={step < 4 && (
        <button type="button" onClick={() => navigate(loginPath)} className="btn-link-plain qs-auth__back">
          <ArrowLeft size={16} /> Back to sign in
        </button>
      )}
    >
      {step < 4 && (
        <div className="qs-auth__steps" aria-label={`Step ${step} of 3`}>
          {[1, 2, 3].map((n) => (
            <span key={n} className={n < step ? 'is-done' : n === step ? 'is-current' : ''} />
          ))}
        </div>
      )}

      {error && (
        <div className="qs-auth__error" role="alert">
          {error}
        </div>
      )}

      {step === 1 && (
        <form onSubmit={handleSendOtp} className="qs-auth__form">
          <AuthField
            id="loginField"
            label="Email or mobile number"
            icon={UserRound}
            value={loginField}
            onChange={(e) => setLoginField(e.target.value)}
            placeholder="you@hospital.com or 98XXXXXXXX"
            autoFocus
            required
          />
          <AuthSubmit loading={isLoading} loadingText="Sending OTP…">
            Send OTP <ArrowRight size={18} />
          </AuthSubmit>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={handleVerifyOtp} className="qs-auth__form">
          <AuthField
            id="otp"
            label="One-time password"
            icon={KeyRound}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="6-digit code"
            className="qs-auth__otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            required
            action={resendTimer > 0 ? (
              <span className="qs-auth__hint">Resend in {resendTimer}s</span>
            ) : (
              <button type="button" onClick={handleResendOtp} className="btn-link-plain" disabled={isLoading}>
                Resend OTP
              </button>
            )}
          />
          <AuthSubmit loading={isLoading} loadingText="Verifying…">
            Verify OTP <ArrowRight size={18} />
          </AuthSubmit>
        </form>
      )}

      {step === 3 && (
        <form onSubmit={handleResetPassword} className="qs-auth__form">
          <AuthField
            id="newPassword"
            label="New password"
            icon={Lock}
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="At least 6 characters"
            autoComplete="new-password"
            minLength={6}
            autoFocus
            required
          />
          <AuthField
            id="confirmPassword"
            label="Confirm new password"
            icon={Lock}
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter the password"
            autoComplete="new-password"
            minLength={6}
            required
          />
          <AuthSubmit loading={isLoading} loadingText="Updating…">
            Update password <ArrowRight size={18} />
          </AuthSubmit>
        </form>
      )}

      {step === 4 && (
        <div className="qs-auth__form">
          <div className="qs-auth__success">
            <CheckCircle2 size={34} />
          </div>
          <AuthSubmit type="button" onClick={() => navigate(loginPath)}>
            Go to sign in <ArrowRight size={18} />
          </AuthSubmit>
        </div>
      )}
    </AuthLayout>
  );
};

export default ForgotPassword;
