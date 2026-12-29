const normalizeHeader = (value: string | undefined, maxLength: number) => {
	const normalizedValue = value?.trim();
	return normalizedValue ? normalizedValue.slice(0, maxLength) : null;
};

const getRequestClientMetadata = (
	headers: Record<string, string | undefined>,
) => ({
	ipAddress: normalizeHeader(
		headers["x-forwarded-for"]?.split(",")[0] ?? headers["x-real-ip"],
		255,
	),
	userAgent: normalizeHeader(headers["user-agent"], 1024),
});

export { getRequestClientMetadata };
