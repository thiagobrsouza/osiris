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

export const mfaVerifySchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'O código tem 6 números.')
      .optional(),
    recoveryCode: z.string().trim().min(8).max(20).optional(),
  })
  .refine((v) => v.code || v.recoveryCode, {
    message: 'Informe o código do app ou um código de recuperação.',
    path: ['code'],
  });
export type MfaVerifyInput = z.infer<typeof mfaVerifySchema>;

export const mfaCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'O código tem 6 números.'),
});
export type MfaCodeInput = z.infer<typeof mfaCodeSchema>;

export const mfaDisableSchema = z.object({
  password: z.string().min(1, 'Informe a senha atual.').max(256),
  code: z.string().trim().min(6, 'Informe o código.').max(20),
});
export type MfaDisableInput = z.infer<typeof mfaDisableSchema>;

export const updateMeSchema = z
  .object({
    name: z.string().trim().min(2, 'Informe o nome.').max(120).optional(),
    phone: z
      .string()
      .trim()
      .max(30)
      .regex(/^[\d\s()+-]*$/, 'Use só números, espaços e ( ) + -.')
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional(),
  })
  .strict();
export type UpdateMeInput = z.infer<typeof updateMeSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Informe a senha atual.').max(256),
  newPassword: z.string().min(1, 'Informe a nova senha.').max(256),
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
