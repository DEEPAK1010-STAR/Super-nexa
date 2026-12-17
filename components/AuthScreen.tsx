
import React, { useState, useEffect, useRef } from 'react';
import { 
  auth, 
  googleProvider, 
} from '../firebase';
import { 
  signInWithPopup, 
  RecaptchaVerifier, 
  signInWithPhoneNumber, 
  type ConfirmationResult 
} from 'firebase/auth';

interface AuthScreenProps {
  onAuthSuccess: () => void;
}

const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthSuccess }) => {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSigningInWithGoogle, setIsSigningInWithGoogle] = useState(false);
  
  const recaptchaRef = useRef<HTMLDivElement>(null);
  const recaptchaVerifier = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    if (!recaptchaVerifier.current && recaptchaRef.current) {
      recaptchaVerifier.current = new RecaptchaVerifier(auth, recaptchaRef.current, {
        size: 'invisible',
        callback: () => {
          // reCAPTCHA solved
        }
      });
    }
    
    return () => {
      if (recaptchaVerifier.current) {
        recaptchaVerifier.current.clear();
        recaptchaVerifier.current = null;
      }
    };
  }, []);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber || !recaptchaVerifier.current) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      // Ensure phone number starts with +
      const formattedPhone = phoneNumber.startsWith('+') ? phoneNumber : `+${phoneNumber}`;
      const result = await signInWithPhoneNumber(auth, formattedPhone, recaptchaVerifier.current);
      setConfirmationResult(result);
    } catch (err: any) {
      console.error("OTP Send Error:", err);
      
      let friendlyMessage = "Failed to send OTP. Please check the number.";
      if (err.code === 'auth/operation-not-allowed') {
        friendlyMessage = "Phone Authentication is not enabled in the Firebase Console. Please enable it in 'Authentication > Sign-in method'.";
      } else if (err.code === 'auth/invalid-phone-number') {
        friendlyMessage = "The phone number provided is invalid. Please use E.164 format (e.g., +1234567890).";
      } else if (err.code === 'auth/too-many-requests') {
        friendlyMessage = "Too many requests. Please try again later.";
      }
      
      setError(friendlyMessage);
      // Reset reCAPTCHA on error
      if (recaptchaVerifier.current) {
        recaptchaVerifier.current.render().then(widgetId => {
          (window as any).grecaptcha.reset(widgetId);
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp || !confirmationResult) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      await confirmationResult.confirm(otp);
      onAuthSuccess();
    } catch (err: any) {
      console.error("OTP Verify Error:", err);
      setError("Invalid OTP code. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (isSigningInWithGoogle) return;
    setIsSigningInWithGoogle(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      onAuthSuccess();
    } catch (err: any) {
      if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') {
        console.error("Google Auth Error:", err);
        setError("Failed to connect with Google.");
      }
    } finally {
      setIsSigningInWithGoogle(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-[#050505] z-[100] flex flex-col items-center justify-center p-6 overflow-y-auto">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-[500px] h-[500px] bg-blue-600/10 blur-[150px] rounded-full animate-pulse"></div>
        <div className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] bg-indigo-600/10 blur-[150px] rounded-full animate-pulse delay-1000"></div>
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full h-full bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.05)_0%,transparent_70%)]"></div>
      </div>

      <div className="w-full max-w-md relative z-10">
        <div className="text-center mb-12 animate-in fade-in slide-in-from-top-8 duration-1000">
          <div className="relative w-24 h-24 mx-auto mb-8 flex items-center justify-center group">
            <div className="absolute inset-0 bg-blue-500/20 blur-3xl rounded-full animate-pulse group-hover:bg-blue-500/40 transition-all duration-700"></div>
            <div className="relative z-10 w-full h-full flex items-center justify-center">
              <svg className="w-20 h-20 drop-shadow-[0_0_30px_rgba(59,130,246,0.6)]" viewBox="0 0 24 24" fill="none">
                <path d="M12 2L3 7V17L12 22L21 17V7L12 2Z" className="stroke-blue-500" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"/>
                <path d="M12 6L7 9V15L12 18L17 15V9L12 6Z" className="stroke-blue-400/50" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round"/>
                <circle cx="12" cy="12" r="1.5" className="fill-white shadow-[0_0_20px_white] animate-pulse"/>
              </svg>
            </div>
          </div>
          <h1 className="text-4xl font-display font-black tracking-tighter text-white uppercase mb-3">
            NEXA <span className="text-blue-500">CORE</span>
          </h1>
          <p className="text-[10px] font-black text-neutral-500 tracking-[0.6em] uppercase">
            Neural Synchronization Protocol
          </p>
        </div>

        <div className="glass-panel rounded-[40px] p-10 shadow-2xl border-white/5 relative overflow-hidden group/panel animate-in fade-in slide-in-from-bottom-8 duration-1000 delay-200">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 via-transparent to-indigo-500/5 opacity-0 group-hover/panel:opacity-100 transition-opacity duration-1000"></div>
          
          {!confirmationResult ? (
            <form onSubmit={handleSendOtp} className="space-y-8 relative z-10">
              <div>
                <label className="block text-[10px] font-black text-neutral-600 uppercase tracking-[0.3em] mb-3 ml-1">
                  Neural Identity (Phone)
                </label>
                <div className="relative group/input">
                  <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none text-neutral-600 group-focus-within/input:text-blue-500 transition-colors">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
                  </div>
                  <input 
                    type="tel" 
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full bg-black/40 border border-white/5 focus:border-blue-500/30 rounded-2xl py-5 pl-14 pr-6 text-white placeholder:text-neutral-800 transition-all outline-none font-mono text-lg tracking-tight"
                    required
                  />
                </div>
              </div>

              <button 
                type="submit" 
                disabled={isLoading}
                className="w-full py-5 bg-blue-600 hover:bg-blue-500 text-white font-black text-[11px] uppercase tracking-[0.4em] rounded-2xl shadow-2xl shadow-blue-900/40 transition-all active:scale-[0.98] flex items-center justify-center gap-4 group/btn overflow-hidden relative"
              >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover/btn:translate-x-full transition-transform duration-1000"></div>
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
                ) : (
                  <>
                    <span className="relative z-10">Initiate Sync</span>
                    <svg className="w-4 h-4 relative z-10 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 7l5 5m0 0l-5 5m5-5H6" /></svg>
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-8 relative z-10">
              <div>
                <label className="block text-[10px] font-black text-neutral-600 uppercase tracking-[0.3em] mb-3 ml-1">
                  Resonance Validation Code
                </label>
                <div className="relative group/input">
                  <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none text-neutral-600 group-focus-within/input:text-blue-500 transition-colors">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
                  </div>
                  <input 
                    type="text" 
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="000000"
                    className="w-full bg-black/40 border border-white/5 focus:border-blue-500/30 rounded-2xl py-5 pl-14 pr-6 text-white placeholder:text-neutral-800 transition-all outline-none tracking-[1em] text-center font-black text-xl"
                    maxLength={6}
                    required
                  />
                </div>
              </div>

              <button 
                type="submit" 
                disabled={isLoading}
                className="w-full py-5 bg-blue-600 hover:bg-blue-500 text-white font-black text-[11px] uppercase tracking-[0.4em] rounded-2xl shadow-2xl shadow-blue-900/40 transition-all active:scale-[0.98] flex items-center justify-center gap-4 group/btn overflow-hidden relative"
              >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover/btn:translate-x-full transition-transform duration-1000"></div>
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
                ) : (
                  <>
                    <span className="relative z-10">Verify Resonance</span>
                    <svg className="w-4 h-4 relative z-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" /></svg>
                  </>
                )}
              </button>

              <button 
                type="button" 
                onClick={() => setConfirmationResult(null)}
                className="w-full text-[9px] font-black text-neutral-600 uppercase tracking-[0.4em] hover:text-blue-400 transition-colors"
              >
                Re-enter Identity
              </button>
            </form>
          )}

          {error && (
            <div className="mt-8 p-5 bg-red-500/5 border border-red-500/10 rounded-2xl animate-in fade-in zoom-in-95 duration-500">
              <p className="text-[10px] text-red-400 font-bold uppercase tracking-widest text-center leading-relaxed">{error}</p>
            </div>
          )}

          <div className="relative my-10">
            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-white/5"></div></div>
            <div className="relative flex justify-center text-[9px] font-black uppercase tracking-[0.4em]"><span className="bg-[#0a0a0a] px-6 text-neutral-700">Alternate Sync</span></div>
          </div>

          <button 
            onClick={handleGoogleSignIn}
            disabled={isSigningInWithGoogle}
            className="w-full py-5 bg-white hover:bg-neutral-100 text-black font-black text-[11px] uppercase tracking-[0.4em] rounded-2xl shadow-2xl transition-all active:scale-[0.98] flex items-center justify-center gap-4 group/google overflow-hidden relative"
          >
            {isSigningInWithGoogle ? (
              <div className="w-5 h-5 border-2 border-black/20 border-t-black rounded-full animate-spin"></div>
            ) : (
              <>
                <svg className="w-5 h-5 relative z-10" viewBox="0 0 24 24">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.66l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </svg>
                <span className="relative z-10">Google Sync</span>
              </>
            )}
          </button>
        </div>

        <div id="recaptcha-container" ref={recaptchaRef}></div>
        
        <div className="text-center mt-12 animate-in fade-in duration-1000 delay-500">
          <p className="text-[9px] font-black text-neutral-800 uppercase tracking-[0.5em] mb-2">
            Architected by Deepak Patil
          </p>
          <p className="text-[7px] font-bold text-neutral-900 uppercase tracking-[0.8em]">
            Elite Sentient Protocol v9.0
          </p>
        </div>
      </div>
    </div>
  );
};

export default AuthScreen;
