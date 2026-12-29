import { getEnv } from "../functions/env.functions";

const ONE_MIB = 1024 * 1024;
const MAX_REQUEST_BODY_SIZE = 200 * ONE_MIB;

const ServerConfiguration = {
	port: Number.parseInt(getEnv("PORT", "8001"), 10),
	maxRequestBodySize: MAX_REQUEST_BODY_SIZE,
	notificationServiceUrl: getEnv(
		"NOTIFICATION_SERVICE_URL",
		"http://localhost:8004",
	),
	sessionServiceUrl: getEnv("SESSION_SERVICE_URL", "http://localhost:8006"),
};

export { ServerConfiguration };
