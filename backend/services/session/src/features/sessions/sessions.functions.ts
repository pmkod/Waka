import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const generateSessionToken = () => randomBytes(48).toString("base64url");

export const hashSessionToken = (token: string) =>
	createHash("sha256").update(token).digest("hex");

export const sessionTokenMatchesHash = (token: string, expectedHash: string) => {
	const actual = Buffer.from(hashSessionToken(token), "hex");
	const expected = Buffer.from(expectedHash, "hex");

	return actual.length === expected.length && timingSafeEqual(actual, expected);
};
