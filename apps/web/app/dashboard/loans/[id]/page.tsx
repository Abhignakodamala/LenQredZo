'use client';
import { useState, useEffect, useRef } from 'react';
import { useParams, useRouter} from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import { getAuthUser } from '@/lib/authUser';
import { API_URL } from '@/lib/api';
import { buildInAppWhatsAppPath } from '@/lib/whatsapp';
import Script from 'next/script';
import SanctionLetterModal from '@/components/SanctionLetterModal';
import NocModal from '@/components/NocModal';
import ForeclosureModal from '@/components/ForeclosureModal';
import LoanDisbursalModal from '@/components/LoanDisbursalModal';
import DisbursalVoucherModal from '@/components/DisbursalVoucherModal';
import SetupAutoPayModal from '@/components/SetupAutoPayModal';
import MandateCertificateModal from '@/components/MandateCertificateModal';
import GenerateLegalNoticeModal from '@/components/GenerateLegalNoticeModal';
import LegalNoticeViewModal from '@/components/LegalNoticeViewModal';
import LogFieldVisitModal from '@/components/LogFieldVisitModal';
import LoanRestructureModal from '@/components/LoanRestructureModal';
import RestructureAddendumModal from '@/components/RestructureAddendumModal';
import PreDebitNotificationModal from '@/components/PreDebitNotificationModal';
import LoanLedgerModal from '@/components/LoanLedgerModal';

type LoanDetail = {
  id: number;
  type: string;
  amount: number;
  disbursedAmount?: number;
  disbursedAt?: string;
  disbursalVoucher?: any;
  mandate?: any;
  latestLegalNotice?: any;
  latestRestructuringAddendum?: any;
  emiAmount: number;
  outstandingAmount?: number;
  customer?: {
    id: number;
    name: string;
    phone?: string;
    aadhar?: string;
    pan?: string;
    address?: string;
    city?: string;
    street?: string;
    bankName?: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    bankAccountStatus?: string;
    bankBeneficiaryName?: string;
    bankNameMatchScore?: number;
  };
  company?: { id: number; name: string; phone?: string; email?: string };
  createdAt: string;
  updatedAt?: string;
  status: string;
  interestType?: string;
  interestRate?: number;
  frequency?: string;
  tenure?: number;
  processingFee?: number;
  penaltyType?: string;
  penaltyValue?: number;
  deductUpfront?: boolean;
  emis?: Array<{ id: number; dueDate: string; amount: number; status: string; paidAmount?: number; paidAt?: string; penalty?: number; penaltyPaid?: boolean }>;
  payments?: Array<{ id: number; amount: number; method?: string; reference?: string; verified?: boolean; paidAt?: string }>;
  guarantors?: Array<{ id: number; name: string; phone?: string; relationship?: string; aadhar?: string; pan?: string; type?: string; address?: string }>;
  cEntries?: Array<{ code: string; number: string; name: string; status: 'not_used' | 'used' }>;
  accountNo?: string | null;
};

type AuthUser = { userId: number; role: string; companyId: number | null; branchId: number | null } | null;

