import { z } from "zod";

const UserVerificationSchema = z.object({
	id: z.string(),
	token: z.string(),
	code: z.string().length(6),
});

export const SignupSchema = z.object({
	email: z.email(),
	password: z.string().min(8),
	fullName: z.string().min(1).optional(),
});

export const LoginSchema = z.object({
	emailOrUsername: z.string().min(1),
	password: z.string().min(1),
});

export const CompleteSignupSchema = z.object({
	userVerification: z.object({
		id: UserVerificationSchema.shape.id,
		token: UserVerificationSchema.shape.token,
	}),
	username: z.string().min(3).max(50),
});

export const CompleteLoginSchema = z.object({
	userVerification: z.object({
		id: UserVerificationSchema.shape.id,
		token: UserVerificationSchema.shape.token,
	}),
});

export const DoUserVerificationSchema = z.object({
	userVerification: z.object({
		id: UserVerificationSchema.shape.id,
		token: UserVerificationSchema.shape.token,
		code: UserVerificationSchema.shape.code,
	}),
});

export const ResendUserVerificationCodeSchema = z.object({
	userVerification: z.object({
		id: UserVerificationSchema.shape.id,
		token: UserVerificationSchema.shape.token,
	}),
});

export const PasswordResetSchema = z.object({
	email: z.email(),
});

export const NewPasswordSchema = z.object({
	userVerification: z.object({
		id: UserVerificationSchema.shape.id,
		token: UserVerificationSchema.shape.token,
	}),
	newPassword: z.string().min(8),
});

export type SignupInput = z.infer<typeof SignupSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;
export type CompleteSignupInput = z.infer<typeof CompleteSignupSchema>;
export type CompleteLoginInput = z.infer<typeof CompleteLoginSchema>;
export type DoUserVerificationInput = z.infer<typeof DoUserVerificationSchema>;
export type ResendUserVerificationCodeInput = z.infer<
	typeof ResendUserVerificationCodeSchema
>;
export type PasswordResetInput = z.infer<typeof PasswordResetSchema>;
export type NewPasswordInput = z.infer<typeof NewPasswordSchema>;
