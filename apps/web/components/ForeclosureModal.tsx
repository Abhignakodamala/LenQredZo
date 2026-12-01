'use client';
import React, { useState } from 'react';
import { API_URL } from '@/lib/api';

type ForeclosureModalProps = {
  loan: any;
  onClose: () => void;
  onSuccess: (updatedLoan: any) => void;
};

export default function ForeclosureModal({ loan, onClose, onSuccess }: ForeclosureModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Unpaid calculations
  const allEmis = loan?.emis || [];
  const unpaidEmis = allEmis.filter((e: any) => e.status !== 'paid');
  const unpaidEmiTotal = unpaidEmis.reduce((s: number, e: any) => s + (e.amount - (e.paidAmount || 0)), 0);
  const unpaidPenaltyTotal = unpaidEmis.reduce((s: number, e: any) => s + (e.penaltyPaid ? 0 : (e.penalty || 0)), 0);

  // Early Closure Interest Rebate / Refund Calculations
  const totalScheduled = allEmis.reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
  const upfrontInterest = loan?.deductUpfront
    ? Math.max(0, Number(loan.amount || 0) - Number(loan.disbursedAmount ?? loan.amount) - Number(loan.processingFee || 0))
    : 0;
  const totalInterestPaidOrScheduled = loan?.deductUpfront
    ? upfrontInterest
    : Math.max(0, totalScheduled - Number(loan?.amount || 0));

  const startDt = new Date(loan?.disbursedAt || loan?.createdAt || Date.now());
  const sortedEmis = [...allEmis].sort((a: any, b: any) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  const fallbackDays = (loan?.tenure || 1) * (loan?.frequency === 'daily' ? 1 : loan?.frequency === 'weekly' ? 7 : 30);
  const maturityDt = sortedEmis.length > 0
    ? new Date(sortedEmis[sortedEmis.length - 1].dueDate)
    : new Date(startDt.getTime() + fallbackDays * 86400000);

  const todayDt = new Date();
  const totalLoanDays = Math.max(1, Math.round((maturityDt.getTime() - startDt.getTime()) / 86400000));
  const unusedDays = Math.max(0, Math.ceil((maturityDt.getTime() - todayDt.getTime()) / 86400000));
  const perDayInterest = totalInterestPaidOrScheduled / totalLoanDays;
  const fullUnusedInterest = Math.round(perDayInterest * unusedDays);

  const [rebateMode, setRebateMode] = useState<'unused_days' | 'flat_percent'>('unused_days');
  const [rebatePercent, setRebatePercent] = useState<string>(unusedDays > 0 ? '100' : '0');

  const computeRebate = (mode: 'unused_days' | 'flat_percent', pctStr: string) => {
    const pct = Math.max(0, Math.min(100, Number(pctStr) || 0));
    if (mode === 'unused_days') {
      return Math.round((fullUnusedInterest * pct) / 100);
    }
    return Math.round((totalInterestPaidOrScheduled * pct) / 100);
  };

  // Settlement Form State
  const [discount, setDiscount] = useState<string>(String(unusedDays > 0 ? fullUnusedInterest : 0));
  const [charges, setCharges] = useState<string>('0');
  const [method, setMethod] = useState<string>('cash');
  const [reference, setReference] = useState<string>('');
  const [remarks, setRemarks] = useState<string>(
    unpaidEmis.length === 0 ? 'Early payoff interest rebate refund' : 'Pre-closure lump sum settlement'
  );

  const handleRebateModeChange = (mode: 'unused_days' | 'flat_percent') => {
    setRebateMode(mode);
    const defaultPct = mode === 'unused_days' ? (unusedDays > 0 ? '100' : '0') : '20';
    setRebatePercent(defaultPct);
    setDiscount(String(computeRebate(mode, defaultPct)));
  };

  const handleRebatePercentChange = (pctStr: string) => {
    setRebatePercent(pctStr);
    setDiscount(String(computeRebate(rebateMode, pctStr)));
  };

  const discountNum = Number(discount) || 0;
  const chargesNum = Number(charges) || 0;

  const netBalanceAfterRebate = Math.round(unpaidEmiTotal + unpaidPenaltyTotal + chargesNum - discountNum);
  const isRefundToCustomer = netBalanceAfterRebate < 0;
  const refundToBorrower = isRefundToCustomer ? Math.abs(netBalanceAfterRebate) : 0;
  const calculatedSettlement = Math.max(0, netBalanceAfterRebate);
  const [customAmount, setCustomAmount] = useState<string>('');

  const finalSettlementAmount = customAmount !== '' ? Number(customAmount) : calculatedSettlement;

  const fmt = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (finalSettlementAmount <= 0 && unpaidEmiTotal > 0) {
      if (!confirm('The final settlement amount is ₹0. Are you sure you want to write off the remaining dues and close this loan?')) {
        return;
      }
    }

    if (method !== 'cash' && !reference.trim()) {
      setError(`A Transaction Reference / UTR ID is required for ${method.toUpperCase()} payments.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/loans/${loan.id}/foreclose`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          settlementAmount: finalSettlementAmount,
          discount: discountNum,
          charges: chargesNum,
          rebatePercent: Number(rebatePercent) || 0,
          unusedDays,
          refundToBorrower,
          method,
          reference: reference.trim(),
          remarks: remarks.trim()
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Failed to foreclose loan.');
        setSubmitting(false);
        return;
      }

      onSuccess(data.loan);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Network error while foreclosing loan.');
      setSubmitting(false);
    }
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.7)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '16px'
    }}>
      <div style={{
        background: 'white',
        borderRadius: '16px',
        width: '100%',
        maxWidth: '580px',
        maxHeight: '92vh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{
          padding: '18px 24px',
          borderBottom: '1px solid #e5e7eb',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: '#fef3c7'
        }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#92400e', display: 'flex', alignItems: 'center', gap: '8px' }}>
              ⚡ Foreclose / Pre-Close Loan
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#78350f' }}>
              Loan A/C: LN{1000 + loan.id} · {loan.customer?.name}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '18px',
              color: '#92400e',
              cursor: 'pointer',
              padding: '4px 8px',
              borderRadius: '6px'
            }}
          >
            ✕
          </button>
        </div>

        {/* Body Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflowY: 'auto' }}>
          <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>

            {error && (
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '10px 14px', fontSize: '13px', color: '#dc2626' }}>
                ⚠️ {error}
              </div>
            )}

            {/* Current Loan Dues Summary */}
            <div style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '14px 18px',
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '12px'
            }}>
              <div>
                <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>Unpaid EMIs</span>
                <span style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a' }}>{unpaidEmis.length} Installments</span>
              </div>
              <div>
                <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>EMI Dues</span>
                <span style={{ fontSize: '15px', fontWeight: 700, color: '#dc2626' }}>{fmt(unpaidEmiTotal)}</span>
              </div>
              <div>
                <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>Accrued Penalty</span>
                <span style={{ fontSize: '15px', fontWeight: 700, color: unpaidPenaltyTotal > 0 ? '#dc2626' : '#64748b' }}>
                  {fmt(unpaidPenaltyTotal)}
                </span>
              </div>
            </div>

            {/* Early Closure Interest Rebate / Refund Engine */}
            {totalInterestPaidOrScheduled > 0 && (
              <div style={{
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                borderRadius: '10px',
                padding: '14px 16px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <div>
                    <div style={{ fontSize: '12.5px', fontWeight: 800, color: '#1e3a8a' }}>
                      🎁 Early Closure Interest Rebate / Refund Calculator
                    </div>
                    <div style={{ fontSize: '11px', color: '#1d4ed8', marginTop: '2px' }}>
                      Total Interest: <strong>{fmt(totalInterestPaidOrScheduled)}</strong> · {totalLoanDays} days ({fmt(Math.round(perDayInterest))}/day) · Unused: <strong>{unusedDays} days</strong>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '4px', background: '#dbeafe', padding: '3px', borderRadius: '8px' }}>
                    <button
                      type="button"
                      onClick={() => handleRebateModeChange('unused_days')}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: rebateMode === 'unused_days' ? '#1e40af' : 'transparent',
                        color: rebateMode === 'unused_days' ? 'white' : '#1e3a8a'
                      }}
                    >
                      Unused Days
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRebateModeChange('flat_percent')}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: rebateMode === 'flat_percent' ? '#1e40af' : 'transparent',
                        color: rebateMode === 'flat_percent' ? 'white' : '#1e3a8a'
                      }}
                    >
                      X% of Interest
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr', gap: '10px', alignItems: 'center' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#1e3a8a', marginBottom: '3px' }}>
                      {rebateMode === 'unused_days' ? '% of Unused Interest to Return' : '% Rebate on Total Interest'}
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      value={rebatePercent}
                      onChange={(e) => handleRebatePercentChange(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '6px 10px',
                        borderRadius: '6px',
                        border: '1px solid #93c5fd',
                        fontSize: '13px',
                        fontWeight: 700,
                        boxSizing: 'border-box'
                      }}
                    />
                  </div>
                  <div style={{ background: 'white', padding: '8px 12px', borderRadius: '8px', border: '1px solid #dbeafe', fontSize: '11.5px', color: '#334155' }}>
                    {rebateMode === 'unused_days' ? (
                      <>
                        Formula: <strong>{fmt(Math.round(perDayInterest))}/day × {unusedDays} days</strong> = {fmt(fullUnusedInterest)} × {rebatePercent || 0}% = <strong style={{ color: '#15803d' }}>{fmt(discountNum)}</strong>
                      </>
                    ) : (
                      <>
                        Formula: <strong>{fmt(totalInterestPaidOrScheduled)} × {rebatePercent || 0}%</strong> = <strong style={{ color: '#15803d' }}>{fmt(discountNum)}</strong>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Pre-closure Adjustments */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>
                  Interest Rebate / Refund (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #d1d5db',
                    fontSize: '13px',
                    boxSizing: 'border-box'
                  }}
                />
                <span style={{ fontSize: '11px', color: '#64748b' }}>Auto-computed or manually adjustable</span>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>
                  Pre-Closure Admin Charges (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={charges}
                  onChange={(e) => setCharges(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #d1d5db',
                    fontSize: '13px',
                    boxSizing: 'border-box'
                  }}
                />
                <span style={{ fontSize: '11px', color: '#64748b' }}>Lender early-closure fee</span>
              </div>
            </div>

            {/* Final Settlement or Customer Refund Highlight */}
            <div style={{
              background: isRefundToCustomer ? '#fef3c7' : '#ecfdf5',
              border: `2px solid ${isRefundToCustomer ? '#f59e0b' : '#10b981'}`,
              borderRadius: '10px',
              padding: '14px 18px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <span style={{ fontSize: '12px', fontWeight: 700, color: isRefundToCustomer ? '#92400e' : '#065f46', textTransform: 'uppercase' }}>
                  {isRefundToCustomer
                    ? '💸 Interest Rebate Refund Payable to Borrower'
                    : 'Final Settlement Amount to Collect'}
                </span>
                <p style={{ margin: '2px 0 0', fontSize: '11px', color: isRefundToCustomer ? '#b45309' : '#047857' }}>
                  {isRefundToCustomer
                    ? 'All dues cleared! Return this interest rebate amount to customer.'
                    : 'Includes all remaining balance minus interest rebate'}
                </p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span style={{ fontSize: '22px', fontWeight: 800, color: isRefundToCustomer ? '#92400e' : '#065f46' }}>
                  {isRefundToCustomer ? fmt(refundToBorrower) : fmt(finalSettlementAmount)}
                </span>
              </div>
            </div>

            {/* Payment Mode & Reference */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>
                  Settlement Payment Mode *
                </label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #d1d5db',
                    fontSize: '13px',
                    background: 'white'
                  }}
                >
                  <option value="cash">Cash (Counter / Field)</option>
                  <option value="upi">UPI (GPay / PhonePe / Paytm)</option>
                  <option value="bank_transfer">Bank Transfer (IMPS / NEFT)</option>
                  <option value="cheque">Cheque</option>
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>
                  Reference / UTR / Cheque No {method !== 'cash' ? '*' : '(Optional)'}
                </label>
                <input
                  type="text"
                  placeholder={method === 'cash' ? 'Optional note' : '12-digit UTR or Txn ID'}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #d1d5db',
                    fontSize: '13px'
                  }}
                />
              </div>
            </div>

            {/* Remarks */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>
                Closure Remarks / Notes
              </label>
              <input
                type="text"
                placeholder="e.g. Lump sum pre-closure requested by borrower"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid #d1d5db',
                  fontSize: '13px'
                }}
              />
            </div>

            {/* Legal Notice */}
            <div style={{
              background: '#f8fafc',
              border: '1px dashed #cbd5e1',
              borderRadius: '6px',
              padding: '10px 12px',
              fontSize: '11px',
              color: '#475569',
              lineHeight: 1.4
            }}>
              ℹ️ <strong>Permanent Action:</strong> Clicking "Confirm Foreclosure & Settle" will mark all {unpaidEmis.length} unpaid installments as paid, record the settlement payment in the company ledger, set the loan status to <strong>Completed</strong>, and immediately unlock the official <strong>No-Objection Certificate (NOC)</strong>.
            </div>

          </div>

          {/* Modal Actions */}
          <div style={{
            padding: '16px 24px',
            borderTop: '1px solid #e5e7eb',
            background: '#f8fafc',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '12px'
          }}>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                padding: '8px 16px',
                borderRadius: '6px',
                border: '1px solid #d1d5db',
                background: 'white',
                color: '#374151',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: '8px 20px',
                borderRadius: '6px',
                border: 'none',
                background: '#059669',
                color: 'white',
                fontSize: '13px',
                fontWeight: 700,
                cursor: submitting ? 'not-allowed' : 'pointer',
                opacity: submitting ? 0.7 : 1,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              {submitting
                ? 'Settling...'
                : isRefundToCustomer
                  ? `💸 Return ${fmt(refundToBorrower)} Rebate & Close`
                  : `✓ Settle ${fmt(finalSettlementAmount)} & Close Loan`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
