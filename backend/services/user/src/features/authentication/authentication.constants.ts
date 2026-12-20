export const AuthenticationRoutesTag = "Authentication";

export const UserVerificationGoals = {
	signup: "signup",
	login: "login",
	passwordReset: "password_reset",
	emailChange: "email_change",
} as const;

export const MAXIMUM_NUMBER_OF_CODE_TRANSFERS_VIA_EMAIL = 5;
export const MAXIMUM_NUMBER_OF_FAILED_ATTEMPTS = 5;
export const USER_VERIFICATION_LIFETIME_IN_MINUTES = 10;
