import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Heart,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';

interface AuthAccountModalProps {
  open: boolean;
  savedCount: number;
  onClose: () => void;
  onOpenAdmin: () => void;
}

export function AuthAccountModal({
  open,
  savedCount,
  onClose,
  onOpenAdmin,
}: AuthAccountModalProps) {
  const {
    user,
    authReady,
    authBusy,
    authError,
    isAdmin,
    profile,
    privateContact,
    cloudInquiries,
    clearAuthError,
    signInWithGoogle,
    signOutUser,
    savePrivateContact,
  } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (profile?.displayName) setDisplayName(profile.displayName);
    else if (user?.displayName) setDisplayName(user.displayName);
  }, [profile, user]);

  useEffect(() => {
    if (privateContact) {
      setPhone(privateContact.phone || '');
      setCity(privateContact.city || '');
      setAddress(privateContact.address || '');
    }
  }, [privateContact]);

  if (!open) return null;

  const handleSaveDetails = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setSavedNotice(false);
    try {
      await savePrivateContact({ displayName, phone, city, address });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/55"
          onClick={onClose}
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 12 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 bg-white border border-neutral-200 max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl"
        >
          {/* Header */}
          <div className="px-6 py-5 border-b border-neutral-200 flex items-center justify-between bg-[#F8F9FA]">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8B1E24]">
                Modern Cloth Store · Patron Session
              </p>
              <h2 className="font-serif text-xl font-semibold text-[#1E1E24] mt-0.5">
                {user ? 'My Patron Account' : 'Sign In or Create Account'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close account modal"
              className="p-1.5 text-[#6C757D] hover:text-[#1E1E24]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 space-y-6">
            {authError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
                <span>{authError}</span>
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="text-rose-900 font-semibold underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            {!authReady ? (
              <div className="py-10 text-center text-sm text-[#6C757D]">
                Checking patron session...
              </div>
            ) : !user ? (
              <div className="space-y-6">
                <div className="bg-[#F8F9FA] border border-neutral-200 p-5 space-y-2.5">
                  <h3 className="text-sm font-bold text-[#1E1E24]">
                    Seamless Login &amp; New Patron Registration
                  </h3>
                  <p className="text-xs text-[#6C757D] leading-relaxed">
                    Sign in or register instantly with your Google account. Your saved fabrics,
                    contact preferences, and Jashore showroom inquiries stay synced across all your
                    devices.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void signInWithGoogle()}
                  className="w-full py-3.5 px-5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.15em] transition-colors inline-flex items-center justify-center gap-2.5 disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{authBusy ? 'Connecting...' : 'Continue with Google'}</span>
                </button>

                <p className="text-[11px] text-center text-[#6C757D]">
                  First-time patrons are registered automatically upon verified Google sign-in.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* User Identity Header */}
                <div className="flex items-center justify-between gap-4 p-4 bg-[#F8F9FA] border border-neutral-200">
                  <div className="flex items-center gap-3.5 min-w-0">
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={profile?.displayName || user.displayName || 'Patron'}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-full object-cover border border-neutral-300 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-[#1E1E24] text-white flex items-center justify-center shrink-0">
                        <UserIcon className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-bold text-[#1E1E24] truncate">
                          {profile?.displayName || user.displayName || 'Patron'}
                        </p>
                        {isAdmin && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#8B1E24] text-white text-[10px] font-bold uppercase tracking-wider">
                            <ShieldCheck className="w-3 h-3" />
                            Admin
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#6C757D] flex items-center gap-1.5 truncate mt-0.5">
                        <Mail className="w-3 h-3 shrink-0" />
                        <span className="truncate">{user.email}</span>
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void signOutUser()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 border border-neutral-300 bg-white hover:border-[#1E1E24] text-xs font-semibold text-[#1E1E24] shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>

                {/* Quick Stats */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="border border-neutral-200 p-3.5 flex items-center gap-3">
                    <Heart className="w-4 h-4 text-[#8B1E24] shrink-0" />
                    <div>
                      <span className="block text-sm font-bold text-[#1E1E24] tabular-nums">
                        {savedCount}
                      </span>
                      <span className="block text-[11px] text-[#6C757D]">Cloud Saved Items</span>
                    </div>
                  </div>
                  <div className="border border-neutral-200 p-3.5 flex items-center gap-3">
                    <MessageSquare className="w-4 h-4 text-[#8B1E24] shrink-0" />
                    <div>
                      <span className="block text-sm font-bold text-[#1E1E24] tabular-nums">
                        {cloudInquiries.length}
                      </span>
                      <span className="block text-[11px] text-[#6C757D]">Showroom Inquiries</span>
                    </div>
                  </div>
                </div>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdmin();
                    }}
                    className="w-full py-2.5 px-4 bg-[#1E1E24] hover:bg-[#8B1E24] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors"
                  >
                    Open Super Admin Settings
                  </button>
                )}

                {/* Patron Profile & Private Contact Form */}
                <form onSubmit={handleSaveDetails} className="space-y-3.5 pt-2 border-t border-neutral-200">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E1E24]">
                      Saved Patron Contact Details
                    </h3>
                    {savedNotice && (
                      <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Saved
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#6C757D] mb-1">
                        Display Name
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full px-3 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#6C757D] mb-1">
                        Phone / WhatsApp
                      </label>
                      <div className="relative">
                        <Phone className="w-3.5 h-3.5 text-[#6C757D] absolute left-3 top-2.5" />
                        <input
                          type="tel"
                          maxLength={40}
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+880 17XX-XXXXXX"
                          className="w-full pl-8 pr-3 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#6C757D] mb-1">
                        City / District
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Jashore"
                        className="w-full px-3 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#6C757D] mb-1">
                        Delivery / Home Address
                      </label>
                      <div className="relative">
                        <MapPin className="w-3.5 h-3.5 text-[#6C757D] absolute left-3 top-2.5" />
                        <input
                          type="text"
                          maxLength={300}
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="Street, area..."
                          className="w-full pl-8 pr-3 py-2 border border-neutral-300 text-sm focus:outline-none focus:border-[#8B1E24]"
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="w-full py-2.5 bg-[#8B1E24] hover:bg-[#72161B] text-white text-xs font-bold uppercase tracking-[0.14em] transition-colors disabled:opacity-60"
                  >
                    {savingProfile ? 'Saving...' : 'Save Patron Details'}
                  </button>
                </form>

                {/* Recent Inquiries */}
                {cloudInquiries.length > 0 && (
                  <div className="pt-3 border-t border-neutral-200 space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#1E1E24]">
                      Your Recent Showroom Inquiries
                    </h3>
                    <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                      {cloudInquiries.slice(0, 5).map((inq) => (
                        <div
                          key={inq.id}
                          className="bg-[#F8F9FA] border border-neutral-200 p-3 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#1E1E24] truncate">
                              {inq.subject}
                            </span>
                            <span className="px-2 py-0.5 bg-white border border-neutral-300 text-[10px] font-bold uppercase tracking-wider text-[#8B1E24] shrink-0">
                              {inq.status}
                            </span>
                          </div>
                          <p className="text-[#6C757D] line-clamp-2">{inq.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
