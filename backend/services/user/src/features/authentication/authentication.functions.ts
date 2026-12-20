import {
	generateRandomDigits,
	generateRandomString,
} from "@/core/functions/random.functions";
import { USER_VERIFICATION_LIFETIME_IN_MINUTES } from "./authentication.constants";

const hashAlgorithm = "argon2id";

export const generateUserVerificationCode = (): string => {
	return generateRandomDigits(6);
};

export const hashUserVerificationCode = (code: string) => {
	return Bun.password.hash(code, { algorithm: hashAlgorithm });
};

export const compareUserVerificationCodeToHash = ({
	code,
	hash,
}: {
	code: string;
	hash: string;
}) => {
	return Bun.password.verify(code, hash, hashAlgorithm);
};

export const hashPassword = (password: string) => {
	return Bun.password.hash(password, { algorithm: hashAlgorithm });
};

export const comparePasswordToHash = ({
	password,
	hash,
}: {
	password: string;
	hash: string;
}) => {
	return Bun.password.verify(password, hash, hashAlgorithm);
};

export const generateUserVerificationToken = (): string => {
	return generateRandomString(32);
};

export const isUserVerificationExpired = (userVerification: {
	createdAt: Date;
}): boolean => {
	const expirationTime = new Date(
		userVerification.createdAt.getTime() +
			USER_VERIFICATION_LIFETIME_IN_MINUTES * 60 * 1000,
	);
	return expirationTime < new Date();
};
