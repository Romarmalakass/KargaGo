import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, Server, ShieldCheck, Truck, User } from 'lucide-react';
import api, { getApiOrigin } from '@/lib/api';
import { resetEcho } from '@/lib/echo';
import { useAuthStore } from '@/stores/authStore';

type AuthMode = 'login' | 'register';

export default function AuthPage() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const initialMode = (searchParams.get('mode') as AuthMode) === 'register' ? 'register' : 'login';
    const redirectTo = searchParams.get('redirect') || '/';

    const { setAuth } = useAuthStore();
    const [mode, setMode] = useState<AuthMode>(initialMode);
    const [username, setUsername] = useState('');
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [companyName, setCompanyName] = useState('');
    const [password, setPassword] = useState('');
    const [passwordConfirmation, setPasswordConfirmation] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [serverOpen, setServerOpen] = useState(false);
    const [serverUrl, setServerUrl] = useState(() => getApiOrigin());

    const redirectByRole = (role: string) => {
        if (redirectTo && redirectTo !== '/') {
            navigate(redirectTo);
            return;
        }
        if (role === 'driver') navigate('/driver');
        else if (role === 'admin') navigate('/admin');
        else navigate('/');
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setSubmitting(true);
        try {
            const res = await api.post('/auth/login', { identifier: username.trim(), password });
            setAuth(res.data.user, res.data.token);
            resetEcho();
            redirectByRole(res.data.user.role);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Unable to sign in.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setSubmitting(true);
        try {
            const res = await api.post('/auth/register', {
                name: name.trim(),
                username: username.trim().toLowerCase(),
                phone: phone.trim() || undefined,
                company_name: companyName.trim() || undefined,
                password,
                password_confirmation: passwordConfirmation,
            });
            setAuth(res.data.user, res.data.token);
            resetEcho();
            redirectByRole(res.data.user.role);
        } catch (err: any) {
            const errs = err.response?.data?.errors;
            setError(errs ? Object.values(errs).flat().join(' ') : err.response?.data?.message || 'Registration failed.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#F7F7F7] flex flex-col items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-3xl p-6 sm:p-8 kargago-shadow border border-gray-100">
                <div className="flex items-center justify-between mb-6">
                    <Link to="/" className="p-2 rounded-xl hover:bg-gray-100 text-gray-600">
                        <ArrowLeft className="w-5 h-5" />
                    </Link>
                    <div className="flex items-center gap-2">
                        <div className="w-9 h-9 rounded-xl bg-[#FF6B00] text-white font-extrabold flex items-center justify-center">
                            K
                        </div>
                        <span className="font-display font-bold text-lg text-[#292929]">KargaGo</span>
                    </div>
                    <div className="w-9" />
                </div>

                {mode === 'login' || mode === 'register' ? (
                    <div className="grid grid-cols-2 bg-[#F7F7F7] p-1 rounded-2xl mb-6">
                        <button
                            type="button"
                            onClick={() => { setMode('login'); setError(null); }}
                            className={`py-2.5 rounded-xl text-sm font-semibold transition ${mode === 'login' ? 'bg-white text-[#FF6B00] shadow-sm' : 'text-gray-500'
                                }`}
                        >
                            Sign In
                        </button>
                        <button
                            type="button"
                            onClick={() => { setMode('register'); setError(null); }}
                            className={`py-2.5 rounded-xl text-sm font-semibold transition ${mode === 'register' ? 'bg-white text-[#FF6B00] shadow-sm' : 'text-gray-500'
                                }`}
                        >
                            Create Account
                        </button>
                    </div>
                ) : null}

                {error && (
                    <div className="mb-4 p-3 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
                        {error}
                    </div>
                )}

                {message && (
                    <div className="mb-4 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-700">
                        {message}
                    </div>
                )}

                {mode === 'login' && (
                    <form onSubmit={handleLogin} className="space-y-4">
                        <div>
                            <label className="text-xs font-semibold text-gray-600 block mb-1">Username</label>
                            <div className="flex items-center gap-2 bg-[#F7F7F7] rounded-2xl px-3.5 py-3 border border-gray-200 focus-within:border-[#FF6B00] focus-within:bg-white">
                                <User className="w-4 h-4 text-gray-400" />
                                <input
                                    type="text"
                                    required
                                    autoCapitalize="none"
                                    autoCorrect="off"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    placeholder="juan_delacruz"
                                    className="w-full bg-transparent text-sm focus:outline-none"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="text-xs font-semibold text-gray-600 block mb-1">Password</label>
                            <div className="flex items-center gap-2 bg-[#F7F7F7] rounded-2xl px-3.5 py-3 border border-gray-200 focus-within:border-[#FF6B00] focus-within:bg-white">
                                <KeyRound className="w-4 h-4 text-gray-400" />
                                <input
                                    type="password"
                                    required
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className="w-full bg-transparent text-sm focus:outline-none"
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-3.5 rounded-2xl bg-[#FF6B00] hover:bg-[#E85E00] text-white font-bold text-sm transition disabled:opacity-60"
                        >
                            {submitting ? 'Signing In...' : 'Sign In'}
                        </button>
                    </form>
                )}

                {mode === 'register' && (
                    <form onSubmit={handleRegister} className="space-y-3.5">
                        <div>
                            <label className="text-xs font-semibold text-gray-600 block mb-1">Full Name</label>
                            <input
                                type="text"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Juan Dela Cruz"
                                className="w-full bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200 focus:border-[#FF6B00] focus:bg-white focus:outline-none"
                            />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-xs font-semibold text-gray-600 block mb-1">Username</label>
                                <input
                                    type="text"
                                    required
                                    minLength={3}
                                    autoCapitalize="none"
                                    autoCorrect="off"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                                    placeholder="juan_delacruz"
                                    className="w-full bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200 focus:border-[#FF6B00] focus:bg-white focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-gray-600 block mb-1">Mobile Number (Optional)</label>
                                <input
                                    type="tel"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    placeholder="+639171234567"
                                    className="w-full bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200 focus:border-[#FF6B00] focus:bg-white focus:outline-none"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="text-xs font-semibold text-gray-600 block mb-1">Company (Optional)</label>
                            <input
                                type="text"
                                value={companyName}
                                onChange={(e) => setCompanyName(e.target.value)}
                                placeholder="Business / Store Name"
                                className="w-full bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200 focus:border-[#FF6B00] focus:bg-white focus:outline-none"
                            />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="text-xs font-semibold text-gray-600 block mb-1">Password</label>
                                <input
                                    type="password"
                                    required
                                    minLength={8}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200 focus:border-[#FF6B00] focus:bg-white focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-gray-600 block mb-1">Confirm</label>
                                <input
                                    type="password"
                                    required
                                    minLength={8}
                                    value={passwordConfirmation}
                                    onChange={(e) => setPasswordConfirmation(e.target.value)}
                                    className="w-full bg-[#F7F7F7] rounded-2xl px-3.5 py-3 text-sm border border-gray-200 focus:border-[#FF6B00] focus:bg-white focus:outline-none"
                                />
                            </div>
                        </div>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-3.5 rounded-2xl bg-[#FF6B00] hover:bg-[#E85E00] text-white font-bold text-sm transition disabled:opacity-60"
                        >
                            {submitting ? 'Creating Account...' : 'Create Account'}
                        </button>
                        <Link
                            to="/driver/register"
                            className="flex items-center justify-center gap-2 w-full py-3 rounded-2xl border border-[#FF6B00] bg-[#FFF3EB] text-[#FF6B00] font-bold text-xs"
                        >
                            <Truck className="w-4 h-4" />
                            Rider / Driver? Register as Driver Here
                        </Link>
                    </form>
                )}

                <div className="mt-6 pt-5 border-t border-gray-100 flex items-center justify-between text-xs">
                    <Link to="/driver/register" className="inline-flex items-center gap-1.5 font-semibold text-[#FF6B00] hover:underline">
                        <Truck className="w-4 h-4" />
                        Become a KargaGo Driver
                    </Link>
                    <button
                        type="button"
                        onClick={() => setServerOpen(!serverOpen)}
                        className="inline-flex items-center gap-1 text-gray-500 hover:text-[#292929]"
                    >
                        <Server className="w-3.5 h-3.5" />
                        Server
                    </button>
                    <Link to="/admin" className="inline-flex items-center gap-1 text-gray-500 hover:text-[#292929]">
                        <ShieldCheck className="w-4 h-4" />
                        Admin
                    </Link>
                </div>
                {serverOpen && (
                    <div className="mt-3 p-3 rounded-2xl bg-[#F7F7F7] flex gap-2">
                        <input
                            type="url"
                            value={serverUrl}
                            onChange={(e) => setServerUrl(e.target.value)}
                            placeholder="https://kargago-api.onrender.com"
                            className="flex-1 bg-white rounded-xl px-3 py-1.5 text-xs border border-gray-200"
                        />
                        <button
                            type="button"
                            onClick={() => {
                                if (serverUrl.trim()) localStorage.setItem('kargago_api_url', serverUrl.trim());
                                else localStorage.removeItem('kargago_api_url');
                                setMessage('Server URL saved.');
                                setServerOpen(false);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#FF6B00] text-white text-xs font-bold"
                        >
                            Save
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
