import type { CORSConfig, HTTPMethod } from "@elysiajs/cors";
import { getEnv } from "../functions/env.functions";

const PREFLIGHT_MAX_AGE_SECONDS = 600;

const ALLOWED_METHODS: HTTPMethod[] = [
	"GET",
	"POST",
	"PUT",
	"PATCH",
	"DELETE",
	"OPTIONS",
];

const ALLOWED_HEADERS = ["Content-Type", "Authorization"];

const rawOrigin = getEnv("CORS_ORIGIN", "*");

const CorsConfiguration: CORSConfig = {
	origin:
		rawOrigin === "*"
			? true
			: rawOrigin
					.split(",")
					.map((origin) => origin.trim())
					.filter(Boolean),
	methods: ALLOWED_METHODS,
	allowedHeaders: ALLOWED_HEADERS,
	exposeHeaders: [],
	credentials: false,
	maxAge: PREFLIGHT_MAX_AGE_SECONDS,
};

export { CorsConfiguration };
