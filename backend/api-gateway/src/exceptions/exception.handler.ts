import type { ErrorHandler } from "elysia";
import { HttpStatus } from "../constants/http-status";
import { Exception } from "./exception";
import { ExceptionCodes } from "./exception.codes";

const exceptionHandler: ErrorHandler = ({ error, set, code }) => {
	if (error instanceof Exception) {
		set.status = error.status ?? HttpStatus.INTERNAL_SERVER_ERROR.code;
		return {
			error: {
				message: error.message || "Something went wrong",
				code: error.code || ExceptionCodes.something_went_wrong,
			},
		};
	}

	if (code === "NOT_FOUND") {
		set.status = HttpStatus.NOT_FOUND.code;
		return {
			error: {
				message: "Route not found in API Gateway",
				code: ExceptionCodes.something_went_wrong,
			},
		};
	}

	console.error("[GATEWAY ERROR]", error);

	set.status = HttpStatus.INTERNAL_SERVER_ERROR.code;
	return {
		error: {
			message: "Something went wrong",
			code: ExceptionCodes.something_went_wrong,
		},
	};
};

export { exceptionHandler };
