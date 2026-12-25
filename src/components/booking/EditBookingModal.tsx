'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useAppDispatch } from '@/store/hooks';
import { updateBookingApi } from '@/store/bookingSlice';
import { Booking, BookingStatus, PaymentMode } from '@/types';
import { BoutiqueDatePicker } from '@/components/common/BoutiqueDatePicker';
import { BoutiqueAutocomplete } from '@/components/common/BoutiqueAutocomplete';
import dayjs, { Dayjs } from 'dayjs';
import { X, Save, User, Calendar, IndianRupee, Scissors } from 'lucide-react';
import { toast } from 'sonner';
import { logActivityAndNotify } from '@/lib/activityLogger';

interface EditBookingModalProps {
  booking: Booking | null;
  isOpen: boolean;
  onClose: () => void;
}

export function EditBookingModal({ booking, isOpen, onClose }: EditBookingModalProps) {
  const dispatch = useAppDispatch();

  const [customerName, setCustomerName] = useState(booking?.customer?.name || '');
  const [customerPhone, setCustomerPhone] = useState(booking?.customer?.phone || '');
  const [alternatePhone, setAlternatePhone] = useState(booking?.customer?.alternatePhone || '');
  const [address, setAddress] = useState(booking?.customer?.address || '');
  const [idProofNumber, setIdProofNumber] = useState(booking?.customer?.idProofNumber || '');
  const [pickupDate, setPickupDate] = useState(booking?.pickupDate || '');
  const [returnDate, setReturnDate] = useState(booking?.returnExpectedDate || '');
  const [rentAmount, setRentAmount] = useState<number>(Number(booking?.rentAmount || 0));
  const [securityDeposit, setSecurityDeposit] = useState<number>(Number(booking?.securityDeposit || 0));
  const [discount, setDiscount] = useState<number>(Number(booking?.discount || 0));
  const [advanceAmount, setAdvanceAmount] = useState<number>(Number(booking?.advanceAmount || 0));
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(booking?.paymentMode === 'CASH' ? 'CASH' : 'UPI');
  const [status, setStatus] = useState<BookingStatus>(booking?.status || 'CONFIRMED');
  const [alterationNotes, setAlterationNotes] = useState(booking?.alterationNotes || '');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isSaving) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen || !booking || typeof document === 'undefined') return null;

  const finalTotal = Math.max(0, Number(rentAmount || 0) + Number(securityDeposit || 0) - Number(discount || 0));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim()) {
      toast.error('Customer name and phone are required.');
      return;
    }
    if (!pickupDate || !returnDate) {
      toast.error('Pickup date and return date are required.');
      return;
    }
    if (returnDate < pickupDate) {
      toast.error('Return date cannot be before pickup date.');
      return;
    }

    setIsSaving(true);
    try {
      await dispatch(
        updateBookingApi({
          id: booking._id,
          customer: {
            name: customerName.trim(),
            phone: customerPhone.trim(),
            alternatePhone: alternatePhone.trim() || undefined,
            address: address.trim() || undefined,
            idProofNumber: idProofNumber.trim() || undefined,
          },
          pickupDate,
          returnExpectedDate: returnDate,
          rentAmount: Number(rentAmount || 0),
          securityDeposit: Number(securityDeposit || 0),
          discount: Number(discount || 0),
          advanceAmount: Number(advanceAmount || 0),
          finalTotal,
          paymentMode,
          status,
          alterationNotes: alterationNotes.trim() || undefined,
        })
      ).unwrap();

      toast.success(`Booking ${booking.bookingNumber} updated!`);
      void logActivityAndNotify({
        actionType: 'BOOKING_UPDATED',
        title: `Booking Updated • ${booking.bookingNumber}`,
        description: `Updated booking details (Pickup: ${pickupDate}, Return: ${returnDate}, Total: ₹${finalTotal.toLocaleString('en-IN')})`,
        choliId: booking.choliId,
        choliSku: booking.choliSku,
        choliName: booking.choliName,
        choliImage: booking.choliImage,
        bookingId: booking._id,
        bookingNumber: booking.bookingNumber,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        previousValue: booking.status,
        newValue: status,
      });
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update booking';
      toast.error(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={!isSaving ? onClose : undefined}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-[#072622] rounded-2xl sm:rounded-3xl border border-[#DFBD76]/50 shadow-2xl overflow-hidden my-auto max-h-[calc(100dvh-1rem)] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-[#032620] via-[#084C42] to-[#0D5C51] px-5 py-4 text-white flex items-center justify-between flex-shrink-0">
          <div>
            <h3 className="font-serif font-bold text-lg text-[#FAF6EC]">
              Edit Booking {booking.bookingNumber}
            </h3>
            <p className="text-[11px] text-stone-300">
              {booking.choliSku} • {booking.choliName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 text-xs sm:text-sm custom-scrollbar">
          {/* Customer Details */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px] text-[#084C42] dark:text-[#DFBD76]">
              <User className="w-3.5 h-3.5" />
              <span>Customer Details</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-[#78716C] dark:text-[#9BB5AF] block mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full py-2 px-3 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-xs sm:text-sm text-[#1C1917] dark:text-[#FAF6EC]"
                />
              </div>

              <div>
                <label className="text-[11px] text-[#78716C] dark:text-[#9BB5AF] block mb-1">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full py-2 px-3 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-xs sm:text-sm text-[#1C1917] dark:text-[#FAF6EC]"
                />
              </div>

              <div>
                <label className="text-[11px] text-[#78716C] dark:text-[#9BB5AF] block mb-1">
                  Alternate Phone
                </label>
                <input
                  type="tel"
                  value={alternatePhone}
                  onChange={(e) => setAlternatePhone(e.target.value)}
                  className="w-full py-2 px-3 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-xs sm:text-sm text-[#1C1917] dark:text-[#FAF6EC]"
                />
              </div>

              <div>
                <label className="text-[11px] text-[#78716C] dark:text-[#9BB5AF] block mb-1">
                  ID Proof Number
                </label>
                <input
                  type="text"
                  value={idProofNumber}
                  onChange={(e) => setIdProofNumber(e.target.value)}
                  className="w-full py-2 px-3 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-xs sm:text-sm text-[#1C1917] dark:text-[#FAF6EC]"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] text-[#78716C] dark:text-[#9BB5AF] block mb-1">
                Address
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full py-2 px-3 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-xs sm:text-sm text-[#1C1917] dark:text-[#FAF6EC]"
              />
            </div>
          </div>

          {/* Rental Dates */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px] text-[#084C42] dark:text-[#DFBD76]">
              <Calendar className="w-3.5 h-3.5" />
              <span>Rental Dates</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-[#78716C] dark:text-[#9BB5AF] block mb-1">
                  Pickup Date *
                </label>
                <div className="p-1.5 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38]">
                  <BoutiqueDatePicker
                    value={pickupDate ? dayjs(pickupDate) : null}
                    onChange={(newValue: Dayjs | null) => {
                      setPickupDate(newValue && newValue.isValid() ? newValue.format('YYYY-MM-DD') : '');
                    }}
                    inputSx={{ fontSize: '0.8125rem', py: 0.25, fontWeight: 700 }}
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] text-[#78716C] dark:text-[#9BB5AF] block mb-1">
                  Return Due Date *
                </label>
                <div className="p-1.5 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38]">
                  <BoutiqueDatePicker
                    value={returnDate ? dayjs(returnDate) : null}
                    onChange={(newValue: Dayjs | null) => {
                      setReturnDate(newValue && newValue.isValid() ? newValue.format('YYYY-MM-DD') : '');
                    }}
                    inputSx={{ fontSize: '0.8125rem', py: 0.25, fontWeight: 700 }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Financials */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px] text-[#084C42] dark:text-[#DFBD76]">
                <IndianRupee className="w-3.5 h-3.5" />
                <span>Financials &amp; Payment</span>
              </div>
              <span className="text-xs font-bold text-[#084C42] dark:text-[#DFBD76]">
                Total: ₹{finalTotal.toLocaleString('en-IN')}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-[11px] text-[#78716C] dark:text-[#9BB5AF] block mb-1">
                  Rent (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={rentAmount}
                  onChange={(e) => setRentAmount(Number(e.target.value) || 0)}
                  className="w-full py-2 px-3 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-xs sm:text-sm font-semibold text-[#1C1917] dark:text-[#FAF6EC]"
                />
              </div>

              <div>
                <label className="text-[11px] text-[#78716C] dark:text-[#9BB5AF] block mb-1">
                  Deposit (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={securityDeposit}
                  onChange={(e) => setSecurityDeposit(Number(e.target.value) || 0)}
                  className="w-full py-2 px-3 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-xs sm:text-sm font-semibold text-[#1C1917] dark:text-[#FAF6EC]"
                />
              </div>

              <div>
                <label className="text-[11px] text-[#78716C] dark:text-[#9BB5AF] block mb-1">
                  Discount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                  className="w-full py-2 px-3 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-xs sm:text-sm font-semibold text-[#1C1917] dark:text-[#FAF6EC]"
                />
              </div>

              <div>
                <label className="text-[11px] text-[#78716C] dark:text-[#9BB5AF] block mb-1">
                  Advance (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(Number(e.target.value) || 0)}
                  className="w-full py-2 px-3 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-xs sm:text-sm font-semibold text-[#1C1917] dark:text-[#FAF6EC]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <BoutiqueAutocomplete
                label="Order Status"
                value={status}
                onChange={(val) => setStatus(val as BookingStatus)}
                options={[
                  { value: 'CONFIRMED', label: 'CONFIRMED' },
                  { value: 'PICKED_UP', label: 'PICKED UP' },
                  { value: 'RETURNED', label: 'RETURNED' },
                  { value: 'CANCELLED', label: 'CANCELLED' },
                ]}
              />

              <BoutiqueAutocomplete
                label="Payment Mode"
                value={paymentMode}
                onChange={(val) => setPaymentMode(val as PaymentMode)}
                options={[
                  { value: 'UPI', label: 'UPI / QR' },
                  { value: 'CASH', label: 'Cash' },
                ]}
              />

              <div>
                <label className="text-[11px] text-[#78716C] dark:text-[#9BB5AF] flex items-center gap-1 mb-1">
                  <Scissors className="w-3 h-3 text-[#DFBD76]" />
                  <span>Alteration / Fitting Notes</span>
                </label>
                <input
                  type="text"
                  value={alterationNotes}
                  onChange={(e) => setAlterationNotes(e.target.value)}
                  placeholder="Optional fitting or alteration notes..."
                  className="w-full py-2 px-3 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-xs sm:text-sm text-[#1C1917] dark:text-[#FAF6EC]"
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#EADFC9] dark:border-[#1A3E38]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="py-2.5 px-5 rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] text-xs font-bold text-[#1C1917] dark:text-[#FAF6EC] hover:bg-stone-100 dark:hover:bg-[#0A2E28] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="py-2.5 px-5 rounded-xl bg-gradient-to-r from-[#084C42] to-[#0D6357] text-[#FAF6EC] border border-[#DFBD76]/50 text-xs font-bold flex items-center gap-1.5 shadow-md hover:opacity-95 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-[#DFBD76]" />
              <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
