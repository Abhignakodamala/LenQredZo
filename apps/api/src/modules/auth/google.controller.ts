import { Request, Response } from 'express';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import prisma from '../../lib/prisma';
import { logAudit } from '../../utils/audit';
import { recordSuccessfulLogin } from './login-events';
import { generateOTP, saveOTP, verifyOTP, sendEmailOTP } from './otp.service';

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

function issueGoogleJwt(user: any) {
  return jwt.sign(
    { userId: user.id, role: user.role, companyId: user.companyId, branchId: user.branchId },
    process.env.JWT_SECRET as string,
    { expiresIn: '7d' }
  );
}

export const googleLogin = async (req: Request, res: Response) => {
  try {
    const { credential } = req.body; // the ID token JWT from Google Identity Services
    if (!credential) return res.status(400).json({ message: 'Missing Google credential' });

    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    if (!payload?.email) return res.status(400).json({ message: 'Could not read Google account email' });
    if (!payload.email_verified) return res.status(400).json({ message: 'Google account email is not verified' });

    // Deliberately does NOT auto-create accounts — LenQredzo staff are added by an owner/admin,
    // not self-registered via Google. Same access model as your existing password/OTP login.
    const user = await prisma.user.findUnique({ where: { email: payload.email } });
    if (!user) {
      return res.status(404).json({ message: 'No LenQredzo account found for this Google email. Ask your admin to add you first.' });
    }

    // Check if this user has already completed first-time Google OTP verification
    const existingVerified = await prisma.auditLog.findFirst({
      where: {
        entityType: 'User',
        entityId: user.id,
        action: 'GOOGLE_OTP_VERIFIED',
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!existingVerified) {
      const code = generateOTP();
      await saveOTP({ email: user.email, code, type: 'google_first_login' });
      const emailSent = await sendEmailOTP(user.email, code, 'login_otp', {
        applicantName: user.name,
      });

      return res.json({
        requiresOtp: true,
        email: user.email,
        name: user.name,
        emailSent,
        devOtp: process.env.NODE_ENV === 'production' ? undefined : code,
        message: 'First-time Google login detected. Please enter the 6-digit OTP sent to your email.',
      });
    }

    const token = issueGoogleJwt(user);

    await logAudit({ req, action: 'login_google', entityType: 'User', entityId: user.id, details: 'User logged in with Google (returning verified user)' });
    await recordSuccessfulLogin(req, user.id, 'google');

    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, companyId: user.companyId },
    });
  } catch (err: any) {
    console.error('GOOGLE LOGIN ERROR:', err);
    res.status(401).json({ message: 'Google sign-in failed. Please try again.' });
  }
};

export const verifyGoogleFirstOtp = async (req: Request, res: Response) => {
  try {
    const { email, code } = req.body;
    if (!email || !code) {
      return res.status(400).json({ message: 'Email and 6-digit OTP code are required' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const result = await verifyOTP({ email: cleanEmail, code: String(code).trim(), type: 'google_first_login' });
    if (!result.valid) {
      return res.status(400).json({ message: result.message });
    }

    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const token = issueGoogleJwt(user);

    await logAudit({ req, action: 'GOOGLE_OTP_VERIFIED', entityType: 'User', entityId: user.id, details: 'First-time Google login OTP verified' });
    await logAudit({ req, action: 'login_google', entityType: 'User', entityId: user.id, details: 'User logged in with Google after first-time OTP verification' });
    await recordSuccessfulLogin(req, user.id, 'google');

    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, companyId: user.companyId },
    });
  } catch (err: any) {
    console.error('GOOGLE OTP VERIFY ERROR:', err);
    res.status(500).json({ message: 'Failed to verify OTP for Google login.' });
  }
};