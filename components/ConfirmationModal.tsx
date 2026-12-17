
import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface ConfirmationModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
}

const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  isOpen,
  title,
  message,
  onConfirm,
  onCancel,
  confirmText = "Confirm",
  cancelText = "Cancel",
  isDestructive = true
}) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onCancel}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
          />
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 20 }}
            className="relative w-full max-w-sm glass-panel border border-white/10 rounded-[40px] p-10 shadow-2xl overflow-hidden group"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-red-500/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-1000" />
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-red-500/30 to-transparent" />
            
            <div className="w-16 h-16 bg-red-500/10 rounded-3xl flex items-center justify-center mb-8 mx-auto">
              <svg className="w-8 h-8 text-red-500 drop-shadow-[0_0_10px_rgba(239,68,68,0.5)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>

            <h3 className="text-xl font-display font-black text-white uppercase tracking-tighter text-center mb-4">
              {title}
            </h3>
            <p className="text-neutral-500 text-[10px] font-black uppercase tracking-[0.3em] leading-relaxed text-center mb-10">
              {message}
            </p>
            
            <div className="flex flex-col gap-4">
              <button
                onClick={onConfirm}
                className={`w-full py-5 rounded-2xl font-black uppercase tracking-[0.4em] text-[11px] transition-all relative overflow-hidden group/btn ${
                  isDestructive 
                    ? 'bg-red-600 text-white hover:bg-red-500 shadow-2xl shadow-red-900/40' 
                    : 'bg-blue-600 text-white hover:bg-blue-500 shadow-2xl shadow-blue-900/40'
                }`}
              >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover/btn:translate-x-full transition-transform duration-1000"></div>
                <span className="relative z-10">{confirmText}</span>
              </button>
              <button
                onClick={onCancel}
                className="w-full py-5 rounded-2xl font-black uppercase tracking-[0.4em] text-[11px] text-neutral-600 hover:text-white hover:bg-white/5 transition-all"
              >
                {cancelText}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default ConfirmationModal;
