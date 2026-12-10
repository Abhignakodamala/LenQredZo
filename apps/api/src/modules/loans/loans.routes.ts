import { Router } from 'express';
import {
  createLoan,
  getAllLoans,
  getLoanById,
  updateLoanStatus,
  disburseLoan,
  markEmiPaid,
  getCollections,
  bulkCollectEmis,
  getPayments,
  deleteLoan,
  addGuarantorToLoan,
  updateGuarantor,
  deleteGuarantor,
  forecloseLoan,
  triggerMidnightPenaltyJob,
  generateLegalNotice,
  getLoanLegalNotices,
  restructureLoan,
  getLoanRestructuringAddenda,
  getNpaAgeingMatrix,
  exportCreditBureauData,
  saveLoanCEntries
} from './loans.controller';
import { protect } from '../../middleware/auth';
import { requirePermission, requireAnyPermission } from '../../utils/permissions';

const router = Router();

// Bureau Export & NPA Analytics (Before :id param route)
router.get('/analytics/npa-ageing', protect, getNpaAgeingMatrix);
router.get('/bureau/export', protect, requireAnyPermission(['data:export', 'loan:approve']), exportCreditBureauData);

// Viewing is open to all logged-in staff.
router.get('/', protect, getAllLoans);
router.get('/collections/all', protect, getCollections);
router.post('/collections/bulk-pay', protect, requirePermission('collection:collect'), bulkCollectEmis);
router.get('/payments/all', protect, getPayments);
router.get('/:id', protect, getLoanById);

// Actions are gated by permission.
router.post('/cron/accrue-penalties', protect, requirePermission('loan:approve'), triggerMidnightPenaltyJob);
router.post('/', protect, requirePermission('loan:create'), createLoan);
router.post('/:id/disburse', protect, requirePermission('loan:approve'), disburseLoan);
router.post('/:id/c-entries', protect, saveLoanCEntries);
router.put('/:id', protect, requirePermission('loan:approve'), updateLoanStatus);
router.post('/:id/foreclose', protect, requirePermission('loan:approve'), forecloseLoan);
router.post('/:id/restructure', protect, requirePermission('loan:approve'), restructureLoan);
router.get('/:id/restructure-addenda', protect, getLoanRestructuringAddenda);
router.put('/emi/:emiId/pay', protect, requirePermission('collection:collect'), markEmiPaid);

// Guarantor management
router.post('/:id/guarantors', protect, requirePermission('loan:create'), addGuarantorToLoan);
router.put('/:id/guarantors/:guarantorId', protect, requirePermission('loan:create'), updateGuarantor);
router.delete('/:id/guarantors/:guarantorId', protect, requirePermission('loan:create'), deleteGuarantor);

// Legal Notices (Section 138 NI Act / Section 25 PSS Act / Recall Demand)
router.post('/:id/legal-notice', protect, generateLegalNotice);
router.get('/:id/legal-notices', protect, getLoanLegalNotices);

router.delete('/:id', protect, deleteLoan);
export default router;
