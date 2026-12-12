'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Booking, PaymentMode } from '@/types';
import { CreditCard, Banknote, QrCode, CheckCircle2, X } from 'lucide-react';

export function formatBookingPaymentModes(
  booking: Pick<Booking, 'paymentMode' | 'remainingPaymentMode' | 'advanceAmount' | 'paymentStatus'>
): string {
  const adv = booking.advanceAmount ?? 0;
  if (
    booking.remainingPaymentMode &&
    booking.remainingPaymentMode !== booking.paymentMode &&
    adv > 0 &&
    booking.paymentStatus === 'CLEARED'
  ) {
    return `${booking.paymentMode} (Adv) + ${booking.remainingPaymentMode} (Bal)`;
  }
  return booking.paymentMode || 'UPI';
}

interface PaymentClearModalProps {
  booking: Booking | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (booking: Booking, selectedMode: PaymentMode) => void;
}

export function PaymentClearModal({
  booking,
  isOpen,
  onClose,
  onConfirm,
}: PaymentClearModalProps) {
  const [selectedMode, setSelectedMode] = useState<PaymentMode | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !booking || typeof document === 'undefined') return null;

  const activeMode: PaymentMode = selectedMode ?? (booking.paymentMode === 'CASH' ? 'CASH' : 'UPI');

  const advancePaid = booking.paymentStatus === 'PARTIAL' ? Number(booking.advanceAmount || 0) : 0;
  const remainingAmount = Math.max(0, Number(booking.finalTotal || 0) - advancePaid);

  const modalContent = (
    <div
      className="fixed inset-0 z-[100000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-md bg-white dark:bg-[#072622] rounded-3xl border border-[#DFBD76]/50 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-[#032620] via-[#084C42] to-[#0D5C51] px-5 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-5 h-5 text-[#DFBD76]" />
            <div>
              <h3 className="font-serif font-bold text-base text-[#FAF6EC]">
                Confirm Full Payment
              </h3>
              <p className="text-[11px] text-stone-300 font-mono">
                {booking.bookingNumber} • {booking.customer.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] space-y-1.5 text-xs">
            {advancePaid > 0 && (
              <div className="flex items-center justify-between text-[#78716C] dark:text-[#9BB5AF]">
                <span>Advance Paid ({booking.paymentMode}):</span>
                <strong className="text-emerald-700 dark:text-emerald-400">
                  ₹{advancePaid.toLocaleString('en-IN')}
                </strong>
              </div>
            )}
            <div className="flex items-center justify-between text-sm font-bold text-[#084C42] dark:text-[#DFBD76]">
              <span>{advancePaid > 0 ? 'Remaining Balance to Collect:' : 'Total Amount to Collect:'}</span>
              <span className="font-serif text-lg">₹{remainingAmount.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-[#78716C] dark:text-[#9BB5AF] block">
              Select Payment Mode for {advancePaid > 0 ? 'Remaining Balance' : 'Full Payment'}
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSelectedMode('UPI')}
                className={`p-3.5 rounded-2xl border-2 flex flex-col items-center gap-1.5 font-bold text-xs transition-all cursor-pointer ${
                  activeMode === 'UPI'
                    ? 'border-[#084C42] bg-[#084C42]/10 text-[#084C42] dark:border-[#DFBD76] dark:bg-[#DFBD76]/15 dark:text-[#DFBD76] shadow-sm'
                    : 'border-[#EADFC9] dark:border-[#1A3E38] text-[#78716C] dark:text-[#9BB5AF] hover:border-[#DFBD76]/60'
                }`}
              >
                <QrCode className="w-5 h-5" />
                <span>UPI / QR</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedMode('CASH')}
                className={`p-3.5 rounded-2xl border-2 flex flex-col items-center gap-1.5 font-bold text-xs transition-all cursor-pointer ${
                  activeMode === 'CASH'
                    ? 'border-[#084C42] bg-[#084C42]/10 text-[#084C42] dark:border-[#DFBD76] dark:bg-[#DFBD76]/15 dark:text-[#DFBD76] shadow-sm'
                    : 'border-[#EADFC9] dark:border-[#1A3E38] text-[#78716C] dark:text-[#9BB5AF] hover:border-[#DFBD76]/60'
                }`}
              >
                <Banknote className="w-5 h-5" />
                <span>Cash</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] text-xs font-bold text-[#1C1917] dark:text-[#FAF6EC] hover:bg-stone-100 dark:hover:bg-[#0A2E28] transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const modeToConfirm = activeMode;
                setSelectedMode(null);
                onConfirm(booking, modeToConfirm);
              }}
              className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-md active:scale-95 transition-all cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Mark Paid ({activeMode})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
