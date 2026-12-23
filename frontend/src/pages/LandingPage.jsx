import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AnimatedLogo } from '../components/ui/AnimatedLogo';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import {
  Mail,
  Lock,
  ArrowRight,
  ShieldCheck,
  Eye,
  EyeOff,
} from 'lucide-react';

export const LandingPage = () => {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const isSubmittingRef = useRef(false);

  // Redirect to dashboard as soon as user state is committed (prevents ProtectedRoute race)
  useEffect(() => {
    if (user) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;
    setError('');

    if (!email || !password) {
      setError('Please fill in both email and password.');
      return;
    }

    isSubmittingRef.current = true;
    setLoading(true);
    try {
      await login(email, password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err?.message || 'Invalid email or password.');
    } finally {
      isSubmittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] subtle-gold-mesh flex flex-col justify-between items-center selection:bg-gold-500 selection:text-white relative overflow-hidden px-4 py-8">
      {/* Subtle static ambient glow on desktop only (prevents mobile/tablet blur lag) */}
      <div className="hidden lg:block absolute -top-24 -left-24 w-96 h-96 bg-gradient-to-br from-gold-300/20 to-amber-400/10 rounded-full blur-2xl pointer-events-none -z-10" />
      <div className="hidden lg:block absolute -bottom-24 -right-24 w-96 h-96 bg-gradient-to-tl from-amber-300/20 to-gold-400/10 rounded-full blur-2xl pointer-events-none -z-10" />

      {/* Top Security & System Status Bar */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="w-full max-w-5xl flex items-center justify-between z-10"
      >
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          <span className="text-xs font-semibold text-gray-500 tracking-wider uppercase">
            System Online
          </span>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-gold-200/80 shadow-soft-sm text-[11px] font-bold text-gold-800">
          <ShieldCheck className="w-3.5 h-3.5 text-gold-600" />
          <span>Protected &amp; Audited Portal</span>
        </div>
      </motion.header>

      {/* Central Focused Area: Animated Logo & Sign-In Form */}
      <main className="w-full max-w-[450px] flex flex-col items-center justify-center my-auto py-4 z-10">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="mb-6 flex flex-col items-center text-center"
        >
          <AnimatedLogo size="hero" showText={false} animated={true} />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          className="w-full bg-white rounded-[28px] border border-gold-200/90 shadow-soft-lg p-6 sm:p-9 relative overflow-hidden"
        >
          <div className="hidden sm:block absolute top-0 right-0 w-32 h-32 bg-gold-200/25 rounded-full blur-2xl pointer-events-none" />

          <div className="text-center mb-6">
            <h2 className="text-xl font-bold text-[#4A4A4A]">Hostel Leader Sign In</h2>
            <p className="text-xs text-gray-500 mt-1">
              Sign in with your authorized leader account to access the portal
            </p>
          </div>

          {error && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
              className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-600 text-center"
            >
              {error}
            </motion.div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#4A4A4A] uppercase tracking-wider mb-1.5">
                Email Address *
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400">
                  <Mail className="h-5 w-5" />
                </div>
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your leader email"
                  required
                  className="w-full h-[50px] pl-11 pr-4 bg-white border border-[#DADADA] focus:border-gold-500 focus:ring-4 focus:ring-gold-100 rounded-[14px] text-base sm:text-sm text-[#4A4A4A] placeholder-gray-400"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#4A4A4A] uppercase tracking-wider">
                  Password *
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-gold-600 hover:text-gold-700 transition-colors"
                >
                  Forgot?
                </Link>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400">
                  <Lock className="h-5 w-5" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                  className="w-full h-[50px] pl-11 pr-12 bg-white border border-[#DADADA] focus:border-gold-500 focus:ring-4 focus:ring-gold-100 rounded-[14px] text-base sm:text-sm text-[#4A4A4A] placeholder-gray-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-gray-600 transition-colors"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={loading}
              className="w-full mt-2 h-[52px] text-base font-bold shadow-soft-md"
              icon={ArrowRight}
            >
              Sign In to Portal
            </Button>
          </form>

          <p className="mt-5 text-[11px] text-center text-gray-400">
            Access is restricted to authorized Hostel Leaders. Accounts are provisioned by administrators only.
          </p>
        </motion.div>
      </main>

      <motion.footer
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6, delay: 0.3 }}
        className="w-full max-w-5xl text-center z-10 pt-4"
      >
        <p className="text-xs text-gray-400">
          © {new Date().getFullYear()} Hari-Saurabh Hostel Management System. All rights reserved.
        </p>
      </motion.footer>
    </div>
  );
};