export default function LoanDetailPage() {
  const params = useParams();
  const id = params?.id;
  const router = useRouter();
  const [loan, setLoan] = useState<LoanDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<AuthUser>(null);
  const [deleting, setDeleting] = useState(false);
  const [sendingLinkFor, setSendingLinkFor] = useState<number | null>(null);
  const [showSanctionLetter, setShowSanctionLetter] = useState(false);
  const [showNocModal, setShowNocModal] = useState(false);
  const [showForeclosureModal, setShowForeclosureModal] = useState(false);
  const [showLedgerModal, setShowLedgerModal] = useState(false);
  const [showDisburseModal, setShowDisburseModal] = useState(false);
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [activeVoucher, setActiveVoucher] = useState<any>(null);
  const [showAutoPayModal, setShowAutoPayModal] = useState(false);
  const [showMandateCertModal, setShowMandateCertModal] = useState(false);
  const [debitingEmiId, setDebitingEmiId] = useState<number | null>(null);
  const [showGenerateNoticeModal, setShowGenerateNoticeModal] = useState(false);
  const [showViewNoticeModal, setShowViewNoticeModal] = useState(false);
  const [activeLegalNotice, setActiveLegalNotice] = useState<any>(null);
  const [showVisitModal, setShowVisitModal] = useState(false);
  const [showRestructureModal, setShowRestructureModal] = useState(false);
  const [showAddendumModal, setShowAddendumModal] = useState(false);
  const [activeAddendum, setActiveAddendum] = useState<any>(null);
  const [showPreDebitModal, setShowPreDebitModal] = useState(false);
  const [guarantorModalOpen, setGuarantorModalOpen] = useState(false);
  const [savingGuarantor, setSavingGuarantor] = useState(false);
  const [cFormOpen, setCFormOpen] = useState<'add' | number | null>(null);
  const [cNumber, setCNumber] = useState('');
  const [cName, setCName] = useState('');
  const [cStatus, setCStatus] = useState<'not_used' | 'used'>('not_used');
  const [savingC, setSavingC] = useState(false);
  const [cError, setCError] = useState('');
  const [cDropdownOpen, setCDropdownOpen] = useState(false);
  const cSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (cSectionRef.current && !cSectionRef.current.contains(e.target as Node)) {
        setCDropdownOpen(false);
        setCFormOpen(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);
  const [guarantorForm, setGuarantorForm] = useState({
    name: '',
    relationship: 'Family / Relative',
    phone: '',
    aadhar: '',
    pan: '',
    address: '',
    city: '',
    employmentType: 'Salaried',
    grossAnnualIncome: '',
    consentGiven: true
  });
  useEffect(() => { setMe(getAuthUser()); }, []);
  const canDelete = me && ['owner', 'admin', 'Super Admin', 'branch_manager'].includes(me.role);
  const canDisburse = me && ['owner', 'admin', 'Super Admin', 'branch_manager', 'loan_officer'].includes(me.role);

  const deleteLoan = async () => {
    if (!loan) return;
    if (!confirm(`Delete loan LN${1000 + loan.id}? This removes its EMIs, payments and guarantors. This cannot be undone.`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_URL}/api/loans/${loan.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }
      });
      const data = await res.json();
      if (!res.ok) { alert(data.message || 'Could not delete'); setDeleting(false); return; }
      router.push('/dashboard/loans');
    } catch (err) {
      console.error(err);
      alert('Server error. Please try again.');
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (!id) return;

    const loadLoan = async () => {
      try {
        const res = await fetch(`${API_URL}/api/loans/${id}`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }
        });
        const data = await res.json();
        setLoan(data && data.id ? data : null);
      } catch (err) {
        console.error(err);
      }
      setLoading(false);
    };

    loadLoan();
  }, [id]);

  const fmt = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN');
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const fmtDateTimeIST = (d: string) => d
    ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })
    : '—';

  const paidEmis = loan?.emis?.filter((e) => e.status === 'paid').length || 0;
  const totalEmis = loan?.emis?.length || 0;
  const progressPct = totalEmis > 0 ? Math.round((paidEmis / totalEmis) * 100) : 0;

  const guarantorTypeLabel = (t: string) => {
    if (t === 'co-signer') return 'Co-signer';
    if (t === 'nominee') return 'Nominee';
    return 'Guarantor';
  };

  const guarantorTypeBadgeStyle = (t: string) => ({
    padding: '2px 10px',
    borderRadius: '20px',
    fontSize: '11px',
    fontWeight: 600,
    background: t === 'co-signer' ? '#fef3c7' : t === 'nominee' ? '#f3e8ff' : '#dbeafe',
    color: t === 'co-signer' ? '#92400e' : t === 'nominee' ? '#6b21a8' : '#1e40af',
  });

  const maskAadhaar = (a: string) => a ? '****-****-' + a.slice(-4) : '—';

  const handleExecuteAutoDebit = async (emi: any) => {
    if (!loan) return;
    const confirmed = window.confirm(
      `⚡ TRIGGER 1-CLICK AUTOPAY DEBIT?\n\n• Amount: ${fmt(emi.amount - (emi.paidAmount || 0))}\n• Borrower: ${loan.customer?.name}\n• Mandate UMN: ${loan.mandate?.umn}\n• NPCI Direct Bank Debit\n\nProceed to auto-debit this EMI now?`
    );
    if (!confirmed) return;

    setDebitingEmiId(emi.id);
    try {
      const res = await fetch(`${API_URL}/api/payments/mandates/execute-debit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          loanId: loan.id,
          emiId: emi.id
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || data.message || 'Auto-debit execution failed');
        return;
      }

      alert(`✅ AutoPay Success!\n\n${data.message}\n\nNPCI Txn Ref: ${data.reference}`);

      // Reload loan
      const fresh = await fetch(`${API_URL}/api/loans/${id}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }
      });
      const freshData = await fresh.json();
      setLoan(freshData);
    } catch (err: any) {
      console.error(err);
      alert('Network error while executing auto-debit.');
    } finally {
      setDebitingEmiId(null);
    }
  };

  const handleSendPaymentLink = async (emi: any) => {
    if (!loan) return;
    setSendingLinkFor(emi.id);

    try {
      const res = await fetch(`${API_URL}/api/payments/send-payment-link`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify({
          loanId: loan.id,
          emiId: emi.id
        })
      });
      const data = await res.json();

      if (!res.ok) {
        alert(data.error || 'Failed to generate payment link.');
        setSendingLinkFor(null);
        return;
      }

      // 1. Copy link to clipboard as an instant fallback
      if (typeof navigator !== 'undefined' && navigator.clipboard && data.paymentLink) {
        await navigator.clipboard.writeText(data.paymentLink);
      }

      // 2. If automated Meta API is configured
      if (data.whatsappSent) {
        alert(
          `✅ WhatsApp message delivered automatically to ${data.customerName} (${data.phone})!\n\nPayment Link:\n${data.paymentLink}\n\n(Link is also copied to your clipboard as backup)`
        );
      } else {
        // 3. Route into LenQredzo's built-in WhatsApp CRM composer
        router.push(buildInAppWhatsAppPath({
          customerId: loan.customer?.id,
          name: data.customerName || loan.customer?.name,
          phone: data.phone || loan.customer?.phone,
          loanId: loan.id,
          text: data.formattedMessage,
          messageType: 'pending_emi'
        }));
      }
    } catch (err) {
      console.error(err);
      alert('Network error while generating payment link.');
    } finally {
      setSendingLinkFor(null);
    }
  };

  const handleSaveGuarantor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guarantorForm.name.trim() || !guarantorForm.phone.trim()) {
      alert('Guarantor full name and phone number are required.');
      return;
    }
    setSavingGuarantor(true);
    try {
      const res = await fetch(`${API_URL}/api/loans/${id}/guarantors`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token') || ''}`
        },
        body: JSON.stringify(guarantorForm)
      });
      const data = await res.json();
      if (res.ok) {
        setGuarantorModalOpen(false);
        setGuarantorForm({
          name: '',
          relationship: 'Family / Relative',
          phone: '',
          aadhar: '',
          pan: '',
          address: '',
          city: '',
          employmentType: 'Salaried',
          grossAnnualIncome: '',
          consentGiven: true
        });
        // Reload loan data
        const fresh = await fetch(`${API_URL}/api/loans/${id}`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }
        });
        const freshData = await fresh.json();
        setLoan(freshData);
      } else {
        alert(data.message || 'Failed to attach guarantor');
      }
    } catch (err: any) {
      alert(err.message || 'Error saving guarantor');
    } finally {
      setSavingGuarantor(false);
    }
  };

  const handleDeleteGuarantor = async (guarantorId: number) => {
    if (!confirm('Are you sure you want to remove this guarantor from the loan?')) return;
    try {
      const res = await fetch(`${API_URL}/api/loans/${id}/guarantors/${guarantorId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }
      });
      if (res.ok) {
        const fresh = await fetch(`${API_URL}/api/loans/${id}`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }
        });
        const freshData = await fresh.json();
        setLoan(freshData);
      } else {
        alert('Failed to delete guarantor');
      }
    } catch (err) {
      console.error(err);
    }
  };

  if (loading) return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f9fafb' }}>
      <Sidebar />
      <div style={{ marginLeft: '220px', flex: 1, padding: '24px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: '#6b7280' }}>Loading loan details...</p>
      </div>
    </div>
  );

  if (!loan) return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f9fafb' }}>
      <Sidebar />
      <div style={{ marginLeft: '220px', flex: 1, padding: '24px' }}>
        <button onClick={() => router.push('/dashboard/loans')} style={{ background: 'none', border: 'none', color: '#1e40af', cursor: 'pointer', fontSize: '14px', marginBottom: '16px' }}>← Back</button>
        <p style={{ color: '#6b7280' }}>Loan not found.</p>
      </div>
    </div>
  );

  const outstanding = loan.emis?.filter((e) => e.status !== 'paid').reduce((s, e) => s + (e.amount - (e.paidAmount || 0)), 0) || 0;

  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#f9fafb' }}>
      <Sidebar />
      <div style={{ marginLeft: '220px', flex: 1, padding: '24px' }}>

        {/* Header Block */}
        <div style={{ marginBottom: '22px' }}>
          {/* Row 1: Back + Title + Status */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <button
                onClick={() => router.push('/dashboard/loans')}
                style={{
                  height: '36px',
                  background: 'white',
                  border: '1px solid #d1d5db',
                  borderRadius: '8px',
                  padding: '0 14px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: 600,
                  color: '#374151',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                }}
              >
                ← Back
              </button>
              <div>
                <h2 style={{ fontSize: '22px', fontWeight: 'bold', color: '#111827', margin: 0 }}>
                  LN{1000 + loan.id} — {loan.type}
                </h2>
                <p style={{ color: '#6b7280', margin: '2px 0 0', fontSize: '13px' }}>
                  {loan.customer?.name} · Created {fmtDate(loan.createdAt)}
                </p>
              </div>
            </div>

            <span style={{
              background: loan.status === 'completed' ? '#dcfce7' : loan.disbursedAt ? '#dcfce7' : loan.status === 'active' ? '#e0f2fe' : '#f3f4f6',
              color: loan.status === 'completed' ? '#15803d' : loan.disbursedAt ? '#15803d' : loan.status === 'active' ? '#0369a1' : '#6b7280',
              padding: '6px 16px', borderRadius: '20px', fontSize: '12.5px', fontWeight: '700',
              display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap'
            }}>
              {loan.status === 'completed' ? '✅ Completed / Settled' : loan.disbursedAt ? '🟢 Disbursed & Active' : '🟡 Approved / Ready for Disbursal'}
            </span>
          </div>

          {/* Row 2: Standardized Action Toolbar - Uniform 36px height, nowrap, flex-wrap */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
            background: 'white',
            padding: '10px 14px',
            borderRadius: '12px',
            border: '1px solid #e5e7eb',
            boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
          }}>
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', marginRight: '4px' }}>
              Actions:
            </span>

            {/* 1-Click Instant Disbursal Button (IMPS) */}
            {!loan.disbursedAt && loan.status !== 'completed' && loan.status !== 'rejected' && loan.status !== 'cancelled' && canDisburse && (
              <button
                onClick={() => setShowDisburseModal(true)}
                style={{
                  height: '36px',
                  background: '#10b981',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '0 16px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 1px 2px rgba(16, 185, 129, 0.25)'
                }}
              >
                ⚡ 1-Click Disburse (IMPS)
              </button>
            )}

            {/* Official Disbursal Voucher Button */}
            {loan.disbursedAt && (
              <button
                onClick={() => {
                  setActiveVoucher(loan.disbursalVoucher || {
                    loanId: loan.id,
                    loanReference: `LN${1000 + loan.id}`,
                    borrowerName: loan.customer?.name,
                    borrowerPhone: loan.customer?.phone,
                    netCreditAmount: loan.disbursedAmount || loan.amount,
                    grossSanctionAmount: loan.amount,
                    disbursedAt: loan.disbursedAt,
                    utr: 'UTR-VERIFIED'
                  });
                  setShowVoucherModal(true);
                }}
                style={{
                  height: '36px',
                  background: '#ffffff',
                  color: '#047857',
                  border: '1px solid #a7f3d0',
                  borderRadius: '8px',
                  padding: '0 14px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                }}
              >
                📄 Disbursal Voucher
              </button>
            )}

            {/* Log Field Visit Proof Button */}
            <button
              onClick={() => setShowVisitModal(true)}
              style={{
                height: '36px',
                background: '#1e40af',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0 16px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
                boxShadow: '0 1px 3px rgba(30,64,175,0.2)'
              }}
            >
              📍 Log Visit Proof
            </button>

            {/* Sanction Letter */}
            <button
              onClick={() => setShowSanctionLetter(true)}
              style={{
                height: '36px',
                background: '#ffffff',
                color: '#1e40af',
                border: '1px solid #bfdbfe',
                borderRadius: '8px',
                padding: '0 14px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
                boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
              }}
            >
              📄 Sanction Letter
            </button>

            {/* Statutory Legal Demand Notice Button */}
            {loan.status !== 'completed' && (
              <button
                onClick={() => {
                  if (loan.latestLegalNotice) {
                    setActiveLegalNotice(loan.latestLegalNotice);
                    setShowViewNoticeModal(true);
                  } else {
                    setShowGenerateNoticeModal(true);
                  }
                }}
                style={{
                  height: '36px',
                  background: '#ffffff',
                  color: '#991b1b',
                  border: '1px solid #fecaca',
                  borderRadius: '8px',
                  padding: '0 14px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                }}
              >
                ⚖️ {loan.latestLegalNotice ? 'Legal Notice (Issued)' : 'Legal Notice (Sec 138/25)'}
              </button>
            )}

            {/* Digital Account Ledger Book button */}
            <button
              onClick={() => setShowLedgerModal(true)}
              style={{
                height: '36px',
                background: '#ffffff',
                color: '#1e3a8a',
                border: '1px solid #bfdbfe',
                borderRadius: '8px',
                padding: '0 14px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
                boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
              }}
            >
              📒 Ledger Book
            </button>

            {/* Foreclose / Early Rebate button */}
            {(loan.status !== 'completed' || loan.deductUpfront) && (
              <button
                onClick={() => setShowForeclosureModal(true)}
                style={{
                  height: '36px',
                  background: '#ffffff',
                  color: '#b45309',
                  border: '1px solid #fde68a',
                  borderRadius: '8px',
                  padding: '0 14px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                }}
              >
                {loan.status === 'completed' ? '🎁 Interest Rebate / Refund' : '⚡ Foreclose / Early Rebate'}
              </button>
            )}

            {/* Official NOC button: available when loan is settled / completed */}
            {loan.status === 'completed' && (
              <button
                onClick={() => setShowNocModal(true)}
                style={{
                  height: '36px',
                  background: '#059669',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '0 16px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 1px 2px rgba(5,150,105,0.2)'
                }}
              >
                📜 Official NOC
              </button>
            )}

            {/* Loan Restructuring & Moratorium Button */}
            {loan.status !== 'completed' && loan.status !== 'rejected' && loan.status !== 'cancelled' && (
              <button
                onClick={() => setShowRestructureModal(true)}
                style={{
                  height: '36px',
                  background: '#ffffff',
                  color: '#4338ca',
                  border: '1px solid #c7d2fe',
                  borderRadius: '8px',
                  padding: '0 14px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                }}
                title="Reschedule repayment schedule, grant moratorium, or extend tenure"
              >
                🔄 Restructure / Moratorium
              </button>
            )}

            {/* View Restructure Addendum Button (if already restructured) */}
            {(activeAddendum || loan.latestRestructuringAddendum) && (
              <button
                onClick={() => {
                  setActiveAddendum(activeAddendum || loan.latestRestructuringAddendum);
                  setShowAddendumModal(true);
                }}
                style={{
                  height: '36px',
                  background: '#ffffff',
                  color: '#312e81',
                  border: '1px solid #c7d2fe',
                  borderRadius: '8px',
                  padding: '0 14px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                }}
              >
                📑 Restructure Addendum
              </button>
            )}

            {/* Send UPI Pay Link Button */}
            {loan.status !== 'completed' && loan.status !== 'rejected' && loan.status !== 'cancelled' && (
              <button
                onClick={() => {
                  const payUrl = `${window.location.origin}/pay/${loan.id}`;
                  if (navigator.clipboard) {
                    navigator.clipboard.writeText(payUrl);
                  }
                  const waText = `Dear ${loan.customer?.name || 'Borrower'},\n\nPlease pay your loan EMI for ${loan.type} (Loan Ref: LN${1000 + loan.id}) securely via UPI (PhonePe / GPay / Paytm) using your personalized payment link:\n${payUrl}\n\nRegards,\n${loan.company?.name || 'LenQredzo Capital'}`;
                  router.push(buildInAppWhatsAppPath({
                    customerId: loan.customer?.id,
                    name: loan.customer?.name,
                    phone: loan.customer?.phone,
                    loanId: loan.id,
                    text: waText,
                    messageType: 'pending_emi'
                  }));
                }}
                style={{
                  height: '36px',
                  background: '#ffffff',
                  color: '#16a34a',
                  border: '1px solid #86efac',
                  borderRadius: '8px',
                  padding: '0 14px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                }}
                title="Share mobile 1-tap PhonePe/GPay checkout link on WhatsApp"
              >
                📱 Share UPI Pay Link
              </button>
            )}

            {canDelete && (
              <button
                onClick={deleteLoan}
                disabled={deleting}
                style={{
                  height: '36px',
                  background: '#ffffff',
                  color: '#dc2626',
                  border: '1px solid #fecaca',
                  borderRadius: '8px',
                  padding: '0 14px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: 600,
                  opacity: deleting ? 0.6 : 1,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                }}
              >
                {deleting ? 'Deleting...' : '🗑 Delete'}
              </button>
            )}
          </div>
        </div>

        {/* Restructuring Addendum Banner */}
        {(activeAddendum || loan.latestRestructuringAddendum) && (
          <div style={{
            background: '#eef2ff',
            border: '1px solid #c7d2fe',
            borderRadius: '12px',
            padding: '14px 20px',
            marginBottom: '24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxShadow: '0 1px 3px rgba(79, 70, 229, 0.05)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <span style={{
                fontSize: '22px',
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: '#e0e7ff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                🔄
              </span>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontWeight: 800, fontSize: '14px', color: '#312e81' }}>
                    Account Rescheduled Under RBI Resolution Framework
                  </span>
                  <code style={{ background: '#c7d2fe', color: '#312e81', padding: '1px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>
                    {(activeAddendum || loan.latestRestructuringAddendum).addendumRefNo}
                  </code>
                </div>
                <div style={{ fontSize: '12px', color: '#4338ca', marginTop: '3px' }}>
                  Reason: {(activeAddendum || loan.latestRestructuringAddendum).reason} • Revised EMI: {fmt((activeAddendum || loan.latestRestructuringAddendum).restructuredTerms?.revisedEmiAmount)} • Resumption Date: {fmtDate((activeAddendum || loan.latestRestructuringAddendum).restructuredTerms?.resumptionDate)}
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                setActiveAddendum(activeAddendum || loan.latestRestructuringAddendum);
                setShowAddendumModal(true);
              }}
              style={{
                background: 'white',
                border: '1px solid #c7d2fe',
                color: '#3730a3',
                borderRadius: '8px',
                padding: '8px 14px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              📑 Restructuring Addendum
            </button>
          </div>
        )}

        {/* Disbursal Callout Banner */}
        {!loan.disbursedAt && loan.status !== 'completed' && loan.status !== 'rejected' && loan.status !== 'cancelled' ? (
          <div style={{
            background: loan.customer?.bankAccountStatus === 'verified' ? '#f0fdf4' : '#fffbeb',
            border: loan.customer?.bankAccountStatus === 'verified' ? '1px solid #86efac' : '1px solid #fde68a',
            borderRadius: '12px',
            padding: '14px 20px',
            marginBottom: '24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <span style={{
                fontSize: '22px',
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: loan.customer?.bankAccountStatus === 'verified' ? '#dcfce7' : '#fef3c7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                {loan.customer?.bankAccountStatus === 'verified' ? '⚡' : '🛡️'}
              </span>
              <div>
                <div style={{ fontWeight: 700, fontSize: '14px', color: loan.customer?.bankAccountStatus === 'verified' ? '#166534' : '#92400e' }}>
                  {loan.customer?.bankAccountStatus === 'verified'
                    ? 'Ready for Instant Disbursal (RBI Compliant)'
                    : 'Action Required: Borrower Bank Account Unverified'}
                </div>
                <div style={{ fontSize: '12px', color: loan.customer?.bankAccountStatus === 'verified' ? '#15803d' : '#b45309', marginTop: '2px' }}>
                  {loan.customer?.bankAccountStatus === 'verified'
                    ? `Borrower destination account (${loan.customer?.bankName || 'Bank'} · ${loan.customer?.bankAccountNumber || '••••'}) is verified. Net disbursement payable: ${fmt(loan.disbursedAmount || loan.amount)}.`
                    : 'RBI Digital Lending Guidelines mandate bank account verification before loan disbursement. Complete ₹1 Penny Drop / UPI verification on the customer profile.'}
                </div>
              </div>
            </div>

            {canDisburse && (
              <button
                onClick={() => setShowDisburseModal(true)}
                style={{
                  background: loan.customer?.bankAccountStatus === 'verified'
                    ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)'
                    : '#d97706',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '9px 18px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: '700',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                }}
              >
                {loan.customer?.bankAccountStatus === 'verified' ? '⚡ 1-Click Disburse (IMPS)' : '🔍 Review & Disburse'}
              </button>
            )}
          </div>
        ) : loan.disbursedAt ? (
          <div style={{
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
            borderRadius: '12px',
            padding: '12px 20px',
            marginBottom: '24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '20px' }}>✅</span>
              <div>
                <span style={{ fontWeight: 700, fontSize: '13px', color: '#166534' }}>
                  Funds Disbursed via Real-time Payout (IMPS)
                </span>
                <span style={{ fontSize: '12px', color: '#15803d', marginLeft: '8px' }}>
                  Disbursed on {fmtDateTimeIST(loan.disbursedAt)} · Net credited: {fmt(loan.disbursedAmount || loan.amount)}
                  {loan.disbursalVoucher?.utr && ` · Bank UTR: ${loan.disbursalVoucher.utr}`}
                </span>
              </div>
            </div>
            <button
              onClick={() => {
                setActiveVoucher(loan.disbursalVoucher || {
                  loanId: loan.id,
                  loanReference: `LN${1000 + loan.id}`,
                  borrowerName: loan.customer?.name,
                  borrowerPhone: loan.customer?.phone,
                  netCreditAmount: loan.disbursedAmount || loan.amount,
                  grossSanctionAmount: loan.amount,
                  disbursedAt: loan.disbursedAt,
                  utr: 'UTR-VERIFIED'
                });
                setShowVoucherModal(true);
              }}
              style={{
                background: 'white',
                border: '1px solid #86efac',
                color: '#166534',
                borderRadius: '6px',
                padding: '6px 14px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}
            >
              📄 Official Voucher
            </button>
          </div>
        ) : null}

        {/* AutoPay Mandate Status Card */}
        {loan.mandate ? (
          <div style={{
            background: 'linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)',
            border: '1px solid #86efac',
            borderRadius: '12px',
            padding: '14px 20px',
            marginBottom: '24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxShadow: '0 2px 6px rgba(16, 185, 129, 0.1)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <span style={{ fontSize: '24px' }}>🛡️</span>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontWeight: 800, fontSize: '14px', color: '#166534' }}>
                    NPCI UPI AutoPay Active
                  </span>
                  <code style={{ background: '#bbf7d0', color: '#14532d', padding: '1px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>
                    {loan.mandate.umn}
                  </code>
                </div>
                <div style={{ fontSize: '12px', color: '#15803d', marginTop: '3px' }}>
                  Max Recurring Limit: {fmt(loan.mandate.maxAmount)} · Bank: {loan.mandate.bankName || loan.customer?.bankName} ({loan.mandate.maskedAccount || '••••'}) · Mode: {loan.mandate.mandateType}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                onClick={() => setShowPreDebitModal(true)}
                style={{
                  background: '#047857',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '8px 14px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
                }}
                title="Send statutory 24-hr advance notice prior to auto-debit"
              >
                ⏰ 24-Hr Pre-Debit Alert
              </button>

              <button
                onClick={() => setShowMandateCertModal(true)}
                style={{
                  background: 'white',
                  border: '1px solid #86efac',
                  color: '#166534',
                  borderRadius: '8px',
                  padding: '8px 14px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                📄 Mandate Certificate
              </button>
            </div>
          </div>
        ) : loan.status !== 'completed' ? (
          <div style={{
            background: 'white',
            border: '1px solid #e5e7eb',
            borderRadius: '12px',
            padding: '14px 20px',
            marginBottom: '24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '22px' }}>🔄</span>
              <div>
                <div style={{ fontWeight: 700, fontSize: '13px', color: '#111827' }}>
                  Automate Collections via UPI AutoPay / e-NACH
                </div>
                <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '2px' }}>
                  Set up recurring auto-debit on PhonePe/GPay to automatically collect monthly EMIs on due dates.
                </div>
              </div>
            </div>

            <button
              onClick={() => setShowAutoPayModal(true)}
              style={{
                background: '#1e40af',
                color: 'white',
                border: 'none',
                borderRadius: '8px',
                padding: '8px 16px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 2px 6px rgba(30, 64, 175, 0.25)'
              }}
            >
              ⚡ Setup AutoPay Mandate
            </button>
          </div>
        ) : null}

        {/* Statutory Legal Notice Issued Alert Banner */}
        {loan.latestLegalNotice && (
          <div style={{
            background: '#fff1f2',
            border: '1px solid #fecdd3',
            borderRadius: '12px',
            padding: '14px 20px',
            marginBottom: '24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            boxShadow: '0 2px 6px rgba(153, 27, 27, 0.08)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <span style={{ fontSize: '24px' }}>⚖️</span>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontWeight: 800, fontSize: '14px', color: '#991b1b' }}>
                    Statutory Legal Demand Notice Issued
                  </span>
                  <code style={{ background: '#fee2e2', color: '#991b1b', padding: '1px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: 700 }}>
                    {loan.latestLegalNotice.noticeRefNo}
                  </code>
                </div>
                <div style={{ fontSize: '12px', color: '#b91c1c', marginTop: '3px' }}>
                  Statute: {loan.latestLegalNotice.primaryStatute || loan.latestLegalNotice.legalAct} · Issued on {fmtDateTimeIST(loan.latestLegalNotice.issuedAt)} · Claim: {fmt(loan.latestLegalNotice.defaultDetails?.totalClaimAmount)}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={() => {
                  setActiveLegalNotice(loan.latestLegalNotice);
                  setShowViewNoticeModal(true);
                }}
                style={{
                  background: 'white',
                  border: '1px solid #f87171',
                  color: '#991b1b',
                  borderRadius: '6px',
                  padding: '6px 14px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                📄 View Notice
              </button>
              <button
                onClick={() => setShowGenerateNoticeModal(true)}
                style={{
                  background: '#991b1b',
                  color: 'white',
                  border: 'none',
                  borderRadius: '6px',
                  padding: '6px 12px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 600
                }}
              >
                + Draft New
              </button>
            </div>
          </div>
        )}

        {/* Stat Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px', marginBottom: '24px' }}>
          {[
            { label: 'Loan Amount', value: fmt(loan.amount), color: '#111827' },
            { label: 'Disbursed', value: fmt(loan.disbursedAmount ?? loan.amount), color: '#16a34a' },
            { label: 'EMI Amount', value: fmt(loan.emiAmount), color: '#1e40af' },
            { label: 'Outstanding', value: fmt(outstanding), color: '#dc2626' },
          ].map(c => (
            <div key={c.label} style={{ background: 'white', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e5e7eb' }}>
              <p style={{ color: '#6b7280', fontSize: '12px', margin: '0 0 4px' }}>{c.label}</p>
              <p style={{ color: c.color, fontSize: '20px', fontWeight: '700', margin: 0 }}>{c.value}</p>
            </div>
          ))}
        </div>

        {/* Progress Bar */}
        <div style={{ background: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #e5e7eb', marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '13px', fontWeight: '600', color: '#374151' }}>Repayment Progress</span>
            <span style={{ fontSize: '13px', color: '#6b7280' }}>{paidEmis} / {totalEmis} EMIs paid ({progressPct}%)</span>
          </div>
          <div style={{ background: '#f3f4f6', borderRadius: '999px', height: '10px' }}>
            <div style={{ background: progressPct === 100 ? '#16a34a' : '#1e40af', width: `${progressPct}%`, height: '10px', borderRadius: '999px', transition: 'width 0.3s' }} />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '24px' }}>

          {/* Loan Details */}
          <div style={{ background: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #e5e7eb' }}>
            <h3 style={{ fontSize: '15px', fontWeight: '700', margin: '0 0 16px', color: '#111827' }}>📋 Loan Details</h3>
            {[
              ['A/c. No.', loan.accountNo || `LN${1000 + loan.id}`],
              ['Customer', loan.customer?.name],
              ['Phone', loan.customer?.phone],
              ['Loan Type', loan.type],
              ['Interest Type', loan.interestType === 'flat' ? 'Flat Rate' : 'Reducing Balance'],
              ['Interest Rate', `${loan.interestRate}% / month`],
              ['Frequency', loan.frequency === 'lumpsum' ? 'Lump-Sum / Bullet (CD)' : loan.frequency ? loan.frequency.charAt(0).toUpperCase() + loan.frequency.slice(1) : '—'],
              ['Tenure', loan.tenure ? `${loan.tenure} ${loan.frequency === 'daily' ? 'days' : loan.frequency === 'weekly' ? 'weeks' : 'months'}` : '—'],
              ['Processing Fee', loan.processingFee != null && loan.processingFee > 0 ? fmt(loan.processingFee) : 'None'],
              ['Penalty', loan.penaltyType === 'none' ? 'None' : loan.penaltyType === 'fixed' ? `₹${loan.penaltyValue ?? 0} per EMI` : loan.penaltyType === 'percentage' ? `${loan.penaltyValue ?? 0}% of EMI` : `₹${loan.penaltyValue ?? 0}/day`],
              ['Upfront Interest', loan.deductUpfront ? 'Yes — deducted upfront' : 'No'],
              ['Disbursal Status', loan.disbursedAt ? '🟢 Disbursed' : 'Pending Disbursal'],
              ['Disbursal Date', loan.disbursedAt ? fmtDateTimeIST(loan.disbursedAt) : 'Not Disbursed'],
              ['Bank UTR Reference', loan.disbursalVoucher?.utr || (loan.disbursedAt ? 'Recorded' : '—')],
            ].map(([k, v]) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f3f4f6', fontSize: '13px' }}>
                <span style={{ color: '#6b7280' }}>{k}</span>
                <span style={{ fontWeight: '500', color: '#111827' }}>{v || '—'}</span>
              </div>
            ))}
          </div>

          {/* Guarantors */}
          <div style={{ background: 'white', padding: '20px', borderRadius: '12px', border: '1px solid #e5e7eb' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '15px', fontWeight: '700', margin: 0, color: '#111827' }}>👥 Guarantors / Co-signers</h3>
                <p style={{ margin: '2px 0 0', fontSize: '11px', color: '#6b7280' }}>
                  Jointly liable under Section 128 of Indian Contract Act
                </p>
              </div>
              <button
                onClick={() => setGuarantorModalOpen(true)}
                style={{
                  background: '#eff6ff',
                  color: '#1e40af',
                  border: '1px solid #bfdbfe',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                + Add Guarantor
              </button>
            </div>

            {!loan.guarantors || loan.guarantors.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px 16px', background: '#fafafa', borderRadius: '8px', border: '1px dashed #d1d5db' }}>
                <p style={{ fontSize: '28px', margin: '0 0 6px' }}>🤝</p>
                <p style={{ margin: '0 0 4px', fontSize: '13px', fontWeight: 600, color: '#374151' }}>No Guarantor Recorded</p>
                <p style={{ margin: '0 0 12px', fontSize: '12px', color: '#6b7280' }}>
                  Attach a guarantor or surety to secure this loan and generate official co-signed agreements.
                </p>
                <button
                  onClick={() => setGuarantorModalOpen(true)}
                  style={{
                    background: '#1e40af',
                    color: 'white',
                    border: 'none',
                    padding: '6px 14px',
                    borderRadius: '6px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  + Add Guarantor / Co-Signer
                </button>
              </div>
            ) : (
              loan.guarantors?.map((g: any, idx: number) => (
                <div key={g.id} style={{ background: '#f9fafb', borderRadius: '10px', border: '1px solid #e5e7eb', padding: '14px', marginBottom: idx < (loan.guarantors?.length ?? 0) - 1 ? '12px' : 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontWeight: '700', fontSize: '14px', color: '#111827' }}>{g.name}</span>
                      <span style={guarantorTypeBadgeStyle(g.type ?? 'guarantor')}>{guarantorTypeLabel(g.type ?? 'guarantor')}</span>
                      {g.relationship && (
                        <span style={{ fontSize: '11px', color: '#6b7280', background: '#e2e8f0', padding: '1px 6px', borderRadius: '4px' }}>
                          {g.relationship}
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() => handleDeleteGuarantor(g.id)}
                      title="Remove Guarantor"
                      style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '13px', padding: '2px 6px' }}
                    >
                      🗑️
                    </button>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 12px' }}>
                    {[
                      ['📞 Phone', g.phone || '—'],
                      ['🪪 Aadhaar', g.aadhar ? maskAadhaar(g.aadhar) : '—'],
                      ['📄 PAN', g.pan || '—'],
                      ['🏠 Address', g.address || g.city || '—'],
                      ['💼 Work', g.employmentType ? `${g.employmentType} ${g.grossAnnualIncome ? '(₹' + Number(g.grossAnnualIncome).toLocaleString('en-IN') + '/yr)' : ''}` : '—'],
                      ['✍️ Legal Consent', g.consentGiven ? '✓ Co-Signed on Record' : 'Pending Consent']
                    ].map(([k, v]) => (
                      <div key={k} style={{ fontSize: '12px' }}>
                        <span style={{ color: '#6b7280' }}>{k}: </span>
                        <span style={{ fontWeight: '500', color: '#374151' }}>{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}

            {/* C Section (C -> C1 -> C2... with + and numerical blue-link dropdown) */}
            <div ref={cSectionRef} style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #e5e7eb', position: 'relative' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <div style={{ position: 'relative', display: 'inline-block' }}>
                  <button
                    type="button"
                    onClick={() => {
                      if ((loan.cEntries?.length || 0) > 0) {
                        setCDropdownOpen((prev) => !prev);
                      }
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      minWidth: '48px',
                      height: '32px',
                      padding: '0 12px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: '#1e40af',
                      color: '#ffffff',
                      fontSize: '13px',
                      fontWeight: 800,
                      cursor: (loan.cEntries?.length || 0) > 0 ? 'pointer' : 'default'
                    }}
                  >
                    <span>{(loan.cEntries?.length || 0) > 0 ? `C${loan.cEntries!.length}` : 'C'}</span>
                    {(loan.cEntries?.length || 0) > 0 && (
                      <span style={{ fontSize: '10px', opacity: 0.9 }}>▾</span>
                    )}
                  </button>

                  {cDropdownOpen && loan.cEntries && loan.cEntries.length > 0 && (
                    <div style={{
                      position: 'absolute',
                      top: '38px',
                      left: 0,
                      minWidth: '150px',
                      background: '#ffffff',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.12)',
                      padding: '6px 0',
                      zIndex: 50
                    }}>
                      {loan.cEntries.map((entry, idx) => (
                        <button
                          key={entry.code + idx}
                          type="button"
                          onClick={() => {
                            setCError('');
                            setCNumber(entry.number);
                            setCName(entry.name);
                            setCStatus(entry.status);
                            setCFormOpen(idx);
                            setCDropdownOpen(false);
                          }}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            width: '100%',
                            padding: '7px 14px',
                            border: 'none',
                            background: cFormOpen === idx ? '#eff6ff' : 'transparent',
                            cursor: 'pointer',
                            textAlign: 'left'
                          }}
                        >
                          <span style={{
                            color: '#2563eb',
                            textDecoration: 'underline',
                            fontSize: '13px',
                            fontWeight: 700
                          }}>
                            {entry.code}
                          </span>
                          <span style={{
                            fontSize: '10px',
                            fontWeight: 700,
                            color: entry.status === 'used' ? '#dc2626' : '#16a34a'
                          }}>
                            {entry.status === 'used' ? 'Used' : 'Not Used'}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCDropdownOpen(false);
                    if (cFormOpen === 'add') {
                      setCFormOpen(null);
                    } else {
                      setCError('');
                      setCNumber('');
                      setCName(loan.customer?.name || '');
                      setCStatus('not_used');
                      setCFormOpen('add');
                    }
                  }}
                  style={{
                    background: '#eff6ff',
                    color: '#1e40af',
                    border: '1px solid #bfdbfe',
                    height: '32px',
                    padding: '0 12px',
                    borderRadius: '8px',
                    fontSize: '15px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  +
                </button>
              </div>

              {cFormOpen !== null && (
                <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '14px' }}>
                  {cError && (
                    <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontSize: '12px', padding: '6px 10px', borderRadius: '6px', marginBottom: '10px' }}>
                      ⚠️ {cError}
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <span style={{ fontSize: '12px', fontWeight: 800, color: '#1e40af' }}>
                      {cFormOpen === 'add' ? `C${(loan.cEntries?.length || 0) + 1}` : `C${cFormOpen + 1}`}
                    </span>
                    {typeof cFormOpen === 'number' && (
                      <button
                        type="button"
                        disabled={savingC}
                        onClick={async () => {
                          const updated = (loan.cEntries || []).filter((_, i) => i !== cFormOpen);
                          setSavingC(true);
                          try {
                            const res = await fetch(`${API_URL}/api/loans/${loan.id}/c-entries`, {
                              method: 'POST',
                              headers: {
                                'Content-Type': 'application/json',
                                Authorization: `Bearer ${localStorage.getItem('token') || ''}`
                              },
                              body: JSON.stringify({ cEntries: updated })
                            });
                            const data = await res.json();
                            if (res.ok && data.success) {
                              setLoan({ ...loan, cEntries: data.cEntries });
                              setCFormOpen(null);
                            }
                          } finally {
                            setSavingC(false);
                          }
                        }}
                        style={{ background: 'none', border: 'none', color: '#dc2626', fontSize: '11px', fontWeight: 600, cursor: 'pointer' }}
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Number</label>
                      <input
                        type="text"
                        placeholder="Enter number"
                        value={cNumber}
                        onChange={(e) => setCNumber(e.target.value)}
                        style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Name</label>
                      <input
                        type="text"
                        placeholder="Customer / Holder name"
                        value={cName}
                        onChange={(e) => setCName(e.target.value)}
                        style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', boxSizing: 'border-box' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => setCStatus('not_used')}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '6px',
                          border: cStatus === 'not_used' ? '1.5px solid #16a34a' : '1px solid #d1d5db',
                          background: cStatus === 'not_used' ? '#dcfce7' : 'white',
                          color: cStatus === 'not_used' ? '#15803d' : '#475569',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        Not Used
                      </button>
                      <button
                        type="button"
                        onClick={() => setCStatus('used')}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '6px',
                          border: cStatus === 'used' ? '1.5px solid #dc2626' : '1px solid #d1d5db',
                          background: cStatus === 'used' ? '#fef2f2' : 'white',
                          color: cStatus === 'used' ? '#b91c1c' : '#475569',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        Used
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={savingC}
                      onClick={async () => {
                        setCError('');
                        if (!cNumber.trim() || !cName.trim()) {
                          setCError('Please enter both Number and Name.');
                          return;
                        }
                        const existing = loan.cEntries || [];
                        const nextEntry = {
                          code: cFormOpen === 'add' ? `C${existing.length + 1}` : `C${cFormOpen + 1}`,
                          number: cNumber.trim(),
                          name: cName.trim(),
                          status: cStatus
                        };
                        const updated = cFormOpen === 'add'
                          ? [...existing, nextEntry]
                          : existing.map((it, i) => (i === cFormOpen ? nextEntry : it));

                        setSavingC(true);
                        try {
                          const res = await fetch(`${API_URL}/api/loans/${loan.id}/c-entries`, {
                            method: 'POST',
                            headers: {
                              'Content-Type': 'application/json',
                              Authorization: `Bearer ${localStorage.getItem('token') || ''}`
                            },
                            body: JSON.stringify({ cEntries: updated })
                          });
                          let data: any = null;
                          try {
                            data = await res.json();
                          } catch {
                            data = null;
                          }
                          if (!res.ok || !data?.success) {
                            setCError(data?.message || `Failed to save (HTTP ${res.status}). Make sure backend API is restarted.`);
                            return;
                          }
                          setLoan({ ...loan, cEntries: data.cEntries });
                          setCFormOpen(null); // Close form immediately after confirm!
                        } catch (err: any) {
                          setCError(err?.message || 'Cannot reach backend server on port 5000.');
                        } finally {
                          setSavingC(false);
                        }
                      }}
                      style={{
                        padding: '6px 16px',
                        borderRadius: '6px',
                        border: 'none',
                        background: '#1e40af',
                        color: 'white',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: savingC ? 'not-allowed' : 'pointer',
                        opacity: savingC ? 0.7 : 1
                      }}
                    >
                      {savingC ? 'Saving...' : 'Confirm'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* EMI Schedule */}
        <div style={{ background: 'white', borderRadius: '12px', border: '1px solid #e5e7eb', marginBottom: '24px' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #e5e7eb' }}>
            <h3 style={{ fontWeight: '700', margin: 0, fontSize: '15px' }}>📅 EMI Schedule</h3>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                  {['#', 'Due Date', 'Amount', 'Paid', 'Remaining', 'Status', 'Paid On', 'Actions'].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '10px 16px', fontSize: '12px', color: '#6b7280', fontWeight: '500' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(loan.emis || []).map((e, idx: number) => {
                  const paidAmt = e.paidAmount || 0;
                  const remaining = e.amount - paidAmt;
                  const isOverdue = e.status !== 'paid' && new Date(e.dueDate) < new Date();
                  const isPartial = e.status !== 'paid' && paidAmt > 0;

                  let label = 'Pending', bg = '#f3f4f6', color = '#6b7280';
                  if (e.status === 'paid') { label = '✓ Paid'; bg = '#dcfce7'; color = '#16a34a'; }
                  else if (isPartial) { label = 'Partial'; bg = '#dbeafe'; color = '#1e40af'; }
                  else if (isOverdue) { label = 'Overdue'; bg = '#fee2e2'; color = '#dc2626'; }

                  return (
                    <tr key={e.id} style={{ borderBottom: '1px solid #f3f4f6', background: isOverdue ? '#fff7ed' : 'white' }}>
                      <td style={{ padding: '10px 16px', fontSize: '13px', color: '#6b7280' }}>{idx + 1}</td>
                      <td style={{ padding: '10px 16px', fontSize: '13px', fontWeight: '500', color: isOverdue ? '#dc2626' : '#111827' }}>
                        {fmtDate(e.dueDate)}
                        {isOverdue && <span style={{ fontSize: '10px', display: 'block', color: '#dc2626' }}>OVERDUE</span>}
                      </td>
                      <td style={{ padding: '10px 16px', fontSize: '13px', fontWeight: '600' }}>{fmt(e.amount)}</td>
                      <td style={{ padding: '10px 16px', fontSize: '13px', color: paidAmt > 0 ? '#16a34a' : '#9ca3af' }}>
                        {paidAmt > 0 ? fmt(paidAmt) : '—'}
                      </td>
                      <td style={{ padding: '10px 16px', fontSize: '13px', color: e.status === 'paid' ? '#9ca3af' : '#111827', fontWeight: e.status === 'paid' ? '400' : '600' }}>
                        {e.status === 'paid' ? '—' : fmt(remaining)}
                      </td>
                      <td style={{ padding: '10px 16px' }}>
                        <span style={{ background: bg, color, padding: '2px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: '600' }}>
                          {label}
                        </span>
                      </td>
                      <td style={{ padding: '10px 16px', fontSize: '12px', color: '#6b7280' }}>
                        {e.status === 'paid' && e.paidAt ? fmtDate(e.paidAt) : '—'}
                      </td>
                      <td style={{ padding: '10px 16px' }}>
                        {e.status !== 'paid' && (
                          <div style={{ display: 'flex', gap: '6px' }}>
                          {loan.mandate?.status === 'ACTIVE' && (
                            <button
                              onClick={() => handleExecuteAutoDebit(e)}
                              disabled={debitingEmiId === e.id}
                              style={{
                                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                                color: 'white',
                                border: 'none',
                                borderRadius: '6px',
                                padding: '6px 12px',
                                fontSize: '12px',
                                cursor: debitingEmiId === e.id ? 'not-allowed' : 'pointer',
                                fontWeight: '700',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                boxShadow: '0 2px 4px rgba(16, 185, 129, 0.25)'
                              }}
                            >
                              {debitingEmiId === e.id ? '⏳ Debiting...' : '⚡ Auto-Debit'}
                            </button>
                          )}
                          <button
                            onClick={() => handleSendPaymentLink(e)}
                            disabled={sendingLinkFor === e.id}
                            style={{
                              background: '#16a34a',
                              color: 'white',
                              border: 'none',
                              borderRadius: '6px',
                              padding: '6px 12px',
                              fontSize: '12px',
                              cursor: sendingLinkFor === e.id ? 'not-allowed' : 'pointer',
                              fontWeight: '600',
                              opacity: sendingLinkFor === e.id ? 0.7 : 1,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            {sendingLinkFor === e.id ? '⏳ Sending...' : '📲 Payment Link'}
                          </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Payment History */}
        {loan.payments && loan.payments.length > 0 && (
          <div style={{ background: 'white', borderRadius: '12px', border: '1px solid #e5e7eb' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #e5e7eb' }}>
              <h3 style={{ fontWeight: '700', margin: 0, fontSize: '15px' }}>💳 Payment History</h3>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
                  {['Date & Time (IST)', 'Amount', 'Method', 'Reference', 'Status'].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '10px 16px', fontSize: '12px', color: '#6b7280', fontWeight: '500' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loan.payments?.map((p) => (
                  <tr key={p.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '10px 16px', fontSize: '13px' }}>{fmtDateTimeIST(p.paidAt ?? '')}</td>
                    <td style={{ padding: '10px 16px', fontSize: '13px', fontWeight: '600', color: '#16a34a' }}>{fmt(p.amount)}</td>
                    <td style={{ padding: '10px 16px', fontSize: '13px', textTransform: 'capitalize' }}>{p.method || 'cash'}</td>
                    <td style={{ padding: '10px 16px', fontSize: '12px', color: p.reference ? '#374151' : '#9ca3af' }}>{p.reference || '—'}</td>
                    <td style={{ padding: '10px 16px' }}>
                      <span style={{
                        background: p.verified ? '#dcfce7' : '#f3f4f6',
                        color: p.verified ? '#16a34a' : '#6b7280',
                        padding: '2px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: '600'
                      }}>
                       {p.verified ? '✓ Ref recorded' : 'Cash / no proof'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

      </div>
    </div>
    {showSanctionLetter && (
      <SanctionLetterModal loan={loan} onClose={() => setShowSanctionLetter(false)} />
    )}

    {/* Guarantor / Surety Attachment Modal */}
    {guarantorModalOpen && (
      <div style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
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
          maxWidth: '560px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
          overflow: 'hidden'
        }}>
          {/* Modal Header */}
          <div style={{
            padding: '18px 24px',
            borderBottom: '1px solid #e5e7eb',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: '#f8fafc'
          }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '700', color: '#0f172a' }}>
                🤝 Attach Guarantor / Co-Signer
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
                Loan A/C: LN{1000 + loan.id} · {loan.customer?.name}
              </p>
            </div>
            <button
              onClick={() => setGuarantorModalOpen(false)}
              style={{
                background: 'none',
                border: 'none',
                fontSize: '18px',
                color: '#94a3b8',
                cursor: 'pointer',
                padding: '4px 8px',
                borderRadius: '6px'
              }}
            >
              ✕
            </button>
          </div>

          {/* Modal Body Form */}
          <form onSubmit={handleSaveGuarantor} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflowY: 'auto' }}>
            <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>

              {/* Legal Notice Callout */}
              <div style={{
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                borderRadius: '8px',
                padding: '10px 14px',
                fontSize: '11px',
                color: '#1e40af',
                lineHeight: 1.4
              }}>
                ⚖️ <strong>Legal Protection:</strong> Under Section 128 of the Indian Contract Act, 1872, the guarantor's liability is co-extensive with the borrower. All Aadhaar & PAN details are encrypted with AES-256.
              </div>

              {/* Full Name & Relationship */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>
                    Full Legal Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ramesh Kumar"
                    value={guarantorForm.name}
                    onChange={(e) => setGuarantorForm({ ...guarantorForm, name: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      border: '1px solid #d1d5db',
                      fontSize: '13px'
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>
                    Relationship with Borrower
                  </label>
                  <select
                    value={guarantorForm.relationship}
                    onChange={(e) => setGuarantorForm({ ...guarantorForm, relationship: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      border: '1px solid #d1d5db',
                      fontSize: '13px',
                      background: 'white'
                    }}
                  >
                    <option value="Father / Mother">Father / Mother</option>
                    <option value="Spouse">Spouse</option>
                    <option value="Brother / Sister">Brother / Sister</option>
                    <option value="Family / Relative">Family / Relative</option>
                    <option value="Friend / Colleague">Friend / Colleague</option>
                    <option value="Business Partner">Business Partner</option>
                    <option value="Neighbor">Neighbor</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              {/* Phone & City */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    placeholder="10-digit mobile"
                    value={guarantorForm.phone}
                    onChange={(e) => setGuarantorForm({ ...guarantorForm, phone: e.target.value.replace(/\D/g, '') })}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      border: '1px solid #d1d5db',
                      fontSize: '13px'
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>
                    City / Town
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Hyderabad"
                    value={guarantorForm.city}
                    onChange={(e) => setGuarantorForm({ ...guarantorForm, city: e.target.value })}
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

              {/* Aadhaar & PAN */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>
                    Aadhaar Number (12 Digits)
                  </label>
                  <input
                    type="text"
                    maxLength={12}
                    placeholder="1234 5678 9012"
                    value={guarantorForm.aadhar}
                    onChange={(e) => setGuarantorForm({ ...guarantorForm, aadhar: e.target.value.replace(/\D/g, '') })}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      border: '1px solid #d1d5db',
                      fontSize: '13px'
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>
                    PAN Number
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    placeholder="ABCDE1234F"
                    value={guarantorForm.pan}
                    onChange={(e) => setGuarantorForm({ ...guarantorForm, pan: e.target.value.toUpperCase() })}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      border: '1px solid #d1d5db',
                      fontSize: '13px',
                      textTransform: 'uppercase'
                    }}
                  />
                </div>
              </div>

              {/* Full Address */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>
                  Residential Address / Landmarks
                </label>
                <input
                  type="text"
                  placeholder="Plot/Door No, Street, Colony, Village/Town"
                  value={guarantorForm.address}
                  onChange={(e) => setGuarantorForm({ ...guarantorForm, address: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #d1d5db',
                    fontSize: '13px'
                  }}
                />
              </div>

              {/* Employment & Annual Income */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>
                    Employment Type
                  </label>
                  <select
                    value={guarantorForm.employmentType}
                    onChange={(e) => setGuarantorForm({ ...guarantorForm, employmentType: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      border: '1px solid #d1d5db',
                      fontSize: '13px',
                      background: 'white'
                    }}
                  >
                    <option value="Salaried">Salaried</option>
                    <option value="Self-Employed">Self-Employed</option>
                    <option value="Business Owner">Business Owner</option>
                    <option value="Agriculture / Farmer">Agriculture / Farmer</option>
                    <option value="Daily Wage / Labor">Daily Wage / Labor</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#374151', marginBottom: '4px' }}>
                    Annual Income (₹)
                  </label>
                  <input
                    type="number"
                    placeholder="e.g. 350000"
                    value={guarantorForm.grossAnnualIncome}
                    onChange={(e) => setGuarantorForm({ ...guarantorForm, grossAnnualIncome: e.target.value })}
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

              {/* Consent confirmation checkbox */}
              <label style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                marginTop: '4px',
                cursor: 'pointer',
                fontSize: '12px',
                color: '#374151',
                lineHeight: 1.4
              }}>
                <input
                  type="checkbox"
                  checked={guarantorForm.consentGiven}
                  onChange={(e) => setGuarantorForm({ ...guarantorForm, consentGiven: e.target.checked })}
                  style={{ marginTop: '2px' }}
                />
                <span>
                  Confirm that guarantor has submitted identity proof and consents to joint co-obligation for this loan.
                </span>
              </label>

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
                onClick={() => setGuarantorModalOpen(false)}
                disabled={savingGuarantor}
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
                disabled={savingGuarantor}
                style={{
                  padding: '8px 20px',
                  borderRadius: '6px',
                  border: 'none',
                  background: '#1e40af',
                  color: 'white',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: savingGuarantor ? 'not-allowed' : 'pointer',
                  opacity: savingGuarantor ? 0.7 : 1
                }}
              >
                {savingGuarantor ? 'Attaching...' : '✓ Attach Guarantor'}
              </button>
            </div>
          </form>
        </div>
      </div>
    )}

    {/* Official No-Objection Certificate (NOC) Modal */}
    {showNocModal && (
      <NocModal loan={loan} onClose={() => setShowNocModal(false)} />
    )}

    {/* Foreclosure / Early Settlement Modal */}
    {showForeclosureModal && (
      <ForeclosureModal
        loan={loan}
        onClose={() => setShowForeclosureModal(false)}
        onSuccess={(updatedLoan) => {
          setLoan(updatedLoan);
          setShowForeclosureModal(false);
          setShowNocModal(true);
        }}
      />
    )}

    {/* Physical Book Style Loan Account Ledger */}
    {showLedgerModal && (
      <LoanLedgerModal
        loan={loan}
        onClose={() => setShowLedgerModal(false)}
      />
    )}

    {/* Instant Loan Disbursal Modal */}
    {showDisburseModal && (
      <LoanDisbursalModal
        loan={loan}
        onClose={() => setShowDisburseModal(false)}
        onSuccess={async (voucher) => {
          setShowDisburseModal(false);
          setActiveVoucher(voucher);
          setShowVoucherModal(true);
          // reload loan details
          try {
            const res = await fetch(`${API_URL}/api/loans/${id}`, {
              headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }
            });
            const fresh = await res.json();
            setLoan(fresh);
          } catch (e) {
            console.error(e);
          }
        }}
      />
    )}

    {/* Official Disbursal Voucher Modal */}
    {showVoucherModal && (
      <DisbursalVoucherModal
        voucher={activeVoucher || loan.disbursalVoucher}
        company={loan.company}
        onClose={() => setShowVoucherModal(false)}
      />
    )}

    {/* Setup UPI AutoPay / e-NACH Mandate Modal */}
    {showAutoPayModal && (
      <SetupAutoPayModal
        loan={loan}
        onClose={() => setShowAutoPayModal(false)}
        onSuccess={async (mandate) => {
          setShowAutoPayModal(false);
          // reload loan
          try {
            const res = await fetch(`${API_URL}/api/loans/${id}`, {
              headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }
            });
            const fresh = await res.json();
            setLoan(fresh);
          } catch (e) {
            console.error(e);
          }
        }}
      />
    )}

    {/* Official Mandate Registration Certificate Modal */}
    {showMandateCertModal && (
      <MandateCertificateModal
        mandate={loan.mandate}
        company={loan.company}
        onClose={() => setShowMandateCertModal(false)}
      />
    )}

    {/* Draft Legal Notice Modal */}
    {showGenerateNoticeModal && (
      <GenerateLegalNoticeModal
        loan={loan}
        onClose={() => setShowGenerateNoticeModal(false)}
        onSuccess={async (notice) => {
          setShowGenerateNoticeModal(false);
          setActiveLegalNotice(notice);
          setShowViewNoticeModal(true);
          // reload loan
          try {
            const res = await fetch(`${API_URL}/api/loans/${id}`, {
              headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }
            });
            const fresh = await res.json();
            setLoan(fresh);
          } catch (e) {
            console.error(e);
          }
        }}
      />
    )}

    {/* View & Print Legal Notice Modal */}
    {showViewNoticeModal && (
      <LegalNoticeViewModal
        notice={activeLegalNotice || loan.latestLegalNotice}
        onClose={() => setShowViewNoticeModal(false)}
      />
    )}

    {/* Log Field Visit Modal */}
    {showVisitModal && (
      <LogFieldVisitModal
        customer={loan.customer}
        loanId={loan.id}
        onClose={() => setShowVisitModal(false)}
        onSuccess={(visit) => {
          setShowVisitModal(false);
          alert(`✅ Field visit proof logged successfully!\n\nGPS Coordinates & photo evidence captured for ${loan.customer?.name}.`);
        }}
      />
    )}
    {/* Loan Restructuring Modal */}
    {showRestructureModal && (
      <LoanRestructureModal
        loan={loan}
        onClose={() => setShowRestructureModal(false)}
        onSuccess={async (addendum) => {
          setShowRestructureModal(false);
          setActiveAddendum(addendum);
          setShowAddendumModal(true);
          // reload loan
          try {
            const res = await fetch(`${API_URL}/api/loans/${id}`, {
              headers: { Authorization: `Bearer ${localStorage.getItem('token') || ''}` }
            });
            const fresh = await res.json();
            setLoan(fresh);
          } catch (e) {
            console.error(e);
          }
        }}
      />
    )}

    {/* 24-Hour Pre-Debit AutoPay Center Modal */}
    {showPreDebitModal && (
      <PreDebitNotificationModal
        loanId={loan?.id}
        onClose={() => setShowPreDebitModal(false)}
      />
    )}

        {/* Restructure Addendum Modal */}
    {showAddendumModal && (
      <RestructureAddendumModal
        addendum={activeAddendum || loan.latestRestructuringAddendum}
        company={loan.company}
        onClose={() => setShowAddendumModal(false)}
      />
    )}
    </>
  );
}
