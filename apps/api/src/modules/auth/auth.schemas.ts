import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Informe o e-mail.').max(254),
  password: z.string().min(1, 'Informe a senha.').max(256),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const inviteTokenSchema = z.object({ token: z.string().min(10).max(200) });
export type InviteTokenInput = z.infer<typeof inviteTokenSchema>;

export const acceptInviteSchema = z.object({
  token: z.string().min(10).max(200),
  password: z.string().min(1, 'Informe a senha.').max(256),
});
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().min(1, 'Informe o e-mail.').max(254),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  email: z.string().trim().min(1, 'Informe o e-mail.').max(254),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'O código tem 6 números.'),
  newPassword: z.string().min(1, 'Informe a nova senha.').max(256),
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
