import { Router } from 'express';
import { googleLogin, verifyGoogleFirstOtp } from './google.controller';

const router = Router();

router.post('/login', googleLogin);
router.post('/verify-otp', verifyGoogleFirstOtp);

export default router;
