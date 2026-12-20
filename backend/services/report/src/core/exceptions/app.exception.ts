import { HttpException, HttpStatus } from "@nestjs/common";
import { ExceptionCodes } from "./exception.codes";

export type AppExceptionOptions = {
	code?: string;
	message?: string;
	status?: HttpStatus;
};

export class AppException extends HttpException {
	readonly code: string;

	constructor({
		code = ExceptionCodes.something_went_wrong,
		message = "Something went wrong",
		status = HttpStatus.INTERNAL_SERVER_ERROR,
	}: AppExceptionOptions = {}) {
		super({ error: { message, code } }, status);
		this.code = code;
	}
}
