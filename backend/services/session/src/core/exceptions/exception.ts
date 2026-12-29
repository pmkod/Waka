type ExceptionOptions = {
	code?: string;
	message?: string;
	status?: number;
};

class Exception extends Error {
	readonly code?: string;
	readonly status?: number;

	constructor({ code, message, status }: ExceptionOptions = {}) {
		super(message);
		this.name = "Exception";
		this.code = code;
		this.status = status;
	}
}

export { Exception };
