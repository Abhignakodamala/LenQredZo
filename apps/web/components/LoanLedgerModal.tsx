'use client';
import React from 'react';

type LoanLedgerModalProps = {
  loan: any;
  onClose: () => void;
};

export default function LoanLedgerModal({ loan, onClose }: LoanLedgerModalProps) {
  if (!loan) return null;

  const fmt = (n?: number) => '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');
  const fmtDate = (d?: string) => {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      timeZone: 'Asia/Kolkata'
    });
  };

  const schemeCode =
    loan.frequency === 'daily' || loan.frequency === 'weekly'
      ? 'T.B.D.'
      : loan.frequency === 'lumpsum'
        ? 'C.D.'
        : 'S.T.B.D.';

  const yrShort = new Date(loan.createdAt || Date.now()).getFullYear().toString().slice(-2);
  const accountNo = loan.accountNo || `${schemeCode.replace(/\./g, '')} - ${loan.id}/${yrShort}`;

  const emis = [...(loan.emis || [])].sort(
    (a: any, b: any) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
  );
  const payments = [...(loan.payments || [])].sort(
    (a: any, b: any) => new Date(a.paidAt || a.createdAt).getTime() - new Date(b.paidAt || b.createdAt).getTime()
  );

  const firstEmiAmount = emis[0]?.amount || 0;
  const finalDueDate = emis.length > 0 ? emis[emis.length - 1].dueDate : loan.createdAt;
  const principalTotal = Number(loan.amount || 0);
  const installmentCount = Math.max(1, emis.length);
  const principalPerInstallment = Math.round(principalTotal / installmentCount);

  const primaryGuarantor = (loan.guarantors || [])[0];
  const customer = loan.customer || {};
  const companyName = loan.company?.name || 'LENQREDZO CAPITAL PRIVATE LIMITED';

  const ordinal = (n: number) => {
    if (n === 1) return '1st install';
    if (n === 2) return '2nd install';
    if (n === 3) return '3rd install';
    return `${n}th install`;
  };

  // Build running principal balance rows
  let runningPrincipalBalance = principalTotal;
  const ledgerRows = emis.map((emi: any, idx: number) => {
    const isPaid = emi.status === 'paid';
    const isLast = idx === emis.length - 1;
    const principalPortion = isLast
      ? Math.max(0, runningPrincipalBalance)
      : Math.min(principalPerInstallment, runningPrincipalBalance);
    const interestPortion = Math.max(0, Math.round(Number(emi.amount || 0) - principalPortion));

    if (isPaid) {
      runningPrincipalBalance = Math.max(0, runningPrincipalBalance - principalPortion);
    }

    const matchingPayment = payments[idx];
    const receiptNo = isPaid
      ? matchingPayment?.reference || `RCPT-${1000 + loan.id}-${idx + 1}`
      : '—';
    const rowDate = isPaid ? matchingPayment?.paidAt || emi.dueDate : emi.dueDate;

    return {
      sno: idx + 1,
      date: fmtDate(rowDate),
      particulars: ordinal(idx + 1),
      receiptNo,
      debit: emi.penalty && !emi.penaltyPaid ? fmt(emi.penalty) : '',
      credit: isPaid ? fmt(principalPortion) : '—',
      balance: isPaid ? fmt(runningPrincipalBalance) : fmt(runningPrincipalBalance),
      interest: isPaid ? fmt(interestPortion) : fmt(interestPortion),
      isPaid,
      rawTotal: Number(emi.amount || 0)
    };
  });

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.75)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      padding: '16px',
      backdropFilter: 'blur(3px)'
    }}>
      <div style={{
        background: '#ffffff',
        borderRadius: '14px',
        width: '100%',
        maxWidth: '920px',
        maxHeight: '92vh',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)'
      }}>
        {/* Top Action Bar */}
        <div style={{
          padding: '14px 20px',
          background: '#0f172a',
          color: 'white',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '18px' }}>📒</span>
            <span style={{ fontWeight: 700, fontSize: '14px' }}>
              {schemeCode} LOAN ACCOUNT LEDGER · {accountNo}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button
              onClick={() => window.print()}
              style={{
                background: '#2563eb',
                color: 'white',
                border: 'none',
                padding: '6px 14px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              🖨️ Print Ledger
            </button>
            <button
              onClick={onClose}
              style={{
                background: 'rgba(255,255,255,0.12)',
                color: '#e2e8f0',
                border: 'none',
                borderRadius: '50%',
                width: '28px',
                height: '28px',
                cursor: 'pointer',
                fontSize: '14px'
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Printable Physical Ledger Sheet */}
        <div style={{ padding: '24px', overflowY: 'auto', background: '#fffdf7', color: '#0f172a' }}>
          {/* Company Header */}
          <div style={{ textAlign: 'center', borderBottom: '2px solid #0f172a', paddingBottom: '10px', marginBottom: '14px' }}>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 900, letterSpacing: '0.6px', textTransform: 'uppercase' }}>
              {companyName}
            </h2>
            <div style={{
              display: 'inline-block',
              marginTop: '6px',
              padding: '3px 14px',
              background: '#0f172a',
              color: 'white',
              fontSize: '12px',
              fontWeight: 800,
              letterSpacing: '0.8px',
              borderRadius: '4px'
            }}>
              {schemeCode} LOAN ACCOUNT LEDGER
            </div>
          </div>

          {/* Account Particulars Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1.2fr 1fr',
            gap: '16px',
            marginBottom: '16px',
            fontSize: '12.5px',
            border: '1px solid #cbd5e1',
            borderRadius: '8px',
            padding: '12px 16px',
            background: '#ffffff'
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <div><strong style={{ color: '#475569' }}>Name:</strong> <span style={{ fontWeight: 700 }}>{customer.name || '—'}</span></div>
              <div><strong style={{ color: '#475569' }}>Address:</strong> {[customer.street || customer.address, customer.city].filter(Boolean).join(', ') || '—'}</div>
              <div><strong style={{ color: '#475569' }}>Cell:</strong> {customer.phone || '—'}</div>
              <div>
                <strong style={{ color: '#475569' }}>Surity:</strong>{' '}
                {primaryGuarantor
                  ? `${primaryGuarantor.name}${primaryGuarantor.relationship ? ` (${primaryGuarantor.relationship})` : ''}`
                  : '—'}
              </div>
              {primaryGuarantor && (
                <div><strong style={{ color: '#475569' }}>Surity Address / Cell:</strong> {[primaryGuarantor.address, primaryGuarantor.phone].filter(Boolean).join(' · ') || '—'}</div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <div><strong style={{ color: '#475569' }}>A/c. No.:</strong> <span style={{ fontWeight: 800, color: '#1e40af' }}>{accountNo}</span></div>
              <div><strong style={{ color: '#475569' }}>Loan Amount:</strong> <span style={{ fontWeight: 800 }}>{fmt(principalTotal)}/-</span></div>
              <div>
                <strong style={{ color: '#475569' }}>Instalments:</strong>{' '}
                <span style={{ fontWeight: 700 }}>
                  {loan.frequency === 'lumpsum' ? `1 × ${fmt(firstEmiAmount)}/- (CD Bullet)` : `${loan.tenure} × ${fmt(firstEmiAmount)}/-`}
                </span>
              </div>
              <div><strong style={{ color: '#475569' }}>Date:</strong> {fmtDate(loan.disbursedAt || loan.createdAt)}</div>
              <div><strong style={{ color: '#475569' }}>Due Date:</strong> {fmtDate(finalDueDate)}</div>
            </div>
          </div>

          {/* Ledger Table */}
          <div style={{ border: '1.5px solid #0f172a', borderRadius: '6px', overflow: 'hidden', background: '#ffffff' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
              <thead>
                <tr style={{ background: '#f1f5f9', borderBottom: '1.5px solid #0f172a', color: '#0f172a', fontWeight: 800, textAlign: 'left' }}>
                  <th style={{ padding: '8px 10px', borderRight: '1px solid #cbd5e1', width: '46px' }}>S.No.</th>
                  <th style={{ padding: '8px 10px', borderRight: '1px solid #cbd5e1' }}>DATE</th>
                  <th style={{ padding: '8px 10px', borderRight: '1px solid #cbd5e1' }}>PARTICULARS</th>
                  <th style={{ padding: '8px 10px', borderRight: '1px solid #cbd5e1' }}>Receipt No.</th>
                  <th style={{ padding: '8px 10px', borderRight: '1px solid #cbd5e1', textAlign: 'right' }}>DEBIT</th>
                  <th style={{ padding: '8px 10px', borderRight: '1px solid #cbd5e1', textAlign: 'right' }}>CREDIT</th>
                  <th style={{ padding: '8px 10px', borderRight: '1px solid #cbd5e1', textAlign: 'right' }}>BALANCE</th>
                  <th style={{ padding: '8px 10px', borderRight: '1px solid #cbd5e1', textAlign: 'right' }}>INTEREST</th>
                  <th style={{ padding: '8px 10px', textAlign: 'center' }}>Sign.</th>
                </tr>
              </thead>
              <tbody>
                {ledgerRows.map((r) => (
                  <tr key={r.sno} style={{ borderBottom: '1px solid #e2e8f0', background: r.isPaid ? '#f0fdf4' : '#ffffff' }}>
                    <td style={{ padding: '7px 10px', borderRight: '1px solid #e2e8f0', fontWeight: 600 }}>{r.sno}</td>
                    <td style={{ padding: '7px 10px', borderRight: '1px solid #e2e8f0' }}>{r.date}</td>
                    <td style={{ padding: '7px 10px', borderRight: '1px solid #e2e8f0', fontWeight: 600 }}>{r.particulars}</td>
                    <td style={{ padding: '7px 10px', borderRight: '1px solid #e2e8f0', fontFamily: 'monospace', fontSize: '11px' }}>{r.receiptNo}</td>
                    <td style={{ padding: '7px 10px', borderRight: '1px solid #e2e8f0', textAlign: 'right', color: '#dc2626' }}>{r.debit}</td>
                    <td style={{ padding: '7px 10px', borderRight: '1px solid #e2e8f0', textAlign: 'right', fontWeight: 700, color: r.isPaid ? '#15803d' : '#94a3b8' }}>
                      {r.credit}
                    </td>
                    <td style={{ padding: '7px 10px', borderRight: '1px solid #e2e8f0', textAlign: 'right', fontWeight: 700 }}>
                      {r.balance}
                    </td>
                    <td style={{ padding: '7px 10px', borderRight: '1px solid #e2e8f0', textAlign: 'right', color: '#1e40af', fontWeight: 600 }}>
                      {r.interest}
                    </td>
                    <td style={{ padding: '7px 10px', textAlign: 'center', fontSize: '11px', fontWeight: 700, color: r.isPaid ? '#15803d' : '#94a3b8' }}>
                      {r.isPaid ? '✓ Paid' : 'Due'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
