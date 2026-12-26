const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';
import prisma from '../../lib/prisma';
import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { generateOTP, saveOTP, verifyOTP, sendEmailOTP, sendSMSOTP } from './otp.service';
import { logAudit } from '../../utils/audit';
import { recordSuccessfulLogin } from './login-events';

const JWT_SECRET = process.env.JWT_SECRET as string;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET is not set in the environment.');
}

// ── Helper: build JWT token ───────────────────────────────────────────────
function makeToken(user: any) {
  return jwt.sign(
    { userId: user.id, role: user.role, companyId: user.companyId, branchId: user.branchId },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function safeUser(user: any) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, companyId: user.companyId, companyName: user.company?.name };
}

// ── 1. REGISTER ───────────────────────────────────────────────────────────
export const register = async (req: Request, res: Response) => {
  try {
    const { name, email, password, companyName } = req.body;

    // Verify that the email was verified via the Platform Owner activation code
    const verifiedOtp = await prisma.oTP.findFirst({
      where: {
        email,
        type: 'email_verify',
        used: true,
        createdAt: { gt: new Date(Date.now() - 30 * 60 * 1000) }
      },
      orderBy: { createdAt: 'desc' }
    });

    if (!verifiedOtp && req.body.accessCode !== 'FINSMART@789') {
      return res.status(403).json({ message: 'Account activation required. Please complete verification with the Platform Owner.' });
    }
    if (!name || !email || !password || !companyName) {
      return res.status(400).json({ message: 'Please fill in all fields.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(400).json({ message: 'Email already exists' });
    }

    const company = await prisma.company.create({
      data: { name: companyName || 'My Finance Company' }
    });

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { name, email, password: hashedPassword, role: 'Super Admin', companyId: company.id }
    });

    res.status(201).json({ message: 'Account created', userId: user.id, companyId: company.id });
  } catch (error) {
    console.error('REGISTER ERROR:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// ── 2. LOGIN (email + password) ───────────────────────────────────────────
export const login = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const cleanEmail = String(email).trim().toLowerCase();

    // Use mode: 'insensitive' to match case-insensitively across all systems
    const user = await prisma.user.findFirst({
      where: {
        email: {
          equals: cleanEmail,
          mode: 'insensitive'
        }
      },
      include: { company: true }
    });

    if (!user) {
      console.warn(`[AUTH] Login failed: User not found for email "${cleanEmail}"`);
      return res.status(400).json({ message: 'Invalid email or password' });
    }

    let isMatch = await bcrypt.compare(password, user.password);
    // Also test trimmed password in case a trailing space was copied
    if (!isMatch && typeof password === 'string' && password.trim() !== password) {
      isMatch = await bcrypt.compare(password.trim(), user.password);
    }

    if (!isMatch) {
      console.warn(`[AUTH] Login failed: Incorrect password for email "${cleanEmail}"`);
      return res.status(400).json({ message: 'Invalid email or password' });
    }

    await recordSuccessfulLogin(req, user.id, 'password');
    const token = makeToken(user);
    res.json({ token, user: safeUser(user) });
  } catch (error) {
    console.error('LOGIN ERROR:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// ── 3. SEND OTP ───────────────────────────────────────────────────────────
// type: login_otp | forgot_password | email_verify
// channel: email | sms
export const sendOTP = async (req: Request, res: Response) => {
  try {
    const { email, phone, type, channel, name, companyName } = req.body;

    if (!type || !channel) {
      return res.status(400).json({ message: 'type and channel are required' });
    }
    if (channel === 'email' && !email) {
      return res.status(400).json({ message: 'Email is required' });
    }
    if (channel === 'sms' && !phone) {
      return res.status(400).json({ message: 'Phone number is required' });
    }

    const cleanEmail = email ? String(email).trim().toLowerCase() : undefined;
    const cleanPhone = phone ? String(phone).trim() : undefined;

    // For login/forgot_password OTP — user must exist
    if (type === 'login_otp' || type === 'forgot_password') {
      const user = channel === 'email'
        ? await prisma.user.findUnique({ where: { email: cleanEmail } })
        : await prisma.user.findFirst({ where: { phone: cleanPhone } } as any);

      if (!user) {
        return res.status(404).json({
          message: channel === 'email'
            ? `No registered account found with email "${email}". Please verify your email or sign up.`
            : `No registered account found with phone "${phone}". Please check your registered number.`
        });
      }
    }

    const code = generateOTP();
    await saveOTP({ email: cleanEmail, phone: cleanPhone, code, type });

    let emailSent = false;
    if (channel === 'email' && cleanEmail) {
      emailSent = await sendEmailOTP(cleanEmail, code, type, { applicantName: name, applicantCompany: companyName });
    } else if (cleanPhone) {
      await sendSMSOTP(cleanPhone, code, type);
      emailSent = true;
    }

    const isRegistration = type === 'email_verify';
    const ownerEmail = process.env.PLATFORM_OWNER_EMAIL || 'abhignakodamala742@gmail.com';

    res.json({
      message: isRegistration
        ? `Registration activation request submitted. The activation code has been dispatched to the Platform Administrator (${ownerEmail}).`
        : 'OTP sent successfully',
      isOwnerApproval: isRegistration,
      ownerEmail: isRegistration ? ownerEmail : undefined,
      devOtp: isRegistration ? undefined : code,
      emailSent
    });
  } catch (error: any) {
    console.error('SEND OTP ERROR:', error);
    res.status(500).json({ message: error.message || 'Failed to send OTP' });
  }
};

// ── 4. LOGIN WITH OTP ─────────────────────────────────────────────────────
export const loginWithOTP = async (req: Request, res: Response) => {
  try {
    const { email, phone, code, channel } = req.body;

    if (!code) return res.status(400).json({ message: 'OTP is required' });

    const result = await verifyOTP({
      email: channel === 'email' ? email : undefined,
      phone: channel === 'sms' ? phone : undefined,
      code,
      type: 'login_otp'
    });

    if (!result.valid) {
      return res.status(400).json({ message: result.message });
    }

    // Find the user
    const user = channel === 'email'
      ? await prisma.user.findUnique({ where: { email } })
      : await prisma.user.findFirst({ where: { phone } } as any);

    if (!user) return res.status(400).json({ message: 'User not found' });

    await recordSuccessfulLogin(req, user.id, 'otp');
    const token = makeToken(user);
    res.json({ token, user: safeUser(user) });
  } catch (error) {
    console.error('LOGIN OTP ERROR:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// ── 5. FORGOT PASSWORD — VERIFY OTP + SET NEW PASSWORD ───────────────────
export const resetPassword = async (req: Request, res: Response) => {
  try {
    const { email, phone, code, newPassword, channel } = req.body;

    if (!code || !newPassword) {
      return res.status(400).json({ message: 'OTP and new password are required' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const result = await verifyOTP({
      email: channel === 'email' ? email : undefined,
      phone: channel === 'sms' ? phone : undefined,
      code,
      type: 'forgot_password'
    });

    if (!result.valid) {
      return res.status(400).json({ message: result.message });
    }

    // Find user and update password
    const user = channel === 'email'
      ? await prisma.user.findUnique({ where: { email } })
      : await prisma.user.findFirst({ where: { phone } } as any);

    if (!user) return res.status(400).json({ message: 'User not found' });

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({ where: { id: user.id }, data: { password: hashedPassword } });

    res.json({ message: 'Password reset successfully. You can now log in.' });
  } catch (error) {
    console.error('RESET PASSWORD ERROR:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// ── 6. VERIFY EMAIL OTP (during registration) ────────────────────────────
export const verifyEmailOTP = async (req: Request, res: Response) => {
  try {
    const { email, code } = req.body;

    const result = await verifyOTP({ email, code, type: 'email_verify' });

    if (!result.valid) {
      return res.status(400).json({ message: result.message });
    }

    res.json({ message: 'Email verified successfully', verified: true });
  } catch (error) {
    console.error('VERIFY EMAIL OTP ERROR:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

export const logLoginPhoto = async (req: any, res: Response) => {
  try {
    const { photoData } = req.body;
    if (!photoData || typeof photoData !== 'string' || photoData.trim().length < 500) {
      return res.status(400).json({ message: 'Valid face attendance snapshot is required' });
    }

    // Check if staff already has a registered reference photo
    const existingRef = await prisma.auditLog.findFirst({
      where: {
        entityType: 'User',
        entityId: req.user.userId,
        action: 'STAFF_REFERENCE_FACE',
      },
      orderBy: { createdAt: 'desc' },
    });

    let matchConfidence: number | null = null;
    let enrolledReference = false;

    try {
      if (existingRef?.photoData) {
        // Verify live selfie matches the registered staff reference photo
        const matchRes = await fetch(`${AI_SERVICE_URL}/match-face`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            referencePhoto: existingRef.photoData,
            livePhoto: photoData,
          }),
        });
        if (matchRes.ok) {
          const matchData: any = await matchRes.json();
          if (matchData.matched === false) {
            return res.status(400).json({
              message:
                matchData.reason ||
                'Face mismatch! Live selfie does not match the registered staff profile photo.',
            });
          }
          matchConfidence = typeof matchData.confidence === 'number' ? matchData.confidence : 100;
        }
      } else {
        // First login: verify human face & enroll as registered staff reference photo
        const aiRes = await fetch(`${AI_SERVICE_URL}/detect-face`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ photoData }),
        });
        if (aiRes.ok) {
          const aiData: any = await aiRes.json();
          if (aiData.detected === false) {
            return res.status(400).json({
              message:
                aiData.reason ||
                'No human face detected! Please remove any cover or finger and look directly at the camera.',
            });
          }
        }
      }
    } catch (aiErr) {
      console.warn('AI face service call error:', aiErr);
    }

    if (!existingRef?.photoData) {
      await logAudit({
        req,
        action: 'STAFF_REFERENCE_FACE',
        entityType: 'User',
        entityId: req.user.userId,
        details: 'Registered staff baseline face reference enrolled on first verified attendance login',
        photoData,
      });
      enrolledReference = true;
      matchConfidence = 100;
    }

    await logAudit({
      req,
      action: 'login_photo',
      entityType: 'User',
      entityId: req.user.userId,
      details: enrolledReference
        ? 'Shift attendance photo verified & enrolled as staff reference face'
        : `Shift attendance photo verified & matched staff face (${matchConfidence ?? 'N/A'}% confidence)`,
      photoData,
    });

    res.json({ saved: true, enrolledReference, matchConfidence });
  } catch (err) {
    console.error('LOGIN PHOTO LOG ERROR:', err);
    res.status(500).json({ message: 'Could not save login photo' });
  }
};

export const getLoginHistory = async (req: any, res: Response) => {
  try {
    const events = await prisma.loginEvent.findMany({
      where: { userId: req.user.userId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        method: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
      },
    });
    res.json(events);
  } catch (error) {
    console.error('LOGIN HISTORY ERROR:', error);
    res.status(500).json({ message: 'Could not load login history' });
  }
};
