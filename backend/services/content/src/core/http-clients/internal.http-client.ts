import ky from "ky";

export const internalHttpClient = ky.create({
	retry: { limit: 1 },
});
