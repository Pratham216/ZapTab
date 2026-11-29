import { v4 as uuidv4 } from "uuid";
import bcrypt from "bcryptjs";
import { isValidUpiId, normalizeUpiId } from "@zaptab/shared";
import { User, IUser } from "../models/User";

const PASSWORD_ROUNDS = 10;

export function serializeUser(user: IUser) {
  return {
    id: user._id.toString(),
    clerkId: user.clerkId,
    email: user.email,
    name: user.name,
    upiId: user.upiId ?? "",
    hasUpi: !!user.upiId,
  };
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function localAuthId(email: string): string {
  return `pwd:${normalizeEmail(email)}`;
}

function assertValidCredentials(email: string, password: string, name?: string) {
  const normalized = normalizeEmail(email);
  if (!normalized || !normalized.includes("@")) {
    throw new Error("Enter a valid email address");
  }
  if (password.length < 6) {
    throw new Error("Password must be at least 6 characters");
  }
  if (name !== undefined && !name.trim()) {
    throw new Error("Enter your name");
  }
  return normalized;
}

export async function findOrCreateUserFromClerk(input: {
  clerkId: string;
  email: string;
  name: string;
}) {
  const normalizedEmail = input.email ? normalizeEmail(input.email) : "";

  // 1. Try finding user by clerkId
  let user = await User.findOne({ clerkId: input.clerkId });

  // 2. If not found by clerkId, search by email to link existing local or previous OAuth account
  if (!user && normalizedEmail) {
    user = await User.findOne({ email: normalizedEmail });
    if (user) {
      user.clerkId = input.clerkId;
    }
  }

  if (user) {
    let changed = false;
    if (user.clerkId !== input.clerkId) {
      user.clerkId = input.clerkId;
      // A password set through /auth/register was never email-verified, so
      // whoever set it may not own this inbox. Clerk has verified it; drop the
      // password so the verified owner is the only one who can sign in.
      // Changing clerkId also invalidates tokens issued to the old identity.
      user.passwordHash = undefined;
      changed = true;
    }
    if (normalizedEmail && user.email !== normalizedEmail) {
      user.email = normalizedEmail;
      changed = true;
    }
    if (input.name && user.name !== input.name) {
      user.name = input.name;
      changed = true;
    }
    if (changed) await user.save();
    return user;
  }

  // 3. User does not exist, create a new record
  try {
    user = await User.create({
      clerkId: input.clerkId,
      email: normalizedEmail,
      name: input.name || "Host",
      participantGuestId: uuidv4(),
    });
    return user;
  } catch (err: unknown) {
    // If a duplicate email collision occurred concurrently or with existing record, link it
    if (normalizedEmail && (err as { code?: number })?.code === 11000) {
      const existing = await User.findOne({ email: normalizedEmail });
      if (existing) {
        existing.clerkId = input.clerkId;
        existing.passwordHash = undefined;
        if (input.name && existing.name !== input.name) existing.name = input.name;
        await existing.save();
        return existing;
      }
    }
    throw err;
  }
}

export async function registerUserWithPassword(input: {
  email: string;
  password: string;
  name: string;
}) {
  const email = assertValidCredentials(input.email, input.password, input.name);
  const clerkId = localAuthId(email);

  const existing = await User.findOne({
    $or: [{ email }, { clerkId }],
  });

  if (existing) {
    // Never attach a password to an existing account: the email isn't
    // verified here, so that would let anyone take over an OAuth account.
    throw new Error(
      existing.passwordHash
        ? "An account with this email already exists. Sign in instead."
        : "An account with this email already exists. Sign in with Google or Apple."
    );
  }

  const passwordHash = await bcrypt.hash(input.password, PASSWORD_ROUNDS);
  const user = await User.create({
    clerkId,
    email,
    name: input.name.trim() || "Host",
    passwordHash,
    participantGuestId: uuidv4(),
  });

  return user;
}

export async function loginUserWithPassword(input: {
  email: string;
  password: string;
}) {
  const email = assertValidCredentials(input.email, input.password);
  const user = await User.findOne({ email });

  // One message for every failure so the endpoint doesn't reveal which
  // emails have accounts.
  const ok =
    !!user?.passwordHash && (await bcrypt.compare(input.password, user.passwordHash));
  if (!user || !ok) {
    throw new Error(
      "Incorrect email or password. If you signed up with Google or Apple, use that instead."
    );
  }

  return user;
}

export async function updateUserUpi(userId: string, upiId: string) {
  const user = await User.findById(userId);
  if (!user) throw new Error("User not found");

  const trimmed = upiId.trim();
  if (!trimmed) {
    user.upiId = undefined;
    await user.save();
    return user;
  }

  if (!isValidUpiId(trimmed)) {
    throw new Error("Invalid UPI ID. Use format: name@bank (e.g. you@ybl)");
  }

  user.upiId = normalizeUpiId(trimmed);
  await user.save();
  return user;
}

export async function getUserById(userId: string) {
  return User.findById(userId);
}
