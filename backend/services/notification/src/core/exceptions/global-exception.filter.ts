import {
	type ArgumentsHost,
	Catch,
	type ExceptionFilter,
	HttpException,
	HttpStatus,
	Logger,
} from "@nestjs/common";
import type { NodeResponse } from "@nestjs/platform-node";
import { AppException } from "./app.exception";
import { ExceptionCodes } from "./exception.codes";

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
	private readonly logger = new Logger(GlobalExceptionFilter.name);

	catch(exception: unknown, host: ArgumentsHost) {
		const ctx = host.switchToHttp();
		const response = ctx.getResponse<NodeResponse>();

		if (exception instanceof AppException) {
			return response
				.status(exception.getStatus())
				.json(exception.getResponse());
		}

		if (exception instanceof HttpException) {
			const status = exception.getStatus();
			const exceptionResponse = exception.getResponse();
			let message = exception.message || "Something went wrong";

			if (typeof exceptionResponse === "object" && exceptionResponse !== null) {
				const body = exceptionResponse as Record<string, unknown>;
				if (Array.isArray(body.message)) {
					message = body.message.join("; ");
				} else if (typeof body.message === "string") {
					message = body.message;
				}
			}

			return response.status(status).json({
				error: {
					message,
					code:
						status === HttpStatus.BAD_REQUEST
							? ExceptionCodes.validation_error
							: ExceptionCodes.something_went_wrong,
				},
			});
		}

		this.logger.error(
			"[NOTIFICATION SERVICE ERROR]",
			exception instanceof Error ? exception.stack : String(exception),
		);

		return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
			error: {
				message: "Something went wrong",
				code: ExceptionCodes.something_went_wrong,
			},
		});
	}
}
