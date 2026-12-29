import type { AuthenticatedUser } from "./types/authenticated-user";

type SendToParams = {
	authenticatedUser?: AuthenticatedUser;
	request: Request;
	target: string;
};

const createUpstreamHeaders = (
	incomingHeaders: Headers | Record<string, string>,
	authenticatedUser?: AuthenticatedUser,
) => {
	const headers = new Headers(incomingHeaders);
	headers.delete("host");
	headers.delete("authorization");

	for (const headerName of Array.from(headers.keys())) {
		if (headerName.toLowerCase().startsWith("x-authenticated-")) {
			headers.delete(headerName);
		}
	}

	if (authenticatedUser) {
		headers.set("X-Authenticated-User-Id", authenticatedUser.id);
		headers.set("X-Authenticated-Session-Id", authenticatedUser.sessionId);
	}

	return headers;
};

const sendTo = async ({
	request,
	target,
	authenticatedUser,
}: SendToParams) => {
	const incomingUrl = new URL(request.url);
	const targetUrl = new URL(
		`${incomingUrl.pathname}${incomingUrl.search}`,
		target,
	);

	const headers = createUpstreamHeaders(request.headers, authenticatedUser);
	const methodHasBody = !["GET", "HEAD"].includes(request.method);

	const response = await fetch(targetUrl, {
		method: request.method,
		headers,
		body: methodHasBody ? request.body : undefined,
		// @ts-expect-error Bun fetch supports duplex: "half" for streaming bodies
		duplex: methodHasBody ? "half" : undefined,
	});

	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers: response.headers,
	});
};

export { createUpstreamHeaders, sendTo };
