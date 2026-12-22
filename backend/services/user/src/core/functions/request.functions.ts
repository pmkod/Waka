import type { NodeRequest } from "@nestjs/platform-node";

const normalizeHeader = (value: string | undefined, maxLength: number) => {
	const normalizedValue = value?.trim();
	return normalizedValue ? normalizedValue.slice(0, maxLength) : null;
};

const readHeader = (request: NodeRequest, name: string): string | undefined => {
	const value = request.headers[name.toLowerCase()];
	return Array.isArray(value) ? value[0] : value;
};

export const getRequestClientMetadata = (request: NodeRequest) => ({
	ipAddress: normalizeHeader(
		readHeader(request, "x-forwarded-for")?.split(",")[0] ??
			readHeader(request, "x-real-ip"),
		255,
	),
	userAgent: normalizeHeader(readHeader(request, "user-agent"), 1024),
});
