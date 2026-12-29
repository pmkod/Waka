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

	if (code === "VALIDATION") {
		set.status = HttpStatus.BAD_REQUEST.code;
		return {
			error: {
				message: "Validation failed",
				code: ExceptionCodes.something_went_wrong,
			},
		};
	}

	if (code === "PARSE") {
		set.status = HttpStatus.BAD_REQUEST.code;
		return {
			error: {
				message: "Malformed request body",
				code: ExceptionCodes.something_went_wrong,
			},
		};
	}

	if (code === "NOT_FOUND") {
		set.status = HttpStatus.NOT_FOUND.code;
		return {
			error: {
				message: "Not Found",
				code: ExceptionCodes.something_went_wrong,
			},
		};
	}

	console.error("[SESSION SERVICE ERROR]", error);

	set.status = HttpStatus.INTERNAL_SERVER_ERROR.code;
	return {
		error: {
			message: "Something went wrong",
			code: ExceptionCodes.something_went_wrong,
		},
	};
};

export { exceptionHandler };
